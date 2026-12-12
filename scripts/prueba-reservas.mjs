// FedRed · pruebas del primer avance contra los nodos levantados con docker compose.
// Uso: node scripts/prueba-reservas.mjs
// Cubre T-02 (concurrencia), T-03 (idempotencia) y autonomía por dueño.
import { randomUUID } from 'node:crypto';

const A = process.env.NODO_A ?? 'http://localhost:8081';
const B = process.env.NODO_B ?? 'http://localhost:8082';
const ORG_B = '0193b0a0-0000-7000-8000-00000000000b';
let fallos = 0;

function check(cond, msg) {
  console.log(`${cond ? '✔' : '✘'} ${msg}`);
  if (!cond) fallos++;
}

async function call(base, path, { method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, replayed: r.headers.get('idempotent-replayed'), body: await r.json() };
}

const reservar = (base, key, body) =>
  call(base, '/v1/reservations', { method: 'POST', body, headers: { 'idempotency-key': key, 'x-org-id': ORG_B } });

// 0. Salud
const [ha, hb] = await Promise.all([call(A, '/health'), call(B, '/health')]);
check(ha.status === 200 && hb.status === 200, `Nodos activos: ${ha.body.org} y ${hb.body.org}`);

// 1. Recurso publicado en la organización A
const slug = `generador-15kva-${Date.now().toString(36)}`;
const rec = await call(A, '/v1/resources', { method: 'POST', body: { slug, name: 'Generador 15 kVA', category: 'energia' } });
check(rec.status === 201, `Recurso creado en A: ${rec.body.resource_id}`);
const resource_id = rec.body.resource_id;
const intervalo = { resource_id, start: '2027-01-10T08:00:00Z', end: '2027-01-12T18:00:00Z' };

// 2. T-02 Concurrencia: 50 solicitudes distintas por el mismo intervalo
const N = 50;
const conc = await Promise.all(Array.from({ length: N }, () => reservar(A, randomUUID(), intervalo)));
const ok = conc.filter((r) => r.status === 201).length;
const conflictos = conc.filter((r) => r.status === 409 && r.body.code === 'ALREADY_RESERVED').length;
check(ok === 1 && conflictos === N - 1, `T-02 concurrencia: ${ok} confirmada, ${conflictos} rechazadas con 409 (de ${N})`);

// 3. T-03 Idempotencia: la misma clave 20 veces en paralelo
const key = randomUUID();
const otro = { resource_id, start: '2027-02-01T08:00:00Z', end: '2027-02-02T08:00:00Z' };
const rep = await Promise.all(Array.from({ length: 20 }, () => reservar(A, key, otro)));
const ids = new Set(rep.map((r) => r.body.reservation_id));
check(rep.every((r) => r.status === 201) && ids.size === 1, `T-03 idempotencia: 20 envíos con la misma clave → ${ids.size} reserva (${[...ids][0]})`);
check(rep.filter((r) => r.replayed === 'true').length === 19, 'T-03 idempotencia: 19 respuestas servidas desde la clave almacenada');

// 4. Misma clave con contenido distinto
const mal = await reservar(A, key, { ...otro, end: '2027-02-03T08:00:00Z' });
check(mal.status === 409 && mal.body.code === 'IDEMPOTENCY_KEY_REUSED', 'Misma clave con otro contenido → 409 IDEMPOTENCY_KEY_REUSED');

// 5. Autoridad del dueño: B no puede confirmar un recurso de A
const ajeno = await reservar(B, randomUUID(), { resource_id, start: '2027-03-01T08:00:00Z', end: '2027-03-02T08:00:00Z' });
check(ajeno.status === 404 && ajeno.body.code === 'NOT_OWNER', 'El nodo B rechaza reservar un recurso de A (NOT_OWNER)');

// 6. Outbox: un evento por reserva confirmada, con reloj de Lamport creciente
const out = await call(A, '/v1/outbox/pending');
const mios = out.body.items.filter((e) => e.payload.resource_id === resource_id);
check(mios.length === 2, `Outbox: ${mios.length} eventos ReservationConfirmed (esperados 2)`);
check(mios.every((e, i) => i === 0 || e.lamport > mios[i - 1].lamport), 'Outbox: marcas de Lamport crecientes');

console.log(fallos ? `\n${fallos} verificación(es) fallaron` : '\nTodas las verificaciones pasaron');
process.exit(fallos ? 1 : 0);
