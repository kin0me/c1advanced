import { globSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (f: string) => readFileSync(f, 'utf8');
/** Reachable without the user's account, on purpose. */
const OPEN = ['src/app/no-access/page.tsx', 'src/app/sign-in/route.ts', 'src/app/callback/route.ts'];

const pages = globSync('src/app/**/page.tsx').filter((f) => !OPEN.includes(f));
const routes = globSync('src/app/**/route.ts').filter((f) => !OPEN.includes(f));
test('there is something to check', () => { expect(pages.length).toBeGreaterThan(10); expect(routes.length).toBeGreaterThan(1); });

test.each(pages)('page %s checks the user first', (file) => {
  const body = read(file).split(/export default async function \w+\([\s\S]*?\) \{\n/)[1];
  expect(body?.trimStart().startsWith('await requireUser();')).toBe(true);
});
test.each(routes)('route %s checks the user first', (file) => {
  const handlers = read(file).split(/export async function (?:GET|POST|PUT|PATCH|DELETE)\([\s\S]*?\) \{\n/).slice(1);
  expect(handlers.length).toBeGreaterThan(0);
  for (const h of handlers) expect(h).toMatch(/^\s*const denied = await denyApi\(\);\n\s*if \(denied\) return denied;/);
});
test.each(globSync('src/**/*.{ts,tsx}').filter((f) => /^\s*['"]use server['"]/m.test(read(f))))('actions in %s check the user first', (file) => {
  const actions = [...read(file).matchAll(/export async function (\w+)\(.*\) \{\s*([^\n]*)/g)];
  expect(actions.length).toBe([...read(file).matchAll(/^export /gm)].length);
  for (const [, name, first] of actions) if (name !== 'signOutAction') expect(`${name}: ${first}`).toMatch(/: await requireUser\(\);/);
});
