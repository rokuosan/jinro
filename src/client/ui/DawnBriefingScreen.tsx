import { ArrowRight, Sun, Sunrise } from "lucide-react";
import { getAliveCounts } from "../../shared/game/index.ts";
import type { GameState } from "../../shared/game/index.ts";

interface DawnBriefingScreenProps {
  readonly state: GameState;
  readonly onAdvance: () => void;
}

export function DawnBriefingScreen({ state, onAdvance }: DawnBriefingScreenProps) {
  if (state.phase.kind !== "dawn_briefing") {
    return null;
  }

  const { day, isFirstMorning, victims, pendingWinner } = state.phase;
  const counts = getAliveCounts(state.players);

  return (
    <main className="public-dawn-bg flex min-h-[calc(100dvh-60px)] flex-col items-center justify-center px-6 py-10 text-center">
      <div className="animate-card-rise w-full max-w-xl rounded-3xl border border-amber-200/20 bg-[#111520]/85 p-7 shadow-2xl backdrop-blur-md sm:p-10">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-300/15 text-amber-200">
          {isFirstMorning ? <Sunrise className="h-9 w-9" /> : <Sun className="h-9 w-9" />}
        </div>

        <p className="text-xs font-medium tracking-[0.28em] text-amber-200/80">
          {day}日目の朝が来ました
        </p>

        <h1 className="mt-2 font-[var(--font-display)] text-3xl font-bold tracking-wider text-stone-50 sm:text-4xl">
          {isFirstMorning
            ? victims.length === 0
              ? "全員の役職配布が完了しました"
              : "波乱の幕開けです"
            : victims.length === 0
              ? "昨夜の犠牲者はいませんでした"
              : "昨夜、村に犠牲者が出ました"}
        </h1>

        <p className="mt-2 text-sm text-stone-300">
          iPad をテーブルの中央に置いて、全員で画面を確認してください。
        </p>

        <div className="my-7 rounded-2xl border border-white/10 bg-black/30 p-5">
          {victims.length === 0 ? (
            <p className="text-lg font-medium text-emerald-200">
              {isFirstMorning
                ? `生存者 ${counts.alive} 名で議論を開始します`
                : "平和な朝を迎えました（護衛成功または妖狐の可能性）"}
            </p>
          ) : (
            <div className="space-y-2.5">
              {victims.map((victim) => {
                const player = state.players.find((p) => p.id === victim.playerId);
                return (
                  <div
                    key={victim.playerId}
                    className="flex items-center justify-center gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3"
                  >
                    <span className="text-xl font-bold text-rose-100">
                      {player?.name ?? "不明"}
                    </span>
                    <span className="text-xs tracking-wider text-rose-200/90">
                      さんが無残な姿で発見されました
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <p className="mt-4 text-xs tabular-nums text-stone-400">
            現在の生存者：{counts.alive} / {counts.total} 名
          </p>
        </div>

        <button
          type="button"
          onClick={onAdvance}
          className="flex h-15 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 text-base font-bold tracking-wider text-stone-950 shadow-lg active:scale-[0.99]"
        >
          {pendingWinner !== null ? "決着結果を見る" : `${day}日目の昼議論を始める`}
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </main>
  );
}
