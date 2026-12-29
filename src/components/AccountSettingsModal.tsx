import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Gem,
  Palette,
  RotateCcw,
  Settings,
  Trophy,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { TOTAL_GEAR_UPGRADES } from '../game/gear';
import { TOTAL_CUSTOM_ITEMS } from '../game/customization';
import type { GearState, LifetimeStats } from '../game/types';

export type ResetScope = 'levels' | 'gear' | 'coins' | 'hangar' | 'stats' | 'all';

interface AccountSettingsModalProps {
  open: boolean;
  onClose: () => void;
  pilotName: string;
  isSignedIn: boolean;
  level: number;
  exInLevel: number;
  exPerLevel: number;
  isMaxLevel: boolean;
  usedFreeGearTokens: number;
  coins: number;
  gearState: GearState;
  unlockedCount: number;
  lifetime: LifetimeStats;
  rankTier: string;
  onReset: (scope: ResetScope) => void;
}

interface ResetRowDef {
  scope: Exclude<ResetScope, 'all'>;
  title: string;
  detail: string;
  status: string;
  icon: React.ReactNode;
}

export function AccountSettingsModal({
  open,
  onClose,
  pilotName,
  isSignedIn,
  level,
  exInLevel,
  exPerLevel,
  isMaxLevel,
  usedFreeGearTokens,
  coins,
  gearState,
  unlockedCount,
  lifetime,
  rankTier,
  onReset,
}: AccountSettingsModalProps) {
  const [confirmScope, setConfirmScope] = useState<ResetScope | null>(null);
  const [lastResetMessage, setLastResetMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmScope(null);
      setLastResetMessage(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmScope) setConfirmScope(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirmScope, onClose]);

  if (!open) return null;

  const totalOwnedGear =
    gearState.owned.armor +
    gearState.owned.engine +
    gearState.owned.blades +
    gearState.owned.blaster;

  const rows: ResetRowDef[] = [
    {
      scope: 'levels',
      title: 'Levels & EX',
      detail: 'Resets you back to Lv.1, 0 EX, and clears free gear milestone claims.',
      status: `Lv.${level} · ${isMaxLevel ? 'MAX' : `${exInLevel}/${exPerLevel} EX`} · ${usedFreeGearTokens} free claimed`,
      icon: <Zap className="w-4 h-4 text-[#1D63ED]" />,
    },
    {
      scope: 'gear',
      title: 'Gear Shop Upgrades',
      detail: 'Resets Armor, Engine, Blades, and Blaster owned & equipped tiers to Lv.0.',
      status: `${totalOwnedGear}/${TOTAL_GEAR_UPGRADES} owned (A:${gearState.owned.armor} E:${gearState.owned.engine} B:${gearState.owned.blades} G:${gearState.owned.blaster})`,
      icon: <Wrench className="w-4 h-4 text-[#D97706]" />,
    },
    {
      scope: 'coins',
      title: 'Fordite Balance',
      detail: 'Resets your saved Fordite currency back to 0.',
      status: `${coins.toLocaleString()} Fordite`,
      icon: <Gem className="w-4 h-4 text-[#F59E0B]" />,
    },
    {
      scope: 'hangar',
      title: 'Hangar Parts & Loadout',
      detail: 'Removes purchased cosmetics and restores starter parts & default loadout.',
      status: `${unlockedCount}/${TOTAL_CUSTOM_ITEMS} unlocked`,
      icon: <Palette className="w-4 h-4 text-[#8842D5]" />,
    },
    {
      scope: 'stats',
      title: 'Rank, Stats & Badges',
      detail: 'Resets rank points, win streaks, match history, and unlocked pilot badges.',
      status: `${rankTier} (${lifetime.rankPoints.toLocaleString()} RP) · ${lifetime.wins} wins · ${lifetime.totalElims} splats`,
      icon: <Trophy className="w-4 h-4 text-[#0D9B72]" />,
    },
  ];

  const handleConfirm = (scope: ResetScope, label: string) => {
    onReset(scope);
    setConfirmScope(null);
    setLastResetMessage(`${label} reset successfully.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-sm">
      <div className="w-full max-w-[660px] max-h-[88vh] flex flex-col bg-[#F6F5F1] rounded-2xl border border-black/15 shadow-2xl overflow-hidden text-[#161A20]">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-black/10 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#161A20] text-white flex items-center justify-center shrink-0">
              <Settings className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-extrabold tracking-tight leading-none">
                Account Settings
              </h2>
              <p className="text-xs text-[#6B7280] mt-1 truncate">
                {pilotName} · {isSignedIn ? 'Changes sync to your cloud profile' : 'Local browser profile'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Account Settings"
            className="w-9 h-9 rounded-lg hover:bg-black/[0.08] flex items-center justify-center text-[#4B5563] hover:text-[#161A20] transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feedback Banner */}
        {lastResetMessage && (
          <div className="px-5 sm:px-6 py-2.5 bg-[#ECFDF5] border-b border-[#059669]/20 text-[#065F46] text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{lastResetMessage}</span>
          </div>
        )}

        {/* Reset Rows */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] px-1 mb-1">
            Reset Progress by Category
          </div>

          {rows.map((row) => {
            const confirming = confirmScope === row.scope;
            return (
              <div
                key={row.scope}
                className="rounded-xl bg-white border border-black/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-black/[0.04] border border-black/[0.06] flex items-center justify-center shrink-0 mt-0.5">
                    {row.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#161A20] leading-tight">
                      {row.title}
                    </div>
                    <div className="text-[11px] font-mono-num font-semibold text-[#4B5563] mt-0.5 truncate">
                      {row.status}
                    </div>
                    <div className="text-[11px] text-[#6B7280] mt-0.5">
                      {row.detail}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-1.5 self-end sm:self-center">
                  {confirming ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleConfirm(row.scope, row.title)}
                        className="px-3 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmScope(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-black/[0.06] hover:bg-black/[0.1] text-[#374151] text-xs font-semibold transition cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLastResetMessage(null);
                        setConfirmScope(row.scope);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-black/[0.05] hover:bg-[#FEE2E2] hover:text-[#B91C1C] text-[#374151] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Reset All Danger Zone */}
          <div className="mt-4 pt-4 border-t border-black/10">
            <div className="rounded-xl bg-[#FEF2F2] border border-[#DC2626]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#991B1B]">
                    Reset Everything
                  </div>
                  <div className="text-[11px] text-[#7F1D1D]/85 mt-0.5">
                    Permanently resets levels, EX, free gear claims, gear upgrades, Fordite, Hangar unlocks, rank, stats, and badges.
                  </div>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-1.5 self-end sm:self-center">
                {confirmScope === 'all' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleConfirm('all', 'All account progress')}
                      className="px-3.5 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold transition cursor-pointer whitespace-nowrap shadow-sm"
                    >
                      Yes, Reset All
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmScope(null)}
                      className="px-3 py-2 rounded-lg bg-white border border-black/10 hover:bg-black/[0.04] text-[#374151] text-xs font-semibold transition cursor-pointer"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setLastResetMessage(null);
                      setConfirmScope('all');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shadow-sm"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset All Data
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-black/10 bg-white flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#161A20] hover:bg-[#252B35] text-white text-xs font-semibold transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
