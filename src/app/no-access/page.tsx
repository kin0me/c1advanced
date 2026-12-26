import { redirect } from 'next/navigation';
import { signOutAction } from "../actions";
import { getAccess } from '@/server/auth';
export const dynamic = 'force-dynamic';
export default async function NoAccess() {
  const access = await getAccess();
  if (access.status === 'ok') redirect('/');
  if (access.status === 'anonymous') redirect('/sign-in');
  return (
    <main className="mx-auto max-w-lg space-y-4 p-6 pt-20">
      <h1>This account has no access</h1>
      <p>The app is for one person only. If that is you, set <code>ALLOWED_USER_ID</code> to this Logto user id, then sign in again:</p>
      <p className="card font-mono break-all">{access.status === 'denied' && access.userId}</p>
      <form action={signOutAction}><button className="btn">Sign out</button></form>
    </main>
  );
}
