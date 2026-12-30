import { useEffect, useState } from "react";
import { Pause, Play, Plus, Minus, Vote } from "lucide-react";
import {
  ROLE_DEFINITIONS,
  getAliveCounts,
  getRoleSummaryEntries,
} from "../../shared/game/index.ts";
import type {
  GameState,
  Player,
  PublicClaimRole,
  PublicMark,
  PublicNote,
} from "../../shared/game/index.ts";
import { soundscape } from "../audio/soundscape.ts";

interface DayDiscussionScreenProps {
  readonly state: GameState;
  readonly onUpdateNote: (playerId: string, note: PublicNote) => void;
  readonly onStartVoting: () => void;
}

const CLAIM_LABELS: Record<PublicClaimRole, string> = {
  none: "未CO",
  seer: "占いCO",
  medium: "霊媒CO",
  knight: "騎士CO",
  villager: "市民CO",
};

const MARK_LABELS: Record<PublicMark, string> = {
  neutral: "グレー",
  white: "白◯",
  black: "黒●",
  suspect: "注目",
};

const CLAIM_ORDER: ReadonlyArray<PublicClaimRole> = [
  "none",
  "seer",
  "medium",
  "knight",
  "villager",
];
const MARK_ORDER: ReadonlyArray<PublicMark> = ["neutral", "white", "black", "suspect"];

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatDeathBadge(player: Player): string | null {
  if (player.status.state !== "dead") {
    return null;
  }
  const label = player.status.reason === "execution" ? "追放" : "犠牲";
  return `${player.status.day}日目 ${label}`;
}

export function DayDiscussionScreen({
  state,
  onUpdateNote,
  onStartVoting,
}: DayDiscussionScreenProps) {
  const initialSeconds =
    state.phase.kind === "day_discussion"
      ? state.phase.durationSeconds
      : state.rules.discussionSeconds;
  const day = state.phase.kind === "day_discussion" ? state.phase.day : state.day;

  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const [running, setRunning] = useState(true);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);

  useEffect(() => {
    if (!running) {
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          soundscape.play("warn");
          setRunning(false);
          return 0;
        }
        const next = prev - 1;
        if (next === 60 || next === 30) {
          soundscape.play("warn");
        } else if (next <= 10) {
          soundscape.play("tick");
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const roleEntries = getRoleSummaryEntries(state.roleCounts);
  const counts = getAliveCounts(state.players);
  const editingPlayer =
    editingPlayerId === null
      ? null
      : (state.players.find((player) => player.id === editingPlayerId) ?? null);

  const urgent = secondsLeft <= 30 && secondsLeft > 0;
  const expired = secondsLeft === 0;

  return (
    <main className="public-moon-bg mx-auto min-h-[calc(100dvh-60px)] w-full max-w-6xl px-4 pb-8 pt-5 sm:px-6">
      {/* Top Timer & Role Summary */}
      <section className="mb-5 grid gap-4 rounded-3xl border border-white/12 bg-[#101521]/85 p-5 backdrop-blur-md lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <p className="text-xs font-medium tracking-[0.25em] text-amber-200/80">
            {day}日目 · 昼の議論
          </p>
          <div className="mt-1 flex items-baseline gap-3">
            <span
              className={`font-[var(--font-display)] text-5xl font-bold tabular-nums tracking-wider sm:text-6xl ${
                expired
                  ? "text-rose-300 animate-gentle-pulse"
                  : urgent
                    ? "text-amber-300"
                    : "text-stone-50"
              }`}
            >
              {formatClock(secondsLeft)}
            </span>
            <span className="text-xs tabular-nums text-stone-400">
              生存 {counts.alive}/{counts.total}
            </span>
          </div>
          <p className="mt-1 text-xs text-stone-400">
            {expired
              ? "議論終了の時間です！投票フェーズへ進んでください。"
              : "iPad を中央に置き、話しながら盤面メモをタップして記録できます。"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:col-span-4">
          <button
            type="button"
            onClick={() => {
              if (secondsLeft === 0) {
                setSecondsLeft(60);
                setRunning(true);
              } else {
                setRunning((prev) => !prev);
              }
            }}
            className="flex h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/8 px-4 text-sm font-semibold text-stone-100 hover:bg-white/12"
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? "一時停止" : "再開"}
          </button>
          <button
            type="button"
            onClick={() => setSecondsLeft((prev) => Math.max(0, prev - 30))}
            className="flex h-12 items-center gap-1 rounded-xl border border-white/12 bg-white/5 px-3 text-xs font-medium text-stone-200"
          >
            <Minus className="h-3.5 w-3.5" />
            30秒
          </button>
          <button
            type="button"
            onClick={() => setSecondsLeft((prev) => Math.min(1800, prev + 60))}
            className="flex h-12 items-center gap-1 rounded-xl border border-white/12 bg-white/5 px-3 text-xs font-medium text-stone-200"
          >
            <Plus className="h-3.5 w-3.5" />
            1分
          </button>
        </div>

        <div className="lg:col-span-3">
          <button
            type="button"
            onClick={onStartVoting}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 text-base font-bold tracking-wider text-stone-950 shadow-lg active:scale-[0.99]"
          >
            <Vote className="h-5 w-5" />
            投票フェーズへ
          </button>
        </div>
      </section>

      {/* Public Role Breakdown Bar */}
      <section className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs text-stone-400">この村の編成:</span>
        {roleEntries.map(({ role, count }) => (
          <span
            key={role}
            className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs font-medium tabular-nums text-stone-200"
          >
            {ROLE_DEFINITIONS[role].name} ×{count}
          </span>
        ))}
      </section>

      {/* Public Seat Board */}
      <section className="rounded-3xl border border-white/10 bg-[#101521]/80 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-wider text-stone-200">
            公開CO・盤面メモボード
          </h2>
          <p className="text-xs text-stone-400">
            席カードをタップして、発言上のCOや白黒メモを全員で共有できます
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {state.players.map((player) => {
            const deadBadge = formatDeathBadge(player);
            const isDead = deadBadge !== null;
            const { claim, mark } = player.publicNote;

            const markStyle =
              mark === "white"
                ? "border-emerald-400/45 bg-emerald-500/12 text-emerald-100"
                : mark === "black"
                  ? "border-rose-400/50 bg-rose-500/15 text-rose-100"
                  : mark === "suspect"
                    ? "border-amber-300/45 bg-amber-400/12 text-amber-100"
                    : "border-white/10 bg-[#0b0f18] text-stone-100";

            return (
              <button
                key={player.id}
                type="button"
                onClick={() => setEditingPlayerId(player.id)}
                className={`flex min-h-[104px] flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.985] ${
                  isDead ? "border-white/8 bg-black/35 opacity-60" : markStyle
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-stone-200">
                    席 {player.seat}
                  </span>
                  {deadBadge !== null ? (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-stone-300">
                      {deadBadge}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium opacity-85">{MARK_LABELS[mark]}</span>
                  )}
                </div>

                <div>
                  <p className="truncate text-lg font-bold tracking-wide">{player.name}</p>
                  <div className="mt-1 flex items-center gap-1.5">
                    {claim !== "none" ? (
                      <span className="rounded-md bg-amber-300/20 px-2 py-0.5 text-[11px] font-semibold text-amber-100">
                        {CLAIM_LABELS[claim]}
                      </span>
                    ) : (
                      <span className="text-[11px] text-stone-400">タップしてメモ</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Public Note Editor Modal */}
      {editingPlayer !== null && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingPlayerId(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121723] p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className="mb-1 text-lg font-bold text-stone-50">
              席{editingPlayer.seat}：{editingPlayer.name} の公開メモ
            </h3>
            <p className="mb-4 text-xs text-stone-400">
              ※ あくまで議論中に全員で使うメモです。本当の役職は反映されません。
            </p>

            <p className="mb-2 text-xs font-medium text-stone-300">自己申告（CO）</p>
            <div className="mb-4 grid grid-cols-3 gap-2">
              {CLAIM_ORDER.map((claim) => (
                <button
                  key={claim}
                  type="button"
                  onClick={() =>
                    onUpdateNote(editingPlayer.id, {
                      ...editingPlayer.publicNote,
                      claim,
                    })
                  }
                  className={`h-11 rounded-xl border text-xs font-semibold ${
                    editingPlayer.publicNote.claim === claim
                      ? "border-amber-300 bg-amber-300/20 text-amber-100"
                      : "border-white/10 bg-white/5 text-stone-300"
                  }`}
                >
                  {CLAIM_LABELS[claim]}
                </button>
              ))}
            </div>

            <p className="mb-2 text-xs font-medium text-stone-300">盤面マーク</p>
            <div className="mb-5 grid grid-cols-4 gap-2">
              {MARK_ORDER.map((mark) => (
                <button
                  key={mark}
                  type="button"
                  onClick={() =>
                    onUpdateNote(editingPlayer.id, {
                      ...editingPlayer.publicNote,
                      mark,
                    })
                  }
                  className={`h-11 rounded-xl border text-xs font-semibold ${
                    editingPlayer.publicNote.mark === mark
                      ? "border-amber-300 bg-amber-300/20 text-amber-100"
                      : "border-white/10 bg-white/5 text-stone-300"
                  }`}
                >
                  {MARK_LABELS[mark]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setEditingPlayerId(null)}
              className="h-12 w-full rounded-2xl bg-amber-300 text-sm font-bold text-stone-950"
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
