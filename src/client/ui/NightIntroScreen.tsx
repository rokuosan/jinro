import { ArrowRight, MoonStar } from "lucide-react";
import { getAliveCounts } from "../../shared/game/index.ts";
import type { GameState } from "../../shared/game/index.ts";

interface NightIntroScreenProps {
  readonly state: GameState;
  readonly onStartNight: () => void;
}

export function NightIntroScreen({ state, onStartNight }: NightIntroScreenProps) {
  if (state.phase.kind !== "night_intro") {
    return null;
  }
  const counts = getAliveCounts(state.players);

  return (
    <main className="public-night-bg flex min-h-[calc(100dvh-60px)] flex-col items-center justify-center px-6 py-10 text-center">
      <div className="animate-card-rise w-full max-w-xl rounded-3xl border border-indigo-300/20 bg-[#0d111e]/90 p-7 shadow-2xl backdrop-blur-md sm:p-10">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-300/30 bg-indigo-400/15 text-indigo-200">
          <MoonStar className="h-9 w-9" />
        </div>

        <p className="text-xs font-medium tracking-[0.28em] text-indigo-200/80">
          {state.phase.day}日目の夜が訪れます
        </p>

        <h1 className="mt-2 font-[var(--font-display)] text-3xl font-bold tracking-wider text-stone-50 sm:text-4xl">
          静寂のターン
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-stone-300">
          生存している <strong className="tabular-nums text-stone-100">{counts.alive}名</strong>{" "}
          へ席順どおりに iPad を回します。
          <br />
          市民・狂人・妖狐も「疑念メモ」を選ぶため、誰が能力者かは悟られません。
        </p>

        <button
          type="button"
          onClick={onStartNight}
          className="mt-8 flex h-15 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-indigo-300 via-amber-100 to-indigo-300 text-base font-bold tracking-wider text-stone-950 shadow-lg active:scale-[0.99]"
        >
          夜のターンを開始する
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </main>
  );
}
