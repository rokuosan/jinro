import type { RoleId } from "../../shared/game/index.ts";

interface RoleEmblemProps {
  readonly role: RoleId;
  readonly size?: number;
  readonly className?: string;
}

const ACCENT_STROKE: Record<RoleId, string> = {
  villager: "#cbd5e1",
  seer: "#f2cf84",
  medium: "#93c5fd",
  knight: "#5cc49b",
  werewolf: "#e05a65",
  madman: "#f59e0b",
  fox: "#d8a2e8",
};

export function RoleEmblem({ role, size = 48, className = "" }: RoleEmblemProps) {
  const stroke = ACCENT_STROKE[role];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" stroke={stroke} strokeWidth="1.5" opacity="0.35" />
      <circle cx="32" cy="32" r="22" stroke={stroke} strokeWidth="1" opacity="0.2" />
      {role === "villager" && (
        <g stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 44V26l10-9 10 9v18" />
          <path d="M18 28l14-12 14 12" />
          <path d="M28 44v-9h8v9" />
          <circle cx="32" cy="27" r="2.5" fill={stroke} stroke="none" />
        </g>
      )}
      {role === "seer" && (
        <g stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 32c5.5-9 12-13 19-13s13.5 4 19 13c-5.5 9-12 13-19 13s-13.5-4-19-13Z" />
          <circle cx="32" cy="32" r="6" />
          <path d="M32 13v3M32 48v3M20 17l2 2M42 45l2 2M44 17l-2 2M20 47l2-2" />
        </g>
      )}
      {role === "medium" && (
        <g stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 20h16l-2 10H26l-2-10Z" />
          <path d="M32 30v17" />
          <path d="M23 47h18" />
          <path
            d="M32 11c2.8 3.2 2.8 6.4 0 8.5-2.8-2.1-2.8-5.3 0-8.5Z"
            fill={stroke}
            stroke="none"
          />
          <circle cx="20" cy="26" r="1.5" fill={stroke} stroke="none" />
          <circle cx="44" cy="26" r="1.5" fill={stroke} stroke="none" />
        </g>
      )}
      {role === "knight" && (
        <g stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M32 14l14 5v12c0 10-6 16-14 19-8-3-14-9-14-19V19l14-5Z" />
          <path d="M32 21v21" />
          <path d="M24 30h16" />
        </g>
      )}
      {role === "werewolf" && (
        <g stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 42l4-24 10 11 10-11 4 24-14-7-14 7Z" />
          <circle cx="26" cy="30" r="2" fill={stroke} stroke="none" />
          <circle cx="38" cy="30" r="2" fill={stroke} stroke="none" />
          <path d="M29 44l3 4 3-4" />
        </g>
      )}
      {role === "madman" && (
        <g stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 26c0-7 5-11 12-11s12 4 12 11-5 15-12 21c-7-6-12-14-12-21Z" />
          <path d="M24 27l5 2M40 27l-5 2" />
          <path d="M25 36c3 4 11 4 14 0" />
          <path d="M32 15v5" />
        </g>
      )}
      {role === "fox" && (
        <g stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 32l5-17 11 10 11-10 5 17-16 15-16-15Z" />
          <path d="M23 31c2.5-1.5 5-1.5 6 0M35 31c1-1.5 3.5-1.5 6 0" />
          <circle cx="32" cy="40" r="2" fill={stroke} stroke="none" />
          <path d="M32 25v-5" opacity="0.6" />
        </g>
      )}
    </svg>
  );
}
