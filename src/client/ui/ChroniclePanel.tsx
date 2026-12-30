import { Sparkles, Trophy } from "lucide-react";
import { FACTION_LABELS, ROLE_DEFINITIONS } from "../../shared/game/index.ts";
import type { ChroniclePlayer, MatchChronicle, TruthLogEntry } from "../../shared/game/index.ts";
import { RoleEmblem } from "./RoleEmblem.tsx";

interface ChroniclePanelProps {
  readonly chronicle: MatchChronicle;
}

function findName(players: ReadonlyArray<ChroniclePlayer>, id: string): string {
  return players.find((player) => player.id === id)?.name ?? "不明";
}

function describeLogEntry(entry: TruthLogEntry, players: ReadonlyArray<ChroniclePlayer>): string {
  switch (entry.kind) {
    case "oracle":
      return `初夜・天啓：占い師 ${findName(players, entry.seerId)} に ${findName(players, entry.targetId)} は「白」と通知`;
    case "divination": {
      const label = entry.result === "werewolf" ? "黒（人狼）" : "白（人間）";
      const curse = entry.cursedFox ? " ／ 妖狐呪殺！" : "";
      return `${entry.day === 0 ? "初夜" : `${entry.day}日目夜`}・占い：${findName(players, entry.seerId)} が ${findName(players, entry.targetId)} を占い「${label}」${curse}`;
    }
    case "guard":
      return `${entry.day}日目夜・護衛：騎士 ${findName(players, entry.knightId)} が ${findName(players, entry.targetId)} を護衛${entry.blockedAttack ? "（GJ 護衛成功！）" : ""}`;
    case "attack": {
      const resultText =
        entry.outcome === "guarded"
          ? "騎士の護衛により不発"
          : entry.outcome === "fox_immune"
            ? "妖狐のため襲撃不発"
            : "襲撃成功";
      return `${entry.day}日目夜・襲撃：${findName(players, entry.targetId)} を襲撃（${resultText}）`;
    }
    case "execution":
      return `${entry.day}日目昼・追放：${findName(players, entry.targetId)} を追放${entry.byRandomTiebreak ? "（決選同票ランダム）" : ""}`;
    case "no_execution":
      return `${entry.day}日目昼・追放：決選投票同票のため追放なし`;
    case "dawn":
      return entry.victimIds.length === 0
        ? `${entry.day}日目の朝：犠牲者なし`
        : `${entry.day}日目の朝：犠牲者 ${entry.victimIds.map((id) => findName(players, id)).join("、")}`;
    case "victory":
      return `${entry.day}日目・決着：${FACTION_LABELS[entry.winner]} 勝利`;
  }
}

export function ChroniclePanel({ chronicle }: ChroniclePanelProps) {
  const accent =
    chronicle.winner.winner === "village"
      ? "border-emerald-300/35 bg-emerald-400/10 text-emerald-100"
      : chronicle.winner.winner === "werewolf"
        ? "border-rose-300/35 bg-rose-500/12 text-rose-100"
        : "border-purple-300/35 bg-purple-400/12 text-purple-100";

  return (
    <div className="space-y-5">
      {/* Winner Banner */}
      <section className={`rounded-3xl border p-6 text-center shadow-xl ${accent}`}>
        <Trophy className="mx-auto mb-3 h-10 w-10" />
        <p className="text-xs tracking-[0.25em] opacity-85">
          {chronicle.villageTitle} · 全 {chronicle.totalDays} 日間
        </p>
        <h1 className="mt-1 font-[var(--font-display)] text-3xl font-bold tracking-wider sm:text-4xl">
          {FACTION_LABELS[chronicle.winner.winner]} 勝利
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed opacity-90">
          {chronicle.winner.reason}
        </p>

        {chronicle.highlights.length > 0 && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {chronicle.highlights.map((highlight) => (
              <span
                key={highlight}
                className="inline-flex items-center gap-1 rounded-full bg-black/25 px-3 py-1 text-xs font-medium"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {highlight}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Role Reveal Roster */}
      <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-5">
        <h2 className="mb-3 text-base font-semibold text-stone-100">配役と結末</h2>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {chronicle.players.map((player) => {
            const role = ROLE_DEFINITIONS[player.role];
            const fateLabel = player.survived
              ? "生存"
              : `${player.deathDay ?? "?"}日目 ${
                  player.deathReason === "execution"
                    ? "追放"
                    : player.deathReason === "curse"
                      ? "呪殺"
                      : "襲撃"
                }`;
            return (
              <div
                key={player.id}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0b0f18] p-3"
              >
                <RoleEmblem role={player.role} size={44} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold text-stone-100">{player.name}</span>
                    <span className="text-[11px] tabular-nums text-stone-400">席{player.seat}</span>
                  </div>
                  <p className="text-xs font-medium text-amber-200">{role.name}</p>
                  <p className="text-[11px] text-stone-400">{fateLabel}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Truth Timeline */}
      <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-5">
        <h2 className="mb-3 text-base font-semibold text-stone-100">真実の行動ログ（感想戦）</h2>
        <div className="space-y-2">
          {chronicle.truthLog.map((entry, idx) => (
            <div
              key={`${entry.kind}-${entry.day}-${idx}`}
              className="rounded-xl border border-white/8 bg-[#0b0f18] px-3.5 py-2.5 text-xs leading-relaxed text-stone-200"
            >
              {describeLogEntry(entry, chronicle.players)}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
