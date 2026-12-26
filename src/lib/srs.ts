/** Spaced repetition: a missed question comes back after 1, 3, 7, then 16 days. */
export const STEPS = [1, 3, 7, 16] as const;
const DAY = 86_400_000;
export interface Review { step: number; dueAt: Date }

/** Next review after an answer. `null` = nothing left to review. */
export function nextReview(current: Review | null, ok: boolean, now = new Date()): Review | null {
  if (!ok) return { step: 0, dueAt: new Date(now.getTime() + STEPS[0] * DAY) };
  if (!current) return null;
  // A right answer before the due date does not count: the point is to remember after a while.
  if (current.dueAt.getTime() > now.getTime() + DAY / 2) return current;
  const step = current.step + 1;
  return step >= STEPS.length ? null : { step, dueAt: new Date(now.getTime() + STEPS[step]! * DAY) };
}
