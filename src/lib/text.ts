/** Text helpers shared by scoring and the interface. */
export const countWords = (s: string) => s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export const normalise = (s: string) =>
  s.normalize('NFKC').toLowerCase().replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ').replace(/^[\s"'.,;:!?]+|[\s".,;:!?]+$/g, '').trim();

const FIXED: [RegExp, string][] = [
  [/\bcan't\b/g, 'cannot'], [/\bcan not\b/g, 'cannot'], [/\bwon't\b/g, 'will not'], [/\bshan't\b/g, 'shall not'],
  [/n't\b/g, ' not'], [/'re\b/g, ' are'], [/'ve\b/g, ' have'], [/'ll\b/g, ' will'], [/\bi'm\b/g, 'i am'],
];
const AMBIGUOUS: Record<string, string[]> = { "'s": ["'s", ' is', ' has'], "'d": ["'d", ' had', ' would'] };
/** 's and 'd have several full forms, so one text can have several readings. */
export function readings(s: string): string[] {
  let base = normalise(s);
  for (const [re, to] of FIXED) base = base.replace(re, to);
  return base.split(' ').reduce<string[]>((acc, word) => {
    const forms = AMBIGUOUS[word.slice(-2)];
    const variants = forms ? forms.map((f) => word.slice(0, -2) + f) : [word];
    return acc.flatMap((t) => variants.map((v) => (t ? `${t} ${v}` : v)));
  }, ['']).slice(0, 81);
}

const PRONOUN_IS = /^(it|he|she|that|there|who|what|here|where|how|let)'s$/;
/** Cambridge counts a contraction as two words, except can't (= cannot). */
export function countExamWords(s: string): number {
  return normalise(s).split(' ').filter(Boolean).reduce((n, w) => {
    if (w === "can't") return n + 1;
    return n + (/(n't|'re|'ve|'ll|'d|'m)$/.test(w) || PRONOUN_IS.test(w) ? 2 : 1);
  }, 0);
}
