import { createDefaultSetup, parseSetupConfig } from "../shared/game/index.ts";
import type { SetupConfig } from "../shared/game/index.ts";

const SETUP_STORAGE_KEY = "tsukikage-jinro:setup:v2";
const MUTE_STORAGE_KEY = "tsukikage-jinro:muted:v1";

export function loadSavedSetup(): SetupConfig {
  if (typeof window === "undefined") {
    return createDefaultSetup();
  }
  try {
    const raw = window.localStorage.getItem(SETUP_STORAGE_KEY);
    if (raw === null) {
      return createDefaultSetup();
    }
    const parsed: unknown = JSON.parse(raw);
    return parseSetupConfig(parsed) ?? createDefaultSetup();
  } catch {
    return createDefaultSetup();
  }
}

export function saveSetup(config: SetupConfig): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ストレージ容量超過やプライベートモード時は無視して続行する
  }
}

export function loadMutedPreference(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveMutedPreference(muted: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
  } catch {
    // プライベートモード時は無視して続行する
  }
}
