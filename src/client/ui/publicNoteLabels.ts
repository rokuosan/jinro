import type { PublicClaimRole, PublicMark } from "../../shared/game/index.ts";

export const CLAIM_LABELS: Record<PublicClaimRole, string> = {
  none: "未CO",
  seer: "占いCO",
  medium: "霊媒CO",
  knight: "騎士CO",
  villager: "市民CO",
};

export const MARK_LABELS: Record<PublicMark, string> = {
  neutral: "グレー",
  white: "白◯",
  black: "黒●",
  suspect: "注目",
};

export const CLAIM_ORDER: ReadonlyArray<PublicClaimRole> = [
  "none",
  "seer",
  "medium",
  "knight",
  "villager",
];

export const MARK_ORDER: ReadonlyArray<PublicMark> = ["neutral", "white", "black", "suspect"];

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
