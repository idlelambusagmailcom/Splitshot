import {
  COINS_STORAGE_KEY,
  LOADOUT_STORAGE_KEY,
  TEAM_PALETTE,
  UNLOCKS_STORAGE_KEY,
} from './constants';
import {
  BurstOption,
  BurstStyle,
  ChassisOption,
  ChassisShape,
  CustomLoadout,
  CustomizationCategory,
  GunOption,
  GunStyle,
  ProjectileOption,
  ProjectileShape,
  ReticleOption,
  ReticleStyle,
  RotorOption,
  RotorStyle,
  StampOption,
  StampShape,
  TrailOption,
  TrailShape,
  UnlockedItemSummary,
} from './types';

export interface CategoryMeta {
  id: CustomizationCategory;
  label: string;
  description: string;
}

export const CUSTOMIZATION_CATEGORIES: CategoryMeta[] = [
  { id: 'trail', label: 'Trails', description: 'Flight wake and dash streams behind your drone.' },
  { id: 'projectile', label: 'Projectiles', description: 'Sparkling paintballs, plasma bolts, and custom tracers.' },
  { id: 'stamp', label: 'Paint Stamps', description: 'Custom shapes stamped onto the floor and bunkers.' },
  { id: 'chassis', label: 'Chassis', description: 'Drone hull silhouettes, wings, and armor trim.' },
  { id: 'rotor', label: 'Rotors', description: 'Propeller blade counts, cages, and spin rings.' },
  { id: 'gun', label: 'Paint Guns', description: 'Front-mounted barrel assemblies and nozzle finishes.' },
  { id: 'splatBurst', label: 'Splat Bursts', description: 'Elimination bursts when you take out an opponent.' },
  { id: 'reticle', label: 'Reticles', description: 'Precision aiming crosshairs and laser sight lines.' },
];

interface PaletteTheme {
  prefix: string;
  colors: string[];
  useTeam?: boolean;
}

const PALETTE_THEMES: PaletteTheme[] = [
  { prefix: 'Team Adaptive', colors: [], useTeam: true },
  { prefix: 'Solar Gold', colors: ['#F59E0B', '#FDE047', '#FB923C'] },
  { prefix: 'Electric Mint', colors: ['#10B981', '#6EE7B7', '#059669'] },
  { prefix: 'Prism Rainbow', colors: ['#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#A855F7'] },
  { prefix: 'Frost Glacier', colors: ['#38BDF8', '#E0F2FE', '#0284C7'] },
  { prefix: 'Crimson Flare', colors: ['#EF4444', '#FCA5A5', '#991B1B'] },
  { prefix: 'Ultraviolet', colors: ['#8B5CF6', '#DDD6FE', '#6D28D9'] },
  { prefix: 'Sakura Pink', colors: ['#EC4899', '#FBCFE8', '#DB2777'] },
  { prefix: 'Sunset Coral', colors: ['#FB7185', '#FDBA74', '#F43F5E'] },
  { prefix: 'Toxic Lime', colors: ['#84CC16', '#BEF264', '#4D7C0F'] },
  { prefix: 'Arctic Silver', colors: ['#E2E8F0', '#FFFFFF', '#94A3B8'] },
  { prefix: 'Obsidian Ember', colors: ['#1F2937', '#F97316', '#FACC15'] },
  { prefix: 'Deep Teal', colors: ['#14B8A6', '#99F6E4', '#0F766E'] },
  { prefix: 'Cobalt Flash', colors: ['#2563EB', '#93C5FD', '#1D4ED8'] },
];

// 1. TRAILS (14 shapes x 4 finishes = 56 options)
const TRAIL_SHAPES: Array<{ shape: TrailShape; label: string; glow: boolean; sparkle: boolean; density: number; size: number }> = [
  { shape: 'ribbon', label: 'Slipstream Ribbon', glow: false, sparkle: false, density: 1, size: 7 },
  { shape: 'sparkle', label: 'Stardust Sparkle', glow: true, sparkle: true, density: 2, size: 5.5 },
  { shape: 'bubble', label: 'Paint Bubbles', glow: false, sparkle: false, density: 1.4, size: 6.5 },
  { shape: 'star', label: 'Starlight Wake', glow: true, sparkle: true, density: 1.3, size: 6.5 },
  { shape: 'pixel', label: 'Voxel Stream', glow: false, sparkle: false, density: 1.5, size: 6 },
  { shape: 'chevron', label: 'Aero Chevrons', glow: true, sparkle: false, density: 1.2, size: 7.5 },
  { shape: 'petal', label: 'Petal Drift', glow: false, sparkle: true, density: 1.4, size: 6 },
  { shape: 'crystal', label: 'Prism Shards', glow: true, sparkle: true, density: 1.3, size: 6.5 },
  { shape: 'flame', label: 'Afterburner', glow: true, sparkle: false, density: 1.8, size: 8 },
  { shape: 'ring', label: 'Sonic Pulse', glow: true, sparkle: false, density: 0.9, size: 9 },
  { shape: 'lightning', label: 'Arc Bolts', glow: true, sparkle: true, density: 1.5, size: 6 },
  { shape: 'smoke', label: 'Cloud Vapor', glow: false, sparkle: false, density: 1.6, size: 9.5 },
  { shape: 'heart', label: 'Heart Flutter', glow: false, sparkle: true, density: 1.2, size: 6.5 },
  { shape: 'confetti', label: 'Party Ticker', glow: false, sparkle: true, density: 1.8, size: 6 },
];

export const TRAIL_OPTIONS: TrailOption[] = (() => {
  const list: TrailOption[] = [];
  const themeIndices = [0, 1, 3, 4]; // 14 * 4 = 56
  // Add varied themes per shape so all 14 themes appear richly
  TRAIL_SHAPES.forEach((sh, sIdx) => {
    themeIndices.forEach((offset, tIdx) => {
      const theme = tIdx === 0 ? PALETTE_THEMES[0] : PALETTE_THEMES[1 + ((sIdx * 3 + offset) % (PALETTE_THEMES.length - 1))];
      list.push({
        id: `trail-${sh.shape}-${tIdx}`,
        name: `${theme.useTeam ? 'Squad' : theme.prefix} ${sh.label}`,
        shape: sh.shape,
        palette: theme.colors,
        useTeamColor: Boolean(theme.useTeam),
        density: sh.density,
        size: sh.size,
        glow: sh.glow || tIdx === 2,
        sparkle: sh.sparkle || tIdx === 3,
      });
    });
  });
  return list;
})();

// 2. PROJECTILES (12 shapes x 5 variants = 60 options, >= 50)
const PROJECTILE_SHAPES: Array<{ shape: ProjectileShape; label: string; spin: boolean; baseSparkle: number }> = [
  { shape: 'orb', label: 'Paint Sphere', spin: false, baseSparkle: 0.15 },
  { shape: 'sparkOrb', label: 'Sparkle Shot', spin: true, baseSparkle: 0.95 },
  { shape: 'star', label: 'Star Comet', spin: true, baseSparkle: 0.85 },
  { shape: 'diamond', label: 'Prism Dart', spin: false, baseSparkle: 0.55 },
  { shape: 'bolt', label: 'Volt Needle', spin: false, baseSparkle: 0.75 },
  { shape: 'ring', label: 'Halo Shot', spin: true, baseSparkle: 0.5 },
  { shape: 'heart', label: 'Heart Pop', spin: false, baseSparkle: 0.65 },
  { shape: 'crescent', label: 'Crescent Wave', spin: true, baseSparkle: 0.5 },
  { shape: 'shard', label: 'Crystal Spike', spin: false, baseSparkle: 0.7 },
  { shape: 'arrow', label: 'Vector Lance', spin: false, baseSparkle: 0.4 },
  { shape: 'hex', label: 'Hex Slug', spin: true, baseSparkle: 0.45 },
  { shape: 'splash', label: 'Goo Glob', spin: true, baseSparkle: 0.35 },
];

export const PROJECTILE_OPTIONS: ProjectileOption[] = (() => {
  const list: ProjectileOption[] = [];
  PROJECTILE_SHAPES.forEach((sh, sIdx) => {
    for (let v = 0; v < 5; v++) {
      const theme = v === 0 ? PALETTE_THEMES[0] : PALETTE_THEMES[1 + ((sIdx * 2 + v * 3) % (PALETTE_THEMES.length - 1))];
      const sparkleBoost = v >= 3 ? 0.95 : sh.baseSparkle;
      list.push({
        id: `proj-${sh.shape}-${v}`,
        name: `${theme.useTeam ? 'Squad' : theme.prefix} ${sh.label}${v === 4 ? ' Nova' : ''}`,
        shape: sh.shape,
        palette: theme.colors,
        useTeamColor: Boolean(theme.useTeam),
        sparkleRate: sparkleBoost,
        sparkleColor: theme.colors[1] || '#FFFFFF',
        tailLength: v % 2 === 0 ? 22 : 30,
        glow: v >= 2 || sh.shape === 'sparkOrb',
        spin: sh.spin,
      });
    }
  });
  return list;
})();

// 3. PAINT STAMPS (28 distinct stamp shapes x 2 finishes = 56 options)
const STAMP_SHAPES: Array<{ shape: StampShape; label: string }> = [
  { shape: 'splat', label: 'Classic Splat' },
  { shape: 'star', label: 'Star Stamp' },
  { shape: 'paw', label: 'Paw Print' },
  { shape: 'crown', label: 'Royal Crown' },
  { shape: 'bolt', label: 'Lightning Bolt' },
  { shape: 'heart', label: 'Heart Mark' },
  { shape: 'skull', label: 'Skull Emblem' },
  { shape: 'target', label: 'Bullseye' },
  { shape: 'diamond', label: 'Ace Diamond' },
  { shape: 'hex', label: 'Honeycomb Hex' },
  { shape: 'moon', label: 'Crescent Moon' },
  { shape: 'clover', label: 'Four-Leaf' },
  { shape: 'flame', label: 'Flame Crest' },
  { shape: 'gear', label: 'Cogwheel' },
  { shape: 'note', label: 'Beat Note' },
  { shape: 'shuriken', label: 'Shuriken' },
  { shape: 'butterfly', label: 'Monarch' },
  { shape: 'snowflake', label: 'Frost Flake' },
  { shape: 'sunburst', label: 'Sunburst' },
  { shape: 'triangle', label: 'Delta Prism' },
  { shape: 'gem', label: 'Cut Gem' },
  { shape: 'shield', label: 'Aegis Shield' },
  { shape: 'wing', label: 'Aero Wing' },
  { shape: 'leaf', label: 'Botanic Leaf' },
  { shape: 'atom', label: 'Atom Orbit' },
  { shape: 'swirl', label: 'Paint Swirl' },
  { shape: 'cross', label: 'Plus Cross' },
  { shape: 'smiley', label: 'Happy Tag' },
];

export const STAMP_OPTIONS: StampOption[] = (() => {
  const list: StampOption[] = [];
  STAMP_SHAPES.forEach((st, idx) => {
    // Variant 0: Team adaptive crisp stamp
    list.push({
      id: `stamp-${st.shape}-0`,
      name: `${st.label}`,
      shape: st.shape,
      palette: [],
      useTeamColor: true,
      scale: 1,
      ring: idx % 3 === 0,
      droplets: 6,
    });
    // Variant 1: Thematic accented stamp with ink ring & spray
    const theme = PALETTE_THEMES[1 + (idx % (PALETTE_THEMES.length - 1))];
    list.push({
      id: `stamp-${st.shape}-1`,
      name: `${theme.prefix} ${st.label}`,
      shape: st.shape,
      palette: theme.colors,
      useTeamColor: false,
      scale: 1.15,
      ring: true,
      droplets: 9,
    });
  });
  return list;
})();

// 4. CHASSIS FRAMES (14 silhouettes x 4 finishes = 56 options)
const CHASSIS_SHAPES: Array<{ shape: ChassisShape; label: string }> = [
  { shape: 'classic', label: 'Quad Core' },
  { shape: 'hex', label: 'Hex Frame' },
  { shape: 'delta', label: 'Delta Wing' },
  { shape: 'twin', label: 'Twin Pod' },
  { shape: 'stealth', label: 'Stealth V' },
  { shape: 'halo', label: 'Ring Halo' },
  { shape: 'beetle', label: 'Carapace' },
  { shape: 'interceptor', label: 'Interceptor' },
  { shape: 'saw', label: 'Sawblade' },
  { shape: 'tristar', label: 'Tri-Star' },
  { shape: 'freighter', label: 'Armored Box' },
  { shape: 'dart', label: 'Needle Dart' },
  { shape: 'batwing', label: 'Swept Wing' },
  { shape: 'mantis', label: 'Mantis Frame' },
];

const CHASSIS_FINISHES = [
  { label: 'Porcelain', shell: '#F4F5F7', trim: '', useTeam: true, glow: false },
  { label: 'Carbon', shell: '#252A33', trim: '', useTeam: true, glow: true },
  { label: 'Titanium', shell: '#CBD5E1', trim: '#F59E0B', useTeam: false, glow: false },
  { label: 'Obsidian Gold', shell: '#181B22', trim: '#FACC15', useTeam: false, glow: true },
];

export const CHASSIS_OPTIONS: ChassisOption[] = (() => {
  const list: ChassisOption[] = [];
  CHASSIS_SHAPES.forEach((ch) => {
    CHASSIS_FINISHES.forEach((fin, fIdx) => {
      list.push({
        id: `chassis-${ch.shape}-${fIdx}`,
        name: `${fin.label} ${ch.label}`,
        shape: ch.shape,
        shellColor: fin.shell,
        trimColor: fin.trim,
        useTeamTrim: fin.useTeam,
        glowCore: fin.glow,
      });
    });
  });
  return list;
})();

// 5. ROTOR BLADES (14 styles x 4 finishes = 56 options)
const ROTOR_STYLES: Array<{ style: RotorStyle; label: string; speedMult: number }> = [
  { style: 'dual', label: 'Dual Blade', speedMult: 1 },
  { style: 'tri', label: 'Tri-Prop', speedMult: 1.05 },
  { style: 'quad', label: 'Quad Fan', speedMult: 1.1 },
  { style: 'turbine', label: 'Jet Turbine', speedMult: 1.3 },
  { style: 'haloRing', label: 'Neon Halo', speedMult: 1.15 },
  { style: 'dashedArc', label: 'Split Arc', speedMult: 1.2 },
  { style: 'starSpin', label: 'Star Rotor', speedMult: 0.95 },
  { style: 'doubleRing', label: 'Dual Gyro', speedMult: 1.1 },
  { style: 'cloverSpin', label: 'Clover Wing', speedMult: 1.0 },
  { style: 'shurikenBlade', label: 'Glaive Spin', speedMult: 1.25 },
  { style: 'pulseDisc', label: 'Pulse Disc', speedMult: 1.15 },
  { style: 'crossWire', label: 'Cross Wire', speedMult: 1.0 },
  { style: 'crescentBlade', label: 'Scythe Prop', speedMult: 1.2 },
  { style: 'hexCage', label: 'Hex Shroud', speedMult: 1.05 },
];

const ROTOR_FINISHES = [
  { label: 'Squad', blade: '#1E232B', guard: '', useTeam: true },
  { label: 'Frost', blade: '#E0F2FE', guard: '#38BDF8', useTeam: false },
  { label: 'Solar', blade: '#FEF08A', guard: '#F59E0B', useTeam: false },
  { label: 'Neon Mint', blade: '#A7F3D0', guard: '#10B981', useTeam: false },
];

export const ROTOR_OPTIONS: RotorOption[] = (() => {
  const list: RotorOption[] = [];
  ROTOR_STYLES.forEach((rt) => {
    ROTOR_FINISHES.forEach((fin, fIdx) => {
      list.push({
        id: `rotor-${rt.style}-${fIdx}`,
        name: `${fin.label} ${rt.label}`,
        style: rt.style,
        bladeColor: fin.blade,
        guardColor: fin.guard,
        useTeamGuard: fin.useTeam,
        speedMult: rt.speedMult,
      });
    });
  });
  return list;
})();

// 6. PAINT GUNS (14 styles x 4 finishes = 56 options)
const GUN_STYLES: Array<{ style: GunStyle; label: string }> = [
  { style: 'standard', label: 'Marker' },
  { style: 'twin', label: 'Twin Barrel' },
  { style: 'rail', label: 'Railgun' },
  { style: 'gatling', label: 'Rotary' },
  { style: 'trumpet', label: 'Blaster Bell' },
  { style: 'plasma', label: 'Plasma Coil' },
  { style: 'sniper', label: 'Long Barrel' },
  { style: 'heavy', label: 'Heavy Bore' },
  { style: 'prism', label: 'Prism Emitter' },
  { style: 'tesla', label: 'Tesla Prongs' },
  { style: 'bubble', label: 'Bubble Nozzle' },
  { style: 'triNozzle', label: 'Tri-Spout' },
  { style: 'needle', label: 'Needle Tip' },
  { style: 'cannon', label: 'Siege Tube' },
];

const GUN_FINISHES = [
  { label: 'Matte', body: '#232830', tip: '', useTeam: true, flash: false },
  { label: 'Chrome', body: '#CBD5E1', tip: '', useTeam: true, flash: true },
  { label: 'Gold', body: '#27272A', tip: '#F59E0B', useTeam: false, flash: true },
  { label: 'Crimson', body: '#1F2937', tip: '#EF4444', useTeam: false, flash: true },
];

export const GUN_OPTIONS: GunOption[] = (() => {
  const list: GunOption[] = [];
  GUN_STYLES.forEach((g) => {
    GUN_FINISHES.forEach((fin, fIdx) => {
      list.push({
        id: `gun-${g.style}-${fIdx}`,
        name: `${fin.label} ${g.label}`,
        style: g.style,
        bodyColor: fin.body,
        tipColor: fin.tip,
        useTeamTip: fin.useTeam,
        muzzleFlash: fin.flash,
      });
    });
  });
  return list;
})();

// 7. SPLAT BURSTS (14 styles x 4 palettes = 56 options)
const BURST_STYLES: Array<{ style: BurstStyle; label: string; count: number; ringCount: number }> = [
  { style: 'droplets', label: 'Paint Splash', count: 24, ringCount: 1 },
  { style: 'stars', label: 'Star Shower', count: 22, ringCount: 2 },
  { style: 'confetti', label: 'Confetti Cannon', count: 28, ringCount: 1 },
  { style: 'rings', label: 'Echo Rings', count: 14, ringCount: 3 },
  { style: 'petals', label: 'Sakura Whirl', count: 24, ringCount: 1 },
  { style: 'crystals', label: 'Shard Nova', count: 22, ringCount: 2 },
  { style: 'lightning', label: 'Spark Discharge', count: 26, ringCount: 2 },
  { style: 'bubbles', label: 'Foam Pop', count: 24, ringCount: 1 },
  { style: 'pixels', label: 'Pixel Shatter', count: 26, ringCount: 1 },
  { style: 'hearts', label: 'Heart Bloom', count: 20, ringCount: 1 },
  { style: 'firework', label: 'Skyburst', count: 30, ringCount: 2 },
  { style: 'vortex', label: 'Swirl Nova', count: 24, ringCount: 2 },
  { style: 'shards', label: 'Prism Glass', count: 22, ringCount: 1 },
  { style: 'haloNova', label: 'Supernova', count: 28, ringCount: 3 },
];

export const BURST_OPTIONS: BurstOption[] = (() => {
  const list: BurstOption[] = [];
  BURST_STYLES.forEach((bs, bIdx) => {
    for (let v = 0; v < 4; v++) {
      const theme = v === 0 ? PALETTE_THEMES[0] : PALETTE_THEMES[1 + ((bIdx * 2 + v * 4) % (PALETTE_THEMES.length - 1))];
      list.push({
        id: `burst-${bs.style}-${v}`,
        name: `${theme.useTeam ? 'Squad' : theme.prefix} ${bs.label}`,
        style: bs.style,
        palette: theme.colors,
        useTeamColor: Boolean(theme.useTeam),
        count: bs.count,
        ringCount: bs.ringCount,
      });
    }
  });
  return list;
})();

// 8. AIM RETICLES (14 styles x 4 variants = 56 options)
const RETICLE_STYLES: Array<{ style: ReticleStyle; label: string; rotate: boolean }> = [
  { style: 'cross', label: 'Precision Cross', rotate: false },
  { style: 'diamond', label: 'Diamond Lock', rotate: true },
  { style: 'brackets', label: 'Corner Brackets', rotate: false },
  { style: 'dots', label: 'Quad Dot', rotate: false },
  { style: 'trilock', label: 'Tri-Vector', rotate: true },
  { style: 'pulse', label: 'Pulse Ring', rotate: false },
  { style: 'milDot', label: 'Rangefinder', rotate: false },
  { style: 'star', label: 'Star Sight', rotate: true },
  { style: 'chevron', label: 'Aero Sight', rotate: false },
  { style: 'hex', label: 'Hex Aperture', rotate: true },
  { style: 'doubleHalo', label: 'Dual Halo', rotate: true },
  { style: 'xMark', label: 'X-Tracer', rotate: false },
  { style: 'prism', label: 'Prism Triangle', rotate: true },
  { style: 'cyber', label: 'Orbital Lock', rotate: true },
];

const RETICLE_GUIDES: Array<{ label: string; guide: ReticleOption['guideLine']; color: string; useTeam: boolean }> = [
  { label: 'Dashed', guide: 'dashed', color: '', useTeam: true },
  { label: 'Laser', guide: 'solid', color: '', useTeam: true },
  { label: 'Dotted Gold', guide: 'dotted', color: '#F59E0B', useTeam: false },
  { label: 'Crisp Cyan', guide: 'dashed', color: '#06B6D4', useTeam: false },
];

export const RETICLE_OPTIONS: ReticleOption[] = (() => {
  const list: ReticleOption[] = [];
  RETICLE_STYLES.forEach((rt) => {
    RETICLE_GUIDES.forEach((g, gIdx) => {
      list.push({
        id: `reticle-${rt.style}-${gIdx}`,
        name: `${g.label} ${rt.label}`,
        style: rt.style,
        color: g.color,
        useTeamColor: g.useTeam,
        guideLine: g.guide,
        rotate: rt.rotate,
      });
    });
  });
  return list;
})();

export const DEFAULT_LOADOUT: CustomLoadout = {
  trail: TRAIL_OPTIONS[0].id,
  projectile: PROJECTILE_OPTIONS[0].id,
  stamp: STAMP_OPTIONS[0].id,
  chassis: CHASSIS_OPTIONS[0].id,
  rotor: ROTOR_OPTIONS[0].id,
  gun: GUN_OPTIONS[0].id,
  splatBurst: BURST_OPTIONS[0].id,
  reticle: RETICLE_OPTIONS[0].id,
};

// Only the first 2 basic options per category are unlocked at the start
export const BASIC_STARTER_IDS: string[] = [
  ...TRAIL_OPTIONS.slice(0, 2).map((o) => o.id),
  ...PROJECTILE_OPTIONS.slice(0, 2).map((o) => o.id),
  ...STAMP_OPTIONS.slice(0, 2).map((o) => o.id),
  ...CHASSIS_OPTIONS.slice(0, 2).map((o) => o.id),
  ...ROTOR_OPTIONS.slice(0, 2).map((o) => o.id),
  ...GUN_OPTIONS.slice(0, 2).map((o) => o.id),
  ...BURST_OPTIONS.slice(0, 2).map((o) => o.id),
  ...RETICLE_OPTIONS.slice(0, 2).map((o) => o.id),
];

export const TOTAL_CUSTOM_ITEMS =
  TRAIL_OPTIONS.length +
  PROJECTILE_OPTIONS.length +
  STAMP_OPTIONS.length +
  CHASSIS_OPTIONS.length +
  ROTOR_OPTIONS.length +
  GUN_OPTIONS.length +
  BURST_OPTIONS.length +
  RETICLE_OPTIONS.length;

const ALL_UNLOCK_POOLS: Array<{
  category: CustomizationCategory;
  label: string;
  items: Array<{ id: string; name: string; colors: string[] }>;
}> = [
  {
    category: 'trail',
    label: 'Trails',
    items: TRAIL_OPTIONS.map((o) => ({
      id: o.id,
      name: o.name,
      colors: o.useTeamColor || o.palette.length === 0 ? [TEAM_PALETTE[0].color] : o.palette,
    })),
  },
  {
    category: 'projectile',
    label: 'Projectiles',
    items: PROJECTILE_OPTIONS.map((o) => ({
      id: o.id,
      name: o.name,
      colors: o.useTeamColor || o.palette.length === 0 ? [TEAM_PALETTE[0].color] : o.palette,
    })),
  },
  {
    category: 'stamp',
    label: 'Paint Stamps',
    items: STAMP_OPTIONS.map((o) => ({
      id: o.id,
      name: o.name,
      colors: o.useTeamColor || o.palette.length === 0 ? [TEAM_PALETTE[0].color] : o.palette,
    })),
  },
  {
    category: 'chassis',
    label: 'Chassis',
    items: CHASSIS_OPTIONS.map((o) => ({
      id: o.id,
      name: o.name,
      colors: [o.shellColor, o.useTeamTrim || !o.trimColor ? TEAM_PALETTE[0].color : o.trimColor],
    })),
  },
  {
    category: 'rotor',
    label: 'Rotors',
    items: ROTOR_OPTIONS.map((o) => ({
      id: o.id,
      name: o.name,
      colors: [o.bladeColor, o.useTeamGuard || !o.guardColor ? TEAM_PALETTE[0].color : o.guardColor],
    })),
  },
  {
    category: 'gun',
    label: 'Paint Guns',
    items: GUN_OPTIONS.map((o) => ({
      id: o.id,
      name: o.name,
      colors: [o.bodyColor, o.useTeamTip || !o.tipColor ? TEAM_PALETTE[0].color : o.tipColor],
    })),
  },
  {
    category: 'splatBurst',
    label: 'Splat Bursts',
    items: BURST_OPTIONS.map((o) => ({
      id: o.id,
      name: o.name,
      colors: o.useTeamColor || o.palette.length === 0 ? [TEAM_PALETTE[0].color] : o.palette,
    })),
  },
  {
    category: 'reticle',
    label: 'Reticles',
    items: RETICLE_OPTIONS.map((o) => ({
      id: o.id,
      name: o.name,
      colors: [o.useTeamColor || !o.color ? TEAM_PALETTE[0].color : o.color],
    })),
  },
];

export function loadUnlockedIds(): Set<string> {
  const set = new Set<string>(BASIC_STARTER_IDS);
  try {
    const raw = localStorage.getItem(UNLOCKS_STORAGE_KEY);
    if (!raw) return set;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const id of parsed) {
        if (typeof id === 'string') set.add(id);
      }
    }
  } catch {
    // Ignore storage errors
  }
  return set;
}

export function saveUnlockedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(UNLOCKS_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCoins(): number {
  try {
    const raw = localStorage.getItem(COINS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function saveCoins(coins: number): void {
  try {
    localStorage.setItem(COINS_STORAGE_KEY, String(Math.max(0, Math.floor(coins))));
  } catch {
    // Ignore storage quota errors
  }
}

export function getItemPrice(_category: CustomizationCategory, indexInCategory: number): number {
  if (indexInCategory < 2) return 0;
  return 100;
}

export function purchaseCustomItem(
  itemId: string,
  price: number,
  currentCoins: number,
  currentUnlocked: Set<string>
): { success: boolean; nextCoins: number; nextUnlocked: Set<string> } {
  if (currentUnlocked.has(itemId) || currentCoins < price || price <= 0) {
    return { success: false, nextCoins: currentCoins, nextUnlocked: currentUnlocked };
  }
  const nextCoins = currentCoins - price;
  const nextUnlocked = new Set(currentUnlocked);
  nextUnlocked.add(itemId);
  saveCoins(nextCoins);
  saveUnlockedIds(nextUnlocked);
  return { success: true, nextCoins, nextUnlocked };
}

export function unlockRewardItems(
  currentUnlocked: Set<string>,
  count: number
): { nextUnlocked: Set<string>; newlyUnlocked: UnlockedItemSummary[] } {
  const nextUnlocked = new Set(currentUnlocked);
  const newlyUnlocked: UnlockedItemSummary[] = [];

  // Build category buckets of still-locked items so every round win spreads rewards cleanly
  const buckets = ALL_UNLOCK_POOLS.map((pool) => ({
    ...pool,
    locked: pool.items.filter((item) => !nextUnlocked.has(item.id)),
  })).filter((b) => b.locked.length > 0);

  if (buckets.length === 0) {
    return { nextUnlocked, newlyUnlocked };
  }

  // Shuffle bucket order each round win so any category can drop first
  const orderedBuckets = [...buckets].sort(() => Math.random() - 0.5);
  let cursor = 0;

  while (newlyUnlocked.length < count && orderedBuckets.some((b) => b.locked.length > 0)) {
    const bucket = orderedBuckets[cursor % orderedBuckets.length];
    cursor++;
    if (bucket.locked.length === 0) continue;

    // Pick from early-to-mid locked items first with slight randomness so cool effects appear quickly
    const windowSize = Math.min(bucket.locked.length, 10);
    const pickIdx = Math.floor(Math.random() * windowSize);
    const [picked] = bucket.locked.splice(pickIdx, 1);
    nextUnlocked.add(picked.id);
    newlyUnlocked.push({
      id: picked.id,
      name: picked.name,
      category: bucket.category,
      categoryLabel: bucket.label,
      colors: picked.colors,
    });
  }

  saveUnlockedIds(nextUnlocked);
  return { nextUnlocked, newlyUnlocked };
}

export function sanitizeLoadout(loadout: CustomLoadout, unlocked: Set<string>): CustomLoadout {
  return {
    trail: unlocked.has(loadout.trail) ? loadout.trail : DEFAULT_LOADOUT.trail,
    projectile: unlocked.has(loadout.projectile) ? loadout.projectile : DEFAULT_LOADOUT.projectile,
    stamp: unlocked.has(loadout.stamp) ? loadout.stamp : DEFAULT_LOADOUT.stamp,
    chassis: unlocked.has(loadout.chassis) ? loadout.chassis : DEFAULT_LOADOUT.chassis,
    rotor: unlocked.has(loadout.rotor) ? loadout.rotor : DEFAULT_LOADOUT.rotor,
    gun: unlocked.has(loadout.gun) ? loadout.gun : DEFAULT_LOADOUT.gun,
    splatBurst: unlocked.has(loadout.splatBurst) ? loadout.splatBurst : DEFAULT_LOADOUT.splatBurst,
    reticle: unlocked.has(loadout.reticle) ? loadout.reticle : DEFAULT_LOADOUT.reticle,
  };
}

export function loadLoadout(): CustomLoadout {
  const unlocked = loadUnlockedIds();
  try {
    const raw = localStorage.getItem(LOADOUT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOADOUT };
    const parsed = JSON.parse(raw) as Partial<CustomLoadout>;
    const candidate: CustomLoadout = {
      trail: TRAIL_OPTIONS.some((o) => o.id === parsed.trail) ? parsed.trail! : DEFAULT_LOADOUT.trail,
      projectile: PROJECTILE_OPTIONS.some((o) => o.id === parsed.projectile) ? parsed.projectile! : DEFAULT_LOADOUT.projectile,
      stamp: STAMP_OPTIONS.some((o) => o.id === parsed.stamp) ? parsed.stamp! : DEFAULT_LOADOUT.stamp,
      chassis: CHASSIS_OPTIONS.some((o) => o.id === parsed.chassis) ? parsed.chassis! : DEFAULT_LOADOUT.chassis,
      rotor: ROTOR_OPTIONS.some((o) => o.id === parsed.rotor) ? parsed.rotor! : DEFAULT_LOADOUT.rotor,
      gun: GUN_OPTIONS.some((o) => o.id === parsed.gun) ? parsed.gun! : DEFAULT_LOADOUT.gun,
      splatBurst: BURST_OPTIONS.some((o) => o.id === parsed.splatBurst) ? parsed.splatBurst! : DEFAULT_LOADOUT.splatBurst,
      reticle: RETICLE_OPTIONS.some((o) => o.id === parsed.reticle) ? parsed.reticle! : DEFAULT_LOADOUT.reticle,
    };
    return sanitizeLoadout(candidate, unlocked);
  } catch {
    return { ...DEFAULT_LOADOUT };
  }
}

export function saveLoadout(loadout: CustomLoadout): void {
  try {
    localStorage.setItem(LOADOUT_STORAGE_KEY, JSON.stringify(loadout));
  } catch {
    // Ignore storage quota errors
  }
}

export function randomizeUnlockedLoadout(unlocked: Set<string>): CustomLoadout {
  const pick = <T extends { id: string }>(arr: T[], fallback: string) => {
    const pool = arr.filter((o) => unlocked.has(o.id));
    if (pool.length === 0) return fallback;
    return pool[Math.floor(Math.random() * pool.length)].id;
  };
  return {
    trail: pick(TRAIL_OPTIONS, DEFAULT_LOADOUT.trail),
    projectile: pick(PROJECTILE_OPTIONS, DEFAULT_LOADOUT.projectile),
    stamp: pick(STAMP_OPTIONS, DEFAULT_LOADOUT.stamp),
    chassis: pick(CHASSIS_OPTIONS, DEFAULT_LOADOUT.chassis),
    rotor: pick(ROTOR_OPTIONS, DEFAULT_LOADOUT.rotor),
    gun: pick(GUN_OPTIONS, DEFAULT_LOADOUT.gun),
    splatBurst: pick(BURST_OPTIONS, DEFAULT_LOADOUT.splatBurst),
    reticle: pick(RETICLE_OPTIONS, DEFAULT_LOADOUT.reticle),
  };
}

export function createAiLoadout(): CustomLoadout {
  // Bots use clean basic parts so player's unlocked gear stands out
  return {
    trail: TRAIL_OPTIONS[0].id,
    projectile: PROJECTILE_OPTIONS[0].id,
    stamp: STAMP_OPTIONS[0].id,
    chassis: CHASSIS_OPTIONS[Math.floor(Math.random() * 2)].id,
    rotor: ROTOR_OPTIONS[0].id,
    gun: GUN_OPTIONS[Math.floor(Math.random() * 2)].id,
    splatBurst: BURST_OPTIONS[0].id,
    reticle: RETICLE_OPTIONS[0].id,
  };
}

// Lookup helpers with fast maps
const TRAIL_MAP = new Map(TRAIL_OPTIONS.map((o) => [o.id, o]));
const PROJ_MAP = new Map(PROJECTILE_OPTIONS.map((o) => [o.id, o]));
const STAMP_MAP = new Map(STAMP_OPTIONS.map((o) => [o.id, o]));
const CHASSIS_MAP = new Map(CHASSIS_OPTIONS.map((o) => [o.id, o]));
const ROTOR_MAP = new Map(ROTOR_OPTIONS.map((o) => [o.id, o]));
const GUN_MAP = new Map(GUN_OPTIONS.map((o) => [o.id, o]));
const BURST_MAP = new Map(BURST_OPTIONS.map((o) => [o.id, o]));
const RETICLE_MAP = new Map(RETICLE_OPTIONS.map((o) => [o.id, o]));

export const getTrailOption = (id: string) => TRAIL_MAP.get(id) || TRAIL_OPTIONS[0];
export const getProjectileOption = (id: string) => PROJ_MAP.get(id) || PROJECTILE_OPTIONS[0];
export const getStampOption = (id: string) => STAMP_MAP.get(id) || STAMP_OPTIONS[0];
export const getChassisOption = (id: string) => CHASSIS_MAP.get(id) || CHASSIS_OPTIONS[0];
export const getRotorOption = (id: string) => ROTOR_MAP.get(id) || ROTOR_OPTIONS[0];
export const getGunOption = (id: string) => GUN_MAP.get(id) || GUN_OPTIONS[0];
export const getBurstOption = (id: string) => BURST_MAP.get(id) || BURST_OPTIONS[0];
export const getReticleOption = (id: string) => RETICLE_MAP.get(id) || RETICLE_OPTIONS[0];

// Shared vector shape drawing helper used by stamps, particles, projectiles, and preview swatches
export function traceShapePath(
  ctx: CanvasRenderingContext2D,
  shape: StampShape | ProjectileShape,
  r: number
): void {
  ctx.beginPath();
  switch (shape) {
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
        const rad = i % 2 === 0 ? r : r * 0.44;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case 'heart': {
      const s = r * 0.88;
      ctx.moveTo(0, s * 0.85);
      ctx.bezierCurveTo(-s * 1.35, s * 0.05, -s * 0.95, -s * 1.05, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 0.95, -s * 1.05, s * 1.35, s * 0.05, 0, s * 0.85);
      ctx.closePath();
      break;
    }
    case 'diamond': {
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.72, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.72, 0);
      ctx.closePath();
      break;
    }
    case 'hex': {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case 'triangle': {
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.88, r * 0.76);
      ctx.lineTo(-r * 0.88, r * 0.76);
      ctx.closePath();
      break;
    }
    case 'bolt': {
      ctx.moveTo(r * 0.15, -r);
      ctx.lineTo(-r * 0.55, r * 0.08);
      ctx.lineTo(r * 0.02, r * 0.08);
      ctx.lineTo(-r * 0.18, r);
      ctx.lineTo(r * 0.58, -r * 0.08);
      ctx.lineTo(0, -r * 0.08);
      ctx.closePath();
      break;
    }
    case 'crown': {
      ctx.moveTo(-r * 0.9, r * 0.65);
      ctx.lineTo(-r * 0.95, -r * 0.45);
      ctx.lineTo(-r * 0.42, r * 0.1);
      ctx.lineTo(0, -r * 0.75);
      ctx.lineTo(r * 0.42, r * 0.1);
      ctx.lineTo(r * 0.95, -r * 0.45);
      ctx.lineTo(r * 0.9, r * 0.65);
      ctx.closePath();
      break;
    }
    case 'paw': {
      // Main pad
      ctx.ellipse(0, r * 0.25, r * 0.54, r * 0.42, 0, 0, Math.PI * 2);
      // 4 toes
      const toes = [
        [-r * 0.58, -r * 0.25],
        [-r * 0.22, -r * 0.58],
        [r * 0.22, -r * 0.58],
        [r * 0.58, -r * 0.25],
      ];
      for (const [tx, ty] of toes) {
        ctx.moveTo(tx + r * 0.19, ty);
        ctx.arc(tx, ty, r * 0.19, 0, Math.PI * 2);
      }
      break;
    }
    case 'skull': {
      ctx.arc(0, -r * 0.12, r * 0.68, Math.PI * 0.82, Math.PI * 0.18, false);
      ctx.lineTo(r * 0.4, r * 0.75);
      ctx.lineTo(-r * 0.4, r * 0.75);
      ctx.closePath();
      break;
    }
    case 'target': {
      ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
      ctx.moveTo(r * 0.55, 0);
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2, true);
      ctx.moveTo(r * 0.24, 0);
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      break;
    }
    case 'moon': {
      ctx.arc(0, 0, r * 0.88, -Math.PI * 0.35, Math.PI * 0.35, true);
      ctx.arc(r * 0.35, 0, r * 0.7, Math.PI * 0.42, -Math.PI * 0.42, false);
      ctx.closePath();
      break;
    }
    case 'crescent': {
      ctx.arc(0, 0, r * 0.9, -Math.PI * 0.55, Math.PI * 0.55, false);
      ctx.arc(-r * 0.28, 0, r * 0.68, Math.PI * 0.48, -Math.PI * 0.48, true);
      ctx.closePath();
      break;
    }
    case 'clover': {
      const d = r * 0.36;
      const lr = r * 0.42;
      ctx.moveTo(d + lr, 0);
      ctx.arc(d, 0, lr, 0, Math.PI * 2);
      ctx.moveTo(-d + lr, 0);
      ctx.arc(-d, 0, lr, 0, Math.PI * 2);
      ctx.moveTo(lr, d);
      ctx.arc(0, d, lr, 0, Math.PI * 2);
      ctx.moveTo(lr, -d);
      ctx.arc(0, -d, lr, 0, Math.PI * 2);
      break;
    }
    case 'flame': {
      ctx.moveTo(0, -r);
      ctx.bezierCurveTo(r * 0.65, -r * 0.3, r * 0.95, r * 0.35, 0, r * 0.92);
      ctx.bezierCurveTo(-r * 0.95, r * 0.35, -r * 0.65, -r * 0.3, 0, -r);
      ctx.closePath();
      break;
    }
    case 'gear': {
      const teeth = 8;
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const rad = i % 2 === 0 ? r : r * 0.7;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case 'note': {
      ctx.ellipse(-r * 0.28, r * 0.45, r * 0.38, r * 0.28, -0.35, 0, Math.PI * 2);
      ctx.rect(-r * 0.04, -r * 0.85, r * 0.2, r * 1.25);
      ctx.moveTo(r * 0.14, -r * 0.85);
      ctx.quadraticCurveTo(r * 0.85, -r * 0.55, r * 0.65, -r * 0.08);
      ctx.lineTo(r * 0.14, -r * 0.45);
      break;
    }
    case 'shuriken': {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rad = i % 2 === 0 ? r : r * 0.3;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case 'butterfly': {
      ctx.moveTo(0, -r * 0.2);
      ctx.bezierCurveTo(-r * 1.1, -r * 1.1, -r * 1.15, r * 0.25, 0, r * 0.25);
      ctx.bezierCurveTo(-r * 0.9, r * 0.35, -r * 0.75, r * 1.0, 0, r * 0.5);
      ctx.bezierCurveTo(r * 0.75, r * 1.0, r * 0.9, r * 0.35, 0, r * 0.25);
      ctx.bezierCurveTo(r * 1.15, r * 0.25, r * 1.1, -r * 1.1, 0, -r * 0.2);
      ctx.closePath();
      break;
    }
    case 'snowflake': {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        ctx.moveTo(0, 0);
        ctx.lineTo(c * r, s * r);
        ctx.moveTo(c * r * 0.55, s * r * 0.55);
        ctx.lineTo(Math.cos(a + 0.45) * r * 0.85, Math.sin(a + 0.45) * r * 0.85);
        ctx.moveTo(c * r * 0.55, s * r * 0.55);
        ctx.lineTo(Math.cos(a - 0.45) * r * 0.85, Math.sin(a - 0.45) * r * 0.85);
      }
      break;
    }
    case 'sunburst': {
      const rays = 12;
      for (let i = 0; i < rays * 2; i++) {
        const a = (i / (rays * 2)) * Math.PI * 2;
        const rad = i % 2 === 0 ? r : r * 0.52;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case 'gem': {
      ctx.moveTo(-r * 0.55, -r * 0.72);
      ctx.lineTo(r * 0.55, -r * 0.72);
      ctx.lineTo(r * 0.95, -r * 0.15);
      ctx.lineTo(0, r * 0.9);
      ctx.lineTo(-r * 0.95, -r * 0.15);
      ctx.closePath();
      break;
    }
    case 'shield': {
      ctx.moveTo(-r * 0.78, -r * 0.78);
      ctx.lineTo(r * 0.78, -r * 0.78);
      ctx.lineTo(r * 0.78, 0);
      ctx.quadraticCurveTo(r * 0.65, r * 0.72, 0, r * 0.95);
      ctx.quadraticCurveTo(-r * 0.65, r * 0.72, -r * 0.78, 0);
      ctx.closePath();
      break;
    }
    case 'wing': {
      ctx.moveTo(-r * 0.9, r * 0.45);
      ctx.quadraticCurveTo(-r * 0.4, -r * 0.9, r * 0.95, -r * 0.55);
      ctx.quadraticCurveTo(r * 0.2, r * 0.15, -r * 0.9, r * 0.45);
      ctx.closePath();
      break;
    }
    case 'leaf': {
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.95, -r * 0.1, 0, r);
      ctx.quadraticCurveTo(-r * 0.95, -r * 0.1, 0, -r);
      ctx.closePath();
      break;
    }
    case 'atom': {
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        ctx.ellipse(0, 0, r * 0.95, r * 0.34, a, 0, Math.PI * 2);
      }
      break;
    }
    case 'swirl': {
      for (let i = 0; i < 24; i++) {
        const t = i / 23;
        const a = t * Math.PI * 3.5;
        const rad = t * r;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      break;
    }
    case 'cross': {
      const w = r * 0.34;
      ctx.moveTo(-w, -r);
      ctx.lineTo(w, -r);
      ctx.lineTo(w, -w);
      ctx.lineTo(r, -w);
      ctx.lineTo(r, w);
      ctx.lineTo(w, w);
      ctx.lineTo(w, r);
      ctx.lineTo(-w, r);
      ctx.lineTo(-w, w);
      ctx.lineTo(-r, w);
      ctx.lineTo(-r, -w);
      ctx.lineTo(-w, -w);
      ctx.closePath();
      break;
    }
    case 'smiley': {
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      break;
    }
    case 'arrow': {
      ctx.moveTo(r, 0);
      ctx.lineTo(-r * 0.55, -r * 0.72);
      ctx.lineTo(-r * 0.22, 0);
      ctx.lineTo(-r * 0.55, r * 0.72);
      ctx.closePath();
      break;
    }
    case 'shard': {
      ctx.moveTo(r * 1.05, 0);
      ctx.lineTo(-r * 0.3, -r * 0.56);
      ctx.lineTo(-r * 0.85, 0);
      ctx.lineTo(-r * 0.3, r * 0.56);
      ctx.closePath();
      break;
    }
    case 'ring': {
      ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
      break;
    }
    default: {
      // Organic splat / orb
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      break;
    }
  }
}
