import { signIn } from '@logto/next/server-actions';
import { appUrl, logtoConfig } from '@/server/auth';
export const dynamic = 'force-dynamic';
export async function GET() { await signIn(logtoConfig(), { redirectUri: `${appUrl()}/callback`, postRedirectUri: `${appUrl()}/` }); }
