import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import { config } from './config';

/** Acceso a la base PostgreSQL local del nodo (sólo esta organización escribe aquí). */
@Injectable()
export class Db implements OnModuleDestroy {
  readonly pool = new Pool({ connectionString: config.databaseUrl, max: 20 });

  query<T extends object = any>(sql: string, params: unknown[] = []) {
    return this.pool.query<T>(sql, params);
  }

  /**
   * Ejecuta fn dentro de una transacción SERIALIZABLE.
   * Si PostgreSQL aborta por conflicto de serialización (40001) o deadlock (40P01),
   * reintenta con backoff exponencial y jitter.
   */
  async serializable<T>(fn: (c: PoolClient) => Promise<T>, maxAttempts = 8): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const c = await this.pool.connect();
      try {
        await c.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
        const result = await fn(c);
        await c.query('COMMIT');
        return result;
      } catch (err: any) {
        await c.query('ROLLBACK').catch(() => undefined);
        const retryable = ['40001', '40P01'].includes(err?.code) || err?.retry === true;
        if (!retryable || attempt >= maxAttempts) throw err;
        const backoff = Math.min(20 * 2 ** attempt, 500);
        await new Promise((r) => setTimeout(r, Math.random() * backoff));
      } finally {
        c.release();
      }
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
