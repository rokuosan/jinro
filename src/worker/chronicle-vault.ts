import { DurableObject } from "cloudflare:workers";
import { Hono } from "hono";
import * as v from "valibot";
import {
  ChronicleIdSchema,
  CreateChronicleRequestSchema,
  parseMatchChronicle,
} from "../shared/game/index.ts";
import type { MatchChronicle } from "../shared/game/index.ts";
import { apiError, configureHonoApp, validateJson } from "./http.ts";

export interface StoredChronicleMeta {
  readonly id: string;
  readonly villageTitle: string;
  readonly createdAt: string;
}

export interface StoredChronicleRecord {
  readonly id: string;
  readonly chronicle: MatchChronicle;
  readonly createdAt: string;
  readonly views: number;
}

const CHRONICLE_ID_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

function generateChronicleId(length = 10): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let id = "";
  for (const byte of bytes) {
    id += CHRONICLE_ID_ALPHABET.charAt(byte % CHRONICLE_ID_ALPHABET.length);
  }
  return id;
}

export class ChronicleVault extends DurableObject {
  private readonly app: Hono;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS match_chronicles (
        id TEXT PRIMARY KEY,
        village_title TEXT NOT NULL,
        winner_faction TEXT NOT NULL,
        player_count INTEGER NOT NULL,
        total_days INTEGER NOT NULL,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        views INTEGER NOT NULL DEFAULT 0
      );
    `);
    this.app = this.createApp();
  }

  private createApp(): Hono {
    const app = new Hono();
    configureHonoApp(app, "感想戦ログの処理に失敗しました。");

    app.post(
      "/chronicles",
      validateJson(CreateChronicleRequestSchema, "感想戦データの形式が不正です。"),
      (c) => {
        const body = c.req.valid("json");
        const saved = this.saveChronicle(body.chronicle);
        return c.json(
          {
            ok: true,
            id: saved.id,
            sharePath: `/?chronicle=${saved.id}`,
            villageTitle: saved.villageTitle,
            createdAt: saved.createdAt,
          },
          201,
        );
      },
    );

    app.get("/chronicles/:id", (c) => {
      const parsedId = v.safeParse(ChronicleIdSchema, c.req.param("id"));
      if (!parsedId.success) {
        return apiError(c, 400, "INVALID_CHRONICLE_ID", "感想戦IDの形式が不正です。");
      }
      const record = this.getChronicle(parsedId.output);
      if (record === null) {
        return apiError(c, 404, "CHRONICLE_NOT_FOUND", "指定された感想戦ログが見つかりません。");
      }
      return c.json({
        ok: true,
        id: record.id,
        chronicle: record.chronicle,
        createdAt: record.createdAt,
        views: record.views,
      });
    });

    return app;
  }

  saveChronicle(chronicle: MatchChronicle): StoredChronicleMeta {
    const id = generateChronicleId(10);
    const createdAt = new Date().toISOString();
    const payload = JSON.stringify(chronicle);

    this.ctx.storage.sql.exec(
      `INSERT INTO match_chronicles (
        id,
        village_title,
        winner_faction,
        player_count,
        total_days,
        payload,
        created_at,
        views
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      id,
      chronicle.villageTitle,
      chronicle.winner.winner,
      chronicle.players.length,
      chronicle.totalDays,
      payload,
      createdAt,
    );

    return {
      id,
      villageTitle: chronicle.villageTitle,
      createdAt,
    };
  }

  getChronicle(id: string): StoredChronicleRecord | null {
    const row = this.ctx.storage.sql
      .exec<{
        id: string;
        payload: string;
        created_at: string;
        views: number;
      }>(`SELECT id, payload, created_at, views FROM match_chronicles WHERE id = ?`, id)
      .toArray()[0];

    if (row === undefined) {
      return null;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(row.payload);
    } catch {
      return null;
    }

    const chronicle = parseMatchChronicle(parsed);
    if (chronicle === undefined) {
      return null;
    }

    const nextViews = Number(row.views) + 1;
    this.ctx.storage.sql.exec(`UPDATE match_chronicles SET views = ? WHERE id = ?`, nextViews, id);

    return {
      id: row.id,
      chronicle,
      createdAt: row.created_at,
      views: nextViews,
    };
  }

  override fetch(request: Request): Response | Promise<Response> {
    return this.app.fetch(request);
  }
}
