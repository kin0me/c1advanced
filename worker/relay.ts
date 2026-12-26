/** Claude through a relay on the local network. It speaks the Anthropic format, but answers failures with HTTP 200 and an `error` field. */
import type { z } from 'zod';

export class RelayError extends Error {
  readonly retryAt: Date;
  /** false: the job itself is at fault, and trying again counts as an attempt. */
  readonly transient: boolean;
  constructor(message: string, retryAt: Date, transient: boolean) { super(message); this.retryAt = retryAt; this.transient = transient; }
}
const inMinutes = (n: number) => new Date(Date.now() + n * 60_000);
export type Ask = <T>(input: { system: string; user: string; name: z.ZodType<T>; schema: object; effort?: 'low' | 'medium' }) => Promise<T>;

export function relayClient({ url, token, model }: { url: string; token: string; model: string }): Ask {
  return async ({ system, user, name: shape, schema, effort = 'low' }) => {
    let status: number, body: any;
    try {
      const res = await fetch(`${url.replace(/\/+$/, '')}/v1/messages`, {
        method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', 'x-api-key': token }, signal: AbortSignal.timeout(60_000),
        body: JSON.stringify({ model, system, messages: [{ role: 'user', content: user }], output_config: { effort, format: { type: 'json_schema', schema } } }),
      });
      status = res.status; body = await res.json();
    } catch { throw new RelayError('The relay does not answer', inMinutes(5), true); }
    const error = body?.error;
    if (status === 401 || status === 403 || error?.type === 'authentication_error') throw new RelayError('The relay refuses this client', inMinutes(60), true);
    if (error?.type === 'rate_limit_error' || status === 429) { const at = Number(error?.resets_at); throw new RelayError('Claude quota reached', at > 0 ? new Date(at * 1000 + 60_000) : inMinutes(30), true); }
    if (status === 503) throw new RelayError('The relay is busy', inMinutes(1), true);
    if (status !== 200 || error) throw new RelayError(`Relay: ${String(error?.message ?? status).slice(0, 200)}`, inMinutes(3), false);
    let data: unknown;
    try { data = JSON.parse(body.content[0].text); } catch { throw new RelayError('The relay sent no data', inMinutes(2), false); }
    const parsed = shape.safeParse(data);
    if (!parsed.success) throw new RelayError(`Unexpected answer: ${parsed.error.issues.slice(0, 3).map((i) => i.path.join('.')).join(', ')}`, inMinutes(2), false);
    return parsed.data;
  };
}
