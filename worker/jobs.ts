import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Db } from '../src/db/index.ts';
import { aiJobs, answers, parts, questions, recordings, tests, writings, type WritingFeedback } from '../src/db/schema.ts';
import { questionId, type Question } from '../src/lib/content-schema.ts';
import { TEACHABLE, TOPICS, topicLabel, type Topic } from '../src/lib/topics.ts';
import { normalise } from '../src/lib/text.ts';
import { topicStats } from '../src/lib/weakness.ts';
import { CORRECTOR, errorsShape, exercisesShape, jsonSchema, MARKER, marksShape, SOLVER, solvedShape, SPEAKING, speakingShape, WRITER } from './prompts.ts';
import type { Ask } from './relay.ts';

export type Job = typeof aiJobs.$inferSelect;
export interface Tools { db: Db; ask: Ask; transcribe: (blobKey: string) => Promise<string> }

const mergeFeedback = (db: Db, id: string, part: Partial<WritingFeedback>) =>
  db.update(writings).set({ feedback: sql`coalesce(${writings.feedback}, '{}'::jsonb) || ${JSON.stringify(part)}::jsonb` }).where(eq(writings.id, id));
const candidate = (text: string) => `<candidate>\n${text.replace(/<\/?candidate>/g, '')}\n</candidate>`;

async function writingJob({ db, ask }: Tools, job: Job) {
  const [w] = await db.select().from(writings).where(eq(writings.id, job.target));
  if (!w) return;
  if (job.kind === 'writing-marks') {
    const task = w.prompt || 'The task is not available. Judge Content as if the text fulfilled it.';
    await mergeFeedback(db, w.id, await ask({ system: MARKER, user: `Type of text: ${w.genre}\n\nTask:\n${task}\n\n${candidate(w.text)}`, name: marksShape, schema: jsonSchema(marksShape) }));
  } else {
    const { errors } = await ask({ system: CORRECTOR, user: candidate(w.text), name: errorsShape, schema: jsonSchema(errorsShape) });
    // An "error" that is not in the text, or that changes nothing, is an invention of the model.
    await mergeFeedback(db, w.id, { errors: errors.filter((e) => w.text.includes(e.quote) && e.quote.trim() !== e.correction.trim()) });
  }
}

async function transcribeJob({ db, transcribe }: Tools, job: Job) {
  const [r] = await db.select().from(recordings).where(eq(recordings.id, job.target));
  if (!r?.blobKey) return;
  const transcript = (await transcribe(r.blobKey)).trim();
  await db.update(recordings).set({ transcript: transcript || '(No speech was recognised.)' }).where(eq(recordings.id, r.id));
  if (transcript.split(/\s+/).length >= 8) await db.insert(aiJobs).values({ kind: 'speaking', target: r.id });
  else await db.update(recordings).set({ feedback: { grammar: 0, vocabulary: 0, discourse: 0, comments: { grammar: 'Too little speech to assess.', vocabulary: 'Too little speech to assess.', discourse: 'Too little speech to assess.' }, errors: [], betterPhrases: [] } }).where(eq(recordings.id, r.id));
}
async function speakingJob({ db, ask }: Tools, job: Job) {
  const [r] = await db.select().from(recordings).where(eq(recordings.id, job.target));
  if (!r?.transcript) return;
  const user = `${r.task}\nLength: ${Math.round(r.seconds)} seconds, ${r.transcript.split(/\s+/).length} words.\nTask:\n${r.prompt}\n\n${candidate(r.transcript)}`;
  const f = await ask({ system: SPEAKING, user, name: speakingShape, schema: jsonSchema(speakingShape) });
  await db.update(recordings).set({ feedback: { ...f, errors: f.errors.filter((e) => r.transcript!.includes(e.quote)) } }).where(eq(recordings.id, r.id));
}

type Draft = { prompt: string; options: string[]; answers: string[]; explanation: string };
const readable = (q: Question) => ('prompt' in q ? q.prompt : 'lead' in q ? `${q.lead} (${q.keyword}) ${q.before} ___ ${q.after}` : 'word' in q ? `Word formation from ${q.word}` : '');

async function generateJob({ db, ask }: Tools, job: Job) {
  const topic = job.target as Topic;
  if (!TEACHABLE.includes(topic)) return;
  const mistakes = await db.select({ value: answers.value, data: questions.data }).from(answers).innerJoin(questions, eq(questions.id, answers.questionId))
    .where(and(eq(answers.correct, false), sql`${topic} = any(${questions.topics})`)).orderBy(desc(answers.createdAt)).limit(6);
  const examples = mistakes.map(({ value, data }) => {
    const right = 'answers' in data ? data.answers[0] : 'key' in data ? data.key[0]!.replace('|', ' ') : 'options' in data ? data.options['ABCD'.indexOf(data.answer)] : '';
    const given = 'options' in data && 'answer' in data ? data.options['ABCD'.indexOf(value)] ?? '' : value;
    return `- ${readable(data)} Right: ${right}. The learner answered: ${given || 'nothing'}. ${data.explanation}`;
  }).join('\n');
  const { questions: drafts } = await ask({ system: WRITER, user: `Topic: ${topicLabel(topic)} (${TOPICS[topic].group})\n\nRecent mistakes of the learner:\n${examples || '- none recorded'}`, name: exercisesShape, schema: jsonSchema(exercisesShape) });
  const usable = drafts.filter((d) => d.prompt.includes('___') && (d.options.length === 0 || (d.options.length === 4 && new Set(d.options.map(normalise)).size === 4 && d.options.includes(d.answers[0]!))));
  if (usable.length < 3) throw new Error('Too few usable questions');
  await db.insert(aiJobs).values({ kind: 'verify', target: topic, payload: { questions: usable } });
}

/** Keeps a question only if a second, blind attempt finds the same single answer. */
export function keepVerified(drafts: Draft[], solutions: { n: number; answer: string; otherCorrectAnswers: string[]; sound: boolean }[]): Draft[] {
  return drafts.flatMap((d, i) => {
    const s = solutions.find((x) => x.n === i + 1);
    if (!s?.sound || !d.answers.some((a) => normalise(a) === normalise(s.answer))) return [];
    const others = s.otherCorrectAnswers.filter((o) => o.trim() && !d.answers.some((a) => normalise(a) === normalise(o)));
    if (d.options.length) return others.some((o) => d.options.some((x) => normalise(x) === normalise(o))) ? [] : [{ ...d, answers: [d.answers[0]!] }];
    // A typed gap with many answers does not test the topic; one or two more are simply accepted.
    return others.length > 2 ? [] : [{ ...d, answers: [...d.answers, ...others] }];
  });
}
async function verifyJob({ db, ask }: Tools, job: Job) {
  const topic = job.target as Topic, drafts = (job.payload as { questions: Draft[] }).questions;
  const user = drafts.map((d, i) => `${i + 1}. ${d.prompt}${d.options.length ? `\nOptions: ${d.options.join(' / ')}` : ''}`).join('\n\n');
  const { solutions } = await ask({ system: SOLVER, user, name: solvedShape, schema: jsonSchema(solvedShape) });
  const kept = keepVerified(drafts, solutions);
  if (kept.length < 3) { // Start again with a new set, a few times at most.
    const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(aiJobs).where(and(eq(aiJobs.kind, 'generate'), eq(aiJobs.target, topic), sql`${aiJobs.createdAt} > now() - interval '12 hours'`));
    if (n!.n < 3) await db.insert(aiJobs).values({ kind: 'generate', target: topic });
    return;
  }
  await db.insert(tests).values({ id: 'ai', title: 'Made for you', kind: 'ai', position: 90, notes: null }).onConflictDoNothing();
  const partId = `ai-${job.id.slice(0, 8)}`;
  await db.insert(parts).values({ id: partId, testId: 'ai', paper: 'grammar', number: Math.floor(Date.now() / 1000) - 1_700_000_000, type: 'grammar', title: topicLabel(topic), body: { title: topicLabel(topic), intro: 'Written by AI from your own mistakes.' } }).onConflictDoNothing();
  await db.insert(questions).values(kept.map((d, i) => {
    const data: Question = { n: String(i + 1), prompt: d.prompt, answers: d.answers, topics: [topic], explanation: d.explanation, ...(d.options.length ? { options: d.options } : {}) };
    return { id: questionId(partId, data.n), partId, position: i, data, topics: [topic] };
  })).onConflictDoNothing();
}

export const RUN: Record<Job['kind'], (t: Tools, j: Job) => Promise<void>> = { 'writing-marks': writingJob, 'writing-errors': writingJob, transcribe: transcribeJob, speaking: speakingJob, generate: generateJob, verify: verifyJob };

/** Takes the oldest job that is due. A job left "running" by a crash is taken again after 15 minutes. */
export async function claim(db: Db): Promise<Job | null> {
  await db.update(aiJobs).set({ status: 'queued' }).where(and(eq(aiJobs.status, 'running'), sql`${aiJobs.runAfter} < now() - interval '15 minutes'`));
  const [job] = await db.update(aiJobs).set({ status: 'running', runAfter: new Date(), attempts: sql`${aiJobs.attempts} + 1` })
    .where(eq(aiJobs.id, sql`(select id from ${aiJobs} where ${aiJobs.status} = 'queued' and ${aiJobs.runAfter} <= now() order by ${aiJobs.createdAt} limit 1 for update skip locked)`)).returning();
  return job ?? null;
}

/** Repeated mistakes: prepares one new set for each weak topic that has no unfinished set. Three topics a night at most. */
export async function planTargeted(db: Db): Promise<Topic[]> {
  const rows = await db.select({ topics: questions.topics, correct: answers.correct, guessed: answers.guessed, at: answers.createdAt }).from(answers).innerJoin(questions, eq(questions.id, answers.questionId));
  const texts = await db.select({ f: writings.feedback, at: writings.createdAt }).from(writings).where(and(sql`${writings.examiner} is null`, isNotNull(writings.feedback)));
  const events = [...rows.map((r) => ({ topics: r.topics, correct: r.correct && !r.guessed, at: r.at })), ...texts.flatMap((t) => (t.f?.errors ?? []).map((e) => ({ topics: [e.topic], correct: false, at: t.at })))];
  const weak = topicStats(events).filter((s) => s.weak && TEACHABLE.includes(s.topic)).map((s) => s.topic);
  if (!weak.length) return [];
  const open = new Set([
    ...(await db.select({ t: aiJobs.target }).from(aiJobs).where(and(inArray(aiJobs.kind, ['generate', 'verify']), inArray(aiJobs.status, ['queued', 'running'])))).map((r) => r.t),
    ...(await db.select({ t: sql<string>`${questions.topics}[1]` }).from(questions).innerJoin(parts, eq(parts.id, questions.partId)).leftJoin(answers, eq(answers.questionId, questions.id)).where(and(eq(parts.testId, 'ai'), sql`${answers.questionId} is null`))).map((r) => r.t),
  ]);
  const chosen = weak.filter((t) => !open.has(t)).slice(0, 3);
  if (chosen.length) await db.insert(aiJobs).values(chosen.map((target) => ({ kind: 'generate' as const, target })));
  return chosen;
}

/** Marks the scripts that Cambridge has already marked, to measure the AI marker. Returns how many are queued. */
export async function planCalibration(db: Db): Promise<number> {
  const scripts = await db.select({ id: writings.id }).from(writings).where(isNotNull(writings.examiner));
  if (scripts.length) await db.insert(aiJobs).values(scripts.map((s) => ({ kind: 'writing-marks' as const, target: s.id })));
  return scripts.length;
}
