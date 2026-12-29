import { PHYSICS } from './constants.ts';
import type { GearCategory, GearLevels, GearState } from './types.ts';

export const GEAR_STORAGE_KEY = 'splitshot_gear_v1';
export const MAX_GEAR_TIER = 50;

export type GearRarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic';

export interface GearCategoryMeta {
  id: GearCategory;
  name: string;
  statLabel: string;
  shortStat: string;
  description: string;
  color: string;
  perPointLabel: string;
}

export interface GearItem {
  id: string;
  category: GearCategory;
  tier: number;
  name: string;
  rarity: GearRarity;
  price: number;
  totalPoints: number;
  bonusText: string;
}

export const GEAR_CATEGORIES: GearCategoryMeta[] = [
  {
    id: 'armor',
    name: 'Armor',
    statLabel: 'Defense',
    shortStat: 'DEF',
    description: 'Increases max HP and reduces incoming damage from every hit.',
    color: '#0D9B72',
    perPointLabel: '+40 HP & -0.6% dmg taken / pt',
  },
  {
    id: 'engine',
    name: 'Engine',
    statLabel: 'Overall Speed',
    shortStat: 'SPD',
    description: 'Boosts top flight speed across all terrain and game modes.',
    color: '#1D63ED',
    perPointLabel: '+2.8% top speed & +2 to ALL stats / pt',
  },
  {
    id: 'blades',
    name: 'Blades',
    statLabel: 'Control Movement Speed',
    shortStat: 'CTRL',
    description: 'Sharpens strafe acceleration, drift recovery, and turning speed.',
    color: '#8842D5',
    perPointLabel: '+1.5% handling & accel / pt',
  },
  {
    id: 'blaster',
    name: 'Blaster',
    statLabel: 'Shooter Damage',
    shortStat: 'DMG',
    description: 'Supercharges weapon projectiles and Rail Marker AoE strikes.',
    color: '#F04E37',
    perPointLabel: '+1.5% weapon damage / pt',
  },
];

export const GEAR_CATEGORY_MAP: Record<GearCategory, GearCategoryMeta> = {
  armor: GEAR_CATEGORIES[0],
  engine: GEAR_CATEGORIES[1],
  blades: GEAR_CATEGORIES[2],
  blaster: GEAR_CATEGORIES[3],
};

export const DEFAULT_GEAR_LEVELS: GearLevels = {
  armor: 0,
  engine: 0,
  blades: 0,
  blaster: 0,
};

export const DEFAULT_GEAR_STATE: GearState = {
  owned: { ...DEFAULT_GEAR_LEVELS },
  equipped: { ...DEFAULT_GEAR_LEVELS },
};

const TIER_PREFIXES = [
  'Carbon', 'Alloy', 'Reinforced', 'Ceramic', 'Polymer',
  'Titanium', 'Vector', 'Kinetic', 'Cobalt', 'Tempest',
  'Aegis', 'Flux', 'Tungsten', 'Plasma', 'Stratos',
  'Obsidian', 'Vortex', 'Hyperion', 'Aether', 'Cryo',
  'Quantum', 'Pulse', 'Nova', 'Spectre', 'Zenith',
  'Solar', 'Valkyrie', 'Chrono', 'Prism', 'Apex',
  'Nebula', 'Titan', 'Eclipse', 'Infinity', 'Radiant',
  'Omega', 'Ion', 'Storm', 'Arcane', 'Genesis',
  'Astral', 'Sovereign', 'Polaris', 'Vanguard', 'Cosmos',
  'Phoenix', 'Void', 'Overlord', 'Celestial', 'Mythic',
];

const CATEGORY_SUFFIXES: Record<GearCategory, string[]> = {
  armor: ['Shell', 'Plating', 'Bulwark', 'Carapace', 'Aegis', 'Mail', 'Chassis', 'Barrier', 'Guard', 'Bastion'],
  engine: ['Drive', 'Thruster', 'Turbine', 'Booster', 'Core', 'Reactor', 'Jet', 'Propulsor', 'Dynamo', 'Engine'],
  blades: ['Vanes', 'Rotors', 'Fins', 'Impellers', 'Wings', 'Edges', 'Props', 'Gyros', 'Fans', 'Blades'],
  blaster: ['Nozzle', 'Coil', 'Barrel', 'Emitter', 'Lance', 'Array', 'Pulse', 'Cannon', 'Focus', 'Blaster'],
};

const STOCK_NAMES: Record<GearCategory, string> = {
  armor: 'Stock Plating',
  engine: 'Stock Drive',
  blades: 'Stock Rotors',
  blaster: 'Stock Nozzle',
};

export function getGearRarity(tier: number): GearRarity {
  if (tier >= 50) return 'Mythic';
  if (tier >= 41) return 'Legendary';
  if (tier >= 31) return 'Epic';
  if (tier >= 21) return 'Rare';
  if (tier >= 11) return 'Uncommon';
  return 'Common';
}

export function getGearRarityColor(rarity: GearRarity): string {
  switch (rarity) {
    case 'Mythic':
      return '#D63372';
    case 'Legendary':
      return '#D97706';
    case 'Epic':
      return '#8842D5';
    case 'Rare':
      return '#1D63ED';
    case 'Uncommon':
      return '#0D9B72';
    default:
      return '#5B6472';
  }
}

export function getGearUpgradePrice(tier: number): number {
  if (tier <= 0) return 0;
  // Intentionally expensive Fordite curve: 2,500 F at Lv.1 up to 52,750 F at Lv.50
  return 2500 + (tier - 1) * 750 + Math.floor((tier - 1) / 5) * 1500;
}

export function clampPoints(val: unknown): number {
  const n = Math.floor(Number(val) || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, n);
}

export function getEngineAllStatBonus(engineTier: number): number {
  return clampTier(engineTier) * 2;
}

export function getEffectiveGearLevels(gear: GearLevels): GearLevels {
  const armor = clampTier(gear.armor);
  const engine = clampTier(gear.engine);
  const blades = clampTier(gear.blades);
  const blaster = clampTier(gear.blaster);
  const bonus = engine * 2;
  return {
    armor: armor + bonus,
    engine: engine + bonus,
    blades: blades + bonus,
    blaster: blaster + bonus,
  };
}

export function getGearArmorMaxHp(armorPts: number): number {
  const pts = clampPoints(armorPts);
  return PHYSICS.PLAYER_MAX_HP + pts * 40;
}

export function getGearDamageTakenMult(armorPts: number): number {
  const pts = clampPoints(armorPts);
  const basePts = Math.min(pts, MAX_GEAR_TIER);
  const bonusPts = Math.max(0, pts - MAX_GEAR_TIER);
  return Math.max(0.3, 1 - basePts * 0.006 - bonusPts * 0.002);
}

export function getGearSpeedMult(engineTier: number): number {
  const pts = clampTier(engineTier);
  // At Lv.50: 315 * (1 + 1.40) = 756 px/s (~680–756 effective with drag) ≈ 2.0s across 1480px normal arena width
  return 1 + pts * 0.028;
}

export function getGearControlMult(bladesPts: number): number {
  const pts = clampPoints(bladesPts);
  return 1 + pts * 0.015;
}

export function getGearDamageMult(blasterPts: number): number {
  const pts = clampPoints(blasterPts);
  return 1 + pts * 0.015;
}

export function formatGearBonusSummary(category: GearCategory, ptsInput: number): string {
  const pts = clampPoints(ptsInput);
  if (category === 'armor') {
    const hp = getGearArmorMaxHp(pts);
    const dr = Math.round((1 - getGearDamageTakenMult(pts)) * 1000) / 10;
    return `${hp.toLocaleString()} HP · -${dr}% dmg`;
  }
  if (category === 'engine') {
    const pct = Math.round(clampTier(pts) * 2.8 * 10) / 10;
    const allBonus = getEngineAllStatBonus(pts);
    return allBonus > 0 ? `+${pct}% speed · +${allBonus} all` : `+${pct}% top speed`;
  }
  if (category === 'blades') {
    return `+${Math.round(pts * 1.5 * 10) / 10}% control`;
  }
  return `+${Math.round(pts * 1.5 * 10) / 10}% damage`;
}

export function getGearItem(category: GearCategory, tier: number): GearItem {
  const t = clampTier(tier);
  if (t === 0) {
    return {
      id: `${category}-0`,
      category,
      tier: 0,
      name: STOCK_NAMES[category],
      rarity: 'Common',
      price: 0,
      totalPoints: 0,
      bonusText: formatGearBonusSummary(category, 0),
    };
  }
  const prefix = TIER_PREFIXES[(t - 1) % TIER_PREFIXES.length];
  const suffixes = CATEGORY_SUFFIXES[category];
  const suffix = suffixes[Math.floor((t - 1) / 5) % suffixes.length];
  const mark = `Mk.${t}`;
  return {
    id: `${category}-${t}`,
    category,
    tier: t,
    name: `${prefix} ${suffix} ${mark}`,
    rarity: getGearRarity(t),
    price: getGearUpgradePrice(t),
    totalPoints: t,
    bonusText: formatGearBonusSummary(category, t),
  };
}

export function getCategoryItems(category: GearCategory): GearItem[] {
  const list: GearItem[] = [];
  for (let t = 0; t <= MAX_GEAR_TIER; t++) {
    list.push(getGearItem(category, t));
  }
  return list;
}

export const TOTAL_GEAR_UPGRADES = MAX_GEAR_TIER * GEAR_CATEGORIES.length; // 200 total upgrades

export function clampTier(val: unknown): number {
  const n = Math.floor(Number(val) || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_GEAR_TIER, n));
}

export function sanitizeGearLevels(raw: unknown): GearLevels {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    armor: clampTier(obj.armor),
    engine: clampTier(obj.engine),
    blades: clampTier(obj.blades),
    blaster: clampTier(obj.blaster),
  };
}

export function loadGearState(): GearState {
  try {
    const raw = localStorage.getItem(GEAR_STORAGE_KEY);
    if (!raw) return { owned: { ...DEFAULT_GEAR_LEVELS }, equipped: { ...DEFAULT_GEAR_LEVELS } };
    const parsed = JSON.parse(raw) as Partial<GearState>;
    const owned = sanitizeGearLevels(parsed.owned);
    const rawEq = sanitizeGearLevels(parsed.equipped);
    const equipped: GearLevels = {
      armor: Math.min(rawEq.armor, owned.armor),
      engine: Math.min(rawEq.engine, owned.engine),
      blades: Math.min(rawEq.blades, owned.blades),
      blaster: Math.min(rawEq.blaster, owned.blaster),
    };
    return { owned, equipped };
  } catch {
    return { owned: { ...DEFAULT_GEAR_LEVELS }, equipped: { ...DEFAULT_GEAR_LEVELS } };
  }
}

export function saveGearState(state: GearState): void {
  try {
    localStorage.setItem(GEAR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function purchaseGearTier(
  category: GearCategory,
  tier: number,
  currentCoins: number,
  currentState: GearState
): { success: boolean; nextCoins: number; nextState: GearState } {
  const t = clampTier(tier);
  const ownedTier = currentState.owned[category];
  if (t !== ownedTier + 1 || t > MAX_GEAR_TIER) {
    return { success: false, nextCoins: currentCoins, nextState: currentState };
  }
  const price = getGearUpgradePrice(t);
  if (currentCoins < price) {
    return { success: false, nextCoins: currentCoins, nextState: currentState };
  }
  const nextState: GearState = {
    owned: { ...currentState.owned, [category]: t },
    equipped: { ...currentState.equipped, [category]: t },
  };
  saveGearState(nextState);
  return {
    success: true,
    nextCoins: currentCoins - price,
    nextState,
  };
}

export function claimFreeGearTier(
  category: GearCategory,
  tier: number,
  currentState: GearState
): { success: boolean; nextState: GearState } {
  const t = clampTier(tier);
  const ownedTier = currentState.owned[category];
  if (t !== ownedTier + 1 || t > MAX_GEAR_TIER) {
    return { success: false, nextState: currentState };
  }
  const nextState: GearState = {
    owned: { ...currentState.owned, [category]: t },
    equipped: { ...currentState.equipped, [category]: t },
  };
  saveGearState(nextState);
  return {
    success: true,
    nextState,
  };
}

export function equipGearTier(
  category: GearCategory,
  tier: number,
  currentState: GearState
): GearState {
  const t = clampTier(tier);
  const safeTier = Math.min(t, currentState.owned[category]);
  const nextState: GearState = {
    owned: { ...currentState.owned },
    equipped: { ...currentState.equipped, [category]: safeTier },
  };
  saveGearState(nextState);
  return nextState;
}
