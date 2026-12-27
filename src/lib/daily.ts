import type { PartType } from './content-schema.ts';

export const DAILY_MINUTES = 15;
/** Different exercises in every daily session, whatever else is due. */
export const MIN_EXERCISES = 2;

/** Seconds per question, reading included, before the learner's own pace is known. */
const SECONDS: Record<PartType, number> = {
  'mc-cloze': 25, 'open-cloze': 25, 'word-formation': 25, transformation: 45, 'reading-mc': 80, 'cross-text': 90, 'gapped-text': 80,
  'multiple-matching': 45, 'listening-mc': 45, 'sentence-completion': 45, 'listening-matching': 45, grammar: 25,
};
/** The default counts as this many answers, so that a few quick ones do not change the plan much. */
const WEIGHT = 8;

export type Pace = Partial<Record<PartType, { answers: number; seconds: number }>>;
/** Average, not median: answers checked together have all their time on the first one. */
export const secondsPer = (type: PartType, pace: Pace) => {
  const own = pace[type];
  return (SECONDS[type] * WEIGHT + (own?.seconds ?? 0)) / (WEIGHT + (own?.answers ?? 0));
};

const SHORT: PartType[] = ['mc-cloze', 'open-cloze', 'word-formation', 'transformation'];
const READING: PartType[] = ['reading-mc', 'cross-text', 'gapped-text', 'multiple-matching'];
export const DAILY_TYPES = [...SHORT, ...READING];

export interface Candidate { id: string; type: PartType; questions: string[]; answered: number; lastAt: Date | null }

/**
 * Whole exercises, all of different types, until the session lasts about 15 minutes: a short one first,
 * then one text to read, then short ones. New exercises come first, then those done longest ago.
 * `planned` is the time, in seconds, already taken by reviews. `candidates` are in the order of the tests.
 */
export function pickExercises(candidates: Candidate[], pace: Pace, planned = 0): Candidate[] {
  const isNew = (c: Candidate) => c.answered * 2 < c.questions.length;
  const age = (c: Candidate) => (isNew(c) ? -1 : c.lastAt?.getTime() ?? 0);
  const done = (type: PartType) => candidates.filter((c) => c.type === type && !isNew(c)).length;
  // The next exercise of each type; the type practised least comes first.
  const next = DAILY_TYPES.flatMap((type) => candidates.filter((c) => c.type === type).sort((a, b) => age(a) - age(b)).slice(0, 1))
    .sort((a, b) => Number(isNew(b)) - Number(isNew(a)) || (isNew(a) ? done(a.type) - done(b.type) : age(a) - age(b)));
  const cost = (c: Candidate) => c.questions.length * secondsPer(c.type, pace);
  const target = DAILY_MINUTES * 60, picked: Candidate[] = [];
  let seconds = planned;
  const take = (group: PartType[], limit = Infinity) => {
    const found = next.find((c) => group.includes(c.type) && !picked.includes(c) && seconds + cost(c) <= limit);
    if (found) { picked.push(found); seconds += cost(found); }
    return !!found;
  };
  take(SHORT);
  // A long text only if it does not make the session much too long.
  take(READING, target * 1.2);
  while (picked.length < MIN_EXERCISES || seconds < target * 0.85) if (!take(SHORT) && !(picked.length < MIN_EXERCISES && take(READING))) break;
  return picked;
}
