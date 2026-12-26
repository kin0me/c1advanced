// Checks every content file: schema, question counts, marks, gaps, evidence quotes, media.
// Usage: node scripts/content-check.ts [id ...]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { MARKS, questionId, testSchema, type Part, type Test } from '../src/lib/content-schema.ts';

const root = new URL('..', import.meta.url).pathname;
const only = process.argv.slice(2);
const media: Record<string, string> = existsSync(root + 'content/media.json') ? JSON.parse(readFileSync(root + 'content/media.json', 'utf8')) : {};
const RUE = { 'mc-cloze': 8, 'open-cloze': 8, 'word-formation': 8, transformation: 6, 'reading-mc': 6, 'cross-text': 4, 'gapped-text': 6, 'multiple-matching': 10 };
const flat = (s: string) => s.replace(/\[\[|\]\]|\*\*/g, '').replace(/\s+/g, ' ').toLowerCase();

function checkPart(p: Part, err: (m: string) => void) {
  const ns = p.questions.map((q) => q.n);
  if (new Set(ns).size !== ns.length) err('duplicate question numbers');
  if (p.type !== 'grammar' && ns.some((n, i) => i > 0 && +n !== +ns[i - 1]! + 1)) err('question numbers are not consecutive');

  const text = 'text' in p && p.text ? p.text : '';
  const gaps = [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
  if (['mc-cloze', 'open-cloze', 'word-formation', 'gapped-text', 'sentence-completion'].includes(p.type) || (p.type === 'grammar' && gaps.length)) {
    if (gaps.join() !== ns.join()) err(`gaps ${gaps.join()} do not match questions ${ns.join()}`);
  }
  if (p.type === 'gapped-text') {
    for (const para of text.split('\n\n')) if (/\{\d+\}/.test(para) && !/^\{\d+\}$/.test(para)) err('a gap must stand alone in its paragraph');
    if (p.options.length !== p.questions.length + 1) err('there must be one extra paragraph');
  }

  const sections = 'sections' in p ? p.sections : p.type === 'gapped-text' ? p.options : [];
  const source = flat([text, ...sections.map((s) => `${s.heading ?? ''} ${s.text}`), 'transcript' in p ? (p.transcript ?? '') : ''].join(' '));
  for (const q of p.questions) {
    if (q.evidence && !source.includes(flat(q.evidence))) err(`${q.n}: evidence not found: "${q.evidence}"`);
    if ('answer' in q) {
      const count = 'options' in q ? q.options.length : p.type === 'listening-matching' ? 8 : sections.length;
      const index = 'ABCDEFGH'.indexOf(q.answer);
      if (index >= count) err(`${q.n}: answer ${q.answer} is not an option`);
      if (p.type === 'multiple-matching' && q.evidence && !flat(sections[index]!.text).includes(flat(q.evidence))) err(`${q.n}: evidence is not in section ${q.answer}`);
    }
    if ('options' in q && 'answers' in q && !q.options?.includes(q.answers[0]!) && q.options) err(`${q.n}: answer is not an option`);
    if ('keyword' in q) for (const key of q.key) {
      const word = q.keyword.toLowerCase().replace(/[’]/g, "'");
      if (!key.toLowerCase().replace(/[|()/]/g, ' ').split(/\s+/).includes(word)) err(`${q.n}: key does not contain ${q.keyword}`);
      const min = key.replace(/\([^)]*\)/g, '').split(/[|\s]+/).filter(Boolean).length;
      if (min < 3 || min > 6) err(`${q.n}: shortest answer has ${min} words`);
    }
  }
  if (p.type === 'listening-matching' && p.tasks.flatMap((t) => t.questions).join() !== ns.join()) err('tasks do not cover the questions');
  if ('audio' in p) {
    for (const a of p.audio) if (!media[a]) err(`audio ${a} is not listed in media.json`);
    if (!p.transcript) err('no transcript');
  }
}

function checkTest(t: Test) {
  const errors: string[] = [];
  for (const p of t.parts) checkPart(p, (m) => errors.push(`${p.id}: ${m}`));
  const rue = t.parts.filter((p) => p.paper === 'rue');
  const lis = t.parts.filter((p) => p.paper === 'listening');
  const marks = (ps: Part[]) => ps.reduce((s, p) => s + p.questions.length * MARKS[p.type], 0);
  if (t.kind === 'exam') {
    for (const [type, n] of Object.entries(RUE)) if (rue.find((p) => p.type === type)?.questions.length !== n) errors.push(`${type}: expected ${n} questions`);
    if (marks(rue) !== 78) errors.push(`Reading and Use of English: ${marks(rue)} marks instead of 78`);
    if (lis.length && marks(lis) !== 30) errors.push(`Listening: ${marks(lis)} marks instead of 30`);
  }
  for (const img of t.speaking?.part2.flatMap((p) => p.images) ?? []) if (!media[img]) errors.push(`image ${img} is not listed in media.json`);
  console.log(`${errors.length ? 'FAIL' : 'ok  '} ${t.id.padEnd(5)} ${t.title}: ${rue.length ? `RUE ${marks(rue)} marks` : ''} ${lis.length ? `Listening ${marks(lis)}` : ''} ${t.kind === 'grammar' ? `${t.parts.reduce((s, p) => s + p.questions.length, 0)} questions` : ''} ${t.writing ? `writing (${t.writing.samples.length} samples)` : ''} ${t.speaking ? 'speaking' : ''}`);
  return errors;
}

let failed = false;
const ids = new Set<string>();
for (const file of readdirSync(root + 'content').filter((f) => f.endsWith('.json') && f !== 'media.json')) {
  const raw = JSON.parse(readFileSync(`${root}content/${file}`, 'utf8'));
  if (only.length && !only.includes(raw.id)) continue;
  const res = testSchema.safeParse(raw);
  const errors = res.success ? checkTest(res.data) : res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  if (!res.success) console.log(`FAIL ${file}: does not match the schema`);
  else for (const p of res.data.parts) for (const q of p.questions) {
    const id = questionId(p.id, q.n);
    if (ids.has(id)) errors.push(`duplicate id ${id}`);
    ids.add(id);
  }
  for (const e of errors.slice(0, 40)) console.log('     ' + e);
  failed ||= errors.length > 0;
}
for (const [key, path] of Object.entries(media)) if (!existsSync(root + path)) { console.log(`FAIL media ${key}: ${path} is missing`); failed = true; }
console.log(`${ids.size} questions`);
process.exit(failed ? 1 : 0);
