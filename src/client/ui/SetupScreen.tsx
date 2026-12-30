import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Play,
  Plus,
  Minus,
  Settings2,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  DEFAULT_PLAYER_NAMES,
  FACTION_LABELS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLE_DEFINITIONS,
  ROLE_ORDER,
  VILLAGE_PRESETS,
  createPlayerDrafts,
  formatPlaceholderPlayerName,
  recommendRoleCounts,
  validateSetup,
} from "../../shared/game/index.ts";
import type {
  FirstNightSeerRule,
  RoleId,
  SetupConfig,
  TieRule,
  VillagePreset,
  VoteBallotVisibility,
  VotingMode,
} from "../../shared/game/index.ts";
import { RoleEmblem } from "./RoleEmblem.tsx";

interface SetupScreenProps {
  readonly setup: SetupConfig;
  readonly onChange: (next: SetupConfig) => void;
  readonly onStart: () => void;
  readonly onOpenRules: () => void;
  readonly onOpenAdminConsole: () => void;
}

const DISCUSSION_OPTIONS = [180, 240, 300, 420] as const;

export function SetupScreen({
  setup,
  onChange,
  onStart,
  onOpenRules,
  onOpenAdminConsole,
}: SetupScreenProps) {
  const validation = validateSetup(setup);
  const playerCount = setup.players.length;

  const matchingPresets = VILLAGE_PRESETS.filter((preset) => preset.playerCount === playerCount);
  const quickPresets = matchingPresets.length > 0 ? matchingPresets : VILLAGE_PRESETS.slice(0, 3);

  const setPlayerCount = (nextCount: number): void => {
    const clamped = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, nextCount));
    onChange({
      ...setup,
      players: createPlayerDrafts(clamped, setup.players),
      roleCounts: recommendRoleCounts(clamped),
    });
  };

  const updatePlayerName = (index: number, name: string): void => {
    const nextPlayers = setup.players.map((draft, idx) =>
      idx === index ? { ...draft, name } : draft,
    );
    onChange({ ...setup, players: nextPlayers });
  };

  const movePlayer = (index: number, direction: -1 | 1): void => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= setup.players.length) {
      return;
    }
    const copy = [...setup.players];
    const current = copy[index];
    const target = copy[targetIndex];
    if (current === undefined || target === undefined) {
      return;
    }
    copy[index] = target;
    copy[targetIndex] = current;
    onChange({ ...setup, players: copy });
  };

  const removePlayer = (index: number): void => {
    if (setup.players.length <= MIN_PLAYERS) {
      return;
    }
    const nextPlayers = setup.players.filter((_, idx) => idx !== index);
    onChange({
      ...setup,
      players: nextPlayers,
      roleCounts: recommendRoleCounts(nextPlayers.length),
    });
  };

  const addPlayer = (): void => {
    if (setup.players.length >= MAX_PLAYERS) {
      return;
    }
    const nextIndex = setup.players.length;
    const usedIds = new Set(setup.players.map((p) => p.id));
    let idNum = nextIndex + 1;
    while (usedIds.has(`p-${idNum}`)) {
      idNum += 1;
    }
    const nextPlayers = [
      ...setup.players,
      {
        id: `p-${idNum}`,
        name: "",
      },
    ];
    onChange({
      ...setup,
      players: nextPlayers,
      roleCounts: recommendRoleCounts(nextPlayers.length),
    });
  };

  const applyPreset = (preset: VillagePreset): void => {
    onChange({
      ...setup,
      players: createPlayerDrafts(preset.playerCount, setup.players),
      roleCounts: { ...preset.roleCounts },
      rules: {
        ...setup.rules,
        firstNightSeer: preset.recommendedFirstNightSeer,
      },
    });
  };

  const adjustRole = (role: RoleId, delta: -1 | 1): void => {
    const nextValue = Math.max(0, Math.min(MAX_PLAYERS, setup.roleCounts[role] + delta));
    onChange({
      ...setup,
      roleCounts: {
        ...setup.roleCounts,
        [role]: nextValue,
      },
    });
  };

  const fillSampleNames = (): void => {
    onChange({
      ...setup,
      players: setup.players.map((draft, idx) => ({
        ...draft,
        name: DEFAULT_PLAYER_NAMES[idx] ?? formatPlaceholderPlayerName(idx),
      })),
    });
  };

  const clearNames = (): void => {
    onChange({
      ...setup,
      players: setup.players.map((draft) => ({
        ...draft,
        name: "",
      })),
    });
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:pb-12">
      {/* Hero Banner */}
      <section className="mb-6 flex flex-col justify-between gap-4 rounded-3xl border border-amber-300/20 bg-white/[0.03] p-5 backdrop-blur-sm sm:flex-row sm:items-end sm:p-6">
        <div>
          <p className="mb-1 text-xs font-medium tracking-[0.25em] text-amber-200/80">
            IPAD MINI FACE-TO-FACE EDITION
          </p>
          <h1 className="font-[var(--font-display)] text-3xl font-bold tracking-wider text-stone-50 sm:text-4xl">
            月影人狼
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-stone-300">
            1台の iPad mini を手渡して遊べる、進行自動制御の対面人狼ゲーム。
            役職配布・夜の行動・投票・タイマー・感想戦QR共有まで完結します。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAdminConsole}
            className="h-11 rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 text-sm font-medium text-amber-100 transition hover:bg-amber-300/20"
          >
            PC管理者ビューを開く
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-medium text-stone-200 transition hover:bg-white/10"
          >
            役職ガイドを見る
          </button>
          <input
            type="text"
            value={setup.villageTitle}
            maxLength={24}
            onChange={(event) => onChange({ ...setup, villageTitle: event.target.value })}
            aria-label="村の名前"
            placeholder="村の名前"
            className="h-11 w-44 rounded-xl border border-white/15 bg-[#0e121c] px-3 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none"
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Players & Seat Order */}
        <section className="rounded-3xl border border-white/10 bg-[#101521]/90 p-5 lg:col-span-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-amber-200" />
              <h2 className="text-lg font-semibold text-stone-100">プレイヤー席順</h2>
              <span className="rounded-full bg-amber-300/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-amber-200">
                {playerCount}人
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={fillSampleNames}
                className="h-9 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs text-stone-300 hover:bg-white/10"
              >
                例を入力
              </button>
              <button
                type="button"
                onClick={clearNames}
                className="h-9 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs text-stone-300 hover:bg-white/10"
              >
                クリア
              </button>
              <button
                type="button"
                disabled={playerCount <= MIN_PLAYERS}
                onClick={() => setPlayerCount(playerCount - 1)}
                aria-label="人数を1人減らす"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-stone-200 disabled:opacity-35"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={playerCount >= MAX_PLAYERS}
                onClick={addPlayer}
                aria-label="人数を1人増やす"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-300/35 bg-amber-300/15 text-amber-100 disabled:opacity-35"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <p className="mb-3 text-xs text-stone-400">
            テーブルで座っている順番に並べると、iPad を隣の人へそのまま回せて快適です。
          </p>

          <div className="space-y-2">
            {setup.players.map((draft, index) => (
              <div
                key={draft.id}
                className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#0b0f18] p-2"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/8 text-sm font-semibold tabular-nums text-amber-200">
                  {index + 1}
                </span>
                <input
                  type="text"
                  value={draft.name}
                  maxLength={16}
                  onChange={(event) => updatePlayerName(index, event.target.value)}
                  placeholder={formatPlaceholderPlayerName(index)}
                  aria-label={`${index + 1}番目のプレイヤー名`}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-transparent bg-transparent px-2 text-base font-medium text-stone-100 placeholder:text-stone-500 focus:border-amber-300/45 focus:bg-white/5 focus:outline-none"
                />
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => movePlayer(index, -1)}
                    aria-label="上へ移動"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-400 hover:bg-white/8 hover:text-stone-100 disabled:opacity-25"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === setup.players.length - 1}
                    onClick={() => movePlayer(index, 1)}
                    aria-label="下へ移動"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-400 hover:bg-white/8 hover:text-stone-100 disabled:opacity-25"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={playerCount <= MIN_PLAYERS}
                    onClick={() => removePlayer(index)}
                    aria-label="削除"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-25"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={playerCount >= MAX_PLAYERS}
            onClick={addPlayer}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 bg-white/[0.02] text-sm font-medium text-stone-200 transition hover:border-amber-300/40 hover:bg-amber-300/5 disabled:opacity-35"
          >
            <Plus className="h-4 w-4" />
            プレイヤーを追加（最大{MAX_PLAYERS}人）
          </button>
        </section>

        {/* Right: Role Composition & Rules */}
        <div className="space-y-6 lg:col-span-7">
          {/* Presets */}
          <section className="rounded-3xl border border-white/10 bg-[#101521]/90 p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-200" />
                <h2 className="text-lg font-semibold text-stone-100">おすすめプリセット</h2>
              </div>
              <button
                type="button"
                onClick={() => onChange({ ...setup, roleCounts: recommendRoleCounts(playerCount) })}
                className="text-xs font-medium text-amber-200 hover:underline"
              >
                {playerCount}人の最適編成に戻す
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {quickPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-2xl border border-amber-300/25 bg-amber-300/[0.06] p-3.5 text-left transition hover:border-amber-300/55 hover:bg-amber-300/[0.12] active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-stone-50">{preset.name}</span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-amber-100">
                      {preset.difficulty}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-stone-300">{preset.tagline}</p>
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {VILLAGE_PRESETS.filter((preset) => preset.playerCount !== playerCount).map(
                (preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="rounded-full border border-white/12 bg-white/[0.03] px-3 py-1.5 text-xs text-stone-300 transition hover:border-amber-300/35 hover:text-amber-100"
                  >
                    {preset.name}
                  </button>
                ),
              )}
            </div>
          </section>

          {/* Role Steppers */}
          <section className="rounded-3xl border border-white/10 bg-[#101521]/90 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-stone-100">役職バランス調整</h2>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                  validation.totalRoles === playerCount
                    ? "bg-emerald-400/15 text-emerald-200"
                    : "bg-rose-400/15 text-rose-200"
                }`}
              >
                合計 {validation.totalRoles} / {playerCount} 人
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {ROLE_ORDER.map((roleId) => {
                const role = ROLE_DEFINITIONS[roleId];
                const count = setup.roleCounts[roleId];
                return (
                  <div
                    key={roleId}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                      count > 0
                        ? "border-white/15 bg-[#0b0f18]"
                        : "border-white/8 bg-[#0b0f18]/50 opacity-75"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <RoleEmblem role={roleId} size={38} className="shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-stone-100">{role.name}</p>
                        <p className="truncate text-[11px] text-stone-400">
                          {FACTION_LABELS[role.faction]}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={count <= 0}
                        onClick={() => adjustRole(roleId, -1)}
                        aria-label={`${role.name}を減らす`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-stone-200 active:scale-95 disabled:opacity-30"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-6 text-center text-base font-bold tabular-nums text-stone-100">
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustRole(roleId, 1)}
                        aria-label={`${role.name}を増やす`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/10 text-stone-100 active:scale-95"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {validation.errors.length > 0 && (
              <div className="mt-4 rounded-2xl border border-rose-400/35 bg-rose-500/10 p-3.5 text-sm text-rose-100">
                <div className="mb-1 flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-rose-300" />
                  開始前に確認してください
                </div>
                <ul className="list-disc space-y-1 pl-5 text-xs">
                  {validation.errors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {validation.errors.length === 0 && validation.warnings.length > 0 && (
              <div className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-3.5 text-xs text-amber-100">
                <ul className="list-disc space-y-1 pl-5">
                  {validation.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Rules */}
          <section className="rounded-3xl border border-white/10 bg-[#101521]/90 p-5">
            <div className="mb-4 flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-amber-200" />
              <h2 className="text-lg font-semibold text-stone-100">進行ルール</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-medium text-stone-300">昼の議論タイマー</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {DISCUSSION_OPTIONS.map((seconds) => {
                    const selected = setup.rules.discussionSeconds === seconds;
                    return (
                      <button
                        key={seconds}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...setup,
                            rules: { ...setup.rules, discussionSeconds: seconds },
                          })
                        }
                        className={`h-11 rounded-xl border text-xs font-semibold tabular-nums transition ${
                          selected
                            ? "border-amber-300/60 bg-amber-300/20 text-amber-100"
                            : "border-white/10 bg-white/5 text-stone-300"
                        }`}
                      >
                        {seconds / 60}分
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-stone-300">投票方式</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { value: "secret_pass", label: "秘密パス投票" },
                      { value: "tabletop_tally", label: "指差し＋集計" },
                    ] as ReadonlyArray<{ value: VotingMode; label: string }>
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...setup,
                          rules: { ...setup.rules, votingMode: option.value },
                        })
                      }
                      className={`h-11 rounded-xl border text-xs font-semibold transition ${
                        setup.rules.votingMode === option.value
                          ? "border-amber-300/60 bg-amber-300/20 text-amber-100"
                          : "border-white/10 bg-white/5 text-stone-300"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-stone-300">初日の占い師ルール</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { value: "random_white", label: "ランダム白通知" },
                      { value: "free_choice", label: "自由選択" },
                    ] as ReadonlyArray<{ value: FirstNightSeerRule; label: string }>
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...setup,
                          rules: { ...setup.rules, firstNightSeer: option.value },
                        })
                      }
                      className={`h-11 rounded-xl border text-xs font-semibold transition ${
                        setup.rules.firstNightSeer === option.value
                          ? "border-amber-300/60 bg-amber-300/20 text-amber-100"
                          : "border-white/10 bg-white/5 text-stone-300"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-stone-300">決選投票でも同票時</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { value: "runoff_then_random", label: "ランダム追放" },
                      { value: "runoff_then_no_execution", label: "処刑なし" },
                    ] as ReadonlyArray<{ value: TieRule; label: string }>
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...setup,
                          rules: { ...setup.rules, tieRule: option.value },
                        })
                      }
                      className={`h-11 rounded-xl border text-xs font-semibold transition ${
                        setup.rules.tieRule === option.value
                          ? "border-amber-300/60 bg-amber-300/20 text-amber-100"
                          : "border-white/10 bg-white/5 text-stone-300"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-stone-300">秘密投票の開票表示</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { value: "open", label: "誰が誰へ表示" },
                      { value: "anonymous", label: "票数のみ表示" },
                    ] as ReadonlyArray<{ value: VoteBallotVisibility; label: string }>
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...setup,
                          rules: { ...setup.rules, voteBallotVisibility: option.value },
                        })
                      }
                      className={`h-11 rounded-xl border text-xs font-semibold transition ${
                        setup.rules.voteBallotVisibility === option.value
                          ? "border-amber-300/60 bg-amber-300/20 text-amber-100"
                          : "border-white/10 bg-white/5 text-stone-300"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="flex h-11 cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-stone-200">
                  <span>騎士の連続護衛を許可</span>
                  <input
                    type="checkbox"
                    checked={setup.rules.allowConsecutiveGuard}
                    onChange={(event) =>
                      onChange({
                        ...setup,
                        rules: { ...setup.rules, allowConsecutiveGuard: event.target.checked },
                      })
                    }
                    className="h-5 w-5 accent-amber-300"
                  />
                </label>
                <label className="flex h-11 cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-stone-200">
                  <span>受け取り時に長押し確認（誤操作防止）</span>
                  <input
                    type="checkbox"
                    checked={setup.rules.holdToUnlock}
                    onChange={(event) =>
                      onChange({
                        ...setup,
                        rules: { ...setup.rules, holdToUnlock: event.target.checked },
                      })
                    }
                    className="h-5 w-5 accent-amber-300"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Desktop / Tablet Start CTA */}
          <button
            type="button"
            disabled={!validation.valid}
            onClick={onStart}
            className="hidden h-16 w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 text-lg font-bold tracking-wider text-stone-950 shadow-xl shadow-amber-500/20 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 lg:flex"
          >
            <Play className="h-5 w-5 fill-current" />
            村を開始する（役職配布へ）
          </button>
        </div>
      </div>

      {/* Sticky Bottom Start CTA for iPad mini portrait / mobile */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-[#080a0f]/92 p-3 backdrop-blur-md lg:hidden">
        <button
          type="button"
          disabled={!validation.valid}
          onClick={onStart}
          className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 text-base font-bold tracking-wider text-stone-950 shadow-lg active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Play className="h-5 w-5 fill-current" />
          村を開始する（役職配布へ）
        </button>
      </div>
    </main>
  );
}
