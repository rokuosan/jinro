import { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  Shield,
  Sparkles,
  Swords,
} from "lucide-react";
import {
  FACTION_LABELS,
  ROLE_DEFINITIONS,
  WOLF_SIGNAL_LABELS,
  getLegalNightTargets,
  isLastAliveWerewolfInQueue,
} from "../../shared/game/index.ts";
import type {
  GameState,
  NightSubmission,
  Player,
  RoleRevealSubmission,
  SeerReport,
  WolfSignal,
} from "../../shared/game/index.ts";
import { RoleEmblem } from "./RoleEmblem.tsx";

interface PrivateTurnScreenProps {
  readonly state: GameState;
  readonly actor: Player;
  readonly mode: "role_reveal" | "night_action";
  readonly onSubmitRoleReveal: (submission: RoleRevealSubmission) => void;
  readonly onSubmitNightAction: (submission: NightSubmission) => void;
  readonly onCompleteHandoff: () => void;
}

const WOLF_SIGNALS: ReadonlyArray<WolfSignal> = [
  "stealth",
  "claim_seer",
  "claim_medium",
  "focus_target",
];

function findPlayerName(players: ReadonlyArray<Player>, id: string | null): string {
  if (id === null) {
    return "不明";
  }
  return players.find((player) => player.id === id)?.name ?? "不明";
}

function SeerResultBanner({
  report,
  players,
}: {
  readonly report: SeerReport;
  readonly players: ReadonlyArray<Player>;
}) {
  const isWolf = report.result === "werewolf";
  return (
    <div
      className={`rounded-2xl border p-4 text-center ${
        isWolf
          ? "border-rose-400/50 bg-rose-500/10 text-rose-100"
          : "border-emerald-400/45 bg-emerald-500/10 text-emerald-100"
      }`}
    >
      <p className="text-xs tracking-widest opacity-80">
        {report.kind === "oracle" ? "初夜の天啓（占い結果）" : `${report.day}日目の占い結果`}
      </p>
      <p className="mt-1.5 text-xl font-bold tracking-wide">
        {findPlayerName(players, report.targetId)} は{" "}
        <span className={isWolf ? "text-rose-300" : "text-emerald-300"}>
          {isWolf ? "「人狼（黒）」" : "「人間（白）」"}
        </span>
      </p>
    </div>
  );
}

export function PrivateTurnScreen({
  state,
  actor,
  mode,
  onSubmitRoleReveal,
  onSubmitNightAction,
  onCompleteHandoff,
}: PrivateTurnScreenProps) {
  const [privacyShield, setPrivacyShield] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [wolfSignal, setWolfSignal] = useState<WolfSignal>("stealth");

  const role = ROLE_DEFINITIONS[actor.role];

  const turnCompleted =
    (mode === "role_reveal" &&
      state.phase.kind === "role_reveal" &&
      state.phase.turnAction.status === "completed") ||
    (mode === "night_action" &&
      state.phase.kind === "night_action" &&
      state.phase.turnAction.status === "completed");

  const currentSeerReport: SeerReport | null =
    mode === "role_reveal" &&
    state.phase.kind === "role_reveal" &&
    state.phase.turnAction.status === "completed"
      ? state.phase.turnAction.seerReport
      : mode === "night_action" &&
          state.phase.kind === "night_action" &&
          state.phase.turnAction.status === "completed"
        ? state.phase.turnAction.seerReport
        : null;

  const fellowWolves =
    actor.role === "werewolf"
      ? state.players.filter((player) => player.role === "werewolf" && player.id !== actor.id)
      : [];

  const seerHistory =
    actor.role === "seer" ? state.seerReports.filter((report) => report.seerId === actor.id) : [];

  const requiresRoleRevealChoice =
    mode === "role_reveal" && actor.role === "seer" && state.rules.firstNightSeer === "free_choice";

  const legalTargets =
    mode === "night_action"
      ? getLegalNightTargets(state, actor)
      : state.players.filter((player) => player.id !== actor.id);

  const wolfProposal =
    mode === "night_action" && state.phase.kind === "night_action"
      ? state.phase.draft.wolfProposal
      : null;

  const isLastInQueue =
    (state.phase.kind === "role_reveal" || state.phase.kind === "night_action") &&
    state.phase.cursor === state.phase.queue.length - 1;

  const isLastWolf =
    mode === "night_action" &&
    state.phase.kind === "night_action" &&
    actor.role === "werewolf" &&
    isLastAliveWerewolfInQueue(state.players, state.phase.queue, state.phase.cursor);

  const nightActionLabel =
    actor.role === "werewolf"
      ? isLastWolf
        ? "襲撃先を最終決定する"
        : "襲撃候補と作戦を残す"
      : actor.role === "seer"
        ? "この相手を占う"
        : actor.role === "knight"
          ? "この相手を護衛する"
          : "夜の疑念メモを確定する";

  const handleConfirmNight = (): void => {
    if (selectedTargetId === null) {
      return;
    }
    if (actor.role === "werewolf") {
      onSubmitNightAction({ kind: "attack", targetId: selectedTargetId, signal: wolfSignal });
      return;
    }
    if (actor.role === "seer") {
      onSubmitNightAction({ kind: "divine", targetId: selectedTargetId });
      return;
    }
    if (actor.role === "knight") {
      onSubmitNightAction({ kind: "guard", targetId: selectedTargetId });
      return;
    }
    onSubmitNightAction({ kind: "cover", suspectId: selectedTargetId });
  };

  if (privacyShield) {
    return (
      <main
        onClick={() => setPrivacyShield(false)}
        className="flex min-h-[calc(100dvh-60px)] cursor-pointer flex-col items-center justify-center bg-[#080a0f] px-6 text-center select-none"
      >
        <EyeOff className="mb-4 h-12 w-12 text-stone-500" />
        <p className="font-[var(--font-display)] text-2xl font-semibold text-stone-300">
          画面を一時的に伏せています
        </p>
        <p className="mt-2 text-xs text-stone-500">
          タップすると {actor.name} さんの画面に戻ります
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-60px)] w-full max-w-2xl flex-col bg-[#080a0f] px-4 py-5 sm:px-6">
      {/* Top Privacy Toolbar */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="text-sm font-medium text-stone-300">
          <span className="text-stone-500">席順{actor.seat} · </span>
          <span className="font-semibold text-stone-100">{actor.name}</span>
          <span className="text-stone-400"> さんの秘密画面</span>
        </div>
        <button
          type="button"
          onClick={() => setPrivacyShield(true)}
          className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-stone-200 hover:bg-white/10"
        >
          <EyeOff className="h-4 w-4" />
          画面を伏せる
        </button>
      </div>

      {/* Role Tarot Card (uniform dark frame — zero reflection color leakage) */}
      <section className="tarot-card animate-card-rise mb-4 rounded-3xl border border-white/15 p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <RoleEmblem role={actor.role} size={64} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs tracking-widest text-stone-400">
              {FACTION_LABELS[role.faction]} · {role.reading}
            </p>
            <h1 className="font-[var(--font-display)] text-3xl font-bold tracking-wider text-stone-50">
              {role.name}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-300">{role.summary}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowTips((prev) => !prev)}
          className="mt-3 flex items-center gap-1.5 text-xs font-medium text-amber-200/90 hover:text-amber-100"
        >
          <HelpCircle className="h-4 w-4" />
          {showTips ? "初心者ヒントを閉じる" : "この役職のコツを見る"}
        </button>

        {showTips && (
          <div className="mt-2.5 rounded-2xl border border-white/10 bg-black/30 p-3.5 text-xs leading-relaxed text-stone-300">
            <p className="mb-2">{role.detailedRules}</p>
            <ul className="list-disc space-y-1 pl-4 text-amber-100/90">
              {role.beginnerTips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Werewolf Teammate Panel */}
        {actor.role === "werewolf" && (
          <div className="mt-4 rounded-2xl border border-rose-400/30 bg-black/35 p-3.5">
            <p className="mb-1.5 text-xs font-semibold tracking-wider text-rose-200">仲間の人狼</p>
            {fellowWolves.length === 0 ? (
              <p className="text-sm text-stone-300">
                あなただけの一匹狼です（狂人の正体は分かりません）。
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {fellowWolves.map((mate) => (
                  <span
                    key={mate.id}
                    className="rounded-xl border border-rose-300/30 bg-rose-500/15 px-3 py-1 text-sm font-semibold text-rose-100"
                  >
                    席順{mate.seat}: {mate.name}
                    {mate.status.state === "dead" ? "（脱落）" : ""}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Medium Report */}
        {actor.role === "medium" && mode === "night_action" && (
          <div className="mt-4 rounded-2xl border border-sky-300/30 bg-black/35 p-3.5">
            <p className="mb-1 text-xs font-semibold tracking-wider text-sky-200">
              霊媒の啓示（昼の追放者）
            </p>
            {state.lastExecuted === null ? (
              <p className="text-sm text-stone-300">
                本日は追放が行われなかったため、霊媒結果はありません。
              </p>
            ) : (
              <p className="text-base font-bold text-stone-100">
                {findPlayerName(state.players, state.lastExecuted.targetId)} は{" "}
                <span
                  className={
                    state.lastExecuted.result === "werewolf" ? "text-rose-300" : "text-emerald-300"
                  }
                >
                  {state.lastExecuted.result === "werewolf" ? "「人狼（黒）」" : "「人間（白）」"}
                </span>{" "}
                でした。
              </p>
            )}
          </div>
        )}

        {/* Seer History */}
        {actor.role === "seer" && seerHistory.length > 0 && (
          <div className="mt-4 rounded-2xl border border-amber-300/25 bg-black/35 p-3.5">
            <p className="mb-2 text-xs font-semibold tracking-wider text-amber-200">
              これまでの占い履歴
            </p>
            <div className="space-y-1.5">
              {seerHistory.map((report) => (
                <div
                  key={`${report.day}-${report.targetId}-${report.kind}`}
                  className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-1.5 text-sm"
                >
                  <span className="text-stone-300">
                    {report.day === 0 ? "初夜" : `${report.day}日目夜`} ·{" "}
                    {findPlayerName(state.players, report.targetId)}
                  </span>
                  <span
                    className={`font-semibold ${
                      report.result === "werewolf" ? "text-rose-300" : "text-emerald-300"
                    }`}
                  >
                    {report.result === "werewolf" ? "人狼（黒）" : "人間（白）"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Completed Action Feedback */}
      {turnCompleted && (
        <section className="animate-card-rise mb-4 space-y-3 rounded-3xl border border-emerald-400/30 bg-[#101622] p-5">
          {currentSeerReport !== null && (
            <SeerResultBanner report={currentSeerReport} players={state.players} />
          )}
          <div className="flex items-center justify-center gap-2 text-center text-emerald-200">
            <CheckCircle2 className="h-5 w-5" />
            <span className="font-semibold">確認が完了しました</span>
          </div>
          <p className="text-center text-xs text-stone-400">
            {isLastInQueue
              ? "あなたが最後の順番です。画面をロックしてから iPad をテーブル中央へ戻してください（まだ結果は表示されません）。"
              : "次の人へ iPad を渡す前に、必ず下のボタンで画面をロックしてください。"}
          </p>
          <button
            type="button"
            onClick={onCompleteHandoff}
            className="flex h-15 w-full items-center justify-center gap-2.5 rounded-2xl bg-amber-300 text-base font-bold tracking-wider text-stone-950 shadow-lg active:scale-[0.99]"
          >
            <Lock className="h-5 w-5" />
            {isLastInQueue ? "画面をロックして完了（中央へ戻す）" : "画面をロックして次の人へ"}
          </button>
        </section>
      )}

      {/* Pending Action Panel */}
      {!turnCompleted && mode === "role_reveal" && !requiresRoleRevealChoice && (
        <section className="rounded-3xl border border-white/12 bg-[#101521] p-5">
          <p className="mb-4 text-center text-sm text-stone-300">
            役職をしっかり覚えたら確認ボタンを押してください。
            {actor.role === "seer" && state.rules.firstNightSeer === "random_white"
              ? "（上の占い結果も確認してください）"
              : ""}
          </p>
          <button
            type="button"
            onClick={() => onSubmitRoleReveal({ type: "confirm" })}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-amber-300/45 bg-amber-300/20 text-base font-semibold text-amber-100 transition hover:bg-amber-300/30 active:scale-[0.99]"
          >
            <Eye className="h-5 w-5" />
            役職を確認しました
          </button>
        </section>
      )}

      {!turnCompleted && (requiresRoleRevealChoice || mode === "night_action") && (
        <section className="rounded-3xl border border-white/12 bg-[#101521] p-5">
          <div className="mb-3 flex items-center gap-2">
            {actor.role === "werewolf" && mode === "night_action" ? (
              <Swords className="h-5 w-5 text-rose-300" />
            ) : actor.role === "knight" && mode === "night_action" ? (
              <Shield className="h-5 w-5 text-emerald-300" />
            ) : (
              <Sparkles className="h-5 w-5 text-amber-200" />
            )}
            <h2 className="text-base font-semibold text-stone-100">
              {requiresRoleRevealChoice
                ? "初夜に占う相手を1名選んでください"
                : actor.role === "werewolf"
                  ? isLastWolf
                    ? "今夜襲撃する村人を最終決定"
                    : "襲撃候補と作戦メモを残す"
                  : actor.role === "seer"
                    ? "今夜占う相手を1名選択"
                    : actor.role === "knight"
                      ? "今夜護衛する相手を1名選択"
                      : "夜の疑念メモ（1名選択）"}
            </h2>
          </div>

          {actor.role === "knight" &&
            mode === "night_action" &&
            !state.rules.allowConsecutiveGuard &&
            state.lastGuardedPlayerId !== null && (
              <p className="mb-3 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs text-stone-300">
                連続護衛禁止ルールのため、昨夜守った「
                {findPlayerName(state.players, state.lastGuardedPlayerId)}」さんは選べません。
              </p>
            )}

          {actor.role === "werewolf" && mode === "night_action" && wolfProposal !== null && (
            <div className="mb-3 rounded-xl border border-rose-300/30 bg-black/35 px-3 py-2.5 text-xs text-rose-100">
              前の人狼（{findPlayerName(state.players, wolfProposal.byPlayerId)}）の提案：
              <strong>{findPlayerName(state.players, wolfProposal.targetId)}</strong> を襲撃 /
              作戦「{WOLF_SIGNAL_LABELS[wolfProposal.signal]}」
            </div>
          )}

          {mode === "night_action" &&
            (actor.role === "villager" ||
              actor.role === "madman" ||
              actor.role === "fox" ||
              actor.role === "medium") && (
              <p className="mb-3 text-xs leading-relaxed text-stone-400">
                他のプレイヤーから手番の長さで役職を推測されないよう、全員が同じように1名を選んで確定します。
              </p>
            )}

          <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {legalTargets.map((candidate) => {
              const selected = selectedTargetId === candidate.id;
              return (
                <button
                  key={candidate.id}
                  type="button"
                  onClick={() => setSelectedTargetId(candidate.id)}
                  className={`flex min-h-[58px] flex-col items-center justify-center rounded-2xl border px-3 py-2 text-center transition active:scale-[0.98] ${
                    selected
                      ? "border-amber-300 bg-amber-300/20 text-amber-50 shadow-inner"
                      : "border-white/12 bg-white/[0.03] text-stone-200 hover:bg-white/[0.07]"
                  }`}
                >
                  <span className="text-[11px] tabular-nums text-stone-400">
                    席順 {candidate.seat}
                  </span>
                  <span className="text-base font-semibold">{candidate.name}</span>
                </button>
              );
            })}
          </div>

          {actor.role === "werewolf" && mode === "night_action" && (
            <div className="mb-4">
              <p className="mb-2 text-xs font-medium text-stone-300">
                仲間への作戦シグナル（任意）
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {WOLF_SIGNALS.map((sig) => (
                  <button
                    key={sig}
                    type="button"
                    onClick={() => setWolfSignal(sig)}
                    className={`min-h-[42px] rounded-xl border px-2.5 text-xs transition ${
                      wolfSignal === sig
                        ? "border-rose-300/55 bg-rose-500/20 text-rose-100"
                        : "border-white/10 bg-white/[0.03] text-stone-300"
                    }`}
                  >
                    {WOLF_SIGNAL_LABELS[sig]}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={selectedTargetId === null}
            onClick={() => {
              if (requiresRoleRevealChoice && selectedTargetId !== null) {
                onSubmitRoleReveal({ type: "divine", targetId: selectedTargetId });
              } else {
                handleConfirmNight();
              }
            }}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-300 text-base font-bold tracking-wide text-stone-950 shadow-lg transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-35"
          >
            {requiresRoleRevealChoice ? "この相手を占って結果を見る" : nightActionLabel}
          </button>
        </section>
      )}
    </main>
  );
}
