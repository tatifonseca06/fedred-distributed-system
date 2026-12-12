/** Configuración del nodo, leída de variables de entorno. */
export const config = {
  port: Number(process.env.PORT ?? 8080),
  orgId: required('ORG_ID'),
  orgSlug: process.env.ORG_SLUG ?? 'organizacion',
  nodeId: process.env.NODE_ID ?? 'node01',
  databaseUrl: required('DATABASE_URL'),
};

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name}`);
  return v;
}
