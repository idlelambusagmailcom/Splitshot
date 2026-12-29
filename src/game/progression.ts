import { EX_REWARDS, EX_STORAGE_KEY, FREE_GEAR_TOKENS_USED_KEY, STORAGE_KEY } from './constants.ts';
import type {
  AbilityType,
  LifetimeStats,
  RankTier,
  RewardBreakdown,
  WeaponClass,
} from './types.ts';

export interface RankTierInfo {
  tier: RankTier;
  minPoints: number;
  color: string;
}

export const RANK_TIERS: RankTierInfo[] = [
  { tier: 'Rookie', minPoints: 0, color: '#94A3B8' },
  { tier: 'Bronze', minPoints: 150, color: '#D97706' },
  { tier: 'Silver', minPoints: 450, color: '#CBD5E1' },
  { tier: 'Gold', minPoints: 900, color: '#F59E0B' },
  { tier: 'Platinum', minPoints: 1600, color: '#38BDF8' },
  { tier: 'Diamond', minPoints: 2600, color: '#818CF8' },
  { tier: 'Apex', minPoints: 4000, color: '#F43F5E' },
];

export interface PilotBadgeDef {
  id: string;
  name: string;
  description: string;
  color: string;
}

export const PILOT_BADGES: PilotBadgeDef[] = [
  {
    id: 'rookie_wings',
    name: 'First Flight',
    description: 'Complete your first Splitshot match.',
    color: '#64748B',
  },
  {
    id: 'first_win',
    name: 'Split Champion',
    description: 'Claim 1st place and outlast every split.',
    color: '#F59E0B',
  },
  {
    id: 'hat_trick',
    name: 'Hot Streak',
    description: 'Reach a 3-match win streak.',
    color: '#EF4444',
  },
  {
    id: 'splat_25',
    name: 'Paint Striker',
    description: 'Score 25 career splats.',
    color: '#1D63ED',
  },
  {
    id: 'splat_100',
    name: 'Splatter Ace',
    description: 'Score 100 career splats.',
    color: '#8B5CF6',
  },
  {
    id: 'veteran_10',
    name: 'Arena Regular',
    description: 'Complete 10 matches.',
    color: '#0D9B72',
  },
  {
    id: 'collector_20',
    name: 'Hangar Curator',
    description: 'Unlock 20 drone customization parts.',
    color: '#EC4899',
  },
  {
    id: 'collector_75',
    name: 'Master Armorer',
    description: 'Unlock 75 drone customization parts.',
    color: '#10B981',
  },
  {
    id: 'rank_gold',
    name: 'Gold Division',
    description: 'Reach Gold rank tier (900 RP).',
    color: '#EAB308',
  },
  {
    id: 'rank_apex',
    name: 'Apex Sovereign',
    description: 'Reach Apex rank tier (4,000 RP).',
    color: '#F43F5E',
  },
  {
    id: 'boss_slayer',
    name: 'Boss Slayer',
    description: 'Defeat a Hard Boss Challenge encounter.',
    color: '#DC2626',
  },
];

export const VALID_BADGE_IDS = new Set(PILOT_BADGES.map((b) => b.id));

export function getRankInfo(rankPoints: number): {
  current: RankTierInfo;
  next: RankTierInfo | null;
  progress: number;
} {
  let current = RANK_TIERS[0];
  let next: RankTierInfo | null = RANK_TIERS[1] ?? null;

  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (rankPoints >= RANK_TIERS[i].minPoints) {
      current = RANK_TIERS[i];
      next = RANK_TIERS[i + 1] ?? null;
    }
  }

  const progress = next
    ? Math.max(
        0,
        Math.min(1, (rankPoints - current.minPoints) / (next.minPoints - current.minPoints))
      )
    : 1;

  return { current, next, progress };
}

export function getBadgeDef(id: string): PilotBadgeDef | undefined {
  return PILOT_BADGES.find((b) => b.id === id);
}

export function evaluateUnlockedBadges(
  stats: LifetimeStats,
  unlockedPartsCount: number
): string[] {
  const set = new Set<string>(
    (stats.unlockedBadges || []).filter((id) => VALID_BADGE_IDS.has(id))
  );
  if (stats.matchesPlayed >= 1) set.add('rookie_wings');
  if (stats.wins >= 1) set.add('first_win');
  if (stats.bestStreak >= 3) set.add('hat_trick');
  if (stats.totalElims >= 25) set.add('splat_25');
  if (stats.totalElims >= 100) set.add('splat_100');
  if (stats.matchesPlayed >= 10) set.add('veteran_10');
  if (unlockedPartsCount >= 20) set.add('collector_20');
  if (unlockedPartsCount >= 75) set.add('collector_75');
  if (stats.rankPoints >= 900) set.add('rank_gold');
  if (stats.rankPoints >= 4000) set.add('rank_apex');
  if ((stats.bossClears || 0) >= 1) set.add('boss_slayer');
  return Array.from(set);
}

export function computeMatchReward(params: {
  won: boolean;
  placement: number;
  splitsSurvived: number;
  elims: number;
  currentWinStreak: number;
}): {
  breakdown: RewardBreakdown;
  nextWinStreak: number;
} {
  const base = 10;
  let placementBonus = 0;
  if (params.won || params.placement === 1) {
    placementBonus = 600;
  } else if (params.placement === 2) {
    placementBonus = 300;
  } else if (params.placement <= 4) {
    placementBonus = 150;
  } else {
    placementBonus = Math.max(0, params.splitsSurvived) * 40;
  }

  const nextWinStreak = params.won ? params.currentWinStreak + 1 : 0;
  const streakBonus =
    params.won && params.currentWinStreak >= 1
      ? Math.min(params.currentWinStreak, 5) * 150
      : 0;

  const rankPointsEarned =
    15 +
    (params.won ? 120 : Math.max(10, params.splitsSurvived * 25)) +
    params.elims * 12;

  return {
    breakdown: {
      base,
      placementBonus,
      streakBonus,
      total: base + placementBonus + streakBonus,
      rankPointsEarned,
      newBadges: [],
    },
    nextWinStreak,
  };
}

export function createDefaultLifetimeStats(): LifetimeStats {
  return {
    matchesPlayed: 0,
    wins: 0,
    bestPlacement: null,
    totalElims: 0,
    winStreak: 0,
    bestStreak: 0,
    rankPoints: 0,
    unlockedBadges: [],
    equippedBadge: '',
    bossClears: 0,
  };
}

export function sanitizeLifetimeStats(raw: Partial<LifetimeStats> | null | undefined): LifetimeStats {
  const d = createDefaultLifetimeStats();
  if (!raw) return d;
  const unlockedBadges = Array.isArray(raw.unlockedBadges)
    ? raw.unlockedBadges.filter((id): id is string => typeof id === 'string' && VALID_BADGE_IDS.has(id))
    : [];
  const equippedBadge =
    typeof raw.equippedBadge === 'string' && unlockedBadges.includes(raw.equippedBadge)
      ? raw.equippedBadge
      : unlockedBadges[0] || '';
  return {
    matchesPlayed: Math.max(0, Math.floor(Number(raw.matchesPlayed) || 0)),
    wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
    bestPlacement: raw.bestPlacement ? Math.max(1, Math.floor(Number(raw.bestPlacement))) : null,
    totalElims: Math.max(0, Math.floor(Number(raw.totalElims) || 0)),
    winStreak: Math.max(0, Math.floor(Number(raw.winStreak) || 0)),
    bestStreak: Math.max(0, Math.floor(Number(raw.bestStreak) || 0)),
    rankPoints: Math.max(0, Math.floor(Number(raw.rankPoints) || 0)),
    unlockedBadges,
    equippedBadge,
    bossClears: Math.max(0, Math.floor(Number(raw.bossClears) || 0)),
  };
}

export function loadLifetimeStatsLocal(): LifetimeStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultLifetimeStats();
    return sanitizeLifetimeStats(JSON.parse(raw) as Partial<LifetimeStats>);
  } catch {
    return createDefaultLifetimeStats();
  }
}

export function saveLifetimeStatsLocal(stats: LifetimeStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

const COMBAT_PREFS_KEY = 'splitshot_combat_prefs_v1';

export function loadCombatPrefs(): { weaponClass: WeaponClass; abilityType: AbilityType } {
  try {
    const raw = localStorage.getItem(COMBAT_PREFS_KEY);
    if (!raw) return { weaponClass: 'blaster', abilityType: 'paint_bomb' };
    const parsed = JSON.parse(raw) as Partial<{ weaponClass: WeaponClass; abilityType: AbilityType }>;
    const weaponClass: WeaponClass =
      parsed.weaponClass === 'blaster' ||
      parsed.weaponClass === 'scatter' ||
      parsed.weaponClass === 'rail' ||
      parsed.weaponClass === 'twinhose'
        ? parsed.weaponClass
        : 'blaster';
    const abilityType: AbilityType =
      parsed.abilityType === 'paint_bomb' ||
      parsed.abilityType === 'emp_pulse' ||
      parsed.abilityType === 'aegis_surge'
        ? parsed.abilityType
        : 'paint_bomb';
    return { weaponClass, abilityType };
  } catch {
    return { weaponClass: 'blaster', abilityType: 'paint_bomb' };
  }
}

export function saveCombatPrefs(weaponClass: WeaponClass, abilityType: AbilityType): void {
  try {
    localStorage.setItem(COMBAT_PREFS_KEY, JSON.stringify({ weaponClass, abilityType }));
  } catch {
    // Ignore storage quota errors
  }
}

export interface LevelInfo {
  totalEx: number;
  level: number;
  maxLevel: number;
  isMaxLevel: boolean;
  exInLevel: number;
  exPerLevel: number;
  progress: number;
}

export function getLevelInfo(totalEx: number): LevelInfo {
  const safeTotal = Math.max(0, Math.floor(Number.isFinite(totalEx) ? totalEx : 0));
  const maxLevel = EX_REWARDS.MAX_LEVEL;
  const baseEx = EX_REWARDS.EX_PER_LEVEL; // 100
  const step = 50;

  // Cumulative EX formula for level L: totalEX required for level L = sum_{i=1}^{L-1} (baseEx + (i-1)*step)
  let level = 1;
  let accumulated = 0;
  while (level < maxLevel) {
    const needed = baseEx + (level - 1) * step;
    if (safeTotal >= accumulated + needed) {
      accumulated += needed;
      level++;
    } else {
      break;
    }
  }

  const isMaxLevel = level >= maxLevel;
  const exPerLevel = isMaxLevel ? baseEx + (maxLevel - 2) * step : baseEx + (level - 1) * step;
  const exInLevel = isMaxLevel ? exPerLevel : safeTotal - accumulated;
  const progress = isMaxLevel ? 1 : Math.max(0, Math.min(1, exInLevel / exPerLevel));

  return {
    totalEx: safeTotal,
    level,
    maxLevel,
    isMaxLevel,
    exInLevel,
    exPerLevel,
    progress,
  };
}

export function loadTotalEx(): number {
  try {
    const raw = localStorage.getItem(EX_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export const MAX_TOTAL_EX = 25024950;

export function saveTotalEx(totalEx: number): void {
  try {
    const clamped = Math.max(0, Math.min(MAX_TOTAL_EX, Math.floor(totalEx)));
    localStorage.setItem(EX_STORAGE_KEY, String(clamped));
  } catch {
    // Ignore storage quota errors
  }
}

export function awardEx(
  currentTotalEx: number,
  amount: number
): {
  nextTotalEx: number;
  prevLevel: number;
  nextLevel: number;
  leveledUp: boolean;
  levelsGained: number;
} {
  const safeCurrent = Math.max(0, Math.min(MAX_TOTAL_EX, Math.floor(Number.isFinite(currentTotalEx) ? currentTotalEx : 0)));
  const safeAmount = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  const nextTotalEx = Math.min(MAX_TOTAL_EX, safeCurrent + safeAmount);
  const prevLevel = getLevelInfo(safeCurrent).level;
  const nextLevel = getLevelInfo(nextTotalEx).level;
  const levelsGained = Math.max(0, nextLevel - prevLevel);
  saveTotalEx(nextTotalEx);
  return {
    nextTotalEx,
    prevLevel,
    nextLevel,
    leveledUp: levelsGained > 0,
    levelsGained,
  };
}

export function loadUsedFreeGearTokens(): number {
  try {
    const raw = localStorage.getItem(FREE_GEAR_TOKENS_USED_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function saveUsedFreeGearTokens(used: number): void {
  try {
    localStorage.setItem(FREE_GEAR_TOKENS_USED_KEY, String(Math.max(0, Math.floor(used))));
  } catch {
    // Ignore storage quota errors
  }
}

export function getFreeGearTokenStatus(
  level: number,
  usedTokens: number
): {
  earned: number;
  used: number;
  available: number;
  nextMilestoneLevel: number | null;
} {
  const safeLevel = Math.max(1, Math.min(EX_REWARDS.MAX_LEVEL, Math.floor(level)));
  const step = EX_REWARDS.LEVELS_PER_FREE_GEAR;
  const earned = Math.floor(safeLevel / step);
  const used = Math.max(0, Math.floor(usedTokens));
  const available = Math.max(0, earned - used);
  const nextMilestone = (earned + 1) * step;
  return {
    earned,
    used,
    available,
    nextMilestoneLevel: nextMilestone <= EX_REWARDS.MAX_LEVEL ? nextMilestone : null,
  };
}
