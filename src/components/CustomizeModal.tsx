import { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, Gem, Lock, RotateCcw, Search, X } from 'lucide-react';
import { sound } from '../game/audio';
import { TEAM_PALETTE } from '../game/constants';
import {
  BURST_OPTIONS,
  CHASSIS_OPTIONS,
  CUSTOMIZATION_CATEGORIES,
  DEFAULT_LOADOUT,
  getBurstOption,
  getChassisOption,
  getGunOption,
  getItemPrice,
  getProjectileOption,
  getReticleOption,
  getRotorOption,
  getStampOption,
  getTrailOption,
  GUN_OPTIONS,
  PROJECTILE_OPTIONS,
  randomizeUnlockedLoadout,
  RETICLE_OPTIONS,
  ROTOR_OPTIONS,
  STAMP_OPTIONS,
  TOTAL_CUSTOM_ITEMS,
  traceShapePath,
  TRAIL_OPTIONS,
} from '../game/customization';
import { drawReticleGeometry, renderDroneVisuals } from '../game/engine';
import { CustomLoadout, CustomizationCategory, Particle } from '../game/types';

interface CustomizeModalProps {
  loadout: CustomLoadout;
  unlockedIds: Set<string>;
  coins: number;
  onChange: (next: CustomLoadout) => void;
  onPurchase: (id: string, category: CustomizationCategory, price: number) => void;
  onClose: () => void;
}

interface ItemEntry {
  id: string;
  name: string;
  colors: string[];
  subtitle: string;
  price: number;
}

type LockFilter = 'all' | 'unlocked' | 'locked';

export function CustomizeModal({
  loadout,
  unlockedIds,
  coins,
  onChange,
  onPurchase,
  onClose,
}: CustomizeModalProps) {
  const [category, setCategory] = useState<CustomizationCategory>('trail');
  const [query, setQuery] = useState('');
  const [lockFilter, setLockFilter] = useState<LockFilter>('all');
  const [previewLocked, setPreviewLocked] = useState<{
    category: CustomizationCategory;
    id: string;
    name: string;
    price: number;
  } | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activePreviewLoadout: CustomLoadout = useMemo(() => {
    if (!previewLocked) return loadout;
    return {
      ...loadout,
      [previewLocked.category]: previewLocked.id,
    };
  }, [loadout, previewLocked]);

  const loadoutRef = useRef(activePreviewLoadout);
  loadoutRef.current = activePreviewLoadout;

  const getCategoryList = (cat: CustomizationCategory): ItemEntry[] => {
    const teamColor = TEAM_PALETTE[0].color;
    switch (cat) {
      case 'trail':
        return TRAIL_OPTIONS.map((o, idx) => ({
          id: o.id,
          name: o.name,
          colors: o.useTeamColor || o.palette.length === 0 ? [teamColor] : o.palette,
          subtitle: `${o.shape}${o.sparkle ? ' · sparkle' : ''}${o.glow ? ' · glow' : ''}`,
          price: getItemPrice(cat, idx),
        }));
      case 'projectile':
        return PROJECTILE_OPTIONS.map((o, idx) => ({
          id: o.id,
          name: o.name,
          colors: o.useTeamColor || o.palette.length === 0 ? [teamColor] : o.palette,
          subtitle: `${o.shape}${o.sparkleRate > 0.5 ? ' · sparkling' : ''}`,
          price: getItemPrice(cat, idx),
        }));
      case 'stamp':
        return STAMP_OPTIONS.map((o, idx) => ({
          id: o.id,
          name: o.name,
          colors: o.useTeamColor || o.palette.length === 0 ? [teamColor] : o.palette,
          subtitle: o.ring ? `${o.shape} · ringed` : o.shape,
          price: getItemPrice(cat, idx),
        }));
      case 'chassis':
        return CHASSIS_OPTIONS.map((o, idx) => ({
          id: o.id,
          name: o.name,
          colors: [o.shellColor, o.useTeamTrim || !o.trimColor ? teamColor : o.trimColor],
          subtitle: `${o.shape}${o.glowCore ? ' · illuminated core' : ''}`,
          price: getItemPrice(cat, idx),
        }));
      case 'rotor':
        return ROTOR_OPTIONS.map((o, idx) => ({
          id: o.id,
          name: o.name,
          colors: [o.bladeColor, o.useTeamGuard || !o.guardColor ? teamColor : o.guardColor],
          subtitle: `${o.style} · ${Math.round(o.speedMult * 100)}% rpm`,
          price: getItemPrice(cat, idx),
        }));
      case 'gun':
        return GUN_OPTIONS.map((o, idx) => ({
          id: o.id,
          name: o.name,
          colors: [o.bodyColor, o.useTeamTip || !o.tipColor ? teamColor : o.tipColor],
          subtitle: `${o.style}${o.muzzleFlash ? ' · flash' : ''}`,
          price: getItemPrice(cat, idx),
        }));
      case 'splatBurst':
        return BURST_OPTIONS.map((o, idx) => ({
          id: o.id,
          name: o.name,
          colors: o.useTeamColor || o.palette.length === 0 ? [teamColor] : o.palette,
          subtitle: `${o.style} · ${o.count} particles`,
          price: getItemPrice(cat, idx),
        }));
      case 'reticle':
        return RETICLE_OPTIONS.map((o, idx) => ({
          id: o.id,
          name: o.name,
          colors: [o.useTeamColor || !o.color ? teamColor : o.color],
          subtitle: `${o.style} · ${o.guideLine} guide`,
          price: getItemPrice(cat, idx),
        }));
    }
  };

  const items = useMemo(() => getCategoryList(category), [category]);

  const sortedAndFilteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      const isUnlocked = unlockedIds.has(item.id);
      if (lockFilter === 'unlocked' && !isUnlocked) return false;
      if (lockFilter === 'locked' && isUnlocked) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
    });
    // Sort unlocked items first when viewing All so equipped & earned options are immediately at top
    if (lockFilter === 'all') {
      return [...list].sort((a, b) => {
        const ua = unlockedIds.has(a.id) ? 0 : 1;
        const ub = unlockedIds.has(b.id) ? 0 : 1;
        return ua - ub;
      });
    }
    return list;
  }, [items, query, lockFilter, unlockedIds]);

  const selectedId = loadout[category];
  const categoryUnlockedCount = useMemo(
    () => items.filter((i) => unlockedIds.has(i.id)).length,
    [items, unlockedIds]
  );

  // Live animated Hangar preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stampLayer = document.createElement('canvas');
    stampLayer.width = 460;
    stampLayer.height = 170;
    const stampCtx = stampLayer.getContext('2d')!;

    let raf = 0;
    let t = 0;
    let last = performance.now();
    let fireAcc = 0;
    let stampAcc = 0;
    let trailAcc = 0;
    let rotorPhase = 0;
    let recoil = 0;

    interface PreviewBullet {
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      spin: number;
      color: string;
    }

    const bullets: PreviewBullet[] = [];
    const particles: Particle[] = [];
    const team = TEAM_PALETTE[0];

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const cur = loadoutRef.current;
      const rotorOpt = getRotorOption(cur.rotor);
      const trailOpt = getTrailOption(cur.trail);
      const projOpt = getProjectileOption(cur.projectile);
      const stampOpt = getStampOption(cur.stamp);
      const retOpt = getReticleOption(cur.reticle);
      const burstOpt = getBurstOption(cur.splatBurst);

      rotorPhase += dt * 34 * rotorOpt.speedMult;
      recoil = Math.max(0, recoil - dt * 24);

      const W = 460;
      const H = 170;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const dx = 138 + Math.sin(t * 1.9) * 38;
      const dy = 86 + Math.sin(t * 3.8) * 20;
      const vx = Math.cos(t * 1.9) * 72;
      const vy = Math.cos(t * 3.8) * 76;
      const aimAngle = Math.atan2(86 - dy, 355 - dx);

      trailAcc += dt * 26 * trailOpt.density;
      while (trailAcc >= 1) {
        trailAcc -= 1;
        const col =
          trailOpt.useTeamColor || trailOpt.palette.length === 0
            ? team.color
            : trailOpt.palette[Math.floor(Math.random() * trailOpt.palette.length)];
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

        particles.push({
          x: dx - Math.cos(aimAngle) * 14 + (Math.random() - 0.5) * 6,
          y: dy - Math.sin(aimAngle) * 14 + (Math.random() - 0.5) * 6,
          vx: -vx * 0.25 - Math.cos(aimAngle) * 45 + (Math.random() - 0.5) * 20,
          vy: -vy * 0.25 - Math.sin(aimAngle) * 45 + (Math.random() - 0.5) * 20,
          size: trailOpt.size * 0.72,
          color: col,
          alpha: 0.9,
          life: 0.42,
          maxLife: 0.42,
          drag: 3,
          kind,
          rotation: aimAngle,
          vRot: 5,
        });
      }

      fireAcc += dt;
      if (fireAcc >= 0.34) {
        fireAcc = 0;
        recoil = 5;
        const pCol =
          projOpt.useTeamColor || projOpt.palette.length === 0
            ? team.color
            : projOpt.palette[0];
        bullets.push({
          x: dx + Math.cos(aimAngle) * 24,
          y: dy + Math.sin(aimAngle) * 24,
          vx: Math.cos(aimAngle) * 320,
          vy: Math.sin(aimAngle) * 320,
          life: 0.7,
          spin: 0,
          color: pCol,
        });
      }

      stampAcc += dt;
      if (stampAcc >= 1.25) {
        stampAcc = 0;
        stampCtx.save();
        stampCtx.globalCompositeOperation = 'destination-in';
        stampCtx.fillStyle = 'rgba(0,0,0,0.72)';
        stampCtx.fillRect(0, 0, W, H);
        stampCtx.restore();

        const sx = 355 + (Math.random() - 0.5) * 66;
        const sy = 86 + (Math.random() - 0.5) * 66;
        const sCol =
          stampOpt.useTeamColor || stampOpt.palette.length === 0
            ? team.color
            : stampOpt.palette[0];
        stampCtx.save();
        stampCtx.translate(sx, sy);
        stampCtx.rotate((Math.random() - 0.5) * 0.5);
        stampCtx.fillStyle = sCol;
        stampCtx.strokeStyle = sCol;
        stampCtx.globalAlpha = 0.88;
        traceShapePath(stampCtx, stampOpt.shape, 16 * stampOpt.scale);
        if (stampOpt.shape === 'snowflake' || stampOpt.shape === 'swirl' || stampOpt.shape === 'atom') {
          stampCtx.lineWidth = 2.6;
          stampCtx.stroke();
        } else {
          stampCtx.fill('evenodd');
        }
        stampCtx.restore();

        const bCol =
          burstOpt.useTeamColor || burstOpt.palette.length === 0
            ? team.color
            : burstOpt.palette[0];
        particles.push({
          x: sx,
          y: sy,
          vx: 0,
          vy: 0,
          size: 8,
          color: bCol,
          alpha: 0.85,
          life: 0.36,
          maxLife: 0.36,
          drag: 1,
          kind: 'ring',
          rotation: 0,
          vRot: 0,
        });
      }

      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        b.spin += dt * 12;

        if (projOpt.sparkleRate > 0.25 && Math.random() < projOpt.sparkleRate * 0.7) {
          particles.push({
            x: b.x + (Math.random() - 0.5) * 5,
            y: b.y + (Math.random() - 0.5) * 5,
            vx: (Math.random() - 0.5) * 35,
            vy: (Math.random() - 0.5) * 35,
            size: 2.6 + Math.random() * 2,
            color: projOpt.palette[1] || '#FFFFFF',
            alpha: 0.95,
            life: 0.2,
            maxLife: 0.2,
            drag: 4,
            kind: 'spark',
            rotation: 0,
            vRot: 8,
          });
        }

        if (b.x > 365 || b.life <= 0) {
          bullets.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        if (p.kind === 'ring') {
          p.size += dt * 95;
          p.alpha = p.life / p.maxLife;
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rotation += p.vRot * dt;
          p.alpha = p.life / p.maxLife;
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      ctx.fillStyle = '#EAE7E0';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(42,48,56,0.06)';
      ctx.lineWidth = 1;
      for (let gx = 44; gx < W; gx += 44) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 44; gy < H; gy += 44) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      ctx.drawImage(stampLayer, 0, 0);

      for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        if (p.kind === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === 'spark' || p.kind === 'star') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          traceShapePath(ctx, 'star', p.size);
          ctx.fill();
        } else if (p.kind === 'bubble') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === 'pixel' || p.kind === 'confetti') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
        } else if (p.kind === 'heart') {
          ctx.translate(p.x, p.y);
          ctx.fillStyle = p.color;
          traceShapePath(ctx, 'heart', p.size);
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (const b of bullets) {
        ctx.save();
        ctx.translate(b.x, b.y);
        if (projOpt.spin) ctx.rotate(b.spin);
        else ctx.rotate(Math.atan2(b.vy, b.vx));
        ctx.fillStyle = b.color;
        if (projOpt.shape === 'orb' || projOpt.shape === 'sparkOrb') {
          ctx.beginPath();
          ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(-1.8, -1.8, 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          traceShapePath(ctx, projOpt.shape, 7.5);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(355, 86);
      if (retOpt.rotate) ctx.rotate(t * 1.4);
      const rCol = retOpt.useTeamColor || !retOpt.color ? team.color : retOpt.color;
      ctx.strokeStyle = 'rgba(20,24,30,0.6)';
      ctx.lineWidth = 3;
      drawReticleGeometry(ctx, retOpt.style, 5, 7);
      ctx.strokeStyle = rCol;
      ctx.lineWidth = 1.6;
      drawReticleGeometry(ctx, retOpt.style, 5, 7);
      ctx.restore();

      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(aimAngle);
      renderDroneVisuals(
        ctx,
        {
          loadout: cur,
          rotorPhase,
          recoil,
          ammo: 18,
          maxAmmo: 18,
          reloadTimer: 0,
          hitFlash: 0,
          paintMarks: [],
          reinkFlash: 0,
        },
        team
      );
      ctx.restore();

      ctx.restore();
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const currentCategoryMeta = CUSTOMIZATION_CATEGORIES.find((c) => c.id === category)!;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#14171c]/65 backdrop-blur-sm">
      <div className="bg-[#F6F5F1] text-[#161A20] rounded-2xl w-full max-w-[820px] max-h-[92vh] flex flex-col shadow-2xl border border-black/10 overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 border-b border-black/10 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-tight leading-none">
              Drone Hangar
            </h2>
            <p className="text-xs text-[#5B6472] mt-1 font-mono-num">
              {unlockedIds.size} / {TOTAL_CUSTOM_ITEMS} unlocked · Buy parts with Fordite (100 F each)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 px-3 rounded-lg bg-[#161A20] text-white text-xs font-semibold font-mono-num flex items-center gap-1.5 whitespace-nowrap">
              <Gem className="w-3.5 h-3.5 text-[#F59E0B]" />
              {coins.toLocaleString()} Fordite
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewLocked(null);
                onChange(randomizeUnlockedLoadout(unlockedIds));
              }}
              className="h-9 px-3 rounded-lg bg-black/[0.06] hover:bg-black/[0.1] text-xs font-semibold text-[#161A20] flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5" />
              Randomize
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewLocked(null);
                onChange({ ...DEFAULT_LOADOUT });
              }}
              className="h-9 px-3 rounded-lg bg-black/[0.04] hover:bg-black/[0.09] text-xs font-medium text-[#4B5563] flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close hangar"
              className="h-9 w-9 rounded-lg hover:bg-black/[0.08] flex items-center justify-center text-[#4B5563] hover:text-[#161A20] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Animated Preview Strip */}
        <div className="px-5 sm:px-7 py-3.5 bg-[#ECE9E2] border-b border-black/10 flex flex-col sm:flex-row items-center gap-4 shrink-0">
          <div className="w-full max-w-[460px] h-[140px] sm:h-[160px] rounded-xl overflow-hidden border border-black/10 shadow-inner bg-[#EAE7E0] shrink-0 relative">
            <canvas ref={previewCanvasRef} className="w-full h-full block" />
            {previewLocked && (
              <div className="absolute inset-x-0 bottom-0 px-3 py-1.5 bg-[#161A20]/90 text-white text-[11px] flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 truncate">
                  <Lock className="w-3 h-3 shrink-0" />
                  <strong className="truncate">{previewLocked.name}</strong>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={coins < previewLocked.price}
                    onClick={() => {
                      if (coins < previewLocked.price) return;
                      sound.unlock();
                      sound.playPurchase();
                      onPurchase(previewLocked.id, previewLocked.category, previewLocked.price);
                      setPreviewLocked(null);
                    }}
                    className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 transition-colors ${
                      coins >= previewLocked.price
                        ? 'bg-[#F59E0B] text-[#14171C] hover:bg-[#FBBF24] cursor-pointer'
                        : 'bg-white/15 text-white/55 cursor-not-allowed'
                    }`}
                  >
                    <Gem className="w-3 h-3" />
                    {coins >= previewLocked.price
                      ? `Buy · ${previewLocked.price.toLocaleString()} F`
                      : `Need ${(previewLocked.price - coins).toLocaleString()} F`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewLocked(null)}
                    className="text-white/75 hover:text-white underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="w-full text-left space-y-1.5 text-xs text-[#4B5563]">
            {previewLocked ? (
              <div className="space-y-2">
                <div className="text-sm font-bold text-[#161A20] truncate">
                  {previewLocked.name}
                </div>
                <p className="text-xs text-[#5B6472]">
                  Locked part · Buy with {previewLocked.price.toLocaleString()} Fordite to unlock and equip.
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={coins < previewLocked.price}
                    onClick={() => {
                      if (coins < previewLocked.price) return;
                      sound.unlock();
                      sound.playPurchase();
                      onPurchase(previewLocked.id, previewLocked.category, previewLocked.price);
                      setPreviewLocked(null);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      coins >= previewLocked.price
                        ? 'bg-[#161A20] text-white hover:bg-[#252B35] cursor-pointer'
                        : 'bg-black/10 text-[#6B7280] cursor-not-allowed'
                    }`}
                  >
                    <Gem className="w-3.5 h-3.5 text-[#F59E0B]" />
                    {coins >= previewLocked.price
                      ? `Buy & Equip · ${previewLocked.price.toLocaleString()} Fordite`
                      : `Need ${(previewLocked.price - coins).toLocaleString()} more Fordite`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewLocked(null)}
                    className="px-2.5 py-2 rounded-lg text-xs font-medium text-[#5B6472] hover:text-[#161A20] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="text-sm font-bold text-[#161A20]">Equipped Loadout</div>
                <div className="truncate">Trail · <span className="font-semibold text-[#161A20]">{getTrailOption(loadout.trail).name}</span></div>
                <div className="truncate">Shot · <span className="font-semibold text-[#161A20]">{getProjectileOption(loadout.projectile).name}</span></div>
                <div className="truncate">Stamp · <span className="font-semibold text-[#161A20]">{getStampOption(loadout.stamp).name}</span></div>
                <div className="truncate">Hull · <span className="font-semibold text-[#161A20]">{getChassisOption(loadout.chassis).name}</span></div>
                <div className="truncate">Gun · <span className="font-semibold text-[#161A20]">{getGunOption(loadout.gun).name}</span></div>
              </>
            )}
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-5 sm:px-7 pt-3 pb-2 border-b border-black/10 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {CUSTOMIZATION_CATEGORIES.map((cat) => {
              const active = cat.id === category;
              const catItems = getCategoryList(cat.id);
              const unlockedInCat = catItems.filter((i) => unlockedIds.has(i.id)).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#161A20] text-white'
                      : 'bg-black/[0.05] text-[#4B5563] hover:text-[#161A20] hover:bg-black/[0.09]'
                  }`}
                >
                  {cat.label}{' '}
                  <span className="font-mono-num opacity-70 ml-1">
                    {unlockedInCat}/{catItems.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="px-5 sm:px-7 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-black/[0.06] rounded-lg">
            {(['all', 'unlocked', 'locked'] as LockFilter[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLockFilter(mode)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  lockFilter === mode
                    ? 'bg-white text-[#161A20] shadow-xs'
                    : 'text-[#5B6472] hover:text-[#161A20]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[170px] sm:max-w-[240px]">
            <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${currentCategoryMeta.label.toLowerCase()}...`}
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-white border border-black/10 text-xs text-[#161A20] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/40"
            />
          </div>
        </div>

        {/* Options Grid */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 pb-5">
          {sortedAndFilteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#6B7280]">
              No matching options found.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {sortedAndFilteredItems.map((item) => {
                const isUnlocked = unlockedIds.has(item.id);
                const isSelected = isUnlocked && item.id === selectedId;
                const isPreviewing = !isUnlocked && previewLocked?.id === item.id;
                const canAfford = coins >= item.price;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (isUnlocked) {
                        setPreviewLocked(null);
                        onChange({ ...loadout, [category]: item.id });
                      } else {
                        setPreviewLocked({
                          category,
                          id: item.id,
                          name: item.name,
                          price: item.price,
                        });
                      }
                    }}
                    className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                      isSelected
                        ? 'bg-white border-[#161A20] shadow-sm ring-1 ring-[#161A20]'
                        : isPreviewing
                          ? 'bg-white/95 border-[#1D63ED] ring-1 ring-[#1D63ED]'
                          : isUnlocked
                            ? 'bg-white/75 border-black/[0.08] hover:bg-white hover:border-black/20'
                            : 'bg-black/[0.03] border-black/[0.06] opacity-80 hover:opacity-100 hover:bg-white/60'
                    }`}
                  >
                    <div
                      className="w-6 h-6 rounded-md shrink-0 mt-0.5 border border-black/10 flex items-center justify-center overflow-hidden relative"
                      style={{
                        background:
                          item.colors.length > 1
                            ? `linear-gradient(135deg, ${item.colors[0]} 0%, ${item.colors[1]} 100%)`
                            : item.colors[0],
                        filter: isUnlocked ? 'none' : 'grayscale(0.35)',
                      }}
                    >
                      {!isUnlocked && (
                        <div className="w-full h-full bg-black/35 flex items-center justify-center">
                          <Lock className="w-3 h-3 text-white" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#161A20] truncate">
                        {item.name}
                      </div>
                      <div
                        className={`text-[11px] truncate mt-0.5 font-mono-num ${
                          isUnlocked
                            ? 'text-[#6B7280]'
                            : canAfford
                              ? 'text-[#B45309] font-semibold'
                              : 'text-[#6B7280]'
                        }`}
                      >
                        {isUnlocked ? item.subtitle : `${item.price.toLocaleString()} Fordite · preview`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-7 py-3.5 border-t border-black/10 bg-[#F6F5F1] flex items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-[#5B6472] font-mono-num">
            {categoryUnlockedCount} of {items.length} unlocked in {currentCategoryMeta.label}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-[#161A20] text-white text-xs font-semibold hover:bg-[#252B35] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
