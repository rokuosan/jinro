import { useState } from "react";
import { Check, Copy, Eye, EyeOff, Lock, Monitor, ShieldAlert, Unlock, X } from "lucide-react";
import { formatRoomCode } from "../../shared/live/index.ts";
import type { HostLiveSyncState } from "../hooks/useHostLiveSync.ts";
import { QrCodeSvg } from "./QrCodeSvg.tsx";

interface LiveSyncModalProps {
  readonly open: boolean;
  readonly isGameInProgress: boolean;
  readonly syncState: HostLiveSyncState;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onSetLocked: (locked: boolean) => void;
  readonly onRevokeAdmins: () => void;
  readonly onClose: () => void;
}

export function LiveSyncModal({
  open,
  isGameInProgress,
  syncState,
  onStart,
  onStop,
  onSetLocked,
  onRevokeAdmins,
  onClose,
}: LiveSyncModalProps) {
  const [revealCode, setRevealCode] = useState(!isGameInProgress);
  const [copied, setCopied] = useState(false);

  if (!open) {
    return null;
  }

  const roomCode = syncState.roomCode;
  const adminUrl =
    typeof window !== "undefined" && roomCode !== null
      ? `${window.location.origin}/admin?code=${roomCode}`
      : "";
  const adminBaseUrl = typeof window !== "undefined" ? `${window.location.origin}/admin` : "/admin";

  const showSecret = !isGameInProgress || revealCode;

  const handleCopy = async (): Promise<void> => {
    if (adminUrl.length === 0) {
      return;
    }
    try {
      await navigator.clipboard.writeText(adminUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="PC管理者ビュー連携"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-[#111622] p-5 shadow-2xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-300/15 text-amber-200">
              <Monitor className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-[var(--font-display)] text-lg font-semibold text-amber-100">
                PC 管理者ビュー連携
              </h2>
              <p className="text-xs text-stone-400">
                パソコンで神視点モニター・タイマー・COメモを同期
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-stone-200 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {syncState.error !== null && (
          <div className="mb-4 rounded-2xl border border-rose-400/35 bg-rose-500/10 p-3 text-xs text-rose-100">
            {syncState.error}
          </div>
        )}

        {syncState.status === "off" && (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-stone-300">
              連携を開始すると、6桁の接続コードが発行されます。PC で{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs text-amber-100">
                {adminBaseUrl}
              </code>{" "}
              を開き、コードを入力してリアルタイム接続できます。
            </p>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5 text-xs leading-relaxed text-stone-300">
              <p className="font-semibold text-amber-200">覗き見防止機能</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>PC が接続されたら「新規接続をロック」して他の端末の参加を防げます。</li>
                <li>iPad 画面上部には常に接続中の PC 台数が表示されます。</li>
                <li>試合中はコードが伏せ字になり、回し中の誤露出を防ぎます。</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={onStart}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 text-base font-bold text-stone-950 shadow-lg active:scale-[0.99]"
            >
              <Monitor className="h-5 w-5" />
              PC 連携を開始してコードを発行
            </button>
          </div>
        )}

        {syncState.status === "connecting" && (
          <div className="py-10 text-center text-sm text-amber-200">連携ルームを発行中…</div>
        )}

        {(syncState.status === "connected" || syncState.status === "reconnecting") &&
          roomCode !== null && (
            <div className="space-y-4">
              {/* Status Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/30 px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      syncState.status === "connected"
                        ? "bg-emerald-400"
                        : "bg-amber-400 animate-gentle-pulse"
                    }`}
                  />
                  <span className="text-stone-200">
                    {syncState.status === "connected" ? "リアルタイム同期中" : "再接続中…"}
                  </span>
                </div>
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tabular-nums text-amber-100">
                  接続中のPC：{syncState.adminCount} 台
                </span>
              </div>

              {/* Room Code Display */}
              <div className="rounded-2xl border border-amber-300/30 bg-amber-300/[0.06] p-4 text-center">
                <p className="text-xs tracking-widest text-amber-200/85">6桁ペアリングコード</p>
                <p className="mt-1 font-mono text-4xl font-bold tracking-[0.2em] text-stone-50">
                  {showSecret ? formatRoomCode(roomCode) : "•••-•••"}
                </p>
                {isGameInProgress && (
                  <button
                    type="button"
                    onClick={() => setRevealCode((prev) => !prev)}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs text-stone-200 hover:bg-white/10"
                  >
                    {showSecret ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    {showSecret ? "コードを隠す" : "コード・QRを表示"}
                  </button>
                )}

                {showSecret && (
                  <div className="mt-4 flex flex-col items-center gap-3">
                    <QrCodeSvg value={adminUrl} size={156} />
                    <div className="flex w-full items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={adminUrl}
                        aria-label="PC管理者ビューURL"
                        className="h-10 min-w-0 flex-1 rounded-xl border border-white/12 bg-black/40 px-3 text-xs text-stone-200"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopy()}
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

              {/* Lock Control */}
              <button
                type="button"
                onClick={() => onSetLocked(!syncState.locked)}
                className={`flex h-13 w-full items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition active:scale-[0.99] ${
                  syncState.locked
                    ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-100"
                    : "border-amber-300/40 bg-amber-300/15 text-amber-100"
                }`}
              >
                {syncState.locked ? (
                  <>
                    <Lock className="h-4 w-4" />
                    新規接続をロック中（解除する）
                  </>
                ) : (
                  <>
                    <Unlock className="h-4 w-4" />
                    新規接続をロックする（推奨）
                  </>
                )}
              </button>

              {syncState.adminCount >= 2 && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/10 p-3 text-xs text-rose-100">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                  <span>
                    複数の PC が接続中です。意図しない端末が含まれている場合は下のボタンで全 PC
                    を切断してください。
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("接続中のすべての PC を切断し、再認証を必要にしますか？")) {
                      onRevokeAdmins();
                    }
                  }}
                  className="h-11 rounded-xl border border-rose-400/30 bg-rose-500/10 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  全 PC を切断
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("PC とのライブ連携を終了しますか？")) {
                      onStop();
                      onClose();
                    }
                  }}
                  className="h-11 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-stone-300 hover:bg-white/10"
                >
                  連携を終了
                </button>
              </div>
            </div>
          )}
      </div>
    </div>
  );
}
