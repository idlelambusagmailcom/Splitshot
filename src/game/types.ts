export type GameState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'ROUND_SPLIT'
  | 'PAUSED'
  | 'ELIMINATED'
  | 'SPECTATING'
  | 'VICTORY';

export type GameMode = 'splits' | 'ctf' | 'boss' | 'practice';

export type BossId = 'colossus' | 'valkyries' | 'sovereign';

export type FlagId = 'teamA' | 'teamB' | 'mid';

export interface CtfFlag {
  id: FlagId;
  ownerTeam: TeamSide | null;
  points: number;
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  status: 'home' | 'carried' | 'dropped';
  carrierId: string | null;
  returnTimer: number;
}

export type TeamSide = 0 | 1;

export type TeamSymbol = 'diamond' | 'triangle' | 'circle' | 'square' | 'hex' | 'cross';

export type ArenaId = 'courtyard' | 'crossfire' | 'pillars' | 'foundry' | 'atrium';

export type SkillLevel = 'standard' | 'pro' | 'hardcore';

export type WeaponClass = 'blaster' | 'scatter' | 'rail' | 'twinhose';

export type AbilityType = 'paint_bomb' | 'emp_pulse' | 'aegis_surge';

export type RankTier =
  | 'Rookie'
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Diamond'
  | 'Apex';

export type PickupType = 'shield' | 'scatter' | 'overdrive' | 'turbo';

export type TurfState = 'neutral' | 'friendly' | 'enemy';

export interface ArenaPickup {
  id: number;
  type: PickupType;
  x: number;
  y: number;
  radius: number;
  bobPhase: number;
}

export type CustomizationCategory =
  | 'trail'
  | 'projectile'
  | 'stamp'
  | 'chassis'
  | 'rotor'
  | 'gun'
  | 'splatBurst'
  | 'reticle';

export interface CustomLoadout {
  trail: string;
  projectile: string;
  stamp: string;
  chassis: string;
  rotor: string;
  gun: string;
  splatBurst: string;
  reticle: string;
}

export type GearCategory = 'armor' | 'engine' | 'blades' | 'blaster';

export interface GearLevels {
  armor: number;
  engine: number;
  blades: number;
  blaster: number;
}

export interface GearState {
  owned: GearLevels;
  equipped: GearLevels;
}

export type TrailShape =
  | 'ribbon'
  | 'sparkle'
  | 'bubble'
  | 'star'
  | 'pixel'
  | 'chevron'
  | 'petal'
  | 'crystal'
  | 'flame'
  | 'ring'
  | 'lightning'
  | 'smoke'
  | 'heart'
  | 'confetti';

export type ProjectileShape =
  | 'orb'
  | 'star'
  | 'diamond'
  | 'bolt'
  | 'ring'
  | 'heart'
  | 'crescent'
  | 'shard'
  | 'arrow'
  | 'hex'
  | 'splash'
  | 'sparkOrb';

export type StampShape =
  | 'splat'
  | 'star'
  | 'paw'
  | 'crown'
  | 'bolt'
  | 'heart'
  | 'skull'
  | 'target'
  | 'diamond'
  | 'hex'
  | 'moon'
  | 'clover'
  | 'flame'
  | 'gear'
  | 'note'
  | 'shuriken'
  | 'butterfly'
  | 'snowflake'
  | 'sunburst'
  | 'triangle'
  | 'gem'
  | 'shield'
  | 'wing'
  | 'leaf'
  | 'atom'
  | 'swirl'
  | 'cross'
  | 'smiley';

export type ChassisShape =
  | 'classic'
  | 'hex'
  | 'delta'
  | 'twin'
  | 'stealth'
  | 'halo'
  | 'beetle'
  | 'interceptor'
  | 'saw'
  | 'tristar'
  | 'freighter'
  | 'dart'
  | 'batwing'
  | 'mantis';

export type RotorStyle =
  | 'dual'
  | 'tri'
  | 'quad'
  | 'turbine'
  | 'haloRing'
  | 'dashedArc'
  | 'starSpin'
  | 'doubleRing'
  | 'cloverSpin'
  | 'shurikenBlade'
  | 'pulseDisc'
  | 'crossWire'
  | 'crescentBlade'
  | 'hexCage';

export type GunStyle =
  | 'standard'
  | 'twin'
  | 'rail'
  | 'gatling'
  | 'trumpet'
  | 'plasma'
  | 'sniper'
  | 'heavy'
  | 'prism'
  | 'tesla'
  | 'bubble'
  | 'triNozzle'
  | 'needle'
  | 'cannon';

export type BurstStyle =
  | 'droplets'
  | 'stars'
  | 'confetti'
  | 'rings'
  | 'petals'
  | 'crystals'
  | 'lightning'
  | 'bubbles'
  | 'pixels'
  | 'hearts'
  | 'firework'
  | 'vortex'
  | 'shards'
  | 'haloNova';

export type ReticleStyle =
  | 'cross'
  | 'diamond'
  | 'brackets'
  | 'dots'
  | 'trilock'
  | 'pulse'
  | 'milDot'
  | 'star'
  | 'chevron'
  | 'hex'
  | 'doubleHalo'
  | 'xMark'
  | 'prism'
  | 'cyber';

export interface TrailOption {
  id: string;
  name: string;
  shape: TrailShape;
  palette: string[];
  useTeamColor: boolean;
  density: number;
  size: number;
  glow: boolean;
  sparkle: boolean;
}

export interface ProjectileOption {
  id: string;
  name: string;
  shape: ProjectileShape;
  palette: string[];
  useTeamColor: boolean;
  sparkleRate: number;
  sparkleColor: string;
  tailLength: number;
  glow: boolean;
  spin: boolean;
}

export interface StampOption {
  id: string;
  name: string;
  shape: StampShape;
  palette: string[];
  useTeamColor: boolean;
  scale: number;
  ring: boolean;
  droplets: number;
}

export interface ChassisOption {
  id: string;
  name: string;
  shape: ChassisShape;
  shellColor: string;
  trimColor: string;
  useTeamTrim: boolean;
  glowCore: boolean;
}

export interface RotorOption {
  id: string;
  name: string;
  style: RotorStyle;
  bladeColor: string;
  guardColor: string;
  useTeamGuard: boolean;
  speedMult: number;
}

export interface GunOption {
  id: string;
  name: string;
  style: GunStyle;
  bodyColor: string;
  tipColor: string;
  useTeamTip: boolean;
  muzzleFlash: boolean;
}

export interface BurstOption {
  id: string;
  name: string;
  style: BurstStyle;
  palette: string[];
  useTeamColor: boolean;
  count: number;
  ringCount: number;
}

export interface ReticleOption {
  id: string;
  name: string;
  style: ReticleStyle;
  color: string;
  useTeamColor: boolean;
  guideLine: 'dashed' | 'solid' | 'dotted' | 'none';
  rotate: boolean;
}

export interface TeamConfig {
  id: string;
  name: string;
  color: string;
  dark: string;
  light: string;
  symbol: TeamSymbol;
  letter: string;
}

export interface Bunker {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  height: number;
  style: 'wall' | 'box' | 'center';
}

export interface MovingBunker {
  id: string;
  baseX: number;
  baseY: number;
  w: number;
  h: number;
  radius: number;
  height: number;
  axis: 'x' | 'y';
  amp: number;
  speed: number;
  phase: number;
}

export interface BoostPad {
  id: string;
  x: number;
  y: number;
  radius: number;
  dirX: number;
  dirY: number;
}

export interface PaintBomb {
  id: number;
  ownerId: string;
  team: TeamSide;
  color: string;
  darkColor: string;
  stampId: string;
  burstId: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  elapsed: number;
  duration: number;
}

export interface ArenaPreset {
  id: ArenaId;
  name: string;
  description: string;
  bunkers: Bunker[];
  movingBunkers: MovingBunker[];
  boostPads: BoostPad[];
}

export interface PaintMark {
  dx: number;
  dy: number;
  r: number;
  color: string;
}

export interface TrailNode {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface Drone {
  id: string;
  callsign: string;
  isPlayer: boolean;
  isHuman?: boolean;
  team: TeamSide;
  weaponClass: WeaponClass;
  abilityType: AbilityType;
  loadout: CustomLoadout;
  gear?: GearLevels;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  targetAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  eliminatedAt: number;
  placement: number;

  // Weapon & pickup buffs
  ammo: number;
  maxAmmo: number;
  fireCooldown: number;
  reloadTimer: number;
  reloadDuration: number;
  recoil: number;
  barrelSide: 1 | -1;
  scatterTimer: number;
  overdriveTimer: number;
  turboTimer: number;
  empSlowTimer: number;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  boostPadCooldown: number;
  turfState: TurfState;
  carryingFlagId?: FlagId | null;
  spawnShieldTimer?: number;
  empAuraTimer?: number;

  // Boost dash
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;

  // Visuals & feedback
  rotorPhase: number;
  hoverPhase: number;
  hitFlash: number;
  paintMarks: PaintMark[];
  trailNodes: TrailNode[];
  trailSpawnAcc: number;
  elims: number;
  shotsFired: number;
  shotsHit: number;
  damageDealt: number;
  previousTeamColor: string;
  reinkFlash: number;

  // Split transition target
  splitStartX: number;
  splitStartY: number;
  splitTargetX: number;
  splitTargetY: number;

  // AI memory
  aiTargetId: string | null;
  aiStrafeDir: number;
  aiStrafeTimer: number;
  aiDecisionTimer: number;
  aiWaypointX: number;
  aiWaypointY: number;
  aiReactionLag: number;
  aiAccuracy: number;
  aiBurstTimer: number;
  aiResting: boolean;
  aiPrevX: number;
  aiPrevY: number;
  aiStuckTimer: number;
  isBoss?: boolean;
  bossPhase?: number;
  bossPatternTimer?: number;
  bossBurstIndex?: number;
  bossMinionCooldown?: number;
}

export interface Projectile {
  id: number;
  ownerId: string;
  team: TeamSide;
  color: string;
  darkColor: string;
  fxId: string;
  stampId: string;
  burstId: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  spinAngle: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  drag: number;
  kind:
    | 'droplet'
    | 'air'
    | 'ring'
    | 'spark'
    | 'shard'
    | 'confetti'
    | 'star'
    | 'bubble'
    | 'pixel'
    | 'petal'
    | 'crystal'
    | 'heart'
    | 'chevron';
  rotation: number;
  vRot: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface KillFeedItem {
  id: number;
  attacker: string;
  attackerColor: string;
  victim: string;
  victimColor: string;
  isPlayerInvolved: boolean;
  life: number;
}

export interface SplitRecord {
  round: number;
  arenaName: string;
  teamAName: string;
  teamAColor: string;
  teamACount: number;
  teamBName: string;
  teamBColor: string;
  teamBCount: number;
  winnerSide: TeamSide | null;
  winnerName: string | null;
  winnerColor: string | null;
  survivorsRemaining: number | null;
}

export interface MatchConfig {
  gameMode: GameMode;
  totalPlayers: 16 | 32 | 64;
  arenaId: ArenaId;
  skill: SkillLevel;
  weaponClass: WeaponClass;
  abilityType: AbilityType;
  bossId?: BossId;
}

export interface LifetimeStats {
  matchesPlayed: number;
  wins: number;
  bestPlacement: number | null;
  totalElims: number;
  winStreak: number;
  bestStreak: number;
  rankPoints: number;
  unlockedBadges: string[];
  equippedBadge: string;
  bossClears: number;
}

export interface RewardBreakdown {
  base: number;
  placementBonus: number;
  streakBonus: number;
  total: number;
  rankPointsEarned: number;
  newBadges: string[];
}

export interface UnlockedItemSummary {
  id: string;
  name: string;
  category: CustomizationCategory;
  categoryLabel: string;
  colors: string[];
}

export interface HudSnapshot {
  state: GameState;
  round: number;
  currentArenaName: string;
  totalStarting: number;
  aliveTotal: number;
  teamA: TeamConfig;
  teamB: TeamConfig;
  teamAAlive: number;
  teamBAlive: number;
  playerTeamSide: TeamSide;
  playerAlive: boolean;
  playerHp: number;
  playerMaxHp: number;
  playerShield: number;
  playerAmmo: number;
  playerMaxAmmo: number;
  playerReloading: boolean;
  playerReloadProgress: number;
  playerDashReady: boolean;
  playerDashProgress: number;
  playerAbilityType: AbilityType;
  playerAbilityReady: boolean;
  playerAbilityCooldown: number;
  playerAbilityProgress: number;
  playerWeaponClass: WeaponClass;
  playerEmpSlowed: boolean;
  playerScatterActive: boolean;
  playerOverdriveActive: boolean;
  playerTurboActive: boolean;
  playerTurfState: TurfState;
  playerElims: number;
  playerAccuracy: number;
  playerPlacement: number;
  splitsSurvived: number;
  matchWinner: {
    callsign: string;
    isPlayer: boolean;
    color: string;
    elims: number;
    accuracy: number;
  } | null;
  splitCountdown: number;
  splitHeadline: string;
  splitSubline: string;
  splitTimerRatio: number;
  bracket: SplitRecord[];
  killFeed: KillFeedItem[];
  muted: boolean;
  lifetime: LifetimeStats;
  roundWinnerSide: TeamSide | null;
  roundWinnerLabel: string;
  spectatingName: string;
  canSpectate: boolean;
  unlockedCount: number;
  totalCustomItems: number;
  recentUnlocks: UnlockedItemSummary[];
  matchUnlocks: UnlockedItemSummary[];
  coins: number;
  matchCoinsEarned: number;
  matchRewardBreakdown: RewardBreakdown | null;
  recentCoinsEarned: number;
  totalEx: number;
  playerLevel: number;
  recentExEarned: number;
  recentLeveledUp: boolean;
  matchExEarned: number;
  matchRoundExEarned: number;
  matchLastStandingExBonus: number;
  matchLeveledUp: boolean;
  isMultiplayer: boolean;
  gameMode: GameMode;
  teamAScore: number;
  teamBScore: number;
  ctfTargetScore: number;
  flags: CtfFlag[];
  playerCarryingFlagId: FlagId | null;
  ctfWinnerSide: TeamSide | null;
  practiceLastHit: number;
  practiceTotalDamage: number;
  practiceDps: number;
  practiceSplats: number;
  practiceDummyHp: number;
  practiceSparring: boolean;
  bossHud: {
    bossId: BossId;
    name: string;
    subtitle: string;
    rewardCoins: number;
    allyBoss: {
      name: string;
      hp: number;
      maxHp: number;
      shield: number;
      maxShield: number;
      phase: number;
      alive: boolean;
      color: string;
      minionsAlive: number;
    };
    enemyBoss: {
      name: string;
      hp: number;
      maxHp: number;
      shield: number;
      maxShield: number;
      phase: number;
      alive: boolean;
      color: string;
      minionsAlive: number;
    };
  } | null;
}
