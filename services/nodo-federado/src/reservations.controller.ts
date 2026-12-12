import { BadRequestException, Body, Controller, Get, Headers, NotFoundException, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ReservationsService } from './reservations.service';
import { dateOrFail, uuidOrFail } from './validation';

@Controller('v1')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  /**
   * ProposeReservation (versión REST de este primer avance).
   * Cabeceras: Idempotency-Key (obligatoria, UUID) y X-Org-Id (organización solicitante).
   * En el siguiente avance X-Org-Id se obtendrá del certificado mTLS / token OIDC.
   */
  @Post('reservations')
  async propose(
    @Headers('idempotency-key') idemKey: string | undefined,
    @Headers('x-org-id') orgId: string | undefined,
    @Body() body: any,
    @Res() res: Response,
  ) {
    const key = uuidOrFail(idemKey, 'Idempotency-Key');
    const tenant = uuidOrFail(orgId, 'X-Org-Id');
    const resourceId = uuidOrFail(body?.resource_id, 'resource_id');
    const start = dateOrFail(body?.start, 'start');
    const end = dateOrFail(body?.end, 'end');
    if (end <= start) throw new BadRequestException({ code: 'INVALID_ARGUMENT', message: 'end debe ser posterior a start' });
    let expectedVersion: number | undefined;
    if (body?.expected_version !== undefined) {
      expectedVersion = Number(body.expected_version);
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
        throw new BadRequestException({ code: 'INVALID_ARGUMENT', message: 'expected_version debe ser un entero positivo' });
      }
    }

    const outcome = await this.reservations.propose(tenant, key, { resourceId, start, end, expectedVersion });
    res.status(outcome.status).setHeader('Idempotent-Replayed', String(outcome.replayed)).json(outcome.body);
  }

  @Get('reservations/:id')
  async get(@Param('id') id: string) {
    const r = await this.reservations.get(uuidOrFail(id, 'id'));
    if (!r) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Reserva no encontrada' });
    return r;
  }

  /** Eventos aún no publicados al broker (para inspección en este avance). */
  @Get('outbox/pending')
  async outbox() {
    return { items: await this.reservations.pendingOutbox() };
  }
}
