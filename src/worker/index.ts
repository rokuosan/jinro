import { env } from "cloudflare:workers";
import * as v from "valibot";
import {
  ChronicleIdSchema,
  CreateChronicleRequestSchema,
  VILLAGE_PRESETS,
} from "../shared/game/index.ts";
import { ChronicleVault } from "./chronicle-vault.ts";
import { errorResponse, jsonResponse } from "./responses.ts";

export { ChronicleVault };

const MAX_CHRONICLE_BYTES = 256 * 1024;

function formatValibotIssues(
  issues: ReadonlyArray<v.BaseIssue<unknown>>,
): Array<{ readonly path: string; readonly message: string }> {
  return issues.slice(0, 8).map((issue) => ({
    path: issue.path?.map((item) => String(item.key)).join(".") ?? "root",
    message: issue.message,
  }));
}

async function handleCreateChronicle(request: Request): Promise<Response> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number.parseInt(declaredLength, 10);
    if (Number.isFinite(parsedLength) && parsedLength > MAX_CHRONICLE_BYTES) {
      return errorResponse(
        413,
        "PAYLOAD_TOO_LARGE",
        "感想戦ログのサイズが上限（256KB）を超えています。",
      );
    }
  }

  const rawText = await request.text();
  if (new TextEncoder().encode(rawText).byteLength > MAX_CHRONICLE_BYTES) {
    return errorResponse(
      413,
      "PAYLOAD_TOO_LARGE",
      "感想戦ログのサイズが上限（256KB）を超えています。",
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return errorResponse(
      400,
      "INVALID_JSON",
      "リクエストボディは有効な JSON である必要があります。",
    );
  }

  const result = v.safeParse(CreateChronicleRequestSchema, body);
  if (!result.success) {
    return errorResponse(
      400,
      "VALIDATION_FAILED",
      "感想戦ログの検証に失敗しました。",
      formatValibotIssues(result.issues),
    );
  }

  const vault = env.CHRONICLE_VAULT.getByName("global");
  return vault.fetch(
    new Request("https://vault/chronicles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(result.output),
    }),
  );
}

async function handleGetChronicle(chronicleIdRaw: string): Promise<Response> {
  const parsedId = v.safeParse(ChronicleIdSchema, chronicleIdRaw);
  if (!parsedId.success) {
    return errorResponse(400, "INVALID_CHRONICLE_ID", "感想戦IDの形式が不正です。");
  }

  const vault = env.CHRONICLE_VAULT.getByName("global");
  return vault.fetch(new Request(`https://vault/chronicles/${parsedId.output}`));
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/api/health" && request.method === "GET") {
      return jsonResponse({
        ok: true,
        service: env.APP_NAME,
        timestamp: new Date().toISOString(),
      });
    }

    if (pathname === "/api/presets" && request.method === "GET") {
      return jsonResponse({
        ok: true,
        presets: VILLAGE_PRESETS,
      });
    }

    if (pathname === "/api/chronicles" && request.method === "POST") {
      try {
        return await handleCreateChronicle(request);
      } catch (error: unknown) {
        console.error(
          "Failed to create chronicle:",
          error instanceof Error ? error.message : String(error),
        );
        return errorResponse(500, "INTERNAL_ERROR", "感想戦ログの保存に失敗しました。");
      }
    }

    if (pathname.startsWith("/api/chronicles/") && request.method === "GET") {
      const chronicleId = pathname.slice("/api/chronicles/".length);
      try {
        return await handleGetChronicle(chronicleId);
      } catch (error: unknown) {
        console.error(
          "Failed to load chronicle:",
          error instanceof Error ? error.message : String(error),
        );
        return errorResponse(500, "INTERNAL_ERROR", "感想戦ログの読み込みに失敗しました。");
      }
    }

    if (pathname.startsWith("/api/")) {
      return errorResponse(
        404,
        "NOT_FOUND",
        `API endpoint not found: ${request.method} ${pathname}`,
      );
    }

    return errorResponse(404, "NOT_FOUND", "Not found.");
  },
} satisfies ExportedHandler;
