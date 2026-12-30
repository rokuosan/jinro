import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";

interface HoldToConfirmButtonProps {
  readonly label: string;
  readonly sublabel: string;
  readonly holdEnabled: boolean;
  readonly holdDurationMs?: number;
  readonly onConfirm: () => void;
}

export function HoldToConfirmButton({
  label,
  sublabel,
  holdEnabled,
  holdDurationMs = 650,
  onConfirm,
}: HoldToConfirmButtonProps) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [armedTap, setArmedTap] = useState(false);
  const frameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const completedRef = useRef(false);

  const cancelHold = useCallback(() => {
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    setHolding(false);
    if (!completedRef.current) {
      setProgress(0);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  const startHold = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (!holdEnabled) {
        return;
      }
      if (event.button !== 0 && event.pointerType === "mouse") {
        return;
      }
      event.preventDefault();
      completedRef.current = false;
      setHolding(true);
      startTimeRef.current = performance.now();

      const step = (now: number): void => {
        const elapsed = now - startTimeRef.current;
        const ratio = Math.min(1, elapsed / holdDurationMs);
        setProgress(ratio);
        if (ratio >= 1) {
          completedRef.current = true;
          setHolding(false);
          frameRef.current = null;
          onConfirm();
          return;
        }
        frameRef.current = window.requestAnimationFrame(step);
      };

      frameRef.current = window.requestAnimationFrame(step);
    },
    [holdDurationMs, holdEnabled, onConfirm],
  );

  const handleClick = useCallback(() => {
    if (holdEnabled) {
      return;
    }
    if (!armedTap) {
      setArmedTap(true);
      return;
    }
    setArmedTap(false);
    onConfirm();
  }, [armedTap, holdEnabled, onConfirm]);

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        onConfirm();
      }
    },
    [onConfirm],
  );

  return (
    <button
      type="button"
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onContextMenu={(event) => event.preventDefault()}
      className="relative w-full max-w-md overflow-hidden rounded-2xl border border-amber-300/35 bg-[#151926] px-6 py-5 text-center shadow-xl transition active:scale-[0.985] select-none touch-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
    >
      <div
        className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-amber-500/35 via-amber-300/45 to-amber-200/35 transition-[width] duration-75"
        style={{ width: `${Math.round((holdEnabled ? progress : armedTap ? 1 : 0) * 100)}%` }}
      />
      <div className="relative z-10 flex flex-col items-center gap-1">
        <span className="text-lg font-semibold tracking-wide text-stone-50">
          {holdEnabled
            ? holding
              ? "そのまま押し続けてください…"
              : label
            : armedTap
              ? "もう一度タップして開く"
              : label}
        </span>
        <span className="text-xs tracking-wider text-stone-300/90">
          {holdEnabled ? sublabel : armedTap ? "誤タップ防止：2段階確認中" : "タップして本人確認へ"}
        </span>
      </div>
    </button>
  );
}
