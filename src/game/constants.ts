import type {
  AbilityType,
  ArenaPreset,
  BossId,
  Bunker,
  GameMode,
  TeamConfig,
  WeaponClass,
} from './types.ts';

// Wide arena with top-vs-bottom squad orientation
export const WORLD_WIDTH = 1480;
export const WORLD_HEIGHT = 960;
export const CTF_WORLD_WIDTH = WORLD_WIDTH * 4;
export const CTF_WORLD_HEIGHT = WORLD_HEIGHT * 4;
export const CTF_TARGET_SCORE = 50;
export const ARENA_MARGIN = 30;

export function getWorldDimensions(gameMode: GameMode): { width: number; height: number } {
  return gameMode === 'ctf'
    ? { width: CTF_WORLD_WIDTH, height: CTF_WORLD_HEIGHT }
    : { width: WORLD_WIDTH, height: WORLD_HEIGHT };
}

export const TEAM_PALETTE: TeamConfig[] = [
  {
    id: 'cobalt',
    name: 'Cobalt',
    color: '#1D63ED',
    dark: '#123F9B',
    light: '#74A4FA',
    symbol: 'diamond',
    letter: 'A',
  },
  {
    id: 'coral',
    name: 'Coral',
    color: '#F04E37',
    dark: '#A82B19',
    light: '#F89A8B',
    symbol: 'triangle',
    letter: 'B',
  },
  {
    id: 'jade',
    name: 'Jade',
    color: '#0D9B72',
    dark: '#06664A',
    light: '#64CFAF',
    symbol: 'hex',
    letter: 'C',
  },
  {
    id: 'amber',
    name: 'Amber',
    color: '#E58A0E',
    dark: '#9D5B00',
    light: '#F6C06B',
    symbol: 'square',
    letter: 'D',
  },
  {
    id: 'plum',
    name: 'Plum',
    color: '#8842D5',
    dark: '#582094',
    light: '#C293F2',
    symbol: 'circle',
    letter: 'E',
  },
  {
    id: 'teal',
    name: 'Cyan',
    color: '#0C8FB0',
    dark: '#065C73',
    light: '#67C6DF',
    symbol: 'cross',
    letter: 'F',
  },
  {
    id: 'rose',
    name: 'Berry',
    color: '#D63372',
    dark: '#8F1948',
    light: '#EF85AE',
    symbol: 'diamond',
    letter: 'G',
  },
  {
    id: 'olive',
    name: 'Lime',
    color: '#5B9A1B',
    dark: '#38640C',
    light: '#9ED16B',
    symbol: 'triangle',
    letter: 'H',
  },
];

export const CALLSIGNS = [
  'Kestrel', 'Viper', 'Osprey', 'Finch', 'Mantis', 'Wren', 'Hornet', 'Swift',
  'Talon', 'Bramble', 'Cinder', 'Pebble', 'Quarry', 'Rook', 'Sable', 'Tundra',
  'Vesper', 'Zephyr', 'Beacon', 'Cipher', 'Dagger', 'Ember', 'Falcon', 'Gale',
  'Harbor', 'Iris', 'Jolt', 'Kite', 'Lark', 'Mica', 'Nova', 'Orbit',
];

export const PHYSICS = {
  DRONE_RADIUS: 18,
  PLAYER_MAX_HP: 1000,
  AI_MAX_HP: 1000,
  MAX_SPEED: 315,
  ACCEL: 2200,
  DRAG: 7.4,
  DASH_SPEED: 780,
  DASH_DURATION: 0.16,
  DASH_COOLDOWN: 2.0,

  MAX_AMMO: 18,
  FIRE_INTERVAL: 0.125,
  RELOAD_DURATION: 1.0,
  BULLET_SPEED: 910,
  BULLET_RADIUS: 5.8,
  BULLET_DAMAGE: 175,
  BULLET_LIFE: 1.35,
  SPREAD_BASE: 0.03,

  SPLIT_DURATION: 3.0,
  END_ROUND_PAUSE: 1.15,
};

// Area of 1/4 of the standard screen (1480x960) reshaped into a circle: sqrt((W * H) / (4 * PI)) ≈ 336px
export const SECONDARY_ABILITY_RADIUS = Math.round(
  Math.sqrt((WORLD_WIDTH * WORLD_HEIGHT) / (4 * Math.PI))
);
export const EMP_COOLDOWN = 5.0;
export const EMP_DURATION = 4.0;
export const EMP_SLOW_MULT = 0.75; // 25% slow
export const PAINT_BOMB_DAMAGE = 400;

export const AEGIS_COOLDOWN = 6.0;
export const AEGIS_SHIELD_GAIN = 380;
export const AEGIS_HEAL_AMOUNT = 120;
export const AEGIS_BURST_DAMAGE = 220;
export const AEGIS_RADIUS = Math.round(SECONDARY_ABILITY_RADIUS * 0.72);

export const RAIL_AOE_COOLDOWN = 5.0;
export const RAIL_AOE_RADIUS = 96;
export const RAIL_AOE_MIN_DAMAGE = 750;
export const RAIL_AOE_MAX_DAMAGE = 1000;
export const RAIL_AOE_DAMAGE = RAIL_AOE_MAX_DAMAGE;

export function rollRailAoeDamage(): number {
  return Math.floor(
    RAIL_AOE_MIN_DAMAGE + Math.random() * (RAIL_AOE_MAX_DAMAGE - RAIL_AOE_MIN_DAMAGE + 1)
  );
}

export interface WeaponSpec {
  id: WeaponClass;
  name: string;
  shortDesc: string;
  maxAmmo: number;
  fireInterval: number;
  reloadDuration: number;
  bulletSpeed: number;
  bulletRadius: number;
  damage: number;
  pellets: number;
  pelletSpread: number;
  parallelBarrels?: boolean;
  baseSpread: number;
  bulletLife: number;
  turfScale: number;
  advantages: string[];
  disadvantages: string[];
}

export const WEAPON_SPECS: Record<WeaponClass, WeaponSpec> = {
  blaster: {
    id: 'blaster',
    name: 'Pulse Blaster',
    shortDesc: '1 bullet · 175 damage',
    maxAmmo: 18,
    fireInterval: 0.125,
    reloadDuration: 1.0,
    bulletSpeed: 920,
    bulletRadius: 5.8,
    damage: 175,
    pellets: 1,
    pelletSpread: 0,
    baseSpread: 0.03,
    bulletLife: 1.35,
    turfScale: 1.0,
    advantages: [
      'Balanced, reliable 175 damage per shot',
      'Fast continuous fire rate & 18-round mag',
      'Keeps full Secondary Ability (Right-Click / E)',
    ],
    disadvantages: [
      'No built-in AoE or splash damage',
      'Single narrow projectile requires precise aim',
    ],
  },
  scatter: {
    id: 'scatter',
    name: 'Tri-Scatter',
    shortDesc: '3 bullets at once · 125 damage each',
    maxAmmo: 12,
    fireInterval: 0.28,
    reloadDuration: 1.15,
    bulletSpeed: 820,
    bulletRadius: 5.3,
    damage: 125,
    pellets: 3,
    pelletSpread: 0.14,
    baseSpread: 0.04,
    bulletLife: 0.88,
    turfScale: 1.15,
    advantages: [
      'Fires 3 bullets at once for wide spread',
      'Strong close-range burst & fast turf painting',
      'Keeps full Secondary Ability (Right-Click / E)',
    ],
    disadvantages: [
      'Lower damage per bullet (125 dmg each)',
      'Shorter range & slower fire rate',
    ],
  },
  rail: {
    id: 'rail',
    name: 'Rail Marker',
    shortDesc: '75 dmg continuous · 750–1000 AoE (5s)',
    maxAmmo: 20,
    fireInterval: 0.14,
    reloadDuration: 1.05,
    bulletSpeed: 1250,
    bulletRadius: 5.0,
    damage: 75,
    pellets: 1,
    pelletSpread: 0,
    baseSpread: 0.015,
    bulletLife: 1.15,
    turfScale: 0.85,
    advantages: [
      'Massive 750–1000 random RMB AoE (5s CD)',
      'Fast, pinpoint continuous left-click stream',
      'Crushes clustered enemies & controls zones',
    ],
    disadvantages: [
      'Weak left-click bullet damage (75 dmg)',
      'Locks out Secondary Ability (uses Right-Click)',
    ],
  },
  twinhose: {
    id: 'twinhose',
    name: 'Twin Hose',
    shortDesc: '2 parallel streams · 85 dmg each · rapid fire',
    maxAmmo: 24,
    fireInterval: 0.095,
    reloadDuration: 1.05,
    bulletSpeed: 900,
    bulletRadius: 5.1,
    damage: 85,
    pellets: 2,
    pelletSpread: 0,
    parallelBarrels: true,
    baseSpread: 0.035,
    bulletLife: 1.15,
    turfScale: 1.25,
    advantages: [
      'Rapid-fire twin parallel paint streams (170 burst/tick)',
      'Highest turf painting coverage & 24-round mag',
      'Keeps full Secondary Ability (Right-Click / E)',
    ],
    disadvantages: [
      'Drains ammo rapidly during sustained fire',
      'Shorter effective range than Pulse or Rail',
    ],
  },
};

export const WEAPON_LIST: WeaponSpec[] = [
  WEAPON_SPECS.blaster,
  WEAPON_SPECS.scatter,
  WEAPON_SPECS.rail,
  WEAPON_SPECS.twinhose,
];

export interface AbilitySpec {
  id: AbilityType;
  name: string;
  shortDesc: string;
  cooldown: number;
}

export const ABILITY_SPECS: Record<AbilityType, AbilitySpec> = {
  paint_bomb: {
    id: 'paint_bomb',
    name: 'Paint Bomb',
    shortDesc: '400 dmg · ¼-screen blast',
    cooldown: 8.0,
  },
  emp_pulse: {
    id: 'emp_pulse',
    name: 'EMP Aura',
    shortDesc: '4s 25% slow · 5s CD · ¼-screen',
    cooldown: EMP_COOLDOWN,
  },
  aegis_surge: {
    id: 'aegis_surge',
    name: 'Aegis Surge',
    shortDesc: '+380 Shield · +120 HP · 220 shockwave',
    cooldown: AEGIS_COOLDOWN,
  },
};

export const ABILITY_LIST: AbilitySpec[] = [
  ABILITY_SPECS.paint_bomb,
  ABILITY_SPECS.emp_pulse,
  ABILITY_SPECS.aegis_surge,
];

export interface BossEncounterSpec {
  id: BossId;
  name: string;
  subtitle: string;
  description: string;
  rewardCoins: number;
  exBonus: number;
  rpBonus: number;
  bossHp: number;
  bossShield: number;
  twinCount: 1 | 2;
  minionLimit: number;
  difficultyLabel: string;
  accentColor: string;
}

export const BOSS_ENCOUNTERS: Record<BossId, BossEncounterSpec> = {
  colossus: {
    id: 'colossus',
    name: 'Obsidian Colossus',
    subtitle: 'Armored Juggernaut · Phase 2 Guard',
    description: 'Massive dreadnought firing spiral rings, mortar Paint Bombs, and summoning Phase 2 escorts.',
    rewardCoins: 95,
    exBonus: 80,
    rpBonus: 180,
    bossHp: 16000,
    bossShield: 2000,
    twinCount: 1,
    minionLimit: 2,
    difficultyLabel: 'Very Hard',
    accentColor: '#F04E37',
  },
  valkyries: {
    id: 'valkyries',
    name: 'Valkyrie Leaders',
    subtitle: 'Twin Hose & Aegis Commanders',
    description: 'Agile Twin Hose & Aegis Surge Boss Leaders dueling at the head of each squad.',
    rewardCoins: 105,
    exBonus: 100,
    rpBonus: 220,
    bossHp: 13500,
    bossShield: 1800,
    twinCount: 1,
    minionLimit: 2,
    difficultyLabel: 'Brutal',
    accentColor: '#8842D5',
  },
  sovereign: {
    id: 'sovereign',
    name: 'Sovereign Apex',
    subtitle: '3-Phase Endgame Dreadnought',
    description: 'Relentless 3-phase apex boss combining spiral volleys, EMP pulses, Rail locks, and elite escorts.',
    rewardCoins: 120,
    exBonus: 140,
    rpBonus: 280,
    bossHp: 24000,
    bossShield: 3000,
    twinCount: 1,
    minionLimit: 3,
    difficultyLabel: 'Extreme',
    accentColor: '#DC2626',
  },
};

export const BOSS_LIST: BossEncounterSpec[] = [
  BOSS_ENCOUNTERS.colossus,
  BOSS_ENCOUNTERS.valkyries,
  BOSS_ENCOUNTERS.sovereign,
];

// Wide speedball arenas with mirrored Top vs Bottom spawns (1480 x 960)
export const ARENA_PRESETS: ArenaPreset[] = [
  {
    id: 'courtyard',
    name: 'Courtyard',
    description: 'Wide top-vs-bottom lanes with a central diamond fortress.',
    bunkers: [
      { id: 'c-main', x: 688, y: 428, w: 104, h: 104, radius: 18, height: 14, style: 'center' },
      { id: 'left-mid', x: 240, y: 410, w: 54, h: 140, radius: 12, height: 12, style: 'wall' },
      { id: 'right-mid', x: 1186, y: 410, w: 54, h: 140, radius: 12, height: 12, style: 'wall' },
      { id: 't-left', x: 380, y: 248, w: 156, h: 48, radius: 12, height: 12, style: 'wall' },
      { id: 't-right', x: 944, y: 248, w: 156, h: 48, radius: 12, height: 12, style: 'wall' },
      { id: 'b-left', x: 380, y: 664, w: 156, h: 48, radius: 12, height: 12, style: 'wall' },
      { id: 'b-right', x: 944, y: 664, w: 156, h: 48, radius: 12, height: 12, style: 'wall' },
      { id: 't-front', x: 700, y: 170, w: 80, h: 44, radius: 10, height: 10, style: 'box' },
      { id: 'b-front', x: 700, y: 746, w: 80, h: 44, radius: 10, height: 10, style: 'box' },
      { id: 'mt-l', x: 500, y: 344, w: 52, h: 52, radius: 11, height: 10, style: 'box' },
      { id: 'mt-r', x: 928, y: 344, w: 52, h: 52, radius: 11, height: 10, style: 'box' },
      { id: 'mb-l', x: 500, y: 564, w: 52, h: 52, radius: 11, height: 10, style: 'box' },
      { id: 'mb-r', x: 928, y: 564, w: 52, h: 52, radius: 11, height: 10, style: 'box' },
    ],
    movingBunkers: [
      { id: 'cy-mv-l', baseX: 375, baseY: 454, w: 84, h: 52, radius: 12, height: 13, axis: 'x', amp: 80, speed: 1.15, phase: 0 },
      { id: 'cy-mv-r', baseX: 1021, baseY: 454, w: 84, h: 52, radius: 12, height: 13, axis: 'x', amp: 80, speed: 1.15, phase: Math.PI },
    ],
    boostPads: [
      { id: 'cy-bp-l', x: 145, y: 480, radius: 26, dirX: 1, dirY: 0 },
      { id: 'cy-bp-r', x: 1335, y: 480, radius: 26, dirX: -1, dirY: 0 },
    ],
  },
  {
    id: 'crossfire',
    name: 'Crossfire',
    description: 'Wide flanking corridors with intersecting center walls.',
    bunkers: [
      { id: 'cx-l', x: 520, y: 448, w: 148, h: 64, radius: 12, height: 13, style: 'center' },
      { id: 'cx-r', x: 812, y: 448, w: 148, h: 64, radius: 12, height: 13, style: 'center' },
      { id: 'cx-t', x: 710, y: 274, w: 60, h: 128, radius: 12, height: 13, style: 'wall' },
      { id: 'cx-b', x: 710, y: 558, w: 60, h: 128, radius: 12, height: 13, style: 'wall' },
      { id: 'fl-t', x: 200, y: 230, w: 164, h: 50, radius: 12, height: 12, style: 'wall' },
      { id: 'fr-t', x: 1116, y: 230, w: 164, h: 50, radius: 12, height: 12, style: 'wall' },
      { id: 'fl-b', x: 200, y: 680, w: 164, h: 50, radius: 12, height: 12, style: 'wall' },
      { id: 'fr-b', x: 1116, y: 680, w: 164, h: 50, radius: 12, height: 12, style: 'wall' },
      { id: 'mid-l', x: 240, y: 420, w: 54, h: 120, radius: 12, height: 12, style: 'wall' },
      { id: 'mid-r', x: 1186, y: 420, w: 54, h: 120, radius: 12, height: 12, style: 'wall' },
    ],
    movingBunkers: [
      { id: 'cf-mv-l', baseX: 400, baseY: 454, w: 54, h: 52, radius: 12, height: 12, axis: 'y', amp: 95, speed: 1.25, phase: 0 },
      { id: 'cf-mv-r', baseX: 1026, baseY: 454, w: 54, h: 52, radius: 12, height: 12, axis: 'y', amp: 95, speed: 1.25, phase: Math.PI },
    ],
    boostPads: [
      { id: 'cf-bp-t', x: 132, y: 480, radius: 26, dirX: 1, dirY: 0 },
      { id: 'cf-bp-b', x: 1348, y: 480, radius: 26, dirX: -1, dirY: 0 },
    ],
  },
  {
    id: 'pillars',
    name: 'Pillars',
    description: 'Open wide sightlines with rhythmic round-edged concrete blocks.',
    bunkers: [
      { id: 'p-1', x: 260, y: 230, w: 74, h: 74, radius: 22, height: 14, style: 'box' },
      { id: 'p-2', x: 1146, y: 230, w: 74, h: 74, radius: 22, height: 14, style: 'box' },
      { id: 'p-3', x: 260, y: 656, w: 74, h: 74, radius: 22, height: 14, style: 'box' },
      { id: 'p-4', x: 1146, y: 656, w: 74, h: 74, radius: 22, height: 14, style: 'box' },
      { id: 'p-5', x: 540, y: 443, w: 74, h: 74, radius: 22, height: 14, style: 'center' },
      { id: 'p-6', x: 866, y: 443, w: 74, h: 74, radius: 22, height: 14, style: 'center' },
      { id: 'p-7', x: 703, y: 280, w: 74, h: 74, radius: 22, height: 14, style: 'box' },
      { id: 'p-8', x: 703, y: 606, w: 74, h: 74, radius: 22, height: 14, style: 'box' },
      { id: 'p-9', x: 420, y: 210, w: 126, h: 42, radius: 11, height: 11, style: 'wall' },
      { id: 'p-10', x: 934, y: 210, w: 126, h: 42, radius: 11, height: 11, style: 'wall' },
      { id: 'p-11', x: 420, y: 708, w: 126, h: 42, radius: 11, height: 11, style: 'wall' },
      { id: 'p-12', x: 934, y: 708, w: 126, h: 42, radius: 11, height: 11, style: 'wall' },
    ],
    movingBunkers: [
      { id: 'pl-mv-c', baseX: 703, baseY: 443, w: 74, h: 74, radius: 18, height: 14, axis: 'x', amp: 70, speed: 1.3, phase: 0 },
    ],
    boostPads: [
      { id: 'pl-bp-l', x: 370, y: 480, radius: 26, dirX: 0, dirY: 0 },
      { id: 'pl-bp-r', x: 1110, y: 480, radius: 26, dirX: 0, dirY: 0 },
    ],
  },
  {
    id: 'foundry',
    name: 'Foundry',
    description: 'Twin flank bridges framing three central blast shields.',
    bunkers: [
      { id: 'fd-c', x: 695, y: 435, w: 90, h: 90, radius: 16, height: 14, style: 'center' },
      { id: 'fd-l', x: 380, y: 435, w: 90, h: 90, radius: 16, height: 14, style: 'center' },
      { id: 'fd-r', x: 1010, y: 435, w: 90, h: 90, radius: 16, height: 14, style: 'center' },
      { id: 'fd-t1', x: 220, y: 220, w: 180, h: 48, radius: 12, height: 12, style: 'wall' },
      { id: 'fd-t2', x: 1080, y: 220, w: 180, h: 48, radius: 12, height: 12, style: 'wall' },
      { id: 'fd-b1', x: 220, y: 692, w: 180, h: 48, radius: 12, height: 12, style: 'wall' },
      { id: 'fd-b2', x: 1080, y: 692, w: 180, h: 48, radius: 12, height: 12, style: 'wall' },
      { id: 'fd-m1', x: 546, y: 266, w: 56, h: 96, radius: 12, height: 12, style: 'box' },
      { id: 'fd-m2', x: 878, y: 266, w: 56, h: 96, radius: 12, height: 12, style: 'box' },
      { id: 'fd-m3', x: 546, y: 598, w: 56, h: 96, radius: 12, height: 12, style: 'box' },
      { id: 'fd-m4', x: 878, y: 598, w: 56, h: 96, radius: 12, height: 12, style: 'box' },
    ],
    movingBunkers: [
      { id: 'fd-mv-l', baseX: 210, baseY: 452, w: 68, h: 56, radius: 12, height: 12, axis: 'y', amp: 100, speed: 1.35, phase: 0 },
      { id: 'fd-mv-r', baseX: 1202, baseY: 452, w: 68, h: 56, radius: 12, height: 12, axis: 'y', amp: 100, speed: 1.35, phase: Math.PI },
    ],
    boostPads: [
      { id: 'fd-bp-l', x: 565, y: 480, radius: 26, dirX: 0, dirY: 0 },
      { id: 'fd-bp-r', x: 915, y: 480, radius: 26, dirX: 0, dirY: 0 },
    ],
  },
  {
    id: 'atrium',
    name: 'Atrium',
    description: 'Fast open middle ring surrounded by corner bunkers.',
    bunkers: [
      { id: 'at-t', x: 640, y: 310, w: 200, h: 44, radius: 12, height: 13, style: 'center' },
      { id: 'at-b', x: 640, y: 606, w: 200, h: 44, radius: 12, height: 13, style: 'center' },
      { id: 'at-l', x: 420, y: 400, w: 46, h: 160, radius: 12, height: 13, style: 'wall' },
      { id: 'at-r', x: 1014, y: 400, w: 46, h: 160, radius: 12, height: 13, style: 'wall' },
      { id: 'at-c1', x: 196, y: 220, w: 84, h: 84, radius: 18, height: 12, style: 'box' },
      { id: 'at-c2', x: 1200, y: 220, w: 84, h: 84, radius: 18, height: 12, style: 'box' },
      { id: 'at-c3', x: 196, y: 656, w: 84, h: 84, radius: 18, height: 12, style: 'box' },
      { id: 'at-c4', x: 1200, y: 656, w: 84, h: 84, radius: 18, height: 12, style: 'box' },
    ],
    movingBunkers: [
      { id: 'at-mv-l', baseX: 540, baseY: 452, w: 58, h: 56, radius: 12, height: 13, axis: 'x', amp: 60, speed: 1.4, phase: 0 },
      { id: 'at-mv-r', baseX: 882, baseY: 452, w: 58, h: 56, radius: 12, height: 13, axis: 'x', amp: 60, speed: 1.4, phase: Math.PI },
    ],
    boostPads: [
      { id: 'at-bp-l', x: 255, y: 480, radius: 26, dirX: 1, dirY: 0 },
      { id: 'at-bp-r', x: 1225, y: 480, radius: 26, dirX: -1, dirY: 0 },
    ],
  },
];

export function scaleArenaForMode(preset: ArenaPreset, gameMode: GameMode): ArenaPreset {
  if (gameMode !== 'ctf') return preset;

  const s = 3.5;
  const cx = CTF_WORLD_WIDTH * 0.5;
  const cy = CTF_WORLD_HEIGHT * 0.5;
  const teamAFlagY = CTF_WORLD_HEIGHT - 180;
  const teamBFlagY = 180;

  const overlapsPoint = (bx: number, by: number, bw: number, bh: number, px: number, py: number, pad: number) =>
    px >= bx - pad && px <= bx + bw + pad && py >= by - pad && py <= by + bh + pad;

  const scaledBunkers: Bunker[] = [];
  for (const b of preset.bunkers) {
    const nw = Math.round(b.w * 1.8);
    const nh = Math.round(b.h * 1.8);
    const nx = Math.round((b.x + b.w * 0.5) * s - nw * 0.5);
    const ny = Math.round((b.y + b.h * 0.5) * s - nh * 0.5);

    // Keep the center +1 flag and both +5 home flags clear; turn blocking center cover into flanking twin pillars
    if (overlapsPoint(nx, ny, nw, nh, cx, cy, 96)) {
      const flankW = Math.min(nw, 96);
      const flankH = Math.min(nh, 110);
      scaledBunkers.push(
        {
          ...b,
          id: `${b.id}-fl`,
          x: Math.round(cx - 210 - flankW * 0.5),
          y: Math.round(cy - flankH * 0.5),
          w: flankW,
          h: flankH,
          radius: Math.round(b.radius * 1.3),
        },
        {
          ...b,
          id: `${b.id}-fr`,
          x: Math.round(cx + 210 - flankW * 0.5),
          y: Math.round(cy - flankH * 0.5),
          w: flankW,
          h: flankH,
          radius: Math.round(b.radius * 1.3),
        }
      );
      continue;
    }

    if (
      overlapsPoint(nx, ny, nw, nh, cx, teamAFlagY, 108) ||
      overlapsPoint(nx, ny, nw, nh, cx, teamBFlagY, 108)
    ) {
      continue;
    }

    scaledBunkers.push({
      ...b,
      x: nx,
      y: ny,
      w: nw,
      h: nh,
      radius: Math.round(b.radius * 1.35),
      height: Math.round(b.height * 1.15),
    });
  }

  // Add subtle front guard bunkers near each base flag for fair tactical cover
  scaledBunkers.push(
    {
      id: 'ctf-guard-t',
      x: Math.round(cx - 88),
      y: 340,
      w: 176,
      h: 44,
      radius: 14,
      height: 14,
      style: 'wall',
    },
    {
      id: 'ctf-guard-b',
      x: Math.round(cx - 88),
      y: CTF_WORLD_HEIGHT - 384,
      w: 176,
      h: 44,
      radius: 14,
      height: 14,
      style: 'wall',
    }
  );

  const scaledMoving = preset.movingBunkers
    .filter((mb) => {
      const mx = mb.baseX * s;
      const my = mb.baseY * s;
      const nearMid = Math.hypot(mx - cx, my - cy) < 160;
      return !nearMid;
    })
    .map((mb) => ({
      ...mb,
      baseX: Math.round(mb.baseX * s),
      baseY: Math.round(mb.baseY * s),
      w: Math.round(mb.w * 1.6),
      h: Math.round(mb.h * 1.6),
      amp: Math.round(mb.amp * s),
      radius: Math.round(mb.radius * 1.25),
    }));

  const scaledPads = [
    ...preset.boostPads.map((p) => ({
      ...p,
      x: Math.round(p.x * s),
      y: Math.round(p.y * s),
      radius: Math.round(p.radius * 1.15),
    })),
    { id: 'ctf-hw-bl', x: 660, y: 1420, radius: 30, dirX: 0, dirY: -1 },
    { id: 'ctf-hw-br', x: CTF_WORLD_WIDTH - 660, y: 1420, radius: 30, dirX: 0, dirY: -1 },
    { id: 'ctf-hw-tl', x: 660, y: 500, radius: 30, dirX: 0, dirY: 1 },
    { id: 'ctf-hw-tr', x: CTF_WORLD_WIDTH - 660, y: 500, radius: 30, dirX: 0, dirY: 1 },
  ];

  return {
    ...preset,
    bunkers: scaledBunkers,
    movingBunkers: scaledMoving,
    boostPads: scaledPads,
  };
}

export function getMovingBunkersAt(preset: ArenaPreset, t: number): Bunker[] {
  return preset.movingBunkers.map((mb) => {
    const offset = Math.sin(t * mb.speed + mb.phase) * mb.amp;
    return {
      id: mb.id,
      x: mb.axis === 'x' ? mb.baseX + offset : mb.baseX,
      y: mb.axis === 'y' ? mb.baseY + offset : mb.baseY,
      w: mb.w,
      h: mb.h,
      radius: mb.radius,
      height: mb.height,
      style: 'center',
    };
  });
}

export const TURF_CELL = 40;
export const TURF_COLS = Math.ceil(WORLD_WIDTH / TURF_CELL);
export const TURF_ROWS = Math.ceil(WORLD_HEIGHT / TURF_CELL);

export const COIN_REWARDS = {
  MATCH_COMPLETE: 10,
};

export const EX_REWARDS = {
  ROUND_WIN: 10,
  LAST_STANDING_BONUS: 50,
  EX_PER_LEVEL: 100,
  MAX_LEVEL: 1000,
  LEVELS_PER_FREE_GEAR: 10,
};

export const STORAGE_KEY = 'splitshot_lifetime_stats_v1';
export const LOADOUT_STORAGE_KEY = 'splitshot_loadout_v1';
export const UNLOCKS_STORAGE_KEY = 'splitshot_unlocks_v1';
export const COINS_STORAGE_KEY = 'splitshot_coins_v1';
export const EX_STORAGE_KEY = 'splitshot_ex_v1';
export const FREE_GEAR_TOKENS_USED_KEY = 'splitshot_free_gear_tokens_used_v1';
