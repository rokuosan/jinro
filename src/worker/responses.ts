export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "cache-control": "no-store",
    },
  });
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  issues?: ReadonlyArray<{ readonly path: string; readonly message: string }>,
): Response {
  const payload =
    issues !== undefined && issues.length > 0
      ? { ok: false, error: { code, message, issues } }
      : { ok: false, error: { code, message } };
  return jsonResponse(payload, status);
}
