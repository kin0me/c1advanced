export const EXAM_DAY = '2027-03-02';
export const TIME_ZONE = 'Europe/Zurich';
const DAY = 86_400_000;

/** Calendar day in the user's time zone, as YYYY-MM-DD. */
export const localDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(d);
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY);
export const addDays = (day: string, n: number) => new Date(utc(day) + n * DAY).toISOString().slice(0, 10);
export const monday = (day: string) => addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7));
export const showDay = (day: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(utc(day));

export const MOCKS = [
  { testId: 'a1t1', from: '2027-01-02', to: '2027-01-10', title: 'Diagnostic: Reading and Use of English', full: false },
  { testId: 's1', from: '2027-01-30', to: '2027-01-31', title: 'Full mock exam 1', full: true },
  { testId: 'a4t4', from: '2027-02-13', to: '2027-02-14', title: 'Reading and Use of English mock', full: false },
  { testId: 's2', from: '2027-02-20', to: '2027-02-21', title: 'Full mock exam 2', full: true },
] as const;

export interface Goal { id: 'daily' | 'writing' | 'speaking' | 'listening'; label: string; target: number; href: string }
/** Weekly targets: more writing in the middle of the preparation, lighter work in the last week. */
export function weeklyGoals(today: string): Goal[] {
  const left = daysBetween(today, EXAM_DAY);
  if (left < 0) return [];
  const last = left <= 7;
  return [
    { id: 'daily', label: '15-minute sessions', target: last ? 4 : 5, href: '/practice' },
    { id: 'writing', label: 'Writing tasks', target: last ? 1 : left <= 42 ? 2 : 1, href: '/writing' },
    { id: 'speaking', label: 'Speaking recordings', target: last ? 2 : 3, href: '/speaking' },
  ];
}
