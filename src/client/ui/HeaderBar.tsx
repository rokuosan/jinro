import { BookOpen, Home, Lock, Monitor, Moon, RotateCcw, Volume2, VolumeX } from "lucide-react";
import type { HostLiveSyncState } from "../hooks/useHostLiveSync.ts";

interface HeaderBarProps {
  readonly villageTitle: string;
  readonly badge: string;
  readonly isPrivateMode: boolean;
  readonly muted: boolean;
  readonly canUndo: boolean;
  readonly showGameActions: boolean;
  readonly liveSync: HostLiveSyncState;
  readonly onOpenLiveSync: () => void;
  readonly onToggleMute: () => void;
  readonly onOpenRules: () => void;
  readonly onUndo: () => void;
  readonly onReturnSetup: () => void;
}

export function HeaderBar({
  villageTitle,
  badge,
  isPrivateMode,
  muted,
  canUndo,
  showGameActions,
  liveSync,
  onOpenLiveSync,
  onToggleMute,
  onOpenRules,
  onUndo,
  onReturnSetup,
}: HeaderBarProps) {
  const isLiveActive = liveSync.status !== "off";

  return (
    <header
      className={`sticky top-0 z-30 flex items-center justify-between gap-3 border-b px-4 py-2.5 backdrop-blur-md ${
        isPrivateMode ? "border-white/10 bg-[#080a0f]/95" : "border-white/10 bg-[#090c14]/80"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/30 bg-amber-300/10 text-amber-200">
          <Moon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-[var(--font-display)] text-sm font-semibold tracking-wider text-stone-100">
            {villageTitle}
          </p>
          <p className="truncate text-[11px] tracking-wider text-stone-400">{badge}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {(isLiveActive || !isPrivateMode) && (
          <button
            type="button"
            onClick={onOpenLiveSync}
            aria-label="PC管理者ビュー連携"
            className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition active:scale-95 ${
              isLiveActive
                ? liveSync.locked
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-100"
                  : "border-amber-300/40 bg-amber-300/15 text-amber-100"
                : "border-white/12 bg-white/5 text-stone-200 hover:bg-white/10"
            }`}
          >
            {isLiveActive && liveSync.locked ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Monitor className="h-4 w-4" />
            )}
            <span className="tabular-nums">
              {isLiveActive ? `PC ${liveSync.adminCount}台` : "PC連携"}
            </span>
          </button>
        )}
        {showGameActions && canUndo && (
          <button
            type="button"
            onClick={onUndo}
            aria-label="1手前に戻す"
            title="1手前に戻す"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-xs font-medium text-stone-200 transition hover:bg-white/10 active:scale-95"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">戻す</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenRules}
          aria-label="役職・ルール一覧"
          className="flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-xs font-medium text-stone-200 transition hover:bg-white/10 active:scale-95"
        >
          <BookOpen className="h-4 w-4" />
          <span className="hidden sm:inline">役職</span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? "音声をオンにする" : "音声をミュートにする"}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-stone-200 transition hover:bg-white/10 active:scale-95"
        >
          {muted ? <VolumeX className="h-4 w-4 text-stone-400" /> : <Volume2 className="h-4 w-4" />}
        </button>

        {showGameActions && (
          <button
            type="button"
            onClick={onReturnSetup}
            aria-label="設定画面へ戻る"
            title="設定画面へ戻る"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-stone-200 transition hover:bg-white/10 active:scale-95"
          >
            <Home className="h-4 w-4" />
          </button>
        )}
      </div>
    </header>
  );
}
