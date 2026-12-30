import { ROLE_DEFINITIONS, buildMatchChronicle, getActivePassPlayer } from "../game/index.ts";
import type { GameState, Player, SetupConfig, VoteBallot, VoteTallyEntry } from "../game/index.ts";
import type {
  LiveActiveTurn,
  LiveNightSnapshot,
  LiveParitySummary,
  LiveRoomSnapshot,
  LiveTimerState,
  LiveVotingSnapshot,
} from "./protocol.ts";

function findPlayerName(players: ReadonlyArray<Player>, id: string | null): string {
  if (id === null) {
    return "不明";
  }
  return players.find((player) => player.id === id)?.name ?? "不明";
}

function buildPhaseLabel(state: GameState): string {
  switch (state.phase.kind) {
    case "role_reveal":
      return `役職配布 (${state.phase.cursor + 1}/${state.phase.queue.length})`;
    case "awaiting_reveal": {
      const { pending } = state.phase;
      if (pending.type === "first_morning") {
        return "役職配布完了・中央待機";
      }
      if (pending.type === "dawn") {
        return `${pending.day}日目夜完了・夜明け待機`;
      }
      return `${pending.day}日目・開票待機`;
    }
    case "dawn_briefing":
      return `${state.phase.day}日目・朝の発表`;
    case "day_discussion":
      return `${state.phase.day}日目・昼の議論`;
    case "day_voting":
      return state.phase.round === 2
        ? `${state.phase.day}日目・決選投票`
        : `${state.phase.day}日目・投票`;
    case "vote_result":
      return `${state.phase.day}日目・投票結果`;
    case "night_intro":
      return `${state.phase.day}日目・夜の開始`;
    case "night_action":
      return `${state.phase.day}日目・夜の行動 (${state.phase.cursor + 1}/${state.phase.queue.length})`;
    case "game_over":
      return "ゲーム終了";
  }
}

export function computeLiveParity(players: ReadonlyArray<Player>): LiveParitySummary {
  let aliveWolves = 0;
  let aliveHumans = 0;
  let aliveMadmen = 0;
  let aliveFoxes = 0;

  for (const player of players) {
    if (player.status.state !== "alive") {
      continue;
    }
    if (player.role === "werewolf") {
      aliveWolves += 1;
    } else if (player.role === "fox") {
      aliveFoxes += 1;
    } else {
      aliveHumans += 1;
      if (player.role === "madman") {
        aliveMadmen += 1;
      }
    }
  }

  const remainingExecutions =
    aliveWolves === 0 ? 0 : Math.max(0, Math.ceil((aliveHumans - aliveWolves) / 2));
  const nonMadmanHumans = aliveHumans - aliveMadmen;
  const powerPlayAlert = aliveWolves > 0 && aliveWolves + aliveMadmen >= nonMadmanHumans;

  return {
    aliveWolves,
    aliveHumans,
    aliveMadmen,
    aliveFoxes,
    remainingExecutions,
    powerPlayAlert,
  };
}

function buildRunningTally(
  candidates: ReadonlyArray<string>,
  ballots: ReadonlyArray<VoteBallot>,
): Array<VoteTallyEntry> {
  const counts = new Map<string, number>();
  for (const id of candidates) {
    counts.set(id, 0);
  }
  for (const ballot of ballots) {
    counts.set(ballot.targetId, (counts.get(ballot.targetId) ?? 0) + 1);
  }
  const list: Array<VoteTallyEntry> = [];
  for (const [candidateId, count] of counts.entries()) {
    list.push({ candidateId, count });
  }
  list.sort((a, b) => b.count - a.count);
  return list;
}

function buildActiveTurn(state: GameState): LiveActiveTurn | null {
  const actor = getActivePassPlayer(state);
  if (actor === null) {
    return null;
  }

  if (state.phase.kind === "role_reveal") {
    const completed = state.phase.turnAction.status === "completed";
    let actionSummary: string | null = null;
    if (completed && state.phase.turnAction.seerReport !== null) {
      const rep = state.phase.turnAction.seerReport;
      const targetName = findPlayerName(state.players, rep.targetId);
      actionSummary = `${targetName} → ${rep.result === "werewolf" ? "黒（人狼）" : "白（人間）"}`;
    } else if (completed) {
      actionSummary = "役職確認済み";
    }
    return {
      playerId: actor.id,
      playerName: actor.name,
      seat: actor.seat,
      role: actor.role,
      step: state.phase.cursor + 1,
      totalSteps: state.phase.queue.length,
      unlocked: state.phase.unlocked,
      completed,
      actionSummary,
    };
  }

  if (state.phase.kind === "day_voting" && state.rules.votingMode === "secret_pass") {
    const targetId = state.phase.lastVoterTargetId;
    return {
      playerId: actor.id,
      playerName: actor.name,
      seat: actor.seat,
      role: actor.role,
      step: state.phase.cursor + 1,
      totalSteps: state.phase.voterQueue.length,
      unlocked: state.phase.unlocked,
      completed: targetId !== null,
      actionSummary:
        targetId === null ? null : `${findPlayerName(state.players, targetId)} に投票確定`,
    };
  }

  if (state.phase.kind === "night_action") {
    const completed = state.phase.turnAction.status === "completed";
    let actionSummary: string | null = null;
    if (completed) {
      if (actor.role === "seer" && state.phase.turnAction.seerReport !== null) {
        const rep = state.phase.turnAction.seerReport;
        const targetName = findPlayerName(state.players, rep.targetId);
        actionSummary = `占い: ${targetName} → ${rep.result === "werewolf" ? "黒（人狼）" : "白（人間）"}`;
      } else if (actor.role === "werewolf" && state.phase.draft.attackTargetId !== null) {
        actionSummary = `襲撃予定: ${findPlayerName(state.players, state.phase.draft.attackTargetId)}`;
      } else if (actor.role === "knight" && state.phase.draft.guardTargetId !== null) {
        actionSummary = `護衛: ${findPlayerName(state.players, state.phase.draft.guardTargetId)}`;
      } else {
        actionSummary = `${ROLE_DEFINITIONS[actor.role].name} 確認済み`;
      }
    }
    return {
      playerId: actor.id,
      playerName: actor.name,
      seat: actor.seat,
      role: actor.role,
      step: state.phase.cursor + 1,
      totalSteps: state.phase.queue.length,
      unlocked: state.phase.unlocked,
      completed,
      actionSummary,
    };
  }

  return null;
}

function buildVotingSnapshot(state: GameState): LiveVotingSnapshot | null {
  if (state.phase.kind === "day_voting") {
    return {
      round: state.phase.round,
      votingMode: state.rules.votingMode,
      voteBallotVisibility: state.rules.voteBallotVisibility,
      candidates: [...state.phase.candidates],
      ballots: [...state.phase.ballots],
      tally: buildRunningTally(state.phase.candidates, state.phase.ballots),
      outcome: null,
    };
  }
  if (state.phase.kind === "awaiting_reveal" && state.phase.pending.type === "vote") {
    return {
      round: state.phase.pending.round,
      votingMode: state.rules.votingMode,
      voteBallotVisibility: state.rules.voteBallotVisibility,
      candidates: [...state.phase.pending.candidates],
      ballots: [...state.phase.pending.ballots],
      tally: buildRunningTally(state.phase.pending.candidates, state.phase.pending.ballots),
      outcome: null,
    };
  }
  if (state.phase.kind === "vote_result") {
    const outcome =
      state.phase.outcome.kind === "runoff"
        ? {
            kind: "runoff" as const,
            candidateIds: [...state.phase.outcome.candidateIds],
          }
        : state.phase.outcome;
    return {
      round: state.phase.round,
      votingMode: state.rules.votingMode,
      voteBallotVisibility: state.rules.voteBallotVisibility,
      candidates: state.phase.tally.map((entry) => entry.candidateId),
      ballots: [...state.phase.ballots],
      tally: [...state.phase.tally],
      outcome,
    };
  }
  return null;
}

function buildNightSnapshot(state: GameState): LiveNightSnapshot | null {
  const draft =
    state.phase.kind === "night_action"
      ? state.phase.draft
      : state.phase.kind === "awaiting_reveal" && state.phase.pending.type === "dawn"
        ? state.phase.pending.draft
        : null;
  if (draft === null) {
    return null;
  }
  const gjPreview =
    draft.attackTargetId !== null &&
    draft.guardTargetId !== null &&
    draft.attackTargetId === draft.guardTargetId;
  const seerTarget =
    draft.seerTargetId === null
      ? undefined
      : state.players.find((player) => player.id === draft.seerTargetId);
  const foxCursePreview =
    seerTarget !== undefined && seerTarget.status.state === "alive" && seerTarget.role === "fox";

  return {
    wolfProposal: draft.wolfProposal,
    attackTargetId: draft.attackTargetId,
    seerTargetId: draft.seerTargetId,
    guardTargetId: draft.guardTargetId,
    guardActorId: draft.guardActorId,
    gjPreview,
    foxCursePreview,
  };
}

export function buildLiveRoomSnapshot(params: {
  readonly setup: SetupConfig;
  readonly gameState: GameState | null;
  readonly timer: LiveTimerState | null;
  readonly revision: number;
  readonly now?: string;
}): LiveRoomSnapshot {
  const { setup, gameState, timer, revision } = params;
  const updatedAt = params.now ?? new Date().toISOString();

  if (gameState === null) {
    return {
      villageTitle: setup.villageTitle.trim().length > 0 ? setup.villageTitle.trim() : "月影の村",
      revision,
      updatedAt,
      stage: {
        kind: "setup",
        setup: {
          villageTitle: setup.villageTitle,
          players: setup.players.map((draft) => ({ id: draft.id, name: draft.name })),
          roleCounts: { ...setup.roleCounts },
          rules: { ...setup.rules },
        },
      },
    };
  }

  const mutableTruthLog = gameState.truthLog.map((entry) =>
    entry.kind === "dawn" ? { ...entry, victimIds: [...entry.victimIds] } : { ...entry },
  );
  const rawChronicle = gameState.phase.kind === "game_over" ? buildMatchChronicle(gameState) : null;
  const mutableChronicle =
    rawChronicle === null
      ? null
      : {
          ...rawChronicle,
          players: rawChronicle.players.map((player) => ({ ...player })),
          truthLog: rawChronicle.truthLog.map((entry) =>
            entry.kind === "dawn" ? { ...entry, victimIds: [...entry.victimIds] } : { ...entry },
          ),
          highlights: [...rawChronicle.highlights],
        };

  return {
    villageTitle: gameState.villageTitle,
    revision,
    updatedAt,
    stage: {
      kind: "active",
      matchId: gameState.matchId,
      day: gameState.day,
      phaseKind: gameState.phase.kind,
      phaseLabel: buildPhaseLabel(gameState),
      rules: { ...gameState.rules },
      roleCounts: { ...gameState.roleCounts },
      players: gameState.players.map((player) => ({
        id: player.id,
        name: player.name,
        seat: player.seat,
        role: player.role,
        status: player.status,
        publicNote: player.publicNote,
      })),
      parity: computeLiveParity(gameState.players),
      activeTurn: buildActiveTurn(gameState),
      timer: gameState.phase.kind === "day_discussion" ? timer : null,
      voting: buildVotingSnapshot(gameState),
      night: buildNightSnapshot(gameState),
      dawnVictims: gameState.phase.kind === "dawn_briefing" ? [...gameState.phase.victims] : [],
      seerReports: [...gameState.seerReports],
      mediumReports: [...gameState.mediumReports],
      truthLog: mutableTruthLog,
      winner: gameState.phase.kind === "game_over" ? gameState.phase.winner : null,
      chronicle: mutableChronicle,
    },
  };
}
