import { useEffect, useState } from "react";
import { CheckCircle2, Lock, Repeat, Scale, Vote } from "lucide-react";
import { getActivePassPlayer, getLegalVoteTargets } from "../../shared/game/index.ts";
import type { GameState, TabletopVoteResolution, VotingMode } from "../../shared/game/index.ts";
import { soundscape } from "../audio/soundscape.ts";
import { HandoffGateScreen } from "./HandoffGateScreen.tsx";

interface VotingScreenProps {
  readonly state: GameState;
  readonly onUnlock: () => void;
  readonly onCastSecretVote: (targetId: string) => void;
  readonly onCompleteHandoff: () => void;
  readonly onResolveTabletopVote: (resolution: TabletopVoteResolution) => void;
  readonly onSwitchVotingMode: (mode: VotingMode) => void;
}

export function VotingScreen({
  state,
  onUnlock,
  onCastSecretVote,
  onCompleteHandoff,
  onResolveTabletopVote,
  onSwitchVotingMode,
}: VotingScreenProps) {
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [tiedIds, setTiedIds] = useState<Array<string>>([]);
  const [countdownLabel, setCountdownLabel] = useState<string | null>(null);

  useEffect(() => {
    if (countdownLabel === null) {
      return;
    }
    if (countdownLabel === "せーの！") {
      const end = window.setTimeout(() => setCountdownLabel(null), 1600);
      return () => window.clearTimeout(end);
    }
    const nextMap: Record<string, string> = {
      "3": "2",
      "2": "1",
      "1": "せーの！",
    };
    const timer = window.setTimeout(() => {
      const next = nextMap[countdownLabel];
      if (next !== undefined) {
        soundscape.play(next === "せーの！" ? "verdict" : "countdown");
        setCountdownLabel(next);
      }
    }, 750);
    return () => window.clearTimeout(timer);
  }, [countdownLabel]);

  if (state.phase.kind !== "day_voting") {
    return null;
  }

  const { day, round, candidates, voterQueue, cursor, unlocked, ballots, lastVoterTargetId } =
    state.phase;

  if (state.rules.votingMode === "secret_pass") {
    const voter = getActivePassPlayer(state);
    if (voter === null) {
      return null;
    }
    if (!unlocked) {
      return (
        <HandoffGateScreen
          player={voter}
          currentStep={cursor + 1}
          totalSteps={voterQueue.length}
          phaseTitle={round === 2 ? `${day}日目 決選投票` : `${day}日目 秘密投票`}
          instruction={`iPad を「${voter.name}」さんに渡してください。他の人に見られない角度で投票先を選んでください。`}
          holdEnabled={state.rules.holdToUnlock}
          onUnlock={onUnlock}
        />
      );
    }

    const legalTargets = getLegalVoteTargets(state, voter.id);
    const voted = lastVoterTargetId !== null;
    const isLastVoter = cursor === voterQueue.length - 1;
    const votedPlayer =
      lastVoterTargetId === null
        ? null
        : (state.players.find((p) => p.id === lastVoterTargetId) ?? null);

    return (
      <main className="mx-auto flex min-h-[calc(100dvh-60px)] w-full max-w-2xl flex-col justify-center bg-[#080a0f] px-4 py-6">
        <div className="mb-4 text-center">
          <p className="text-xs tracking-widest text-amber-200/80">
            {round === 2 ? `${day}日目 決選投票` : `${day}日目 秘密投票`} · {cursor + 1} /{" "}
            {voterQueue.length}
          </p>
          <h1 className="mt-1 font-[var(--font-display)] text-3xl font-bold text-stone-50">
            {voter.name} さんの投票
          </h1>
          <p className="mt-1 text-xs text-stone-400">追放したい相手を1名選んでください</p>
        </div>

        {voted ? (
          <section className="animate-card-rise rounded-3xl border border-emerald-400/30 bg-[#101622] p-6 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-300" />
            <p className="text-lg font-semibold text-stone-100">
              「{votedPlayer?.name ?? "不明"}」さんへの投票を記録しました
            </p>
            <p className="mt-1 text-xs text-stone-400">
              {isLastVoter
                ? "あなたが最後の投票者です。画面をロックしてから iPad をテーブル中央へ戻してください（まだ開票されません）。"
                : "次の人へ渡す前に画面をロックしてください。"}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedTargetId(null);
                onCompleteHandoff();
              }}
              className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-300 text-base font-bold text-stone-950"
            >
              <Lock className="h-5 w-5" />
              {isLastVoter ? "画面をロックして完了（中央へ戻す）" : "画面をロックして次の人へ"}
            </button>
          </section>
        ) : (
          <section className="rounded-3xl border border-white/12 bg-[#101521] p-5">
            <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {legalTargets.map((candidate) => {
                const selected = selectedTargetId === candidate.id;
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    onClick={() => setSelectedTargetId(candidate.id)}
                    className={`flex min-h-[62px] flex-col items-center justify-center rounded-2xl border px-3 py-2 transition active:scale-[0.98] ${
                      selected
                        ? "border-amber-300 bg-amber-300/20 text-amber-50"
                        : "border-white/12 bg-white/[0.03] text-stone-200 hover:bg-white/[0.08]"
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
            <button
              type="button"
              disabled={selectedTargetId === null}
              onClick={() => {
                if (selectedTargetId !== null) {
                  onCastSecretVote(selectedTargetId);
                }
              }}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-300 text-base font-bold text-stone-950 disabled:opacity-35"
            >
              <Vote className="h-5 w-5" />
              この相手に投票を確定する
            </button>

            {ballots.length === 0 && (
              <button
                type="button"
                onClick={() => onSwitchVotingMode("tabletop_tally")}
                className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 text-xs text-stone-400 hover:text-stone-200"
              >
                <Repeat className="h-3.5 w-3.5" />
                このラウンドを「せーの指差し＋集計」に切り替える
              </button>
            )}
          </section>
        )}
      </main>
    );
  }

  // Tabletop pointing tally mode
  const candidatePlayers = candidates
    .map((id) => state.players.find((player) => player.id === id))
    .filter((player): player is NonNullable<typeof player> => player !== undefined);

  const toggleTieCandidate = (id: string): void => {
    setTiedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  return (
    <main className="public-moon-bg mx-auto flex min-h-[calc(100dvh-60px)] w-full max-w-3xl flex-col justify-center px-4 py-8">
      <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-6 shadow-2xl">
        <div className="mb-5 text-center">
          <p className="text-xs tracking-[0.25em] text-amber-200/80">
            {round === 2 ? `${day}日目 決選投票（指差し集計）` : `${day}日目 投票（指差し集計）`}
          </p>
          <h1 className="mt-1 font-[var(--font-display)] text-3xl font-bold text-stone-50">
            追放する人物を決定
          </h1>
          <p className="mt-1.5 text-xs text-stone-300">
            「せーの！」で一斉に指差しし、最多得票者をタップして記録してください。
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            soundscape.play("countdown");
            setCountdownLabel("3");
          }}
          className="mb-6 flex h-14 w-full items-center justify-center rounded-2xl border border-amber-300/45 bg-amber-300/15 text-lg font-bold tracking-widest text-amber-100 transition hover:bg-amber-300/25 active:scale-[0.99]"
        >
          {countdownLabel !== null ? (
            <span className="text-2xl text-amber-200">{countdownLabel}</span>
          ) : (
            "3・2・1・せーの！カウント"
          )}
        </button>

        <p className="mb-2 text-xs font-medium text-stone-300">最多得票で追放する相手</p>
        <div className="mb-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {candidatePlayers.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              onClick={() => onResolveTabletopVote({ mode: "execute", targetId: candidate.id })}
              className="flex min-h-[68px] flex-col items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] px-3 py-2 text-stone-100 transition hover:border-rose-300/55 hover:bg-rose-500/15 active:scale-[0.98]"
            >
              <span className="text-[11px] tabular-nums text-stone-400">席順 {candidate.seat}</span>
              <span className="text-lg font-bold">{candidate.name}</span>
              <span className="text-[10px] text-rose-200/80">タップで追放</span>
            </button>
          ))}
        </div>

        {round === 1 ? (
          <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-amber-200">
              <Scale className="h-4 w-4" />
              同票になった場合（決選投票へ進む候補を選択）
            </div>
            <div className="mb-3 flex flex-wrap gap-2">
              {candidatePlayers.map((candidate) => {
                const picked = tiedIds.includes(candidate.id);
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    onClick={() => toggleTieCandidate(candidate.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      picked
                        ? "border-amber-300 bg-amber-300/20 text-amber-100"
                        : "border-white/10 bg-white/5 text-stone-300"
                    }`}
                  >
                    {candidate.name}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={tiedIds.length < 2}
              onClick={() => onResolveTabletopVote({ mode: "runoff", tiedCandidateIds: tiedIds })}
              className="h-11 w-full rounded-xl border border-amber-300/40 bg-amber-300/15 text-xs font-bold text-amber-100 disabled:opacity-35"
            >
              選んだ {tiedIds.length} 名で決選投票を行う
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onResolveTabletopVote({ mode: "tie" })}
            className="h-12 w-full rounded-2xl border border-white/15 bg-white/5 text-sm font-semibold text-stone-200 hover:bg-white/10"
          >
            決選投票も同票（
            {state.rules.tieRule === "runoff_then_random" ? "ランダム追放" : "処刑なし"}）
          </button>
        )}

        <button
          type="button"
          onClick={() => onSwitchVotingMode("secret_pass")}
          className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 text-xs text-stone-400 hover:text-stone-200"
        >
          <Repeat className="h-3.5 w-3.5" />
          このラウンドを「iPad 秘密パス投票」に切り替える
        </button>
      </section>
    </main>
  );
}
