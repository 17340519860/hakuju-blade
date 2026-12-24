import { ARENA, COMBAT_PHYSICS, ACT_THEMES } from '../core/constants.js';
import { clamp, lerp, rand, pick, angleTo } from '../core/math.js';
import { preloadVfxAssets, drawVfxSprite } from './vfxAssets.js';

const VFX_DEFAULT_PALETTES = {
  act1_sakura: {
    particleType: 'petal',
    colors: ['#f9a8c4', '#ffd6e5', '#f48fb1', '#fff0f5'],
    accent: '#dc4a4a',
    dust: 'rgba(130, 114, 102, 0.36)',
    ink: '#2d333d'
  },
  act2_bamboo: {
    particleType: 'bamboo',
    colors: ['#67b279', '#88ca95', '#4f9966', '#b8dfc0'],
    accent: '#2f7a56',
    dust: 'rgba(102, 124, 108, 0.34)',
    ink: '#22332c'
  },
  act3_jade: {
    particleType: 'feather',
    colors: ['#ffffff', '#f5f8fc', '#f2e4c4', '#dfecf7'],
    accent: '#c9a14a',
    dust: 'rgba(168, 154, 126, 0.30)',
    ink: '#2a384c'
  }
};

// High-contrast daylight tri-layer palettes: dark/saturated base + rich pigment + hot white/gold core
const SCHOOL_VFX_STYLES = {
  wind: {
    ink: '#173f3a',
    base: '#227c6f',
    mid: '#52c4ad',
    core: '#f2fffb',
    flare: '#a8ffeb',
    accentTex: 'twirl_01'
  },
  iai: {
    ink: '#281720',
    base: '#c9343c',
    mid: '#ff6e54',
    core: '#fff8e8',
    flare: '#ffd478',
    accentTex: 'trace_01'
  },
  thunder: {
    ink: '#13284a',
    base: '#2667b8',
    mid: '#58b4ff',
    core: '#f2fbff',
    flare: '#b8e8ff',
    accentTex: 'spark_01'
  },
  crimson: {
    ink: '#3a1426',
    base: '#c83268',
    mid: '#ff74a4',
    core: '#fff0f6',
    flare: '#ff9ec2',
    accentTex: 'star_04'
  },
  ink: {
    ink: '#141a24',
    base: '#2c3a4f',
    mid: '#647791',
    core: '#f5f7fa',
    flare: '#d4e2f5',
    accentTex: 'scorch_01'
  },
  heavy: {
    ink: '#382210',
    base: '#b8681c',
    mid: '#f0a636',
    core: '#fff9df',
    flare: '#ffcf5c',
    accentTex: 'scorch_02'
  },
  default: {
    ink: '#232c3b',
    base: '#4b6584',
    mid: '#eef4fa',
    core: '#ffffff',
    flare: '#fff3cf',
    accentTex: null
  }
};

function resolveThemePalette(themeId) {
  const fallback = VFX_DEFAULT_PALETTES[themeId] || VFX_DEFAULT_PALETTES.act1_sakura;
  const external = ACT_THEMES && ACT_THEMES[themeId] ? ACT_THEMES[themeId] : null;
  if (!external) return fallback;
  return {
    particleType: external.particleType || fallback.particleType,
    colors: Array.isArray(external.petalColors) && external.petalColors.length > 0
      ? external.petalColors
      : (Array.isArray(external.particleColors) && external.particleColors.length > 0
        ? external.particleColors
        : fallback.colors),
    accent: external.accent || external.accentColor || fallback.accent,
    dust: external.dustColor || fallback.dust,
    ink: external.inkColor || fallback.ink
  };
}

function resolveSlashStyle(sl) {
  if (sl.school && SCHOOL_VFX_STYLES[sl.school]) {
    return SCHOOL_VFX_STYLES[sl.school];
  }
  if (sl.isChargedHeavy) return SCHOOL_VFX_STYLES.heavy;
  if (sl.isCrit) return SCHOOL_VFX_STYLES.iai;
  if (sl.heavy) return SCHOOL_VFX_STYLES.iai;
  return SCHOOL_VFX_STYLES.default;
}

function getSlashProgress(sl) {
  if (typeof sl.t === 'number') return clamp(sl.t, 0, 1);
  const dur = Math.max(0.001, sl.dur || COMBAT_PHYSICS.SLASH_DUR_LIGHT);
  return clamp((sl.elapsed || 0) / dur, 0, 1);
}

function drawFourPointFlare(ctx, size, thick, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -thick);
  ctx.lineTo(size, 0);
  ctx.lineTo(0, thick);
  ctx.lineTo(-size, 0);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-thick, 0);
  ctx.lineTo(0, -size);
  ctx.lineTo(thick, 0);
  ctx.lineTo(0, size);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draw an instant 1-frame eccentric dual-circle crescent slash smear layered with
 * GitHub Kenney CC0 slash_01~04 textures, school-specific VFX, and bright additive tip flares.
 * Designed for high daylight contrast on parchment/stone arenas.
 */
export function drawCrescentSmear(ctx, sl, fillStyle, edgeStroke) {
  const u = getSlashProgress(sl);
  if (u >= 1) return;

  const dir = sl.dir < 0 ? -1 : 1;
  const heavy = Boolean(sl.heavy || sl.isChargedHeavy);
  const isCharged = Boolean(sl.isChargedHeavy);
  const isCrit = Boolean(sl.isCrit);
  const ascendTier = Math.max(0, Math.min(3, sl.ascendTier || 0));
  const style = resolveSlashStyle(sl);

  const halfSpan = sl.halfSpan ?? (heavy
    ? COMBAT_PHYSICS.SLASH_HALF_SPAN_HEAVY
    : COMBAT_PHYSICS.SLASH_HALF_SPAN_LIGHT);
  const tailPow = COMBAT_PHYSICS.TAIL_POWER || 0.72;

  const startA = sl.angle - dir * halfSpan;
  const endA = sl.angle + dir * halfSpan;

  // Frame-1 instant tip, catching-up tail
  const tipA = endA;
  const tailCatch = Math.pow(u, tailPow) * 0.86;
  const tailA = startA + (endA - startA) * tailCatch;

  const absSweep = Math.abs(tipA - tailA);
  if (absSweep < 0.025) return;

  const baseRadius = sl.radius || (heavy ? 112 : 94);
  const radius = baseRadius * (1 + u * (heavy ? 0.09 : 0.065));
  const fade = Math.pow(1 - u, 1.32);
  const midA = (tailA + tipA) * 0.5;
  const spanHalf = absSweep * 0.5;

  // Eccentric inner circle guaranteed to intersect exact tipPt and tailPt cleanly
  const cosH = Math.cos(spanHalf);
  const chordMid = radius * cosH;
  const sagitta = Math.max(2, radius - chordMid);

  const widthFrac = isCharged ? 0.48 : (heavy ? 0.44 : 0.34);
  const desiredW = radius * widthFrac * (1 - u * 0.55);
  const maxSafeW = Math.max(3, sagitta - 3.5);
  const w = clamp(desiredW, 3, maxSafeW);
  const innerApex = radius - w;

  const denom = 2 * (chordMid - innerApex);
  const dC = Math.abs(denom) > 0.001
    ? (radius * radius - innerApex * innerApex) / denom
    : -radius * 8;
  const cx = Math.cos(midA) * dC;
  const cy = Math.sin(midA) * dC;
  const tipX = Math.cos(tipA) * radius;
  const tipY = Math.sin(tipA) * radius;
  const tailX = Math.cos(tailA) * radius;
  const tailY = Math.sin(tailA) * radius;
  const rIn = Math.hypot(tipX - cx, tipY - cy);

  const innerTipA = Math.atan2(tipY - cy, tipX - cx);
  const innerTailA = Math.atan2(tailY - cy, tailX - cx);

  const fillCol = fillStyle || sl.fillStyle || (heavy ? 'rgba(220, 74, 74, 0.78)' : 'rgba(255, 252, 246, 0.88)');
  const strokeCol = edgeStroke || sl.edgeStroke || (heavy ? '#fff6e0' : '#ffffff');

  ctx.save();
  ctx.translate(sl.x || 0, sl.y || 0);
  ctx.globalAlpha = fade * (sl.alpha ?? 1);

  const buildCrescent = () => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, tailA, tipA, dir < 0);
    if (dC < 0 && rIn < radius * 12) {
      ctx.arc(cx, cy, rIn, innerTipA, innerTailA, dir > 0);
    } else {
      const ctrlR = Math.max(radius * 0.25, innerApex);
      ctx.quadraticCurveTo(
        Math.cos(midA) * ctrlR,
        Math.sin(midA) * ctrlR,
        tailX,
        tailY
      );
    }
    ctx.closePath();
  };

  // Layer 0 (Ascend Tier >= 2): Dual iridescent gold-crimson trailing ghost crescents
  if (ascendTier >= 2) {
    for (let g = 0; g < 2; g++) {
      ctx.save();
      ctx.rotate(-dir * (0.11 + g * 0.08) * (1 - u * 0.4));
      ctx.scale(1.06 + g * 0.05, 1.06 + g * 0.05);
      buildCrescent();
      ctx.strokeStyle = g === 0 ? 'rgba(244, 184, 62, 0.42)' : 'rgba(224, 58, 92, 0.34)';
      ctx.lineWidth = (heavy ? 5.8 : 4.2) * (1 - u * 0.4);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Layer 1: Dark sumi-e ink backing halo so bright smears stay razor-readable on ivory stone
  buildCrescent();
  ctx.lineWidth = isCharged ? 7.8 : (heavy ? 6.2 : 4.2);
  ctx.strokeStyle = heavy ? 'rgba(32, 20, 26, 0.36)' : 'rgba(34, 46, 62, 0.24)';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Slightly wider saturated trailing echo
  ctx.save();
  ctx.rotate(-dir * 0.075 * (1 - u));
  ctx.scale(0.93, 0.93);
  buildCrescent();
  ctx.fillStyle = style.base;
  ctx.globalAlpha = fade * (sl.alpha ?? 1) * (heavy ? 0.30 : 0.20);
  ctx.fill();
  ctx.restore();

  // Layer 2: CC0 Kenney slash texture layer aligned with arc sweep (normal backing + saturated mid)
  const texKey = sl.texKey || (isCharged || isCrit
    ? 'slash_04'
    : (heavy ? 'slash_03' : (dir > 0 ? 'slash_01' : 'slash_02')));
  const texKeyAlt = heavy ? 'slash_03' : 'slash_02';
  const texSize = radius * (isCharged ? 2.55 : (heavy ? 2.38 : 2.18));
  const texAngle = sl.angle + (u * dir * 0.14);

  ctx.save();
  ctx.rotate(texAngle);
  if (dir < 0) ctx.scale(1, -1);
  // Crisp dark/ink under-print for daylight readability
  drawVfxSprite(ctx, texKey, radius * 0.06, 0, texSize * 1.04, texSize * 0.96, 0, style.ink, fade * (heavy ? 0.44 : 0.28));
  // Rich school-tinted textured wave
  drawVfxSprite(ctx, texKey, radius * 0.04, 0, texSize, texSize * 0.94, 0, style.base, fade * (heavy ? 0.72 : 0.50));
  // Layered inner hot ribbon texture
  drawVfxSprite(ctx, texKeyAlt, radius * 0.02, 0, texSize * 0.92, texSize * 0.86, 0.05, style.mid, fade * 0.58, 'screen');
  // Hot white/gold core highlight texture
  drawVfxSprite(ctx, texKey, radius * 0.05, 0, texSize * 0.86, texSize * 0.82, 0, style.core, fade * (isCharged || isCrit ? 0.82 : 0.62), 'lighter');
  ctx.restore();

  // Layer 3: Primary eccentric crescent fill + luminous filament
  buildCrescent();
  ctx.fillStyle = fillCol;
  ctx.fill();

  if (absSweep > 0.22) {
    const midBandR = radius - w * 0.42;
    const bandTailA = tailA + (tipA - tailA) * 0.12;
    ctx.beginPath();
    ctx.arc(0, 0, midBandR, bandTailA, tipA, dir < 0);
    ctx.strokeStyle = heavy ? style.flare : 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = (heavy ? 4.8 : 2.8) * (1 - u * 0.42);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Additive razor outer edge highlight
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.arc(0, 0, radius, tailA, tipA, dir < 0);
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = (heavy ? 6.4 : 4.2) * (1 - u * 0.35);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // Layer 4: School-specific CC0 motif overlays along the arc
  const midX = Math.cos(midA) * (radius * 0.86);
  const midY = Math.sin(midA) * (radius * 0.86);
  if (sl.school === 'wind') {
    drawVfxSprite(ctx, 'twirl_01', 0, 0, radius * 2.15, radius * 2.15, midA + u * 1.6 * dir, style.mid, fade * 0.46, 'screen');
  } else if (sl.school === 'thunder') {
    drawVfxSprite(ctx, 'spark_01', midX, midY, radius * 0.92, radius * 0.92, midA + u * 4.0, style.mid, fade * 0.72, 'screen');
    drawVfxSprite(ctx, 'spark_01', tipX * 0.9, tipY * 0.9, radius * 0.62, radius * 0.62, tipA - 0.5, '#ffffff', fade * 0.78, 'lighter');
  } else if (sl.school === 'crimson') {
    drawVfxSprite(ctx, 'star_04', midX, midY, radius * 0.58, radius * 0.58, u * 1.5, style.mid, fade * 0.72, 'lighter');
    drawVfxSprite(ctx, 'star_04', tailX * 0.92, tailY * 0.92, radius * 0.38, radius * 0.38, -u * 2.1, '#ffd4e6', fade * 0.65, 'lighter');
  } else if (sl.school === 'heavy' || isCharged) {
    drawVfxSprite(ctx, 'scorch_02', midX * 0.92, midY * 0.92, radius * 0.86, radius * 0.86, midA, style.ink, fade * 0.28);
    drawVfxSprite(ctx, 'muzzle_02', tipX * 0.92, tipY * 0.92, radius * 0.76, radius * 0.76, tipA, style.flare, fade * 0.68, 'lighter');
  } else if (sl.school === 'ink') {
    drawVfxSprite(ctx, 'scorch_01', midX * 0.85, midY * 0.85, radius * 0.9, radius * 0.9, midA, style.ink, fade * 0.30);
  }

  // Layer 5: Bright leading-tip star + flare glint
  if (u < 0.62) {
    const tipFade = 1 - u / 0.62;
    const flareSize = (isCharged || isCrit ? 76 : (heavy ? 58 : 42)) * tipFade;
    const drewStar = drawVfxSprite(ctx, 'star_04', tipX, tipY, flareSize, flareSize, tipA + 0.3, style.flare, tipFade * 0.92, 'lighter');
    drawVfxSprite(ctx, 'flare_01', tipX, tipY, flareSize * 1.45, flareSize * 0.55, tipA + Math.PI * 0.5, '#ffffff', tipFade * 0.88, 'lighter');
    if (!drewStar) {
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipA + Math.PI * 0.5);
      drawFourPointFlare(ctx, flareSize * 0.35, 3.2 * tipFade, style.flare);
      drawFourPointFlare(ctx, flareSize * 0.22, 1.8 * tipFade, '#ffffff');
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(tipX, tipY, (heavy ? 7.8 : 5.4) * tipFade, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.92 * tipFade})`;
    ctx.fill();
  }

  // Ascend Tier 3 extra radiant outer spark ring
  if (ascendTier >= 3 && u < 0.5) {
    const af = 1 - u / 0.5;
    drawVfxSprite(ctx, 'magic_03', 0, 0, radius * 2.25, radius * 2.25, sl.angle + u * 0.8, '#ffcf5c', af * 0.36, 'screen');
  }

  ctx.restore();
}

export class VfxManager {
  constructor() {
    preloadVfxAssets();
    this.themeId = 'act1_sakura';
    this.slashes = [];
    this.cutLines = [];
    this.groundMarks = [];
    this.scorchDecals = [];
    this.particles = [];
    this.ambientParticles = [];
    this.lightningBolts = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.afterimages = [];
    this.severedHalves = [];
    this.swordWaves = [];
    this.inkTalismans = [];
    this.iaiRibbons = [];
    this.parryFlares = [];
    this.fxBursts = [];
    this.screenSlashes = [];
    this.impactFrame = null;
    this.zoomPunch = 0;
    this._timeSec = 0;
    this.resetForRoom('act1_sakura');
  }

  resetForRoom(themeId = 'act1_sakura') {
    this.themeId = themeId;
    this.slashes = [];
    this.cutLines = [];
    this.groundMarks = [];
    this.scorchDecals = [];
    this.particles = [];
    this.lightningBolts = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.afterimages = [];
    this.severedHalves = [];
    this.swordWaves = [];
    this.inkTalismans = [];
    this.iaiRibbons = [];
    this.parryFlares = [];
    this.fxBursts = [];
    this.screenSlashes = [];
    this.impactFrame = null;
    this.zoomPunch = 0;
    this.ambientParticles = [];

    const count = themeId === 'act3_jade' ? 48 : 66;
    for (let i = 0; i < count; i++) {
      this.ambientParticles.push(this._createAmbientParticle(themeId, i < count * 0.42));
    }
  }

  _createAmbientParticle(themeId, startGrounded = false) {
    const pal = resolveThemePalette(themeId);
    const isFeather = pal.particleType === 'feather';
    const isBamboo = pal.particleType === 'bamboo';
    const color1 = pick(pal.colors);
    const color2 = pick(pal.colors);
    const pad = ARENA.MARGIN || 68;
    const x = rand(pad * 0.4, ARENA.W - pad * 0.4);
    const y = rand(pad * 0.4, ARENA.H - pad * 0.4);
    const z = startGrounded ? 0 : rand(14, 130);

    return {
      kind: pal.particleType,
      x,
      y,
      z,
      vx: startGrounded ? 0 : rand(-24, -6),
      vy: startGrounded ? 0 : rand(12, 34),
      vz: startGrounded ? 0 : rand(-14, -5),
      rot: rand(0, Math.PI * 2),
      rotSpd: startGrounded ? 0 : rand(-2.4, 2.4),
      flipPhase: rand(0, Math.PI * 2),
      flipSpd: rand(2.2, 4.8),
      size: isFeather ? rand(7.5, 13) : (isBamboo ? rand(8, 13.5) : rand(4.5, 8.2)),
      grounded: startGrounded,
      groundedLife: startGrounded ? rand(8, 22) : 0,
      color1,
      color2,
      alpha: isFeather ? rand(0.75, 0.96) : rand(0.68, 0.92),
      windMemory: 0
    };
  }

  _pushFxBurst(burst) {
    this.fxBursts.push(burst);
    if (this.fxBursts.length > 34) this.fxBursts.shift();
  }

  spawnSlash(opts = {}) {
    const heavy = Boolean(opts.heavy || opts.isChargedHeavy);
    const dur = opts.dur || (heavy ? COMBAT_PHYSICS.SLASH_DUR_HEAVY : COMBAT_PHYSICS.SLASH_DUR_LIGHT);
    const slash = {
      x: opts.x || 0,
      y: opts.y || 0,
      angle: opts.angle || 0,
      dir: opts.dir < 0 ? -1 : 1,
      radius: opts.radius || (heavy ? 112 : 94),
      heavy,
      halfSpan: opts.halfSpan ?? (heavy
        ? COMBAT_PHYSICS.SLASH_HALF_SPAN_HEAVY
        : COMBAT_PHYSICS.SLASH_HALF_SPAN_LIGHT),
      fillStyle: opts.fillStyle || (heavy ? 'rgba(220, 74, 74, 0.72)' : 'rgba(255, 253, 248, 0.88)'),
      edgeStroke: opts.edgeStroke || (heavy ? '#fff3cf' : '#ffffff'),
      school: opts.school || null,
      weaponId: opts.weaponId || null,
      isChargedHeavy: Boolean(opts.isChargedHeavy),
      isCrit: Boolean(opts.isCrit),
      ascendTier: opts.ascendTier || 0,
      dur,
      elapsed: 0,
      t: 0,
      alpha: opts.alpha ?? 1
    };
    this.slashes.push(slash);
    if (this.slashes.length > 28) this.slashes.shift();

    // Subtle school accent spark burst on charged / ascended / crimson swings
    if (slash.isChargedHeavy || slash.school === 'crimson' || slash.school === 'thunder') {
      const st = resolveSlashStyle(slash);
      const count = slash.isChargedHeavy ? 9 : 4;
      for (let i = 0; i < count; i++) {
        const a = slash.angle + rand(-slash.halfSpan * 0.7, slash.halfSpan * 0.7);
        const r = slash.radius * rand(0.65, 1.02);
        const spd = rand(80, slash.isChargedHeavy ? 260 : 160);
        this.particles.push({
          kind: slash.school === 'crimson' ? 'petal' : (i % 2 === 0 ? 'diamond' : 'spark'),
          x: slash.x + Math.cos(a) * r,
          y: slash.y + Math.sin(a) * r,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: rand(2.4, slash.isChargedHeavy ? 5.2 : 3.8),
          len: rand(10, 20),
          rot: a,
          rotSpd: rand(-6, 6),
          color: i % 3 === 0 ? '#ffffff' : st.mid,
          life: rand(0.18, 0.36),
          maxLife: 0.36,
          drag: 0.04,
          gravity: slash.school === 'crimson' ? 36 : 0
        });
      }
    }
    if (slash.isChargedHeavy) {
      this.spawnScorchDecal(
        slash.x + Math.cos(slash.angle) * slash.radius * 0.52,
        slash.y + Math.sin(slash.angle) * slash.radius * 0.52,
        slash.radius * 0.68,
        slash.angle,
        'crack'
      );
    }
    return slash;
  }

  spawnCritFlash(x, y, angle = 0, color = '#ff5e42') {
    this._pushFxBurst({
      kind: 'crit',
      x,
      y,
      angle,
      color,
      size: 108,
      life: 0.28,
      maxLife: 0.28
    });
    this.spawnCutLine(x, y, angle + rand(-0.2, 0.2), 148, color, 4.8);
    for (let i = 0; i < 8; i++) {
      const a = angle + rand(-1.1, 1.1);
      const spd = rand(210, 480);
      this.particles.push({
        kind: i % 3 === 0 ? 'diamond' : 'spark',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: rand(2.8, 5.2),
        len: rand(16, 30),
        rot: a,
        rotSpd: 0,
        color: i % 2 === 0 ? '#ffdf78' : color,
        life: rand(0.18, 0.34),
        maxLife: 0.34,
        drag: 0.018,
        gravity: 0
      });
    }
  }

  spawnChargeGlint(x, y, angle = 0, color = '#f5b83d') {
    this._pushFxBurst({
      kind: 'charge',
      x,
      y,
      angle,
      color,
      size: 98,
      life: 0.34,
      maxLife: 0.34
    });
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + rand(-0.15, 0.15);
      const spd = rand(110, 290);
      this.particles.push({
        kind: 'diamond',
        x: x + Math.cos(a) * 10,
        y: y + Math.sin(a) * 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: rand(2.4, 4.4),
        len: 12,
        rot: a,
        rotSpd: rand(-4, 4),
        color: i % 2 === 0 ? '#fff9d6' : color,
        life: rand(0.22, 0.40),
        maxLife: 0.40,
        drag: 0.025,
        gravity: 0
      });
    }
  }

  spawnSheatheGlint(x, y, color = '#fff7d6') {
    this._pushFxBurst({
      kind: 'sheathe',
      x,
      y,
      angle: 0,
      color,
      size: 88,
      life: 0.32,
      maxLife: 0.32
    });
    this.spawnCutLine(x, y, 0, 128, color, 3.2);
  }

  spawnGuardBreakBurst(x, y, color = '#e8a934', radius = 140) {
    this._pushFxBurst({
      kind: 'guard_break',
      x,
      y,
      angle: rand(0, Math.PI * 2),
      color,
      size: radius * 1.42,
      life: 0.48,
      maxLife: 0.48
    });
    this.spawnShockwave(x, y, radius, color, 6.2);
    this.spawnShockwave(x, y, radius * 0.72, '#ffffff', 3.4);
    this.spawnScorchDecal(x, y, radius * 0.56, rand(0, Math.PI * 2), 'crack');
    for (let i = 0; i < 20; i++) {
      const a = (Math.PI * 2 * i) / 20 + rand(-0.18, 0.18);
      const spd = rand(180, 460);
      this.particles.push({
        kind: i % 2 === 0 ? 'diamond' : 'spark',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: rand(3.2, 6.2),
        len: rand(16, 28),
        rot: a,
        rotSpd: rand(-8, 8),
        color: i % 3 === 0 ? '#ffffff' : color,
        life: rand(0.26, 0.52),
        maxLife: 0.52,
        drag: 0.02,
        gravity: 38
      });
    }
    this.applyWindImpulse(x, y, 0, radius * 1.3, 300);
  }

  spawnScorchDecal(x, y, radius = 85, angle = 0, style = 'scorch') {
    const maxLife = rand(10.0, 15.0);
    this.scorchDecals.push({
      x,
      y,
      radius,
      angle,
      style,
      texKey: style === 'crack' ? 'scorch_02' : 'scorch_01',
      life: maxLife,
      maxLife,
      alpha: style === 'crack' ? 0.34 : 0.42
    });
    if (this.scorchDecals.length > 36) this.scorchDecals.shift();
  }

  spawnExecutionFinisher(x, y, angle = -0.35, tier = 'normal', color = '#dc3c3c') {
    const isBoss = tier === 'boss' || tier === 'boss_phase';
    const isElite = tier === 'elite';
    const scale = isBoss ? 1.85 : (isElite ? 1.38 : 1.0);
    const slashLen = isBoss ? 520 : (isElite ? 340 : 210);

    // World-space catastrophic rending slash & scorch
    this._pushFxBurst({
      kind: 'finisher',
      x,
      y,
      angle,
      color,
      size: 165 * scale,
      life: isBoss ? 0.58 : (isElite ? 0.44 : 0.34),
      maxLife: isBoss ? 0.58 : (isElite ? 0.44 : 0.34)
    });
    this.spawnScorchDecal(x, y, 88 * scale, angle, 'crack');
    this.spawnCutLine(x, y, angle, slashLen, color, isBoss ? 10.5 : (isElite ? 7.6 : 5.6));
    if (isBoss) {
      this.spawnCutLine(x, y, angle + Math.PI * 0.48, slashLen * 0.88, '#ffd468', 8.2);
      this.spawnShockwave(x, y, 270, color, 8.2);
      this.spawnShockwave(x, y, 195, '#ffdf78', 5.2);
      this.spawnShockwave(x, y, 130, '#ffffff', 4.0);
    } else if (isElite) {
      this.spawnShockwave(x, y, 190, color, 6.4);
      this.spawnShockwave(x, y, 128, '#fff7d6', 3.4);
    } else {
      this.spawnShockwave(x, y, 126, color, 4.8);
    }

    const pal = resolveThemePalette(this.themeId);
    const burstCount = isBoss ? 44 : (isElite ? 28 : 16);
    for (let i = 0; i < burstCount; i++) {
      const a = angle + (i % 2 === 0 ? 0 : Math.PI) + rand(-1.35, 1.35);
      const spd = rand(120, isBoss ? 680 : 480);
      const r = Math.random();
      const kind = r < 0.34 ? 'ink' : (r < 0.62 ? pal.particleType : (r < 0.82 ? 'diamond' : 'spark'));
      this.particles.push({
        kind,
        x: x + rand(-10, 10),
        y: y + rand(-10, 10),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: kind === 'ink' ? rand(5, 12.5) : rand(3.2, 8.2),
        len: rand(16, 36),
        rot: rand(0, Math.PI * 2),
        rotSpd: rand(-9, 9),
        color: kind === 'ink' ? pal.ink : (i % 4 === 0 ? '#ffd86b' : (i % 3 === 0 ? color : pick(pal.colors))),
        life: rand(0.32, isBoss ? 0.92 : 0.64),
        maxLife: isBoss ? 0.92 : 0.64,
        drag: kind === 'ink' ? 0.015 : 0.04,
        gravity: kind === 'ink' ? 28 : (kind === 'petal' ? 42 : 0)
      });
    }
    if (this.particles.length > 420) {
      this.particles.splice(0, this.particles.length - 420);
    }

    // Screen-space dramatic impact frame + speed lines + diagonal rending cuts + camera zoom punch
    const frameDur = isBoss ? 0.10 : (isElite ? 0.065 : 0.045);
    this.impactFrame = {
      tier,
      color,
      x,
      y,
      angle,
      life: frameDur,
      maxLife: frameDur,
      seed: rand(0, 1000)
    };
    this.screenSlashes.push({
      x,
      y,
      angle,
      color,
      tier,
      life: isBoss ? 0.42 : (isElite ? 0.30 : 0.22),
      maxLife: isBoss ? 0.42 : (isElite ? 0.30 : 0.22)
    });
    if (isBoss) {
      this.screenSlashes.push({
        x,
        y,
        angle: angle + Math.PI * 0.48,
        color: '#ffcf5c',
        tier: 'boss_cross',
        life: 0.38,
        maxLife: 0.38
      });
    }
    if (this.screenSlashes.length > 10) {
      this.screenSlashes.splice(0, this.screenSlashes.length - 10);
    }
    this.zoomPunch = Math.max(this.zoomPunch, isBoss ? 0.12 : (isElite ? 0.075 : 0.04));
    this.applyWindImpulse(x, y, angle, 240 * scale, 360 * scale);
  }

  spawnCutLine(x, y, angle, length = 150, color = '#ffffff', width = 4.2) {
    this.cutLines.push({
      x,
      y,
      angle,
      length,
      color,
      width,
      life: 0.24,
      maxLife: 0.24
    });
    if (this.cutLines.length > 36) this.cutLines.shift();
  }

  spawnGroundMark(x, y, angle, length = 92, alpha = 0.28) {
    const maxLife = rand(8.5, 12.2);
    this.groundMarks.push({
      x,
      y,
      angle,
      length,
      width: rand(3.2, 6.2),
      alpha,
      life: maxLife,
      maxLife,
      splatterSeed: rand(0, 100),
      curve: rand(-12, 12)
    });
    if (this.groundMarks.length > 64) this.groundMarks.shift();
  }

  spawnHitSparks(x, y, angle, count = 10, color = '#f6c366', isHeavy = false) {
    const pal = resolveThemePalette(this.themeId);
    const total = Math.max(4, count);
    if (isHeavy) {
      this._pushFxBurst({
        kind: 'hit_heavy',
        x,
        y,
        angle,
        color,
        size: 68,
        life: 0.18,
        maxLife: 0.18
      });
    }
    for (let i = 0; i < total; i++) {
      const spread = isHeavy ? 1.55 : 1.15;
      const a = angle + rand(-spread, spread);
      const speed = rand(isHeavy ? 170 : 120, isHeavy ? 520 : 380);
      const isInk = i % 3 === 0;
      const isPetal = i % 5 === 0 && !isInk;
      this.particles.push({
        kind: isInk ? 'ink' : (isPetal ? pal.particleType : 'spark'),
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: isInk ? rand(3.5, isHeavy ? 8.2 : 6) : (isPetal ? rand(5, 8.5) : rand(2.2, 4.4)),
        len: isHeavy ? rand(13, 24) : rand(9, 17),
        rot: a,
        rotSpd: rand(-8, 8),
        color: isInk ? pal.ink : (isPetal ? pick(pal.colors) : color),
        life: rand(0.18, isHeavy ? 0.48 : 0.34),
        maxLife: 0.48,
        drag: isInk ? 0.008 : 0.018,
        gravity: isPetal ? 50 : 0
      });
    }
    if (this.particles.length > 420) {
      this.particles.splice(0, this.particles.length - 420);
    }
  }

  spawnParryBurst(x, y) {
    this.parryFlares.push({
      x,
      y,
      life: 0.38,
      maxLife: 0.38,
      rot: rand(-0.18, 0.18),
      size: 132
    });
    this._pushFxBurst({
      kind: 'parry_ring',
      x,
      y,
      angle: rand(0, Math.PI),
      color: '#f5b83d',
      size: 175,
      life: 0.40,
      maxLife: 0.40
    });
    this.spawnShockwave(x, y, 138, '#e8a934', 6.8);
    this.spawnShockwave(x, y, 92, '#ffffff', 3.6);
    this.spawnCutLine(x, y, 0.12, 210, '#fff7d6', 5.6);
    this.spawnCutLine(x, y, Math.PI * 0.5 + 0.12, 210, '#e8a934', 4.8);
    this.zoomPunch = Math.max(this.zoomPunch, 0.035);

    for (let i = 0; i < 26; i++) {
      const a = (Math.PI * 2 * i) / 26 + rand(-0.12, 0.12);
      const speed = rand(210, 560);
      this.particles.push({
        kind: i % 3 === 0 ? 'diamond' : 'spark',
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: rand(2.6, 5.4),
        len: rand(16, 30),
        rot: a,
        rotSpd: 0,
        color: i % 2 === 0 ? '#ffd86b' : '#fffdf4',
        life: rand(0.24, 0.46),
        maxLife: 0.46,
        drag: 0.015,
        gravity: 0
      });
    }
    this.applyWindImpulse(x, y, 0, 210, 340);
  }

  spawnShockwave(x, y, maxRadius = 110, color = '#dc4a4a', lineWidth = 4.5) {
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius,
      color,
      lineWidth,
      life: 0.34,
      maxLife: 0.34
    });
    if (this.shockwaves.length > 26) this.shockwaves.shift();
  }

  spawnLightning(x1, y1, x2, y2, color = '#2f9ed6') {
    const buildBranch = (ax, ay, bx, by, depth, jitter) => {
      const pts = [{ x: ax, y: ay }];
      const dist = Math.max(1, Math.hypot(bx - ax, by - ay));
      const segs = Math.max(4, Math.min(10, Math.round(dist / 34)));
      const perpX = -(by - ay) / dist;
      const perpY = (bx - ax) / dist;
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const offset = rand(-jitter, jitter) * Math.sin(t * Math.PI);
        pts.push({
          x: lerp(ax, bx, t) + perpX * offset,
          y: lerp(ay, by, t) + perpY * offset
        });
      }
      pts.push({ x: bx, y: by });
      if (depth > 0 && pts.length > 3) {
        const forkIdx = Math.floor(pts.length * rand(0.35, 0.65));
        const fp = pts[forkIdx];
        const ang = angleTo(ax, ay, bx, by) + pick([-0.65, 0.65]) * rand(0.6, 1.1);
        const len = dist * rand(0.24, 0.38);
        return {
          pts,
          branches: [buildBranch(fp.x, fp.y, fp.x + Math.cos(ang) * len, fp.y + Math.sin(ang) * len, depth - 1, jitter * 0.55)]
        };
      }
      return { pts, branches: [] };
    };

    this.lightningBolts.push({
      tree: buildBranch(x1, y1, x2, y2, 1, 24),
      x1,
      y1,
      x2,
      y2,
      color,
      life: 0.24,
      maxLife: 0.24
    });
    if (this.lightningBolts.length > 18) this.lightningBolts.shift();
  }

  spawnAfterimage(x, y, facing = 1, color = '#3b6ea8', bobY = 0) {
    this.afterimages.push({
      x,
      y: y + bobY,
      facing,
      color,
      life: 0.28,
      maxLife: 0.28
    });
    if (this.afterimages.length > 32) this.afterimages.shift();
  }

  spawnIaiRibbon(x1, y1, x2, y2, color = '#3b6ea8') {
    const angle = angleTo(x1, y1, x2, y2);
    const length = Math.hypot(x2 - x1, y2 - y1);
    this.iaiRibbons.push({
      x1,
      y1,
      x2,
      y2,
      angle,
      length,
      color,
      life: 0.44,
      maxLife: 0.44
    });
    this.spawnGroundMark((x1 + x2) * 0.5, (y1 + y2) * 0.5, angle, Math.min(260, length * 0.9), 0.26);

    // Endpoint cold glints for dramatic Iai dash clarity
    this._pushFxBurst({
      kind: 'sheathe',
      x: x1,
      y: y1,
      angle,
      color,
      size: 72,
      life: 0.22,
      maxLife: 0.22
    });
    this._pushFxBurst({
      kind: 'crit',
      x: x2,
      y: y2,
      angle,
      color,
      size: 92,
      life: 0.26,
      maxLife: 0.26
    });

    const steps = Math.max(2, Math.floor(length / 72));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.applyWindImpulse(lerp(x1, x2, t), lerp(y1, y2, t), angle, 118, 290);
    }
    for (let i = 0; i < 16; i++) {
      const t = rand(0.05, 0.95);
      const px = lerp(x1, x2, t) + rand(-10, 10);
      const py = lerp(y1, y2, t) + rand(-10, 10);
      const speed = rand(60, 240);
      this.particles.push({
        kind: i % 4 === 0 ? 'diamond' : 'spark',
        x: px,
        y: py,
        vx: Math.cos(angle) * speed + rand(-40, 40),
        vy: Math.sin(angle) * speed + rand(-40, 40),
        size: rand(2.2, 4.2),
        len: rand(14, 30),
        rot: angle,
        rotSpd: 0,
        color: i % 3 === 0 ? '#ffffff' : color,
        life: rand(0.22, 0.40),
        maxLife: 0.40,
        drag: 0.03,
        gravity: 0
      });
    }
  }

  spawnSeveredKill(x, y, angle = 0, radius = 24, color = '#475569', accentColor = '#dc4a4a') {
    const pal = resolveThemePalette(this.themeId);
    const perpX = -Math.sin(angle);
    const perpY = Math.cos(angle);
    const alongX = Math.cos(angle);
    const alongY = Math.sin(angle);

    for (const side of [-1, 1]) {
      this.severedHalves.push({
        x: x + perpX * side * 3,
        y: y + perpY * side * 3,
        vx: perpX * side * rand(55, 92) + alongX * side * rand(18, 42),
        vy: perpY * side * rand(55, 92) + alongY * side * rand(18, 42),
        angle,
        rot: 0,
        rotSpd: side * rand(0.9, 1.8),
        side,
        radius,
        color,
        accentColor,
        life: 0.62,
        maxLife: 0.62
      });
    }

    this.spawnCutLine(x, y, angle, radius * 5.4, '#ffffff', 5.4);
    this.spawnGroundMark(x, y, angle, radius * 3.4, 0.36);
    this.spawnScorchDecal(x, y, radius * 2.1, angle, 'scorch');
    this._pushFxBurst({
      kind: 'hit_heavy',
      x,
      y,
      angle,
      color: accentColor,
      size: radius * 3.4,
      life: 0.24,
      maxLife: 0.24
    });

    for (let i = 0; i < 18; i++) {
      const a = angle + (i % 2 === 0 ? 0 : Math.PI) + rand(-0.9, 0.9);
      const speed = rand(85, 340);
      const isInk = i % 2 === 0;
      this.particles.push({
        kind: isInk ? 'ink' : pal.particleType,
        x: x + rand(-8, 8),
        y: y + rand(-8, 8),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: isInk ? rand(4.5, 10.5) : rand(5.5, 10),
        len: 0,
        rot: rand(0, Math.PI * 2),
        rotSpd: rand(-5, 5),
        color: isInk ? pal.ink : (i % 3 === 0 ? accentColor : pick(pal.colors)),
        life: rand(0.38, 0.78),
        maxLife: 0.78,
        drag: isInk ? 0.014 : 0.08,
        gravity: isInk ? 25 : 42
      });
    }
    this.applyWindImpulse(x, y, angle, 145, 280);
  }

  spawnFloatingText(x, y, text, color = '#1e293b', scale = 1.0) {
    this.floatingTexts.push({
      x: x + rand(-14, 14),
      y: y + rand(-8, 4),
      vy: -56 - scale * 18,
      text: String(text),
      color,
      scale,
      life: 0.78 + (scale > 1.15 ? 0.16 : 0),
      maxLife: 0.78 + (scale > 1.15 ? 0.16 : 0),
      age: 0
    });
    if (this.floatingTexts.length > 42) this.floatingTexts.shift();
  }

  applyWindImpulse(x, y, angle, radius = 150, force = 260) {
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const r2 = radius * radius;
    for (let i = 0; i < this.ambientParticles.length; i++) {
      const p = this.ambientParticles[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const d = Math.max(1, Math.sqrt(d2));
      const falloff = 1 - d / radius;
      const swirlX = -dy / d;
      const swirlY = dx / d;
      const push = force * falloff;
      p.vx += (dirX * 0.72 + (dx / d) * 0.36 + swirlX * 0.32) * push;
      p.vy += (dirY * 0.72 + (dy / d) * 0.36 + swirlY * 0.32) * push;
      if (p.grounded) {
        p.grounded = false;
        p.z = Math.max(p.z, 2);
        p.vz = rand(48, 125) * falloff;
      } else {
        p.vz += rand(20, 72) * falloff;
      }
      p.rotSpd += rand(-6, 6) * falloff;
      p.windMemory = Math.min(1, p.windMemory + falloff * 0.9);
    }
  }

  update(dt, realDt, hitstopActive = false, themeId = null) {
    if (themeId && themeId !== this.themeId) {
      this.themeId = themeId;
    }

    const rDt = Math.max(0, realDt || dt || 0);
    const simDt = hitstopActive ? 0 : Math.max(0, dt || 0);
    this._timeSec += rDt;

    // Smooth camera zoom punch spring decay even across hitstop
    if (this.zoomPunch > 0.0005) {
      this.zoomPunch *= Math.pow(0.015, rDt);
      if (this.zoomPunch < 0.0005) this.zoomPunch = 0;
    }

    // Impact frame & screen slashes always tick in real time so flashes stay crisp
    if (this.impactFrame) {
      this.impactFrame.life -= rDt;
      if (this.impactFrame.life <= 0) this.impactFrame = null;
    }
    for (let i = this.screenSlashes.length - 1; i >= 0; i--) {
      const ss = this.screenSlashes[i];
      ss.life -= rDt;
      if (ss.life <= 0) this.screenSlashes.splice(i, 1);
    }

    // Always let cutLines, parryFlares, fxBursts and slash shimmer tick subtly during hitstop
    const slashStep = hitstopActive ? rDt * 0.24 : simDt;
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.elapsed += slashStep;
      sl.t = clamp(sl.elapsed / Math.max(0.001, sl.dur), 0, 1);
      if (sl.elapsed >= sl.dur) this.slashes.splice(i, 1);
    }

    const flashStep = hitstopActive ? rDt * 0.42 : simDt;
    for (let i = this.cutLines.length - 1; i >= 0; i--) {
      const c = this.cutLines[i];
      c.life -= flashStep;
      if (c.life <= 0) this.cutLines.splice(i, 1);
    }

    const parryStep = hitstopActive ? rDt * 0.52 : simDt;
    for (let i = this.parryFlares.length - 1; i >= 0; i--) {
      const pf = this.parryFlares[i];
      pf.life -= parryStep;
      if (pf.life <= 0) this.parryFlares.splice(i, 1);
    }

    for (let i = this.fxBursts.length - 1; i >= 0; i--) {
      const fb = this.fxBursts[i];
      fb.life -= parryStep;
      if (fb.life <= 0) this.fxBursts.splice(i, 1);
    }

    if (hitstopActive) return;

    for (let i = this.groundMarks.length - 1; i >= 0; i--) {
      const m = this.groundMarks[i];
      m.life -= simDt;
      if (m.life <= 0) this.groundMarks.splice(i, 1);
    }

    for (let i = this.scorchDecals.length - 1; i >= 0; i--) {
      const sd = this.scorchDecals[i];
      sd.life -= simDt;
      if (sd.life <= 0) this.scorchDecals.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= simDt;
      const p = 1 - clamp(sw.life / sw.maxLife, 0, 1);
      sw.radius = lerp(12, sw.maxRadius, 1 - Math.pow(1 - p, 2.6));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const bolt = this.lightningBolts[i];
      bolt.life -= simDt;
      if (bolt.life <= 0) this.lightningBolts.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life -= simDt;
      if (a.life <= 0) this.afterimages.splice(i, 1);
    }

    for (let i = this.iaiRibbons.length - 1; i >= 0; i--) {
      const r = this.iaiRibbons[i];
      r.life -= simDt;
      if (r.life <= 0) this.iaiRibbons.splice(i, 1);
    }

    for (let i = this.severedHalves.length - 1; i >= 0; i--) {
      const h = this.severedHalves[i];
      h.life -= simDt;
      const damp = Math.pow(0.06, simDt);
      h.x += h.vx * simDt;
      h.y += h.vy * simDt;
      h.vx *= damp;
      h.vy *= damp;
      h.rot += h.rotSpd * simDt;
      h.rotSpd *= Math.pow(0.25, simDt);
      if (h.life <= 0) this.severedHalves.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= simDt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const damp = Math.pow(pt.drag || 0.02, simDt);
      pt.x += pt.vx * simDt;
      pt.y += pt.vy * simDt;
      pt.vx *= damp;
      pt.vy = pt.vy * damp + (pt.gravity || 0) * simDt;
      pt.rot += (pt.rotSpd || 0) * simDt;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.age += simDt;
      ft.life -= simDt;
      ft.y += ft.vy * simDt;
      ft.vy *= Math.pow(0.14, simDt);
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    const breezeBaseX = this.themeId === 'act3_jade' ? -18 : -26;
    const breezeBaseY = this.themeId === 'act2_bamboo' ? 14 : 22;
    for (let i = 0; i < this.ambientParticles.length; i++) {
      const p = this.ambientParticles[i];
      p.windMemory = Math.max(0, p.windMemory - simDt * 0.7);
      if (p.grounded) {
        p.groundedLife -= simDt;
        if (p.groundedLife <= 0) {
          this.ambientParticles[i] = this._createAmbientParticle(this.themeId, false);
          this.ambientParticles[i].x = rand(ARENA.W * 0.55, ARENA.W + 90);
          this.ambientParticles[i].y = rand(-40, ARENA.H * 0.6);
        }
        continue;
      }

      p.flipPhase += p.flipSpd * simDt;
      const flutterX = Math.sin(p.flipPhase * 1.15) * (p.kind === 'feather' ? 16 : 24);
      const flutterY = Math.cos(p.flipPhase * 0.85) * 14;
      const drag = Math.pow(0.18, simDt);

      p.vx = lerp(breezeBaseX + flutterX, p.vx * drag, 0.78);
      p.vy = lerp(breezeBaseY + flutterY, p.vy * drag, 0.78);
      p.vz = Math.max(-28, p.vz - 52 * simDt);

      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
      p.z += p.vz * simDt;
      p.rot += p.rotSpd * simDt;
      p.rotSpd = lerp(p.rotSpd, Math.sin(p.flipPhase) * 1.6, simDt * 2.2);

      if (p.z <= 0) {
        p.z = 0;
        p.vz = 0;
        p.vx = 0;
        p.vy = 0;
        p.rotSpd = 0;
        p.grounded = true;
        p.groundedLife = rand(6, 16);
      }

      if (p.x < -110 || p.x > ARENA.W + 130 || p.y < -110 || p.y > ARENA.H + 110) {
        const respawn = this._createAmbientParticle(this.themeId, false);
        if (Math.random() < 0.65) {
          respawn.x = ARENA.W + rand(10, 75);
          respawn.y = rand(-30, ARENA.H * 0.85);
        } else {
          respawn.x = rand(80, ARENA.W + 40);
          respawn.y = -rand(10, 60);
        }
        this.ambientParticles[i] = respawn;
      }
    }
  }

  _drawAmbientShape(ctx, p, isShadow = false) {
    ctx.save();
    const liftScale = 1 + clamp(p.z / 120, 0, 0.55);
    const flip = Math.cos(p.flipPhase);
    ctx.translate(p.x + (isShadow ? p.z * 0.28 : 0), p.y + (isShadow ? p.z * 0.24 : -p.z * 0.42));
    ctx.rotate(p.rot);
    ctx.scale(liftScale, Math.max(0.28, Math.abs(flip)) * liftScale);

    if (isShadow) {
      const shAlpha = p.grounded ? 0.14 : clamp(0.11 - p.z * 0.0005, 0.03, 0.11);
      ctx.fillStyle = `rgba(60, 72, 84, ${shAlpha})`;
    } else {
      ctx.globalAlpha = p.grounded ? p.alpha * 0.88 : p.alpha;
    }

    if (p.kind === 'petal') {
      const s = p.size;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.7);
      ctx.bezierCurveTo(s * 0.95, -s * 0.55, s * 0.9, s * 0.65, 0, s * 0.95);
      ctx.bezierCurveTo(-s * 0.9, s * 0.65, -s * 0.95, -s * 0.55, 0, -s * 0.7);
      ctx.closePath();
      if (!isShadow) {
        const g = ctx.createLinearGradient(0, -s, 0, s);
        g.addColorStop(0, p.color1);
        g.addColorStop(1, p.color2);
        ctx.fillStyle = g;
      }
      ctx.fill();
      if (!isShadow) {
        ctx.strokeStyle = 'rgba(218, 120, 148, 0.25)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    } else if (p.kind === 'bamboo') {
      const s = p.size;
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.quadraticCurveTo(0, -s * 0.42, s, 0);
      ctx.quadraticCurveTo(0, s * 0.42, -s, 0);
      ctx.closePath();
      if (!isShadow) ctx.fillStyle = p.color1;
      ctx.fill();
      if (!isShadow) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.8, 0);
        ctx.lineTo(s * 0.8, 0);
        ctx.strokeStyle = 'rgba(235, 248, 232, 0.55)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    } else {
      const s = p.size;
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.quadraticCurveTo(-s * 0.1, -s * 0.46, s * 0.95, -s * 0.08);
      ctx.quadraticCurveTo(s * 0.15, s * 0.36, -s, 0);
      ctx.closePath();
      if (!isShadow) ctx.fillStyle = p.color1;
      ctx.fill();
      if (!isShadow) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.95, 0.5);
        ctx.lineTo(s * 0.78, -s * 0.05);
        ctx.strokeStyle = 'rgba(216, 178, 104, 0.52)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  renderGroundLayer(ctx) {
    // 1. Persistent battle scorch & cracked stone decals (Kenney scorch_01 / scorch_02)
    for (let i = 0; i < this.scorchDecals.length; i++) {
      const sd = this.scorchDecals[i];
      const lr = clamp(sd.life / sd.maxLife, 0, 1);
      const a = sd.alpha * Math.pow(lr, 0.65);
      if (a <= 0.008) continue;

      const drew = drawVfxSprite(
        ctx,
        sd.texKey,
        sd.x,
        sd.y,
        sd.radius * 2,
        sd.radius * 1.48,
        sd.angle,
        sd.style === 'crack' ? '#2c3038' : '#3a2b24',
        a
      );
      if (!drew) {
        ctx.save();
        ctx.translate(sd.x, sd.y);
        ctx.rotate(sd.angle);
        ctx.globalAlpha = a * 0.5;
        ctx.fillStyle = '#32363e';
        ctx.beginPath();
        ctx.ellipse(0, 0, sd.radius * 0.7, sd.radius * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Subtle glowing ember core while fresh
      if (lr > 0.78) {
        const ember = ((lr - 0.78) / 0.22) * (0.72 + Math.sin(this._timeSec * 12 + sd.x) * 0.2);
        drawVfxSprite(ctx, 'light_01', sd.x, sd.y, sd.radius * 0.85, sd.radius * 0.62, 0, '#ff8e3c', ember * 0.36, 'lighter');
      }
    }

    // 2. Persistent fading sumi-e ink ground slash marks
    for (let i = 0; i < this.groundMarks.length; i++) {
      const m = this.groundMarks[i];
      const lifeRatio = clamp(m.life / m.maxLife, 0, 1);
      const a = m.alpha * Math.pow(lifeRatio, 0.75);
      if (a <= 0.006) continue;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.globalAlpha = a;

      const hw = m.length * 0.5;
      ctx.beginPath();
      ctx.moveTo(-hw, 0);
      ctx.quadraticCurveTo(0, m.curve - m.width * 0.5, hw, 0);
      ctx.quadraticCurveTo(0, m.curve + m.width * 0.5, -hw, 0);
      ctx.closePath();
      ctx.fillStyle = '#2d3748';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-hw * 0.72, m.curve * 0.45);
      ctx.lineTo(hw * 0.72, m.curve * 0.45);
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.45)';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      const s = Math.sin(m.splatterSeed) * 14;
      ctx.beginPath();
      ctx.arc(s, m.curve + 7, 1.8, 0, Math.PI * 2);
      ctx.arc(-s * 0.7, m.curve - 6, 1.3, 0, Math.PI * 2);
      ctx.fillStyle = '#2d3748';
      ctx.fill();

      ctx.restore();
    }

    // 3. Grounded ambient petals/leaves/feathers and airborne shadows
    for (let i = 0; i < this.ambientParticles.length; i++) {
      const p = this.ambientParticles[i];
      if (p.grounded) {
        this._drawAmbientShape(ctx, p, true);
        this._drawAmbientShape(ctx, p, false);
      } else {
        this._drawAmbientShape(ctx, p, true);
      }
    }
  }

  _drawLightningTree(ctx, node, width, color) {
    if (!node || node.pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(node.pts[0].x, node.pts[0].y);
    for (let i = 1; i < node.pts.length; i++) {
      ctx.lineTo(node.pts[i].x, node.pts[i].y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    for (let i = 0; i < node.branches.length; i++) {
      this._drawLightningTree(ctx, node.branches[i], width * 0.56, color);
    }
  }

  _renderFxBurst(ctx, fb) {
    const p = clamp(fb.life / fb.maxLife, 0, 1);
    const inv = 1 - p;
    ctx.save();
    ctx.translate(fb.x, fb.y);

    if (fb.kind === 'crit') {
      const sz = fb.size * (0.7 + inv * 0.65);
      // Saturated backing for bright paper visibility
      drawVfxSprite(ctx, 'star_04', 0, 0, sz * 1.05, sz * 1.05, fb.angle, '#381515', p * 0.42);
      drawVfxSprite(ctx, 'star_04', 0, 0, sz, sz, fb.angle, fb.color, p * 0.92, 'screen');
      drawVfxSprite(ctx, 'flare_01', 0, 0, sz * 1.75, sz * 0.52, fb.angle, '#fff6d8', p * 0.95, 'lighter');
      drawVfxSprite(ctx, 'trace_01', Math.cos(fb.angle) * sz * 0.28, Math.sin(fb.angle) * sz * 0.28, sz * 1.35, sz * 0.44, fb.angle, '#ffdf78', p * 0.85, 'lighter');
      drawVfxSprite(ctx, 'star_04', 0, 0, sz * 0.62, sz * 0.62, fb.angle + 0.78, '#ffffff', p, 'lighter');
    } else if (fb.kind === 'charge') {
      const sz = fb.size * (0.55 + p * 0.55);
      const ringR = lerp(fb.size * 0.72, 16, Math.pow(inv, 0.7));
      ctx.strokeStyle = fb.color;
      ctx.globalAlpha = p * 0.82;
      ctx.lineWidth = 3.2 * p;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      drawVfxSprite(ctx, 'light_03', 0, 0, sz * 1.3, sz * 1.3, inv * 1.2, fb.color, p * 0.65, 'screen');
      drawVfxSprite(ctx, 'star_08', 0, 0, sz, sz, fb.angle + inv * 0.5, '#fff6d6', p * 0.95, 'lighter');
      drawVfxSprite(ctx, 'star_06', 0, 0, sz * 0.7, sz * 0.7, -inv * 0.8, '#ffffff', p, 'lighter');
    } else if (fb.kind === 'sheathe') {
      const sz = fb.size * (0.65 + inv * 0.48);
      drawVfxSprite(ctx, 'star_06', 0, 0, sz * 1.08, sz * 1.08, fb.angle, '#222e3e', p * 0.36);
      drawVfxSprite(ctx, 'star_06', 0, 0, sz, sz, fb.angle, fb.color, p * 0.94, 'lighter');
      drawVfxSprite(ctx, 'flare_01', 0, 0, sz * 2.1, sz * 0.34, fb.angle, '#ffffff', p * 0.98, 'lighter');
      ctx.globalAlpha = p * 0.95;
      drawFourPointFlare(ctx, sz * 0.42, 2.2 * p, '#ffffff');
    } else if (fb.kind === 'guard_break') {
      const sz = fb.size * (0.45 + Math.pow(inv, 0.55) * 0.95);
      drawVfxSprite(ctx, 'magic_05', 0, 0, sz, sz, fb.angle + inv * 1.3, '#3b2410', p * 0.34);
      drawVfxSprite(ctx, 'magic_05', 0, 0, sz * 0.96, sz * 0.96, fb.angle + inv * 1.3, fb.color, p * 0.88, 'screen');
      drawVfxSprite(ctx, 'muzzle_02', 0, 0, sz * 0.85, sz * 0.85, fb.angle, '#fff5d4', Math.pow(p, 1.3) * 0.9, 'lighter');
      drawVfxSprite(ctx, 'spark_05', 0, 0, sz * 0.9, sz * 0.9, -inv * 0.9, fb.color, p * 0.85, 'lighter');
    } else if (fb.kind === 'parry_ring') {
      const sz = fb.size * (0.42 + inv * 0.72);
      drawVfxSprite(ctx, 'magic_03', 0, 0, sz, sz, fb.angle + inv * 1.1, '#6e4512', p * 0.28);
      drawVfxSprite(ctx, 'magic_03', 0, 0, sz * 0.96, sz * 0.96, fb.angle + inv * 1.1, fb.color, p * 0.78, 'screen');
      drawVfxSprite(ctx, 'star_08', 0, 0, sz * 0.85, sz * 0.85, 0, '#fffdf0', Math.pow(p, 1.15), 'lighter');
    } else if (fb.kind === 'hit_heavy') {
      const sz = fb.size * (0.65 + inv * 0.55);
      drawVfxSprite(ctx, 'muzzle_02', 0, 0, sz, sz, fb.angle, fb.color, p * 0.72, 'screen');
      drawVfxSprite(ctx, 'star_04', 0, 0, sz * 0.72, sz * 0.72, fb.angle, '#fffdf4', p * 0.88, 'lighter');
    } else if (fb.kind === 'finisher') {
      const sz = fb.size * (0.6 + Math.pow(inv, 0.55) * 0.78);
      ctx.rotate(fb.angle);
      drawVfxSprite(ctx, 'slash_04', 0, 0, sz * 1.85, sz * 0.92, 0, '#1e1018', p * 0.55);
      drawVfxSprite(ctx, 'slash_04', 0, 0, sz * 1.78, sz * 0.86, 0, fb.color, p * 0.92, 'screen');
      drawVfxSprite(ctx, 'muzzle_02', 0, 0, sz * 1.1, sz * 1.1, -fb.angle, '#ffdf7c', Math.pow(p, 1.2) * 0.86, 'lighter');
      drawVfxSprite(ctx, 'star_08', 0, 0, sz * 1.32, sz * 1.32, -fb.angle + inv * 0.5, '#fffdf2', Math.pow(p, 1.1), 'lighter');
      drawVfxSprite(ctx, 'flare_01', 0, 0, sz * 2.4, sz * 0.45, 0, '#ffffff', p * 0.95, 'lighter');
    }

    ctx.restore();
  }

  renderForegroundLayer(ctx) {
    // 1. Dash / Iai afterimages
    for (let i = 0; i < this.afterimages.length; i++) {
      const a = this.afterimages[i];
      const r = clamp(a.life / a.maxLife, 0, 1);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.scale(a.facing || 1, 1);
      ctx.globalAlpha = r * 0.36;
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.moveTo(-16, 18);
      ctx.lineTo(-10, -8);
      ctx.lineTo(10, -8);
      ctx.lineTo(16, 18);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-24, -10);
      ctx.lineTo(0, -24);
      ctx.lineTo(24, -10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Iai pierce ribbons (enhanced with CC0 trace_01 high-speed streaks & star_04 dust)
    for (let i = 0; i < this.iaiRibbons.length; i++) {
      const r = this.iaiRibbons[i];
      const p = clamp(r.life / r.maxLife, 0, 1);
      ctx.save();
      ctx.translate(r.x1, r.y1);
      ctx.rotate(r.angle);
      ctx.globalAlpha = Math.pow(p, 0.85);

      const bandH = 28 * p;
      const grad = ctx.createLinearGradient(0, 0, r.length, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.25, r.color);
      grad.addColorStop(0.75, '#ffffff');
      grad.addColorStop(1, 'rgba(255,255,255,0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r.length * 0.5, -bandH * 0.5);
      ctx.lineTo(r.length, 0);
      ctx.lineTo(r.length * 0.5, bandH * 0.5);
      ctx.closePath();
      ctx.fill();

      // CC0 trace_01 luminous speed streaks along the wake
      drawVfxSprite(ctx, 'trace_01', r.length * 0.5, 0, r.length * 1.08, 42 * p + 10, 0, r.color, p * 0.68, 'screen');
      drawVfxSprite(ctx, 'trace_01', r.length * 0.52, 0, r.length * 0.96, 22 * p + 6, 0, '#ffffff', p * 0.88, 'lighter');
      drawVfxSprite(ctx, 'star_04', r.length * 0.25, -4, 34 * p, 34 * p, p * 2.2, '#ffffff', p * 0.72, 'lighter');
      drawVfxSprite(ctx, 'star_04', r.length * 0.74, 4, 42 * p, 42 * p, -p * 2.4, r.color, p * 0.78, 'lighter');

      // Razor bright center line
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2 * p;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r.length, 0);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(59, 110, 168, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(r.length * 0.08, -14 * p);
      ctx.lineTo(r.length * 0.92, -14 * p);
      ctx.moveTo(r.length * 0.14, 14 * p);
      ctx.lineTo(r.length * 0.86, 14 * p);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Severed kill halves sliding apart
    for (let i = 0; i < this.severedHalves.length; i++) {
      const h = this.severedHalves[i];
      const p = clamp(h.life / h.maxLife, 0, 1);
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.angle + h.rot);
      ctx.globalAlpha = Math.pow(p, 0.72);
      ctx.beginPath();
      if (h.side > 0) {
        ctx.rect(-h.radius * 1.4, -h.radius * 1.4, h.radius * 2.8, h.radius * 1.4);
      } else {
        ctx.rect(-h.radius * 1.4, 0, h.radius * 2.8, h.radius * 1.4);
      }
      ctx.clip();

      ctx.beginPath();
      ctx.arc(0, 0, h.radius * 0.92, 0, Math.PI * 2);
      ctx.fillStyle = h.color;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#1e293b';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, h.radius * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = h.accentColor;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.angle + h.rot);
      ctx.globalAlpha = p * 0.9;
      ctx.strokeStyle = '#fff5db';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-h.radius * 0.95, 0);
      ctx.lineTo(h.radius * 0.95, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Instant eccentric crescent slashes + CC0 slash texture overlays
    for (let i = 0; i < this.slashes.length; i++) {
      const sl = this.slashes[i];
      drawCrescentSmear(ctx, sl, sl.fillStyle, sl.edgeStroke);
    }

    // 5. Shockwave rings with subtle inner luminous halo
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      const p = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.save();
      // Subtle translucent inner wash halo
      const innerGrad = ctx.createRadialGradient(sw.x, sw.y, Math.max(1, sw.radius * 0.65), sw.x, sw.y, sw.radius + 4);
      innerGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      innerGrad.addColorStop(0.75, 'rgba(255, 248, 232, 0.14)');
      innerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalAlpha = Math.pow(p, 1.1);
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius + 4, 0, Math.PI * 2);
      ctx.fill();

      // Dark outer rim for daylight readability
      ctx.globalAlpha = Math.pow(p, 0.9) * 0.25;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.2, sw.lineWidth * p * 1.45);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Main ring stroke
      ctx.globalAlpha = Math.pow(p, 0.9);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(0.8, sw.lineWidth * p);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Hot inner specular arc
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.pow(p, 1.15) * 0.72;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.6, sw.lineWidth * p * 0.36);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, Math.max(2, sw.radius - sw.lineWidth * 0.25), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Lightning arcs + CC0 spark_01 glow flares
    for (let i = 0; i < this.lightningBolts.length; i++) {
      const bolt = this.lightningBolts[i];
      const p = clamp(bolt.life / bolt.maxLife, 0, 1);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = p * 0.42;
      this._drawLightningTree(ctx, bolt.tree, 9.5 * p, '#1d568c');
      ctx.globalAlpha = p * 0.85;
      this._drawLightningTree(ctx, bolt.tree, 4.6 * p, bolt.color);
      ctx.globalAlpha = p;
      this._drawLightningTree(ctx, bolt.tree, 1.9 * p, '#ffffff');
      ctx.restore();

      const midX = (bolt.x1 + bolt.x2) * 0.5;
      const midY = (bolt.y1 + bolt.y2) * 0.5;
      drawVfxSprite(ctx, 'spark_01', bolt.x2, bolt.y2, 54 * p + 12, 54 * p + 12, this._timeSec * 14, bolt.color, p * 0.78, 'lighter');
      drawVfxSprite(ctx, 'light_01', midX, midY, 64 * p, 64 * p, 0, '#78caff', p * 0.42, 'screen');
    }

    // 7. Sparks, ink splatters & kill petals
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      const p = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.globalAlpha = clamp(p * 1.15, 0, 1);
      if (pt.kind === 'spark') {
        const len = (pt.len || 14) * (0.45 + p * 0.55);
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.2, pt.size * p);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.65, 0);
        ctx.lineTo(len * 0.35, 0);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = Math.max(0.7, pt.size * p * 0.4);
        ctx.stroke();
      } else if (pt.kind === 'diamond') {
        const s = pt.size * (0.6 + p * 0.8) * 2.1;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.42, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.42, 0);
        ctx.closePath();
        ctx.fill();
      } else if (pt.kind === 'ink') {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.size * 1.25, pt.size * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const s = pt.size * 0.95;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, s, s * 0.54, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 8. Dedicated CC0 flash bursts (crit / charge / sheathe / guard break / parry ring / finisher)
    for (let i = 0; i < this.fxBursts.length; i++) {
      this._renderFxBurst(ctx, this.fxBursts[i]);
    }

    // 9. Golden cross-flares on Sekiro parry (geometric + star_08 / flare_01)
    for (let i = 0; i < this.parryFlares.length; i++) {
      const pf = this.parryFlares[i];
      const p = clamp(pf.life / pf.maxLife, 0, 1);
      const sz = pf.size * (0.55 + (1 - p) * 0.65);
      ctx.save();
      ctx.translate(pf.x, pf.y);
      ctx.rotate(pf.rot);
      ctx.globalAlpha = Math.pow(p, 0.7);

      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, sz * 0.58);
      halo.addColorStop(0, 'rgba(255, 252, 232, 0.95)');
      halo.addColorStop(0.42, 'rgba(244, 192, 74, 0.52)');
      halo.addColorStop(1, 'rgba(244, 192, 74, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.58, 0, Math.PI * 2);
      ctx.fill();

      drawFourPointFlare(ctx, sz, 9.5 * p, '#e8a934');
      drawFourPointFlare(ctx, sz * 0.82, 4.2 * p, '#ffffff');
      drawVfxSprite(ctx, 'flare_01', 0, 0, sz * 2.15, sz * 0.45, 0, '#fff9df', p * 0.92, 'lighter');
      drawVfxSprite(ctx, 'star_08', 0, 0, sz * 1.15, sz * 1.15, pf.rot, '#ffe896', p * 0.88, 'lighter');
      ctx.restore();
    }

    // 10. Diagonal through-slash highlight cut lines
    for (let i = 0; i < this.cutLines.length; i++) {
      const c = this.cutLines[i];
      const p = clamp(c.life / c.maxLife, 0, 1);
      const len = c.length * (0.8 + (1 - p) * 0.32);
      const thick = c.width * Math.pow(p, 0.65);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.globalAlpha = Math.pow(p, 0.62);

      ctx.fillStyle = 'rgba(30, 41, 59, 0.28)';
      ctx.beginPath();
      ctx.moveTo(-len * 0.54, 0);
      ctx.lineTo(0, -thick * 1.48);
      ctx.lineTo(len * 0.54, 0);
      ctx.lineTo(0, thick * 1.48);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(0, -thick);
      ctx.lineTo(len * 0.5, 0);
      ctx.lineTo(0, thick);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-len * 0.42, 0);
      ctx.lineTo(0, -thick * 0.45);
      ctx.lineTo(len * 0.42, 0);
      ctx.lineTo(0, thick * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 11. Airborne ambient petals / bamboo leaves / crane feathers
    for (let i = 0; i < this.ambientParticles.length; i++) {
      const p = this.ambientParticles[i];
      if (!p.grounded) {
        this._drawAmbientShape(ctx, p, false);
      }
    }

    // 12. Floating crisp daylight combat numbers & callouts
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      const lifeRatio = clamp(ft.life / ft.maxLife, 0, 1);
      const pop = ft.age < 0.08
        ? lerp(0.55, 1.24, ft.age / 0.08)
        : (ft.age < 0.16 ? lerp(1.24, 1.0, (ft.age - 0.08) / 0.08) : 1.0);
      const size = Math.round(17 * (ft.scale || 1) * pop);

      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.globalAlpha = lifeRatio > 0.25 ? 1 : lifeRatio / 0.25;
      ctx.font = `800 ${size}px "Noto Serif SC", "Songti SC", "Microsoft YaHei", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = 'rgba(255, 252, 248, 0.94)';
      ctx.lineJoin = 'round';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
  }

  /**
   * Screen-space anime impact frames, radial manga speed lines, and full-screen rending cuts
   * triggered by spawnExecutionFinisher(). Safe to call every frame (no-op when inactive).
   */
  renderScreenOverlay(ctx, viewportW = 1280, viewportH = 720, camX = ARENA.W * 0.5, camY = ARENA.H * 0.5, viewScale = 1) {
    if (!this.impactFrame && this.screenSlashes.length === 0) return;

    const toScreenX = (wx) => viewportW * 0.5 + (wx - camX) * viewScale;
    const toScreenY = (wy) => viewportH * 0.5 + (wy - camY) * viewScale;
    const diag = Math.hypot(viewportW, viewportH);

    // 1. Anime Impact Frame flash + radial manga speed lines
    if (this.impactFrame) {
      const f = this.impactFrame;
      const p = clamp(f.life / f.maxLife, 0, 1);
      const isBoss = f.tier === 'boss' || f.tier === 'boss_phase';
      const isElite = f.tier === 'elite';
      const cx = clamp(toScreenX(f.x), viewportW * 0.12, viewportW * 0.88);
      const cy = clamp(toScreenY(f.y), viewportH * 0.12, viewportH * 0.88);

      ctx.save();
      if (isBoss) {
        // High-drama ink/ivory flash pulse (first half sharp dark inversion hint, second half blazing ivory-gold)
        const inkBlink = p > 0.56;
        ctx.fillStyle = inkBlink
          ? `rgba(22, 14, 18, ${0.46 * p})`
          : `rgba(255, 246, 224, ${0.42 * p})`;
        ctx.fillRect(0, 0, viewportW, viewportH);

        // Edge crimson-gold dramatic frame vignette
        const vig = ctx.createRadialGradient(cx, cy, diag * 0.12, cx, cy, diag * 0.62);
        vig.addColorStop(0, 'rgba(255, 255, 255, 0)');
        vig.addColorStop(1, inkBlink ? `rgba(185, 32, 46, ${0.52 * p})` : `rgba(220, 74, 54, ${0.32 * p})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, viewportW, viewportH);
      } else if (isElite) {
        ctx.fillStyle = `rgba(255, 244, 232, ${0.32 * p})`;
        ctx.fillRect(0, 0, viewportW, viewportH);
        const vig = ctx.createRadialGradient(cx, cy, diag * 0.16, cx, cy, diag * 0.62);
        vig.addColorStop(0, 'rgba(255, 255, 255, 0)');
        vig.addColorStop(1, `rgba(28, 20, 26, ${0.34 * p})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, viewportW, viewportH);
      } else {
        ctx.fillStyle = `rgba(255, 240, 234, ${0.20 * p})`;
        ctx.fillRect(0, 0, viewportW, viewportH);
      }

      // Radial manga speed lines focusing around execution point
      if (isElite || isBoss) {
        const lineCount = isBoss ? 44 : 26;
        const innerR = diag * (isBoss ? 0.16 : 0.22);
        ctx.strokeStyle = isBoss && p > 0.56 ? 'rgba(255, 248, 224, 0.85)' : 'rgba(26, 22, 28, 0.52)';
        for (let i = 0; i < lineCount; i++) {
          const seed = f.seed + i * 19.37;
          const a = (Math.PI * 2 * i) / lineCount + Math.sin(seed) * 0.06;
          const r0 = innerR + (Math.cos(seed * 2.1) * 0.5 + 0.5) * diag * 0.09;
          const lw = (isBoss ? 3.8 : 2.6) * (0.5 + (i % 3) * 0.35) * p;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
          ctx.lineTo(cx + Math.cos(a) * diag * 0.9, cy + Math.sin(a) * diag * 0.9);
          ctx.stroke();
        }
      }

      // Central aurora star burst glare on boss finisher
      if (isBoss) {
        drawVfxSprite(ctx, 'star_08', cx, cy, diag * 0.38, diag * 0.38, f.angle, '#fff6d6', p * 0.88, 'lighter');
        drawVfxSprite(ctx, 'flare_01', cx, cy, diag * 0.72, diag * 0.11, f.angle, '#ffdf78', p * 0.82, 'lighter');
      }
      ctx.restore();
    }

    // 2. Full-screen diagonal rending cut bands
    for (let i = 0; i < this.screenSlashes.length; i++) {
      const ss = this.screenSlashes[i];
      const p = clamp(ss.life / ss.maxLife, 0, 1);
      const isBoss = ss.tier === 'boss' || ss.tier === 'boss_phase' || ss.tier === 'boss_cross';
      const isElite = ss.tier === 'elite';
      const cx = toScreenX(ss.x);
      const cy = toScreenY(ss.y);
      const len = isBoss ? diag * 1.45 : (isElite ? diag * 1.12 : Math.min(480, diag * 0.55));
      const thick = (isBoss ? 24 : (isElite ? 15 : 8.5)) * Math.pow(p, 0.72);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ss.angle);

      // Dark sumi-e slash seam
      ctx.globalAlpha = Math.pow(p, 0.75) * 0.45;
      ctx.fillStyle = '#18141a';
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(0, -thick * 1.38);
      ctx.lineTo(len * 0.5, 0);
      ctx.lineTo(0, thick * 1.38);
      ctx.closePath();
      ctx.fill();

      // Saturated scarlet/gold band
      ctx.globalAlpha = Math.pow(p, 0.65) * 0.88;
      ctx.fillStyle = ss.color;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(0, -thick);
      ctx.lineTo(len * 0.5, 0);
      ctx.lineTo(0, thick);
      ctx.closePath();
      ctx.fill();

      // Razor pure-white luminous core
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.pow(p, 0.55) * 0.96;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-len * 0.48, 0);
      ctx.lineTo(0, -thick * 0.36);
      ctx.lineTo(len * 0.48, 0);
      ctx.lineTo(0, thick * 0.36);
      ctx.closePath();
      ctx.fill();

      drawVfxSprite(ctx, 'flare_01', 0, 0, len * 0.62, thick * 3.2 + 12, 0, '#fff7dc', p * 0.78, 'lighter');
      ctx.restore();
    }
  }
}
