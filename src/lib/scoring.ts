import { MARKS, type PartType, type Question } from './content-schema.ts';
import { countExamWords, normalise, readings } from './text.ts';

export interface Score { score: number; max: number; correct: boolean; note?: string }

/** "nearly so/as (much)" → every accepted wording. */
export function expandKey(pattern: string): string[] {
  const tokens = pattern.trim().match(/\([^)]*\)|\S+/g) ?? [];
  return tokens.reduce<string[]>((acc, token) => {
    const optional = token.startsWith('(');
    const inner = optional ? token.slice(1, -1) : token;
    const choices = inner.split('/').filter(Boolean);
    if (optional) choices.push('');
    return acc.flatMap((t) => choices.map((c) => [t, c].filter(Boolean).join(' ')));
  }, ['']);
}

function scoreTransformation(q: Extract<Question, { keyword: string }>, value: string): Omit<Score, 'max'> {
  const words = countExamWords(value);
  if (!words) return { score: 0, correct: false };
  const user = readings(value);
  const keyword = normalise(q.keyword);
  if (!normalise(value).split(' ').includes(keyword)) return { score: 0, correct: false, note: `You must use the word ${q.keyword} without changing it.` };
  if (words < 3 || words > 6) return { score: 0, correct: false, note: `Your answer has ${words} words. It must have between three and six.` };
  let best = 0;
  for (const key of q.key) {
    const [first, second] = key.split('|').map((half) => expandKey(half).flatMap(readings)) as [string[], string[]];
    for (const u of user) {
      if (first.some((a) => u.startsWith(a + ' ') && second.includes(u.slice(a.length + 1)))) return { score: 2, correct: true };
      if (first.some((a) => u === a || u.startsWith(a + ' ')) || second.some((b) => u === b || u.endsWith(' ' + b))) best = 1;
    }
  }
  return { score: best, correct: false, note: best ? 'One half is right: 1 mark out of 2.' : undefined };
}

export function scoreAnswer(type: PartType, q: Question, value: string | undefined | null): Score {
  const max = MARKS[type];
  const v = (value ?? '').trim();
  if (!v) return { score: 0, max, correct: false };
  if ('keyword' in q) return { max, ...scoreTransformation(q, v) };
  const correct = 'answer' in q ? v.toUpperCase() === q.answer : readings(v).some((u) => q.answers.some((a) => readings(a).includes(u)));
  return { score: correct ? max : 0, max, correct };
}

/** What to show as the right answer. */
export function solution(q: Question): string {
  if ('keyword' in q) return q.key.map((k) => k.replace('|', ' ')).join('  or  ');
  if ('answer' in q) return 'options' in q && q.options ? `${q.answer}  ${q.options['ABCDEFGH'.indexOf(q.answer)]}` : q.answer;
  return q.answers.join(' / ');
}
