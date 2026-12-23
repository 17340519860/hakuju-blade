/**
 * HAKUJU: Blade of Drifting Petals
 * Central combat resolution pipeline:
 * - Instant 1-frame eccentric crescent slash & whiff vs stacked hitstop
 * - Step-in lunge impulses, through-slash cut lines & clip() split offsets
 * - Iai dash invulnerable pierce & staggered delayed cross-slash detonations
 * - Sekiro-style shrinking red ring parry & posture-break execution state
 * - Projectile cutting/deflection & ALL 24 perks, 6 resonances, 12 relics
 */

import { ARENA, COMBAT_PHYSICS } from '../core/constants.js';
import {
  clamp,
  dist,
  angleTo,
  angleDiff,
  pointToSegmentDist,
  sectorHitTest,
  rand
} from '../core/math.js';
import { getActiveResonances } from '../data/perks.js';
import { getWeaponById } from '../data/weapons.js';

function ensureCombatArrays(state) {
  if (!state) return;
  if (!Array.isArray(state.enemies)) state.enemies = [];
  if (!Array.isArray(state.projectiles)) state.projectiles = [];
  if (!Array.isArray(state.props)) state.props = [];
  if (!Array.isArray(state.delayedCuts)) state.delayedCuts = [];
  if (!Array.isArray(state.hazardRings)) state.hazardRings = [];
  if (!Array.isArray(state.inkClones)) state.inkClones = [];
  if (!Array.isArray(state.orbitSwords)) state.orbitSwords = [];
  if (!Array.isArray(state.lotusSeals)) state.lotusSeals = [];
  if (!Array.isArray(state.taijiArrays)) state.taijiArrays = [];
  if (!Array.isArray(state.shadowSlashes)) state.shadowSlashes = [];
  if (!Array.isArray(state.bossClones)) state.bossClones = [];
}

function getRunRef(state) {
  return (state && state.run) ? state.run : state;
}

export function getPerkLevel(state, perkId) {
  const run = getRunRef(state);
  if (!run || !run.perks) return 0;
  const src = run.perks;
  if (src instanceof Map) {
    const val = src.get(perkId);
    return typeof val === 'number' ? val : (val && (val.level || val.lv)) || 0;
  }
  if (Array.isArray(src)) {
    const found = src.find((entry) => (typeof entry === 'string' ? entry === perkId : entry && entry.id === perkId));
    if (!found) return 0;
    return typeof found === 'string' ? 1 : (found.level || found.lv || 1);
  }
  const raw = src[perkId];
  return typeof raw === 'number' ? raw : (raw && (raw.level || raw.lv)) || 0;
}

export function hasRelic(state, relicId) {
  const run = getRunRef(state);
  if (!run || !run.relics) return false;
  const src = run.relics;
  if (src instanceof Set) return src.has(relicId);
  if (Array.isArray(src)) {
    return src.some((entry) => (typeof entry === 'string' ? entry === relicId : entry && entry.id === relicId));
  }
  return Boolean(src[relicId]);
}

export function getResonanceTier(state, school) {
  const run = getRunRef(state);
  if (!run || !run.perks) return 0;
  const list = getActiveResonances(run);
  let tier = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i].school === school && list[i].tier > tier) {
      tier = list[i].tier;
    }
  }
  return tier;
}

export function getAllTargets(state) {
  const out = [];
  if (!state) return out;
  const enemies = Array.isArray(state.enemies) ? state.enemies : [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e && !e.dead) out.push(e);
  }
  if (state.boss && !state.boss.dead && !out.includes(state.boss)) {
    out.push(state.boss);
  }
  return out;
}

function getWeaponForPlayer(player) {
  if (player && player.weapon && player.weapon.stats) return player.weapon;
  if (player && typeof player.weaponId === 'string') return getWeaponById(player.weaponId);
  return getWeaponById('yukibashiri');
}

function getMetaBonuses(state) {
  return (state && state.metaBonuses) || (state && state.run && state.run.metaBonuses) || {};
}

export function computeComboRank(combo) {
  if (combo >= 80) return 'SSS 剑圣';
  if (combo >= 55) return 'SS 绝影';
  if (combo >= 35) return 'S 无双';
  if (combo >= 20) return 'A 凛冽';
  if (combo >= 10) return 'B 疾风';
  if (combo >= 5) return 'C 利刃';
  return 'D 初鸣';
}

export function addHitstop(state, seconds) {
  if (!state || !seconds || seconds <= 0) return;
  const current = Math.max(0, state.hitstop || 0);
  state.hitstop = Math.min(COMBAT_PHYSICS.HITSTOP_CAP, current + seconds);
}

export function addScreenShake(state, amount, angle = null) {
  if (!state || !amount) return;
  const mult = state.shakeScale ?? 1.0;
  const mag = amount * mult;
  if (typeof state.addShake === 'function') {
    state.addShake(mag, angle);
  } else {
    state.shake = Math.min(24, (state.shake || 0) + mag);
    if (angle !== null && Number.isFinite(angle)) {
      state.shakeX = (state.shakeX || 0) + Math.cos(angle) * mag * 0.65;
      state.shakeY = (state.shakeY || 0) + Math.sin(angle) * mag * 0.65;
    }
  }
}

export function bumpCombo(state, amount = 1) {
  if (!state) return;
  const baseDecay = 4.0 * (hasRelic(state, 'old_tassel') ? 1.25 : 1.0);
  const prev = state.combo || 0;
  state.combo = prev + amount;
  state.comboMaxTimer = baseDecay;
  state.comboTimer = baseDecay;
  state.comboRank = computeComboRank(state.combo);
  if (state.run && state.run.stats) {
    state.run.stats.bestCombo = Math.max(state.run.stats.bestCombo || 0, state.combo);
  }
  state.maxCombo = Math.max(state.maxCombo || 0, state.combo);

  // Dew Blade Lv.2+: every 15 combo heals 6 HP
  const dewLv = getPerkLevel(state, 'dew_blade');
  if (dewLv >= 2 && Math.floor(state.combo / 15) > Math.floor(prev / 15)) {
    healPlayer(state, 6, dewLv >= 3);
    state.vfx?.spawnFloatingText?.(state.player.x, state.player.y - 44, '朝露 +6', '#2e8b7d', 1.0);
  }
}

export function healPlayer(state, amount, allowOverhealShield = false) {
  const player = state && state.player;
  if (!player || amount <= 0) return 0;
  const prevHp = player.hp;
  const targetHp = prevHp + amount;
  const clamped = Math.min(player.maxHp, targetHp);
  const healed = Math.max(0, clamped - prevHp);
  player.hp = clamped;
  if (allowOverhealShield && targetHp > player.maxHp) {
    const over = targetHp - player.maxHp;
    player.shield = Math.min(player.maxHp, (player.shield || 0) + over);
  }
  return healed;
}

export function isPointInTaijiArray(state, x, y) {
  const arrays = state && state.taijiArrays;
  if (!Array.isArray(arrays)) return null;
  for (let i = 0; i < arrays.length; i++) {
    const arr = arrays[i];
    if (arr.timer > 0 && dist(x, y, arr.x, arr.y) <= arr.radius) {
      return arr;
    }
  }
  return null;
}

export function getParryWindowBounds(state) {
  const meta = getMetaBonuses(state);
  const mindsEyeLv = getPerkLevel(state, 'minds_eye');
  const ironTsuba = hasRelic(state, 'iron_tsuba') ? 0.10 : 0;
  const thunderRes2 = getResonanceTier(state, 'thunder') >= 2 ? 0.18 : 0;

  const baseSpan = COMBAT_PHYSICS.PARRY_WINDOW_MAX - COMBAT_PHYSICS.PARRY_WINDOW_MIN;
  const pctBoost = (mindsEyeLv > 0 ? [0, 0.20, 0.32, 0.45][mindsEyeLv] : 0) + ironTsuba + thunderRes2;
  const flatMeta = meta.parryWindowBonus || 0;
  const extend = baseSpan * pctBoost + flatMeta;

  return {
    min: clamp(COMBAT_PHYSICS.PARRY_WINDOW_MIN - extend, 0.22, COMBAT_PHYSICS.PARRY_WINDOW_MIN),
    max: COMBAT_PHYSICS.PARRY_WINDOW_MAX + (mindsEyeLv >= 2 ? 0.05 : 0)
  };
}

export function getPlayerDamageStats(state, opts = {}) {
  const player = state.player;
  const weapon = getWeaponForPlayer(player);
  const ws = weapon.stats;
  const meta = getMetaBonuses(state);
  const combo = state.combo || 0;

  let base = ws.baseDamage * (meta.dmgMult || 1.0);
  if (hasRelic(state, 'old_tassel')) base *= 1.12;

  let dmgMult = 1.0;
  if (opts.isHeavy) {
    const rockLv = getPerkLevel(state, 'rock_breaker');
    if (rockLv > 0) dmgMult *= 1 + [0, 0.24, 0.40, 0.60][rockLv];
    if (getResonanceTier(state, 'heavy') >= 2) dmgMult *= 1.20;
    if (hasRelic(state, 'crimson_lacquer')) dmgMult *= 1.22;
  }

  // Swallow Combo stacks
  const swallowLv = getPerkLevel(state, 'swallow_combo');
  const stacks = state.swallowStacks || 0;
  if (swallowLv > 0 && stacks > 0) {
    dmgMult *= 1 + stacks * (swallowLv >= 2 ? 0.04 : 0.03);
  }

  // Mind's Eye buff after parry / perfect dodge
  const mindsEyeLv = getPerkLevel(state, 'minds_eye');
  if (mindsEyeLv > 0 && (player.mindsEyeTimer || 0) > 0) {
    dmgMult *= 1 + [0, 0.22, 0.35, 0.50][mindsEyeLv];
  }

  // Musou Momentum scaling with combo
  const musouLv = getPerkLevel(state, 'musou_momentum');
  let musouPostureBonus = 0;
  if (musouLv > 0 && combo >= 5) {
    const tiers = Math.floor(combo / 5);
    const dmgPerTier = [0, 0.06, 0.09, 0.12][musouLv];
    const posPerTier = [0, 0.08, 0.11, 0.15][musouLv];
    const cap = [0, 0.30, 0.45, 0.60][musouLv];
    dmgMult *= 1 + Math.min(cap, tiers * dmgPerTier);
    musouPostureBonus = Math.min(cap, tiers * posPerTier);
  }

  // Golden Fan relic at combo >= 20
  if (hasRelic(state, 'golden_fan') && combo >= 20) {
    dmgMult *= 1.28;
  }

  // Taiji Ink Array player damage buff
  const activeArr = isPointInTaijiArray(state, player.x, player.y);
  if (activeArr) {
    dmgMult *= activeArr.dmgMult || 1.18;
  }

  // Crit chance & crit multiplier
  let critChance = ws.critChance || 0.15;
  let critMult = ws.critMult || 1.75;
  if (getResonanceTier(state, 'crimson') >= 2) critChance += 0.10;
  if (hasRelic(state, 'silver_comb')) {
    critChance += 0.12;
    critMult += 0.20;
  }

  // Still Water guaranteed crit after Iai sheathe
  const stillWaterLv = getPerkLevel(state, 'still_water');
  const stillWaterReady = stillWaterLv > 0 && (player.stillWaterTimer || 0) > 0 && (player.stillWaterHits || 0) > 0;
  if (stillWaterReady) {
    critChance = 1.0;
    critMult += stillWaterLv >= 2 ? 0.35 : 0.20;
  }

  // Posture damage multiplier
  let postureMult = (ws.postureDmgMult || 1.0) * (meta.postureDmgMult || 1.0) * (1 + musouPostureBonus);
  const rockLv = getPerkLevel(state, 'rock_breaker');
  if (opts.isHeavy && rockLv > 0) {
    postureMult *= 1 + [0, 0.25, 0.45, 0.70][rockLv];
  }
  if (getResonanceTier(state, 'thunder') >= 2) postureMult *= 1.25;
  if (hasRelic(state, 'iron_tsuba')) postureMult *= 1.24;
  if (stillWaterReady && stillWaterLv >= 3) postureMult *= 1.35;

  return {
    baseDamage: base * dmgMult,
    critChance: clamp(critChance, 0, 1),
    critMult,
    postureMult,
    stillWaterReady
  };
}

export function getInkDamageMult(state) {
  let mult = 1.0;
  if (getResonanceTier(state, 'ink') >= 2) mult *= 1.18;
  if (hasRelic(state, 'inkstone')) mult *= 1.28;
  return mult;
}

export function getInkRangeMult(state) {
  return hasRelic(state, 'inkstone') ? 1.15 : 1.0;
}

export function getInkDurationMult(state) {
  return getResonanceTier(state, 'ink') >= 2 ? 1.30 : 1.0;
}

/**
 * Pure line-segment hit queue for Iai dash pierce.
 * Preserves exact timing contract: timer = 0.22 + order * 0.045
 */
export function queueIaiDelayedCuts(startX, startY, endX, endY, angle, enemies, delayedCuts, opts = {}) {
  const list = Array.isArray(enemies) ? enemies : [];
  const queue = Array.isArray(delayedCuts) ? delayedCuts : [];
  const pad = opts.hitPad ?? COMBAT_PHYSICS.IAI_HIT_RADIUS_PAD;

  const hits = [];
  for (let i = 0; i < list.length; i++) {
    const enemy = list[i];
    if (!enemy || enemy.dead) continue;
    const hitRadius = (enemy.radius || 24) + pad;
    const seg = pointToSegmentDist(enemy.x, enemy.y, startX, startY, endX, endY);
    if (seg.dist <= hitRadius) {
      hits.push({
        enemy,
        proj: seg.proj,
        nearX: seg.nearX,
        nearY: seg.nearY
      });
    }
  }

  hits.sort((a, b) => a.proj - b.proj);

  const created = [];
  for (let order = 0; order < hits.length; order++) {
    const h = hits[order];
    const cut = {
      enemy: h.enemy,
      target: h.enemy,
      order,
      proj: h.proj,
      timer: COMBAT_PHYSICS.IAI_SHEATHE_DELAY + order * COMBAT_PHYSICS.IAI_STAGGER_STEP,
      angle,
      damage: opts.baseDamage || 0,
      color: opts.iaiColor || '#df4c6b',
      isIai: true,
      bloodSakuraLv: opts.bloodSakuraLv || 0,
      fromPlayer: true,
      detonated: false
    };
    queue.push(cut);
    created.push(cut);
  }
  return created;
}

export function spawnSwordWave(state, x, y, angle, damage, opts = {}) {
  ensureCombatArrays(state);
  const speed = opts.speed || 620;
  const proj = {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle,
    radius: opts.radius || 28,
    kind: 'sword_wave',
    type: 'sword_wave',
    color: opts.color || '#2e8b7d',
    damage,
    fromPlayer: true,
    reflected: false,
    homing: false,
    pierce: opts.pierce ?? 4,
    cutTalismans: Boolean(opts.cutTalismans),
    blastRadius: 0,
    life: opts.life || 0.72,
    dead: false,
    z: 0,
    hitIds: new Set()
  };
  state.projectiles.push(proj);
  return proj;
}

export function spawnHomingPetal(state, x, y, angle, damage, opts = {}) {
  ensureCombatArrays(state);
  const speed = opts.speed || 460;
  const proj = {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle,
    radius: opts.radius || 11,
    kind: 'homing_petal',
    type: 'homing_petal',
    color: opts.color || '#f48fb1',
    damage,
    fromPlayer: true,
    reflected: false,
    homing: true,
    applyMark: Boolean(opts.applyMark),
    blastRadius: 0,
    life: opts.life || 1.85,
    dead: false,
    z: 0
  };
  state.projectiles.push(proj);
  return proj;
}

export function spawnInkTalisman(state, x, y, angle, damage, opts = {}) {
  ensureCombatArrays(state);
  const durMult = getInkDurationMult(state);
  const rangeMult = getInkRangeMult(state);
  const speed = opts.speed || 480;
  const proj = {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle,
    radius: Math.round(13 * rangeMult),
    kind: 'ink_talisman',
    type: 'ink_talisman',
    color: opts.color || '#334155',
    damage,
    fromPlayer: true,
    reflected: false,
    homing: true,
    slowEnemy: Boolean(opts.slowEnemy),
    staggerEnemy: Boolean(opts.staggerEnemy),
    pierce: opts.pierce || 0,
    blastRadius: opts.explodeAtEnd ? Math.round(78 * rangeMult) : 0,
    life: (opts.life || 1.9) * durMult,
    dead: false,
    z: 0,
    hitIds: new Set()
  };
  state.projectiles.push(proj);
  return proj;
}

function triggerCrimsonMarkDetonation(state, target, markLv) {
  const dmgStats = getPlayerDamageStats(state, { isHeavy: false });
  const res2Mult = getResonanceTier(state, 'crimson') >= 2 ? 1.25 : 1.0;
  const ratio = [0, 0.85, 1.25, 1.50][markLv] || 0.85;
  const burstDmg = Math.round(dmgStats.baseDamage * ratio * res2Mult);

  state.vfx?.spawnShockwave?.(target.x, target.y, markLv >= 2 ? 105 : 74, '#e03e52', 4.6);
  state.vfx?.spawnHitSparks?.(target.x, target.y, 0, 14, '#f48fb1', true);
  state.vfx?.spawnFloatingText?.(target.x, target.y - 34, `绯爆 ${burstDmg}`, '#c93a5a', 1.15);
  state.audio?.playMeatCleave?.(true, 1);

  if (markLv >= 3) {
    target.vulnerableTimer = Math.max(target.vulnerableTimer || 0, 2.8);
  }

  // True damage to primary target
  damageEnemy(state, target, burstDmg, {
    ignoreArmor: true,
    isProc: true,
    isCrimsonBurst: true,
    hitstop: 0.032,
    postureMult: 0.65
  });

  // Splash around at Lv.2+
  if (markLv >= 2) {
    const others = getAllTargets(state);
    for (let i = 0; i < others.length; i++) {
      const other = others[i];
      if (other === target || other.dead) continue;
      if (dist(target.x, target.y, other.x, other.y) <= 110 + (other.radius || 22)) {
        damageEnemy(state, other, Math.round(burstDmg * 0.65), {
          ignoreArmor: true,
          isProc: true,
          isCrimsonBurst: true,
          hitstop: 0
        });
      }
    }
  }
}

function triggerThunderChain(state, startTarget, baseDamage, maxChains, postureDmg = 0) {
  const targets = getAllTargets(state);
  const visited = new Set();
  let cur = startTarget;
  let lastX = cur.x;
  let lastY = cur.y;
  visited.add(cur);

  for (let c = 0; c < maxChains; c++) {
    let best = null;
    let bestD = 290;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t || t.dead || visited.has(t)) continue;
      const d = dist(lastX, lastY, t.x, t.y);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    if (!best) break;
    visited.add(best);
    state.vfx?.spawnLightning?.(lastX, lastY, best.x, best.y, '#2f9ed6');
    damageEnemy(state, best, Math.round(baseDamage * 0.72), {
      ignoreArmor: true,
      isProc: true,
      hitstop: 0,
      postureFlat: postureDmg * 0.7
    });
    lastX = best.x;
    lastY = best.y;
  }
}

export function applyPostureDamage(state, target, amount, source = 'slash') {
  if (!target || target.dead || target.isDummy || !target.maxPosture || amount <= 0) return false;
  if ((target.postureBrokenTimer || 0) > 0) return false;

  target.posture = clamp((target.posture || 0) + amount, 0, target.maxPosture);
  target.postureRegenDelay = 2.6;

  if (target.posture >= target.maxPosture) {
    target.posture = target.maxPosture;
    target.postureBrokenTimer = COMBAT_PHYSICS.POSTURE_BREAK_STUN;
    target.parryable = false;
    target.parryWindowActive = false;
    target.parryRingProgress = 0;
    target.state = 'staggered';
    target.stateTimer = COMBAT_PHYSICS.POSTURE_BREAK_STUN;
    target.vx = 0;
    target.vy = 0;
    target.hitFlash = 0.16;

    state.audio?.playGuardBreak?.();
    state.vfx?.spawnShockwave?.(target.x, target.y, target.isBoss ? 148 : 96, '#dfa534', 5.2);
    state.vfx?.spawnFloatingText?.(target.x, target.y - (target.radius || 24) - 24, '破势!', '#d9532f', 1.32);
    addScreenShake(state, target.isBoss ? 11 : 7.5);
    addHitstop(state, 0.055);

    // Quake Counter perk (thunder)
    const quakeLv = getPerkLevel(state, 'quake_counter');
    if (quakeLv > 0) {
      const qRadius = [0, 210, 270, 330][quakeLv];
      const dmgRatio = [0, 1.10, 1.55, 2.10][quakeLv];
      const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
      const qDmg = Math.round(dmgStats.baseDamage * dmgRatio);

      state.vfx?.spawnShockwave?.(target.x, target.y, qRadius, '#e8a934', 6.4);
      state.audio?.playThunderStrike?.();
      addScreenShake(state, 9.5);

      const others = getAllTargets(state);
      for (let i = 0; i < others.length; i++) {
        const o = others[i];
        if (o === target || o.dead) continue;
        if (dist(target.x, target.y, o.x, o.y) <= qRadius + (o.radius || 22)) {
          damageEnemy(state, o, qDmg, {
            isProc: true,
            ignoreArmor: true,
            hitstop: 0,
            knockback: 260,
            angle: angleTo(target.x, target.y, o.x, o.y),
            postureFlat: quakeLv >= 2 ? 35 : 0
          });
          if (quakeLv >= 3 && !o.dead && !o.isDummy) {
            o.stunnedTimer = Math.max(o.stunnedTimer || 0, 0.9);
          }
        }
      }
    }
    return true;
  }
  return false;
}

export function triggerWallSlam(state, enemy, impactSpeed, normalAngle) {
  if (!enemy || enemy.dead || enemy.isDummy) return;
  if ((enemy.wallSlamCd || 0) > 0) return;

  const wallLv = getPerkLevel(state, 'wall_slam');
  const heavyRes3 = getResonanceTier(state, 'heavy') >= 3;
  if (impactSpeed < 165 && wallLv === 0 && !heavyRes3) return;

  enemy.wallSlamCd = 0.42;
  const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
  const baseRatio = wallLv > 0 ? [0, 0.65, 1.05, 1.50][wallLv] : 0.25;
  const dmg = Math.round(dmgStats.baseDamage * baseRatio * (heavyRes3 ? 2.0 : 1.0));
  const stun = wallLv >= 3 ? 1.1 : (wallLv >= 2 ? 0.7 : (heavyRes3 ? 0.45 : 0.22));

  enemy.stunnedTimer = Math.max(enemy.stunnedTimer || 0, stun);
  enemy.sx = 0.72;
  enemy.sy = 1.28;
  state.vfx?.spawnShockwave?.(enemy.x, enemy.y, 58, '#b07b2c', 4.0);
  state.vfx?.spawnHitSparks?.(enemy.x, enemy.y, normalAngle, 10, '#e5b95b', true);
  state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - 32, `撞壁 ${dmg}`, '#b07b2c', 1.12);
  addScreenShake(state, 5.5, normalAngle);

  damageEnemy(state, enemy, dmg, {
    isProc: true,
    ignoreArmor: true,
    hitstop: 0.035,
    postureFlat: wallLv > 0 ? 28 : 12
  });
}

export function explodeSakeJar(state, prop) {
  if (!prop || prop.broken || prop.destroyed) return;
  prop.broken = true;
  prop.destroyed = true;
  prop.hp = 0;

  const wallLv = getPerkLevel(state, 'wall_slam');
  const radius = 158;
  const dmg = Math.round(92 * (wallLv >= 3 ? 1.35 : 1.0));

  state.audio?.playThunderStrike?.();
  state.vfx?.spawnShockwave?.(prop.x, prop.y, radius, '#dc4a4a', 7.2);
  state.vfx?.spawnShockwave?.(prop.x, prop.y, radius * 0.65, '#ffdf6b', 4.2);
  state.vfx?.spawnHitSparks?.(prop.x, prop.y, 0, 22, '#ff8b3d', true);
  state.vfx?.spawnGroundMark?.(prop.x, prop.y, rand(0, Math.PI), 118, 0.34);
  state.vfx?.spawnFloatingText?.(prop.x, prop.y - 28, '爆裂!', '#dc4a4a', 1.3);
  addScreenShake(state, 10.5);

  const targets = getAllTargets(state);
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (dist(prop.x, prop.y, t.x, t.y) <= radius + (t.radius || 22)) {
      const a = angleTo(prop.x, prop.y, t.x, t.y);
      damageEnemy(state, t, dmg, {
        isHeavy: true,
        isProc: true,
        ignoreArmor: true,
        angle: a,
        knockback: 360,
        postureFlat: 45,
        hitstop: 0.04
      });
    }
  }

  // Chain react nearby sake jars
  const props = state.props || [];
  for (let i = 0; i < props.length; i++) {
    const other = props[i];
    if (other && other !== prop && !other.broken && !other.destroyed && other.type === 'sake_jar') {
      if (dist(prop.x, prop.y, other.x, other.y) <= radius * 0.92) {
        explodeSakeJar(state, other);
      }
    }
  }
}

export function explodeBomber(state, enemy) {
  if (!enemy || enemy.bomberExploded) return;
  enemy.bomberExploded = true;
  const radius = 128;
  const dmg = Math.round((enemy.damage || 18) * 1.45);

  state.audio?.playThunderStrike?.();
  state.vfx?.spawnShockwave?.(enemy.x, enemy.y, radius, '#e05836', 6.4);
  state.vfx?.spawnHitSparks?.(enemy.x, enemy.y, 0, 18, '#ffb74d', true);
  state.vfx?.spawnGroundMark?.(enemy.x, enemy.y, rand(0, Math.PI), 96, 0.30);
  addScreenShake(state, 8.5);

  const player = state.player;
  if (player && dist(enemy.x, enemy.y, player.x, player.y) <= radius + 16) {
    damagePlayer(state, enemy.damage || 18, enemy.x, enemy.y);
  }

  // Damages nearby enemies too!
  const targets = getAllTargets(state);
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (t === enemy || t.dead) continue;
    if (dist(enemy.x, enemy.y, t.x, t.y) <= radius + (t.radius || 22)) {
      damageEnemy(state, t, dmg, {
        isProc: true,
        ignoreArmor: true,
        angle: angleTo(enemy.x, enemy.y, t.x, t.y),
        knockback: 290,
        postureFlat: 32,
        hitstop: 0
      });
    }
  }
}

export function damageProp(state, prop, rawDmg, opts = {}) {
  if (!prop || prop.broken || prop.destroyed) return false;
  prop.hitFlash = 0.14;
  if (prop.type === 'dummy') {
    state.vfx?.spawnHitSparks?.(prop.x, prop.y, opts.angle || 0, 6, '#e5cfa0', Boolean(opts.isHeavy));
    state.vfx?.spawnFloatingText?.(prop.x, prop.y - 34, `${Math.round(rawDmg)}`, '#475569', 0.96);
    return true;
  }
  prop.hp = (prop.hp ?? 20) - rawDmg;
  state.vfx?.spawnHitSparks?.(prop.x, prop.y, opts.angle || 0, 7, '#d8c5a8', false);
  if (prop.hp <= 0) {
    if (prop.type === 'sake_jar') {
      explodeSakeJar(state, prop);
    } else {
      prop.broken = true;
      prop.destroyed = true;
      state.vfx?.spawnHitSparks?.(prop.x, prop.y, opts.angle || 0, 12, '#b4b2a5', true);
      state.vfx?.spawnGroundMark?.(prop.x, prop.y, rand(0, Math.PI), 62, 0.22);
    }
  }
  return true;
}

export function triggerParrySuccess(state, attacker) {
  const player = state.player;
  if (!player || !attacker) return;

  // Reset attacker swing & parry flags
  attacker.parryable = false;
  attacker.parryWindowActive = false;
  attacker.parryRingProgress = 0;

  const hitX = (player.x + attacker.x) * 0.5;
  const hitY = (player.y + attacker.y) * 0.5;
  const angle = angleTo(player.x, player.y, attacker.x, attacker.y);

  // Audio, hitstop & golden cross-flare spectacle
  state.audio?.playParryClang?.();
  addHitstop(state, COMBAT_PHYSICS.HITSTOP_PARRY);
  addScreenShake(state, 10.5, angle);
  state.vfx?.spawnParryBurst?.(hitX, hitY);
  state.vfx?.spawnFloatingText?.(hitX, hitY - 40, '招架!', '#c98a18', 1.38);

  // Small recoil impulse on player for crisp steel clash
  player.lungeVx = -Math.cos(angle) * 110;
  player.lungeVy = -Math.sin(angle) * 110;
  player.sx = 1.24;
  player.sy = 0.84;
  player.invulnTimer = Math.max(player.invulnTimer || 0, 0.28);

  // Record parry stats & Sword Intent
  bumpCombo(state, 2);
  if (state.run && state.run.stats) {
    state.run.stats.parries = (state.run.stats.parries || 0) + 1;
  }
  state.parryCount = (state.parryCount || 0) + 1;
  state.onParry?.(attacker);

  const weapon = getWeaponForPlayer(player);
  if (weapon.stats.chargeIai) {
    player.swordIntent = Math.min(player.maxSwordIntent || 5, (player.swordIntent || 0) + 1);
  }

  // Refund partial Iai charge / cooldown
  if (player.iaiCharges < player.iaiMaxCharges) {
    player.iaiCooldownTimer = Math.max(0, (player.iaiCooldownTimer || 0) - player.iaiMaxCooldown * 0.45);
    if (player.iaiCooldownTimer <= 0) {
      player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
      if (player.iaiCharges < player.iaiMaxCharges) {
        player.iaiCooldownTimer = player.iaiMaxCooldown;
      }
    }
  }

  // Mirror Shard relic: heal 6 HP + reduce Iai cooldown by 1.2s
  if (hasRelic(state, 'mirror_shard')) {
    healPlayer(state, 6, false);
    player.iaiCooldownTimer = Math.max(0, (player.iaiCooldownTimer || 0) - 1.2);
    if (player.iaiCharges < player.iaiMaxCharges && player.iaiCooldownTimer <= 0) {
      player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
      if (player.iaiCharges < player.iaiMaxCharges) player.iaiCooldownTimer = player.iaiMaxCooldown;
    }
  }

  // Mind's Eye perk buff
  const mindsEyeLv = getPerkLevel(state, 'minds_eye');
  if (mindsEyeLv > 0) {
    player.mindsEyeTimer = Math.max(player.mindsEyeTimer || 0, [0, 2.0, 2.8, 3.5][mindsEyeLv]);
    if (mindsEyeLv >= 3) {
      player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
      if (player.iaiCharges >= player.iaiMaxCharges) player.iaiCooldownTimer = 0;
    }
  }

  // Boss multi-hit parry chain support (e.g., Kyogetsu 3-beat flurry / Fujiwara 2-beat)
  let postureDmg = attacker.isBoss ? Math.round(attacker.maxPosture * 0.48) : (attacker.maxPosture || 60);
  if (getResonanceTier(state, 'thunder') >= 2) postureDmg *= 1.25;
  if (hasRelic(state, 'iron_tsuba')) postureDmg *= 1.24;

  // Thunder Parry perk: daylight lightning strike on target
  const thunderLv = getPerkLevel(state, 'thunder_parry');
  if (thunderLv > 0) {
    const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
    const lDmg = Math.round(dmgStats.baseDamage * [0, 0.90, 1.35, 1.85][thunderLv]);
    state.audio?.playThunderStrike?.();
    state.vfx?.spawnLightning?.(attacker.x + rand(-25, 25), attacker.y - 290, attacker.x, attacker.y, '#2f9ed6');
    damageEnemy(state, attacker, lDmg, {
      ignoreArmor: true,
      isProc: true,
      hitstop: 0,
      knockback: 220,
      angle,
      postureFlat: thunderLv >= 3 ? Math.round((attacker.maxPosture || 60) * 0.45) : 0
    });
    if (thunderLv >= 2) {
      triggerThunderChain(state, attacker, lDmg, thunderLv >= 3 ? 4 : 2, thunderLv >= 3 ? 26 : 0);
    }
  }

  // Thunder Resonance 3: extra chain lightning bolt
  if (getResonanceTier(state, 'thunder') >= 3) {
    const dmgStats = getPlayerDamageStats(state, { isHeavy: false });
    const extraDmg = Math.round(dmgStats.baseDamage * 0.95);
    state.vfx?.spawnLightning?.(attacker.x, attacker.y - 260, attacker.x, attacker.y, '#3b6ea8');
    triggerThunderChain(state, attacker, extraDmg, 2, 18);
  }

  // Push attacker slightly back unless in multi-beat parry chain
  if ((attacker.parryChainRemaining || 0) > 0 && attacker.isBoss) {
    attacker.parryChainRemaining -= 1;
    attacker.state = 'parry_chain_next';
    attacker.stateTimer = 0.24;
    attacker.parryRingProgress = 0;
  } else if (attacker.bossId === 'suiyu' && Array.isArray(state.bossClones) && state.bossClones.length > 0) {
    // Parrying Suiyu shatters all shadow parasols & breaks posture!
    for (let i = 0; i < state.bossClones.length; i++) {
      const cl = state.bossClones[i];
      if (!cl.dead) {
        cl.dead = true;
        state.vfx?.spawnSeveredKill?.(cl.x, cl.y, angle, 22, '#6ba88c', '#f4faf5');
      }
    }
    state.bossClones = [];
    postureDmg = attacker.maxPosture || 120;
    state.vfx?.spawnFloatingText?.(attacker.x, attacker.y - 68, '识破幻影!', '#2f7a56', 1.28);
  } else {
    attacker.vx = Math.cos(angle) * (attacker.isBoss ? 180 : 280);
    attacker.vy = Math.sin(angle) * (attacker.isBoss ? 180 : 280);
    attacker.stunnedTimer = Math.max(attacker.stunnedTimer || 0, attacker.isBoss ? 0.65 : 0.95);
    if (!attacker.isBoss) {
      attacker.state = 'recover';
      attacker.stateTimer = 0.75;
    }
  }

  applyPostureDamage(state, attacker, postureDmg, 'parry');
}

export function triggerPerfectDodge(state, attacker = null) {
  const player = state.player;
  if (!player) return;
  if ((player.perfectDodgeCd || 0) > 0) return;
  player.perfectDodgeCd = 0.55;

  const lotusLv = getPerkLevel(state, 'lotus_evade');
  const slowDur = lotusLv >= 3 ? 0.85 : 0.52;
  state.slowmoTimer = Math.max(state.slowmoTimer || 0, slowDur);
  state.audio?.playSheatheClick?.();
  state.vfx?.spawnShockwave?.(player.x, player.y, 88, '#3b6ea8', 3.4);
  state.vfx?.spawnFloatingText?.(player.x, player.y - 42, '识破!', '#3b6ea8', 1.24);
  bumpCombo(state, 1);

  // Mind's Eye perk buff
  const mindsEyeLv = getPerkLevel(state, 'minds_eye');
  if (mindsEyeLv > 0) {
    player.mindsEyeTimer = Math.max(player.mindsEyeTimer || 0, [0, 2.0, 2.8, 3.5][mindsEyeLv]);
    if (mindsEyeLv >= 3) {
      player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
      if (player.iaiCharges >= player.iaiMaxCharges) player.iaiCooldownTimer = 0;
    }
  }

  // Lotus Evade Lv.3: twin large lotus seals on perfect dodge
  if (lotusLv >= 3) {
    ensureCombatArrays(state);
    const dmgStats = getPlayerDamageStats(state, { isHeavy: false });
    const baseDmg = Math.round(dmgStats.baseDamage * 1.60);
    for (const off of [-34, 34]) {
      state.lotusSeals.push({
        x: player.x + Math.cos(player.aimAngle || 0) * off,
        y: player.y + Math.sin(player.aimAngle || 0) * off,
        radius: 92,
        timer: 0.45,
        maxTimer: 0.45,
        damage: baseDmg,
        marks: 2,
        isTwin: true
      });
    }
  }

  // Ink Clone Lv.2+: perfect dodge leaves an ink clone
  const inkCloneLv = getPerkLevel(state, 'ink_clone');
  if (inkCloneLv >= 2) {
    ensureCombatArrays(state);
    const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
    state.inkClones.push({
      x: player.x,
      y: player.y,
      angle: attacker ? angleTo(player.x, player.y, attacker.x, attacker.y) : (player.aimAngle || 0),
      dir: player.comboSide || 1,
      radius: (getWeaponForPlayer(player).stats.slashRadius || 118) * getInkRangeMult(state),
      heavy: true,
      timer: 0.35 * getInkDurationMult(state) * 0.78,
      maxTimer: 0.35,
      damage: Math.round(dmgStats.baseDamage * [0, 0.50, 0.72, 0.95][inkCloneLv] * getInkDamageMult(state)),
      copyWave: inkCloneLv >= 3,
      copyMark: inkCloneLv >= 3,
      color: 'rgba(46, 56, 72, 0.56)'
    });
  }
}

export function damageEnemy(state, enemy, rawDmg, opts = {}) {
  if (!enemy || enemy.dead) return { dealt: 0, killed: false, crit: false };
  const player = state.player;
  const dmgStats = getPlayerDamageStats(state, { isHeavy: Boolean(opts.isHeavy) });

  let dmg = rawDmg;
  let crit = Boolean(opts.forceCrit);

  if (!opts.isProc) {
    if (!crit && Math.random() < dmgStats.critChance) crit = true;
    if (crit) dmg *= dmgStats.critMult;
  }

  // Posture-broken enemies take massive crit vulnerability (1.65x; Heavy Res3 2.0x on heavy!)
  const heavyRes3 = getResonanceTier(state, 'heavy') >= 3;
  if ((enemy.postureBrokenTimer || 0) > 0) {
    dmg *= (opts.isHeavy && heavyRes3) ? 2.0 : 1.65;
    crit = true;
  }

  // Crimson Mark vulnerability (Lv.3)
  if ((enemy.vulnerableTimer || 0) > 0) {
    dmg *= 1.20;
  }

  // Execute Rift bonus against bosses
  const execLv = getPerkLevel(state, 'execute_rift');
  if (execLv > 0 && enemy.isBoss) {
    dmg *= execLv >= 2 ? 1.25 : 1.15;
  }

  // Rock Breaker Lv.3 bonus against armored / shielded / samurai
  const rockLv = getPerkLevel(state, 'rock_breaker');
  if (rockLv >= 3 && (enemy.eliteAffix === 'armored' || enemy.eliteAffix === 'iron' || enemy.type === 'samurai')) {
    dmg *= 1.28;
  }

  // Armored elite affix damage reduction (unless ignored)
  if (!opts.ignoreArmor && (enemy.eliteAffix === 'armored' || enemy.eliteAffix === 'iron') && !opts.isHeavy) {
    dmg *= 0.78;
  }

  // Frontal samurai shield reduction (computed in slash or passed via opts)
  if (opts.frontalBlock) {
    dmg *= rockLv >= 3 ? 0.75 : 0.55;
  }

  const dealt = Math.max(1, Math.round(dmg));
  const hitAngle = opts.angle ?? (player ? angleTo(player.x, player.y, enemy.x, enemy.y) : 0);

  // Wooden Dojo Dummy never dies permanently; wraps HP cleanly and shows feedback
  if (enemy.isDummy || enemy.type === 'dummy') {
    enemy.hitFlash = 0.14;
    enemy.splitOffset = opts.isHeavy ? COMBAT_PHYSICS.SPLIT_OFFSET_HEAVY : COMBAT_PHYSICS.SPLIT_OFFSET_LIGHT;
    enemy.splitAngle = hitAngle;
    enemy.sx = opts.isHeavy ? 1.26 : 1.16;
    enemy.sy = opts.isHeavy ? 0.78 : 0.86;
    enemy.hp = Math.max(1, enemy.hp - dealt);
    if (enemy.hp <= 1) enemy.hp = enemy.maxHp;

    state.vfx?.spawnCutLine?.(enemy.x, enemy.y, hitAngle, opts.isHeavy ? 185 : 138, crit ? '#ffd666' : '#ffffff', opts.isHeavy ? 5.2 : 3.8);
    state.vfx?.spawnHitSparks?.(enemy.x, enemy.y, hitAngle, opts.isHeavy ? 12 : 8, crit ? '#ffcf56' : '#f4e0bc', Boolean(opts.isHeavy));
    state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - 38, crit ? `会心 ${dealt}` : `${dealt}`, crit ? '#c98a18' : '#334155', crit ? 1.22 : 1.0);
    if (opts.hitstop > 0) addHitstop(state, opts.hitstop);
    if (!opts.isProc) {
      state.audio?.playMeatCleave?.(Boolean(opts.isHeavy), opts.multiHitIndex || 0);
      bumpCombo(state, 1);
      addScreenShake(state, opts.isHeavy ? 7.5 : 4.2, hitAngle);
    }
    return { dealt, killed: false, crit };
  }

  enemy.hp -= dealt;
  enemy.hitFlash = 0.13;
  enemy.sx = opts.isHeavy ? 1.24 : 1.15;
  enemy.sy = opts.isHeavy ? 0.80 : 0.88;

  // Through-slash & clip() split fracture feedback
  if (!opts.isProc || opts.isDelayedCut || opts.isCrimsonBurst) {
    enemy.splitOffset = opts.isHeavy ? COMBAT_PHYSICS.SPLIT_OFFSET_HEAVY : COMBAT_PHYSICS.SPLIT_OFFSET_LIGHT;
    enemy.splitAngle = hitAngle;
    state.vfx?.spawnCutLine?.(
      enemy.x,
      enemy.y,
      hitAngle,
      opts.isHeavy ? 190 : 142,
      opts.isIai ? '#ff8aa8' : (crit ? '#ffe07d' : '#ffffff'),
      opts.isHeavy ? 5.0 : 3.8
    );
    if (opts.isSlash || opts.isIai || opts.isDelayedCut) {
      state.vfx?.spawnGroundMark?.(enemy.x, enemy.y, hitAngle, opts.isHeavy ? 112 : 84, opts.isHeavy ? 0.34 : 0.24);
    }
  }

  state.vfx?.spawnHitSparks?.(
    enemy.x,
    enemy.y,
    hitAngle,
    opts.isHeavy ? 12 : 8,
    crit ? '#ffcf56' : (opts.isIai ? '#f48fb1' : '#f6c366'),
    Boolean(opts.isHeavy)
  );

  // Floating combat numbers
  const numColor = opts.isIai
    ? '#c93a5a'
    : (crit ? '#c98a18' : (opts.frontalBlock ? '#64748b' : '#1e293b'));
  const numLabel = opts.frontalBlock
    ? `格挡 ${dealt}`
    : (crit && !opts.isProc ? `会心 ${dealt}` : `${dealt}`);
  state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - (enemy.radius || 22) - 18, numLabel, numColor, crit ? 1.24 : 1.0);

  // Knockback impulse (with Wall Slam scaling)
  if ((opts.knockback || 0) > 0 && !enemy.isBoss) {
    const wallLv = getPerkLevel(state, 'wall_slam');
    const windLv = getPerkLevel(state, 'wind_pressure');
    let kb = opts.knockback;
    if (opts.isHeavy && wallLv > 0) kb *= wallLv >= 2 ? 1.55 : 1.35;
    if (opts.isHeavy && windLv >= 3) kb *= 2.0;
    enemy.vx = (enemy.vx || 0) + Math.cos(hitAngle) * kb;
    enemy.vy = (enemy.vy || 0) + Math.sin(hitAngle) * kb;
  }

  // Hitstop contrast (0ms on whiff; callers only call damageEnemy on actual hit!)
  if (opts.hitstop && opts.hitstop > 0) {
    addHitstop(state, opts.hitstop);
  }
  if (!opts.isProc) {
    state.audio?.playMeatCleave?.(Boolean(opts.isHeavy), opts.multiHitIndex || 0);
    bumpCombo(state, 1);
    addScreenShake(state, opts.isHeavy ? 7.2 : 4.2, hitAngle);
    const weapon = getWeaponForPlayer(player);
    if (weapon.stats.chargeIai && player) {
      player.swordIntent = Math.min(player.maxSwordIntent || 5, (player.swordIntent || 0) + (opts.isHeavy ? 1 : 0.5));
      if (player.swordIntent >= 1) player.swordIntent = Math.min(player.maxSwordIntent || 5, player.swordIntent);
    }
  }

  // Posture damage
  const pDmg = (opts.postureFlat || 0) + (opts.isProc ? 0 : (opts.isHeavy ? 26 : 12) * dmgStats.postureMult * (opts.postureMult || 1));
  if (pDmg > 0 && enemy.hp > 0) {
    applyPostureDamage(state, enemy, pDmg, opts.isIai ? 'iai' : 'slash');
  }

  // Dew Blade Lv.1+: crit has a small chance to heal 1 HP
  const dewLv = getPerkLevel(state, 'dew_blade');
  if (dewLv > 0 && crit && !opts.isProc && Math.random() < 0.25) {
    healPlayer(state, 1, dewLv >= 3);
  }

  // Crimson Mark application (on direct slashes/Iai/requested)
  const markLv = getPerkLevel(state, 'crimson_mark');
  if (markLv > 0 && !opts.isCrimsonBurst && (!opts.isProc || opts.applyMark)) {
    const threshold = markLv >= 3 ? 2 : 3;
    enemy.crimsonMarks = (enemy.crimsonMarks || 0) + 1;
    enemy.wasRecentlyMarked = true;
    if (enemy.crimsonMarks >= threshold && enemy.hp > 0) {
      enemy.crimsonMarks = 0;
      triggerCrimsonMarkDetonation(state, enemy, markLv);
    }
  }

  // Execute Rift instant kill check (non-bosses)
  if (execLv > 0 && !enemy.isBoss && enemy.hp > 0 && (!opts.isProc || opts.isDelayedCut)) {
    const baseThresh = [0, 0.16, 0.22, 0.28][execLv];
    const effThresh = enemy.eliteAffix ? (execLv >= 2 ? baseThresh * 0.5 : 0) : baseThresh;
    if (effThresh > 0 && enemy.hp / enemy.maxHp <= effThresh) {
      enemy.hp = 0;
      state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - 44, '处决!', '#dc2626', 1.32);
      if (execLv >= 3) {
        const others = getAllTargets(state);
        for (let i = 0; i < others.length; i++) {
          const o = others[i];
          if (o === enemy || o.dead) continue;
          if (dist(enemy.x, enemy.y, o.x, o.y) <= 135) {
            damageEnemy(state, o, Math.round(dmgStats.baseDamage * 0.9), {
              isProc: true,
              ignoreArmor: true,
              hitstop: 0
            });
          }
        }
      }
    }
  }

  // Check lethal strike
  let killed = false;
  if (enemy.hp <= 0) {
    killed = true;
    enemy.hp = 0;
    enemy.dead = true;
    enemy.parryable = false;

    const palColor = enemy.isBoss ? '#c93a5a' : '#475569';
    const accColor = enemy.eliteAffix ? '#e5b95b' : '#dc4a4a';
    state.vfx?.spawnSeveredKill?.(enemy.x, enemy.y, hitAngle, enemy.radius || 24, palColor, accColor);
    addScreenShake(state, enemy.isBoss ? 15 : 6.8, hitAngle);

    if (enemy.type === 'bomber' && !enemy.bomberExploded) {
      explodeBomber(state, enemy);
    }

    // Dew Blade heal on kill
    if (dewLv > 0) {
      const amt = [0, 3, 5, 7][dewLv];
      healPlayer(state, amt, dewLv >= 3);
    }

    // Crimson Resonance 3: killing a marked enemy bursts crimson blossom + heals player
    if (getResonanceTier(state, 'crimson') >= 3 && ((enemy.crimsonMarks || 0) > 0 || enemy.wasRecentlyMarked)) {
      state.vfx?.spawnShockwave?.(enemy.x, enemy.y, 128, '#c94c7a', 5.2);
      healPlayer(state, 5, false);
      const others = getAllTargets(state);
      for (let i = 0; i < others.length; i++) {
        const o = others[i];
        if (o === enemy || o.dead) continue;
        if (dist(enemy.x, enemy.y, o.x, o.y) <= 128) {
          damageEnemy(state, o, Math.round(dmgStats.baseDamage * 0.85), {
            isProc: true,
            ignoreArmor: true,
            hitstop: 0
          });
        }
      }
    }

    if (state.run && state.run.stats) {
      state.run.stats.kills = (state.run.stats.kills || 0) + 1;
    }
    state.kills = (state.kills || 0) + 1;
    state.onKill?.(enemy);
  }

  return { dealt, killed, crit };
}

export function damagePlayer(state, rawDmg, sourceX, sourceY, opts = {}) {
  const player = state && state.player;
  if (!player || player.dead || rawDmg <= 0) return { dealt: 0, blocked: true };

  // Iai dash & evade i-frames
  if ((player.iaiDashTimer || 0) > 0 || (player.invulnTimer || 0) > 0) {
    if ((player.dashTimer || 0) > 0 && !opts.ignoreDodge) {
      triggerPerfectDodge(state, null);
    }
    return { dealt: 0, blocked: true, dodged: true };
  }

  // Wind Barrier blocks 1 projectile hit if active
  if (opts.isProjectile && (state.windBarrierCharges || 0) > 0) {
    const wbLv = getPerkLevel(state, 'wind_barrier');
    state.windBarrierCharges -= 1;
    state.vfx?.spawnShockwave?.(player.x, player.y, 82, '#2e8b7d', 4.0);
    state.vfx?.spawnFloatingText?.(player.x, player.y - 38, '风障!', '#2e8b7d', 1.15);
    if (wbLv >= 2) {
      player.shield = (player.shield || 0) + 12;
    }
    return { dealt: 0, blocked: true, windBarrier: true };
  }

  let dmg = rawDmg;

  // Unyielding Stance damage reduction while slashing
  const unyieldingLv = getPerkLevel(state, 'unyielding_stance');
  const isSlashing = (player.activeSlashTimer || 0) > 0;
  if (unyieldingLv > 0 && (isSlashing || player.unyieldingActive)) {
    dmg *= 1 - [0, 0.22, 0.32, 0.42][unyieldingLv];
  }

  dmg = Math.max(1, Math.round(dmg));
  const prevShield = player.shield || 0;

  // Absorb with White Jade Shield
  if (prevShield > 0) {
    const absorbed = Math.min(prevShield, dmg);
    player.shield = prevShield - absorbed;
    dmg -= absorbed;
    state.vfx?.spawnFloatingText?.(player.x, player.y - 42, `护盾 -${absorbed}`, '#3b82b8', 0.96);

    // Unyielding Stance Lv.3: breaking shield blasts back nearby enemies
    if (unyieldingLv >= 3 && prevShield > 0 && player.shield <= 0) {
      state.vfx?.spawnShockwave?.(player.x, player.y, 165, '#8bc8e8', 6.0);
      const targets = getAllTargets(state);
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (dist(player.x, player.y, t.x, t.y) <= 165 + (t.radius || 22)) {
          const a = angleTo(player.x, player.y, t.x, t.y);
          if (!t.isBoss) {
            t.vx = (t.vx || 0) + Math.cos(a) * 340;
            t.vy = (t.vy || 0) + Math.sin(a) * 340;
          }
          t.stunnedTimer = Math.max(t.stunnedTimer || 0, 0.5);
        }
      }
    }
  }

  if (dmg > 0) {
    player.hp = Math.max(0, player.hp - dmg);
    player.hitFlash = 0.24;
    player.invulnTimer = Math.max(player.invulnTimer || 0, 0.52);
    state.audio?.playPlayerHit?.();
    state.vfx?.spawnHitSparks?.(player.x, player.y, angleTo(sourceX || player.x, sourceY || player.y, player.x, player.y), 10, '#dc4a4a', true);
    state.vfx?.spawnFloatingText?.(player.x, player.y - 36, `-${dmg}`, '#dc2626', 1.24);
    addScreenShake(state, 9.0, angleTo(sourceX || player.x, sourceY || player.y, player.x, player.y));

    // Knockback reduced by Unyielding super-armor & Heavy Resonance 2
    if (!opts.noKnockback && !(unyieldingLv > 0 && isSlashing)) {
      const heavyRes2 = getResonanceTier(state, 'heavy') >= 2 ? 0.5 : 1.0;
      const pushA = angleTo(sourceX ?? player.x - 1, sourceY ?? player.y, player.x, player.y);
      player.lungeVx = Math.cos(pushA) * 210 * heavyRes2;
      player.lungeVy = Math.sin(pushA) * 210 * heavyRes2;
    }

    // Drop combo slightly on real HP hit
    if (state.combo > 0) {
      state.combo = Math.max(0, Math.floor(state.combo * 0.5));
      state.comboRank = computeComboRank(state.combo);
    }
  }

  // Check lethal damage: Fox Mask relic -> Paper Doll meta revive -> defeat
  if (player.hp <= 0) {
    const actIdx = state.actIndex ?? (state.run ? state.run.actIndex : 0) ?? 0;
    if (hasRelic(state, 'fox_mask') && state.foxMaskUsedAct !== actIdx) {
      state.foxMaskUsedAct = actIdx;
      player.hp = Math.max(1, Math.round(player.maxHp * 0.30));
      player.invulnTimer = 1.6;
      state.audio?.playShrineChime?.();
      state.vfx?.spawnShockwave?.(player.x, player.y, 210, '#e8a934', 6.8);
      state.vfx?.spawnFloatingText?.(player.x, player.y - 48, '白狐护命!', '#c98a18', 1.4);
      const targets = getAllTargets(state);
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const a = angleTo(player.x, player.y, t.x, t.y);
        if (!t.isBoss) {
          t.vx = (t.vx || 0) + Math.cos(a) * 380;
          t.vy = (t.vy || 0) + Math.sin(a) * 380;
        }
        t.stunnedTimer = Math.max(t.stunnedTimer || 0, 1.0);
      }
      return { dealt: dmg, blocked: false, revived: 'fox_mask' };
    }

    if ((player.revivesLeft || 0) > 0) {
      player.revivesLeft -= 1;
      player.hp = Math.max(1, Math.round(player.maxHp * 0.45));
      player.invulnTimer = 1.8;
      state.audio?.playGuardBreak?.();
      state.vfx?.spawnShockwave?.(player.x, player.y, 240, '#f48fb1', 7.2);
      state.vfx?.spawnFloatingText?.(player.x, player.y - 48, '替身纸人!', '#c94c7a', 1.4);
      const targets = getAllTargets(state);
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const a = angleTo(player.x, player.y, t.x, t.y);
        if (!t.isBoss) {
          t.vx = (t.vx || 0) + Math.cos(a) * 420;
          t.vy = (t.vy || 0) + Math.sin(a) * 420;
        }
        t.stunnedTimer = Math.max(t.stunnedTimer || 0, 1.2);
      }
      return { dealt: dmg, blocked: false, revived: 'paper_doll' };
    }

    player.dead = true;
    state.onPlayerDeath?.();
  }

  return { dealt: dmg, blocked: dmg === 0 };
}

function executeSlashAreaHit(state, ox, oy, aimAngle, radius, halfSpan, rawDmg, opts = {}) {
  const targets = getAllTargets(state);
  const player = state.player;
  const hitTargets = [];
  let multiHitIndex = 0;
  const isHeavy = Boolean(opts.isHeavy);
  const slashDiagAngle = aimAngle + (opts.dir || 1) * 0.48;

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t || t.dead || (opts.skipSet && opts.skipSet.has(t))) continue;
    if (!sectorHitTest(ox, oy, aimAngle, halfSpan, radius, t.x, t.y, t.radius || 22)) continue;

    // Samurai frontal shield reduction for light slashes
    let frontalBlock = false;
    if (t.type === 'samurai' && !isHeavy && (t.postureBrokenTimer || 0) <= 0 && !opts.isProc) {
      const fAngle = (t.facing || 1) >= 0 ? 0 : Math.PI;
      const toAttacker = angleTo(t.x, t.y, ox, oy);
      if (Math.abs(angleDiff(fAngle, toAttacker)) < 1.05) {
        frontalBlock = true;
      }
    }

    const res = damageEnemy(state, t, rawDmg, {
      isHeavy,
      angle: slashDiagAngle,
      knockback: opts.knockback ?? (isHeavy ? 260 : 120),
      isSlash: !opts.isProc,
      isProc: Boolean(opts.isProc),
      applyMark: Boolean(opts.applyMark),
      frontalBlock,
      hitstop: opts.hitstop ?? 0,
      multiHitIndex
    });
    multiHitIndex += 1;
    hitTargets.push({ target: t, res });
  }

  // Props hit check
  if (!opts.skipProps && Array.isArray(state.props)) {
    for (let i = 0; i < state.props.length; i++) {
      const p = state.props[i];
      if (!p || p.broken || p.destroyed) continue;
      if (sectorHitTest(ox, oy, aimAngle, halfSpan, radius, p.x, p.y, p.radius || 24)) {
        damageProp(state, p, rawDmg, { isHeavy, angle: slashDiagAngle });
      }
    }
  }

  // Suppress unused variable warning cleanly
  void player;
  return hitTargets;
}

export function performPlayerSlash(state, isHeavyOverride = false) {
  ensureCombatArrays(state);
  const player = state && state.player;
  if (!player || player.dead) return { hitCount: 0, parried: false, deflected: 0 };

  const weapon = getWeaponForPlayer(player);
  const ws = weapon.stats;
  const pal = weapon.palette;

  const comboCount = ws.comboCount || 3;
  const heavyIdx = ws.heavyStepIndex ?? (comboCount - 1);
  if ((player.comboTimer || 0) <= 0) {
    player.comboStep = 0;
  }

  const step = player.comboStep % comboCount;
  const isHeavy = Boolean(isHeavyOverride || step === heavyIdx);
  const dir = player.comboSide >= 0 ? 1 : -1;
  const aimAngle = player.aimAngle ?? ((player.facing || 1) >= 0 ? 0 : Math.PI);

  player.comboStep = (step + 1) % comboCount;
  player.comboTimer = COMBAT_PHYSICS.COMBO_RESET_SEC;
  player.comboSide = -dir;
  player.facing = Math.cos(aimAngle) >= -0.05 ? 1 : -1;
  state.attackCounter = (state.attackCounter || 0) + 1;

  // Attack cooldown with wind_pressure, swallow_combo, minds_eye, wind res2
  const windPressLv = getPerkLevel(state, 'wind_pressure');
  const swallowLv = getPerkLevel(state, 'swallow_combo');
  const mindsEyeLv = getPerkLevel(state, 'minds_eye');
  let cd = ws.attackCooldown || 0.24;
  if (windPressLv > 0) cd *= 1 - [0, 0.08, 0.14, 0.20][windPressLv];
  if (swallowLv > 0 && (state.swallowStacks || 0) > 0) {
    const perStack = swallowLv >= 2 ? 0.06 : 0.05;
    cd /= 1 + state.swallowStacks * perStack;
  }
  if (mindsEyeLv >= 2 && (player.mindsEyeTimer || 0) > 0) cd /= 1.15;
  if (getResonanceTier(state, 'wind') >= 2) cd /= 1.10;
  player.attackCd = Math.max(0.095, cd);

  // Step-in lunge impulse (260-420 px/s range scaled by weapon lungeMult & Wind Res2)
  const windRes2 = getResonanceTier(state, 'wind') >= 2 ? 1.18 : 1.0;
  const baseLunge = isHeavy ? COMBAT_PHYSICS.LUNGE_SPEED_HEAVY : COMBAT_PHYSICS.LUNGE_SPEED_LIGHT;
  const lungeSpeed = clamp(baseLunge * (ws.lungeMult || 1.0) * windRes2, 240, 480);
  player.lungeVx = Math.cos(aimAngle) * lungeSpeed;
  player.lungeVy = Math.sin(aimAngle) * lungeSpeed;

  const slashDur = isHeavy ? COMBAT_PHYSICS.SLASH_DUR_HEAVY : COMBAT_PHYSICS.SLASH_DUR_LIGHT;
  player.activeSlashAngle = aimAngle;
  player.activeSlashTimer = slashDur;
  player.sx = isHeavy ? 1.24 : 1.14;
  player.sy = isHeavy ? 0.84 : 0.90;
  player.unyieldingActive = getPerkLevel(state, 'unyielding_stance') > 0;

  // Compute slash geometry
  const rockLv = getPerkLevel(state, 'rock_breaker');
  const musouLv = getPerkLevel(state, 'musou_momentum');
  let radius = (ws.slashRadius || 118) * (isHeavy ? 1.08 : 1.0);
  if (windPressLv > 0) radius *= 1 + [0, 0.14, 0.22, 0.30][windPressLv];
  if (isHeavy && rockLv >= 2) radius *= 1.10;
  if (musouLv >= 3 && (state.combo || 0) >= 20) radius *= 1.12;

  const halfSpan = (isHeavy ? COMBAT_PHYSICS.SLASH_HALF_SPAN_HEAVY : COMBAT_PHYSICS.SLASH_HALF_SPAN_LIGHT)
    + (isHeavy && rockLv >= 2 ? 0.14 : 0);

  // Instant 1-frame eccentric dual-circle crescent slash smear + physical petal wind burst
  state.audio?.playWhoosh?.(step);
  state.vfx?.spawnSlash?.({
    x: player.x,
    y: player.y,
    angle: aimAngle,
    dir,
    radius,
    heavy: isHeavy,
    halfSpan,
    fillStyle: isHeavy ? pal.slashFillHeavy : pal.slashFillLight,
    edgeStroke: isHeavy ? pal.slashEdgeHeavy : pal.slashEdgeLight,
    dur: slashDur
  });
  state.vfx?.applyWindImpulse?.(
    player.x,
    player.y,
    aimAngle,
    radius * (windPressLv >= 2 ? 1.75 : 1.4),
    (isHeavy ? 380 : 250) * (windPressLv >= 2 ? 1.35 : 1.0)
  );

  // A. Projectile cutting & deflection
  let deflected = 0;
  const mirrorLv = getPerkLevel(state, 'mirror_deflect');
  for (let i = 0; i < state.projectiles.length; i++) {
    const p = state.projectiles[i];
    if (!p || p.dead || p.fromPlayer) continue;
    const pr = p.radius || 12;
    if (sectorHitTest(player.x, player.y, aimAngle, halfSpan + 0.22, radius + 16, p.x, p.y, pr)) {
      const reflectable = p.kind === 'talisman' || p.kind === 'feather' || p.kind === 'mirror_shard' || p.kind === 'bomb' || p.kind === 'petal';
      deflected += 1;
      if (reflectable) {
        p.fromPlayer = true;
        p.reflected = true;
        p.life = Math.max(p.life || 1.5, 2.2);
        const speed = Math.max(360, Math.hypot(p.vx || 0, p.vy || 0) * 1.55);
        // Aim back at nearest enemy/boss if possible
        let targetAngle = aimAngle;
        const allT = getAllTargets(state);
        let nearest = null;
        let bestD = 99999;
        for (let j = 0; j < allT.length; j++) {
          const d = dist(p.x, p.y, allT[j].x, allT[j].y);
          if (d < bestD) {
            bestD = d;
            nearest = allT[j];
          }
        }
        if (nearest) targetAngle = angleTo(p.x, p.y, nearest.x, nearest.y);
        p.vx = Math.cos(targetAngle) * speed;
        p.vy = Math.sin(targetAngle) * speed;
        p.angle = targetAngle;

        const reflectMult = mirrorLv > 0 ? [1, 1.8, 2.4, 3.2][mirrorLv] : 1.5;
        p.damage = Math.max(20, Math.round((p.damage || 16) * reflectMult));
        p.homing = mirrorLv > 0;
        p.mirrorLv = mirrorLv;
        p.pierce = mirrorLv >= 3 ? 3 : 0;
        p.hitIds = new Set();
        p.blastRadius = mirrorLv >= 2 ? 78 : 0;

        state.audio?.playDeflectTalisman?.();
        state.vfx?.spawnHitSparks?.(p.x, p.y, targetAngle, 10, '#62c4f5', false);
        state.vfx?.spawnFloatingText?.(p.x, p.y - 22, mirrorLv > 0 ? '镜返!' : '斩返!', '#287eb8', 1.12);
        addHitstop(state, 0.042);

        if (hasRelic(state, 'mirror_shard')) {
          healPlayer(state, 6, false);
          player.iaiCooldownTimer = Math.max(0, (player.iaiCooldownTimer || 0) - 1.2);
        }
        if (getResonanceTier(state, 'thunder') >= 3 && nearest) {
          const dmgStats = getPlayerDamageStats(state, { isHeavy: false });
          state.vfx?.spawnLightning?.(nearest.x, nearest.y - 240, nearest.x, nearest.y, '#2f9ed6');
          damageEnemy(state, nearest, Math.round(dmgStats.baseDamage * 0.9), { isProc: true, ignoreArmor: true, hitstop: 0 });
        }
      } else {
        p.dead = true;
        state.audio?.playDeflectTalisman?.();
        state.vfx?.spawnCutLine?.(p.x, p.y, aimAngle + 0.6, 56, '#ffffff', 3.0);
        state.vfx?.spawnHitSparks?.(p.x, p.y, aimAngle, 6, '#e2e8f0', false);
        state.vfx?.spawnFloatingText?.(p.x, p.y - 18, '斩!', '#3b6ea8', 0.92);
      }
      bumpCombo(state, 1);
    }
  }

  // B. Sekiro-style Parry check FIRST (shrinking red telegraph ring!)
  const parryBounds = getParryWindowBounds(state);
  const allTargets = getAllTargets(state);
  const parriedSet = new Set();
  for (let i = 0; i < allTargets.length; i++) {
    const t = allTargets[i];
    if (!t.parryable) continue;
    const p = t.parryRingProgress || 0;
    if (p < parryBounds.min || p > parryBounds.max) continue;
    const reach = radius + (t.radius || 24) + 38;
    const inRange = dist(player.x, player.y, t.x, t.y) <= reach;
    const inArc = sectorHitTest(player.x, player.y, aimAngle, Math.min(Math.PI, halfSpan + 0.6), reach, t.x, t.y, t.radius || 24);
    if (inRange && inArc) {
      triggerParrySuccess(state, t);
      parriedSet.add(t);
    }
  }

  // C. Enemy & Boss hits (WHIFF = strictly 0 hitstop!)
  const dmgStats = getPlayerDamageStats(state, { isHeavy });
  const rawDmg = isHeavy ? dmgStats.baseDamage * 1.38 : dmgStats.baseDamage;
  const hitstopAmt = isHeavy ? COMBAT_PHYSICS.HITSTOP_HEAVY : COMBAT_PHYSICS.HITSTOP_LIGHT;
  const lightKb = windPressLv > 0 ? 115 : 68;
  const hits = executeSlashAreaHit(state, player.x, player.y, aimAngle, radius, halfSpan, rawDmg, {
    isHeavy,
    dir,
    skipSet: parriedSet,
    hitstop: hitstopAmt,
    knockback: isHeavy ? 270 : lightKb,
    postureMult: 1.0
  });

  // Consume Still Water hit charge only when connecting
  if (dmgStats.stillWaterReady && (hits.length > 0 || parriedSet.size > 0)) {
    player.stillWaterHits = Math.max(0, (player.stillWaterHits || 0) - 1);
    if (player.stillWaterHits <= 0) player.stillWaterTimer = 0;
  }

  // Swallow Combo stack build + Lv.3 auto half-moon follow-up slash
  if (swallowLv > 0 && hits.length > 0) {
    const maxStacks = swallowLv >= 2 ? 7 : 5;
    state.swallowStacks = Math.min(maxStacks, (state.swallowStacks || 0) + 1);
    state.swallowTimer = swallowLv >= 2 ? 4.2 : 2.8;
    if (swallowLv >= 3 && state.swallowStacks >= maxStacks) {
      state.vfx?.spawnSlash?.({
        x: player.x,
        y: player.y,
        angle: aimAngle + Math.PI * 0.12,
        dir: -dir,
        radius: radius * 0.88,
        heavy: false,
        halfSpan: 1.12,
        fillStyle: 'rgba(130, 224, 200, 0.55)',
        edgeStroke: '#ffffff',
        dur: 0.12
      });
      executeSlashAreaHit(state, player.x, player.y, aimAngle, radius * 0.88, 1.12, dmgStats.baseDamage * 0.42, {
        isHeavy: false,
        dir: -dir,
        isProc: true,
        skipProps: true,
        hitstop: 0,
        knockback: 45
      });
    }
  }

  // D. Heavy Slash perk hooks: Zanshin Wave, Ink Clone
  const zanshinLv = getPerkLevel(state, 'zanshin_wave');
  if (isHeavy && zanshinLv > 0) {
    state.audio?.playSwordWave?.();
    if (zanshinLv === 1) {
      spawnSwordWave(state, player.x + Math.cos(aimAngle) * 32, player.y + Math.sin(aimAngle) * 32, aimAngle, dmgStats.baseDamage * 0.55, {
        color: pal.slashEdgeHeavy || '#2e8b7d'
      });
    } else if (zanshinLv === 2) {
      spawnSwordWave(state, player.x + Math.cos(aimAngle) * 34, player.y + Math.sin(aimAngle) * 34, aimAngle, dmgStats.baseDamage * 0.78, {
        speed: 620 * 1.18,
        radius: 36,
        color: pal.slashEdgeHeavy || '#2e8b7d'
      });
    } else {
      const angles = [aimAngle, aimAngle - 0.30, aimAngle + 0.30];
      for (let k = 0; k < angles.length; k++) {
        spawnSwordWave(
          state,
          player.x + Math.cos(angles[k]) * 34,
          player.y + Math.sin(angles[k]) * 34,
          angles[k],
          dmgStats.baseDamage * (k === 0 ? 0.95 : 0.55),
          {
            speed: 620 * 1.18,
            radius: k === 0 ? 36 : 26,
            cutTalismans: true,
            color: pal.slashEdgeHeavy || '#2e8b7d'
          }
        );
      }
    }
  }

  // Wind Resonance 3: every 3rd attack spawns a piercing wind arc
  if (getResonanceTier(state, 'wind') >= 3 && (state.attackCounter % 3 === 0)) {
    state.audio?.playSwordWave?.();
    spawnSwordWave(state, player.x + Math.cos(aimAngle) * 30, player.y + Math.sin(aimAngle) * 30, aimAngle, dmgStats.baseDamage * 0.65, {
      speed: 740,
      radius: 32,
      pierce: 8,
      cutTalismans: true,
      color: '#2e8b7d'
    });
  }

  // Ink Clone perk on heavy step
  const inkCloneLv = getPerkLevel(state, 'ink_clone');
  if (isHeavy && inkCloneLv > 0) {
    state.inkClones.push({
      x: player.x,
      y: player.y,
      angle: aimAngle,
      dir,
      radius: radius * getInkRangeMult(state),
      heavy: true,
      timer: 0.35 * getInkDurationMult(state) * 0.78,
      maxTimer: 0.35,
      damage: Math.round(dmgStats.baseDamage * [0, 0.50, 0.72, 0.95][inkCloneLv] * getInkDamageMult(state)),
      copyWave: inkCloneLv >= 3,
      copyMark: inkCloneLv >= 3,
      color: 'rgba(46, 56, 72, 0.56)'
    });
  }

  return {
    hitCount: hits.length,
    parried: parriedSet.size > 0,
    deflected,
    isHeavy
  };
}

export function performPlayerIai(state) {
  ensureCombatArrays(state);
  const player = state && state.player;
  if (!player || player.dead) return { ok: false };
  if ((player.iaiCharges || 0) <= 0 || (player.iaiDashTimer || 0) > 0) return { ok: false };

  const weapon = getWeaponForPlayer(player);
  const ws = weapon.stats;
  const pal = weapon.palette;
  const aimAngle = player.aimAngle ?? ((player.facing || 1) >= 0 ? 0 : Math.PI);

  // Consume charge & start cooldown
  player.iaiCharges -= 1;
  if ((player.iaiCooldownTimer || 0) <= 0) {
    player.iaiCooldownTimer = player.iaiMaxCooldown || ws.iaiCooldown;
  }

  const distMult = hasRelic(state, 'white_feather') ? 1.15 : 1.0;
  const dashDist = (ws.iaiDistance || 292) * distMult;
  const startX = player.x;
  const startY = player.y;
  const endX = clamp(startX + Math.cos(aimAngle) * dashDist, ARENA.MARGIN + 24, ARENA.W - ARENA.MARGIN - 24);
  const endY = clamp(startY + Math.sin(aimAngle) * dashDist, ARENA.MARGIN + 24, ARENA.H - ARENA.MARGIN - 24);

  // Record Murasame multi-dash window
  if ((ws.iaiMultiDash || 1) >= 2 && (player.iaiChainWindow || 0) <= 0) {
    player.iaiChainWindow = 0.72;
    player.iaiChainCount = 1;
  } else if ((player.iaiChainWindow || 0) > 0) {
    player.iaiChainCount = (player.iaiChainCount || 0) + 1;
    if (player.iaiChainCount >= (ws.iaiMultiDash || 1)) {
      player.iaiChainWindow = 0;
      player.iaiChainCount = 0;
    }
  }

  // Teleport with invulnerability & trail afterimages
  player.iaiStartX = startX;
  player.iaiStartY = startY;
  player.iaiEndX = endX;
  player.iaiEndY = endY;
  player.iaiDashTimer = 0.14;
  player.invulnTimer = Math.max(player.invulnTimer || 0, 0.34);
  player.sheatheTimer = 0.42;
  player.guardGlintTimer = 0.28;
  player.x = endX;
  player.y = endY;
  player.facing = Math.cos(aimAngle) >= -0.05 ? 1 : -1;
  player.lungeVx = Math.cos(aimAngle) * 180;
  player.lungeVy = Math.sin(aimAngle) * 180;
  player.sx = 1.38;
  player.sy = 0.72;

  // VFX & audio
  state.audio?.playIaiDash?.();
  state.audio?.playSheatheClick?.();
  state.vfx?.spawnIaiRibbon?.(startX, startY, endX, endY, pal.iaiColor || '#df4c6b');
  for (let i = 0; i < 4; i++) {
    const t = i / 4;
    state.vfx?.spawnAfterimage?.(
      startX + (endX - startX) * t,
      startY + (endY - startY) * t,
      player.facing,
      pal.iaiColor || '#3b6ea8',
      player.bobY || 0
    );
  }
  state.vfx?.applyWindImpulse?.(endX, endY, aimAngle, 185, 360);
  addScreenShake(state, 5.2, aimAngle);

  // Compute Iai base damage (consuming Mumei Sword Intent if present!)
  const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
  let intentMult = 1.0;
  if (ws.chargeIai && (player.swordIntent || 0) >= 1) {
    const stacks = Math.floor(player.swordIntent);
    intentMult = 1 + stacks * 0.22;
    player.swordIntent = 0;
    state.vfx?.spawnFloatingText?.(endX, endY - 46, `倾意 x${stacks}!`, '#c98a18', 1.24);
  }

  const bloodLv = getPerkLevel(state, 'blood_sakura_iai');
  const iaiBaseDmg = Math.round(dmgStats.baseDamage * (ws.iaiDamageMult || 1.85) * intentMult);

  // Queue staggered delayed X-slashes along dash line
  const liveTargets = getAllTargets(state);
  const queued = queueIaiDelayedCuts(startX, startY, endX, endY, aimAngle, liveTargets, state.delayedCuts, {
    baseDamage: iaiBaseDmg,
    iaiColor: pal.iaiColor || '#df4c6b',
    bloodSakuraLv: bloodLv
  });

  // Iai Resonance 3: piercing 2+ enemies immediately refunds 1 charge!
  if (getResonanceTier(state, 'iai') >= 3 && queued.length >= 2) {
    player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
    if (player.iaiCharges >= player.iaiMaxCharges) player.iaiCooldownTimer = 0;
    state.vfx?.spawnFloatingText?.(endX, endY - 56, '残月返锋!', '#dc4a4a', 1.18);
  }

  // Swallow Shadow Iai: residual path slash after 0.28s
  const shadowLv = getPerkLevel(state, 'swallow_shadow_iai');
  if (shadowLv > 0) {
    const ratio = [0, 0.55, 0.80, 1.05][shadowLv];
    const width = shadowLv >= 2 ? 68 : 42;
    state.shadowSlashes.push({
      x1: startX,
      y1: startY,
      x2: endX,
      y2: endY,
      angle: aimAngle,
      width,
      timer: 0.28,
      maxTimer: 0.28,
      damage: Math.round(iaiBaseDmg * ratio),
      stun: shadowLv >= 3 ? 0.55 : 0,
      color: pal.iaiColor || '#df4c6b'
    });
    if (shadowLv >= 3) {
      const perpX = -Math.sin(aimAngle) * 28;
      const perpY = Math.cos(aimAngle) * 28;
      state.shadowSlashes.push({
        x1: startX + perpX,
        y1: startY + perpY,
        x2: endX - perpX,
        y2: endY - perpY,
        angle: aimAngle,
        width: 56,
        timer: 0.34,
        maxTimer: 0.34,
        damage: Math.round(iaiBaseDmg * 0.65),
        stun: 0.35,
        color: '#2c68a3'
      });
    }
  }

  // Still Water perk: sheathe grants guaranteed crit buff
  const stillLv = getPerkLevel(state, 'still_water');
  if (stillLv > 0) {
    player.stillWaterTimer = [0, 1.8, 2.5, 3.2][stillLv];
    player.stillWaterHits = stillLv >= 3 ? 2 : 1;
  }

  // Homing Petals perk
  const petalLv = getPerkLevel(state, 'homing_petals');
  if (petalLv > 0) {
    const count = [0, 3, 5, 7][petalLv];
    const ratio = petalLv >= 2 ? 0.34 : 0.26;
    for (let i = 0; i < count; i++) {
      const a = aimAngle + ((i - (count - 1) * 0.5) * 0.32);
      spawnHomingPetal(state, endX, endY, a, Math.round(dmgStats.baseDamage * ratio), {
        applyMark: petalLv >= 3,
        color: pal.iaiColor || '#f48fb1'
      });
    }
  }

  // Iai Talismans perk (+ Ink Resonance 3 extra talisman & orbit cooldown refresh)
  const talismanLv = getPerkLevel(state, 'iai_talismans');
  const inkRes3 = getResonanceTier(state, 'ink') >= 3;
  if (talismanLv > 0 || inkRes3) {
    const count = (talismanLv > 0 ? [0, 2, 3, 4][talismanLv] : 0) + (inkRes3 ? 1 : 0);
    const ratio = talismanLv >= 2 ? 0.58 : 0.42;
    const tDmg = Math.round(dmgStats.baseDamage * ratio * getInkDamageMult(state));
    for (let i = 0; i < count; i++) {
      const a = aimAngle + Math.PI + ((i - (count - 1) * 0.5) * 0.42);
      spawnInkTalisman(state, startX, startY, a, tDmg, {
        slowEnemy: talismanLv >= 1,
        staggerEnemy: talismanLv >= 2,
        pierce: talismanLv >= 3 ? 1 : 0,
        explodeAtEnd: talismanLv >= 3
      });
    }
    if (inkRes3 && Array.isArray(state.orbitSwords)) {
      for (let i = 0; i < state.orbitSwords.length; i++) {
        state.orbitSwords[i].hitCds?.clear?.();
      }
    }
  }

  return { ok: true, hitCount: queued.length, startX, startY, endX, endY };
}

export function updateDelayedCuts(state, dt) {
  if (!state || !Array.isArray(state.delayedCuts) || state.delayedCuts.length === 0) return;
  const player = state.player;
  const bloodLv = getPerkLevel(state, 'blood_sakura_iai');
  const iaiRes2 = getResonanceTier(state, 'iai') >= 2;
  const hasLacquer = hasRelic(state, 'crimson_lacquer');

  for (let i = state.delayedCuts.length - 1; i >= 0; i--) {
    const cut = state.delayedCuts[i];
    cut.timer -= dt;
    if (cut.timer > 0) continue;

    state.delayedCuts.splice(i, 1);
    const target = cut.enemy || cut.target;
    if (!target || target.dead || cut.detonated) continue;
    cut.detonated = true;

    const order = cut.order || 0;
    const baseAngle = cut.angle || 0;
    let dmg = cut.damage || 0;
    if (dmg <= 0 && player) {
      const ws = getWeaponForPlayer(player).stats;
      dmg = ws.baseDamage * (ws.iaiDamageMult || 1.85);
    }
    if (iaiRes2) dmg *= 1.22;
    if (hasLacquer) dmg *= 1.25;
    if (bloodLv > 0) dmg *= 1 + [0, 0.20, 0.35, 0.55][bloodLv];

    const cutLen = bloodLv >= 2 ? 220 : 165;
    state.audio?.playIaiDetonate?.(order);
    state.audio?.playMeatCleave?.(true, order);
    state.vfx?.spawnCutLine?.(target.x, target.y, baseAngle + 0.58, cutLen, cut.color || '#df4c6b', 5.2);
    state.vfx?.spawnCutLine?.(target.x, target.y, baseAngle - 0.58, cutLen, '#ffffff', 4.4);
    state.vfx?.spawnShockwave?.(target.x, target.y, bloodLv >= 2 ? 102 : 76, cut.color || '#df4c6b', 3.8);

    const res = damageEnemy(state, target, dmg, {
      isHeavy: true,
      isIai: true,
      isDelayedCut: true,
      angle: baseAngle + (order % 2 === 0 ? 0.55 : -0.55),
      postureMult: 1.35,
      hitstop: COMBAT_PHYSICS.HITSTOP_IAI_POP,
      knockback: 185,
      multiHitIndex: order
    });

    if (res.killed && bloodLv > 0 && player) {
      if (bloodLv >= 2) {
        player.iaiCharges = player.iaiMaxCharges;
        player.iaiCooldownTimer = 0;
      } else {
        player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
        if (player.iaiCharges >= player.iaiMaxCharges) player.iaiCooldownTimer = 0;
      }
      state.vfx?.spawnFloatingText?.(player.x, player.y - 48, '血樱重铸!', '#dc4a4a', 1.28);

      if (bloodLv >= 3) {
        healPlayer(state, 4, false);
        state.vfx?.spawnShockwave?.(target.x, target.y, 165, '#f48fb1', 5.6);
        const others = getAllTargets(state);
        for (let k = 0; k < others.length; k++) {
          const o = others[k];
          if (o === target || o.dead) continue;
          if (dist(target.x, target.y, o.x, o.y) <= 165) {
            damageEnemy(state, o, Math.round(dmg * 0.45), {
              isProc: true,
              isIai: true,
              hitstop: 0
            });
          }
        }
      }
    }
  }
}

export function initRoomCombatBuffs(state) {
  ensureCombatArrays(state);
  const player = state && state.player;
  if (!player) return;

  state.delayedCuts = [];
  state.hazardRings = [];
  state.inkClones = [];
  state.lotusSeals = [];
  state.taijiArrays = [];
  state.shadowSlashes = [];
  state.bossClones = [];
  state.projectiles = [];
  state.swallowStacks = 0;
  state.swallowTimer = 0;
  state.attackCounter = 0;
  state.goldenFanTimer = 0;

  const wbLv = getPerkLevel(state, 'wind_barrier');
  state.windBarrierCharges = wbLv > 0 ? 1 : 0;
  state.windBarrierTimer = 0;

  const taijiLv = getPerkLevel(state, 'taiji_array');
  state.taijiCooldown = taijiLv > 0 ? 2.5 : 0;

  // Starting shields from Unyielding Stance & Heavy Resonance 2
  const unyieldingLv = getPerkLevel(state, 'unyielding_stance');
  let startShield = 0;
  if (unyieldingLv >= 2) startShield += unyieldingLv >= 3 ? 35 : 20;
  if (getResonanceTier(state, 'heavy') >= 2) startShield += 12;
  if (startShield > 0) {
    player.shield = Math.max(player.shield || 0, startShield);
  }
}

export function updateCombatExtras(state, dt, timeSec) {
  if (!state) return;
  ensureCombatArrays(state);
  const player = state.player;
  if (!player) return;

  // Combo decay
  if ((state.combo || 0) > 0 && (state.comboTimer || 0) > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.combo = 0;
      state.comboTimer = 0;
      state.comboRank = computeComboRank(0);
    }
  }

  // Swallow Combo stack decay
  if ((state.swallowStacks || 0) > 0) {
    state.swallowTimer = (state.swallowTimer || 0) - dt;
    if (state.swallowTimer <= 0) {
      state.swallowStacks = 0;
    }
  }

  // Golden Fan relic: +1 shield/sec while combo >= 20
  if (hasRelic(state, 'golden_fan') && (state.combo || 0) >= 20) {
    state.goldenFanTimer = (state.goldenFanTimer || 0) + dt;
    if (state.goldenFanTimer >= 1.0) {
      state.goldenFanTimer -= 1.0;
      player.shield = Math.min(player.maxHp, (player.shield || 0) + 1);
    }
  }

  // Wind Barrier regeneration
  const wbLv = getPerkLevel(state, 'wind_barrier');
  if (wbLv > 0) {
    const cd = [0, 6.0, 4.5, 3.0][wbLv];
    if ((state.windBarrierCharges || 0) <= 0) {
      state.windBarrierTimer = (state.windBarrierTimer || 0) + dt;
      if (state.windBarrierTimer >= cd) {
        state.windBarrierTimer = 0;
        state.windBarrierCharges = 1;
        state.vfx?.spawnShockwave?.(player.x, player.y, 54, '#2e8b7d', 2.8);
      }
    } else {
      // Auto-deflect/block incoming enemy projectiles while barrier holds
      for (let i = 0; i < state.projectiles.length; i++) {
        const p = state.projectiles[i];
        if (!p || p.dead || p.fromPlayer || p.kind === 'bomb') continue;
        if (dist(player.x, player.y, p.x, p.y) <= 44 + (p.radius || 10)) {
          state.windBarrierCharges = 0;
          state.windBarrierTimer = 0;
          if (wbLv >= 3) {
            p.fromPlayer = true;
            p.reflected = true;
            p.vx = -p.vx * 1.6;
            p.vy = -p.vy * 1.6;
            p.angle = Math.atan2(p.vy, p.vx);
            p.damage = Math.round((p.damage || 16) * 1.8);
            state.vfx?.spawnFloatingText?.(player.x, player.y - 36, '风障反弹!', '#2e8b7d', 1.15);
          } else {
            p.dead = true;
            state.vfx?.spawnFloatingText?.(player.x, player.y - 36, '风障御箭!', '#2e8b7d', 1.05);
          }
          if (wbLv >= 2) player.shield = (player.shield || 0) + 12;
          state.vfx?.spawnShockwave?.(player.x, player.y, 82, '#2e8b7d', 4.0);
          const targets = getAllTargets(state);
          for (let j = 0; j < targets.length; j++) {
            const t = targets[j];
            if (!t.isBoss && dist(player.x, player.y, t.x, t.y) <= 120) {
              const a = angleTo(player.x, player.y, t.x, t.y);
              t.vx = (t.vx || 0) + Math.cos(a) * 260;
              t.vy = (t.vy || 0) + Math.sin(a) * 260;
            }
          }
          break;
        }
      }
    }
  }

  // Orbit Swords (ink)
  const orbitLv = getPerkLevel(state, 'orbit_swords');
  if (orbitLv > 0) {
    const desiredCount = [0, 2, 3, 4][orbitLv];
    if (state.orbitSwords.length !== desiredCount) {
      state.orbitSwords = [];
      for (let i = 0; i < desiredCount; i++) {
        state.orbitSwords.push({
          angle: (Math.PI * 2 * i) / desiredCount,
          hitCds: new Map()
        });
      }
    }
    const spinSpeed = orbitLv >= 2 ? 4.2 : 3.35;
    const orbitR = 68 * getInkRangeMult(state);
    const dmgStats = getPlayerDamageStats(state, { isHeavy: false });
    const swordDmg = Math.round(dmgStats.baseDamage * [0, 0.24, 0.32, 0.40][orbitLv] * getInkDamageMult(state));
    const targets = getAllTargets(state);

    for (let i = 0; i < state.orbitSwords.length; i++) {
      const s = state.orbitSwords[i];
      s.angle += spinSpeed * dt;
      s.x = player.x + Math.cos(s.angle) * orbitR;
      s.y = player.y + Math.sin(s.angle) * orbitR;

      // Decay per-target hit cooldowns
      for (const [k, v] of s.hitCds.entries()) {
        if (v - dt <= 0) s.hitCds.delete(k);
        else s.hitCds.set(k, v - dt);
      }

      for (let j = 0; j < targets.length; j++) {
        const t = targets[j];
        if (s.hitCds.has(t.id)) continue;
        if (dist(s.x, s.y, t.x, t.y) <= (t.radius || 22) + 18) {
          s.hitCds.set(t.id, 0.48);
          damageEnemy(state, t, swordDmg, { isProc: true, angle: s.angle + Math.PI * 0.5, hitstop: 0, knockback: 35 });
        }
      }

      // Lv.3 auto-cuts incoming normal talismans/shurikens
      if (orbitLv >= 3) {
        for (let pIdx = 0; pIdx < state.projectiles.length; pIdx++) {
          const p = state.projectiles[pIdx];
          if (!p || p.dead || p.fromPlayer || p.kind === 'bomb') continue;
          if (dist(s.x, s.y, p.x, p.y) <= (p.radius || 12) + 18) {
            p.dead = true;
            state.vfx?.spawnHitSparks?.(p.x, p.y, s.angle, 5, '#475569', false);
          }
        }
      }
    }
  } else if (state.orbitSwords.length > 0) {
    state.orbitSwords = [];
  }

  // Ink Clones delayed replay slashes
  for (let i = state.inkClones.length - 1; i >= 0; i--) {
    const cl = state.inkClones[i];
    cl.timer -= dt;
    if (cl.timer > 0) continue;
    state.inkClones.splice(i, 1);

    state.vfx?.spawnSlash?.({
      x: cl.x,
      y: cl.y,
      angle: cl.angle,
      dir: cl.dir,
      radius: cl.radius,
      heavy: cl.heavy,
      fillStyle: 'rgba(52, 62, 78, 0.62)',
      edgeStroke: '#e2e8f0',
      dur: 0.16
    });
    executeSlashAreaHit(state, cl.x, cl.y, cl.angle, cl.radius, COMBAT_PHYSICS.SLASH_HALF_SPAN_HEAVY, cl.damage, {
      isHeavy: cl.heavy,
      dir: cl.dir,
      isProc: true,
      applyMark: cl.copyMark,
      skipProps: true,
      hitstop: 0,
      knockback: 120
    });
    if (cl.copyWave) {
      spawnSwordWave(state, cl.x + Math.cos(cl.angle) * 28, cl.y + Math.sin(cl.angle) * 28, cl.angle, cl.damage * 0.65, {
        color: '#334155',
        cutTalismans: true
      });
    }
  }

  // Swallow Shadow Iai delayed residual slashes
  for (let i = state.shadowSlashes.length - 1; i >= 0; i--) {
    const ss = state.shadowSlashes[i];
    ss.timer -= dt;
    if (ss.timer > 0) continue;
    state.shadowSlashes.splice(i, 1);

    state.vfx?.spawnIaiRibbon?.(ss.x1, ss.y1, ss.x2, ss.y2, ss.color);
    state.audio?.playIaiDetonate?.(1);
    const targets = getAllTargets(state);
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      const seg = pointToSegmentDist(t.x, t.y, ss.x1, ss.y1, ss.x2, ss.y2);
      if (seg.dist <= ss.width + (t.radius || 22)) {
        damageEnemy(state, t, ss.damage, {
          isProc: true,
          isIai: true,
          angle: ss.angle,
          hitstop: 0.025,
          knockback: 90
        });
        if (ss.stun > 0 && !t.isBoss && !t.dead) {
          t.stunnedTimer = Math.max(t.stunnedTimer || 0, ss.stun);
        }
      }
    }
  }

  // Lotus Evade Seals
  for (let i = state.lotusSeals.length - 1; i >= 0; i--) {
    const seal = state.lotusSeals[i];
    seal.timer -= dt;
    if (seal.timer > 0) continue;
    state.lotusSeals.splice(i, 1);

    state.vfx?.spawnShockwave?.(seal.x, seal.y, seal.radius, '#c94c7a', 5.2);
    state.vfx?.spawnHitSparks?.(seal.x, seal.y, 0, 14, '#f48fb1', true);
    const targets = getAllTargets(state);
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      if (dist(seal.x, seal.y, t.x, t.y) <= seal.radius + (t.radius || 22)) {
        damageEnemy(state, t, seal.damage, { isProc: true, ignoreArmor: true, hitstop: 0 });
        if (seal.marks > 0 && !t.dead) {
          t.crimsonMarks = (t.crimsonMarks || 0) + seal.marks;
        }
      }
    }
  }

  // Taiji Ink Array spawning & ticking
  const taijiLv = getPerkLevel(state, 'taiji_array');
  if (taijiLv > 0) {
    const cd = [0, 9.0, 7.5, 6.0][taijiLv];
    state.taijiCooldown = (state.taijiCooldown || 0) - dt;
    if (state.taijiCooldown <= 0) {
      state.taijiCooldown = cd;
      state.taijiArrays.push({
        x: player.x,
        y: player.y,
        radius: 175 * getInkRangeMult(state),
        timer: 4.0 * getInkDurationMult(state),
        maxTimer: 4.0 * getInkDurationMult(state),
        dmgMult: taijiLv >= 2 ? 1.28 : 1.18,
        tickTimer: 0.45,
        level: taijiLv
      });
      state.vfx?.spawnShockwave?.(player.x, player.y, 175 * getInkRangeMult(state), '#475569', 3.4);
    }
  }

  for (let i = state.taijiArrays.length - 1; i >= 0; i--) {
    const arr = state.taijiArrays[i];
    arr.timer -= dt;
    arr.tickTimer -= dt;
    const targets = getAllTargets(state);
    if (arr.tickTimer <= 0) {
      arr.tickTimer = 0.55;
      for (let j = 0; j < targets.length; j++) {
        const t = targets[j];
        if (dist(arr.x, arr.y, t.x, t.y) <= arr.radius + (t.radius || 22)) {
          t.slowTimer = Math.max(t.slowTimer || 0, 0.72);
          if (arr.level >= 2) {
            applyPostureDamage(state, t, 8, 'taiji');
          }
        }
      }
    }
    if (arr.timer <= 0) {
      state.taijiArrays.splice(i, 1);
      if (arr.level >= 3) {
        const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
        const burstDmg = Math.round(dmgStats.baseDamage * 0.95 * getInkDamageMult(state));
        state.vfx?.spawnShockwave?.(arr.x, arr.y, arr.radius, '#334155', 6.2);
        for (let j = 0; j < targets.length; j++) {
          const t = targets[j];
          if (dist(arr.x, arr.y, t.x, t.y) <= arr.radius + 36) {
            if (!t.isBoss) {
              const a = angleTo(t.x, t.y, arr.x, arr.y);
              t.vx = (t.vx || 0) + Math.cos(a) * 280;
              t.vy = (t.vy || 0) + Math.sin(a) * 280;
            }
            damageEnemy(state, t, burstDmg, { isProc: true, ignoreArmor: true, hitstop: 0 });
          }
        }
      }
    }
  }

  // Ground hazard rings (monk thunder drum & Suiyu bamboo lance rings)
  for (let i = state.hazardRings.length - 1; i >= 0; i--) {
    const hz = state.hazardRings[i];
    hz.timer -= dt;
    if (hz.timer <= 0 && !hz.triggered) {
      hz.triggered = true;
      state.hazardRings.splice(i, 1);

      state.audio?.playThunderStrike?.();
      state.vfx?.spawnShockwave?.(hz.x, hz.y, hz.radius, hz.color || '#d9534f', 5.4);
      if (hz.kind === 'thunder') {
        state.vfx?.spawnLightning?.(hz.x + rand(-18, 18), hz.y - 260, hz.x, hz.y, hz.color || '#3b6ea8');
      } else {
        state.vfx?.spawnHitSparks?.(hz.x, hz.y, -Math.PI * 0.5, 14, hz.color || '#67b279', true);
      }
      addScreenShake(state, 5.0);

      if (dist(player.x, player.y, hz.x, hz.y) <= hz.radius + 12) {
        damagePlayer(state, hz.damage || 18, hz.x, hz.y);
      }
    }
  }

  void timeSec;
}
