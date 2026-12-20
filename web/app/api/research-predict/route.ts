export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_BODY_BYTES = 16_384;
const UNAVAILABLE = 'Model inference is unavailable right now. The server may be starting; please try again shortly.';

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  const respond = (message: string, status: number) => Response.json({ message }, { status, headers });
  const origin = request.headers.get('origin');
  const requestUrl = new URL(request.url);
  const forwardedProtocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim();
  const protocol = forwardedProtocol === 'https' || forwardedProtocol === 'http' ? `${forwardedProtocol}:` : requestUrl.protocol;
  const host = request.headers.get('host');
  const publicOrigin = host ? `${protocol}//${host}` : requestUrl.origin;
  if (origin && origin !== publicOrigin) return respond('Request origin is not allowed.', 403);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return respond('Expected JSON input.', 415);
  const length = Number(request.headers.get('content-length') || 0);
  if (!Number.isFinite(length) || length > MAX_BODY_BYTES) return respond('Request is too large.', 413);
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) return respond('Request is too large.', 413);
  try { JSON.parse(body); } catch { return respond('Invalid JSON input.', 400); }

  const token = process.env.HEALTHCHAIN_API_TOKEN;
  const configured = process.env.HEALTHCHAIN_API_URL || 'http://127.0.0.1:8000';
  let base: URL;
  try { base = new URL(configured); } catch { return respond(UNAVAILABLE, 503); }
  const local = base.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname);
  if ((!local && (base.protocol !== 'https:' || !token)) || base.username || base.password) return respond(UNAVAILABLE, 503);

  try {
    const response = await fetch(new URL('/v1/predict', base), {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(45_000),
    });
    if (response.status === 422) return respond('Some model inputs are outside the supported ranges. Review the values and try again.', 422);
    if (!response.ok) return respond(UNAVAILABLE, 503);
    const data = await response.json();
    if (!Array.isArray(data.results) || !Array.isArray(data.disclaimers)) return respond(UNAVAILABLE, 503);
    return Response.json(data, { headers });
  } catch {
    return respond(UNAVAILABLE, 503);
  }
}
