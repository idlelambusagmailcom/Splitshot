import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  Gauge,
  Gem,
  Gift,
  Lock,
  Shield,
  Wind,
  X,
} from 'lucide-react';
import {
  formatGearBonusSummary,
  GEAR_CATEGORIES,
  GEAR_CATEGORY_MAP,
  getCategoryItems,
  getEffectiveGearLevels,
  getEngineAllStatBonus,
  getGearRarityColor,
  MAX_GEAR_TIER,
  TOTAL_GEAR_UPGRADES,
} from '../game/gear';
import type { GearCategory, GearState } from '../game/types';

interface GearShopModalProps {
  open: boolean;
  onClose: () => void;
  coins: number;
  gearState: GearState;
  playerLevel: number;
  freeTokensAvailable: number;
  nextFreeTokenLevel: number | null;
  onPurchase: (category: GearCategory, tier: number) => void;
  onClaimFree: (category: GearCategory, tier: number) => void;
  onEquip: (category: GearCategory, tier: number) => void;
}

function CategoryIcon({ category, className, style }: { category: GearCategory; className?: string; style?: React.CSSProperties }) {
  if (category === 'armor') return <Shield className={className} style={style} />;
  if (category === 'engine') return <Gauge className={className} style={style} />;
  if (category === 'blades') return <Wind className={className} style={style} />;
  return <Crosshair className={className} style={style} />;
}

export function GearShopModal({
  open,
  onClose,
  coins,
  gearState,
  playerLevel,
  freeTokensAvailable,
  nextFreeTokenLevel,
  onPurchase,
  onClaimFree,
  onEquip,
}: GearShopModalProps) {
  const [category, setCategory] = useState<GearCategory>('armor');
  const [filter, setFilter] = useState<'all' | 'owned' | 'next'>('all');
  const nextRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const items = useMemo(() => getCategoryItems(category), [category]);

  if (!open) return null;

  const meta = GEAR_CATEGORY_MAP[category];
  const ownedTier = gearState.owned[category];
  const equippedTier = gearState.equipped[category];
  const nextTier = ownedTier < MAX_GEAR_TIER ? ownedTier + 1 : null;
  const totalOwned =
    gearState.owned.armor +
    gearState.owned.engine +
    gearState.owned.blades +
    gearState.owned.blaster;
  const totalEquipped =
    gearState.equipped.armor +
    gearState.equipped.engine +
    gearState.equipped.blades +
    gearState.equipped.blaster;

  const visibleItems = items.filter((item) => {
    if (filter === 'owned') return item.tier <= ownedTier;
    if (filter === 'next') return nextTier !== null ? item.tier >= Math.max(0, nextTier - 1) && item.tier <= Math.min(MAX_GEAR_TIER, nextTier + 6) : item.tier >= MAX_GEAR_TIER - 6;
    return true;
  });

  const handleJumpToNext = () => {
    setFilter('all');
    requestAnimationFrame(() => {
      nextRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-sm">
      <div className="w-full max-w-[880px] max-h-[90vh] flex flex-col bg-white rounded-2xl border border-black/15 shadow-2xl overflow-hidden text-[#181C22]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-black/10 flex flex-wrap items-center justify-between gap-3 bg-[#F6F4EF]">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight uppercase leading-none">
              Gear Shop
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              {totalOwned}/{TOTAL_GEAR_UPGRADES} upgrades owned · {totalEquipped} pts equipped · 50 upgrades (+1 pt each) per stat
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-xl bg-white border border-black/10 shadow-sm flex items-center gap-1.5 font-mono-num text-xs font-bold text-[#181C22]">
              <Gem className="w-4 h-4 text-[#F59E0B]" />
              <span>{coins.toLocaleString()} Fordite</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white hover:bg-black/5 border border-black/10 flex items-center justify-center text-[#181C22] transition cursor-pointer"
              aria-label="Close Gear Shop"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Level Milestone Free Gear Unlock Banner */}
        <div
          className={`px-5 py-2 border-b border-black/10 flex flex-wrap items-center justify-between gap-2 text-xs ${
            freeTokensAvailable > 0
              ? 'bg-[#ECFDF5] text-[#065F46]'
              : 'bg-[#F8FAFC] text-[#4B5563]'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            <Gift
              className={`w-4 h-4 shrink-0 ${
                freeTokensAvailable > 0 ? 'text-[#059669]' : 'text-[#94A3B8]'
              }`}
            />
            {freeTokensAvailable > 0 ? (
              <span>
                {freeTokensAvailable} Free Gear Unlock{freeTokensAvailable > 1 ? 's' : ''} Ready — choose 1 category below to upgrade its next tier for FREE!
              </span>
            ) : (
              <span>
                Lv.{playerLevel}/1000 ·{' '}
                {nextFreeTokenLevel !== null
                  ? `Next free gear unlock at Lv.${nextFreeTokenLevel} (every 10 levels)`
                  : 'Max level reached'}
              </span>
            )}
          </div>
          {nextFreeTokenLevel !== null && freeTokensAvailable > 0 && (
            <span className="text-[11px] font-mono-num opacity-80">
              Next milestone: Lv.{nextFreeTokenLevel}
            </span>
          )}
        </div>

        {/* 4 Stat Overview Cards */}
        <div className="px-5 py-3.5 border-b border-black/10 bg-[#FAF9F6] grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(() => {
            const effective = getEffectiveGearLevels(gearState.equipped);
            const engineBonus = getEngineAllStatBonus(gearState.equipped.engine);
            return GEAR_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              const eq = gearState.equipped[cat.id];
              const own = gearState.owned[cat.id];
              const displayPts = cat.id === 'engine' ? eq : effective[cat.id];
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-white border-black/25 shadow-sm ring-1 ring-black/10'
                      : 'bg-white/70 border-black/10 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${cat.color}1A` }}
                      >
                        <CategoryIcon category={cat.id} className="w-4 h-4" style={{ color: cat.color }} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold leading-tight truncate">{cat.name}</div>
                        <div className="text-[10px] text-[#6B7280] leading-tight truncate">{cat.statLabel}</div>
                      </div>
                    </div>
                    <span
                      className="font-mono-num text-xs font-extrabold shrink-0"
                      style={{ color: cat.color }}
                    >
                      {eq}/{MAX_GEAR_TIER}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-black/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${(own / MAX_GEAR_TIER) * 100}%`,
                        backgroundColor: cat.color,
                      }}
                    />
                  </div>
                  <div className="mt-1.5 text-[10px] font-semibold text-[#4B5563] truncate">
                    {formatGearBonusSummary(cat.id, displayPts)}
                  </div>
                  {engineBonus > 0 && cat.id !== 'engine' && (
                    <div className="mt-0.5 text-[9px] font-bold text-[#1D63ED] truncate">
                      +{engineBonus} pts from Engine ({effective[cat.id]} eff.)
                    </div>
                  )}
                </button>
              );
            });
          })()}
        </div>

        {/* Category Info & Filter Controls */}
        <div className="px-5 py-2.5 border-b border-black/10 flex flex-wrap items-center justify-between gap-2 bg-white">
          <div className="min-w-0">
            <span className="text-xs font-bold text-[#181C22]">{meta.name} · {meta.statLabel}</span>
            <span className="text-xs text-[#6B7280] ml-2">{meta.perPointLabel}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center bg-black/[0.05] rounded-lg p-0.5 text-[11px] font-semibold">
              {([
                { id: 'all', label: `All (${MAX_GEAR_TIER})` },
                { id: 'owned', label: `Owned (${ownedTier + 1})` },
                { id: 'next', label: 'Next Up' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    filter === tab.id
                      ? 'bg-white text-[#14171C] shadow-sm'
                      : 'text-[#6B7280] hover:text-[#14171C]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {nextTier !== null && (
              <button
                type="button"
                onClick={handleJumpToNext}
                className="px-2.5 py-1.5 rounded-lg bg-[#161A20] text-white text-[11px] font-semibold hover:bg-[#242A34] transition cursor-pointer whitespace-nowrap"
              >
                Jump Lv.{nextTier}
              </button>
            )}
          </div>
        </div>

        {/* Scrollable 50-Tier Upgrade List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-[#FAF9F6]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {visibleItems.map((item) => {
              const isOwned = item.tier <= ownedTier;
              const isEquipped = item.tier === equippedTier;
              const isNext = nextTier !== null && item.tier === nextTier;
              const canAfford = coins >= item.price;
              const rarityColor = getGearRarityColor(item.rarity);

              return (
                <div
                  key={item.id}
                  ref={isNext ? nextRowRef : undefined}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-3 transition ${
                    isEquipped
                      ? 'bg-white border-[#0D9B72] ring-1 ring-[#0D9B72]/25 shadow-sm'
                      : isNext && freeTokensAvailable > 0
                      ? 'bg-[#ECFDF5]/60 border-[#059669]/60 ring-1 ring-[#059669]/20 shadow-sm'
                      : isNext
                      ? 'bg-white border-[#F59E0B]/60 shadow-sm'
                      : isOwned
                      ? 'bg-white border-black/15'
                      : 'bg-white/60 border-black/[0.07]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded text-white shrink-0"
                        style={{ backgroundColor: item.tier === 0 ? '#6B7280' : meta.color }}
                      >
                        Lv.{item.tier}
                      </span>
                      <span className="text-xs font-bold text-[#181C22] truncate">
                        {item.name}
                      </span>
                      {item.tier > 0 && (
                        <span
                          className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0"
                          style={{
                            color: rarityColor,
                            backgroundColor: `${rarityColor}14`,
                          }}
                        >
                          {item.rarity}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-[#4B5563] font-medium">
                      {item.tier > 0 ? (
                        <span className="font-bold" style={{ color: meta.color }}>
                          {item.category === 'engine'
                            ? `+1 SPD & +2 ALL (${item.totalPoints} pts)`
                            : `+1 ${meta.shortStat} (${item.totalPoints} pts)`}
                        </span>
                      ) : (
                        <span className="text-[#6B7280]">Base Gear (0 pts)</span>
                      )}
                      <span className="text-black/20">·</span>
                      <span className="truncate">{item.bonusText}</span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isEquipped ? (
                      <div className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#0D9B72]/30 text-[#047857] text-[11px] font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        Equipped
                      </div>
                    ) : isOwned ? (
                      <button
                        type="button"
                        onClick={() => onEquip(category, item.tier)}
                        className="px-3 py-1.5 rounded-lg bg-black/[0.07] hover:bg-black/[0.12] text-[#181C22] text-[11px] font-bold transition cursor-pointer"
                      >
                        Equip
                      </button>
                    ) : isNext ? (
                      <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5">
                        {freeTokensAvailable > 0 && (
                          <button
                            type="button"
                            onClick={() => onClaimFree(category, item.tier)}
                            className="px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold transition whitespace-nowrap cursor-pointer shadow-sm flex items-center gap-1"
                          >
                            <Gift className="w-3 h-3" />
                            Unlock FREE
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onPurchase(category, item.tier)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                            canAfford
                              ? 'bg-[#161A20] hover:bg-[#242A34] text-white cursor-pointer shadow-sm'
                              : 'bg-black/[0.06] text-[#6B7280] cursor-not-allowed'
                          }`}
                        >
                          {canAfford
                            ? `Buy · ${item.price.toLocaleString()} F`
                            : `Need ${(item.price - coins).toLocaleString()} F`}
                        </button>
                      </div>
                    ) : (
                      <div className="px-2.5 py-1.5 rounded-lg bg-black/[0.04] text-[#9CA3AF] text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap">
                        <Lock className="w-3 h-3" />
                        {item.price.toLocaleString()} F
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
