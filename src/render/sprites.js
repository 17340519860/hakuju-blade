import { COMBAT_PHYSICS, SPRITE_ASSETS } from '../core/constants.js';
import { clamp, lerp } from '../core/math.js';
import { drawVfxSprite } from './vfxAssets.js';

const DEFAULT_WEAPON_PALETTE = {
  bladeColor: '#e2ebf4',
  guardColor: '#d8b268',
  sheathColor: '#2c3545',
  haoriColor: '#f5f0e6',
  haoriAccent: '#dc4a4a',
  scarfColor: '#3b6ea8',
  slashFillLight: 'rgba(255, 253, 248, 0.88)',
  slashEdgeLight: '#ffffff',
  slashFillHeavy: 'rgba(220, 74, 74, 0.72)',
  slashEdgeHeavy: '#fff3cf',
  iaiColor: '#3b6ea8'
};

const ELITE_BADGE_MAP = {
  swift: { glyph: '疾', color: '#2b8a8f', ring: 'rgba(43, 138, 143, 0.55)' },
  haste: { glyph: '疾', color: '#2b8a8f', ring: 'rgba(43, 138, 143, 0.55)' },
  armored: { glyph: '罡', color: '#c49133', ring: 'rgba(196, 145, 51, 0.58)' },
  iron: { glyph: '罡', color: '#c49133', ring: 'rgba(196, 145, 51, 0.58)' },
  vanguard: { glyph: '罡', color: '#c49133', ring: 'rgba(196, 145, 51, 0.62)' },
  mirror: { glyph: '镜', color: '#2c7a62', ring: 'rgba(44, 122, 98, 0.58)' },
  duelist: { glyph: '连', color: '#dc4a4a', ring: 'rgba(220, 74, 74, 0.58)' },
  tether: { glyph: '契', color: '#b83232', ring: 'rgba(184, 50, 50, 0.58)' },
  volatile: { glyph: '业', color: '#d46c92', ring: 'rgba(212, 108, 146, 0.62)' },
  phantom: { glyph: '影', color: '#3b6ea8', ring: 'rgba(59, 110, 168, 0.58)' },
  frenzied: { glyph: '狂', color: '#c83e3b', ring: 'rgba(200, 62, 59, 0.60)' },
  frenzy: { glyph: '狂', color: '#c83e3b', ring: 'rgba(200, 62, 59, 0.60)' },
  thunderbound: { glyph: '雷', color: '#2574a9', ring: 'rgba(37, 116, 169, 0.60)' },
  thunder: { glyph: '雷', color: '#2574a9', ring: 'rgba(37, 116, 169, 0.55)' },
  sakura: { glyph: '樱', color: '#d46c92', ring: 'rgba(212, 90, 130, 0.55)' },
  shadow: { glyph: '影', color: '#4d5870', ring: 'rgba(77, 88, 112, 0.55)' },
  vampiric: { glyph: '血', color: '#b83232', ring: 'rgba(184, 50, 50, 0.55)' },
  soul_drain: { glyph: '噬', color: '#7c3aed', ring: 'rgba(124, 58, 237, 0.62)' },
  blade_mirror: { glyph: '反', color: '#b88628', ring: 'rgba(184, 134, 40, 0.64)' }
};

function getRenderableSprite(asset) {
  if (!asset) return null;
  if (typeof asset.naturalWidth === 'number') {
    return asset.complete && asset.naturalWidth > 0 ? asset : null;
  }
  if (typeof asset.width === 'number' && typeof asset.height === 'number' && asset.width > 0 && asset.height > 0) {
    return asset;
  }
  return null;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawContactShadow(ctx, rx, ry, alpha = 0.18, yOff = 18) {
  ctx.save();
  ctx.fillStyle = `rgba(42, 52, 64, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(0, yOff, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGuardGlintStar(ctx, x, y, size, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = '#f2be4a';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.14);
  ctx.lineTo(size, 0);
  ctx.lineTo(0, size * 0.14);
  ctx.lineTo(-size, 0);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-size * 0.14, 0);
  ctx.lineTo(0, -size * 0.85);
  ctx.lineTo(size * 0.14, 0);
  ctx.lineTo(0, size * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, size * 0.18), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawKatanaBladeVector(ctx, len, pal, glowColor = null) {
  // Optional subtle aura along curved blade
  if (glowColor) {
    ctx.save();
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.quadraticCurveTo(len * 0.56, -2.5, len, -5.2);
    ctx.stroke();
    ctx.restore();
  }

  // Tsuka (wrapped hilt)
  ctx.fillStyle = '#2b3340';
  ctx.fillRect(-16, -2.5, 16, 5);
  ctx.strokeStyle = pal.haoriAccent || '#dc4a4a';
  ctx.lineWidth = 1.1;
  for (let i = -13; i <= -3; i += 3.5) {
    ctx.beginPath();
    ctx.moveTo(i, -2.3);
    ctx.lineTo(i + 2, 2.3);
    ctx.stroke();
  }
  // Pommel cap
  ctx.fillStyle = pal.guardColor || '#d8b268';
  ctx.fillRect(-17.5, -2.7, 2.2, 5.4);

  // Tsuba (hand guard)
  ctx.fillStyle = pal.guardColor || '#d8b268';
  ctx.strokeStyle = '#3c3120';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.ellipse(0.5, 0, 2.6, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Slightly curved steel blade
  ctx.beginPath();
  ctx.moveTo(2.5, -2.2);
  ctx.quadraticCurveTo(len * 0.62, -4.0, len, -5.2);
  ctx.quadraticCurveTo(len * 0.88, -0.2, len * 0.72, 1.4);
  ctx.lineTo(2.5, 2.1);
  ctx.closePath();
  ctx.fillStyle = pal.bladeColor || '#e2ebf4';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.15;
  ctx.stroke();

  // Crisp hamon spine gleam + luminous flowing edge sheen
  ctx.beginPath();
  ctx.moveTo(5, -0.8);
  ctx.quadraticCurveTo(len * 0.6, -2.5, len - 2, -4.4);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.45;
  ctx.stroke();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.moveTo(len * 0.35, -1.6);
  ctx.quadraticCurveTo(len * 0.72, -3.2, len, -5.0);
  ctx.strokeStyle = glowColor || 'rgba(220, 240, 255, 0.48)';
  ctx.lineWidth = 2.0;
  ctx.stroke();
  ctx.restore();
}

function drawParryTelegraphRing(ctx, entity, baseRadius, timeSec, isBoss = false) {
  if (!entity.parryable) return;
  const p = entity.parryRingProgress || 0;
  if (p <= 0 || p > (COMBAT_PHYSICS.PARRY_WINDOW_MAX || 1.04) + 0.04) return;

  const winMin = COMBAT_PHYSICS.PARRY_WINDOW_MIN || 0.56;
  const inWindow = p >= winMin;
  const clampedP = clamp(p, 0, 1);
  const startR = baseRadius * (isBoss ? 2.8 : 2.35);
  const targetR = baseRadius * (isBoss ? 1.15 : 1.08);
  const ringR = lerp(startR, targetR, clampedP);

  ctx.save();
  ctx.translate(entity.x, entity.y - (isBoss ? 12 : 6));

  // Target golden/white reference ring
  ctx.strokeStyle = inWindow ? 'rgba(255, 240, 178, 0.92)' : 'rgba(255, 255, 255, 0.68)';
  ctx.lineWidth = inWindow ? 3.2 : 1.8;
  ctx.setLineDash(inWindow ? [] : [6, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, targetR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // High-visibility shrinking crimson telegraph ring with subtle white halo
  const alpha = inWindow ? 0.98 : lerp(0.45, 0.92, clampedP);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = 'rgba(255, 246, 240, 0.85)';
  ctx.lineWidth = (isBoss ? 7.6 : 6.0) * (inWindow ? 1.15 : 1);
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = inWindow ? '#ff2a3c' : '#dc3d3d';
  ctx.lineWidth = (isBoss ? 4.4 : 3.2) * (inWindow ? 1.2 : 1);
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Sharp flash cross inside active parry window!
  if (inWindow) {
    const pulse = 0.8 + Math.sin(timeSec * 42) * 0.2;
    const starSz = (isBoss ? 22 : 15) * pulse;
    drawGuardGlintStar(ctx, 0, -targetR, starSz, 0.95);
    ctx.strokeStyle = '#ffdf75';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, targetR + 3 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCrimsonMarks(ctx, entity, timeSec, radius) {
  const count = entity.crimsonMarks || 0;
  if (count <= 0) return;
  const display = Math.min(count, 6);
  ctx.save();
  ctx.translate(entity.x, entity.y - 4);
  for (let i = 0; i < display; i++) {
    const a = timeSec * 2.8 + (Math.PI * 2 * i) / display;
    const ox = Math.cos(a) * (radius + 11);
    const oy = Math.sin(a) * (radius * 0.56 + 6);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(a + Math.PI * 0.5);
    ctx.fillStyle = '#e03e52';
    ctx.strokeStyle = '#fff3f5';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.bezierCurveTo(5, -3, 4.5, 4, 0, 6);
    ctx.bezierCurveTo(-4.5, 4, -5, -3, 0, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawExecutionSeal(ctx, x, y, radius, timeSec, isBoss = false) {
  const pulse = 1 + Math.sin(timeSec * 14) * 0.09;
  const sealR = Math.max(isBoss ? 22 : 15, radius * (isBoss ? 0.62 : 0.68)) * pulse;
  ctx.save();
  ctx.translate(x, y - (isBoss ? 6 : 2));

  // Outer pulsing vermilion warning halo
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.44)';
  ctx.lineWidth = isBoss ? 4.4 : 3.0;
  ctx.beginPath();
  ctx.arc(0, 0, sealR + 5 + Math.sin(timeSec * 14) * 2.5, 0, Math.PI * 2);
  ctx.stroke();

  // Warm ivory-crimson inner disc
  const fillGrad = ctx.createRadialGradient(0, -sealR * 0.25, sealR * 0.1, 0, 0, sealR);
  fillGrad.addColorStop(0, 'rgba(255, 224, 214, 0.92)');
  fillGrad.addColorStop(0.52, 'rgba(220, 38, 38, 0.88)');
  fillGrad.addColorStop(1, 'rgba(185, 28, 28, 0.94)');
  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.arc(0, 0, sealR, 0, Math.PI * 2);
  ctx.fill();

  // Inner ivory hairline & bold outer crimson ring
  ctx.strokeStyle = '#fff5f2';
  ctx.lineWidth = isBoss ? 2.2 : 1.7;
  ctx.beginPath();
  ctx.arc(0, 0, sealR - 2.3, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = isBoss ? 3.2 : 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, sealR, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp white 「决」 kanji
  const fontSize = Math.round(sealR * 1.18);
  ctx.font = `900 ${fontSize}px "Noto Serif SC", "Microsoft YaHei", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(127, 29, 29, 0.55)';
  ctx.lineWidth = 2.6;
  ctx.strokeText('决', 0, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('决', 0, 1);

  ctx.restore();
}

function drawStatusGauges(ctx, entity, yOffset, barWidth = 46) {
  if (!entity || entity.dead) return;
  const maxHp = Math.max(1, entity.maxHp || 1);
  const hpRatio = clamp((entity.hp || 0) / maxHp, 0, 1);
  const showHp = entity.type !== 'dummy' || hpRatio < 0.999;
  const bx = -barWidth * 0.5;

  ctx.save();
  ctx.translate(entity.x, entity.y + yOffset);

  // Crisp gold vanguard shield sub-bar above HP
  const maxShield = entity.maxVanguardShield || 0;
  const curShield = entity.vanguardShield || 0;
  if (maxShield > 0 && curShield > 0) {
    const shRatio = clamp(curShield / maxShield, 0, 1);
    const sy = -8.5;
    drawRoundedRectPath(ctx, bx - 1, sy - 0.8, barWidth + 2, 5.2, 2.5);
    ctx.fillStyle = 'rgba(255, 251, 236, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(196, 145, 51, 0.65)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    drawRoundedRectPath(ctx, bx, sy, Math.max(2, barWidth * shRatio), 3.6, 1.8);
    ctx.fillStyle = '#d4a03a';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(bx + 1, sy + 0.5, Math.max(0, barWidth * shRatio - 2), 1.1);
  }

  if (showHp) {
    // Crisp frosted ivory HP bar
    drawRoundedRectPath(ctx, bx - 1.5, -1.5, barWidth + 3, 8.5, 4);
    ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    if (hpRatio > 0) {
      drawRoundedRectPath(ctx, bx, 0, Math.max(2, barWidth * hpRatio), 5.5, 2.5);
      ctx.fillStyle = entity.eliteAffix ? '#c93a3a' : '#dc4a4a';
      ctx.fill();
      // Subtle top gloss
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(bx + 1, 0.6, Math.max(0, barWidth * hpRatio - 2), 1.6);
    }
  }

  // Slim golden posture gauge right underneath
  const maxPos = entity.maxPosture || 0;
  if (maxPos > 0) {
    const posVal = entity.postureBrokenTimer > 0 ? maxPos : (entity.posture || 0);
    const posRatio = clamp(posVal / maxPos, 0, 1);
    if (posRatio > 0.01) {
      const py = showHp ? 8 : 0;
      const pw = barWidth * 0.88;
      const pbx = -pw * 0.5;
      drawRoundedRectPath(ctx, pbx - 1, py - 0.8, pw + 2, 4.4, 2);
      ctx.fillStyle = 'rgba(250, 245, 232, 0.90)';
      ctx.fill();
      drawRoundedRectPath(ctx, pbx, py, Math.max(2, pw * posRatio), 2.8, 1.4);
      ctx.fillStyle = entity.postureBrokenTimer > 0 ? '#ff6a26' : '#dfa534';
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Exact rotated clip() upper/lower split-offset bisect rendering.
 * `drawBodyFn(ctx)` draws centered at (0, 0).
 */
export function drawSplitEntity(ctx, entity, drawBodyFn) {
  const offset = entity.splitOffset || 0;
  const ex = entity.x || 0;
  const ey = entity.y || 0;

  if (Math.abs(offset) < 0.18) {
    ctx.save();
    ctx.translate(ex, ey);
    drawBodyFn(ctx);
    ctx.restore();
    return;
  }

  const splitAngle = entity.splitAngle || 0;
  const clipR = Math.max(96, (entity.radius || 26) * 4.2);
  const slideX = Math.cos(splitAngle) * offset;
  const slideY = Math.sin(splitAngle) * offset;

  // Upper half clipped along splitAngle
  ctx.save();
  ctx.translate(ex + slideX, ey + slideY - offset * 0.18);
  ctx.rotate(splitAngle);
  ctx.beginPath();
  ctx.rect(-clipR, -clipR, clipR * 2, clipR);
  ctx.clip();
  ctx.rotate(-splitAngle);
  drawBodyFn(ctx);
  ctx.restore();

  // Lower half shifted opposite
  ctx.save();
  ctx.translate(ex - slideX, ey - slideY + offset * 0.18);
  ctx.rotate(splitAngle);
  ctx.beginPath();
  ctx.rect(-clipR, 0, clipR * 2, clipR);
  ctx.clip();
  ctx.rotate(-splitAngle);
  drawBodyFn(ctx);
  ctx.restore();

  // Razor-sharp glowing bisect line across the shear seam
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(splitAngle);
  const seamRatio = clamp(offset / 11, 0, 1);
  ctx.globalAlpha = 0.85 * seamRatio;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-clipR * 0.45, 0);
  ctx.lineTo(clipR * 0.45, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(220, 74, 74, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-clipR * 0.38, 1.5);
  ctx.lineTo(clipR * 0.38, 1.5);
  ctx.stroke();
  ctx.restore();
}

/**
 * Sinusoidal gait bobbing, directional tilt, squash/stretch recovery,
 * and 4-segment inertial scarf/ribbon physics.
 */
export function updateProceduralGait(player, isMoving, dt, timeSec) {
  const safeDt = clamp(dt || 0.016, 0, 0.06);
  const walkRate = isMoving ? 15.5 : 3.2;
  player.walkPhase = (player.walkPhase || 0) + safeDt * walkRate;

  const targetBob = isMoving
    ? -Math.abs(Math.sin(player.walkPhase)) * 5.2
    : Math.sin(timeSec * 3.0) * 1.45;
  player.bobY = lerp(player.bobY || 0, targetBob, clamp(safeDt * 16, 0, 1));

  const vx = player.vx || 0;
  const targetTilt = isMoving ? clamp(vx * 0.00055, -0.17, 0.17) : Math.sin(timeSec * 1.8) * 0.018;
  player.tilt = lerp(player.tilt || 0, targetTilt, clamp(safeDt * 13, 0, 1));

  // Elastic squash & stretch recovery toward 1.0
  const rec = clamp(safeDt * 15, 0, 1);
  player.sx = lerp(player.sx || 1, 1, rec);
  player.sy = lerp(player.sy || 1, 1, rec);

  // 4-segment inertial scarf/ribbon attached behind collar
  const facing = player.facing < 0 ? -1 : 1;
  const anchorX = player.x - facing * 5;
  const anchorY = player.y - 10 + player.bobY;

  if (!Array.isArray(player.scarfNodes) || player.scarfNodes.length !== 4) {
    player.scarfNodes = [];
    for (let i = 0; i < 4; i++) {
      player.scarfNodes.push({ x: anchorX - facing * i * 9, y: anchorY + i * 1.6 });
    }
  }

  player.scarfNodes[0].x = anchorX;
  player.scarfNodes[0].y = anchorY;

  const segLen = 9.2;
  const breezeX = -facing * 26 - Math.sin(timeSec * 4.2) * 10 - (player.vx || 0) * 0.12;
  const breezeY = 14 + Math.cos(timeSec * 6.5) * 16 - (player.vy || 0) * 0.08;

  for (let i = 1; i < 4; i++) {
    const prev = player.scarfNodes[i - 1];
    const curr = player.scarfNodes[i];
    curr.x += (breezeX + Math.sin(timeSec * 9.5 + i * 1.2) * (18 + i * 6)) * safeDt;
    curr.y += (breezeY + Math.cos(timeSec * 8.2 + i * 1.1) * 14) * safeDt;

    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const d = Math.hypot(dx, dy) || 0.001;
    if (d > segLen || d < segLen * 0.6) {
      curr.x = prev.x + (dx / d) * segLen;
      curr.y = prev.y + (dy / d) * segLen;
    }
  }
}

export function draw2DSwordsman(ctx, player, weaponPalette, timeSec) {
  const pal = { ...DEFAULT_WEAPON_PALETTE, ...(weaponPalette || {}) };
  const facing = player.facing < 0 ? -1 : 1;
  const bob = player.bobY || 0;
  const sx = player.sx || 1;
  const sy = player.sy || 1;
  const isDashing = (player.iaiDashTimer || 0) > 0 || (player.dashTimer || 0) > 0;
  const showInvulnBlink = (player.invulnTimer || 0) > 0
    && (player.dashTimer || 0) <= 0
    && (player.iaiDashTimer || 0) <= 0
    && (player.iaiTravelTimer || 0) <= 0
    && (player.execTimer || 0) <= 0;
  const invulnAlpha = showInvulnBlink ? (Math.floor(timeSec * 24) % 2 === 0 ? 0.48 : 0.92) : 1.0;
  const flashHurt = (player.hitFlash || 0) > 0;
  const walkSwing = Math.sin(player.walkPhase || 0) * (Math.hypot(player.vx || 0, player.vy || 0) > 18 ? 7 : 0.8);

  // 1. Ground contact shadow
  ctx.save();
  ctx.translate(player.x, player.y);
  drawContactShadow(ctx, clamp(20 + bob * 0.6, 15, 22), 7.5, 0.20, 21);

  // High combo / Still Water / Shield subtle luminous aura
  if ((player.shield || 0) > 0) {
    ctx.strokeStyle = 'rgba(130, 198, 228, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 2, 31 + Math.sin(timeSec * 5) * 2, timeSec * 1.2, timeSec * 1.2 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(220, 244, 255, 0.16)';
    ctx.fill();
  }
  if ((player.stillWaterTimer || 0) > 0 || (player.mindsEyeTimer || 0) > 0) {
    const r = 28 + Math.sin(timeSec * 7) * 3;
    ctx.strokeStyle = (player.mindsEyeTimer || 0) > 0 ? 'rgba(232, 169, 52, 0.65)' : 'rgba(59, 110, 168, 0.52)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 19, r, r * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if ((player.riposteWindow || 0) > 0) {
    const rp = 0.72 + Math.sin(timeSec * 18) * 0.28;
    const rr = 34 + Math.sin(timeSec * 12) * 3.5;
    const haloGrad = ctx.createRadialGradient(0, -2, 8, 0, -2, rr + 6);
    haloGrad.addColorStop(0, `rgba(254, 240, 138, ${0.26 * rp})`);
    haloGrad.addColorStop(0.7, `rgba(245, 158, 11, ${0.18 * rp})`);
    haloGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(0, -2, rr + 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(217, 119, 6, ${0.78 * rp})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 18, rr * 0.92, rr * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(254, 243, 199, ${0.9 * rp})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -2, rr * 0.84, timeSec * 2.8, timeSec * 2.8 + Math.PI * 1.45);
    ctx.stroke();
  }

  // Subtle sword-aura awakening ring & drifting glints for ascendTier or high combo (>= 25)
  const ascendTier = Math.max(0, Math.min(3, player.ascendTier || 0));
  const comboVal = player.combo ?? player.comboCount ?? 0;
  if (ascendTier > 0 || comboVal >= 25) {
    const auraColor = ascendTier >= 3
      ? '#f59e0b'
      : (ascendTier >= 2 ? '#e04f7a' : (ascendTier >= 1 ? '#3b82b8' : '#d8b268'));
    const intensity = clamp(0.24 + ascendTier * 0.14 + (comboVal >= 25 ? 0.14 : 0), 0.2, 0.65);
    drawVfxSprite(ctx, 'light_01', 0, 14, 72 + ascendTier * 14, 30 + ascendTier * 5, 0, auraColor, intensity * 0.65, 'screen');
    ctx.strokeStyle = auraColor;
    ctx.globalAlpha = intensity * (0.72 + Math.sin(timeSec * 6) * 0.2);
    ctx.lineWidth = 1.6 + ascendTier * 0.4;
    ctx.beginPath();
    ctx.ellipse(0, 19, 25 + ascendTier * 4, (25 + ascendTier * 4) * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const moteCount = Math.min(3, ascendTier + (comboVal >= 25 ? 1 : 0));
    for (let mi = 0; mi < moteCount; mi++) {
      const a = timeSec * 2.4 + (Math.PI * 2 * mi) / moteCount;
      const mx = Math.cos(a) * (24 + ascendTier * 3);
      const my = 12 - ((timeSec * 22 + mi * 14) % 34);
      drawVfxSprite(ctx, 'star_04', mx, my, 16, 16, timeSec * 3 + mi, '#fff8dc', intensity, 'lighter');
    }
  }
  ctx.restore();

  // 2. Inertial 4-segment ribbon scarf (in world space, behind body)
  if (Array.isArray(player.scarfNodes) && player.scarfNodes.length >= 2) {
    const nodes = player.scarfNodes;
    ctx.save();
    ctx.globalAlpha = invulnAlpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Ink contour
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    for (let i = 1; i < nodes.length; i++) ctx.lineTo(nodes[i].x, nodes[i].y);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 10.2;
    ctx.stroke();
    // Main scarf pigment
    ctx.strokeStyle = pal.scarfColor;
    ctx.lineWidth = 7.2;
    ctx.stroke();
    // Pale sunlit ridge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Main swordsman layered rig
  ctx.save();
  ctx.translate(player.x, player.y + bob);
  ctx.globalAlpha = (isDashing ? 0.82 : 1.0) * invulnAlpha;
  ctx.rotate(player.tilt || 0);
  ctx.scale(facing * sx, sy);

  // Separate diagonal waist scabbard (saya) behind torso
  ctx.save();
  ctx.translate(-3, 5);
  ctx.rotate(0.46);
  ctx.fillStyle = pal.sheathColor || '#2c3545';
  ctx.strokeStyle = '#151c28';
  ctx.lineWidth = 1.2;
  drawRoundedRectPath(ctx, -28, -2.5, 42, 5, 2.4);
  ctx.fill();
  ctx.stroke();
  // Gold kojiri tip & sageo wrap
  ctx.fillStyle = pal.guardColor || '#d8b268';
  ctx.fillRect(-29, -2.6, 5, 5.2);
  ctx.fillStyle = pal.haoriAccent || '#dc4a4a';
  ctx.fillRect(2, -2.8, 5, 5.6);
  ctx.restore();

  const bodyPng = getRenderableSprite(SPRITE_ASSETS && SPRITE_ASSETS.playerBodyPng);
  if (bodyPng) {
    ctx.save();
    ctx.drawImage(bodyPng, -34, -42, 68, 68);
    ctx.restore();
  } else {
    // Hakama legs with subtle stride
    ctx.fillStyle = '#2b3444';
    ctx.strokeStyle = '#151c28';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9, 6);
    ctx.lineTo(-12 - walkSwing * 0.45, 20);
    ctx.lineTo(-2 - walkSwing * 0.35, 20);
    ctx.lineTo(-1, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(1, 6);
    ctx.lineTo(2 + walkSwing * 0.45, 20);
    ctx.lineTo(12 + walkSwing * 0.45, 20);
    ctx.lineTo(9, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pale tabi socks & straw waraji sandals
    ctx.fillStyle = '#f8f5ee';
    ctx.fillRect(-10 - walkSwing * 0.4, 18.5, 6.5, 3);
    ctx.fillRect(3.5 + walkSwing * 0.4, 18.5, 6.5, 3);

    // Stylized samurai haori coat with flowing hem
    const hemFlare = Math.sin(timeSec * 5.2) * 1.6 + (isDashing ? 5 : 0);
    ctx.beginPath();
    ctx.moveTo(-12, -11);
    ctx.lineTo(11, -11);
    ctx.lineTo(14.5 + hemFlare * 0.5, 13);
    ctx.quadraticCurveTo(0, 16, -16 - hemFlare, 13.5);
    ctx.closePath();
    ctx.fillStyle = pal.haoriColor || '#f5f0e6';
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Accent diamond hem trim & back crest
    ctx.beginPath();
    ctx.moveTo(-14.5 - hemFlare * 0.8, 10.5);
    ctx.lineTo(13 + hemFlare * 0.4, 10);
    ctx.strokeStyle = pal.haoriAccent || '#dc4a4a';
    ctx.lineWidth = 3.0;
    ctx.stroke();

    // Crossed kimono collar + obi sash
    ctx.fillStyle = '#243041';
    ctx.beginPath();
    ctx.moveTo(-6, -11);
    ctx.lineTo(7, -11);
    ctx.lineTo(2, 2);
    ctx.lineTo(-4, -1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.haoriAccent || '#dc4a4a';
    ctx.fillRect(-11.5, 1.5, 23, 4.4);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-11.5, 1.5, 23, 4.4);

    // Head silhouette beneath kasa shadow
    ctx.fillStyle = '#f2dfd1';
    ctx.beginPath();
    ctx.arc(0, -14.5, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Subtle dark bangs + cool scarf chin cover
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(0, -16, 8.2, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.scarfColor;
    drawRoundedRectPath(ctx, -8.5, -13.5, 17, 6.2, 3);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Conical woven bamboo kasa hat
    ctx.save();
    ctx.translate(0, -17);
    ctx.rotate(clamp((player.vx || 0) * 0.00025, -0.09, 0.09));
    // Under-brim shadow
    ctx.fillStyle = '#6f5c43';
    ctx.beginPath();
    ctx.ellipse(0, 1.2, 23, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Woven bamboo cone gradient
    const hatGrad = ctx.createLinearGradient(-22, -16, 22, 2);
    hatGrad.addColorStop(0, '#f0d8a8');
    hatGrad.addColorStop(0.55, '#dfc084');
    hatGrad.addColorStop(1, '#ba945a');
    ctx.beginPath();
    ctx.moveTo(-25, 1.5);
    ctx.quadraticCurveTo(0, -21, 25, 1.5);
    ctx.quadraticCurveTo(0, -2.5, -25, 1.5);
    ctx.closePath();
    ctx.fillStyle = hatGrad;
    ctx.fill();
    ctx.strokeStyle = '#3f3020';
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // Radial bamboo weave ribs
    ctx.strokeStyle = 'rgba(84, 62, 34, 0.34)';
    ctx.lineWidth = 0.9;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(0, -10.5);
      ctx.lineTo(i * 6.8, -0.2);
      ctx.stroke();
    }
    // Red-gold hat crest band
    ctx.strokeStyle = pal.haoriAccent || '#dc4a4a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -6.4, 7.6, 1.6, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Hurt tint overlay
  if (flashHurt) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(220, 62, 62, 0.55)';
    ctx.fillRect(-40, -48, 80, 80);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();

  // 4. Independent hovering katana snapping to activeSlashAngle or resting cleanly
  const isSlashing = (player.activeSlashTimer || 0) > 0;
  const isSheathing = (player.sheatheTimer || 0) > 0;
  let bladeAngle;
  let bladeOx;
  let bladeOy;

  if (isSlashing) {
    bladeAngle = player.activeSlashAngle ?? (player.aimAngle || 0);
    bladeOx = player.x + Math.cos(bladeAngle) * 16;
    bladeOy = player.y - 2 + bob + Math.sin(bladeAngle) * 16;
  } else if (isSheathing) {
    bladeAngle = facing > 0 ? 0.32 : Math.PI - 0.32;
    bladeOx = player.x + facing * 12;
    bladeOy = player.y + 5 + bob;
  } else {
    const aim = player.aimAngle ?? (facing > 0 ? 0.15 : Math.PI - 0.15);
    bladeAngle = lerp(facing > 0 ? 0.55 : Math.PI - 0.55, aim, 0.42);
    bladeOx = player.x + facing * 11;
    bladeOy = player.y + 3 + bob;
  }

  ctx.save();
  ctx.translate(bladeOx, bladeOy);
  ctx.globalAlpha = invulnAlpha;
  ctx.rotate(bladeAngle);
  if (Math.cos(bladeAngle) < 0) ctx.scale(1, -1);

  const katanaPng = getRenderableSprite(SPRITE_ASSETS && SPRITE_ASSETS.katanaPng);
  const chargeProg = player.isCharging ? clamp((player.chargeTimer || 0) / 0.30, 0, 1) : 0;
  const ascendTierBlade = Math.max(0, Math.min(3, player.ascendTier || 0));
  const swordGlow = chargeProg >= 1
    ? 'rgba(255, 224, 102, 0.88)'
    : (player.isCharging
      ? `rgba(245, 168, 52, ${0.32 + chargeProg * 0.45})`
      : ((player.swordIntent || 0) > 0
        ? `rgba(232, 169, 52, ${Math.min(0.68, 0.25 + player.swordIntent * 0.14)})`
        : (isSlashing
          ? 'rgba(255, 255, 255, 0.65)'
          : (ascendTierBlade >= 2 ? 'rgba(245, 188, 72, 0.38)' : null))));
  const bladeLen = isSlashing ? 48 : 38;
  if (katanaPng) {
    ctx.drawImage(katanaPng, -14, -12, 68, 24);
  } else {
    drawKatanaBladeVector(ctx, bladeLen, pal, swordGlow);
  }
  // Charging / full-charge converging blade glint directly on weapon steel
  if (player.isCharging) {
    const tipX = bladeLen * 0.78;
    const tipY = -3.8;
    if (chargeProg >= 1) {
      drawVfxSprite(ctx, 'light_01', bladeLen * 0.55, -2, 68, 30, 0, '#ffcb52', 0.72, 'screen');
      drawVfxSprite(ctx, 'star_08', tipX, tipY, 34, 34, timeSec * 5, '#fffdf0', 0.92, 'lighter');
    } else {
      const orbX = lerp(4, bladeLen * 0.92, chargeProg);
      drawVfxSprite(ctx, 'star_04', orbX, -2.2, 18 + chargeProg * 14, 18 + chargeProg * 14, timeSec * 8, '#ffe694', 0.85, 'lighter');
    }
  } else if (ascendTierBlade >= 1 || (player.combo ?? player.comboCount ?? 0) >= 25) {
    drawVfxSprite(ctx, 'flare_01', bladeLen * 0.62, -2.6, 36, 12, 0, '#fff7dc', 0.44, 'lighter');
  }
  ctx.restore();

  // Sword Intent floating amber emblems (for Mumei weapon)
  const intent = player.swordIntent || 0;
  if (intent > 0) {
    for (let i = 0; i < Math.min(intent, 5); i++) {
      const a = timeSec * 3.4 + (i * Math.PI * 2) / Math.min(intent, 5);
      const ex = player.x + Math.cos(a) * 32;
      const ey = player.y - 6 + Math.sin(a) * 14;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.fillStyle = '#e8a934';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(3, 0);
      ctx.lineTo(0, 5);
      ctx.lineTo(-3, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Golden cross-guard glint flare on Iai sheathe click
  if ((player.guardGlintTimer || 0) > 0) {
    const gRatio = clamp(player.guardGlintTimer / 0.28, 0, 1);
    const gx = player.x + facing * 13;
    const gy = player.y + 4 + bob;
    drawVfxSprite(ctx, 'star_06', gx, gy, 54 * gRatio + 18, 54 * gRatio + 18, 0, '#fff7d6', gRatio * 0.92, 'lighter');
    drawVfxSprite(ctx, 'flare_01', gx, gy, 92 * gRatio + 20, 20 * gRatio + 6, 0, '#ffffff', gRatio * 0.95, 'lighter');
    drawGuardGlintStar(ctx, gx, gy, 36 * (0.6 + gRatio * 0.65), gRatio);
  }

  // 6. Charge Heavy shrinking amber-gold ring & full-charge glint star
  if (player.isCharging) {
    const progress = clamp((player.chargeTimer || 0) / 0.30, 0, 1);
    const ready = progress >= 1;
    const tsubaX = player.x + facing * 12;
    const tsubaY = player.y + 2 + bob;
    const targetR = 22;
    const startR = 54;
    const ringR = lerp(startR, targetR, progress);

    ctx.save();
    ctx.translate(player.x, player.y - 2 + bob);

    // Subtle target circle
    ctx.strokeStyle = ready ? 'rgba(254, 240, 138, 0.96)' : 'rgba(217, 119, 6, 0.45)';
    ctx.lineWidth = ready ? 2.8 : 1.5;
    ctx.setLineDash(ready ? [] : [5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, targetR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (ready) {
      const pulse = 0.8 + Math.sin(timeSec * 36) * 0.2;
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.88)';
      ctx.lineWidth = 6.2 * pulse;
      ctx.beginPath();
      ctx.arc(0, 0, targetR + 2 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, targetR + 2 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.82)';
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    if (ready) {
      const glintPulse = 0.82 + Math.sin(timeSec * 36) * 0.18;
      drawGuardGlintStar(ctx, tsubaX, tsubaY, 18 * glintPulse, 0.96);
    }
  }
}

function drawEnemyVectorBody(ctx, enemy, timeSec) {
  const type = enemy.type || 'ronin';
  const facing = (enemy.facing || 1) < 0 ? -1 : 1;
  const bob = Math.sin(timeSec * 4.5 + (enemy.bobPhase || 0)) * 2.0;
  const sx = enemy.sx || 1;
  const sy = enemy.sy || 1;
  const isWindup = enemy.state === 'windup' || enemy.state === 'telegraph' || enemy.parryable;
  const isStun = (enemy.postureBrokenTimer || 0) > 0 || (enemy.stunnedTimer || 0) > 0;
  const wobble = type === 'dummy'
    ? Math.sin(timeSec * 22) * clamp((enemy.hitFlash || 0) * 1.4, 0, 0.26)
    : 0;

  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(wobble + (isStun && type !== 'dummy' ? Math.sin(timeSec * 12) * 0.08 : 0));
  ctx.scale(facing * sx, sy);

  if (type === 'dummy') {
    // Sunlit cedar dojo training dummy
    ctx.fillStyle = '#9b744b';
    ctx.strokeStyle = '#3d2c1b';
    ctx.lineWidth = 1.8;
    // Vertical post + base cross
    ctx.fillRect(-14, 16, 28, 6);
    ctx.strokeRect(-14, 16, 28, 6);
    ctx.fillRect(-6, -18, 12, 36);
    ctx.strokeRect(-6, -18, 12, 36);
    // Horizontal cross-arms wrapped in straw rope
    ctx.fillStyle = '#c49862';
    ctx.fillRect(-24, -6, 48, 8);
    ctx.strokeRect(-24, -6, 48, 8);
    // Straw target chest barrel
    drawRoundedRectPath(ctx, -14, -14, 28, 26, 7);
    ctx.fillStyle = '#e5cfa0';
    ctx.fill();
    ctx.stroke();
    // Painted vermilion bullseye
    ctx.strokeStyle = '#dc4a4a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -1, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#dc4a4a';
    ctx.beginPath();
    ctx.arc(0, -1, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Wooden head cap
    ctx.fillStyle = '#b98b56';
    ctx.beginPath();
    ctx.arc(0, -23, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3d2c1b';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (type === 'ronin') {
    // Indigo-slate wanderer with wide straw hat and steel katana
    ctx.fillStyle = '#3d4c5c';
    ctx.strokeStyle = '#1b2430';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-13, -8);
    ctx.lineTo(13, -8);
    ctx.lineTo(17, 17);
    ctx.lineTo(-17, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Worn amber sash & frayed scarf
    ctx.fillStyle = '#a4643f';
    ctx.fillRect(-13, 3, 26, 4.5);
    // Drawn blade
    ctx.save();
    ctx.translate(10, 2);
    ctx.rotate(isWindup ? -1.15 : 0.25);
    drawKatanaBladeVector(ctx, 32, { bladeColor: '#cbd5e1', guardColor: '#9c7c48', haoriAccent: '#a4643f' });
    ctx.restore();
    // Head + tilted bamboo hat
    ctx.fillStyle = '#e7d2c1';
    ctx.beginPath();
    ctx.arc(0, -13, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-24, -15);
    ctx.quadraticCurveTo(0, -34, 24, -15);
    ctx.quadraticCurveTo(0, -11, -24, -15);
    ctx.closePath();
    ctx.fillStyle = '#c8aa76';
    ctx.fill();
    ctx.strokeStyle = '#3f3020';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (type === 'talisman') {
    // Onmyoji caster with tall eboshi cap & floating paper ofuda
    ctx.fillStyle = '#f3eff7';
    ctx.strokeStyle = '#37304d';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-12, -10);
    ctx.lineTo(12, -10);
    ctx.lineTo(20, 18);
    ctx.lineTo(-20, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wide violet sleeves
    ctx.fillStyle = '#7e6ea8';
    ctx.beginPath();
    ctx.moveTo(-11, -7);
    ctx.lineTo(-22, 6);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.moveTo(11, -7);
    ctx.lineTo(22, 6);
    ctx.lineTo(10, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Head + tall black-lacquer eboshi hat
    ctx.fillStyle = '#f1dfd2';
    ctx.beginPath();
    ctx.arc(0, -14, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2d283d';
    ctx.beginPath();
    ctx.moveTo(-8, -19);
    ctx.lineTo(-5, -36);
    ctx.quadraticCurveTo(4, -38, 7, -28);
    ctx.lineTo(8, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Orbiting paper talismans
    for (let i = 0; i < 2; i++) {
      const a = timeSec * 3.1 + i * Math.PI;
      ctx.save();
      ctx.translate(Math.cos(a) * 23, -4 + Math.sin(a) * 8);
      ctx.rotate(Math.sin(timeSec * 6 + i) * 0.25);
      ctx.fillStyle = '#fff9ea';
      ctx.strokeStyle = '#c9433d';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-4, -8, 8, 16);
      ctx.strokeRect(-4, -8, 8, 16);
      ctx.restore();
    }
  } else if (type === 'samurai') {
    // Heavy crimson lacquered armor with horned kabuto & odachi
    ctx.fillStyle = '#a82c2c';
    ctx.strokeStyle = '#2b1616';
    ctx.lineWidth = 2.0;
    // Sode shoulder plates
    ctx.fillRect(-20, -10, 10, 15);
    ctx.strokeRect(-20, -10, 10, 15);
    ctx.fillRect(10, -10, 10, 15);
    ctx.strokeRect(10, -10, 10, 15);
    // Chest armor
    drawRoundedRectPath(ctx, -14, -10, 28, 28, 5);
    ctx.fill();
    ctx.stroke();
    // Gold lacing bars
    ctx.strokeStyle = '#e0b354';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-12, 0); ctx.lineTo(12, 0);
    ctx.moveTo(-12, 8); ctx.lineTo(12, 8);
    ctx.stroke();
    // Long odachi blade
    ctx.save();
    ctx.translate(14, 0);
    ctx.rotate(isWindup ? -1.45 : -0.18);
    drawKatanaBladeVector(ctx, 42, { bladeColor: '#dbe3ec', guardColor: '#d8b268', haoriAccent: '#a82c2c' });
    ctx.restore();
    // Horned kabuto helmet
    ctx.fillStyle = '#2d2427';
    ctx.beginPath();
    ctx.arc(0, -15, 10.5, Math.PI, Math.PI * 2);
    ctx.lineTo(13, -12);
    ctx.lineTo(-13, -12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#151011';
    ctx.stroke();
    // Gold crescent horns (kuwagata)
    ctx.strokeStyle = '#eab84f';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(-14, -27, -14, -36);
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(14, -27, 14, -36);
    ctx.stroke();
    // Menpo mask glint
    ctx.fillStyle = '#b93838';
    ctx.fillRect(-6, -13, 12, 5.5);
  } else if (type === 'ninja') {
    // Agile crouching shadow-teal shinobi with fluttering hood tail
    const lean = 0.22;
    ctx.rotate(lean);
    // Flowing cloth tail
    ctx.fillStyle = '#2c4c57';
    ctx.beginPath();
    ctx.moveTo(-6, -14);
    ctx.quadraticCurveTo(-24, -18 + Math.sin(timeSec * 12) * 5, -30, -8);
    ctx.quadraticCurveTo(-18, -6, -6, -10);
    ctx.closePath();
    ctx.fill();
    // Body suit
    ctx.fillStyle = '#263a47';
    ctx.strokeStyle = '#121b22';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-11, -8);
    ctx.lineTo(11, -8);
    ctx.lineTo(14, 15);
    ctx.lineTo(-14, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Teal chest wrap
    ctx.strokeStyle = '#5da9a6';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-9, -6); ctx.lineTo(9, 10);
    ctx.moveTo(9, -6); ctx.lineTo(-9, 10);
    ctx.stroke();
    // Head + mask + sharp eyes
    ctx.fillStyle = '#263a47';
    ctx.beginPath();
    ctx.arc(0, -14, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e7d5c5';
    ctx.fillRect(-5, -16, 10, 4);
    ctx.fillStyle = '#1b2430';
    ctx.fillRect(-3, -15, 2.5, 2);
    ctx.fillRect(2, -15, 2.5, 2);
    // Curved kunai dagger
    ctx.fillStyle = '#dbe5ee';
    ctx.beginPath();
    ctx.moveTo(10, 2);
    ctx.lineTo(25, -4);
    ctx.lineTo(12, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (type === 'parasol') {
    // Graceful dancer carrying spinning vermilion/cream wagasa parasol
    ctx.save();
    ctx.translate(-8, -10);
    ctx.rotate(timeSec * 1.4);
    // Oil-paper wagasa dome
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#f8efe4';
    ctx.fill();
    ctx.strokeStyle = '#c43e3b';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Radial red paper panels
    ctx.fillStyle = '#dc4a4a';
    for (let i = 0; i < 6; i++) {
      const a0 = (i * Math.PI * 2) / 6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 21.2, a0, a0 + 0.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#d8b268';
    ctx.beginPath();
    ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Furisode robe
    ctx.fillStyle = '#fce5ec';
    ctx.strokeStyle = '#5a2b38';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.lineTo(10, -8);
    ctx.lineTo(18, 17);
    ctx.lineTo(-18, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d9536f';
    ctx.fillRect(-10, 3, 20, 4);
    // Head + hair bun + hairpin
    ctx.fillStyle = '#f6e4d8';
    ctx.beginPath();
    ctx.arc(0, -13, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2c2530';
    ctx.beginPath();
    ctx.arc(0, -16, 7.2, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-5, -20, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8b64f';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-10, -21);
    ctx.lineTo(4, -18);
    ctx.stroke();
  } else if (type === 'monk') {
    // Warrior pilgrim monk with mala beads, ochre kesa, shakujo staff
    ctx.fillStyle = '#f4f0e4';
    ctx.strokeStyle = '#3b3022';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-13, -9);
    ctx.lineTo(13, -9);
    ctx.lineTo(18, 18);
    ctx.lineTo(-18, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Ochre diagonal kesa drape
    ctx.fillStyle = '#d48d36';
    ctx.beginPath();
    ctx.moveTo(-12, -9);
    ctx.lineTo(4, -9);
    ctx.lineTo(15, 16);
    ctx.lineTo(-4, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wooden prayer mala beads
    ctx.fillStyle = '#6c4829';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(i * 3.1, -3 + Math.abs(i) * 1.1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Iron-ringed shakujo staff
    ctx.strokeStyle = '#5c4632';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(15, 19);
    ctx.lineTo(15, -22);
    ctx.stroke();
    ctx.strokeStyle = '#d8b268';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(15, -26, 6.2, 0, Math.PI * 2);
    ctx.stroke();
    // Straw pilgrim hat
    ctx.fillStyle = '#d9bf89';
    ctx.beginPath();
    ctx.ellipse(0, -17, 19, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#473621';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -19, 10, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (type === 'lancer') {
    // Ashigaru spearman with conical jingasa hat & crimson-tasseled yari
    ctx.fillStyle = '#465463';
    ctx.strokeStyle = '#1d252e';
    ctx.lineWidth = 1.7;
    ctx.fillRect(-12, -8, 24, 24);
    ctx.strokeRect(-12, -8, 24, 24);
    // Brass chest stripe
    ctx.fillStyle = '#c89b44';
    ctx.fillRect(-11, -3, 22, 4);
    // Long yari spear projecting forward
    ctx.save();
    ctx.translate(-8, 1);
    ctx.rotate(isWindup ? -0.18 : 0.04);
    ctx.strokeStyle = '#593d2b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(44, 0);
    ctx.stroke();
    // Red tassel
    ctx.fillStyle = '#dc4a4a';
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.lineTo(27, 8);
    ctx.lineTo(35, 6);
    ctx.closePath();
    ctx.fill();
    // Gleaming spearhead
    ctx.fillStyle = '#e6eef6';
    ctx.strokeStyle = '#253140';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(36, -4.5);
    ctx.lineTo(58, 0);
    ctx.lineTo(36, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Head + iron jingasa helmet
    ctx.fillStyle = '#e8d4c3';
    ctx.beginPath();
    ctx.arc(0, -13, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#33404f';
    ctx.beginPath();
    ctx.moveTo(-21, -15);
    ctx.lineTo(0, -28);
    ctx.lineTo(21, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // 'bomber': Wild sake-bomb madcap with steaming red-sealed barrel aloft
    ctx.fillStyle = '#754e41';
    ctx.strokeStyle = '#2b1b15';
    ctx.lineWidth = 1.7;
    drawRoundedRectPath(ctx, -13, -8, 26, 25, 5);
    ctx.fill();
    ctx.stroke();
    // Head + flying white headband
    ctx.fillStyle = '#ebcbb2';
    ctx.beginPath();
    ctx.arc(0, -13, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#dc4a4a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-8, -16);
    ctx.lineTo(8, -16);
    ctx.stroke();
    // Red-sealed sake bomb barrel held high
    const isBomberHot = enemy.state === 'fuse_windup' || enemy.state === 'kicked';
    const barrelFlash = isBomberHot ? (Math.floor(timeSec * 30) % 2 === 0) : false;
    ctx.save();
    ctx.translate(4, -29 + Math.sin(timeSec * (isBomberHot ? 32 : 12)) * (isBomberHot ? 2.6 : 1.5));
    drawRoundedRectPath(ctx, -10, -8, 20, 17, 6);
    ctx.fillStyle = isBomberHot ? (barrelFlash ? '#ef4444' : '#f59e0b') : '#d4b483';
    ctx.fill();
    ctx.strokeStyle = isBomberHot ? '#fff3cf' : '#4a311e';
    ctx.lineWidth = isBomberHot ? 2.2 : 1.6;
    ctx.stroke();
    ctx.fillStyle = isBomberHot && barrelFlash ? '#fef08a' : '#dc3c3c';
    ctx.fillRect(-4, -5, 8, 10);
    // Sizzling fuse spark
    ctx.strokeStyle = '#3b2b1e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.quadraticCurveTo(6, -15, 11, -12);
    ctx.stroke();
    ctx.fillStyle = (timeSec % (isBomberHot ? 0.08 : 0.14) < (isBomberHot ? 0.04 : 0.07)) ? '#ffdf6b' : '#ff6b35';
    ctx.beginPath();
    ctx.arc(11, -12, (isBomberHot ? 6.0 : 3.8) + Math.sin(timeSec * (isBomberHot ? 48 : 30)) * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Hit flash tint
  if ((enemy.hitFlash || 0) > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255, 252, 240, 0.72)';
    ctx.fillRect(-48, -48, 96, 96);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

export function drawEnemy(ctx, enemy, timeSec) {
  if (!enemy || enemy.dead) return;
  const radius = enemy.radius || 22;

  // Fading indigo wind teleport trail for Phantom elites
  if (enemy.phantomTrail && enemy.phantomTrail.timer > 0) {
    const tr = enemy.phantomTrail;
    const tAlpha = clamp(tr.timer / (tr.maxTimer || 0.48), 0, 1);
    ctx.save();
    ctx.globalAlpha = tAlpha * 0.78;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10 * tAlpha;
    ctx.beginPath();
    ctx.moveTo(tr.x1, tr.y1);
    ctx.lineTo(tr.x2, tr.y2);
    ctx.stroke();
    ctx.strokeStyle = '#3b6ea8';
    ctx.lineWidth = 5 * tAlpha;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(tr.x1, tr.y1);
    ctx.lineTo(tr.x2, tr.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(59, 110, 168, 0.35)';
    ctx.beginPath();
    ctx.arc(tr.x1, tr.y1, radius * 0.65 * tAlpha, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Ground shadow + Elite affix aura + enraged flame aura
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  drawContactShadow(ctx, radius * 0.85, radius * 0.34, 0.19, 18);

  if (enemy.eliteAffix) {
    const badge = ELITE_BADGE_MAP[enemy.eliteAffix] || { glyph: '将', color: '#c49133', ring: 'rgba(196,145,51,0.55)' };
    ctx.strokeStyle = badge.ring;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 17, radius + 9 + Math.sin(timeSec * 6) * 2, (radius + 9) * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (enemy.secondaryAffix) {
      const badge2 = ELITE_BADGE_MAP[enemy.secondaryAffix] || badge;
      ctx.strokeStyle = badge2.ring;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.ellipse(0, 17, radius + 14 + Math.cos(timeSec * 5) * 2, (radius + 14) * 0.40, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Triple-affix Great Shura Commander: dual rotating ornate Shura seal rings beneath feet
    if (enemy.tertiaryAffix) {
      const badge3 = ELITE_BADGE_MAP[enemy.tertiaryAffix] || { color: '#dc3c3c', ring: 'rgba(220, 60, 60, 0.68)' };
      ctx.save();
      ctx.translate(0, 17);
      ctx.scale(1, 0.42);
      drawVfxSprite(ctx, 'magic_03', 0, 0, (radius + 30) * 2, (radius + 30) * 2, timeSec * 1.15, '#2b1016', 0.34);
      drawVfxSprite(ctx, 'magic_03', 0, 0, (radius + 29) * 2, (radius + 29) * 2, timeSec * 1.15, badge3.color, 0.72, 'screen');
      drawVfxSprite(ctx, 'magic_05', 0, 0, (radius + 20) * 2, (radius + 20) * 2, -timeSec * 1.65, '#f5c258', 0.56, 'lighter');
      ctx.restore();

      ctx.strokeStyle = badge3.ring;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 17, radius + 21 + Math.sin(timeSec * 7) * 2.5, (radius + 21) * 0.41, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Soul Drain ritual zone (`soul_drain`): vivid violet rotating vortex & inward soul strands
  if ((enemy.soulDrainTimer || 0) > 0) {
    const drainR = radius + 44;
    ctx.save();
    ctx.translate(0, 12);
    ctx.scale(1, 0.52);
    drawVfxSprite(ctx, 'magic_05', 0, 0, drainR * 2.35, drainR * 2.35, timeSec * 2.1, '#2b114d', 0.42);
    drawVfxSprite(ctx, 'magic_05', 0, 0, drainR * 2.25, drainR * 2.25, timeSec * 2.1, '#8b5cf6', 0.85, 'screen');
    drawVfxSprite(ctx, 'twirl_03', 0, 0, drainR * 2.05, drainR * 2.05, -timeSec * 3.8, '#c4b5fd', 0.82, 'lighter');
    ctx.restore();

    // Inward pulling violet soul threads
    for (let si = 0; si < 6; si++) {
      const sa = timeSec * 2.8 + (Math.PI * 2 * si) / 6;
      const frac = (timeSec * 1.8 + si * 0.17) % 1;
      const rCur = lerp(drainR + 12, 8, frac);
      ctx.strokeStyle = `rgba(139, 92, 246, ${(1 - frac) * 0.78})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(Math.cos(sa) * rCur, 10 + Math.sin(sa) * rCur * 0.48);
      ctx.lineTo(Math.cos(sa + 0.35) * Math.max(4, rCur - 18), 4 + Math.sin(sa + 0.35) * Math.max(4, rCur - 18) * 0.48);
      ctx.stroke();
    }
    // Crisp 「噬魂」 cue seal warning player to interrupt
    drawRoundedRectPath(ctx, -18, -radius - 76, 36, 16, 5);
    ctx.fillStyle = 'rgba(245, 240, 255, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#6d28d9';
    ctx.font = '800 10px "Noto Serif SC", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('噬魂', 0, -radius - 68);
  }

  // Enraged crimson flame aura (frenzied < 55% HP)
  if (enemy.enraged) {
    const pulse = 0.8 + Math.sin(timeSec * 18) * 0.2;
    const auraGrad = ctx.createRadialGradient(0, -4, radius * 0.3, 0, -4, radius + 22);
    auraGrad.addColorStop(0, `rgba(220, 74, 74, ${0.26 * pulse})`);
    auraGrad.addColorStop(0.65, `rgba(212, 108, 146, ${0.14 * pulse})`);
    auraGrad.addColorStop(1, 'rgba(220, 74, 74, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, -4, radius + 22, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = timeSec * 5.2 + (Math.PI * 2 * i) / 6;
      const fx = Math.cos(a) * (radius + 8);
      const fy = Math.sin(a) * (radius * 0.5 + 4) - Math.abs(Math.sin(timeSec * 12 + i)) * 9;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(220, 74, 74, 0.72)' : 'rgba(244, 168, 104, 0.72)';
      ctx.beginPath();
      ctx.moveTo(fx, fy - 11);
      ctx.quadraticCurveTo(fx + 5, fy - 2, fx, fy + 4);
      ctx.quadraticCurveTo(fx - 5, fy - 2, fx, fy - 11);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Body wrapped in split-clip fracture rendering + optional PNG drop-in override
  const pngAsset = getRenderableSprite(
    SPRITE_ASSETS && SPRITE_ASSETS.enemies ? SPRITE_ASSETS.enemies[enemy.type] : null
  );
  drawSplitEntity(ctx, enemy, (c) => {
    if (pngAsset) {
      const sz = Math.max(54, radius * 2.8);
      c.save();
      c.scale((enemy.facing || 1) < 0 ? -1 : 1, 1);
      c.drawImage(pngAsset, -sz * 0.5, -sz * 0.62, sz, sz);
      if ((enemy.hitFlash || 0) > 0) {
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = 'rgba(255, 250, 236, 0.68)';
        c.fillRect(-sz * 0.5, -sz * 0.62, sz, sz);
      }
      c.restore();
    } else {
      drawEnemyVectorBody(c, enemy, timeSec);
    }
  });

  // Golden geometric Vanguard super-armor shield halo
  if ((enemy.vanguardShield || 0) > 0) {
    const shR = radius + 14;
    ctx.save();
    ctx.translate(enemy.x, enemy.y - 2);
    ctx.rotate(timeSec * 0.7);
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.85)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (Math.PI * 2 * s) / 6;
      const px = Math.cos(a) * shR;
      const py = Math.sin(a) * shR;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#c49133';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(196, 145, 51, 0.08)';
    ctx.fill();
    ctx.restore();
  }

  // Orbiting white-jade mirror shields (Mirror affix)
  const mCount = enemy.mirrorShields || 0;
  if (mCount > 0) {
    const baseA = enemy.mirrorAngle ?? timeSec * 2.1;
    const orbR = radius + 19;
    ctx.save();
    ctx.translate(enemy.x, enemy.y - 4);
    for (let m = 0; m < mCount; m++) {
      const a = baseA + (Math.PI * 2 * m) / mCount;
      const mx = Math.cos(a) * orbR;
      const my = Math.sin(a) * (orbR * 0.68);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(a + Math.PI * 0.5);
      // Mirror backing aura
      ctx.fillStyle = 'rgba(44, 122, 98, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Carved white-jade mirror octagon
      ctx.fillStyle = '#f2fbf8';
      ctx.strokeStyle = '#2c7a62';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-7, -4.5);
      ctx.lineTo(7, -4.5);
      ctx.lineTo(10, 0);
      ctx.lineTo(7, 4.5);
      ctx.lineTo(-7, 4.5);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sunlit gleam line
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(4, -2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Interruptible sky-indigo channel ring ("破法") for Thunderbound & Shura Monk
  if ((enemy.channelTimer || 0) > 0) {
    const maxCh = Math.max(0.1, enemy.channelMaxTimer || 1.35);
    const prog = clamp(1 - enemy.channelTimer / maxCh, 0, 1);
    const chR = lerp(radius + 18, radius + 44, prog);
    const pulse = 0.8 + Math.sin(timeSec * 24) * 0.2;
    ctx.save();
    ctx.translate(enemy.x, enemy.y - 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.arc(0, 0, chR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
    ctx.stroke();

    ctx.strokeStyle = '#3b6ea8';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(0, 0, chR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
    ctx.stroke();

    ctx.strokeStyle = `rgba(59, 110, 168, ${0.42 * pulse})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, radius + 46, timeSec * 2.2, timeSec * 2.2 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp 「破法」 cue seal above head
    drawRoundedRectPath(ctx, -18, -radius - 58, 36, 17, 6);
    ctx.fillStyle = 'rgba(240, 247, 255, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#3b6ea8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#255a8f';
    ctx.font = '800 10px "Noto Serif SC", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('破法', 0, -radius - 49);
    ctx.restore();
  }

  // Crimson mark petals
  drawCrimsonMarks(ctx, enemy, timeSec, radius);

  // High-visibility shrinking red parry telegraph ring
  drawParryTelegraphRing(ctx, enemy, radius + 4, timeSec, false);

  // Bomber fuse_windup / kicked warning ring telegraph
  if (enemy.type === 'bomber' && (enemy.state === 'fuse_windup' || enemy.state === 'kicked')) {
    const isKicked = enemy.state === 'kicked';
    const prog = clamp(enemy.fuseProgress || 0, 0, 1);
    const pulse = 0.8 + Math.sin(timeSec * 36) * 0.2;
    const blastHintR = isKicked ? radius + 22 + Math.sin(timeSec * 36) * 5 : lerp(118, radius + 12, prog);

    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.fillStyle = `rgba(239, 68, 68, ${isKicked ? 0.20 * pulse : lerp(0.08, 0.28, prog)})`;
    ctx.beginPath();
    ctx.arc(0, 0, isKicked ? blastHintR : Math.min(blastHintR, 118), 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 245, 240, 0.86)';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.arc(0, 0, blastHintR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pulse > 0.88 ? '#f59e0b' : '#dc2626';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, blastHintR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Posture-broken crimson 「决」 execution seal
  if ((enemy.postureBrokenTimer || 0) > 0) {
    drawExecutionSeal(ctx, enemy.x, enemy.y, radius, timeSec, false);
  }

  // Counter-stance mirrored arc shield (`blade_mirror`): gleaming platinum crescent & star_06 blade glint
  if ((enemy.counterStanceTimer || 0) > 0) {
    const faceA = (enemy.facing || 1) < 0 ? Math.PI : 0;
    const shieldR = radius + 18;
    const pulse = 0.8 + Math.sin(timeSec * 22) * 0.2;
    ctx.save();
    ctx.translate(enemy.x, enemy.y - 2);

    ctx.strokeStyle = 'rgba(255, 250, 232, 0.92)';
    ctx.lineWidth = 7.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, shieldR, faceA - 1.05, faceA + 1.05);
    ctx.stroke();

    ctx.strokeStyle = '#c89b3c';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, shieldR, faceA - 1.05, faceA + 1.05);
    ctx.stroke();

    const gx = Math.cos(faceA) * (shieldR + 2);
    const gy = Math.sin(faceA) * (shieldR + 2) - 4;
    drawVfxSprite(ctx, 'star_06', gx, gy, 34 * pulse, 34 * pulse, timeSec * 4, '#fff8db', 0.94, 'lighter');
    drawVfxSprite(ctx, 'flare_01', gx, gy, 56 * pulse, 16, faceA + Math.PI * 0.5, '#ffffff', 0.9, 'lighter');

    drawRoundedRectPath(ctx, -18, -radius - 58, 36, 16, 5);
    ctx.fillStyle = 'rgba(255, 250, 232, 0.96)';
    ctx.fill();
    ctx.strokeStyle = '#c89b3c';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#9a6f1a';
    ctx.font = '800 10px "Noto Serif SC", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('反刺', 0, -radius - 50);
    ctx.restore();
  }

  // Electrified / shocked arcs (`shockedTimer > 0`)
  if ((enemy.shockedTimer || 0) > 0) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y - 4);
    drawVfxSprite(ctx, 'spark_01', Math.sin(timeSec * 29) * radius * 0.45, Math.cos(timeSec * 23) * radius * 0.35, 38, 38, timeSec * 15, '#38bdf8', 0.88, 'lighter');
    drawVfxSprite(ctx, 'spark_01', -Math.sin(timeSec * 31) * radius * 0.45, -Math.cos(timeSec * 19) * radius * 0.3, 30, 30, -timeSec * 18, '#e0f2fe', 0.92, 'lighter');
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let li = 0; li < 4; li++) {
      const a = timeSec * 18 + li * 1.57;
      const x0 = Math.cos(a) * (radius * 0.4);
      const y0 = Math.sin(a) * (radius * 0.4);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 * 1.45 + Math.sin(timeSec * 45 + li) * 6, y0 * 1.45 - 6);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Light-mode HP, vanguard shield & posture bar
  drawStatusGauges(ctx, enemy, -radius - 26, enemy.eliteAffix ? 56 : 44);

  // Elite badge glyph(s) — supports primary, secondary, and tertiaryAffix cleanly
  if (enemy.eliteAffix) {
    const badges = [enemy.eliteAffix];
    if (enemy.secondaryAffix && !badges.includes(enemy.secondaryAffix)) {
      badges.push(enemy.secondaryAffix);
    }
    if (enemy.tertiaryAffix && !badges.includes(enemy.tertiaryAffix)) {
      badges.push(enemy.tertiaryAffix);
    }
    const barY = enemy.y - radius - 23 - ((enemy.vanguardShield || 0) > 0 ? 4 : 0);
    const useTopRow = badges.length >= 3;
    const barLeft = enemy.x - (enemy.eliteAffix ? 35 : 29);
    for (let bi = 0; bi < badges.length; bi++) {
      const badge = ELITE_BADGE_MAP[badges[bi]] || { glyph: '将', color: '#c49133' };
      const bx = useTopRow
        ? enemy.x + (bi - (badges.length - 1) * 0.5) * 19
        : (badges.length > 1 ? barLeft - bi * 18 : barLeft);
      const by = useTopRow ? barY - 14 : barY;
      ctx.save();
      ctx.translate(bx, by);
      ctx.fillStyle = badge.color;
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge.glyph, 0, 0.5);
      ctx.restore();
    }
  }
}

function drawBossVectorBody(ctx, boss, timeSec) {
  const id = boss.bossId || boss.id || 'fujiwara';
  const phase2 = (boss.phase || 1) >= 2;
  const facing = (boss.facing || 1) < 0 ? -1 : 1;
  const bob = Math.sin(timeSec * 3.1) * 3.2;
  const sx = boss.sx || 1;
  const sy = boss.sy || 1;

  ctx.save();
  ctx.translate(0, bob);
  ctx.scale(facing * sx, sy);

  if (id === 'fujiwara') {
    // 落樱剑豪 · 藤原残雪
    // Twin battle banners behind shoulders
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 22, -16);
      ctx.rotate(side * (0.24 + Math.sin(timeSec * 3.6 + side) * 0.08));
      ctx.fillStyle = phase2 ? '#f4b0c5' : '#f4ece3';
      ctx.strokeStyle = '#3a2229';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-5, -42, 10, 42);
      ctx.strokeRect(-5, -42, 10, 42);
      ctx.fillStyle = '#dc4a4a';
      ctx.beginPath();
      ctx.arc(0, -24, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Grand ivory & vermilion haori cape
    ctx.fillStyle = phase2 ? '#fff0f4' : '#f6f0e6';
    ctx.strokeStyle = '#2c1f24';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-22, -18);
    ctx.lineTo(22, -18);
    ctx.lineTo(31, 28);
    ctx.quadraticCurveTo(0, 34, -31, 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner crimson war armor
    ctx.fillStyle = '#b93138';
    ctx.fillRect(-16, -16, 32, 30);
    ctx.strokeRect(-16, -16, 32, 30);
    ctx.strokeStyle = '#e5b95b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-14, -4); ctx.lineTo(14, -4);
    ctx.moveTo(-14, 6); ctx.lineTo(14, 6);
    ctx.stroke();

    // Towering nodachi blade
    ctx.save();
    ctx.translate(20, 0);
    ctx.rotate(boss.parryable ? -1.4 : -0.32);
    drawKatanaBladeVector(
      ctx,
      68,
      { bladeColor: phase2 ? '#ffe6ee' : '#e4ebf4', guardColor: '#e5b95b', haoriAccent: '#b93138' },
      phase2 ? 'rgba(244, 128, 166, 0.55)' : null
    );
    ctx.restore();

    // Ornate cherry-crest kabuto helmet
    ctx.fillStyle = '#25212a';
    ctx.beginPath();
    ctx.arc(0, -24, 14, Math.PI, Math.PI * 2);
    ctx.lineTo(18, -19);
    ctx.lineTo(-18, -19);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#151218';
    ctx.stroke();
    // Wide golden sakura-horn crest
    ctx.strokeStyle = '#e9bb55';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.quadraticCurveTo(-22, -40, -24, -54);
    ctx.moveTo(0, -30);
    ctx.quadraticCurveTo(22, -40, 24, -54);
    ctx.stroke();
    // Phase 2 glowing eye slits + spectral petal crown
    ctx.fillStyle = phase2 ? '#ff4a68' : '#e9bb55';
    ctx.fillRect(-6, -23, 4.5, 2.2);
    ctx.fillRect(2, -23, 4.5, 2.2);
    if (phase2) {
      for (let i = 0; i < 4; i++) {
        const a = timeSec * 2.2 + (Math.PI * 2 * i) / 4;
        ctx.save();
        ctx.translate(Math.cos(a) * 52, Math.sin(a) * 26 - 6);
        ctx.rotate(a + Math.PI * 0.5);
        ctx.scale(0.65, 0.65);
        drawKatanaBladeVector(ctx, 40, { bladeColor: '#ffd6e5', guardColor: '#d8b268', haoriAccent: '#dc4a4a' }, 'rgba(244,128,166,0.45)');
        ctx.restore();
      }
    }
  } else if (id === 'suiyu') {
    // 翠羽夫人 (Lady Suiyu)
    // Phase 2 radiant emerald wind wings
    if (phase2) {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.translate(10, -8);
        ctx.rotate(Math.sin(timeSec * 4.2) * 0.08);
        const wingGrad = ctx.createLinearGradient(0, 0, 56, -28);
        wingGrad.addColorStop(0, 'rgba(72, 168, 128, 0.85)');
        wingGrad.addColorStop(1, 'rgba(218, 244, 228, 0.35)');
        ctx.fillStyle = wingGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(32, -46, 62, -24);
        ctx.quadraticCurveTo(44, 4, 0, 12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(42, 114, 82, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Layered emerald-jade feathered kimono
    ctx.fillStyle = '#e7f4ec';
    ctx.strokeStyle = '#1f4738';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-18, -16);
    ctx.lineTo(18, -16);
    ctx.lineTo(30, 29);
    ctx.quadraticCurveTo(0, 35, -30, 29);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3f9671';
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.lineTo(16, -6);
    ctx.lineTo(24, 26);
    ctx.lineTo(-24, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold sash & feathered collar
    ctx.fillStyle = '#e0b85a';
    ctx.fillRect(-16, 2, 32, 6.5);
    ctx.strokeRect(-16, 2, 32, 6.5);

    // Head + crane-plume golden fan headdress
    ctx.fillStyle = '#f6e7dc';
    ctx.beginPath();
    ctx.arc(0, -24, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Ornate emerald fan crest
    ctx.fillStyle = '#5eb68e';
    ctx.beginPath();
    ctx.arc(0, -30, 22, Math.PI * 1.12, Math.PI * 1.88);
    ctx.lineTo(0, -29);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d8b268';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Orbiting illusion parasols
    const pCount = phase2 ? 4 : 3;
    for (let i = 0; i < pCount; i++) {
      const a = timeSec * (phase2 ? 2.4 : 1.35) + (Math.PI * 2 * i) / pCount;
      ctx.save();
      ctx.translate(Math.cos(a) * 56, Math.sin(a) * 26 - 6);
      ctx.rotate(timeSec * 2.1 + i);
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fillStyle = '#f4faf5';
      ctx.fill();
      ctx.strokeStyle = '#3f9671';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.fillStyle = '#e0b85a';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // 镜月大君 (Kyogetsu) — Imperial white-jade & champagne-gold mirror deity
    // Giant solar mirror mandorla halo behind head
    ctx.save();
    ctx.translate(0, -14);
    ctx.rotate(timeSec * (phase2 ? 0.85 : 0.35));
    const haloR = phase2 ? 56 : 44;
    ctx.strokeStyle = phase2 ? '#e6b850' : '#d8b268';
    ctx.lineWidth = phase2 ? 4.2 : 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, haloR - 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // 8 celestial star rays
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (haloR - 4), Math.sin(a) * (haloR - 4));
      ctx.lineTo(Math.cos(a) * (haloR + (phase2 ? 18 : 10)), Math.sin(a) * (haloR + (phase2 ? 18 : 10)));
      ctx.strokeStyle = i % 2 === 0 ? '#e6b850' : '#6ea8d6';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    ctx.restore();

    // Imperial layered white-jade robe
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#2e4157';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-22, -18);
    ctx.lineTo(22, -18);
    ctx.lineTo(34, 30);
    ctx.quadraticCurveTo(0, 38, -34, 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Champagne gold & sky-indigo stole
    ctx.fillStyle = '#4e7eb3';
    ctx.beginPath();
    ctx.moveTo(-12, -18);
    ctx.lineTo(12, -18);
    ctx.lineTo(18, 30);
    ctx.lineTo(-18, 30);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d8b268';
    ctx.lineWidth = 3.0;
    ctx.stroke();

    // Imperial jade mask / crown
    ctx.fillStyle = '#eef4fa';
    ctx.beginPath();
    ctx.arc(0, -25, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2e4157';
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.fillStyle = '#e6b850';
    ctx.beginPath();
    ctx.moveTo(-16, -34);
    ctx.lineTo(-9, -46);
    ctx.lineTo(0, -37);
    ctx.lineTo(9, -46);
    ctx.lineTo(16, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Orbiting reflective mirror shards
    const mCount = phase2 ? 6 : 4;
    for (let i = 0; i < mCount; i++) {
      const a = -timeSec * (phase2 ? 2.6 : 1.45) + (Math.PI * 2 * i) / mCount;
      ctx.save();
      ctx.translate(Math.cos(a) * 62, Math.sin(a) * 28 - 10);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#5c93c4';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 13);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  if ((boss.hitFlash || 0) > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255, 252, 238, 0.65)';
    ctx.fillRect(-85, -80, 170, 140);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

export function drawBoss(ctx, boss, timeSec) {
  if (!boss || boss.dead) return;
  const radius = boss.radius || 38;
  const id = boss.bossId || boss.id || 'fujiwara';
  const phase2 = (boss.phase || 1) >= 2;
  const phase3 = (boss.phase || 1) >= 3;
  const shuraDepth = boss.shuraDepth || 0;

  ctx.save();
  ctx.translate(boss.x, boss.y);
  drawContactShadow(ctx, radius * 1.15, radius * 0.42, 0.23, 30);

  // Rotating Shura crimson-gold solar halo (grand awakening aura in Phase 3)
  if (shuraDepth > 0 || phase3) {
    const haloR = radius + (phase3 ? 38 : 26);
    ctx.save();
    ctx.translate(0, -10);
    if (phase3) {
      drawVfxSprite(ctx, 'magic_03', 0, 0, haloR * 3.1, haloR * 3.1, timeSec * 0.55, '#3b1018', 0.30);
      drawVfxSprite(ctx, 'magic_03', 0, 0, haloR * 3.0, haloR * 3.0, timeSec * 0.55, '#dc3c3c', 0.62, 'screen');
      drawVfxSprite(ctx, 'magic_05', 0, 0, haloR * 2.55, haloR * 2.55, -timeSec * 0.85, '#f5c258', 0.68, 'lighter');
      drawVfxSprite(ctx, 'light_01', 0, 0, haloR * 2.6, haloR * 2.6, 0, '#ff8e6b', 0.28 + Math.sin(timeSec * 6) * 0.08, 'screen');
    }
    ctx.rotate(timeSec * (phase3 ? 0.95 : 0.48));
    ctx.strokeStyle = phase3 ? 'rgba(220, 74, 74, 0.66)' : 'rgba(196, 145, 51, 0.46)';
    ctx.lineWidth = phase3 ? 4.2 : 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = phase3 ? 'rgba(232, 178, 66, 0.92)' : 'rgba(220, 74, 74, 0.55)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash(phase3 ? [10, 6] : [8, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, haloR + (phase3 ? 9 : 5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const rays = phase3 ? 12 : 8;
    for (let i = 0; i < rays; i++) {
      const a = (Math.PI * 2 * i) / rays;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (haloR - 2), Math.sin(a) * (haloR - 2));
      ctx.lineTo(Math.cos(a) * (haloR + (phase3 ? 18 : 9)), Math.sin(a) * (haloR + (phase3 ? 18 : 9)));
      ctx.strokeStyle = i % 2 === 0 ? '#dc4a4a' : '#c49133';
      ctx.lineWidth = phase3 ? 2.8 : 1.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Subtle rising aura waves & ember sparks during Boss Phase 3 awakening
  if (phase3) {
    const waveR = radius + 24 + ((timeSec * 34) % 34);
    const waveA = clamp(1 - (waveR - radius - 24) / 34, 0, 1);
    ctx.strokeStyle = `rgba(220, 68, 76, ${waveA * 0.52})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 26, waveR, waveR * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawVfxSprite(ctx, 'spark_05', Math.sin(timeSec * 4.5) * (radius + 10), -18 - ((timeSec * 48) % 38), 32, 32, timeSec * 2, '#ffcf5c', 0.65, 'lighter');
  }

  // Subtle floor pressure ring matching Boss Act
  ctx.strokeStyle = phase3 ? 'rgba(220, 74, 74, 0.72)' : (phase2 ? 'rgba(220, 74, 74, 0.48)' : 'rgba(216, 178, 104, 0.46)');
  ctx.lineWidth = phase3 ? 3.8 : (phase2 ? 3.2 : 2.2);
  ctx.beginPath();
  ctx.ellipse(0, 26, radius + 16 + Math.sin(timeSec * 4) * 3, (radius + 16) * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const bossPng = getRenderableSprite(
    SPRITE_ASSETS && SPRITE_ASSETS.bosses ? SPRITE_ASSETS.bosses[id] : null
  );
  drawSplitEntity(ctx, boss, (c) => {
    if (bossPng) {
      const sz = radius * 3.4;
      c.save();
      c.scale((boss.facing || 1) < 0 ? -1 : 1, 1);
      c.drawImage(bossPng, -sz * 0.5, -sz * 0.62, sz, sz);
      if ((boss.hitFlash || 0) > 0) {
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = 'rgba(255, 250, 236, 0.68)';
        c.fillRect(-sz * 0.5, -sz * 0.62, sz, sz);
      }
      c.restore();
    } else {
      drawBossVectorBody(c, boss, timeSec);
    }
  });

  drawCrimsonMarks(ctx, boss, timeSec, radius + 8);
  drawParryTelegraphRing(ctx, boss, radius + 10, timeSec, true);

  if ((boss.postureBrokenTimer || 0) > 0) {
    drawExecutionSeal(ctx, boss.x, boss.y, radius, timeSec, true);
  }
}

export function drawProjectile(ctx, proj, timeSec) {
  if (!proj || proj.dead) return;
  const kind = proj.kind || proj.type || 'talisman';
  const angle = proj.angle ?? Math.atan2(proj.vy || 0, proj.vx || 1);
  const reflected = Boolean(proj.reflected);
  const r = proj.radius || 12;

  ctx.save();
  ctx.translate(proj.x, proj.y);

  if (kind === 'bomb') {
    // Ground landing shadow indicator
    const z = proj.z || 0;
    ctx.fillStyle = 'rgba(220, 74, 74, 0.22)';
    ctx.strokeStyle = 'rgba(220, 74, 74, 0.68)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, proj.blastRadius ? proj.blastRadius * 0.35 : 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.translate(0, -z);
    ctx.rotate(timeSec * 8);
    drawRoundedRectPath(ctx, -10, -8, 20, 16, 6);
    ctx.fillStyle = '#d4b483';
    ctx.fill();
    ctx.strokeStyle = '#3f2818';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#dc3c3c';
    ctx.fillRect(-4, -5, 8, 10);
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath();
    ctx.arc(9, -10, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'talisman' || kind === 'ink_talisman') {
    ctx.rotate(angle);
    // Luminous wake trail for reflected talismans
    if (reflected) {
      drawVfxSprite(ctx, 'trace_01', -20, 0, 52, 22, 0, '#5bb8ff', 0.72, 'lighter');
    }
    // Faint motion aura
    ctx.fillStyle = reflected
      ? 'rgba(56, 152, 204, 0.28)'
      : (kind === 'ink_talisman' ? 'rgba(42, 52, 68, 0.24)' : 'rgba(220, 74, 74, 0.22)');
    ctx.beginPath();
    ctx.ellipse(-8, 0, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Fluttering paper ofuda
    ctx.fillStyle = reflected ? '#e8f7ff' : (kind === 'ink_talisman' ? '#f4f0e8' : '#fff8e6');
    ctx.strokeStyle = reflected ? '#287eb8' : (kind === 'ink_talisman' ? '#1e293b' : '#c93e3b');
    ctx.lineWidth = 1.8;
    ctx.fillRect(-13, -7, 26, 14);
    ctx.strokeRect(-13, -7, 26, 14);
    // Brush kanji stroke center
    ctx.strokeStyle = reflected ? '#287eb8' : (kind === 'ink_talisman' ? '#1e293b' : '#c93e3b');
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-7, 0); ctx.lineTo(7, 0);
    ctx.moveTo(-2, -4); ctx.lineTo(-2, 4);
    ctx.moveTo(4, -3); ctx.lineTo(4, 3);
    ctx.stroke();
    if (reflected) {
      drawVfxSprite(ctx, 'star_04', 10, 0, 20, 20, timeSec * 8, '#e0f6ff', 0.85, 'lighter');
    }
  } else if (kind === 'shuriken') {
    ctx.rotate(timeSec * 16);
    ctx.fillStyle = reflected ? '#3b82b8' : '#3a4654';
    ctx.strokeStyle = '#e8f0f6';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * 0.5 * i);
      const ax = Math.cos(a) * r * 1.15;
      const ay = Math.sin(a) * r * 1.15;
      const ix = Math.cos(a + Math.PI * 0.25) * r * 0.36;
      const iy = Math.sin(a + Math.PI * 0.25) * r * 0.36;
      if (i === 0) ctx.moveTo(ax, ay);
      else ctx.lineTo(ax, ay);
      ctx.lineTo(ix, iy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'sword_wave' || kind === 'crescent' || kind === 'wind_crescent') {
    ctx.rotate(angle);
    const sz = Math.max(18, r * 1.55);
    const waveCol = proj.color || (reflected ? '#3b82b8' : '#385d8a');
    drawVfxSprite(ctx, 'trace_01', -sz * 0.65, 0, sz * 2.1, sz * 0.9, 0, waveCol, 0.48, 'screen');
    drawVfxSprite(ctx, 'light_01', 0, 0, sz * 2.2, sz * 1.8, 0, waveCol, 0.36, 'screen');
    ctx.fillStyle = waveCol;
    ctx.beginPath();
    ctx.arc(0, 0, sz, -1.05, 1.05, false);
    ctx.arc(-sz * 0.42, 0, sz * 1.04, 0.92, -0.92, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, sz, -1.02, 1.02, false);
    ctx.stroke();
    drawVfxSprite(ctx, 'flare_01', sz * 0.72, 0, sz * 1.1, sz * 0.6, Math.PI * 0.5, '#ffffff', 0.72, 'lighter');
  } else if (kind === 'crimson_orb') {
    const pulse = 1 + Math.sin(timeSec * 14) * 0.12;
    const orbR = Math.max(14, r) * pulse;
    if (proj.blastRadius > 0) {
      ctx.strokeStyle = reflected ? 'rgba(59, 110, 168, 0.46)' : 'rgba(212, 108, 146, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, orbR + 10, timeSec * 2.5, timeSec * 2.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const g = ctx.createRadialGradient(-orbR * 0.25, -orbR * 0.25, 2, 0, 0, orbR);
    if (reflected) {
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, '#7ab8e8');
      g.addColorStop(1, '#3b6ea8');
    } else {
      g.addColorStop(0, '#fff2f5');
      g.addColorStop(0.5, '#e85b7a');
      g.addColorStop(1, '#c92a48');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = reflected ? '#fff3cf' : '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  } else if (kind === 'petal' || kind === 'homing_petal') {
    ctx.rotate(angle);
    const pCol = proj.color || '#f48fb1';
    drawVfxSprite(ctx, 'trace_01', -14, 0, 38, 13, 0, pCol, 0.58, 'screen');
    ctx.fillStyle = pCol;
    ctx.strokeStyle = '#fff5f8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.quadraticCurveTo(0, -8, -12, 0);
    ctx.quadraticCurveTo(0, 8, 12, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawVfxSprite(ctx, 'star_04', 9, 0, 15, 15, timeSec * 10, '#fff0f6', 0.75, 'lighter');
  } else if (kind === 'feather') {
    ctx.rotate(angle);
    ctx.fillStyle = proj.color || '#57ab82';
    ctx.strokeStyle = '#e7f8ee';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.quadraticCurveTo(2, -6.5, -15, 0);
    ctx.quadraticCurveTo(2, 6.5, 15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e2be60';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-13, 0); ctx.lineTo(13, 0);
    ctx.stroke();
  } else if (kind === 'mirror_shard' || kind === 'blade') {
    ctx.rotate(angle);
    ctx.fillStyle = reflected ? '#e8b64f' : '#ffffff';
    ctx.strokeStyle = reflected ? '#fff8df' : '#4a84b8';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(r * 1.4, 0);
    ctx.lineTo(0, -r * 0.58);
    ctx.lineTo(-r * 1.1, 0);
    ctx.lineTo(0, r * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Glowing jade/vermilion orb fallback
    ctx.fillStyle = reflected ? '#3896d0' : (proj.color || '#dc4a4a');
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function drawProp(ctx, prop, timeSec) {
  if (!prop || prop.destroyed || prop.broken) return;
  const type = prop.type || 'rock';

  ctx.save();
  ctx.translate(prop.x, prop.y);

  if (type === 'lantern') {
    // Carved mossy granite stone lantern (Toro)
    drawContactShadow(ctx, 24, 9, 0.22, 16);
    // Pedestal
    ctx.fillStyle = '#c8c4b8';
    ctx.strokeStyle = '#575349';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-14, 6, 28, 12);
    ctx.strokeRect(-14, 6, 28, 12);
    ctx.fillRect(-8, -10, 16, 17);
    ctx.strokeRect(-8, -10, 16, 17);
    // Warm sunlit amber fire-box with soft CC0 breathing bloom halo
    const glow = 0.76 + Math.sin(timeSec * 6.5 + (prop.x || 0)) * 0.16;
    drawVfxSprite(ctx, 'light_01', 0, -17, 118, 118, 0, '#ffcb6e', glow * 0.34, 'screen');
    drawVfxSprite(ctx, 'light_01', 0, -17, 56, 56, 0, '#fff5d4', glow * 0.42, 'lighter');
    ctx.fillStyle = '#d4d0c5';
    ctx.fillRect(-12, -26, 24, 17);
    ctx.strokeRect(-12, -26, 24, 17);
    ctx.fillStyle = `rgba(255, 206, 108, ${glow})`;
    ctx.fillRect(-6, -22, 12, 10);
    // Flickering inner lantern wick
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.arc(0, -17 + Math.sin(timeSec * 14 + (prop.x || 0)) * 0.8, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Curved pyramid stone roof + moss tuft
    ctx.fillStyle = '#b4b2a5';
    ctx.beginPath();
    ctx.moveTo(-22, -25);
    ctx.quadraticCurveTo(0, -40, 22, -25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7fa37c';
    ctx.beginPath();
    ctx.ellipse(-9, -29, 7, 3, -0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'sake_jar') {
    // Explosive red-sealed sake barrel/jar
    drawContactShadow(ctx, 20, 8, 0.22, 16);
    const dmgShake = (prop.hp || 10) < (prop.maxHp || 10) ? Math.sin(timeSec * 28) * 1.4 : 0;
    ctx.translate(dmgShake, 0);
    drawRoundedRectPath(ctx, -16, -20, 32, 36, 10);
    const jarGrad = ctx.createLinearGradient(-16, 0, 16, 0);
    jarGrad.addColorStop(0, '#c89d6b');
    jarGrad.addColorStop(0.45, '#e8cfa6');
    jarGrad.addColorStop(1, '#aa7d4e');
    ctx.fillStyle = jarGrad;
    ctx.fill();
    ctx.strokeStyle = '#4f3620';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Hemp rope bands
    ctx.strokeStyle = '#7c5d3a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-16, -8); ctx.lineTo(16, -8);
    ctx.moveTo(-16, 6); ctx.lineTo(16, 6);
    ctx.stroke();
    // Bold red danger seal talisman gently trembling in the breeze
    const flutter = Math.sin(timeSec * 8 + (prop.x || 0)) * 0.06;
    ctx.save();
    ctx.rotate(flutter);
    ctx.fillStyle = '#fff5ea';
    ctx.strokeStyle = '#cf3b38';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-8, -11, 16, 18);
    ctx.strokeRect(-8, -11, 16, 18);
    ctx.fillStyle = '#cf3b38';
    ctx.font = '800 11px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('爆', 0, -2);
    ctx.restore();
    // Jar rim & crimson cloth lid + warning ember spark
    ctx.fillStyle = '#dc4a4a';
    ctx.beginPath();
    ctx.ellipse(0, -19, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4f3620';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const emberPulse = 0.55 + Math.sin(timeSec * 11 + (prop.y || 0)) * 0.35;
    drawVfxSprite(ctx, 'light_01', 0, -23, 36, 36, 0, '#ff6a3c', emberPulse * 0.44, 'screen');
    drawVfxSprite(ctx, 'spark_05', Math.sin(timeSec * 5 + (prop.x || 0)) * 5, -26, 18, 18, timeSec * 4, '#ffdf78', emberPulse * 0.72, 'lighter');
  } else if (type === 'dummy') {
    drawContactShadow(ctx, 18, 7, 0.2, 18);
    drawEnemyVectorBody(ctx, { type: 'dummy', facing: 1, hitFlash: prop.hitFlash || 0 }, timeSec);
  } else {
    // Mossy Japanese garden boulder
    drawContactShadow(ctx, 28, 10, 0.20, 14);
    const r = prop.radius || 24;
    ctx.beginPath();
    ctx.moveTo(-r, 10);
    ctx.quadraticCurveTo(-r * 0.95, -r * 0.72, -r * 0.15, -r * 0.84);
    ctx.quadraticCurveTo(r * 0.72, -r * 0.76, r, 10);
    ctx.quadraticCurveTo(0, 16, -r, 10);
    ctx.closePath();
    const rockGrad = ctx.createLinearGradient(-r, -r, r, r);
    rockGrad.addColorStop(0, '#dbd8ce');
    rockGrad.addColorStop(1, '#a9aa9f');
    ctx.fillStyle = rockGrad;
    ctx.fill();
    ctx.strokeStyle = '#52564e';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Soft celadon moss caps
    ctx.fillStyle = '#89ad84';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.45, r * 0.36, r * 0.18, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.25, -r * 0.28, r * 0.22, r * 0.12, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Animated golden-vermilion energy bonds linking `tether` casters to protected allies.
 * Tension flashes sharply as distance approaches the 400px snap threshold.
 */
export function drawShuraTethers(ctx, state, timeSec = 0) {
  if (!state || !Array.isArray(state.enemies) || state.enemies.length === 0) return;

  for (let i = 0; i < state.enemies.length; i++) {
    const caster = state.enemies[i];
    if (!caster || caster.dead || !Array.isArray(caster.tetherTargets) || caster.tetherTargets.length === 0) continue;

    for (let k = 0; k < caster.tetherTargets.length; k++) {
      const targetId = caster.tetherTargets[k];
      let ally = null;
      for (let j = 0; j < state.enemies.length; j++) {
        const cand = state.enemies[j];
        if (cand && !cand.dead && cand.id === targetId) {
          ally = cand;
          break;
        }
      }
      if (!ally) continue;

      const dx = ally.x - caster.x;
      const dy = ally.y - caster.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d;
      const ny = dx / d;
      const tension = clamp((d - 220) / 180, 0, 1);
      const waveAmp = lerp(12, 3, tension) + Math.sin(timeSec * (tension > 0.6 ? 26 : 9) + k) * (tension > 0.6 ? 5 : 2.5);
      const midX = (caster.x + ally.x) * 0.5 + nx * waveAmp;
      const midY = (caster.y + ally.y) * 0.5 + ny * waveAmp;
      const flash = tension > 0.55 && Math.sin(timeSec * 32) > 0;

      ctx.save();
      ctx.lineCap = 'round';
      // Crisp ivory outer backing for high daylight legibility
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.78)';
      ctx.lineWidth = 6.2 + tension * 2.0;
      ctx.beginPath();
      ctx.moveTo(caster.x, caster.y - 4);
      ctx.quadraticCurveTo(midX, midY - 4, ally.x, ally.y - 4);
      ctx.stroke();

      // Main golden-vermilion energy strand
      ctx.strokeStyle = flash ? '#ff3d47' : (tension > 0.55 ? '#dc4a4a' : '#c49133');
      ctx.lineWidth = flash ? 3.8 : 2.8;
      ctx.beginPath();
      ctx.moveTo(caster.x, caster.y - 4);
      ctx.quadraticCurveTo(midX, midY - 4, ally.x, ally.y - 4);
      ctx.stroke();

      // Moving energy beads along curve
      for (let b = 0; b < 3; b++) {
        const u = (timeSec * 0.9 + b / 3) % 1;
        const inv = 1 - u;
        const bx = inv * inv * caster.x + 2 * inv * u * midX + u * u * ally.x;
        const by = inv * inv * (caster.y - 4) + 2 * inv * u * (midY - 4) + u * u * (ally.y - 4);
        ctx.fillStyle = flash ? '#fff2f2' : '#ffdf75';
        ctx.strokeStyle = '#dc4a4a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, by, 3.6 + tension * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Midpoint snap warning cue when near 400px break distance
      if (tension > 0.72) {
        drawRoundedRectPath(ctx, midX - 16, midY - 14, 32, 16, 5);
        ctx.fillStyle = 'rgba(255, 244, 240, 0.94)';
        ctx.fill();
        ctx.strokeStyle = '#dc4a4a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#b83232';
        ctx.font = '800 9px "Noto Serif SC", "Microsoft YaHei", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('断契', midX, midY - 6);
      }
      ctx.restore();
    }
  }
}

/**
 * Daylight carved stone & talisman shrine pillars for interactive Shura Beacons.
 */
export function drawShuraBeacons(ctx, state, timeSec = 0) {
  if (!state || !Array.isArray(state.shuraBeacons) || state.shuraBeacons.length === 0) return;

  for (let i = 0; i < state.shuraBeacons.length; i++) {
    const b = state.shuraBeacons[i];
    if (!b || b.broken || b.destroyed) continue;

    const isSakura = b.kind === 'sakura';
    const primary = isSakura ? '#d46c92' : '#3b6ea8';
    const accent = isSakura ? '#dc4a4a' : '#c49133';
    const glyph = isSakura ? '樱' : '雷';
    const pulseMax = Math.max(0.1, b.pulseInterval || 4.0);
    const pulseProg = clamp(1 - (b.pulseTimer || 0) / pulseMax, 0, 1);
    const auraR = Math.min(240, b.auraRadius || 230);
    const floatY = Math.sin(timeSec * 3.8 + (b.bobPhase || 0)) * 3.2;

    ctx.save();
    ctx.translate(b.x, b.y);

    // Subtle pulsing ground threat ring
    ctx.fillStyle = isSakura ? 'rgba(212, 108, 146, 0.05)' : 'rgba(59, 110, 168, 0.05)';
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isSakura ? 'rgba(212, 108, 146, 0.28)' : 'rgba(59, 110, 168, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, auraR, timeSec * 0.4, timeSec * 0.4 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Filling charge wave ring toward next pulse
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.55 + pulseProg * 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, lerp(34, auraR * 0.55, pulseProg), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    // Ground contact shadow
    drawContactShadow(ctx, 28, 11, 0.24, 18);

    // Carved daylight granite pedestal & obelisk pillar
    ctx.fillStyle = '#dcd7ca';
    ctx.strokeStyle = '#47433c';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-20, 8, 40, 12);
    ctx.strokeRect(-20, 8, 40, 12);

    ctx.fillStyle = (b.hitFlash || 0) > 0 ? '#fffdf5' : '#eae6db';
    ctx.beginPath();
    ctx.moveTo(-14, 9);
    ctx.lineTo(-10, -34);
    ctx.lineTo(0, -44);
    ctx.lineTo(10, -34);
    ctx.lineTo(14, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Vertical inlaid energy groove
    ctx.strokeStyle = primary;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.lineTo(0, 2);
    ctx.stroke();

    // Hanging sacred shimenawa rope + fluttering talisman tag
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-13, -18);
    ctx.quadraticCurveTo(0, -13, 13, -18);
    ctx.stroke();

    // Floating spirit seal crest above pillar apex
    ctx.save();
    ctx.translate(0, -54 + floatY);
    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = primary;
    ctx.font = '900 13px "Noto Serif SC", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, 0, 0.5);
    ctx.restore();

    // Crisp HP bar + 「斩破」 counterplay cue
    const bw = 54;
    const hpRatio = clamp((b.hp || 0) / Math.max(1, b.maxHp || 1), 0, 1);
    drawRoundedRectPath(ctx, -bw * 0.5 - 1.5, -78, bw + 3, 8.5, 4);
    ctx.fillStyle = 'rgba(255, 253, 249, 0.94)';
    ctx.fill();
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (hpRatio > 0) {
      drawRoundedRectPath(ctx, -bw * 0.5, -76.5, Math.max(2, bw * hpRatio), 5.5, 2.5);
      ctx.fillStyle = primary;
      ctx.fill();
    }

    drawRoundedRectPath(ctx, -18, -98, 36, 16, 5);
    ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = '800 10px "Noto Serif SC", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('斩破', 0, -90);

    ctx.restore();
  }
}
