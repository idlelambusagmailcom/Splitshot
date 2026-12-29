import { useState } from 'react';
import { Check, Copy, Crown, Play, Users, Wifi, X } from 'lucide-react';
import { ABILITY_SPECS, ARENA_PRESETS, WEAPON_SPECS } from '../game/constants';
import { RoomState } from '../game/multiplayer';
import { getBadgeDef } from '../game/progression';
import { ArenaId, GameMode, SkillLevel } from '../game/types';

interface MultiplayerModalProps {
  open: boolean;
  onClose: () => void;
  room: RoomState | null;
  localPlayerId: string;
  connected: boolean;
  error: string | null;
  defaultName: string;
  initialJoinCode?: string;
  onCreateRoom: (name: string) => void;
  onJoinRoom: (code: string, name: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: (ready: boolean) => void;
  onUpdateConfig: (partial: Partial<RoomState['config']>) => void;
  onStartMatch: () => void;
}

export function MultiplayerModal({
  open,
  onClose,
  room,
  localPlayerId,
  connected,
  error,
  defaultName,
  initialJoinCode = '',
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onUpdateConfig,
  onStartMatch,
}: MultiplayerModalProps) {
  const [pilotName, setPilotName] = useState(defaultName);
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const isHost = Boolean(room && room.hostId === localPlayerId);
  const localMember = room?.players.find((p) => p.id === localPlayerId);
  const aiFillCount = room ? Math.max(0, room.config.totalPlayers - room.players.length) : 0;

  const copyInviteLink = () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-sm">
      <div className="w-full max-w-[580px] max-h-[88vh] flex flex-col bg-white rounded-2xl border border-black/15 shadow-2xl overflow-hidden text-[#181C22]">
        <div className="px-5 py-4 border-b border-black/10 flex items-center justify-between gap-3 bg-[#F6F4EF]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#181C22] text-white flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight uppercase leading-none">
                Online Multiplayer Rooms
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280] mt-0.5">
                <Wifi className={`w-3 h-3 ${connected ? 'text-[#0D9B72]' : 'text-[#9CA3AF]'}`} />
                <span>
                  {room
                    ? `Room ${room.code} · ${
                        room.config.gameMode === 'ctf'
                          ? 'Capture the Flag (50 Pts)'
                          : 'Splitshot'
                      }`
                    : 'Play live splits or Capture the Flag with friends + equal AI bots'}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white hover:bg-black/5 border border-black/10 flex items-center justify-center text-[#181C22] transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] px-3.5 py-2.5 text-xs font-semibold">
              {error}
            </div>
          )}

          {!room ? (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">
                  Pilot Callsign
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={pilotName}
                  onChange={(e) => setPilotName(e.target.value)}
                  placeholder="Enter pilot name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 bg-[#FAF9F6] text-sm font-semibold text-[#181C22] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-black/10 bg-[#FAF9F6] p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold">Host a Private Room</div>
                    <p className="text-xs text-[#6B7280] mt-1">
                      Generate a 5-letter room code and invite friends to split and battle together.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCreateRoom(pilotName.trim() || defaultName)}
                    className="w-full py-2.5 rounded-xl bg-[#181C22] hover:bg-[#232831] text-white text-xs font-bold uppercase tracking-wider transition cursor-pointer"
                  >
                    Create Room
                  </button>
                </div>

                <div className="rounded-xl border border-black/10 bg-[#FAF9F6] p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold">Join by Room Code</div>
                    <input
                      type="text"
                      maxLength={5}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="e.g. K7M2P"
                      className="mt-2 w-full px-3 py-2 rounded-lg border border-black/15 bg-white font-mono-num text-sm font-bold tracking-widest uppercase text-[#181C22] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={joinCode.trim().length < 4}
                    onClick={() => onJoinRoom(joinCode.trim(), pilotName.trim() || defaultName)}
                    className="w-full py-2.5 rounded-xl bg-[#1D63ED] hover:bg-[#1752C9] disabled:opacity-45 text-white text-xs font-bold uppercase tracking-wider transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    Join Room
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Room Code Banner */}
              <div className="rounded-xl bg-[#181C22] text-white p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-white/60">
                    Share Room Code
                  </div>
                  <div className="font-mono-num text-3xl font-bold tracking-[0.2em] mt-0.5">
                    {room.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-semibold transition cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Invite Copied' : 'Copy Invite Link'}
                </button>
              </div>

              {/* Host Config Controls */}
              <div className="rounded-xl border border-black/10 bg-[#FAF9F6] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Match Settings {isHost ? '(Host)' : '(Host Controlled)'}
                  </span>
                  <span className="text-[11px] text-[#6B7280]">
                    +{aiFillCount} Balanced AI Drones
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'splits', label: 'Splitshot', sub: 'Survive splits' },
                      { id: 'ctf', label: 'Capture the Flag', sub: '4x Map · +1/+5 · First to 50' },
                    ] as Array<{ id: GameMode; label: string; sub: string }>
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateConfig({ gameMode: mode.id })}
                      className={`px-2.5 py-1.5 rounded-lg border text-left transition cursor-pointer disabled:cursor-default ${
                        room.config.gameMode === mode.id
                          ? 'border-[#181C22] bg-[#181C22] text-white'
                          : 'border-black/12 bg-white text-[#181C22] hover:bg-black/5 disabled:opacity-70'
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{mode.label}</div>
                      <div className="text-[10px] opacity-75 leading-tight mt-0.5">{mode.sub}</div>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    disabled={!isHost}
                    value={room.config.totalPlayers}
                    onChange={(e) =>
                      onUpdateConfig({ totalPlayers: Number(e.target.value) as 16 | 32 | 64 })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-black/12 bg-white text-xs font-semibold disabled:opacity-70"
                  >
                    <option value={16}>16 · 8v8</option>
                    <option value={32}>32 · 16v16</option>
                    <option value={64}>64 · 32v32</option>
                  </select>
                  <select
                    disabled={!isHost}
                    value={room.config.arenaId}
                    onChange={(e) => onUpdateConfig({ arenaId: e.target.value as ArenaId })}
                    className="px-2.5 py-1.5 rounded-lg border border-black/12 bg-white text-xs font-semibold disabled:opacity-70"
                  >
                    {ARENA_PRESETS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <select
                    disabled={!isHost}
                    value={room.config.skill}
                    onChange={(e) => onUpdateConfig({ skill: e.target.value as SkillLevel })}
                    className="px-2.5 py-1.5 rounded-lg border border-black/12 bg-white text-xs font-semibold disabled:opacity-70"
                  >
                    <option value="standard">Standard AI</option>
                    <option value="pro">Pro AI</option>
                  </select>
                </div>
              </div>

              {/* Pilots List */}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mb-2">
                  Pilots in Lobby ({room.players.length}/{room.config.totalPlayers})
                </div>
                <div className="space-y-1.5">
                  {room.players.map((p) => {
                    const badge = getBadgeDef(p.badgeId);
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border border-black/10 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: badge?.color ?? '#64748B' }}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-bold truncate">
                              <span>{p.name}</span>
                              {p.isHost && <Crown className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />}
                              {p.id === localPlayerId && (
                                <span className="text-[10px] font-semibold text-[#1D63ED]">(You)</span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#6B7280] truncate">
                              {p.rankTier} · {badge?.name ?? 'Pilot'} · {WEAPON_SPECS[p.weaponClass]?.name ?? 'Pulse Blaster'} ·{' '}
                              {p.weaponClass === 'rail'
                                ? 'Rail AoE (RMB)'
                                : (ABILITY_SPECS[p.abilityType]?.name ?? 'Bomb')}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md shrink-0 ${
                            p.isHost || p.ready
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : 'bg-black/5 text-[#6B7280]'
                          }`}
                        >
                          {p.isHost ? 'Host' : p.ready ? 'Ready' : 'Waiting'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Lobby Actions */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-4 py-2.5 rounded-xl border border-black/15 text-xs font-semibold text-[#4B5563] hover:bg-black/5 transition cursor-pointer"
                >
                  Leave Room
                </button>

                {isHost ? (
                  <button
                    type="button"
                    onClick={onStartMatch}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#181C22] hover:bg-[#232831] text-white text-xs font-bold uppercase tracking-wider transition cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Start Match
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleReady(!localMember?.ready)}
                    className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                      localMember?.ready
                        ? 'bg-[#ECFDF5] border border-[#10B981]/30 text-[#047857]'
                        : 'bg-[#1D63ED] text-white hover:bg-[#1752C9]'
                    }`}
                  >
                    {localMember?.ready ? 'Ready!' : 'Mark Ready'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
