// Starts the app without any account: embedded database, no login, original demo content. For a first look only.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const env = { ...process.env, DATABASE_URL: `pglite:${root}.demo/db`, LOCAL_MEDIA_DIR: `${root}.demo/media`, DEV_NO_AUTH: '1', BLOB_READ_WRITE_TOKEN: '' };
mkdirSync(`${root}.demo`, { recursive: true });
for (const args of [['scripts/migrate.ts'], ['scripts/content-import.ts', ...Array.from({ length: 11 }, (_, i) => `x${i + 1}`), '--no-media'], ['scripts/content-import.ts', '--dir=examples', '--no-media']]) {
  const { status } = spawnSync(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
  if (status) process.exit(status);
}
spawn('npx', ['next', 'dev', '-H', '127.0.0.1', '-p', process.env.PORT ?? '3000'], { cwd: root, env, stdio: 'inherit' });
