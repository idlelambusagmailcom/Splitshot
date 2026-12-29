import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Crown, Flame, Loader2, LogIn, RefreshCw, Skull, Trophy, X, Zap } from 'lucide-react';
import { fetchGlobalLeaderboard, LeaderboardEntry } from '../firebase';
import { getBadgeDef, getRankInfo } from '../game/progression';

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
  currentUserId: string | null;
  isSignedIn: boolean;
  onSignIn: () => void;
}

type SortTab = 'rankPoints' | 'wins' | 'totalElims' | 'bossClears';

const SORT_TABS: Array<{ id: SortTab; label: string }> = [
  { id: 'rankPoints', label: 'Rank RP' },
  { id: 'wins', label: 'Wins' },
  { id: 'totalElims', label: 'Splats' },
  { id: 'bossClears', label: 'Boss Clears' },
];

export function LeaderboardModal({
  open,
  onClose,
  currentUserId,
  isSignedIn,
  onSignIn,
}: LeaderboardModalProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortTab>('rankPoints');

  const loadLeaderboard = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchGlobalLeaderboard();
      setEntries(list);
    } catch {
      setError('Could not load global pilot standings right now.');
    } finally {
      setLoading(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (open && isSignedIn) {
      void loadLeaderboard();
    }
  }, [open, isSignedIn, loadLeaderboard]);

  const sortedEntries = useMemo(() => {
    const copy = [...entries];
    copy.sort((a, b) => {
      const diff = b[sortBy] - a[sortBy];
      if (diff !== 0) return diff;
      if (b.rankPoints !== a.rankPoints) return b.rankPoints - a.rankPoints;
      return b.wins - a.wins;
    });
    return copy;
  }, [entries, sortBy]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-sm">
      <div className="w-full max-w-[780px] max-h-[88vh] flex flex-col bg-white rounded-2xl border border-black/15 shadow-2xl overflow-hidden text-[#181C22]">
        <div className="px-5 py-4 border-b border-black/10 flex items-center justify-between gap-3 bg-[#F6F4EF]">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight uppercase leading-none flex items-center gap-2">
              <Trophy className="w-6 h-6 text-[#F59E0B]" />
              Global Pilot Leaderboard
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              Top 50 ranked pilots synced across matches, seasonal RP, career splats, and Boss clears
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isSignedIn && (
              <button
                type="button"
                onClick={() => void loadLeaderboard()}
                disabled={loading}
                className="h-9 px-3 rounded-lg bg-white hover:bg-black/5 border border-black/10 text-xs font-semibold text-[#181C22] flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white hover:bg-black/5 border border-black/10 flex items-center justify-center text-[#181C22] transition cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sort Tabs */}
        <div className="px-5 py-3 border-b border-black/10 bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 p-1 bg-black/[0.06] rounded-lg">
            {SORT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSortBy(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  sortBy === tab.id
                    ? 'bg-[#181C22] text-white shadow-sm'
                    : 'text-[#4B5563] hover:text-[#181C22]'
                }`}
              >
                {tab.id === 'rankPoints' && <Trophy className="w-3.5 h-3.5 text-[#F59E0B]" />}
                {tab.id === 'wins' && <Crown className="w-3.5 h-3.5 text-[#1D63ED]" />}
                {tab.id === 'totalElims' && <Zap className="w-3.5 h-3.5 text-[#0D9B72]" />}
                {tab.id === 'bossClears' && <Skull className="w-3.5 h-3.5 text-[#DC2626]" />}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <span className="text-[11px] font-medium text-[#6B7280] font-mono-num">
            {isSignedIn ? `${sortedEntries.length} Pilots Listed` : 'Sign in to view'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {!isSignedIn ? (
            <div className="py-12 px-4 text-center max-w-sm mx-auto space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] border border-[#F59E0B]/30 mx-auto flex items-center justify-center">
                <Trophy className="w-6 h-6 text-[#D97706]" />
              </div>
              <h3 className="font-display text-xl font-bold text-[#181C22]">
                Sign in to Compete Globally
              </h3>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                Connect your Google account to post your Seasonal RP, Wins, Career Splats, and Boss Clears to the shared pilot leaderboard.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#181C22] hover:bg-[#272D36] text-white text-xs font-semibold transition cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google
              </button>
            </div>
          ) : loading && sortedEntries.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-[#6B7280]">
              <Loader2 className="w-6 h-6 animate-spin text-[#1D63ED]" />
              <span className="text-xs font-medium">Loading pilot standings...</span>
            </div>
          ) : error ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-xs text-[#DC2626] font-medium">{error}</p>
              <button
                type="button"
                onClick={() => void loadLeaderboard()}
                className="px-4 py-2 rounded-lg bg-[#181C22] text-white text-xs font-semibold hover:bg-[#2A303B] transition cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : sortedEntries.length === 0 ? (
            <div className="py-14 text-center space-y-1.5 text-[#6B7280]">
              <p className="text-sm font-semibold text-[#181C22]">No pilot records posted yet</p>
              <p className="text-xs">Complete a match while signed in to claim the #1 spot.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {sortedEntries.map((entry, idx) => {
                const isSelf = currentUserId !== null && entry.ownerId === currentUserId;
                const rankInfo = getRankInfo(entry.rankPoints);
                const badgeDef = getBadgeDef(entry.equippedBadge);
                const rankNum = idx + 1;
                return (
                  <div
                    key={entry.ownerId}
                    className={`rounded-xl px-3.5 py-2.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition ${
                      isSelf
                        ? 'bg-[#EFF6FF] border-[#1D63ED]/40 shadow-sm'
                        : 'bg-[#FAF9F6] border-black/10 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono-num text-xs font-extrabold shrink-0 ${
                          rankNum === 1
                            ? 'bg-[#F59E0B] text-white'
                            : rankNum === 2
                              ? 'bg-[#94A3B8] text-white'
                              : rankNum === 3
                                ? 'bg-[#B45309] text-white'
                                : 'bg-black/[0.06] text-[#4B5563]'
                        }`}
                      >
                        #{rankNum}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[#181C22] truncate max-w-[180px]">
                            {entry.callsign}
                          </span>
                          {isSelf && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#1D63ED] text-white">
                              You
                            </span>
                          )}
                          <span className="font-mono-num text-[11px] font-bold text-[#1D63ED]">
                            Lv.{entry.playerLevel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#6B7280] mt-0.5 flex-wrap">
                          <span
                            className="font-semibold"
                            style={{ color: rankInfo.current.color }}
                          >
                            {rankInfo.current.tier}
                          </span>
                          {badgeDef && (
                            <>
                              <span className="text-black/25">·</span>
                              <span className="inline-flex items-center gap-1 text-[#4B5563]">
                                <Award className="w-3 h-3" style={{ color: badgeDef.color }} />
                                {badgeDef.name}
                              </span>
                            </>
                          )}
                          {entry.bestStreak > 0 && (
                            <>
                              <span className="text-black/25">·</span>
                              <span className="inline-flex items-center gap-0.5 font-mono-num text-[#B45309]">
                                <Flame className="w-3 h-3" />
                                {entry.bestStreak}W Best
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 sm:gap-3 font-mono-num text-center shrink-0">
                      <div className="px-2 py-1 rounded-lg bg-white border border-black/8">
                        <div className="text-[9px] uppercase text-[#6B7280]">RP</div>
                        <div className={`text-xs font-bold ${sortBy === 'rankPoints' ? 'text-[#1D63ED]' : 'text-[#181C22]'}`}>
                          {entry.rankPoints.toLocaleString()}
                        </div>
                      </div>
                      <div className="px-2 py-1 rounded-lg bg-white border border-black/8">
                        <div className="text-[9px] uppercase text-[#6B7280]">Wins</div>
                        <div className={`text-xs font-bold ${sortBy === 'wins' ? 'text-[#1D63ED]' : 'text-[#181C22]'}`}>
                          {entry.wins.toLocaleString()}
                        </div>
                      </div>
                      <div className="px-2 py-1 rounded-lg bg-white border border-black/8">
                        <div className="text-[9px] uppercase text-[#6B7280]">Splats</div>
                        <div className={`text-xs font-bold ${sortBy === 'totalElims' ? 'text-[#0D9B72]' : 'text-[#181C22]'}`}>
                          {entry.totalElims.toLocaleString()}
                        </div>
                      </div>
                      <div className="px-2 py-1 rounded-lg bg-white border border-black/8">
                        <div className="text-[9px] uppercase text-[#6B7280]">Bosses</div>
                        <div className={`text-xs font-bold ${sortBy === 'bossClears' ? 'text-[#DC2626]' : 'text-[#181C22]'}`}>
                          {entry.bossClears.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
