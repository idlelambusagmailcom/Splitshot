import { sound } from './audio';
import {
  ABILITY_SPECS,
  AEGIS_BURST_DAMAGE,
  AEGIS_COOLDOWN,
  AEGIS_HEAL_AMOUNT,
  AEGIS_RADIUS,
  AEGIS_SHIELD_GAIN,
  ARENA_MARGIN,
  ARENA_PRESETS,
  BOSS_ENCOUNTERS,
  BossEncounterSpec,
  CALLSIGNS,
  CTF_TARGET_SCORE,
  EMP_COOLDOWN,
  EMP_DURATION,
  EMP_SLOW_MULT,
  EX_REWARDS,
  getMovingBunkersAt,
  getWorldDimensions,
  PAINT_BOMB_DAMAGE,
  PHYSICS,
  RAIL_AOE_COOLDOWN,
  RAIL_AOE_RADIUS,
  rollRailAoeDamage,
  scaleArenaForMode,
  SECONDARY_ABILITY_RADIUS,
  TEAM_PALETTE,
  TURF_CELL,
  WEAPON_SPECS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import {
  createAiLoadout,
  DEFAULT_LOADOUT,
  getBurstOption,
  getChassisOption,
  getGunOption,
  getProjectileOption,
  getReticleOption,
  getRotorOption,
  getStampOption,
  getTrailOption,
  loadCoins,
  loadLoadout,
  loadUnlockedIds,
  saveCoins,
  TOTAL_CUSTOM_ITEMS,
  traceShapePath,
} from './customization';
import {
  DEFAULT_GEAR_LEVELS,
  getEffectiveGearLevels,
  getGearArmorMaxHp,
  getGearControlMult,
  getGearDamageMult,
  getGearDamageTakenMult,
  getGearSpeedMult,
  loadGearState,
} from './gear';
import {
  awardEx,
  computeMatchReward,
  evaluateUnlockedBadges,
  getLevelInfo,
  loadCombatPrefs,
  loadLifetimeStatsLocal,
  loadTotalEx,
  saveCombatPrefs,
  saveLifetimeStatsLocal,
} from './progression';
import {
  AbilityType,
  ArenaId,
  ArenaPickup,
  ArenaPreset,
  BossId,
  Bunker,
  CtfFlag,
  CustomLoadout,
  Drone,
  FlagId,
  FloatingText,
  GameMode,
  GameState,
  GearLevels,
  HudSnapshot,
  KillFeedItem,
  LifetimeStats,
  MatchConfig,
  PaintBomb,
  Particle,
  PickupType,
  Projectile,
  ReticleOption,
  RewardBreakdown,
  SplitRecord,
  TeamConfig,
  TeamSide,
  TurfState,
  UnlockedItemSummary,
  WeaponClass,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function circleIntersectsRect(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

function resolveCircleRect(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { x: number; y: number; hit: boolean; nx: number; ny: number } {
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const dSq = dx * dx + dy * dy;
  if (dSq >= r * r) {
    return { x: cx, y: cy, hit: false, nx: 0, ny: 0 };
  }
  if (dSq > 0.0001) {
    const d = Math.sqrt(dSq);
    const nx = dx / d;
    const ny = dy / d;
    const overlap = r - d;
    return { x: cx + nx * overlap, y: cy + ny * overlap, hit: true, nx, ny };
  }
  const left = cx - rx;
  const right = rx + rw - cx;
  const top = cy - ry;
  const bottom = ry + rh - cy;
  const minEdge = Math.min(left, right, top, bottom);
  if (minEdge === left) return { x: rx - r, y: cy, hit: true, nx: -1, ny: 0 };
  if (minEdge === right) return { x: rx + rw + r, y: cy, hit: true, nx: 1, ny: 0 };
  if (minEdge === top) return { x: cx, y: ry - r, hit: true, nx: 0, ny: -1 };
  return { x: cx, y: ry + rh + r, hit: true, nx: 0, ny: 1 };
}

function segmentIntersectsRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const p = [-dx, dx, -dy, dy];
  const q = [ax - rx, rx + rw - ax, ay - ry, ry + rh - ay];

  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-8) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

export function loadLifetimeStats(): LifetimeStats {
  return loadLifetimeStatsLocal();
}

export interface TemporaryClickStamp {
  x: number;
  y: number;
  color: string;
  darkColor: string;
  stampId: string;
  size: number;
  rotation: number;
  birthTime: number;
  duration: number; // 10.0 seconds
  droplets: Array<{ dx: number; dy: number; r: number }>;
}

export class SplitshotEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private floorCanvas: HTMLCanvasElement;
  private floorCtx: CanvasRenderingContext2D;
  private paintCanvas: HTMLCanvasElement;
  private paintCtx: CanvasRenderingContext2D;
  private bunkerPaintCanvas: HTMLCanvasElement;
  private bunkerPaintCtx: CanvasRenderingContext2D;

  private viewScale = 1;
  private viewOffsetX = 0;
  private viewOffsetY = 0;
  private viewWorldWidth = WORLD_WIDTH;
  private viewWorldHeight = WORLD_HEIGHT;
  private worldWidth = WORLD_WIDTH;
  private worldHeight = WORLD_HEIGHT;
  private turfCols = Math.ceil(WORLD_WIDTH / TURF_CELL);
  private turfRows = Math.ceil(WORLD_HEIGHT / TURF_CELL);
  private camX = 0;
  private camY = 0;
  private dpr = 1;
  private cssWidth = 720;
  private cssHeight = 1080;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudEmitTimer = 0;
  private time = 0;
  private matchTime = 0;

  private state: GameState = 'TITLE_MENU';
  private activeGameMode: GameMode = 'splits';
  private config: MatchConfig = (() => {
    const prefs = loadCombatPrefs();
    return {
      gameMode: 'splits',
      totalPlayers: 16,
      arenaId: 'courtyard',
      skill: 'standard',
      weaponClass: prefs.weaponClass,
      abilityType: prefs.abilityType,
      bossId: 'colossus',
    };
  })();
  private playerLoadout: CustomLoadout = loadLoadout();
  private playerGear: GearLevels = loadGearState().equipped;
  private unlockedIds: Set<string> = loadUnlockedIds();
  private recentUnlocks: UnlockedItemSummary[] = [];
  private matchUnlocks: UnlockedItemSummary[] = [];
  private onUnlocksUpdate?: (ids: Set<string>) => void;
  private coins: number = loadCoins();
  private matchCoinsEarned = 0;
  private matchRewardBreakdown: RewardBreakdown | null = null;
  private recentCoinsEarned = 0;
  private totalEx: number = loadTotalEx();
  private recentExEarned = 0;
  private recentLeveledUp = false;
  private matchExEarned = 0;
  private matchRoundExEarned = 0;
  private matchLastStandingExBonus = 0;
  private matchLeveledUp = false;
  private onCoinsUpdate?: (coins: number) => void;
  private onProgressionSave?: (payload: {
    coins: number;
    unlockedIds: Set<string>;
    loadout: CustomLoadout;
    lifetime: LifetimeStats;
  }) => void;
  private arena: ArenaPreset = ARENA_PRESETS[0];
  private playedArenaIds: Set<string> = new Set();
  private round = 1;
  private teamA: TeamConfig = TEAM_PALETTE[0];
  private teamB: TeamConfig = TEAM_PALETTE[1];
  private paletteCursor = 2;
  private drones: Drone[] = [];
  private projectiles: Projectile[] = [];
  private paintBombs: PaintBomb[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private killFeed: KillFeedItem[] = [];
  private bracket: SplitRecord[] = [];
  private turfGrid: Int8Array = new Int8Array(
    Math.ceil(WORLD_WIDTH / TURF_CELL) * Math.ceil(WORLD_HEIGHT / TURF_CELL)
  ).fill(-1);
  private pickups: ArenaPickup[] = [];
  private pickupSpawnTimer = 3.0;
  private nextPickupId = 1;
  private nextProjectileId = 1;
  private nextBombId = 1;
  private nextKillFeedId = 1;
  private temporaryClickStamps: TemporaryClickStamp[] = [];

  // Capture the Flag state
  private teamAScore = 0;
  private teamBScore = 0;
  private flags: CtfFlag[] = [];
  private ctfWinnerSide: TeamSide | null = null;
  private ctfHintCooldown = 0;

  // Practice Range state
  private practiceLastHit = 0;
  private practiceTotalDamage = 0;
  private practiceSplats = 0;
  private practiceHits: Array<{ t: number; dmg: number }> = [];
  private practiceDummyHp = 1000;
  private practiceSparring = false;
  private practiceDummySpawns: Map<
    string,
    { x: number; y: number; maxHp: number; mobile: boolean; callsign: string }
  > = new Map();

  // Boss Challenge state
  private activeBossId: BossId = 'colossus';
  private bossSpec: BossEncounterSpec = BOSS_ENCOUNTERS.colossus;

  private roundEndTimer = 0;
  private roundWinnerSide: TeamSide | null = null;
  private roundWinnerLabel = '';
  private splitTimer = 0;
  private lastCountdownInt = 0;
  private reinkTriggered = false;
  private playerDeathDelay = 0;
  private statsCommitted = false;
  private splitsSurvived = 0;
  private demoRestartTimer = 0;
  private spectateTargetId: string | null = null;
  private lifetime: LifetimeStats;

  // Multiplayer room state
  private multiplayerActive = false;
  private localPlayerId = 'player';
  private mpInputTimer = 0;
  private mpQueuedDash = false;
  private mpQueuedReload = false;
  private mpQueuedAbility = false;
  private onMultiplayerInput?: (input: {
    moveX: number;
    moveY: number;
    aimAngle: number;
    targetX?: number;
    targetY?: number;
    firing: boolean;
    dash: boolean;
    reload: boolean;
    ability: boolean;
  }) => void;

  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hitStopTimer = 0;
  private hitMarkerTimer = 0;
  private hitMarkerDuration = 0.15;
  private hitMarkerKill = false;
  private hitMarkerCrit = false;
  private victoryConfettiTimer = 0;
  private flashAlpha = 0;
  private flashColor = '#ffffff';

  // Input state
  private keys = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualFire = false;
  private mouseScreenX = 0;
  private mouseScreenY = 0;
  private mouseWorldX = WORLD_WIDTH * 0.5;
  private mouseWorldY = WORLD_HEIGHT * 0.3;
  private mouseDown = false;
  private pointerActive = false;

  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private handleContextMenuBound: (e: MouseEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onUnlocksUpdate?: (ids: Set<string>) => void,
    onCoinsUpdate?: (coins: number) => void,
    onProgressionSave?: (payload: {
      coins: number;
      unlockedIds: Set<string>;
      loadout: CustomLoadout;
      lifetime: LifetimeStats;
    }) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D context unavailable');
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;
    this.onUnlocksUpdate = onUnlocksUpdate;
    this.onCoinsUpdate = onCoinsUpdate;
    this.onProgressionSave = onProgressionSave;
    this.lifetime = loadLifetimeStats();

    this.floorCanvas = document.createElement('canvas');
    this.floorCanvas.width = WORLD_WIDTH;
    this.floorCanvas.height = WORLD_HEIGHT;
    this.floorCtx = this.floorCanvas.getContext('2d')!;

    this.paintCanvas = document.createElement('canvas');
    this.paintCanvas.width = WORLD_WIDTH;
    this.paintCanvas.height = WORLD_HEIGHT;
    this.paintCtx = this.paintCanvas.getContext('2d')!;

    this.bunkerPaintCanvas = document.createElement('canvas');
    this.bunkerPaintCanvas.width = WORLD_WIDTH;
    this.bunkerPaintCanvas.height = WORLD_HEIGHT;
    this.bunkerPaintCtx = this.bunkerPaintCanvas.getContext('2d')!;

    this.handleResizeBound = this.handleResize.bind(this);
    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handlePointerMoveBound = this.handlePointerMove.bind(this);
    this.handlePointerDownBound = this.handlePointerDown.bind(this);
    this.handlePointerUpBound = this.handlePointerUp.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => e.preventDefault();

    this.attachEvents();
    this.handleResize();
    this.buildArenaFloor();
    this.setupDemoMatch();
    this.emitHud();
    this.startLoop();
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    this.canvas.addEventListener('pointermove', this.handlePointerMoveBound);
    this.canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    this.canvas.addEventListener('contextmenu', this.handleContextMenuBound);
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    this.canvas.removeEventListener('pointermove', this.handlePointerMoveBound);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenuBound);
  }

  private handleResize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssWidth = window.innerWidth;
    this.cssHeight = window.innerHeight;
    this.canvas.width = Math.round(this.cssWidth * this.dpr);
    this.canvas.height = Math.round(this.cssHeight * this.dpr);

    this.viewScale = Math.max(this.cssWidth / WORLD_WIDTH, this.cssHeight / WORLD_HEIGHT);
    this.viewWorldWidth = this.cssWidth / this.viewScale;
    this.viewWorldHeight = this.cssHeight / this.viewScale;
    this.viewOffsetX = 0;
    this.viewOffsetY = 0;
    this.updateCamera(0, true);
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.viewOffsetX) / this.viewScale + this.camX,
      y: (sy - this.viewOffsetY) / this.viewScale + this.camY,
    };
  }

  private configureWorldForMode(gameMode: GameMode, arenaId: ArenaId): void {
    this.activeGameMode = gameMode;
    const dims = getWorldDimensions(gameMode);
    this.worldWidth = dims.width;
    this.worldHeight = dims.height;
    this.turfCols = Math.ceil(dims.width / TURF_CELL);
    this.turfRows = Math.ceil(dims.height / TURF_CELL);

    if (this.floorCanvas.width !== dims.width || this.floorCanvas.height !== dims.height) {
      this.floorCanvas.width = dims.width;
      this.floorCanvas.height = dims.height;
      this.paintCanvas.width = dims.width;
      this.paintCanvas.height = dims.height;
      this.bunkerPaintCanvas.width = dims.width;
      this.bunkerPaintCanvas.height = dims.height;
    }

    const totalCells = this.turfCols * this.turfRows;
    if (this.turfGrid.length !== totalCells) {
      this.turfGrid = new Int8Array(totalCells).fill(-1);
    }

    const baseArena = ARENA_PRESETS.find((a) => a.id === arenaId) || ARENA_PRESETS[0];
    const scaled = scaleArenaForMode(baseArena, gameMode);
    if (gameMode === 'practice') {
      this.arena = {
        ...scaled,
        name: 'Practice Range',
        bunkers: [],
        movingBunkers: [],
      };
    } else {
      this.arena = scaled;
    }
    this.camX = 0;
    this.camY = 0;
  }

  private updateCamera(dt: number, snapImmediate = false): void {
    const visW = Math.min(this.worldWidth, this.viewWorldWidth);
    const visH = Math.min(this.worldHeight, this.viewWorldHeight);
    const maxCamX = Math.max(0, this.worldWidth - visW);
    const maxCamY = Math.max(0, this.worldHeight - visH);

    let focus: Drone | undefined;
    if (this.activeGameMode !== 'ctf' && this.state === 'TITLE_MENU') {
      const targetX = maxCamX * 0.5;
      const targetY = maxCamY * 0.5;
      if (snapImmediate) {
        this.camX = targetX;
        this.camY = targetY;
      } else {
        const k = 1 - Math.exp(-8 * dt);
        this.camX = lerp(this.camX, targetX, k);
        this.camY = lerp(this.camY, targetY, k);
      }
      return;
    }

    if (this.state === 'PLAYING') {
      focus = this.getPlayer();
    } else if (this.state === 'SPECTATING') {
      focus = this.drones.find((d) => d.id === this.spectateTargetId && d.alive) || this.drones.find((d) => d.alive);
    } else if (this.activeGameMode === 'ctf') {
      focus = this.drones.find((d) => d.alive && d.carryingFlagId) || this.drones.find((d) => d.alive);
    } else {
      focus = this.getPlayer() || this.drones.find((d) => d.alive);
    }

    const fx = focus ? focus.x : this.worldWidth * 0.5;
    const fy = focus ? focus.y : this.worldHeight * 0.5;
    const targetX = clamp(fx - visW * 0.5, 0, maxCamX);
    const targetY = clamp(fy - visH * 0.5, 0, maxCamY);

    if (snapImmediate) {
      this.camX = targetX;
      this.camY = targetY;
    } else {
      const k = 1 - Math.exp(-9.5 * dt);
      this.camX = lerp(this.camX, targetX, k);
      this.camY = lerp(this.camY, targetY, k);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    this.keys.add(code);

    if (code === 'KeyP' || code === 'Escape') {
      if (this.state === 'PLAYING') {
        this.setPaused(true);
      } else if (this.state === 'PAUSED') {
        this.setPaused(false);
      }
      return;
    }

    if (code === 'KeyR' && this.state === 'PLAYING') {
      this.triggerPlayerReload();
    }

    if (code === 'KeyE' && this.state === 'PLAYING') {
      this.triggerPlayerAbility();
    }

    if ((code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') && this.state === 'PLAYING') {
      this.tryPlayerDash();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handlePointerMove(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    const w = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
    this.mouseWorldX = w.x;
    this.mouseWorldY = w.y;
    this.pointerActive = true;
  }

  private handlePointerDown(e: PointerEvent): void {
    sound.unlock();
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    const w = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
    this.mouseWorldX = w.x;
    this.mouseWorldY = w.y;
    this.pointerActive = true;

    if (e.button === 2) {
      this.spawnTemporaryClickStamp(w.x, w.y);
      if (this.state === 'PLAYING') {
        this.triggerPlayerAbility();
      }
      return;
    }
    if (e.button !== 0) return;
    this.mouseDown = true;
    this.spawnTemporaryClickStamp(w.x, w.y);
  }

  private handlePointerUp(): void {
    this.mouseDown = false;
  }

  // Touch / Virtual Pad API for portrait touch play
  setVirtualMove(dx: number, dy: number): void {
    this.virtualMoveX = dx;
    this.virtualMoveY = dy;
  }

  setVirtualFire(active: boolean): void {
    sound.unlock();
    this.virtualFire = active;
  }

  triggerPlayerDash(): void {
    sound.unlock();
    if (this.state === 'PLAYING') {
      if (this.multiplayerActive) {
        this.mpQueuedDash = true;
        return;
      }
      this.tryPlayerDash();
    }
  }

  triggerPlayerReload(): void {
    if (this.multiplayerActive) {
      this.mpQueuedReload = true;
      return;
    }
    const player = this.getPlayer();
    if (player && player.alive && player.reloadTimer <= 0 && player.ammo < player.maxAmmo) {
      player.reloadTimer = player.reloadDuration;
      sound.playReload();
    }
  }

  triggerPlayerAbility(): void {
    sound.unlock();
    if (this.state !== 'PLAYING') return;
    const player = this.getPlayer();
    if (!player || !player.alive || player.abilityCooldown > 0) return;
    if (this.multiplayerActive) {
      this.mpQueuedAbility = true;
      return;
    }
    const tx = this.pointerActive ? this.mouseWorldX : player.x + Math.cos(player.angle) * 260;
    const ty = this.pointerActive ? this.mouseWorldY : player.y + Math.sin(player.angle) * 260;
    this.activateAbility(player, tx, ty);
  }

  revivePlayer(): boolean {
    if (this.coins < 5) return false;
    const player = this.getPlayer();
    if (!player || player.alive) return false;

    this.coins -= 5;
    saveCoins(this.coins);
    this.onCoinsUpdate?.(this.coins);
    this.emitProgressionSave();

    player.alive = true;
    player.hp = player.maxHp;
    player.shield = player.maxShield;
    player.ammo = player.maxAmmo;
    player.reloadTimer = 0;
    player.eliminatedAt = 0;
    player.spawnShieldTimer = 3.0;

    const basePt = this.computeBaseTeleportPoint(player.team);
    player.x = basePt.x;
    player.y = basePt.y;
    player.vx = 0;
    player.vy = 0;

    if (this.state === 'ELIMINATED' || this.state === 'SPECTATING') {
      this.state = 'PLAYING';
    }

    sound.playBaseTeleport();
    this.flashColor = '#10B981';
    this.flashAlpha = 0.3;
    this.updateCamera(0, true);
    this.emitHud();
    return true;
  }

  setConfig(partial: Partial<MatchConfig>): void {
    const prev = this.config;
    this.config = { ...prev, ...partial };
    if (partial.weaponClass !== undefined || partial.abilityType !== undefined) {
      saveCombatPrefs(this.config.weaponClass, this.config.abilityType);
    }
    if (this.state === 'TITLE_MENU' && !this.multiplayerActive) {
      if (
        (partial.arenaId && partial.arenaId !== prev.arenaId) ||
        (partial.gameMode && partial.gameMode !== prev.gameMode)
      ) {
        this.configureWorldForMode(this.config.gameMode, this.config.arenaId);
        this.buildArenaFloor();
        this.clearAllPaint();
      }
      if (
        partial.gameMode !== undefined ||
        partial.totalPlayers !== undefined ||
        partial.arenaId !== undefined ||
        partial.skill !== undefined ||
        partial.weaponClass !== undefined ||
        partial.abilityType !== undefined ||
        partial.bossId !== undefined
      ) {
        this.setupDemoMatch();
      }
    } else if (
      this.state === 'PLAYING' &&
      this.activeGameMode === 'practice' &&
      !this.multiplayerActive &&
      (partial.weaponClass !== undefined || partial.abilityType !== undefined)
    ) {
      const player = this.getPlayer();
      if (player) {
        if (partial.weaponClass !== undefined) {
          const spec = WEAPON_SPECS[partial.weaponClass];
          player.weaponClass = partial.weaponClass;
          player.maxAmmo = spec.maxAmmo;
          player.ammo = spec.maxAmmo;
          player.reloadDuration = spec.reloadDuration;
          player.reloadTimer = 0;
          player.fireCooldown = 0;
        }
        if (partial.abilityType !== undefined) {
          player.abilityType = partial.abilityType;
        }
        const abSpec = ABILITY_SPECS[player.abilityType];
        player.abilityMaxCooldown =
          player.weaponClass === 'rail' ? RAIL_AOE_COOLDOWN : abSpec.cooldown;
        player.abilityCooldown = 0;
      }
    }
    this.emitHud();
  }

  setEquippedBadge(badgeId: string): void {
    if (this.lifetime.unlockedBadges.includes(badgeId)) {
      this.lifetime = { ...this.lifetime, equippedBadge: badgeId };
      saveLifetimeStats(this.lifetime);
      this.emitProgressionSave();
      this.emitHud();
    }
  }

  setLoadout(loadout: CustomLoadout): void {
    this.playerLoadout = { ...loadout };
    const player = this.getPlayer();
    if (player) {
      player.loadout = { ...loadout };
    }
  }

  setPlayerGear(gear: GearLevels): void {
    this.playerGear = { ...gear };
    const player = this.getPlayer();
    if (player && !this.multiplayerActive) {
      player.gear = { ...gear };
      const newMaxHp = getGearArmorMaxHp(getEffectiveGearLevels(gear).armor);
      player.maxHp = newMaxHp;
      if (this.state === 'TITLE_MENU' || this.activeGameMode === 'practice') {
        player.hp = newMaxHp;
      } else {
        player.hp = Math.min(player.hp, newMaxHp);
      }
    }
  }

  resetPracticeStats(): void {
    this.practiceLastHit = 0;
    this.practiceTotalDamage = 0;
    this.practiceSplats = 0;
    this.practiceHits = [];
    this.emitHud();
  }

  private formatDummyHpLabel(hp: number): string {
    return hp >= 1000 ? `${Math.round((hp / 1000) * 10) / 10}K` : `${hp}`;
  }

  setPracticeDummyHp(hp: number): void {
    const cleanHp = clamp(Math.round(hp), 100, 100000);
    this.practiceDummyHp = cleanHp;
    const label = this.formatDummyHpLabel(cleanHp);
    for (const [id, spawn] of this.practiceDummySpawns.entries()) {
      spawn.maxHp = cleanHp;
      spawn.callsign =
        id === 'sparring-bot'
          ? 'Sparring Bot'
          : spawn.mobile
          ? `Mover ${label}`
          : `Dummy ${label}`;
    }
    if (this.activeGameMode === 'practice' && this.state === 'PLAYING') {
      for (const d of this.drones) {
        if (!d.isPlayer) {
          d.maxHp = cleanHp;
          d.hp = cleanHp;
          d.shield = 0;
          const sp = this.practiceDummySpawns.get(d.id);
          if (sp) d.callsign = sp.callsign;
        }
      }
    }
    this.emitHud();
  }

  setPracticeSparring(enabled: boolean): void {
    this.practiceSparring = enabled;
    if (this.activeGameMode === 'practice' && this.state === 'PLAYING') {
      const existingIdx = this.drones.findIndex((d) => d.id === 'sparring-bot');
      if (enabled && existingIdx === -1) {
        const sx = this.worldWidth * 0.5;
        const sy = 155;
        this.practiceDummySpawns.set('sparring-bot', {
          x: sx,
          y: sy,
          maxHp: this.practiceDummyHp,
          mobile: true,
          callsign: 'Sparring Bot',
        });
        const bot = this.createDrone(
          'sparring-bot',
          'Sparring Bot',
          false,
          1,
          'twinhose',
          'aegis_surge',
          sx,
          sy,
          this.teamB.color,
          createAiLoadout(),
          0.11,
          0.82,
          { ...this.playerGear }
        );
        bot.maxHp = this.practiceDummyHp;
        bot.hp = this.practiceDummyHp;
        this.drones.push(bot);
      } else if (!enabled && existingIdx >= 0) {
        this.drones.splice(existingIdx, 1);
        this.practiceDummySpawns.delete('sparring-bot');
      }
    }
    this.emitHud();
  }

  private triggerPlayerHitFeedback(
    x: number,
    y: number,
    radius: number,
    dmg: number,
    wasShielded: boolean,
    isCrit: boolean,
    killed: boolean
  ): void {
    if (this.state !== 'PLAYING' || dmg <= 0) return;
    this.hitMarkerTimer = this.hitMarkerDuration;
    this.hitMarkerKill = killed;
    this.hitMarkerCrit = isCrit;
    sound.playHitmarker(killed);
    this.floatingTexts.push({
      x: x + (Math.random() - 0.5) * 26,
      y: y - radius - 12,
      vy: -56,
      text: `-${dmg}`,
      color: killed ? '#DC2626' : isCrit ? '#D97706' : wasShielded ? '#0284C7' : '#14171C',
      life: 0.72,
      maxLife: 0.72,
      scale: killed || isCrit ? 1.14 : 0.96,
    });
  }

  private recordPracticeHit(attacker: Drone | null | undefined, dmg: number): void {
    if (this.activeGameMode !== 'practice' || !attacker?.isPlayer || dmg <= 0) return;
    this.practiceLastHit = dmg;
    this.practiceTotalDamage += dmg;
    this.practiceHits.push({ t: this.matchTime, dmg });
  }

  syncProgression(coins: number, unlockedIds: Set<string>): void {
    this.coins = coins;
    this.unlockedIds = new Set(unlockedIds);
    this.emitHud();
  }

  syncEx(totalEx: number): void {
    this.totalEx = Math.max(0, Math.floor(totalEx));
    this.recentExEarned = 0;
    this.recentLeveledUp = false;
    this.matchExEarned = 0;
    this.matchRoundExEarned = 0;
    this.matchLastStandingExBonus = 0;
    this.matchLeveledUp = false;
    this.emitHud();
  }

  syncAccountProfile(profile: {
    coins: number;
    unlockedIds: Set<string>;
    loadout: CustomLoadout;
    lifetime: LifetimeStats;
  }): void {
    this.coins = profile.coins;
    this.unlockedIds = new Set(profile.unlockedIds);
    this.playerLoadout = { ...profile.loadout };
    this.lifetime = { ...profile.lifetime };
    saveLifetimeStats(this.lifetime);
    const player = this.getPlayer();
    if (player) {
      player.loadout = { ...profile.loadout };
    }
    this.emitHud();
  }

  private emitProgressionSave(): void {
    this.onProgressionSave?.({
      coins: this.coins,
      unlockedIds: new Set(this.unlockedIds),
      loadout: { ...this.playerLoadout },
      lifetime: { ...this.lifetime },
    });
  }

  setMultiplayerInputHandler(
    handler?: (input: {
      moveX: number;
      moveY: number;
      aimAngle: number;
      targetX?: number;
      targetY?: number;
      firing: boolean;
      dash: boolean;
      reload: boolean;
      ability: boolean;
    }) => void
  ): void {
    this.onMultiplayerInput = handler;
  }

  startRemoteMatch(localPlayerId: string, arenaId: ArenaId, gameMode: GameMode = 'splits'): void {
    sound.unlock();
    this.multiplayerActive = true;
    this.localPlayerId = localPlayerId;
    this.configureWorldForMode(gameMode, arenaId);
    this.buildArenaFloor();
    this.clearAllPaint();
    this.resetTurf();
    this.drones = [];
    this.projectiles = [];
    this.paintBombs = [];
    this.particles = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.bracket = [];
    this.pickups = [];
    this.flags = [];
    this.teamAScore = 0;
    this.teamBScore = 0;
    this.ctfWinnerSide = null;
    this.recentUnlocks = [];
    this.matchUnlocks = [];
    this.matchCoinsEarned = 0;
    this.matchRewardBreakdown = null;
    this.recentCoinsEarned = 0;
    this.recentExEarned = 0;
    this.recentLeveledUp = false;
    this.matchExEarned = 0;
    this.matchRoundExEarned = 0;
    this.matchLastStandingExBonus = 0;
    this.matchLeveledUp = false;
    this.statsCommitted = false;
    this.splitsSurvived = 0;
    this.matchTime = 0;
    this.state = 'PLAYING';
    this.emitHud();
  }

  stopRemoteMatch(): void {
    this.multiplayerActive = false;
    this.localPlayerId = 'player';
    this.returnToTitle();
  }

  applyRemoteSnapshot(snap: {
    state: GameState;
    gameMode?: GameMode;
    round: number;
    arenaId: ArenaId;
    matchTime: number;
    totalStarting: number;
    teamA: TeamConfig;
    teamB: TeamConfig;
    drones: Drone[];
    projectiles: Projectile[];
    paintBombs: PaintBomb[];
    pickups: ArenaPickup[];
    turfGrid?: number[];
    bracket: SplitRecord[];
    killFeed: KillFeedItem[];
    roundWinnerSide: TeamSide | null;
    roundWinnerLabel: string;
    splitTimer: number;
    teamAScore?: number;
    teamBScore?: number;
    flags?: CtfFlag[];
    ctfWinnerSide?: TeamSide | null;
  }): void {
    if (!this.multiplayerActive) return;
    const snapMode: GameMode = snap.gameMode || 'splits';
    if (snap.arenaId !== this.arena.id || snapMode !== this.activeGameMode) {
      this.configureWorldForMode(snapMode, snap.arenaId);
      this.buildArenaFloor();
      this.clearAllPaint();
      this.resetTurf();
    }
    this.state = snap.state;
    this.round = snap.round;
    this.matchTime = snap.matchTime;
    this.teamA = snap.teamA;
    this.teamB = snap.teamB;
    this.teamAScore = snap.teamAScore ?? 0;
    this.teamBScore = snap.teamBScore ?? 0;
    this.flags = snap.flags || [];
    this.ctfWinnerSide = snap.ctfWinnerSide ?? null;
    this.drones = snap.drones.map((d) => ({
      ...d,
      isHuman: Boolean(d.isHuman),
      isPlayer: d.id === this.localPlayerId,
    }));
    this.projectiles = snap.projectiles;
    this.paintBombs = snap.paintBombs || [];
    this.pickups = snap.pickups;
    if (snap.turfGrid && snap.turfGrid.length === this.turfGrid.length) {
      for (let i = 0; i < snap.turfGrid.length; i++) {
        this.turfGrid[i] = snap.turfGrid[i];
      }
    }
    this.bracket = snap.bracket;
    this.killFeed = snap.killFeed;
    this.roundWinnerSide = snap.roundWinnerSide;
    this.roundWinnerLabel = snap.roundWinnerLabel;
    this.splitTimer = snap.splitTimer;
    this.config.totalPlayers = (snap.totalStarting as 16 | 32 | 64) || 16;
    if (this.state === 'SPECTATING') {
      this.ensureSpectateTarget();
    }
    this.updateCamera(0.05, this.camX === 0 && this.camY === 0);
    this.emitHud();
  }

  applyRemoteEvent(ev: {
    kind: string;
    x?: number;
    y?: number;
    color?: string;
    darkColor?: string;
    stampId?: string;
    burstId?: string;
    victimColor?: string;
    team?: TeamSide;
    size?: number;
    vx?: number;
    vy?: number;
    isElim?: boolean;
    playerId?: string;
    won?: boolean;
    placement?: number;
    splitsSurvived?: number;
    elims?: number;
    pickupType?: PickupType;
    unlockCount?: number;
  }): void {
    if (!this.multiplayerActive) return;
    if (ev.kind === 'splat' && ev.x !== undefined && ev.y !== undefined) {
      this.stampPaintSplatter(
        ev.x,
        ev.y,
        ev.color || '#1D63ED',
        ev.darkColor || '#123F9B',
        ev.size || 12,
        ev.vx || 0,
        ev.vy || 0,
        Boolean(ev.isElim),
        ev.stampId || 'stamp-splat-0',
        ev.team
      );
      if (ev.isElim) {
        this.spawnEliminationBurst(
          ev.x,
          ev.y,
          ev.color || '#1D63ED',
          ev.victimColor || '#F04E37',
          ev.burstId || 'burst-droplets-0'
        );
        sound.playSplat(ev.playerId === this.localPlayerId);
      }
    } else if (ev.kind === 'bomb' && ev.x !== undefined && ev.y !== undefined) {
      this.stampPaintSplatter(
        ev.x,
        ev.y,
        ev.color || '#1D63ED',
        ev.darkColor || '#123F9B',
        44,
        0,
        0,
        true,
        ev.stampId || 'stamp-splat-0',
        ev.team
      );
      this.particles.push({
        x: ev.x,
        y: ev.y,
        vx: 0,
        vy: 0,
        size: (ev.size || SECONDARY_ABILITY_RADIUS) * 0.55,
        color: ev.color || '#1D63ED',
        alpha: 0.95,
        life: 0.45,
        maxLife: 0.45,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
      sound.playPaintBomb();
    } else if (ev.kind === 'emp' && ev.x !== undefined && ev.y !== undefined) {
      this.particles.push({
        x: ev.x,
        y: ev.y,
        vx: 0,
        vy: 0,
        size: (ev.size || SECONDARY_ABILITY_RADIUS) * 0.45,
        color: '#38BDF8',
        alpha: 0.9,
        life: 0.42,
        maxLife: 0.42,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
      sound.playEmpPulse();
    } else if (ev.kind === 'aegis' && ev.x !== undefined && ev.y !== undefined) {
      this.particles.push({
        x: ev.x,
        y: ev.y,
        vx: 0,
        vy: 0,
        size: (ev.size || AEGIS_RADIUS) * 0.45,
        color: '#10B981',
        alpha: 0.92,
        life: 0.4,
        maxLife: 0.4,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        this.particles.push({
          x: ev.x,
          y: ev.y,
          vx: Math.cos(a) * 260,
          vy: Math.sin(a) * 260,
          size: 4.5,
          color: i % 2 === 0 ? '#10B981' : '#FFFFFF',
          alpha: 0.95,
          life: 0.28,
          maxLife: 0.28,
          drag: 5,
          kind: 'spark',
          rotation: a,
          vRot: 8,
        });
      }
      sound.playAegisSurge();
    } else if (ev.kind === 'hit_confirm' && ev.x !== undefined && ev.y !== undefined && ev.size) {
      const dmg = Math.round(ev.size);
      const killed = Boolean(ev.isElim);
      const wasShielded = ev.pickupType === 'shield';
      const isCrit = ev.pickupType === 'overdrive';
      this.triggerPlayerHitFeedback(ev.x, ev.y, 18, dmg, wasShielded, isCrit, killed);
    } else if (ev.kind === 'rail_aoe' && ev.x !== undefined && ev.y !== undefined) {
      this.stampPaintSplatter(
        ev.x,
        ev.y,
        ev.color || '#F59E0B',
        ev.darkColor || '#B45309',
        44,
        0,
        0,
        true,
        ev.stampId || 'stamp-splat-0',
        ev.team
      );
      this.paintTurfCircle(ev.x, ev.y, (ev.size || RAIL_AOE_RADIUS) * 0.85, ev.team ?? 0);
      this.particles.push({
        x: ev.x,
        y: ev.y,
        vx: 0,
        vy: 0,
        size: 26,
        color: ev.color || '#F59E0B',
        alpha: 0.95,
        life: 0.38,
        maxLife: 0.38,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
      sound.playPaintBomb();
    } else if (ev.kind === 'boost' && ev.playerId === this.localPlayerId) {
      sound.playBoostPad();
    } else if (ev.kind === 'pickup' && ev.playerId === this.localPlayerId && ev.pickupType) {
      sound.playPickup(ev.pickupType);
    } else if (ev.kind === 'split') {
      sound.playSplit();
      this.recentUnlocks = [];
      this.recentExEarned = 0;
      this.recentLeveledUp = false;
      if (ev.unlockCount && ev.unlockCount > 0) {
        this.splitsSurvived += 1;
        this.grantEx(EX_REWARDS.ROUND_WIN, false);
      }
    } else if (ev.kind === 'flag_pickup' && ev.x !== undefined && ev.y !== undefined) {
      if (ev.playerId === this.localPlayerId || this.state === 'PLAYING') {
        sound.playFlagPickup();
      }
      this.particles.push({
        x: ev.x,
        y: ev.y,
        vx: 0,
        vy: 0,
        size: 18,
        color: ev.color || '#F59E0B',
        alpha: 0.95,
        life: 0.36,
        maxLife: 0.36,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
    } else if (ev.kind === 'flag_capture' && ev.x !== undefined && ev.y !== undefined) {
      sound.playFlagCapture(Boolean(ev.size && ev.size >= 5));
      this.spawnConfettiBurst(ev.x, ev.y, ev.color || '#1D63ED');
    } else if (ev.kind === 'flag_return') {
      sound.playFlagReturn();
    } else if (ev.kind === 'teleport' && ev.x !== undefined && ev.y !== undefined) {
      this.particles.push({
        x: ev.x,
        y: ev.y,
        vx: 0,
        vy: 0,
        size: 22,
        color: ev.color || '#38BDF8',
        alpha: 0.92,
        life: 0.38,
        maxLife: 0.38,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
      if (ev.playerId === this.localPlayerId) {
        sound.playBaseTeleport();
        this.flashColor = ev.color || '#38BDF8';
        this.flashAlpha = 0.24;
        this.updateCamera(0, true);
      }
    } else if (ev.kind === 'match_end' && ev.playerId === this.localPlayerId) {
      if (ev.won) {
        this.grantEx(EX_REWARDS.ROUND_WIN, false);
        if (this.activeGameMode !== 'ctf') {
          this.grantEx(EX_REWARDS.LAST_STANDING_BONUS, true);
        }
        sound.playVictory();
      } else {
        sound.playEliminated();
      }
      this.commitExternalMatchStats(
        Boolean(ev.won),
        ev.placement || 1,
        ev.splitsSurvived || this.splitsSurvived,
        ev.elims || 0
      );
      this.emitHud();
    }
  }

  startMatch(): void {
    sound.unlock();
    this.multiplayerActive = false;
    this.localPlayerId = 'player';
    this.configureWorldForMode(this.config.gameMode, this.config.arenaId);
    this.buildArenaFloor();
    this.clearAllPaint();
    this.resetTurf();
    this.initMatch(true);
    this.state = 'PLAYING';
    this.updateCamera(0, true);
    sound.playCountdownTick(true);
    this.emitHud();
  }

  returnToTitle(): void {
    this.multiplayerActive = false;
    this.localPlayerId = 'player';
    this.mouseDown = false;
    this.virtualFire = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.keys.clear();
    this.state = 'TITLE_MENU';
    this.configureWorldForMode(this.config.gameMode, this.config.arenaId);
    this.buildArenaFloor();
    this.clearAllPaint();
    this.resetTurf();
    this.setupDemoMatch();
    this.updateCamera(0, true);
    this.emitHud();
  }

  setPaused(paused: boolean): void {
    if (this.multiplayerActive) return;
    if (paused && this.state === 'PLAYING') {
      this.state = 'PAUSED';
      this.mouseDown = false;
      this.virtualFire = false;
      this.emitHud();
    } else if (!paused && this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.lastTimestamp = performance.now();
      this.emitHud();
    }
  }

  watchFinish(): void {
    if (this.state === 'ELIMINATED') {
      this.state = 'SPECTATING';
      this.ensureSpectateTarget();
      this.emitHud();
    }
  }

  toggleMute(): boolean {
    const muted = sound.toggleMute();
    this.emitHud();
    return muted;
  }

  skipSplitCountdown(): void {
    if (this.multiplayerActive) return;
    if (this.state === 'ROUND_SPLIT' || (this.state === 'SPECTATING' && this.splitTimer > 0)) {
      if (!this.reinkTriggered) {
        this.applyReinkEffects();
      }
      for (const d of this.drones) {
        if (d.alive) {
          d.x = d.splitTargetX;
          d.y = d.splitTargetY;
        }
      }
      this.splitTimer = 0.05;
    }
  }

  private setupDemoMatch(): void {
    this.initMatch(false);
    this.state = 'TITLE_MENU';
    this.demoRestartTimer = 0;
  }

  private initMatch(includePlayer: boolean): void {
    this.round = 1;
    this.matchTime = 0;
    this.paletteCursor = 2;
    this.teamA = TEAM_PALETTE[0];
    this.teamB = TEAM_PALETTE[1];
    this.projectiles = [];
    this.paintBombs = [];
    this.particles = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.bracket = [];
    this.pickups = [];
    this.playedArenaIds = new Set([this.arena.id]);
    this.teamAScore = 0;
    this.teamBScore = 0;
    this.ctfWinnerSide = null;
    this.ctfHintCooldown = 0;
    this.flags = this.activeGameMode === 'ctf' ? this.createInitialFlags() : [];
    this.practiceDummySpawns.clear();
    this.practiceLastHit = 0;
    this.practiceTotalDamage = 0;
    this.practiceSplats = 0;
    this.practiceHits = [];

    const isPracticeSession = this.activeGameMode === 'practice' && includePlayer;
    if (!isPracticeSession) {
      this.spawnSymmetricPickup();
      this.spawnSymmetricPickup();
      if (this.activeGameMode === 'ctf') {
        this.spawnSymmetricPickup();
        this.spawnSymmetricPickup();
      }
    }
    this.pickupSpawnTimer = 6.5;
    this.resetTurf();
    this.roundWinnerSide = null;
    this.roundWinnerLabel = '';
    this.roundEndTimer = 0;
    this.splitTimer = 0;
    this.lastCountdownInt = 0;
    this.playerDeathDelay = 0;
    this.statsCommitted = false;
    this.splitsSurvived = 0;
    this.recentUnlocks = [];
    this.matchUnlocks = [];
    this.matchCoinsEarned = 0;
    this.matchRewardBreakdown = null;
    this.recentCoinsEarned = 0;
    this.recentExEarned = 0;
    this.recentLeveledUp = false;
    this.matchExEarned = 0;
    this.matchRoundExEarned = 0;
    this.matchLastStandingExBonus = 0;
    this.matchLeveledUp = false;
    this.victoryConfettiTimer = 0;
    this.shakeMag = 0;
    this.flashAlpha = 0;
    this.spectateTargetId = null;

    this.drones = [];

    if (isPracticeSession) {
      const px = this.worldWidth * 0.5;
      const py = this.worldHeight - 170;
      this.drones.push(
        this.createDrone(
          'player',
          'You',
          true,
          0,
          this.config.weaponClass,
          this.config.abilityType,
          px,
          py,
          this.teamA.color,
          { ...this.playerLoadout },
          0.09,
          0.88
        )
      );

      const hpLabel = this.formatDummyHpLabel(this.practiceDummyHp);
      const dummies: Array<{
        id: string;
        callsign: string;
        x: number;
        y: number;
        maxHp: number;
        mobile: boolean;
      }> = [
        { id: 'dummy-1', callsign: `Dummy ${hpLabel}`, x: this.worldWidth * 0.2, y: 260, maxHp: this.practiceDummyHp, mobile: false },
        { id: 'dummy-2', callsign: `Dummy ${hpLabel}`, x: this.worldWidth * 0.38, y: 210, maxHp: this.practiceDummyHp, mobile: false },
        { id: 'dummy-3', callsign: `Dummy ${hpLabel}`, x: this.worldWidth * 0.5, y: 310, maxHp: this.practiceDummyHp, mobile: false },
        { id: 'dummy-4', callsign: `Dummy ${hpLabel}`, x: this.worldWidth * 0.62, y: 210, maxHp: this.practiceDummyHp, mobile: false },
        { id: 'dummy-5', callsign: `Dummy ${hpLabel}`, x: this.worldWidth * 0.8, y: 260, maxHp: this.practiceDummyHp, mobile: false },
        { id: 'dummy-6', callsign: `Mover ${hpLabel}`, x: this.worldWidth * 0.5, y: 455, maxHp: this.practiceDummyHp, mobile: true },
      ];

      for (const spec of dummies) {
        this.practiceDummySpawns.set(spec.id, {
          x: spec.x,
          y: spec.y,
          maxHp: spec.maxHp,
          mobile: spec.mobile,
          callsign: spec.callsign,
        });
        const dummy = this.createDrone(
          spec.id,
          spec.callsign,
          false,
          1,
          'blaster',
          'paint_bomb',
          spec.x,
          spec.y,
          this.teamB.color,
          createAiLoadout(),
          1,
          0,
          { ...DEFAULT_GEAR_LEVELS }
        );
        dummy.maxHp = spec.maxHp;
        dummy.hp = spec.maxHp;
        this.drones.push(dummy);
      }

      if (this.practiceSparring) {
        this.practiceDummySpawns.set('sparring-bot', {
          x: this.worldWidth * 0.5,
          y: 155,
          maxHp: this.practiceDummyHp,
          mobile: true,
          callsign: 'Sparring Bot',
        });
        const bot = this.createDrone(
          'sparring-bot',
          'Sparring Bot',
          false,
          1,
          'twinhose',
          'aegis_surge',
          this.worldWidth * 0.5,
          155,
          this.teamB.color,
          createAiLoadout(),
          0.11,
          0.82,
          { ...this.playerGear }
        );
        bot.maxHp = this.practiceDummyHp;
        bot.hp = this.practiceDummyHp;
        this.drones.push(bot);
      }
      return;
    }

    if (this.activeGameMode === 'boss') {
      this.activeBossId = this.config.bossId || 'colossus';
      this.bossSpec = BOSS_ENCOUNTERS[this.activeBossId] || BOSS_ENCOUNTERS.colossus;

      const total = this.config.totalPlayers;
      const half = total / 2;
      const squadCount = Math.max(2, half - 1);
      const shuffledNames = [...CALLSIGNS].sort(() => Math.random() - 0.5);
      let nameIdx = 0;

      const bottomSpawns = this.computeTeamSpawns(0, squadCount);
      const topSpawns = this.computeTeamSpawns(1, squadCount);

      const hardcore = this.config.skill === 'hardcore';
      const pro = this.config.skill === 'pro' || hardcore;
      const equalReaction = pro ? 0.09 : 0.16;
      const equalAccuracy = pro ? 0.88 : 0.72;
      const botGearOverride: GearLevels | undefined = hardcore ? { ...this.playerGear } : undefined;
      const botWeapons: WeaponClass[] = ['blaster', 'scatter', 'rail', 'twinhose'];
      const botAbilities: AbilityType[] = ['paint_bomb', 'emp_pulse', 'aegis_surge'];

      for (let i = 0; i < squadCount; i++) {
        const isPlayer = includePlayer && i === Math.floor(squadCount / 2);
        const pos = bottomSpawns[i];
        const wClass = isPlayer ? this.config.weaponClass : botWeapons[i % botWeapons.length];
        const abType = isPlayer ? this.config.abilityType : botAbilities[i % botAbilities.length];
        this.drones.push(
          this.createDrone(
            isPlayer ? 'player' : `d-a-${i}`,
            isPlayer ? 'You' : shuffledNames[nameIdx++ % shuffledNames.length],
            isPlayer,
            0,
            wClass,
            abType,
            pos.x,
            pos.y,
            this.teamA.color,
            isPlayer ? { ...this.playerLoadout } : createAiLoadout(),
            equalReaction,
            equalAccuracy,
            isPlayer ? undefined : botGearOverride
          )
        );
      }

      for (let i = 0; i < squadCount; i++) {
        const pos = topSpawns[i];
        const isMirroredPlayerSlot = includePlayer && i === Math.floor(squadCount / 2);
        const wClass = isMirroredPlayerSlot ? this.config.weaponClass : botWeapons[i % botWeapons.length];
        const abType = isMirroredPlayerSlot ? this.config.abilityType : botAbilities[i % botAbilities.length];
        this.drones.push(
          this.createDrone(
            `d-b-${i}`,
            shuffledNames[nameIdx++ % shuffledNames.length],
            false,
            1,
            wClass,
            abType,
            pos.x,
            pos.y,
            this.teamB.color,
            createAiLoadout(),
            equalReaction,
            equalAccuracy,
            botGearOverride
          )
        );
      }

      const bossGear: GearLevels = { armor: 0, engine: 3, blades: 3, blaster: 0 };
      const bossWeapon: WeaponClass =
        this.activeBossId === 'valkyries'
          ? 'twinhose'
          : this.activeBossId === 'sovereign'
          ? 'twinhose'
          : 'scatter';
      const bossAbility: AbilityType =
        this.activeBossId === 'valkyries'
          ? 'aegis_surge'
          : this.activeBossId === 'sovereign'
          ? 'emp_pulse'
          : 'paint_bomb';

      const spawnBossLeaders = (side: TeamSide) => {
        const tCfg = this.getTeamConfig(side);
        const bx = this.worldWidth * 0.5;
        const by = side === 0 ? this.worldHeight - 135 : 135;
        const bossOffsets = [-130, 130];

        for (let idx = 0; idx < 2; idx++) {
          const bossId = side === 0 ? `boss-a-${idx + 1}` : `boss-b-${idx + 1}`;
          const callsignPrefix = side === 0 ? 'Ally' : 'Enemy';
          const bossCallsign =
            this.activeBossId === 'valkyries'
              ? idx === 0
                ? `${callsignPrefix} Valkyrie Alpha`
                : `${callsignPrefix} Valkyrie Omega`
              : idx === 0
              ? `${callsignPrefix} ${this.bossSpec.name} I`
              : `${callsignPrefix} ${this.bossSpec.name} II`;

          const bLoadout: CustomLoadout = {
            ...createAiLoadout(),
            chassis: this.activeBossId === 'sovereign' ? 'chassis-interceptor-0' : 'chassis-saw-0',
            gun: this.activeBossId === 'valkyries' ? 'gun-twin-0' : 'gun-cannon-0',
          };
          const bossDrone = this.createDrone(
            bossId,
            bossCallsign,
            false,
            side,
            bossWeapon,
            bossAbility,
            bx + bossOffsets[idx],
            by,
            tCfg.color,
            bLoadout,
            0.07,
            0.92,
            bossGear
          );
          bossDrone.isBoss = true;
          bossDrone.bossPhase = 1;
          bossDrone.bossPatternTimer = side === 0 ? 1.5 + idx * 0.4 : 1.9 + idx * 0.4;
          bossDrone.bossBurstIndex = 0;
          bossDrone.bossMinionCooldown = 3.5;
          bossDrone.radius = 34;
          bossDrone.maxHp = this.bossSpec.bossHp;
          bossDrone.hp = this.bossSpec.bossHp;
          bossDrone.maxShield = Math.max(this.bossSpec.bossShield, 2500);
          bossDrone.shield = this.bossSpec.bossShield;
          bossDrone.maxAmmo = 40;
          bossDrone.ammo = 40;
          this.drones.push(bossDrone);
        }

        if (this.activeBossId === 'sovereign') {
          for (let idx = 0; idx < 2; idx++) {
            const escort = this.createDrone(
              `boss-minion-${side === 0 ? 'a' : 'b'}-${idx}`,
              `${side === 0 ? 'Ally' : 'Enemy'} Apex Guard ${idx + 1}`,
              false,
              side,
              'blaster',
              'emp_pulse',
              this.worldWidth * (side === 0 ? 0.65 + idx * 0.2 : 0.15 + idx * 0.2),
              side === 0 ? this.worldHeight - 190 : 190,
              tCfg.color,
              createAiLoadout(),
              0.11,
              0.84,
              { armor: 1, engine: 1, blades: 1, blaster: 1 }
            );
            escort.maxHp = 1100;
            escort.hp = 1100;
            this.drones.push(escort);
          }
        }
      };

      spawnBossLeaders(0);
      spawnBossLeaders(1);

      this.bracket.push({
        round: 1,
        arenaName: this.arena.name,
        teamAName: this.teamA.name,
        teamAColor: this.teamA.color,
        teamACount: this.drones.filter((d) => d.team === 0).length,
        teamBName: this.teamB.name,
        teamBColor: this.teamB.color,
        teamBCount: this.drones.filter((d) => d.team === 1).length,
        winnerSide: null,
        winnerName: null,
        winnerColor: null,
        survivorsRemaining: null,
      });

      if (includePlayer) {
        sound.playBossAlert();
      }
      return;
    }

    const total = this.config.totalPlayers;
    const half = total / 2;

    const shuffledNames = [...CALLSIGNS].sort(() => Math.random() - 0.5);
    let nameIdx = 0;

    // Team 0 spawns at Bottom (facing up), Team 1 spawns at Top (facing down)
    const bottomSpawns = this.computeTeamSpawns(0, half);
    const topSpawns = this.computeTeamSpawns(1, half);

    // Equal strength: identical skill baseline and mirrored weapons across both teams
    const hardcore = this.config.skill === 'hardcore';
    const pro = this.config.skill === 'pro' || hardcore;
    const equalReaction = pro ? 0.09 : 0.16;
    const equalAccuracy = pro ? 0.88 : 0.72;
    const botGearOverride: GearLevels | undefined = hardcore ? { ...this.playerGear } : undefined;
    const botWeapons: WeaponClass[] = ['blaster', 'scatter', 'rail', 'twinhose'];
    const botAbilities: AbilityType[] = ['paint_bomb', 'emp_pulse', 'aegis_surge'];

    for (let i = 0; i < half; i++) {
      const isPlayer = includePlayer && i === Math.floor(half / 2);
      const pos = bottomSpawns[i];
      const wClass = isPlayer ? this.config.weaponClass : botWeapons[i % botWeapons.length];
      const abType = isPlayer ? this.config.abilityType : botAbilities[i % botAbilities.length];
      this.drones.push(
        this.createDrone(
          isPlayer ? 'player' : `d-a-${i}`,
          isPlayer ? 'You' : shuffledNames[nameIdx++ % shuffledNames.length],
          isPlayer,
          0,
          wClass,
          abType,
          pos.x,
          pos.y,
          this.teamA.color,
          isPlayer ? { ...this.playerLoadout } : createAiLoadout(),
          equalReaction,
          equalAccuracy,
          isPlayer ? undefined : botGearOverride
        )
      );
    }

    for (let i = 0; i < half; i++) {
      const pos = topSpawns[i];
      const isMirroredPlayerSlot = includePlayer && i === Math.floor(half / 2);
      const wClass = isMirroredPlayerSlot ? this.config.weaponClass : botWeapons[i % botWeapons.length];
      const abType = isMirroredPlayerSlot ? this.config.abilityType : botAbilities[i % botAbilities.length];
      this.drones.push(
        this.createDrone(
          `d-b-${i}`,
          shuffledNames[nameIdx++ % shuffledNames.length],
          false,
          1,
          wClass,
          abType,
          pos.x,
          pos.y,
          this.teamB.color,
          createAiLoadout(),
          equalReaction,
          equalAccuracy,
          botGearOverride
        )
      );
    }

    this.bracket.push({
      round: 1,
      arenaName: this.arena.name,
      teamAName: this.teamA.name,
      teamAColor: this.teamA.color,
      teamACount: half,
      teamBName: this.teamB.name,
      teamBColor: this.teamB.color,
      teamBCount: half,
      winnerSide: null,
      winnerName: null,
      winnerColor: null,
      survivorsRemaining: null,
    });
  }

  private createDrone(
    id: string,
    callsign: string,
    isPlayer: boolean,
    team: TeamSide,
    weaponClass: WeaponClass,
    abilityType: AbilityType,
    x: number,
    y: number,
    teamColor: string,
    loadout: CustomLoadout,
    aiReactionLag: number,
    aiAccuracy: number,
    overrideGear?: GearLevels
  ): Drone {
    // Bottom team faces up (-PI/2), Top team faces down (+PI/2)
    const angle = team === 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    const weapon = WEAPON_SPECS[weaponClass];
    const ability = ABILITY_SPECS[abilityType];
    const droneGear: GearLevels = overrideGear
      ? { ...overrideGear }
      : isPlayer
      ? { ...this.playerGear }
      : { ...DEFAULT_GEAR_LEVELS };
    const droneMaxHp = getGearArmorMaxHp(getEffectiveGearLevels(droneGear).armor);
    return {
      id,
      callsign,
      isPlayer,
      isHuman: isPlayer,
      team,
      weaponClass,
      abilityType,
      loadout,
      gear: droneGear,
      x,
      y,
      vx: 0,
      vy: 0,
      angle,
      targetAngle: angle,
      radius: PHYSICS.DRONE_RADIUS,
      hp: droneMaxHp,
      maxHp: droneMaxHp,
      shield: 0,
      maxShield: 500,
      alive: true,
      eliminatedAt: 0,
      placement: 1,

      ammo: weapon.maxAmmo,
      maxAmmo: weapon.maxAmmo,
      fireCooldown: 0.15,
      reloadTimer: 0,
      reloadDuration: weapon.reloadDuration,
      recoil: 0,
      barrelSide: 1,
      scatterTimer: 0,
      overdriveTimer: 0,
      turboTimer: 0,
      empSlowTimer: 0,
      abilityCooldown: weaponClass === 'rail' ? 0 : 1.5,
      abilityMaxCooldown: weaponClass === 'rail' ? RAIL_AOE_COOLDOWN : ability.cooldown,
      boostPadCooldown: 0,
      turfState: 'neutral',
      carryingFlagId: null,
      spawnShieldTimer: 0,

      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 0,
      dashDirY: 0,

      rotorPhase: Math.random() * Math.PI * 2,
      hoverPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      paintMarks: [],
      trailNodes: [],
      trailSpawnAcc: 0,
      elims: 0,
      shotsFired: 0,
      shotsHit: 0,
      damageDealt: 0,
      previousTeamColor: teamColor,
      reinkFlash: 0,

      splitStartX: x,
      splitStartY: y,
      splitTargetX: x,
      splitTargetY: y,

      aiTargetId: null,
      aiStrafeDir: Math.random() < 0.5 ? -1 : 1,
      aiStrafeTimer: 0.7 + Math.random() * 0.9,
      aiDecisionTimer: Math.random() * 0.25,
      aiWaypointX: x,
      aiWaypointY: y,
      aiReactionLag,
      aiAccuracy,
      aiBurstTimer: 0.55,
      aiResting: false,
      aiPrevX: x,
      aiPrevY: y,
      aiStuckTimer: 0,
    };
  }

  private createInitialFlags(): CtfFlag[] {
    const cx = this.worldWidth * 0.5;
    const cy = this.worldHeight * 0.5;
    return [
      {
        id: 'teamA',
        ownerTeam: 0,
        points: 5,
        homeX: cx,
        homeY: this.worldHeight - 180,
        x: cx,
        y: this.worldHeight - 180,
        status: 'home',
        carrierId: null,
        returnTimer: 0,
      },
      {
        id: 'teamB',
        ownerTeam: 1,
        points: 5,
        homeX: cx,
        homeY: 180,
        x: cx,
        y: 180,
        status: 'home',
        carrierId: null,
        returnTimer: 0,
      },
      {
        id: 'mid',
        ownerTeam: null,
        points: 1,
        homeX: cx,
        homeY: cy,
        x: cx,
        y: cy,
        status: 'home',
        carrierId: null,
        returnTimer: 0,
      },
    ];
  }

  private computeTeamSpawns(side: TeamSide, count: number): { x: number; y: number }[] {
    const spawns: { x: number; y: number }[] = [];
    const baseRows = count > 8 ? 2 : 1;
    const colsPerRow = Math.ceil(count / baseRows);
    const minX = ARENA_MARGIN + (this.activeGameMode === 'ctf' ? 220 : 88);
    const maxX = this.worldWidth - ARENA_MARGIN - (this.activeGameMode === 'ctf' ? 220 : 88);

    let idx = 0;
    for (let r = 0; r < baseRows; r++) {
      // Side 0 = Bottom endzone, Side 1 = Top endzone (strictly mirrored)
      const baseDepth = this.activeGameMode === 'ctf' ? 96 : 84;
      const rowStep = this.activeGameMode === 'ctf' ? 68 : 56;
      const rowY =
        side === 0
          ? this.worldHeight - baseDepth - r * rowStep
          : baseDepth + r * rowStep;
      const inThisRow = Math.min(colsPerRow, count - idx);
      for (let c = 0; c < inThisRow; c++) {
        const t = inThisRow === 1 ? 0.5 : c / (inThisRow - 1);
        let sx = lerp(minX, maxX, t);
        let sy = rowY;
        for (const b of this.arena.bunkers) {
          const res = resolveCircleRect(sx, sy, PHYSICS.DRONE_RADIUS + 14, b.x, b.y, b.w, b.h);
          if (res.hit) {
            sx = clamp(res.x, ARENA_MARGIN + 30, this.worldWidth - ARENA_MARGIN - 30);
            sy = clamp(res.y, ARENA_MARGIN + 30, this.worldHeight - ARENA_MARGIN - 30);
          }
        }
        spawns.push({ x: sx, y: sy });
        idx++;
      }
    }
    return spawns;
  }

  private computeBaseTeleportPoint(side: TeamSide): { x: number; y: number } {
    const cx = this.worldWidth * 0.5;
    let sx = cx + (Math.random() - 0.5) * 420;
    let sy = side === 0 ? this.worldHeight - 102 : 102;
    for (const b of this.arena.bunkers) {
      const res = resolveCircleRect(sx, sy, PHYSICS.DRONE_RADIUS + 14, b.x, b.y, b.w, b.h);
      if (res.hit) {
        sx = clamp(res.x, ARENA_MARGIN + 40, this.worldWidth - ARENA_MARGIN - 40);
        sy = clamp(res.y, ARENA_MARGIN + 40, this.worldHeight - ARENA_MARGIN - 40);
      }
    }
    return { x: sx, y: sy };
  }

  private clearAllPaint(): void {
    this.paintCtx.clearRect(0, 0, this.worldWidth, this.worldHeight);
    this.bunkerPaintCtx.clearRect(0, 0, this.worldWidth, this.worldHeight);
    this.temporaryClickStamps = [];
  }

  private resetTurf(): void {
    this.turfGrid.fill(-1);
  }

  private paintTurfCircle(x: number, y: number, radius: number, team: TeamSide): void {
    const minCol = clamp(Math.floor((x - radius) / TURF_CELL), 0, this.turfCols - 1);
    const maxCol = clamp(Math.floor((x + radius) / TURF_CELL), 0, this.turfCols - 1);
    const minRow = clamp(Math.floor((y - radius) / TURF_CELL), 0, this.turfRows - 1);
    const maxRow = clamp(Math.floor((y + radius) / TURF_CELL), 0, this.turfRows - 1);
    const rSq = radius * radius;

    for (let row = minRow; row <= maxRow; row++) {
      const cy = (row + 0.5) * TURF_CELL;
      for (let col = minCol; col <= maxCol; col++) {
        const cx = (col + 0.5) * TURF_CELL;
        const dx = cx - x;
        const dy = cy - y;
        if (dx * dx + dy * dy <= rSq) {
          this.turfGrid[row * this.turfCols + col] = team;
        }
      }
    }
  }

  private sampleTurf(x: number, y: number, team: TeamSide): TurfState {
    const col = clamp(Math.floor(x / TURF_CELL), 0, this.turfCols - 1);
    const row = clamp(Math.floor(y / TURF_CELL), 0, this.turfRows - 1);
    const cell = this.turfGrid[row * this.turfCols + col];
    if (cell === -1) return 'neutral';
    return cell === team ? 'friendly' : 'enemy';
  }

  private getAllActiveBunkers(): Bunker[] {
    return [...this.arena.bunkers, ...getMovingBunkersAt(this.arena, this.matchTime)];
  }

  private getDroneSpeedMultiplier(d: Drone): number {
    let mult = d.turfState === 'friendly' ? 1.18 : d.turfState === 'enemy' ? 0.82 : 1.0;
    if (d.turboTimer > 0) mult *= 1.28;
    let empSlowed = d.empSlowTimer > 0;
    if (!empSlowed) {
      for (const enemy of this.drones) {
        if (enemy.alive && enemy.team !== d.team && enemy.empAuraTimer && enemy.empAuraTimer > 0) {
          if (dist(enemy.x, enemy.y, d.x, d.y) <= SECONDARY_ABILITY_RADIUS + d.radius) {
            empSlowed = true;
            break;
          }
        }
      }
    }
    if (empSlowed) mult *= EMP_SLOW_MULT;
    if (d.carryingFlagId) mult *= 0.93;
    mult *= getGearSpeedMult(d.gear?.engine ?? 0);
    return mult;
  }

  private fadeFloorPaint(keepOpacity: number): void {
    this.paintCtx.save();
    this.paintCtx.globalCompositeOperation = 'destination-in';
    this.paintCtx.fillStyle = `rgba(0,0,0,${keepOpacity})`;
    this.paintCtx.fillRect(0, 0, this.worldWidth, this.worldHeight);
    this.paintCtx.restore();

    this.bunkerPaintCtx.save();
    this.bunkerPaintCtx.globalCompositeOperation = 'destination-in';
    this.bunkerPaintCtx.fillStyle = `rgba(0,0,0,${keepOpacity})`;
    this.bunkerPaintCtx.fillRect(0, 0, this.worldWidth, this.worldHeight);
    this.bunkerPaintCtx.restore();
  }

  private buildArenaFloor(): void {
    const ctx = this.floorCtx;
    const w = this.worldWidth;
    const h = this.worldHeight;
    ctx.clearRect(0, 0, w, h);

    // Base warm architectural concrete surface
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#EFECE6');
    grad.addColorStop(0.5, '#E9E6DF');
    grad.addColorStop(1, '#E2DFD7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Concrete tile expansion joints
    const tile = 86;
    ctx.strokeStyle = 'rgba(42, 48, 56, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = tile; x < w; x += tile) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = tile; y < h; y += tile) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    // Matte concrete micro-speckle
    let seed = 2048;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    ctx.fillStyle = 'rgba(42, 48, 56, 0.032)';
    const speckCount = this.activeGameMode === 'ctf' ? 2600 : 900;
    for (let i = 0; i < speckCount; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const s = 1 + rand() * 2;
      ctx.fillRect(px, py, s, s);
    }

    // Diagonal sunlit studio light bands across wide top-vs-bottom arena
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.17)';
    ctx.beginPath();
    ctx.moveTo(w * 0.11, 0);
    ctx.lineTo(w * 0.3, 0);
    ctx.lineTo(w * 0.09, h);
    ctx.lineTo(-w * 0.09, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.beginPath();
    ctx.moveTo(w * 0.57, 0);
    ctx.lineTo(w * 0.74, 0);
    ctx.lineTo(w * 0.54, h);
    ctx.lineTo(w * 0.36, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Outer perimeter border line
    ctx.strokeStyle = 'rgba(42, 48, 56, 0.18)';
    ctx.lineWidth = 3;
    ctx.strokeRect(
      ARENA_MARGIN,
      ARENA_MARGIN,
      w - ARENA_MARGIN * 2,
      h - ARENA_MARGIN * 2
    );

    // Horizontal center court line & center circle
    ctx.save();
    ctx.strokeStyle = 'rgba(42, 48, 56, 0.12)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(ARENA_MARGIN + 8, h * 0.5);
    ctx.lineTo(w - ARENA_MARGIN - 8, h * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, this.activeGameMode === 'ctf' ? 140 : 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Top & Bottom spawn endzone stripes
    ctx.fillStyle = 'rgba(42, 48, 56, 0.04)';
    const endzoneH = this.activeGameMode === 'ctf' ? 185 : 118;
    ctx.fillRect(ARENA_MARGIN + 2, ARENA_MARGIN + 2, w - ARENA_MARGIN * 2 - 4, endzoneH);
    ctx.fillRect(
      ARENA_MARGIN + 2,
      h - ARENA_MARGIN - endzoneH - 2,
      w - ARENA_MARGIN * 2 - 4,
      endzoneH
    );

    if (this.activeGameMode === 'ctf') {
      // Flag pedestals for Base B (top), Mid (+1), and Base A (bottom)
      const cx = w * 0.5;
      const drawPad = (px: number, py: number, ringCol: string, rad: number) => {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ringCol;
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.restore();
      };
      drawPad(cx, 180, 'rgba(240, 78, 55, 0.35)', 58);
      drawPad(cx, h - 180, 'rgba(29, 99, 237, 0.35)', 58);
      drawPad(cx, h * 0.5, 'rgba(245, 158, 11, 0.45)', 54);
    }

    // Corner court markings
    const cLen = 26;
    ctx.strokeStyle = 'rgba(42, 48, 56, 0.25)';
    ctx.lineWidth = 3;
    const corners = [
      [ARENA_MARGIN, ARENA_MARGIN, 1, 1],
      [w - ARENA_MARGIN, ARENA_MARGIN, -1, 1],
      [ARENA_MARGIN, h - ARENA_MARGIN, 1, -1],
      [w - ARENA_MARGIN, h - ARENA_MARGIN, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * cLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * cLen, cy);
      ctx.stroke();
    }

    // Moving cover rail tracks
    for (const mb of this.arena.movingBunkers) {
      ctx.save();
      ctx.strokeStyle = 'rgba(20, 24, 30, 0.2)';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      const cx = mb.baseX + mb.w * 0.5;
      const cy = mb.baseY + mb.h * 0.5;
      ctx.beginPath();
      if (mb.axis === 'x') {
        ctx.moveTo(cx - mb.amp, cy);
        ctx.lineTo(cx + mb.amp, cy);
      } else {
        ctx.moveTo(cx, cy - mb.amp);
        ctx.lineTo(cx, cy + mb.amp);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Bunker ground shadows
    for (const b of this.arena.bunkers) {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 24, 30, 0.17)';
      roundedRectPath(ctx, b.x + b.height * 0.85, b.y + b.height * 0.95, b.w, b.h, b.radius);
      ctx.fill();
      ctx.restore();
    }
  }

  private getTeamConfig(side: TeamSide): TeamConfig {
    return side === 0 ? this.teamA : this.teamB;
  }

  private getPlayer(): Drone | undefined {
    return this.drones.find((d) => d.isPlayer);
  }

  private pickFreshTeamPair(avoidColor: string): [TeamConfig, TeamConfig] {
    const picked: TeamConfig[] = [];
    let guard = 0;
    while (picked.length < 2 && guard < 30) {
      guard++;
      const candidate = TEAM_PALETTE[this.paletteCursor % TEAM_PALETTE.length];
      this.paletteCursor++;
      if (candidate.color === avoidColor) continue;
      if (picked.some((p) => p.id === candidate.id)) continue;
      picked.push(candidate);
    }
    if (picked.length < 2) {
      return [TEAM_PALETTE[2], TEAM_PALETTE[3]];
    }
    return [picked[0], picked[1]];
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.render();

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.06) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    this.time += dt;
    if (this.temporaryClickStamps.length > 0) {
      const now = this.time;
      this.temporaryClickStamps = this.temporaryClickStamps.filter(
        (s) => now - s.birthTime < s.duration
      );
    }
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    }

    if (this.multiplayerActive) {
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      this.updateKillFeed(dt);
      for (const d of this.drones) {
        if (d.alive) {
          const rotorOpt = getRotorOption(d.loadout.rotor);
          d.rotorPhase += dt * 36 * rotorOpt.speedMult;
          d.hoverPhase += dt * 3.6;
        }
      }
      this.sendMultiplayerInput(dt);
      return;
    }

    if (this.state === 'PAUSED') return;
    if (this.state === 'PLAYING' || this.state === 'TITLE_MENU' || this.state === 'SPECTATING') {
      this.matchTime += dt;
    }

    if (this.shakeMag > 0.1) {
      this.shakeMag = Math.max(0, this.shakeMag - dt * 42);
      this.shakeX = (Math.random() * 2 - 1) * this.shakeMag;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeMag;
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.updateParticles(dt * 0.25);
      return;
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateKillFeed(dt);

    if (this.state === 'TITLE_MENU') {
      if (this.splitTimer > 0) {
        this.updateSplitTransition(dt, true);
        return;
      }
      if (this.demoRestartTimer > 0) {
        this.demoRestartTimer -= dt;
        if (this.demoRestartTimer <= 0) {
          this.clearAllPaint();
          this.setupDemoMatch();
        }
        return;
      }
      this.updateCombat(dt, true);
      this.updateCamera(dt);
      this.checkRoundOutcome(dt, true);
      return;
    }

    if (this.state === 'VICTORY') {
      this.victoryConfettiTimer -= dt;
      if (this.victoryConfettiTimer <= 0) {
        this.victoryConfettiTimer = 0.22;
        const winSide = this.ctfWinnerSide;
        const winner =
          this.activeGameMode === 'ctf' && winSide !== null
            ? this.drones.find((d) => d.alive && d.team === winSide)
            : this.drones.find((d) => d.alive);
        if (winner) {
          const team = this.getTeamConfig(winner.team);
          this.spawnConfettiBurst(winner.x, winner.y, team.color);
        }
      }
      for (const d of this.drones) {
        if (d.alive) {
          d.rotorPhase += dt * 36;
          d.hoverPhase += dt * 4;
          d.angle += dt * 1.1;
        }
      }
      return;
    }

    if (this.state === 'ELIMINATED') {
      return;
    }

    if (this.state === 'ROUND_SPLIT') {
      this.updateSplitTransition(dt, false);
      return;
    }

    if (this.state === 'SPECTATING') {
      if (this.splitTimer > 0) {
        this.updateSplitTransition(dt, false);
        return;
      }
      this.updateCombat(dt, true);
      this.updateCamera(dt);
      this.checkRoundOutcome(dt, false);
      this.ensureSpectateTarget();
      return;
    }

    this.updateCombat(dt, false);
    this.updateCamera(dt);
    if (this.pointerActive) {
      const w = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      this.mouseWorldX = w.x;
      this.mouseWorldY = w.y;
    }
    if (this.activeGameMode === 'practice') {
      const cutoff = this.matchTime - 3.0;
      if (this.practiceHits.length > 0) {
        this.practiceHits = this.practiceHits.filter((h) => h.t >= cutoff);
      }
      for (const d of this.drones) {
        if (d.isPlayer) {
          if (!d.alive) {
            d.alive = true;
            d.x = this.worldWidth * 0.5;
            d.y = this.worldHeight - 170;
            d.vx = 0;
            d.vy = 0;
            d.hp = d.maxHp;
            d.shield = 0;
            d.ammo = d.maxAmmo;
            d.reloadTimer = 0;
            d.spawnShieldTimer = 1.25;
            this.particles.push({
              x: d.x,
              y: d.y,
              vx: 0,
              vy: 0,
              size: 26,
              color: this.teamA.color,
              alpha: 0.95,
              life: 0.4,
              maxLife: 0.4,
              drag: 1,
              kind: 'ring',
              rotation: 0,
              vRot: 0,
            });
          }
          continue;
        }
        if (!d.alive && this.matchTime - d.eliminatedAt >= 1.4) {
          const spawn = this.practiceDummySpawns.get(d.id);
          if (spawn) {
            d.x = spawn.x;
            d.y = spawn.y;
            d.vx = 0;
            d.vy = 0;
            d.maxHp = spawn.maxHp;
            d.hp = spawn.maxHp;
            d.shield = 0;
            d.empSlowTimer = 0;
            d.alive = true;
            d.paintMarks = [];
            d.trailNodes = [];
            this.particles.push({
              x: spawn.x,
              y: spawn.y,
              vx: 0,
              vy: 0,
              size: 24,
              color: this.teamB.color,
              alpha: 0.9,
              life: 0.36,
              maxLife: 0.36,
              drag: 1,
              kind: 'ring',
              rotation: 0,
              vRot: 0,
            });
          }
        }
      }
      return;
    }
    if (this.playerDeathDelay > 0) {
      this.playerDeathDelay -= dt;
      if (this.playerDeathDelay <= 0) {
        this.commitPlayerStats(false);
        this.state = 'ELIMINATED';
        sound.playEliminated();
        this.emitHud();
      }
      return;
    }
    this.checkRoundOutcome(dt, false);
  }

  private sendMultiplayerInput(dt: number): void {
    if (!this.onMultiplayerInput) return;
    this.mpInputTimer += dt;
    const hasEdge = this.mpQueuedDash || this.mpQueuedReload || this.mpQueuedAbility;
    if (!hasEdge && this.mpInputTimer < 0.033) return;
    this.mpInputTimer = 0;

    let ix = this.virtualMoveX;
    let iy = this.virtualMoveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }

    const player = this.getPlayer();
    let aimAngle = player ? player.angle : -Math.PI * 0.5;
    if (player && this.pointerActive) {
      aimAngle = Math.atan2(this.mouseWorldY - player.y, this.mouseWorldX - player.x);
    }

    const dash = this.mpQueuedDash;
    const reload = this.mpQueuedReload;
    const ability = this.mpQueuedAbility;
    this.mpQueuedDash = false;
    this.mpQueuedReload = false;
    this.mpQueuedAbility = false;

    this.onMultiplayerInput({
      moveX: ix,
      moveY: iy,
      aimAngle,
      targetX: this.mouseWorldX,
      targetY: this.mouseWorldY,
      firing: (this.mouseDown || this.virtualFire) && this.state === 'PLAYING',
      dash,
      reload,
      ability,
    });
  }

  private ensureSpectateTarget(): void {
    const current = this.drones.find((d) => d.id === this.spectateTargetId && d.alive);
    if (!current) {
      const next = this.drones.find((d) => d.alive);
      this.spectateTargetId = next ? next.id : null;
    }
  }

  private tryPlayerDash(): void {
    if (this.multiplayerActive) {
      this.mpQueuedDash = true;
      return;
    }
    const player = this.getPlayer();
    if (!player || !player.alive) return;
    if (player.dashCooldown > 0 || player.dashTimer > 0) return;

    let dx = this.virtualMoveX;
    let dy = this.virtualMoveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    if (Math.hypot(dx, dy) < 0.05) {
      dx = Math.cos(player.angle);
      dy = Math.sin(player.angle);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    player.dashDirX = dx;
    player.dashDirY = dy;
    player.dashTimer = PHYSICS.DASH_DURATION;
    player.dashCooldown = PHYSICS.DASH_COOLDOWN;
    sound.playDash();

    const pTeam = this.getTeamConfig(player.team);
    this.stampPaintSplatter(
      player.x - dx * 10,
      player.y - dy * 10,
      pTeam.color,
      pTeam.dark,
      14,
      dx * 80,
      dy * 80,
      false,
      player.loadout.stamp,
      player.team
    );

    for (let i = 0; i < 8; i++) {
      this.particles.push({
        x: player.x - dx * 12 + (Math.random() - 0.5) * 14,
        y: player.y - dy * 12 + (Math.random() - 0.5) * 14,
        vx: -dx * (90 + Math.random() * 140) + (Math.random() - 0.5) * 80,
        vy: -dy * (90 + Math.random() * 140) + (Math.random() - 0.5) * 80,
        size: 5 + Math.random() * 5,
        color: '#ffffff',
        alpha: 0.72,
        life: 0.24 + Math.random() * 0.14,
        maxLife: 0.38,
        drag: 5,
        kind: 'air',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private updateCombat(dt: number, aiOnly: boolean): void {
    const aliveDrones = this.drones.filter((d) => d.alive);

    for (const d of aliveDrones) {
      const rotorOpt = getRotorOption(d.loadout.rotor);
      d.rotorPhase += dt * (d.dashTimer > 0 ? 58 : 34) * rotorOpt.speedMult;
      d.hoverPhase += dt * 3.6;
      if (d.fireCooldown > 0) d.fireCooldown -= dt;
      if (d.dashCooldown > 0) d.dashCooldown = Math.max(0, d.dashCooldown - dt);
      if (d.recoil > 0) d.recoil = Math.max(0, d.recoil - dt * 26);
      if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt * 6);
      if (d.reinkFlash > 0) d.reinkFlash = Math.max(0, d.reinkFlash - dt * 3.2);
      if (d.scatterTimer > 0) d.scatterTimer = Math.max(0, d.scatterTimer - dt);
      if (d.overdriveTimer > 0) d.overdriveTimer = Math.max(0, d.overdriveTimer - dt);
      if (d.turboTimer > 0) d.turboTimer = Math.max(0, d.turboTimer - dt);
      if (d.empSlowTimer > 0) d.empSlowTimer = Math.max(0, d.empSlowTimer - dt);
      if (d.empAuraTimer && d.empAuraTimer > 0) {
        d.empAuraTimer = Math.max(0, d.empAuraTimer - dt);
      }
      if (d.abilityCooldown > 0) d.abilityCooldown = Math.max(0, d.abilityCooldown - dt);
      if (d.boostPadCooldown > 0) d.boostPadCooldown = Math.max(0, d.boostPadCooldown - dt);
      if (d.spawnShieldTimer && d.spawnShieldTimer > 0) {
        d.spawnShieldTimer = Math.max(0, d.spawnShieldTimer - dt);
      }

      d.turfState = this.sampleTurf(d.x, d.y, d.team);
      if (d.turfState === 'friendly' && d.hp < d.maxHp) {
        d.hp = Math.min(d.maxHp, d.hp + 38 * dt);
      }

      if (d.reloadTimer > 0) {
        d.reloadTimer -= dt;
        if (d.reloadTimer <= 0) {
          d.reloadTimer = 0;
          d.ammo = d.maxAmmo;
        }
      }

      if (d.isPlayer && !aiOnly) {
        this.updatePlayerDrone(d, dt);
      } else {
        this.updateAiDrone(d, aliveDrones, dt);
      }

      if (d.dashTimer > 0) {
        d.dashTimer -= dt;
        d.vx = d.dashDirX * PHYSICS.DASH_SPEED;
        d.vy = d.dashDirY * PHYSICS.DASH_SPEED;
      } else {
        const dragFactor = Math.exp(-PHYSICS.DRAG * dt);
        d.vx *= dragFactor;
        d.vy *= dragFactor;
      }

      d.x += d.vx * dt;
      d.y += d.vy * dt;

      const minX = ARENA_MARGIN + d.radius;
      const maxX = this.worldWidth - ARENA_MARGIN - d.radius;
      const minY = ARENA_MARGIN + d.radius;
      const maxY = this.worldHeight - ARENA_MARGIN - d.radius;
      if (d.x < minX) { d.x = minX; d.vx = Math.max(0, d.vx); }
      if (d.x > maxX) { d.x = maxX; d.vx = Math.min(0, d.vx); }
      if (d.y < minY) { d.y = minY; d.vy = Math.max(0, d.vy); }
      if (d.y > maxY) { d.y = maxY; d.vy = Math.min(0, d.vy); }

      for (const b of this.getAllActiveBunkers()) {
        const res = resolveCircleRect(d.x, d.y, d.radius, b.x, b.y, b.w, b.h);
        if (res.hit) {
          d.x = res.x;
          d.y = res.y;
          const vn = d.vx * res.nx + d.vy * res.ny;
          if (vn < 0) {
            d.vx -= vn * res.nx * 1.15;
            d.vy -= vn * res.ny * 1.15;
          }
        }
      }

      // Emit drone flight trail
      this.updateDroneTrail(d, dt);
    }

    // Soft drone-to-drone separation
    for (let i = 0; i < aliveDrones.length; i++) {
      for (let j = i + 1; j < aliveDrones.length; j++) {
        const a = aliveDrones[i];
        const b = aliveDrones[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius + 6;
        if (d > 0.001 && d < minDist) {
          const push = (minDist - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }

    this.updateBoostPads(dt, aliveDrones);
    this.updatePaintBombs(dt, aliveDrones);
    if (this.activeGameMode !== 'practice') {
      this.updatePickups(dt, aliveDrones);
    }
    this.updateProjectiles(dt);
    if (this.activeGameMode === 'ctf') {
      this.updateCtfFlags(dt, aliveDrones, aiOnly);
    }
  }

  private activateAbility(d: Drone, targetX: number, targetY: number): void {
    d.spawnShieldTimer = 0;
    if (d.weaponClass === 'rail') {
      d.abilityCooldown = RAIL_AOE_COOLDOWN;
      d.abilityMaxCooldown = RAIL_AOE_COOLDOWN;
      this.executeRailMarkerAoe(d, targetX, targetY);
      return;
    }
    if (d.abilityType === 'paint_bomb') {
      const spec = ABILITY_SPECS.paint_bomb;
      d.abilityCooldown = spec.cooldown;
      d.abilityMaxCooldown = spec.cooldown;
      const team = this.getTeamConfig(d.team);
      const dx = targetX - d.x;
      const dy = targetY - d.y;
      const raw = Math.hypot(dx, dy);
      const throwDist = clamp(raw, 75, 290);
      const ang = raw > 1 ? Math.atan2(dy, dx) : d.angle;
      const endX = clamp(d.x + Math.cos(ang) * throwDist, ARENA_MARGIN + 18, this.worldWidth - ARENA_MARGIN - 18);
      const endY = clamp(d.y + Math.sin(ang) * throwDist, ARENA_MARGIN + 18, this.worldHeight - ARENA_MARGIN - 18);
      this.paintBombs.push({
        id: this.nextBombId++,
        ownerId: d.id,
        team: d.team,
        color: team.color,
        darkColor: team.dark,
        stampId: d.loadout.stamp,
        burstId: d.loadout.splatBurst,
        startX: d.x,
        startY: d.y,
        targetX: endX,
        targetY: endY,
        x: d.x,
        y: d.y,
        elapsed: 0,
        duration: 0.58,
      });
      return;
    }

    if (d.abilityType === 'aegis_surge') {
      d.abilityCooldown = AEGIS_COOLDOWN;
      d.abilityMaxCooldown = AEGIS_COOLDOWN;
      d.shield = Math.min(d.maxShield, d.shield + AEGIS_SHIELD_GAIN);
      d.hp = Math.min(d.maxHp, d.hp + AEGIS_HEAL_AMOUNT);
      const team = this.getTeamConfig(d.team);
      this.particles.push({
        x: d.x,
        y: d.y,
        vx: 0,
        vy: 0,
        size: AEGIS_RADIUS * 0.45,
        color: '#10B981',
        alpha: 0.95,
        life: 0.42,
        maxLife: 0.42,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        this.particles.push({
          x: d.x,
          y: d.y,
          vx: Math.cos(a) * 290,
          vy: Math.sin(a) * 290,
          size: 4.8,
          color: i % 2 === 0 ? '#10B981' : '#FFFFFF',
          alpha: 0.95,
          life: 0.3,
          maxLife: 0.3,
          drag: 5,
          kind: 'spark',
          rotation: a,
          vRot: 8,
        });
      }
      if (this.state === 'PLAYING' || this.state === 'SPECTATING') {
        sound.playAegisSurge();
      }
      if (d.isPlayer && this.state === 'PLAYING') {
        this.floatingTexts.push({
          x: d.x,
          y: d.y - 26,
          vy: -48,
          text: `+${AEGIS_SHIELD_GAIN} SHIELD`,
          color: '#10B981',
          life: 0.95,
          maxLife: 0.95,
          scale: 1.0,
        });
      }

      const effBlaster = getEffectiveGearLevels(d.gear ?? DEFAULT_GEAR_LEVELS).blaster;
      for (const target of this.drones) {
        if (!target.alive || target.team === d.team) continue;
        if (target.spawnShieldTimer && target.spawnShieldTimer > 0) continue;
        if (dist(d.x, d.y, target.x, target.y) <= AEGIS_RADIUS + target.radius) {
          const effArmor = getEffectiveGearLevels(target.gear ?? DEFAULT_GEAR_LEVELS).armor;
          const totalDmg = Math.round(
            AEGIS_BURST_DAMAGE *
              getGearDamageMult(effBlaster) *
              getGearDamageTakenMult(effArmor)
          );
          const wasShielded = target.shield > 0;
          let dmg = totalDmg;
          if (target.shield > 0) {
            const absorbed = Math.min(target.shield, dmg);
            target.shield -= absorbed;
            dmg -= absorbed;
          }
          target.hp = Math.max(0, target.hp - dmg);
          target.hitFlash = 1;
          d.damageDealt += totalDmg;
          this.recordPracticeHit(d, totalDmg);
          const pushAngle = Math.atan2(target.y - d.y, target.x - d.x);
          target.vx += Math.cos(pushAngle) * 240;
          target.vy += Math.sin(pushAngle) * 240;
          const killed = target.hp <= 0;
          if (d.isPlayer) {
            this.triggerPlayerHitFeedback(
              target.x,
              target.y,
              target.radius,
              totalDmg,
              wasShielded,
              true,
              killed
            );
          }
          if (killed) {
            this.eliminateDrone(
              target,
              d,
              team.color,
              team.dark,
              Math.cos(pushAngle) * 120,
              Math.sin(pushAngle) * 120,
              d.loadout.stamp,
              d.loadout.splatBurst,
              d.team
            );
          }
        }
      }
      return;
    }

    // EMP Pulse: 5s cooldown, 4s aura, 25% slow in 1/4-screen circle
    d.abilityCooldown = EMP_COOLDOWN;
    d.abilityMaxCooldown = EMP_COOLDOWN;
    d.empAuraTimer = EMP_DURATION;
    const empRadius = SECONDARY_ABILITY_RADIUS;
    this.particles.push({
      x: d.x,
      y: d.y,
      vx: 0,
      vy: 0,
      size: empRadius * 0.45,
      color: '#38BDF8',
      alpha: 0.9,
      life: 0.42,
      maxLife: 0.42,
      drag: 1,
      kind: 'ring',
      rotation: 0,
      vRot: 0,
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.particles.push({
        x: d.x,
        y: d.y,
        vx: Math.cos(a) * 320,
        vy: Math.sin(a) * 320,
        size: 5,
        color: i % 2 === 0 ? '#38BDF8' : '#FFFFFF',
        alpha: 0.95,
        life: 0.32,
        maxLife: 0.32,
        drag: 5,
        kind: 'spark',
        rotation: a,
        vRot: 9,
      });
    }
    if (this.state === 'PLAYING' || this.state === 'SPECTATING') {
      sound.playEmpPulse();
    }

    for (const target of this.drones) {
      if (!target.alive || target.team === d.team) continue;
      if (target.spawnShieldTimer && target.spawnShieldTimer > 0) continue;
      if (dist(d.x, d.y, target.x, target.y) <= empRadius + target.radius) {
        target.empSlowTimer = EMP_DURATION;
        const wasShielded = target.shield > 0;
        target.shield = Math.max(0, target.shield - 350);
        const effArmor = getEffectiveGearLevels(target.gear ?? DEFAULT_GEAR_LEVELS).armor;
        const totalDmg = Math.round(target.hp * 0.3 * getGearDamageTakenMult(effArmor));
        let dmg = totalDmg;
        if (target.shield > 0) {
          const absorbed = Math.min(target.shield, dmg);
          target.shield -= absorbed;
          dmg -= absorbed;
        }
        target.hp = Math.max(0, target.hp - dmg);
        target.hitFlash = 1;
        d.damageDealt += totalDmg;
        this.recordPracticeHit(d, totalDmg);
        const killed = target.hp <= 0;
        if (d.isPlayer && totalDmg > 0) {
          this.triggerPlayerHitFeedback(
            target.x,
            target.y,
            target.radius,
            totalDmg,
            wasShielded,
            false,
            killed
          );
        }
        if (killed) {
          const team = this.getTeamConfig(d.team);
          this.eliminateDrone(
            target,
            d,
            team.color,
            team.dark,
            target.x - d.x,
            target.y - d.y,
            d.loadout.stamp,
            d.loadout.splatBurst,
            d.team
          );
        }
      }
    }
  }

  private updatePaintBombs(dt: number, aliveDrones: Drone[]): void {
    for (let i = this.paintBombs.length - 1; i >= 0; i--) {
      const b = this.paintBombs[i];
      b.elapsed += dt;
      const t = clamp(b.elapsed / b.duration, 0, 1);
      b.x = lerp(b.startX, b.targetX, t);
      b.y = lerp(b.startY, b.targetY, t);

      if (b.elapsed >= b.duration) {
        this.detonatePaintBomb(b, aliveDrones);
        this.paintBombs.splice(i, 1);
      }
    }
  }

  private detonatePaintBomb(b: PaintBomb, aliveDrones: Drone[]): void {
    const blastRadius = SECONDARY_ABILITY_RADIUS;
    const blastDamage = PAINT_BOMB_DAMAGE;
    this.stampPaintSplatter(b.x, b.y, b.color, b.darkColor, 72, 0, 0, true, b.stampId, b.team);
    this.paintTurfCircle(b.x, b.y, blastRadius * 0.85, b.team);
    this.particles.push({
      x: b.x,
      y: b.y,
      vx: 0,
      vy: 0,
      size: blastRadius * 0.55,
      color: b.color,
      alpha: 0.95,
      life: 0.45,
      maxLife: 0.45,
      drag: 1,
      kind: 'ring',
      rotation: 0,
      vRot: 0,
    });
    this.spawnHitDroplets(b.x, b.y, b.color, 1, 0, 22);
    if (this.state === 'PLAYING' || this.state === 'SPECTATING') {
      sound.playPaintBomb();
    }

    const attacker = this.drones.find((d) => d.id === b.ownerId) || null;
    for (const target of aliveDrones) {
      if (!target.alive || target.team === b.team) continue;
      if (target.spawnShieldTimer && target.spawnShieldTimer > 0) continue;
      const dTo = dist(b.x, b.y, target.x, target.y);
      if (dTo <= blastRadius + target.radius) {
        const effArmor = getEffectiveGearLevels(target.gear ?? DEFAULT_GEAR_LEVELS).armor;
        const dealtDmg = Math.round(blastDamage * getGearDamageTakenMult(effArmor));
        let remaining = dealtDmg;
        const wasShielded = target.shield > 0;
        if (attacker) {
          attacker.damageDealt += dealtDmg;
          this.recordPracticeHit(attacker, dealtDmg);
        }
        if (target.shield > 0) {
          const absorbed = Math.min(target.shield, remaining);
          target.shield -= absorbed;
          remaining -= absorbed;
        }
        target.hp = Math.max(0, target.hp - remaining);
        target.hitFlash = 1;
        const pushAngle = Math.atan2(target.y - b.y, target.x - b.x);
        target.vx += Math.cos(pushAngle) * 190;
        target.vy += Math.sin(pushAngle) * 190;
        const killed = target.hp <= 0;
        if (attacker?.isPlayer) {
          this.triggerPlayerHitFeedback(
            target.x,
            target.y,
            target.radius,
            dealtDmg,
            wasShielded,
            true,
            killed
          );
        }
        if (killed) {
          this.eliminateDrone(
            target,
            attacker,
            b.color,
            b.darkColor,
            Math.cos(pushAngle) * 120,
            Math.sin(pushAngle) * 120,
            b.stampId,
            b.burstId,
            b.team
          );
        }
      }
    }
  }

  private updateBoostPads(_dt: number, aliveDrones: Drone[]): void {
    const padForce = 740;
    for (const pad of this.arena.boostPads) {
      for (const d of aliveDrones) {
        if (d.boostPadCooldown > 0) continue;
        if (dist(d.x, d.y, pad.x, pad.y) <= pad.radius + d.radius * 0.55) {
          d.boostPadCooldown = 0.85;
          d.vx = pad.dirX * padForce;
          d.vy = pad.dirY * padForce;
          d.turboTimer = Math.max(d.turboTimer, 1.35);
          if (d.isPlayer && this.state === 'PLAYING') {
            sound.playBoostPad();
          }
          for (let i = 0; i < 6; i++) {
            this.particles.push({
              x: pad.x,
              y: pad.y,
              vx: -pad.dirX * (90 + Math.random() * 110) + (Math.random() - 0.5) * 60,
              vy: -pad.dirY * (90 + Math.random() * 110) + (Math.random() - 0.5) * 60,
              size: 4 + Math.random() * 3,
              color: '#10B981',
              alpha: 0.9,
              life: 0.25,
              maxLife: 0.25,
              drag: 4,
              kind: 'chevron',
              rotation: Math.atan2(pad.dirY, pad.dirX),
              vRot: 0,
            });
          }
        }
      }
    }
  }

  private updatePickups(dt: number, aliveDrones: Drone[]): void {
    this.pickupSpawnTimer -= dt;
    const maxPickups = this.activeGameMode === 'ctf' ? 5 : 3;
    if (this.pickupSpawnTimer <= 0 && this.pickups.length < maxPickups) {
      this.spawnSymmetricPickup();
      this.pickupSpawnTimer = this.activeGameMode === 'ctf' ? 5.2 : 6.8;
    }

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.bobPhase += dt * 3.4;

      let collectedBy: Drone | null = null;
      for (const d of aliveDrones) {
        if (dist(d.x, d.y, p.x, p.y) <= d.radius + p.radius + 4) {
          collectedBy = d;
          break;
        }
      }

      if (collectedBy) {
        this.applyPickupEffect(collectedBy, p);
        this.pickups.splice(i, 1);
      }
    }
  }

  private spawnSymmetricPickup(): void {
    const cx = this.worldWidth * 0.5;
    const cy = this.worldHeight * 0.5;
    const candidates =
      this.activeGameMode === 'ctf'
        ? [
            { x: cx - 520, y: cy },
            { x: cx + 520, y: cy },
            { x: cx - 980, y: cy },
            { x: cx + 980, y: cy },
            { x: cx, y: cy - 420 },
            { x: cx, y: cy + 420 },
          ]
        : [
            { x: cx, y: cy },
            { x: 310, y: cy },
            { x: this.worldWidth - 310, y: cy },
            { x: 540, y: cy },
            { x: this.worldWidth - 540, y: cy },
          ];

    const available = candidates
      .map((spot) => {
        let sx = spot.x;
        let sy = spot.y;
        for (const b of this.arena.bunkers) {
          const res = resolveCircleRect(sx, sy, 26, b.x, b.y, b.w, b.h);
          if (res.hit) {
            sx = clamp(res.x, ARENA_MARGIN + 40, this.worldWidth - ARENA_MARGIN - 40);
            sy = clamp(res.y, ARENA_MARGIN + 40, this.worldHeight - ARENA_MARGIN - 40);
          }
        }
        return { x: sx, y: sy };
      })
      .filter((spot) => this.pickups.every((existing) => dist(spot.x, spot.y, existing.x, existing.y) > 95));

    if (available.length === 0) return;
    const chosen = available[Math.floor(Math.random() * available.length)];
    const types: PickupType[] = ['shield', 'scatter', 'overdrive', 'turbo'];
    const type = types[Math.floor(Math.random() * types.length)];

    this.pickups.push({
      id: this.nextPickupId++,
      type,
      x: chosen.x,
      y: chosen.y,
      radius: 17,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private applyPickupEffect(d: Drone, p: ArenaPickup): void {
    let label = '';
    let color = '#0EA5E9';
    if (p.type === 'shield') {
      d.shield = Math.min(d.maxShield, d.shield + 450);
      label = 'Shield +450';
      color = '#0EA5E9';
    } else if (p.type === 'scatter') {
      d.scatterTimer = 6.5;
      label = '3-Shot';
      color = '#F59E0B';
    } else if (p.type === 'overdrive') {
      d.overdriveTimer = 5.5;
      d.reloadTimer = 0;
      d.ammo = d.maxAmmo;
      label = 'Overdrive';
      color = '#EF4444';
    } else {
      d.turboTimer = 5.5;
      d.dashCooldown = 0;
      label = 'Turbo';
      color = '#10B981';
    }

    this.particles.push({
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      size: 14,
      color,
      alpha: 0.95,
      life: 0.36,
      maxLife: 0.36,
      drag: 1,
      kind: 'ring',
      rotation: 0,
      vRot: 0,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * 140,
        vy: Math.sin(a) * 140,
        size: 4,
        color,
        alpha: 0.95,
        life: 0.3,
        maxLife: 0.3,
        drag: 4,
        kind: 'star',
        rotation: a,
        vRot: 8,
      });
    }

    if (d.isPlayer && this.state === 'PLAYING') {
      sound.playPickup(p.type);
      this.floatingTexts.push({
        x: d.x,
        y: d.y - 22,
        vy: -52,
        text: label,
        color,
        life: 0.95,
        maxLife: 0.95,
        scale: 1.0,
      });
    }
  }

  private updateDroneTrail(d: Drone, dt: number): void {
    const trailOpt = getTrailOption(d.loadout.trail);
    const team = this.getTeamConfig(d.team);
    const speed = Math.hypot(d.vx, d.vy);

    for (let i = d.trailNodes.length - 1; i >= 0; i--) {
      d.trailNodes[i].life -= dt;
      if (d.trailNodes[i].life <= 0) {
        d.trailNodes.splice(i, 1);
      }
    }

    if (speed < 35 && d.dashTimer <= 0) return;

    const pickColor = () => {
      if (trailOpt.useTeamColor || trailOpt.palette.length === 0) return team.color;
      return trailOpt.palette[Math.floor(Math.random() * trailOpt.palette.length)];
    };

    // Ribbon / continuous node trail
    d.trailNodes.push({
      x: d.x - Math.cos(d.angle) * 14,
      y: d.y - Math.sin(d.angle) * 14,
      life: 0.34,
      maxLife: 0.34,
      size: trailOpt.size,
      color: pickColor(),
    });
    if (d.trailNodes.length > 22) d.trailNodes.shift();

    // Particle wake
    d.trailSpawnAcc += dt * (d.dashTimer > 0 ? 60 : 24) * trailOpt.density;
    while (d.trailSpawnAcc >= 1) {
      d.trailSpawnAcc -= 1;
      const color = pickColor();
      const bx = d.x - Math.cos(d.angle) * 15 + (Math.random() - 0.5) * 10;
      const by = d.y - Math.sin(d.angle) * 15 + (Math.random() - 0.5) * 10;
      let kind: Particle['kind'] = 'droplet';
      if (trailOpt.shape === 'sparkle') kind = 'spark';
      else if (trailOpt.shape === 'star') kind = 'star';
      else if (trailOpt.shape === 'bubble') kind = 'bubble';
      else if (trailOpt.shape === 'pixel') kind = 'pixel';
      else if (trailOpt.shape === 'petal') kind = 'petal';
      else if (trailOpt.shape === 'crystal') kind = 'crystal';
      else if (trailOpt.shape === 'heart') kind = 'heart';
      else if (trailOpt.shape === 'chevron') kind = 'chevron';
      else if (trailOpt.shape === 'confetti') kind = 'confetti';
      else if (trailOpt.shape === 'ring') kind = 'ring';
      else if (trailOpt.shape === 'smoke') kind = 'air';

      if (kind === 'ring') {
        this.particles.push({
          x: bx,
          y: by,
          vx: 0,
          vy: 0,
          size: 5,
          color,
          alpha: 0.65,
          life: 0.28,
          maxLife: 0.28,
          drag: 1,
          kind: 'ring',
          rotation: 0,
          vRot: 0,
        });
      } else {
        this.particles.push({
          x: bx,
          y: by,
          vx: -d.vx * 0.16 + (Math.random() - 0.5) * 35,
          vy: -d.vy * 0.16 + (Math.random() - 0.5) * 35,
          size: trailOpt.size * (0.5 + Math.random() * 0.45),
          color,
          alpha: trailOpt.glow ? 0.92 : 0.78,
          life: 0.26 + Math.random() * 0.18,
          maxLife: 0.44,
          drag: 3.8,
          kind,
          rotation: d.angle,
          vRot: (Math.random() - 0.5) * 7,
        });
      }

      if (trailOpt.sparkle && Math.random() < 0.45) {
        this.particles.push({
          x: bx + (Math.random() - 0.5) * 12,
          y: by + (Math.random() - 0.5) * 12,
          vx: (Math.random() - 0.5) * 30,
          vy: (Math.random() - 0.5) * 30,
          size: 3.5 + Math.random() * 2.5,
          color: '#FFFFFF',
          alpha: 0.95,
          life: 0.22,
          maxLife: 0.22,
          drag: 2,
          kind: 'spark',
          rotation: 0,
          vRot: 4,
        });
      }
    }
  }

  private updatePlayerDrone(d: Drone, dt: number): void {
    let ix = this.virtualMoveX;
    let iy = this.virtualMoveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    if (Math.hypot(ix, iy) > 0.05) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      const speedMult = this.getDroneSpeedMultiplier(d);
      const controlMult = getGearControlMult(getEffectiveGearLevels(d.gear ?? DEFAULT_GEAR_LEVELS).blades);
      d.vx += ix * PHYSICS.ACCEL * speedMult * controlMult * dt;
      d.vy += iy * PHYSICS.ACCEL * speedMult * controlMult * dt;
      const spd = Math.hypot(d.vx, d.vy);
      const cap = PHYSICS.MAX_SPEED * speedMult;
      if (spd > cap && d.dashTimer <= 0) {
        d.vx = (d.vx / spd) * cap;
        d.vy = (d.vy / spd) * cap;
      }
    }

    if (this.pointerActive) {
      const controlMult = getGearControlMult(getEffectiveGearLevels(d.gear ?? DEFAULT_GEAR_LEVELS).blades);
      d.targetAngle = Math.atan2(this.mouseWorldY - d.y, this.mouseWorldX - d.x);
      d.angle = lerpAngle(d.angle, d.targetAngle, Math.min(1, dt * 22 * controlMult));
    } else if (this.virtualFire) {
      // Auto-aim nearest visible enemy when using touch fire pad without pointer hover
      const enemies = this.drones.filter((e) => e.alive && e.team !== d.team);
      let nearest: Drone | null = null;
      let bestDist = Infinity;
      for (const e of enemies) {
        const distTo = dist(d.x, d.y, e.x, e.y);
        const visBonus = this.hasLineOfSight(d.x, d.y, e.x, e.y) ? -220 : 0;
        if (distTo + visBonus < bestDist) {
          bestDist = distTo + visBonus;
          nearest = e;
        }
      }
      if (nearest) {
        d.targetAngle = Math.atan2(nearest.y - d.y, nearest.x - d.x);
        d.angle = lerpAngle(d.angle, d.targetAngle, Math.min(1, dt * 18));
      }
    }

    if ((this.mouseDown || this.virtualFire) && d.fireCooldown <= 0 && d.reloadTimer <= 0) {
      this.fireProjectile(d, WEAPON_SPECS[d.weaponClass].baseSpread);
    }
  }

  private hasLineOfSight(ax: number, ay: number, bx: number, by: number): boolean {
    for (const b of this.getAllActiveBunkers()) {
      if (segmentIntersectsRect(ax, ay, bx, by, b.x, b.y, b.w, b.h)) {
        return false;
      }
    }
    return true;
  }

  private updateAiDrone(d: Drone, aliveDrones: Drone[], dt: number): void {
    if (d.isBoss) {
      this.updateBossAi(d, aliveDrones, dt);
      return;
    }

    if (this.activeGameMode === 'practice' && this.state === 'PLAYING' && d.id !== 'sparring-bot') {
      const spawn = this.practiceDummySpawns.get(d.id);
      if (spawn?.mobile) {
        const targetX = spawn.x + Math.sin(this.matchTime * 1.45) * 260;
        const dx = targetX - d.x;
        d.vx = clamp(dx * 5.2, -260, 260);
        d.vy = clamp((spawn.y - d.y) * 5.2, -160, 160);
      } else if (spawn) {
        d.vx += (spawn.x - d.x) * 4 * dt;
        d.vy += (spawn.y - d.y) * 4 * dt;
      }
      d.angle = Math.PI * 0.5;
      return;
    }

    const enemies = aliveDrones.filter((e) => e.team !== d.team);
    if (enemies.length === 0) return;

    const pro = this.config.skill === 'pro' || this.config.skill === 'hardcore';
    const isDuel = aliveDrones.length <= 2;

    d.aiDecisionTimer -= dt;
    let target = enemies.find((e) => e.id === d.aiTargetId) || null;
    if (!target || d.aiDecisionTimer <= 0) {
      d.aiDecisionTimer = 0.25 + Math.random() * 0.25;
      let bestScore = Infinity;
      for (const e of enemies) {
        const distance = dist(d.x, d.y, e.x, e.y);
        const visible = this.hasLineOfSight(d.x, d.y, e.x, e.y);
        const hpBias = (e.hp / e.maxHp) * 90;
        const score = distance + (visible ? -180 : 120) + hpBias;
        if (score < bestScore) {
          bestScore = score;
          target = e;
        }
      }
      d.aiTargetId = target ? target.id : null;
    }

    if (!target) return;

    const dxTo = target.x - d.x;
    const dyTo = target.y - d.y;
    const distTo = Math.hypot(dxTo, dyTo) || 1;
    const visible = this.hasLineOfSight(d.x, d.y, target.x, target.y);

    const travelTime = Math.min(0.45, distTo / PHYSICS.BULLET_SPEED);
    const leadX = target.x + target.vx * travelTime * (pro ? 0.78 : 0.45);
    const leadY = target.y + target.vy * travelTime * (pro ? 0.78 : 0.45);
    d.targetAngle = Math.atan2(leadY - d.y, leadX - d.x);
    d.angle = lerpAngle(d.angle, d.targetAngle, Math.min(1, dt * (pro ? 11 : 8)));

    d.aiStrafeTimer -= dt;
    if (d.aiStrafeTimer <= 0) {
      d.aiStrafeDir = Math.random() < 0.5 ? -1 : 1;
      d.aiStrafeTimer = 0.6 + Math.random() * 1.1;
    }

    if (dist(d.x, d.y, d.aiPrevX, d.aiPrevY) < 16 * dt) {
      d.aiStuckTimer += dt;
      if (d.aiStuckTimer > 0.35) {
        d.aiStrafeDir *= -1;
        d.aiStuckTimer = 0;
      }
    } else {
      d.aiStuckTimer = 0;
    }
    d.aiPrevX = d.x;
    d.aiPrevY = d.y;

    let moveX = 0;
    let moveY = 0;
    const dirX = dxTo / distTo;
    const dirY = dyTo / distTo;
    const perpX = -dirY * d.aiStrafeDir;
    const perpY = dirX * d.aiStrafeDir;

    if (this.activeGameMode === 'ctf' && this.flags.length > 0) {
      let navX: number | null = null;
      let navY: number | null = null;
      const myHomeFlag = this.flags.find((f) => f.ownerTeam === d.team);
      const midFlag = this.flags.find((f) => f.id === 'mid');
      const enemyFlag = this.flags.find((f) => f.ownerTeam !== null && f.ownerTeam !== d.team);

      if (d.carryingFlagId && myHomeFlag) {
        if (myHomeFlag.status === 'carried' && myHomeFlag.carrierId) {
          const thief = aliveDrones.find((x) => x.id === myHomeFlag.carrierId);
          navX = thief ? thief.x : myHomeFlag.homeX;
          navY = thief ? thief.y : myHomeFlag.homeY;
        } else {
          navX = myHomeFlag.homeX;
          navY = myHomeFlag.homeY;
        }
      } else if (myHomeFlag && myHomeFlag.status !== 'home' && dist(d.x, d.y, myHomeFlag.x, myHomeFlag.y) < 920) {
        navX = myHomeFlag.x;
        navY = myHomeFlag.y;
      } else {
        const hash = d.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 10;
        if (hash < 4 && midFlag && midFlag.status !== 'carried') {
          navX = midFlag.x;
          navY = midFlag.y;
        } else if (enemyFlag && enemyFlag.status !== 'carried') {
          navX = enemyFlag.x;
          navY = enemyFlag.y;
        } else if (midFlag) {
          navX = midFlag.x;
          navY = midFlag.y;
        }
      }

      if (navX !== null && navY !== null) {
        const ndx = navX - d.x;
        const ndy = navY - d.y;
        const nd = Math.hypot(ndx, ndy) || 1;
        moveX = (ndx / nd) * 1.15 + perpX * 0.35;
        moveY = (ndy / nd) * 1.15 + perpY * 0.35;
      }
    } else {
      const preferredDist = d.reloadTimer > 0 ? 410 : isDuel ? 250 : 275;
      if (!visible) {
        moveX = dirX * 0.72 + perpX * 0.72;
        moveY = dirY * 0.72 + perpY * 0.72;
      } else if (distTo > preferredDist + 65) {
        moveX = dirX * 0.8 + perpX * 0.55;
        moveY = dirY * 0.8 + perpY * 0.55;
      } else if (distTo < preferredDist - 75) {
        moveX = -dirX * 0.75 + perpX * 0.65;
        moveY = -dirY * 0.75 + perpY * 0.65;
      } else {
        moveX = perpX;
        moveY = perpY;
      }
    }

    let dodgeX = 0;
    let dodgeY = 0;
    for (const p of this.projectiles) {
      if (p.team === d.team) continue;
      const px = d.x - p.x;
      const py = d.y - p.y;
      const pd = Math.hypot(px, py);
      if (pd < 115 && pd > 1) {
        const dot = (px * p.vx + py * p.vy) / (pd * PHYSICS.BULLET_SPEED);
        if (dot > 0.62) {
          const side = p.vx * py - p.vy * px >= 0 ? 1 : -1;
          dodgeX += (-p.vy / PHYSICS.BULLET_SPEED) * side * 1.4;
          dodgeY += (p.vx / PHYSICS.BULLET_SPEED) * side * 1.4;
          if (pro && pd < 76 && d.dashCooldown <= 0 && d.dashTimer <= 0 && Math.random() < 0.08) {
            const len = Math.hypot(dodgeX, dodgeY) || 1;
            d.dashDirX = dodgeX / len;
            d.dashDirY = dodgeY / len;
            d.dashTimer = PHYSICS.DASH_DURATION;
            d.dashCooldown = PHYSICS.DASH_COOLDOWN * 1.25;
          }
        }
      }
    }

    const edgePad = 84;
    if (d.x < ARENA_MARGIN + edgePad) moveX += 0.85;
    if (d.x > this.worldWidth - ARENA_MARGIN - edgePad) moveX -= 0.85;
    if (d.y < ARENA_MARGIN + edgePad) moveY += 0.85;
    if (d.y > this.worldHeight - ARENA_MARGIN - edgePad) moveY -= 0.85;

    for (const ally of aliveDrones) {
      if (ally.id === d.id || ally.team !== d.team) continue;
      const ax = d.x - ally.x;
      const ay = d.y - ally.y;
      const ad = Math.hypot(ax, ay);
      if (ad > 1 && ad < 72) {
        moveX += (ax / ad) * 0.7;
        moveY += (ay / ad) * 0.7;
      }
    }

    for (const b of this.getAllActiveBunkers()) {
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      const bx = d.x - cx;
      const by = d.y - cy;
      const rad = Math.max(b.w, b.h) * 0.5 + 48;
      const bd = Math.hypot(bx, by);
      if (bd > 1 && bd < rad) {
        moveX += (bx / bd) * 0.75;
        moveY += (by / bd) * 0.75;
      }
    }

    moveX += dodgeX;
    moveY += dodgeY;

    // Equal AI tactical pull toward nearby neutral arena pickups
    for (const p of this.pickups) {
      const pd = dist(d.x, d.y, p.x, p.y);
      if (pd < 270 && pd > 1) {
        const wants =
          (p.type === 'shield' && d.shield < 25) ||
          (p.type === 'scatter' && d.scatterTimer <= 0.5) ||
          (p.type === 'overdrive' && d.overdriveTimer <= 0.5) ||
          (p.type === 'turbo' && d.turboTimer <= 0.5);
        if (wants) {
          moveX += ((p.x - d.x) / pd) * 0.92;
          moveY += ((p.y - d.y) / pd) * 0.92;
          break;
        }
      }
    }

    const mLen = Math.hypot(moveX, moveY);
    if (mLen > 0.01) {
      const aiSpeedMul = (pro ? 0.94 : 0.84) * this.getDroneSpeedMultiplier(d);
      d.vx += (moveX / mLen) * PHYSICS.ACCEL * aiSpeedMul * dt;
      d.vy += (moveY / mLen) * PHYSICS.ACCEL * aiSpeedMul * dt;
      const spd = Math.hypot(d.vx, d.vy);
      const maxAiSpeed = PHYSICS.MAX_SPEED * aiSpeedMul;
      if (spd > maxAiSpeed && d.dashTimer <= 0) {
        d.vx = (d.vx / spd) * maxAiSpeed;
        d.vy = (d.vy / spd) * maxAiSpeed;
      }
    }

    d.aiBurstTimer -= dt;
    if (d.aiBurstTimer <= 0) {
      d.aiResting = !d.aiResting;
      d.aiBurstTimer = d.aiResting
        ? (pro ? 0.16 : 0.32) + Math.random() * 0.18
        : (pro ? 0.55 : 0.42) + Math.random() * 0.35;
    }

    const angleDiff = Math.abs(((d.targetAngle - d.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const weaponSpec = WEAPON_SPECS[d.weaponClass];
    if (
      d.abilityCooldown <= 0 &&
      ((d.weaponClass === 'rail' && visible && distTo < 520 && Math.random() < (pro ? 0.045 : 0.025)) ||
        (d.weaponClass !== 'rail' &&
          ((d.abilityType === 'paint_bomb' && visible && distTo < 420 && distTo > 80) ||
            (d.abilityType === 'emp_pulse' && distTo < SECONDARY_ABILITY_RADIUS * 0.85) ||
            (d.abilityType === 'aegis_surge' && (d.hp < d.maxHp * 0.72 || distTo < AEGIS_RADIUS * 0.9))) &&
          Math.random() < (pro ? 0.045 : 0.02)))
    ) {
      this.activateAbility(d, target.x, target.y);
    }

    if (
      visible &&
      !d.aiResting &&
      distTo < 660 &&
      angleDiff < 0.28 &&
      d.fireCooldown <= 0 &&
      d.reloadTimer <= 0
    ) {
      const spread = (1 - d.aiAccuracy) * 0.2 + weaponSpec.baseSpread;
      this.fireProjectile(d, spread);
      const odScale = d.overdriveTimer > 0 ? 0.58 : 1;
      d.fireCooldown = (pro ? weaponSpec.fireInterval * 1.18 : weaponSpec.fireInterval * 1.5) * odScale;
    }
  }

  private updateBossAi(d: Drone, aliveDrones: Drone[], dt: number): void {
    const enemies = aliveDrones.filter((e) => e.team !== d.team);
    if (enemies.length === 0) return;

    d.aiDecisionTimer -= dt;
    let target = enemies.find((e) => e.id === d.aiTargetId) || null;
    if (!target || d.aiDecisionTimer <= 0) {
      d.aiDecisionTimer = 0.28 + Math.random() * 0.22;
      let bestScore = Infinity;
      for (const e of enemies) {
        const distance = dist(d.x, d.y, e.x, e.y);
        const visible = this.hasLineOfSight(d.x, d.y, e.x, e.y);
        const score = distance + (visible ? -180 : 120) + (e.isBoss ? -85 : 0);
        if (score < bestScore) {
          bestScore = score;
          target = e;
        }
      }
      d.aiTargetId = target ? target.id : null;
    }
    if (!target) return;

    const team = this.getTeamConfig(d.team);
    const hpRatio = d.hp / Math.max(1, d.maxHp);
    const prevPhase = d.bossPhase || 1;
    let phase = prevPhase;
    if (hpRatio <= 0.55 && phase < 2) {
      phase = 2;
      d.bossPhase = 2;
      d.shield = Math.min(d.maxShield, d.shield + Math.round(this.bossSpec.bossShield * 0.65));
      if (this.state === 'PLAYING') {
        sound.playBossAlert();
        this.shakeMag = Math.max(this.shakeMag, 8);
      }
      this.floatingTexts.push({
        x: d.x,
        y: d.y - d.radius - 28,
        vy: -42,
        text: `${d.team === 0 ? 'ALLY' : 'ENEMY'} BOSS PHASE 2!`,
        color: team.color,
        life: 1.6,
        maxLife: 1.6,
        scale: 1.35,
      });
      this.summonBossMinions(d.team, aliveDrones, this.bossSpec.minionLimit);
    } else if (this.activeBossId === 'sovereign' && hpRatio <= 0.28 && phase < 3) {
      phase = 3;
      d.bossPhase = 3;
      d.shield = Math.min(d.maxShield, d.shield + 1200);
      if (this.state === 'PLAYING') {
        sound.playBossAlert();
        this.shakeMag = Math.max(this.shakeMag, 10);
      }
      this.floatingTexts.push({
        x: d.x,
        y: d.y - d.radius - 28,
        vy: -45,
        text: `${d.team === 0 ? 'ALLY' : 'ENEMY'} BOSS PHASE 3!`,
        color: team.color,
        life: 1.8,
        maxLife: 1.8,
        scale: 1.45,
      });
      this.summonBossMinions(d.team, aliveDrones, this.bossSpec.minionLimit);
    }

    if (phase >= 2) {
      d.bossMinionCooldown = (d.bossMinionCooldown ?? 3.5) - dt;
      if (d.bossMinionCooldown <= 0) {
        d.bossMinionCooldown = phase >= 3 ? 9.5 : 13.0;
        this.summonBossMinions(d.team, aliveDrones, 1);
      }
    }

    const dxTo = target.x - d.x;
    const dyTo = target.y - d.y;
    const distTo = Math.hypot(dxTo, dyTo) || 1;
    const travelTime = Math.min(0.45, distTo / 900);
    const leadX = target.x + target.vx * travelTime * 0.85;
    const leadY = target.y + target.vy * travelTime * 0.85;
    d.targetAngle = Math.atan2(leadY - d.y, leadX - d.x);
    d.angle = lerpAngle(d.angle, d.targetAngle, Math.min(1, dt * (phase >= 2 ? 12 : 9)));

    d.aiStrafeTimer -= dt;
    if (d.aiStrafeTimer <= 0) {
      d.aiStrafeDir = Math.random() < 0.5 ? -1 : 1;
      d.aiStrafeTimer = 0.85 + Math.random() * 0.9;
    }

    const dirX = dxTo / distTo;
    const dirY = dyTo / distTo;
    const perpX = -dirY * d.aiStrafeDir;
    const perpY = dirX * d.aiStrafeDir;
    const preferredDist = this.activeBossId === 'valkyries' ? 255 : 295;
    let moveX = perpX * 0.9;
    let moveY = perpY * 0.9;
    if (distTo > preferredDist + 55) {
      moveX += dirX * 0.78;
      moveY += dirY * 0.78;
    } else if (distTo < preferredDist - 65) {
      moveX -= dirX * 0.65;
      moveY -= dirY * 0.65;
    }

    const edgePad = 110;
    if (d.x < ARENA_MARGIN + edgePad) moveX += 1.0;
    if (d.x > this.worldWidth - ARENA_MARGIN - edgePad) moveX -= 1.0;
    if (d.y < ARENA_MARGIN + edgePad) moveY += 1.0;
    if (d.y > this.worldHeight - ARENA_MARGIN - edgePad) moveY -= 1.0;

    if (phase >= 2 && d.dashCooldown <= 0 && d.dashTimer <= 0 && distTo > 220 && Math.random() < 0.025) {
      const mLen = Math.hypot(moveX, moveY) || 1;
      d.dashDirX = moveX / mLen;
      d.dashDirY = moveY / mLen;
      d.dashTimer = PHYSICS.DASH_DURATION;
      d.dashCooldown = phase >= 3 ? 2.1 : 2.8;
    }

    const mLen = Math.hypot(moveX, moveY);
    if (mLen > 0.01) {
      const speedMult = (phase >= 3 ? 1.15 : phase === 2 ? 1.04 : 0.92) * this.getDroneSpeedMultiplier(d);
      d.vx += (moveX / mLen) * PHYSICS.ACCEL * speedMult * dt;
      d.vy += (moveY / mLen) * PHYSICS.ACCEL * speedMult * dt;
      const spd = Math.hypot(d.vx, d.vy);
      const cap = PHYSICS.MAX_SPEED * speedMult;
      if (spd > cap && d.dashTimer <= 0) {
        d.vx = (d.vx / spd) * cap;
        d.vy = (d.vy / spd) * cap;
      }
    }

    // Special telegraphed boss attack patterns (independent per Boss Leader)
    d.bossPatternTimer = (d.bossPatternTimer ?? 1.65) - dt;
    if (d.bossPatternTimer <= 0) {
      d.bossPatternTimer = phase >= 3 ? 1.35 : phase === 2 ? 1.85 : 2.45;
      const step = d.bossBurstIndex ?? 0;
      d.bossBurstIndex = step + 1;

      if (step % 3 === 0) {
        // Spiral radial paint ring volley
        const ringCount = phase >= 3 ? 14 : phase === 2 ? 12 : 10;
        const baseRot = this.matchTime * 1.3 + (d.team === 0 ? 0.4 : 0);
        for (let i = 0; i < ringCount; i++) {
          const ang = baseRot + (i / ringCount) * Math.PI * 2;
          this.projectiles.push({
            id: this.nextProjectileId++,
            ownerId: d.id,
            team: d.team,
            color: team.color,
            darkColor: team.dark,
            fxId: d.loadout.projectile,
            stampId: d.loadout.stamp,
            burstId: d.loadout.splatBurst,
            x: d.x + Math.cos(ang) * (d.radius + 8),
            y: d.y + Math.sin(ang) * (d.radius + 8),
            prevX: d.x,
            prevY: d.y,
            vx: Math.cos(ang) * 510,
            vy: Math.sin(ang) * 510,
            radius: 6.4,
            damage: phase >= 2 ? 155 : 135,
            life: 2.0,
            maxLife: 2.0,
            spinAngle: ang,
          });
        }
        if (this.state === 'PLAYING') {
          sound.playShot(0.45);
        }
      } else if (step % 3 === 1) {
        // Mortar Paint Bomb aimed ahead of target
        const endX = clamp(leadX, ARENA_MARGIN + 24, this.worldWidth - ARENA_MARGIN - 24);
        const endY = clamp(leadY, ARENA_MARGIN + 24, this.worldHeight - ARENA_MARGIN - 24);
        this.paintBombs.push({
          id: this.nextBombId++,
          ownerId: d.id,
          team: d.team,
          color: team.color,
          darkColor: team.dark,
          stampId: d.loadout.stamp,
          burstId: d.loadout.splatBurst,
          startX: d.x,
          startY: d.y,
          targetX: endX,
          targetY: endY,
          x: d.x,
          y: d.y,
          elapsed: 0,
          duration: 0.72,
        });
      } else if (d.abilityCooldown <= 0) {
        this.activateAbility(d, leadX, leadY);
      }
    }

    // Continuous aimed weapon pressure
    const visible = this.hasLineOfSight(d.x, d.y, target.x, target.y);
    const weaponSpec = WEAPON_SPECS[d.weaponClass];
    if (visible && d.fireCooldown <= 0 && d.reloadTimer <= 0) {
      this.fireProjectile(d, weaponSpec.baseSpread + (phase >= 2 ? 0.03 : 0.05));
      const rateMult = phase >= 3 ? 0.95 : phase === 2 ? 1.08 : 1.28;
      d.fireCooldown = weaponSpec.fireInterval * rateMult;
    }
  }

  private summonBossMinions(team: TeamSide, aliveDrones: Drone[], count: number): void {
    const activeMinions = aliveDrones.filter(
      (x) => x.team === team && x.id.startsWith('boss-minion-')
    ).length;
    const roomLeft = Math.max(0, this.bossSpec.minionLimit - activeMinions);
    const toSpawn = Math.min(count, roomLeft);
    const tCfg = this.getTeamConfig(team);
    for (let i = 0; i < toSpawn; i++) {
      const sideX = i % 2 === 0 ? 180 : this.worldWidth - 180;
      const sy = team === 0 ? this.worldHeight - 135 - Math.random() * 90 : 135 + Math.random() * 90;
      const minion = this.createDrone(
        `boss-minion-${team === 0 ? 'a' : 'b'}-${Math.floor(this.matchTime * 10)}-${i}`,
        `${team === 0 ? 'Ally' : 'Enemy'} Escort`,
        false,
        team,
        i % 2 === 0 ? 'blaster' : 'scatter',
        'emp_pulse',
        sideX,
        sy,
        tCfg.color,
        createAiLoadout(),
        0.12,
        0.82,
        { armor: 1, engine: 1, blades: 1, blaster: 0 }
      );
      minion.maxHp = 950;
      minion.hp = 950;
      this.drones.push(minion);
      this.particles.push({
        x: sideX,
        y: sy,
        vx: 0,
        vy: 0,
        size: 28,
        color: tCfg.color,
        alpha: 0.95,
        life: 0.45,
        maxLife: 0.45,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private fireProjectile(d: Drone, spread: number): void {
    d.spawnShieldTimer = 0;
    const team = this.getTeamConfig(d.team);
    const projOpt = getProjectileOption(d.loadout.projectile);
    const gunOpt = getGunOption(d.loadout.gun);
    const spec = WEAPON_SPECS[d.weaponClass];

    const baseAngle = d.angle + (Math.random() - 0.5) * spread * 2;
    const muzzleDist = d.radius + 11;
    const sideOffset = gunOpt.style === 'twin' ? 4.5 * d.barrelSide : 2.5 * d.barrelSide;
    d.barrelSide = d.barrelSide === 1 ? -1 : 1;

    const sx = d.x + Math.cos(d.angle) * muzzleDist - Math.sin(d.angle) * sideOffset;
    const sy = d.y + Math.sin(d.angle) * muzzleDist + Math.cos(d.angle) * sideOffset;

    const projColor =
      projOpt.useTeamColor || projOpt.palette.length === 0
        ? team.color
        : projOpt.palette[0];

    const totalPellets = d.scatterTimer > 0 ? Math.max(3, spec.pellets + 2) : spec.pellets;
    const parallel = Boolean(spec.parallelBarrels && d.scatterTimer <= 0);
    const step = parallel ? 0 : totalPellets > 1 ? Math.max(spec.pelletSpread, d.scatterTimer > 0 ? 0.14 : 0) : 0;
    const half = (totalPellets - 1) * 0.5;
    const perpX = -Math.sin(baseAngle);
    const perpY = Math.cos(baseAngle);

    const baseDmg = d.scatterTimer > 0 ? spec.damage * 0.8 : spec.damage;
    const effBlaster = getEffectiveGearLevels(d.gear ?? DEFAULT_GEAR_LEVELS).blaster;
    const dmg = Math.round(baseDmg * getGearDamageMult(effBlaster));

    for (let i = 0; i < totalPellets; i++) {
      const offset = (i - half) * step;
      const latOffset = parallel ? (i - half) * 13 : 0;
      const px = sx + perpX * latOffset;
      const py = sy + perpY * latOffset;
      const shotAngle = baseAngle + offset;
      this.projectiles.push({
        id: this.nextProjectileId++,
        ownerId: d.id,
        team: d.team,
        color: projColor,
        darkColor: team.dark,
        fxId: d.loadout.projectile,
        stampId: d.loadout.stamp,
        burstId: d.loadout.splatBurst,
        x: px,
        y: py,
        prevX: d.x,
        prevY: d.y,
        vx: Math.cos(shotAngle) * spec.bulletSpeed,
        vy: Math.sin(shotAngle) * spec.bulletSpeed,
        radius: spec.bulletRadius,
        damage: dmg,
        life: spec.bulletLife,
        maxLife: spec.bulletLife,
        spinAngle: Math.random() * Math.PI * 2,
      });
    }

    if (d.overdriveTimer <= 0) {
      d.ammo = Math.max(0, d.ammo - 1);
    }
    d.shotsFired += 1;
    d.fireCooldown = d.overdriveTimer > 0 ? spec.fireInterval * 0.56 : spec.fireInterval;
    d.recoil = d.weaponClass === 'rail' ? 3.8 : 5.5;

    this.particles.push({
      x: sx,
      y: sy,
      vx: Math.cos(baseAngle) * 90 + (Math.random() - 0.5) * 40,
      vy: Math.sin(baseAngle) * 90 + (Math.random() - 0.5) * 40,
      size: gunOpt.muzzleFlash ? 6 : 4,
      color: gunOpt.muzzleFlash ? '#FDE047' : team.light,
      alpha: 0.85,
      life: 0.12,
      maxLife: 0.12,
      drag: 7,
      kind: gunOpt.muzzleFlash ? 'spark' : 'air',
      rotation: baseAngle,
      vRot: 0,
    });

    if (d.isPlayer && this.state === 'PLAYING') {
      sound.playShot(1);
    } else if (this.state === 'PLAYING' || this.state === 'SPECTATING') {
      sound.playShot(0.16);
    }

    if (d.ammo <= 0) {
      d.reloadTimer = d.reloadDuration;
      if (d.isPlayer && this.state === 'PLAYING') {
        sound.playReload();
      }
    }
  }

  private executeRailMarkerAoe(d: Drone, targetX: number, targetY: number): void {
    const aoeRadius = RAIL_AOE_RADIUS;
    const aoeDamage = rollRailAoeDamage();
    const team = this.getTeamConfig(d.team);

    this.paintTurfCircle(targetX, targetY, aoeRadius * 0.85, d.team);
    this.stampPaintSplatter(targetX, targetY, team.color, team.dark, 44, 0, 0, true, d.loadout.stamp, d.team);

    // Shockwave ring particle
    this.particles.push({
      x: targetX,
      y: targetY,
      vx: 0,
      vy: 0,
      size: 26,
      color: team.color,
      alpha: 0.95,
      life: 0.38,
      maxLife: 0.38,
      drag: 1,
      kind: 'ring',
      rotation: 0,
      vRot: 0,
    });

    // Rail targeting flare spark particles
    for (let i = 0; i < 8; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 140;
      this.particles.push({
        x: targetX,
        y: targetY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 4.5,
        color: i % 2 === 0 ? '#FFFFFF' : team.color,
        alpha: 0.9,
        life: 0.28,
        maxLife: 0.28,
        drag: 5,
        kind: 'spark',
        rotation: ang,
        vRot: 0,
      });
    }

    this.spawnHitDroplets(targetX, targetY, team.color, 1, 0, 16);

    if (this.state === 'PLAYING' || this.state === 'SPECTATING') {
      sound.playPaintBomb();
    }

    if (d.isPlayer) {
      this.shakeMag = Math.max(this.shakeMag, 4.8);
    }

    // Damage all enemy drones in radius (750-1000 random damage)
    for (const target of this.drones) {
      if (!target.alive || target.team === d.team) continue;
      if (target.spawnShieldTimer && target.spawnShieldTimer > 0) continue;
      const dTo = dist(targetX, targetY, target.x, target.y);
      if (dTo <= aoeRadius + target.radius) {
        const effBlaster = getEffectiveGearLevels(d.gear ?? DEFAULT_GEAR_LEVELS).blaster;
        const effArmor = getEffectiveGearLevels(target.gear ?? DEFAULT_GEAR_LEVELS).armor;
        const dealtDmg = Math.round(
          aoeDamage *
            getGearDamageMult(effBlaster) *
            getGearDamageTakenMult(effArmor)
        );
        const wasShielded = target.shield > 0;
        let remaining = dealtDmg;
        d.damageDealt += dealtDmg;
        this.recordPracticeHit(d, dealtDmg);
        if (target.shield > 0) {
          const absorbed = Math.min(target.shield, remaining);
          target.shield -= absorbed;
          remaining -= absorbed;
        }
        target.hp = Math.max(0, target.hp - remaining);
        target.hitFlash = 1;
        const pushAngle = Math.atan2(target.y - targetY, target.x - targetX);
        target.vx += Math.cos(pushAngle) * 220;
        target.vy += Math.sin(pushAngle) * 220;
        const killed = target.hp <= 0;
        if (d.isPlayer) {
          this.triggerPlayerHitFeedback(
            target.x,
            target.y,
            target.radius,
            dealtDmg,
            wasShielded,
            true,
            killed
          );
        }
        if (killed) {
          this.eliminateDrone(
            target,
            d,
            team.color,
            team.dark,
            Math.cos(pushAngle) * 140,
            Math.sin(pushAngle) * 140,
            d.loadout.stamp,
            d.loadout.splatBurst,
            d.team
          );
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const aliveDrones = this.drones.filter((d) => d.alive);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.prevX = p.x;
      p.prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      p.spinAngle += dt * 14;

      // Sparkling projectile emission
      const fx = getProjectileOption(p.fxId);
      if (fx.sparkleRate > 0.25 && Math.random() < fx.sparkleRate * 0.85) {
        const sparkCol =
          fx.useTeamColor || fx.palette.length === 0
            ? Math.random() < 0.5
              ? '#FFFFFF'
              : p.color
            : fx.palette[Math.floor(Math.random() * fx.palette.length)];
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 6,
          y: p.y + (Math.random() - 0.5) * 6,
          vx: -p.vx * 0.08 + (Math.random() - 0.5) * 65,
          vy: -p.vy * 0.08 + (Math.random() - 0.5) * 65,
          size: 3 + Math.random() * 2.8,
          color: sparkCol,
          alpha: 0.95,
          life: 0.18 + Math.random() * 0.12,
          maxLife: 0.3,
          drag: 5,
          kind: 'spark',
          rotation: Math.random() * Math.PI,
          vRot: 9,
        });
      }

      let remove = false;

      if (
        p.x < ARENA_MARGIN + 2 ||
        p.x > this.worldWidth - ARENA_MARGIN - 2 ||
        p.y < ARENA_MARGIN + 2 ||
        p.y > this.worldHeight - ARENA_MARGIN - 2 ||
        p.life <= 0
      ) {
        this.stampPaintSplatter(p.x, p.y, p.color, p.darkColor, 11, p.vx, p.vy, false, p.stampId, p.team);
        this.spawnHitDroplets(p.x, p.y, p.color, p.vx, p.vy, 4);
        remove = true;
      }

      if (!remove) {
        for (const b of this.getAllActiveBunkers()) {
          if (circleIntersectsRect(p.x, p.y, p.radius * 0.7, b.x, b.y, b.w, b.h)) {
            if (this.arena.bunkers.includes(b)) {
              this.stampBunkerSplatter(b, p.x, p.y, p.color, p.darkColor, 11, p.stampId);
            }
            this.stampPaintSplatter(p.x, p.y, p.color, p.darkColor, 9, p.vx, p.vy, false, p.stampId, p.team);
            this.spawnHitDroplets(p.x, p.y, p.color, -p.vx * 0.35, -p.vy * 0.35, 5);
            remove = true;
            break;
          }
        }
      }

      if (!remove) {
        for (const target of aliveDrones) {
          if (target.team === p.team) continue;
          if (target.spawnShieldTimer && target.spawnShieldTimer > 0) continue;
          const hitDist = target.radius + p.radius * 0.85;
          if (dist(p.x, p.y, target.x, target.y) <= hitDist) {
            this.applyProjectileHit(p, target);
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private applyProjectileHit(p: Projectile, target: Drone): void {
    const attacker = this.drones.find((d) => d.id === p.ownerId);
    const effArmor = getEffectiveGearLevels(target.gear ?? DEFAULT_GEAR_LEVELS).armor;
    const dealtDmg = Math.round(p.damage * getGearDamageTakenMult(effArmor));
    const wasShielded = target.shield > 0;
    let remainingDmg = dealtDmg;
    if (attacker) {
      attacker.shotsHit += 1;
      attacker.damageDealt += dealtDmg;
      this.recordPracticeHit(attacker, dealtDmg);
    }
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, remainingDmg);
      target.shield -= absorbed;
      remainingDmg -= absorbed;
    }
    target.hp = Math.max(0, target.hp - remainingDmg);
    target.hitFlash = 1;

    const len = Math.hypot(p.vx, p.vy) || 1;
    target.vx += (p.vx / len) * 65;
    target.vy += (p.vy / len) * 65;

    if (target.paintMarks.length < 7) {
      target.paintMarks.push({
        dx: (Math.random() - 0.5) * 18,
        dy: (Math.random() - 0.5) * 18,
        r: 4 + Math.random() * 4.5,
        color: p.color,
      });
    }

    const sprayX = target.x + (p.vx / len) * 16;
    const sprayY = target.y + (p.vy / len) * 16;
    this.stampPaintSplatter(sprayX, sprayY, p.color, p.darkColor, 15, p.vx, p.vy, false, p.stampId, p.team);
    this.spawnHitDroplets(target.x, target.y, p.color, p.vx, p.vy, 7);

    const isPlayerDealing = Boolean(attacker?.isPlayer);
    const isPlayerTaking = target.isPlayer;
    const killed = target.hp <= 0;

    if (this.state === 'PLAYING' || this.state === 'SPECTATING') {
      sound.playHit(isPlayerDealing, isPlayerTaking);
    }

    if (isPlayerTaking) {
      this.shakeMag = Math.max(this.shakeMag, 4.5);
      this.flashColor = p.color;
      this.flashAlpha = 0.16;
    } else if (isPlayerDealing) {
      this.shakeMag = Math.max(this.shakeMag, 1.8);
      this.triggerPlayerHitFeedback(
        target.x,
        target.y,
        target.radius,
        dealtDmg,
        wasShielded,
        false,
        killed
      );
    }

    if (killed) {
      this.eliminateDrone(target, attacker || null, p.color, p.darkColor, p.vx, p.vy, p.stampId, p.burstId, p.team);
    }
  }

  private eliminateDrone(
    victim: Drone,
    attacker: Drone | null,
    paintColor: string,
    paintDark: string,
    vx: number,
    vy: number,
    stampId: string,
    burstId: string,
    attackerTeam?: TeamSide
  ): void {
    if (attacker) {
      attacker.elims += 1;
    }

    // Drop any carried flag right at the elimination spot
    if (victim.carryingFlagId) {
      const dropped = this.flags.find((f) => f.id === victim.carryingFlagId);
      if (dropped) {
        dropped.status = 'dropped';
        dropped.carrierId = null;
        dropped.x = victim.x;
        dropped.y = victim.y;
        dropped.returnTimer = 12;
      }
      victim.carryingFlagId = null;
    }

    this.stampPaintSplatter(victim.x, victim.y, paintColor, paintDark, 38, vx * 0.4, vy * 0.4, true, stampId, attackerTeam ?? attacker?.team);
    this.spawnEliminationBurst(victim.x, victim.y, paintColor, this.getTeamConfig(victim.team).color, burstId);

    const remaining = this.drones.filter((d) => d.alive).length;
    const prominent = Boolean(victim.isPlayer || attacker?.isPlayer || remaining <= 2);
    if (this.state === 'PLAYING' || this.state === 'SPECTATING') {
      sound.playSplat(prominent);
    }

    if (prominent && this.state === 'PLAYING') {
      this.shakeMag = Math.max(this.shakeMag, victim.isPlayer ? 12 : 7);
      this.hitStopTimer = victim.isPlayer ? 0.08 : 0.032;
    } else if (this.state === 'PLAYING') {
      this.shakeMag = Math.max(this.shakeMag, 3);
    }

    if (attacker) {
      const victimTeam = this.getTeamConfig(victim.team);
      this.killFeed.unshift({
        id: this.nextKillFeedId++,
        attacker: attacker.callsign,
        attackerColor: paintColor,
        victim: victim.callsign,
        victimColor: victimTeam.color,
        isPlayerInvolved: attacker.isPlayer || victim.isPlayer,
        life: 4.5,
      });
      if (this.killFeed.length > 4) this.killFeed.pop();
    }

    if (attacker?.isPlayer && this.state === 'PLAYING') {
      this.floatingTexts.push({
        x: victim.x,
        y: victim.y - 16,
        vy: -55,
        text: 'Splat +1',
        color: paintColor,
        life: 1.0,
        maxLife: 1.0,
        scale: 1.05,
      });
    }

    // In Capture the Flag and Boss Hunt, regular KO'd drones teleport back to their team's base instead of sitting out.
    // Boss Leaders and Boss Escorts are permanently eliminated when defeated.
    if (
      this.activeGameMode === 'ctf' ||
      (this.activeGameMode === 'boss' && !victim.isBoss && !victim.id.startsWith('boss-minion-'))
    ) {
      const dest = this.computeBaseTeleportPoint(victim.team);
      const vTeam = this.getTeamConfig(victim.team);
      this.particles.push({
        x: victim.x,
        y: victim.y,
        vx: 0,
        vy: 0,
        size: 20,
        color: vTeam.color,
        alpha: 0.9,
        life: 0.36,
        maxLife: 0.36,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
      victim.x = dest.x;
      victim.y = dest.y;
      victim.vx = 0;
      victim.vy = 0;
      victim.hp = victim.maxHp;
      victim.shield = 0;
      victim.ammo = victim.maxAmmo;
      victim.reloadTimer = 0;
      victim.empSlowTimer = 0;
      victim.dashTimer = 0;
      victim.spawnShieldTimer = 1.6;
      victim.alive = true;
      victim.trailNodes = [];
      this.particles.push({
        x: dest.x,
        y: dest.y,
        vx: 0,
        vy: 0,
        size: 24,
        color: '#38BDF8',
        alpha: 0.95,
        life: 0.42,
        maxLife: 0.42,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
      if (victim.isPlayer && this.state === 'PLAYING') {
        sound.playBaseTeleport();
        this.flashColor = vTeam.color;
        this.flashAlpha = 0.25;
        this.updateCamera(0, true);
        this.floatingTexts.push({
          x: dest.x,
          y: dest.y - 24,
          vy: -42,
          text: 'TELEPORTED TO BASE',
          color: vTeam.color,
          life: 1.2,
          maxLife: 1.2,
          scale: 1.0,
        });
      }
      return;
    }

    if (this.activeGameMode === 'practice' && this.state === 'PLAYING') {
      if (attacker?.isPlayer) {
        this.practiceSplats += 1;
      }
      victim.alive = false;
      victim.eliminatedAt = this.matchTime;
      return;
    }

    victim.alive = false;
    victim.eliminatedAt = this.time;
    victim.placement = remaining;

    if (this.activeGameMode === 'boss' && victim.isBoss) {
      if (this.state === 'PLAYING') {
        this.shakeMag = Math.max(this.shakeMag, 14);
        sound.playBossAlert();
      }
      this.floatingTexts.push({
        x: victim.x,
        y: victim.y - 30,
        vy: -40,
        text: victim.team === 0 ? 'ALLY BOSS FELL!' : 'ENEMY BOSS DEFEATED!',
        color: this.getTeamConfig(victim.team).color,
        life: 1.9,
        maxLife: 1.9,
        scale: 1.45,
      });
      return;
    }

    if (victim.isPlayer && this.state === 'PLAYING') {
      this.playerDeathDelay = 0.72;
      this.flashColor = paintColor;
      this.flashAlpha = 0.34;
    }
  }

  private updateCtfFlags(dt: number, aliveDrones: Drone[], isDemo: boolean): void {
    if (this.ctfHintCooldown > 0) this.ctfHintCooldown = Math.max(0, this.ctfHintCooldown - dt);

    for (const f of this.flags) {
      if (f.status === 'carried') {
        const carrier = aliveDrones.find((d) => d.id === f.carrierId);
        if (!carrier) {
          f.status = 'dropped';
          f.carrierId = null;
          f.returnTimer = 12;
        } else {
          f.x = carrier.x;
          f.y = carrier.y - 24;
        }
      } else if (f.status === 'dropped') {
        f.returnTimer -= dt;
        if (f.returnTimer <= 0) {
          f.status = 'home';
          f.x = f.homeX;
          f.y = f.homeY;
          f.carrierId = null;
          f.returnTimer = 0;
        }
      }
    }

    for (const d of aliveDrones) {
      // Check scoring at own home flag
      if (d.carryingFlagId) {
        const homeFlag = this.flags.find((f) => f.ownerTeam === d.team);
        const carried = this.flags.find((f) => f.id === d.carryingFlagId);
        if (homeFlag && carried && dist(d.x, d.y, homeFlag.homeX, homeFlag.homeY) <= d.radius + 36) {
          if (homeFlag.status === 'home') {
            const pts = carried.points;
            if (d.team === 0) this.teamAScore += pts;
            else this.teamBScore += pts;

            carried.status = 'home';
            carried.x = carried.homeX;
            carried.y = carried.homeY;
            carried.carrierId = null;
            carried.returnTimer = 0;
            d.carryingFlagId = null;
            d.hp = Math.min(d.maxHp, d.hp + 25);
            d.ammo = d.maxAmmo;
            d.reloadTimer = 0;

            const tCfg = this.getTeamConfig(d.team);
            this.spawnConfettiBurst(homeFlag.homeX, homeFlag.homeY, tCfg.color);
            if (!isDemo) {
              sound.playFlagCapture(pts >= 5);
            }
            this.floatingTexts.push({
              x: d.x,
              y: d.y - 24,
              vy: -55,
              text: `+${pts} ${pts >= 5 ? 'ENEMY FLAG!' : 'MID FLAG!'}`,
              color: tCfg.color,
              life: 1.35,
              maxLife: 1.35,
              scale: pts >= 5 ? 1.25 : 1.05,
            });
            this.killFeed.unshift({
              id: this.nextKillFeedId++,
              attacker: d.callsign,
              attackerColor: tCfg.color,
              victim: pts >= 5 ? 'Enemy Flag (+5)' : 'Mid Flag (+1)',
              victimColor: pts >= 5 ? this.getTeamConfig(d.team === 0 ? 1 : 0).color : '#F59E0B',
              isPlayerInvolved: d.isPlayer,
              life: 4.5,
            });
            if (this.killFeed.length > 4) this.killFeed.pop();

            if (this.teamAScore >= CTF_TARGET_SCORE || this.teamBScore >= CTF_TARGET_SCORE) {
              this.finishCtfMatch(d.team, isDemo);
              return;
            }
          } else if (d.isPlayer && this.ctfHintCooldown <= 0 && !isDemo) {
            this.ctfHintCooldown = 1.6;
            this.floatingTexts.push({
              x: d.x,
              y: d.y - 26,
              vy: -40,
              text: 'RECOVER YOUR FLAG TO SCORE!',
              color: '#F59E0B',
              life: 1.2,
              maxLife: 1.2,
              scale: 0.95,
            });
          }
        }
      }

      // Check flag pickups & friendly dropped returns
      for (const f of this.flags) {
        if (f.ownerTeam === d.team && f.status === 'dropped' && dist(d.x, d.y, f.x, f.y) <= d.radius + 26) {
          f.status = 'home';
          f.x = f.homeX;
          f.y = f.homeY;
          f.carrierId = null;
          f.returnTimer = 0;
          if (!isDemo) sound.playFlagReturn();
          this.floatingTexts.push({
            x: d.x,
            y: d.y - 22,
            vy: -45,
            text: 'FLAG RETURNED!',
            color: this.getTeamConfig(d.team).color,
            life: 1.0,
            maxLife: 1.0,
            scale: 1.0,
          });
        } else if (
          (f.ownerTeam === null || f.ownerTeam !== d.team) &&
          (f.status === 'home' || f.status === 'dropped') &&
          !d.carryingFlagId &&
          dist(d.x, d.y, f.x, f.y) <= d.radius + 26
        ) {
          f.status = 'carried';
          f.carrierId = d.id;
          d.carryingFlagId = f.id;
          d.spawnShieldTimer = 0;
          if (!isDemo && (d.isPlayer || this.state === 'PLAYING')) {
            sound.playFlagPickup();
          }
          this.floatingTexts.push({
            x: d.x,
            y: d.y - 24,
            vy: -48,
            text: f.points >= 5 ? 'GRABBED +5 FLAG!' : 'GRABBED +1 FLAG!',
            color: f.ownerTeam === null ? '#F59E0B' : this.getTeamConfig(f.ownerTeam).color,
            life: 1.15,
            maxLife: 1.15,
            scale: 1.05,
          });
        }
      }
    }
  }

  private finishCtfMatch(winnerSide: TeamSide, isDemo: boolean): void {
    this.ctfWinnerSide = winnerSide;
    const winTeam = this.getTeamConfig(winnerSide);
    this.roundWinnerSide = winnerSide;
    this.roundWinnerLabel = `${winTeam.name} reached ${CTF_TARGET_SCORE} pts!`;
    if (isDemo) {
      this.demoRestartTimer = 2.6;
      return;
    }
    const player = this.getPlayer();
    const won = Boolean(player && player.team === winnerSide);
    if (won) {
      this.grantEx(EX_REWARDS.ROUND_WIN, false);
    }
    this.commitExternalMatchStats(won, won ? 1 : 2, 0, player?.elims || 0);
    this.state = 'VICTORY';
    this.victoryConfettiTimer = 0.05;
    sound.playVictory();
    this.emitHud();
  }

  private checkRoundOutcome(dt: number, isDemo: boolean): void {
    if (this.activeGameMode === 'ctf') {
      return;
    }

    if (this.activeGameMode === 'boss') {
      const allyBossAlive = this.drones.some((d) => d.alive && d.isBoss && d.team === 0);
      const enemyBossAlive = this.drones.some((d) => d.alive && d.isBoss && d.team === 1);

      if (allyBossAlive && enemyBossAlive) {
        this.roundEndTimer = 0;
        return;
      }

      const winnerSide: TeamSide = allyBossAlive && !enemyBossAlive ? 0 : 1;
      if (this.roundEndTimer === 0) {
        this.roundWinnerSide = winnerSide;
        const wTeam = this.getTeamConfig(winnerSide);
        const aliveCount = this.drones.filter((d) => d.alive && d.team === winnerSide).length;
        this.roundWinnerLabel =
          winnerSide === 0
            ? `${wTeam.name} defeated Enemy Boss!`
            : `${wTeam.name} defeated your Boss!`;

        const currentBracket = this.bracket[this.bracket.length - 1];
        if (currentBracket && currentBracket.winnerSide === null) {
          currentBracket.winnerSide = winnerSide;
          currentBracket.winnerName = wTeam.name;
          currentBracket.winnerColor = wTeam.color;
          currentBracket.survivorsRemaining = aliveCount;
        }
      }

      this.roundEndTimer += dt;
      if (this.roundEndTimer < PHYSICS.END_ROUND_PAUSE) {
        return;
      }

      this.roundEndTimer = 0;
      if (isDemo) {
        this.demoRestartTimer = 2.6;
        return;
      }

      const player = this.getPlayer();
      if (winnerSide === 0) {
        this.splitsSurvived = 1;
        this.grantEx(EX_REWARDS.ROUND_WIN + this.bossSpec.exBonus, false);
        this.grantEx(EX_REWARDS.LAST_STANDING_BONUS, true);
        this.commitExternalMatchStats(true, 1, 1, player?.elims || 0, {
          coinsOverride: this.bossSpec.rewardCoins,
          rpOverride: this.bossSpec.rpBonus,
          isBossClear: true,
        });
        this.state = 'VICTORY';
        this.victoryConfettiTimer = 0.05;
        if (player) {
          this.spawnConfettiBurst(player.x, player.y, this.getTeamConfig(player.team).color);
        }
        sound.playVictory();
        this.emitHud();
      } else {
        this.commitExternalMatchStats(false, 2, 0, player?.elims || 0);
        this.state = 'ELIMINATED';
        sound.playEliminated();
        this.emitHud();
      }
      return;
    }

    const aliveA = this.drones.filter((d) => d.alive && d.team === 0);
    const aliveB = this.drones.filter((d) => d.alive && d.team === 1);

    if (aliveA.length > 0 && aliveB.length > 0) {
      this.roundEndTimer = 0;
      return;
    }

    if (this.roundEndTimer === 0) {
      const winnerSide: TeamSide | null =
        aliveA.length > 0 ? 0 : aliveB.length > 0 ? 1 : null;
      this.roundWinnerSide = winnerSide;

      if (winnerSide !== null) {
        const wTeam = this.getTeamConfig(winnerSide);
        const count = winnerSide === 0 ? aliveA.length : aliveB.length;
        this.roundWinnerLabel = `${wTeam.name} wins · ${count} left`;

        const currentBracket = this.bracket[this.bracket.length - 1];
        if (currentBracket && currentBracket.winnerSide === null) {
          currentBracket.winnerSide = winnerSide;
          currentBracket.winnerName = wTeam.name;
          currentBracket.winnerColor = wTeam.color;
          currentBracket.survivorsRemaining = count;
        }
      }
    }

    this.roundEndTimer += dt;
    if (this.roundEndTimer < PHYSICS.END_ROUND_PAUSE) {
      return;
    }

    this.roundEndTimer = 0;
    const survivors = this.drones.filter((d) => d.alive);

    if (survivors.length === 0) {
      if (isDemo) {
        this.demoRestartTimer = 1.4;
      } else {
        this.commitPlayerStats(false);
        this.state = 'ELIMINATED';
        this.emitHud();
      }
      return;
    }

    if (survivors.length === 1) {
      const winner = survivors[0];
      winner.placement = 1;
      if (isDemo) {
        this.demoRestartTimer = 2.6;
        this.spawnConfettiBurst(winner.x, winner.y, this.getTeamConfig(winner.team).color);
      } else {
        if (winner.isPlayer) {
          this.splitsSurvived = this.round - 1;
          this.grantEx(EX_REWARDS.ROUND_WIN, false);
          this.grantEx(EX_REWARDS.LAST_STANDING_BONUS, true);
          this.commitPlayerStats(true);
        } else if (!this.statsCommitted) {
          this.commitPlayerStats(false);
        }
        this.state = 'VICTORY';
        this.victoryConfettiTimer = 0.05;
        this.spawnConfettiBurst(winner.x, winner.y, this.getTeamConfig(winner.team).color);
        sound.playVictory();
        this.emitHud();
      }
      return;
    }

    this.beginTeamSplit(survivors, isDemo);
  }

  private grantEx(amount: number, isLastStandingBonus: boolean): void {
    if (this.activeGameMode === 'practice') return;
    const res = awardEx(this.totalEx, amount);
    this.totalEx = res.nextTotalEx;
    this.recentExEarned += amount;
    this.matchExEarned += amount;
    if (isLastStandingBonus) {
      this.matchLastStandingExBonus += amount;
    } else {
      this.matchRoundExEarned += amount;
    }
    if (res.leveledUp) {
      this.recentLeveledUp = true;
      this.matchLeveledUp = true;
    }
  }

  private beginTeamSplit(survivors: Drone[], isDemo: boolean): void {
    const winningColor =
      this.roundWinnerSide !== null ? this.getTeamConfig(this.roundWinnerSide).color : '#000';
    const [nextA, nextB] = this.pickFreshTeamPair(winningColor);
    this.teamA = nextA;
    this.teamB = nextB;
    this.round += 1;

    // Rotate to an unseen arena map on every split (cycles through all 5 before repeating)
    let unseenArenas = ARENA_PRESETS.filter((a) => !this.playedArenaIds.has(a.id));
    if (unseenArenas.length === 0) {
      this.playedArenaIds.clear();
      unseenArenas = ARENA_PRESETS.filter((a) => a.id !== this.arena.id);
    }
    if (unseenArenas.length > 0) {
      const nextBase = unseenArenas[Math.floor(Math.random() * unseenArenas.length)];
      this.playedArenaIds.add(nextBase.id);
      this.arena = scaleArenaForMode(nextBase, this.activeGameMode);
      this.buildArenaFloor();
      this.clearAllPaint();
    }
    this.resetTurf();
    this.pickups = [];
    this.spawnSymmetricPickup();
    this.spawnSymmetricPickup();
    this.pickupSpawnTimer = 6.5;

    const playerAlive = survivors.some((d) => d.isPlayer);
    if (!isDemo) {
      this.recentUnlocks = [];
      this.recentCoinsEarned = 0;
      this.recentExEarned = 0;
      this.recentLeveledUp = false;
    }
    if (!isDemo && playerAlive) {
      this.splitsSurvived += 1;
      this.grantEx(EX_REWARDS.ROUND_WIN, false);
      this.emitProgressionSave();
    }

    const pool = [...survivors].sort(() => Math.random() - 0.5);
    const halfA = Math.ceil(pool.length / 2);

    // Keep player on bottom squad (team 0) facing up for intuitive orientation
    const playerIdx = pool.findIndex((d) => d.isPlayer);
    if (playerIdx >= 0) {
      const [pDrone] = pool.splice(playerIdx, 1);
      pool.unshift(pDrone);
    }

    const groupA = pool.slice(0, halfA);
    const groupB = pool.slice(halfA);
    const spawnsA = this.computeTeamSpawns(0, groupA.length);
    const spawnsB = this.computeTeamSpawns(1, groupB.length);

    this.paintBombs = [];
    this.projectiles = [];

    groupA.forEach((d, idx) => {
      d.previousTeamColor = winningColor;
      d.team = 0;
      d.splitStartX = d.x;
      d.splitStartY = d.y;
      d.splitTargetX = spawnsA[idx].x;
      d.splitTargetY = spawnsA[idx].y;
      d.vx = 0;
      d.vy = 0;
      d.hp = d.maxHp;
      d.shield = 0;
      d.ammo = d.maxAmmo;
      d.reloadTimer = 0;
      d.dashTimer = 0;
      d.dashCooldown = 0;
      d.scatterTimer = 0;
      d.overdriveTimer = 0;
      d.turboTimer = 0;
      d.empSlowTimer = 0;
      d.boostPadCooldown = 0;
      d.abilityCooldown = Math.min(d.abilityCooldown, d.abilityMaxCooldown * 0.35);
      d.turfState = 'neutral';
      d.aiTargetId = null;
      d.paintMarks = [];
      d.trailNodes = [];
    });

    groupB.forEach((d, idx) => {
      d.previousTeamColor = winningColor;
      d.team = 1;
      d.splitStartX = d.x;
      d.splitStartY = d.y;
      d.splitTargetX = spawnsB[idx].x;
      d.splitTargetY = spawnsB[idx].y;
      d.vx = 0;
      d.vy = 0;
      d.hp = d.maxHp;
      d.shield = 0;
      d.ammo = d.maxAmmo;
      d.reloadTimer = 0;
      d.dashTimer = 0;
      d.dashCooldown = 0;
      d.scatterTimer = 0;
      d.overdriveTimer = 0;
      d.turboTimer = 0;
      d.empSlowTimer = 0;
      d.boostPadCooldown = 0;
      d.abilityCooldown = Math.min(d.abilityCooldown, d.abilityMaxCooldown * 0.35);
      d.turfState = 'neutral';
      d.aiTargetId = null;
      d.paintMarks = [];
      d.trailNodes = [];
    });

    this.bracket.push({
      round: this.round,
      arenaName: this.arena.name,
      teamAName: nextA.name,
      teamAColor: nextA.color,
      teamACount: groupA.length,
      teamBName: nextB.name,
      teamBColor: nextB.color,
      teamBCount: groupB.length,
      winnerSide: null,
      winnerName: null,
      winnerColor: null,
      survivorsRemaining: null,
    });

    this.splitTimer = isDemo ? 1.85 : PHYSICS.SPLIT_DURATION;
    this.lastCountdownInt = 4;
    this.reinkTriggered = false;

    if (!isDemo) {
      sound.playSplit();
      if (this.state === 'PLAYING') {
        this.state = 'ROUND_SPLIT';
      }
    }

    this.emitHud();
  }

  private updateSplitTransition(dt: number, isDemo: boolean): void {
    const totalDur = isDemo ? 1.85 : PHYSICS.SPLIT_DURATION;
    this.splitTimer = Math.max(0, this.splitTimer - dt);
    const progress = 1 - this.splitTimer / totalDur;

    const glideT = easeInOutCubic(clamp(progress / 0.62, 0, 1));
    for (const d of this.drones) {
      if (!d.alive) continue;
      d.x = lerp(d.splitStartX, d.splitTargetX, glideT);
      d.y = lerp(d.splitStartY, d.splitTargetY, glideT);
      const targetAngle = d.team === 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      d.angle = lerpAngle(d.angle, targetAngle, Math.min(1, dt * 8));
      d.rotorPhase += dt * 36;
      d.hoverPhase += dt * 3.8;
      if (d.reinkFlash > 0) d.reinkFlash = Math.max(0, d.reinkFlash - dt * 2.5);
    }

    if (!this.reinkTriggered && progress >= 0.36) {
      this.applyReinkEffects();
    }

    if (!isDemo && this.splitTimer < 3 && this.splitTimer > 0) {
      const c = Math.ceil(this.splitTimer);
      if (c < this.lastCountdownInt && c >= 1) {
        this.lastCountdownInt = c;
        sound.playCountdownTick(false);
      }
    }

    if (this.splitTimer <= 0) {
      if (!isDemo) {
        sound.playCountdownTick(true);
        if (this.state === 'ROUND_SPLIT') {
          this.state = 'PLAYING';
        }
      }
      this.emitHud();
    }
  }

  private applyReinkEffects(): void {
    this.reinkTriggered = true;
    for (const d of this.drones) {
      if (!d.alive) continue;
      const newTeam = this.getTeamConfig(d.team);
      d.reinkFlash = 1;
      this.particles.push({
        x: d.x,
        y: d.y,
        vx: 0,
        vy: 0,
        size: 16,
        color: newTeam.color,
        alpha: 0.9,
        life: 0.48,
        maxLife: 0.48,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private commitPlayerStats(won: boolean): void {
    if (this.activeGameMode === 'practice' || this.statsCommitted) return;
    const player = this.getPlayer();
    if (!player) return;
    const placement = won ? 1 : player.placement;
    this.commitExternalMatchStats(won, placement, this.splitsSurvived, player.elims);
  }

  private commitExternalMatchStats(
    won: boolean,
    placement: number,
    splitsSurvived: number,
    elims: number,
    opts?: {
      coinsOverride?: number;
      rpOverride?: number;
      isBossClear?: boolean;
    }
  ): void {
    if (this.activeGameMode === 'practice' || this.statsCommitted) return;
    this.statsCommitted = true;

    const prevBadges = new Set(this.lifetime.unlockedBadges);
    const { breakdown, nextWinStreak } = computeMatchReward({
      won,
      placement,
      splitsSurvived,
      elims,
      currentWinStreak: this.lifetime.winStreak,
    });
    if (opts?.coinsOverride !== undefined) {
      breakdown.base = opts.coinsOverride;
      breakdown.placementBonus = 0;
      breakdown.streakBonus = 0;
      breakdown.total = opts.coinsOverride;
    }
    if (opts?.rpOverride !== undefined) {
      breakdown.rankPointsEarned = opts.rpOverride;
    }
    const nextBestStreak = Math.max(this.lifetime.bestStreak, nextWinStreak);

    const nextStats: LifetimeStats = {
      matchesPlayed: this.lifetime.matchesPlayed + 1,
      wins: this.lifetime.wins + (won ? 1 : 0),
      totalElims: this.lifetime.totalElims + elims,
      bestPlacement:
        this.lifetime.bestPlacement === null || placement < this.lifetime.bestPlacement
          ? placement
          : this.lifetime.bestPlacement,
      winStreak: nextWinStreak,
      bestStreak: nextBestStreak,
      rankPoints: this.lifetime.rankPoints + breakdown.rankPointsEarned,
      unlockedBadges: [...this.lifetime.unlockedBadges],
      equippedBadge: this.lifetime.equippedBadge,
      bossClears: (this.lifetime.bossClears || 0) + (opts?.isBossClear ? 1 : 0),
    };

    const allBadges = evaluateUnlockedBadges(nextStats, this.unlockedIds.size);
    const newlyUnlockedBadges = allBadges.filter((id) => !prevBadges.has(id));
    nextStats.unlockedBadges = allBadges;
    if (!nextStats.equippedBadge || !allBadges.includes(nextStats.equippedBadge)) {
      nextStats.equippedBadge =
        newlyUnlockedBadges[newlyUnlockedBadges.length - 1] || allBadges[0] || '';
    }
    breakdown.newBadges = newlyUnlockedBadges;

    this.lifetime = nextStats;
    this.coins += breakdown.total;
    this.matchCoinsEarned = breakdown.total;
    this.matchRewardBreakdown = breakdown;
    saveCoins(this.coins);
    this.onCoinsUpdate?.(this.coins);
    saveLifetimeStats(this.lifetime);
    this.emitProgressionSave();
  }

  // Paint stamp rendering on floor & bunkers
  private stampPaintSplatter(
    x: number,
    y: number,
    teamColor: string,
    darkColor: string,
    size: number,
    vx: number,
    vy: number,
    isElim: boolean,
    stampId: string,
    team?: TeamSide
  ): void {
    if (team !== undefined) {
      this.paintTurfCircle(x, y, size * (isElim ? 1.9 : 1.55), team);
    }
    const stampOpt = getStampOption(stampId);
    const stampColor =
      stampOpt.useTeamColor || stampOpt.palette.length === 0
        ? teamColor
        : stampOpt.palette[0];
    const accentColor =
      stampOpt.palette[1] || darkColor;

    const ctx = this.paintCtx;
    ctx.save();
    ctx.translate(x, y);

    const speed = Math.hypot(vx, vy);
    const angle =
      stampOpt.shape === 'splat'
        ? speed > 10
          ? Math.atan2(vy, vx)
          : Math.random() * Math.PI * 2
        : (Math.random() - 0.5) * 0.65;
    ctx.rotate(angle);

    const scaledSize = size * stampOpt.scale;

    if (stampOpt.shape === 'splat') {
      const lobes = isElim ? 12 : 7;
      ctx.fillStyle = stampColor;
      ctx.globalAlpha = isElim ? 0.92 : 0.78;
      ctx.beginPath();
      for (let i = 0; i <= lobes * 2; i++) {
        const a = (i / (lobes * 2)) * Math.PI * 2;
        const stretch = Math.cos(a) > 0 && speed > 50 ? 1.28 : 1;
        const rVar = i % 2 === 0 ? 1 + Math.random() * 0.42 : 0.62 + Math.random() * 0.25;
        const rx = Math.cos(a) * scaledSize * rVar * stretch;
        const ry = Math.sin(a) * scaledSize * rVar * 0.88;
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      // Crisp custom Paint Stamp shape!
      ctx.fillStyle = stampColor;
      ctx.strokeStyle = stampColor;
      ctx.globalAlpha = isElim ? 0.94 : 0.85;
      traceShapePath(ctx, stampOpt.shape, scaledSize * (isElim ? 0.95 : 1.15));
      if (stampOpt.shape === 'snowflake' || stampOpt.shape === 'swirl' || stampOpt.shape === 'atom') {
        ctx.lineWidth = isElim ? 4.2 : 2.6;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else {
        ctx.fill('evenodd');
      }

      if (stampOpt.shape === 'smiley') {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-scaledSize * 0.3, -scaledSize * 0.2, scaledSize * 0.14, 0, Math.PI * 2);
        ctx.arc(scaledSize * 0.3, -scaledSize * 0.2, scaledSize * 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = scaledSize * 0.14;
        ctx.beginPath();
        ctx.arc(0, scaledSize * 0.05, scaledSize * 0.42, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }

      if (stampOpt.ring) {
        ctx.strokeStyle = accentColor;
        ctx.globalAlpha = 0.38;
        ctx.lineWidth = isElim ? 3 : 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, scaledSize * 1.28, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Satellite paint droplets
    const dropCount = isElim ? stampOpt.droplets + 14 : stampOpt.droplets;
    ctx.fillStyle = stampColor;
    ctx.globalAlpha = isElim ? 0.9 : 0.74;
    for (let i = 0; i < dropCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const distOut = scaledSize * (0.95 + Math.random() * (isElim ? 2.0 : 1.5));
      const r = isElim ? 2.5 + Math.random() * 8 : 1.5 + Math.random() * 3.8;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * distOut, Math.sin(a) * distOut, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Specular highlight dot
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = isElim ? 0.32 : 0.22;
    ctx.beginPath();
    ctx.ellipse(-scaledSize * 0.22, -scaledSize * 0.2, scaledSize * 0.2, scaledSize * 0.1, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private stampBunkerSplatter(
    b: Bunker,
    x: number,
    y: number,
    teamColor: string,
    darkColor: string,
    size: number,
    stampId: string
  ): void {
    const stampOpt = getStampOption(stampId);
    const stampColor =
      stampOpt.useTeamColor || stampOpt.palette.length === 0
        ? teamColor
        : stampOpt.palette[0];
    const ctx = this.bunkerPaintCtx;
    ctx.save();
    roundedRectPath(ctx, b.x, b.y, b.w, b.h, b.radius);
    ctx.clip();

    ctx.translate(x, y);
    ctx.fillStyle = stampColor;
    ctx.strokeStyle = stampColor;
    ctx.globalAlpha = 0.88;
    traceShapePath(ctx, stampOpt.shape, size * 0.95);
    if (stampOpt.shape === 'snowflake' || stampOpt.shape === 'swirl' || stampOpt.shape === 'atom') {
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else {
      ctx.fill('evenodd');
    }

    ctx.fillStyle = darkColor;
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.arc(2, 2, size * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private spawnHitDroplets(
    x: number,
    y: number,
    color: string,
    vx: number,
    vy: number,
    count: number
  ): void {
    const baseAngle = Math.atan2(vy, vx);
    for (let i = 0; i < count; i++) {
      const a = baseAngle + (Math.random() - 0.5) * 1.4;
      const sp = 110 + Math.random() * 230;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 2.5 + Math.random() * 4.5,
        color,
        alpha: 0.95,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        drag: 4.5,
        kind: 'droplet',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private spawnEliminationBurst(
    x: number,
    y: number,
    paintColor: string,
    victimColor: string,
    burstId: string
  ): void {
    const burst = getBurstOption(burstId);
    const pickColor = (idx: number) => {
      if (burst.useTeamColor || burst.palette.length === 0) {
        return idx % 5 === 0 ? victimColor : paintColor;
      }
      return burst.palette[idx % burst.palette.length];
    };

    for (let r = 0; r < burst.ringCount; r++) {
      this.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 12 + r * 10,
        color: pickColor(r),
        alpha: 0.95,
        life: 0.32 + r * 0.1,
        maxLife: 0.42 + r * 0.1,
        drag: 1,
        kind: 'ring',
        rotation: 0,
        vRot: 0,
      });
    }

    let kind: Particle['kind'] = 'droplet';
    if (burst.style === 'stars' || burst.style === 'firework' || burst.style === 'haloNova') kind = 'star';
    else if (burst.style === 'confetti') kind = 'confetti';
    else if (burst.style === 'petals') kind = 'petal';
    else if (burst.style === 'crystals' || burst.style === 'shards') kind = 'crystal';
    else if (burst.style === 'lightning') kind = 'spark';
    else if (burst.style === 'bubbles') kind = 'bubble';
    else if (burst.style === 'pixels') kind = 'pixel';
    else if (burst.style === 'hearts') kind = 'heart';

    for (let i = 0; i < burst.count; i++) {
      const a = (i / burst.count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const sp = 140 + Math.random() * 340;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 4 + Math.random() * 6,
        color: pickColor(i),
        alpha: 1,
        life: 0.38 + Math.random() * 0.35,
        maxLife: 0.73,
        drag: 4.0,
        kind,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
      });
    }

    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 95 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 6 + Math.random() * 5,
        color: i % 2 === 0 ? '#2B3038' : victimColor,
        alpha: 1,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        drag: 3.2,
        kind: 'shard',
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 18,
      });
    }
  }

  private spawnConfettiBurst(x: number, y: number, primaryColor: string): void {
    const colors = [primaryColor, '#F5C43D', '#0D9B72', '#F04E37', '#1D63ED', '#FFFFFF'];
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 90 + Math.random() * 280;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        size: 5 + Math.random() * 5,
        color: colors[i % colors.length],
        alpha: 1,
        life: 1.0 + Math.random() * 0.65,
        maxLife: 1.65,
        drag: 2.1,
        kind: 'confetti',
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring') {
        p.size += dt * 165;
        p.alpha = p.life / p.maxLife;
      } else {
        const drag = Math.exp(-p.drag * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
        p.alpha = clamp(p.life / (p.maxLife * 0.55), 0, 1);
      }
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private updateKillFeed(dt: number): void {
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].life -= dt;
      if (this.killFeed[i].life <= 0) this.killFeed.splice(i, 1);
    }
  }

  // Rendering
  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = '#E9E6DF';
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    ctx.save();
    ctx.translate(this.viewOffsetX + this.shakeX, this.viewOffsetY + this.shakeY);
    ctx.scale(this.viewScale, this.viewScale);

    ctx.save();
    ctx.translate(-this.camX, -this.camY);

    ctx.drawImage(this.floorCanvas, 0, 0);
    ctx.drawImage(this.paintCanvas, 0, 0);
    this.renderTemporaryClickStamps(ctx);

    if (this.state === 'ROUND_SPLIT' || this.splitTimer > 0) {
      this.renderSplitDivider(ctx);
      ctx.save();
      const totalDur = this.state === 'TITLE_MENU' ? 1.85 : PHYSICS.SPLIT_DURATION;
      const p = 1 - this.splitTimer / totalDur;
      const washAlpha = Math.sin(clamp(p, 0, 1) * Math.PI) * 0.1;
      // Top = Team B, Bottom = Team A
      ctx.fillStyle = this.teamB.color;
      ctx.globalAlpha = washAlpha;
      ctx.fillRect(0, 0, this.worldWidth, this.worldHeight * 0.5);
      ctx.fillStyle = this.teamA.color;
      ctx.fillRect(0, this.worldHeight * 0.5, this.worldWidth, this.worldHeight * 0.5);
      ctx.restore();
    }

    this.renderBoostPads(ctx);
    this.renderBunkers(ctx);
    ctx.drawImage(this.bunkerPaintCanvas, 0, 0);
    this.renderMovingBunkers(ctx);
    this.renderPickups(ctx);
    if (this.activeGameMode === 'ctf') {
      this.renderCtfFlags(ctx);
    }
    this.renderPaintBombs(ctx);

    if (this.state === 'PLAYING') {
      const player = this.getPlayer();
      if (player && player.alive && this.pointerActive) {
        this.renderAimGuide(ctx, player);
      }
      if (player && player.alive && this.activeGameMode === 'ctf') {
        this.renderCtfObjectivePointer(ctx, player);
      }
    }

    // Drone ribbons
    const aliveDrones = this.drones.filter((d) => d.alive);
    for (const d of aliveDrones) {
      this.renderDroneRibbon(ctx, d);
    }

    this.renderProjectiles(ctx);

    aliveDrones.sort((a, b) => {
      if (a.isPlayer !== b.isPlayer) return a.isPlayer ? 1 : -1;
      if (Boolean(a.isHuman) !== Boolean(b.isHuman)) return a.isHuman ? 1 : -1;
      return a.y - b.y;
    });
    for (const d of aliveDrones) {
      this.renderDrone(ctx, d);
    }

    this.renderParticles(ctx);
    this.renderFloatingTexts(ctx);

    ctx.restore();

    if (this.activeGameMode === 'ctf' && this.state !== 'TITLE_MENU') {
      this.renderCtfMinimap(ctx);
    }

    if (this.flashAlpha > 0.005) {
      ctx.save();
      const visW = this.viewWorldWidth;
      const visH = this.viewWorldHeight;
      const edge = ctx.createRadialGradient(
        visW * 0.5,
        visH * 0.5,
        visW * 0.25,
        visW * 0.5,
        visH * 0.5,
        Math.max(visW, visH) * 0.6
      );
      edge.addColorStop(0, 'rgba(0,0,0,0)');
      edge.addColorStop(1, this.flashColor);
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, visW, visH);
      ctx.restore();
    }

    ctx.restore();

    if (this.pointerActive) {
      this.renderPaintBlobCursor(ctx);
    }

    ctx.restore();
  }

  private renderSplitDivider(ctx: CanvasRenderingContext2D): void {
    const totalDur = this.state === 'TITLE_MENU' ? 1.85 : PHYSICS.SPLIT_DURATION;
    const progress = clamp((1 - this.splitTimer / totalDur) * 2.2, 0, 1);
    const drawLen = WORLD_WIDTH * easeOutCubic(progress);
    const x0 = (WORLD_WIDTH - drawLen) * 0.5;

    ctx.save();
    ctx.strokeStyle = '#1B1F26';
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.moveTo(x0, WORLD_HEIGHT * 0.5);
    ctx.lineTo(x0 + drawLen, WORLD_HEIGHT * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  private renderBunkers(ctx: CanvasRenderingContext2D): void {
    for (const b of this.arena.bunkers) {
      ctx.fillStyle = '#20242B';
      roundedRectPath(ctx, b.x + 2, b.y + 4, b.w, b.h, b.radius);
      ctx.fill();

      ctx.fillStyle = b.style === 'center' ? '#2A303A' : '#323945';
      roundedRectPath(ctx, b.x, b.y, b.w, b.h, b.radius);
      ctx.fill();

      const pad = 6;
      const topGrad = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
      topGrad.addColorStop(0, b.style === 'center' ? '#464F5E' : '#404856');
      topGrad.addColorStop(1, '#313742');
      ctx.fillStyle = topGrad;
      roundedRectPath(
        ctx,
        b.x + pad,
        b.y + pad,
        Math.max(4, b.w - pad * 2),
        Math.max(4, b.h - pad * 2),
        Math.max(4, b.radius - 4)
      );
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      roundedRectPath(ctx, b.x + 1, b.y + 1, b.w - 2, b.h - 2, b.radius);
      ctx.stroke();

      if (b.style === 'center' && b.w >= 64 && b.h >= 64) {
        const cx = b.x + b.w * 0.5;
        const cy = b.y + b.h * 0.5;
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 12, cy);
        ctx.lineTo(cx, cy - 12);
        ctx.lineTo(cx + 12, cy);
        ctx.lineTo(cx, cy + 12);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  private renderBoostPads(ctx: CanvasRenderingContext2D): void {
    const pulse = (this.time * 2.5) % 1;
    for (const pad of this.arena.boostPads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      const angle = Math.atan2(pad.dirY, pad.dirX);
      ctx.rotate(angle);

      ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, pad.radius * 1.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#182026';
      ctx.beginPath();
      ctx.arc(0, 0, pad.radius * 0.88, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, pad.radius * 0.86, 0, Math.PI * 2);
      ctx.stroke();

      // Animated directional chevrons
      for (let i = -1; i <= 1; i++) {
        const offset = ((i * 7 + pulse * 14) % 18) - 9;
        ctx.strokeStyle = i === 0 ? '#6EE7B7' : '#10B981';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(offset - 6, -8);
        ctx.lineTo(offset + 2, 0);
        ctx.lineTo(offset - 6, 8);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private renderMovingBunkers(ctx: CanvasRenderingContext2D): void {
    const active = getMovingBunkersAt(this.arena, this.matchTime);
    for (const b of active) {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 24, 30, 0.24)';
      roundedRectPath(ctx, b.x + 6, b.y + 8, b.w, b.h, b.radius);
      ctx.fill();

      ctx.fillStyle = '#252D38';
      roundedRectPath(ctx, b.x, b.y, b.w, b.h, b.radius);
      ctx.fill();

      const pad = 5;
      ctx.fillStyle = '#3B4554';
      roundedRectPath(
        ctx,
        b.x + pad,
        b.y + pad,
        Math.max(4, b.w - pad * 2),
        Math.max(4, b.h - pad * 2),
        Math.max(4, b.radius - 3)
      );
      ctx.fill();

      // Amber caution accent stripe indicating dynamic sliding wall
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      roundedRectPath(ctx, b.x + 2, b.y + 2, b.w - 4, b.h - 4, Math.max(4, b.radius - 2));
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderPaintBombs(ctx: CanvasRenderingContext2D): void {
    const blastRadius = SECONDARY_ABILITY_RADIUS;
    for (const b of this.paintBombs) {
      const ratio = clamp(b.elapsed / b.duration, 0, 1);
      ctx.save();
      ctx.translate(b.x, b.y);

      // Blast radius preview ring
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = 0.25 + ratio * 0.45;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, blastRadius * (0.4 + ratio * 0.6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bobbing canister
      const scale = 1 + Math.sin(ratio * Math.PI * 6) * 0.14;
      ctx.scale(scale, scale);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#181C22';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-2.2, -2.2, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderAimGuide(ctx: CanvasRenderingContext2D, player: Drone): void {
    const ret = getReticleOption(player.loadout.reticle);
    if (ret.guideLine === 'none') return;
    const team = this.getTeamConfig(player.team);
    const col = ret.useTeamColor || !ret.color ? team.color : ret.color;
    const maxLen = Math.min(270, dist(player.x, player.y, this.mouseWorldX, this.mouseWorldY));
    const endX = player.x + Math.cos(player.angle) * maxLen;
    const endY = player.y + Math.sin(player.angle) * maxLen;

    ctx.save();
    const grad = ctx.createLinearGradient(player.x, player.y, endX, endY);
    grad.addColorStop(0, `${col}70`);
    grad.addColorStop(1, `${col}08`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = ret.guideLine === 'solid' ? 1.8 : 2;
    if (ret.guideLine === 'dashed') ctx.setLineDash([6, 8]);
    else if (ret.guideLine === 'dotted') ctx.setLineDash([2, 6]);
    ctx.beginPath();
    ctx.moveTo(player.x + Math.cos(player.angle) * 28, player.y + Math.sin(player.angle) * 28);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.restore();
  }

  private renderDroneRibbon(ctx: CanvasRenderingContext2D, d: Drone): void {
    if (d.trailNodes.length < 2) return;
    const trailOpt = getTrailOption(d.loadout.trail);
    if (trailOpt.shape !== 'ribbon' && trailOpt.shape !== 'flame' && trailOpt.shape !== 'lightning') {
      return;
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < d.trailNodes.length; i++) {
      const a = d.trailNodes[i - 1];
      const b = d.trailNodes[i];
      const t = b.life / b.maxLife;
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = t * (trailOpt.glow ? 0.55 : 0.35);
      ctx.lineWidth = Math.max(1.5, b.size * t * 1.1);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.projectiles) {
      const fx = getProjectileOption(p.fxId);
      const len = Math.hypot(p.vx, p.vy) || 1;
      const nx = p.vx / len;
      const ny = p.vy / len;

      // Tail streak
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = fx.glow ? 0.5 : 0.34;
      ctx.lineWidth = p.radius * (fx.glow ? 1.7 : 1.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - nx * fx.tailLength, p.y - ny * fx.tailLength);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(p.x, p.y);
      if (fx.spin) ctx.rotate(p.spinAngle);
      else ctx.rotate(Math.atan2(p.vy, p.vx));

      if (fx.glow) {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      if (fx.shape === 'orb' || fx.shape === 'sparkOrb') {
        ctx.fillStyle = p.darkColor;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 1.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(-p.radius * 0.28, -p.radius * 0.28, p.radius * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.05, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.1;
        traceShapePath(ctx, fx.shape, p.radius * 1.35);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawTeamSymbol(
    ctx: CanvasRenderingContext2D,
    symbol: TeamConfig['symbol'],
    size: number,
    color: string
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    switch (symbol) {
      case 'diamond':
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.9, 0);
        ctx.lineTo(0, size);
        ctx.lineTo(-size * 0.9, 0);
        ctx.closePath();
        break;
      case 'triangle':
        ctx.moveTo(size * 0.95, 0);
        ctx.lineTo(-size * 0.72, -size * 0.85);
        ctx.lineTo(-size * 0.72, size * 0.85);
        ctx.closePath();
        break;
      case 'hex':
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = Math.cos(a) * size * 0.92;
          const py = Math.sin(a) * size * 0.92;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      case 'square':
        ctx.rect(-size * 0.7, -size * 0.7, size * 1.4, size * 1.4);
        break;
      case 'cross': {
        const w = size * 0.36;
        ctx.moveTo(-w, -size);
        ctx.lineTo(w, -size);
        ctx.lineTo(w, -w);
        ctx.lineTo(size, -w);
        ctx.lineTo(size, w);
        ctx.lineTo(w, w);
        ctx.lineTo(w, size);
        ctx.lineTo(-w, size);
        ctx.lineTo(-w, w);
        ctx.lineTo(-size, w);
        ctx.lineTo(-size, -w);
        ctx.lineTo(-w, -w);
        ctx.closePath();
        break;
      }
      default:
        ctx.arc(0, 0, size * 0.78, 0, Math.PI * 2);
        break;
    }
    ctx.fill();
  }

  private renderDrone(ctx: CanvasRenderingContext2D, d: Drone): void {
    const team = this.getTeamConfig(d.team);
    const hover = Math.sin(d.hoverPhase) * 2.2;
    const isSpectated = this.state === 'SPECTATING' && d.id === this.spectateTargetId;

    // Ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(18, 22, 28, 0.22)';
    ctx.beginPath();
    ctx.ellipse(d.x + 6, d.y + 11 + hover * 0.5, d.radius * 1.15, d.radius * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (d.isPlayer || isSpectated) {
      ctx.save();
      ctx.strokeStyle = team.color;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 1.4);
      ctx.beginPath();
      ctx.arc(0, 0, d.radius + 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (d.isBoss) {
      ctx.save();
      ctx.strokeStyle = team.color;
      ctx.globalAlpha = 0.8 + Math.sin(this.time * 5) * 0.18;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([10, 6]);
      ctx.translate(d.x, d.y);
      ctx.rotate(-this.time * 1.1);
      ctx.beginPath();
      ctx.arc(0, 0, d.radius + 15, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#FBBF24';
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(0, 0, d.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(d.x, d.y + hover * 0.65);
    ctx.rotate(d.angle);

    const spd = Math.hypot(d.vx, d.vy);
    const scaleBoost = 1 + Math.min(0.06, spd / 4200);
    const bossScale = d.isBoss ? 1.85 : 1;
    ctx.scale(scaleBoost * bossScale, (1 / Math.sqrt(scaleBoost)) * bossScale);

    renderDroneVisuals(ctx, d, team);

    ctx.restore();

    if (d.shield > 0) {
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(d.x, d.y + hover * 0.5, d.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
      ctx.fill();
      ctx.restore();
    }

    if (d.empAuraTimer && d.empAuraTimer > 0) {
      const auraAlpha = Math.min(1, d.empAuraTimer / 0.6);
      ctx.save();
      ctx.fillStyle = `rgba(56, 189, 248, ${0.09 * auraAlpha})`;
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.58 * auraAlpha})`;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(d.x, d.y, SECONDARY_ABILITY_RADIUS, this.time * 1.2, this.time * 1.2 + Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (d.empSlowTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 11, this.time * 4, this.time * 4 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const hasStatusBar = d.hp < d.maxHp || d.shield > 0 || d.isPlayer || isSpectated || Boolean(d.isBoss);
    const showHumanCalltag =
      this.multiplayerActive &&
      Boolean(d.isHuman) &&
      !d.isPlayer &&
      this.state !== 'TITLE_MENU';

    // Compact HP & shield bars
    if (hasStatusBar) {
      const bw = d.isBoss ? 72 : 34;
      const bh = d.isBoss ? 6.5 : 4.5;
      const bx = d.x - bw * 0.5;
      const by = d.y - d.radius - (d.isBoss ? 18 : 13);
      const ratio = clamp(d.hp / d.maxHp, 0, 1);

      ctx.fillStyle = 'rgba(20, 24, 30, 0.78)';
      roundedRectPath(ctx, bx - 1, by - 1, bw + 2, bh + 2, 3);
      ctx.fill();

      ctx.fillStyle = d.isBoss ? team.color : ratio > 0.35 ? team.color : '#E03E2D';
      roundedRectPath(ctx, bx, by, Math.max(0, bw * ratio), bh, 2);
      ctx.fill();

      if (d.shield > 0) {
        const sRatio = clamp(d.shield / d.maxShield, 0, 1);
        ctx.fillStyle = '#38BDF8';
        roundedRectPath(ctx, bx, by - 5.5, Math.max(0, bw * sRatio), 3.5, 1.5);
        ctx.fill();
      }

      if (d.isBoss && this.state !== 'TITLE_MENU') {
        ctx.save();
        ctx.font = '800 9.5px "DM Sans", sans-serif';
        const bossLabel = d.team === 0 ? 'ALLY BOSS' : 'ENEMY BOSS';
        const tw = ctx.measureText(bossLabel).width;
        const tagW = Math.ceil(tw + 12);
        const tagH = 15;
        const tagX = d.x - tagW * 0.5;
        const tagY = by - (d.shield > 0 ? 23 : 18);
        ctx.fillStyle = 'rgba(15, 20, 28, 0.9)';
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 1.2;
        roundedRectPath(ctx, tagX, tagY, tagW, tagH, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = team.light || '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bossLabel, d.x, tagY + tagH * 0.5 + 0.5);
        ctx.restore();
      }
    }

    if (showHumanCalltag) {
      ctx.save();
      ctx.font = '700 10px "DM Sans", sans-serif';
      const label = (d.callsign || 'PLAYER').trim().slice(0, 14).toUpperCase() || 'PLAYER';
      const textW = ctx.measureText(label).width;
      const padX = 7;
      const iconW = 9;
      const tagW = Math.ceil(textW + padX * 2 + iconW);
      const tagH = 17;
      const barOffset = hasStatusBar ? (d.shield > 0 ? 25 : 20) : 13;
      const tagX = clamp(d.x - tagW * 0.5, this.camX + 6, this.camX + this.viewWorldWidth - tagW - 6);
      const tagY = clamp(d.y - d.radius - barOffset - tagH, this.camY + 4, this.camY + this.viewWorldHeight - tagH - 6);
      const pointerX = clamp(d.x, tagX + 6, tagX + tagW - 6);

      ctx.fillStyle = 'rgba(15, 20, 28, 0.9)';
      ctx.strokeStyle = team.color;
      ctx.lineWidth = 1.4;
      roundedRectPath(ctx, tagX, tagY, tagW, tagH, 5);
      ctx.fill();
      ctx.stroke();

      // Small pointer notch beneath calltag
      ctx.fillStyle = team.color;
      ctx.beginPath();
      ctx.moveTo(pointerX - 3.5, tagY + tagH);
      ctx.lineTo(pointerX + 3.5, tagY + tagH);
      ctx.lineTo(pointerX, tagY + tagH + 4);
      ctx.closePath();
      ctx.fill();

      // Player diamond marker distinguishing human players from bots
      const iconCx = tagX + padX + 3;
      const iconCy = tagY + tagH * 0.5;
      ctx.fillStyle = team.color;
      ctx.beginPath();
      ctx.moveTo(iconCx, iconCy - 3.5);
      ctx.lineTo(iconCx + 3.5, iconCy);
      ctx.lineTo(iconCx, iconCy + 3.5);
      ctx.lineTo(iconCx - 3.5, iconCy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tagX + padX + iconW, tagY + tagH * 0.5 + 0.5);
      ctx.restore();
    }

    if ((d.isPlayer || isSpectated) && d.reloadTimer > 0) {
      const progress = 1 - d.reloadTimer / d.reloadDuration;
      ctx.save();
      ctx.strokeStyle = '#14171C';
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 16, -Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();

      ctx.strokeStyle = team.color;
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 16, -Math.PI * 0.5, -Math.PI * 0.5 + progress * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (d.spawnShieldTimer && d.spawnShieldTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = 0.72 + Math.sin(this.time * 16) * 0.25;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if ((d.isPlayer || (isSpectated && !showHumanCalltag)) && this.state !== 'TITLE_MENU') {
      ctx.save();
      ctx.font = '700 10px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const label = d.isPlayer ? 'YOU' : d.callsign.toUpperCase();
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText(label, d.x + 1, d.y + d.radius + 10);
      ctx.fillStyle = '#14171C';
      ctx.fillText(label, d.x, d.y + d.radius + 9);
      ctx.restore();
    }
  }

  private renderCtfFlags(ctx: CanvasRenderingContext2D): void {
    for (const f of this.flags) {
      const flagColor =
        f.ownerTeam === null ? '#F59E0B' : this.getTeamConfig(f.ownerTeam).color;
      const bob = Math.sin(this.time * 4 + (f.id === 'mid' ? 1 : 0)) * 2.5;

      // Ground halo at current flag location (or faded outline at home when carried)
      if (f.status !== 'home') {
        ctx.save();
        ctx.strokeStyle = flagColor;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(f.homeX, f.homeY, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(f.x, f.y + (f.status === 'carried' ? -6 : bob));

      if (f.status !== 'carried') {
        ctx.fillStyle = flagColor;
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        ctx.arc(0, 4, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Flagpole
      ctx.strokeStyle = '#181C22';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, -18);
      ctx.stroke();

      // Waving flag pennant
      const wave = Math.sin(this.time * 7) * 2.2;
      ctx.fillStyle = flagColor;
      ctx.beginPath();
      ctx.moveTo(1, -17);
      ctx.lineTo(24, -11 + wave);
      ctx.lineTo(1, -4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Point value tag (+1 or +5)
      ctx.font = '800 10px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#14171C';
      ctx.lineWidth = 3;
      const ptLabel = f.points >= 5 ? '+5' : '+1';
      ctx.strokeText(ptLabel, 0, 22);
      ctx.fillText(ptLabel, 0, 22);
      ctx.restore();
    }
  }

  private renderCtfObjectivePointer(ctx: CanvasRenderingContext2D, player: Drone): void {
    const homeFlag = this.flags.find((f) => f.ownerTeam === player.team);
    const targetFlag = player.carryingFlagId
      ? homeFlag
      : this.flags.find((f) => f.id === 'mid' && f.status !== 'carried') ||
        this.flags.find((f) => f.ownerTeam !== player.team && f.ownerTeam !== null);
    if (!targetFlag) return;
    const tx = player.carryingFlagId && homeFlag ? homeFlag.homeX : targetFlag.x;
    const ty = player.carryingFlagId && homeFlag ? homeFlag.homeY : targetFlag.y;
    const d = dist(player.x, player.y, tx, ty);
    if (d < 130) return;

    const ang = Math.atan2(ty - player.y, tx - player.x);
    const r = player.radius + 26;
    const px = player.x + Math.cos(ang) * r;
    const py = player.y + Math.sin(ang) * r;
    const col = player.carryingFlagId
      ? this.getTeamConfig(player.team).color
      : targetFlag.ownerTeam === null
        ? '#F59E0B'
        : this.getTeamConfig(targetFlag.ownerTeam).color;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = col;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-4, -5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private renderCtfMinimap(ctx: CanvasRenderingContext2D): void {
    const mw = 176;
    const mh = Math.round((this.worldHeight / this.worldWidth) * mw);
    const mx = 14;
    const my = 56;
    const sx = mw / this.worldWidth;
    const sy = mh / this.worldHeight;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 24, 30, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, mx, my, mw, mh, 8);
    ctx.fill();
    ctx.stroke();

    // Static bunkers
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (const b of this.arena.bunkers) {
      ctx.fillRect(mx + b.x * sx, my + b.y * sy, Math.max(2, b.w * sx), Math.max(2, b.h * sy));
    }

    // Current viewport box
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      mx + this.camX * sx,
      my + this.camY * sy,
      Math.min(this.worldWidth, this.viewWorldWidth) * sx,
      Math.min(this.worldHeight, this.viewWorldHeight) * sy
    );

    // Drones
    for (const d of this.drones) {
      if (!d.alive) continue;
      const dx = mx + d.x * sx;
      const dy = my + d.y * sy;
      const col = this.getTeamConfig(d.team).color;
      ctx.fillStyle = d.isPlayer ? '#FFFFFF' : col;
      ctx.beginPath();
      ctx.arc(dx, dy, d.isPlayer ? 3.2 : d.isHuman ? 2.8 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3 Flags
    for (const f of this.flags) {
      const fx = mx + f.x * sx;
      const fy = my + f.y * sy;
      const fCol = f.ownerTeam === null ? '#F59E0B' : this.getTeamConfig(f.ownerTeam).color;
      ctx.fillStyle = fCol;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(fx, fy - 4.5);
      ctx.lineTo(fx + 4.5, fy);
      ctx.lineTo(fx, fy + 4.5);
      ctx.lineTo(fx - 4.5, fy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderPickups(ctx: CanvasRenderingContext2D): void {
    for (const p of this.pickups) {
      const bob = Math.sin(p.bobPhase) * 3;
      const color =
        p.type === 'shield'
          ? '#0EA5E9'
          : p.type === 'scatter'
            ? '#F59E0B'
            : p.type === 'overdrive'
              ? '#EF4444'
              : '#10B981';
      const shortLabel =
        p.type === 'shield'
          ? 'SHIELD'
          : p.type === 'scatter'
            ? '3-SHOT'
            : p.type === 'overdrive'
              ? 'FAST'
              : 'TURBO';

      ctx.save();
      ctx.translate(p.x, p.y + bob);

      // Soft pulsing pad aura
      const pulse = 1 + Math.sin(p.bobPhase * 1.4) * 0.1;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 1.45 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Ground disc
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#181C22';
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius - 2, 0, Math.PI * 2);
      ctx.stroke();

      // Icon inside token
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      if (p.type === 'shield') {
        traceShapePath(ctx, 'shield', 8.5);
        ctx.fill();
      } else if (p.type === 'scatter') {
        ctx.beginPath();
        ctx.arc(-4.5, 3, 2.4, 0, Math.PI * 2);
        ctx.arc(0, -4.5, 2.4, 0, Math.PI * 2);
        ctx.arc(4.5, 3, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'overdrive') {
        traceShapePath(ctx, 'bolt', 9);
        ctx.fill();
      } else {
        traceShapePath(ctx, 'arrow', 8.5);
        ctx.fill();
      }

      // Label tag underneath
      ctx.font = '700 9px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(20,24,30,0.85)';
      ctx.fillText(shortLabel, 0, p.radius + 4);

      ctx.restore();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'shard' || p.kind === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.65, -p.size * 0.3, p.size * 1.3, p.size * 0.6);
      } else if (p.kind === 'pixel') {
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.55, -p.size * 0.55, p.size * 1.1, p.size * 1.1);
      } else if (p.kind === 'bubble') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(p.x - p.size * 0.3, p.y - p.size * 0.3, p.size * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'star' || p.kind === 'spark') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        const r = p.size * 1.15;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const rad = i % 2 === 0 ? r : r * 0.32;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'heart') {
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.color;
        traceShapePath(ctx, 'heart', p.size);
        ctx.fill();
      } else if (p.kind === 'crystal') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        traceShapePath(ctx, 'diamond', p.size * 1.1);
        ctx.fill();
      } else if (p.kind === 'petal') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.9, p.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'chevron') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-p.size * 0.6, -p.size * 0.6);
        ctx.lineTo(p.size * 0.4, 0);
        ctx.lineTo(-p.size * 0.6, p.size * 0.6);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const ft of this.floatingTexts) {
      const alpha = clamp(ft.life / (ft.maxLife * 0.45), 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(16 * ft.scale)}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private spawnTemporaryClickStamp(x: number, y: number): void {
    const player = this.getPlayer();
    const team = player ? this.getTeamConfig(player.team) : this.teamA;
    const stampId = player?.loadout?.stamp || 'stamp-splat-0';
    const numDroplets = 4 + Math.floor(Math.random() * 4);
    const droplets: Array<{ dx: number; dy: number; r: number }> = [];
    const baseRadius = 24 + Math.random() * 8;
    for (let i = 0; i < numDroplets; i++) {
      const ang = Math.random() * Math.PI * 2;
      const d = baseRadius * (1.1 + Math.random() * 0.9);
      droplets.push({
        dx: Math.cos(ang) * d,
        dy: Math.sin(ang) * d,
        r: 2.5 + Math.random() * 3.5,
      });
    }

    this.temporaryClickStamps.push({
      x,
      y,
      color: team.color,
      darkColor: team.dark,
      stampId,
      size: baseRadius,
      rotation: Math.random() * Math.PI * 2,
      birthTime: this.time,
      duration: 10.0,
      droplets,
    });
  }

  private renderTemporaryClickStamps(ctx: CanvasRenderingContext2D): void {
    if (this.temporaryClickStamps.length === 0) return;
    const now = this.time;
    ctx.save();
    for (const stamp of this.temporaryClickStamps) {
      const age = now - stamp.birthTime;
      if (age >= stamp.duration) continue;
      // Stays solid and visible for 8.5 seconds, then smoothly dissolves / fades out over the final 1.5 seconds (until 10.0s)
      const alpha = age < 8.5 ? 0.92 : 0.92 * Math.max(0, 1 - (age - 8.5) / 1.5);
      const stampOpt = getStampOption(stamp.stampId);
      const stampColor =
        stampOpt.useTeamColor || stampOpt.palette.length === 0 ? stamp.color : stampOpt.palette[0];
      const scaledSize = stamp.size * stampOpt.scale;

      ctx.save();
      ctx.translate(stamp.x, stamp.y);
      ctx.rotate(stamp.rotation);
      ctx.globalAlpha = alpha;

      // Draw satellite splatter droplets
      ctx.fillStyle = stampColor;
      for (const drop of stamp.droplets) {
        ctx.beginPath();
        ctx.arc(drop.dx, drop.dy, drop.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw main stamp shape (splat or custom stamp geometry)
      if (stampOpt.shape === 'splat') {
        const lobes = 8;
        ctx.beginPath();
        for (let i = 0; i <= lobes * 2; i++) {
          const a = (i / (lobes * 2)) * Math.PI * 2;
          const rVar = i % 2 === 0 ? 1 + Math.sin(i * 1.5) * 0.35 : 0.65 + Math.cos(i * 1.2) * 0.2;
          const rx = Math.cos(a) * scaledSize * rVar;
          const ry = Math.sin(a) * scaledSize * rVar;
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.closePath();
        ctx.fill();

        // Wet paint glossy sheen reflection
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.ellipse(
          -scaledSize * 0.28,
          -scaledSize * 0.28,
          scaledSize * 0.28,
          scaledSize * 0.15,
          -0.7,
          0,
          Math.PI * 2
        );
        ctx.fill();
      } else {
        traceShapePath(ctx, stampOpt.shape, scaledSize * 1.15);
        ctx.fill('evenodd');

        // Wet paint shine
        ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.beginPath();
        ctx.arc(-scaledSize * 0.25, -scaledSize * 0.25, scaledSize * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
    ctx.restore();
  }

  private drawBlobPath(ctx: CanvasRenderingContext2D, radius: number, time: number): void {
    const lobes = 7;
    ctx.beginPath();
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const wobble = 1 + Math.sin(time * 4.5 + i * 2.1) * 0.14 + Math.cos(time * 3.2 + i * 1.5) * 0.08;
      const r = radius * wobble;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else {
        const prevA = ((i - 0.5) / lobes) * Math.PI * 2;
        const cpx = Math.cos(prevA) * radius * 1.15;
        const cpy = Math.sin(prevA) * radius * 1.15;
        ctx.quadraticCurveTo(cpx, cpy, px, py);
      }
    }
    ctx.closePath();
  }

  private renderPaintBlobCursor(ctx: CanvasRenderingContext2D): void {
    const x = this.mouseScreenX;
    const y = this.mouseScreenY;
    const player = this.getPlayer();
    const team = player ? this.getTeamConfig(player.team) : this.teamA;
    const ret = player ? getReticleOption(player.loadout.reticle) : null;
    const mainColor = ret && (!ret.useTeamColor && ret.color) ? ret.color : team.color;
    const darkColor = team.dark;

    const t = this.time;
    const isClicking = this.mouseDown || this.virtualFire;
    const squash = isClicking ? 1.35 : 1.0;
    const baseR = 12 * squash;

    ctx.save();
    ctx.translate(x, y);

    // 1. Soft dark drop shadow beneath the blotch
    ctx.save();
    ctx.translate(1.5, 2.0);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    this.drawBlobPath(ctx, baseR * 1.1, t);
    ctx.fill();
    ctx.restore();

    // 2. Main paint blotch body
    ctx.fillStyle = mainColor;
    this.drawBlobPath(ctx, baseR, t);
    ctx.fill();

    // 3. Darker ink perimeter
    ctx.strokeStyle = darkColor;
    ctx.lineWidth = 1.6;
    this.drawBlobPath(ctx, baseR, t);
    ctx.stroke();

    // 4. Little orbiting dynamic paint droplets / splatter beads
    const dropletOffsets = [
      { ang: t * 1.8 + 0.5, dist: baseR * 1.55, r: 2.2 },
      { ang: -t * 1.4 + 2.4, dist: baseR * 1.45, r: 1.8 },
      { ang: t * 2.1 + 4.1, dist: baseR * 1.65, r: 2.5 },
    ];
    if (isClicking) {
      dropletOffsets.push(
        { ang: t * 3.2 + 1.1, dist: baseR * 1.9, r: 2.6 },
        { ang: -t * 2.8 + 5.2, dist: baseR * 1.85, r: 2.4 }
      );
    }
    ctx.fillStyle = mainColor;
    for (const d of dropletOffsets) {
      const dx = Math.cos(d.ang) * d.dist;
      const dy = Math.sin(d.ang) * d.dist;
      ctx.beginPath();
      ctx.arc(dx, dy, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Glossy 3D wet paint specular highlight reflection
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(
      -baseR * 0.32,
      -baseR * 0.32,
      baseR * 0.32,
      baseR * 0.16,
      -0.65,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Second smaller specular dot
    ctx.beginPath();
    ctx.arc(-baseR * 0.08, -baseR * 0.48, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // 6. Center precision crosshair pip for crisp targeting
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
    ctx.fill();

    // In-game weapon crosshair & HUD feedback when playing
    if (this.state === 'PLAYING' && player && player.alive) {
      if (ret) {
        ctx.save();
        if (ret.rotate) ctx.rotate(this.time * 1.4);
        const gap = 14 + player.recoil * 0.9;
        const len = 7;
        ctx.strokeStyle = 'rgba(20, 24, 30, 0.85)';
        ctx.lineWidth = 3.6;
        ctx.lineCap = 'round';
        drawReticleGeometry(ctx, ret.style, gap, len);

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        drawReticleGeometry(ctx, ret.style, gap, len);
        ctx.restore();
      }

      if (player.reloadTimer > 0) {
        const progress = 1 - player.reloadTimer / player.reloadDuration;
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 20, -Math.PI * 0.5, -Math.PI * 0.5 + progress * Math.PI * 2);
        ctx.stroke();
      }

      if (player.weaponClass === 'rail') {
        const aoeScreenR = RAIL_AOE_RADIUS * this.viewScale;
        const aoeReady = player.abilityCooldown <= 0;
        const aoeProgress = clamp(1 - player.abilityCooldown / Math.max(0.01, player.abilityMaxCooldown), 0, 1);
        ctx.save();
        if (aoeReady) {
          ctx.fillStyle = `${mainColor}14`;
          ctx.beginPath();
          ctx.arc(0, 0, aoeScreenR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = aoeReady ? `${mainColor}AA` : `${mainColor}44`;
        ctx.lineWidth = aoeReady ? 1.8 : 1.4;
        ctx.setLineDash(aoeReady ? [6, 5] : [4, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, aoeScreenR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
        if (aoeReady) {
          ctx.strokeStyle = mainColor;
          ctx.lineWidth = 2.4;
          for (let i = 0; i < 4; i++) {
            const ang = (i * Math.PI) / 2 + Math.PI / 4;
            ctx.beginPath();
            ctx.arc(0, 0, aoeScreenR, ang - 0.18, ang + 0.18);
            ctx.stroke();
          }
        } else {
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, aoeScreenR, -Math.PI * 0.5, -Math.PI * 0.5 + aoeProgress * Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (this.hitMarkerTimer > 0) {
        const hmAlpha = clamp(this.hitMarkerTimer / this.hitMarkerDuration, 0, 1);
        const inner = this.hitMarkerKill ? 8 : 6.5;
        const outer = this.hitMarkerKill ? 16 : 13;
        const hmCol = this.hitMarkerKill
          ? '#EF4444'
          : this.hitMarkerCrit
          ? '#F59E0B'
          : '#FFFFFF';

        ctx.save();
        ctx.globalAlpha = hmAlpha;
        ctx.lineCap = 'round';
        const drawTicks = () => {
          ctx.beginPath();
          ctx.moveTo(-outer, -outer); ctx.lineTo(-inner, -inner);
          ctx.moveTo(outer, -outer); ctx.lineTo(inner, -inner);
          ctx.moveTo(outer, outer); ctx.lineTo(inner, inner);
          ctx.moveTo(-outer, outer); ctx.lineTo(-inner, inner);
          ctx.stroke();
        };
        ctx.strokeStyle = 'rgba(20, 24, 30, 0.85)';
        ctx.lineWidth = this.hitMarkerKill ? 4.4 : 3.6;
        drawTicks();
        ctx.strokeStyle = hmCol;
        ctx.lineWidth = this.hitMarkerKill ? 2.4 : 1.9;
        drawTicks();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private emitHud(): void {
    const aliveA = this.drones.filter((d) => d.alive && d.team === 0).length;
    const aliveB = this.drones.filter((d) => d.alive && d.team === 1).length;
    const player = this.getPlayer();
    const winner = this.drones.find((d) => d.alive);
    const spectated = this.drones.find((d) => d.id === this.spectateTargetId);

    const playerAccuracy =
      player && player.shotsFired > 0
        ? Math.round((player.shotsHit / player.shotsFired) * 100)
        : 0;

    const totalDur = PHYSICS.SPLIT_DURATION;
    const splitCountdown = Math.min(3, Math.max(1, Math.ceil(this.splitTimer)));

    const snapshot: HudSnapshot = {
      state: this.state,
      round: this.round,
      currentArenaName: this.arena.name,
      totalStarting: this.config.totalPlayers,
      aliveTotal: aliveA + aliveB,
      teamA: this.teamA,
      teamB: this.teamB,
      teamAAlive: aliveA,
      teamBAlive: aliveB,
      playerTeamSide: player ? player.team : 0,
      playerAlive: Boolean(player?.alive),
      playerHp: player ? Math.ceil(player.hp) : 0,
      playerMaxHp: player ? player.maxHp : PHYSICS.PLAYER_MAX_HP,
      playerShield: player ? Math.ceil(player.shield) : 0,
      playerAmmo: player ? player.ammo : 0,
      playerMaxAmmo: player ? player.maxAmmo : PHYSICS.MAX_AMMO,
      playerReloading: Boolean(player && player.reloadTimer > 0),
      playerReloadProgress: player
        ? clamp(1 - player.reloadTimer / player.reloadDuration, 0, 1)
        : 0,
      playerDashReady: Boolean(player && player.dashCooldown <= 0),
      playerDashProgress: player
        ? clamp(1 - player.dashCooldown / PHYSICS.DASH_COOLDOWN, 0, 1)
        : 0,
      playerWeaponClass: player ? player.weaponClass : this.config.weaponClass,
      playerAbilityType: player ? player.abilityType : this.config.abilityType,
      playerAbilityReady: Boolean(player && player.abilityCooldown <= 0),
      playerAbilityCooldown: player ? Math.max(0, player.abilityCooldown) : 0,
      playerAbilityProgress: player
        ? clamp(1 - player.abilityCooldown / Math.max(0.01, player.abilityMaxCooldown), 0, 1)
        : 1,
      playerEmpSlowed: Boolean(player && player.empSlowTimer > 0),
      playerScatterActive: Boolean(player && player.scatterTimer > 0),
      playerOverdriveActive: Boolean(player && player.overdriveTimer > 0),
      playerTurboActive: Boolean(player && player.turboTimer > 0),
      playerTurfState: player ? player.turfState : 'neutral',
      playerElims: player ? player.elims : 0,
      playerAccuracy,
      playerPlacement: player ? player.placement : 1,
      splitsSurvived: this.splitsSurvived,
      matchWinner:
        this.state === 'VICTORY' && winner
          ? {
              callsign: winner.callsign,
              isPlayer: winner.isPlayer,
              color: this.getTeamConfig(winner.team).color,
              elims: winner.elims,
              accuracy:
                winner.shotsFired > 0
                  ? Math.round((winner.shotsHit / winner.shotsFired) * 100)
                  : 0,
            }
          : null,
      splitCountdown,
      splitHeadline:
        aliveA === 1 && aliveB === 1
          ? 'Final Duel'
          : `Split ${this.round - 1} · ${aliveA} vs ${aliveB}`,
      splitSubline:
        aliveA === 1 && aliveB === 1
          ? `One drone stands · Arena: ${this.arena.name}`
          : `Survivors divide · Next Map: ${this.arena.name}`,
      splitTimerRatio: clamp(1 - this.splitTimer / totalDur, 0, 1),
      bracket: [...this.bracket],
      killFeed: [...this.killFeed],
      muted: sound.isMuted(),
      lifetime: { ...this.lifetime },
      roundWinnerSide: this.roundWinnerSide,
      roundWinnerLabel: this.roundWinnerLabel,
      spectatingName: spectated ? spectated.callsign : '',
      canSpectate: aliveA + aliveB > 1,
      unlockedCount: this.unlockedIds.size,
      totalCustomItems: TOTAL_CUSTOM_ITEMS,
      recentUnlocks: [...this.recentUnlocks],
      matchUnlocks: [...this.matchUnlocks],
      coins: this.coins,
      matchCoinsEarned: this.matchCoinsEarned,
      matchRewardBreakdown: this.matchRewardBreakdown,
      recentCoinsEarned: this.recentCoinsEarned,
      totalEx: this.totalEx,
      playerLevel: getLevelInfo(this.totalEx).level,
      recentExEarned: this.recentExEarned,
      recentLeveledUp: this.recentLeveledUp,
      matchExEarned: this.matchExEarned,
      matchRoundExEarned: this.matchRoundExEarned,
      matchLastStandingExBonus: this.matchLastStandingExBonus,
      matchLeveledUp: this.matchLeveledUp,
      isMultiplayer: this.multiplayerActive,
      gameMode: this.activeGameMode,
      teamAScore: this.teamAScore,
      teamBScore: this.teamBScore,
      ctfTargetScore: CTF_TARGET_SCORE,
      flags: this.flags.map((f) => ({ ...f })),
      playerCarryingFlagId: player?.carryingFlagId ?? null,
      ctfWinnerSide: this.ctfWinnerSide,
      practiceLastHit: this.practiceLastHit,
      practiceTotalDamage: this.practiceTotalDamage,
      practiceDps:
        this.activeGameMode === 'practice'
          ? Math.round(this.practiceHits.reduce((sum, h) => sum + h.dmg, 0) / 3)
          : 0,
      practiceSplats: this.practiceSplats,
      practiceDummyHp: this.practiceDummyHp,
      practiceSparring: this.practiceSparring,
      bossHud:
        this.activeGameMode === 'boss'
          ? (() => {
              const buildLeaderHud = (side: TeamSide) => {
                const bosses = this.drones.filter((d) => d.isBoss && d.team === side);
                const primaryLeader = bosses.find((d) => d.alive) || bosses[0];
                const totalHp = bosses.reduce((sum, d) => sum + Math.max(0, d.hp), 0);
                const totalMaxHp = bosses.reduce((sum, d) => sum + d.maxHp, 0) || (this.bossSpec.bossHp * 2);
                const totalShield = bosses.reduce((sum, d) => sum + Math.max(0, d.shield), 0);
                const totalMaxShield = bosses.reduce((sum, d) => sum + d.maxShield, 0) || (this.bossSpec.bossShield * 2);
                const tCfg = this.getTeamConfig(side);
                const minionsAlive = this.drones.filter(
                  (d) => d.alive && d.team === side && d.id.startsWith('boss-minion-')
                ).length;
                return {
                  name: primaryLeader?.callsign || `${side === 0 ? 'Ally' : 'Enemy'} ${this.bossSpec.name}`,
                  hp: Math.ceil(totalHp),
                  maxHp: totalMaxHp,
                  shield: Math.ceil(totalShield),
                  maxShield: totalMaxShield,
                  phase: primaryLeader?.bossPhase || 1,
                  alive: bosses.some((d) => d.alive),
                  color: tCfg.color,
                  minionsAlive,
                };
              };
              return {
                bossId: this.activeBossId,
                name: this.bossSpec.name,
                subtitle: this.bossSpec.subtitle,
                rewardCoins: this.bossSpec.rewardCoins,
                allyBoss: buildLeaderHud(0),
                enemyBoss: buildLeaderHud(1),
              };
            })()
          : null,
    };

    this.onHudUpdate(snapshot);
  }
}

// Exported shared render helpers used by both main arena & Hangar preview canvas
export function renderDroneVisuals(
  ctx: CanvasRenderingContext2D,
  d: Pick<
    Drone,
    | 'loadout'
    | 'rotorPhase'
    | 'recoil'
    | 'ammo'
    | 'maxAmmo'
    | 'reloadTimer'
    | 'hitFlash'
    | 'paintMarks'
    | 'reinkFlash'
  >,
  team: TeamConfig
): void {
  const chassisOpt = getChassisOption(d.loadout.chassis);
  const rotorOpt = getRotorOption(d.loadout.rotor);
  const gunOpt = getGunOption(d.loadout.gun);
  const trimColor = chassisOpt.useTeamTrim || !chassisOpt.trimColor ? team.color : chassisOpt.trimColor;
  const guardColor = rotorOpt.useTeamGuard || !rotorOpt.guardColor ? team.color : rotorOpt.guardColor;
  const tipColor = gunOpt.useTeamTip || !gunOpt.tipColor ? team.color : gunOpt.tipColor;

  // 1. Quad / Hex arms & rotors
  const armAngles =
    chassisOpt.shape === 'tristar'
      ? [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]
      : chassisOpt.shape === 'hex'
        ? [0, Math.PI / 3, (Math.PI * 2) / 3, Math.PI, (Math.PI * 4) / 3, (Math.PI * 5) / 3]
        : [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.75, -Math.PI * 0.25];
  const armLen = chassisOpt.shape === 'hex' ? 16 : 17;

  ctx.strokeStyle = '#262B33';
  ctx.lineWidth = chassisOpt.shape === 'freighter' ? 5.2 : 4;
  ctx.lineCap = 'round';
  for (const a of armAngles) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * armLen, Math.sin(a) * armLen);
    ctx.stroke();
  }

  for (let i = 0; i < armAngles.length; i++) {
    const a = armAngles[i];
    const rx = Math.cos(a) * armLen;
    const ry = Math.sin(a) * armLen;
    const rSize = chassisOpt.shape === 'hex' ? 6.4 : 8.1;

    // Guard ring
    ctx.strokeStyle = guardColor;
    ctx.lineWidth = rotorOpt.style === 'doubleRing' ? 2.8 : 2.1;
    if (rotorOpt.style === 'hexCage') {
      ctx.save();
      ctx.translate(rx, ry);
      traceShapePath(ctx, 'hex', rSize);
      ctx.stroke();
      ctx.restore();
    } else if (rotorOpt.style === 'dashedArc') {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(rx, ry, rSize, d.rotorPhase * 0.2, d.rotorPhase * 0.2 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(rx, ry, rSize, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotor blur disc
    ctx.fillStyle =
      rotorOpt.style === 'pulseDisc'
        ? `${guardColor}45`
        : 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.arc(rx, ry, rSize * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Spinning blade pattern
    const spin = d.rotorPhase + i * 1.1;
    ctx.strokeStyle = rotorOpt.bladeColor;
    ctx.lineWidth = 1.8;
    const bladeCount =
      rotorOpt.style === 'tri' || rotorOpt.style === 'cloverSpin'
        ? 3
        : rotorOpt.style === 'quad' || rotorOpt.style === 'shurikenBlade' || rotorOpt.style === 'crossWire'
          ? 4
          : rotorOpt.style === 'turbine'
            ? 6
            : 2;

    if (rotorOpt.style === 'haloRing' || rotorOpt.style === 'doubleRing') {
      ctx.beginPath();
      ctx.arc(rx, ry, rSize * 0.56, spin, spin + Math.PI * 1.35);
      ctx.stroke();
    } else if (rotorOpt.style === 'starSpin') {
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(spin);
      ctx.fillStyle = rotorOpt.bladeColor;
      traceShapePath(ctx, 'star', rSize * 0.72);
      ctx.fill();
      ctx.restore();
    } else {
      for (let b = 0; b < bladeCount; b++) {
        const ba = spin + (b / bladeCount) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + Math.cos(ba) * rSize * 0.8, ry + Math.sin(ba) * rSize * 0.8);
        ctx.stroke();
      }
    }

    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.arc(rx, ry, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Front-mounted custom paint gun barrel
  const recoil = d.recoil;
  ctx.fillStyle = gunOpt.bodyColor;
  if (gunOpt.style === 'twin') {
    roundedRectPath(ctx, 7 - recoil, -6.2, 20, 4.4, 2);
    ctx.fill();
    roundedRectPath(ctx, 7 - recoil, 1.8, 20, 4.4, 2);
    ctx.fill();
    ctx.fillStyle = tipColor;
    ctx.fillRect(22 - recoil, -5.8, 6, 3.6);
    ctx.fillRect(22 - recoil, 2.2, 6, 3.6);
  } else if (gunOpt.style === 'rail') {
    roundedRectPath(ctx, 6 - recoil, -5.5, 24, 3, 1.5);
    ctx.fill();
    roundedRectPath(ctx, 6 - recoil, 2.5, 24, 3, 1.5);
    ctx.fill();
    ctx.fillStyle = tipColor;
    ctx.fillRect(10 - recoil, -1.6, 18, 3.2);
  } else if (gunOpt.style === 'sniper' || gunOpt.style === 'needle') {
    roundedRectPath(ctx, 7 - recoil, -3.2, 27, 6.4, 2.5);
    ctx.fill();
    ctx.fillStyle = tipColor;
    roundedRectPath(ctx, 27 - recoil, -2.5, 8, 5, 2);
    ctx.fill();
  } else if (gunOpt.style === 'trumpet' || gunOpt.style === 'cannon') {
    roundedRectPath(ctx, 7 - recoil, -5.2, 18, 10.4, 3);
    ctx.fill();
    ctx.fillStyle = tipColor;
    ctx.beginPath();
    ctx.moveTo(21 - recoil, -5.2);
    ctx.lineTo(29 - recoil, -7.8);
    ctx.lineTo(29 - recoil, 7.8);
    ctx.lineTo(21 - recoil, 5.2);
    ctx.closePath();
    ctx.fill();
  } else if (gunOpt.style === 'triNozzle' || gunOpt.style === 'gatling') {
    roundedRectPath(ctx, 7 - recoil, -5.5, 19, 11, 3);
    ctx.fill();
    ctx.fillStyle = tipColor;
    ctx.fillRect(22 - recoil, -4.8, 6, 2.4);
    ctx.fillRect(22 - recoil, -1.2, 7, 2.4);
    ctx.fillRect(22 - recoil, 2.4, 6, 2.4);
  } else {
    roundedRectPath(ctx, 7 - recoil, -4.4, 21, 8.8, 3);
    ctx.fill();
    ctx.fillStyle = tipColor;
    roundedRectPath(ctx, 21 - recoil, -3.6, 8, 7.2, 2.4);
    ctx.fill();
  }

  // 3. Rear pressurized paint hopper
  const ammoRatio = clamp(d.ammo / d.maxAmmo, 0, 1);
  ctx.fillStyle = '#1F242C';
  roundedRectPath(ctx, -18, -7, 13, 14, 5);
  ctx.fill();

  ctx.save();
  roundedRectPath(ctx, -16.5, -5.5, 10, 11, 4);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(-16.5, -5.5, 10, 11);
  ctx.fillStyle = d.reloadTimer > 0 ? '#E5E7EB' : team.color;
  ctx.fillRect(-16.5, -5.5, 10 * ammoRatio, 11);
  ctx.restore();

  // 4. Custom Chassis Hull Silhouette
  ctx.fillStyle = d.hitFlash > 0.2 ? '#FFFFFF' : chassisOpt.shellColor;
  ctx.strokeStyle = '#1C2026';
  ctx.lineWidth = 2.1;

  ctx.beginPath();
  if (chassisOpt.shape === 'delta' || chassisOpt.shape === 'stealth' || chassisOpt.shape === 'dart') {
    ctx.moveTo(15, 0);
    ctx.lineTo(-9, -12.5);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-9, 12.5);
    ctx.closePath();
  } else if (chassisOpt.shape === 'batwing' || chassisOpt.shape === 'interceptor') {
    ctx.moveTo(14, 0);
    ctx.lineTo(2, -13.5);
    ctx.lineTo(-12, -9);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 9);
    ctx.lineTo(2, 13.5);
    ctx.closePath();
  } else if (chassisOpt.shape === 'freighter' || chassisOpt.shape === 'twin') {
    roundedRectPath(ctx, -11.5, -11.5, 23, 23, 5);
  } else if (chassisOpt.shape === 'hex') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * 12.5;
      const py = Math.sin(a) * 12.5;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (chassisOpt.shape === 'saw') {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? 13 : 9.8;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    ctx.arc(0, 0, 11.8, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Accumulated paint hits on hull
  if (d.paintMarks.length > 0 && d.hitFlash <= 0.2) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.clip();
    for (const m of d.paintMarks) {
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.dx * 0.55, m.dy * 0.55, m.r * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Trim ring & center emblem
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = chassisOpt.glowCore ? '#FFFFFF' : trimColor;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();

  if (d.reinkFlash > 0.05) {
    ctx.fillStyle = team.color;
    ctx.globalAlpha = d.reinkFlash * 0.65;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawReticleGeometry(
  ctx: CanvasRenderingContext2D,
  style: ReticleOption['style'],
  gap: number,
  len: number
): void {
  ctx.beginPath();
  switch (style) {
    case 'diamond': {
      const d = gap + len;
      ctx.moveTo(0, -d);
      ctx.lineTo(d, 0);
      ctx.lineTo(0, d);
      ctx.lineTo(-d, 0);
      ctx.closePath();
      break;
    }
    case 'brackets': {
      const o = gap + len;
      const b = 4;
      ctx.moveTo(-o, -o + b); ctx.lineTo(-o, -o); ctx.lineTo(-o + b, -o);
      ctx.moveTo(o - b, -o); ctx.lineTo(o, -o); ctx.lineTo(o, -o + b);
      ctx.moveTo(o, o - b); ctx.lineTo(o, o); ctx.lineTo(o - b, o);
      ctx.moveTo(-o + b, o); ctx.lineTo(-o, o); ctx.lineTo(-o, o - b);
      break;
    }
    case 'pulse':
    case 'doubleHalo': {
      ctx.arc(0, 0, gap + len * 0.75, 0, Math.PI * 2);
      if (style === 'doubleHalo') {
        ctx.moveTo(gap + len * 1.25, 0);
        ctx.arc(0, 0, gap + len * 1.25, 0, Math.PI * 2);
      }
      break;
    }
    case 'xMark': {
      const o = gap + len * 0.6;
      ctx.moveTo(-o, -o); ctx.lineTo(-gap * 0.7, -gap * 0.7);
      ctx.moveTo(o, -o); ctx.lineTo(gap * 0.7, -gap * 0.7);
      ctx.moveTo(o, o); ctx.lineTo(gap * 0.7, gap * 0.7);
      ctx.moveTo(-o, o); ctx.lineTo(-gap * 0.7, gap * 0.7);
      break;
    }
    case 'hex': {
      const r = gap + len * 0.85;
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
    case 'prism':
    case 'trilock': {
      const r = gap + len * 0.9;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 - Math.PI * 0.5;
        ctx.moveTo(Math.cos(a) * gap, Math.sin(a) * gap);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      break;
    }
    default: {
      ctx.moveTo(-gap - len, 0); ctx.lineTo(-gap, 0);
      ctx.moveTo(gap, 0); ctx.lineTo(gap + len, 0);
      ctx.moveTo(0, -gap - len); ctx.lineTo(0, -gap);
      ctx.moveTo(0, gap); ctx.lineTo(0, gap + len);
      break;
    }
  }
  ctx.stroke();
}

export { DEFAULT_LOADOUT };
