import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import * as v from "valibot";
import {
  ChronicleIdSchema,
  CreateChronicleRequestSchema,
  VILLAGE_PRESETS,
} from "../shared/game/index.ts";
import { JoinRoomRequestSchema, ROOM_CODE_ALPHABET, RoomCodeSchema } from "../shared/live/index.ts";
import { ChronicleVault } from "./chronicle-vault.ts";
import { apiError, configureHonoApp, validateJson } from "./http.ts";
import { LiveRoomVault } from "./live-room.ts";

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

const app = new Hono<{ Bindings: Cloudflare.Env }>();
configureHonoApp(app, "サーバー内部エラーが発生しました。");

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    service: c.env.APP_NAME,
    timestamp: new Date().toISOString(),
  }),
);

app.get("/api/presets", (c) =>
  c.json({
    ok: true,
    presets: VILLAGE_PRESETS,
  }),
);

app.post(
  "/api/chronicles",
  bodyLimit({
    maxSize: MAX_CHRONICLE_BYTES,
    onError: (c) =>
      apiError(c, 413, "PAYLOAD_TOO_LARGE", "感想戦ログのサイズが上限（256KB）を超えています。"),
  }),
  validateJson(CreateChronicleRequestSchema, "感想戦ログの検証に失敗しました。"),
  async (c) => {
    const payload = c.req.valid("json");
    const vault = c.env.CHRONICLE_VAULT.getByName("global");
    return vault.fetch(
      new Request("https://vault/chronicles", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
  },
);

app.get("/api/chronicles/:id", async (c) => {
  const parsedId = v.safeParse(ChronicleIdSchema, c.req.param("id"));
  if (!parsedId.success) {
    return apiError(c, 400, "INVALID_CHRONICLE_ID", "感想戦IDの形式が不正です。");
  }
  const vault = c.env.CHRONICLE_VAULT.getByName("global");
  return vault.fetch(new Request(`https://vault/chronicles/${parsedId.output}`));
});

app.post("/api/rooms", async (c) => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const roomCode = generateRoomCode();
    const vault = c.env.LIVE_ROOM_VAULT.getByName(roomCode);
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
  return apiError(
    c,
    503,
    "ROOM_ALLOCATION_FAILED",
    "ルームの発行に失敗しました。再試行してください。",
  );
});

app.get("/api/rooms/:code/info", async (c) => {
  const parsedCode = v.safeParse(RoomCodeSchema, c.req.param("code"));
  if (!parsedCode.success) {
    return apiError(c, 400, "INVALID_ROOM_CODE", "ルームコードは6桁の英数字です。");
  }
  const vault = c.env.LIVE_ROOM_VAULT.getByName(parsedCode.output);
  return vault.fetch(new Request("https://live-room/info"));
});

app.post(
  "/api/rooms/:code/join",
  bodyLimit({
    maxSize: MAX_ROOM_BODY_BYTES,
    onError: (c) => apiError(c, 413, "PAYLOAD_TOO_LARGE", "リクエストが大きすぎます。"),
  }),
  validateJson(JoinRoomRequestSchema, "接続リクエストの形式が不正です。"),
  async (c) => {
    const parsedCode = v.safeParse(RoomCodeSchema, c.req.param("code"));
    if (!parsedCode.success) {
      return apiError(c, 400, "INVALID_ROOM_CODE", "ルームコードは6桁の英数字です。");
    }
    const payload = c.req.valid("json");
    const vault = c.env.LIVE_ROOM_VAULT.getByName(parsedCode.output);
    return vault.fetch(
      new Request("https://live-room/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
  },
);

app.get("/api/rooms/:code/ws", async (c) => {
  const parsedCode = v.safeParse(RoomCodeSchema, c.req.param("code"));
  if (!parsedCode.success) {
    return apiError(c, 400, "INVALID_ROOM_CODE", "ルームコードは6桁の英数字です。");
  }
  if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
    return apiError(c, 426, "UPGRADE_REQUIRED", "WebSocket 接続が必要です。");
  }
  const vault = c.env.LIVE_ROOM_VAULT.getByName(parsedCode.output);
  return vault.fetch(c.req.raw);
});

export { app };
export type AppType = typeof app;

export default {
  fetch(
    request: Request,
    workerEnv: Cloudflare.Env,
    ctx: ExecutionContext,
  ): Response | Promise<Response> {
    return app.fetch(request, workerEnv, ctx);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
