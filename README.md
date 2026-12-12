# FedRed — Red federada sostenible de recursos

Proyecto integrador de **Sistemas Distribuidos** (UDLA, Ingeniería en Software) — Grupo 4.

FedRed permite que organizaciones autónomas (universidades, empresas, gestores ambientales) **compartan, presten o alquilen recursos físicos infrautilizados sin fusionar sus inventarios**. Cada organización opera su propio nodo con su propia base de datos; la red añade trazabilidad del ciclo de vida del activo y estimación de su efecto ambiental.

> **Estado:** primer avance — diseño arquitectónico. Todavía no hay implementación.

## Contenido de este avance

| Ruta | Descripción |
|---|---|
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

- [ ] Diagramas técnicos: despliegue, secuencia de reserva, partición y estados
- [ ] Informe de arquitectura completo
- [ ] ADR restantes (gRPC + eventos, etcd/Raft, PostgreSQL por organización, Docker)
- [ ] Plan de pruebas (aislamiento, concurrencia, idempotencia, partición Raft)
- [ ] Prototipo local con Docker Compose (3 nodos)
