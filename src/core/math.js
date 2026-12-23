/**
 * HAKUJU: Blade of Drifting Petals
 * Pure math, angle, geometry collision, and seeded PRNG helpers.
 */

export function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distSq(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy;
}

export function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function angleTo(x1, y1, x2, y2) {
  return Math.atan2(y2 - y1, x2 - x1);
}

export function normalizeAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function angleDiff(a, b) {
  return normalizeAngle(b - a);
}

export function rand(min, max) {
  return min + Math.random() * (max - min);
}

export function randInt(min, max) {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  return Math.floor(lo + Math.random() * (hi - lo + 1));
}

export function pick(arr) {
  if (!arr || arr.length === 0) return undefined;
  return arr[Math.floor(Math.random() * arr.length)];
}

export function shuffle(arr) {
  const out = Array.isArray(arr) ? arr.slice() : [];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-8) {
    return {
      dist: Math.hypot(px - x1, py - y1),
      proj: 0,
      nearX: x1,
      nearY: y1
    };
  }
  const t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
  const nearX = x1 + vx * t;
  const nearY = y1 + vy * t;
  return {
    dist: Math.hypot(px - nearX, py - nearY),
    proj: t,
    nearX,
    nearY
  };
}

export function sectorHitTest(ox, oy, aimAngle, halfSpan, radius, tx, ty, tr) {
  const dx = tx - ox;
  const dy = ty - oy;
  const d = Math.hypot(dx, dy);
  const safeTr = Math.max(0, tr || 0);
  if (d > radius + safeTr) return false;
  if (d <= safeTr + 1e-4) return true;
  if (halfSpan >= Math.PI) return true;

  const targetAngle = Math.atan2(dy, dx);
  const diff = Math.abs(angleDiff(aimAngle, targetAngle));
  const angularSlack = Math.asin(clamp(safeTr / d, 0, 1));
  return diff <= halfSpan + angularSlack;
}

export function createRng(seed = 1337) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (min, max) => min + next() * (max - min);
  next.int = (min, max) => {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    return Math.floor(lo + next() * (hi - lo + 1));
  };
  next.pick = (arr) => {
    if (!arr || arr.length === 0) return undefined;
    return arr[Math.floor(next() * arr.length)];
  };
  next.chance = (probability) => next() < probability;
  return next;
}
