import { z } from 'zod';
import { TOPIC_IDS } from './topics.ts';

/**
 * Text conventions
 *   {12}      gap for question 12 (in gapped-text it stands alone in its paragraph)
 *   [[word]]  word that a question refers to: underlined on screen
 *   \n\n      new paragraph
 */
const common = {
  n: z.string().min(1),
  topics: z.array(z.enum(TOPIC_IDS)).min(1),
  explanation: z.string().min(1),
  /** Exact quote from the text (or transcript) that proves the answer. */
  evidence: z.string().optional(),
};
const letter = z.string().regex(/^[A-H]$/);

const choice = z.object({ ...common, stem: z.string().optional(), options: z.array(z.string()).min(3).max(4), answer: letter });
/** Letter chosen from a list shared by the whole part. */
const match = z.object({ ...common, stem: z.string().optional(), answer: letter });
const typed = z.object({ ...common, answers: z.array(z.string()).min(1) });
const formed = z.object({ ...common, word: z.string(), answers: z.array(z.string()).min(1) });
/**
 * key: "first half|second half", one mark each. "(x)" is optional, "a/b" are alternatives for one word,
 * "(a/b)" is an optional word with alternatives. Contractions need not be listed.
 */
const transform = z.object({
  ...common, lead: z.string(), keyword: z.string(), before: z.string(), after: z.string(),
  key: z.array(z.string().regex(/^[^|]+\|[^|]+$/)).min(1),
});
const grammar = z.object({
  ...common, prompt: z.string(), hint: z.string().optional(), options: z.array(z.string()).min(2).optional(), answers: z.array(z.string()).min(1),
  /** Whole-sentence answers can be worded in several ways: a miss is offered for self-checking. */
  open: z.boolean().optional(),
});

const base = { id: z.string().regex(/^[a-z0-9-]+$/), number: z.number().int(), title: z.string().optional(), intro: z.string().optional() };
const section = z.object({ letter, heading: z.string().optional(), text: z.string() });
const audio = { audio: z.array(z.string()).min(1), transcript: z.string().optional() };

export const partSchema = z.discriminatedUnion('type', [
  z.object({ ...base, paper: z.literal('rue'), type: z.literal('mc-cloze'), text: z.string(), questions: z.array(choice) }),
  z.object({ ...base, paper: z.literal('rue'), type: z.literal('open-cloze'), text: z.string(), questions: z.array(typed) }),
  z.object({ ...base, paper: z.literal('rue'), type: z.literal('word-formation'), text: z.string(), questions: z.array(formed) }),
  z.object({ ...base, paper: z.literal('rue'), type: z.literal('transformation'), questions: z.array(transform) }),
  z.object({ ...base, paper: z.literal('rue'), type: z.literal('reading-mc'), text: z.string(), questions: z.array(choice) }),
  z.object({ ...base, paper: z.literal('rue'), type: z.literal('cross-text'), sections: z.array(section), prompt: z.string(), questions: z.array(match) }),
  z.object({ ...base, paper: z.literal('rue'), type: z.literal('gapped-text'), text: z.string(), options: z.array(section), questions: z.array(match) }),
  z.object({ ...base, paper: z.literal('rue'), type: z.literal('multiple-matching'), sections: z.array(section), prompt: z.string(), questions: z.array(match) }),
  z.object({ ...base, ...audio, paper: z.literal('listening'), type: z.literal('listening-mc'), contexts: z.array(z.string()).optional(), questions: z.array(choice) }),
  z.object({ ...base, ...audio, paper: z.literal('listening'), type: z.literal('sentence-completion'), text: z.string(), questions: z.array(typed) }),
  z.object({
    ...base, ...audio, paper: z.literal('listening'), type: z.literal('listening-matching'),
    tasks: z.array(z.object({ prompt: z.string(), options: z.array(z.string()).length(8), questions: z.array(z.string()) })).length(2),
    questions: z.array(match),
  }),
  z.object({
    ...base, paper: z.literal('grammar'), type: z.literal('grammar'), text: z.string().optional(), bank: z.array(z.string()).optional(),
    questions: z.array(grammar),
  }),
]);

const writingTask = z.object({
  n: z.string(), genre: z.enum(['essay', 'letter', 'email', 'proposal', 'report', 'review']),
  prompt: z.string(), notes: z.array(z.string()).optional(), notesTitle: z.string().optional(), opinions: z.array(z.string()).optional(),
});
export const writingSchema = z.object({
  id: z.string(), part1: writingTask, part2: z.array(writingTask).min(3),
  /** Scripts marked by Cambridge examiners, used to calibrate the AI marker. */
  samples: z.array(z.object({
    task: z.string(), genre: writingTask.shape.genre, text: z.string(), commentary: z.string(),
    /** Absent when the script answers an older version of the task that we do not have. */
    prompt: z.string().optional(),
    marks: z.object({ content: z.number(), communicative: z.number(), organisation: z.number(), language: z.number() }),
  })).default([]),
});
export const speakingSchema = z.object({
  id: z.string(), part1: z.array(z.string()),
  part2: z.array(z.object({ title: z.string(), instruction: z.string(), prompts: z.array(z.string()), images: z.array(z.string()), followUp: z.string() })),
  part3: z.object({ question: z.string(), prompts: z.array(z.string()), instruction: z.string(), decision: z.string() }),
  part4: z.array(z.string()),
});

export const testSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), title: z.string(), kind: z.enum(['exam', 'grammar', 'extra']),
  /** Hidden from practice mode until the mock exam has been taken. */
  reserved: z.boolean().default(false),
  order: z.number().int(), notes: z.string().optional(),
  parts: z.array(partSchema), writing: writingSchema.optional(), speaking: speakingSchema.optional(),
});

export type Test = z.infer<typeof testSchema>;
export type Part = z.infer<typeof partSchema>;
export type PartType = Part['type'];
export type Question = Part['questions'][number];
export type WritingSet = z.infer<typeof writingSchema>;
export type SpeakingSet = z.infer<typeof speakingSchema>;

/** Marks per question, as in the official paper. */
export const MARKS: Record<PartType, number> = {
  'mc-cloze': 1, 'open-cloze': 1, 'word-formation': 1, transformation: 2, 'reading-mc': 2, 'cross-text': 2, 'gapped-text': 2,
  'multiple-matching': 1, 'listening-mc': 1, 'sentence-completion': 1, 'listening-matching': 1, grammar: 1,
};
export const questionId = (partId: string, n: string) => `${partId}-${n}`;
