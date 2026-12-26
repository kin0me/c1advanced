import 'server-only';
import { getLogtoContext } from '@logto/next/server-actions';
import { redirect } from 'next/navigation';
import { cache } from 'react';

const need = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};
/** On Vercel, APP_URL may be left out: the production address is known. */
export const appUrl = () => (process.env.APP_URL || `https://${need('VERCEL_PROJECT_PRODUCTION_URL')}`).replace(/\/+$/, '');

export const logtoConfig = () => ({
  endpoint: need('LOGTO_ENDPOINT'), appId: need('LOGTO_APP_ID'), appSecret: need('LOGTO_APP_SECRET'), cookieSecret: need('LOGTO_COOKIE_SECRET'),
  baseUrl: appUrl(), cookieSecure: process.env.NODE_ENV === 'production',
});

export type Access = { status: 'ok' | 'anonymous' } | { status: 'denied'; userId: string };

/** The app has one user. Everybody else is refused, even with a valid Logto account. */
export const getAccess = cache(async (): Promise<Access> => {
  if (process.env.NODE_ENV === 'development' && process.env.DEV_NO_AUTH === '1') return { status: 'ok' };
  const { isAuthenticated, claims } = await getLogtoContext(logtoConfig());
  if (!isAuthenticated || !claims?.sub) return { status: 'anonymous' };
  const allowed = process.env.ALLOWED_USER_ID?.trim();
  return allowed && claims.sub === allowed ? { status: 'ok' } : { status: 'denied', userId: claims.sub };
});

/** For pages and server actions. Must be the first line of each of them (checked by tests/access.test.ts). */
export async function requireUser(): Promise<void> {
  const access = await getAccess();
  if (access.status === 'anonymous') redirect('/sign-in');
  if (access.status === 'denied') redirect('/no-access');
}

/** For route handlers: a response to send back, or null when access is granted. */
export async function denyApi(): Promise<Response | null> {
  const { status } = await getAccess();
  return status === 'ok' ? null : Response.json({ error: 'Not allowed' }, { status: status === 'anonymous' ? 401 : 403 });
}
