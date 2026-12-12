# FedRed — Red federada sostenible de recursos

Proyecto integrador de **Sistemas Distribuidos** (UDLA, Ingeniería en Software) — Grupo 4.

FedRed permite que organizaciones autónomas (universidades, empresas, gestores ambientales) **compartan, presten o alquilen recursos físicos infrautilizados sin fusionar sus inventarios**. Cada organización opera su propio nodo con su propia base de datos; la red añade trazabilidad del ciclo de vida del activo y estimación de su efecto ambiental.

> **Estado:** primer avance de código. Ya funciona el **Nodo Federado** con reservas sin solapamiento, idempotencia y outbox, en dos organizaciones autónomas. gRPC, RabbitMQ, etcd y seguridad mTLS vienen en los siguientes avances.

## Cómo ejecutarlo

Requisitos: Docker (con Compose) y Node.js 20 o superior.

```bash
docker compose up -d --build        # levanta 2 organizaciones: nodo + PostgreSQL cada una
node scripts/prueba-reservas.mjs    # corre las pruebas del avance
docker compose down                 # apaga todo
```

| Organización | Nodo | URL |
|---|---|---|
| A — universidad-norte | `nodo-a` + `pg-a` | http://localhost:8081 |
| B — empresa-sur | `nodo-b` + `pg-b` | http://localhost:8082 |

Cada base de datos está en una red privada de su organización: sólo su propio nodo puede escribir en ella.

### API del Nodo Federado (v1)

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/health` | Salud del nodo e identidad de la organización |
| POST | `/v1/resources` | Publica un recurso propio (`slug`, `name`, `category`); id UUIDv7 |
| GET | `/v1/resources` · `/v1/resources/{id}` | Lista o consulta recursos del nodo |
| POST | `/v1/reservations` | Propone una reserva. Cabeceras `Idempotency-Key` (UUID) y `X-Org-Id`; cuerpo `resource_id`, `start`, `end`, `expected_version` opcional |
| GET | `/v1/reservations/{id}` | Consulta una reserva |
| GET | `/v1/outbox/pending` | Eventos guardados en el outbox y aún no publicados |

Respuestas de `POST /v1/reservations`: `201` confirmada · `409 ALREADY_RESERVED` (solapamiento) · `409 IDEMPOTENCY_KEY_REUSED` (misma clave, otro contenido) · `409 VERSION_MISMATCH` · `404 NOT_OWNER` (este nodo no es el dueño). Un reintento con la misma clave devuelve la misma respuesta con la cabecera `Idempotent-Replayed: true`.

### Qué demuestran las pruebas

| Prueba | Resultado esperado |
|---|---|
| T-02 Concurrencia | 50 solicitudes simultáneas por el mismo intervalo → 1 confirmada y 49 con `409` |
| T-03 Idempotencia | 20 envíos con la misma clave → 1 sola reserva; 19 respuestas repetidas |
| Autoridad del dueño | El nodo B no puede confirmar un recurso del nodo A |
| Outbox | Un evento `ReservationConfirmed` por reserva, con reloj de Lamport creciente |

Cómo se garantiza: transacción `SERIALIZABLE` con reintentos, restricción de exclusión `EXCLUDE USING gist (resource_id WITH =, period WITH &&)` en PostgreSQL, tabla `idempotency_keys` y outbox escrito en la misma transacción (ver [`db/init.sql`](db/init.sql)).

## Contenido de este avance

| Ruta | Descripción |
|---|---|
| [`services/nodo-federado/`](services/nodo-federado) | Código del Nodo Federado (NestJS + TypeScript) |
| [`db/init.sql`](db/init.sql) | Esquema de la base de cada organización |
| [`docker-compose.yml`](docker-compose.yml) | Laboratorio local con 2 organizaciones |
| [`scripts/prueba-reservas.mjs`](scripts/prueba-reservas.mjs) | Pruebas de concurrencia, idempotencia y autoridad |
| [`docs/requisitos-y-slos.md`](docs/requisitos-y-slos.md) | Requisitos funcionales y SLO propuestos para el piloto |
| [`docs/adr/ADR-001-federacion.md`](docs/adr/ADR-001-federacion.md) | Decisión: red federada con un nodo dueño por recurso |
| [`diagrams/c4/`](diagrams/c4) | Modelo C4: contexto, contenedores y componentes |

## Arquitectura (C4)

**Nivel 1 — Contexto**

![C4 nivel 1](diagrams/c4/c1-contexto.png)

**Nivel 2 — Contenedores**

![C4 nivel 2](diagrams/c4/c2-contenedores.png)

**Nivel 3 — Componentes del Nodo Federado**

![C4 nivel 3](diagrams/c4/c3-componentes.png)

## Ideas clave del diseño

- **Autoridad por propietario:** sólo el nodo dueño confirma una reserva, dentro de una transacción local serializable (no hay dobles reservas).
- **Comunicación:** gRPC/mTLS para operaciones de autoridad; eventos con *transactional outbox* → RabbitMQ → consumidores idempotentes (*inbox*).
- **Coordinación:** directorio de descubrimiento en etcd (Raft, 3 miembros, quórum 2/3).
- **Consistencia por subsistema:** reservas CP; catálogo de búsqueda y dashboard ambiental eventuales (AP) con marca de actualidad.
- **Seguridad Zero Trust:** OIDC para usuarios, SPIFFE/mTLS entre servicios, mínimo privilegio por organización.

## Próximos avances

- [x] Nodo Federado: recursos, reservas sin solapamiento, idempotencia y outbox
- [x] Laboratorio con 2 organizaciones autónomas en Docker Compose
- [ ] Publicador outbox → RabbitMQ y consumidor con inbox
- [ ] Comunicación inter-nodo gRPC/mTLS (el gateway enruta al nodo dueño)
- [ ] Directorio de descubrimiento etcd (3 miembros, Raft)
- [ ] Autenticación OIDC / SPIFFE y autorización por organización
- [ ] Custodia, lotes de residuos e indicadores ambientales
- [ ] Portal web
- [ ] Diagramas técnicos e informe de arquitectura completo
