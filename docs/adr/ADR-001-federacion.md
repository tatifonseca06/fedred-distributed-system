# ADR-001: Red federada con un nodo dueño por recurso

- **Estado:** aceptada (diseño)
- **Fecha:** 2026-12-12

## Contexto

Las organizaciones participantes quieren compartir recursos sin ceder el control de sus inventarios ni de sus datos. Cada una tiene políticas propias y puede quedar desconectada en cualquier momento.

## Alternativas

1. Marketplace con base de datos central.
2. Federación: un nodo autónomo por organización, con su propia base de datos.

## Decisión

Se adopta la **federación**. Cada organización opera un Nodo Federado con su PostgreSQL. El nodo dueño es la única autoridad para confirmar reservas y cambios de custodia de sus recursos. Entre nodos sólo viajan contratos versionados (gRPC/mTLS) y eventos; nadie escribe en la base de otra organización.

## Consecuencias

- **+** Autonomía y soberanía de datos; la caída de un nodo no detiene a los demás.
- **+** No hay dobles reservas: la confirmación ocurre en una sola transacción local.
- **−** Si el dueño está caído, sus recursos no se pueden reservar (la búsqueda sigue funcionando con datos marcados como posiblemente desactualizados).
- **−** Más complejidad operativa: descubrimiento, certificados y eventos.

## Pendiente de validar

Demanda institucional real y pruebas de aislamiento (apagar un nodo y comprobar que los demás siguen operando).
