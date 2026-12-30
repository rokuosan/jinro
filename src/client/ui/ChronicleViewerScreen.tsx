import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import * as v from "valibot";
import { MatchChronicleSchema } from "../../shared/game/index.ts";
import type { MatchChronicle } from "../../shared/game/index.ts";
import { ChroniclePanel } from "./ChroniclePanel.tsx";

const GetChronicleResponseSchema = v.object({
  ok: v.literal(true),
  views: v.pipe(v.number(), v.integer(), v.minValue(0)),
  chronicle: MatchChronicleSchema,
});

interface ChronicleViewerScreenProps {
  readonly chronicleId: string;
  readonly onExit: () => void;
}

export function ChronicleViewerScreen({ chronicleId, onExit }: ChronicleViewerScreenProps) {
  const [viewState, setViewState] = useState<
    | { readonly status: "loading" }
    | { readonly status: "loaded"; readonly chronicle: MatchChronicle; readonly views: number }
    | { readonly status: "error"; readonly message: string }
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      try {
        const res = await fetch(`/api/chronicles/${encodeURIComponent(chronicleId)}`);
        if (!res.ok) {
          if (!cancelled) {
            setViewState({ status: "error", message: "指定された感想戦ログが見つかりません。" });
          }
          return;
        }
        const body: unknown = await res.json();
        const parsed = v.safeParse(GetChronicleResponseSchema, body);
        if (!parsed.success) {
          if (!cancelled) {
            setViewState({ status: "error", message: "感想戦ログのデータ形式が不正です。" });
          }
          return;
        }
        if (!cancelled) {
          setViewState({
            status: "loaded",
            chronicle: parsed.output.chronicle,
            views: parsed.output.views,
          });
        }
      } catch {
        if (!cancelled) {
          setViewState({ status: "error", message: "感想戦ログの読み込みに失敗しました。" });
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [chronicleId]);

  return (
    <main className="public-moon-bg mx-auto min-h-[calc(100dvh-60px)] w-full max-w-5xl px-4 pb-12 pt-6 sm:px-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-stone-200 hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" />
          新しい村を作る
        </button>
        {viewState.status === "loaded" && (
          <span className="text-xs tabular-nums text-stone-400">閲覧回数: {viewState.views}</span>
        )}
      </div>

      {viewState.status === "loading" && (
        <div className="rounded-3xl border border-white/10 bg-[#101521]/80 p-10 text-center text-sm text-stone-300">
          感想戦ログを読み込んでいます…
        </div>
      )}

      {viewState.status === "error" && (
        <div className="rounded-3xl border border-rose-400/30 bg-rose-500/10 p-8 text-center">
          <p className="text-sm text-rose-100">{viewState.message}</p>
          <button
            type="button"
            onClick={onExit}
            className="mt-4 rounded-xl bg-amber-300 px-4 py-2 text-sm font-bold text-stone-950"
          >
            トップへ戻る
          </button>
        </div>
      )}

      {viewState.status === "loaded" && <ChroniclePanel chronicle={viewState.chronicle} />}
    </main>
  );
}
