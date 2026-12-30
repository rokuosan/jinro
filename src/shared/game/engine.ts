import { resolvePlayerName, validateSetup } from "./presets.ts";
import { ROLE_DEFINITIONS, ROLE_ORDER } from "./roles.ts";
import type { RoleCounts, RoleId } from "./roles.ts";
import type {
  ActionResult,
  AnyGameAction,
  ChroniclePlayer,
  DawnVictim,
  GameState,
  MatchChronicle,
  NightDraft,
  Player,
  SeerReport,
  SetupConfig,
  TruthLogEntry,
  VictoryInfo,
  VoteBallot,
  VoteOutcome,
  VoteTallyEntry,
} from "./types.ts";

export type RandomSource = () => number;

export function defaultRandomSource(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const value = buf[0] ?? 0;
  return value / 0x1_00_00_00_00;
}

function shuffle<T>(items: ReadonlyArray<T>, rng: RandomSource): Array<T> {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const current = copy[i];
    const swap = copy[j];
    if (current !== undefined && swap !== undefined) {
      copy[i] = swap;
      copy[j] = current;
    }
  }
  return copy;
}

function generateMatchId(rng: RandomSource): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 12; i += 1) {
    const idx = Math.floor(rng() * alphabet.length);
    out += alphabet.charAt(idx);
  }
  return out;
}

function ok(state: GameState): ActionResult {
  return { ok: true, state, error: null };
}

function fail(state: GameState, error: string): ActionResult {
  return { ok: false, state, error };
}

function getPlayerById(players: ReadonlyArray<Player>, id: string): Player | undefined {
  return players.find((player) => player.id === id);
}

function alivePlayerIds(players: ReadonlyArray<Player>): Array<string> {
  return players.flatMap((player) => (player.status.state === "alive" ? [player.id] : []));
}

function createEmptyNightDraft(): NightDraft {
  return {
    wolfProposal: null,
    attackTargetId: null,
    seerTargetId: null,
    guardTargetId: null,
    guardActorId: null,
    seerActorId: null,
    coverSuspicionCount: 0,
  };
}

export function evaluateVictory(players: ReadonlyArray<Player>): VictoryInfo | null {
  let aliveWolves = 0;
  let aliveHumans = 0;
  let aliveFoxes = 0;

  for (const player of players) {
    if (player.status.state !== "alive") {
      continue;
    }
    const parity = ROLE_DEFINITIONS[player.role].parity;
    if (parity === "werewolf") {
      aliveWolves += 1;
    } else if (parity === "human") {
      aliveHumans += 1;
    } else {
      aliveFoxes += 1;
    }
  }

  if (aliveWolves === 0) {
    if (aliveFoxes > 0) {
      return {
        winner: "fox",
        reason: "人狼が全滅した時点で妖狐が生存していたため、妖狐が勝利を乗っ取りました。",
      };
    }
    return {
      winner: "village",
      reason: "すべての人狼を追放し、村に平和が戻りました。",
    };
  }

  if (aliveWolves >= aliveHumans) {
    if (aliveFoxes > 0) {
      return {
        winner: "fox",
        reason: "人狼が村を制圧した時点で妖狐が生存していたため、妖狐が勝利を乗っ取りました。",
      };
    }
    return {
      winner: "werewolf",
      reason: "人狼の数が人間の数に並び、夜の闇が村を支配しました。",
    };
  }

  return null;
}

export function createMatch(
  config: SetupConfig,
  options?: { readonly rng?: RandomSource; readonly now?: string },
): GameState {
  const validation = validateSetup(config);
  if (!validation.valid) {
    throw new Error(validation.errors[0] ?? "ゲーム設定が不正です。");
  }

  const rng = options?.rng ?? defaultRandomSource;
  const now = options?.now ?? new Date().toISOString();

  const rolePool: Array<RoleId> = [];
  for (const role of ROLE_ORDER) {
    for (let i = 0; i < config.roleCounts[role]; i += 1) {
      rolePool.push(role);
    }
  }
  const assignedRoles = shuffle(rolePool, rng);

  const players: Array<Player> = config.players.map((draft, idx) => {
    const role = assignedRoles[idx] ?? "villager";
    return {
      id: draft.id,
      name: resolvePlayerName(draft.name, idx),
      seat: idx + 1,
      role,
      status: { state: "alive" },
      publicNote: { claim: "none", mark: "neutral" },
    };
  });

  const seerReports: Array<SeerReport> = [];
  const truthLog: Array<TruthLogEntry> = [];

  if (config.rules.firstNightSeer === "random_white") {
    for (const seer of players) {
      if (seer.role !== "seer") {
        continue;
      }
      const whiteCandidates = players.filter(
        (candidate) =>
          candidate.id !== seer.id && candidate.role !== "werewolf" && candidate.role !== "fox",
      );
      const fallbackCandidates = players.filter(
        (candidate) => candidate.id !== seer.id && candidate.role !== "werewolf",
      );
      const pool = whiteCandidates.length > 0 ? whiteCandidates : fallbackCandidates;
      const target = pool[Math.floor(rng() * pool.length)];
      if (target !== undefined) {
        seerReports.push({
          day: 0,
          seerId: seer.id,
          targetId: target.id,
          result: "human",
          kind: "oracle",
        });
        truthLog.push({
          kind: "oracle",
          day: 0,
          seerId: seer.id,
          targetId: target.id,
          result: "human",
        });
      }
    }
  }

  return {
    matchId: generateMatchId(rng),
    villageTitle: config.villageTitle.trim().length > 0 ? config.villageTitle.trim() : "月影の村",
    createdAt: now,
    day: 0,
    rules: { ...config.rules },
    roleCounts: { ...config.roleCounts },
    players,
    phase: {
      kind: "role_reveal",
      queue: players.map((player) => player.id),
      cursor: 0,
      unlocked: false,
      turnAction: { status: "pending" },
      pendingNightZeroCurseTargetId: null,
    },
    seerReports,
    mediumReports: [],
    lastExecuted: null,
    lastGuardedPlayerId: null,
    truthLog,
    stats: {
      guardSuccessCount: 0,
      foxCurseCount: 0,
      foxImmuneCount: 0,
      randomTiebreakCount: 0,
    },
  };
}

export function getActivePassPlayer(state: GameState): Player | null {
  switch (state.phase.kind) {
    case "role_reveal": {
      const id = state.phase.queue[state.phase.cursor];
      return id === undefined ? null : (getPlayerById(state.players, id) ?? null);
    }
    case "day_voting": {
      if (state.rules.votingMode !== "secret_pass") {
        return null;
      }
      const id = state.phase.voterQueue[state.phase.cursor];
      return id === undefined ? null : (getPlayerById(state.players, id) ?? null);
    }
    case "night_action": {
      const id = state.phase.queue[state.phase.cursor];
      return id === undefined ? null : (getPlayerById(state.players, id) ?? null);
    }
    case "awaiting_reveal":
    case "dawn_briefing":
    case "day_discussion":
    case "vote_result":
    case "night_intro":
    case "game_over":
      return null;
  }
}

export function isLastAliveWerewolfInQueue(
  players: ReadonlyArray<Player>,
  queue: ReadonlyArray<string>,
  cursor: number,
): boolean {
  for (let i = cursor + 1; i < queue.length; i += 1) {
    const id = queue[i];
    if (id === undefined) {
      continue;
    }
    const candidate = getPlayerById(players, id);
    if (candidate !== undefined && candidate.role === "werewolf") {
      return false;
    }
  }
  return true;
}

export function getLegalNightTargets(state: GameState, actor: Player): Array<Player> {
  const aliveOthers = state.players.filter(
    (candidate) => candidate.status.state === "alive" && candidate.id !== actor.id,
  );

  switch (actor.role) {
    case "werewolf":
      return aliveOthers.filter((candidate) => candidate.role !== "werewolf");
    case "knight": {
      if (state.rules.allowConsecutiveGuard || state.lastGuardedPlayerId === null) {
        return aliveOthers;
      }
      const filtered = aliveOthers.filter(
        (candidate) => candidate.id !== state.lastGuardedPlayerId,
      );
      return filtered.length > 0 ? filtered : aliveOthers;
    }
    case "seer":
    case "medium":
    case "villager":
    case "madman":
    case "fox":
      return aliveOthers;
  }
}

export function getLegalVoteTargets(state: GameState, voterId: string): Array<Player> {
  if (state.phase.kind !== "day_voting") {
    return [];
  }
  const candidateSet = new Set(state.phase.candidates);
  return state.players.filter(
    (player) =>
      player.status.state === "alive" && candidateSet.has(player.id) && player.id !== voterId,
  );
}

export function getAliveCounts(players: ReadonlyArray<Player>): {
  readonly alive: number;
  readonly dead: number;
  readonly total: number;
} {
  let alive = 0;
  for (const player of players) {
    if (player.status.state === "alive") {
      alive += 1;
    }
  }
  return { alive, dead: players.length - alive, total: players.length };
}

export function getRoleSummaryEntries(
  roleCounts: RoleCounts,
): Array<{ readonly role: RoleId; readonly count: number }> {
  const entries: Array<{ readonly role: RoleId; readonly count: number }> = [];
  for (const role of ROLE_ORDER) {
    const count = roleCounts[role];
    if (count > 0) {
      entries.push({ role, count });
    }
  }
  return entries;
}

function buildTally(
  candidates: ReadonlyArray<string>,
  ballots: ReadonlyArray<VoteBallot>,
): Array<VoteTallyEntry> {
  const counts = new Map<string, number>();
  for (const candidateId of candidates) {
    counts.set(candidateId, 0);
  }
  for (const ballot of ballots) {
    counts.set(ballot.targetId, (counts.get(ballot.targetId) ?? 0) + 1);
  }
  const tally: Array<VoteTallyEntry> = [];
  for (const [candidateId, count] of counts.entries()) {
    tally.push({ candidateId, count });
  }
  tally.sort((a, b) => b.count - a.count);
  return tally;
}

function resolveExecution(
  state: GameState,
  targetId: string,
  tally: ReadonlyArray<VoteTallyEntry>,
  ballots: ReadonlyArray<VoteBallot>,
  round: 1 | 2,
  byRandomTiebreak: boolean,
): GameState {
  const target = getPlayerById(state.players, targetId);
  const mediumResult = target === undefined ? "human" : ROLE_DEFINITIONS[target.role].mediumResult;
  const updatedPlayers: Array<Player> = state.players.map((player) =>
    player.id === targetId
      ? { ...player, status: { state: "dead", day: state.day, reason: "execution" } }
      : player,
  );
  const mediumReport = { day: state.day, targetId, result: mediumResult };
  const pendingWinner = evaluateVictory(updatedPlayers);
  const outcome: VoteOutcome = { kind: "executed", targetId, byRandomTiebreak };

  const truthEntries: Array<TruthLogEntry> = [
    { kind: "execution", day: state.day, targetId, byRandomTiebreak },
  ];
  if (pendingWinner !== null) {
    truthEntries.push({
      kind: "victory",
      day: state.day,
      winner: pendingWinner.winner,
      reason: pendingWinner.reason,
    });
  }

  return {
    ...state,
    players: updatedPlayers,
    lastExecuted: mediumReport,
    mediumReports: [...state.mediumReports, mediumReport],
    truthLog: [...state.truthLog, ...truthEntries],
    stats: {
      ...state.stats,
      randomTiebreakCount: state.stats.randomTiebreakCount + (byRandomTiebreak ? 1 : 0),
    },
    phase: {
      kind: "vote_result",
      day: state.day,
      round,
      tally,
      ballots,
      outcome,
      pendingWinner,
    },
  };
}

function finalizeSecretBallots(
  state: GameState,
  round: 1 | 2,
  candidates: ReadonlyArray<string>,
  ballots: ReadonlyArray<VoteBallot>,
  rng: RandomSource,
): GameState {
  const tally = buildTally(candidates, ballots);
  const highest = tally[0]?.count ?? 0;
  const topIds = tally.filter((entry) => entry.count === highest).map((entry) => entry.candidateId);

  if (topIds.length === 1 && topIds[0] !== undefined) {
    return resolveExecution(state, topIds[0], tally, ballots, round, false);
  }

  if (round === 1 && topIds.length >= 2) {
    return {
      ...state,
      phase: {
        kind: "vote_result",
        day: state.day,
        round,
        tally,
        ballots,
        outcome: { kind: "runoff", candidateIds: topIds },
        pendingWinner: null,
      },
    };
  }

  if (state.rules.tieRule === "runoff_then_random" && topIds.length >= 1) {
    const picked = topIds[Math.floor(rng() * topIds.length)] ?? topIds[0];
    if (picked !== undefined) {
      return resolveExecution(state, picked, tally, ballots, round, true);
    }
  }

  const pendingWinner = evaluateVictory(state.players);
  const truthEntries: Array<TruthLogEntry> = [{ kind: "no_execution", day: state.day }];
  if (pendingWinner !== null) {
    truthEntries.push({
      kind: "victory",
      day: state.day,
      winner: pendingWinner.winner,
      reason: pendingWinner.reason,
    });
  }

  return {
    ...state,
    lastExecuted: null,
    truthLog: [...state.truthLog, ...truthEntries],
    phase: {
      kind: "vote_result",
      day: state.day,
      round,
      tally,
      ballots,
      outcome: { kind: "no_execution" },
      pendingWinner,
    },
  };
}

function finalizeNightPhase(state: GameState, draft: NightDraft, rng: RandomSource): GameState {
  const nextDay = state.day + 1;
  const truthEntries: Array<TruthLogEntry> = [];
  let guardSuccessCount = state.stats.guardSuccessCount;
  let foxCurseCount = state.stats.foxCurseCount;
  let foxImmuneCount = state.stats.foxImmuneCount;

  const deathReasons = new Map<string, "attack" | "curse">();
  const guardedId = draft.guardTargetId;
  const attackedId = draft.attackTargetId;
  const blockedAttack = attackedId !== null && guardedId !== null && attackedId === guardedId;

  if (draft.guardActorId !== null && guardedId !== null) {
    truthEntries.push({
      kind: "guard",
      day: state.day,
      knightId: draft.guardActorId,
      targetId: guardedId,
      blockedAttack,
    });
  }

  if (attackedId !== null) {
    const target = getPlayerById(state.players, attackedId);
    const actorId = draft.wolfProposal?.byPlayerId ?? "";
    if (blockedAttack) {
      guardSuccessCount += 1;
      truthEntries.push({
        kind: "attack",
        day: state.day,
        actorId,
        targetId: attackedId,
        outcome: "guarded",
      });
    } else if (target !== undefined && target.role === "fox") {
      foxImmuneCount += 1;
      truthEntries.push({
        kind: "attack",
        day: state.day,
        actorId,
        targetId: attackedId,
        outcome: "fox_immune",
      });
    } else {
      deathReasons.set(attackedId, "attack");
      truthEntries.push({
        kind: "attack",
        day: state.day,
        actorId,
        targetId: attackedId,
        outcome: "killed",
      });
    }
  }

  if (draft.seerTargetId !== null) {
    const target = getPlayerById(state.players, draft.seerTargetId);
    if (target !== undefined && target.status.state === "alive" && target.role === "fox") {
      deathReasons.set(target.id, "curse");
      foxCurseCount += 1;
    }
  }

  const rawVictims: Array<DawnVictim> = [];
  for (const [playerId, reason] of deathReasons.entries()) {
    rawVictims.push({ playerId, reason });
  }
  const victims = shuffle(rawVictims, rng);

  const updatedPlayers: Array<Player> = state.players.map((player) => {
    const reason = deathReasons.get(player.id);
    if (reason === undefined) {
      return player;
    }
    return {
      ...player,
      status: { state: "dead", day: nextDay, reason },
    };
  });

  truthEntries.push({
    kind: "dawn",
    day: nextDay,
    victimIds: victims.map((victim) => victim.playerId),
  });

  const pendingWinner = evaluateVictory(updatedPlayers);
  if (pendingWinner !== null) {
    truthEntries.push({
      kind: "victory",
      day: nextDay,
      winner: pendingWinner.winner,
      reason: pendingWinner.reason,
    });
  }

  return {
    ...state,
    day: nextDay,
    players: updatedPlayers,
    lastGuardedPlayerId: guardedId,
    truthLog: [...state.truthLog, ...truthEntries],
    stats: {
      ...state.stats,
      guardSuccessCount,
      foxCurseCount,
      foxImmuneCount,
    },
    phase: {
      kind: "dawn_briefing",
      day: nextDay,
      isFirstMorning: false,
      victims,
      pendingWinner,
    },
  };
}

export function applyGameAction(
  state: GameState,
  action: AnyGameAction,
  options?: { readonly rng?: RandomSource; readonly now?: string },
): ActionResult {
  const rng = options?.rng ?? defaultRandomSource;
  const now = options?.now ?? new Date().toISOString();

  switch (action.type) {
    case "UNLOCK_CURRENT_PLAYER": {
      if (
        state.phase.kind !== "role_reveal" &&
        state.phase.kind !== "day_voting" &&
        state.phase.kind !== "night_action"
      ) {
        return fail(state, "現在はプレイヤー確認フェーズではありません。");
      }
      if (state.phase.unlocked) {
        return ok(state);
      }
      return ok({
        ...state,
        phase: { ...state.phase, unlocked: true },
      });
    }

    case "SUBMIT_ROLE_REVEAL_ACTION": {
      if (state.phase.kind !== "role_reveal") {
        return fail(state, "役職配布フェーズではありません。");
      }
      if (!state.phase.unlocked) {
        return fail(state, "先に本人確認を行って画面を開いてください。");
      }
      const actor = getActivePassPlayer(state);
      if (actor === null) {
        return fail(state, "現在のプレイヤーが見つかりません。");
      }
      if (state.phase.turnAction.status === "completed") {
        return ok(state);
      }

      if (actor.role === "seer" && state.rules.firstNightSeer === "free_choice") {
        if (action.submission.type !== "divine") {
          return fail(state, "初夜の占い対象を選択してください。");
        }
        const target = getPlayerById(state.players, action.submission.targetId);
        if (target === undefined || target.id === actor.id) {
          return fail(state, "自分以外のプレイヤーを1名選択してください。");
        }
        const result = ROLE_DEFINITIONS[target.role].divinationResult;
        const report: SeerReport = {
          day: 0,
          seerId: actor.id,
          targetId: target.id,
          result,
          kind: "divination",
        };
        const cursedFox = target.role === "fox";
        return ok({
          ...state,
          seerReports: [...state.seerReports, report],
          truthLog: [
            ...state.truthLog,
            {
              kind: "divination",
              day: 0,
              seerId: actor.id,
              targetId: target.id,
              result,
              cursedFox,
            },
          ],
          phase: {
            ...state.phase,
            turnAction: { status: "completed", seerReport: report },
            pendingNightZeroCurseTargetId: cursedFox
              ? target.id
              : state.phase.pendingNightZeroCurseTargetId,
          },
        });
      }

      const existingOracle =
        actor.role === "seer"
          ? (state.seerReports.find((report) => report.seerId === actor.id && report.day === 0) ??
            null)
          : null;

      return ok({
        ...state,
        phase: {
          ...state.phase,
          turnAction: { status: "completed", seerReport: existingOracle },
        },
      });
    }

    case "COMPLETE_PLAYER_HANDOFF": {
      if (state.phase.kind === "role_reveal") {
        if (!state.phase.unlocked || state.phase.turnAction.status !== "completed") {
          return fail(state, "役職確認を完了してから次の人に渡してください。");
        }
        const nextCursor = state.phase.cursor + 1;
        if (nextCursor < state.phase.queue.length) {
          return ok({
            ...state,
            phase: {
              ...state.phase,
              cursor: nextCursor,
              unlocked: false,
              turnAction: { status: "pending" },
            },
          });
        }

        return ok({
          ...state,
          phase: {
            kind: "awaiting_reveal",
            pending: {
              type: "first_morning",
              pendingNightZeroCurseTargetId: state.phase.pendingNightZeroCurseTargetId,
            },
          },
        });
      }

      if (state.phase.kind === "day_voting") {
        if (!state.phase.unlocked || state.phase.lastVoterTargetId === null) {
          return fail(state, "投票先を確定してから次の人に渡してください。");
        }
        const nextCursor = state.phase.cursor + 1;
        if (nextCursor < state.phase.voterQueue.length) {
          return ok({
            ...state,
            phase: {
              ...state.phase,
              cursor: nextCursor,
              unlocked: false,
              lastVoterTargetId: null,
            },
          });
        }
        return ok({
          ...state,
          phase: {
            kind: "awaiting_reveal",
            pending: {
              type: "vote",
              day: state.phase.day,
              round: state.phase.round,
              candidates: state.phase.candidates,
              ballots: state.phase.ballots,
            },
          },
        });
      }

      if (state.phase.kind === "night_action") {
        if (!state.phase.unlocked || state.phase.turnAction.status !== "completed") {
          return fail(state, "夜の行動を確定してから次の人に渡してください。");
        }
        const nextCursor = state.phase.cursor + 1;
        if (nextCursor < state.phase.queue.length) {
          return ok({
            ...state,
            phase: {
              ...state.phase,
              cursor: nextCursor,
              unlocked: false,
              turnAction: { status: "pending" },
            },
          });
        }
        return ok({
          ...state,
          phase: {
            kind: "awaiting_reveal",
            pending: {
              type: "dawn",
              day: state.phase.day,
              draft: state.phase.draft,
            },
          },
        });
      }

      return fail(state, "現在は受け渡しフェーズではありません。");
    }

    case "REVEAL_PENDING_PHASE": {
      if (state.phase.kind !== "awaiting_reveal") {
        return fail(state, "発表待ちフェーズではありません。");
      }
      const { pending } = state.phase;
      if (pending.type === "first_morning") {
        const curseTargetId = pending.pendingNightZeroCurseTargetId;
        const victims: Array<DawnVictim> =
          curseTargetId === null ? [] : [{ playerId: curseTargetId, reason: "curse" }];
        const updatedPlayers: Array<Player> =
          curseTargetId === null
            ? [...state.players]
            : state.players.map((player) =>
                player.id === curseTargetId
                  ? { ...player, status: { state: "dead", day: 1, reason: "curse" } }
                  : player,
              );
        const pendingWinner = evaluateVictory(updatedPlayers);
        const truthEntries: Array<TruthLogEntry> = [
          { kind: "dawn", day: 1, victimIds: victims.map((v) => v.playerId) },
        ];
        if (pendingWinner !== null) {
          truthEntries.push({
            kind: "victory",
            day: 1,
            winner: pendingWinner.winner,
            reason: pendingWinner.reason,
          });
        }
        return ok({
          ...state,
          day: 1,
          players: updatedPlayers,
          truthLog: [...state.truthLog, ...truthEntries],
          stats: {
            ...state.stats,
            foxCurseCount: state.stats.foxCurseCount + (curseTargetId === null ? 0 : 1),
          },
          phase: {
            kind: "dawn_briefing",
            day: 1,
            isFirstMorning: true,
            victims,
            pendingWinner,
          },
        });
      }
      if (pending.type === "vote") {
        return ok(
          finalizeSecretBallots(state, pending.round, pending.candidates, pending.ballots, rng),
        );
      }
      return ok(finalizeNightPhase(state, pending.draft, rng));
    }

    case "ADVANCE_FROM_DAWN": {
      if (state.phase.kind !== "dawn_briefing") {
        return fail(state, "朝の案内フェーズではありません。");
      }
      if (state.phase.pendingWinner !== null) {
        return ok({
          ...state,
          phase: {
            kind: "game_over",
            winner: state.phase.pendingWinner,
            finishedAt: now,
          },
        });
      }
      return ok({
        ...state,
        phase: {
          kind: "day_discussion",
          day: state.phase.day,
          durationSeconds: state.rules.discussionSeconds,
        },
      });
    }

    case "UPDATE_PUBLIC_NOTE": {
      const targetExists = state.players.some((player) => player.id === action.playerId);
      if (!targetExists) {
        return fail(state, "指定されたプレイヤーが見つかりません。");
      }
      return ok({
        ...state,
        players: state.players.map((player) =>
          player.id === action.playerId ? { ...player, publicNote: action.note } : player,
        ),
      });
    }

    case "START_DAY_VOTING": {
      if (state.phase.kind !== "day_discussion") {
        return fail(state, "昼の議論フェーズではありません。");
      }
      const aliveIds = alivePlayerIds(state.players);
      return ok({
        ...state,
        phase: {
          kind: "day_voting",
          day: state.phase.day,
          round: 1,
          candidates: aliveIds,
          voterQueue: aliveIds,
          cursor: 0,
          unlocked: false,
          ballots: [],
          lastVoterTargetId: null,
        },
      });
    }

    case "SWITCH_VOTING_MODE": {
      if (state.phase.kind !== "day_voting") {
        return fail(state, "投票フェーズ中のみ方式を切り替えられます。");
      }
      if (state.phase.ballots.length > 0) {
        return fail(state, "投票が始まっているため方式を切り替えられません。");
      }
      return ok({
        ...state,
        rules: { ...state.rules, votingMode: action.mode },
        phase: {
          ...state.phase,
          cursor: 0,
          unlocked: false,
          lastVoterTargetId: null,
        },
      });
    }

    case "CAST_SECRET_VOTE": {
      if (state.phase.kind !== "day_voting") {
        return fail(state, "投票フェーズではありません。");
      }
      if (state.rules.votingMode !== "secret_pass") {
        return fail(state, "現在は指差し集計モードです。");
      }
      if (!state.phase.unlocked) {
        return fail(state, "先に本人確認を行って投票画面を開いてください。");
      }
      const voterId = state.phase.voterQueue[state.phase.cursor];
      if (voterId === undefined) {
        return fail(state, "投票者が見つかりません。");
      }
      if (state.phase.lastVoterTargetId !== null) {
        return ok(state);
      }
      const legalIds = new Set(getLegalVoteTargets(state, voterId).map((player) => player.id));
      if (!legalIds.has(action.targetId)) {
        return fail(state, "有効な投票対象を選んでください。");
      }
      return ok({
        ...state,
        phase: {
          ...state.phase,
          ballots: [...state.phase.ballots, { voterId, targetId: action.targetId }],
          lastVoterTargetId: action.targetId,
        },
      });
    }

    case "RESOLVE_TABLETOP_VOTE": {
      if (state.phase.kind !== "day_voting") {
        return fail(state, "投票フェーズではありません。");
      }
      const candidateSet = new Set(state.phase.candidates);
      const resolution = action.resolution;

      if (resolution.mode === "execute") {
        if (!candidateSet.has(resolution.targetId)) {
          return fail(state, "候補者の中から追放対象を選んでください。");
        }
        return ok(resolveExecution(state, resolution.targetId, [], [], state.phase.round, false));
      }

      if (resolution.mode === "runoff") {
        if (state.phase.round !== 1) {
          return fail(state, "決選投票は1回目の同票時のみ発生します。");
        }
        const unique = [...new Set(resolution.tiedCandidateIds)].filter((id) =>
          candidateSet.has(id),
        );
        if (unique.length < 2) {
          return fail(state, "同票となった候補者を2人以上選択してください。");
        }
        return ok({
          ...state,
          phase: {
            kind: "vote_result",
            day: state.day,
            round: 1,
            tally: [],
            ballots: [],
            outcome: { kind: "runoff", candidateIds: unique },
            pendingWinner: null,
          },
        });
      }

      if (state.phase.round !== 2) {
        return fail(state, "最終同票処理は決選投票後に選択してください。");
      }
      if (state.rules.tieRule === "runoff_then_random") {
        const pool = state.phase.candidates;
        const picked = pool[Math.floor(rng() * pool.length)];
        if (picked !== undefined) {
          return ok(resolveExecution(state, picked, [], [], 2, true));
        }
      }
      const pendingWinner = evaluateVictory(state.players);
      const truthEntries: Array<TruthLogEntry> = [{ kind: "no_execution", day: state.day }];
      if (pendingWinner !== null) {
        truthEntries.push({
          kind: "victory",
          day: state.day,
          winner: pendingWinner.winner,
          reason: pendingWinner.reason,
        });
      }
      return ok({
        ...state,
        lastExecuted: null,
        truthLog: [...state.truthLog, ...truthEntries],
        phase: {
          kind: "vote_result",
          day: state.day,
          round: 2,
          tally: [],
          ballots: [],
          outcome: { kind: "no_execution" },
          pendingWinner,
        },
      });
    }

    case "ADVANCE_FROM_VOTE_RESULT": {
      if (state.phase.kind !== "vote_result") {
        return fail(state, "投票結果フェーズではありません。");
      }
      if (state.phase.outcome.kind === "runoff") {
        const runoffIds = state.phase.outcome.candidateIds;
        const runoffSet = new Set(runoffIds);
        const aliveIds = alivePlayerIds(state.players);
        const nonCandidates = aliveIds.filter((id) => !runoffSet.has(id));
        const voterQueue = nonCandidates.length > 0 ? nonCandidates : aliveIds;
        return ok({
          ...state,
          phase: {
            kind: "day_voting",
            day: state.day,
            round: 2,
            candidates: runoffIds,
            voterQueue,
            cursor: 0,
            unlocked: false,
            ballots: [],
            lastVoterTargetId: null,
          },
        });
      }
      if (state.phase.pendingWinner !== null) {
        return ok({
          ...state,
          phase: {
            kind: "game_over",
            winner: state.phase.pendingWinner,
            finishedAt: now,
          },
        });
      }
      return ok({
        ...state,
        phase: {
          kind: "night_intro",
          day: state.day,
        },
      });
    }

    case "START_NIGHT_PASS": {
      if (state.phase.kind !== "night_intro") {
        return fail(state, "夜フェーズの開始待ちではありません。");
      }
      const aliveIds = alivePlayerIds(state.players);
      return ok({
        ...state,
        phase: {
          kind: "night_action",
          day: state.phase.day,
          queue: aliveIds,
          cursor: 0,
          unlocked: false,
          turnAction: { status: "pending" },
          draft: createEmptyNightDraft(),
        },
      });
    }

    case "SUBMIT_NIGHT_ACTION": {
      if (state.phase.kind !== "night_action") {
        return fail(state, "夜の行動フェーズではありません。");
      }
      if (!state.phase.unlocked) {
        return fail(state, "先に本人確認を行って画面を開いてください。");
      }
      if (state.phase.turnAction.status === "completed") {
        return ok(state);
      }
      const actor = getActivePassPlayer(state);
      if (actor === null) {
        return fail(state, "現在のプレイヤーが見つかりません。");
      }
      const legalIds = new Set(getLegalNightTargets(state, actor).map((player) => player.id));
      const { submission } = action;

      if (actor.role === "werewolf") {
        if (submission.kind !== "attack" || !legalIds.has(submission.targetId)) {
          return fail(state, "襲撃する村人を1名選んでください。");
        }
        return ok({
          ...state,
          phase: {
            ...state.phase,
            turnAction: { status: "completed", seerReport: null },
            draft: {
              ...state.phase.draft,
              wolfProposal: {
                targetId: submission.targetId,
                signal: submission.signal,
                byPlayerId: actor.id,
              },
              attackTargetId: submission.targetId,
            },
          },
        });
      }

      if (actor.role === "seer") {
        if (submission.kind !== "divine" || !legalIds.has(submission.targetId)) {
          return fail(state, "占う相手を1名選んでください。");
        }
        const target = getPlayerById(state.players, submission.targetId);
        if (target === undefined) {
          return fail(state, "占う相手が見つかりません。");
        }
        const result = ROLE_DEFINITIONS[target.role].divinationResult;
        const report: SeerReport = {
          day: state.day,
          seerId: actor.id,
          targetId: target.id,
          result,
          kind: "divination",
        };
        const cursedFox = target.role === "fox";
        return ok({
          ...state,
          seerReports: [...state.seerReports, report],
          truthLog: [
            ...state.truthLog,
            {
              kind: "divination",
              day: state.day,
              seerId: actor.id,
              targetId: target.id,
              result,
              cursedFox,
            },
          ],
          phase: {
            ...state.phase,
            turnAction: { status: "completed", seerReport: report },
            draft: {
              ...state.phase.draft,
              seerTargetId: target.id,
              seerActorId: actor.id,
            },
          },
        });
      }

      if (actor.role === "knight") {
        if (submission.kind !== "guard" || !legalIds.has(submission.targetId)) {
          return fail(state, "護衛する相手を1名選んでください。");
        }
        return ok({
          ...state,
          phase: {
            ...state.phase,
            turnAction: { status: "completed", seerReport: null },
            draft: {
              ...state.phase.draft,
              guardTargetId: submission.targetId,
              guardActorId: actor.id,
            },
          },
        });
      }

      if (submission.kind !== "cover" || !legalIds.has(submission.suspectId)) {
        return fail(state, "疑念メモの対象を1名選んでください。");
      }
      return ok({
        ...state,
        phase: {
          ...state.phase,
          turnAction: { status: "completed", seerReport: null },
          draft: {
            ...state.phase.draft,
            coverSuspicionCount: state.phase.draft.coverSuspicionCount + 1,
          },
        },
      });
    }
  }
}

export function buildMatchChronicle(state: GameState): MatchChronicle {
  if (state.phase.kind !== "game_over") {
    throw new Error("ゲーム終了後のみ感想戦ログを作成できます。");
  }

  const players: Array<ChroniclePlayer> = state.players.map((player) => ({
    id: player.id,
    name: player.name,
    seat: player.seat,
    role: player.role,
    survived: player.status.state === "alive",
    deathDay: player.status.state === "dead" ? player.status.day : null,
    deathReason: player.status.state === "dead" ? player.status.reason : null,
  }));

  const highlights: Array<string> = [];
  if (state.stats.guardSuccessCount > 0) {
    highlights.push(`騎士の護衛成功（GJ）が ${state.stats.guardSuccessCount} 回発生`);
  }
  if (state.stats.foxCurseCount > 0) {
    highlights.push(`占い師による妖狐の呪殺が ${state.stats.foxCurseCount} 回発生`);
  }
  if (state.stats.foxImmuneCount > 0) {
    highlights.push(`人狼が妖狐を襲撃し不発が ${state.stats.foxImmuneCount} 回発生`);
  }
  if (state.stats.randomTiebreakCount > 0) {
    highlights.push(`決選投票の同票によるランダム追放が ${state.stats.randomTiebreakCount} 回発生`);
  }
  const survivingMadman = players.some((player) => player.role === "madman" && player.survived);
  if (state.phase.winner.winner === "werewolf" && survivingMadman) {
    highlights.push("狂人が生存したまま人狼陣営の勝利に貢献");
  }
  if (highlights.length === 0) {
    highlights.push(`${state.day}日間の熱い議論の末に決着`);
  }

  return {
    matchId: state.matchId,
    villageTitle: state.villageTitle,
    createdAt: state.createdAt,
    finishedAt: state.phase.finishedAt,
    totalDays: state.day,
    winner: state.phase.winner,
    rulesSummary: {
      discussionSeconds: state.rules.discussionSeconds,
      votingMode: state.rules.votingMode,
      tieRule: state.rules.tieRule,
      firstNightSeer: state.rules.firstNightSeer,
      allowConsecutiveGuard: state.rules.allowConsecutiveGuard,
    },
    roleCounts: { ...state.roleCounts },
    players,
    truthLog: [...state.truthLog],
    highlights,
  };
}
