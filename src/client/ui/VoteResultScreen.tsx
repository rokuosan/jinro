import { useEffect, useState } from "react";
import { ArrowRight, Gavel, Play, Scale, ShieldAlert } from "lucide-react";
import type { GameState } from "../../shared/game/index.ts";
import { soundscape } from "../audio/soundscape.ts";

interface VoteResultScreenProps {
  readonly state: GameState;
  readonly onAdvance: () => void;
}

export function VoteResultScreen({ state, onAdvance }: VoteResultScreenProps) {
  const defaultSpeechSeconds =
    state.phase.kind === "vote_result" && state.phase.outcome.kind === "runoff" ? 30 : 20;
  const [speechSeconds, setSpeechSeconds] = useState(defaultSpeechSeconds);
  const [timerActive, setTimerActive] = useState(false);

  useEffect(() => {
    if (!timerActive) {
      return;
    }
    const timer = window.setInterval(() => {
      setSpeechSeconds((prev) => {
        if (prev <= 1) {
          soundscape.play("warn");
          setTimerActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timerActive]);

  if (state.phase.kind !== "vote_result") {
    return null;
  }

  const { day, tally, ballots, outcome, pendingWinner } = state.phase;
  const nameOf = (id: string): string =>
    state.players.find((player) => player.id === id)?.name ?? "不明";

  return (
    <main className="public-moon-bg flex min-h-[calc(100dvh-60px)] flex-col items-center justify-center px-4 py-8">
      <section className="animate-card-rise w-full max-w-2xl rounded-3xl border border-white/12 bg-[#101521]/90 p-6 text-center shadow-2xl sm:p-8">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-300/15 text-amber-200">
          {outcome.kind === "executed" ? (
            <Gavel className="h-7 w-7" />
          ) : outcome.kind === "runoff" ? (
            <Scale className="h-7 w-7" />
          ) : (
            <ShieldAlert className="h-7 w-7" />
          )}
        </div>

        <p className="text-xs font-medium tracking-[0.25em] text-amber-200/80">
          {day}日目 · 投票結果
        </p>

        {outcome.kind === "executed" && (
          <>
            <h1 className="mt-2 font-[var(--font-display)] text-3xl font-bold text-stone-50 sm:text-4xl">
              {nameOf(outcome.targetId)} さんが追放されます
            </h1>
            {outcome.byRandomTiebreak && (
              <p className="mt-2 text-xs text-amber-200">
                ※ 決選投票で同票だったため、ランダム抽選により決定しました。
              </p>
            )}
          </>
        )}

        {outcome.kind === "runoff" && (
          <>
            <h1 className="mt-2 font-[var(--font-display)] text-3xl font-bold text-stone-50">
              同票のため決選投票へ
            </h1>
            <p className="mt-2 text-sm text-stone-300">
              候補者：
              <strong className="text-amber-200">
                {outcome.candidateIds.map(nameOf).join(" / ")}
              </strong>
            </p>
          </>
        )}

        {outcome.kind === "no_execution" && (
          <h1 className="mt-2 font-[var(--font-display)] text-3xl font-bold text-stone-50">
            本日は追放者なしとなりました
          </h1>
        )}

        {/* Tally Breakdown */}
        {tally.length > 0 && (
          <div className="my-5 rounded-2xl border border-white/10 bg-black/30 p-4 text-left">
            <p className="mb-2.5 text-xs font-semibold tracking-wider text-stone-400">得票集計</p>
            <div className="space-y-2">
              {tally.map((entry) => (
                <div
                  key={entry.candidateId}
                  className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2 text-sm"
                >
                  <span className="font-semibold text-stone-100">{nameOf(entry.candidateId)}</span>
                  <span className="font-bold tabular-nums text-amber-200">{entry.count} 票</span>
                </div>
              ))}
            </div>

            {state.rules.voteBallotVisibility === "open" && ballots.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
                {ballots.map((ballot) => (
                  <span
                    key={`${ballot.voterId}-${ballot.targetId}`}
                    className="rounded-lg bg-white/[0.05] px-2.5 py-1 text-[11px] text-stone-300"
                  >
                    {nameOf(ballot.voterId)} → {nameOf(ballot.targetId)}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Built-in Last Words / Runoff Defense Timer */}
        {(outcome.kind === "executed" || outcome.kind === "runoff") && pendingWinner === null && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <div className="text-left">
              <p className="text-xs font-semibold text-stone-200">
                {outcome.kind === "runoff" ? "弁明タイマー（30秒）" : "遺言タイマー（20秒）"}
              </p>
              <p className="text-[11px] text-stone-400">
                {outcome.kind === "runoff"
                  ? "候補者に最後の弁明タイムを取れます"
                  : "追放された方に一言だけ遺言をもらえます"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (speechSeconds === 0) {
                  setSpeechSeconds(defaultSpeechSeconds);
                }
                setTimerActive((prev) => !prev);
              }}
              className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-amber-300/35 bg-amber-300/15 px-3.5 text-sm font-bold tabular-nums text-amber-100"
            >
              <Play className="h-3.5 w-3.5" />
              {speechSeconds}秒
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onAdvance}
          className="flex h-15 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 text-base font-bold tracking-wider text-stone-950 shadow-lg active:scale-[0.99]"
        >
          {outcome.kind === "runoff"
            ? "決選投票を開始する"
            : pendingWinner !== null
              ? "決着結果を見る"
              : `${day}日目の夜へ進む`}
          <ArrowRight className="h-5 w-5" />
        </button>
      </section>
    </main>
  );
}
