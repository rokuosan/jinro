import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_RULES,
  applyGameAction,
  buildMatchChronicle,
  createEmptyRoleCounts,
  createMatch,
  createPlayerDrafts,
  evaluateVictory,
  getActivePassPlayer,
  getLegalNightTargets,
} from "../src/shared/game/index.ts";
import type { AnyGameAction, GameState, Player } from "../src/shared/game/index.ts";

function fixedRng(values: ReadonlyArray<number>): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
}

function mustApply(state: GameState, action: AnyGameAction, rng?: () => number): GameState {
  const result = applyGameAction(state, action, rng === undefined ? undefined : { rng });
  if (!result.ok) {
    throw new Error(`Expected action ${action.type} to succeed, got: ${result.error}`);
  }
  return result.state;
}

function completeRoleReveal(initial: GameState): GameState {
  let state = initial;
  while (state.phase.kind === "role_reveal") {
    state = mustApply(state, { type: "UNLOCK_CURRENT_PLAYER" });
    const actor = getActivePassPlayer(state);
    if (actor === null) {
      throw new Error("Missing active player during role_reveal");
    }
    if (actor.role === "seer" && state.rules.firstNightSeer === "free_choice") {
      const target = state.players.find((player) => player.id !== actor.id);
      if (target === undefined) {
        throw new Error("No target for seer");
      }
      state = mustApply(state, {
        type: "SUBMIT_ROLE_REVEAL_ACTION",
        submission: { type: "divine", targetId: target.id },
      });
    } else {
      state = mustApply(state, {
        type: "SUBMIT_ROLE_REVEAL_ACTION",
        submission: { type: "confirm" },
      });
    }
    state = mustApply(state, { type: "COMPLETE_PLAYER_HANDOFF" });
  }
  return state;
}

function makeFixedPlayers(roles: ReadonlyArray<Player["role"]>): Array<Player> {
  return roles.map((role, index) => ({
    id: `p-${index + 1}`,
    name: `P${index + 1}`,
    seat: index + 1,
    role,
    status: { state: "alive" },
    publicNote: { claim: "none", mark: "neutral" },
  }));
}

describe("game progression and rules engine", () => {
  it("runs a 6-player match through role reveal, village execution, and victory chronicle", () => {
    const match = createMatch(
      {
        villageTitle: "テスト村",
        players: createPlayerDrafts(6),
        roleCounts: {
          ...createEmptyRoleCounts(),
          werewolf: 1,
          madman: 1,
          seer: 1,
          knight: 1,
          villager: 2,
        },
        rules: { ...DEFAULT_RULES, firstNightSeer: "random_white" },
      },
      { rng: fixedRng([0.1, 0.3, 0.5, 0.7, 0.2, 0.9]), now: "2026-12-30T00:00:00.000Z" },
    );

    expect(match.phase.kind).toBe("role_reveal");
    expect(match.seerReports).toHaveLength(1);
    const oracle = match.seerReports[0];
    expect(oracle?.result).toBe("human");
    expect(oracle?.kind).toBe("oracle");

    const seer = match.players.find((player) => player.role === "seer");
    const wolf = match.players.find((player) => player.role === "werewolf");
    expect(seer).toBeDefined();
    expect(wolf).toBeDefined();
    if (oracle === undefined || seer === undefined || wolf === undefined) {
      return;
    }
    const oracleTarget = match.players.find((player) => player.id === oracle.targetId);
    expect(oracleTarget?.role).not.toBe("werewolf");
    expect(oracleTarget?.id).not.toBe(seer.id);

    // Rejects submitting before unlocking
    const lockedAttempt = applyGameAction(match, {
      type: "SUBMIT_ROLE_REVEAL_ACTION",
      submission: { type: "confirm" },
    });
    expect(lockedAttempt.ok).toBe(false);

    let state = completeRoleReveal(match);
    expect(state.phase.kind).toBe("awaiting_reveal");
    if (state.phase.kind === "awaiting_reveal") {
      expect(state.phase.pending.type).toBe("first_morning");
    }
    state = mustApply(state, { type: "REVEAL_PENDING_PHASE" });
    expect(state.phase.kind).toBe("dawn_briefing");
    expect(state.day).toBe(1);

    state = mustApply(state, { type: "ADVANCE_FROM_DAWN" });
    expect(state.phase.kind).toBe("day_discussion");

    state = mustApply(state, {
      type: "UPDATE_PUBLIC_NOTE",
      playerId: seer.id,
      note: { claim: "seer", mark: "white" },
    });
    expect(state.players.find((p) => p.id === seer.id)?.publicNote.claim).toBe("seer");

    state = mustApply(state, { type: "START_DAY_VOTING" });
    expect(state.phase.kind).toBe("day_voting");

    // Everyone votes out the lone werewolf via secret pass voting
    while (state.phase.kind === "day_voting") {
      state = mustApply(state, { type: "UNLOCK_CURRENT_PLAYER" });
      const voter = getActivePassPlayer(state);
      if (voter === null) {
        throw new Error("Missing voter");
      }
      const fallback = state.players.find((p) => p.id !== voter.id);
      const targetId = voter.id === wolf.id ? (fallback?.id ?? "") : wolf.id;
      state = mustApply(state, { type: "CAST_SECRET_VOTE", targetId });
      state = mustApply(state, { type: "COMPLETE_PLAYER_HANDOFF" });
    }

    expect(state.phase.kind).toBe("awaiting_reveal");
    if (state.phase.kind === "awaiting_reveal") {
      expect(state.phase.pending.type).toBe("vote");
    }
    // Werewolf is not marked dead until the table opens the ballots
    expect(state.players.find((p) => p.id === wolf.id)?.status.state).toBe("alive");

    state = mustApply(state, { type: "REVEAL_PENDING_PHASE" });
    expect(state.phase.kind).toBe("vote_result");
    if (state.phase.kind === "vote_result") {
      expect(state.phase.outcome.kind).toBe("executed");
      expect(state.phase.pendingWinner?.winner).toBe("village");
    }

    state = mustApply(state, { type: "ADVANCE_FROM_VOTE_RESULT" });
    expect(state.phase.kind).toBe("game_over");

    const chronicle = buildMatchChronicle(state);
    expect(chronicle.winner.winner).toBe("village");
    expect(chronicle.players).toHaveLength(6);
    expect(chronicle.truthLog.some((entry) => entry.kind === "execution")).toBe(true);
    expect(chronicle.truthLog.some((entry) => entry.kind === "victory")).toBe(true);
  });

  it("handles knight guard blocking attack (GJ), consecutive guard ban, and wolf immunity on fox", () => {
    const basePlayers = makeFixedPlayers([
      "werewolf",
      "seer",
      "knight",
      "fox",
      "villager",
      "villager",
    ]);
    let state: GameState = {
      matchId: "testmatch001",
      villageTitle: "護衛テスト村",
      createdAt: "2026-12-30T00:00:00.000Z",
      day: 1,
      rules: { ...DEFAULT_RULES, allowConsecutiveGuard: false },
      roleCounts: {
        ...createEmptyRoleCounts(),
        werewolf: 1,
        seer: 1,
        knight: 1,
        fox: 1,
        villager: 2,
      },
      players: basePlayers,
      phase: {
        kind: "night_intro",
        day: 1,
      },
      seerReports: [],
      mediumReports: [],
      lastExecuted: null,
      lastGuardedPlayerId: null,
      truthLog: [],
      stats: {
        guardSuccessCount: 0,
        foxCurseCount: 0,
        foxImmuneCount: 0,
        randomTiebreakCount: 0,
      },
    };

    state = mustApply(state, { type: "START_NIGHT_PASS" });

    // Night 1: Werewolf attacks p-2 (seer), Seer divines p-5 (villager), Knight guards p-2 (GJ!)
    while (state.phase.kind === "night_action") {
      state = mustApply(state, { type: "UNLOCK_CURRENT_PLAYER" });
      const actor = getActivePassPlayer(state);
      if (actor === null) {
        throw new Error("Missing actor");
      }
      if (actor.role === "werewolf") {
        state = mustApply(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "attack", targetId: "p-2", signal: "stealth" },
        });
      } else if (actor.role === "seer") {
        state = mustApply(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "divine", targetId: "p-5" },
        });
      } else if (actor.role === "knight") {
        state = mustApply(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "guard", targetId: "p-2" },
        });
      } else {
        const suspect = state.players.find((p) => p.id !== actor.id);
        state = mustApply(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "cover", suspectId: suspect?.id ?? "p-1" },
        });
      }
      state = mustApply(state, { type: "COMPLETE_PLAYER_HANDOFF" });
    }

    expect(state.phase.kind).toBe("awaiting_reveal");
    if (state.phase.kind === "awaiting_reveal") {
      expect(state.phase.pending.type).toBe("dawn");
    }
    state = mustApply(state, { type: "REVEAL_PENDING_PHASE" });
    expect(state.phase.kind).toBe("dawn_briefing");
    if (state.phase.kind === "dawn_briefing") {
      expect(state.phase.victims).toEqual([]);
    }
    expect(state.stats.guardSuccessCount).toBe(1);
    expect(state.lastGuardedPlayerId).toBe("p-2");

    // Verify knight cannot guard p-2 again on Night 2
    const knight = state.players.find((player) => player.role === "knight");
    if (knight === undefined) {
      throw new Error("Knight missing");
    }
    const legalNight2 = getLegalNightTargets(state, knight).map((player) => player.id);
    expect(legalNight2).not.toContain("p-2");

    // Night 2: Werewolf attacks Fox (p-4 -> immune), Seer divines Fox (p-4 -> CURSE even if knight guards p-4!)
    state = mustApply(state, { type: "ADVANCE_FROM_DAWN" });
    state = mustApply(state, { type: "START_DAY_VOTING" });
    state = mustApply(state, {
      type: "RESOLVE_TABLETOP_VOTE",
      resolution: { mode: "execute", targetId: "p-6" },
    });
    state = mustApply(state, { type: "ADVANCE_FROM_VOTE_RESULT" });
    state = mustApply(state, { type: "START_NIGHT_PASS" });

    while (state.phase.kind === "night_action") {
      state = mustApply(state, { type: "UNLOCK_CURRENT_PLAYER" });
      const actor = getActivePassPlayer(state);
      if (actor === null) {
        throw new Error("Missing actor");
      }
      if (actor.role === "werewolf") {
        state = mustApply(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "attack", targetId: "p-4", signal: "focus_target" },
        });
      } else if (actor.role === "seer") {
        state = mustApply(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "divine", targetId: "p-4" },
        });
      } else if (actor.role === "knight") {
        state = mustApply(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "guard", targetId: "p-5" },
        });
      } else {
        const suspect = state.players.find((p) => p.status.state === "alive" && p.id !== actor.id);
        state = mustApply(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "cover", suspectId: suspect?.id ?? "p-1" },
        });
      }
      state = mustApply(state, { type: "COMPLETE_PLAYER_HANDOFF" });
    }

    // Before revealing dawn, cursed fox must still appear alive so the last player/monitor sees no spoiler
    expect(state.phase.kind).toBe("awaiting_reveal");
    expect(state.players.find((p) => p.id === "p-4")?.status.state).toBe("alive");

    state = mustApply(state, { type: "REVEAL_PENDING_PHASE" });
    expect(state.phase.kind).toBe("dawn_briefing");
    if (state.phase.kind === "dawn_briefing") {
      expect(state.phase.victims).toEqual([{ playerId: "p-4", reason: "curse" }]);
    }
    // Seer sees fox as human ("白") even though it curses the fox!
    const foxReport = state.seerReports.find((report) => report.targetId === "p-4");
    expect(foxReport?.result).toBe("human");
    expect(state.stats.foxCurseCount).toBe(1);
    expect(state.stats.foxImmuneCount).toBe(1);
  });

  it("evaluates fox victory hijack when wolves are eliminated or reach parity with fox alive", () => {
    const villageClearedWithFox = makeFixedPlayers(["fox", "villager", "villager"]);
    expect(evaluateVictory(villageClearedWithFox)?.winner).toBe("fox");

    const wolvesParityWithFox = makeFixedPlayers(["werewolf", "fox", "villager"]);
    expect(evaluateVictory(wolvesParityWithFox)?.winner).toBe("fox");

    const wolvesParityWithMadman = makeFixedPlayers(["werewolf", "madman"]);
    // Madman counts as human parity (1 wolf vs 1 human -> wolves win)
    expect(evaluateVictory(wolvesParityWithMadman)?.winner).toBe("werewolf");

    const villageContinuesWithWolf = makeFixedPlayers(["werewolf", "madman", "villager"]);
    // 1 wolf vs 2 human parity (madman + villager) -> game continues
    expect(evaluateVictory(villageContinuesWithWolf)).toBeNull();
  });

  it("resolves round-1 ties into a runoff and round-2 ties according to tieRule", () => {
    const players = makeFixedPlayers(["werewolf", "villager", "villager", "villager"]);
    const baseState: GameState = {
      matchId: "tiematch0001",
      villageTitle: "決選村",
      createdAt: "2026-12-30T00:00:00.000Z",
      day: 1,
      rules: { ...DEFAULT_RULES, votingMode: "secret_pass", tieRule: "runoff_then_no_execution" },
      roleCounts: { ...createEmptyRoleCounts(), werewolf: 1, villager: 3 },
      players,
      phase: {
        kind: "day_voting",
        day: 1,
        round: 1,
        candidates: ["p-1", "p-2", "p-3", "p-4"],
        voterQueue: ["p-1", "p-2", "p-3", "p-4"],
        cursor: 0,
        unlocked: false,
        ballots: [],
        lastVoterTargetId: null,
      },
      seerReports: [],
      mediumReports: [],
      lastExecuted: null,
      lastGuardedPlayerId: null,
      truthLog: [],
      stats: {
        guardSuccessCount: 0,
        foxCurseCount: 0,
        foxImmuneCount: 0,
        randomTiebreakCount: 0,
      },
    };

    const votesRound1: Record<string, string> = {
      "p-1": "p-2",
      "p-2": "p-1",
      "p-3": "p-1",
      "p-4": "p-2",
    };

    let state = baseState;
    while (state.phase.kind === "day_voting") {
      state = mustApply(state, { type: "UNLOCK_CURRENT_PLAYER" });
      const voter = getActivePassPlayer(state);
      const targetId = voter === null ? "" : (votesRound1[voter.id] ?? "");
      state = mustApply(state, { type: "CAST_SECRET_VOTE", targetId });
      state = mustApply(state, { type: "COMPLETE_PLAYER_HANDOFF" });
    }

    expect(state.phase.kind).toBe("awaiting_reveal");
    if (state.phase.kind === "awaiting_reveal") {
      expect(state.phase.pending.type).toBe("vote");
    }
    expect(state.players.every((p) => p.status.state === "alive")).toBe(true);

    state = mustApply(state, { type: "REVEAL_PENDING_PHASE" });
    expect(state.phase.kind).toBe("vote_result");
    if (state.phase.kind === "vote_result") {
      expect(state.phase.outcome.kind).toBe("runoff");
    }

    state = mustApply(state, { type: "ADVANCE_FROM_VOTE_RESULT" });
    expect(state.phase.kind).toBe("day_voting");
    if (state.phase.kind === "day_voting") {
      expect(state.phase.round).toBe(2);
      expect(state.phase.voterQueue).toEqual(["p-3", "p-4"]);
    }

    // Round 2 tie: p-3 votes p-1, p-4 votes p-2 -> no_execution
    const votesRound2: Record<string, string> = { "p-3": "p-1", "p-4": "p-2" };
    while (state.phase.kind === "day_voting") {
      state = mustApply(state, { type: "UNLOCK_CURRENT_PLAYER" });
      const voter = getActivePassPlayer(state);
      const targetId = voter === null ? "" : (votesRound2[voter.id] ?? "");
      state = mustApply(state, { type: "CAST_SECRET_VOTE", targetId });
      state = mustApply(state, { type: "COMPLETE_PLAYER_HANDOFF" });
    }

    expect(state.phase.kind).toBe("awaiting_reveal");
    if (state.phase.kind === "awaiting_reveal") {
      expect(state.phase.pending.type).toBe("vote");
    }
    expect(state.players.every((p) => p.status.state === "alive")).toBe(true);

    state = mustApply(state, { type: "REVEAL_PENDING_PHASE" });
    expect(state.phase.kind).toBe("vote_result");
    if (state.phase.kind === "vote_result") {
      expect(state.phase.outcome.kind).toBe("no_execution");
    }
    expect(state.lastExecuted).toBeNull();
  });
});
