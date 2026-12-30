import { useMemo, useState } from "react";
import { Check, Copy, QrCode, RotateCw, Settings } from "lucide-react";
import * as v from "valibot";
import { buildMatchChronicle } from "../../shared/game/index.ts";
import type { GameState } from "../../shared/game/index.ts";
import { ChroniclePanel } from "./ChroniclePanel.tsx";
import { QrCodeSvg } from "./QrCodeSvg.tsx";

const CreateChronicleSuccessSchema = v.object({
  ok: v.literal(true),
  sharePath: v.string(),
});

const ApiErrorResponseSchema = v.object({
  ok: v.literal(false),
  error: v.object({
    message: v.string(),
  }),
});

interface GameOverScreenProps {
  readonly state: GameState;
  readonly onRematch: () => void;
  readonly onReturnSetup: () => void;
}

export function GameOverScreen({ state, onRematch, onReturnSetup }: GameOverScreenProps) {
  const chronicle = useMemo(() => buildMatchChronicle(state), [state]);
  const [shareState, setShareState] = useState<
    | { readonly status: "idle" }
    | { readonly status: "loading" }
    | { readonly status: "shared"; readonly url: string }
    | { readonly status: "error"; readonly message: string }
  >({ status: "idle" });
  const [copied, setCopied] = useState(false);

  const handleShare = async (): Promise<void> => {
    setShareState({ status: "loading" });
    try {
      const response = await fetch("/api/chronicles", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chronicle }),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        const errParsed = v.safeParse(ApiErrorResponseSchema, body);
        setShareState({
          status: "error",
          message: errParsed.success
            ? errParsed.output.error.message
            : "共有リンクの発行に失敗しました。",
        });
        return;
      }
      const okParsed = v.safeParse(CreateChronicleSuccessSchema, body);
      if (!okParsed.success) {
        setShareState({
          status: "error",
          message: "サーバー応答の形式が不正です。",
        });
        return;
      }
      const shareUrl = `${window.location.origin}${okParsed.output.sharePath}`;
      setShareState({ status: "shared", url: shareUrl });
    } catch {
      setShareState({ status: "error", message: "ネットワークに接続できませんでした。" });
    }
  };

  const handleCopy = async (url: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="public-moon-bg mx-auto min-h-[calc(100dvh-60px)] w-full max-w-5xl px-4 pb-12 pt-6 sm:px-6">
      <ChroniclePanel chronicle={chronicle} />

      {/* Share & Rematch Actions */}
      <section className="mt-6 grid gap-4 rounded-3xl border border-amber-300/20 bg-[#101521]/90 p-5 sm:grid-cols-2 sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-amber-100">感想戦ログをスマホで共有</h2>
          <p className="mt-1 text-xs leading-relaxed text-stone-300">
            QRコードを発行すると、参加メンバー各自のスマホで配役と全行動ログをいつでも振り返れます。
          </p>

          {shareState.status === "idle" && (
            <button
              type="button"
              onClick={() => void handleShare()}
              className="mt-4 flex h-12 items-center justify-center gap-2 rounded-xl border border-amber-300/45 bg-amber-300/15 px-4 text-sm font-semibold text-amber-100 hover:bg-amber-300/25"
            >
              <QrCode className="h-4 w-4" />
              QRコードを発行する
            </button>
          )}

          {shareState.status === "loading" && (
            <p className="mt-4 text-sm text-amber-200">共有リンクを作成中…</p>
          )}

          {shareState.status === "error" && (
            <div className="mt-3">
              <p className="text-xs text-rose-300">{shareState.message}</p>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="mt-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-stone-200"
              >
                再試行
              </button>
            </div>
          )}

          {shareState.status === "shared" && (
            <div className="mt-4 flex flex-col items-start gap-3">
              <QrCodeSvg value={shareState.url} size={172} />
              <div className="flex w-full items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareState.url}
                  aria-label="共有URL"
                  className="h-10 min-w-0 flex-1 rounded-xl border border-white/12 bg-black/35 px-3 text-xs text-stone-200"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy(shareState.url)}
                  className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-stone-100"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-300" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copied ? "コピー済" : "コピー"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={onRematch}
            className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 text-base font-bold text-stone-950 shadow-lg active:scale-[0.99]"
          >
            <RotateCw className="h-5 w-5" />
            同じメンバーでもう一戦
          </button>
          <button
            type="button"
            onClick={onReturnSetup}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 text-sm font-medium text-stone-200 hover:bg-white/10"
          >
            <Settings className="h-4 w-4" />
            メンバー・ルールを変更して遊ぶ
          </button>
        </div>
      </section>
    </main>
  );
}
