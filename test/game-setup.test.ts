import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_RULES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  VILLAGE_PRESETS,
  countTotalRoles,
  createDefaultSetup,
  createEmptyRoleCounts,
  createMatch,
  createPlayerDrafts,
  recommendRoleCounts,
  validateSetup,
} from "../src/shared/game/index.ts";

describe("game setup validation and presets", () => {
  it("provides a valid default 6-player setup with blank names that resolve to placeholders", () => {
    const setup = createDefaultSetup();
    const result = validateSetup(setup);
    expect(setup.players).toHaveLength(6);
    expect(setup.players.every((player) => player.name === "")).toBe(true);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.totalRoles).toBe(6);
    expect(setup.roleCounts.werewolf).toBe(1);
    expect(setup.roleCounts.madman).toBe(1);
    expect(setup.roleCounts.seer).toBe(1);
    expect(setup.roleCounts.knight).toBe(1);
    expect(setup.roleCounts.villager).toBe(2);

    const match = createMatch(setup, { rng: () => 0.1, now: "2026-12-30T00:00:00.000Z" });
    expect(match.players.map((player) => player.name)).toEqual([
      "プレイヤー 1",
      "プレイヤー 2",
      "プレイヤー 3",
      "プレイヤー 4",
      "プレイヤー 5",
      "プレイヤー 6",
    ]);
  });

  it("ensures every curated preset passes validation with matching player counts", () => {
    for (const preset of VILLAGE_PRESETS) {
      expect(countTotalRoles(preset.roleCounts)).toBe(preset.playerCount);
      const validation = validateSetup({
        villageTitle: preset.name,
        players: createPlayerDrafts(preset.playerCount),
        roleCounts: preset.roleCounts,
        rules: { ...DEFAULT_RULES, firstNightSeer: preset.recommendedFirstNightSeer },
      });
      expect(validation.valid).toBe(true);
    }
  });

  it("recommends balanced compositions across the entire supported player range", () => {
    for (let count = MIN_PLAYERS; count <= MAX_PLAYERS; count += 1) {
      const counts = recommendRoleCounts(count);
      const validation = validateSetup({
        villageTitle: "テスト村",
        players: createPlayerDrafts(count),
        roleCounts: counts,
        rules: DEFAULT_RULES,
      });
      expect(validation.valid).toBe(true);
      expect(validation.totalRoles).toBe(count);
    }
  });

  it("rejects duplicate names (including placeholder collisions), too-long names, mismatched role counts, and unbalanced wolves", () => {
    const duplicateNames = validateSetup({
      villageTitle: "重複村",
      players: [
        { id: "1", name: "あおい" },
        { id: "2", name: "  あおい " },
        { id: "3", name: "プレイヤー 4" },
        { id: "4", name: "" },
        { id: "5", name: "12345678901234567" },
      ],
      roleCounts: recommendRoleCounts(5),
      rules: DEFAULT_RULES,
    });
    expect(duplicateNames.valid).toBe(false);
    expect(duplicateNames.errors.some((msg) => msg.includes("「あおい」が重複"))).toBe(true);
    expect(duplicateNames.errors.some((msg) => msg.includes("「プレイヤー 4」が重複"))).toBe(true);
    expect(duplicateNames.errors.some((msg) => msg.includes("16文字以内"))).toBe(true);

    const noWolf = validateSetup({
      villageTitle: "狼なし村",
      players: createPlayerDrafts(6),
      roleCounts: { ...createEmptyRoleCounts(), villager: 6 },
      rules: DEFAULT_RULES,
    });
    expect(noWolf.valid).toBe(false);
    expect(noWolf.errors.some((msg) => msg.includes("人狼は少なくとも1人以上"))).toBe(true);

    const mismatchedRoles = validateSetup({
      villageTitle: "人数不一致村",
      players: createPlayerDrafts(6),
      roleCounts: recommendRoleCounts(5),
      rules: DEFAULT_RULES,
    });
    expect(mismatchedRoles.valid).toBe(false);
    expect(mismatchedRoles.errors.some((msg) => msg.includes("不足"))).toBe(true);

    const wolvesOverpower = validateSetup({
      villageTitle: "狼過多村",
      players: createPlayerDrafts(6),
      roleCounts: { ...createEmptyRoleCounts(), werewolf: 3, villager: 3 },
      rules: DEFAULT_RULES,
    });
    expect(wolvesOverpower.valid).toBe(false);
    expect(wolvesOverpower.errors.some((msg) => msg.includes("人狼数が人間数以上"))).toBe(true);
  });

  it("warns when fox is included without a seer", () => {
    const result = validateSetup({
      villageTitle: "妖狐村",
      players: createPlayerDrafts(6),
      roleCounts: { ...createEmptyRoleCounts(), werewolf: 1, fox: 1, villager: 4 },
      rules: DEFAULT_RULES,
    });
    expect(result.valid).toBe(true);
    expect(result.warnings.some((msg) => msg.includes("呪殺"))).toBe(true);
  });
});
