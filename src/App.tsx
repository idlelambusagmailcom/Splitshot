import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Award,
  BookOpen,
  Check,
  Cloud,
  Crosshair,
  Crown,
  Eye,
  Flag,
  Flame,
  Gem,
  Loader2,
  LogIn,
  LogOut,
  Minus,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Skull,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';

const GAME_LORE_PARAGRAPHS = [
  "Splitshot is a high-octane, adrenaline-fueled aerial drone combat arena game where agile mechanical pilots engage in vibrant, paint-splattered warfare across exquisitely designed futuristic environments. Players take command of highly customizable hovering drones equipped with specialized propulsion systems, defensive shields, and devastating armaments. The core gameplay loop blends lightning-fast twitch reflexes with deep spatial tactics, requiring pilots to master momentum, elevation changes, and precise trajectory prediction as they paint the battlefield in their team's signature colors. Every skirmish is a visually stunning spectacle of flying ink, glowing laser beams, and kinetic explosions that transform sterile arenas into living canvases of tactical dominance.",
  "The combat experience is defined by three distinct weapon classes, each tailored to specific tactical doctrines and playstyles. The Pulse Blaster delivers a reliable single shot dealing 175 damage against 1000-HP drones, while the Tri-Scatter unleashes three bullets at once at 125 damage each for deadly close-quarters spray. For long-range specialists, the Rail Marker fires a fast, continuous stream of 75-damage light bullets on left-click, while reserving right-click (or E) for a devastating Area of Effect strike dealing 750–1000 random damage directly at your mouse cursor on a 5-second cooldown—locking out secondary abilities because right-click powers the AoE blast.",
  "Complementing primary weaponry are powerful rechargeable tactical abilities covering a circle equal to one-quarter of the screen area. The EMP Aura projects this massive field around the drone for four seconds on a five-second cooldown, slowing any enemy inside by twenty-five percent and shocking their defenses. Alternatively, the Paint Bomb launches an explosive payload that detonates across the same quarter-screen circle to strip 400 HP from enemies caught in the blast. These abilities introduce layers of psychological warfare and crowd control, rewarding pilots who synchronize their cooldowns with allied pushes.",
  "Expanding beyond traditional elimination matches, Splitshot features an epic Capture the Flag (CTF) mode set within sprawling battlefields scaled eight times larger than classic arenas. These massive maps accommodate monumental team sizes ranging from 16 up to 64 concurrent pilots in chaotic 32v32 clashes. The expanded terrain incorporates strategic choke points, boost pads, moving cover structures, and sprawling multi-tiered geometry that forces teams to coordinate flanking maneuvers, defensive patrols, and synchronized offensive flag runs. Victory in CTF requires first reaching fifty match points, turning every successful cap into a monumental achievement for the squad.",
  "The flag mechanics in CTF introduce intense high-stakes drama and tactical give-and-take. When a pilot carrying an enemy or neutral flag is eliminated in combat, the flag is dropped directly at their wreckage site where it remains exposed for precisely twelve seconds before executing a teleportational automatic return to its home podium. This twelve-second window creates frantic skirmishes where defending teams attempt to secure the dropped banner while attacking allies fight tooth and nail to pick it up and continue the sprint toward victory. Meanwhile, eliminated CTF pilots experience instant teleportational respawns back at their team's home base with full health and a temporary three-second spawn shield, allowing them to instantly re-engage in defense or counter-offensive sweeps without lingering in spectator purgatory.",
  "Economy and progression are anchored by Fordite and Pilot Levels (up to Lv. 1000). Winning a round awards 10 EX, and becoming the last drone standing grants an extra 50 EX bonus; reaching 100 EX levels you up. Every 10 levels, you earn 1 free gear unlock to upgrade the next tier of one gear category of your choice. Hangar parts are unlocked exclusively with Fordite (100 Fordite per locked part), while the Gear Shop offers expensive stat upgrades up to Lv. 50 across Armor, Engine, Blades, and Blaster.",
  "The progression ecosystem is further enriched by Firebase-backed cloud profiles, unlockable pilot badges, and competitive seasonal rank tiers ranging from Rookie and Bronze all the way to legendary Apex status. Pilots can showcase their achievements through distinctive profile insignias, rare titles, and custom loadout aesthetics that reflect their dedication on the battlefield. Cloud synchronization ensures that pilot stats, currency balances, and unlocked cosmetics remain seamlessly updated across sessions and devices.",
  "Turf control forms an overarching strategic layer across all game modes, as every projectile impact, paint bomb, and movement trail paints the arena floor in the team's vibrant color palette. Controlling territorial percentages not only provides visual dominance over the map but also influences tactical awareness and spawn routing. Drones soaring over friendly turf enjoy psychological reassurance, while venturing deep into enemy-painted territory requires caution against hidden ambushes and entrenched defensive fire.",
  "Customization in Splitshot is exceptionally robust, allowing pilots to personalize every visual aspect of their aerial machine. From sleek chassis shapes like the Interceptor, Stealth, and Mantis to specialized rotor styles, glowing gun tips, animated particle trails, custom splat bursts, and precision reticles, no two drones look alike. Players can express their personal aesthetic flair while dominating opponents, turning their combat drone into a terrifying and stylish signature on the battlefield.",
  "Ultimately, Splitshot delivers an unmatched arcade arena shooter experience by combining fluid physics, deep tactical loadouts, massive multiplayer scale, and rich progression systems. Whether coordinating a 32v32 Capture the Flag offensive across an 8x expanded map or pulling off a clutch EMP-assisted flag rescue in the final seconds of a match, every moment captures the essence of competitive mastery. It stands as a shining testament to how fast-paced mechanical combat can be both infinitely strategic and breathtakingly fun."
];
import { AccountSettingsModal, ResetScope } from './components/AccountSettingsModal';
import { CustomizeModal } from './components/CustomizeModal';
import { GearShopModal } from './components/GearShopModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { RankBadgesModal } from './components/RankBadgesModal';
import { TeamGlyph } from './components/TeamGlyph';
import {
  loadOrInitPlayerProfile,
  savePlayerLoadoutToCloud,
  savePlayerProgressionToCloud,
  signInWithGoogle,
  signOutAccount,
  subscribeAuth,
} from './firebase';
import {
  ABILITY_LIST,
  ABILITY_SPECS,
  ARENA_PRESETS,
  BOSS_ENCOUNTERS,
  BOSS_LIST,
  RAIL_AOE_COOLDOWN,
  RAIL_AOE_MAX_DAMAGE,
  RAIL_AOE_MIN_DAMAGE,
  WEAPON_LIST,
  WEAPON_SPECS,
} from './game/constants';
import {
  BASIC_STARTER_IDS,
  DEFAULT_LOADOUT,
  loadCoins,
  loadLoadout,
  loadUnlockedIds,
  purchaseCustomItem,
  saveCoins,
  saveLoadout,
  saveUnlockedIds,
  TOTAL_CUSTOM_ITEMS,
} from './game/customization';
import { loadLifetimeStats, SplitshotEngine } from './game/engine';
import {
  claimFreeGearTier,
  DEFAULT_GEAR_LEVELS,
  equipGearTier,
  loadGearState,
  purchaseGearTier,
  saveGearState,
  TOTAL_GEAR_UPGRADES,
} from './game/gear';
import { MultiplayerClient, RoomState } from './game/multiplayer';
import {
  createDefaultLifetimeStats,
  getBadgeDef,
  getFreeGearTokenStatus,
  getLevelInfo,
  getRankInfo,
  loadCombatPrefs,
  loadTotalEx,
  loadUsedFreeGearTokens,
  saveLifetimeStatsLocal,
  saveTotalEx,
  saveUsedFreeGearTokens,
} from './game/progression';
import {
  AbilityType,
  ArenaId,
  BossId,
  CustomLoadout,
  CustomizationCategory,
  GameMode,
  GearCategory,
  GearLevels,
  GearState,
  HudSnapshot,
  LifetimeStats,
  MatchConfig,
  SkillLevel,
  WeaponClass,
} from './game/types';

const PLAYER_OPTIONS: Array<{ value: 16 | 32 | 64; label: string }> = [
  { value: 16, label: '16 · 8v8' },
  { value: 32, label: '32 · 16v16' },
  { value: 64, label: '64 · 32v32' },
];

const SKILL_OPTIONS: Array<{ value: SkillLevel; label: string }> = [
  { value: 'standard', label: 'Standard' },
  { value: 'pro', label: 'Pro' },
  { value: 'hardcore', label: 'Hardcore' },
];

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SplitshotEngine | null>(null);

  const [config, setConfig] = useState<MatchConfig>(() => {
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
  });
  const [loadout, setLoadout] = useState<CustomLoadout>(() => loadLoadout());
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => loadUnlockedIds());
  const [coins, setCoins] = useState<number>(() => loadCoins());
  const [gearState, setGearState] = useState<GearState>(() => loadGearState());
  const [usedFreeGearTokens, setUsedFreeGearTokens] = useState<number>(() => loadUsedFreeGearTokens());
  const [hangarOpen, setHangarOpen] = useState(false);
  const [gearShopOpen, setGearShopOpen] = useState(false);
  const [rankModalOpen, setRankModalOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const [mpModalOpen, setMpModalOpen] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [gameGuideOpen, setGameGuideOpen] = useState(false);
  const [hoveredWeapon, setHoveredWeapon] = useState<WeaponClass | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGameGuideOpen(false);
        setLeaderboardOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [mpRoom, setMpRoom] = useState<RoomState | null>(null);
  const [mpPlayerId, setMpPlayerId] = useState('');
  const [mpConnected, setMpConnected] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [initialRoomCode, setInitialRoomCode] = useState('');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [cloudSyncState, setCloudSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');

  const userRef = useRef<User | null>(null);
  const coinsRef = useRef(coins);
  const unlockedIdsRef = useRef(unlockedIds);
  const loadoutRef = useRef(loadout);
  const gearRef = useRef(gearState);
  const configRef = useRef(config);
  const hudRef = useRef(hud);
  const mpPlayerIdRef = useRef(mpPlayerId);
  const mpClientRef = useRef<MultiplayerClient | null>(null);

  userRef.current = user;
  coinsRef.current = coins;
  unlockedIdsRef.current = unlockedIds;
  loadoutRef.current = loadout;
  gearRef.current = gearState;
  configRef.current = config;
  hudRef.current = hud;
  mpPlayerIdRef.current = mpPlayerId;

  // Virtual thumbstick state for touch portrait play
  const stickOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const hasTouch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    setIsTouchDevice(hasTouch);

    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('room');
    if (codeParam && codeParam.trim().length >= 4) {
      setInitialRoomCode(codeParam.trim().toUpperCase());
      setMpModalOpen(true);
    }
  }, []);

  const syncCloudProgression = (
    activeUser: User | null,
    payload: {
      coins: number;
      unlockedIds: Set<string>;
      loadout: CustomLoadout;
      lifetime: LifetimeStats;
      totalEx?: number;
      usedFreeGearTokens?: number;
      gearState?: GearState;
    }
  ) => {
    if (!activeUser) return;
    setCloudSyncState('syncing');
    void savePlayerProgressionToCloud(activeUser, {
      ...payload,
      weaponClass: configRef.current.weaponClass,
      abilityType: configRef.current.abilityType,
    })
      .then(() => {
        if (userRef.current?.uid === activeUser.uid) {
          setCloudSyncState('synced');
        }
      })
      .catch(() => {
        if (userRef.current?.uid === activeUser.uid) {
          setCloudSyncState('error');
        }
      });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new SplitshotEngine(
      canvas,
      (snapshot) => {
        setHud(snapshot);
      },
      (ids) => {
        setUnlockedIds(ids);
      },
      (nextCoins) => {
        setCoins(nextCoins);
      },
      (payload) => {
        syncCloudProgression(userRef.current, payload);
      }
    );
    engineRef.current = engine;

    const mpClient = new MultiplayerClient({
      onJoined: (pid) => {
        mpPlayerIdRef.current = pid;
        setMpPlayerId(pid);
        setMpError(null);
      },
      onRoomState: (room) => {
        setMpRoom(room);
      },
      onMatchStart: (arenaId, gameMode) => {
        setMpModalOpen(false);
        setHangarOpen(false);
        setRankModalOpen(false);
        engine.setMultiplayerInputHandler((inp) => mpClient.sendInput(inp));
        engine.startRemoteMatch(mpPlayerIdRef.current, arenaId, gameMode);
      },
      onMatchEnded: () => {
        engine.setMultiplayerInputHandler(undefined);
        engine.stopRemoteMatch();
        setMpModalOpen(true);
      },
      onSnapshot: (snap) => {
        engine.applyRemoteSnapshot(snap);
      },
      onEvent: (ev) => {
        engine.applyRemoteEvent(ev);
      },
      onError: (msg) => {
        setMpError(msg);
      },
      onConnectionChange: (conn) => {
        setMpConnected(conn);
      },
    });
    mpClientRef.current = mpClient;

    return () => {
      mpClient.disconnect();
      mpClientRef.current = null;
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const unsub = subscribeAuth((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAccountError(null);

      if (!nextUser) {
        setCloudSyncState('idle');
        return;
      }

      setCloudSyncState('syncing');
      void loadOrInitPlayerProfile(nextUser, {
        coins: coinsRef.current,
        unlockedIds: unlockedIdsRef.current,
        loadout: loadoutRef.current,
        lifetime: loadLifetimeStats(),
        totalEx: loadTotalEx(),
        usedFreeGearTokens: loadUsedFreeGearTokens(),
        gearState: gearRef.current,
      })
        .then((profile) => {
          if (cancelled || userRef.current?.uid !== nextUser.uid) return;
          setCoins(profile.coins);
          setUnlockedIds(profile.unlockedIds);
          setLoadout(profile.loadout);
          setUsedFreeGearTokens(profile.usedFreeGearTokens);
          setGearState(profile.gearState);
          saveTotalEx(profile.totalEx);
          setConfig((prev) => ({
            ...prev,
            weaponClass: profile.weaponClass,
            abilityType: profile.abilityType,
          }));
          engineRef.current?.setConfig({
            weaponClass: profile.weaponClass,
            abilityType: profile.abilityType,
          });
          engineRef.current?.syncAccountProfile(profile);
          engineRef.current?.syncEx(profile.totalEx);
          engineRef.current?.setPlayerGear(profile.gearState.equipped);
          setCloudSyncState('synced');
        })
        .catch(() => {
          if (cancelled) return;
          setCloudSyncState('error');
          setAccountError('Could not sync cloud profile');
        });
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const handleSignIn = async () => {
    if (accountBusy) return;
    setAccountBusy(true);
    setAccountError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user') && !msg.includes('cancelled-popup-request')) {
        setAccountError('Sign-in failed. Allow popups and try again.');
      }
    } finally {
      setAccountBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (accountBusy) return;
    setAccountBusy(true);
    setAccountError(null);
    try {
      await signOutAccount();
    } catch {
      setAccountError('Could not sign out right now.');
    } finally {
      setAccountBusy(false);
    }
  };

  const pushRoomPrefs = (
    nextLoadout: CustomLoadout,
    nextCfg: MatchConfig,
    nextLifetime: LifetimeStats,
    nextGear?: GearLevels
  ) => {
    if (mpRoom) {
      const rank = getRankInfo(nextLifetime.rankPoints);
      mpClientRef.current?.updateLoadout({
        weaponClass: nextCfg.weaponClass,
        abilityType: nextCfg.abilityType,
        loadout: nextLoadout,
        gear: nextGear ?? gearRef.current.equipped,
        badgeId: nextLifetime.equippedBadge,
        rankTier: rank.current.tier,
      });
    }
  };

  const handleLoadoutChange = (next: CustomLoadout) => {
    setLoadout(next);
    saveLoadout(next);
    engineRef.current?.setLoadout(next);
    const activeLifetime = hudRef.current?.lifetime ?? loadLifetimeStats();
    pushRoomPrefs(next, configRef.current, activeLifetime);
    const activeUser = userRef.current;
    if (activeUser) {
      setCloudSyncState('syncing');
      void savePlayerLoadoutToCloud(activeUser, next, unlockedIdsRef.current, {
        weaponClass: configRef.current.weaponClass,
        abilityType: configRef.current.abilityType,
        equippedBadge: activeLifetime.equippedBadge,
      })
        .then(() => {
          if (userRef.current?.uid === activeUser.uid) {
            setCloudSyncState('synced');
          }
        })
        .catch(() => {
          if (userRef.current?.uid === activeUser.uid) {
            setCloudSyncState('error');
          }
        });
    }
  };

  const handlePurchaseItem = (id: string, category: CustomizationCategory, price: number) => {
    const res = purchaseCustomItem(id, price, coins, unlockedIds);
    if (!res.success) return;
    setCoins(res.nextCoins);
    setUnlockedIds(res.nextUnlocked);
    const nextLoadout = { ...loadout, [category]: id };
    setLoadout(nextLoadout);
    saveLoadout(nextLoadout);
    engineRef.current?.setLoadout(nextLoadout);
    engineRef.current?.syncProgression(res.nextCoins, res.nextUnlocked);
    const activeLifetime = hudRef.current?.lifetime ?? loadLifetimeStats();
    pushRoomPrefs(nextLoadout, configRef.current, activeLifetime);
    syncCloudProgression(userRef.current, {
      coins: res.nextCoins,
      unlockedIds: res.nextUnlocked,
      loadout: nextLoadout,
      lifetime: activeLifetime,
    });
  };

  const handlePurchaseGear = (category: GearCategory, tier: number) => {
    const res = purchaseGearTier(category, tier, coins, gearState);
    if (!res.success) return;
    setCoins(res.nextCoins);
    setGearState(res.nextState);
    engineRef.current?.setPlayerGear(res.nextState.equipped);
    engineRef.current?.syncProgression(res.nextCoins, unlockedIds);
    const activeLifetime = hudRef.current?.lifetime ?? loadLifetimeStats();
    pushRoomPrefs(loadoutRef.current, configRef.current, activeLifetime, res.nextState.equipped);
    syncCloudProgression(userRef.current, {
      coins: res.nextCoins,
      unlockedIds,
      loadout,
      lifetime: activeLifetime,
      totalEx: hudRef.current?.totalEx ?? loadTotalEx(),
      usedFreeGearTokens,
      gearState: res.nextState,
    });
  };

  const handleEquipGear = (category: GearCategory, tier: number) => {
    const nextState = equipGearTier(category, tier, gearState);
    setGearState(nextState);
    engineRef.current?.setPlayerGear(nextState.equipped);
    const activeLifetime = hudRef.current?.lifetime ?? loadLifetimeStats();
    pushRoomPrefs(loadoutRef.current, configRef.current, activeLifetime, nextState.equipped);
    syncCloudProgression(userRef.current, {
      coins,
      unlockedIds,
      loadout,
      lifetime: activeLifetime,
      totalEx: hudRef.current?.totalEx ?? loadTotalEx(),
      usedFreeGearTokens,
      gearState: nextState,
    });
  };

  const handleClaimFreeGear = (category: GearCategory, tier: number) => {
    const levelNow = getLevelInfo(hudRef.current?.totalEx ?? loadTotalEx()).level;
    const status = getFreeGearTokenStatus(levelNow, usedFreeGearTokens);
    if (status.available <= 0) return;
    const res = claimFreeGearTier(category, tier, gearState);
    if (!res.success) return;
    const nextUsed = usedFreeGearTokens + 1;
    setUsedFreeGearTokens(nextUsed);
    saveUsedFreeGearTokens(nextUsed);
    setGearState(res.nextState);
    engineRef.current?.setPlayerGear(res.nextState.equipped);
    const activeLifetime = hudRef.current?.lifetime ?? loadLifetimeStats();
    pushRoomPrefs(loadoutRef.current, configRef.current, activeLifetime, res.nextState.equipped);
    syncCloudProgression(userRef.current, {
      coins,
      unlockedIds,
      loadout,
      lifetime: activeLifetime,
      totalEx: hudRef.current?.totalEx ?? loadTotalEx(),
      usedFreeGearTokens: nextUsed,
      gearState: res.nextState,
    });
  };

  const handleResetAccountData = (scope: ResetScope) => {
    const resetAll = scope === 'all';
    let nextCoins = coinsRef.current;
    let nextUnlocked = new Set<string>(unlockedIdsRef.current);
    let nextLoadout: CustomLoadout = { ...loadoutRef.current };
    let nextLifetime: LifetimeStats = { ...(hudRef.current?.lifetime ?? loadLifetimeStats()) };
    let nextGearState: GearState = {
      owned: { ...gearRef.current.owned },
      equipped: { ...gearRef.current.equipped },
    };
    let shouldSyncCloud = false;

    let nextTotalEx = hudRef.current?.totalEx ?? loadTotalEx();
    let nextUsedTokens = usedFreeGearTokens;

    if (resetAll || scope === 'levels') {
      nextTotalEx = 0;
      nextUsedTokens = 0;
      saveTotalEx(0);
      saveUsedFreeGearTokens(0);
      setUsedFreeGearTokens(0);
      engineRef.current?.syncEx(0);
      shouldSyncCloud = true;
    }

    if (resetAll || scope === 'gear') {
      nextGearState = {
        owned: { ...DEFAULT_GEAR_LEVELS },
        equipped: { ...DEFAULT_GEAR_LEVELS },
      };
      saveGearState(nextGearState);
      setGearState(nextGearState);
      engineRef.current?.setPlayerGear(nextGearState.equipped);
      shouldSyncCloud = true;
    }

    if (resetAll || scope === 'coins') {
      nextCoins = 0;
      saveCoins(0);
      setCoins(0);
      shouldSyncCloud = true;
    }

    if (resetAll || scope === 'hangar') {
      nextUnlocked = new Set<string>(BASIC_STARTER_IDS);
      nextLoadout = { ...DEFAULT_LOADOUT };
      saveUnlockedIds(nextUnlocked);
      saveLoadout(nextLoadout);
      setUnlockedIds(nextUnlocked);
      setLoadout(nextLoadout);
      engineRef.current?.setLoadout(nextLoadout);
      shouldSyncCloud = true;
    }

    if (resetAll || scope === 'stats') {
      nextLifetime = createDefaultLifetimeStats();
      saveLifetimeStatsLocal(nextLifetime);
      shouldSyncCloud = true;
    }

    if (resetAll || scope === 'coins' || scope === 'hangar' || scope === 'stats') {
      engineRef.current?.syncAccountProfile({
        coins: nextCoins,
        unlockedIds: nextUnlocked,
        loadout: nextLoadout,
        lifetime: nextLifetime,
      });
    }

    pushRoomPrefs(nextLoadout, configRef.current, nextLifetime, nextGearState.equipped);

    if (shouldSyncCloud) {
      syncCloudProgression(userRef.current, {
        coins: nextCoins,
        unlockedIds: nextUnlocked,
        loadout: nextLoadout,
        lifetime: nextLifetime,
        totalEx: nextTotalEx,
        usedFreeGearTokens: nextUsedTokens,
        gearState: nextGearState,
      });
    }
  };

  const handleEquipBadge = (badgeId: string) => {
    engineRef.current?.setEquippedBadge(badgeId);
    const activeUser = userRef.current;
    if (activeUser) {
      setCloudSyncState('syncing');
      void savePlayerLoadoutToCloud(activeUser, loadoutRef.current, unlockedIdsRef.current, {
        weaponClass: configRef.current.weaponClass,
        abilityType: configRef.current.abilityType,
        equippedBadge: badgeId,
      })
        .then(() => {
          if (userRef.current?.uid === activeUser.uid) setCloudSyncState('synced');
        })
        .catch(() => {
          if (userRef.current?.uid === activeUser.uid) setCloudSyncState('error');
        });
    }
  };

  const updateConfig = (partial: Partial<MatchConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.setConfig(partial);
      const activeLifetime = hudRef.current?.lifetime ?? loadLifetimeStats();
      pushRoomPrefs(loadoutRef.current, next, activeLifetime);
      if (
        (partial.weaponClass !== undefined || partial.abilityType !== undefined) &&
        userRef.current
      ) {
        void savePlayerLoadoutToCloud(userRef.current, loadoutRef.current, unlockedIdsRef.current, {
          weaponClass: next.weaponClass,
          abilityType: next.abilityType,
          equippedBadge: activeLifetime.equippedBadge,
        });
      }
      return next;
    });
  };

  const handleStart = () => engineRef.current?.startMatch();
  const handleTogglePause = () => {
    if (!hud || hud.isMultiplayer) return;
    engineRef.current?.setPaused(hud.state !== 'PAUSED');
  };
  const handleToggleMute = () => engineRef.current?.toggleMute();
  const handleWatchFinish = () => engineRef.current?.watchFinish();
  const handleReturnTitle = () => {
    if (hud?.isMultiplayer) {
      mpClientRef.current?.leaveRoom();
      engineRef.current?.setMultiplayerInputHandler(undefined);
      engineRef.current?.stopRemoteMatch();
      return;
    }
    engineRef.current?.returnToTitle();
  };
  const handleSkipSplit = () => engineRef.current?.skipSplitCountdown();

  const defaultPilotName =
    user?.displayName || user?.email?.split('@')[0] || 'Pilot';
  const currentLifetime = hud?.lifetime ?? loadLifetimeStats();
  const currentRank = getRankInfo(currentLifetime.rankPoints);
  const currentBadge = getBadgeDef(currentLifetime.equippedBadge);
  const currentLevel = getLevelInfo(hud?.totalEx ?? loadTotalEx());
  const freeGearStatus = getFreeGearTokenStatus(currentLevel.level, usedFreeGearTokens);

  const isPlaying = hud?.state === 'PLAYING';
  const isSplitting = hud?.state === 'ROUND_SPLIT';
  const isSpectating = hud?.state === 'SPECTATING';
  const showActiveChrome = isPlaying || isSplitting || isSpectating || hud?.state === 'PAUSED';

  const playerTeam = hud ? (hud.playerTeamSide === 0 ? hud.teamA : hud.teamB) : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#1b1f26] select-none">
      {/* Live full-viewport vertical arena canvas */}
      <canvas
        ref={canvasRef}
        className={`arena-canvas ${isPlaying && !hangarOpen && !gearShopOpen && !rankModalOpen && !leaderboardOpen && !mpModalOpen ? 'arena-crosshair' : ''}`}
      />

      {/* Minimal top HUD bar */}
      {hud && showActiveChrome && (
        <header className="pointer-events-none fixed inset-x-0 top-0 h-[54px] px-3 sm:px-6 flex items-center justify-between gap-3 z-20">
          {/* Left: Top vs Bottom squad counts, CTF scoreboard, Boss Hunt, or Practice Range title */}
          {hud.gameMode === 'practice' ? (
            <div className="flex items-center gap-2 text-[#F3F4F6] min-w-0">
              <Crosshair className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span className="text-sm font-bold tracking-tight whitespace-nowrap">
                Practice Range
              </span>
              <span className="text-white/25 hidden sm:inline">·</span>
              <span className="text-xs text-white/60 whitespace-nowrap hidden sm:inline">
                Dummies respawn · No EX or Fordite
              </span>
            </div>
          ) : hud.gameMode === 'boss' ? (
            <div className="flex items-center gap-2 text-[#F3F4F6] min-w-0">
              <Skull className="w-4 h-4 text-[#F04E37] shrink-0" />
              <span className="text-sm font-bold tracking-tight whitespace-nowrap">
                Boss Hunt
              </span>
              {hud.bossHud && (
                <>
                  <span className="text-white/25 hidden sm:inline">·</span>
                  <span className="text-xs font-semibold text-[#FBBF24] whitespace-nowrap truncate hidden sm:inline">
                    {hud.bossHud.name} · Protect your Boss
                  </span>
                </>
              )}
              <span className="text-white/25 hidden md:inline">·</span>
              <span className="text-xs font-medium text-white/55 whitespace-nowrap hidden md:inline">
                {hud.currentArenaName}
              </span>
            </div>
          ) : hud.gameMode === 'ctf' ? (
            <>
              <div className="flex items-center gap-2.5 sm:gap-3.5 text-[#F3F4F6] min-w-0">
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <TeamGlyph symbol={hud.teamA.symbol} color={hud.teamA.color} size={13} />
                  <span className="text-xs font-medium text-white/80 hidden sm:inline">
                    {hud.teamA.name}
                  </span>
                  <span className="font-mono-num text-base font-bold leading-none">
                    {hud.teamAScore}
                    <span className="text-[11px] font-normal text-white/45">/{hud.ctfTargetScore}</span>
                  </span>
                </div>

                <span className="text-white/30 text-xs font-medium">vs</span>

                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="font-mono-num text-base font-bold leading-none">
                    {hud.teamBScore}
                    <span className="text-[11px] font-normal text-white/45">/{hud.ctfTargetScore}</span>
                  </span>
                  <span className="text-xs font-medium text-white/80 hidden sm:inline">
                    {hud.teamB.name}
                  </span>
                  <TeamGlyph symbol={hud.teamB.symbol} color={hud.teamB.color} size={13} />
                </div>

                <span className="text-white/25 hidden md:inline">·</span>
                <span className="text-xs font-medium text-white/60 whitespace-nowrap hidden md:inline">
                  CTF · {hud.currentArenaName}
                </span>
              </div>

              {/* Center: Live Flag Statuses (+5 Base, +1 Mid, +5 Enemy) */}
              <div className="hidden lg:flex items-center gap-2 text-[11px] text-white/80 whitespace-nowrap bg-[#14171c]/70 backdrop-blur-sm px-3 py-1 rounded-lg border border-white/10">
                {hud.flags.map((f) => {
                  const color =
                    f.ownerTeam === null
                      ? '#F59E0B'
                      : f.ownerTeam === 0
                        ? hud.teamA.color
                        : hud.teamB.color;
                  const label =
                    f.ownerTeam === null
                      ? 'Mid +1'
                      : f.ownerTeam === hud.playerTeamSide
                        ? 'Your +5'
                        : 'Enemy +5';
                  const st =
                    f.status === 'home'
                      ? 'Base'
                      : f.status === 'carried'
                        ? 'Taken'
                        : 'Dropped';
                  return (
                    <div key={f.id} className="flex items-center gap-1 px-1.5">
                      <Flag className="w-3 h-3 shrink-0" style={{ color }} />
                      <span className="font-semibold">{label}</span>
                      <span className="text-white/50">· {st}</span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 sm:gap-3.5 text-[#F3F4F6] min-w-0">
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <TeamGlyph symbol={hud.teamA.symbol} color={hud.teamA.color} size={13} />
                  <span className="text-xs font-medium text-white/80 hidden sm:inline">
                    {hud.teamA.name}
                  </span>
                  <span className="font-mono-num text-base font-semibold leading-none">
                    {hud.teamAAlive}
                  </span>
                </div>

                <span className="text-white/30 text-xs font-medium">vs</span>

                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="font-mono-num text-base font-semibold leading-none">
                    {hud.teamBAlive}
                  </span>
                  <span className="text-xs font-medium text-white/80 hidden sm:inline">
                    {hud.teamB.name}
                  </span>
                  <TeamGlyph symbol={hud.teamB.symbol} color={hud.teamB.color} size={13} />
                </div>

                <span className="text-white/25 hidden sm:inline">·</span>
                <span className="text-xs font-medium text-white/75 whitespace-nowrap hidden sm:inline">
                  {hud.aliveTotal <= 2 && hud.teamAAlive === 1 && hud.teamBAlive === 1
                    ? 'Final Duel'
                    : `Round ${hud.round}`}
                </span>
                <span className="text-white/25 hidden md:inline">·</span>
                <span className="text-xs font-medium text-white/55 whitespace-nowrap hidden md:inline">
                  {hud.currentArenaName}
                </span>
              </div>

              {/* Center: Compact shrinking bracket chain */}
              <div className="hidden md:flex items-center gap-1.5 text-xs text-white/60 whitespace-nowrap">
                {hud.bracket.map((b, idx) => {
                  const isCurrent = idx === hud.bracket.length - 1;
                  return (
                    <div key={b.round} className="flex items-center gap-1.5">
                      {idx > 0 && <span className="text-white/25">→</span>}
                      <span
                        className={`font-mono-num ${
                          isCurrent ? 'text-white font-semibold' : 'text-white/45'
                        }`}
                      >
                        {b.teamACount}v{b.teamBCount}
                      </span>
                    </div>
                  );
                })}
                <span className="text-white/25">→</span>
                <span className="font-mono-num text-white/35">1</span>
              </div>
            </>
          )}

          {/* Right: Fordite, Splats & quiet controls */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {!isSpectating && (
              <div className="flex items-center gap-2 mr-1">
                <span className="text-xs text-[#38BDF8] whitespace-nowrap font-mono-num font-semibold">
                  Lv.{hud.playerLevel}
                </span>
                <span className="text-xs text-white/70 whitespace-nowrap flex items-center gap-1 font-mono-num">
                  <Gem className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <strong className="text-white">{hud.coins.toLocaleString()}</strong>
                  <span className="hidden sm:inline text-white/60">Fordite</span>
                </span>
              </div>
            )}
            {isSpectating ? (
              <span className="text-xs text-white/70 whitespace-nowrap mr-1 hidden sm:inline">
                Watching finish
              </span>
            ) : (
              <span className="text-xs text-white/70 whitespace-nowrap mr-1">
                Splats <strong className="font-mono-num text-white ml-0.5">{hud.playerElims}</strong>
              </span>
            )}

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="h-9 w-9 flex items-center justify-center rounded-md text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {isSpectating && !hud.isMultiplayer ? (
              <button
                type="button"
                onClick={handleStart}
                className="h-9 px-3 rounded-md bg-white text-[#14171c] text-xs font-semibold hover:bg-white/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Play Again
              </button>
            ) : hud.isMultiplayer ? (
              <button
                type="button"
                onClick={handleReturnTitle}
                className="h-9 px-3 rounded-md bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Leave Room
              </button>
            ) : (
              <button
                type="button"
                onClick={handleTogglePause}
                aria-label={hud.state === 'PAUSED' ? 'Resume' : 'Pause'}
                className="h-9 w-9 flex items-center justify-center rounded-md text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                {hud.state === 'PAUSED' ? (
                  <Play className="w-4 h-4" />
                ) : (
                  <Pause className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Carrying Flag Banner */}
      {hud && isPlaying && hud.gameMode === 'ctf' && hud.playerCarryingFlagId && (
        <div className="pointer-events-none fixed inset-x-0 top-[56px] flex justify-center z-20 px-4">
          <div className="bg-[#14171c]/88 backdrop-blur-md text-white px-4 py-1.5 rounded-xl border border-amber-400/50 shadow-lg flex items-center gap-2 text-xs font-bold">
            <Flag className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>
              Carrying {hud.playerCarryingFlagId === 'mid' ? 'Mid Flag (+1 pt)' : 'Enemy Flag (+5 pts)'} — Bring it back to your team&apos;s flag!
            </span>
          </div>
        </div>
      )}

      {/* Boss Hunt Dual Boss Leaders Health & Shield Banner */}
      {hud && isPlaying && hud.gameMode === 'boss' && hud.bossHud && (
        <div className="pointer-events-none fixed inset-x-0 top-[56px] flex justify-center z-20 px-3">
          <div className="w-full max-w-[660px] bg-[#14171c]/88 backdrop-blur-md text-white px-3.5 py-2.5 rounded-xl border border-white/15 shadow-2xl space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 text-white/80 font-semibold">
                <Skull className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                <span>First Boss Leader down loses</span>
              </div>
              <span className="font-mono-num text-[#F59E0B] font-bold">
                Win Bounty +{hud.bossHud.rewardCoins}F
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'ally', tag: 'ALLY BOSS', leader: hud.bossHud.allyBoss },
                  { key: 'enemy', tag: 'ENEMY BOSS', leader: hud.bossHud.enemyBoss },
                ] as const
              ).map(({ key, tag, leader }) => (
                <div
                  key={key}
                  className="rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-1.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: leader.color }}
                      />
                      <span className="font-bold truncate">{leader.name}</span>
                      <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-white/10 text-white/85 shrink-0">
                        {tag}
                      </span>
                    </div>
                    <span className="font-mono-num text-[10px] text-white/70 shrink-0">
                      P{leader.phase}
                      {leader.minionsAlive > 0 ? ` · ${leader.minionsAlive}G` : ''}
                    </span>
                  </div>

                  {leader.shield > 0 && (
                    <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full bg-[#38BDF8] rounded-full transition-[width] duration-75"
                        style={{
                          width: `${Math.min(100, (leader.shield / Math.max(1, leader.maxShield)) * 100)}%`,
                        }}
                      />
                    </div>
                  )}

                  <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-75"
                      style={{
                        backgroundColor: leader.color,
                        width: `${Math.max(0, Math.min(100, (leader.hp / Math.max(1, leader.maxHp)) * 100))}%`,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-white/65 font-mono-num">
                    <span>{leader.alive ? 'Leader Active' : 'Leader Fallen'}</span>
                    <span>
                      {leader.hp.toLocaleString()} / {leader.maxHp.toLocaleString()} HP
                      {leader.shield > 0 ? ` (+${leader.shield.toLocaleString()})` : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Floating Practice Range Controls & Live Telemetry */}
      {hud && isPlaying && hud.gameMode === 'practice' && !gearShopOpen && (
        <div className="pointer-events-auto fixed left-3 top-[62px] z-20 w-[248px] rounded-xl bg-[#14171c]/88 backdrop-blur-md border border-white/12 text-white p-3 shadow-2xl space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 font-mono-num">
            <div className="rounded-lg bg-white/[0.06] px-2 py-1.5">
              <div className="text-[10px] text-white/50">Last Hit</div>
              <div className="text-sm font-bold text-[#F59E0B]">{hud.practiceLastHit}</div>
            </div>
            <div className="rounded-lg bg-white/[0.06] px-2 py-1.5">
              <div className="text-[10px] text-white/50">3s DPS</div>
              <div className="text-sm font-bold text-[#38BDF8]">{hud.practiceDps}</div>
            </div>
            <div className="rounded-lg bg-white/[0.06] px-2 py-1.5">
              <div className="text-[10px] text-white/50">Total Dmg</div>
              <div className="text-sm font-bold text-white">{hud.practiceTotalDamage.toLocaleString()}</div>
            </div>
            <div className="rounded-lg bg-white/[0.06] px-2 py-1.5">
              <div className="text-[10px] text-white/50">Splats</div>
              <div className="text-sm font-bold text-[#34D399]">{hud.practiceSplats}</div>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-white/55 mb-1">Weapon</div>
            <div className="grid grid-cols-2 gap-1">
              {WEAPON_LIST.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => updateConfig({ weaponClass: w.id })}
                  className={`py-1 px-1.5 text-[10px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    hud.playerWeaponClass === w.id
                      ? 'bg-white text-[#14171c]'
                      : 'bg-white/10 text-white/75 hover:bg-white/20'
                  }`}
                >
                  {w.id === 'blaster'
                    ? 'Pulse'
                    : w.id === 'scatter'
                      ? 'Scatter'
                      : w.id === 'rail'
                        ? 'Rail'
                        : 'Twin Hose'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-white/55 mb-1">
              Ability {hud.playerWeaponClass === 'rail' ? '(Rail AoE active)' : ''}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {ABILITY_LIST.map((ab) => {
                const locked = hud.playerWeaponClass === 'rail';
                return (
                  <button
                    key={ab.id}
                    type="button"
                    disabled={locked}
                    onClick={() => updateConfig({ abilityType: ab.id })}
                    className={`py-1 px-1 text-[10px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                      locked
                        ? 'bg-white/5 text-white/30 cursor-not-allowed'
                        : hud.playerAbilityType === ab.id
                        ? 'bg-[#38BDF8] text-[#0b1220] cursor-pointer'
                        : 'bg-white/10 text-white/75 hover:bg-white/20 cursor-pointer'
                    }`}
                  >
                    {ab.id === 'paint_bomb' ? 'Bomb' : ab.id === 'emp_pulse' ? 'EMP' : 'Aegis'}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[10px] font-semibold text-white/55 mb-1">
              <span>Dummy HP</span>
              <span className="font-mono-num text-white/80">{hud.practiceDummyHp.toLocaleString()}</span>
            </div>
            <div className="grid grid-cols-3 gap-1 font-mono-num">
              {([500, 1000, 3000, 5000, 10000, 25000] as const).map((hp) => (
                <button
                  key={hp}
                  type="button"
                  onClick={() => engineRef.current?.setPracticeDummyHp(hp)}
                  className={`py-1 px-1 text-[10px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    hud.practiceDummyHp === hp
                      ? 'bg-[#F59E0B] text-[#14171c]'
                      : 'bg-white/10 text-white/75 hover:bg-white/20'
                  }`}
                >
                  {hp >= 1000 ? `${hp / 1000}K` : hp}
                </button>
              ))}
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => engineRef.current?.setPracticeSparring(!hud.practiceSparring)}
              className={`w-full py-1.5 px-2.5 rounded-md text-[10px] font-bold transition-colors flex items-center justify-between cursor-pointer ${
                hud.practiceSparring
                  ? 'bg-[#F04E37] text-white'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              <span>Sparring Bot</span>
              <span className="font-mono-num uppercase">{hud.practiceSparring ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/10">
            <button
              type="button"
              onClick={() => engineRef.current?.resetPracticeStats()}
              className="py-1.5 px-2 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white transition-colors cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setGearShopOpen(true)}
              className="py-1.5 px-2 rounded-md bg-[#F59E0B] hover:bg-[#FBBF24] text-[10px] font-bold text-[#14171c] transition-colors cursor-pointer"
            >
              Gear
            </button>
            <button
              type="button"
              onClick={handleReturnTitle}
              className="py-1.5 px-2 rounded-md bg-white/10 hover:bg-rose-500/80 text-[10px] font-semibold text-white transition-colors cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Quiet kill feed */}
      {hud && (isPlaying || isSpectating) && hud.killFeed.length > 0 && (
        <div className="pointer-events-none fixed right-3 sm:right-6 top-[62px] flex flex-col items-end gap-1 z-10">
          {hud.killFeed.map((item) => (
            <div
              key={item.id}
              className={`text-[11px] px-2 py-0.5 rounded bg-[#15181e]/75 backdrop-blur-sm text-white/90 whitespace-nowrap flex items-center gap-1.5 ${
                item.isPlayerInvolved ? 'font-semibold' : 'font-normal'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: item.attackerColor }}
              />
              <span>{item.attacker}</span>
              <span className="text-white/40">→</span>
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: item.victimColor }}
              />
              <span className="text-white/80">{item.victim}</span>
            </div>
          ))}
        </div>
      )}

      {/* Round Winner Banner */}
      {hud &&
        (isPlaying || isSpectating) &&
        hud.roundWinnerSide !== null &&
        (hud.teamAAlive === 0 || hud.teamBAlive === 0) && (
          <div className="pointer-events-none fixed inset-x-0 top-1/2 -translate-y-1/2 flex justify-center z-20 px-4">
            <div className="bg-[#F6F5F1]/95 backdrop-blur-md text-[#161A20] px-7 py-4 rounded-xl shadow-2xl border border-black/10 text-center">
              <div className="font-display text-3xl md:text-4xl font-extrabold tracking-tight leading-none">
                {hud.aliveTotal === 1 ? 'Champion Decided' : 'Round Cleared'}
              </div>
              <div className="mt-1.5 text-sm font-medium text-[#4B5563]">
                {hud.roundWinnerLabel}
              </div>
            </div>
          </div>
        )}

      {/* Touch thumb controls for portrait mobile screens */}
      {hud && isPlaying && hud.playerAlive && isTouchDevice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[66px] px-5 flex items-end justify-between z-20">
          {/* Left Virtual Move Joystick */}
          <div
            className="pointer-events-auto w-24 h-24 rounded-full bg-white/10 border border-white/20 backdrop-blur-xs relative flex items-center justify-center touch-none"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = e.currentTarget.getBoundingClientRect();
              stickOriginRef.current = {
                x: rect.left + rect.width * 0.5,
                y: rect.top + rect.height * 0.5,
              };
            }}
            onPointerMove={(e) => {
              if (!stickOriginRef.current) return;
              const dx = e.clientX - stickOriginRef.current.x;
              const dy = e.clientY - stickOriginRef.current.y;
              const maxR = 32;
              const dist = Math.hypot(dx, dy);
              const clamped = dist > maxR ? maxR / dist : 1;
              const nx = (dx * clamped) / maxR;
              const ny = (dy * clamped) / maxR;
              setStickOffset({ x: dx * clamped, y: dy * clamped });
              engineRef.current?.setVirtualMove(nx, ny);
            }}
            onPointerUp={() => {
              stickOriginRef.current = null;
              setStickOffset({ x: 0, y: 0 });
              engineRef.current?.setVirtualMove(0, 0);
            }}
            onPointerCancel={() => {
              stickOriginRef.current = null;
              setStickOffset({ x: 0, y: 0 });
              engineRef.current?.setVirtualMove(0, 0);
            }}
          >
            <div
              className="w-10 h-10 rounded-full bg-white/75 shadow"
              style={{
                transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
              }}
            />
          </div>

          {/* Right Fire, Ability & Dash Touch Buttons */}
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              onPointerDown={() => engineRef.current?.triggerPlayerAbility()}
              className={`w-14 h-14 rounded-full border text-white text-[11px] font-semibold active:scale-95 flex flex-col items-center justify-center ${
                hud.playerWeaponClass === 'rail'
                  ? hud.playerAbilityReady
                    ? 'bg-[#F59E0B]/35 border-[#F59E0B] text-[#FEF3C7]'
                    : 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FDE68A] opacity-70'
                  : hud.playerAbilityReady
                  ? 'bg-[#38BDF8]/30 border-[#38BDF8]'
                  : 'bg-white/10 border-white/20 opacity-60'
              }`}
            >
              <span className="text-[10px] leading-tight font-bold">
                {hud.playerWeaponClass === 'rail'
                  ? 'Rail AoE'
                  : hud.playerAbilityType === 'paint_bomb'
                    ? 'Bomb'
                    : hud.playerAbilityType === 'emp_pulse'
                      ? 'EMP'
                      : 'Aegis'}
              </span>
              {!hud.playerAbilityReady && (
                <span className="text-[9px] font-mono-num opacity-90">
                  {Math.ceil(hud.playerAbilityCooldown)}s
                </span>
              )}
            </button>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.triggerPlayerDash()}
              className="w-14 h-14 rounded-full bg-white/15 border border-white/25 text-white text-xs font-semibold active:scale-95"
            >
              Dash
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setVirtualFire(true);
              }}
              onPointerUp={() => engineRef.current?.setVirtualFire(false)}
              onPointerCancel={() => engineRef.current?.setVirtualFire(false)}
              className="w-18 h-18 rounded-full text-white text-xs font-bold shadow-lg active:scale-95"
              style={{ backgroundColor: playerTeam?.color || '#1D63ED' }}
            >
              Fire
            </button>
          </div>
        </div>
      )}

      {/* Minimal bottom player HUD bar */}
      {hud && isPlaying && hud.playerAlive && playerTeam && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-0 h-[58px] px-3 sm:px-6 flex items-center justify-between gap-4 z-20">
          <div className="hidden md:flex items-center gap-2 text-xs text-white/60 whitespace-nowrap">
            <TeamGlyph symbol={playerTeam.symbol} color={playerTeam.color} size={12} />
            <span className="font-medium text-white/85">{playerTeam.name} Squad</span>
            <span className="text-white/25">·</span>
            <span>{hud.currentArenaName}</span>
            {hud.playerTurfState === 'friendly' && (
              <>
                <span className="text-white/25">·</span>
                <span className="text-[#34D399] font-semibold">Turf +Speed</span>
              </>
            )}
            {hud.playerTurfState === 'enemy' && (
              <>
                <span className="text-white/25">·</span>
                <span className="text-[#FBBF24] font-semibold">Enemy Turf</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3.5 sm:gap-5 mx-auto md:mx-0">
            <div className="w-[92px] sm:w-[122px]">
              <div className="flex items-baseline justify-between text-[11px] mb-1">
                <span className="text-white/60 font-medium">Armor</span>
                <span className="font-mono-num text-white font-semibold">
                  {hud.playerHp}
                  {hud.playerShield > 0 && (
                    <span className="text-[#38BDF8] ml-1">+{hud.playerShield}</span>
                  )}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/15 overflow-hidden relative">
                <div
                  className="h-full rounded-full transition-[width] duration-100"
                  style={{
                    width: `${(hud.playerHp / hud.playerMaxHp) * 100}%`,
                    backgroundColor: hud.playerHp > hud.playerMaxHp * 0.35 ? playerTeam.color : '#E03E2D',
                  }}
                />
                {hud.playerShield > 0 && (
                  <div
                    className="absolute inset-y-0 left-0 bg-[#38BDF8]/80 rounded-full transition-[width] duration-100"
                    style={{ width: `${Math.min(100, (hud.playerShield / 500) * 100)}%` }}
                  />
                )}
              </div>
            </div>

            <div className="w-[92px] sm:w-[118px]">
              <div className="flex items-baseline justify-between text-[11px] mb-1">
                <span className="text-white/60 font-medium">
                  {hud.playerOverdriveActive
                    ? 'Overdrive'
                    : hud.playerReloading
                      ? 'Pressurizing'
                      : 'Paint'}
                </span>
                <span className="font-mono-num text-white font-semibold">
                  {hud.playerReloading
                    ? `${Math.round(hud.playerReloadProgress * 100)}%`
                    : `${hud.playerAmmo}/${hud.playerMaxAmmo}`}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-75"
                  style={{
                    width: `${
                      hud.playerReloading
                        ? hud.playerReloadProgress * 100
                        : (hud.playerAmmo / hud.playerMaxAmmo) * 100
                    }%`,
                    backgroundColor: hud.playerOverdriveActive
                      ? '#EF4444'
                      : hud.playerReloading
                        ? '#E5E7EB'
                        : playerTeam.color,
                  }}
                />
              </div>
            </div>

            <div className="w-[66px] sm:w-[82px]">
              <div className="flex items-baseline justify-between text-[11px] mb-1">
                <span className="text-white/60 font-medium">Dash</span>
                <span className="text-white font-semibold">
                  {hud.playerDashReady ? 'Ready' : '...'}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-75"
                  style={{
                    width: `${hud.playerDashProgress * 100}%`,
                    opacity: hud.playerDashReady ? 0.95 : 0.45,
                  }}
                />
              </div>
            </div>

            <div className="w-[96px] sm:w-[116px]">
              <div className="flex items-baseline justify-between text-[11px] mb-1">
                <span className="text-white/60 font-medium">
                  {hud.playerWeaponClass === 'rail'
                    ? 'RMB · AoE'
                    : `RMB · ${
                        hud.playerAbilityType === 'paint_bomb'
                          ? 'Bomb'
                          : hud.playerAbilityType === 'emp_pulse'
                            ? 'EMP'
                            : 'Aegis'
                      }`}
                </span>
                <span
                  className={
                    hud.playerWeaponClass === 'rail'
                      ? 'text-[#F59E0B] font-semibold font-mono-num'
                      : 'text-[#38BDF8] font-semibold font-mono-num'
                  }
                >
                  {hud.playerAbilityReady
                    ? 'Ready'
                    : `${Math.ceil(hud.playerAbilityCooldown)}s`}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-75 ${
                    hud.playerWeaponClass === 'rail' ? 'bg-[#F59E0B]' : 'bg-[#38BDF8]'
                  }`}
                  style={{
                    width: `${hud.playerAbilityProgress * 100}%`,
                    opacity: hud.playerAbilityReady ? 0.98 : 0.5,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 text-xs whitespace-nowrap shrink-0">
            {hud.playerEmpSlowed && <span className="text-[#38BDF8] font-semibold">EMP Slowed</span>}
            {hud.playerTurfState === 'friendly' && (
              <span className="text-[#34D399] font-semibold md:hidden">Turf +</span>
            )}
            {hud.playerTurfState === 'enemy' && (
              <span className="text-[#FBBF24] font-semibold md:hidden">Turf -</span>
            )}
            {hud.playerScatterActive && <span className="text-[#F59E0B] font-semibold">3-Shot</span>}
            {hud.playerOverdriveActive && <span className="text-[#EF4444] font-semibold">Overdrive</span>}
            {hud.playerTurboActive && <span className="text-[#10B981] font-semibold">Turbo</span>}
            {!hud.playerScatterActive && !hud.playerOverdriveActive && !hud.playerTurboActive && !hud.playerEmpSlowed && (
              <span className="hidden xl:inline text-white/45">WASD · LMB · RMB/E · Space · R</span>
            )}

            {authReady && (
              <div className="pointer-events-auto hidden sm:flex items-center gap-1.5 pl-2 border-l border-white/15">
                {user ? (
                  <>
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'Account'}
                        referrerPolicy="no-referrer"
                        className="w-5 h-5 rounded-full object-cover border border-white/25"
                      />
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-white/15 text-white text-[10px] font-bold flex items-center justify-center">
                        {(user.displayName || user.email || 'P').charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="max-w-[96px] truncate text-[11px] font-medium text-white/85">
                      {user.displayName || user.email?.split('@')[0]}
                    </span>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSignIn()}
                    disabled={accountBusy}
                    className="h-7 px-2.5 rounded-md bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <LogIn className="w-3 h-3" />
                    Sign in
                  </button>
                )}
              </div>
            )}
          </div>
        </footer>
      )}

      {/* Team Split Transition Overlay */}
      {hud && isSplitting && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-30 px-4 pb-14">
          <div className="pointer-events-auto bg-[#F6F5F1]/94 backdrop-blur-md text-[#161A20] rounded-2xl px-7 py-6 shadow-2xl border border-black/10 max-w-md w-full text-center">
            <div className="text-xs font-medium text-[#5B6472] tracking-wide">
              {hud.splitSubline}
            </div>
            <h2 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none text-[#161A20]">
              {hud.splitHeadline}
            </h2>

            <div className="mt-5 flex items-center justify-center gap-5">
              <div className="flex items-center gap-2">
                <TeamGlyph symbol={hud.teamA.symbol} color={hud.teamA.color} size={16} />
                <div className="text-left leading-tight">
                  <div className="text-sm font-bold">{hud.teamA.name}</div>
                  <div className="text-xs text-[#5B6472] font-mono-num">
                    {hud.teamAAlive} {hud.teamAAlive === 1 ? 'drone' : 'drones'}
                    {hud.playerTeamSide === 0 ? ' · You' : ''}
                  </div>
                </div>
              </div>

              <span className="font-display text-xl font-bold text-[#9CA3AF]">vs</span>

              <div className="flex items-center gap-2">
                <TeamGlyph symbol={hud.teamB.symbol} color={hud.teamB.color} size={16} />
                <div className="text-left leading-tight">
                  <div className="text-sm font-bold">{hud.teamB.name}</div>
                  <div className="text-xs text-[#5B6472] font-mono-num">
                    {hud.teamBAlive} {hud.teamBAlive === 1 ? 'drone' : 'drones'}
                    {hud.playerTeamSide === 1 ? ' · You' : ''}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-center gap-4">
              <span className="font-display text-3xl font-extrabold font-mono-num text-[#161A20]">
                {hud.splitCountdown}
              </span>
              <button
                type="button"
                onClick={handleSkipSplit}
                className="px-4 py-1.5 rounded-md text-xs font-semibold text-[#374151] hover:text-[#111827] hover:bg-black/5 transition-colors cursor-pointer"
              >
                Skip
              </button>
            </div>

            {hud.recentExEarned > 0 && (
              <div className="mt-4 pt-3 border-t border-black/10 text-left space-y-1.5">
                <div className="text-xs font-semibold text-[#161A20] flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[#1D63ED]">
                    <Zap className="w-3.5 h-3.5" />
                    Round Win · +{hud.recentExEarned} EX
                  </span>
                  <span className="font-mono-num text-[11px] text-[#4B5563]">
                    Lv.{currentLevel.level} ({currentLevel.exInLevel}/{currentLevel.exPerLevel} EX)
                  </span>
                </div>
                {hud.recentLeveledUp && (
                  <div className="text-[11px] font-bold text-[#047857] uppercase tracking-wide">
                    Level Up! Reached Lv.{currentLevel.level}
                    {currentLevel.level % 10 === 0 ? ' · +1 Free Gear Unlock!' : ''}
                  </div>
                )}
                <div className="h-1.5 w-full bg-black/[0.08] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1D63ED] rounded-full transition-[width] duration-150"
                    style={{ width: `${Math.round(currentLevel.progress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="mt-4 h-1 w-full bg-black/[0.08] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#161A20] rounded-full transition-[width] duration-75"
                style={{ width: `${Math.round(hud.splitTimerRatio * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Compact split banner while spectating */}
      {hud && isSpectating && hud.splitTimerRatio > 0 && hud.splitTimerRatio < 0.99 && (
        <div className="pointer-events-none fixed inset-x-0 top-[64px] flex justify-center z-20 px-4">
          <div className="pointer-events-auto bg-[#F6F5F1]/94 backdrop-blur-md text-[#161A20] rounded-xl px-5 py-2.5 shadow-lg border border-black/10 flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <TeamGlyph symbol={hud.teamA.symbol} color={hud.teamA.color} size={13} />
              <span className="font-display text-lg font-extrabold tracking-tight">
                {hud.splitHeadline}
              </span>
              <TeamGlyph symbol={hud.teamB.symbol} color={hud.teamB.color} size={13} />
            </div>
            <button
              type="button"
              onClick={handleSkipSplit}
              className="text-xs font-semibold text-[#4B5563] hover:text-[#111827] cursor-pointer"
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Title Menu Overlay */}
      {hud && hud.state === 'TITLE_MENU' && !hangarOpen && !gearShopOpen && !rankModalOpen && !leaderboardOpen && !mpModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center z-30 p-3 sm:p-4 pb-16 bg-[#14171c]/28 overflow-y-auto">
          {/* Top Right Game Guide Button */}
          <button
            type="button"
            onClick={() => setGameGuideOpen(true)}
            className="absolute top-4 right-4 sm:top-6 sm:right-6 px-3.5 py-2 bg-[#F6F5F1]/96 hover:bg-white text-[#14171C] font-semibold text-xs rounded-xl border border-black/10 shadow-lg flex items-center gap-2 cursor-pointer z-40 transition"
          >
            <BookOpen className="w-4 h-4 text-[#F59E0B]" />
            <span>Game Guide</span>
          </button>

          {/* Game Guide Modal */}
          {gameGuideOpen && (
            <div className="fixed inset-0 flex items-center justify-center z-50 p-4 bg-black/40 backdrop-blur-sm">
              <div className="bg-[#F6F5F1] text-[#161A20] rounded-2xl p-6 max-w-xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-black/15 relative">
                <button
                  type="button"
                  onClick={() => setGameGuideOpen(false)}
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-black/5 hover:bg-black/10 flex items-center justify-center text-[#14171C] font-bold cursor-pointer transition"
                >
                  ✕
                </button>
                <div className="flex items-center gap-2.5 mb-4 pb-2 border-b border-black/10 pr-8">
                  <BookOpen className="w-5 h-5 text-[#F59E0B]" />
                  <h2 className="font-display font-bold text-base text-[#14171C]">Splitshot Universe & Guide</h2>
                </div>
                <div className="space-y-4 text-xs leading-relaxed text-[#4B5563]">
                  {GAME_LORE_PARAGRAPHS.map((p, idx) => (
                    <p key={idx}>
                      <strong className="text-[#14171C]">0{idx + 1}.</strong> {p}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="bg-[#F6F5F1]/96 backdrop-blur-md text-[#161A20] rounded-2xl p-5 sm:p-7 max-w-[560px] w-full shadow-2xl border border-black/10 my-auto">
            <div className="flex items-baseline justify-between gap-3">
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[0.95] text-[#14171C]">
                Splitshot
              </h1>
              <div className="flex flex-col items-end gap-1">
                <div className="text-xs font-semibold text-[#4B5563] font-mono-num flex items-center gap-2">
                  <span className="text-[#1D63ED] font-bold">Lv.{currentLevel.level}</span>
                  <span className="text-[#9CA3AF]">·</span>
                  <span className="flex items-center gap-1">
                    <Gem className="w-3.5 h-3.5 text-[#F59E0B]" />
                    {coins.toLocaleString()} Fordite
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-num text-[#6B7280]">
                  <div className="w-20 h-1.5 rounded-full bg-black/[0.08] overflow-hidden">
                    <div
                      className="h-full bg-[#1D63ED] rounded-full transition-[width] duration-150"
                      style={{ width: `${Math.round(currentLevel.progress * 100)}%` }}
                    />
                  </div>
                  <span>
                    {currentLevel.isMaxLevel
                      ? 'MAX'
                      : `${currentLevel.exInLevel}/${currentLevel.exPerLevel} EX`}
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#4B5563]">
              {config.gameMode === 'practice'
                ? 'Open-arena firing range with customizable Dummy HP and optional Sparring Bot. Practice earns no EX or Fordite.'
                : config.gameMode === 'boss'
                  ? 'Team Boss Battle! Each squad is led by a multi-phase Boss Leader — protect yours while destroying the enemy boss first to earn 95–120 Fordite.'
                  : config.gameMode === 'ctf'
                    ? '4x bigger battlefield! Grab the mid flag (+1) or enemy base flag (+5) and return it to your team flag. First squad to 50 wins — KO sends you back to base.'
                    : 'Outpaint and splat rivals across dynamic maps with sliding cover and boost pads. Survive every team split until one drone stands.'}
            </p>

            {/* Setup Controls */}
            <div className="mt-4 space-y-3">
              <div>
                <div className="text-[11px] font-semibold text-[#4B5563] mb-1">Game Mode</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-black/[0.06] rounded-lg">
                  {(
                    [
                      { id: 'splits', label: 'Splitshot', sub: 'Team splits' },
                      { id: 'ctf', label: 'Capture Flag', sub: '4x · First to 50' },
                      { id: 'boss', label: 'Boss Hunt', sub: '2 Bosses · ~100F' },
                      { id: 'practice', label: 'Practice', sub: 'No EX/Fordite · DPS' },
                    ] as Array<{ id: GameMode; label: string; sub: string }>
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => updateConfig({ gameMode: mode.id })}
                      className={`py-1.5 px-2 text-left rounded-md transition-colors cursor-pointer ${
                        config.gameMode === mode.id
                          ? 'bg-white text-[#14171C] shadow-sm'
                          : 'text-[#5B6472] hover:text-[#14171C]'
                      }`}
                    >
                      <div className="text-xs font-bold flex items-center gap-1 truncate">
                        {mode.id === 'ctf' && <Flag className="w-3 h-3 text-[#F59E0B] shrink-0" />}
                        {mode.id === 'boss' && <Skull className="w-3 h-3 text-[#DC2626] shrink-0" />}
                        {mode.id === 'practice' && <Crosshair className="w-3 h-3 text-[#0284C7] shrink-0" />}
                        <span className="truncate">{mode.label}</span>
                      </div>
                      <div className="text-[10px] opacity-75 truncate">{mode.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {config.gameMode === 'boss' && (
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#4B5563] mb-1">
                    <span>Boss Leaders (1 per Team)</span>
                    <span className="text-[10px] text-[#DC2626] font-bold">First Boss Down Loses</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {BOSS_LIST.map((b) => {
                      const active = (config.bossId ?? 'colossus') === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => updateConfig({ bossId: b.id as BossId })}
                          className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                            active
                              ? 'bg-[#181C22] text-white border-[#181C22] shadow-sm'
                              : 'bg-white/80 hover:bg-white border-black/10 text-[#161A20]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold truncate">{b.name}</span>
                            <span className="font-mono-num text-[10px] font-extrabold text-[#F59E0B] shrink-0">
                              +{b.rewardCoins}F
                            </span>
                          </div>
                          <div
                            className={`text-[10px] font-semibold mt-0.5 flex items-center justify-between ${
                              active ? 'text-rose-300' : 'text-[#DC2626]'
                            }`}
                          >
                            <span>{b.difficultyLabel}</span>
                            <span className="font-mono-num opacity-85">
                              {b.bossHp.toLocaleString()} HP
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {config.gameMode !== 'practice' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] font-semibold text-[#4B5563] mb-1">Drones</div>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-black/[0.06] rounded-lg">
                        {PLAYER_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => updateConfig({ totalPlayers: opt.value })}
                            className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              config.totalPlayers === opt.value
                                ? 'bg-white text-[#14171C] shadow-sm'
                                : 'text-[#5B6472] hover:text-[#14171C]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#4B5563] mb-1">
                        <span>Opponent Skill</span>
                        {config.skill === 'hardcore' && (
                          <span className="text-[10px] font-semibold text-[#DC2626]">Matches your gear</span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-black/[0.06] rounded-lg">
                        {SKILL_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => updateConfig({ skill: opt.value })}
                            className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              config.skill === opt.value
                                ? opt.value === 'hardcore'
                                  ? 'bg-[#DC2626] text-white shadow-sm'
                                  : 'bg-white text-[#14171C] shadow-sm'
                                : 'text-[#5B6472] hover:text-[#14171C]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-[#4B5563] mb-1">
                      {config.gameMode === 'ctf'
                        ? 'Arena Map (4x CTF Scale)'
                        : config.gameMode === 'boss'
                          ? 'Boss Arena'
                          : 'Starting Map (rotates each split)'}
                    </div>
                    <div className="grid grid-cols-5 gap-1 p-1 bg-black/[0.06] rounded-lg">
                      {ARENA_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => updateConfig({ arenaId: preset.id as ArenaId })}
                          className={`py-1.5 px-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            config.arenaId === preset.id
                              ? 'bg-white text-[#14171C] shadow-sm'
                              : 'text-[#5B6472] hover:text-[#14171C]'
                          }`}
                        >
                          {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="relative">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#4B5563] mb-1">
                  <span>Weapon Class (mirrored across squads)</span>
                  <span className="text-[10px] font-medium text-[#6B7280]">Hover for pros &amp; cons</span>
                </div>

                {hoveredWeapon && (() => {
                  const hw = WEAPON_SPECS[hoveredWeapon];
                  return (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute left-0 right-0 bottom-full mb-2 z-50 rounded-xl bg-[#161A20]/96 text-white p-3.5 shadow-2xl border border-white/15 backdrop-blur-md"
                    >
                      <div className="flex items-baseline justify-between gap-2 border-b border-white/10 pb-2 mb-2.5">
                        <span className="font-display font-bold text-sm text-white">{hw.name}</span>
                        <span className="font-mono-num text-[10px] text-white/70">
                          {hw.pellets > 1 ? `${hw.pellets}×${hw.damage}` : hw.damage} DMG · {Math.round(1 / hw.fireInterval * 10) / 10}/s · {hw.maxAmmo} MAG
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] leading-snug">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#34D399] mb-1">
                            Advantages
                          </div>
                          <ul className="space-y-1">
                            {hw.advantages.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1.5 text-white/90">
                                <Check className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#FB7185] mb-1">
                            Disadvantages
                          </div>
                          <ul className="space-y-1">
                            {hw.disadvantages.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1.5 text-white/85">
                                <Minus className="w-3.5 h-3.5 text-[#FB7185] shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div
                  className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-black/[0.06] rounded-lg"
                  onMouseLeave={() => setHoveredWeapon(null)}
                >
                  {WEAPON_LIST.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => updateConfig({ weaponClass: w.id as WeaponClass })}
                      onMouseEnter={() => setHoveredWeapon(w.id)}
                      onFocus={() => setHoveredWeapon(w.id)}
                      onBlur={() => setHoveredWeapon(null)}
                      className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer text-center ${
                        config.weaponClass === w.id
                          ? 'bg-white text-[#14171C] shadow-sm'
                          : 'text-[#5B6472] hover:text-[#14171C] hover:bg-white/60'
                      }`}
                    >
                      {w.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#4B5563] mb-1">
                  <span>Secondary Ability (Right-Click or [E])</span>
                  {config.weaponClass === 'rail' && (
                    <span className="text-[#D97706] text-[10px] font-bold">Locked · Uses Right-Click</span>
                  )}
                </div>
                {config.weaponClass === 'rail' ? (
                  <div className="p-2.5 bg-[#FEF3C7]/70 border border-[#F59E0B]/30 rounded-lg text-left">
                    <div className="text-[11px] font-bold text-[#92400E] flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-[#D97706]" />
                      Right-Click Mouse AoE Strike ({RAIL_AOE_COOLDOWN}s CD · {RAIL_AOE_MIN_DAMAGE}–{RAIL_AOE_MAX_DAMAGE} DMG)
                    </div>
                    <div className="text-[10px] text-[#B45309] leading-tight mt-0.5">
                      Left-Click fires continuous light bullets. Right-Click (or E) triggers the strong mouse-targeted AoE blast on a {RAIL_AOE_COOLDOWN}s cooldown — which is why secondary abilities are unavailable while Rail Marker is equipped.
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1 p-1 bg-black/[0.06] rounded-lg">
                    {ABILITY_LIST.map((ab) => (
                      <button
                        key={ab.id}
                        type="button"
                        onClick={() => updateConfig({ abilityType: ab.id as AbilityType })}
                        className={`py-1.5 px-2 text-left rounded-md transition-colors cursor-pointer ${
                          config.abilityType === ab.id
                            ? 'bg-white text-[#14171C] shadow-sm'
                            : 'text-[#5B6472] hover:text-[#14171C]'
                        }`}
                      >
                        <div className="text-[11px] font-bold flex items-center gap-1 truncate">
                          {ab.id === 'emp_pulse' ? (
                            <Zap className="w-3 h-3 text-[#0EA5E9] shrink-0" />
                          ) : ab.id === 'aegis_surge' ? (
                            <Shield className="w-3 h-3 text-[#10B981] shrink-0" />
                          ) : (
                            <Flame className="w-3 h-3 text-[#F04E37] shrink-0" />
                          )}
                          <span className="truncate">{ab.name}</span>
                        </div>
                        <div className="text-[10px] opacity-75 truncate">{ab.shortDesc}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleStart}
                  className={`py-3 px-4 rounded-xl text-white text-sm font-semibold active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    config.gameMode === 'boss'
                      ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                      : 'bg-[#161A20] hover:bg-[#242A34]'
                  }`}
                >
                  {config.gameMode === 'boss' && <Skull className="w-4 h-4" />}
                  {config.gameMode === 'practice'
                    ? 'Enter Practice Range'
                    : config.gameMode === 'boss'
                      ? 'Challenge Boss'
                      : 'Play Solo vs AI'}
                </button>
                <button
                  type="button"
                  onClick={() => setMpModalOpen(true)}
                  className="py-3 px-4 rounded-xl bg-[#1D63ED] text-white text-sm font-semibold hover:bg-[#1752C9] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  {mpRoom ? `Room ${mpRoom.code}` : 'Online Rooms'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setHangarOpen(true)}
                  className="py-2.5 px-3 rounded-xl bg-black/[0.06] text-[#161A20] text-xs font-semibold hover:bg-black/[0.1] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Palette className="w-4 h-4 shrink-0" />
                  <span className="truncate">Hangar ({unlockedIds.size}/{TOTAL_CUSTOM_ITEMS})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGearShopOpen(true)}
                  className="py-2.5 px-3 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/35 text-[#92400E] text-xs font-semibold hover:bg-[#FDE68A]/80 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Wrench className="w-4 h-4 shrink-0 text-[#D97706]" />
                  <span className="truncate">
                    Gear ({gearState.owned.armor + gearState.owned.engine + gearState.owned.blades + gearState.owned.blaster}/{TOTAL_GEAR_UPGRADES})
                    {freeGearStatus.available > 0 ? ` · ${freeGearStatus.available} FREE` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setLeaderboardOpen(true)}
                  className="py-2.5 px-3 rounded-xl bg-[#EFF6FF] border border-[#1D63ED]/25 text-[#1D4ED8] text-xs font-semibold hover:bg-[#DBEAFE] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trophy className="w-4 h-4 shrink-0" />
                  <span className="truncate">Leaderboard</span>
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280]">
              <span>WASD move · Click fire · E / R-Click ability · Space dash · R reload</span>
            </div>

            {hud.lifetime.matchesPlayed > 0 && (
              <div className="mt-3 pt-2.5 border-t border-black/10 flex flex-wrap items-center justify-center gap-2.5 text-xs text-[#4B5563] font-mono-num">
                <span>Wins {hud.lifetime.wins}</span>
                <span aria-hidden="true" className="text-[#9CA3AF]">·</span>
                <span>Best #{hud.lifetime.bestPlacement ?? '—'}</span>
                <span aria-hidden="true" className="text-[#9CA3AF]">·</span>
                <span>Streak {hud.lifetime.winStreak}</span>
                <span aria-hidden="true" className="text-[#9CA3AF]">·</span>
                <span>Splats {hud.lifetime.totalElims}</span>
                {(hud.lifetime.bossClears || 0) > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#9CA3AF]">·</span>
                    <span className="text-[#DC2626] font-semibold">Bosses {hud.lifetime.bossClears}</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {hud && hud.state === 'PAUSED' && !hangarOpen && (
        <div className="fixed inset-0 flex items-center justify-center z-40 p-4 pb-16 bg-[#14171c]/55 backdrop-blur-[2px]">
          <div className="bg-[#F6F5F1] text-[#161A20] rounded-2xl p-7 w-full max-w-xs shadow-2xl border border-black/10 text-center">
            <h2 className="font-display text-4xl font-extrabold tracking-tight">Paused</h2>
            <p className="mt-1 text-xs text-[#5B6472]">
              {hud.gameMode === 'practice'
                ? 'Practice Range · Target dummies active'
                : `Round ${hud.round} · ${hud.aliveTotal} drones remaining`}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full py-2.5 px-4 rounded-lg bg-[#161A20] text-white text-sm font-semibold hover:bg-[#262C36] transition-colors cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => setHangarOpen(true)}
                className="w-full py-2.5 px-4 rounded-lg bg-black/[0.06] text-[#161A20] text-sm font-semibold hover:bg-black/[0.1] transition-colors cursor-pointer"
              >
                Customize Drone
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="w-full py-2.5 px-4 rounded-lg bg-black/[0.06] text-[#161A20] text-sm font-semibold hover:bg-black/[0.1] transition-colors cursor-pointer"
              >
                Restart Match
              </button>
              <button
                type="button"
                onClick={handleReturnTitle}
                className="w-full py-2 px-4 rounded-lg text-[#5B6472] text-sm font-medium hover:text-[#161A20] transition-colors cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Eliminated / Victory End-of-Match Overlay */}
      {hud && (hud.state === 'ELIMINATED' || hud.state === 'VICTORY') && !hangarOpen && !rankModalOpen && !leaderboardOpen && !mpModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center z-40 p-4 pb-16 bg-[#14171c]/45 backdrop-blur-[2px] overflow-y-auto">
          <div className="bg-[#F6F5F1] text-[#161A20] rounded-2xl p-6 sm:p-7 w-full max-w-[450px] shadow-2xl border border-black/10 my-auto">
            <div className="text-center">
              <div className="text-xs font-medium text-[#5B6472]">
                {hud.gameMode === 'boss'
                  ? hud.state === 'VICTORY'
                    ? `Enemy ${BOSS_ENCOUNTERS[hud.bossHud?.bossId ?? config.bossId ?? 'colossus'].name} Defeated First · Bounty Claimed`
                    : `Your Team Boss (${BOSS_ENCOUNTERS[hud.bossHud?.bossId ?? config.bossId ?? 'colossus'].name}) Fell First`
                  : hud.state === 'VICTORY'
                    ? hud.gameMode === 'ctf'
                      ? `First to ${hud.ctfTargetScore} pts · ${hud.teamA.name} ${hud.teamAScore} – ${hud.teamBScore} ${hud.teamB.name}`
                      : hud.matchWinner?.isPlayer
                        ? 'You outlasted every split'
                        : `${hud.matchWinner?.callsign ?? 'Drone'} is the last drone standing`
                    : `Finished #${hud.playerPlacement} of ${hud.totalStarting}`}
              </div>
              <h2 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
                {hud.gameMode === 'boss'
                  ? hud.state === 'VICTORY'
                    ? 'Boss Cleared'
                    : 'Boss Fallen'
                  : hud.state === 'VICTORY'
                    ? hud.gameMode === 'ctf'
                      ? hud.ctfWinnerSide === hud.playerTeamSide
                        ? 'Victory'
                        : `${(hud.ctfWinnerSide === 0 ? hud.teamA : hud.teamB).name} Wins`
                      : hud.matchWinner?.isPlayer
                        ? 'Victory'
                        : `${hud.matchWinner?.callsign ?? 'Champion'} Wins`
                    : 'Splatted'}
              </h2>
            </div>

            <div className="mt-5 grid grid-cols-4 gap-2 py-3.5 border-y border-black/10 text-center">
              <div>
                <div className="text-[11px] text-[#6B7280] font-medium">Place</div>
                <div className="font-display text-2xl font-extrabold font-mono-num">
                  #
                  {hud.gameMode === 'boss'
                    ? hud.state === 'VICTORY'
                      ? 1
                      : 2
                    : hud.gameMode === 'ctf'
                      ? hud.ctfWinnerSide === hud.playerTeamSide
                        ? 1
                        : 2
                      : hud.state === 'VICTORY' && hud.matchWinner?.isPlayer
                        ? 1
                        : hud.playerPlacement}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6B7280] font-medium">Splats</div>
                <div className="font-display text-2xl font-extrabold font-mono-num">
                  {hud.playerElims}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6B7280] font-medium">Accuracy</div>
                <div className="font-display text-2xl font-extrabold font-mono-num">
                  {hud.playerAccuracy}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6B7280] font-medium">Fordite</div>
                <div className="font-display text-2xl font-extrabold font-mono-num text-[#B45309]">
                  +{hud.matchCoinsEarned}
                </div>
              </div>
            </div>

            {hud.matchRewardBreakdown && (
              <div className="mt-3 rounded-xl bg-white border border-black/10 px-3.5 py-2.5 text-xs space-y-2">
                <div className="flex items-center justify-between text-[#4B5563]">
                  <span>
                    Base +{hud.matchRewardBreakdown.base}
                    {hud.matchRewardBreakdown.placementBonus > 0 &&
                      ` · Place +${hud.matchRewardBreakdown.placementBonus}`}
                    {hud.matchRewardBreakdown.streakBonus > 0 &&
                      ` · Streak +${hud.matchRewardBreakdown.streakBonus}`}
                  </span>
                  <span className="font-mono-num font-bold text-[#1D63ED]">
                    +{hud.matchRewardBreakdown.rankPointsEarned} RP
                  </span>
                </div>
                <div className="pt-1.5 border-t border-black/[0.06] space-y-1">
                  <div className="flex items-center justify-between text-[#161A20]">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-[#1D63ED]" />
                      +{hud.matchExEarned} EX
                      {hud.matchExEarned > 0 && (
                        <span className="text-[11px] font-normal text-[#6B7280]">
                          (Round +{hud.matchRoundExEarned}
                          {hud.matchLastStandingExBonus > 0
                            ? ` · Last Standing +${hud.matchLastStandingExBonus}`
                            : ''}
                          )
                        </span>
                      )}
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-[#4B5563]">
                      Lv.{currentLevel.level} ({currentLevel.exInLevel}/{currentLevel.exPerLevel})
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-black/[0.08] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1D63ED] rounded-full transition-[width] duration-150"
                      style={{ width: `${Math.round(currentLevel.progress * 100)}%` }}
                    />
                  </div>
                  {hud.matchLeveledUp && (
                    <div className="text-[11px] font-bold text-[#047857] uppercase tracking-wide">
                      Level Up! You are now Level {currentLevel.level}
                      {freeGearStatus.available > 0
                        ? ` · ${freeGearStatus.available} Free Gear Unlock Ready`
                        : ''}
                    </div>
                  )}
                </div>
                {hud.matchRewardBreakdown.newBadges.length > 0 && (
                  <div className="text-[11px] font-semibold text-[#047857] flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 shrink-0" />
                    New Badge Unlocked:{' '}
                    {hud.matchRewardBreakdown.newBadges
                      .map((id) => getBadgeDef(id)?.name ?? id)
                      .join(', ')}
                  </div>
                )}
              </div>
            )}

            {hud.bracket.length > 0 && hud.gameMode !== 'ctf' && hud.gameMode !== 'boss' && (
              <div className="mt-4">
                <div className="text-xs font-semibold text-[#4B5563] mb-2">Split History</div>
                <div className="space-y-1.5 max-h-[120px] overflow-y-auto pr-1">
                  {hud.bracket.map((b) => (
                    <div
                      key={b.round}
                      className="flex items-center justify-between text-xs text-[#374151] py-1 border-b border-black/[0.05] last:border-b-0"
                    >
                      <div className="flex items-center gap-2 font-mono-num">
                        <span className="text-[#6B7280]">R{b.round} · {b.arenaName}</span>
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: b.teamAColor }}
                        />
                        <span>{b.teamACount}</span>
                        <span className="text-[#9CA3AF]">vs</span>
                        <span>{b.teamBCount}</span>
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: b.teamBColor }}
                        />
                      </div>
                      <div className="text-[#5B6472] whitespace-nowrap">
                        {b.winnerName ? (
                          <span>
                            {b.winnerName} · {b.survivorsRemaining} left
                          </span>
                        ) : (
                          <span>In progress</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2">
              {hud.state === 'ELIMINATED' && hud.coins >= 5 && !hud.isMultiplayer && (
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.revivePlayer();
                  }}
                  className="w-full py-3 px-5 rounded-xl bg-[#F59E0B] text-black font-extrabold text-sm hover:bg-[#FBBF24] transition-colors shadow-lg cursor-pointer flex items-center justify-center gap-2"
                >
                  <Gem className="w-4 h-4 text-black" />
                  Revive Instantly (5 Fordite)
                </button>
              )}
              {hud.isMultiplayer ? (
                <button
                  type="button"
                  onClick={() => {
                    if (mpRoom && mpRoom.hostId === mpPlayerId) {
                      mpClientRef.current?.returnToLobby();
                    } else {
                      handleReturnTitle();
                    }
                  }}
                  className="w-full py-3 px-5 rounded-xl bg-[#161A20] text-white text-sm font-semibold hover:bg-[#252B35] transition-colors cursor-pointer"
                >
                  {mpRoom && mpRoom.hostId === mpPlayerId ? 'Return Room to Lobby' : 'Leave Room'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStart}
                  className="w-full py-3 px-5 rounded-xl bg-[#161A20] text-white text-sm font-semibold hover:bg-[#252B35] transition-colors cursor-pointer"
                >
                  Play Again
                </button>
              )}
              <div className="flex gap-2">
                {hud.state === 'ELIMINATED' && hud.canSpectate && (
                  <button
                    type="button"
                    onClick={handleWatchFinish}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-black/[0.06] text-[#161A20] text-sm font-semibold hover:bg-black/[0.1] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    Watch Finish
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setHangarOpen(true)}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-black/[0.06] text-[#161A20] text-sm font-semibold hover:bg-black/[0.1] transition-colors cursor-pointer"
                >
                  Shop ({coins.toLocaleString()} F)
                </button>
                <button
                  type="button"
                  onClick={handleReturnTitle}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-black/[0.04] text-[#4B5563] text-sm font-medium hover:text-[#161A20] hover:bg-black/[0.08] transition-colors cursor-pointer"
                >
                  Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Firebase Account Bar */}
      {(!isPlaying || !hud?.playerAlive) && !hangarOpen && (
        <footer className="fixed inset-x-0 bottom-0 h-[52px] px-3 sm:px-6 bg-[#14171C]/92 backdrop-blur-md border-t border-white/10 text-[#F3F4F6] flex items-center justify-between gap-2 sm:gap-3 z-[45]">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {!authReady ? (
              <div className="flex items-center gap-2 text-xs text-white/60">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Checking Firebase account...</span>
              </div>
            ) : user ? (
              <>
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Player avatar'}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-white/20 shrink-0"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-white/15 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'P').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 leading-tight">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-white truncate">
                      {user.displayName || user.email?.split('@')[0] || 'Pilot'}
                    </span>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-white/55 shrink-0">
                      <Cloud className="w-3 h-3" />
                      {cloudSyncState === 'syncing'
                        ? 'Syncing'
                        : cloudSyncState === 'error'
                          ? 'Sync retry'
                          : 'Cloud saved'}
                    </span>
                  </div>
                  {user.email && (
                    <div className="text-[11px] text-white/50 truncate">{user.email}</div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <Cloud className="w-4 h-4 text-white/60 shrink-0" />
                <div className="min-w-0 leading-tight">
                  <div className="text-xs font-medium text-white/90 truncate">
                    Firebase Cloud Account
                  </div>
                  <div className="text-[11px] text-white/50 truncate">
                    {accountError || 'Sign in with Google to save Fordite, rank & pilot badges'}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setAccountSettingsOpen(true)}
            className="h-8 px-2.5 sm:px-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
            title="Account Settings & Reset Progress"
          >
            <Settings className="w-3.5 h-3.5 shrink-0 text-white/80" />
            <span className="hidden sm:inline">Account Settings</span>
            <span className="sm:hidden">Settings</span>
          </button>

          <div className="flex items-center justify-end gap-2 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setLeaderboardOpen(true)}
              className="h-8 px-2.5 sm:px-3 rounded-lg bg-white/10 hover:bg-white/18 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Global Pilot Leaderboard"
            >
              <Crown className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
              <span className="hidden md:inline">Leaderboard</span>
            </button>

            <button
              type="button"
              onClick={() => setRankModalOpen(true)}
              className="h-8 px-2.5 sm:px-3 rounded-lg bg-white/10 hover:bg-white/18 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Seasonal Rank Tiers & Pilot Badges"
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" style={{ color: currentRank.current.color }} />
              <span>{currentRank.current.tier}</span>
              {currentBadge && (
                <>
                  <span className="hidden md:inline text-white/40">·</span>
                  <span className="hidden md:inline text-white/80 truncate max-w-[110px]">
                    {currentBadge.name}
                  </span>
                </>
              )}
              {currentLifetime.winStreak > 0 && (
                <span className="font-mono-num text-[#FBBF24] ml-0.5">
                  {currentLifetime.winStreak}W
                </span>
              )}
            </button>

            {accountError && user && (
              <span className="hidden md:inline text-[11px] text-amber-300">{accountError}</span>
            )}
            {authReady &&
              (user ? (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={accountBusy}
                  className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/18 text-white/90 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={accountBusy}
                  className="h-8 px-3.5 rounded-lg bg-white text-[#14171C] hover:bg-white/90 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {accountBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5" />
                  )}
                  Sign in with Google
                </button>
              ))}
          </div>
        </footer>
      )}

      {/* Drone Hangar Customization Modal */}
      {hangarOpen && (
        <CustomizeModal
          loadout={loadout}
          unlockedIds={unlockedIds}
          coins={coins}
          onChange={handleLoadoutChange}
          onPurchase={handlePurchaseItem}
          onClose={() => setHangarOpen(false)}
        />
      )}

      {/* Gear Shop Modal */}
      <GearShopModal
        open={gearShopOpen}
        onClose={() => setGearShopOpen(false)}
        coins={coins}
        gearState={gearState}
        playerLevel={currentLevel.level}
        freeTokensAvailable={freeGearStatus.available}
        nextFreeTokenLevel={freeGearStatus.nextMilestoneLevel}
        onPurchase={handlePurchaseGear}
        onClaimFree={handleClaimFreeGear}
        onEquip={handleEquipGear}
      />

      {/* Seasonal Rank & Pilot Badges Modal */}
      <RankBadgesModal
        open={rankModalOpen}
        onClose={() => setRankModalOpen(false)}
        lifetime={currentLifetime}
        onEquipBadge={handleEquipBadge}
      />

      {/* Global Pilot Leaderboard Modal */}
      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        currentUserId={user?.uid ?? null}
        isSignedIn={Boolean(user)}
        onSignIn={() => void handleSignIn()}
      />

      {/* Account Settings Modal */}
      <AccountSettingsModal
        open={accountSettingsOpen}
        onClose={() => setAccountSettingsOpen(false)}
        pilotName={defaultPilotName}
        isSignedIn={Boolean(user)}
        level={currentLevel.level}
        exInLevel={currentLevel.exInLevel}
        exPerLevel={currentLevel.exPerLevel}
        isMaxLevel={currentLevel.isMaxLevel}
        usedFreeGearTokens={usedFreeGearTokens}
        coins={coins}
        gearState={gearState}
        unlockedCount={unlockedIds.size}
        lifetime={currentLifetime}
        rankTier={currentRank.current.tier}
        onReset={handleResetAccountData}
      />

      {/* Online Multiplayer Rooms Modal */}
      <MultiplayerModal
        open={mpModalOpen}
        onClose={() => setMpModalOpen(false)}
        room={mpRoom}
        localPlayerId={mpPlayerId}
        connected={mpConnected}
        error={mpError}
        defaultName={defaultPilotName}
        initialJoinCode={initialRoomCode}
        onCreateRoom={(name) => {
          void mpClientRef.current?.createRoom({
            name,
            weaponClass: config.weaponClass,
            abilityType: config.abilityType,
            loadout,
            gear: gearState.equipped,
            badgeId: currentLifetime.equippedBadge,
            rankTier: currentRank.current.tier,
            config: {
              gameMode: config.gameMode,
              totalPlayers: config.totalPlayers,
              arenaId: config.arenaId,
              skill: config.skill,
            },
          });
        }}
        onJoinRoom={(code, name) => {
          void mpClientRef.current?.joinRoom({
            code,
            name,
            weaponClass: config.weaponClass,
            abilityType: config.abilityType,
            loadout,
            gear: gearState.equipped,
            badgeId: currentLifetime.equippedBadge,
            rankTier: currentRank.current.tier,
          });
        }}
        onLeaveRoom={() => mpClientRef.current?.leaveRoom()}
        onToggleReady={(ready) => mpClientRef.current?.setReady(ready)}
        onUpdateConfig={(partial) => mpClientRef.current?.updateConfig(partial)}
        onStartMatch={() => mpClientRef.current?.startMatch()}
      />
    </div>
  );
}
