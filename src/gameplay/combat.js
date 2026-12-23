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

let _beaconIdCounter = 1;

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
  if (!Array.isArray(state.shuraBeacons)) state.shuraBeacons = [];
}

const AFFIX_ALIASES = {
  swift: ['swift', 'haste'],
  haste: ['swift', 'haste'],
  armored: ['armored', 'iron'],
  iron: ['armored', 'iron'],
  frenzied: ['frenzied', 'frenzy'],
  frenzy: ['frenzied', 'frenzy']
};

export function getShuraDepth(state) {
  if (!state) return 0;
  return Math.max(0, Number(state.shuraDepth ?? state.run?.shuraDepth ?? 0) || 0);
}

export function hasShuraEdict(state, edictId) {
  if (!state || !edictId) return false;
  const sources = [state.activeEdicts, state.run?.activeEdicts, state.run?.shuraEdicts];
  for (let s = 0; s < sources.length; s++) {
    const src = sources[s];
    if (!src) continue;
    if (src instanceof Set) {
      if (src.has(edictId)) return true;
    } else if (Array.isArray(src)) {
      if (src.some((entry) => (typeof entry === 'string' ? entry === edictId : entry?.id === edictId))) {
        return true;
      }
    }
  }
  return false;
}

export function hasAffix(entity, affixId) {
  if (!entity || !affixId) return false;
  const want = AFFIX_ALIASES[affixId] || [affixId];
  const checkOne = (val) => typeof val === 'string' && want.includes(val);
  if (checkOne(entity.eliteAffix) || checkOne(entity.secondaryAffix)) return true;
  if (Array.isArray(entity.affixes)) {
    for (let i = 0; i < entity.affixes.length; i++) {
      if (checkOne(entity.affixes[i])) return true;
    }
  }
  return false;
}

function findLivingEnemyById(state, id) {
  if (!state || !id || !Array.isArray(state.enemies)) return null;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e && !e.dead && e.id === id) return e;
  }
  return null;
}

export function spawnVolatileRing(state, x, y, opts = {}) {
  ensureCombatArrays(state);
  const pyreActive = hasShuraEdict(state, 'edict_crimson_pyre');
  const baseR = opts.radius || 96;
  const mult = opts.isWallSlam && pyreActive ? 2.0 : (pyreActive ? 1.32 : 1.0);
  const dmg = Math.max(12, Math.round(opts.damage || 22));
  const ring = {
    x: clamp(x, ARENA.MARGIN + 36, ARENA.W - ARENA.MARGIN - 36),
    y: clamp(y, ARENA.MARGIN + 36, ARENA.H - ARENA.MARGIN - 36),
    radius: Math.round(baseR * mult),
    timer: 0.9,
    maxTimer: 0.9,
    damage: dmg,
    enemyDamage: opts.enemyDamage || dmg * 3,
    kind: 'volatile_sakura',
    color: '#d46c92',
    friendlyFireEnemies: true,
    triggered: false,
    ownerId: opts.ownerId || null
  };
  state.hazardRings.push(ring);
  state.vfx?.spawnShockwave?.(ring.x, ring.y, ring.radius * 0.52, '#d46c92', 3.4);
  state.vfx?.spawnFloatingText?.(ring.x, ring.y - 26, '业火樱雷!', '#c93a5a', 1.05);
  return ring;
}

export function triggerTetherSnap(state, caster, linkedIds = [], reason = 'break') {
  if (!state || !Array.isArray(linkedIds) || linkedIds.length === 0) return 0;
  const hasBloodEdict = hasShuraEdict(state, 'edict_blood_tether');
  let snapped = 0;

  for (let i = 0; i < linkedIds.length; i++) {
    const ally = findLivingEnemyById(state, linkedIds[i]);
    if (!ally) continue;
    if (caster && ally.tetherProtectedBy === caster.id) {
      ally.tetherProtectedBy = null;
    } else if (!caster) {
      ally.tetherProtectedBy = null;
    }
    ally.vulnerableTimer = Math.max(ally.vulnerableTimer || 0, hasBloodEdict ? 4.0 : 2.5);
    applyPostureDamage(state, ally, Math.round((ally.maxPosture || 60) * 0.70), 'tether_snap');
    if (caster) {
      state.vfx?.spawnLightning?.(caster.x, caster.y, ally.x, ally.y, '#c49133');
    }
    state.vfx?.spawnShockwave?.(ally.x, ally.y, 74, '#dc4a4a', 4.0);
    state.vfx?.spawnFloatingText?.(ally.x, ally.y - (ally.radius || 22) - 24, '断契反噬!', '#b83232', 1.2);
    snapped += 1;
  }

  if (caster && reason === 'death') {
    caster.tetherTargets = [];
  }
  if (snapped > 0) {
    state.audio?.playGuardBreak?.();
    addScreenShake(state, 7.5);
    bumpCombo(state, hasBloodEdict ? 3 : 2);
    if (hasBloodEdict) {
      state.shuraTetherBonusTimer = 8.0;
    }
  }
  return snapped;
}

export function interruptEnemyChannel(state, enemy, label = '破法反雷!') {
  if (!state || !enemy || enemy.dead || (enemy.channelTimer || 0) <= 0) return false;
  enemy.channelTimer = 0;
  enemy.channelCd = Math.max(enemy.channelCd || 0, 3.8);
  enemy.state = 'staggered';
  enemy.stateTimer = 1.6;
  enemy.stunnedTimer = Math.max(enemy.stunnedTimer || 0, 1.4);
  enemy.parryable = false;
  enemy.parryWindowActive = false;
  enemy.parryRingProgress = 0;

  const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
  const hijackDmg = Math.max(28, Math.round(dmgStats.baseDamage * 1.6));
  state.audio?.playThunderStrike?.();
  state.vfx?.spawnLightning?.(enemy.x + rand(-18, 18), enemy.y - 280, enemy.x, enemy.y, '#3b6ea8');
  state.vfx?.spawnShockwave?.(enemy.x, enemy.y, 165, '#3b6ea8', 5.8);
  state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - (enemy.radius || 24) - 28, label, '#3b6ea8', 1.32);
  addScreenShake(state, 9.5);
  addHitstop(state, 0.055);
  bumpCombo(state, 2);

  damageEnemy(state, enemy, hijackDmg, {
    isProc: true,
    ignoreArmor: true,
    hitstop: 0,
    postureFlat: Math.round((enemy.maxPosture || 60) * 0.95)
  });

  const others = getAllTargets(state);
  let extraStrikes = 0;
  for (let i = 0; i < others.length && extraStrikes < 2; i++) {
    const o = others[i];
    if (!o || o === enemy || o.dead) continue;
    if (dist(enemy.x, enemy.y, o.x, o.y) <= 210 + (o.radius || 22)) {
      extraStrikes += 1;
      state.vfx?.spawnLightning?.(enemy.x, enemy.y, o.x, o.y, '#62a4dc');
      damageEnemy(state, o, Math.round(hijackDmg * 0.72), {
        isProc: true,
        ignoreArmor: true,
        hitstop: 0,
        postureFlat: 55
      });
    }
  }
  return true;
}

function triggerVanguardBreak(state, enemy, hitAngle = 0) {
  const burstR = 160;
  const burstDmg = Math.max(24, Math.round((enemy.maxHp || 100) * 0.16));
  enemy.vulnerableTimer = Math.max(enemy.vulnerableTimer || 0, 4.0);
  enemy.stunnedTimer = Math.max(enemy.stunnedTimer || 0, 0.75);
  state.audio?.playGuardBreak?.();
  state.vfx?.spawnShockwave?.(enemy.x, enemy.y, burstR, '#c49133', 6.4);
  state.vfx?.spawnHitSparks?.(enemy.x, enemy.y, hitAngle, 16, '#f5d276', true);
  state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - (enemy.radius || 24) - 28, '罡盾碎裂!', '#c49133', 1.32);
  addScreenShake(state, 10.0, hitAngle);
  addHitstop(state, 0.055);
  applyPostureDamage(state, enemy, Math.round((enemy.maxPosture || 60) * 0.45), 'vanguard_break');

  const others = getAllTargets(state);
  for (let i = 0; i < others.length; i++) {
    const o = others[i];
    if (!o || o === enemy || o.dead) continue;
    if (dist(enemy.x, enemy.y, o.x, o.y) <= burstR + (o.radius || 22)) {
      o.vulnerableTimer = Math.max(o.vulnerableTimer || 0, 4.0);
      if (!o.isBoss) {
        o.stunnedTimer = Math.max(o.stunnedTimer || 0, 0.75);
      }
      damageEnemy(state, o, burstDmg, {
        isProc: true,
        ignoreArmor: true,
        hitstop: 0,
        knockback: 260,
        angle: angleTo(enemy.x, enemy.y, o.x, o.y),
        postureFlat: 32
      });
    }
  }
}

function damageVanguardShield(state, enemy, amount, angle = 0) {
  if (!enemy || (enemy.vanguardShield || 0) <= 0 || amount <= 0) return false;
  enemy.vanguardShield = Math.max(0, enemy.vanguardShield - Math.round(amount));
  if (enemy.vanguardShield <= 0) {
    triggerVanguardBreak(state, enemy, angle);
    return true;
  }
  return false;
}

export function spawnShuraBeacon(state, x, y, kind = 'thunder') {
  ensureCombatArrays(state);
  const depth = getShuraDepth(state);
  const safeKind = kind === 'sakura' ? 'sakura' : 'thunder';
  const bx = clamp(x ?? ARENA.W * 0.5, ARENA.MARGIN + 78, ARENA.W - ARENA.MARGIN - 78);
  const by = clamp(y ?? ARENA.H * 0.42, ARENA.MARGIN + 78, ARENA.H - ARENA.MARGIN - 78);
  const maxHp = Math.round((safeKind === 'sakura' ? 95 : 105) * (1 + Math.max(0, depth - 1) * 0.16));

  const beacon = {
    id: `beacon_${_beaconIdCounter++}`,
    kind: safeKind,
    name: safeKind === 'sakura' ? '绯樱血碑' : '雷鼓剑碑',
    x: bx,
    y: by,
    radius: 26,
    hp: maxHp,
    maxHp,
    pulseTimer: safeKind === 'sakura' ? 2.4 : 2.8,
    pulseInterval: safeKind === 'sakura' ? 3.8 : 4.2,
    auraRadius: safeKind === 'sakura' ? 240 : 230,
    life: 26,
    hitFlash: 0,
    broken: false,
    destroyed: false,
    bobPhase: rand(0, Math.PI * 2)
  };
  state.shuraBeacons.push(beacon);
  state.vfx?.spawnShockwave?.(bx, by, 108, safeKind === 'sakura' ? '#d46c92' : '#3b6ea8', 4.6);
  state.vfx?.spawnFloatingText?.(bx, by - 46, `${beacon.name}!`, safeKind === 'sakura' ? '#d46c92' : '#3b6ea8', 1.24);
  state.audio?.playThunderDrumWarning?.();
  return beacon;
}

export function damageShuraBeacon(state, beacon, rawDmg, opts = {}) {
  if (!state || !beacon || beacon.broken || beacon.destroyed) return { dealt: 0, destroyed: false };
  const mult = (opts.isChargedHeavy || opts.isIai || opts.isReflected) ? 2.4 : (opts.isHeavy ? 1.55 : 1.0);
  const dealt = Math.max(1, Math.round(rawDmg * mult));
  beacon.hp -= dealt;
  beacon.hitFlash = 0.14;
  state.vfx?.spawnHitSparks?.(
    beacon.x,
    beacon.y,
    opts.angle || 0,
    opts.isHeavy || opts.isIai ? 11 : 7,
    beacon.kind === 'sakura' ? '#d46c92' : '#3b6ea8',
    Boolean(opts.isHeavy || opts.isIai)
  );
  state.vfx?.spawnFloatingText?.(beacon.x, beacon.y - 38, `${dealt}`, beacon.kind === 'sakura' ? '#c93a5a' : '#287eb8', 1.02);

  if (beacon.hp > 0) {
    return { dealt, destroyed: false };
  }

  beacon.hp = 0;
  beacon.broken = true;
  beacon.destroyed = true;
  const player = state.player;
  const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
  const radius = beacon.auraRadius || (beacon.kind === 'sakura' ? 240 : 230);
  const targets = getAllTargets(state);

  state.audio?.playGuardBreak?.();
  addHitstop(state, 0.06);
  bumpCombo(state, 3);

  if (beacon.kind === 'thunder') {
    state.audio?.playThunderStrike?.();
    state.vfx?.spawnShockwave?.(beacon.x, beacon.y, radius, '#3b6ea8', 7.2);
    state.vfx?.spawnFloatingText?.(beacon.x, beacon.y - 46, '破碑反噬!', '#3b6ea8', 1.38);
    addScreenShake(state, 10.5);
    const waveDmg = Math.max(36, Math.round(dmgStats.baseDamage * 2.2));
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t || t.dead) continue;
      if (dist(beacon.x, beacon.y, t.x, t.y) <= radius + (t.radius || 22)) {
        state.vfx?.spawnLightning?.(beacon.x, beacon.y - 18, t.x, t.y, '#3b6ea8');
        damageEnemy(state, t, waveDmg, {
          isProc: true,
          ignoreArmor: true,
          hitstop: 0,
          postureFlat: 90,
          knockback: 240,
          angle: angleTo(beacon.x, beacon.y, t.x, t.y)
        });
      }
    }
    if (player) {
      player.iaiCharges = Math.min(player.iaiMaxCharges || 2, (player.iaiCharges || 0) + 1);
      if (player.iaiCharges >= (player.iaiMaxCharges || 2)) player.iaiCooldownTimer = 0;
    }
  } else {
    state.vfx?.spawnShockwave?.(beacon.x, beacon.y, radius, '#d46c92', 7.0);
    state.vfx?.spawnFloatingText?.(beacon.x, beacon.y - 46, '破碑净樱!', '#c94c7a', 1.38);
    addScreenShake(state, 9.0);
    const waveDmg = Math.max(24, Math.round(dmgStats.baseDamage * 1.45));
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t || t.dead) continue;
      if (dist(beacon.x, beacon.y, t.x, t.y) <= radius + (t.radius || 22)) {
        t.vulnerableTimer = Math.max(t.vulnerableTimer || 0, 4.0);
        t.crimsonMarks = (t.crimsonMarks || 0) + 2;
        t.wasRecentlyMarked = true;
        damageEnemy(state, t, waveDmg, {
          isProc: true,
          ignoreArmor: true,
          hitstop: 0,
          postureFlat: 35
        });
      }
    }
    if (player) {
      healPlayer(state, 8, false);
      state.vfx?.spawnFloatingText?.(player.x, player.y - 42, '净樱 +8', '#2c7a62', 1.1);
    }
  }

  return { dealt, destroyed: true };
}

export function updateShuraBeacons(state, dt, timeSec = 0) {
  if (!state || !Array.isArray(state.shuraBeacons) || state.shuraBeacons.length === 0) return;
  const player = state.player;
  const targets = getAllTargets(state);

  for (let i = state.shuraBeacons.length - 1; i >= 0; i--) {
    const b = state.shuraBeacons[i];
    if (!b || b.broken || b.destroyed) {
      state.shuraBeacons.splice(i, 1);
      continue;
    }
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    b.life = (b.life ?? 24) - dt;
    if (b.life <= 0) {
      state.shuraBeacons.splice(i, 1);
      continue;
    }

    b.pulseTimer -= dt;
    if (b.pulseTimer <= 0) {
      b.pulseTimer = b.pulseInterval || 4.0;
      const r = b.auraRadius || 230;
      if (b.kind === 'thunder') {
        state.vfx?.spawnShockwave?.(b.x, b.y, r * 0.72, '#3b6ea8', 3.6);
        for (let t = 0; t < targets.length; t++) {
          const en = targets[t];
          if (!en || en.dead || en.isDummy) continue;
          if (dist(b.x, b.y, en.x, en.y) <= r) {
            en.posture = Math.max(0, (en.posture || 0) - (en.maxPosture || 60) * 0.18);
          }
        }
        if (player && !player.dead) {
          ensureCombatArrays(state);
          state.hazardRings.push({
            x: clamp(player.x + (player.vx || 0) * 0.2, ARENA.MARGIN + 46, ARENA.W - ARENA.MARGIN - 46),
            y: clamp(player.y + (player.vy || 0) * 0.2, ARENA.MARGIN + 46, ARENA.H - ARENA.MARGIN - 46),
            radius: 74,
            timer: 1.0,
            maxTimer: 1.0,
            damage: 18 + Math.round(getShuraDepth(state) * 3),
            kind: 'thunder',
            color: '#3b6ea8',
            triggered: false,
            ownerId: b.id
          });
          state.audio?.playThunderDrumWarning?.();
        }
      } else {
        state.vfx?.spawnShockwave?.(b.x, b.y, r * 0.72, '#d46c92', 3.6);
        for (let t = 0; t < targets.length; t++) {
          const en = targets[t];
          if (!en || en.dead || en.isDummy) continue;
          if (dist(b.x, b.y, en.x, en.y) <= r) {
            en.beaconHasteTimer = Math.max(en.beaconHasteTimer || 0, 2.6);
            if (!en.isBoss && en.hp < en.maxHp) {
              en.hp = Math.min(en.maxHp, en.hp + Math.round(en.maxHp * 0.04));
            }
          }
        }
      }
    }
  }

  void timeSec;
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
    if (getResonanceTier(state, 'heavy') >= 2) dmgMult *= 1.22;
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
  if (getResonanceTier(state, 'thunder') >= 2) postureMult *= 1.28;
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
  if (getResonanceTier(state, 'ink') >= 2) mult *= 1.22;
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
    slowDur: opts.slowDur || 0,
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
  const res2Mult = getResonanceTier(state, 'crimson') >= 2 ? 1.22 : 1.0;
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

  let finalAmount = amount;
  if (hasAffix(target, 'frenzied') && target.enraged) {
    finalAmount *= 1.85;
  }

  target.posture = clamp((target.posture || 0) + finalAmount, 0, target.maxPosture);
  target.postureRegenDelay = 3.2;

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
  let stun = wallLv >= 3 ? 1.1 : (wallLv >= 2 ? 0.7 : 0.22);
  if (heavyRes3) stun = Math.max(stun, 1.1);

  enemy.stunnedTimer = Math.max(enemy.stunnedTimer || 0, stun);
  enemy.sx = 0.72;
  enemy.sy = 1.28;
  state.vfx?.spawnShockwave?.(enemy.x, enemy.y, 58, '#b07b2c', 4.0);
  state.vfx?.spawnHitSparks?.(enemy.x, enemy.y, normalAngle, 10, '#e5b95b', true);
  state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - 32, `撞壁 ${dmg}`, '#b07b2c', 1.12);
  addScreenShake(state, 5.5, normalAngle);

  damageEnemy(state, enemy, dmg, {
    isProc: true,
    isWallSlam: true,
    ignoreArmor: true,
    hitstop: 0.035,
    postureFlat: wallLv > 0 ? 28 : 12
  });

  // Volatile affix drops an enemy-damaging sakura ring on wall slam (with cooldown)
  if (!enemy.dead && hasAffix(enemy, 'volatile') && (enemy._volatileSlamCd || 0) <= 0) {
    enemy._volatileSlamCd = 1.6;
    spawnVolatileRing(state, enemy.x, enemy.y, {
      damage: Math.round((enemy.damage || 18) * 1.15),
      isWallSlam: true,
      ownerId: enemy.id
    });
  }

  // Crimson Pyre edict: wall-slamming foes into an active volatile ring doubles its radius
  if (hasShuraEdict(state, 'edict_crimson_pyre') && Array.isArray(state.hazardRings)) {
    for (let i = 0; i < state.hazardRings.length; i++) {
      const hz = state.hazardRings[i];
      if (!hz || hz.triggered || hz.kind !== 'volatile_sakura' || hz._doubledRadius) continue;
      if (dist(enemy.x, enemy.y, hz.x, hz.y) <= hz.radius + (enemy.radius || 22) + 28) {
        hz.radius = Math.round(hz.radius * 2);
        hz._doubledRadius = true;
        state.vfx?.spawnShockwave?.(hz.x, hz.y, hz.radius * 0.68, '#d46c92', 4.6);
        state.vfx?.spawnFloatingText?.(hz.x, hz.y - 32, '业火倍增!', '#c93a5a', 1.24);
      }
    }
  }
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

  // Shura evolution: bomber scatters 2 arcing deflectable fire-bombs!
  const effDepth = Math.max(getShuraDepth(state), enemy.shuraDepth || 0);
  const pyreActive = hasShuraEdict(state, 'edict_crimson_pyre');
  if (effDepth >= 1 || pyreActive) {
    ensureCombatArrays(state);
    const baseA = player ? angleTo(enemy.x, enemy.y, player.x, player.y) : rand(0, Math.PI * 2);
    for (let k = 0; k < 2; k++) {
      const a = baseA + (k === 0 ? -0.68 : 0.68) + rand(-0.18, 0.18);
      const spd = rand(185, 250);
      state.projectiles.push({
        x: enemy.x + Math.cos(a) * 18,
        y: enemy.y + Math.sin(a) * 18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        angle: a,
        radius: 14,
        kind: 'bomb',
        type: 'bomb',
        color: '#dc4a4a',
        damage: Math.max(16, Math.round((enemy.damage || 18) * 1.05)),
        fromPlayer: false,
        reflected: false,
        homing: false,
        blastRadius: 78,
        life: 1.55,
        dead: false,
        z: 16,
        vz: 235
      });
    }
  }
  if (pyreActive && enemy.kickedByPlayer) {
    spawnVolatileRing(state, enemy.x, enemy.y, {
      damage: Math.round((enemy.damage || 18) * 1.25),
      ownerId: enemy.id
    });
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

  player.riposteWindow = 0.55;
  player.riposteTarget = attacker;

  const weapon = getWeaponForPlayer(player);
  if (weapon.stats.chargeIai) {
    player.swordIntent = Math.min(player.maxSwordIntent || 5, (player.swordIntent || 0) + 1.5);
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
  if (getResonanceTier(state, 'thunder') >= 2) postureDmg *= 1.28;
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

  // Thunder Resonance 3: 2 chain lightning strikes + melee Iai charge refund (1.5s CD)
  if (getResonanceTier(state, 'thunder') >= 3) {
    const dmgStats = getPlayerDamageStats(state, { isHeavy: false });
    const extraDmg = Math.round(dmgStats.baseDamage * 0.95);
    state.vfx?.spawnLightning?.(attacker.x - 18, attacker.y - 260, attacker.x, attacker.y, '#3b6ea8');
    state.vfx?.spawnLightning?.(attacker.x + 22, attacker.y - 245, attacker.x, attacker.y, '#62c4f5');
    damageEnemy(state, attacker, extraDmg, {
      ignoreArmor: true,
      isProc: true,
      hitstop: 0,
      postureFlat: 18
    });
    triggerThunderChain(state, attacker, extraDmg, 2, 18);
    if ((player.thunderRefundCd || 0) <= 0) {
      player.iaiCharges = Math.min(player.iaiMaxCharges, (player.iaiCharges || 0) + 1);
      if (player.iaiCharges >= player.iaiMaxCharges) player.iaiCooldownTimer = 0;
      player.thunderRefundCd = 1.5;
      state.vfx?.spawnFloatingText?.(player.x, player.y - 54, '雷返居合!', '#3b6ea8', 1.15);
    }
  }

  // Vanguard super-armor shield takes heavy shatter damage on parry
  if ((attacker.vanguardShield || 0) > 0) {
    const parryShieldDmg = Math.max(45, Math.round((attacker.maxVanguardShield || 80) * 0.65));
    damageVanguardShield(state, attacker, parryShieldDmg, angle);
  }

  // Push attacker slightly back unless in multi-beat parry chain
  if ((attacker.parryChainRemaining || 0) > 0 && attacker.isBoss) {
    attacker._hadParryChain = true;
    attacker.parryChainRemaining -= 1;
    attacker.state = 'parry_chain_next';
    attacker.stateTimer = 0.24;
    attacker.parryRingProgress = 0;
    postureDmg = Math.round((attacker.maxPosture || 180) * 0.28);
  } else if ((attacker.parryChainRemaining || 0) > 0 && !attacker.isBoss) {
    attacker._hadParryChain = true;
    attacker.parryChainRemaining -= 1;
    attacker.state = 'parry_chain_next';
    attacker.stateTimer = 0.24;
    attacker.parryRingProgress = 0;
    postureDmg = Math.round((attacker.maxPosture || 60) * 0.35);
    state.vfx?.spawnFloatingText?.(attacker.x, attacker.y - 54, `连拍 余${attacker.parryChainRemaining + 1}!`, '#dc4a4a', 1.15);
  } else if (!attacker.isBoss && attacker._hadParryChain) {
    attacker._hadParryChain = false;
    // Completing full duelist parry chain bursts 170px posture-shattering wave + +1 Iai charge!
    const blastR = 170;
    state.audio?.playGuardBreak?.();
    state.vfx?.spawnShockwave?.(attacker.x, attacker.y, blastR, '#c49133', 6.8);
    state.vfx?.spawnFloatingText?.(attacker.x, attacker.y - 62, '连弹破阵!', '#c49133', 1.42);
    addScreenShake(state, 11.5);
    postureDmg = attacker.maxPosture || 60;
    player.iaiCharges = Math.min(player.iaiMaxCharges || 2, (player.iaiCharges || 0) + 1);
    if (player.iaiCharges >= (player.iaiMaxCharges || 2)) player.iaiCooldownTimer = 0;

    const others = getAllTargets(state);
    for (let i = 0; i < others.length; i++) {
      const o = others[i];
      if (!o || o === attacker || o.dead) continue;
      if (dist(attacker.x, attacker.y, o.x, o.y) <= blastR + (o.radius || 22)) {
        applyPostureDamage(state, o, o.maxPosture || 60, 'duelist_chain');
        damageEnemy(state, o, Math.max(16, Math.round((o.maxHp || 80) * 0.14)), {
          isProc: true,
          ignoreArmor: true,
          hitstop: 0,
          knockback: 220,
          angle: angleTo(attacker.x, attacker.y, o.x, o.y)
        });
      }
    }
    attacker.vx = Math.cos(angle) * 280;
    attacker.vy = Math.sin(angle) * 280;
    attacker.stunnedTimer = Math.max(attacker.stunnedTimer || 0, 1.15);
    attacker.state = 'recover';
    attacker.stateTimer = 0.9;
  } else if (attacker.isBoss && attacker.bossId === 'kyogetsu' && attacker._hadParryChain && (attacker.shuraDepth || 0) >= 1) {
    attacker._hadParryChain = false;
    attacker.shuraBreakVulnTimer = 3.2;
    attacker.vulnerableTimer = Math.max(attacker.vulnerableTimer || 0, 3.2);
    attacker.stunnedTimer = Math.max(attacker.stunnedTimer || 0, 3.2);
    postureDmg = attacker.maxPosture || 240;
    state.vfx?.spawnShockwave?.(attacker.x, attacker.y, 240, '#c49133', 7.4);
    state.vfx?.spawnFloatingText?.(attacker.x, attacker.y - 74, '天镜崩裂!', '#c49133', 1.48);
    addScreenShake(state, 13.5);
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
    if ((attacker.shuraDepth || 0) >= 1 && Array.isArray(state.projectiles)) {
      let converted = 0;
      for (let i = 0; i < state.projectiles.length; i++) {
        const p = state.projectiles[i];
        if (!p || p.dead || p.fromPlayer) continue;
        p.fromPlayer = true;
        p.reflected = true;
        p.homing = true;
        p.kind = 'petal';
        p.type = 'petal';
        p.color = '#d46c92';
        const spd = Math.max(420, Math.hypot(p.vx || 0, p.vy || 0) * 1.35);
        const ta = angleTo(p.x, p.y, attacker.x, attacker.y);
        p.vx = Math.cos(ta) * spd;
        p.vy = Math.sin(ta) * spd;
        p.angle = ta;
        p.damage = Math.max(22, Math.round((p.damage || 18) * 1.75));
        p.life = Math.max(p.life || 1.5, 2.8);
        p.hitIds = new Set();
        converted += 1;
      }
      state.vfx?.spawnFloatingText?.(
        attacker.x,
        attacker.y - 72,
        converted > 0 ? `万伞倒戈 x${converted}!` : '识破幻影!',
        '#2c7a62',
        1.36
      );
    } else {
      state.vfx?.spawnFloatingText?.(attacker.x, attacker.y - 68, '识破幻影!', '#2f7a56', 1.28);
    }
  } else {
    attacker._hadParryChain = false;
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
  player.perfectDodgeBuffTimer = 1.2;

  const weapon = getWeaponForPlayer(player);
  if (weapon.stats.chargeIai) {
    player.swordIntent = Math.min(player.maxSwordIntent || 5, (player.swordIntent || 0) + 1.0);
  }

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
  let mirrorShatteredNow = false;
  let mirrorCrackedNow = false;
  let vanguardBrokenNow = false;
  const crimsonRes2 = getResonanceTier(state, 'crimson') >= 2;
  const rockLv = getPerkLevel(state, 'rock_breaker');
  const execLv = getPerkLevel(state, 'execute_rift');

  if (opts.isExecution && typeof opts.exactDamage === 'number') {
    dmg = opts.exactDamage;
    crit = true;
  } else {
    if (!opts.isProc) {
      if (!crit && Math.random() < dmgStats.critChance) crit = true;
      if (crit) dmg *= dmgStats.critMult;
    }

    // Posture-broken enemies take massive crit vulnerability (1.65x; Heavy Res3 or Kyogetsu Shura break 2.0x!)
    const heavyRes3 = getResonanceTier(state, 'heavy') >= 3;
    if ((enemy.shuraBreakVulnTimer || 0) > 0) {
      dmg *= 2.0;
      crit = true;
    } else if ((enemy.postureBrokenTimer || 0) > 0) {
      dmg *= (opts.isHeavy && heavyRes3) ? 2.0 : 1.65;
      crit = true;
    }

    // Crimson Resonance 2: +22% damage against targets with crimsonMarks > 0
    if (crimsonRes2 && (enemy.crimsonMarks || 0) > 0 && !opts.isCrimsonBurst) {
      dmg *= 1.22;
    }

    // Crimson Mark / Tether-snap / Vanguard-break vulnerability
    if ((enemy.vulnerableTimer || 0) > 0 && (enemy.shuraBreakVulnTimer || 0) <= 0) {
      dmg *= 1.20;
    }

    // Execute Rift bonus against bosses
    if (execLv > 0 && enemy.isBoss) {
      dmg *= execLv >= 2 ? 1.25 : 1.15;
    }

    // Rock Breaker Lv.3 bonus against armored / shielded / samurai
    if (rockLv >= 3 && (hasAffix(enemy, 'armored') || hasAffix(enemy, 'vanguard') || enemy.type === 'samurai')) {
      dmg *= 1.28;
    }

    // Armored elite affix damage reduction (unless ignored)
    if (!opts.ignoreArmor && hasAffix(enemy, 'armored') && !opts.isHeavy) {
      dmg *= 0.78;
    }

    // Tether link damage reduction (35% while tether caster is still alive)
    if (!opts.ignoreArmor && !opts.isExecution && enemy.tetherProtectedBy) {
      const caster = findLivingEnemyById(state, enemy.tetherProtectedBy);
      if (caster && !caster.dead) {
        dmg *= 0.65;
      } else {
        enemy.tetherProtectedBy = null;
      }
    }

    // Mirror affix shield interaction
    if ((enemy.mirrorShields || 0) > 0) {
      if (opts.isReflected || opts.shatterShields) {
        enemy.mirrorShields = 0;
        mirrorShatteredNow = true;
        dmg *= 1.60;
        crit = true;
      } else if (!opts.isExecution) {
        if (opts.isHeavy || opts.isChargedHeavy || opts.isIai || opts.isDelayedCut) {
          enemy.mirrorShields = Math.max(0, enemy.mirrorShields - 1);
          mirrorCrackedNow = true;
          dmg *= enemy.mirrorShields > 0 ? 0.85 : 1.0;
        } else {
          dmg *= 0.55;
        }
      }
    }

    // Vanguard golden super-armor shield (absorbs 65% light damage; heavy/Iai/wall-slam shred 3x shield)
    if ((enemy.vanguardShield || 0) > 0 && !opts.isExecution) {
      const isStrongBreak = Boolean(opts.isChargedHeavy || opts.isIai || opts.isDelayedCut || opts.isWallSlam || opts.shatterShields);
      const shieldDmg = opts.shatterShields
        ? enemy.vanguardShield
        : Math.round(rawDmg * (isStrongBreak ? 3.0 : (opts.isHeavy ? 1.8 : 0.65)));
      if (enemy.vanguardShield - shieldDmg <= 0) {
        enemy.vanguardShield = 0;
        vanguardBrokenNow = true;
      } else {
        enemy.vanguardShield -= shieldDmg;
        if (!isStrongBreak && !opts.isHeavy) {
          dmg *= 0.35;
        }
      }
    }

    // Frontal samurai shield reduction (computed in slash or passed via opts)
    if (opts.frontalBlock && !opts.ignoreFrontalBlock) {
      dmg *= rockLv >= 3 ? 0.75 : 0.55;
    }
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

  // Interactive affix feedback triggered by this hit
  if (mirrorShatteredNow) {
    state.audio?.playGuardBreak?.();
    state.vfx?.spawnShockwave?.(enemy.x, enemy.y, 128, '#2c7a62', 6.0);
    state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - (enemy.radius || 22) - 34, '镜碎破势!', '#2c7a62', 1.34);
    applyPostureDamage(state, enemy, Math.round((enemy.maxPosture || 60) * 1.2), 'mirror_shatter');
  } else if (mirrorCrackedNow) {
    state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - (enemy.radius || 22) - 28, enemy.mirrorShields > 0 ? '镜裂!' : '镜碎!', '#2c7a62', 1.15);
    state.vfx?.spawnHitSparks?.(enemy.x, enemy.y, hitAngle, 8, '#a8e4cf', true);
  }
  if (vanguardBrokenNow) {
    triggerVanguardBreak(state, enemy, hitAngle);
  }

  // Interruptible Thunderbound / Shura Monk channel
  if (
    enemy.hp > 0 &&
    (enemy.channelTimer || 0) > 0 &&
    (opts.isHeavy || opts.isChargedHeavy || opts.isIai || opts.isDelayedCut || opts.isReflected)
  ) {
    interruptEnemyChannel(state, enemy, '破法反雷!');
  }

  // Frenzied threshold check (<55% HP triggers crimson aura)
  if (!enemy.isBoss && enemy.hp > 0 && !enemy.enraged && hasAffix(enemy, 'frenzied') && enemy.hp <= enemy.maxHp * 0.55) {
    enemy.enraged = true;
    state.vfx?.spawnShockwave?.(enemy.x, enemy.y, 92, '#dc4a4a', 4.6);
    state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - (enemy.radius || 22) - 30, '修罗狂化!', '#c83e3b', 1.24);
  }

  // Ninja decoy pops on 1 hit for extra combo
  if (enemy.isDecoy && enemy.hp <= 0) {
    bumpCombo(state, 1);
    state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - 30, '识破分身 +2', '#3b6ea8', 1.08);
  }

  // Kick fuse-lit bomber away into crowd instead of blowing up in player's face
  let kickedThisHit = false;
  if (
    enemy.type === 'bomber' &&
    enemy.state === 'fuse_windup' &&
    (opts.isHeavy || opts.isChargedHeavy || opts.isDashThrust)
  ) {
    kickedThisHit = true;
    enemy.state = 'kicked';
    enemy.stateTimer = 0.34;
    enemy.vx = Math.cos(hitAngle) * 960;
    enemy.vy = Math.sin(hitAngle) * 960;
    enemy.kickedByPlayer = true;
    enemy.hp = Math.max(1, enemy.hp);
    state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - 36, '踢飞!', '#e8a934', 1.18);
  }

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

  // Knockback impulse (with Wall Slam scaling; active vanguard shield resists light knockback)
  if (!kickedThisHit && (opts.knockback || 0) > 0 && !enemy.isBoss) {
    const hasLightArmor = (enemy.vanguardShield || 0) > 0 && !opts.isHeavy && !opts.isChargedHeavy && !opts.isIai;
    if (!hasLightArmor) {
      const wallLv = getPerkLevel(state, 'wall_slam');
      const windLv = getPerkLevel(state, 'wind_pressure');
      let kb = opts.knockback;
      if (opts.isHeavy && wallLv > 0) kb *= wallLv >= 2 ? 1.55 : 1.35;
      if (opts.isHeavy && windLv >= 3) kb *= 2.0;
      enemy.vx = (enemy.vx || 0) + Math.cos(hitAngle) * kb;
      enemy.vy = (enemy.vy || 0) + Math.sin(hitAngle) * kb;
    }
  }

  // Phantom affix: every 3 direct hits (3.2s CD), blink behind/beside player into parryable ambush
  if (
    !enemy.dead &&
    enemy.hp > 0 &&
    !enemy.isBoss &&
    hasAffix(enemy, 'phantom') &&
    (enemy.postureBrokenTimer || 0) <= 0 &&
    (enemy.phantomCd || 0) <= 0 &&
    enemy.state !== 'phantom_ambush_windup' &&
    (!opts.isProc || opts.isIai || opts.isDelayedCut) &&
    player
  ) {
    enemy.phantomHitCount = (enemy.phantomHitCount || 0) + 1;
    if (enemy.phantomHitCount >= 3) {
      enemy.phantomHitCount = 0;
      enemy.phantomCd = 3.2;
      const oldX = enemy.x;
      const oldY = enemy.y;
      const backA = (player.aimAngle ?? ((player.facing || 1) >= 0 ? 0 : Math.PI)) + Math.PI + rand(-0.45, 0.45);
      const pad = ARENA.MARGIN + 38;
      const bx = clamp(player.x + Math.cos(backA) * 98, pad, ARENA.W - pad);
      const by = clamp(player.y + Math.sin(backA) * 98, pad, ARENA.H - pad);
      enemy.phantomTrail = { x1: oldX, y1: oldY, x2: bx, y2: by, timer: 0.48, maxTimer: 0.48 };
      enemy.x = bx;
      enemy.y = by;
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.aimAngle = angleTo(bx, by, player.x, player.y);
      enemy.facing = Math.cos(enemy.aimAngle) >= 0 ? 1 : -1;
      enemy.state = 'phantom_ambush_windup';
      enemy.stateTimer = 0.56;
      enemy._currentWindupDur = 0.56;
      enemy.parryable = true;
      enemy.parryWindowActive = false;
      enemy.parryRingProgress = 0.05;
      state.audio?.playWhoosh?.(1);
      state.vfx?.spawnAfterimage?.(oldX, oldY, enemy.facing, '#3b6ea8', 0);
      state.vfx?.spawnFloatingText?.(bx, by - 42, '残影突袭!', '#3b6ea8', 1.2);
    }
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

  // Execute Rift & Crimson Res2 instant kill check (non-bosses)
  if (!enemy.isBoss && !enemy.isDummy && enemy.hp > 0 && (!opts.isProc || opts.isDelayedCut) && !opts.isExecution && !kickedThisHit) {
    if (execLv > 0) {
      const baseThresh = [0, 0.16, 0.22, 0.28][execLv] + (crimsonRes2 ? 0.05 : 0);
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
    } else if (crimsonRes2 && !enemy.eliteAffix && enemy.hp / enemy.maxHp <= 0.08) {
      enemy.hp = 0;
      state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - 44, '绯斩!', '#c94c7a', 1.24);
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

    // Tether caster death snaps all linked bonds and backfires on allies
    if (hasAffix(enemy, 'tether') && Array.isArray(enemy.tetherTargets) && enemy.tetherTargets.length > 0) {
      triggerTetherSnap(state, enemy, enemy.tetherTargets.slice(), 'death');
    }

    // Volatile death ring (or Crimson Pyre edict on fallen elites)
    if (!enemy._volatileDeathDropped && (hasAffix(enemy, 'volatile') || (hasShuraEdict(state, 'edict_crimson_pyre') && enemy.eliteAffix))) {
      enemy._volatileDeathDropped = true;
      spawnVolatileRing(state, enemy.x, enemy.y, {
        damage: Math.round((enemy.damage || 20) * 1.25),
        ownerId: enemy.id
      });
    }

    // Relentless Tide edict: rapid kills grant +12% movement speed burst
    if (hasShuraEdict(state, 'edict_relentless_tide') && player && !enemy.isDecoy) {
      player.tideSpeedTimer = 2.2;
    }

    // Dew Blade heal on kill
    if (dewLv > 0) {
      const amt = [0, 3, 5, 7][dewLv];
      healPlayer(state, amt, dewLv >= 3);
    }

    // Crimson Resonance 3: killing a marked/bleeding enemy bursts 115px crimson lotus + infects + heals 3 HP (0.6s CD, max 8/room)
    if (
      getResonanceTier(state, 'crimson') >= 3 &&
      ((enemy.crimsonMarks || 0) > 0 || enemy.wasRecentlyMarked || (enemy.bleedTimer || 0) > 0)
    ) {
      state.vfx?.spawnShockwave?.(enemy.x, enemy.y, 115, '#c94c7a', 5.2);
      if (player && (player.crimsonRes3Cd || 0) <= 0 && (player.crimsonRes3KillsThisRoom || 0) < 8) {
        healPlayer(state, 3, false);
        player.crimsonRes3Cd = 0.6;
        player.crimsonRes3KillsThisRoom = (player.crimsonRes3KillsThisRoom || 0) + 1;
      }
      const others = getAllTargets(state);
      for (let i = 0; i < others.length; i++) {
        const o = others[i];
        if (o === enemy || o.dead) continue;
        if (dist(enemy.x, enemy.y, o.x, o.y) <= 115) {
          o.crimsonMarks = (o.crimsonMarks || 0) + 1;
          o.wasRecentlyMarked = true;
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
    if (
      t.type === 'samurai' &&
      !isHeavy &&
      !opts.ignoreFrontalBlock &&
      (t.postureBrokenTimer || 0) <= 0 &&
      !opts.isProc
    ) {
      const fAngle = (t.facing || 1) >= 0 ? 0 : Math.PI;
      const toAttacker = angleTo(t.x, t.y, ox, oy);
      if (Math.abs(angleDiff(fAngle, toAttacker)) < 1.05) {
        frontalBlock = true;
      }
    }

    const res = damageEnemy(state, t, rawDmg, {
      isHeavy,
      isChargedHeavy: Boolean(opts.isChargedHeavy),
      isDashThrust: Boolean(opts.isDashThrust),
      ignoreArmor: Boolean(opts.ignoreArmor),
      ignoreFrontalBlock: Boolean(opts.ignoreFrontalBlock),
      forceCrit: Boolean(opts.forceCrit),
      angle: slashDiagAngle,
      knockback: opts.knockback ?? (isHeavy ? 260 : 120),
      isSlash: !opts.isProc,
      isProc: Boolean(opts.isProc),
      applyMark: Boolean(opts.applyMark),
      frontalBlock,
      postureMult: opts.postureMult ?? 1.0,
      postureFlat: opts.postureFlat ?? 0,
      hitstop: opts.hitstop ?? 0,
      multiHitIndex
    });
    if (
      opts.interruptEnemy &&
      !t.isBoss &&
      !t.dead &&
      t.state !== 'kicked' &&
      (t.vanguardShield || 0) <= 0 &&
      (t.postureBrokenTimer || 0) <= 0
    ) {
      t.parryable = false;
      t.parryWindowActive = false;
      t.parryRingProgress = 0;
      t.stunnedTimer = Math.max(t.stunnedTimer || 0, 0.35);
      if (t.state === 'windup' || t.state === 'attack' || t.state === 'charge') {
        t.state = 'recover';
        t.stateTimer = 0.35;
      }
    }
    multiHitIndex += 1;
    hitTargets.push({ target: t, res });
  }

  // Interactive Shura Beacons hit check
  if (Array.isArray(state.shuraBeacons)) {
    for (let i = state.shuraBeacons.length - 1; i >= 0; i--) {
      const b = state.shuraBeacons[i];
      if (!b || b.broken || b.destroyed) continue;
      if (sectorHitTest(ox, oy, aimAngle, halfSpan, radius, b.x, b.y, b.radius || 26)) {
        damageShuraBeacon(state, b, rawDmg, {
          isHeavy,
          isChargedHeavy: Boolean(opts.isChargedHeavy),
          isIai: Boolean(opts.isIai),
          angle: slashDiagAngle
        });
      }
    }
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

export function performPlayerSlash(state, isHeavyOverride = false, slashOpts = {}) {
  ensureCombatArrays(state);
  const player = state && state.player;
  if (!player || player.dead) return { hitCount: 0, parried: false, deflected: 0 };

  const isChargedHeavy = Boolean(slashOpts.isChargedHeavy);
  const isEdgePress = slashOpts.isEdgePress !== undefined ? Boolean(slashOpts.isEdgePress) : true;
  player.parryActiveTimer = isEdgePress ? (COMBAT_PHYSICS.PLAYER_PARRY_FRAMES_SEC ?? 0.12) : 0;

  const weapon = getWeaponForPlayer(player);
  const ws = weapon.stats;
  const pal = weapon.palette;

  const comboCount = ws.comboCount || 3;
  const heavyIdx = ws.heavyStepIndex ?? (comboCount - 1);
  if ((player.comboTimer || 0) <= 0) {
    player.comboStep = 0;
  }

  const step = player.comboStep % comboCount;
  const isHeavy = Boolean(isHeavyOverride || isChargedHeavy || step === heavyIdx);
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
  const windRes2Active = getResonanceTier(state, 'wind') >= 2;
  let cd = ws.attackCooldown || 0.24;
  if (windPressLv > 0) cd *= 1 - [0, 0.08, 0.14, 0.20][windPressLv];
  if (swallowLv > 0 && (state.swallowStacks || 0) > 0) {
    const perStack = swallowLv >= 2 ? 0.06 : 0.05;
    cd /= 1 + state.swallowStacks * perStack;
  }
  if (mindsEyeLv >= 2 && (player.mindsEyeTimer || 0) > 0) cd /= 1.15;
  if (windRes2Active) cd /= 1.10;
  player.attackCd = Math.max(0.095, cd);

  // Vector-coupled lunge impulse (scales by live movement vector vs aimAngle)
  const windRes2 = windRes2Active ? 1.18 : 1.0;
  const baseLunge = isHeavy ? COMBAT_PHYSICS.LUNGE_SPEED_HEAVY : COMBAT_PHYSICS.LUNGE_SPEED_LIGHT;
  const rawLunge = clamp(baseLunge * (ws.lungeMult || 1.0) * windRes2, 240, 480);
  const mx = player.moveInputX || 0;
  const my = player.moveInputY || 0;
  const mLen = Math.hypot(mx, my);
  let lungeScale = 0.55;
  if (mLen >= 0.1) {
    const dot = (mx / mLen) * Math.cos(aimAngle) + (my / mLen) * Math.sin(aimAngle);
    if (dot >= 0.20) lungeScale = 1.0;
    else if (dot > -0.25) lungeScale = 0.42;
    else lungeScale = -0.18;
  }
  player.lungeVx = Math.cos(aimAngle) * rawLunge * lungeScale;
  player.lungeVy = Math.sin(aimAngle) * rawLunge * lungeScale;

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
  if (windRes2Active) radius *= 1.18;
  if (isChargedHeavy) radius *= 1.18;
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
    fillStyle: isChargedHeavy ? 'rgba(255, 224, 150, 0.94)' : (isHeavy ? pal.slashFillHeavy : pal.slashFillLight),
    edgeStroke: isChargedHeavy ? '#d9532f' : (isHeavy ? pal.slashEdgeHeavy : pal.slashEdgeLight),
    dur: slashDur
  });
  if (isChargedHeavy) {
    state.vfx?.spawnShockwave?.(player.x, player.y, 58, '#e8a934', 3.4);
    state.vfx?.spawnFloatingText?.(
      player.x + Math.cos(aimAngle) * 42,
      player.y + Math.sin(aimAngle) * 42 - 34,
      '破甲斩!',
      '#d9532f',
      1.24
    );
  }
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
      const reflectable = (
        p.kind === 'talisman' ||
        p.kind === 'feather' ||
        p.kind === 'mirror_shard' ||
        p.kind === 'bomb' ||
        p.kind === 'petal' ||
        p.kind === 'crimson_orb' ||
        p.kind === 'wind_crescent'
      );
      deflected += 1;
      if (reflectable) {
        p.fromPlayer = true;
        p.reflected = true;
        p.life = Math.max(p.life || 1.5, 2.4);
        const edictMirror = hasShuraEdict(state, 'edict_mirror_court');
        let speed = Math.max(360, Math.hypot(p.vx || 0, p.vy || 0) * 1.55);
        if (edictMirror) speed *= 1.35;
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
        if (p.kind === 'bomb') {
          p.vz = 180;
          p.blastRadius = Math.max(p.blastRadius || 0, 88);
        } else if (p.kind === 'crimson_orb') {
          p.blastRadius = Math.max(p.blastRadius || 0, 85);
        }

        const reflectMult = mirrorLv > 0 ? [1, 1.8, 2.4, 3.2][mirrorLv] : 1.5;
        p.damage = Math.max(20, Math.round((p.damage || 16) * reflectMult));
        p.homing = mirrorLv > 0 || p.kind === 'crimson_orb' || p.fromMirrorCaster;
        p.mirrorLv = mirrorLv;
        p.shatterShields = Boolean(edictMirror || p.fromMirrorCaster);
        p.pierce = mirrorLv >= 3 ? 3 : 0;
        p.hitIds = new Set();
        p.blastRadius = Math.max(p.blastRadius || 0, mirrorLv >= 2 ? 78 : 0);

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
          const boltDmg = Math.round(dmgStats.baseDamage * 0.95);
          state.vfx?.spawnLightning?.(nearest.x - 16, nearest.y - 240, nearest.x, nearest.y, '#2f9ed6');
          state.vfx?.spawnLightning?.(nearest.x + 20, nearest.y - 225, nearest.x, nearest.y, '#62c4f5');
          damageEnemy(state, nearest, boltDmg, { isProc: true, ignoreArmor: true, hitstop: 0, postureFlat: 18 });
          triggerThunderChain(state, nearest, boltDmg, 2, 18);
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

  // B. Sekiro-style Parry check FIRST (edge presses only; held auto-combo cannot parry!)
  const parriedSet = new Set();
  if (isEdgePress) {
    const parryBounds = getParryWindowBounds(state);
    const allTargets = getAllTargets(state);
    for (let i = 0; i < allTargets.length; i++) {
      const t = allTargets[i];
      if (!t.parryable) continue;
      const p = t.parryRingProgress || 0;
      const inWindow = t.parryWindowActive === true || (p >= parryBounds.min && p <= parryBounds.max);
      if (!inWindow) continue;
      const reach = radius + (t.radius || 24) + 38;
      const inRange = dist(player.x, player.y, t.x, t.y) <= reach;
      const inArc = sectorHitTest(player.x, player.y, aimAngle, Math.min(Math.PI, halfSpan + 0.6), reach, t.x, t.y, t.radius || 24);
      if (inRange && inArc) {
        triggerParrySuccess(state, t);
        parriedSet.add(t);
      }
    }
  }

  // C. Enemy & Boss hits (WHIFF = strictly 0 hitstop!)
  const dmgStats = getPlayerDamageStats(state, { isHeavy });
  const rawDmg = isChargedHeavy
    ? dmgStats.baseDamage * 1.68
    : (isHeavy ? dmgStats.baseDamage * 1.38 : dmgStats.baseDamage);
  const hitstopAmt = isHeavy ? COMBAT_PHYSICS.HITSTOP_HEAVY : COMBAT_PHYSICS.HITSTOP_LIGHT;
  const lightKb = windPressLv > 0 ? 115 : 68;
  const hits = executeSlashAreaHit(state, player.x, player.y, aimAngle, radius, halfSpan, rawDmg, {
    isHeavy,
    isChargedHeavy,
    ignoreArmor: isChargedHeavy,
    ignoreFrontalBlock: isChargedHeavy,
    interruptEnemy: isChargedHeavy,
    dir,
    skipSet: parriedSet,
    hitstop: hitstopAmt,
    knockback: isHeavy ? 270 : lightKb,
    postureMult: isChargedHeavy ? 2.2 : 1.0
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

export function findExecutableTarget(state, maxRange = 145) {
  const player = state && state.player;
  if (!player) return null;
  const targets = getAllTargets(state);
  let best = null;
  let bestD = maxRange;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t || t.dead || t.isDummy || (t.postureBrokenTimer || 0) <= 0) continue;
    const d = dist(player.x, player.y, t.x, t.y);
    if (d <= bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

export function sweepIaiSegmentCut(state, x1, y1, x2, y2, aimAngle = 0, isFullIntent = false) {
  if (!state) return 0;
  ensureCombatArrays(state);
  const pad = isFullIntent ? 64 : COMBAT_PHYSICS.IAI_HIT_RADIUS_PAD;
  let cutCount = 0;

  for (let i = 0; i < state.projectiles.length; i++) {
    const p = state.projectiles[i];
    if (!p || p.dead || p.fromPlayer) continue;
    const seg = pointToSegmentDist(p.x, p.y, x1, y1, x2, y2);
    if (seg.dist <= pad + (p.radius || 12)) {
      p.dead = true;
      cutCount += 1;
      state.audio?.playDeflectTalisman?.();
      state.vfx?.spawnCutLine?.(p.x, p.y, aimAngle + 0.55, isFullIntent ? 82 : 56, isFullIntent ? '#dc2626' : '#ffffff', isFullIntent ? 3.8 : 3.0);
      state.vfx?.spawnHitSparks?.(p.x, p.y, aimAngle, isFullIntent ? 8 : 5, '#e2e8f0', isFullIntent);
      bumpCombo(state, 1);
    }
  }

  for (let i = 0; i < state.props.length; i++) {
    const prop = state.props[i];
    if (!prop || prop.broken || prop.destroyed || prop.type === 'dummy') continue;
    const seg = pointToSegmentDist(prop.x, prop.y, x1, y1, x2, y2);
    if (seg.dist <= pad + (prop.radius || 22)) {
      damageProp(state, prop, 999, { isHeavy: true, isIai: true, angle: aimAngle });
    }
  }

  for (let i = state.shuraBeacons.length - 1; i >= 0; i--) {
    const b = state.shuraBeacons[i];
    if (!b || b.broken || b.destroyed) continue;
    const seg = pointToSegmentDist(b.x, b.y, x1, y1, x2, y2);
    if (seg.dist <= pad + (b.radius || 26)) {
      damageShuraBeacon(state, b, 999, { isHeavy: true, isIai: true, angle: aimAngle });
    }
  }

  return cutCount;
}

export function performDashThrustSlash(state) {
  ensureCombatArrays(state);
  const player = state && state.player;
  if (!player || player.dead) return { ok: false, hitCount: 0 };

  const weapon = getWeaponForPlayer(player);
  const ws = weapon.stats;
  const pal = weapon.palette;
  const aimAngle = player.aimAngle ?? ((player.facing || 1) >= 0 ? 0 : Math.PI);
  const startX = player.x;
  const startY = player.y;
  const pad = ARENA.MARGIN + 22;

  player.dashTimer = 0;
  player.postDashWindow = 0;
  player.dashVx = 0;
  player.dashVy = 0;
  player.x = clamp(startX + Math.cos(aimAngle) * 105, pad, ARENA.W - pad);
  player.y = clamp(startY + Math.sin(aimAngle) * 105, pad, ARENA.H - pad);
  player.facing = Math.cos(aimAngle) >= -0.05 ? 1 : -1;
  player.activeSlashAngle = aimAngle;
  player.activeSlashTimer = 0.14;
  player.attackCd = Math.max(0.14, (ws.attackCooldown || 0.24) * 0.85);
  player.sx = 1.30;
  player.sy = 0.78;
  player.parryActiveTimer = 0;

  const hasDodgeBuff = (player.perfectDodgeBuffTimer || 0) > 0;
  if (hasDodgeBuff) player.perfectDodgeBuffTimer = 0;

  const radius = (ws.slashRadius || 118) * 1.28;
  const halfSpan = 0.82;
  const midX = (startX + player.x) * 0.5;
  const midY = (startY + player.y) * 0.5;

  state.audio?.playWhoosh?.(2);
  state.vfx?.spawnAfterimage?.(startX, startY, player.facing, pal.scarfColor || '#3b6ea8', player.bobY || 0);
  state.vfx?.spawnSlash?.({
    x: player.x,
    y: player.y,
    angle: aimAngle,
    dir: player.comboSide >= 0 ? 1 : -1,
    radius,
    heavy: false,
    halfSpan,
    fillStyle: hasDodgeBuff ? 'rgba(205, 240, 255, 0.94)' : (pal.slashFillHeavy || pal.slashFillLight),
    edgeStroke: hasDodgeBuff ? '#3b6ea8' : (pal.slashEdgeHeavy || pal.slashEdgeLight),
    dur: 0.14
  });

  const dmgStats = getPlayerDamageStats(state, { isHeavy: false });
  const hits = executeSlashAreaHit(state, midX, midY, aimAngle, radius, halfSpan, dmgStats.baseDamage * 1.25, {
    isHeavy: false,
    isDashThrust: true,
    forceCrit: hasDodgeBuff,
    postureMult: 1.5,
    knockback: 180,
    hitstop: COMBAT_PHYSICS.HITSTOP_LIGHT
  });

  if (hits.length > 0) {
    player.comboStep = 1;
    player.comboTimer = COMBAT_PHYSICS.COMBO_RESET_SEC;
    if (hasDodgeBuff) {
      state.vfx?.spawnFloatingText?.(player.x, player.y - 44, '踏风会心!', '#3b6ea8', 1.22);
      if (player.iaiCharges < player.iaiMaxCharges) {
        const refund = (player.iaiMaxCooldown || ws.iaiCooldown || 4.8) * 0.35;
        player.iaiCooldownTimer = (player.iaiCooldownTimer || player.iaiMaxCooldown || 4.8) - refund;
        if (player.iaiCooldownTimer <= 0) {
          const overflow = -player.iaiCooldownTimer;
          player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
          player.iaiCooldownTimer = player.iaiCharges < player.iaiMaxCharges
            ? Math.max(0.05, (player.iaiMaxCooldown || ws.iaiCooldown || 4.8) - overflow)
            : 0;
        }
      }
    }
  }

  return { ok: true, hitCount: hits.length, usedPerfectDodgeBuff: hasDodgeBuff };
}

export function performRiposteSlash(state, target) {
  ensureCombatArrays(state);
  const player = state && state.player;
  if (!player || player.dead) return { ok: false, hitCount: 0 };

  player.riposteWindow = 0;
  player.riposteTarget = null;
  player.parryActiveTimer = 0;

  const weapon = getWeaponForPlayer(player);
  const ws = weapon.stats;
  const pad = ARENA.MARGIN + 22;
  let aimAngle = player.aimAngle ?? ((player.facing || 1) >= 0 ? 0 : Math.PI);
  const hasTarget = Boolean(target && !target.dead && dist(player.x, player.y, target.x, target.y) <= 175);

  if (hasTarget) {
    const fromT = angleTo(target.x, target.y, player.x, player.y);
    player.x = clamp(target.x + Math.cos(fromT) * 56, pad, ARENA.W - pad);
    player.y = clamp(target.y + Math.sin(fromT) * 56, pad, ARENA.H - pad);
    aimAngle = angleTo(player.x, player.y, target.x, target.y);
    player.aimAngle = aimAngle;
  }

  player.facing = Math.cos(aimAngle) >= -0.05 ? 1 : -1;
  player.activeSlashAngle = aimAngle;
  player.activeSlashTimer = 0.16;
  player.attackCd = Math.max(0.18, (ws.attackCooldown || 0.24) * 0.9);
  player.invulnTimer = Math.max(player.invulnTimer || 0, 0.22);
  player.sx = 1.32;
  player.sy = 0.78;

  const fxX = hasTarget ? target.x : (player.x + Math.cos(aimAngle) * 60);
  const fxY = hasTarget ? target.y : (player.y + Math.sin(aimAngle) * 60);
  state.audio?.playParryClang?.();
  state.vfx?.spawnCutLine?.(fxX, fxY, aimAngle + 0.55, 210, '#ffcf56', 5.6);
  state.vfx?.spawnCutLine?.(fxX, fxY, aimAngle - 0.55, 210, '#ffffff', 4.6);
  state.vfx?.spawnFloatingText?.(fxX, fxY - 46, '一闪!', '#c98a18', 1.38);

  const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
  const rawDmg = dmgStats.baseDamage * 1.85;
  let hitCount = 0;

  if (hasTarget) {
    damageEnemy(state, target, rawDmg, {
      isHeavy: true,
      forceCrit: true,
      ignoreArmor: true,
      ignoreFrontalBlock: true,
      postureFlat: 32,
      hitstop: 0.085,
      knockback: 220,
      angle: aimAngle,
      isSlash: true
    });
    hitCount = 1;
  } else {
    const hits = executeSlashAreaHit(state, player.x, player.y, aimAngle, (ws.slashRadius || 118) * 1.15, 1.24, rawDmg, {
      isHeavy: true,
      forceCrit: true,
      ignoreArmor: true,
      ignoreFrontalBlock: true,
      postureFlat: 32,
      hitstop: 0.085,
      knockback: 220
    });
    hitCount = hits.length;
  }

  return { ok: true, hitCount, target: hasTarget ? target : null };
}

export function performPlayerExecution(state, target) {
  ensureCombatArrays(state);
  const player = state && state.player;
  if (!player || player.dead || !target || target.dead) return { ok: false, dealt: 0, killed: false };

  const pad = ARENA.MARGIN + 22;
  const fromT = angleTo(target.x, target.y, player.x, player.y);
  player.x = clamp(target.x + Math.cos(fromT) * 52, pad, ARENA.W - pad);
  player.y = clamp(target.y + Math.sin(fromT) * 52, pad, ARENA.H - pad);

  const aimAngle = angleTo(player.x, player.y, target.x, target.y);
  player.aimAngle = aimAngle;
  player.facing = Math.cos(aimAngle) >= -0.05 ? 1 : -1;
  player.execTimer = 0.22;
  player.invulnTimer = Math.max(player.invulnTimer || 0, 0.32);
  player.parryActiveTimer = 0;
  player.isCharging = false;
  player.chargeTimer = 0;
  player.chargeHoldTime = 0;
  player.chargeReadySignaled = false;
  player.sx = 1.38;
  player.sy = 0.72;

  addHitstop(state, 0.11);
  if (typeof state.audio?.playExecutionSlash === 'function') {
    state.audio.playExecutionSlash();
  } else {
    state.audio?.playMeatCleave?.(true, 3);
  }
  state.vfx?.spawnCutLine?.(target.x, target.y, aimAngle + 0.62, 240, '#dc2626', 6.4);
  state.vfx?.spawnCutLine?.(target.x, target.y, aimAngle - 0.62, 240, '#ffffff', 5.0);
  state.vfx?.spawnShockwave?.(target.x, target.y, 160, '#dc2626', 6.2);
  state.vfx?.spawnFloatingText?.(target.x, target.y - 54, '断风处决!', '#dc2626', 1.48);
  addScreenShake(state, 13.5, aimAngle);

  const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
  const heavyBase = dmgStats.baseDamage * 1.38;
  let res;

  if (!target.isBoss && !target.eliteAffix && target.hp <= target.maxHp * 0.65) {
    const execDmg = Math.max(target.hp + 50, Math.round(heavyBase * 3.2));
    res = damageEnemy(state, target, execDmg, {
      isHeavy: true,
      isExecution: true,
      exactDamage: execDmg,
      forceCrit: true,
      ignoreArmor: true,
      ignoreFrontalBlock: true,
      isSlash: true,
      angle: aimAngle,
      hitstop: 0
    });
  } else if (!target.isBoss) {
    const execDmg = Math.round(heavyBase * 3.2);
    res = damageEnemy(state, target, execDmg, {
      isHeavy: true,
      forceCrit: true,
      ignoreArmor: true,
      ignoreFrontalBlock: true,
      isSlash: true,
      angle: aimAngle,
      hitstop: 0
    });
  } else {
    const rawBossExec = Math.round(heavyBase * 2.8 * dmgStats.critMult);
    const execDmg = Math.min(rawBossExec, Math.round(target.maxHp * 0.18));
    res = damageEnemy(state, target, execDmg, {
      isHeavy: true,
      isExecution: true,
      exactDamage: execDmg,
      forceCrit: true,
      ignoreArmor: true,
      ignoreFrontalBlock: true,
      isSlash: true,
      angle: aimAngle,
      hitstop: 0
    });
  }

  // Immediately reset target posture after execution
  target.postureBrokenTimer = 0;
  target.posture = 0;
  if (!target.dead) {
    target.state = target.isBoss ? 'idle' : 'recover';
    target.stateTimer = 0.45;
  }

  // Outward crowd control blast (160px radius, ~220px displacement impulse)
  const others = getAllTargets(state);
  for (let i = 0; i < others.length; i++) {
    const o = others[i];
    if (!o || o === target || o.dead || o.isBoss) continue;
    if (dist(target.x, target.y, o.x, o.y) <= 160 + (o.radius || 22)) {
      const a = angleTo(target.x, target.y, o.x, o.y);
      o.vx = (o.vx || 0) + Math.cos(a) * 680;
      o.vy = (o.vy || 0) + Math.sin(a) * 680;
      o.stunnedTimer = Math.max(o.stunnedTimer || 0, 0.45);
    }
  }

  // Restore 50% of Iai recharge progress (consumes 0 Iai charges)
  if (player.iaiCharges < player.iaiMaxCharges) {
    const refund = (player.iaiMaxCooldown || 4.8) * 0.50;
    player.iaiCooldownTimer = (player.iaiCooldownTimer || player.iaiMaxCooldown || 4.8) - refund;
    if (player.iaiCooldownTimer <= 0) {
      const overflow = -player.iaiCooldownTimer;
      player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
      player.iaiCooldownTimer = player.iaiCharges < player.iaiMaxCharges
        ? Math.max(0.05, (player.iaiMaxCooldown || 4.8) - overflow)
        : 0;
    }
  }

  return { ok: true, dealt: res.dealt, killed: res.killed, target };
}

export function performPlayerIai(state) {
  ensureCombatArrays(state);
  const player = state && state.player;
  if (!player || player.dead) return { ok: false };

  const weapon = getWeaponForPlayer(player);
  const ws = weapon.stats;
  const pal = weapon.palette;
  const isFreeChainDash = (ws.iaiMultiDash || 1) >= 2 && (player.iaiChainWindow || 0) > 0 && (player.iaiChainCount || 0) < ws.iaiMultiDash;
  if (!isFreeChainDash && (player.iaiCharges || 0) <= 0) return { ok: false };
  if ((player.iaiTravelTimer || 0) > 0) return { ok: false };

  const aimAngle = player.aimAngle ?? ((player.facing || 1) >= 0 ? 0 : Math.PI);

  // Consume charge & manage Murasame 2-stage free chain window
  if (!isFreeChainDash) {
    player.iaiCharges -= 1;
    if ((player.iaiCooldownTimer || 0) <= 0) {
      player.iaiCooldownTimer = player.iaiMaxCooldown || ws.iaiCooldown;
    }
    if ((ws.iaiMultiDash || 1) >= 2) {
      player.iaiChainWindow = 0.85;
      player.iaiChainCount = 1;
    }
  } else {
    player.iaiChainCount = (player.iaiChainCount || 0) + 1;
    if (player.iaiChainCount >= ws.iaiMultiDash) {
      player.iaiChainWindow = 0;
      player.iaiChainCount = 0;
    }
  }
  const chainDmgMult = isFreeChainDash ? 0.85 : 1.0;

  const distMult = hasRelic(state, 'white_feather') ? 1.15 : 1.0;
  const dashDist = (ws.iaiDistance || 292) * distMult;
  const startX = player.x;
  const startY = player.y;
  const endX = clamp(startX + Math.cos(aimAngle) * dashDist, ARENA.MARGIN + 24, ARENA.W - ARENA.MARGIN - 24);
  const endY = clamp(startY + Math.sin(aimAngle) * dashDist, ARENA.MARGIN + 24, ARENA.H - ARENA.MARGIN - 24);

  // Compute Iai base damage (consuming Mumei Sword Intent while preserving 0.5 remainder!)
  const dmgStats = getPlayerDamageStats(state, { isHeavy: true });
  let intentMult = 1.0;
  let intentStacks = 0;
  let isFullIntent = false;
  if (ws.chargeIai) {
    const stacks = Math.floor(player.swordIntent || 0);
    if (stacks >= 1) {
      intentStacks = stacks;
      intentMult = 1 + stacks * 0.28;
      player.swordIntent = Math.max(0, Number((player.swordIntent - stacks).toFixed(4)));
      isFullIntent = stacks >= 5;
      state.vfx?.spawnFloatingText?.(
        endX,
        endY - 46,
        isFullIntent ? '倾意 · 断空!' : `倾意 x${stacks}!`,
        isFullIntent ? '#dc2626' : '#c98a18',
        isFullIntent ? 1.42 : 1.24
      );
    }
  }

  // Physical 3-stage travel setup (no instant teleport!)
  player.iaiStartX = startX;
  player.iaiStartY = startY;
  player.iaiEndX = endX;
  player.iaiEndY = endY;
  player.iaiTravelMax = 0.065;
  player.iaiTravelTimer = 0.065;
  player.iaiBrakeMax = 0.085;
  player.iaiBrakeTimer = 0;
  player._iaiSheathePlayed = false;
  player._iaiFullIntent = isFullIntent;
  player.iaiDashTimer = 0.15;
  player.invulnTimer = Math.max(player.invulnTimer || 0, 0.34);
  player.sheatheTimer = 0.42;
  player.guardGlintTimer = 0.28;
  player.parryActiveTimer = 0;
  player.facing = Math.cos(aimAngle) >= -0.05 ? 1 : -1;
  player.lungeVx = Math.cos(aimAngle) * 180;
  player.lungeVy = Math.sin(aimAngle) * 180;
  player.sx = 1.38;
  player.sy = 0.72;

  // VFX & audio
  state.audio?.playIaiDash?.();
  state.vfx?.spawnIaiRibbon?.(startX, startY, endX, endY, isFullIntent ? '#dc2626' : (pal.iaiColor || '#df4c6b'));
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
  addScreenShake(state, isFullIntent ? 8.5 : 5.2, aimAngle);

  // Immediately sweep projectiles & breakable props along dash path
  sweepIaiSegmentCut(state, startX, startY, endX, endY, aimAngle, isFullIntent);

  const bloodLv = getPerkLevel(state, 'blood_sakura_iai');
  const iaiBaseDmg = Math.round(dmgStats.baseDamage * (ws.iaiDamageMult || 1.85) * intentMult * chainDmgMult);
  const hitPad = isFullIntent ? 64 : COMBAT_PHYSICS.IAI_HIT_RADIUS_PAD;

  // Queue staggered delayed X-slashes along dash line
  const liveTargets = getAllTargets(state);
  const queued = queueIaiDelayedCuts(startX, startY, endX, endY, aimAngle, liveTargets, state.delayedCuts, {
    baseDamage: iaiBaseDmg,
    iaiColor: isFullIntent ? '#dc2626' : (pal.iaiColor || '#df4c6b'),
    bloodSakuraLv: bloodLv,
    hitPad
  });

  // Full 5-stack Sword Intent transformation: 60% posture shatter + 165px cross vacuum shockwave
  if (isFullIntent) {
    for (let i = 0; i < queued.length; i++) {
      const t = queued[i].enemy;
      if (t && !t.dead) {
        applyPostureDamage(state, t, Math.round((t.maxPosture || 60) * 0.60), 'iai');
      }
    }
    const vacRadius = 165;
    const vacDmg = Math.round(dmgStats.baseDamage * 1.15);
    addHitstop(state, 0.095);
    state.vfx?.spawnCutLine?.(endX, endY, aimAngle + Math.PI * 0.25, 230, '#dc2626', 6.2);
    state.vfx?.spawnCutLine?.(endX, endY, aimAngle - Math.PI * 0.25, 230, '#ffffff', 4.8);
    state.vfx?.spawnShockwave?.(endX, endY, vacRadius, '#dc2626', 6.5);
    const allT = getAllTargets(state);
    for (let i = 0; i < allT.length; i++) {
      const t = allT[i];
      if (!t || t.dead) continue;
      if (dist(endX, endY, t.x, t.y) <= vacRadius + (t.radius || 22)) {
        damageEnemy(state, t, vacDmg, {
          ignoreArmor: true,
          isProc: true,
          isIai: true,
          hitstop: 0,
          angle: angleTo(endX, endY, t.x, t.y)
        });
      }
    }
  }

  // Iai Resonance 3: refund on >=2 pierced OR broken Boss, AND spawn 4 radiating homing sakura petals
  if (getResonanceTier(state, 'iai') >= 3) {
    const hitBrokenBoss = queued.some((c) => c.enemy && c.enemy.isBoss && (c.enemy.postureBrokenTimer || 0) > 0);
    if (queued.length >= 2 || hitBrokenBoss) {
      player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
      if (player.iaiCharges >= player.iaiMaxCharges) player.iaiCooldownTimer = 0;
      state.vfx?.spawnFloatingText?.(endX, endY - 56, '残月返锋!', '#dc4a4a', 1.18);
    }
    for (let i = 0; i < 4; i++) {
      const a = aimAngle + (Math.PI * 2 * i) / 4;
      spawnHomingPetal(state, endX, endY, a, Math.round(dmgStats.baseDamage * 0.32), {
        color: pal.iaiColor || '#f48fb1'
      });
    }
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

  // Iai Talismans perk (+ Ink Resonance 3: 2 homing slow talismans & orbit sword hitCds reset)
  const talismanLv = getPerkLevel(state, 'iai_talismans');
  const inkRes3 = getResonanceTier(state, 'ink') >= 3;
  if (talismanLv > 0 || inkRes3) {
    const count = (talismanLv > 0 ? [0, 2, 3, 4][talismanLv] : 0) + (inkRes3 ? 2 : 0);
    const ratio = talismanLv >= 2 ? 0.58 : 0.42;
    const tDmg = Math.round(dmgStats.baseDamage * ratio * getInkDamageMult(state));
    for (let i = 0; i < count; i++) {
      const a = aimAngle + Math.PI + ((i - (count - 1) * 0.5) * 0.42);
      spawnInkTalisman(state, startX, startY, a, tDmg, {
        slowEnemy: talismanLv >= 1 || inkRes3,
        slowDur: inkRes3 ? 1.2 : 0,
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

  return { ok: true, hitCount: queued.length, startX, startY, endX, endY, isFullIntent, intentStacks, isFreeChainDash };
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
    if (iaiRes2) dmg *= 1.25;
    if (hasLacquer) dmg *= 1.25;
    if (bloodLv > 0) dmg *= 1 + [0, 0.20, 0.35, 0.55][bloodLv];

    if (player && !player._iaiSheathePlayed) {
      player._iaiSheathePlayed = true;
      state.audio?.playSheatheClick?.();
    }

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
  state.shuraBeacons = [];
  state.projectiles = [];
  state.swallowStacks = 0;
  state.swallowTimer = 0;
  state.attackCounter = 0;
  state.goldenFanTimer = 0;
  state.shuraTetherBonusTimer = 0;
  player.tideSpeedTimer = 0;

  const wbLv = getPerkLevel(state, 'wind_barrier');
  state.windBarrierCharges = wbLv > 0 ? 1 : 0;
  state.windBarrierTimer = 0;

  const taijiLv = getPerkLevel(state, 'taiji_array');
  state.taijiCooldown = taijiLv > 0 ? 2.5 : 0;

  // Starting shields from Unyielding Stance & Heavy Resonance 2
  const unyieldingLv = getPerkLevel(state, 'unyielding_stance');
  let startShield = 0;
  if (unyieldingLv >= 2) startShield += unyieldingLv >= 3 ? 35 : 20;
  if (getResonanceTier(state, 'heavy') >= 2) startShield += 15;
  if (startShield > 0) {
    player.shield = Math.max(player.shield || 0, startShield);
  }

  player.crimsonRes3KillsThisRoom = 0;
  player.crimsonRes3Cd = 0;
  player.thunderRefundCd = 0;
  player.riposteWindow = 0;
  player.riposteTarget = null;
  player.perfectDodgeBuffTimer = 0;
  player.isCharging = false;
  player.chargeTimer = 0;
  player.chargeHoldTime = 0;
  player.chargeReadySignaled = false;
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

  // Shura Tether bonus & Relentless Tide kill speed burst
  if ((state.shuraTetherBonusTimer || 0) > 0) {
    state.shuraTetherBonusTimer = Math.max(0, state.shuraTetherBonusTimer - dt);
  }
  if ((player.tideSpeedTimer || 0) > 0) {
    player.tideSpeedTimer = Math.max(0, player.tideSpeedTimer - dt);
    const mx = player.moveInputX || 0;
    const my = player.moveInputY || 0;
    const mLen = Math.hypot(mx, my);
    if (mLen > 0.1 && !player.dead && (player.iaiTravelTimer || 0) <= 0) {
      const pad = ARENA.MARGIN + 22;
      player.x = clamp(player.x + (mx / mLen) * 38 * dt, pad, ARENA.W - pad);
      player.y = clamp(player.y + (my / mLen) * 38 * dt, pad, ARENA.H - pad);
    }
  }

  // Interactive Shura Beacons
  updateShuraBeacons(state, dt, timeSec);

  // Ground hazard rings (monk thunder drum, Suiyu bamboo lance rings, volatile sakura rings)
  for (let i = state.hazardRings.length - 1; i >= 0; i--) {
    const hz = state.hazardRings[i];
    hz.timer -= dt;
    if (hz.timer <= 0 && !hz.triggered) {
      hz.triggered = true;
      state.hazardRings.splice(i, 1);

      state.audio?.playThunderStrike?.();
      state.vfx?.spawnShockwave?.(hz.x, hz.y, hz.radius, hz.color || '#d9534f', hz.friendlyFireEnemies ? 6.8 : 5.4);
      if (hz.kind === 'thunder') {
        state.vfx?.spawnLightning?.(hz.x + rand(-18, 18), hz.y - 260, hz.x, hz.y, hz.color || '#3b6ea8');
      } else {
        state.vfx?.spawnHitSparks?.(hz.x, hz.y, -Math.PI * 0.5, hz.friendlyFireEnemies ? 20 : 14, hz.color || '#67b279', true);
      }
      addScreenShake(state, hz.friendlyFireEnemies ? 9.5 : 5.0);

      if (dist(player.x, player.y, hz.x, hz.y) <= hz.radius + 12) {
        damagePlayer(state, hz.damage || 18, hz.x, hz.y);
      }

      if (hz.friendlyFireEnemies) {
        const eDmg = hz.enemyDamage || Math.round((hz.damage || 22) * 3);
        const targets = getAllTargets(state);
        for (let t = 0; t < targets.length; t++) {
          const en = targets[t];
          if (!en || en.dead || en.id === hz.ownerId) continue;
          if (dist(en.x, en.y, hz.x, hz.y) <= hz.radius + (en.radius || 22)) {
            state.vfx?.spawnFloatingText?.(en.x, en.y - (en.radius || 22) - 26, '业火反噬!', '#c93a5a', 1.24);
            damageEnemy(state, en, eDmg, {
              isProc: true,
              ignoreArmor: true,
              hitstop: 0,
              postureFlat: Math.round((en.maxPosture || 60) * 1.25),
              knockback: 280,
              angle: angleTo(hz.x, hz.y, en.x, en.y)
            });
          }
        }
      }
    }
  }

  void timeSec;
}
