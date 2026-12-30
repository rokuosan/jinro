import { DurableObject } from "cloudflare:workers";
import { Hono } from "hono";
import type { Context } from "hono";
import * as v from "valibot";
import {
  AdminClientMessageSchema,
  HostClientMessageSchema,
  InitRoomRequestSchema,
  JoinRoomRequestSchema,
  LiveRoomSnapshotSchema,
  LiveTokenSchema,
} from "../shared/live/index.ts";
import type { LiveRoomSnapshot, ServerToClientMessage } from "../shared/live/index.ts";
import { apiError, configureHonoApp, validateJson } from "./http.ts";

const ROOM_TTL_MS = 12 * 60 * 60 * 1000;
const TOKEN_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

function generateToken(length = 32): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const byte of bytes) {
    out += TOKEN_ALPHABET.charAt(byte % TOKEN_ALPHABET.length);
  }
  return out;
}

interface RoomMetaRow {
  readonly room_code: string;
  readonly host_token: string;
  readonly locked: number;
  readonly snapshot_json: string | null;
  readonly snapshot_saved_at_ms: number | null;
  readonly created_at: string;
}

export class LiveRoomVault extends DurableObject {
  private readonly app: Hono;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_meta (
        singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
        room_code TEXT NOT NULL,
        host_token TEXT NOT NULL,
        locked INTEGER NOT NULL DEFAULT 0,
        snapshot_json TEXT,
        snapshot_saved_at_ms INTEGER,
        created_at TEXT NOT NULL
      );
    `);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS approved_viewers (
        viewer_token TEXT PRIMARY KEY,
        created_at TEXT NOT NULL
      );
    `);
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'),
    );
    this.app = this.createApp();
  }

  private createApp(): Hono {
    const app = new Hono();
    configureHonoApp(app, "ライブ連携ルームの処理に失敗しました。");

    app.post("/init", validateJson(InitRoomRequestSchema, "ルームコードが不正です。"), (c) => {
      const body = c.req.valid("json");
      const existing = this.getMeta();
      const force = body.force === true;
      if (existing !== null && !force) {
        const ageMs = Date.now() - Date.parse(existing.created_at);
        if (Number.isFinite(ageMs) && ageMs < ROOM_TTL_MS) {
          return apiError(c, 409, "ROOM_EXISTS", "同じコードのルームが既に使用中です。");
        }
      }

      const hostToken = generateToken(32);
      const createdAt = new Date().toISOString();

      this.closeAllSockets("host", 4000, "room_reset");
      this.closeAllSockets("admin", 4000, "room_reset");
      this.ctx.storage.sql.exec(`DELETE FROM approved_viewers`);
      this.ctx.storage.sql.exec(`DELETE FROM room_meta`);
      this.ctx.storage.sql.exec(
        `INSERT INTO room_meta (singleton, room_code, host_token, locked, snapshot_json, snapshot_saved_at_ms, created_at) VALUES (1, ?, ?, 0, NULL, NULL, ?)`,
        body.roomCode,
        hostToken,
        createdAt,
      );

      return c.json(
        {
          ok: true,
          roomCode: body.roomCode,
          hostToken,
        },
        201,
      );
    });

    app.get("/info", (c) => {
      const meta = this.getMeta();
      if (meta === null) {
        return apiError(c, 404, "ROOM_NOT_FOUND", "指定されたルームが見つかりません。");
      }
      return c.json({
        ok: true,
        roomCode: meta.room_code,
        locked: meta.locked === 1,
        adminCount: this.countActiveSockets("admin"),
        hostConnected: this.countActiveSockets("host") > 0,
      });
    });

    app.post(
      "/join",
      validateJson(JoinRoomRequestSchema, "接続リクエストの形式が不正です。"),
      (c) => {
        const meta = this.getMeta();
        if (meta === null) {
          return apiError(c, 404, "ROOM_NOT_FOUND", "指定されたルームが見つかりません。");
        }

        const incomingToken = c.req.valid("json").viewerToken;
        if (incomingToken !== null && this.isViewerApproved(incomingToken)) {
          return c.json({
            ok: true,
            roomCode: meta.room_code,
            viewerToken: incomingToken,
            locked: meta.locked === 1,
          });
        }

        if (meta.locked === 1) {
          return apiError(
            c,
            403,
            "ROOM_LOCKED",
            "このルームは新規接続がロックされています。iPad側でロックを解除してください。",
          );
        }

        const newToken = generateToken(32);
        this.ctx.storage.sql.exec(
          `INSERT INTO approved_viewers (viewer_token, created_at) VALUES (?, ?)`,
          newToken,
          new Date().toISOString(),
        );

        return c.json({
          ok: true,
          roomCode: meta.room_code,
          viewerToken: newToken,
          locked: meta.locked === 1,
        });
      },
    );

    app.get("/ws", (c) => this.handleWebSocketUpgrade(c));
    app.get("/api/rooms/:code/ws", (c) => this.handleWebSocketUpgrade(c));

    return app;
  }

  private handleWebSocketUpgrade(c: Context): Response {
    const upgradeHeader = c.req.header("upgrade");
    if (upgradeHeader?.toLowerCase() !== "websocket") {
      return apiError(c, 426, "UPGRADE_REQUIRED", "WebSocket 接続が必要です。");
    }

    const meta = this.getMeta();
    if (meta === null) {
      return apiError(c, 404, "ROOM_NOT_FOUND", "指定されたルームが見つかりません。");
    }

    const role = c.req.query("role");
    const tokenRaw = c.req.query("token");
    const parsedToken = v.safeParse(LiveTokenSchema, tokenRaw ?? "");
    if (!parsedToken.success) {
      return apiError(c, 401, "INVALID_TOKEN", "認証トークンが不正です。");
    }

    if (role === "host") {
      if (parsedToken.output !== meta.host_token) {
        return apiError(c, 401, "UNAUTHORIZED", "ホスト認証に失敗しました。");
      }
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server, ["host"]);
      this.sendJson(server, {
        type: "host_ready",
        roomCode: meta.room_code,
        locked: meta.locked === 1,
        adminCount: this.countActiveSockets("admin"),
      });
      this.broadcastPresence();
      return new Response(null, { status: 101, webSocket: client });
    }

    if (role === "admin") {
      if (!this.isViewerApproved(parsedToken.output)) {
        return apiError(c, 403, "FORBIDDEN", "接続権限がないか、解除されました。");
      }
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server, ["admin"]);
      this.sendJson(server, {
        type: "admin_welcome",
        roomCode: meta.room_code,
        locked: meta.locked === 1,
        hostConnected: this.countActiveSockets("host") > 0,
        adminCount: this.countActiveSockets("admin"),
        snapshot: this.loadAdjustedSnapshot(meta),
      });
      this.broadcast("host", { type: "request_sync" });
      this.broadcastPresence();
      return new Response(null, { status: 101, webSocket: client });
    }

    return apiError(c, 400, "INVALID_ROLE", "role パラメータが不正です。");
  }

  private getMeta(): RoomMetaRow | null {
    const row = this.ctx.storage.sql
      .exec<{
        room_code: string;
        host_token: string;
        locked: number;
        snapshot_json: string | null;
        snapshot_saved_at_ms: number | null;
        created_at: string;
      }>(
        `SELECT room_code, host_token, locked, snapshot_json, snapshot_saved_at_ms, created_at FROM room_meta WHERE singleton = 1`,
      )
      .toArray()[0];
    return row ?? null;
  }

  private isViewerApproved(token: string): boolean {
    const row = this.ctx.storage.sql
      .exec<{ viewer_token: string }>(
        `SELECT viewer_token FROM approved_viewers WHERE viewer_token = ?`,
        token,
      )
      .toArray()[0];
    return row !== undefined;
  }

  private setLocked(locked: boolean): void {
    this.ctx.storage.sql.exec(
      `UPDATE room_meta SET locked = ? WHERE singleton = 1`,
      locked ? 1 : 0,
    );
  }

  private saveSnapshot(snapshot: LiveRoomSnapshot): void {
    this.ctx.storage.sql.exec(
      `UPDATE room_meta SET snapshot_json = ?, snapshot_saved_at_ms = ? WHERE singleton = 1`,
      JSON.stringify(snapshot),
      Date.now(),
    );
  }

  private loadAdjustedSnapshot(meta: RoomMetaRow): LiveRoomSnapshot | null {
    if (meta.snapshot_json === null) {
      return null;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(meta.snapshot_json);
    } catch {
      return null;
    }
    const parsed = v.safeParse(LiveRoomSnapshotSchema, raw);
    if (!parsed.success) {
      return null;
    }
    const snapshot = parsed.output;
    if (
      snapshot.stage.kind === "active" &&
      snapshot.stage.timer !== null &&
      snapshot.stage.timer.running &&
      meta.snapshot_saved_at_ms !== null
    ) {
      const elapsedSeconds = Math.max(
        0,
        Math.floor((Date.now() - meta.snapshot_saved_at_ms) / 1000),
      );
      return {
        ...snapshot,
        stage: {
          ...snapshot.stage,
          timer: {
            ...snapshot.stage.timer,
            remainingSeconds: Math.max(0, snapshot.stage.timer.remainingSeconds - elapsedSeconds),
          },
        },
      };
    }
    return snapshot;
  }

  private sendJson(ws: WebSocket, message: ServerToClientMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // 既に切断されたソケットへの送信失敗は無視する
    }
  }

  private countActiveSockets(tag: "host" | "admin", excludeWs?: WebSocket): number {
    let count = 0;
    for (const socket of this.ctx.getWebSockets(tag)) {
      if (excludeWs !== undefined && socket === excludeWs) {
        continue;
      }
      count += 1;
    }
    return count;
  }

  private broadcast(
    tag: "host" | "admin" | "all",
    message: ServerToClientMessage,
    excludeWs?: WebSocket,
  ): void {
    const serialized = JSON.stringify(message);
    const sockets = tag === "all" ? this.ctx.getWebSockets() : this.ctx.getWebSockets(tag);
    for (const socket of sockets) {
      if (excludeWs !== undefined && socket === excludeWs) {
        continue;
      }
      try {
        socket.send(serialized);
      } catch {
        // 既に切断されたソケットへの送信失敗は無視する
      }
    }
  }

  private broadcastPresence(excludeWs?: WebSocket): void {
    const meta = this.getMeta();
    if (meta === null) {
      return;
    }
    this.broadcast(
      "all",
      {
        type: "presence",
        hostConnected: this.countActiveSockets("host", excludeWs) > 0,
        adminCount: this.countActiveSockets("admin", excludeWs),
        locked: meta.locked === 1,
      },
      excludeWs,
    );
  }

  private closeAllSockets(tag: "host" | "admin", code: number, reason: string): void {
    for (const socket of this.ctx.getWebSockets(tag)) {
      try {
        socket.close(code, reason);
      } catch {
        // 既に閉じられているソケットは無視する
      }
    }
  }

  override fetch(request: Request): Response | Promise<Response> {
    return this.app.fetch(request);
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (typeof message !== "string") {
      return;
    }
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(message);
    } catch {
      this.sendJson(ws, {
        type: "room_error",
        code: "INVALID_JSON",
        message: "JSON 形式が不正です。",
      });
      return;
    }

    const tags = this.ctx.getTags(ws);
    if (tags.includes("host")) {
      const parsed = v.safeParse(HostClientMessageSchema, parsedJson);
      if (!parsed.success) {
        this.sendJson(ws, {
          type: "room_error",
          code: "INVALID_MESSAGE",
          message: "ホストメッセージの形式が不正です。",
        });
        return;
      }
      const msg = parsed.output;
      switch (msg.type) {
        case "host_sync":
          this.saveSnapshot(msg.snapshot);
          this.broadcast("admin", { type: "snapshot", snapshot: msg.snapshot });
          break;
        case "host_set_lock":
          this.setLocked(msg.locked);
          this.broadcastPresence();
          break;
        case "host_revoke_admins":
          this.ctx.storage.sql.exec(`DELETE FROM approved_viewers`);
          this.closeAllSockets("admin", 4003, "revoked_by_host");
          this.broadcastPresence();
          break;
      }
      return;
    }

    if (tags.includes("admin")) {
      const parsed = v.safeParse(AdminClientMessageSchema, parsedJson);
      if (!parsed.success) {
        this.sendJson(ws, {
          type: "room_error",
          code: "INVALID_MESSAGE",
          message: "管理者コマンドの形式が不正です。",
        });
        return;
      }
      const { command } = parsed.output;
      if (command.kind === "set_lock") {
        this.setLocked(command.locked);
        this.broadcastPresence();
        return;
      }
      this.broadcast("host", { type: "admin_command", command });
    }
  }

  override webSocketClose(ws: WebSocket): void {
    this.broadcastPresence(ws);
  }

  override webSocketError(ws: WebSocket): void {
    this.broadcastPresence(ws);
  }
}
