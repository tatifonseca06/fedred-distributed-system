# Requisitos y SLO (primer avance)

## Requisitos funcionales

| Clave | Requisito | Autoridad / condición de consistencia |
|---|---|---|
| RF-01 | Publicar y buscar equipos compartibles entre instituciones | El nodo propietario valida el estado final del recurso |
| RF-02 | Solicitar, aprobar y revocar reservas temporales | Confirmación serializable en el propietario; sin dobles reservas |
| RF-03 | Registrar traslado, devolución, reparación y baja | Eventos inmutables; doble aceptación en la cadena de custodia |
| RF-04 | Gestionar lotes de residuos y gestores habilitados | Validación humana y documental |
| RF-05 | Generar indicadores ambientales por organización y período | Proyección eventual; factores versionados y auditables |
| RF-06 | Auditoría y control de acceso por institución | Mínimo privilegio; sin acceso directo a bases ajenas |

## SLO propuestos (piloto de 3 organizaciones, ventana de 30 días)

Son **objetivos de ingeniería** pendientes de medición, no resultados alcanzados.

| Indicador | Objetivo | Notas |
|---|---|---|
| Disponibilidad del portal federado | ≥ 99,9 % | ≈ 43,2 min de presupuesto de error |
| Disponibilidad de cada nodo | ≥ 99,5 % | ≈ 216 min / 30 días |
| Búsqueda federada p95 / p99 | ≤ 1,5 s / ≤ 3 s | Con ≥ 2 nodos saludables |
| Validación de reserva p95 / p99 | ≤ 800 ms / ≤ 1,8 s | RPC hasta el nodo propietario |
| Recuperación portal/directorio | RTO ≤ 30 min; RPO ≤ 5 min | Ensayada ante fallo de host |
| Recuperación de datos locales | RTO ≤ 60 min; RPO ≤ 15 min | Política de respaldo de cada organización |
| Consistencia de la proyección ambiental | 95 % de eventos visibles ≤ 60 s | Con conectividad saludable |
