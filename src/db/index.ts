import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema.ts';

export type Db = NeonHttpDatabase<typeof schema>;
const store = globalThis as unknown as { __c1db?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  if (url.startsWith('pglite:')) {
    // Embedded Postgres, for development and tests only.
    if (process.env.NODE_ENV === 'production') throw new Error('pglite is for development only');
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle: local } = await import('drizzle-orm/pglite');
    return local({ client: new PGlite(url.slice(7)), schema }) as unknown as Db;
  }
  return drizzle({ client: neon(url), schema });
}
/** No transactions: the Neon HTTP driver has none. Every write is a single statement or can be repeated safely. */
export const getDb = () => (store.__c1db ??= connect());
export * from './schema.ts';
