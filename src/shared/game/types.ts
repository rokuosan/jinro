import type { AlignmentResult, FactionId, RoleCounts, RoleId, WolfSignal } from "./roles.ts";

export type FirstNightSeerRule = "random_white" | "free_choice";
export type VotingMode = "secret_pass" | "tabletop_tally";
export type TieRule = "runoff_then_random" | "runoff_then_no_execution";
export type VoteBallotVisibility = "open" | "anonymous";

export interface GameRules {
  readonly discussionSeconds: number;
  readonly votingMode: VotingMode;
  readonly tieRule: TieRule;
  readonly voteBallotVisibility: VoteBallotVisibility;
  readonly firstNightSeer: FirstNightSeerRule;
  readonly allowConsecutiveGuard: boolean;
  readonly holdToUnlock: boolean;
}

export interface PlayerDraft {
  readonly id: string;
  readonly name: string;
}

export interface SetupConfig {
  readonly villageTitle: string;
  readonly players: ReadonlyArray<PlayerDraft>;
  readonly roleCounts: RoleCounts;
  readonly rules: GameRules;
}

export interface VillagePreset {
  readonly id: string;
  readonly name: string;
  readonly playerCount: number;
  readonly tagline: string;
  readonly difficulty: "入門" | "定番" | "戦略";
  readonly roleCounts: RoleCounts;
  readonly recommendedFirstNightSeer: FirstNightSeerRule;
}

export interface SetupValidationResult {
  readonly valid: boolean;
  readonly errors: ReadonlyArray<string>;
  readonly warnings: ReadonlyArray<string>;
  readonly totalRoles: number;
  readonly humanParityCount: number;
}

export type DeathReason = "execution" | "attack" | "curse";

export type PlayerStatus =
  | { readonly state: "alive" }
  | { readonly state: "dead"; readonly day: number; readonly reason: DeathReason };

export type PublicClaimRole = "none" | "seer" | "medium" | "knight" | "villager";
export type PublicMark = "neutral" | "white" | "black" | "suspect";

export interface PublicNote {
  readonly claim: PublicClaimRole;
  readonly mark: PublicMark;
}

export interface Player {
  readonly id: string;
  readonly name: string;
  readonly seat: number;
  readonly role: RoleId;
  readonly status: PlayerStatus;
  readonly publicNote: PublicNote;
}

export interface SeerReport {
  readonly day: number;
  readonly seerId: string;
  readonly targetId: string;
  readonly result: AlignmentResult;
  readonly kind: "oracle" | "divination";
}

export interface MediumReport {
  readonly day: number;
  readonly targetId: string;
  readonly result: AlignmentResult;
}

export interface WolfProposal {
  readonly targetId: string;
  readonly signal: WolfSignal;
  readonly byPlayerId: string;
}

export interface VoteBallot {
  readonly voterId: string;
  readonly targetId: string;
}

export interface VoteTallyEntry {
  readonly candidateId: string;
  readonly count: number;
}

export type VoteOutcome =
  | {
      readonly kind: "executed";
      readonly targetId: string;
      readonly byRandomTiebreak: boolean;
    }
  | { readonly kind: "runoff"; readonly candidateIds: ReadonlyArray<string> }
  | { readonly kind: "no_execution" };

export interface VictoryInfo {
  readonly winner: FactionId;
  readonly reason: string;
}

export interface DawnVictim {
  readonly playerId: string;
  readonly reason: "attack" | "curse";
}

export type RoleRevealActionState =
  | { readonly status: "pending" }
  | {
      readonly status: "completed";
      readonly seerReport: SeerReport | null;
    };

export type NightActionState =
  | { readonly status: "pending" }
  | {
      readonly status: "completed";
      readonly seerReport: SeerReport | null;
    };

export type NightDraft = {
  readonly wolfProposal: WolfProposal | null;
  readonly attackTargetId: string | null;
  readonly seerTargetId: string | null;
  readonly guardTargetId: string | null;
  readonly guardActorId: string | null;
  readonly seerActorId: string | null;
  readonly coverSuspicionCount: number;
};

export type PendingReveal =
  | {
      readonly type: "first_morning";
      readonly pendingNightZeroCurseTargetId: string | null;
    }
  | {
      readonly type: "dawn";
      readonly day: number;
      readonly draft: NightDraft;
    }
  | {
      readonly type: "vote";
      readonly day: number;
      readonly round: 1 | 2;
      readonly candidates: ReadonlyArray<string>;
      readonly ballots: ReadonlyArray<VoteBallot>;
    };

export type GamePhase =
  | {
      readonly kind: "role_reveal";
      readonly queue: ReadonlyArray<string>;
      readonly cursor: number;
      readonly unlocked: boolean;
      readonly turnAction: RoleRevealActionState;
      readonly pendingNightZeroCurseTargetId: string | null;
    }
  | {
      readonly kind: "awaiting_reveal";
      readonly pending: PendingReveal;
    }
  | {
      readonly kind: "dawn_briefing";
      readonly day: number;
      readonly isFirstMorning: boolean;
      readonly victims: ReadonlyArray<DawnVictim>;
      readonly pendingWinner: VictoryInfo | null;
    }
  | {
      readonly kind: "day_discussion";
      readonly day: number;
      readonly durationSeconds: number;
    }
  | {
      readonly kind: "day_voting";
      readonly day: number;
      readonly round: 1 | 2;
      readonly candidates: ReadonlyArray<string>;
      readonly voterQueue: ReadonlyArray<string>;
      readonly cursor: number;
      readonly unlocked: boolean;
      readonly ballots: ReadonlyArray<VoteBallot>;
      readonly lastVoterTargetId: string | null;
    }
  | {
      readonly kind: "vote_result";
      readonly day: number;
      readonly round: 1 | 2;
      readonly tally: ReadonlyArray<VoteTallyEntry>;
      readonly ballots: ReadonlyArray<VoteBallot>;
      readonly outcome: VoteOutcome;
      readonly pendingWinner: VictoryInfo | null;
    }
  | {
      readonly kind: "night_intro";
      readonly day: number;
    }
  | {
      readonly kind: "night_action";
      readonly day: number;
      readonly queue: ReadonlyArray<string>;
      readonly cursor: number;
      readonly unlocked: boolean;
      readonly turnAction: NightActionState;
      readonly draft: NightDraft;
    }
  | {
      readonly kind: "game_over";
      readonly winner: VictoryInfo;
      readonly finishedAt: string;
    };

export type TruthLogEntry =
  | {
      readonly kind: "oracle";
      readonly day: number;
      readonly seerId: string;
      readonly targetId: string;
      readonly result: AlignmentResult;
    }
  | {
      readonly kind: "execution";
      readonly day: number;
      readonly targetId: string;
      readonly byRandomTiebreak: boolean;
    }
  | {
      readonly kind: "no_execution";
      readonly day: number;
    }
  | {
      readonly kind: "divination";
      readonly day: number;
      readonly seerId: string;
      readonly targetId: string;
      readonly result: AlignmentResult;
      readonly cursedFox: boolean;
    }
  | {
      readonly kind: "guard";
      readonly day: number;
      readonly knightId: string;
      readonly targetId: string;
      readonly blockedAttack: boolean;
    }
  | {
      readonly kind: "attack";
      readonly day: number;
      readonly actorId: string;
      readonly targetId: string;
      readonly outcome: "killed" | "guarded" | "fox_immune";
    }
  | {
      readonly kind: "dawn";
      readonly day: number;
      readonly victimIds: ReadonlyArray<string>;
    }
  | {
      readonly kind: "victory";
      readonly day: number;
      readonly winner: FactionId;
      readonly reason: string;
    };

export interface GameState {
  readonly matchId: string;
  readonly villageTitle: string;
  readonly createdAt: string;
  readonly day: number;
  readonly rules: GameRules;
  readonly roleCounts: RoleCounts;
  readonly players: ReadonlyArray<Player>;
  readonly phase: GamePhase;
  readonly seerReports: ReadonlyArray<SeerReport>;
  readonly mediumReports: ReadonlyArray<MediumReport>;
  readonly lastExecuted: MediumReport | null;
  readonly lastGuardedPlayerId: string | null;
  readonly truthLog: ReadonlyArray<TruthLogEntry>;
  readonly stats: MatchStats;
}

export interface MatchStats {
  readonly guardSuccessCount: number;
  readonly foxCurseCount: number;
  readonly foxImmuneCount: number;
  readonly randomTiebreakCount: number;
}

export type RoleRevealSubmission =
  | { readonly type: "confirm" }
  | { readonly type: "divine"; readonly targetId: string };

export type NightSubmission =
  | { readonly kind: "attack"; readonly targetId: string; readonly signal: WolfSignal }
  | { readonly kind: "divine"; readonly targetId: string }
  | { readonly kind: "guard"; readonly targetId: string }
  | { readonly kind: "cover"; readonly suspectId: string };

export type TabletopVoteResolution =
  | { readonly mode: "execute"; readonly targetId: string }
  | { readonly mode: "runoff"; readonly tiedCandidateIds: ReadonlyArray<string> }
  | { readonly mode: "tie" };

export type GameAction =
  | { readonly type: "UNLOCK_CURRENT_PLAYER" }
  | { readonly type: "SUBMIT_ROLE_REVEAL_ACTION"; readonly submission: RoleRevealSubmission }
  | { readonly type: "COMPLETE_PLAYER_HANDOFF" }
  | { readonly type: "ADVANCE_FROM_DAWN" }
  | {
      readonly type: "UPDATE_PUBLIC_NOTE";
      readonly playerId: string;
      readonly note: PublicNote;
    }
  | { readonly type: "START_DAY_VOTING" }
  | { readonly type: "SWITCH_VOTING_MODE"; readonly mode: VotingMode }
  | { readonly type: "CAST_SECRET_VOTE"; readonly targetId: string }
  | { readonly type: "RESOLVE_TABLETOP_VOTE"; readonly resolution: TabletopVoteResolution }
  | { readonly type: "ADVANCE_FROM_VOTE_RESULT" }
  | { readonly type: "START_NIGHT_PASS" }
  | { readonly type: "REVEAL_PENDING_PHASE" };

export type NightActionEvent = {
  readonly type: "SUBMIT_NIGHT_ACTION";
  readonly submission: NightSubmission;
};

export type AnyGameAction = GameAction | NightActionEvent;

export interface ActionResult {
  readonly ok: boolean;
  readonly state: GameState;
  readonly error: string | null;
}

export interface ChroniclePlayer {
  readonly id: string;
  readonly name: string;
  readonly seat: number;
  readonly role: RoleId;
  readonly survived: boolean;
  readonly deathDay: number | null;
  readonly deathReason: DeathReason | null;
}

export interface MatchChronicle {
  readonly matchId: string;
  readonly villageTitle: string;
  readonly createdAt: string;
  readonly finishedAt: string;
  readonly totalDays: number;
  readonly winner: VictoryInfo;
  readonly rulesSummary: {
    readonly discussionSeconds: number;
    readonly votingMode: VotingMode;
    readonly tieRule: TieRule;
    readonly firstNightSeer: FirstNightSeerRule;
    readonly allowConsecutiveGuard: boolean;
  };
  readonly roleCounts: RoleCounts;
  readonly players: ReadonlyArray<ChroniclePlayer>;
  readonly truthLog: ReadonlyArray<TruthLogEntry>;
  readonly highlights: ReadonlyArray<string>;
}
