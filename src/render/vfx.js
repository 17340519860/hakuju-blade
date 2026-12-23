import { ARENA, COMBAT_PHYSICS, ACT_THEMES } from '../core/constants.js';
import { clamp, lerp, rand, pick, angleTo } from '../core/math.js';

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

function getSlashProgress(sl) {
  if (typeof sl.t === 'number') return clamp(sl.t, 0, 1);
  const dur = Math.max(0.001, sl.dur || COMBAT_PHYSICS.SLASH_DUR_LIGHT);
  return clamp((sl.elapsed || 0) / dur, 0, 1);
}

/**
 * Draw an instant 1-frame eccentric dual-circle crescent slash smear.
 * Leading tip snaps immediately to endA; tail whips after via Math.pow(u, 0.72) * 0.86.
 */
export function drawCrescentSmear(ctx, sl, fillStyle, edgeStroke) {
  const u = getSlashProgress(sl);
  if (u >= 1) return;

  const dir = sl.dir < 0 ? -1 : 1;
  const heavy = Boolean(sl.heavy);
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

  const radius = (sl.radius || (heavy ? 112 : 94)) * (1 + u * 0.065);
  const fade = Math.pow(1 - u, 1.38);
  const midA = (tailA + tipA) * 0.5;
  const spanHalf = absSweep * 0.5;

  // Eccentric inner circle guaranteed to intersect exact tipPt and tailPt cleanly
  const cosH = Math.cos(spanHalf);
  const sinH = Math.sin(spanHalf);
  const chordMid = radius * cosH;
  const sagitta = Math.max(2, radius - chordMid);

  const widthFrac = heavy ? 0.44 : 0.34;
  const desiredW = radius * widthFrac * (1 - u * 0.58);
  const maxSafeW = Math.max(3, sagitta - 3.5);
  const w = clamp(desiredW, 3, maxSafeW);
  const innerApex = radius - w;

  // Solve center offset dC along midA so circle passes through tipPt, tailPt, and innerApex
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

  // Build crescent path once for layering ink rim, core fill, and hot edge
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

  // Subtle daylight ink contour so bright white smears remain razor-readable on ivory stone
  buildCrescent();
  ctx.lineWidth = heavy ? 5.2 : 3.6;
  ctx.strokeStyle = heavy ? 'rgba(42, 32, 38, 0.26)' : 'rgba(42, 52, 68, 0.20)';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Translucent wide echo crescent slightly trailing inside
  ctx.save();
  ctx.rotate(-dir * 0.06 * (1 - u));
  ctx.scale(0.92, 0.92);
  buildCrescent();
  ctx.fillStyle = heavy ? 'rgba(232, 118, 92, 0.24)' : 'rgba(130, 165, 200, 0.20)';
  ctx.fill();
  ctx.restore();

  // Primary crescent fill
  buildCrescent();
  ctx.fillStyle = fillCol;
  ctx.fill();

  // Bright sweeping inner motion-line filament
  if (absSweep > 0.22) {
    const midBandR = radius - w * 0.42;
    const bandTailA = tailA + (tipA - tailA) * 0.14;
    ctx.beginPath();
    ctx.arc(0, 0, midBandR, bandTailA, tipA, dir < 0);
    ctx.strokeStyle = heavy ? 'rgba(255, 238, 198, 0.65)' : 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = (heavy ? 4.2 : 2.6) * (1 - u * 0.45);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Outer razor cutting edge highlight
  ctx.beginPath();
  ctx.arc(0, 0, radius, tailA, tipA, dir < 0);
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = (heavy ? 5.8 : 4.0) * (1 - u * 0.35);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Leading-tip crisp white flare bead on early frames
  if (u < 0.45) {
    const tipFade = (1 - u / 0.45);
    ctx.beginPath();
    ctx.arc(tipX, tipY, (heavy ? 7.5 : 5.2) * tipFade, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.88 * tipFade})`;
    ctx.fill();
  }

  ctx.restore();
}

export class VfxManager {
  constructor() {
    this.themeId = 'act1_sakura';
    this.slashes = [];
    this.cutLines = [];
    this.groundMarks = [];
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
    this.resetForRoom('act1_sakura');
  }

  resetForRoom(themeId = 'act1_sakura') {
    this.themeId = themeId;
    this.slashes = [];
    this.cutLines = [];
    this.groundMarks = [];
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

  spawnSlash(opts = {}) {
    const heavy = Boolean(opts.heavy);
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
      dur,
      elapsed: 0,
      t: 0,
      alpha: opts.alpha ?? 1
    };
    this.slashes.push(slash);
    if (this.slashes.length > 26) this.slashes.shift();
    return slash;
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
      life: 0.34,
      maxLife: 0.34,
      rot: rand(-0.18, 0.18),
      size: 118
    });
    this.spawnShockwave(x, y, 128, '#e8a934', 6.5);
    this.spawnShockwave(x, y, 86, '#ffffff', 3.5);
    this.spawnCutLine(x, y, 0.12, 190, '#fff7d6', 5.2);
    this.spawnCutLine(x, y, Math.PI * 0.5 + 0.12, 190, '#e8a934', 4.6);

    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24 + rand(-0.12, 0.12);
      const speed = rand(210, 560);
      this.particles.push({
        kind: i % 4 === 0 ? 'diamond' : 'spark',
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: rand(2.6, 5.2),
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
    this.applyWindImpulse(x, y, 0, 190, 320);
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
    if (this.shockwaves.length > 24) this.shockwaves.shift();
  }

  spawnLightning(x1, y1, x2, y2, color = '#2f9ed6') {
    const buildBranch = (ax, ay, bx, by, depth, jitter) => {
      const pts = [{ x: ax, y: ay }];
      const segs = Math.max(4, Math.min(10, Math.round(Math.hypot(bx - ax, by - ay) / 34)));
      const perpX = -(by - ay) / Math.max(1, Math.hypot(bx - ax, by - ay));
      const perpY = (bx - ax) / Math.max(1, Math.hypot(bx - ax, by - ay));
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
        const len = Math.hypot(bx - ax, by - ay) * rand(0.24, 0.38);
        return {
          pts,
          branches: [buildBranch(fp.x, fp.y, fp.x + Math.cos(ang) * len, fp.y + Math.sin(ang) * len, depth - 1, jitter * 0.55)]
        };
      }
      return { pts, branches: [] };
    };

    this.lightningBolts.push({
      tree: buildBranch(x1, y1, x2, y2, 1, 24),
      color,
      life: 0.22,
      maxLife: 0.22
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
      life: 0.42,
      maxLife: 0.42
    });
    this.spawnGroundMark((x1 + x2) * 0.5, (y1 + y2) * 0.5, angle, Math.min(260, length * 0.9), 0.26);

    // Push petals and leaves along the Iai wake
    const steps = Math.max(2, Math.floor(length / 72));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.applyWindImpulse(lerp(x1, x2, t), lerp(y1, y2, t), angle, 118, 290);
    }
    for (let i = 0; i < 14; i++) {
      const t = rand(0.05, 0.95);
      const px = lerp(x1, x2, t) + rand(-10, 10);
      const py = lerp(y1, y2, t) + rand(-10, 10);
      const speed = rand(60, 220);
      this.particles.push({
        kind: 'spark',
        x: px,
        y: py,
        vx: Math.cos(angle) * speed + rand(-40, 40),
        vy: Math.sin(angle) * speed + rand(-40, 40),
        size: rand(2.2, 4.0),
        len: rand(14, 28),
        rot: angle,
        rotSpd: 0,
        color: i % 3 === 0 ? '#ffffff' : color,
        life: rand(0.22, 0.38),
        maxLife: 0.38,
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

    this.spawnCutLine(x, y, angle, radius * 5.2, '#ffffff', 5.4);
    this.spawnGroundMark(x, y, angle, radius * 3.4, 0.36);

    // Sumi-e ink + blossom petal explosion on kill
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

    // Always let cutLines, parryFlares, and slash shimmer tick subtly during hitstop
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

    if (hitstopActive) return;

    for (let i = this.groundMarks.length - 1; i >= 0; i--) {
      const m = this.groundMarks[i];
      m.life -= simDt;
      if (m.life <= 0) this.groundMarks.splice(i, 1);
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

    // Update ambient environment petals / bamboo leaves / crane feathers with real wind physics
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
      // White jade crane feather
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
    // Persistent fading sumi-e ink ground slash marks
    for (let i = 0; i < this.groundMarks.length; i++) {
      const m = this.groundMarks[i];
      const lifeRatio = clamp(m.life / m.maxLife, 0, 1);
      const a = m.alpha * Math.pow(lifeRatio, 0.75);
      if (a <= 0.006) continue;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.globalAlpha = a;

      // Tapered ink gouge
      const hw = m.length * 0.5;
      ctx.beginPath();
      ctx.moveTo(-hw, 0);
      ctx.quadraticCurveTo(0, m.curve - m.width * 0.5, hw, 0);
      ctx.quadraticCurveTo(0, m.curve + m.width * 0.5, -hw, 0);
      ctx.closePath();
      ctx.fillStyle = '#2d3748';
      ctx.fill();

      // Tiny pale scraped-stone inner line
      ctx.beginPath();
      ctx.moveTo(-hw * 0.72, m.curve * 0.45);
      ctx.lineTo(hw * 0.72, m.curve * 0.45);
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.45)';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // Two micro ink droplets
      const s = Math.sin(m.splatterSeed) * 14;
      ctx.beginPath();
      ctx.arc(s, m.curve + 7, 1.8, 0, Math.PI * 2);
      ctx.arc(-s * 0.7, m.curve - 6, 1.3, 0, Math.PI * 2);
      ctx.fillStyle = '#2d3748';
      ctx.fill();

      ctx.restore();
    }

    // Grounded ambient petals/leaves/feathers and airborne shadows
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
      // Simplified samurai kasa + haori silhouette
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

    // 2. Iai pierce ribbons
    for (let i = 0; i < this.iaiRibbons.length; i++) {
      const r = this.iaiRibbons[i];
      const p = clamp(r.life / r.maxLife, 0, 1);
      ctx.save();
      ctx.translate(r.x1, r.y1);
      ctx.rotate(r.angle);
      ctx.globalAlpha = Math.pow(p, 0.85);

      const bandH = 26 * p;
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

      // Razor bright center line
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2 * p;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r.length, 0);
      ctx.stroke();

      // Subtle wind parallel lines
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

      // Inner sash / accent detail
      ctx.beginPath();
      ctx.arc(0, 0, h.radius * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = h.accentColor;
      ctx.fill();
      ctx.restore();

      // Glowing severed seam edge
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

    // 4. Instant eccentric crescent slashes
    for (let i = 0; i < this.slashes.length; i++) {
      const sl = this.slashes[i];
      drawCrescentSmear(ctx, sl, sl.fillStyle, sl.edgeStroke);
    }

    // 5. Shockwave rings
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      const p = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.pow(p, 0.9);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(0.8, sw.lineWidth * p);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Lightning arcs (readable bright daylight indigo halo + sky-cyan core + white spark)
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

    // 8. Golden cross-flares on Sekiro parry
    for (let i = 0; i < this.parryFlares.length; i++) {
      const pf = this.parryFlares[i];
      const p = clamp(pf.life / pf.maxLife, 0, 1);
      const sz = pf.size * (0.55 + (1 - p) * 0.65);
      ctx.save();
      ctx.translate(pf.x, pf.y);
      ctx.rotate(pf.rot);
      ctx.globalAlpha = Math.pow(p, 0.7);

      // Soft warm daylight halo
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, sz * 0.58);
      halo.addColorStop(0, 'rgba(255, 252, 232, 0.95)');
      halo.addColorStop(0.42, 'rgba(244, 192, 74, 0.52)');
      halo.addColorStop(1, 'rgba(244, 192, 74, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.58, 0, Math.PI * 2);
      ctx.fill();

      // Razor 4-point cross flare
      const drawRay = (len, thick, fill) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(0, -thick);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, thick);
        ctx.lineTo(-len, 0);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-thick, 0);
        ctx.lineTo(0, -len);
        ctx.lineTo(thick, 0);
        ctx.lineTo(0, len);
        ctx.closePath();
        ctx.fill();
      };
      drawRay(sz, 9.5 * p, '#e8a934');
      drawRay(sz * 0.82, 4.2 * p, '#ffffff');
      ctx.restore();
    }

    // 9. Diagonal through-slash highlight cut lines
    for (let i = 0; i < this.cutLines.length; i++) {
      const c = this.cutLines[i];
      const p = clamp(c.life / c.maxLife, 0, 1);
      const len = c.length * (0.8 + (1 - p) * 0.32);
      const thick = c.width * Math.pow(p, 0.65);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.globalAlpha = Math.pow(p, 0.62);

      // Subtle dark ink halo for daylight readability
      ctx.fillStyle = 'rgba(30, 41, 59, 0.25)';
      ctx.beginPath();
      ctx.moveTo(-len * 0.54, 0);
      ctx.lineTo(0, -thick * 1.45);
      ctx.lineTo(len * 0.54, 0);
      ctx.lineTo(0, thick * 1.45);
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

    // 10. Airborne ambient petals / bamboo leaves / crane feathers
    for (let i = 0; i < this.ambientParticles.length; i++) {
      const p = this.ambientParticles[i];
      if (!p.grounded) {
        this._drawAmbientShape(ctx, p, false);
      }
    }

    // 11. Floating crisp daylight combat numbers & callouts
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      const lifeRatio = clamp(ft.life / ft.maxLife, 0, 1);
      const pop = ft.age < 0.08 ? lerp(0.55, 1.24, ft.age / 0.08) : (ft.age < 0.16 ? lerp(1.24, 1.0, (ft.age - 0.08) / 0.08) : 1.0);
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
}
