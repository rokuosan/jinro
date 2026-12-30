import * as v from "valibot";
import {
  AlignmentResultSchema,
  DeathReasonSchema,
  GameRulesSchema,
  MatchChronicleSchema,
  PublicNoteSchema,
  RoleCountsSchema,
  RoleIdSchema,
  SetupConfigSchema,
  TruthLogEntrySchema,
  VictoryInfoSchema,
  VoteBallotVisibilitySchema,
  VotingModeSchema,
  WolfSignalSchema,
} from "../game/index.ts";

export const ROOM_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replaceAll(/[\s-]+/g, "");
}

export function formatRoomCode(code: string): string {
  const normalized = normalizeRoomCode(code);
  if (normalized.length !== 6) {
    return normalized;
  }
  return `${normalized.slice(0, 3)}-${normalized.slice(3, 6)}`;
}

const IdSchema = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(64));
const NameSchema = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(32));
const LabelSchema = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(120));
const NonNegIntSchema = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(10_000));
const IsoSchema = v.pipe(v.string(), v.minLength(10), v.maxLength(64));

export const RoomCodeSchema = v.pipe(
  v.string(),
  v.transform(normalizeRoomCode),
  v.regex(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/, "6桁のルームコードを入力してください。"),
);

export const LiveTokenSchema = v.pipe(
  v.string(),
  v.regex(/^[A-Za-z0-9_-]{24,64}$/, "認証トークンの形式が不正です。"),
);

export const PhaseKindSchema = v.picklist([
  "role_reveal",
  "awaiting_reveal",
  "dawn_briefing",
  "day_discussion",
  "day_voting",
  "vote_result",
  "night_intro",
  "night_action",
  "game_over",
]);

export const LiveTimerStateSchema = v.strictObject({
  day: NonNegIntSchema,
  running: v.boolean(),
  remainingSeconds: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(3600)),
});

const LivePlayerStatusSchema = v.variant("state", [
  v.strictObject({ state: v.literal("alive") }),
  v.strictObject({
    state: v.literal("dead"),
    day: NonNegIntSchema,
    reason: DeathReasonSchema,
  }),
]);

export const LivePlayerSnapshotSchema = v.strictObject({
  id: IdSchema,
  name: NameSchema,
  seat: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(16)),
  role: RoleIdSchema,
  status: LivePlayerStatusSchema,
  publicNote: PublicNoteSchema,
});

export const LiveActiveTurnSchema = v.strictObject({
  playerId: IdSchema,
  playerName: NameSchema,
  seat: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(16)),
  role: RoleIdSchema,
  step: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(16)),
  totalSteps: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(16)),
  unlocked: v.boolean(),
  completed: v.boolean(),
  actionSummary: v.nullable(LabelSchema),
});

const VoteBallotSchema = v.strictObject({
  voterId: IdSchema,
  targetId: IdSchema,
});

const VoteTallyEntrySchema = v.strictObject({
  candidateId: IdSchema,
  count: NonNegIntSchema,
});

const VoteOutcomeSchema = v.variant("kind", [
  v.strictObject({
    kind: v.literal("executed"),
    targetId: IdSchema,
    byRandomTiebreak: v.boolean(),
  }),
  v.strictObject({
    kind: v.literal("runoff"),
    candidateIds: v.pipe(v.array(IdSchema), v.maxLength(16)),
  }),
  v.strictObject({
    kind: v.literal("no_execution"),
  }),
]);

export const LiveVotingSnapshotSchema = v.strictObject({
  round: v.picklist([1, 2]),
  votingMode: VotingModeSchema,
  voteBallotVisibility: VoteBallotVisibilitySchema,
  candidates: v.pipe(v.array(IdSchema), v.maxLength(16)),
  ballots: v.pipe(v.array(VoteBallotSchema), v.maxLength(32)),
  tally: v.pipe(v.array(VoteTallyEntrySchema), v.maxLength(16)),
  outcome: v.nullable(VoteOutcomeSchema),
});

const WolfProposalSchema = v.strictObject({
  targetId: IdSchema,
  signal: WolfSignalSchema,
  byPlayerId: IdSchema,
});

export const LiveNightSnapshotSchema = v.strictObject({
  wolfProposal: v.nullable(WolfProposalSchema),
  attackTargetId: v.nullable(IdSchema),
  seerTargetId: v.nullable(IdSchema),
  guardTargetId: v.nullable(IdSchema),
  guardActorId: v.nullable(IdSchema),
  gjPreview: v.boolean(),
  foxCursePreview: v.boolean(),
});

export const LiveParitySummarySchema = v.strictObject({
  aliveWolves: NonNegIntSchema,
  aliveHumans: NonNegIntSchema,
  aliveMadmen: NonNegIntSchema,
  aliveFoxes: NonNegIntSchema,
  remainingExecutions: NonNegIntSchema,
  powerPlayAlert: v.boolean(),
});

const DawnVictimSchema = v.strictObject({
  playerId: IdSchema,
  reason: v.picklist(["attack", "curse"]),
});

const SeerReportSchema = v.strictObject({
  day: NonNegIntSchema,
  seerId: IdSchema,
  targetId: IdSchema,
  result: AlignmentResultSchema,
  kind: v.picklist(["oracle", "divination"]),
});

const MediumReportSchema = v.strictObject({
  day: NonNegIntSchema,
  targetId: IdSchema,
  result: AlignmentResultSchema,
});

const SetupStageSchema = v.strictObject({
  kind: v.literal("setup"),
  setup: SetupConfigSchema,
});

const ActiveMatchStageSchema = v.strictObject({
  kind: v.literal("active"),
  matchId: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(32)),
  day: NonNegIntSchema,
  phaseKind: PhaseKindSchema,
  phaseLabel: LabelSchema,
  rules: GameRulesSchema,
  roleCounts: RoleCountsSchema,
  players: v.pipe(v.array(LivePlayerSnapshotSchema), v.minLength(5), v.maxLength(16)),
  parity: LiveParitySummarySchema,
  activeTurn: v.nullable(LiveActiveTurnSchema),
  timer: v.nullable(LiveTimerStateSchema),
  voting: v.nullable(LiveVotingSnapshotSchema),
  night: v.nullable(LiveNightSnapshotSchema),
  dawnVictims: v.pipe(v.array(DawnVictimSchema), v.maxLength(16)),
  seerReports: v.pipe(v.array(SeerReportSchema), v.maxLength(100)),
  mediumReports: v.pipe(v.array(MediumReportSchema), v.maxLength(100)),
  truthLog: v.pipe(v.array(TruthLogEntrySchema), v.maxLength(400)),
  winner: v.nullable(VictoryInfoSchema),
  chronicle: v.nullable(MatchChronicleSchema),
});

export const LiveRoomSnapshotSchema = v.strictObject({
  villageTitle: NameSchema,
  revision: NonNegIntSchema,
  updatedAt: IsoSchema,
  stage: v.variant("kind", [SetupStageSchema, ActiveMatchStageSchema]),
});

export const AdminRemoteCommandSchema = v.variant("kind", [
  v.strictObject({ kind: v.literal("timer_toggle") }),
  v.strictObject({
    kind: v.literal("timer_adjust"),
    deltaSeconds: v.pipe(v.number(), v.integer(), v.minValue(-300), v.maxValue(600)),
  }),
  v.strictObject({ kind: v.literal("timer_reset") }),
  v.strictObject({
    kind: v.literal("update_public_note"),
    playerId: IdSchema,
    note: PublicNoteSchema,
  }),
  v.strictObject({
    kind: v.literal("set_lock"),
    locked: v.boolean(),
  }),
]);

export const HostClientMessageSchema = v.variant("type", [
  v.strictObject({
    type: v.literal("host_sync"),
    snapshot: LiveRoomSnapshotSchema,
  }),
  v.strictObject({
    type: v.literal("host_set_lock"),
    locked: v.boolean(),
  }),
  v.strictObject({
    type: v.literal("host_revoke_admins"),
  }),
]);

export const AdminClientMessageSchema = v.variant("type", [
  v.strictObject({
    type: v.literal("admin_command"),
    command: AdminRemoteCommandSchema,
  }),
]);

export const ServerToClientMessageSchema = v.variant("type", [
  v.strictObject({
    type: v.literal("host_ready"),
    roomCode: RoomCodeSchema,
    locked: v.boolean(),
    adminCount: NonNegIntSchema,
  }),
  v.strictObject({
    type: v.literal("admin_welcome"),
    roomCode: RoomCodeSchema,
    locked: v.boolean(),
    hostConnected: v.boolean(),
    adminCount: NonNegIntSchema,
    snapshot: v.nullable(LiveRoomSnapshotSchema),
  }),
  v.strictObject({
    type: v.literal("snapshot"),
    snapshot: LiveRoomSnapshotSchema,
  }),
  v.strictObject({
    type: v.literal("presence"),
    hostConnected: v.boolean(),
    adminCount: NonNegIntSchema,
    locked: v.boolean(),
  }),
  v.strictObject({
    type: v.literal("request_sync"),
  }),
  v.strictObject({
    type: v.literal("admin_command"),
    command: AdminRemoteCommandSchema,
  }),
  v.strictObject({
    type: v.literal("room_error"),
    code: v.pipe(v.string(), v.minLength(1), v.maxLength(40)),
    message: v.pipe(v.string(), v.minLength(1), v.maxLength(240)),
  }),
]);

export const CreateRoomResponseSchema = v.strictObject({
  ok: v.literal(true),
  roomCode: RoomCodeSchema,
  hostToken: LiveTokenSchema,
});

export const RoomInfoResponseSchema = v.strictObject({
  ok: v.literal(true),
  roomCode: RoomCodeSchema,
  locked: v.boolean(),
  adminCount: NonNegIntSchema,
  hostConnected: v.boolean(),
});

export const JoinRoomRequestSchema = v.strictObject({
  viewerToken: v.nullable(LiveTokenSchema),
});

export const JoinRoomResponseSchema = v.strictObject({
  ok: v.literal(true),
  roomCode: RoomCodeSchema,
  viewerToken: LiveTokenSchema,
  locked: v.boolean(),
});

export const InitRoomRequestSchema = v.strictObject({
  roomCode: RoomCodeSchema,
  force: v.optional(v.boolean()),
});

export type LiveTimerState = v.InferOutput<typeof LiveTimerStateSchema>;
export type LivePlayerSnapshot = v.InferOutput<typeof LivePlayerSnapshotSchema>;
export type LiveActiveTurn = v.InferOutput<typeof LiveActiveTurnSchema>;
export type LiveVotingSnapshot = v.InferOutput<typeof LiveVotingSnapshotSchema>;
export type LiveNightSnapshot = v.InferOutput<typeof LiveNightSnapshotSchema>;
export type LiveParitySummary = v.InferOutput<typeof LiveParitySummarySchema>;
export type LiveRoomSnapshot = v.InferOutput<typeof LiveRoomSnapshotSchema>;
export type AdminRemoteCommand = v.InferOutput<typeof AdminRemoteCommandSchema>;
export type HostClientMessage = v.InferOutput<typeof HostClientMessageSchema>;
export type AdminClientMessage = v.InferOutput<typeof AdminClientMessageSchema>;
export type ServerToClientMessage = v.InferOutput<typeof ServerToClientMessageSchema>;
