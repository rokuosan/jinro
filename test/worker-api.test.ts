import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_RULES,
  applyGameAction,
  buildMatchChronicle,
  createEmptyRoleCounts,
  createMatch,
  createPlayerDrafts,
} from "../src/shared/game/index.ts";
import type { MatchChronicle } from "../src/shared/game/index.ts";

function createFinishedChronicle(): MatchChronicle {
  let state = createMatch(
    {
      villageTitle: "月影クラウド村",
      players: createPlayerDrafts(6),
      roleCounts: {
        ...createEmptyRoleCounts(),
        werewolf: 1,
        madman: 1,
        seer: 1,
        knight: 1,
        villager: 2,
      },
      rules: DEFAULT_RULES,
    },
    { rng: () => 0.15, now: "2026-12-30T00:00:00.000Z" },
  );

  while (state.phase.kind === "role_reveal") {
    state = applyGameAction(state, { type: "UNLOCK_CURRENT_PLAYER" }).state;
    state = applyGameAction(state, {
      type: "SUBMIT_ROLE_REVEAL_ACTION",
      submission: { type: "confirm" },
    }).state;
    state = applyGameAction(state, { type: "COMPLETE_PLAYER_HANDOFF" }).state;
  }
  state = applyGameAction(state, { type: "REVEAL_PENDING_PHASE" }).state;
  state = applyGameAction(state, { type: "ADVANCE_FROM_DAWN" }).state;
  state = applyGameAction(state, { type: "START_DAY_VOTING" }).state;
  const wolf = state.players.find((player) => player.role === "werewolf");
  if (wolf === undefined) {
    throw new Error("Wolf missing");
  }
  state = applyGameAction(state, {
    type: "RESOLVE_TABLETOP_VOTE",
    resolution: { mode: "execute", targetId: wolf.id },
  }).state;
  state = applyGameAction(state, { type: "ADVANCE_FROM_VOTE_RESULT" }).state;
  return buildMatchChronicle(state);
}

describe("worker API and ChronicleVault Durable Object", () => {
  it("returns health metadata with security headers and curated village presets", async () => {
    const healthRes = await SELF.fetch("https://example.com/api/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(healthRes.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(healthRes.headers.get("cache-control")).toBe("no-store");
    const healthBody = await healthRes.json<{ ok: boolean; service: string }>();
    expect(healthBody.ok).toBe(true);
    expect(healthBody.service).toBe("月影人狼 — Tsukikage Jinro");

    const presetsRes = await SELF.fetch("https://example.com/api/presets");
    expect(presetsRes.status).toBe(200);
    const presetsBody = await presetsRes.json<{ ok: boolean; presets: Array<unknown> }>();
    expect(presetsBody.ok).toBe(true);
    expect(presetsBody.presets.length).toBeGreaterThanOrEqual(8);

    const notFoundRes = await SELF.fetch("https://example.com/api/does-not-exist");
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("persists a match chronicle and increments views on subsequent reads", async () => {
    const chronicle = createFinishedChronicle();
    const createRes = await SELF.fetch("https://example.com/api/chronicles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chronicle }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json<{ ok: boolean; id: string; sharePath: string }>();
    expect(created.ok).toBe(true);
    expect(created.sharePath).toBe(`/?chronicle=${created.id}`);

    const firstGet = await SELF.fetch(`https://example.com/api/chronicles/${created.id}`);
    expect(firstGet.status).toBe(200);
    const firstBody = await firstGet.json<{
      ok: boolean;
      views: number;
      chronicle: { villageTitle: string };
    }>();
    expect(firstBody.ok).toBe(true);
    expect(firstBody.views).toBe(1);
    expect(firstBody.chronicle.villageTitle).toBe(chronicle.villageTitle);

    const secondGet = await SELF.fetch(`https://example.com/api/chronicles/${created.id}`);
    const secondBody = await secondGet.json<{ views: number }>();
    expect(secondBody.views).toBe(2);
  });

  it("rejects invalid JSON, invalid payloads, oversized payloads, and missing IDs", async () => {
    const badJson = await SELF.fetch("https://example.com/api/chronicles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    });
    expect(badJson.status).toBe(400);

    const badSchema = await SELF.fetch("https://example.com/api/chronicles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chronicle: { villageTitle: "" } }),
    });
    expect(badSchema.status).toBe(400);

    const oversized = JSON.stringify({ chronicle: { pad: "x".repeat(270 * 1024) } });
    const bigRes = await SELF.fetch("https://example.com/api/chronicles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: oversized,
    });
    expect(bigRes.status).toBe(413);

    const badId = await SELF.fetch("https://example.com/api/chronicles/bad");
    expect(badId.status).toBe(400);

    const missing = await SELF.fetch("https://example.com/api/chronicles/missing123");
    expect(missing.status).toBe(404);
  });
});
