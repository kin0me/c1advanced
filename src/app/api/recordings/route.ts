import { z } from 'zod';
import { createRecording } from '@/server/ai';
import { denyApi } from '@/server/auth';
import { saveMedia } from '@/server/media';
import { removeOldAudio } from '@/server/speaking';

const fields = z.object({ testId: z.string().max(80), task: z.string().max(200), prompt: z.string().max(5000), seconds: z.coerce.number().min(1).max(1200) });
/** Vercel refuses bodies over 4.5 MB: at 48 kbit/s that is about 12 minutes. */
const MAX = 4_300_000;
export async function POST(request: Request) {
  const denied = await denyApi();
  if (denied) return denied;
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return Response.json({ error: 'Not allowed' }, { status: 403 });
  const form = await request.formData();
  const file = form.get('audio');
  const parsed = fields.safeParse(Object.fromEntries([...form].filter(([k]) => k !== 'audio')));
  if (!(file instanceof File) || !file.size || file.size > MAX || !parsed.success) return Response.json({ error: 'The recording is empty or too long.' }, { status: 400 });
  const key = `recording/${crypto.randomUUID()}.${file.type.includes('mp4') ? 'mp4' : 'webm'}`;
  await saveMedia(key, Buffer.from(await file.arrayBuffer()));
  const id = await createRecording({ ...parsed.data, blobKey: key });
  await removeOldAudio().catch(() => undefined);
  return Response.json({ id });
}
