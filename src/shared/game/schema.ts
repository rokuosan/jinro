import * as v from "valibot";
import type { MatchChronicle, SetupConfig } from "./types.ts";

export const RoleIdSchema = v.picklist([
  "villager",
  "seer",
  "medium",
  "knight",
  "werewolf",
  "madman",
  "fox",
]);

export const FactionIdSchema = v.picklist(["village", "werewolf", "fox"]);
export const AlignmentResultSchema = v.picklist(["human", "werewolf"]);
export const DeathReasonSchema = v.picklist(["execution", "attack", "curse"]);
export const FirstNightSeerRuleSchema = v.picklist(["random_white", "free_choice"]);
export const VotingModeSchema = v.picklist(["secret_pass", "tabletop_tally"]);
export const TieRuleSchema = v.picklist(["runoff_then_random", "runoff_then_no_execution"]);
export const VoteBallotVisibilitySchema = v.picklist(["open", "anonymous"]);
export const PublicClaimRoleSchema = v.picklist(["none", "seer", "medium", "knight", "villager"]);
export const PublicMarkSchema = v.picklist(["neutral", "white", "black", "suspect"]);
export const PublicNoteSchema = v.strictObject({
  claim: PublicClaimRoleSchema,
  mark: PublicMarkSchema,
});
export const WolfSignalSchema = v.picklist([
  "stealth",
  "claim_seer",
  "claim_medium",
  "focus_target",
]);

const NonNegativeIntSchema = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100));
const IdStringSchema = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(64));
const ShortTextSchema = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(64));
const ReasonTextSchema = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(240));
const IsoTimestampSchema = v.pipe(v.string(), v.minLength(10), v.maxLength(64));

export const ChronicleIdSchema = v.pipe(
  v.string(),
  v.regex(/^[A-Za-z0-9_-]{10}$/, "感想戦IDは10文字の英数字である必要があります。"),
);

export const RoleCountsSchema = v.strictObject({
  villager: NonNegativeIntSchema,
  seer: NonNegativeIntSchema,
  medium: NonNegativeIntSchema,
  knight: NonNegativeIntSchema,
  werewolf: NonNegativeIntSchema,
  madman: NonNegativeIntSchema,
  fox: NonNegativeIntSchema,
});

export const VictoryInfoSchema = v.strictObject({
  winner: FactionIdSchema,
  reason: ReasonTextSchema,
});

export const GameRulesSchema = v.strictObject({
  discussionSeconds: v.pipe(v.number(), v.integer(), v.minValue(60), v.maxValue(1200)),
  votingMode: VotingModeSchema,
  tieRule: TieRuleSchema,
  voteBallotVisibility: VoteBallotVisibilitySchema,
  firstNightSeer: FirstNightSeerRuleSchema,
  allowConsecutiveGuard: v.boolean(),
  holdToUnlock: v.boolean(),
});

const RulesSummarySchema = v.strictObject({
  discussionSeconds: v.pipe(v.number(), v.integer(), v.minValue(30), v.maxValue(3600)),
  votingMode: VotingModeSchema,
  tieRule: TieRuleSchema,
  firstNightSeer: FirstNightSeerRuleSchema,
  allowConsecutiveGuard: v.boolean(),
});

const ChroniclePlayerSchema = v.strictObject({
  id: IdStringSchema,
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(24)),
  seat: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(16)),
  role: RoleIdSchema,
  survived: v.boolean(),
  deathDay: v.nullable(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(50))),
  deathReason: v.nullable(DeathReasonSchema),
});

export const TruthLogEntrySchema = v.variant("kind", [
  v.strictObject({
    kind: v.literal("oracle"),
    day: NonNegativeIntSchema,
    seerId: IdStringSchema,
    targetId: IdStringSchema,
    result: AlignmentResultSchema,
  }),
  v.strictObject({
    kind: v.literal("execution"),
    day: NonNegativeIntSchema,
    targetId: IdStringSchema,
    byRandomTiebreak: v.boolean(),
  }),
  v.strictObject({
    kind: v.literal("no_execution"),
    day: NonNegativeIntSchema,
  }),
  v.strictObject({
    kind: v.literal("divination"),
    day: NonNegativeIntSchema,
    seerId: IdStringSchema,
    targetId: IdStringSchema,
    result: AlignmentResultSchema,
    cursedFox: v.boolean(),
  }),
  v.strictObject({
    kind: v.literal("guard"),
    day: NonNegativeIntSchema,
    knightId: IdStringSchema,
    targetId: IdStringSchema,
    blockedAttack: v.boolean(),
  }),
  v.strictObject({
    kind: v.literal("attack"),
    day: NonNegativeIntSchema,
    actorId: v.pipe(v.string(), v.maxLength(64)),
    targetId: IdStringSchema,
    outcome: v.picklist(["killed", "guarded", "fox_immune"]),
  }),
  v.strictObject({
    kind: v.literal("dawn"),
    day: NonNegativeIntSchema,
    victimIds: v.pipe(v.array(IdStringSchema), v.maxLength(16)),
  }),
  v.strictObject({
    kind: v.literal("victory"),
    day: NonNegativeIntSchema,
    winner: FactionIdSchema,
    reason: ReasonTextSchema,
  }),
]);

export const MatchChronicleSchema = v.strictObject({
  matchId: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(32)),
  villageTitle: ShortTextSchema,
  createdAt: IsoTimestampSchema,
  finishedAt: IsoTimestampSchema,
  totalDays: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(50)),
  winner: VictoryInfoSchema,
  rulesSummary: RulesSummarySchema,
  roleCounts: RoleCountsSchema,
  players: v.pipe(v.array(ChroniclePlayerSchema), v.minLength(5), v.maxLength(16)),
  truthLog: v.pipe(v.array(TruthLogEntrySchema), v.maxLength(400)),
  highlights: v.pipe(v.array(ReasonTextSchema), v.maxLength(16)),
});

export const CreateChronicleRequestSchema = v.strictObject({
  chronicle: MatchChronicleSchema,
});

export const SetupConfigSchema = v.strictObject({
  villageTitle: v.pipe(v.string(), v.maxLength(40)),
  players: v.pipe(
    v.array(
      v.strictObject({
        id: IdStringSchema,
        name: v.pipe(v.string(), v.maxLength(24)),
      }),
    ),
    v.minLength(5),
    v.maxLength(16),
  ),
  roleCounts: RoleCountsSchema,
  rules: GameRulesSchema,
});

export function parseMatchChronicle(input: unknown): MatchChronicle | undefined {
  const result = v.safeParse(MatchChronicleSchema, input);
  if (!result.success) {
    return undefined;
  }
  return result.output;
}

export function parseSetupConfig(input: unknown): SetupConfig | undefined {
  const result = v.safeParse(SetupConfigSchema, input);
  if (!result.success) {
    return undefined;
  }
  return result.output;
}
