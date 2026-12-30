import { useEffect } from "react";

interface WakeLockSentinelLike {
  release(): Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request(type: "screen"): Promise<WakeLockSentinelLike>;
  };
}

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === "undefined") {
      return;
    }
    const nav = navigator as NavigatorWithWakeLock;
    if (nav.wakeLock === undefined) {
      return;
    }
    let sentinel: WakeLockSentinelLike | null = null;
    let disposed = false;

    const acquire = async (): Promise<void> => {
      if (disposed || document.visibilityState !== "visible") {
        return;
      }
      try {
        sentinel = (await nav.wakeLock?.request("screen")) ?? null;
      } catch {
        sentinel = null;
      }
    };

    const handleVisibility = (): void => {
      if (document.visibilityState === "visible") {
        void acquire();
      }
    };

    void acquire();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      if (sentinel !== null) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [active]);
}
