import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  BASIC_STARTER_IDS,
  DEFAULT_LOADOUT,
  sanitizeLoadout,
  saveCoins,
  saveLoadout,
  saveUnlockedIds,
} from './game/customization';
import {
  DEFAULT_GEAR_LEVELS,
  loadGearState,
  sanitizeGearLevels,
  saveGearState,
} from './game/gear';
import {
  evaluateUnlockedBadges,
  getLevelInfo,
  loadCombatPrefs,
  loadLifetimeStatsLocal,
  loadTotalEx,
  loadUsedFreeGearTokens,
  saveCombatPrefs,
  saveLifetimeStatsLocal,
  saveTotalEx,
  saveUsedFreeGearTokens,
  VALID_BADGE_IDS,
} from './game/progression';
import { AbilityType, CustomLoadout, GearLevels, GearState, LifetimeStats, WeaponClass } from './game/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export interface PlayerProfileState {
  callsign: string;
  coins: number;
  unlockedIds: Set<string>;
  loadout: CustomLoadout;
  lifetime: LifetimeStats;
  weaponClass: WeaponClass;
  abilityType: AbilityType;
  totalEx: number;
  usedFreeGearTokens: number;
  gearState: GearState;
}

export interface LeaderboardEntry {
  ownerId: string;
  callsign: string;
  rankPoints: number;
  wins: number;
  matchesPlayed: number;
  totalElims: number;
  bestStreak: number;
  playerLevel: number;
  equippedBadge: string;
  bossClears: number;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const hydratedProfileUids = new Set<string>();

function sanitizePartId(val: unknown, fallback: string): string {
  if (typeof val === 'string' && val.length >= 1 && val.length <= 48 && VALID_ID_RE.test(val)) {
    return val;
  }
  return fallback;
}

function sanitizeUnlockedList(ids: Iterable<string>): string[] {
  const set = new Set<string>(BASIC_STARTER_IDS);
  for (const id of ids) {
    if (typeof id === 'string' && id.length >= 1 && id.length <= 48 && VALID_ID_RE.test(id)) {
      set.add(id);
    }
    if (set.size >= 600) break;
  }
  return Array.from(set);
}

function sanitizeBadgeList(ids: Iterable<string>): string[] {
  const set = new Set<string>(['rookie_wings']);
  for (const id of ids) {
    if (typeof id === 'string' && VALID_BADGE_IDS.has(id)) {
      set.add(id);
    }
    if (set.size >= 50) break;
  }
  return Array.from(set);
}

function sanitizeWeaponClass(val: unknown, fallback: WeaponClass): WeaponClass {
  return val === 'blaster' || val === 'scatter' || val === 'rail' || val === 'twinhose'
    ? val
    : fallback;
}

function sanitizeAbilityType(val: unknown, fallback: AbilityType): AbilityType {
  return val === 'paint_bomb' || val === 'emp_pulse' || val === 'aegis_surge' ? val : fallback;
}

function sanitizeCallsign(user: User, preferred?: string): string {
  const raw = (preferred || user.displayName || user.email?.split('@')[0] || 'Pilot').trim();
  if (!raw) return 'Pilot';
  let out = raw.slice(0, 48);
  const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  if (encoder) {
    while (out.length > 1 && encoder.encode(out).length > 48) {
      out = out.slice(0, -1);
    }
  }
  return out || 'Pilot';
}

function sanitizeLoadoutPayload(loadout: CustomLoadout, unlockedSet: Set<string>): CustomLoadout {
  const checked = sanitizeLoadout(
    {
      trail: sanitizePartId(loadout.trail, DEFAULT_LOADOUT.trail),
      projectile: sanitizePartId(loadout.projectile, DEFAULT_LOADOUT.projectile),
      stamp: sanitizePartId(loadout.stamp, DEFAULT_LOADOUT.stamp),
      chassis: sanitizePartId(loadout.chassis, DEFAULT_LOADOUT.chassis),
      rotor: sanitizePartId(loadout.rotor, DEFAULT_LOADOUT.rotor),
      gun: sanitizePartId(loadout.gun, DEFAULT_LOADOUT.gun),
      splatBurst: sanitizePartId(loadout.splatBurst, DEFAULT_LOADOUT.splatBurst),
      reticle: sanitizePartId(loadout.reticle, DEFAULT_LOADOUT.reticle),
    },
    unlockedSet
  );
  return checked;
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.floor(Number(val) || 0);
  return Math.max(min, Math.min(max, n));
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function loadOrInitPlayerProfile(
  user: User,
  localState: {
    coins: number;
    unlockedIds: Set<string>;
    loadout: CustomLoadout;
    lifetime: LifetimeStats;
    totalEx?: number;
    usedFreeGearTokens?: number;
    gearState?: GearState;
  }
): Promise<PlayerProfileState> {
  const path = `players/${user.uid}`;
  const ref = doc(db, 'players', user.uid);
  const localPrefs = loadCombatPrefs();

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    const data = snap.data() as Record<string, unknown>;
    const cloudUnlockedList = Array.isArray(data.unlockedIds)
      ? (data.unlockedIds as string[])
      : [];
    const mergedUnlockedList = sanitizeUnlockedList([
      ...cloudUnlockedList,
      ...localState.unlockedIds,
    ]);
    const mergedUnlockedSet = new Set(mergedUnlockedList);

    const cloudCoins = clampInt(Number(data.coins ?? 0), 0, 10000000);
    const cloudMatches = clampInt(Number(data.matchesPlayed ?? 0), 0, 1000000);
    const cloudWins = clampInt(Number(data.wins ?? 0), 0, 1000000);
    const cloudBest = clampInt(Number(data.bestPlacement ?? 0), 0, 64);
    const cloudElims = clampInt(Number(data.totalElims ?? 0), 0, 10000000);
    const cloudWinStreak = clampInt(Number(data.winStreak ?? 0), 0, 100000);
    const cloudBestStreak = clampInt(Number(data.bestStreak ?? 0), 0, 100000);
    const cloudRankPoints = clampInt(Number(data.rankPoints ?? 0), 0, 10000000);
    const cloudBossClears = clampInt(Number(data.bossClears ?? 0), 0, 1000000);
    const cloudBadges = Array.isArray(data.unlockedBadges)
      ? (data.unlockedBadges as string[])
      : ['rookie_wings'];

    const mergedCoins = Math.max(cloudCoins, clampInt(localState.coins, 0, 10000000));
    const mergedMatches = Math.max(cloudMatches, clampInt(localState.lifetime.matchesPlayed, 0, 1000000));
    const mergedWins = Math.max(cloudWins, clampInt(localState.lifetime.wins, 0, 1000000));
    const localBest = clampInt(localState.lifetime.bestPlacement ?? 0, 0, 64);
    const mergedBest = clampInt(
      cloudBest > 0 && localBest > 0
        ? Math.min(cloudBest, localBest)
        : Math.max(cloudBest, localBest),
      0,
      64
    );
    const mergedElims = Math.max(cloudElims, clampInt(localState.lifetime.totalElims, 0, 10000000));
    const mergedWinStreak = Math.max(cloudWinStreak, clampInt(localState.lifetime.winStreak, 0, 100000));
    const mergedBestStreak = Math.max(cloudBestStreak, clampInt(localState.lifetime.bestStreak, 0, 100000));
    const mergedRankPoints = Math.max(cloudRankPoints, clampInt(localState.lifetime.rankPoints, 0, 10000000));
    const mergedBossClears = Math.max(cloudBossClears, clampInt(localState.lifetime.bossClears ?? 0, 0, 1000000));

    const prelimStats: LifetimeStats = {
      matchesPlayed: mergedMatches,
      wins: mergedWins,
      bestPlacement: mergedBest > 0 ? mergedBest : null,
      totalElims: mergedElims,
      winStreak: mergedWinStreak,
      bestStreak: mergedBestStreak,
      rankPoints: mergedRankPoints,
      unlockedBadges: sanitizeBadgeList([...cloudBadges, ...localState.lifetime.unlockedBadges]),
      equippedBadge: 'rookie_wings',
      bossClears: mergedBossClears,
    };
    const retroBadges = evaluateUnlockedBadges(prelimStats, mergedUnlockedSet.size);
    const mergedBadges = sanitizeBadgeList([...prelimStats.unlockedBadges, ...retroBadges]);
    const rawEquipped =
      typeof data.equippedBadge === 'string' && mergedBadges.includes(data.equippedBadge)
        ? data.equippedBadge
        : localState.lifetime.equippedBadge && mergedBadges.includes(localState.lifetime.equippedBadge)
          ? localState.lifetime.equippedBadge
          : mergedBadges[0];

    const lifetime: LifetimeStats = {
      ...prelimStats,
      unlockedBadges: mergedBadges,
      equippedBadge: rawEquipped,
    };

    const cloudLoadout =
      data.loadout && typeof data.loadout === 'object'
        ? (data.loadout as CustomLoadout)
        : localState.loadout;
    const mergedLoadout = sanitizeLoadoutPayload(cloudLoadout, mergedUnlockedSet);
    const callsign = sanitizeCallsign(
      user,
      typeof data.callsign === 'string' ? data.callsign : undefined
    );
    const weaponClass = sanitizeWeaponClass(data.weaponClass, localPrefs.weaponClass);
    const abilityType = sanitizeAbilityType(data.abilityType, localPrefs.abilityType);

    const localEx = clampInt(localState.totalEx ?? loadTotalEx(), 0, 50000000);
    const localUsedTokens = clampInt(localState.usedFreeGearTokens ?? loadUsedFreeGearTokens(), 0, 100);
    const localGear = localState.gearState ?? loadGearState();

    const cloudEx = clampInt(Number(data.totalEx ?? 0), 0, 50000000);
    const cloudUsedTokens = clampInt(Number(data.usedFreeGearTokens ?? 0), 0, 100);
    const cloudGearOwned = sanitizeGearLevels(data.gearOwned);
    const cloudGearEquipped = sanitizeGearLevels(data.gearEquipped);

    const mergedTotalEx = Math.max(cloudEx, localEx);
    const mergedUsedFreeGearTokens = Math.max(cloudUsedTokens, localUsedTokens);
    const mergedGearOwned: GearLevels = {
      armor: Math.max(cloudGearOwned.armor, localGear.owned.armor),
      engine: Math.max(cloudGearOwned.engine, localGear.owned.engine),
      blades: Math.max(cloudGearOwned.blades, localGear.owned.blades),
      blaster: Math.max(cloudGearOwned.blaster, localGear.owned.blaster),
    };
    const mergedGearEquipped: GearLevels = {
      armor: Math.min(mergedGearOwned.armor, Math.max(cloudGearEquipped.armor, localGear.equipped.armor)),
      engine: Math.min(mergedGearOwned.engine, Math.max(cloudGearEquipped.engine, localGear.equipped.engine)),
      blades: Math.min(mergedGearOwned.blades, Math.max(cloudGearEquipped.blades, localGear.equipped.blades)),
      blaster: Math.min(mergedGearOwned.blaster, Math.max(cloudGearEquipped.blaster, localGear.equipped.blaster)),
    };
    const mergedGearState: GearState = {
      owned: mergedGearOwned,
      equipped: mergedGearEquipped,
    };

    const missingNewSchema =
      data.rankPoints === undefined ||
      data.winStreak === undefined ||
      data.bestStreak === undefined ||
      data.bossClears === undefined ||
      !Array.isArray(data.unlockedBadges) ||
      typeof data.equippedBadge !== 'string' ||
      typeof data.weaponClass !== 'string' ||
      typeof data.abilityType !== 'string' ||
      data.totalEx === undefined ||
      data.usedFreeGearTokens === undefined ||
      !data.gearOwned ||
      !data.gearEquipped;

    const gearOwnedChanged =
      mergedGearOwned.armor !== cloudGearOwned.armor ||
      mergedGearOwned.engine !== cloudGearOwned.engine ||
      mergedGearOwned.blades !== cloudGearOwned.blades ||
      mergedGearOwned.blaster !== cloudGearOwned.blaster;

    const gearEquippedChanged =
      mergedGearEquipped.armor !== cloudGearEquipped.armor ||
      mergedGearEquipped.engine !== cloudGearEquipped.engine ||
      mergedGearEquipped.blades !== cloudGearEquipped.blades ||
      mergedGearEquipped.blaster !== cloudGearEquipped.blaster;

    const needsMergeSync =
      missingNewSchema ||
      mergedCoins !== cloudCoins ||
      mergedUnlockedList.length !== cloudUnlockedList.length ||
      mergedMatches !== cloudMatches ||
      mergedWins !== cloudWins ||
      mergedBest !== cloudBest ||
      mergedElims !== cloudElims ||
      mergedRankPoints !== cloudRankPoints ||
      mergedBossClears !== cloudBossClears ||
      mergedBadges.length !== cloudBadges.length ||
      mergedTotalEx !== cloudEx ||
      mergedUsedFreeGearTokens !== cloudUsedTokens ||
      gearOwnedChanged ||
      gearEquippedChanged;

    if (needsMergeSync && user.emailVerified) {
      try {
        await updateDoc(ref, {
          callsign,
          coins: mergedCoins,
          unlockedIds: mergedUnlockedList,
          loadout: mergedLoadout,
          matchesPlayed: mergedMatches,
          wins: mergedWins,
          bestPlacement: mergedBest,
          totalElims: mergedElims,
          winStreak: mergedWinStreak,
          bestStreak: mergedBestStreak,
          rankPoints: mergedRankPoints,
          bossClears: mergedBossClears,
          unlockedBadges: mergedBadges,
          equippedBadge: rawEquipped,
          weaponClass,
          abilityType,
          totalEx: mergedTotalEx,
          usedFreeGearTokens: mergedUsedFreeGearTokens,
          gearOwned: mergedGearOwned,
          gearEquipped: mergedGearEquipped,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }

    saveCoins(mergedCoins);
    saveUnlockedIds(mergedUnlockedSet);
    saveLoadout(mergedLoadout);
    saveLifetimeStatsLocal(lifetime);
    saveCombatPrefs(weaponClass, abilityType);
    saveTotalEx(mergedTotalEx);
    saveUsedFreeGearTokens(mergedUsedFreeGearTokens);
    saveGearState(mergedGearState);

    hydratedProfileUids.add(user.uid);
    if (user.emailVerified) {
      void syncLeaderboardEntry(user, {
        callsign,
        lifetime,
        totalEx: mergedTotalEx,
      }).catch(() => {});
    }
    return {
      callsign,
      coins: mergedCoins,
      unlockedIds: mergedUnlockedSet,
      loadout: mergedLoadout,
      lifetime,
      weaponClass,
      abilityType,
      totalEx: mergedTotalEx,
      usedFreeGearTokens: mergedUsedFreeGearTokens,
      gearState: mergedGearState,
    };
  }

  // First-time cloud profile creation seeded from current local progress
  const callsign = sanitizeCallsign(user);
  const unlockedList = sanitizeUnlockedList(localState.unlockedIds);
  const unlockedSet = new Set(unlockedList);
  const loadout = sanitizeLoadoutPayload(localState.loadout, unlockedSet);
  const coins = clampInt(localState.coins, 0, 10000000);
  const matchesPlayed = clampInt(localState.lifetime.matchesPlayed, 0, 1000000);
  const wins = clampInt(localState.lifetime.wins, 0, 1000000);
  const bestPlacement = clampInt(localState.lifetime.bestPlacement ?? 0, 0, 64);
  const totalElims = clampInt(localState.lifetime.totalElims, 0, 10000000);
  const winStreak = clampInt(localState.lifetime.winStreak, 0, 100000);
  const bestStreak = clampInt(localState.lifetime.bestStreak, 0, 100000);
  const rankPoints = clampInt(localState.lifetime.rankPoints, 0, 10000000);
  const bossClears = clampInt(localState.lifetime.bossClears ?? 0, 0, 1000000);
  const unlockedBadges = sanitizeBadgeList(localState.lifetime.unlockedBadges);
  const equippedBadge = unlockedBadges.includes(localState.lifetime.equippedBadge)
    ? localState.lifetime.equippedBadge
    : unlockedBadges[0];
  const weaponClass = localPrefs.weaponClass;
  const abilityType = localPrefs.abilityType;
  const totalEx = clampInt(localState.totalEx ?? loadTotalEx(), 0, 50000000);
  const usedFreeGearTokens = clampInt(localState.usedFreeGearTokens ?? loadUsedFreeGearTokens(), 0, 100);
  const gearState = localState.gearState ?? loadGearState();
  const gearOwned = sanitizeGearLevels(gearState.owned ?? DEFAULT_GEAR_LEVELS);
  const gearEquipped = sanitizeGearLevels(gearState.equipped ?? DEFAULT_GEAR_LEVELS);

  const lifetime: LifetimeStats = {
    matchesPlayed,
    wins,
    bestPlacement: bestPlacement > 0 ? bestPlacement : null,
    totalElims,
    winStreak,
    bestStreak,
    rankPoints,
    unlockedBadges,
    equippedBadge,
    bossClears,
  };

  if (user.emailVerified) {
    try {
      await setDoc(ref, {
        ownerId: user.uid,
        callsign,
        coins,
        unlockedIds: unlockedList,
        loadout,
        matchesPlayed,
        wins,
        bestPlacement,
        totalElims,
        winStreak,
        bestStreak,
        rankPoints,
        bossClears,
        unlockedBadges,
        equippedBadge,
        weaponClass,
        abilityType,
        totalEx,
        usedFreeGearTokens,
        gearOwned,
        gearEquipped,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    hydratedProfileUids.add(user.uid);
    void syncLeaderboardEntry(user, { callsign, lifetime, totalEx }).catch(() => {});
  }

  return {
    callsign,
    coins,
    unlockedIds: unlockedSet,
    loadout,
    weaponClass,
    abilityType,
    totalEx,
    usedFreeGearTokens,
    gearState: { owned: gearOwned, equipped: gearEquipped },
    lifetime,
  };
}

export async function savePlayerLoadoutToCloud(
  user: User,
  loadout: CustomLoadout,
  unlockedIds: Set<string>,
  prefs?: { weaponClass: WeaponClass; abilityType: AbilityType; equippedBadge: string }
): Promise<void> {
  if (!user.emailVerified || auth.currentUser?.uid !== user.uid) return;
  if (!hydratedProfileUids.has(user.uid)) return;
  const path = `players/${user.uid}`;
  const ref = doc(db, 'players', user.uid);
  const cleanLoadout = sanitizeLoadoutPayload(loadout, unlockedIds);
  const localPrefs = loadCombatPrefs();
  const callsign = sanitizeCallsign(user);
  const equippedBadge = sanitizePartId(prefs?.equippedBadge ?? 'rookie_wings', 'rookie_wings');
  try {
    await updateDoc(ref, {
      callsign,
      loadout: cleanLoadout,
      weaponClass: sanitizeWeaponClass(prefs?.weaponClass, localPrefs.weaponClass),
      abilityType: sanitizeAbilityType(prefs?.abilityType, localPrefs.abilityType),
      equippedBadge,
      updatedAt: serverTimestamp(),
    });
    const localStats = loadLifetimeStatsLocal();
    void syncLeaderboardEntry(user, {
      callsign,
      lifetime: { ...localStats, equippedBadge },
      totalEx: loadTotalEx(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function savePlayerProgressionToCloud(
  user: User,
  payload: {
    coins: number;
    unlockedIds: Set<string>;
    loadout: CustomLoadout;
    lifetime: LifetimeStats;
    weaponClass?: WeaponClass;
    abilityType?: AbilityType;
    totalEx?: number;
    usedFreeGearTokens?: number;
    gearState?: GearState;
  }
): Promise<void> {
  if (!user.emailVerified || auth.currentUser?.uid !== user.uid) return;
  if (!hydratedProfileUids.has(user.uid)) return;
  const path = `players/${user.uid}`;
  const ref = doc(db, 'players', user.uid);
  const unlockedList = sanitizeUnlockedList(payload.unlockedIds);
  const cleanLoadout = sanitizeLoadoutPayload(payload.loadout, new Set(unlockedList));
  const unlockedBadges = sanitizeBadgeList(payload.lifetime.unlockedBadges);
  const equippedBadge = unlockedBadges.includes(payload.lifetime.equippedBadge)
    ? payload.lifetime.equippedBadge
    : unlockedBadges[0];
  const localPrefs = loadCombatPrefs();
  const totalEx = clampInt(payload.totalEx ?? loadTotalEx(), 0, 50000000);
  const usedFreeGearTokens = clampInt(payload.usedFreeGearTokens ?? loadUsedFreeGearTokens(), 0, 100);
  const gs = payload.gearState ?? loadGearState();
  const gearOwned = sanitizeGearLevels(gs.owned);
  const gearEquipped = sanitizeGearLevels(gs.equipped);
  const callsign = sanitizeCallsign(user);
  const bossClears = clampInt(payload.lifetime.bossClears ?? 0, 0, 1000000);

  try {
    await updateDoc(ref, {
      callsign,
      coins: clampInt(payload.coins, 0, 10000000),
      unlockedIds: unlockedList,
      loadout: cleanLoadout,
      matchesPlayed: clampInt(payload.lifetime.matchesPlayed, 0, 1000000),
      wins: clampInt(payload.lifetime.wins, 0, 1000000),
      bestPlacement: clampInt(payload.lifetime.bestPlacement ?? 0, 0, 64),
      totalElims: clampInt(payload.lifetime.totalElims, 0, 10000000),
      winStreak: clampInt(payload.lifetime.winStreak, 0, 100000),
      bestStreak: clampInt(payload.lifetime.bestStreak, 0, 100000),
      rankPoints: clampInt(payload.lifetime.rankPoints, 0, 10000000),
      bossClears,
      unlockedBadges,
      equippedBadge,
      weaponClass: sanitizeWeaponClass(payload.weaponClass, localPrefs.weaponClass),
      abilityType: sanitizeAbilityType(payload.abilityType, localPrefs.abilityType),
      totalEx,
      usedFreeGearTokens,
      gearOwned,
      gearEquipped,
      updatedAt: serverTimestamp(),
    });
    void syncLeaderboardEntry(user, {
      callsign,
      lifetime: {
        ...payload.lifetime,
        unlockedBadges,
        equippedBadge,
        bossClears,
      },
      totalEx,
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncLeaderboardEntry(
  user: User,
  data: { callsign: string; lifetime: LifetimeStats; totalEx: number }
): Promise<void> {
  if (!user.emailVerified || auth.currentUser?.uid !== user.uid) return;
  const path = `leaderboard/${user.uid}`;
  const ref = doc(db, 'leaderboard', user.uid);
  const badgeCandidate = data.lifetime.equippedBadge;
  const equippedBadge =
    typeof badgeCandidate === 'string' && VALID_BADGE_IDS.has(badgeCandidate)
      ? badgeCandidate
      : 'rookie_wings';
  const playerLevel = clampInt(getLevelInfo(data.totalEx).level, 1, 1000);

  try {
    await setDoc(ref, {
      ownerId: user.uid,
      callsign: sanitizeCallsign(user, data.callsign),
      rankPoints: clampInt(data.lifetime.rankPoints, 0, 10000000),
      wins: clampInt(data.lifetime.wins, 0, 1000000),
      matchesPlayed: clampInt(data.lifetime.matchesPlayed, 0, 1000000),
      totalElims: clampInt(data.lifetime.totalElims, 0, 10000000),
      bestStreak: clampInt(data.lifetime.bestStreak, 0, 100000),
      playerLevel,
      equippedBadge,
      bossClears: clampInt(data.lifetime.bossClears ?? 0, 0, 1000000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardEntry[]> {
  if (!auth.currentUser) return [];
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('rankPoints', '>=', 0),
      orderBy('rankPoints', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        ownerId: String(data.ownerId ?? d.id),
        callsign: String(data.callsign ?? 'Pilot'),
        rankPoints: clampInt(Number(data.rankPoints ?? 0), 0, 10000000),
        wins: clampInt(Number(data.wins ?? 0), 0, 1000000),
        matchesPlayed: clampInt(Number(data.matchesPlayed ?? 0), 0, 1000000),
        totalElims: clampInt(Number(data.totalElims ?? 0), 0, 10000000),
        bestStreak: clampInt(Number(data.bestStreak ?? 0), 0, 100000),
        playerLevel: clampInt(Number(data.playerLevel ?? 1), 1, 1000),
        equippedBadge: String(data.equippedBadge ?? 'rookie_wings'),
        bossClears: clampInt(Number(data.bossClears ?? 0), 0, 1000000),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
