import type { Context, Env, Hono } from "hono";
import { createMiddleware } from "hono/factory";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { validator } from "hono/validator";
import * as v from "valibot";

export interface ValidationIssueItem {
  readonly path: string;
  readonly message: string;
}

export function formatValibotIssues(
  issues: ReadonlyArray<v.BaseIssue<unknown>>,
): Array<ValidationIssueItem> {
  return issues.slice(0, 8).map((issue) => ({
    path: issue.path?.map((item) => String(item.key)).join(".") ?? "root",
    message: issue.message,
  }));
}

export function apiError(
  c: Context,
  status: ContentfulStatusCode,
  code: string,
  message: string,
  issues?: ReadonlyArray<ValidationIssueItem>,
): Response {
  const payload =
    issues !== undefined && issues.length > 0
      ? { ok: false, error: { code, message, issues } }
      : { ok: false, error: { code, message } };
  return c.json(payload, status);
}

export const securityHeadersMiddleware = createMiddleware(async (c, next) => {
  await next();
  // WebSocket 101 Switching Protocols responses have immutable headers and an attached webSocket
  if (c.res.status === 101) {
    return;
  }
  // Subrequest Responses from Durable Object fetch() also have immutable headers in workerd
  const headers = new Headers(c.res.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("cache-control", "no-store");
  c.res = new Response(c.res.body, {
    status: c.res.status,
    statusText: c.res.statusText,
    headers,
  });
});

export function validateJson<TSchema extends v.GenericSchema>(
  schema: TSchema,
  message = "リクエストの検証に失敗しました。",
) {
  return validator("json", (value, c): v.InferOutput<TSchema> | Response => {
    const result = v.safeParse(schema, value);
    if (!result.success) {
      return apiError(c, 400, "VALIDATION_FAILED", message, formatValibotIssues(result.issues));
    }
    return result.output;
  });
}

function extractHttpStatus(err: unknown): number | null {
  if (
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    typeof err.status === "number"
  ) {
    return err.status;
  }
  return null;
}

export function configureHonoApp<E extends Env>(app: Hono<E>, fallbackErrorMessage: string): void {
  app.use("*", securityHeadersMiddleware);

  app.notFound((c) =>
    apiError(c, 404, "NOT_FOUND", `API endpoint not found: ${c.req.method} ${c.req.path}`),
  );

  app.onError((err, c) => {
    const status = extractHttpStatus(err);
    if (status === 400) {
      return apiError(
        c,
        400,
        "INVALID_JSON",
        "リクエストボディは有効な JSON である必要があります。",
      );
    }
    if (status === 413) {
      return apiError(c, 413, "PAYLOAD_TOO_LARGE", "リクエストのサイズが上限を超えています。");
    }
    console.error("Unhandled Hono error:", err instanceof Error ? err.message : String(err));
    return apiError(c, 500, "INTERNAL_ERROR", fallbackErrorMessage);
  });
}
