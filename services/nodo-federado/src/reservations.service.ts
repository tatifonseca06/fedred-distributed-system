import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { PoolClient } from 'pg';
import { v7 as uuidv7 } from 'uuid';
import { config } from './config';
import { Db } from './db';

export interface ReservationRequest {
  resourceId: string;
  start: Date;
  end: Date;
  expectedVersion?: number;
}

export interface Outcome {
  status: number;
  body: Record<string, unknown>;
  replayed: boolean;
}

/**
 * Coordinador de reservas del nodo DUEÑO.
 *
 * Todo ocurre en una sola transacción SERIALIZABLE local:
 *   1. Si la Idempotency-Key ya existe: misma petición => misma respuesta; contenido distinto => 409.
 *   2. Valida que el recurso sea de esta organización y su versión esperada.
 *   3. Inserta la reserva; la restricción de exclusión rechaza solapamientos (23P01 => 409).
 *   4. Avanza el reloj de Lamport y guarda el evento en el outbox (misma TX).
 *   5. Guarda la respuesta asociada a la clave, también para los 409, para que un
 *      reintento reciba exactamente la misma respuesta.
 */
@Injectable()
export class ReservationsService {
  constructor(private readonly db: Db) {}

  async propose(tenantId: string, idemKey: string, req: ReservationRequest): Promise<Outcome> {
    const requestHash = createHash('sha256')
      .update(JSON.stringify([req.resourceId, req.start.toISOString(), req.end.toISOString(), req.expectedVersion ?? null]))
      .digest('hex');

    return this.db.serializable(async (c) => {
      const prev = await c.query(
        'SELECT request_hash, status_code, response FROM idempotency_keys WHERE tenant_id = $1 AND idem_key = $2',
        [tenantId, idemKey],
      );
      if (prev.rows[0]) {
        if (prev.rows[0].request_hash !== requestHash) {
          return { status: 409, replayed: false, body: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'La Idempotency-Key ya se usó con otro contenido' } };
        }
        return { status: prev.rows[0].status_code, body: prev.rows[0].response, replayed: true };
      }

      const outcome = await this.decide(c, tenantId, req);
      await this.remember(c, tenantId, idemKey, requestHash, outcome);
      return { ...outcome, replayed: false };
    });
  }

  private async decide(c: PoolClient, tenantId: string, req: ReservationRequest): Promise<Omit<Outcome, 'replayed'>> {
    const res = await c.query('SELECT resource_id, org_id, status, version FROM resources WHERE resource_id = $1', [req.resourceId]);
    const resource = res.rows[0];
    if (!resource || resource.org_id !== config.orgId) {
      return { status: 404, body: { code: 'NOT_OWNER', message: 'Este nodo no es el dueño del recurso solicitado' } };
    }
    if (resource.status !== 'DISPONIBLE') {
      return { status: 409, body: { code: 'RESOURCE_UNAVAILABLE', message: `El recurso está ${resource.status}` } };
    }
    if (req.expectedVersion !== undefined && req.expectedVersion !== resource.version) {
      return { status: 409, body: { code: 'VERSION_MISMATCH', message: `Versión esperada ${req.expectedVersion}, actual ${resource.version}` } };
    }

    const reservationId = uuidv7();
    await c.query('SAVEPOINT antes_de_reservar');
    try {
      await c.query(
        `INSERT INTO reservations (reservation_id, resource_id, requester_org_id, period)
         VALUES ($1, $2, $3, tstzrange($4, $5, '[)'))`,
        [reservationId, req.resourceId, tenantId, req.start, req.end],
      );
    } catch (err: any) {
      if (err.code === '23P01') {
        await c.query('ROLLBACK TO SAVEPOINT antes_de_reservar');
        return { status: 409, body: { code: 'ALREADY_RESERVED', message: 'El recurso ya tiene una reserva confirmada que se solapa con ese intervalo' } };
      }
      throw err;
    }

    const { rows } = await c.query('UPDATE lamport_clock SET value = value + 1 RETURNING value');
    const lamport = Number(rows[0].value);
    const eventId = uuidv7();
    const body = {
      reservation_id: reservationId,
      resource_id: req.resourceId,
      owner_org_id: config.orgId,
      requester_org_id: tenantId,
      start: req.start.toISOString(),
      end: req.end.toISOString(),
      status: 'CONFIRMADA',
      resource_version: resource.version,
      event_id: eventId,
      lamport,
    };
    await c.query(
      `INSERT INTO outbox (event_id, aggregate_id, event_type, lamport, payload)
       VALUES ($1, $2, 'ReservationConfirmed', $3, $4)`,
      [eventId, reservationId, lamport, JSON.stringify(body)],
    );
    return { status: 201, body };
  }

  private async remember(c: PoolClient, tenantId: string, idemKey: string, hash: string, o: Omit<Outcome, 'replayed'>) {
    try {
      await c.query(
        `INSERT INTO idempotency_keys (tenant_id, idem_key, request_hash, status_code, response)
         VALUES ($1, $2, $3, $4, $5)`,
        [tenantId, idemKey, hash, o.status, JSON.stringify(o.body)],
      );
    } catch (err: any) {
      // Otra petición con la misma clave ganó la carrera: se reintenta la TX y se devolverá su respuesta.
      if (err.code === '23505') {
        err.retry = true;
      }
      throw err;
    }
  }

  async get(reservationId: string) {
    const { rows } = await this.db.query(
      `SELECT reservation_id, resource_id, requester_org_id, lower(period) AS start, upper(period) AS "end", status, created_at
         FROM reservations WHERE reservation_id = $1`,
      [reservationId],
    );
    return rows[0];
  }

  async pendingOutbox() {
    const { rows } = await this.db.query(
      'SELECT event_id, event_type, lamport, payload, created_at FROM outbox WHERE sent_at IS NULL ORDER BY lamport',
    );
    return rows;
  }
}
