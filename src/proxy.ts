import { NextResponse, type NextRequest } from 'next/server';
/** First filter only: every page, action and route also checks the user itself (src/server/auth.ts). */
export function proxy(request: NextRequest) {
  if (process.env.NODE_ENV === 'development' && process.env.DEV_NO_AUTH === '1') return NextResponse.next();
  if (request.cookies.getAll().some((c) => c.name.startsWith('logto_'))) return NextResponse.next();
  return request.nextUrl.pathname.startsWith('/api/') ? NextResponse.json({ error: 'Not allowed' }, { status: 401 }) : NextResponse.redirect(new URL('/sign-in', request.url));
}
export const config = { matcher: ['/((?!_next/static|_next/image|sign-in|callback|icon|manifest).*)'] };
