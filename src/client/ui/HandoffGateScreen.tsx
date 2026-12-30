import { Hand, ShieldCheck } from "lucide-react";
import type { Player } from "../../shared/game/index.ts";
import { HoldToConfirmButton } from "./HoldToConfirmButton.tsx";

interface HandoffGateScreenProps {
  readonly player: Player;
  readonly currentStep: number;
  readonly totalSteps: number;
  readonly phaseTitle: string;
  readonly instruction: string;
  readonly holdEnabled: boolean;
  readonly onUnlock: () => void;
}

export function HandoffGateScreen({
  player,
  currentStep,
  totalSteps,
  phaseTitle,
  instruction,
  holdEnabled,
  onUnlock,
}: HandoffGateScreenProps) {
  const progressPct = Math.round(((currentStep - 1) / Math.max(1, totalSteps)) * 100);

  return (
    <main className="flex min-h-[calc(100dvh-60px)] flex-col items-center justify-center bg-[#080a0f] px-6 py-8">
      <div className="animate-card-rise flex w-full max-w-lg flex-col items-center text-center">
        <div className="mb-6 flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-1.5 text-xs tracking-widest text-stone-300">
          <ShieldCheck className="h-4 w-4 text-amber-200" />
          <span>{phaseTitle}</span>
          <span className="text-stone-500">·</span>
          <span className="tabular-nums text-amber-200">
            {currentStep} / {totalSteps}
          </span>
        </div>

        <div className="mb-8 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-amber-300/80 transition-[width] duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-300/10 text-amber-200">
          <Hand className="h-8 w-8" />
        </div>

        <p className="mb-2 text-sm tracking-widest text-stone-400">
          席順 <span className="tabular-nums font-semibold text-stone-200">{player.seat}</span> 番
        </p>

        <h1 className="mb-3 font-[var(--font-display)] text-4xl font-bold tracking-wider text-stone-50 sm:text-5xl">
          {player.name} <span className="text-2xl font-normal text-stone-300">さん</span>
        </h1>

        <p className="mb-10 max-w-md text-sm leading-relaxed text-stone-300">{instruction}</p>

        <HoldToConfirmButton
          label={`私は「${player.name}」です`}
          sublabel="長押しして秘密画面を開く（周囲から見えないように）"
          holdEnabled={holdEnabled}
          onConfirm={onUnlock}
        />

        <p className="mt-6 text-xs text-stone-500">
          ※ この画面の色や音は全プレイヤー共通のため、役職は外部に漏れません。
        </p>
      </div>
    </main>
  );
}
