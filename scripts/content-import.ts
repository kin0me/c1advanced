// Imports content/*.json into the database and uploads new media. Can be run again at any time:
// ids are stable, so answers and statistics are kept.
// Usage: npm run content:import [-- id ...] [--no-media] [--dir=examples]
import { readdirSync, readFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { sql } from 'drizzle-orm';
import { list, put } from '@vercel/blob';
import { getDb, parts, questions, tests, writings } from '../src/db/index.ts';
import { questionId, testSchema } from '../src/lib/content-schema.ts';

const root = new URL('..', import.meta.url).pathname;
const args = process.argv.slice(2);
const dir = root + (args.find((a) => a.startsWith('--dir='))?.slice(6) ?? 'content') + '/';
const only = args.filter((a) => !a.startsWith('--'));
const db = await getDb();
const excluded = (c: string) => sql.raw(`excluded.${c}`);

for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'media.json')) {
  const t = testSchema.parse(JSON.parse(readFileSync(dir + file, 'utf8')));
  if (only.length && !only.includes(t.id)) continue;
  const head = { title: t.title, kind: t.kind, position: t.order, notes: t.notes ?? null, writing: t.writing ?? null, speaking: t.speaking ?? null };
  // "reserved" is only set the first time: a mock exam that has been taken stays unlocked.
  await db.insert(tests).values({ id: t.id, reserved: t.reserved, ...head }).onConflictDoUpdate({ target: tests.id, set: head });
  const partRows = t.parts.map(({ id, paper, number, type, title, questions: _q, ...body }) => ({ id, testId: t.id, paper, number, type, title: title ?? null, body: { title, ...body } }));
  if (partRows.length) await db.insert(parts).values(partRows).onConflictDoUpdate({ target: parts.id, set: { paper: excluded('paper'), number: excluded('number'), type: excluded('type'), title: excluded('title'), body: excluded('body') } });
  const rows = t.parts.flatMap((p) => p.questions.map((q, i) => ({ id: questionId(p.id, q.n), partId: p.id, position: i, data: q, topics: q.topics })));
  if (rows.length) await db.insert(questions).values(rows).onConflictDoUpdate({ target: questions.id, set: { partId: excluded('part_id'), position: excluded('position'), data: excluded('data'), topics: excluded('topics') } });
  // Scripts marked by Cambridge examiners: used once to measure the AI marker.
  if (t.writing?.samples.length) {
    const existing = await db.select({ id: writings.id }).from(writings).where(sql`${writings.testId} = ${t.id} and ${writings.examiner} is not null`);
    if (!existing.length) await db.insert(writings).values(t.writing.samples.map((s) => ({ testId: t.id, taskN: s.task, genre: s.genre, prompt: s.prompt ?? '', text: s.text, examiner: s.marks })));
  }
  console.log(`${t.id}: ${partRows.length} parts, ${rows.length} questions`);
}

if (!args.includes('--no-media') && existsSync(dir + 'media.json')) {
  const media: Record<string, string> = JSON.parse(readFileSync(dir + 'media.json', 'utf8'));
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const have = new Set<string>();
    let cursor: string | undefined;
    do { const page = await list({ cursor }); page.blobs.forEach((b) => have.add(b.pathname)); cursor = page.cursor; } while (cursor);
    for (const [key, path] of Object.entries(media)) if (!have.has(key)) {
      await put(key, readFileSync(root + path), { access: 'private', addRandomSuffix: false, contentType: key.endsWith('.mp3') ? 'audio/mpeg' : 'image/jpeg' });
      console.log(`uploaded ${key}`);
    }
  } else if (process.env.LOCAL_MEDIA_DIR) {
    for (const [key, path] of Object.entries(media)) {
      const to = `${process.env.LOCAL_MEDIA_DIR}/${key}`;
      mkdirSync(dirname(to), { recursive: true });
      if (!existsSync(to)) copyFileSync(root + path, to);
    }
  } else console.log('No Blob token: media not uploaded.');
}
process.exit(0);
