import { MARKS, questionId, type Part, type Question } from './content-schema.ts';
import type { ScalePaper } from './scale.ts';

export type ExamPaper = 'rue' | 'writing' | 'listening';
export const PAPER_MINUTES: Record<ExamPaper, number> = { rue: 90, writing: 90, listening: 40 };
export const PAPER_NAME: Record<ExamPaper, string> = { rue: 'Reading and Use of English', writing: 'Writing', listening: 'Listening' };

export interface Highlight { id: string; block: string; start: number; end: number; text: string; note?: string }
export interface SessionState {
  /** Practice of one whole part: its id. */
  part?: string;
  /** Time of the last change, to tell the newer of two copies. */
  at?: number;
  values: Record<string, string>;
  guessed?: Record<string, boolean>;
  /** Milliseconds spent on each question. */
  times?: Record<string, number>;
  /** First answer given, to see when a right answer was changed. */
  first?: Record<string, string>;
  highlights?: Highlight[];
  writing?: { part1: string; part2: string; choice: string };
  /** Listening: index of the recording being played. */
  track?: number;
}
export interface SessionResult {
  score: number; max: number;
  papers?: Partial<Record<ScalePaper, { score: number; max: number; scale: number }>>;
}

/** Everything the browser may see before the answer is given. */
export interface PublicQuestion { id: string; n: string; max: number; stem?: string; options?: string[]; word?: string; lead?: string; keyword?: string; before?: string; after?: string; prompt?: string; hint?: string; open?: boolean }
export interface PublicPart {
  id: string; paper: Part['paper']; number: number; type: Part['type']; title?: string; intro?: string; prompt?: string; text?: string;
  sections?: { letter: string; heading?: string; text: string }[];
  options?: { letter: string; heading?: string; text: string }[];
  contexts?: string[]; tasks?: { prompt: string; options: string[]; questions: string[] }[]; audio?: string[]; bank?: string[];
  questions: PublicQuestion[];
}

const SAFE_QUESTION = ['stem', 'options', 'word', 'lead', 'keyword', 'before', 'after', 'prompt', 'hint', 'open'] as const;
const SAFE_PART = ['title', 'intro', 'prompt', 'text', 'sections', 'options', 'contexts', 'tasks', 'audio', 'bank'] as const;

const pick = (from: Record<string, unknown>, keys: readonly string[]) => Object.fromEntries(keys.filter((k) => from[k] != null).map((k) => [k, from[k]]));

/** Allow-list: a new field never reaches the browser by accident. */
export function publicPart(partId: string, part: Pick<Part, 'paper' | 'number' | 'type'>, body: Record<string, unknown>, questions: Question[]): PublicPart {
  return {
    id: partId, paper: part.paper, number: part.number, type: part.type, ...pick(body, SAFE_PART),
    questions: questions.map((q) => ({ id: questionId(partId, q.n), n: q.n, max: MARKS[part.type], ...pick(q as unknown as Record<string, unknown>, SAFE_QUESTION) })),
  };
}

/** What the browser receives once a question has been answered. */
export interface Checked {
  id: string; value: string; score: number; max: number; correct: boolean; guessed: boolean; overridden: boolean; note?: string;
  solution: string; answer: string; explanation: string; evidence?: string; topics: string[]; selfCheck?: boolean;
}

export const PART_NAMES: Record<Part['type'], string> = {
  'mc-cloze': 'Multiple-choice cloze', 'open-cloze': 'Open cloze', 'word-formation': 'Word formation', transformation: 'Key word transformations',
  'reading-mc': 'Multiple choice', 'cross-text': 'Cross-text multiple matching', 'gapped-text': 'Gapped text', 'multiple-matching': 'Multiple matching',
  'listening-mc': 'Multiple choice', 'sentence-completion': 'Sentence completion', 'listening-matching': 'Multiple matching', grammar: 'Grammar',
};
