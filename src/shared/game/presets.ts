import { ROLE_ORDER, createEmptyRoleCounts } from "./roles.ts";
import type { RoleCounts } from "./roles.ts";
import type {
  GameRules,
  PlayerDraft,
  SetupConfig,
  SetupValidationResult,
  VillagePreset,
} from "./types.ts";

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 16;

export const DEFAULT_PLAYER_NAMES: ReadonlyArray<string> = [
  "あおい",
  "はるか",
  "れん",
  "さくら",
  "そうた",
  "ひなた",
  "かいと",
  "ゆい",
  "りく",
  "みお",
  "たくみ",
  "こはる",
  "ゆうま",
  "なな",
  "はる",
  "あかり",
];

export const DEFAULT_RULES: GameRules = {
  discussionSeconds: 240,
  votingMode: "secret_pass",
  tieRule: "runoff_then_random",
  voteBallotVisibility: "open",
  firstNightSeer: "random_white",
  allowConsecutiveGuard: false,
  holdToUnlock: true,
};

function makeCounts(overrides: Partial<RoleCounts>): RoleCounts {
  return {
    ...createEmptyRoleCounts(),
    ...overrides,
  };
}

export const VILLAGE_PRESETS: ReadonlyArray<VillagePreset> = [
  {
    id: "5p-compact",
    name: "5人 入門ミニ村",
    playerCount: 5,
    tagline: "短時間で濃い心理戦。人狼1＋狂人1の王道ミニ編成。",
    difficulty: "入門",
    roleCounts: makeCounts({ werewolf: 1, madman: 1, seer: 1, villager: 2 }),
    recommendedFirstNightSeer: "random_white",
  },
  {
    id: "6p-standard",
    name: "6人 定番バランス",
    playerCount: 6,
    tagline: "iPad mini 対面プレイ推奨。詐欺師の狂人と騎士の護衛で名勝負に。",
    difficulty: "定番",
    roleCounts: makeCounts({ werewolf: 1, madman: 1, seer: 1, knight: 1, villager: 2 }),
    recommendedFirstNightSeer: "random_white",
  },
  {
    id: "6p-clash",
    name: "6人 真っ向勝負",
    playerCount: 6,
    tagline: "人狼2頭のスリル満点バトル。1日目から熱い推理が求められる。",
    difficulty: "戦略",
    roleCounts: makeCounts({ werewolf: 2, seer: 1, knight: 1, villager: 2 }),
    recommendedFirstNightSeer: "random_white",
  },
  {
    id: "7p-standard",
    name: "7人 標準村",
    playerCount: 7,
    tagline: "霊媒師が加わり、占い・霊媒・騎士の連携が輝く標準編成。",
    difficulty: "定番",
    roleCounts: makeCounts({ werewolf: 2, seer: 1, medium: 1, knight: 1, villager: 2 }),
    recommendedFirstNightSeer: "random_white",
  },
  {
    id: "8p-royal",
    name: "8人 王道編成",
    playerCount: 8,
    tagline: "人狼2・狂人1にフル役職。騙りと推理のバランスが極上。",
    difficulty: "定番",
    roleCounts: makeCounts({ werewolf: 2, madman: 1, seer: 1, medium: 1, knight: 1, villager: 2 }),
    recommendedFirstNightSeer: "random_white",
  },
  {
    id: "9p-tournament",
    name: "9人 大会定番",
    playerCount: 9,
    tagline: "市民3名で序盤の議論に余白があり、初心者も参加しやすい。",
    difficulty: "定番",
    roleCounts: makeCounts({ werewolf: 2, madman: 1, seer: 1, medium: 1, knight: 1, villager: 3 }),
    recommendedFirstNightSeer: "random_white",
  },
  {
    id: "10p-fox",
    name: "10人 妖狐入り",
    playerCount: 10,
    tagline: "第三陣営・妖狐が潜む波乱の三つ巴。呪殺と襲撃回避が熱い。",
    difficulty: "戦略",
    roleCounts: makeCounts({
      werewolf: 2,
      madman: 1,
      seer: 1,
      medium: 1,
      knight: 1,
      fox: 1,
      villager: 3,
    }),
    recommendedFirstNightSeer: "random_white",
  },
  {
    id: "11p-grand",
    name: "11人 妖狐・狂人村",
    playerCount: 11,
    tagline: "白黒の攻防に加えて妖狐の乗っ取りを常に警戒する奥深い村。",
    difficulty: "戦略",
    roleCounts: makeCounts({
      werewolf: 2,
      madman: 1,
      seer: 1,
      medium: 1,
      knight: 1,
      fox: 1,
      villager: 4,
    }),
    recommendedFirstNightSeer: "random_white",
  },
  {
    id: "12p-full",
    name: "12人 大規模三つ巴",
    playerCount: 12,
    tagline: "人狼3頭＋狂人＋妖狐。大人数パーティーで最高潮に盛り上がる。",
    difficulty: "戦略",
    roleCounts: makeCounts({
      werewolf: 3,
      madman: 1,
      seer: 1,
      medium: 1,
      knight: 1,
      fox: 1,
      villager: 4,
    }),
    recommendedFirstNightSeer: "random_white",
  },
];

export function countTotalRoles(roleCounts: RoleCounts): number {
  let total = 0;
  for (const role of ROLE_ORDER) {
    total += roleCounts[role];
  }
  return total;
}

export function recommendRoleCounts(playerCount: number): RoleCounts {
  const clamped = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.floor(playerCount)));
  const exact =
    VILLAGE_PRESETS.find(
      (preset) => preset.playerCount === clamped && preset.difficulty === "定番",
    ) ?? VILLAGE_PRESETS.find((preset) => preset.playerCount === clamped);
  if (exact !== undefined) {
    return { ...exact.roleCounts };
  }

  // 13〜16人向けのバランス編成
  const werewolf = clamped >= 15 ? 4 : 3;
  const madman = 1;
  const seer = 1;
  const medium = 1;
  const knight = 1;
  const fox = clamped >= 13 ? 1 : 0;
  const villager = clamped - (werewolf + madman + seer + medium + knight + fox);
  return makeCounts({ werewolf, madman, seer, medium, knight, fox, villager });
}

export function formatPlaceholderPlayerName(index: number): string {
  return `プレイヤー ${index + 1}`;
}

export function resolvePlayerName(rawName: string, index: number): string {
  const trimmed = rawName.trim();
  return trimmed.length > 0 ? trimmed : formatPlaceholderPlayerName(index);
}

export function createPlayerDrafts(
  count: number,
  existing?: ReadonlyArray<PlayerDraft>,
): Array<PlayerDraft> {
  const clamped = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, count));
  const drafts: Array<PlayerDraft> = [];
  for (let i = 0; i < clamped; i += 1) {
    const prev = existing?.[i];
    if (prev !== undefined) {
      drafts.push(prev);
      continue;
    }
    drafts.push({
      id: `p-${i + 1}`,
      name: "",
    });
  }
  return drafts;
}

export function createDefaultSetup(): SetupConfig {
  return {
    villageTitle: "月影の村",
    players: createPlayerDrafts(6),
    roleCounts: recommendRoleCounts(6),
    rules: { ...DEFAULT_RULES },
  };
}

export function validateSetup(config: SetupConfig): SetupValidationResult {
  const errors: Array<string> = [];
  const warnings: Array<string> = [];
  const playerCount = config.players.length;
  const totalRoles = countTotalRoles(config.roleCounts);

  if (playerCount < MIN_PLAYERS) {
    errors.push(`プレイヤーは${MIN_PLAYERS}人以上で登録してください（現在${playerCount}人）。`);
  }
  if (playerCount > MAX_PLAYERS) {
    errors.push(`プレイヤーは${MAX_PLAYERS}人以下で登録してください（現在${playerCount}人）。`);
  }

  const seenNames = new Set<string>();
  for (let i = 0; i < config.players.length; i += 1) {
    const draft = config.players[i];
    if (draft === undefined) {
      continue;
    }
    const effectiveName = resolvePlayerName(draft.name, i);
    if (effectiveName.length > 16) {
      errors.push(`「${effectiveName.slice(0, 12)}…」の名前は16文字以内にしてください。`);
    }
    if (seenNames.has(effectiveName)) {
      errors.push(
        `プレイヤー名「${effectiveName}」が重複しています。区別できる名前にしてください。`,
      );
    } else {
      seenNames.add(effectiveName);
    }
  }

  for (const role of ROLE_ORDER) {
    if (config.roleCounts[role] < 0) {
      errors.push("役職人数にマイナスの値は設定できません。");
      break;
    }
  }

  if (totalRoles !== playerCount) {
    const diff = totalRoles - playerCount;
    const hint = diff > 0 ? `${diff}枠多く設定されています` : `${Math.abs(diff)}枠不足しています`;
    errors.push(
      `役職の合計（${totalRoles}）と人数（${playerCount}）が一致していません（${hint}）。`,
    );
  }

  if (config.roleCounts.werewolf < 1) {
    errors.push("人狼は少なくとも1人以上必要です。");
  }

  const humanParityCount = totalRoles - config.roleCounts.werewolf - config.roleCounts.fox;
  if (config.roleCounts.werewolf >= humanParityCount && totalRoles > 0) {
    errors.push(
      "開始時点で人狼数が人間数以上になっています。人狼を減らすか市民を増やしてください。",
    );
  }

  if (errors.length === 0) {
    if (config.roleCounts.werewolf === humanParityCount - 1) {
      warnings.push("人狼と人間の差が1人です。初日の追放次第で即決着するスリル編成です。");
    }
    if (config.roleCounts.seer === 0 && config.roleCounts.fox > 0) {
      warnings.push("占い師が不在のため、妖狐を呪殺で倒す手段がありません（追放のみ）。");
    }
    if (config.roleCounts.seer === 0) {
      warnings.push("占い師が不在です。推理のみで進める上級者向けの編成になります。");
    }
    if (playerCount === 6 && config.roleCounts.werewolf === 2 && config.roleCounts.madman >= 1) {
      warnings.push("6人で人狼2・狂人1は人狼陣営がかなり有利です。");
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    totalRoles,
    humanParityCount,
  };
}
