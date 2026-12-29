import { Award, Check, Flame, Shield, Skull, Sparkles, Star, Trophy, X, Zap } from 'lucide-react';
import { getBadgeDef, getRankInfo, PILOT_BADGES, RANK_TIERS } from '../game/progression';
import { LifetimeStats } from '../game/types';

interface RankBadgesModalProps {
  open: boolean;
  onClose: () => void;
  lifetime: LifetimeStats;
  onEquipBadge: (badgeId: string) => void;
}

function BadgeGlyph({ badgeId, color }: { badgeId: string; color: string }) {
  const props = { className: 'w-4 h-4', style: { color } };
  if (badgeId === 'first_win' || badgeId === 'rank_apex') return <Trophy {...props} />;
  if (badgeId === 'hat_trick') return <Flame {...props} />;
  if (badgeId === 'splat_25' || badgeId === 'splat_100') return <Zap {...props} />;
  if (badgeId === 'veteran_10') return <Shield {...props} />;
  if (badgeId === 'collector_20' || badgeId === 'collector_75') return <Sparkles {...props} />;
  if (badgeId === 'rank_gold') return <Star {...props} />;
  if (badgeId === 'boss_slayer') return <Skull {...props} />;
  return <Award {...props} />;
}

export function RankBadgesModal({
  open,
  onClose,
  lifetime,
  onEquipBadge,
}: RankBadgesModalProps) {
  if (!open) return null;

  const rank = getRankInfo(lifetime.rankPoints);
  const unlockedSet = new Set(lifetime.unlockedBadges);
  const activeBadge = getBadgeDef(lifetime.equippedBadge);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-sm">
      <div className="w-full max-w-[720px] max-h-[88vh] flex flex-col bg-white rounded-2xl border border-black/15 shadow-2xl overflow-hidden text-[#181C22]">
        <div className="px-5 py-4 border-b border-black/10 flex items-center justify-between gap-3 bg-[#F6F4EF]">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight uppercase leading-none">
              Seasonal Rank & Pilot Badges
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              Earn Rank Points, build win streaks, and equip unlocked pilot badges across matches
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white hover:bg-black/5 border border-black/10 flex items-center justify-center text-[#181C22] transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Current Seasonal Rank Card */}
          <div className="rounded-xl border border-black/10 bg-[#FAF9F6] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center border border-black/10 shadow-sm shrink-0"
                style={{ backgroundColor: `${rank.current.color}18` }}
              >
                <Trophy className="w-6 h-6" style={{ color: rank.current.color }} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="font-display text-2xl font-bold tracking-tight uppercase"
                    style={{ color: rank.current.color }}
                  >
                    {rank.current.tier}
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-black/5 text-[#4B5563]">
                    {lifetime.rankPoints.toLocaleString()} RP
                  </span>
                </div>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {rank.next
                    ? `${rank.next.minPoints - lifetime.rankPoints} RP to ${rank.next.tier}`
                    : 'Highest seasonal rank achieved'}
                </p>
                <div className="mt-2 w-48 sm:w-56 h-2 rounded-full bg-black/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.round(rank.progress * 100)}%`,
                      backgroundColor: rank.current.color,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:border-l sm:border-black/10 sm:pl-4">
              <div className="text-center px-2.5 py-1.5 rounded-lg bg-white border border-black/10">
                <div className="font-mono-num text-lg font-bold text-[#F04E37]">
                  {lifetime.winStreak}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Streak
                </div>
              </div>
              <div className="text-center px-2.5 py-1.5 rounded-lg bg-white border border-black/10">
                <div className="font-mono-num text-lg font-bold text-[#181C22]">
                  {lifetime.bestStreak}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Best
                </div>
              </div>
              <div className="text-center px-2.5 py-1.5 rounded-lg bg-white border border-black/10">
                <div className="font-mono-num text-lg font-bold text-[#0D9B72]">
                  {lifetime.unlockedBadges.length}/{PILOT_BADGES.length}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Badges
                </div>
              </div>
            </div>
          </div>

          {/* Rank Ladder Strip */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mb-2">
              Seasonal Tiers
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {RANK_TIERS.map((tier) => {
                const reached = lifetime.rankPoints >= tier.minPoints;
                const isCurrent = rank.current.tier === tier.tier;
                return (
                  <div
                    key={tier.tier}
                    className={`rounded-lg px-2 py-2 border text-center transition ${
                      isCurrent
                        ? 'bg-[#181C22] text-white border-[#181C22]'
                        : reached
                          ? 'bg-white border-black/15 text-[#181C22]'
                          : 'bg-[#F5F3EE] border-black/5 text-[#9CA3AF]'
                    }`}
                  >
                    <div
                      className="text-[11px] font-bold uppercase tracking-wide truncate"
                      style={!isCurrent && reached ? { color: tier.color } : undefined}
                    >
                      {tier.tier}
                    </div>
                    <div className="font-mono-num text-[10px] opacity-75 mt-0.5">
                      {tier.minPoints}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Badges Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Pilot Badges · Equipped:{' '}
                <span className="text-[#181C22]">{activeBadge?.name ?? 'None'}</span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PILOT_BADGES.map((badge) => {
                const unlocked = unlockedSet.has(badge.id);
                const equipped = lifetime.equippedBadge === badge.id;
                return (
                  <button
                    key={badge.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onEquipBadge(badge.id)}
                    className={`text-left rounded-xl p-3 border transition flex items-center justify-between gap-3 ${
                      equipped
                        ? 'bg-[#181C22] text-white border-[#181C22] shadow-sm cursor-pointer'
                        : unlocked
                          ? 'bg-white hover:bg-[#FAF9F6] border-black/12 text-[#181C22] cursor-pointer'
                          : 'bg-[#F5F3EE] border-black/5 text-[#9CA3AF] opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: equipped
                            ? 'rgba(255,255,255,0.12)'
                            : unlocked
                              ? `${badge.color}18`
                              : 'rgba(0,0,0,0.04)',
                          borderColor: equipped
                            ? 'rgba(255,255,255,0.18)'
                            : 'rgba(0,0,0,0.08)',
                        }}
                      >
                        <BadgeGlyph badgeId={badge.id} color={unlocked ? badge.color : '#9CA3AF'} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{badge.name}</div>
                        <div
                          className={`text-[11px] truncate ${
                            equipped ? 'text-white/70' : 'text-[#6B7280]'
                          }`}
                        >
                          {badge.description}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-[10px] font-bold uppercase tracking-wider">
                      {equipped ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/15 text-white">
                          <Check className="w-3 h-3" /> Equipped
                        </span>
                      ) : unlocked ? (
                        <span className="px-2 py-1 rounded-md bg-black/5 text-[#181C22]">
                          Equip
                        </span>
                      ) : (
                        <span className="px-2 py-1 rounded-md bg-black/5 text-[#9CA3AF]">
                          Locked
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
