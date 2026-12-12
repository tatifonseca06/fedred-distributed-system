-- FedRed · Esquema del Nodo Federado (una base por organización)
-- Cada organización ejecuta su propia copia de este esquema. Nadie escribe en la base de otra.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Recursos físicos bajo autoridad de esta organización.
-- resource_id es UUIDv7 permanente y nunca se reutiliza.
CREATE TABLE resources (
    resource_id  uuid        PRIMARY KEY,
    org_id       uuid        NOT NULL,
    slug         text        NOT NULL CHECK (slug ~ '^[a-z][a-z0-9-]{1,48}[a-z0-9]$'),
    name         text        NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    category     text        NOT NULL,
    status       text        NOT NULL DEFAULT 'DISPONIBLE'
                             CHECK (status IN ('DISPONIBLE', 'EN_REPARACION', 'DADO_DE_BAJA')),
    version      integer     NOT NULL DEFAULT 1,
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (org_id, slug)   -- la regex valida el formato; la unicidad la da esta restricción
);

-- Reservas. La restricción de exclusión impide dos reservas CONFIRMADAS solapadas
-- sobre el mismo recurso (invariante INV-01), incluso con solicitudes concurrentes.
CREATE TABLE reservations (
    reservation_id    uuid        PRIMARY KEY,
    resource_id       uuid        NOT NULL REFERENCES resources (resource_id),
    requester_org_id  uuid        NOT NULL,
    period            tstzrange   NOT NULL CHECK (NOT isempty(period)),
    status            text        NOT NULL DEFAULT 'CONFIRMADA'
                                  CHECK (status IN ('CONFIRMADA', 'CANCELADA')),
    created_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT no_solapamiento EXCLUDE USING gist (resource_id WITH =, period WITH &&)
        WHERE (status = 'CONFIRMADA')
);

-- Claves de idempotencia: misma clave + mismo contenido => misma respuesta (INV-02).
CREATE TABLE idempotency_keys (
    tenant_id     uuid        NOT NULL,
    idem_key      text        NOT NULL,
    request_hash  text        NOT NULL,
    status_code   integer     NOT NULL,
    response      jsonb       NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, idem_key)
);

-- Transactional outbox: el evento se guarda en la MISMA transacción que la reserva.
-- Un publicador (siguiente avance) lo enviará a RabbitMQ y marcará sent_at.
CREATE TABLE outbox (
    event_id      uuid        PRIMARY KEY,
    aggregate_id  uuid        NOT NULL,
    event_type    text        NOT NULL,
    lamport       bigint      NOT NULL,
    payload       jsonb       NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    sent_at       timestamptz
);
CREATE INDEX outbox_pendientes ON outbox (created_at) WHERE sent_at IS NULL;

-- Reloj lógico de Lamport del nodo (una sola fila).
CREATE TABLE lamport_clock (
    id     boolean PRIMARY KEY DEFAULT true CHECK (id),
    value  bigint  NOT NULL
);
INSERT INTO lamport_clock (id, value) VALUES (true, 0);
