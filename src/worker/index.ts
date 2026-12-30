import { env } from "cloudflare:workers";
import * as v from "valibot";
import {
  ChronicleIdSchema,
  CreateChronicleRequestSchema,
  VILLAGE_PRESETS,
} from "../shared/game/index.ts";
import { ROOM_CODE_ALPHABET, RoomCodeSchema } from "../shared/live/index.ts";
import { ChronicleVault } from "./chronicle-vault.ts";
import { LiveRoomVault } from "./live-room.ts";
import { errorResponse, jsonResponse } from "./responses.ts";

export { ChronicleVault, LiveRoomVault };

const MAX_CHRONICLE_BYTES = 256 * 1024;
const MAX_ROOM_BODY_BYTES = 4 * 1024;

function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const byte of bytes) {
    out += ROOM_CODE_ALPHABET.charAt(byte % ROOM_CODE_ALPHABET.length);
  }
  return out;
}

async function handleCreateRoom(): Promise<Response> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const roomCode = generateRoomCode();
    const vault = env.LIVE_ROOM_VAULT.getByName(roomCode);
    const res = await vault.fetch(
      new Request("https://live-room/init", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ roomCode }),
      }),
    );
    if (res.status !== 409) {
      return res;
    }
  }
  return errorResponse(
    503,
    "ROOM_ALLOCATION_FAILED",
    "ルームの発行に失敗しました。再試行してください。",
  );
}

async function handleRoomRoute(request: Request, pathname: string): Promise<Response> {
  const segments = pathname.slice("/api/rooms/".length).split("/");
  const rawCode = segments[0] ?? "";
  const action = segments[1] ?? "";
  const parsedCode = v.safeParse(RoomCodeSchema, rawCode);
  if (!parsedCode.success) {
    return errorResponse(400, "INVALID_ROOM_CODE", "ルームコードは6桁の英数字です。");
  }
  const vault = env.LIVE_ROOM_VAULT.getByName(parsedCode.output);

  if (action === "info" && request.method === "GET") {
    return vault.fetch(new Request("https://live-room/info"));
  }

  if (action === "join" && request.method === "POST") {
    const rawText = await request.text();
    if (new TextEncoder().encode(rawText).byteLength > MAX_ROOM_BODY_BYTES) {
      return errorResponse(413, "PAYLOAD_TOO_LARGE", "リクエストが大きすぎます。");
    }
    return vault.fetch(
      new Request("https://live-room/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: rawText,
      }),
    );
  }

  if (action === "ws" && request.method === "GET") {
    return vault.fetch(request);
  }

  return errorResponse(404, "NOT_FOUND", `Room endpoint not found: ${request.method} ${pathname}`);
}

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

    if (pathname === "/api/rooms" && request.method === "POST") {
      try {
        return await handleCreateRoom();
      } catch (error: unknown) {
        console.error(
          "Failed to create live room:",
          error instanceof Error ? error.message : String(error),
        );
        return errorResponse(500, "INTERNAL_ERROR", "ライブ連携ルームの作成に失敗しました。");
      }
    }

    if (pathname.startsWith("/api/rooms/")) {
      try {
        return await handleRoomRoute(request, pathname);
      } catch (error: unknown) {
        console.error(
          "Failed to handle live room request:",
          error instanceof Error ? error.message : String(error),
        );
        return errorResponse(500, "INTERNAL_ERROR", "ライブ連携の処理に失敗しました。");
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
