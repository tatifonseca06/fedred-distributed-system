import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { v7 as uuidv7 } from 'uuid';
import { config } from './config';
import { Db } from './db';
import { SLUG_RE, textOrFail, uuidOrFail } from './validation';
import { BadRequestException } from '@nestjs/common';

@Controller('v1/resources')
export class ResourcesController {
  constructor(private readonly db: Db) {}

  /** Publica un recurso propio. El identificador es UUIDv7 y nunca se reutiliza. */
  @Post()
  @HttpCode(201)
  async create(@Body() body: any) {
    const slug = textOrFail(body?.slug, 'slug', 50);
    if (!SLUG_RE.test(slug)) {
      throw new BadRequestException({ code: 'INVALID_ARGUMENT', message: 'slug: 3–50 caracteres, minúsculas, dígitos y guiones; no termina en guion' });
    }
    const name = textOrFail(body?.name, 'name');
    const category = textOrFail(body?.category, 'category', 60);
    try {
      const { rows } = await this.db.query(
        `INSERT INTO resources (resource_id, org_id, slug, name, category)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [uuidv7(), config.orgId, slug, name, category],
      );
      return rows[0];
    } catch (err: any) {
      if (err.code === '23505') throw new ConflictException({ code: 'SLUG_TAKEN', message: `Ya existe un recurso con slug ${slug}` });
      throw err;
    }
  }

  @Get()
  async list() {
    const { rows } = await this.db.query('SELECT * FROM resources ORDER BY created_at');
    return { org_id: config.orgId, items: rows };
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    const { rows } = await this.db.query('SELECT * FROM resources WHERE resource_id = $1', [uuidOrFail(id, 'id')]);
    if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Recurso no encontrado' });
    return rows[0];
  }
}
