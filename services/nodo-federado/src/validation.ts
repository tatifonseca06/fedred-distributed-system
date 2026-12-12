import { BadRequestException } from '@nestjs/common';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SLUG_RE = /^[a-z][a-z0-9-]{1,48}[a-z0-9]$/;

export function uuidOrFail(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    throw new BadRequestException({ code: 'INVALID_ARGUMENT', message: `${field} debe ser un UUID` });
  }
  return value.toLowerCase();
}

export function dateOrFail(value: unknown, field: string): Date {
  const d = typeof value === 'string' ? new Date(value) : new Date(NaN);
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException({ code: 'INVALID_ARGUMENT', message: `${field} debe ser una fecha ISO-8601` });
  }
  return d;
}

export function textOrFail(value: unknown, field: string, max = 200): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > max) {
    throw new BadRequestException({ code: 'INVALID_ARGUMENT', message: `${field} es obligatorio (máx. ${max} caracteres)` });
  }
  return value.trim();
}
