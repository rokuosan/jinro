import * as v from "valibot";
import { describe, expect, it } from "vite-plus/test";
import {
  ChronicleIdSchema,
  DEFAULT_RULES,
  applyGameAction,
  buildMatchChronicle,
  createEmptyRoleCounts,
  createMatch,
  createPlayerDrafts,
  getActivePassPlayer,
  parseMatchChronicle,
} from "../src/shared/game/index.ts";
import type { MatchChronicle } from "../src/shared/game/index.ts";

function buildSampleChronicle(): MatchChronicle {
  let state = createMatch(
    {
      villageTitle: "月影サンプル村",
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
    { rng: () => 0.25, now: "2026-12-30T00:00:00.000Z" },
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
    throw new Error("Wolf not found");
  }
  state = applyGameAction(state, {
    type: "RESOLVE_TABLETOP_VOTE",
    resolution: { mode: "execute", targetId: wolf.id },
  }).state;
  state = applyGameAction(state, { type: "ADVANCE_FROM_VOTE_RESULT" }).state;
  const active = getActivePassPlayer(state);
  expect(active).toBeNull();
  return buildMatchChronicle(state);
}

describe("chronicle validation schemas", () => {
  it("accepts a valid match chronicle and rejects unexpected fields or bad IDs", () => {
    const chronicle = buildSampleChronicle();
    const parsed = parseMatchChronicle(chronicle);
    expect(parsed).toBeDefined();
    expect(parsed?.villageTitle).toBe("月影サンプル村");

    const withExtraKey = { ...chronicle, injected: true };
    expect(parseMatchChronicle(withExtraKey)).toBeUndefined();

    expect(v.safeParse(ChronicleIdSchema, "Ab12_-xy90").success).toBe(true);
    expect(v.safeParse(ChronicleIdSchema, "short").success).toBe(false);
    expect(v.safeParse(ChronicleIdSchema, "../badpath").success).toBe(false);
  });
});
