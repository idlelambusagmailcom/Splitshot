import type {
  AbilityType,
  ArenaId,
  ArenaPickup,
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
} from './types';

export interface RoomPlayerSummary {
  id: string;
  name: string;
  ready: boolean;
  isHost: boolean;
  weaponClass: WeaponClass;
  abilityType: AbilityType;
  gear?: GearLevels;
  badgeId: string;
  rankTier: string;
}

export interface RoomState {
  code: string;
  hostId: string;
  status: 'lobby' | 'playing';
  config: {
    gameMode: GameMode;
    totalPlayers: 16 | 32 | 64;
    arenaId: ArenaId;
    skill: SkillLevel;
  };
  players: RoomPlayerSummary[];
}

export interface RemoteSnapshotPayload {
  state: GameState;
  gameMode?: GameMode;
  round: number;
  arenaId: ArenaId;
  matchTime: number;
  totalStarting: number;
  teamA: TeamConfig;
  teamB: TeamConfig;
  teamAScore?: number;
  teamBScore?: number;
  flags?: CtfFlag[];
  ctfWinnerSide?: TeamSide | null;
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
}

export interface RemoteEventPayload {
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
}

export interface MultiplayerCallbacks {
  onJoined?: (playerId: string, code: string) => void;
  onRoomState?: (room: RoomState | null) => void;
  onMatchStart?: (arenaId: ArenaId, gameMode: GameMode) => void;
  onMatchEnded?: () => void;
  onSnapshot?: (snapshot: RemoteSnapshotPayload) => void;
  onEvent?: (event: RemoteEventPayload) => void;
  onError?: (message: string) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks;
  private connectPromise: Promise<void> | null = null;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureConnected(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.connectPromise) return this.connectPromise;

    this.connectPromise = new Promise((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      this.ws = socket;

      socket.onopen = () => {
        this.connectPromise = null;
        this.callbacks.onConnectionChange?.(true);
        resolve();
      };

      socket.onerror = () => {
        this.connectPromise = null;
        this.callbacks.onError?.('Could not connect to multiplayer server.');
        reject(new Error('WebSocket error'));
      };

      socket.onclose = () => {
        this.connectPromise = null;
        this.callbacks.onConnectionChange?.(false);
        this.callbacks.onRoomState?.(null);
      };

      socket.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as Record<string, unknown>;
          const type = msg.type as string;
          if (type === 'room:joined') {
            this.callbacks.onJoined?.(msg.playerId as string, msg.code as string);
          } else if (type === 'room:state') {
            this.callbacks.onRoomState?.(msg.room as RoomState);
          } else if (type === 'room:error') {
            this.callbacks.onError?.((msg.message as string) || 'Room error');
          } else if (type === 'match:start') {
            this.callbacks.onMatchStart?.(
              msg.arenaId as ArenaId,
              msg.gameMode === 'ctf' ? 'ctf' : 'splits'
            );
          } else if (type === 'match:ended') {
            this.callbacks.onMatchEnded?.();
          } else if (type === 'game:snapshot') {
            this.callbacks.onSnapshot?.(msg.snapshot as RemoteSnapshotPayload);
          } else if (type === 'game:event') {
            this.callbacks.onEvent?.(msg.event as RemoteEventPayload);
          }
        } catch {
          // Ignore invalid payloads
        }
      };
    });

    return this.connectPromise;
  }

  private async send(payload: Record<string, unknown>): Promise<void> {
    await this.ensureConnected();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  async createRoom(opts: {
    name: string;
    weaponClass: WeaponClass;
    abilityType: AbilityType;
    loadout: CustomLoadout;
    gear?: GearLevels;
    badgeId: string;
    rankTier: string;
    config: { gameMode: GameMode; totalPlayers: 16 | 32 | 64; arenaId: ArenaId; skill: SkillLevel };
  }): Promise<void> {
    await this.send({ type: 'room:create', ...opts });
  }

  async joinRoom(opts: {
    code: string;
    name: string;
    weaponClass: WeaponClass;
    abilityType: AbilityType;
    loadout: CustomLoadout;
    gear?: GearLevels;
    badgeId: string;
    rankTier: string;
  }): Promise<void> {
    await this.send({ type: 'room:join', ...opts });
  }

  leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' }));
    }
    this.callbacks.onRoomState?.(null);
  }

  setReady(ready: boolean): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:ready', ready }));
    }
  }

  updateConfig(config: Partial<RoomState['config']>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:config', config }));
    }
  }

  updateLoadout(payload: {
    weaponClass: WeaponClass;
    abilityType: AbilityType;
    loadout: CustomLoadout;
    gear?: GearLevels;
    badgeId: string;
    rankTier: string;
  }): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:loadout', ...payload }));
    }
  }

  startMatch(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:start' }));
    }
  }

  returnToLobby(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:reset' }));
    }
  }

  sendInput(input: {
    moveX: number;
    moveY: number;
    aimAngle: number;
    targetX?: number;
    targetY?: number;
    firing: boolean;
    dash: boolean;
    reload: boolean;
    ability: boolean;
  }): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'game:input', ...input }));
    }
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
