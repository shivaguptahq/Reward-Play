export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export function errorJson(error, message, status = 400) {
  return json({ ok: false, error, message }, status);
}

export async function readJsonBody(request, maxBytes = 16384) {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return {};
  }
  const text = await request.text();
  if (!text) return {};
  if (text.length > maxBytes) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('INVALID_JSON_OBJECT');
  }
  return parsed;
}

export function getUtcDayString(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Always returns the authoritative server UTC day string (YYYY-MM-DD).
 * Untrusted client dates are intentionally ignored to prevent daily reward manipulation.
 */
export function getServerDayString() {
  return getUtcDayString(new Date());
}
