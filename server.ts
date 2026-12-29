import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  ABILITY_SPECS,
  AEGIS_BURST_DAMAGE,
  AEGIS_COOLDOWN,
  AEGIS_HEAL_AMOUNT,
  AEGIS_RADIUS,
  AEGIS_SHIELD_GAIN,
  ARENA_MARGIN,
  ARENA_PRESETS,
  CALLSIGNS,
  CTF_TARGET_SCORE,
  EMP_COOLDOWN,
  EMP_DURATION,
  EMP_SLOW_MULT,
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
} from './src/game/constants.ts';
import type {
  AbilityType,
  ArenaId,
  ArenaPickup,
  ArenaPreset,
  Bunker,
  CtfFlag,
  CustomLoadout,
  Drone,
  GameMode,
  GameState,
  GearLevels,
  KillFeedItem,
  PaintBomb,
  PickupType,
  Projectile,
  SkillLevel,
  SplitRecord,
  TeamConfig,
  TeamSide,
  WeaponClass,
} from './src/game/types.ts';
import {
  DEFAULT_GEAR_LEVELS,
  getEffectiveGearLevels,
  getGearArmorMaxHp,
  getGearControlMult,
  getGearDamageMult,
  getGearDamageTakenMult,
  getGearSpeedMult,
  sanitizeGearLevels,
} from './src/game/gear.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_SERVER_LOADOUT: CustomLoadout = {
  chassis: 'chassis-orb-0',
  rotor: 'rotor-dual-0',
  gun: 'gun-blaster-0',
  trail: 'trail-ink-0',
  projectile: 'proj-orb-0',
  stamp: 'stamp-splat-0',
  reticle: 'reticle-cross-0',
  splatBurst: 'burst-droplets-0',
};

export interface PlayerInputState {
  moveX: number;
  moveY: number;
  aimAngle: number;
  targetX?: number;
  targetY?: number;
  firing: boolean;
  dash: boolean;
  reload: boolean;
  ability: boolean;
}

export interface RoomPlayer {
  id: string;
  name: string;
  ready: boolean;
  isHost: boolean;
  weaponClass: WeaponClass;
  abilityType: AbilityType;
  loadout: CustomLoadout;
  gear: GearLevels;
  badgeId: string;
  rankTier: string;
  ws: WebSocket;
  input: PlayerInputState;
  splitsSurvived: number;
}

export interface PublicRoomPlayer {
  id: string;
  name: string;
  ready: boolean;
  isHost: boolean;
  weaponClass: WeaponClass;
  abilityType: AbilityType;
  badgeId: string;
  rankTier: string;
}

export interface RoomConfig {
  gameMode: GameMode;
  totalPlayers: 16 | 32 | 64;
  arenaId: ArenaId;
  skill: SkillLevel;
}

interface ActiveMatch {
  state: GameState;
  gameMode: GameMode;
  worldWidth: number;
  worldHeight: number;
  turfCols: number;
  turfRows: number;
  round: number;
  arena: ArenaPreset;
  playedArenaIds: Set<string>;
  matchTime: number;
  paletteCursor: number;
  teamA: TeamConfig;
  teamB: TeamConfig;
  teamAScore: number;
  teamBScore: number;
  flags: CtfFlag[];
  ctfWinnerSide: TeamSide | null;
  drones: Drone[];
  projectiles: Projectile[];
  paintBombs: PaintBomb[];
  pickups: ArenaPickup[];
  turfGrid: Int8Array;
  pickupSpawnTimer: number;
  nextPickupId: number;
  nextProjectileId: number;
  nextBombId: number;
  nextKillFeedId: number;
  killFeed: KillFeedItem[];
  bracket: SplitRecord[];
  roundEndTimer: number;
  roundWinnerSide: TeamSide | null;
  roundWinnerLabel: string;
  splitTimer: number;
  totalStarting: number;
  snapTimer: number;
  lobbyReturnTimer: number;
}

interface Room {
  code: string;
  hostId: string;
  status: 'lobby' | 'playing';
  config: RoomConfig;
  players: RoomPlayer[];
  match: ActiveMatch | null;
}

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

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(existing: Map<string, Room>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

function sanitizeWeapon(w: unknown): WeaponClass {
  return w === 'scatter' || w === 'rail' || w === 'twinhose' ? w : 'blaster';
}

function sanitizeAbility(a: unknown): AbilityType {
  return a === 'emp_pulse' || a === 'aegis_surge' ? a : 'paint_bomb';
}

function sanitizeLoadout(raw: unknown): CustomLoadout {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SERVER_LOADOUT };
  const obj = raw as Record<string, unknown>;
  return {
    chassis: typeof obj.chassis === 'string' ? obj.chassis : DEFAULT_SERVER_LOADOUT.chassis,
    rotor: typeof obj.rotor === 'string' ? obj.rotor : DEFAULT_SERVER_LOADOUT.rotor,
    gun: typeof obj.gun === 'string' ? obj.gun : DEFAULT_SERVER_LOADOUT.gun,
    trail: typeof obj.trail === 'string' ? obj.trail : DEFAULT_SERVER_LOADOUT.trail,
    projectile:
      typeof obj.projectile === 'string' ? obj.projectile : DEFAULT_SERVER_LOADOUT.projectile,
    stamp: typeof obj.stamp === 'string' ? obj.stamp : DEFAULT_SERVER_LOADOUT.stamp,
    reticle: typeof obj.reticle === 'string' ? obj.reticle : DEFAULT_SERVER_LOADOUT.reticle,
    splatBurst:
      typeof obj.splatBurst === 'string' ? obj.splatBurst : DEFAULT_SERVER_LOADOUT.splatBurst,
  };
}

class SplitshotRoomServer {
  private rooms = new Map<string, Room>();
  private socketRoom = new Map<WebSocket, { roomCode: string; playerId: string }>();

  constructor() {
    setInterval(() => this.tickAll(1 / 30), 1000 / 30);
  }

  handleConnection(ws: WebSocket): void {
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        this.handleMessage(ws, msg);
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      this.leaveCurrentRoom(ws);
    });
  }

  private send(ws: WebSocket, type: string, payload: Record<string, unknown>): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, ...payload }));
    }
  }

  private broadcastRoom(room: Room, type: string, payload: Record<string, unknown>): void {
    const encoded = JSON.stringify({ type, ...payload });
    for (const p of room.players) {
      if (p.ws.readyState === WebSocket.OPEN) {
        p.ws.send(encoded);
      }
    }
  }

  private emitRoomState(room: Room): void {
    const players: PublicRoomPlayer[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      ready: p.ready,
      isHost: p.isHost,
      weaponClass: p.weaponClass,
      abilityType: p.abilityType,
      badgeId: p.badgeId,
      rankTier: p.rankTier,
    }));
    this.broadcastRoom(room, 'room:state', {
      room: {
        code: room.code,
        hostId: room.hostId,
        status: room.status,
        config: room.config,
        players,
      },
    });
  }

  private handleMessage(ws: WebSocket, msg: Record<string, unknown>): void {
    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'room:create') {
      this.leaveCurrentRoom(ws);
      const code = generateRoomCode(this.rooms);
      const playerId = `p-${Math.random().toString(36).slice(2, 8)}`;
      const name =
        typeof msg.name === 'string' && msg.name.trim()
          ? msg.name.trim().slice(0, 18)
          : 'Pilot';
      const player: RoomPlayer = {
        id: playerId,
        name,
        ready: true,
        isHost: true,
        weaponClass: sanitizeWeapon(msg.weaponClass),
        abilityType: sanitizeAbility(msg.abilityType),
        loadout: sanitizeLoadout(msg.loadout),
        gear: sanitizeGearLevels(msg.gear),
        badgeId: typeof msg.badgeId === 'string' ? msg.badgeId : 'rookie_wings',
        rankTier: typeof msg.rankTier === 'string' ? msg.rankTier : 'Rookie',
        ws,
        input: { moveX: 0, moveY: 0, aimAngle: -Math.PI * 0.5, firing: false, dash: false, reload: false, ability: false },
        splitsSurvived: 0,
      };
      const rawCfg = (msg.config as Record<string, unknown> | undefined) || {};
      const gameMode: GameMode = rawCfg.gameMode === 'ctf' ? 'ctf' : 'splits';
      const totalPlayers =
        rawCfg.totalPlayers === 16 || rawCfg.totalPlayers === 32 || rawCfg.totalPlayers === 64 ? rawCfg.totalPlayers : 16;
      const arenaId =
        typeof rawCfg.arenaId === 'string' && ARENA_PRESETS.some((a) => a.id === rawCfg.arenaId)
          ? (rawCfg.arenaId as ArenaId)
          : 'courtyard';
      const skill: SkillLevel = rawCfg.skill === 'pro' ? 'pro' : 'standard';

      const room: Room = {
        code,
        hostId: playerId,
        status: 'lobby',
        config: { gameMode, totalPlayers, arenaId, skill },
        players: [player],
        match: null,
      };
      this.rooms.set(code, room);
      this.socketRoom.set(ws, { roomCode: code, playerId });
      this.send(ws, 'room:joined', { playerId, code });
      this.emitRoomState(room);
      return;
    }

    if (type === 'room:join') {
      const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
      const room = this.rooms.get(code);
      if (!room) {
        this.send(ws, 'room:error', { message: `Room ${code || 'code'} not found.` });
        return;
      }
      if (room.status === 'playing') {
        this.send(ws, 'room:error', { message: 'Match already in progress. Wait for the next round!' });
        return;
      }
      if (room.players.length >= room.config.totalPlayers) {
        this.send(ws, 'room:error', { message: 'Room is full.' });
        return;
      }
      this.leaveCurrentRoom(ws);
      const playerId = `p-${Math.random().toString(36).slice(2, 8)}`;
      const name =
        typeof msg.name === 'string' && msg.name.trim()
          ? msg.name.trim().slice(0, 18)
          : `Pilot ${room.players.length + 1}`;
      const player: RoomPlayer = {
        id: playerId,
        name,
        ready: false,
        isHost: false,
        weaponClass: sanitizeWeapon(msg.weaponClass),
        abilityType: sanitizeAbility(msg.abilityType),
        loadout: sanitizeLoadout(msg.loadout),
        gear: sanitizeGearLevels(msg.gear),
        badgeId: typeof msg.badgeId === 'string' ? msg.badgeId : 'rookie_wing',
        rankTier: typeof msg.rankTier === 'string' ? msg.rankTier : 'Rookie',
        ws,
        input: { moveX: 0, moveY: 0, aimAngle: -Math.PI * 0.5, firing: false, dash: false, reload: false, ability: false },
        splitsSurvived: 0,
      };
      room.players.push(player);
      this.socketRoom.set(ws, { roomCode: code, playerId });
      this.send(ws, 'room:joined', { playerId, code });
      this.emitRoomState(room);
      return;
    }

    const membership = this.socketRoom.get(ws);
    if (!membership) return;
    const room = this.rooms.get(membership.roomCode);
    if (!room) return;
    const sender = room.players.find((p) => p.id === membership.playerId);
    if (!sender) return;

    if (type === 'room:leave') {
      this.leaveCurrentRoom(ws);
      return;
    }

    if (type === 'room:ready') {
      sender.ready = Boolean(msg.ready);
      this.emitRoomState(room);
      return;
    }

    if (type === 'room:loadout') {
      sender.weaponClass = sanitizeWeapon(msg.weaponClass);
      sender.abilityType = sanitizeAbility(msg.abilityType);
      if (msg.loadout) sender.loadout = sanitizeLoadout(msg.loadout);
      if (msg.gear) sender.gear = sanitizeGearLevels(msg.gear);
      if (typeof msg.badgeId === 'string') sender.badgeId = msg.badgeId;
      if (typeof msg.rankTier === 'string') sender.rankTier = msg.rankTier;
      this.emitRoomState(room);
      return;
    }

    if (type === 'room:config' && sender.isHost && room.status === 'lobby') {
      const cfg = (msg.config as Record<string, unknown> | undefined) || {};
      if (cfg.gameMode === 'splits' || cfg.gameMode === 'ctf') {
        room.config.gameMode = cfg.gameMode;
      }
      if (cfg.totalPlayers === 16 || cfg.totalPlayers === 32 || cfg.totalPlayers === 64) {
        room.config.totalPlayers = cfg.totalPlayers as 16 | 32 | 64;
      }
      if (typeof cfg.arenaId === 'string' && ARENA_PRESETS.some((a) => a.id === cfg.arenaId)) {
        room.config.arenaId = cfg.arenaId as ArenaId;
      }
      if (cfg.skill === 'standard' || cfg.skill === 'pro') {
        room.config.skill = cfg.skill;
      }
      this.emitRoomState(room);
      return;
    }

    if (type === 'room:start' && sender.isHost && room.status === 'lobby') {
      this.startRoomMatch(room);
      return;
    }

    if (type === 'room:reset' && sender.isHost && room.status === 'playing') {
      room.status = 'lobby';
      room.match = null;
      this.broadcastRoom(room, 'match:ended', {});
      this.emitRoomState(room);
      return;
    }

    if (type === 'game:input' && room.status === 'playing') {
      sender.input = {
        moveX: clamp(Number(msg.moveX) || 0, -1, 1),
        moveY: clamp(Number(msg.moveY) || 0, -1, 1),
        aimAngle: Number(msg.aimAngle) || 0,
        targetX: typeof msg.targetX === 'number' ? Number(msg.targetX) : undefined,
        targetY: typeof msg.targetY === 'number' ? Number(msg.targetY) : undefined,
        firing: Boolean(msg.firing),
        dash: sender.input.dash || Boolean(msg.dash),
        reload: sender.input.reload || Boolean(msg.reload),
        ability: sender.input.ability || Boolean(msg.ability),
      };
    }
  }

  private leaveCurrentRoom(ws: WebSocket): void {
    const info = this.socketRoom.get(ws);
    if (!info) return;
    this.socketRoom.delete(ws);

    const room = this.rooms.get(info.roomCode);
    if (!room) return;
    room.players = room.players.filter((p) => p.id !== info.playerId);

    if (room.players.length === 0) {
      this.rooms.delete(room.code);
      return;
    }

    if (room.hostId === info.playerId) {
      room.players[0].isHost = true;
      room.players[0].ready = true;
      room.hostId = room.players[0].id;
    }

    this.emitRoomState(room);
  }

  private computeTeamSpawns(
    arena: ArenaPreset,
    side: TeamSide,
    count: number,
    gameMode: GameMode,
    worldWidth: number,
    worldHeight: number
  ): { x: number; y: number }[] {
    const spawns: { x: number; y: number }[] = [];
    const baseRows = count > 8 ? 2 : 1;
    const colsPerRow = Math.ceil(count / baseRows);
    const minX = ARENA_MARGIN + (gameMode === 'ctf' ? 220 : 88);
    const maxX = worldWidth - ARENA_MARGIN - (gameMode === 'ctf' ? 220 : 88);
    const baseDepth = gameMode === 'ctf' ? 96 : 84;
    const rowStep = gameMode === 'ctf' ? 68 : 56;

    let idx = 0;
    for (let r = 0; r < baseRows; r++) {
      const rowY = side === 0 ? worldHeight - baseDepth - r * rowStep : baseDepth + r * rowStep;
      const inThisRow = Math.min(colsPerRow, count - idx);
      for (let c = 0; c < inThisRow; c++) {
        const t = inThisRow === 1 ? 0.5 : c / (inThisRow - 1);
        let sx = lerp(minX, maxX, t);
        let sy = rowY;
        for (const b of arena.bunkers) {
          const res = resolveCircleRect(sx, sy, PHYSICS.DRONE_RADIUS + 14, b.x, b.y, b.w, b.h);
          if (res.hit) {
            sx = clamp(res.x, ARENA_MARGIN + 30, worldWidth - ARENA_MARGIN - 30);
            sy = clamp(res.y, ARENA_MARGIN + 30, worldHeight - ARENA_MARGIN - 30);
          }
        }
        spawns.push({ x: sx, y: sy });
        idx++;
      }
    }
    return spawns;
  }

  private computeBaseTeleportPoint(
    arena: ArenaPreset,
    side: TeamSide,
    worldWidth: number,
    worldHeight: number
  ): { x: number; y: number } {
    const cx = worldWidth * 0.5;
    let sx = cx + (Math.random() - 0.5) * 420;
    let sy = side === 0 ? worldHeight - 102 : 102;
    for (const b of arena.bunkers) {
      const res = resolveCircleRect(sx, sy, PHYSICS.DRONE_RADIUS + 14, b.x, b.y, b.w, b.h);
      if (res.hit) {
        sx = clamp(res.x, ARENA_MARGIN + 40, worldWidth - ARENA_MARGIN - 40);
        sy = clamp(res.y, ARENA_MARGIN + 40, worldHeight - ARENA_MARGIN - 40);
      }
    }
    return { x: sx, y: sy };
  }

  private createInitialFlags(worldWidth: number, worldHeight: number): CtfFlag[] {
    const cx = worldWidth * 0.5;
    const cy = worldHeight * 0.5;
    return [
      {
        id: 'teamA',
        ownerTeam: 0,
        points: 5,
        homeX: cx,
        homeY: worldHeight - 180,
        x: cx,
        y: worldHeight - 180,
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

  private createDrone(
    id: string,
    callsign: string,
    isHuman: boolean,
    team: TeamSide,
    weaponClass: WeaponClass,
    abilityType: AbilityType,
    x: number,
    y: number,
    teamColor: string,
    loadout: CustomLoadout,
    pro: boolean,
    gear?: GearLevels
  ): Drone {
    const angle = team === 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    const weapon = WEAPON_SPECS[weaponClass];
    const ability = ABILITY_SPECS[abilityType];
    const droneGear: GearLevels = gear ? sanitizeGearLevels(gear) : { ...DEFAULT_GEAR_LEVELS };
    const droneMaxHp = getGearArmorMaxHp(getEffectiveGearLevels(droneGear).armor);
    return {
      id,
      callsign,
      isPlayer: isHuman,
      isHuman,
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
      aiReactionLag: pro ? 0.09 : 0.16,
      aiAccuracy: pro ? 0.88 : 0.72,
      aiBurstTimer: 0.55,
      aiResting: false,
      aiPrevX: x,
      aiPrevY: y,
      aiStuckTimer: 0,
    };
  }

  private startRoomMatch(room: Room): void {
    const baseArena =
      ARENA_PRESETS.find((a) => a.id === room.config.arenaId) || ARENA_PRESETS[0];
    const gameMode: GameMode = room.config.gameMode === 'ctf' ? 'ctf' : 'splits';
    const arena = scaleArenaForMode(baseArena, gameMode);
    const { width: worldWidth, height: worldHeight } = getWorldDimensions(gameMode);
    const turfCols = Math.ceil(worldWidth / TURF_CELL);
    const turfRows = Math.ceil(worldHeight / TURF_CELL);
    const teamA = TEAM_PALETTE[0];
    const teamB = TEAM_PALETTE[1];
    const total = Math.max(room.config.totalPlayers, room.players.length % 2 === 0 ? room.players.length : room.players.length + 1);
    const half = total / 2;
    const pro = room.config.skill === 'pro';

    const spawnsA = this.computeTeamSpawns(arena, 0, half, gameMode, worldWidth, worldHeight);
    const spawnsB = this.computeTeamSpawns(arena, 1, half, gameMode, worldWidth, worldHeight);
    const botNames = [...CALLSIGNS].sort(() => Math.random() - 0.5);
    let nameIdx = 0;
    const botWeapons: WeaponClass[] = ['blaster', 'scatter', 'rail', 'twinhose'];
    const botAbilities: AbilityType[] = ['paint_bomb', 'emp_pulse', 'aegis_surge'];

    const teamAHumans: RoomPlayer[] = [];
    const teamBHumans: RoomPlayer[] = [];
    room.players.forEach((p, i) => {
      p.splitsSurvived = 0;
      p.input = { moveX: 0, moveY: 0, aimAngle: i % 2 === 0 ? -Math.PI * 0.5 : Math.PI * 0.5, firing: false, dash: false, reload: false, ability: false };
      if (i % 2 === 0 && teamAHumans.length < half) teamAHumans.push(p);
      else teamBHumans.push(p);
    });

    const drones: Drone[] = [];
    for (let i = 0; i < half; i++) {
      const human = teamAHumans[i];
      const pos = spawnsA[i];
      if (human) {
        drones.push(
          this.createDrone(
            human.id,
            human.name,
            true,
            0,
            human.weaponClass,
            human.abilityType,
            pos.x,
            pos.y,
            teamA.color,
            human.loadout,
            pro,
            human.gear
          )
        );
      } else {
        drones.push(
          this.createDrone(
            `bot-a-${i}`,
            botNames[nameIdx++ % botNames.length],
            false,
            0,
            botWeapons[i % botWeapons.length],
            botAbilities[i % botAbilities.length],
            pos.x,
            pos.y,
            teamA.color,
            { ...DEFAULT_SERVER_LOADOUT },
            pro
          )
        );
      }
    }

    for (let i = 0; i < half; i++) {
      const human = teamBHumans[i];
      const pos = spawnsB[i];
      if (human) {
        drones.push(
          this.createDrone(
            human.id,
            human.name,
            true,
            1,
            human.weaponClass,
            human.abilityType,
            pos.x,
            pos.y,
            teamB.color,
            human.loadout,
            pro,
            human.gear
          )
        );
      } else {
        drones.push(
          this.createDrone(
            `bot-b-${i}`,
            botNames[nameIdx++ % botNames.length],
            false,
            1,
            botWeapons[i % botWeapons.length],
            botAbilities[i % botAbilities.length],
            pos.x,
            pos.y,
            teamB.color,
            { ...DEFAULT_SERVER_LOADOUT },
            pro
          )
        );
      }
    }

    const match: ActiveMatch = {
      state: 'PLAYING',
      gameMode,
      worldWidth,
      worldHeight,
      turfCols,
      turfRows,
      round: 1,
      arena,
      playedArenaIds: new Set([arena.id]),
      matchTime: 0,
      paletteCursor: 2,
      teamA,
      teamB,
      teamAScore: 0,
      teamBScore: 0,
      flags: gameMode === 'ctf' ? this.createInitialFlags(worldWidth, worldHeight) : [],
      ctfWinnerSide: null,
      drones,
      projectiles: [],
      paintBombs: [],
      pickups: [],
      turfGrid: new Int8Array(turfCols * turfRows).fill(-1),
      pickupSpawnTimer: 6.5,
      nextPickupId: 1,
      nextProjectileId: 1,
      nextBombId: 1,
      nextKillFeedId: 1,
      killFeed: [],
      bracket: [
        {
          round: 1,
          arenaName: arena.name,
          teamAName: teamA.name,
          teamAColor: teamA.color,
          teamACount: half,
          teamBName: teamB.name,
          teamBColor: teamB.color,
          teamBCount: half,
          winnerSide: null,
          winnerName: null,
          winnerColor: null,
          survivorsRemaining: null,
        },
      ],
      roundEndTimer: 0,
      roundWinnerSide: null,
      roundWinnerLabel: '',
      splitTimer: 0,
      totalStarting: total,
      snapTimer: 0,
      lobbyReturnTimer: 0,
    };

    this.spawnSymmetricPickup(match);
    this.spawnSymmetricPickup(match);
    if (gameMode === 'ctf') {
      this.spawnSymmetricPickup(match);
      this.spawnSymmetricPickup(match);
    }

    room.status = 'playing';
    room.match = match;
    this.broadcastRoom(room, 'match:start', { arenaId: arena.id, gameMode });
    this.emitRoomState(room);
    this.broadcastSnapshot(room);
  }

  private getActiveBunkers(m: ActiveMatch): Bunker[] {
    return [...m.arena.bunkers, ...getMovingBunkersAt(m.arena, m.matchTime)];
  }

  private paintTurf(m: ActiveMatch, x: number, y: number, radius: number, team: TeamSide): void {
    const minCol = clamp(Math.floor((x - radius) / TURF_CELL), 0, m.turfCols - 1);
    const maxCol = clamp(Math.floor((x + radius) / TURF_CELL), 0, m.turfCols - 1);
    const minRow = clamp(Math.floor((y - radius) / TURF_CELL), 0, m.turfRows - 1);
    const maxRow = clamp(Math.floor((y + radius) / TURF_CELL), 0, m.turfRows - 1);
    const rSq = radius * radius;
    for (let row = minRow; row <= maxRow; row++) {
      const cy = (row + 0.5) * TURF_CELL;
      for (let col = minCol; col <= maxCol; col++) {
        const cx = (col + 0.5) * TURF_CELL;
        const dx = cx - x;
        const dy = cy - y;
        if (dx * dx + dy * dy <= rSq) {
          m.turfGrid[row * m.turfCols + col] = team;
        }
      }
    }
  }

  private sampleTurf(m: ActiveMatch, x: number, y: number, team: TeamSide) {
    const col = clamp(Math.floor(x / TURF_CELL), 0, m.turfCols - 1);
    const row = clamp(Math.floor(y / TURF_CELL), 0, m.turfRows - 1);
    const cell = m.turfGrid[row * m.turfCols + col];
    if (cell === -1) return 'neutral' as const;
    return cell === team ? ('friendly' as const) : ('enemy' as const);
  }

  private spawnSymmetricPickup(m: ActiveMatch): void {
    const cx = m.worldWidth * 0.5;
    const cy = m.worldHeight * 0.5;
    const candidates =
      m.gameMode === 'ctf'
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
            { x: m.worldWidth - 310, y: cy },
            { x: 540, y: cy },
            { x: m.worldWidth - 540, y: cy },
          ];
    const available = candidates
      .map((spot) => {
        let sx = spot.x;
        let sy = spot.y;
        for (const b of m.arena.bunkers) {
          const res = resolveCircleRect(sx, sy, 26, b.x, b.y, b.w, b.h);
          if (res.hit) {
            sx = clamp(res.x, ARENA_MARGIN + 40, m.worldWidth - ARENA_MARGIN - 40);
            sy = clamp(res.y, ARENA_MARGIN + 40, m.worldHeight - ARENA_MARGIN - 40);
          }
        }
        return { x: sx, y: sy };
      })
      .filter((spot) =>
        m.pickups.every((existing) => dist(spot.x, spot.y, existing.x, existing.y) > 95)
      );
    if (available.length === 0) return;
    const chosen = available[Math.floor(Math.random() * available.length)];
    const types: PickupType[] = ['shield', 'scatter', 'overdrive', 'turbo'];
    m.pickups.push({
      id: m.nextPickupId++,
      type: types[Math.floor(Math.random() * types.length)],
      x: chosen.x,
      y: chosen.y,
      radius: 17,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private tickAll(dt: number): void {
    for (const room of this.rooms.values()) {
      if (room.status !== 'playing' || !room.match) continue;
      this.tickMatch(room, room.match, dt);
    }
  }

  private tickMatch(room: Room, m: ActiveMatch, dt: number): void {
    for (let i = m.killFeed.length - 1; i >= 0; i--) {
      m.killFeed[i].life -= dt;
      if (m.killFeed[i].life <= 0) m.killFeed.splice(i, 1);
    }

    if (m.state === 'VICTORY') {
      m.lobbyReturnTimer -= dt;
      if (m.lobbyReturnTimer <= 0) {
        room.status = 'lobby';
        room.match = null;
        this.broadcastRoom(room, 'match:ended', {});
        this.emitRoomState(room);
        return;
      }
      m.snapTimer += dt;
      if (m.snapTimer >= 0.08) {
        m.snapTimer = 0;
        this.broadcastSnapshot(room);
      }
      return;
    }

    if (m.state === 'ROUND_SPLIT') {
      m.splitTimer = Math.max(0, m.splitTimer - dt);
      const progress = 1 - m.splitTimer / PHYSICS.SPLIT_DURATION;
      const glideT = easeInOutCubic(clamp(progress / 0.62, 0, 1));
      for (const d of m.drones) {
        if (!d.alive) continue;
        d.x = lerp(d.splitStartX, d.splitTargetX, glideT);
        d.y = lerp(d.splitStartY, d.splitTargetY, glideT);
        const targetAngle = d.team === 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        d.angle = lerpAngle(d.angle, targetAngle, Math.min(1, dt * 8));
      }
      if (m.splitTimer <= 0) {
        m.state = 'PLAYING';
      }
      m.snapTimer += dt;
      if (m.snapTimer >= 0.05) {
        m.snapTimer = 0;
        this.broadcastSnapshot(room);
      }
      return;
    }

    m.matchTime += dt;
    const aliveDrones = m.drones.filter((d) => d.alive);
    const activeBunkers = this.getActiveBunkers(m);
    const humanMap = new Map(room.players.map((p) => [p.id, p]));

    for (const d of aliveDrones) {
      if (d.fireCooldown > 0) d.fireCooldown -= dt;
      if (d.dashCooldown > 0) d.dashCooldown = Math.max(0, d.dashCooldown - dt);
      if (d.recoil > 0) d.recoil = Math.max(0, d.recoil - dt * 26);
      if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt * 6);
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

      d.turfState = this.sampleTurf(m, d.x, d.y, d.team);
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

      const human = humanMap.get(d.id);
      if (human) {
        this.applyHumanInput(room, m, d, human, dt);
      } else {
        this.updateBot(room, m, d, aliveDrones, activeBunkers, dt);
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
      const maxX = m.worldWidth - ARENA_MARGIN - d.radius;
      const minY = ARENA_MARGIN + d.radius;
      const maxY = m.worldHeight - ARENA_MARGIN - d.radius;
      if (d.x < minX) { d.x = minX; d.vx = Math.max(0, d.vx); }
      if (d.x > maxX) { d.x = maxX; d.vx = Math.min(0, d.vx); }
      if (d.y < minY) { d.y = minY; d.vy = Math.max(0, d.vy); }
      if (d.y > maxY) { d.y = maxY; d.vy = Math.min(0, d.vy); }

      for (const b of activeBunkers) {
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
    }

    // Soft drone separation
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

    // Boost pads
    const padForce = 740;
    for (const pad of m.arena.boostPads) {
      for (const d of aliveDrones) {
        if (d.boostPadCooldown > 0) continue;
        if (dist(d.x, d.y, pad.x, pad.y) <= pad.radius + d.radius * 0.55) {
          d.boostPadCooldown = 0.85;
          d.vx = pad.dirX * padForce;
          d.vy = pad.dirY * padForce;
          d.turboTimer = Math.max(d.turboTimer, 1.35);
          this.broadcastRoom(room, 'game:event', { event: { kind: 'boost', playerId: d.id } });
        }
      }
    }

    // Pickups
    m.pickupSpawnTimer -= dt;
    const maxPickups = m.gameMode === 'ctf' ? 5 : 3;
    if (m.pickupSpawnTimer <= 0 && m.pickups.length < maxPickups) {
      this.spawnSymmetricPickup(m);
      m.pickupSpawnTimer = m.gameMode === 'ctf' ? 5.2 : 6.8;
    }
    for (let i = m.pickups.length - 1; i >= 0; i--) {
      const p = m.pickups[i];
      p.bobPhase += dt * 3.4;
      for (const d of aliveDrones) {
        if (dist(d.x, d.y, p.x, p.y) <= d.radius + p.radius + 4) {
          if (p.type === 'shield') d.shield = Math.min(d.maxShield, d.shield + 450);
          else if (p.type === 'scatter') d.scatterTimer = 6.5;
          else if (p.type === 'overdrive') { d.overdriveTimer = 5.5; d.reloadTimer = 0; d.ammo = d.maxAmmo; }
          else { d.turboTimer = 5.5; d.dashCooldown = 0; }
          this.broadcastRoom(room, 'game:event', {
            event: { kind: 'pickup', playerId: d.id, pickupType: p.type },
          });
          m.pickups.splice(i, 1);
          break;
        }
      }
    }

    // Paint bombs
    const blastRadius = SECONDARY_ABILITY_RADIUS;
    const blastDamage = PAINT_BOMB_DAMAGE;
    for (let i = m.paintBombs.length - 1; i >= 0; i--) {
      const b = m.paintBombs[i];
      b.elapsed += dt;
      const t = clamp(b.elapsed / b.duration, 0, 1);
      b.x = lerp(b.startX, b.targetX, t);
      b.y = lerp(b.startY, b.targetY, t);
      if (b.elapsed >= b.duration) {
        this.paintTurf(m, b.x, b.y, blastRadius * 0.85, b.team);
        this.broadcastRoom(room, 'game:event', {
          event: { kind: 'bomb', x: b.x, y: b.y, color: b.color, darkColor: b.darkColor, stampId: b.stampId, team: b.team, size: blastRadius },
        });
        const attacker = m.drones.find((x) => x.id === b.ownerId) || null;
        for (const target of aliveDrones) {
          if (!target.alive || target.team === b.team) continue;
          if (target.spawnShieldTimer && target.spawnShieldTimer > 0) continue;
          const dTo = dist(b.x, b.y, target.x, target.y);
          if (dTo <= blastRadius + target.radius) {
            const effArmor = getEffectiveGearLevels(target.gear ?? DEFAULT_GEAR_LEVELS).armor;
            const totalDmg = Math.round(blastDamage * getGearDamageTakenMult(effArmor));
            let remaining = totalDmg;
            if (attacker) attacker.damageDealt += totalDmg;
            const wasShielded = target.shield > 0;
            if (target.shield > 0) {
              const abs = Math.min(target.shield, remaining);
              target.shield -= abs;
              remaining -= abs;
            }
            target.hp = Math.max(0, target.hp - remaining);
            target.hitFlash = 1;
            const killed = target.hp <= 0;
            if (attacker?.isHuman) {
              const rp = room.players.find((rpItem) => rpItem.id === attacker.id);
              if (rp) {
                this.send(rp.ws, 'game:event', {
                  event: {
                    kind: 'hit_confirm',
                    x: target.x,
                    y: target.y,
                    size: totalDmg,
                    isElim: killed,
                    pickupType: wasShielded ? 'shield' : undefined,
                  },
                });
              }
            }
            if (killed) {
              this.eliminateDrone(room, m, target, attacker, b.color, b.darkColor, 0, 0, b.stampId, b.burstId, b.team);
            }
          }
        }
        m.paintBombs.splice(i, 1);
      }
    }

    // Projectiles
    for (let i = m.projectiles.length - 1; i >= 0; i--) {
      const p = m.projectiles[i];
      p.prevX = p.x;
      p.prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      p.spinAngle += dt * 14;

      let remove = false;
      if (
        p.x < ARENA_MARGIN + 2 ||
        p.x > m.worldWidth - ARENA_MARGIN - 2 ||
        p.y < ARENA_MARGIN + 2 ||
        p.y > m.worldHeight - ARENA_MARGIN - 2 ||
        p.life <= 0
      ) {
        this.paintTurf(m, p.x, p.y, 17, p.team);
        this.broadcastRoom(room, 'game:event', {
          event: { kind: 'splat', x: p.x, y: p.y, color: p.color, darkColor: p.darkColor, size: 11, vx: p.vx, vy: p.vy, stampId: p.stampId, team: p.team },
        });
        remove = true;
      }

      if (!remove) {
        for (const b of activeBunkers) {
          if (circleIntersectsRect(p.x, p.y, p.radius * 0.7, b.x, b.y, b.w, b.h)) {
            this.paintTurf(m, p.x, p.y, 14, p.team);
            this.broadcastRoom(room, 'game:event', {
              event: { kind: 'splat', x: p.x, y: p.y, color: p.color, darkColor: p.darkColor, size: 9, vx: p.vx, vy: p.vy, stampId: p.stampId, team: p.team },
            });
            remove = true;
            break;
          }
        }
      }

      if (!remove) {
        for (const target of aliveDrones) {
          if (!target.alive || target.team === p.team) continue;
          if (target.spawnShieldTimer && target.spawnShieldTimer > 0) continue;
          if (dist(p.x, p.y, target.x, target.y) <= target.radius + p.radius * 0.85) {
            const attacker = m.drones.find((x) => x.id === p.ownerId) || null;
            const effArmor = getEffectiveGearLevels(target.gear ?? DEFAULT_GEAR_LEVELS).armor;
            const totalDmg = Math.round(p.damage * getGearDamageTakenMult(effArmor));
            let dmg = totalDmg;
            if (attacker) {
              attacker.shotsHit += 1;
              attacker.damageDealt += totalDmg;
            }
            const wasShielded = target.shield > 0;
            if (target.shield > 0) {
              const abs = Math.min(target.shield, dmg);
              target.shield -= abs;
              dmg -= abs;
            }
            target.hp = Math.max(0, target.hp - dmg);
            target.hitFlash = 1;
            const killed = target.hp <= 0;
            if (attacker?.isHuman) {
              const rp = room.players.find((rpItem) => rpItem.id === attacker.id);
              if (rp) {
                this.send(rp.ws, 'game:event', {
                  event: {
                    kind: 'hit_confirm',
                    x: target.x,
                    y: target.y,
                    size: totalDmg,
                    isElim: killed,
                    pickupType: wasShielded ? 'shield' : undefined,
                  },
                });
              }
            }
            this.paintTurf(m, target.x, target.y, 20, p.team);
            this.broadcastRoom(room, 'game:event', {
              event: { kind: 'splat', x: target.x, y: target.y, color: p.color, darkColor: p.darkColor, size: 14, vx: p.vx, vy: p.vy, stampId: p.stampId, team: p.team },
            });
            if (killed) {
              this.eliminateDrone(room, m, target, attacker, p.color, p.darkColor, p.vx, p.vy, p.stampId, p.burstId, p.team);
            }
            remove = true;
            break;
          }
        }
      }

      if (remove) m.projectiles.splice(i, 1);
    }

    if (m.gameMode === 'ctf') {
      this.updateCtfFlags(room, m, aliveDrones, dt);
    }

    this.checkRoundOutcome(room, m, dt);

    m.snapTimer += dt;
    if (m.snapTimer >= 0.05) {
      m.snapTimer = 0;
      this.broadcastSnapshot(room);
    }
  }

  private getSpeedMult(m: ActiveMatch, d: Drone): number {
    let mult = d.turfState === 'friendly' ? 1.18 : d.turfState === 'enemy' ? 0.82 : 1.0;
    if (d.turboTimer > 0) mult *= 1.28;
    let empSlowed = d.empSlowTimer > 0;
    if (!empSlowed) {
      for (const enemy of m.drones) {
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

  private applyHumanInput(room: Room, m: ActiveMatch, d: Drone, human: RoomPlayer, dt: number): void {
    const inp = human.input;
    const mag = Math.hypot(inp.moveX, inp.moveY);
    if (mag > 0.05) {
      const ix = mag > 1 ? inp.moveX / mag : inp.moveX;
      const iy = mag > 1 ? inp.moveY / mag : inp.moveY;
      const speedMult = this.getSpeedMult(m, d);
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

    const controlMult = getGearControlMult(getEffectiveGearLevels(d.gear ?? DEFAULT_GEAR_LEVELS).blades);
    d.angle = lerpAngle(d.angle, inp.aimAngle, Math.min(1, dt * 22 * controlMult));

    if (inp.dash) {
      inp.dash = false;
      if (d.dashCooldown <= 0 && d.dashTimer <= 0) {
        let dx = inp.moveX;
        let dy = inp.moveY;
        if (Math.hypot(dx, dy) < 0.05) {
          dx = Math.cos(d.angle);
          dy = Math.sin(d.angle);
        } else {
          const l = Math.hypot(dx, dy);
          dx /= l;
          dy /= l;
        }
        d.dashDirX = dx;
        d.dashDirY = dy;
        d.dashTimer = PHYSICS.DASH_DURATION;
        d.dashCooldown = PHYSICS.DASH_COOLDOWN;
      }
    }

    if (inp.reload) {
      inp.reload = false;
      if (d.reloadTimer <= 0 && d.ammo < d.maxAmmo) {
        d.reloadTimer = d.reloadDuration;
      }
    }

    if (inp.ability) {
      inp.ability = false;
      if (d.abilityCooldown <= 0) {
        const tx =
          d.weaponClass === 'rail' && typeof inp.targetX === 'number'
            ? inp.targetX
            : d.x + Math.cos(d.angle) * (d.weaponClass === 'rail' ? 260 : 240);
        const ty =
          d.weaponClass === 'rail' && typeof inp.targetY === 'number'
            ? inp.targetY
            : d.y + Math.sin(d.angle) * (d.weaponClass === 'rail' ? 260 : 240);
        this.activateAbility(room, m, d, tx, ty);
      }
    }

    if (inp.firing && d.fireCooldown <= 0 && d.reloadTimer <= 0) {
      this.fireProjectile(room, m, d, WEAPON_SPECS[d.weaponClass].baseSpread);
    }
  }

  private updateBot(
    room: Room,
    m: ActiveMatch,
    d: Drone,
    aliveDrones: Drone[],
    bunkers: Bunker[],
    dt: number
  ): void {
    const enemies = aliveDrones.filter((e) => e.team !== d.team);
    if (enemies.length === 0) return;

    d.aiDecisionTimer -= dt;
    let target = enemies.find((e) => e.id === d.aiTargetId) || null;
    if (!target || d.aiDecisionTimer <= 0) {
      d.aiDecisionTimer = 0.28 + Math.random() * 0.22;
      let best = Infinity;
      for (const e of enemies) {
        const dd = dist(d.x, d.y, e.x, e.y);
        if (dd < best) {
          best = dd;
          target = e;
        }
      }
      d.aiTargetId = target ? target.id : null;
    }
    if (!target) return;

    const dxTo = target.x - d.x;
    const dyTo = target.y - d.y;
    const distTo = Math.hypot(dxTo, dyTo) || 1;
    let visible = true;
    for (const b of bunkers) {
      if (segmentIntersectsRect(d.x, d.y, target.x, target.y, b.x, b.y, b.w, b.h)) {
        visible = false;
        break;
      }
    }

    d.targetAngle = Math.atan2(dyTo, dxTo);
    d.angle = lerpAngle(d.angle, d.targetAngle, Math.min(1, dt * 9));

    d.aiStrafeTimer -= dt;
    if (d.aiStrafeTimer <= 0) {
      d.aiStrafeDir = Math.random() < 0.5 ? -1 : 1;
      d.aiStrafeTimer = 0.7 + Math.random() * 1.0;
    }

    const dirX = dxTo / distTo;
    const dirY = dyTo / distTo;
    const perpX = -dirY * d.aiStrafeDir;
    const perpY = dirX * d.aiStrafeDir;
    let moveX = 0;
    let moveY = 0;

    if (m.gameMode === 'ctf' && m.flags.length > 0) {
      let navX: number | null = null;
      let navY: number | null = null;
      const myHomeFlag = m.flags.find((f) => f.ownerTeam === d.team);
      const midFlag = m.flags.find((f) => f.id === 'mid');
      const enemyFlag = m.flags.find((f) => f.ownerTeam !== null && f.ownerTeam !== d.team);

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
      moveX = !visible || distTo > 310 ? dirX * 0.75 + perpX * 0.65 : perpX;
      moveY = !visible || distTo > 310 ? dirY * 0.75 + perpY * 0.65 : perpY;
    }

    if (d.x < ARENA_MARGIN + 84) moveX += 0.85;
    if (d.x > m.worldWidth - ARENA_MARGIN - 84) moveX -= 0.85;
    if (d.y < ARENA_MARGIN + 84) moveY += 0.85;
    if (d.y > m.worldHeight - ARENA_MARGIN - 84) moveY -= 0.85;

    const mLen = Math.hypot(moveX, moveY);
    if (mLen > 0.01) {
      const mul = (room.config.skill === 'pro' ? 0.92 : 0.82) * this.getSpeedMult(m, d);
      d.vx += (moveX / mLen) * PHYSICS.ACCEL * mul * dt;
      d.vy += (moveY / mLen) * PHYSICS.ACCEL * mul * dt;
      const spd = Math.hypot(d.vx, d.vy);
      const cap = PHYSICS.MAX_SPEED * mul;
      if (spd > cap && d.dashTimer <= 0) {
        d.vx = (d.vx / spd) * cap;
        d.vy = (d.vy / spd) * cap;
      }
    }

    if (
      d.abilityCooldown <= 0 &&
      visible &&
      ((d.weaponClass === 'rail' && distTo < 520 && Math.random() < 0.025) ||
        (d.weaponClass !== 'rail' && distTo < 240 && Math.random() < 0.02))
    ) {
      this.activateAbility(room, m, d, target.x, target.y);
    }

    const spec = WEAPON_SPECS[d.weaponClass];
    if (visible && distTo < 650 && d.fireCooldown <= 0 && d.reloadTimer <= 0) {
      this.fireProjectile(room, m, d, (1 - d.aiAccuracy) * 0.2 + spec.baseSpread);
      d.fireCooldown = room.config.skill === 'pro' ? spec.fireInterval * 1.18 : spec.fireInterval * 1.48;
    }
  }

  private activateAbility(room: Room, m: ActiveMatch, d: Drone, tx: number, ty: number): void {
    d.spawnShieldTimer = 0;
    if (d.weaponClass === 'rail') {
      d.abilityCooldown = RAIL_AOE_COOLDOWN;
      d.abilityMaxCooldown = RAIL_AOE_COOLDOWN;
      this.executeRailMarkerAoe(room, m, d, tx, ty);
      return;
    }
    const spec = ABILITY_SPECS[d.abilityType];
    d.abilityCooldown = spec.cooldown;
    const team = d.team === 0 ? m.teamA : m.teamB;

    if (d.abilityType === 'paint_bomb') {
      const dx = tx - d.x;
      const dy = ty - d.y;
      const raw = Math.hypot(dx, dy);
      const throwDist = clamp(raw, 75, 290);
      const ang = raw > 1 ? Math.atan2(dy, dx) : d.angle;
      const endX = clamp(d.x + Math.cos(ang) * throwDist, ARENA_MARGIN + 18, m.worldWidth - ARENA_MARGIN - 18);
      const endY = clamp(d.y + Math.sin(ang) * throwDist, ARENA_MARGIN + 18, m.worldHeight - ARENA_MARGIN - 18);
      m.paintBombs.push({
        id: m.nextBombId++,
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
      const shockRadius = AEGIS_RADIUS;
      this.paintTurf(m, d.x, d.y, shockRadius * 0.55, d.team);
      this.broadcastRoom(room, 'game:event', {
        event: { kind: 'aegis', x: d.x, y: d.y, color: team.color, size: shockRadius },
      });
      for (const target of m.drones) {
        if (!target.alive || target.team === d.team) continue;
        if (target.spawnShieldTimer && target.spawnShieldTimer > 0) continue;
        if (dist(d.x, d.y, target.x, target.y) <= shockRadius + target.radius) {
          const effArmor = getEffectiveGearLevels(target.gear ?? DEFAULT_GEAR_LEVELS).armor;
          const totalDmg = Math.round(AEGIS_BURST_DAMAGE * getGearDamageTakenMult(effArmor));
          let dmg = totalDmg;
          const wasShielded = target.shield > 0;
          if (target.shield > 0) {
            const abs = Math.min(target.shield, dmg);
            target.shield -= abs;
            dmg -= abs;
          }
          target.hp = Math.max(0, target.hp - dmg);
          target.hitFlash = 1;
          d.damageDealt += totalDmg;
          const pushAng = Math.atan2(target.y - d.y, target.x - d.x);
          target.vx += Math.cos(pushAng) * 310;
          target.vy += Math.sin(pushAng) * 310;
          const killed = target.hp <= 0;
          if (d.isHuman) {
            const rp = room.players.find((rpItem) => rpItem.id === d.id);
            if (rp) {
              this.send(rp.ws, 'game:event', {
                event: {
                  kind: 'hit_confirm',
                  x: target.x,
                  y: target.y,
                  size: totalDmg,
                  isElim: killed,
                  pickupType: wasShielded ? 'shield' : undefined,
                },
              });
            }
          }
          if (killed) {
            this.eliminateDrone(room, m, target, d, team.color, team.dark, Math.cos(pushAng) * 140, Math.sin(pushAng) * 140, d.loadout.stamp, d.loadout.splatBurst, d.team);
          }
        }
      }
      return;
    }

    d.abilityCooldown = EMP_COOLDOWN;
    d.abilityMaxCooldown = EMP_COOLDOWN;
    d.empAuraTimer = EMP_DURATION;
    const empRadius = SECONDARY_ABILITY_RADIUS;
    this.broadcastRoom(room, 'game:event', { event: { kind: 'emp', x: d.x, y: d.y, size: empRadius } });
    for (const target of m.drones) {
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
          const abs = Math.min(target.shield, dmg);
          target.shield -= abs;
          dmg -= abs;
        }
        target.hp = Math.max(0, target.hp - dmg);
        target.hitFlash = 1;
        d.damageDealt += totalDmg;
        const killed = target.hp <= 0;
        if (d.isHuman && totalDmg > 0) {
          const rp = room.players.find((rpItem) => rpItem.id === d.id);
          if (rp) {
            this.send(rp.ws, 'game:event', {
              event: {
                kind: 'hit_confirm',
                x: target.x,
                y: target.y,
                size: totalDmg,
                isElim: killed,
                pickupType: wasShielded ? 'shield' : undefined,
              },
            });
          }
        }
        if (killed) {
          this.eliminateDrone(room, m, target, d, team.color, team.dark, 0, 0, d.loadout.stamp, d.loadout.splatBurst, d.team);
        }
      }
    }
  }

  private fireProjectile(
    room: Room,
    m: ActiveMatch,
    d: Drone,
    spread: number
  ): void {
    d.spawnShieldTimer = 0;
    const team = d.team === 0 ? m.teamA : m.teamB;
    const spec = WEAPON_SPECS[d.weaponClass];
    const baseAngle = d.angle + (Math.random() - 0.5) * spread * 2;
    const sx = d.x + Math.cos(d.angle) * (d.radius + 11);
    const sy = d.y + Math.sin(d.angle) * (d.radius + 11);
    const totalPellets = d.scatterTimer > 0 ? Math.max(3, spec.pellets + 2) : spec.pellets;
    const step = totalPellets > 1 ? Math.max(spec.pelletSpread, d.scatterTimer > 0 ? 0.14 : 0) : 0;
    const half = (totalPellets - 1) * 0.5;
    const baseDmg = d.scatterTimer > 0 ? spec.damage * 0.8 : spec.damage;
    const effBlaster = getEffectiveGearLevels(d.gear ?? DEFAULT_GEAR_LEVELS).blaster;
    const dmg = Math.round(baseDmg * getGearDamageMult(effBlaster));
    const perpX = -Math.sin(d.angle);
    const perpY = Math.cos(d.angle);

    for (let i = 0; i < totalPellets; i++) {
      const ang = spec.parallelBarrels && d.scatterTimer <= 0 ? baseAngle : baseAngle + (i - half) * step;
      const latOffset = spec.parallelBarrels ? (i - half) * 13 : 0;
      m.projectiles.push({
        id: m.nextProjectileId++,
        ownerId: d.id,
        team: d.team,
        color: team.color,
        darkColor: team.dark,
        fxId: d.loadout.projectile,
        stampId: d.loadout.stamp,
        burstId: d.loadout.splatBurst,
        x: sx + perpX * latOffset,
        y: sy + perpY * latOffset,
        prevX: d.x + perpX * latOffset,
        prevY: d.y + perpY * latOffset,
        vx: Math.cos(ang) * spec.bulletSpeed,
        vy: Math.sin(ang) * spec.bulletSpeed,
        radius: spec.bulletRadius,
        damage: dmg,
        life: spec.bulletLife,
        maxLife: spec.bulletLife,
        spinAngle: Math.random() * Math.PI * 2,
      });
    }

    if (d.overdriveTimer <= 0) d.ammo = Math.max(0, d.ammo - 1);
    d.shotsFired += 1;
    d.fireCooldown = d.overdriveTimer > 0 ? spec.fireInterval * 0.56 : spec.fireInterval;
    if (d.ammo <= 0) d.reloadTimer = d.reloadDuration;
  }

  private executeRailMarkerAoe(
    room: Room,
    m: ActiveMatch,
    d: Drone,
    tx: number,
    ty: number
  ): void {
    const team = d.team === 0 ? m.teamA : m.teamB;
    const aoeRadius = RAIL_AOE_RADIUS;
    const aoeDamage = rollRailAoeDamage();

    this.paintTurf(m, tx, ty, aoeRadius * 0.85, d.team);

    this.broadcastRoom(room, 'game:event', {
      event: {
        kind: 'rail_aoe',
        x: tx,
        y: ty,
        color: team.color,
        darkColor: team.dark,
        stampId: d.loadout.stamp,
        team: d.team,
        size: aoeRadius,
      },
    });

    const alive = m.drones.filter((x) => x.alive);
    for (const target of alive) {
      if (target.team === d.team) continue;
      if (target.spawnShieldTimer && target.spawnShieldTimer > 0) continue;
      const dTo = Math.hypot(tx - target.x, ty - target.y);
      if (dTo <= aoeRadius + target.radius) {
        const effBlaster = getEffectiveGearLevels(d.gear ?? DEFAULT_GEAR_LEVELS).blaster;
        const effArmor = getEffectiveGearLevels(target.gear ?? DEFAULT_GEAR_LEVELS).armor;
        const totalDmg = Math.round(
          aoeDamage *
            getGearDamageMult(effBlaster) *
            getGearDamageTakenMult(effArmor)
        );
        let remaining = totalDmg;
        d.damageDealt += totalDmg;
        const wasShielded = target.shield > 0;
        if (target.shield > 0) {
          const absorbed = Math.min(target.shield, remaining);
          target.shield -= absorbed;
          remaining -= absorbed;
        }
        target.hp = Math.max(0, target.hp - remaining);
        target.hitFlash = 1;
        const pushAngle = Math.atan2(target.y - ty, target.x - tx);
        target.vx += Math.cos(pushAngle) * 220;
        target.vy += Math.sin(pushAngle) * 220;
        const killed = target.hp <= 0;
        if (d.isHuman) {
          const rp = room.players.find((rpItem) => rpItem.id === d.id);
          if (rp) {
            this.send(rp.ws, 'game:event', {
              event: {
                kind: 'hit_confirm',
                x: target.x,
                y: target.y,
                size: totalDmg,
                isElim: killed,
                pickupType: wasShielded ? 'shield' : 'overdrive',
              },
            });
          }
        }
        if (killed) {
          this.eliminateDrone(
            room,
            m,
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

  private eliminateDrone(
    room: Room,
    m: ActiveMatch,
    victim: Drone,
    attacker: Drone | null,
    paintColor: string,
    paintDark: string,
    vx: number,
    vy: number,
    stampId: string,
    burstId: string,
    attackerTeam: TeamSide
  ): void {
    if (attacker) attacker.elims += 1;

    // Drop any carried flag right at the KO spot
    if (victim.carryingFlagId) {
      const dropped = m.flags.find((f) => f.id === victim.carryingFlagId);
      if (dropped) {
        dropped.status = 'dropped';
        dropped.carrierId = null;
        dropped.x = victim.x;
        dropped.y = victim.y;
        dropped.returnTimer = 10;
      }
      victim.carryingFlagId = null;
    }

    this.paintTurf(m, victim.x, victim.y, 44, attackerTeam);
    this.broadcastRoom(room, 'game:event', {
      event: {
        kind: 'splat',
        x: victim.x,
        y: victim.y,
        color: paintColor,
        darkColor: paintDark,
        size: 38,
        vx: vx * 0.4,
        vy: vy * 0.4,
        isElim: true,
        stampId,
        burstId,
        victimColor: (victim.team === 0 ? m.teamA : m.teamB).color,
        team: attackerTeam,
        playerId: victim.id,
      },
    });

    if (attacker) {
      m.killFeed.unshift({
        id: m.nextKillFeedId++,
        attacker: attacker.callsign,
        attackerColor: paintColor,
        victim: victim.callsign,
        victimColor: (victim.team === 0 ? m.teamA : m.teamB).color,
        isPlayerInvolved: attacker.isPlayer || victim.isPlayer,
        life: 4.5,
      });
      if (m.killFeed.length > 4) m.killFeed.pop();
    }

    // Capture the Flag: KO'd drones teleport back to their base with spawn protection
    if (m.gameMode === 'ctf') {
      const dest = this.computeBaseTeleportPoint(m.arena, victim.team, m.worldWidth, m.worldHeight);
      const vTeam = victim.team === 0 ? m.teamA : m.teamB;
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
      this.broadcastRoom(room, 'game:event', {
        event: {
          kind: 'teleport',
          x: dest.x,
          y: dest.y,
          color: vTeam.color,
          playerId: victim.id,
        },
      });
      return;
    }

    victim.alive = false;
    victim.eliminatedAt = m.matchTime;
    victim.placement = m.drones.filter((x) => x.alive).length + 1;

    const eliminatedHuman = room.players.find((p) => p.id === victim.id);
    if (eliminatedHuman) {
      this.send(eliminatedHuman.ws, 'game:event', {
        event: {
          kind: 'match_end',
          playerId: eliminatedHuman.id,
          won: false,
          placement: victim.placement,
          splitsSurvived: eliminatedHuman.splitsSurvived,
          elims: victim.elims,
        },
      });
    }
  }

  private updateCtfFlags(room: Room, m: ActiveMatch, aliveDrones: Drone[], dt: number): void {
    for (const f of m.flags) {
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
          this.broadcastRoom(room, 'game:event', { event: { kind: 'flag_return' } });
        }
      }
    }

    for (const d of aliveDrones) {
      if (d.carryingFlagId) {
        const homeFlag = m.flags.find((f) => f.ownerTeam === d.team);
        const carried = m.flags.find((f) => f.id === d.carryingFlagId);
        if (homeFlag && carried && dist(d.x, d.y, homeFlag.homeX, homeFlag.homeY) <= d.radius + 36) {
          if (homeFlag.status === 'home') {
            const pts = carried.points;
            if (d.team === 0) m.teamAScore += pts;
            else m.teamBScore += pts;

            carried.status = 'home';
            carried.x = carried.homeX;
            carried.y = carried.homeY;
            carried.carrierId = null;
            carried.returnTimer = 0;
            d.carryingFlagId = null;
            d.hp = Math.min(d.maxHp, d.hp + 25);
            d.ammo = d.maxAmmo;
            d.reloadTimer = 0;

            const tCfg = d.team === 0 ? m.teamA : m.teamB;
            this.broadcastRoom(room, 'game:event', {
              event: {
                kind: 'flag_capture',
                x: homeFlag.homeX,
                y: homeFlag.homeY,
                color: tCfg.color,
                size: pts,
                playerId: d.id,
              },
            });

            m.killFeed.unshift({
              id: m.nextKillFeedId++,
              attacker: d.callsign,
              attackerColor: tCfg.color,
              victim: pts >= 5 ? 'Enemy Flag (+5)' : 'Mid Flag (+1)',
              victimColor: pts >= 5 ? (d.team === 0 ? m.teamB : m.teamA).color : '#F59E0B',
              isPlayerInvolved: d.isPlayer,
              life: 4.5,
            });
            if (m.killFeed.length > 4) m.killFeed.pop();

            if (m.teamAScore >= CTF_TARGET_SCORE || m.teamBScore >= CTF_TARGET_SCORE) {
              this.finishCtfMatch(room, m, d.team);
              return;
            }
          }
        }
      }

      for (const f of m.flags) {
        if (f.ownerTeam === d.team && f.status === 'dropped' && dist(d.x, d.y, f.x, f.y) <= d.radius + 26) {
          f.status = 'home';
          f.x = f.homeX;
          f.y = f.homeY;
          f.carrierId = null;
          f.returnTimer = 0;
          this.broadcastRoom(room, 'game:event', { event: { kind: 'flag_return' } });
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
          const flagColor =
            f.ownerTeam === null ? '#F59E0B' : (f.ownerTeam === 0 ? m.teamA : m.teamB).color;
          this.broadcastRoom(room, 'game:event', {
            event: {
              kind: 'flag_pickup',
              x: f.x,
              y: f.y,
              color: flagColor,
              playerId: d.id,
            },
          });
        }
      }
    }
  }

  private finishCtfMatch(room: Room, m: ActiveMatch, winnerSide: TeamSide): void {
    m.ctfWinnerSide = winnerSide;
    m.roundWinnerSide = winnerSide;
    const winTeam = winnerSide === 0 ? m.teamA : m.teamB;
    m.roundWinnerLabel = `${winTeam.name} reached ${CTF_TARGET_SCORE} pts!`;

    for (const p of room.players) {
      const d = m.drones.find((x) => x.id === p.id);
      const won = Boolean(d && d.team === winnerSide);
      this.send(p.ws, 'game:event', {
        event: {
          kind: 'match_end',
          playerId: p.id,
          won,
          placement: won ? 1 : 2,
          splitsSurvived: 0,
          elims: d?.elims || 0,
        },
      });
    }

    m.state = 'VICTORY';
    m.lobbyReturnTimer = 5.5;
    this.broadcastSnapshot(room);
  }

  private checkRoundOutcome(room: Room, m: ActiveMatch, dt: number): void {
    if (m.gameMode === 'ctf') return;
    const aliveA = m.drones.filter((d) => d.alive && d.team === 0);
    const aliveB = m.drones.filter((d) => d.alive && d.team === 1);
    if (aliveA.length > 0 && aliveB.length > 0) {
      m.roundEndTimer = 0;
      return;
    }

    if (m.roundEndTimer === 0) {
      const winnerSide: TeamSide | null = aliveA.length > 0 ? 0 : aliveB.length > 0 ? 1 : null;
      m.roundWinnerSide = winnerSide;
      if (winnerSide !== null) {
        const wTeam = winnerSide === 0 ? m.teamA : m.teamB;
        const count = winnerSide === 0 ? aliveA.length : aliveB.length;
        m.roundWinnerLabel = `${wTeam.name} wins · ${count} left`;
        const br = m.bracket[m.bracket.length - 1];
        if (br && br.winnerSide === null) {
          br.winnerSide = winnerSide;
          br.winnerName = wTeam.name;
          br.winnerColor = wTeam.color;
          br.survivorsRemaining = count;
        }
      }
    }

    m.roundEndTimer += dt;
    if (m.roundEndTimer < PHYSICS.END_ROUND_PAUSE) return;
    m.roundEndTimer = 0;

    const survivors = m.drones.filter((d) => d.alive);
    if (survivors.length <= 1) {
      const winner = survivors[0] || null;
      if (winner) {
        winner.placement = 1;
        const humanWinner = room.players.find((p) => p.id === winner.id);
        if (humanWinner) {
          this.send(humanWinner.ws, 'game:event', {
            event: {
              kind: 'match_end',
              playerId: humanWinner.id,
              won: true,
              placement: 1,
              splitsSurvived: m.round - 1,
              elims: winner.elims,
            },
          });
        }
      }
      m.state = 'VICTORY';
      m.lobbyReturnTimer = 5.5;
      this.broadcastSnapshot(room);
      return;
    }

    // Begin team split
    const winColor = m.roundWinnerSide === 0 ? m.teamA.color : m.teamB.color;
    const picked: TeamConfig[] = [];
    for (let i = 0; i < TEAM_PALETTE.length * 2 && picked.length < 2; i++) {
      const c = TEAM_PALETTE[(m.paletteCursor++) % TEAM_PALETTE.length];
      if (c.color !== winColor && !picked.some((p) => p.id === c.id)) picked.push(c);
    }
    m.teamA = picked[0] || TEAM_PALETTE[2];
    m.teamB = picked[1] || TEAM_PALETTE[3];
    m.round += 1;

    let unseen = ARENA_PRESETS.filter((a) => !m.playedArenaIds.has(a.id));
    if (unseen.length === 0) {
      m.playedArenaIds.clear();
      unseen = ARENA_PRESETS.filter((a) => a.id !== m.arena.id);
    }
    if (unseen.length > 0) {
      m.arena = unseen[Math.floor(Math.random() * unseen.length)];
      m.playedArenaIds.add(m.arena.id);
    }

    m.turfGrid.fill(-1);
    m.pickups = [];
    m.paintBombs = [];
    m.projectiles = [];
    this.spawnSymmetricPickup(m);
    this.spawnSymmetricPickup(m);

    for (const p of room.players) {
      const d = survivors.find((s) => s.id === p.id);
      if (d) {
        p.splitsSurvived += 1;
        this.send(p.ws, 'game:event', { event: { kind: 'split', unlockCount: 3 } });
      } else {
        this.send(p.ws, 'game:event', { event: { kind: 'split', unlockCount: 0 } });
      }
    }

    const pool = [...survivors].sort(() => Math.random() - 0.5);
    const halfA = Math.ceil(pool.length / 2);
    const groupA = pool.slice(0, halfA);
    const groupB = pool.slice(halfA);
    const spawnsA = this.computeTeamSpawns(m.arena, 0, groupA.length, m.gameMode, m.worldWidth, m.worldHeight);
    const spawnsB = this.computeTeamSpawns(m.arena, 1, groupB.length, m.gameMode, m.worldWidth, m.worldHeight);

    groupA.forEach((d, idx) => {
      d.previousTeamColor = winColor;
      d.team = 0;
      d.splitStartX = d.x;
      d.splitStartY = d.y;
      d.splitTargetX = spawnsA[idx].x;
      d.splitTargetY = spawnsA[idx].y;
      d.vx = 0; d.vy = 0; d.hp = d.maxHp; d.shield = 0; d.ammo = d.maxAmmo;
      d.reloadTimer = 0; d.dashTimer = 0; d.dashCooldown = 0; d.empSlowTimer = 0;
    });
    groupB.forEach((d, idx) => {
      d.previousTeamColor = winColor;
      d.team = 1;
      d.splitStartX = d.x;
      d.splitStartY = d.y;
      d.splitTargetX = spawnsB[idx].x;
      d.splitTargetY = spawnsB[idx].y;
      d.vx = 0; d.vy = 0; d.hp = d.maxHp; d.shield = 0; d.ammo = d.maxAmmo;
      d.reloadTimer = 0; d.dashTimer = 0; d.dashCooldown = 0; d.empSlowTimer = 0;
    });

    m.bracket.push({
      round: m.round,
      arenaName: m.arena.name,
      teamAName: m.teamA.name,
      teamAColor: m.teamA.color,
      teamACount: groupA.length,
      teamBName: m.teamB.name,
      teamBColor: m.teamB.color,
      teamBCount: groupB.length,
      winnerSide: null,
      winnerName: null,
      winnerColor: null,
      survivorsRemaining: null,
    });

    m.state = 'ROUND_SPLIT';
    m.splitTimer = PHYSICS.SPLIT_DURATION;
    this.broadcastSnapshot(room);
  }

  private broadcastSnapshot(room: Room): void {
    const m = room.match;
    if (!m) return;
    const turfArr = Array.from(m.turfGrid);
    for (const p of room.players) {
      const myDrone = m.drones.find((d) => d.id === p.id);
      const playerState: GameState =
        m.state === 'VICTORY'
          ? 'VICTORY'
          : m.state === 'ROUND_SPLIT'
            ? myDrone && !myDrone.alive
              ? 'SPECTATING'
              : 'ROUND_SPLIT'
            : myDrone && !myDrone.alive
              ? 'SPECTATING'
              : 'PLAYING';
      this.send(p.ws, 'game:snapshot', {
        snapshot: {
          state: playerState,
          gameMode: m.gameMode,
          round: m.round,
          arenaId: m.arena.id,
          matchTime: m.matchTime,
          totalStarting: m.totalStarting,
          teamA: m.teamA,
          teamB: m.teamB,
          teamAScore: m.teamAScore,
          teamBScore: m.teamBScore,
          flags: m.flags,
          ctfWinnerSide: m.ctfWinnerSide,
          drones: m.drones,
          projectiles: m.projectiles,
          paintBombs: m.paintBombs,
          pickups: m.pickups,
          turfGrid: turfArr,
          bracket: m.bracket,
          killFeed: m.killFeed,
          roundWinnerSide: m.roundWinnerSide,
          roundWinnerLabel: m.roundWinnerLabel,
          splitTimer: m.splitTimer,
        },
      });
    }
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const roomServer = new SplitshotRoomServer();

  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    roomServer.handleConnection(ws);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Splitshot server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Splitshot server:', err);
  process.exit(1);
});
