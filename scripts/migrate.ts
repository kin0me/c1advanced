// Applies the migrations of ./drizzle to DATABASE_URL.
import { getDb } from '../src/db/index.ts';
const db = await getDb();
const local = process.env.DATABASE_URL!.startsWith('pglite:');
const { migrate } = local ? await import('drizzle-orm/pglite/migrator') : await import('drizzle-orm/neon-http/migrator');
await (migrate as (db: unknown, o: { migrationsFolder: string }) => Promise<void>)(db, { migrationsFolder: new URL('../drizzle', import.meta.url).pathname });
console.log('Database is up to date.');
process.exit(0);
