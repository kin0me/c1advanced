import 'server-only';
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { del, get, put } from '@vercel/blob';

const localDir = () => (process.env.NODE_ENV !== 'production' && !process.env.BLOB_READ_WRITE_TOKEN ? process.env.LOCAL_MEDIA_DIR : undefined);
const localPath = (dir: string, key: string) => {
  const path = resolve(dir, key);
  if (!path.startsWith(resolve(dir) + sep)) throw new Error('Bad media key');
  return path;
};
const TYPES: Record<string, string> = { mp3: 'audio/mpeg', jpg: 'image/jpeg', webm: 'audio/webm', mp4: 'audio/mp4' };
export const mediaType = (key: string) => TYPES[key.split('.').pop() ?? ''] ?? 'application/octet-stream';
export const MEDIA_KEY = /^(audio|image|recording)\/[a-z0-9-]+\.(mp3|jpg|webm|mp4)$/;

/** Streams a private file. Safari needs Range support to play audio. */
export async function serveMedia(key: string, range: string | null): Promise<Response> {
  const headers = new Headers({ 'content-type': mediaType(key), 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' });
  const dir = localDir();
  if (dir) {
    const path = localPath(dir, key);
    const info = await stat(path).catch(() => null);
    if (!info) return new Response('Not found', { status: 404 });
    const m = range?.match(/^bytes=(\d*)-(\d*)$/);
    if (!m || (!m[1] && !m[2])) {
      headers.set('content-length', String(info.size));
      return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, { headers });
    }
    const start = m[1] ? Number(m[1]) : Math.max(0, info.size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), info.size - 1) : info.size - 1;
    if (start > end || start >= info.size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${info.size}` } });
    headers.set('content-range', `bytes ${start}-${end}/${info.size}`);
    headers.set('content-length', String(end - start + 1));
    return new Response(Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream, { status: 206, headers });
  }
  const file = await get(key, { access: 'private', headers: range ? { range } : undefined });
  if (!file?.stream) return new Response('Not found', { status: 404 });
  for (const h of ['content-range', 'content-length', 'etag']) { const v = file.headers.get(h); if (v) headers.set(h, v); }
  return new Response(file.stream, { status: file.headers.get('content-range') ? 206 : 200, headers });
}

export async function saveMedia(key: string, data: Buffer): Promise<void> {
  const dir = localDir();
  if (!dir) { await put(key, data, { access: 'private', addRandomSuffix: false, contentType: mediaType(key) }); return; }
  const path = localPath(dir, key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}
export async function deleteMedia(key: string): Promise<void> {
  const dir = localDir();
  if (dir) await rm(localPath(dir, key), { force: true }); else await del(key);
}
