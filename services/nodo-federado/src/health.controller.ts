import { Controller, Get } from '@nestjs/common';
import { config } from './config';
import { Db } from './db';

@Controller()
export class HealthController {
  constructor(private readonly db: Db) {}

  /** Salud del nodo: lo usará el agente de descubrimiento para registrarse en etcd. */
  @Get('health')
  async health() {
    await this.db.query('SELECT 1');
    return { status: 'ok', org_id: config.orgId, org: config.orgSlug, node_id: config.nodeId, contract: 'v1' };
  }
}
