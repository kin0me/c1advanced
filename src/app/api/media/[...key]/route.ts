import { denyApi } from '@/server/auth';
import { MEDIA_KEY, serveMedia } from '@/server/media';
export async function GET(request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const denied = await denyApi();
  if (denied) return denied;
  const key = (await params).key.join('/');
  return MEDIA_KEY.test(key) ? serveMedia(key, request.headers.get('range')) : new Response('Not found', { status: 404 });
}
