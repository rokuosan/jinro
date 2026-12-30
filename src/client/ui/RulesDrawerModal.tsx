import { X } from "lucide-react";
import { FACTION_LABELS, ROLE_DEFINITIONS, ROLE_ORDER } from "../../shared/game/index.ts";
import type { RoleCounts } from "../../shared/game/index.ts";
import { RoleEmblem } from "./RoleEmblem.tsx";

interface RulesDrawerModalProps {
  readonly open: boolean;
  readonly roleCounts: RoleCounts;
  readonly onClose: () => void;
}

export function RulesDrawerModal({ open, roleCounts, onClose }: RulesDrawerModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="役職・ルール一覧"
      onClick={onClose}
    >
      <div
        className="max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/15 bg-[#111622] p-5 shadow-2xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <div>
            <h2 className="font-[var(--font-display)] text-xl font-semibold tracking-wider text-amber-100">
              役職リファレンス
            </h2>
            <p className="text-xs text-stone-400">
              公開情報のみ表示されます。試合中いつでも安心して開けます。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-stone-200 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {ROLE_ORDER.map((roleId) => {
            const role = ROLE_DEFINITIONS[roleId];
            const count = roleCounts[roleId];
            const isActive = count > 0;
            return (
              <div
                key={roleId}
                className={`rounded-2xl border p-4 ${
                  isActive
                    ? "border-amber-300/30 bg-white/[0.04]"
                    : "border-white/8 bg-black/20 opacity-70"
                }`}
              >
                <div className="mb-2 flex items-center gap-3">
                  <RoleEmblem role={roleId} size={42} className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-stone-100">{role.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                          isActive ? "bg-amber-300/20 text-amber-200" : "bg-white/5 text-stone-400"
                        }`}
                      >
                        この村: {count}名
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-400">{FACTION_LABELS[role.faction]}</p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-stone-300">{role.detailedRules}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
