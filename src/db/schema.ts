import { boolean, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { PartType, Question, SpeakingSet, WritingSet } from '../lib/content-schema.ts';
import type { ExamPaper, SessionResult, SessionState } from '../lib/session.ts';
import type { Topic } from '../lib/topics.ts';

const at = (name: string) => timestamp(name, { withTimezone: true });

export const tests = pgTable('tests', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  kind: text('kind').$type<'exam' | 'grammar' | 'extra' | 'ai'>().notNull(),
  /** Hidden from practice until the mock exam has been taken. */
  reserved: boolean('reserved').notNull().default(false),
  position: integer('position').notNull(),
  notes: text('notes'),
  writing: jsonb('writing').$type<WritingSet>(),
  speaking: jsonb('speaking').$type<SpeakingSet>(),
});

export const parts = pgTable('parts', {
  id: text('id').primaryKey(),
  testId: text('test_id').notNull().references(() => tests.id, { onDelete: 'cascade' }),
  paper: text('paper').$type<'rue' | 'listening' | 'grammar'>().notNull(),
  number: integer('number').notNull(),
  type: text('type').$type<PartType>().notNull(),
  title: text('title'),
  /** Everything except the questions. */
  body: jsonb('body').$type<Record<string, unknown>>().notNull(),
}, (t) => [index('parts_test').on(t.testId)]);

export const questions = pgTable('questions', {
  id: text('id').primaryKey(),
  partId: text('part_id').notNull().references(() => parts.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  data: jsonb('data').$type<Question>().notNull(),
  topics: text('topics').array().$type<Topic[]>().notNull(),
}, (t) => [index('questions_part').on(t.partId)]);

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  mode: text('mode').$type<'practice' | 'review' | 'daily' | 'targeted' | 'exam'>().notNull(),
  title: text('title').notNull(),
  testId: text('test_id'),
  paper: text('paper').$type<ExamPaper>(),
  /** Papers of one full mock exam share a group. */
  groupId: uuid('group_id'),
  questionIds: jsonb('question_ids').$type<string[]>().notNull(),
  state: jsonb('state').$type<SessionState>().notNull(),
  startedAt: at('started_at').notNull().defaultNow(),
  endsAt: at('ends_at'),
  submittedAt: at('submitted_at'),
  result: jsonb('result').$type<SessionResult>(),
}, (t) => [index('sessions_started').on(t.startedAt)]);

export const answers = pgTable('answers', {
  sessionId: uuid('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
  questionId: text('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  value: text('value').notNull(),
  score: integer('score').notNull(),
  max: integer('max').notNull(),
  correct: boolean('correct').notNull(),
  guessed: boolean('guessed').notNull().default(false),
  /** Marked right by hand ("My answer should be accepted"). */
  overridden: boolean('overridden').notNull().default(false),
  /** The first answer was right and was changed to a wrong one. */
  changedFromRight: boolean('changed_from_right').notNull().default(false),
  timeMs: integer('time_ms').notNull().default(0),
  createdAt: at('created_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.sessionId, t.questionId] }), index('answers_question').on(t.questionId), index('answers_created').on(t.createdAt)]);

export const reviews = pgTable('reviews', {
  questionId: text('question_id').primaryKey().references(() => questions.id, { onDelete: 'cascade' }),
  step: integer('step').notNull(),
  dueAt: at('due_at').notNull(),
});

export const vocab = pgTable('vocab', {
  id: uuid('id').primaryKey().defaultRandom(),
  word: text('word').notNull(),
  sentence: text('sentence').notNull().default(''),
  source: text('source').notNull().default(''),
  note: text('note').notNull().default(''),
  step: integer('step').notNull().default(0),
  /** null = learnt */
  dueAt: at('due_at').defaultNow(),
  createdAt: at('created_at').notNull().defaultNow(),
});

export interface WritingFeedback {
  content?: number; communicative?: number; organisation?: number; language?: number;
  comments?: Record<string, string>;
  strengths?: string[]; improvements?: string[];
  /** Absent until the second job, which looks for errors, is done. */
  errors?: LanguageError[];
}
export interface LanguageError { quote: string; correction: string; explanation: string; topic: Topic }
export const writings = pgTable('writings', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').references(() => sessions.id, { onDelete: 'set null' }),
  testId: text('test_id'),
  taskN: text('task_n'),
  genre: text('genre').notNull(),
  prompt: text('prompt').notNull(),
  text: text('text').notNull(),
  createdAt: at('created_at').notNull().defaultNow(),
  feedback: jsonb('feedback').$type<WritingFeedback>(),
  /** Scripts marked by Cambridge, used to measure the AI marker. */
  examiner: jsonb('examiner').$type<{ content: number; communicative: number; organisation: number; language: number }>(),
});

export interface SpeakingFeedback { grammar: number; vocabulary: number; discourse: number; comments: Record<string, string>; errors: LanguageError[]; betterPhrases: { said: string; better: string }[] }
export const recordings = pgTable('recordings', {
  id: uuid('id').primaryKey().defaultRandom(),
  testId: text('test_id'),
  task: text('task').notNull(),
  prompt: text('prompt').notNull(),
  /** null once the audio has been deleted (after 30 days). */
  blobKey: text('blob_key'),
  seconds: real('seconds').notNull(),
  transcript: text('transcript'),
  feedback: jsonb('feedback').$type<SpeakingFeedback>(),
  selfMarks: jsonb('self_marks').$type<{ pronunciation?: number; interaction?: number }>(),
  createdAt: at('created_at').notNull().defaultNow(),
});

export const aiJobs = pgTable('ai_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: text('kind').$type<'writing-marks' | 'writing-errors' | 'transcribe' | 'speaking' | 'generate' | 'verify'>().notNull(),
  /** Id of the writing, the recording or the generated part. */
  target: text('target').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
  status: text('status').$type<'queued' | 'running' | 'done' | 'failed'>().notNull().default('queued'),
  attempts: integer('attempts').notNull().default(0),
  error: text('error'),
  runAfter: at('run_after').notNull().defaultNow(),
  createdAt: at('created_at').notNull().defaultNow(),
  finishedAt: at('finished_at'),
  durationMs: integer('duration_ms'),
}, (t) => [index('ai_jobs_queue').on(t.status, t.runAfter)]);

/** Small values: worker heartbeat, last activity, finished plan tasks. */
export const settings = pgTable('settings', { key: text('key').primaryKey(), value: jsonb('value').notNull(), updatedAt: at('updated_at').notNull().defaultNow() });
