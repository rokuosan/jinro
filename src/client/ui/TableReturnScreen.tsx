import { CheckCircle2, Gavel, Sunrise } from "lucide-react";
import type { GameState } from "../../shared/game/index.ts";
import { HoldToConfirmButton } from "./HoldToConfirmButton.tsx";

interface TableReturnScreenProps {
  readonly state: GameState;
  readonly onReveal: () => void;
}

export function TableReturnScreen({ state, onReveal }: TableReturnScreenProps) {
  if (state.phase.kind !== "awaiting_reveal") {
    return null;
  }

  const { pending } = state.phase;
  const isVote = pending.type === "vote";

  const phaseBadge =
    pending.type === "first_morning"
      ? "全員の役職確認が完了"
      : pending.type === "vote"
        ? `${pending.day}日目・全員の投票が完了`
        : `${pending.day}日目・全員の夜の行動が完了`;

  const description =
    pending.type === "first_morning"
      ? "全員が画面を見られるようにテーブル中央へ置いてから、1日目の朝を始めてください。"
      : pending.type === "vote"
        ? "まだ開票結果は表示されていません。全員が揃ってから開票してください。"
        : "まだ昨夜の結果は表示されていません。全員が画面を見られる位置に置いてから夜を明かしてください。";

  const buttonLabel =
    pending.type === "first_morning"
      ? "1日目の朝を迎える"
      : pending.type === "vote"
        ? "開票する（結果を発表）"
        : "夜を明かす（結果を発表）";

  const buttonSublabel =
    pending.type === "first_morning"
      ? "全員の準備ができたら長押しして開始"
      : pending.type === "vote"
        ? "全員の準備ができたら長押しして開票"
        : "全員の準備ができたら長押しして発表";

  return (
    <main className="flex min-h-[calc(100dvh-60px)] flex-col items-center justify-center bg-[#080a0f] px-6 py-8">
      <div className="animate-card-rise flex w-full max-w-lg flex-col items-center text-center">
        <div className="mb-6 flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-medium tracking-wider text-emerald-200">
          <CheckCircle2 className="h-4 w-4" />
          <span>{phaseBadge}</span>
        </div>

        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-300/10 text-amber-200">
          {isVote ? <Gavel className="h-8 w-8" /> : <Sunrise className="h-8 w-8" />}
        </div>

        <h1 className="mb-3 font-[var(--font-display)] text-3xl font-bold tracking-wider text-stone-50 sm:text-4xl">
          iPad をテーブルの
          <br />
          中央に戻してください
        </h1>

        <p className="mb-10 max-w-md text-sm leading-relaxed text-stone-300">{description}</p>

        <HoldToConfirmButton
          label={buttonLabel}
          sublabel={buttonSublabel}
          holdEnabled={state.rules.holdToUnlock}
          holdDurationMs={550}
          onConfirm={onReveal}
        />

        <p className="mt-6 text-xs text-stone-500">
          ※ この画面ではまだ勝敗・犠牲者・得票結果は表示されません。
        </p>
      </div>
    </main>
  );
}
