// Runs at home and makes outgoing connections only: takes jobs from the database, asks the relay, writes the results back.
// Usage: node --env-file=.env.local worker/index.ts [--once] [--calibrate]
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { get } from '@vercel/blob';
import { eq } from 'drizzle-orm';
import { aiJobs, getDb, settings } from '../src/db/index.ts';
import { localDay, TIME_ZONE } from '../src/lib/plan.ts';
import { claim, planCalibration, planTargeted, RUN, type Tools } from './jobs.ts';
import { RelayError, relayClient } from './relay.ts';

const env = (name: string, fallback?: string) => { const v = process.env[name] ?? fallback; if (!v) throw new Error(`${name} is not set`); return v; };
const run = promisify(execFile);
const python = process.env.STT_PYTHON ?? join(homedir(), '.local/opt/stt/bin/python');
const db = await getDb();
const log = (...x: unknown[]) => console.log(new Date().toISOString(), ...x);

async function transcribe(key: string): Promise<string> {
  let path = process.env.LOCAL_MEDIA_DIR ? join(process.env.LOCAL_MEDIA_DIR, key) : '';
  let dir = '';
  try {
    if (!path) {
      const file = await get(key, { access: 'private' });
      if (!file?.stream) throw new Error('The recording is missing');
      dir = await mkdtemp(join(tmpdir(), 'c1-')); path = join(dir, 'audio');
      await writeFile(path, Buffer.from(await new Response(file.stream).arrayBuffer()));
    }
    const { stdout } = await run(python, ['-I', new URL('./transcribe.py', import.meta.url).pathname, path], { timeout: 600_000, maxBuffer: 4_000_000 });
    return stdout;
  } finally { if (dir) await rm(dir, { recursive: true, force: true }); }
}
const tools: Tools = { db, transcribe, ask: relayClient({ url: env('RELAY_URL'), token: env('RELAY_TOKEN'), model: env('RELAY_MODEL', 'claude-sonnet-5-6') }) };

/** Runs one job. Returns false when there is none. */
async function step(): Promise<boolean> {
  const job = await claim(db);
  if (!job) return false;
  const started = Date.now();
  try {
    await RUN[job.kind](tools, job);
    await db.update(aiJobs).set({ status: 'done', finishedAt: new Date(), durationMs: Date.now() - started, error: null }).where(eq(aiJobs.id, job.id));
    log(job.kind, 'done in', Date.now() - started, 'ms');
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 300), transient = e instanceof RelayError && e.transient;
    // A busy relay or an empty quota is not the job's fault: it does not use up an attempt.
    const failed = !transient && job.attempts >= 4;
    await db.update(aiJobs).set({ status: failed ? 'failed' : 'queued', error: message, attempts: transient ? job.attempts - 1 : job.attempts, runAfter: e instanceof RelayError ? e.retryAt : new Date(Date.now() + 120_000), durationMs: Date.now() - started }).where(eq(aiJobs.id, job.id));
    log(job.kind, failed ? 'failed:' : 'again later:', message);
    if (transient) return false;
  }
  return true;
}
const setting = async (key: string) => (await db.select().from(settings).where(eq(settings.key, key)))[0];
const put = (key: string, value: unknown) => db.insert(settings).values({ key, value, updatedAt: new Date() }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });

/** Neon's free plan sleeps after 5 idle minutes: looking all day long would use up its hours. */
async function pause(): Promise<number> {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hour12: false }).format(new Date()));
  if (hour >= 12 && hour < 22) return 10_000;
  const active = await setting('activity');
  return active && Date.now() - active.updatedAt.getTime() < 30 * 60_000 ? 10_000 : 30 * 60_000;
}

let stopping = false;
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { stopping = true; setTimeout(() => process.exit(0), 1000).unref(); });
const once = process.argv.includes('--once');
log('worker started');
if (process.argv.includes('--calibrate')) log(await planCalibration(db), 'marked scripts queued');
for (let beat = 0; !stopping;) {
  let wait = 60_000;
  try {
    if (Date.now() - beat > 5 * 60_000) { await put('worker', true); beat = Date.now(); }
    const today = localDay(new Date());
    if ((await setting('planned'))?.value !== today) { const topics = await planTargeted(db); await put('planned', today); if (topics.length) log('new sets for', topics.join(', ')); }
    while (!stopping && await step());
    wait = await pause();
  } catch (e) { log('error:', e instanceof Error ? e.message : e); }
  if (once) break;
  await new Promise((r) => setTimeout(r, wait));
}
process.exit(0);
