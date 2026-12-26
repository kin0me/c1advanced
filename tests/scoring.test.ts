import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { testSchema, type Question } from '../src/lib/content-schema';
import { expandKey, scoreAnswer } from '../src/lib/scoring';
import { grade, overall, toScale } from '../src/lib/scale';
import { nextReview } from '../src/lib/srs';
import { countExamWords, countWords } from '../src/lib/text';
import { topicStats } from '../src/lib/weakness';

const t = (keyword: string, key: string[]) => ({ n: '25', lead: '', keyword, before: '', after: '', key, topics: ['passive'], explanation: '-' }) as Question;
const s = (q: Question, v: string) => scoreAnswer('transformation', q, v).score;

describe('key word transformations', () => {
  const nearly = t('NEARLY', ['does not earn|nearly so/as', 'does not make|nearly so/as']);
  it('accepts every wording of the key and contractions', () => {
    for (const v of ['does not earn nearly as', "doesn't earn nearly so", 'Doesn’t make  nearly as ', 'does not make nearly so.']) expect(s(nearly, v)).toBe(2);
  });
  it('gives one mark for one right half', () => {
    expect(s(nearly, 'does not earn nearly the')).toBe(1);
    expect(s(nearly, 'is not earning nearly as')).toBe(1);
    expect(s(nearly, 'is not earning nearly the')).toBe(0);
  });
  it('requires the key word, unchanged, and three to six words', () => {
    expect(s(nearly, 'does not earn almost as')).toBe(0);
    expect(s(nearly, 'nearly as')).toBe(0);
    expect(s(nearly, 'does not earn nearly as much as he')).toBe(0);
  });
  it("reads 's and 'd in both ways", () => {
    const highest = t('THE', ['the highest|(that/which) it has ever']);
    for (const v of ["the highest it's ever", 'the highest that it has ever', 'the highest it has ever']) expect(s(highest, v)).toBe(2);
    expect(s(t('BEEN', ["had not been|for joe's"]), "hadn't been for Joe's")).toBe(2);
    expect(s(t('BETTER', ['you had better|not tell']), "you'd better not tell")).toBe(2);
  });
  it('expands optional words and alternatives', () => {
    expect(expandKey('(that/which) it has').sort()).toEqual(['it has', 'that it has', 'which it has']);
    expect(expandKey('in (the) light of').length).toBe(2);
  });
});

describe('content', () => {
  const tests = ['content', 'examples'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.json') && f !== 'media.json').map((f) => testSchema.parse(JSON.parse(readFileSync(`${d}/${f}`, 'utf8')))));
  it('gives full marks to its own answer key, and none to an empty answer', () => {
    for (const test of tests) for (const p of test.parts) for (const q of p.questions) {
      const values = 'keyword' in q ? q.key.flatMap((k) => k.split('|').map(expandKey).reduce((a, b) => a.flatMap((x) => b.map((y) => `${x} ${y}`))))
        .filter((v) => countExamWords(v) <= 6) : 'answer' in q ? [q.answer] : q.answers;
      expect(values.length, `${p.id}-${q.n}`).toBeGreaterThan(0);
      for (const v of values) expect(scoreAnswer(p.type, q, v), `${p.id}-${q.n}: ${v}`).toMatchObject({ correct: true });
      expect(scoreAnswer(p.type, q, ' ').score).toBe(0);
    }
  });
});

describe('Cambridge scale', () => {
  it('hits the official anchor points', () => {
    expect([32, 43].map((x) => toScale('reading', x))).toEqual([180, 200]);
    expect([16, 23].map((x) => toScale('useOfEnglish', x))).toEqual([180, 200]);
    expect([24, 34].map((x) => toScale('writing', x))).toEqual([180, 200]);
    expect([18, 26].map((x) => toScale('listening', x))).toEqual([180, 200]);
    expect([45, 66].map((x) => toScale('speaking', x))).toEqual([180, 200]);
    expect([toScale('reading', 0), toScale('reading', 50)]).toEqual([142, 210]);
  });
  it('gives the right grades', () => {
    expect([179, 180, 192, 193, 199, 200].map((x) => grade(x).grade)).toEqual(['Level B2', 'C', 'C', 'B', 'B', 'A']);
    expect(overall([180, 190, 200, 185, 186])).toBe(188);
  });
});

describe('repeated mistakes', () => {
  const at = (i: number) => new Date(2027, 0, i + 1);
  const run = (marks: string) => topicStats([...marks].map((c, i) => ({ topics: ['passive'], correct: c === '1', at: at(i) })))[0]!;
  it('needs three errors in the last ten answers', () => {
    expect(run('0011').weak).toBe(false);
    expect(run('00110').weak).toBe(true);
    expect(run('0001111111111').weak).toBe(false);
  });
});

describe('spaced repetition', () => {
  const now = new Date('2027-01-10T12:00:00Z'); const days = (r: { dueAt: Date } | null) => r && (r.dueAt.getTime() - now.getTime()) / 86_400_000;
  it('comes back after 1, 3, 7 and 16 days, then stops', () => {
    let r = nextReview(null, false, now); const seen = [days(r)];
    for (let i = 0; i < 3; i++) { r = nextReview({ ...r!, dueAt: now }, true, now); seen.push(days(r)); }
    expect(seen).toEqual([1, 3, 7, 16]);
    expect(nextReview({ ...r!, dueAt: now }, true, now)).toBeNull();
    expect(nextReview({ step: 3, dueAt: now }, false, now)).toMatchObject({ step: 0 });
    expect(nextReview(null, true, now)).toBeNull();
  });
  it('ignores a right answer given long before the due date', () => {
    const r = { step: 1, dueAt: new Date('2027-01-13T12:00:00Z') };
    expect(nextReview(r, true, now)).toEqual(r);
  });
});

it('counts words like the exam', () => {
  expect(countWords(' It’s a well-known fact – really. ')).toBe(5);
  expect(countExamWords("it's ever")).toBe(3);
  expect(countExamWords("for Joe's")).toBe(2);
  expect(countExamWords("can't have")).toBe(2);
});
