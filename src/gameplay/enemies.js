/**
 * HAKUJU: Blade of Drifting Petals
 * Enemy catalog, factory, 8 distinct enemy AI behaviors + Dojo wooden dummy,
 * elite affixes, knockback/wall-slam physics, and unified projectile updates.
 */

import { ARENA, COMBAT_PHYSICS } from '../core/constants.js';
import {
  clamp,
  lerp,
  dist,
  angleTo,
  angleDiff,
  rand
} from '../core/math.js';
import {
  getAllTargets,
  getPerkLevel,
  getShuraDepth,
  hasShuraEdict,
  hasAffix as _hasAffix,
  damageEnemy,
  damagePlayer,
  damageProp,
  damageShuraBeacon,
  triggerTetherSnap,
  explodeBomber,
  triggerWallSlam,
  applyPostureDamage,
  triggerParrySuccess
} from './combat.js';

export function hasAffix(entity, affixId) {
  return _hasAffix(entity, affixId);
}

let _enemyIdCounter = 1;

export const ENEMY_CATALOG = {
  ronin: {
    id: 'ronin',
    type: 'ronin',
    name: '浪人',
    title: '流浪刀客',
    role: '近战突袭',
    iconGlyph: '浪',
    acts: [0, 1, 2],
    desc: '步履轻捷的失主武士，善于快速逼近挥出斜斩。',
    description: '步履轻捷的失主武士，善于快速逼近挥出斜斩。',
    lore: '流连于晨雾樱庭的落魄刀客，拔刃迅疾却难挡招架反击。',
    parryTip: '红环收缩过半时挥刀招架，即可一击破势。'
  },
  talisman: {
    id: 'talisman',
    type: 'talisman',
    name: '符咒术师',
    title: '阴阳纸符使',
    role: '远程法术',
    iconGlyph: '符',
    acts: [0, 1, 2],
    desc: '始终与玩家保持距离，投掷单发或三向扇形朱墨符箓。',
    description: '始终与玩家保持距离，投掷单发或三向扇形朱墨符箓。',
    lore: '借纸符御风驱敌的方士，其符箓最忌被精锐剑锋逆斩而返。',
    parryTip: '迎着飞来的纸符挥刀，可将其倍速斩返命中术师。'
  },
  samurai: {
    id: 'samurai',
    type: 'samurai',
    name: '重甲武士',
    title: '朱漆大铠侍',
    role: '重装坦克',
    iconGlyph: '甲',
    acts: [0, 1, 2],
    desc: '正面铠甲可大幅削减轻斩伤害，持大太刀蓄力下劈。',
    description: '正面铠甲可大幅削减轻斩伤害，持大太刀蓄力下劈。',
    lore: '身披厚重朱漆大铠的旧军精锐，唯有崩势与重斩能撼其根基。',
    parryTip: '正面轻斩会被减伤 45%，看准红环弹反劈击可瞬间破防。'
  },
  ninja: {
    id: 'ninja',
    type: 'ninja',
    name: '影忍',
    title: '青岚暗杀者',
    role: '机动刺客',
    iconGlyph: '影',
    acts: [1, 2],
    desc: '之字形高速游走切入侧翼，掷出手里剑并发动突刺奇袭。',
    description: '之字形高速游走切入侧翼，掷出手里剑并发动突刺奇袭。',
    lore: '潜行于翠岚竹影间的隐刃，攻势急促而脆于正面硬拼。',
    parryTip: '挥刀可击碎手里剑；突刺蓄势出现红环时及时招架。'
  },
  parasol: {
    id: 'parasol',
    type: 'parasol',
    name: '伞姬',
    title: '绯纸舞伞人',
    role: '弹幕防御',
    iconGlyph: '伞',
    acts: [1, 2],
    desc: '正面旋转油纸伞抵挡飞射物，周身绽放螺旋弹幕。',
    description: '正面旋转油纸伞抵挡飞射物，周身绽放螺旋弹幕。',
    lore: '执赤白番伞翩然起舞的巫女傀儡，伞面旋动间难透剑气。',
    parryTip: '居合穿背或贴身斩击绕开伞面，顺手将螺旋符箓斩返。'
  },
  monk: {
    id: 'monk',
    type: 'monk',
    name: '破戒僧',
    title: '雷鼓行脚僧',
    role: '范围控场',
    iconGlyph: '僧',
    acts: [2],
    desc: '远距擂响雷鼓，在玩家脚下召唤延迟落雷预警环。',
    description: '远距擂响雷鼓，在玩家脚下召唤延迟落雷预警环。',
    lore: '云海天坛旁的古寺行脚僧，鼓音落处晴昼生雷。',
    parryTip: '落雷环持续约 1.05 秒，及时踏步闪避或用居合切入斩杀。'
  },
  lancer: {
    id: 'lancer',
    type: 'lancer',
    name: '长枪足轻',
    title: '朱缨突阵枪',
    role: '直线冲锋',
    iconGlyph: '枪',
    acts: [0, 1, 2],
    desc: '拉出长条红线锁定目标后，以极高速度持枪突刺冲锋。',
    description: '拉出长条红线锁定目标后，以极高速度持枪突刺冲锋。',
    lore: '长枪如林的足轻突击手，起势直白却疾若惊弦。',
    parryTip: '冲刺红环收缩时横刀弹反，可令其失衡重摔破势。'
  },
  bomber: {
    id: 'bomber',
    type: 'bomber',
    name: '火筒手',
    title: '赤封爆酒狂',
    role: '自爆范围',
    iconGlyph: '炮',
    acts: [0, 1, 2],
    desc: '高举燃烧的封符酒坛狂奔迫近，碰撞或阵亡时剧烈炸裂。',
    description: '高举燃烧的封符酒坛狂奔迫近，碰撞或阵亡时剧烈炸裂。',
    lore: '怀抱烈酒火药坛的狂徒，爆炸威力不分敌我。',
    parryTip: '利用击退或居合将其轰入敌群中引爆，借力清场。'
  },
  dummy: {
    id: 'dummy',
    type: 'dummy',
    name: '木人桩',
    title: '道场演武木偶',
    role: '练习靶标',
    iconGlyph: '桩',
    acts: [],
    desc: '供道场演练连斩、居合与裂身手感的耐打木人桩。',
    description: '供道场演练连斩、居合与裂身手感的耐打木人桩。',
    lore: '晨雾道场中历久弥新的杉木草绳靶，绝不会真正倒下。',
    parryTip: '可尽情测试暴击、流派连招与居合延迟斩爆破。'
  }
};

const ENEMY_BASE_STATS = {
  ronin:    { hp: 82,  posture: 52,  speed: 172, damage: 13, radius: 22, atkCd: 1.55 },
  talisman: { hp: 64,  posture: 38,  speed: 118, damage: 14, radius: 20, atkCd: 2.35 },
  samurai:  { hp: 168, posture: 105, speed: 108, damage: 22, radius: 27, atkCd: 2.10 },
  ninja:    { hp: 78,  posture: 48,  speed: 225, damage: 15, radius: 19, atkCd: 1.75 },
  parasol:  { hp: 120, posture: 72,  speed: 112, damage: 15, radius: 24, atkCd: 2.75 },
  monk:     { hp: 112, posture: 64,  speed: 96,  damage: 20, radius: 24, atkCd: 2.85 },
  lancer:   { hp: 108, posture: 68,  speed: 142, damage: 19, radius: 23, atkCd: 2.30 },
  bomber:   { hp: 56,  posture: 30,  speed: 208, damage: 22, radius: 21, atkCd: 1.00 },
  dummy:    { hp: 9999, posture: 0,  speed: 0,   damage: 0,  radius: 26, atkCd: 99 }
};

export function spawnEnemy(type, x, y, actScale = 1, eliteAffix = null, opts = {}) {
  const safeType = ENEMY_BASE_STATS[type] ? type : 'ronin';
  const base = ENEMY_BASE_STATS[safeType];
  const meta = ENEMY_CATALOG[safeType];
  const scale = Math.max(0.5, actScale || 1);
  const shuraDepth = Math.max(0, Number(opts?.shuraDepth) || 0);
  const adaptivePressure = clamp(Number(opts?.adaptivePressure ?? 1.0) || 1.0, 0.75, 2.2);
  const isShuraHunter = Boolean(opts?.isShuraHunter);
  const secondaryAffix = (safeType !== 'dummy' && opts?.secondaryAffix && opts.secondaryAffix !== eliteAffix)
    ? opts.secondaryAffix
    : null;
  const tertiaryAffix = (
    safeType !== 'dummy' &&
    opts?.tertiaryAffix &&
    opts.tertiaryAffix !== eliteAffix &&
    opts.tertiaryAffix !== secondaryAffix
  )
    ? opts.tertiaryAffix
    : null;
  const activeEdicts = Array.isArray(opts?.activeEdicts) ? opts.activeEdicts : [];
  const hasEdict = (id) => activeEdicts.some((entry) => (typeof entry === 'string' ? entry === id : entry?.id === id));

  const affixes = [];
  if (safeType !== 'dummy' && eliteAffix) affixes.push(eliteAffix);
  if (secondaryAffix && !affixes.includes(secondaryAffix)) affixes.push(secondaryAffix);
  if (tertiaryAffix && !affixes.includes(tertiaryAffix)) affixes.push(tertiaryAffix);
  const tempAffixEntity = { eliteAffix: eliteAffix || null, secondaryAffix, tertiaryAffix, affixes };

  let maxHp = Math.round(base.hp * scale * (1 + Math.max(0, adaptivePressure - 1) * 0.42));
  let maxPosture = Math.round(base.posture * (0.62 + 0.38 * scale) * (1 + Math.max(0, adaptivePressure - 1) * 0.25));
  let speed = base.speed;
  let damage = Math.round(base.damage * (0.82 + 0.18 * scale) * (1 + Math.max(0, adaptivePressure - 1) * 0.22));
  let atkCd = base.atkCd;

  // Shura depth & adaptivePressure tempo scaling (up to +55% speed, down to 0.38x atkCd)
  if (safeType !== 'dummy' && (shuraDepth >= 1 || adaptivePressure > 1.05)) {
    speed *= Math.min(1.55, 1 + shuraDepth * 0.09 + Math.max(0, adaptivePressure - 1) * 0.35);
    atkCd *= Math.max(0.38, 1 - shuraDepth * 0.11 - Math.max(0, adaptivePressure - 1) * 0.28);
    if (shuraDepth >= 1) {
      maxPosture = Math.round(maxPosture * (1 + Math.min(0.50, shuraDepth * 0.10)));
    }
  }

  if (safeType !== 'dummy' && isShuraHunter) {
    maxHp = Math.round(maxHp * 1.20);
    maxPosture = Math.round(maxPosture * 1.18);
    speed *= 1.08;
    atkCd *= 0.88;
  }

  if (safeType !== 'dummy' && eliteAffix) {
    maxHp = Math.round(maxHp * 1.65);
    maxPosture = Math.round(maxPosture * 1.45);
    damage = Math.round(damage * 1.2);
    if (secondaryAffix) {
      maxHp = Math.round(maxHp * 1.22);
      maxPosture = Math.round(maxPosture * 1.18);
      damage = Math.round(damage * 1.1);
    }
    if (tertiaryAffix) {
      maxHp = Math.round(maxHp * 1.16);
      maxPosture = Math.round(maxPosture * 1.16);
      damage = Math.round(damage * 1.08);
      atkCd *= 0.90;
    }
    if (hasAffix(tempAffixEntity, 'swift')) {
      speed *= 1.28;
      atkCd *= 0.78;
    }
    if (hasAffix(tempAffixEntity, 'armored')) {
      maxHp = Math.round(maxHp * 1.25);
      maxPosture = Math.round(maxPosture * 1.25);
    }
    if (hasAffix(tempAffixEntity, 'frenzied')) {
      damage = Math.round(damage * 1.18);
      atkCd *= 0.80;
    }
    if (hasAffix(tempAffixEntity, 'vanguard')) {
      maxPosture = Math.round(maxPosture * 1.20);
    }
    if (hasAffix(tempAffixEntity, 'duelist')) {
      atkCd *= hasEdict('edict_blade_duel') ? 0.80 : 0.88;
    }
    if (hasAffix(tempAffixEntity, 'phantom')) {
      speed *= 1.14;
    }
    if (hasAffix(tempAffixEntity, 'thunderbound')) {
      atkCd *= 0.90;
    }
    if (hasAffix(tempAffixEntity, 'soul_drain')) {
      maxHp = Math.round(maxHp * 1.14);
    }
    if (hasAffix(tempAffixEntity, 'blade_mirror')) {
      atkCd *= 0.92;
    }
  }

  const mirrorShields = (safeType !== 'dummy' && hasAffix(tempAffixEntity, 'mirror'))
    ? (2 + (shuraDepth >= 3 ? 1 : 0))
    : 0;
  const vanguardShield = (safeType !== 'dummy' && (hasAffix(tempAffixEntity, 'vanguard') || (shuraDepth >= 1 && hasAffix(tempAffixEntity, 'armored'))))
    ? Math.round(maxHp * (0.28 + Math.min(0.22, shuraDepth * 0.05)))
    : 0;
  const duelistBeats = (safeType !== 'dummy' && hasAffix(tempAffixEntity, 'duelist'))
    ? (2 + (shuraDepth >= 3 ? 1 : 0) + (hasEdict('edict_blade_duel') ? 1 : 0))
    : 0;

  return {
    id: `enemy_${_enemyIdCounter++}`,
    type: safeType,
    name: meta.name,
    x: x ?? ARENA.W * 0.5,
    y: y ?? ARENA.H * 0.35,
    vx: 0,
    vy: 0,
    radius: base.radius * (tertiaryAffix ? 1.24 : (secondaryAffix ? 1.18 : (eliteAffix ? 1.12 : 1.0))) * (isShuraHunter ? 1.06 : 1.0),
    hp: maxHp,
    maxHp,
    posture: 0,
    maxPosture,
    postureBrokenTimer: 0,
    postureRegenDelay: 0,
    speed,
    damage,
    facing: 1,
    state: 'idle',
    stateTimer: rand(0.25, 0.75),
    attackCd: atkCd * rand(0.55, 0.95),
    baseAtkCd: atkCd,
    parryWindowActive: false,
    parryRingProgress: 0,
    parryable: false,
    parryChainRemaining: 0,
    _hadParryChain: false,
    _currentWindupDur: 0.72,
    sx: 1,
    sy: 1,
    splitOffset: 0,
    splitAngle: 0,
    hitFlash: 0,
    crimsonMarks: 0,
    vulnerableTimer: 0,
    slowTimer: 0,
    stunnedTimer: 0,
    wallSlamCd: 0,
    eliteAffix: eliteAffix || null,
    secondaryAffix,
    tertiaryAffix,
    affixes,
    shuraDepth,
    adaptivePressure,
    isShuraHunter,
    shockedTimer: 0,
    shockedBonus: 0,
    armorShatteredTimer: 0,
    soulDrainTimer: 0,
    soulDrainMaxTimer: 2.6,
    soulDrainRadius: 185,
    soulDrainCd: rand(3.5, 5.5),
    soulDrainTick: 0,
    lightHitCounter: 0,
    counterStanceTimer: 0,
    counterStanceCd: 0,
    _isCounterThrust: false,
    mirrorShields,
    mirrorAngle: rand(0, Math.PI * 2),
    mirrorShotCd: rand(2.2, 3.2),
    vanguardShield,
    maxVanguardShield: vanguardShield,
    tetherTargets: [],
    tetherPulseCd: 0.5,
    tetherProtectedBy: null,
    duelistBeats,
    phantomHitCount: 0,
    phantomCd: 0,
    phantomTrail: null,
    enraged: false,
    channelTimer: 0,
    channelMaxTimer: 1.35,
    channelCd: rand(2.4, 3.6),
    beaconHasteTimer: 0,
    lancerBackThrustDone: false,
    _roninComboStep: 0,
    _samuraiCleaveStep: 0,
    _talismanVolleyCount: 0,
    _parasolVolleyCount: 0,
    _spiralDir: 1,
    _decoyCd: 0,
    _volatileSlamCd: 0,
    isDecoy: false,
    bobPhase: rand(0, Math.PI * 2),
    dead: false,
    isBoss: false,
    isDummy: safeType === 'dummy',
    aimAngle: 0,
    zigzagPhase: rand(0, Math.PI * 2),
    spiralAngle: rand(0, Math.PI * 2),
    thrustLine: null,
    bomberExploded: false,
    attackHasHit: false,
    strafeDir: Math.random() < 0.5 ? 1 : -1,
    dashElapsed: 0,
    fuseProgress: 0
  };
}

function spawnEnemyProjectile(state, opts) {
  if (!Array.isArray(state.projectiles)) state.projectiles = [];
  const angle = opts.angle || 0;
  const speed = opts.speed || 310;
  const kind = opts.kind || 'talisman';
  const proj = {
    x: opts.x || 0,
    y: opts.y || 0,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle,
    radius: opts.radius || 12,
    kind,
    type: kind,
    color: opts.color || '#dc4a4a',
    damage: opts.damage || 14,
    fromPlayer: false,
    reflected: false,
    homing: false,
    fromMirrorCaster: Boolean(opts.fromMirrorCaster),
    fromBossMirror: Boolean(opts.fromBossMirror),
    curveRate: opts.curveRate || 0,
    curveStopLife: opts.curveStopLife ?? 0.6,
    blastRadius: opts.blastRadius || 0,
    life: opts.life || 3.2,
    dead: false,
    z: opts.z || 0,
    vz: opts.vz || 0
  };
  state.projectiles.push(proj);
  return proj;
}

function spawnNinjaDecoy(state, parent, angle) {
  if (!state || !Array.isArray(state.enemies) || parent.isDecoy) return null;
  let decoyCount = 0;
  for (let i = 0; i < state.enemies.length; i++) {
    if (state.enemies[i] && !state.enemies[i].dead && state.enemies[i].isDecoy) decoyCount += 1;
  }
  if (decoyCount >= 2) return null;

  const pad = ARENA.MARGIN + 34;
  const ox = clamp(parent.x + Math.cos(angle + Math.PI * 0.5) * 44, pad, ARENA.W - pad);
  const oy = clamp(parent.y + Math.sin(angle + Math.PI * 0.5) * 44, pad, ARENA.H - pad);
  const decoy = spawnEnemy('ninja', ox, oy, 1, null, { shuraDepth: 0 });
  decoy.name = '烟影分身';
  decoy.hp = 1;
  decoy.maxHp = 1;
  decoy.posture = 0;
  decoy.maxPosture = 0;
  decoy.radius = 17;
  decoy.speed = 195;
  decoy.damage = Math.max(8, Math.round(parent.damage * 0.48));
  decoy.isDecoy = true;
  decoy.life = 4.5;
  decoy.attackCd = 0.8;
  state.enemies.push(decoy);
  state.vfx?.spawnAfterimage?.(ox, oy, parent.facing, '#3b6ea8', 0);
  return decoy;
}

function queueThunderRings(state, player, count, baseDmg, ownerId, color = '#3b6ea8') {
  if (!Array.isArray(state.hazardRings)) state.hazardRings = [];
  for (let r = 0; r < count; r++) {
    const ox = r === 0 ? 0 : rand(-125, 125);
    const oy = r === 0 ? 0 : rand(-125, 125);
    const delay = 0.92 + r * 0.24;
    state.hazardRings.push({
      x: clamp(player.x + (player.vx || 0) * 0.28 + ox, ARENA.MARGIN + 42, ARENA.W - ARENA.MARGIN - 42),
      y: clamp(player.y + (player.vy || 0) * 0.28 + oy, ARENA.MARGIN + 42, ARENA.H - ARENA.MARGIN - 42),
      radius: 76,
      timer: delay,
      maxTimer: delay,
      damage: baseDmg,
      kind: 'thunder',
      color,
      triggered: false,
      ownerId
    });
  }
  state.audio?.playThunderDrumWarning?.();
}

const MELEE_TOKEN_TYPES = new Set(['ronin', 'samurai', 'ninja', 'lancer']);

function strafeMeleeWait(e, toPlayer, d, moveSpd, dt) {
  const strafeSign = e.strafeDir || 1;
  const strafeA = toPlayer + strafeSign * Math.PI * 0.5;
  let radial = 0;
  if (d > 135) radial = 0.55;
  else if (d < 95) radial = -0.55;
  const tvx = (Math.cos(strafeA) * 0.85 + Math.cos(toPlayer) * radial) * moveSpd;
  const tvy = (Math.sin(strafeA) * 0.85 + Math.sin(toPlayer) * radial) * moveSpd;
  e.vx = lerp(e.vx, tvx, dt * 6);
  e.vy = lerp(e.vy, tvy, dt * 6);
}

function updateSingleEnemyAI(e, player, state, dt, timeSec, tokenBudget = null) {
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const d = Math.hypot(dx, dy) || 0.001;
  const toPlayer = Math.atan2(dy, dx);
  const effShura = Math.max(e.shuraDepth || 0, getShuraDepth(state));
  const effPressure = Math.max(e.adaptivePressure || 1.0, Number(state.adaptivePressure ?? state.run?.adaptivePressure ?? 1.0) || 1.0);
  const edictMirror = hasShuraEdict(state, 'edict_mirror_court');
  const edictDuel = hasShuraEdict(state, 'edict_blade_duel');
  const pressureProjBoost = (effShura >= 1 ? Math.min(0.32, 0.15 + (effShura - 1) * 0.08) : 0) + Math.min(0.20, Math.max(0, effPressure - 1) * 0.30);
  const projSpdMult = (1 + Math.min(0.45, pressureProjBoost)) * (edictMirror ? 1.18 : 1.0);

  const slowMult = e.slowTimer > 0 ? 0.65 : 1.0;
  const enragedMult = (hasAffix(e, 'frenzied') && e.enraged) ? 1.35 : 1.0;
  const tetherSpdMult = e.tetherProtectedBy ? 1.22 : 1.0;
  const beaconSpdMult = (e.beaconHasteTimer || 0) > 0 ? 1.22 : 1.0;
  const moveSpd = e.speed * slowMult * enragedMult * beaconSpdMult;

  const frenziedBase = (hasAffix(e, 'frenzied') ? (e.enraged ? 1.35 : 1.18) : 1.0);
  const cadenceMult = frenziedBase * tetherSpdMult * beaconSpdMult * (edictDuel && hasAffix(e, 'duelist') ? 1.12 : 1.0);

  if (e.state !== 'dash_strike' && e.state !== 'charge' && e.state !== 'windup' && e.state !== 'phantom_ambush_windup' && e.state !== 'counter_thrust_windup') {
    e.facing = dx >= -4 ? 1 : -1;
  }

  // Handle Soul Drain barrier channeling state
  if (e.state === 'soul_drain') {
    e.vx *= Math.pow(0.05, dt);
    e.vy *= Math.pow(0.05, dt);
    e.parryable = false;
    e.parryWindowActive = false;
    e.parryRingProgress = 0;
    if ((e.soulDrainTimer || 0) <= 0) {
      e.state = 'recover';
      e.stateTimer = 0.45;
      e.attackCd = e.baseAtkCd * 0.7;
    }
    return;
  }

  // Counter-thrust parryable red-ring windup (triggered by Blade Mirror affix)
  if (e.state === 'counter_thrust_windup') {
    e.stateTimer -= dt;
    const dur = e._currentWindupDur || 0.42;
    e.parryable = true;
    e.parryRingProgress = clamp(1 - e.stateTimer / dur, 0.32, 1.02);
    e.parryWindowActive = e.parryRingProgress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
    e.facing = Math.cos(e.aimAngle) >= 0 ? 1 : -1;
    e.vx *= 0.15;
    e.vy *= 0.15;
    if (e.stateTimer <= 0) {
      e.state = 'dash_strike';
      e.stateTimer = 0.18;
      e.dashElapsed = 0;
      e.attackHasHit = false;
      e.parryable = true;
      e.parryWindowActive = true;
      e.parryRingProgress = 1.0;
      e.vx = Math.cos(e.aimAngle) * 760;
      e.vy = Math.sin(e.aimAngle) * 760;
      state.audio?.playWhoosh?.(2);
      state.vfx?.spawnSlash?.({
        x: e.x, y: e.y, angle: e.aimAngle, dir: 1, radius: 86, heavy: true,
        fillStyle: 'rgba(240, 244, 255, 0.78)', edgeStroke: '#dc2626', dur: 0.14
      });
    }
    return;
  }

  // Handle channeling state (thunderbound affix or Shura monk)
  if (e.state === 'channeling') {
    e.vx *= Math.pow(0.05, dt);
    e.vy *= Math.pow(0.05, dt);
    e.parryable = false;
    e.parryWindowActive = false;
    e.parryRingProgress = 0;
    if ((e.channelTimer || 0) <= 0) {
      e.state = 'recover';
      e.stateTimer = 0.55;
      e.attackCd = e.baseAtkCd * 0.85;
    }
    return;
  }

  // Handle recovery / stagger states
  if (e.state === 'recover' || e.state === 'staggered') {
    e.stateTimer -= dt;
    e.parryable = false;
    e.parryWindowActive = false;
    e.parryRingProgress = 0;
    e.thrustLine = null;
    if (e.stateTimer <= 0) {
      e.state = 'chase';
      e._roninComboStep = 0;
      e._samuraiCleaveStep = 0;
      e.lancerBackThrustDone = false;
      e.attackCd = Math.max(e.attackCd, e.baseAtkCd * 0.45);
    }
    return;
  }

  // Universal Phantom ambush windup (0.56s crisp red ring behind/beside player)
  if (e.state === 'phantom_ambush_windup') {
    e.stateTimer -= dt;
    const dur = e._currentWindupDur || 0.56;
    e.parryable = true;
    e.parryRingProgress = clamp(1 - e.stateTimer / dur, 0, 1.02);
    e.parryWindowActive = e.parryRingProgress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
    e.facing = Math.cos(e.aimAngle) >= 0 ? 1 : -1;
    e.vx *= 0.2;
    e.vy *= 0.2;
    if (e.stateTimer <= 0) {
      e.state = 'dash_strike';
      e.stateTimer = 0.20;
      e.dashElapsed = 0;
      e.attackHasHit = false;
      e.parryable = true;
      e.parryWindowActive = true;
      e.parryRingProgress = 1.0;
      e.vx = Math.cos(e.aimAngle) * 590;
      e.vy = Math.sin(e.aimAngle) * 590;
      state.audio?.playWhoosh?.(1);
      state.vfx?.spawnSlash?.({
        x: e.x, y: e.y, angle: e.aimAngle, dir: 1, radius: 74, heavy: false,
        fillStyle: 'rgba(59, 110, 168, 0.48)', edgeStroke: '#3b6ea8', dur: 0.14
      });
    }
    return;
  }

  // Universal Duelist multi-beat parry chain follow-up state
  if (e.state === 'parry_chain_next') {
    e.stateTimer -= dt;
    e.parryable = false;
    e.parryWindowActive = false;
    e.parryRingProgress = 0;
    if (e.stateTimer <= 0) {
      const dur = Math.max(0.40, 0.54 / cadenceMult);
      e.state = 'windup';
      e.aimAngle = toPlayer;
      e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
      e.stateTimer = dur;
      e._currentWindupDur = dur;
      e.parryRingProgress = 0;
    }
    return;
  }

  // Counter-thrust dash strike (universal so ANY enemy type with blade_mirror executes it reliably)
  if (e._isCounterThrust && e.state === 'dash_strike') {
    e.stateTimer -= dt;
    e.dashElapsed = (e.dashElapsed || 0) + dt;
    const inGrace = e.dashElapsed <= (COMBAT_PHYSICS.PARRY_ACTIVE_GRACE_SEC ?? 0.14) && !e.attackHasHit;
    e.parryable = inGrace;
    e.parryWindowActive = inGrace;
    if (inGrace) e.parryRingProgress = 1.0;
    if (!e.attackHasHit && dist(e.x, e.y, player.x, player.y) <= e.radius + 54) {
      if ((player.parryActiveTimer || 0) > 0 && Math.abs(angleDiff(player.aimAngle || 0, angleTo(player.x, player.y, e.x, e.y))) <= 1.45) {
        e.attackHasHit = true;
        e.vx = 0;
        e.vy = 0;
        triggerParrySuccess(state, e);
        return;
      }
      e.attackHasHit = true;
      e.parryable = false;
      e.parryWindowActive = false;
      damagePlayer(state, Math.round(e.damage * 1.15), e.x, e.y);
    }
    if (e.stateTimer <= 0) {
      e._isCounterThrust = false;
      e.parryable = false;
      e.parryWindowActive = false;
      e.parryRingProgress = 0;
      e.state = 'recover';
      e.stateTimer = 0.50;
      e.attackCd = e.baseAtkCd * 0.7;
    }
    return;
  }

  // Type-specific behaviors
  if (e.type === 'ronin') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      const windupDur = e._currentWindupDur || (0.72 / cadenceMult);
      e.parryable = true;
      e.parryRingProgress = clamp(1 - e.stateTimer / windupDur, 0, 1.02);
      e.parryWindowActive = e.parryRingProgress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
      if (e.stateTimer <= 0) {
        e.state = 'dash_strike';
        e.stateTimer = 0.19;
        e.dashElapsed = 0;
        e.attackHasHit = false;
        e.parryable = true;
        e.parryWindowActive = true;
        e.parryRingProgress = 1.0;
        e.vx = Math.cos(e.aimAngle) * (effShura >= 1 ? 500 : 440);
        e.vy = Math.sin(e.aimAngle) * (effShura >= 1 ? 500 : 440);
        state.audio?.playWhoosh?.(0);
        state.vfx?.spawnSlash?.({
          x: e.x, y: e.y, angle: e.aimAngle, dir: e._roninComboStep % 2 === 0 ? 1 : -1, radius: 66, heavy: false,
          fillStyle: 'rgba(220, 74, 74, 0.45)', edgeStroke: '#dc4a4a', dur: 0.14
        });
        if (effShura >= 2 && e._roninComboStep >= 1) {
          spawnEnemyProjectile(state, {
            x: e.x + Math.cos(e.aimAngle) * 24,
            y: e.y + Math.sin(e.aimAngle) * 24,
            angle: e.aimAngle,
            speed: 355 * projSpdMult,
            kind: 'wind_crescent',
            radius: 20,
            color: '#dc4a4a',
            damage: Math.round(e.damage * 0.85)
          });
        }
      }
    } else if (e.state === 'dash_strike') {
      e.stateTimer -= dt;
      e.dashElapsed = (e.dashElapsed || 0) + dt;
      const inGrace = e.dashElapsed <= (COMBAT_PHYSICS.PARRY_ACTIVE_GRACE_SEC ?? 0.14) && !e.attackHasHit;
      e.parryable = inGrace;
      e.parryWindowActive = inGrace;
      if (inGrace) e.parryRingProgress = 1.0;
      if (!e.attackHasHit && dist(e.x, e.y, player.x, player.y) <= e.radius + 44) {
        if ((player.parryActiveTimer || 0) > 0 && Math.abs(angleDiff(player.aimAngle || 0, angleTo(player.x, player.y, e.x, e.y))) <= 1.35) {
          e.attackHasHit = true;
          e.vx = 0;
          e.vy = 0;
          triggerParrySuccess(state, e);
          return;
        }
        e.attackHasHit = true;
        e.parryable = false;
        e.parryWindowActive = false;
        damagePlayer(state, e.damage, e.x, e.y);
      }
      if (e.stateTimer <= 0) {
        e.parryable = false;
        e.parryWindowActive = false;
        e.parryRingProgress = 0;
        const maxSteps = effShura >= 1 ? 2 : 1;
        e._roninComboStep = (e._roninComboStep || 0) + 1;
        if (e._roninComboStep < maxSteps && d <= 260) {
          const followDur = Math.max(0.42, 0.56 / cadenceMult);
          e.state = 'windup';
          e.aimAngle = toPlayer;
          e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
          e.stateTimer = followDur;
          e._currentWindupDur = followDur;
        } else {
          e._roninComboStep = 0;
          e.state = 'recover';
          e.stateTimer = effShura >= 1 ? 0.46 : 0.55;
          e.attackCd = e.baseAtkCd;
        }
      }
    } else {
      if (d <= 128 && e.attackCd <= 0) {
        if (tokenBudget && tokenBudget.active >= tokenBudget.max) {
          e.attackCd = rand(0.25, 0.50);
          strafeMeleeWait(e, toPlayer, d, moveSpd, dt);
        } else {
          if (tokenBudget) tokenBudget.active += 1;
          const dur = Math.max(0.44, 0.72 / cadenceMult);
          e.state = 'windup';
          e.aimAngle = toPlayer;
          e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
          e.stateTimer = dur;
          e._currentWindupDur = dur;
          e._roninComboStep = 0;
          e.parryChainRemaining = hasAffix(e, 'duelist') ? Math.max(1, (e.duelistBeats || 2) - 1) : (effShura >= 1 ? 1 : 0);
          e._hadParryChain = false;
          e.parryRingProgress = 0;
          e.vx *= 0.25;
          e.vy *= 0.25;
        }
      } else if (d > 82) {
        e.vx = lerp(e.vx, Math.cos(toPlayer) * moveSpd, dt * 6);
        e.vy = lerp(e.vy, Math.sin(toPlayer) * moveSpd, dt * 6);
      }
    }
  } else if (e.type === 'samurai') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      const windupDur = e._currentWindupDur || (0.92 / cadenceMult);
      const rawProg = clamp(1 - e.stateTimer / windupDur, 0, 1.02);
      // Shura 2+: readable delayed feint rhythm (brisk start -> holds briefly before red window)
      const visualProg = (effShura >= 2 && e._samuraiCleaveStep === 0)
        ? (rawProg < 0.35 ? rawProg * 1.3 : (rawProg < 0.55 ? 0.455 + (rawProg - 0.35) * 0.22 : clamp(0.50 + (rawProg - 0.55) / 0.45 * 0.50, 0, 1.02)))
        : rawProg;
      e.parryable = true;
      e.parryRingProgress = visualProg;
      e.parryWindowActive = visualProg >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
      if (e.stateTimer <= 0) {
        e.state = 'dash_strike';
        e.stateTimer = 0.24;
        e.dashElapsed = 0;
        e.attackHasHit = false;
        e.parryable = true;
        e.parryWindowActive = true;
        e.parryRingProgress = 1.0;
        e.vx = Math.cos(e.aimAngle) * (effShura >= 1 ? 375 : 320);
        e.vy = Math.sin(e.aimAngle) * (effShura >= 1 ? 375 : 320);
        state.audio?.playWhoosh?.(2);
        state.vfx?.spawnSlash?.({
          x: e.x, y: e.y, angle: e.aimAngle, dir: e._samuraiCleaveStep % 2 === 0 ? -1 : 1, radius: 92, heavy: true,
          fillStyle: 'rgba(185, 50, 50, 0.56)', edgeStroke: '#fff3cf', dur: 0.17
        });
        if (effShura >= 1 && e._samuraiCleaveStep === 0) {
          // Cross shockwave on heavy overhead slam
          for (let k = 0; k < 4; k++) {
            const ca = e.aimAngle + k * Math.PI * 0.5;
            spawnEnemyProjectile(state, {
              x: e.x + Math.cos(ca) * 26,
              y: e.y + Math.sin(ca) * 26,
              angle: ca,
              speed: 270 * projSpdMult,
              kind: 'wind_crescent',
              radius: 18,
              color: '#dc4a4a',
              damage: Math.round(e.damage * 0.72),
              life: 1.4
            });
          }
        }
      }
    } else if (e.state === 'dash_strike') {
      e.stateTimer -= dt;
      e.dashElapsed = (e.dashElapsed || 0) + dt;
      const inGrace = e.dashElapsed <= (COMBAT_PHYSICS.PARRY_ACTIVE_GRACE_SEC ?? 0.14) && !e.attackHasHit;
      e.parryable = inGrace;
      e.parryWindowActive = inGrace;
      if (inGrace) e.parryRingProgress = 1.0;
      if (!e.attackHasHit && dist(e.x, e.y, player.x, player.y) <= e.radius + 62) {
        if ((player.parryActiveTimer || 0) > 0 && Math.abs(angleDiff(player.aimAngle || 0, angleTo(player.x, player.y, e.x, e.y))) <= 1.35) {
          e.attackHasHit = true;
          e.vx = 0;
          e.vy = 0;
          triggerParrySuccess(state, e);
          return;
        }
        e.attackHasHit = true;
        e.parryable = false;
        e.parryWindowActive = false;
        damagePlayer(state, e.damage, e.x, e.y);
      }
      if (e.stateTimer <= 0) {
        e.parryable = false;
        e.parryWindowActive = false;
        e.parryRingProgress = 0;
        if (effShura >= 1 && e._samuraiCleaveStep === 0 && d <= 200) {
          e._samuraiCleaveStep = 1;
          const cleaveDur = Math.max(0.46, 0.62 / cadenceMult);
          e.state = 'windup';
          e.aimAngle = toPlayer;
          e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
          e.stateTimer = cleaveDur;
          e._currentWindupDur = cleaveDur;
        } else {
          e._samuraiCleaveStep = 0;
          e.state = 'recover';
          e.stateTimer = effShura >= 1 ? 0.68 : 0.85;
          e.attackCd = e.baseAtkCd;
        }
      }
    } else {
      if (d <= 134 && e.attackCd <= 0) {
        if (tokenBudget && tokenBudget.active >= tokenBudget.max) {
          e.attackCd = rand(0.25, 0.50);
          strafeMeleeWait(e, toPlayer, d, moveSpd, dt);
        } else {
          if (tokenBudget) tokenBudget.active += 1;
          const dur = Math.max(0.56, (effShura >= 2 ? 1.06 : 0.92) / cadenceMult);
          e.state = 'windup';
          e.aimAngle = toPlayer;
          e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
          e.stateTimer = dur;
          e._currentWindupDur = dur;
          e._samuraiCleaveStep = 0;
          e.parryChainRemaining = hasAffix(e, 'duelist') ? Math.max(1, (e.duelistBeats || 2) - 1) : 0;
          e._hadParryChain = false;
          e.parryRingProgress = 0;
          e.vx = 0;
          e.vy = 0;
        }
      } else if (d > 88) {
        e.vx = lerp(e.vx, Math.cos(toPlayer) * moveSpd, dt * 4.5);
        e.vy = lerp(e.vy, Math.sin(toPlayer) * moveSpd, dt * 4.5);
      }
    }
  } else if (e.type === 'talisman') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e._talismanVolleyCount = (e._talismanVolleyCount || 0) + 1;
        if (effShura >= 2 && e._talismanVolleyCount % 2 === 1) {
          // 5-way mirror fan at Shura 2+
          for (const off of [-0.46, -0.23, 0, 0.23, 0.46]) {
            spawnEnemyProjectile(state, {
              x: e.x + Math.cos(toPlayer + off) * 20,
              y: e.y + Math.sin(toPlayer + off) * 20,
              angle: toPlayer + off,
              speed: 300 * projSpdMult,
              kind: 'mirror_shard',
              color: '#2c7a62',
              damage: e.damage,
              fromMirrorCaster: true
            });
          }
        } else if (effShura >= 1 && e._talismanVolleyCount % 2 === 0) {
          // Staggered curved boomerang mirror talismans (extra volley under high pressure)
          const offs = effPressure >= 1.25 ? [-0.62, -0.26, 0.26, 0.62] : [-0.45, 0.45];
          for (const off of offs) {
            const side = off < 0 ? -1 : 1;
            spawnEnemyProjectile(state, {
              x: e.x + Math.cos(toPlayer + off) * 20,
              y: e.y + Math.sin(toPlayer + off) * 20,
              angle: toPlayer + off,
              speed: 315 * projSpdMult,
              kind: Math.abs(off) < 0.35 ? 'mirror_shard' : 'talisman',
              color: Math.abs(off) < 0.35 ? '#2c7a62' : '#dc4a4a',
              damage: e.damage,
              curveRate: -side * 1.15,
              curveStopLife: 1.9,
              life: 3.1,
              fromMirrorCaster: Math.abs(off) < 0.35
            });
          }
        } else {
          const isSpread = effShura >= 1 || hasAffix(e, 'mirror') || Math.random() < 0.45;
          if (isSpread) {
            for (const off of [-0.26, 0, 0.26]) {
              spawnEnemyProjectile(state, {
                x: e.x + Math.cos(toPlayer + off) * 20,
                y: e.y + Math.sin(toPlayer + off) * 20,
                angle: toPlayer + off,
                speed: 290 * projSpdMult,
                kind: 'talisman',
                damage: e.damage
              });
            }
          } else {
            spawnEnemyProjectile(state, {
              x: e.x + Math.cos(toPlayer) * 20,
              y: e.y + Math.sin(toPlayer) * 20,
              angle: toPlayer,
              speed: 335 * projSpdMult,
              kind: 'talisman',
              damage: e.damage
            });
          }
        }
        // Mirror Court edict bonus deflectable mirror talisman
        if (edictMirror && effShura >= 1) {
          spawnEnemyProjectile(state, {
            x: e.x + Math.cos(toPlayer) * 22,
            y: e.y + Math.sin(toPlayer) * 22,
            angle: toPlayer,
            speed: 345 * projSpdMult,
            kind: 'mirror_shard',
            color: '#2c7a62',
            damage: Math.round(e.damage * 0.95),
            fromMirrorCaster: true
          });
        }
        e.state = 'recover';
        e.stateTimer = effShura >= 1 ? 0.36 : 0.45;
        e.attackCd = e.baseAtkCd / cadenceMult;
      }
    } else {
      // Keep comfortable distance (260-380px)
      if (d < 240) {
        e.vx = lerp(e.vx, -Math.cos(toPlayer) * moveSpd, dt * 5);
        e.vy = lerp(e.vy, -Math.sin(toPlayer) * moveSpd, dt * 5);
      } else if (d > 400) {
        e.vx = lerp(e.vx, Math.cos(toPlayer) * moveSpd, dt * 5);
        e.vy = lerp(e.vy, Math.sin(toPlayer) * moveSpd, dt * 5);
      } else {
        const strafe = toPlayer + Math.PI * 0.5;
        e.vx = lerp(e.vx, Math.cos(strafe) * moveSpd * 0.55, dt * 4);
        e.vy = lerp(e.vy, Math.sin(strafe) * moveSpd * 0.55, dt * 4);
      }
      if (e.attackCd <= 0) {
        e.state = 'windup';
        e.stateTimer = 0.48 / Math.max(1, cadenceMult * 0.9);
      }
    }
  } else if (e.type === 'ninja') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      const windupDur = e._currentWindupDur || (0.58 / cadenceMult);
      e.parryable = true;
      e.parryRingProgress = clamp(1 - e.stateTimer / windupDur, 0, 1.02);
      e.parryWindowActive = e.parryRingProgress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
      if (e.stateTimer <= 0) {
        e.state = 'dash_strike';
        e.stateTimer = 0.22;
        e.dashElapsed = 0;
        e.attackHasHit = false;
        e.parryable = true;
        e.parryWindowActive = true;
        e.parryRingProgress = 1.0;
        e.vx = Math.cos(e.aimAngle) * (effShura >= 1 ? 670 : 620);
        e.vy = Math.sin(e.aimAngle) * (effShura >= 1 ? 670 : 620);
        state.vfx?.spawnAfterimage?.(e.x, e.y, e.facing, '#2c4c57', 0);
        if (effShura >= 1 && !e.isDecoy && (e._decoyCd || 0) <= 0) {
          e._decoyCd = 6.0;
          spawnNinjaDecoy(state, e, e.aimAngle);
        }
      }
    } else if (e.state === 'dash_strike') {
      e.stateTimer -= dt;
      e.dashElapsed = (e.dashElapsed || 0) + dt;
      const inGrace = e.dashElapsed <= (COMBAT_PHYSICS.PARRY_ACTIVE_GRACE_SEC ?? 0.14) && !e.attackHasHit;
      e.parryable = inGrace;
      e.parryWindowActive = inGrace;
      if (inGrace) e.parryRingProgress = 1.0;
      if (!e.attackHasHit && dist(e.x, e.y, player.x, player.y) <= e.radius + 36) {
        if ((player.parryActiveTimer || 0) > 0 && Math.abs(angleDiff(player.aimAngle || 0, angleTo(player.x, player.y, e.x, e.y))) <= 1.35) {
          e.attackHasHit = true;
          e.vx = 0;
          e.vy = 0;
          triggerParrySuccess(state, e);
          return;
        }
        e.attackHasHit = true;
        e.parryable = false;
        e.parryWindowActive = false;
        damagePlayer(state, e.damage, e.x, e.y);
      }
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = effShura >= 1 ? 0.34 : 0.42;
        e.attackCd = e.baseAtkCd / cadenceMult;
        e.parryable = false;
        e.parryWindowActive = false;
        e.parryRingProgress = 0;
      }
    } else {
      // Zigzag flank movement
      e.zigzagPhase += dt * 4.5;
      const flankA = toPlayer + Math.sin(e.zigzagPhase) * 0.92;
      e.vx = lerp(e.vx, Math.cos(flankA) * moveSpd, dt * 8);
      e.vy = lerp(e.vy, Math.sin(flankA) * moveSpd, dt * 8);

      if (e.attackCd <= 0) {
        if (d > 190 && d < 460 && Math.random() < 0.55) {
          // Throw swift shurikens (3-way fan in Shura)
          const fan = effShura >= 1 ? [-0.22, 0, 0.22] : [-0.16, 0.16];
          for (const off of fan) {
            spawnEnemyProjectile(state, {
              x: e.x, y: e.y, angle: toPlayer + off, speed: 440 * projSpdMult,
              kind: 'shuriken', radius: 9, damage: Math.round(e.damage * 0.78), color: '#3a4654'
            });
          }
          e.attackCd = (e.baseAtkCd * 0.78) / cadenceMult;
        } else if (d <= 250) {
          if (tokenBudget && tokenBudget.active >= tokenBudget.max) {
            e.attackCd = rand(0.25, 0.50);
            strafeMeleeWait(e, toPlayer, d, moveSpd, dt);
          } else {
            if (tokenBudget) tokenBudget.active += 1;
            const dur = Math.max(0.38, 0.58 / cadenceMult);
            e.state = 'windup';
            e.aimAngle = toPlayer;
            e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
            e.stateTimer = dur;
            e._currentWindupDur = dur;
            e.parryChainRemaining = hasAffix(e, 'duelist') ? Math.max(1, (e.duelistBeats || 2) - 1) : 0;
            e._hadParryChain = false;
            e.parryRingProgress = 0;
            e.vx *= 0.15;
            e.vy *= 0.15;
          }
        }
      }
    }
  } else if (e.type === 'parasol') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e._parasolVolleyCount = (e._parasolVolleyCount || 0) + 1;
        // Release counter-rotating spiral deflectable talisman barrage
        const count = effShura >= 2 ? 10 : ((effShura >= 1 || e.eliteAffix) ? 8 : 6);
        e._spiralDir = -(e._spiralDir || 1);
        for (let i = 0; i < count; i++) {
          const a = e.spiralAngle + (Math.PI * 2 * i) / count;
          spawnEnemyProjectile(state, {
            x: e.x + Math.cos(a) * 24,
            y: e.y + Math.sin(a) * 24,
            angle: a,
            speed: (effShura >= 1 ? 265 : 245) * projSpdMult,
            kind: 'talisman',
            color: '#d9536f',
            damage: e.damage
          });
        }
        // In Shura, every 2nd volley condenses a slow deflectable crimson orb!
        if (effShura >= 1 && e._parasolVolleyCount % 2 === 0) {
          spawnEnemyProjectile(state, {
            x: e.x + Math.cos(toPlayer) * 28,
            y: e.y + Math.sin(toPlayer) * 28,
            angle: toPlayer,
            speed: 175 * projSpdMult,
            kind: 'crimson_orb',
            radius: 18,
            blastRadius: 85,
            color: '#dc3d56',
            damage: Math.round(e.damage * 1.35),
            life: 4.5
          });
          state.vfx?.spawnFloatingText?.(e.x, e.y - 42, '绯珠凝露!', '#c93a5a', 1.02);
        }
        if (edictMirror && effShura >= 1) {
          spawnEnemyProjectile(state, {
            x: e.x + Math.cos(toPlayer) * 26,
            y: e.y + Math.sin(toPlayer) * 26,
            angle: toPlayer,
            speed: 335 * projSpdMult,
            kind: 'mirror_shard',
            color: '#2c7a62',
            damage: e.damage,
            fromMirrorCaster: true
          });
        }
        e.spiralAngle += 0.48 * e._spiralDir;
        e.state = 'recover';
        e.stateTimer = effShura >= 1 ? 0.52 : 0.65;
        e.attackCd = e.baseAtkCd / cadenceMult;
      }
    } else {
      const wantDist = 230;
      const moveA = d < wantDist - 40 ? toPlayer + Math.PI : (d > wantDist + 80 ? toPlayer : toPlayer + Math.PI * 0.5);
      e.vx = lerp(e.vx, Math.cos(moveA) * moveSpd, dt * 4);
      e.vy = lerp(e.vy, Math.sin(moveA) * moveSpd, dt * 4);
      if (e.attackCd <= 0) {
        e.state = 'windup';
        e.stateTimer = 0.62;
      }
    }
  } else if (e.type === 'monk') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        const rings = effShura >= 2 ? 3 : ((effShura >= 1 || e.eliteAffix) ? 2 : 1);
        queueThunderRings(state, player, rings, e.damage, e.id, '#3b6ea8');
        e.state = 'recover';
        e.stateTimer = effShura >= 1 ? 0.50 : 0.60;
        e.attackCd = e.baseAtkCd / cadenceMult;
      }
    } else {
      if (d < 290) {
        e.vx = lerp(e.vx, -Math.cos(toPlayer) * moveSpd, dt * 4);
        e.vy = lerp(e.vy, -Math.sin(toPlayer) * moveSpd, dt * 4);
      } else {
        e.vx = lerp(e.vx, Math.cos(toPlayer + 1.57) * moveSpd * 0.45, dt * 3);
        e.vy = lerp(e.vy, Math.sin(toPlayer + 1.57) * moveSpd * 0.45, dt * 3);
      }
      if (e.attackCd <= 0) {
        if (effShura >= 1) {
          // Interruptible channeling state before calling cascading thunder rings!
          e.channelMaxTimer = 1.35;
          e.channelTimer = 1.35;
          e.state = 'channeling';
          e.vx = 0;
          e.vy = 0;
          state.vfx?.spawnFloatingText?.(e.x, e.y - 44, '雷鼓吟唱!', '#3b6ea8', 1.12);
          state.audio?.playThunderDrumWarning?.();
        } else {
          e.state = 'windup';
          e.stateTimer = 0.55;
        }
      }
    }
  } else if (e.type === 'lancer') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      const windupDur = e._currentWindupDur || (0.88 / cadenceMult);
      const progress = clamp(1 - e.stateTimer / windupDur, 0, 1.02);
      e.parryable = true;
      e.parryRingProgress = progress;
      e.parryWindowActive = progress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
      // Only lock line slightly early so player can sidestep OR parry!
      if (progress < 0.45) e.aimAngle = toPlayer;
      e.facing = Math.cos(e.aimAngle) >= 0 ? 1 : -1;
      e.thrustLine = {
        x1: e.x,
        y1: e.y,
        x2: e.x + Math.cos(e.aimAngle) * 340,
        y2: e.y + Math.sin(e.aimAngle) * 340,
        progress
      };
      if (e.stateTimer <= 0) {
        e.state = 'charge';
        e.stateTimer = 0.36;
        e.dashElapsed = 0;
        e.attackHasHit = false;
        e.parryable = true;
        e.parryWindowActive = true;
        e.parryRingProgress = 1.0;
        e.thrustLine = null;
        e.vx = Math.cos(e.aimAngle) * (effShura >= 1 ? 820 : 760);
        e.vy = Math.sin(e.aimAngle) * (effShura >= 1 ? 820 : 760);
        state.audio?.playWhoosh?.(2);
      }
    } else if (e.state === 'charge') {
      e.stateTimer -= dt;
      e.dashElapsed = (e.dashElapsed || 0) + dt;
      const inGrace = e.dashElapsed <= (COMBAT_PHYSICS.PARRY_ACTIVE_GRACE_SEC ?? 0.14) && !e.attackHasHit;
      e.parryable = inGrace;
      e.parryWindowActive = inGrace;
      if (inGrace) e.parryRingProgress = 1.0;
      if (!e.attackHasHit && dist(e.x, e.y, player.x, player.y) <= e.radius + 36) {
        if ((player.parryActiveTimer || 0) > 0 && Math.abs(angleDiff(player.aimAngle || 0, angleTo(player.x, player.y, e.x, e.y))) <= 1.35) {
          e.attackHasHit = true;
          e.vx = 0;
          e.vy = 0;
          triggerParrySuccess(state, e);
          return;
        }
        e.attackHasHit = true;
        e.parryable = false;
        e.parryWindowActive = false;
        damagePlayer(state, e.damage, e.x, e.y);
      }
      if (e.stateTimer <= 0) {
        e.parryable = false;
        e.parryWindowActive = false;
        e.parryRingProgress = 0;
        if (effShura >= 1 && !e.lancerBackThrustDone) {
          e.lancerBackThrustDone = true;
          const btDur = Math.max(0.42, 0.52 / Math.max(1, cadenceMult * 0.9));
          e.state = 'windup';
          e.aimAngle = toPlayer;
          e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
          e.stateTimer = btDur;
          e._currentWindupDur = btDur;
          e.vx *= 0.15;
          e.vy *= 0.15;
          state.vfx?.spawnFloatingText?.(e.x, e.y - 42, '回马枪!', '#dc4a4a', 1.12);
        } else {
          e.lancerBackThrustDone = false;
          e.state = 'recover';
          e.stateTimer = effShura >= 1 ? 0.58 : 0.72;
          e.attackCd = e.baseAtkCd / cadenceMult;
        }
      }
    } else {
      if (e.attackCd <= 0 && d <= 390) {
        if (tokenBudget && tokenBudget.active >= tokenBudget.max) {
          e.attackCd = rand(0.25, 0.50);
          strafeMeleeWait(e, toPlayer, d, moveSpd, dt);
        } else {
          if (tokenBudget) tokenBudget.active += 1;
          const dur = Math.max(0.54, 0.88 / cadenceMult);
          e.state = 'windup';
          e.aimAngle = toPlayer;
          e.stateTimer = dur;
          e._currentWindupDur = dur;
          e.lancerBackThrustDone = false;
          e.parryChainRemaining = hasAffix(e, 'duelist') ? Math.max(1, (e.duelistBeats || 2) - 1) : 0;
          e._hadParryChain = false;
          e.vx = 0;
          e.vy = 0;
        }
      } else if (d > 260) {
        e.vx = lerp(e.vx, Math.cos(toPlayer) * moveSpd, dt * 5);
        e.vy = lerp(e.vy, Math.sin(toPlayer) * moveSpd, dt * 5);
      } else if (d < 150) {
        e.vx = lerp(e.vx, -Math.cos(toPlayer) * moveSpd * 0.7, dt * 5);
        e.vy = lerp(e.vy, -Math.sin(toPlayer) * moveSpd * 0.7, dt * 5);
      }
    }
  } else if (e.type === 'bomber') {
    if (e.state === 'fuse_windup') {
      e.vx *= Math.pow(0.02, dt);
      e.vy *= Math.pow(0.02, dt);
      e.stateTimer -= dt;
      e.fuseProgress = clamp(1 - e.stateTimer / 0.26, 0, 1);
      if (e.stateTimer <= 0) {
        e.dead = true;
        e.hp = 0;
        explodeBomber(state, e);
      }
    } else if (e.state === 'kicked') {
      e.stateTimer -= dt;
      e.fuseProgress = 1;
      let hitOther = false;
      if (Array.isArray(state.enemies)) {
        for (let k = 0; k < state.enemies.length; k++) {
          const o = state.enemies[k];
          if (!o || o === e || o.dead || o.isDummy) continue;
          if (dist(e.x, e.y, o.x, o.y) <= (e.radius || 21) + (o.radius || 22) + 10) {
            hitOther = true;
            break;
          }
        }
      }
      if (hitOther || e.stateTimer <= 0) {
        e.dead = true;
        e.hp = 0;
        explodeBomber(state, e);
      }
    } else {
      // Relentlessly sprints toward player carrying red-sealed sake bomb
      e.vx = lerp(e.vx, Math.cos(toPlayer) * moveSpd, dt * 7);
      e.vy = lerp(e.vy, Math.sin(toPlayer) * moveSpd, dt * 7);
      if (d <= e.radius + 36) {
        e.state = 'fuse_windup';
        e.stateTimer = 0.26;
        e.fuseProgress = 0;
        e.vx *= 0.15;
        e.vy *= 0.15;
        state.audio?.playWhoosh?.(1);
      }
    }
  }

  void timeSec;
}

export function updateEnemies(state, dt, timeSec = 0) {
  if (!state || !Array.isArray(state.enemies)) return;
  const player = state.player;
  const safeDt = clamp(dt || 0.016, 0, 0.05);
  const pad = ARENA.MARGIN + 24;

  // Count active melee attackers for Attack Token System
  let activeMeleeCount = 0;
  for (let i = 0; i < state.enemies.length; i++) {
    const en = state.enemies[i];
    if (!en || en.dead) continue;
    if (
      MELEE_TOKEN_TYPES.has(en.type)
      && (en.state === 'windup' || en.state === 'dash_strike' || en.state === 'charge' || en.state === 'phantom_ambush_windup')
      && (en.postureBrokenTimer || 0) <= 0
      && (en.stunnedTimer || 0) <= 0
    ) {
      activeMeleeCount += 1;
    }
  }
  const roomShuraDepth = getShuraDepth(state);
  const roomPressure = Math.max(1.0, Number(state.adaptivePressure ?? state.run?.adaptivePressure ?? 1.0) || 1.0);
  let maxMeleeTokens = 2;
  if (roomShuraDepth >= 4 || roomPressure >= 1.55) maxMeleeTokens = 6;
  else if (roomShuraDepth >= 3 || roomPressure >= 1.35) maxMeleeTokens = 5;
  else if (roomShuraDepth >= 2 || roomPressure >= 1.20) maxMeleeTokens = 4;
  else if (roomShuraDepth >= 1) maxMeleeTokens = 3;
  if (hasShuraEdict(state, 'edict_relentless_tide')) maxMeleeTokens += 1;
  const tokenBudget = { active: activeMeleeCount, max: maxMeleeTokens };

  // Reset & rebuild live Blood Tether links (handles >400px stretch snapping cleanly!)
  for (let i = 0; i < state.enemies.length; i++) {
    const en = state.enemies[i];
    if (en && !en.dead) en.tetherProtectedBy = null;
  }
  for (let i = 0; i < state.enemies.length; i++) {
    const caster = state.enemies[i];
    if (!caster || caster.dead || caster.isDummy || !hasAffix(caster, 'tether')) continue;
    const curLinks = Array.isArray(caster.tetherTargets) ? caster.tetherTargets : [];
    const kept = [];
    const snapped = [];
    for (let k = 0; k < curLinks.length; k++) {
      const targetId = curLinks[k];
      const ally = state.enemies.find((x) => x && !x.dead && x.id === targetId && x !== caster);
      if (!ally) continue;
      if (dist(caster.x, caster.y, ally.x, ally.y) > 400) {
        snapped.push(ally.id);
      } else {
        kept.push(ally.id);
      }
    }
    if (snapped.length > 0) {
      triggerTetherSnap(state, caster, snapped, 'stretch');
    }
    caster.tetherPulseCd = Math.max(0, (caster.tetherPulseCd || 0) - safeDt);
    if (kept.length < 2 && caster.tetherPulseCd <= 0 && (caster.postureBrokenTimer || 0) <= 0 && (caster.stunnedTimer || 0) <= 0) {
      const candidates = state.enemies
        .filter((x) => x && !x.dead && !x.isDummy && !x.isDecoy && x !== caster && !kept.includes(x.id))
        .map((x) => ({ ally: x, d: dist(caster.x, caster.y, x.x, x.y) }))
        .filter((item) => item.d <= 330)
        .sort((a, b) => a.d - b.d);
      for (let c = 0; c < candidates.length && kept.length < 2; c++) {
        kept.push(candidates[c].ally.id);
      }
      caster.tetherPulseCd = 1.6;
    }
    caster.tetherTargets = kept;
    for (let k = 0; k < kept.length; k++) {
      const ally = state.enemies.find((x) => x && !x.dead && x.id === kept[k]);
      if (ally) ally.tetherProtectedBy = caster.id;
    }
  }

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (!e || e.dead) continue;

    // Decay common visual/status timers
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - safeDt);
    if (e.splitOffset > 0) {
      e.splitOffset = Math.max(0, e.splitOffset - (COMBAT_PHYSICS.SPLIT_OFFSET_HEAVY / COMBAT_PHYSICS.SPLIT_DECAY_DUR) * safeDt);
    }
    if (e.vulnerableTimer > 0) e.vulnerableTimer = Math.max(0, e.vulnerableTimer - safeDt);
    if ((e.shockedTimer || 0) > 0) {
      e.shockedTimer = Math.max(0, e.shockedTimer - safeDt);
      if (e.shockedTimer <= 0) e.shockedBonus = 0;
    }
    if ((e.armorShatteredTimer || 0) > 0) e.armorShatteredTimer = Math.max(0, e.armorShatteredTimer - safeDt);
    if ((e.counterStanceTimer || 0) > 0) e.counterStanceTimer = Math.max(0, e.counterStanceTimer - safeDt);
    if ((e.counterStanceCd || 0) > 0) e.counterStanceCd = Math.max(0, e.counterStanceCd - safeDt);
    if (e.state !== 'dash_strike' && e.state !== 'counter_thrust_windup' && e._isCounterThrust) {
      e._isCounterThrust = false;
    }
    if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - safeDt);
    if (e.wallSlamCd > 0) e.wallSlamCd = Math.max(0, e.wallSlamCd - safeDt);
    if (e.phantomCd > 0) e.phantomCd = Math.max(0, e.phantomCd - safeDt);
    if (e.beaconHasteTimer > 0) e.beaconHasteTimer = Math.max(0, e.beaconHasteTimer - safeDt);
    if (e._decoyCd > 0) e._decoyCd = Math.max(0, e._decoyCd - safeDt);
    if (e._volatileSlamCd > 0) e._volatileSlamCd = Math.max(0, e._volatileSlamCd - safeDt);
    if (e.phantomTrail) {
      e.phantomTrail.timer -= safeDt;
      if (e.phantomTrail.timer <= 0) e.phantomTrail = null;
    }
    e.sx = lerp(e.sx || 1, 1, clamp(safeDt * 14, 0, 1));
    e.sy = lerp(e.sy || 1, 1, clamp(safeDt * 14, 0, 1));

    // Ninja smoke decoy lifetime expiration
    if (e.isDecoy) {
      e.life = (e.life ?? 4.5) - safeDt;
      if (e.life <= 0) {
        e.dead = true;
        e.hp = 0;
        state.vfx?.spawnAfterimage?.(e.x, e.y, e.facing, '#64748b', 0);
        continue;
      }
    }

    // Dojo wooden dummy stays rooted
    if (e.isDummy || e.type === 'dummy') {
      continue;
    }

    // Interactive affix passive ticks
    const effShura = Math.max(e.shuraDepth || 0, roomShuraDepth);
    if (hasAffix(e, 'mirror')) {
      e.mirrorAngle = (e.mirrorAngle || 0) + safeDt * 2.1;
      if ((e.mirrorShields || 0) > 0 && player && !player.dead && (e.postureBrokenTimer || 0) <= 0 && (e.stunnedTimer || 0) <= 0) {
        e.mirrorShotCd = (e.mirrorShotCd ?? 2.6) - safeDt;
        if (e.mirrorShotCd <= 0) {
          e.mirrorShotCd = rand(2.6, 3.8);
          const aim = angleTo(e.x, e.y, player.x, player.y);
          const projSpd = 325 * (hasShuraEdict(state, 'edict_mirror_court') ? 1.18 : 1.0);
          spawnEnemyProjectile(state, {
            x: e.x + Math.cos(aim) * 24,
            y: e.y + Math.sin(aim) * 24,
            angle: aim,
            speed: projSpd,
            kind: 'mirror_shard',
            color: '#2c7a62',
            damage: Math.round(e.damage * 0.92),
            fromMirrorCaster: true
          });
          state.vfx?.spawnFloatingText?.(e.x, e.y - 38, '镜符!', '#2c7a62', 0.96);
        }
      }
    }
    if (hasAffix(e, 'frenzied') && !e.enraged && e.hp > 0 && e.hp <= e.maxHp * 0.55) {
      e.enraged = true;
      state.vfx?.spawnShockwave?.(e.x, e.y, 92, '#dc4a4a', 4.6);
      state.vfx?.spawnFloatingText?.(e.x, e.y - (e.radius || 22) - 30, '修罗狂化!', '#c83e3b', 1.24);
    }
    if ((e.channelTimer || 0) > 0) {
      if ((e.postureBrokenTimer || 0) > 0 || (e.stunnedTimer || 0) > 0) {
        e.channelTimer = 0;
      } else {
        e.channelTimer = Math.max(0, e.channelTimer - safeDt);
        if (e.channelTimer <= 0 && player && !player.dead) {
          const rings = e.type === 'monk' ? (effShura >= 2 ? 3 : 2) : 3;
          queueThunderRings(state, player, rings, e.damage, e.id, '#3b6ea8');
          e.channelCd = Math.max(3.6, 5.4 - effShura * 0.3);
        }
      }
    } else if (hasAffix(e, 'thunderbound') && player && !player.dead && (e.postureBrokenTimer || 0) <= 0 && (e.stunnedTimer || 0) <= 0) {
      e.channelCd = (e.channelCd ?? 3.0) - safeDt;
      if (e.channelCd <= 0 && e.state !== 'windup' && e.state !== 'dash_strike' && e.state !== 'charge' && e.state !== 'phantom_ambush_windup' && e.state !== 'counter_thrust_windup' && e.state !== 'soul_drain') {
        e.channelMaxTimer = 1.35;
        e.channelTimer = 1.35;
        e.state = 'channeling';
        e.vx = 0;
        e.vy = 0;
        state.vfx?.spawnFloatingText?.(e.x, e.y - (e.radius || 22) - 34, '吟唱雷法!', '#3b6ea8', 1.12);
        state.audio?.playThunderDrumWarning?.();
      }
    }

    // Soul Drain barrier passive (new high-interaction endless affix)
    if ((e.soulDrainTimer || 0) > 0) {
      if ((e.postureBrokenTimer || 0) > 0 || (e.stunnedTimer || 0) > 0) {
        e.soulDrainTimer = 0;
        e.soulDrainCd = rand(5.5, 7.5);
      } else {
        e.soulDrainTimer = Math.max(0, e.soulDrainTimer - safeDt);
        e.soulDrainTick = (e.soulDrainTick ?? 0.5) - safeDt;
        const drainR = e.soulDrainRadius || 185;
        if (e.soulDrainTick <= 0) {
          e.soulDrainTick = 0.5;
          // Restore 6% posture per 0.5s (12%/s) to allies within barrier
          for (let aIdx = 0; aIdx < state.enemies.length; aIdx++) {
            const ally = state.enemies[aIdx];
            if (!ally || ally.dead || ally.isDummy) continue;
            if (dist(e.x, e.y, ally.x, ally.y) <= drainR + (ally.radius || 22)) {
              if ((ally.postureBrokenTimer || 0) <= 0 && ally.posture > 0) {
                ally.posture = Math.max(0, ally.posture - (ally.maxPosture || 60) * 0.06);
              }
            }
          }
          // Drain 2 shield/HP per 0.5s (4/s) from player if inside barrier
          if (player && !player.dead && dist(e.x, e.y, player.x, player.y) <= drainR + (player.radius || 18)) {
            if ((player.shield || 0) > 0) {
              player.shield = Math.max(0, player.shield - 2);
              state.vfx?.spawnFloatingText?.(player.x, player.y - 38, '噬盾 -2', '#7c3aed', 0.85);
            } else if ((player.invulnTimer || 0) <= 0) {
              player.hp = Math.max(1, player.hp - 2);
              state.vfx?.spawnFloatingText?.(player.x, player.y - 38, '噬魂 -2', '#7c3aed', 0.85);
            }
          }
        }
        if (e.soulDrainTimer <= 0) {
          e.soulDrainCd = rand(5.5, 7.5);
        }
      }
    } else if (hasAffix(e, 'soul_drain') && player && !player.dead && (e.postureBrokenTimer || 0) <= 0 && (e.stunnedTimer || 0) <= 0) {
      e.soulDrainCd = (e.soulDrainCd ?? rand(5.5, 7.5)) - safeDt;
      if (e.soulDrainCd <= 0 && e.state !== 'windup' && e.state !== 'dash_strike' && e.state !== 'charge' && e.state !== 'phantom_ambush_windup' && e.state !== 'counter_thrust_windup' && e.state !== 'channeling') {
        e.soulDrainMaxTimer = 2.6;
        e.soulDrainTimer = 2.6;
        e.soulDrainRadius = 185;
        e.soulDrainTick = 0.5;
        e.state = 'soul_drain';
        e.vx = 0;
        e.vy = 0;
        state.vfx?.spawnShockwave?.(e.x, e.y, 185, '#8b5cf6', 3.8);
        state.vfx?.spawnFloatingText?.(e.x, e.y - (e.radius || 22) - 34, '噬魂结界!', '#7c3aed', 1.18);
        state.audio?.playThunderDrumWarning?.();
      }
    }

    // Posture recovery
    if (e.postureBrokenTimer > 0) {
      e.postureBrokenTimer = Math.max(0, e.postureBrokenTimer - safeDt);
      e.parryable = false;
      e.parryWindowActive = false;
      e.parryRingProgress = 0;
      e.thrustLine = null;
      if (e.postureBrokenTimer <= 0) {
        e.posture = Math.round((e.maxPosture || 60) * 0.25);
        e.state = 'idle';
      }
    } else if (e.posture > 0) {
      if ((e.postureRegenDelay || 0) > 0) {
        e.postureRegenDelay -= safeDt;
      } else {
        e.posture = Math.max(0, e.posture - 8 * safeDt);
      }
    }

    if (e.stunnedTimer > 0) {
      e.stunnedTimer = Math.max(0, e.stunnedTimer - safeDt);
      e.parryable = false;
      e.parryWindowActive = false;
      e.thrustLine = null;
    }

    if (e.attackCd > 0 && e.postureBrokenTimer <= 0 && e.stunnedTimer <= 0) {
      e.attackCd = Math.max(0, e.attackCd - safeDt);
    }

    // Kicked bombers always continue flight countdown and collide with other enemies
    const isKickedBomber = e.type === 'bomber' && e.state === 'kicked';
    if (isKickedBomber) {
      e.stateTimer -= safeDt;
      e.fuseProgress = 1;
      let hitOther = false;
      for (let k = 0; k < state.enemies.length; k++) {
        const o = state.enemies[k];
        if (!o || o === e || o.dead || o.isDummy) continue;
        if (dist(e.x, e.y, o.x, o.y) <= (e.radius || 21) + (o.radius || 22) + 10) {
          hitOther = true;
          break;
        }
      }
      if (hitOther || e.stateTimer <= 0) {
        e.dead = true;
        e.hp = 0;
        explodeBomber(state, e);
        continue;
      }
    } else if (player && !player.dead && e.postureBrokenTimer <= 0 && e.stunnedTimer <= 0) {
      // Run AI only if not staggered or stunned and player exists
      updateSingleEnemyAI(e, player, state, safeDt, timeSec, tokenBudget);
      if (e.dead) continue;
    }

    // Separation force between living enemies so silhouettes stay crisp
    if (!isKickedBomber) {
      for (let j = i + 1; j < state.enemies.length; j++) {
        const o = state.enemies[j];
        if (!o || o.dead || o.isDummy || (o.type === 'bomber' && o.state === 'kicked')) continue;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const d = Math.hypot(dx, dy);
        const minD = (e.radius || 22) + (o.radius || 22) + 8;
        if (d > 0.001 && d < minD) {
          const push = (minD - d) * 4.5 * safeDt;
          const nx = dx / d;
          const ny = dy / d;
          e.x += nx * push;
          e.y += ny * push;
          o.x -= nx * push;
          o.y -= ny * push;
        }
      }
    }

    // Move & apply velocity damping
    const damp = isKickedBomber
      ? Math.pow(0.75, safeDt)
      : ((e.state === 'dash_strike' || e.state === 'charge') ? Math.pow(0.28, safeDt) : Math.pow(0.06, safeDt));
    const prevSpeed = Math.hypot(e.vx || 0, e.vy || 0);
    e.x += (e.vx || 0) * safeDt;
    e.y += (e.vy || 0) * safeDt;
    e.vx = (e.vx || 0) * damp;
    e.vy = (e.vy || 0) * damp;

    // Wall-slam detection against arena boundaries
    let slammed = false;
    let hitBoundary = false;
    let slamNormal = 0;
    if (e.x < pad) {
      e.x = pad;
      hitBoundary = true;
      slammed = prevSpeed > 180 && e.vx < -120;
      slamNormal = 0;
      e.vx = Math.abs(e.vx) * 0.35;
    } else if (e.x > ARENA.W - pad) {
      e.x = ARENA.W - pad;
      hitBoundary = true;
      slammed = prevSpeed > 180 && e.vx > 120;
      slamNormal = Math.PI;
      e.vx = -Math.abs(e.vx) * 0.35;
    }
    if (e.y < pad) {
      e.y = pad;
      hitBoundary = true;
      slammed = slammed || (prevSpeed > 180 && e.vy < -120);
      slamNormal = Math.PI * 0.5;
      e.vy = Math.abs(e.vy) * 0.35;
    } else if (e.y > ARENA.H - pad) {
      e.y = ARENA.H - pad;
      hitBoundary = true;
      slammed = slammed || (prevSpeed > 180 && e.vy > 120);
      slamNormal = -Math.PI * 0.5;
      e.vy = -Math.abs(e.vy) * 0.35;
    }
    if (isKickedBomber && hitBoundary) {
      e.dead = true;
      e.hp = 0;
      explodeBomber(state, e);
      continue;
    }
    if (slammed) {
      triggerWallSlam(state, e, prevSpeed, slamNormal);
      // Lancer hitting a wall at Shura 1+ immediately pivots into a quick parryable back-thrust (unless heavily stunned by Wall Slam perk!)
      if (
        !e.dead &&
        e.type === 'lancer' &&
        e.state === 'charge' &&
        effShura >= 1 &&
        !e.lancerBackThrustDone &&
        (e.stunnedTimer || 0) <= 0.25 &&
        player &&
        !player.dead
      ) {
        e.lancerBackThrustDone = true;
        e.stunnedTimer = 0;
        const btDur = Math.max(0.42, 0.52);
        e.state = 'windup';
        e.aimAngle = angleTo(e.x, e.y, player.x, player.y);
        e.facing = Math.cos(e.aimAngle) >= 0 ? 1 : -1;
        e.stateTimer = btDur;
        e._currentWindupDur = btDur;
        e.vx *= 0.2;
        e.vy *= 0.2;
        state.vfx?.spawnFloatingText?.(e.x, e.y - 42, '回马枪!', '#dc4a4a', 1.12);
      }
    }

    // Collide & slam into arena props (lantern, sake_jar, rock)
    if (Array.isArray(state.props)) {
      let explodedOnProp = false;
      for (let k = 0; k < state.props.length; k++) {
        const p = state.props[k];
        if (!p || p.broken || p.destroyed || p.type === 'dummy') continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d = Math.hypot(dx, dy);
        const minD = (e.radius || 22) + (p.radius || 22);
        if (d > 0.001 && d < minD) {
          if (isKickedBomber) {
            e.dead = true;
            e.hp = 0;
            explodeBomber(state, e);
            explodedOnProp = true;
            break;
          }
          const push = minD - d;
          const nx = dx / d;
          const ny = dy / d;
          e.x += nx * push;
          e.y += ny * push;
          if (prevSpeed > 185) {
            triggerWallSlam(state, e, prevSpeed, Math.atan2(ny, nx));
            damageProp(state, p, 18, { isHeavy: true, angle: Math.atan2(-ny, -nx) });
          }
        }
      }
      if (explodedOnProp) continue;
    }
  }
}

export function updateProjectiles(state, dt, timeSec = 0) {
  if (!state || !Array.isArray(state.projectiles)) return;
  const safeDt = clamp(dt || 0.016, 0, 0.05);
  const player = state.player;
  const targets = getAllTargets(state);

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    if (!p || p.dead) {
      state.projectiles.splice(i, 1);
      continue;
    }

    p.life -= safeDt;
    if (p.life <= 0) {
      if (p.blastRadius > 0 && p.fromPlayer) {
        state.vfx?.spawnShockwave?.(p.x, p.y, p.blastRadius, p.color || '#3b6ea8', 4.6);
        for (let t = 0; t < targets.length; t++) {
          if (dist(p.x, p.y, targets[t].x, targets[t].y) <= p.blastRadius + (targets[t].radius || 22)) {
            damageEnemy(state, targets[t], Math.round((p.damage || 20) * 0.85), {
              isProc: true,
              isReflected: Boolean(p.reflected),
              shatterShields: Boolean(p.shatterShields),
              postureFlat: p.reflected && (p.kind === 'crimson_orb' || p.kind === 'bomb') ? 45 : 0,
              hitstop: 0
            });
          }
        }
      } else if ((p.kind === 'bomb' || p.kind === 'crimson_orb') && p.blastRadius > 0) {
        state.vfx?.spawnShockwave?.(p.x, p.y, p.blastRadius, '#dc4a4a', 5.2);
        if (player && dist(p.x, p.y, player.x, player.y) <= p.blastRadius + 14) {
          damagePlayer(state, p.damage || 16, p.x, p.y);
        }
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    // Curved / boomerang enemy talisman steering
    if (!p.fromPlayer && p.curveRate && p.life > (p.curveStopLife ?? 0.6)) {
      const spd = Math.hypot(p.vx || 0, p.vy || 0) || 260;
      const nextA = Math.atan2(p.vy || 0, p.vx || 1) + p.curveRate * safeDt;
      p.vx = Math.cos(nextA) * spd;
      p.vy = Math.sin(nextA) * spd;
      p.angle = nextA;
    }

    // Homing steering for reflected talismans, homing petals, ink talismans, and gale sword waves
    if (p.homing && p.fromPlayer && targets.length > 0) {
      let nearest = null;
      let bestD = 540;
      for (let t = 0; t < targets.length; t++) {
        const cand = targets[t];
        if (!cand || cand.dead || (p.hitIds && p.hitIds.has(cand.id))) continue;
        const dd = dist(p.x, p.y, cand.x, cand.y);
        if (dd < bestD) {
          bestD = dd;
          nearest = cand;
        }
      }
      if (nearest) {
        const desired = angleTo(p.x, p.y, nearest.x, nearest.y);
        const curA = Math.atan2(p.vy || 0, p.vx || 1);
        const spd = Math.max(260, Math.hypot(p.vx || 0, p.vy || 0));
        const turnRate = p.reflected ? 8.8 : (p.turnRate || 6.4);
        const nextA = curA + clamp(angleDiff(curA, desired), -turnRate * safeDt, turnRate * safeDt);
        p.vx = Math.cos(nextA) * spd;
        p.vy = Math.sin(nextA) * spd;
        p.angle = nextA;
      }
    }

    p.x += (p.vx || 0) * safeDt;
    p.y += (p.vy || 0) * safeDt;
    if (p.kind === 'bomb') {
      p.vz = (p.vz || 0) - 520 * safeDt;
      p.z = Math.max(0, (p.z || 0) + p.vz * safeDt);
    }

    // Out-of-bounds cleanup
    if (p.x < -80 || p.x > ARENA.W + 80 || p.y < -80 || p.y > ARENA.H + 80) {
      state.projectiles.splice(i, 1);
      continue;
    }

    // Sword waves with cutTalismans can slice enemy projectiles mid-air!
    if (p.fromPlayer && p.cutTalismans) {
      for (let k = 0; k < state.projectiles.length; k++) {
        const other = state.projectiles[k];
        if (!other || other.dead || other.fromPlayer) continue;
        if (dist(p.x, p.y, other.x, other.y) <= (p.radius || 28) + (other.radius || 12)) {
          other.dead = true;
          state.vfx?.spawnHitSparks?.(other.x, other.y, p.angle || 0, 5, '#e2e8f0', false);
        }
      }
    }

    if (p.fromPlayer) {
      // Hit enemies / bosses
      let consumed = false;
      for (let t = 0; t < targets.length; t++) {
        const enemy = targets[t];
        if (!enemy || enemy.dead) continue;
        if (p.hitIds && p.hitIds.has(enemy.id)) continue;
        if (dist(p.x, p.y, enemy.x, enemy.y) > (p.radius || 12) + (enemy.radius || 22)) continue;

        // Parasol frontal projectile shield (non-reflected, non-heavy sword waves)
        if (enemy.type === 'parasol' && !p.reflected && p.kind !== 'sword_wave' && (enemy.postureBrokenTimer || 0) <= 0) {
          const fAngle = (enemy.facing || 1) >= 0 ? 0 : Math.PI;
          const incomingA = angleTo(enemy.x, enemy.y, p.x, p.y);
          if (Math.abs(angleDiff(fAngle, incomingA)) < 1.15) {
            state.vfx?.spawnHitSparks?.(p.x, p.y, incomingA, 5, '#f8efe4', false);
            state.vfx?.spawnFloatingText?.(enemy.x, enemy.y - 30, '伞御', '#9c4e5b', 0.9);
            p.dead = true;
            consumed = true;
            break;
          }
        }

        if (p.hitIds) p.hitIds.add(enemy.id);
        damageEnemy(state, enemy, p.damage || 20, {
          isProc: true,
          isReflected: Boolean(p.reflected),
          shatterShields: Boolean(p.shatterShields),
          applyMark: Boolean(p.applyMark),
          angle: p.angle || 0,
          knockback: p.reflected ? 170 : 65,
          hitstop: p.reflected ? 0.032 : 0,
          postureFlat: p.reflected
            ? (p.kind === 'crimson_orb' || p.kind === 'bomb'
              ? 48
              : (p.fromBossMirror ? 36 : 22))
            : 0
        });

        if (p.slowEnemy && !enemy.dead) enemy.slowTimer = Math.max(enemy.slowTimer || 0, p.slowDur || 1.8);
        if (p.staggerEnemy && !enemy.dead && !enemy.isBoss) {
          enemy.stunnedTimer = Math.max(enemy.stunnedTimer || 0, 0.45);
          applyPostureDamage(state, enemy, 12, 'ink_talisman');
        }

        // Mirror deflect Lv.2 / reflected bomb / reflected crimson orb AoE blast & Lv.3 Iai CD refund
        if (p.reflected && p.blastRadius > 0) {
          const isOrbOrBomb = p.kind === 'crimson_orb' || p.kind === 'bomb';
          state.vfx?.spawnShockwave?.(p.x, p.y, p.blastRadius, isOrbOrBomb ? '#dc3d56' : '#287eb8', isOrbOrBomb ? 6.2 : 4.4);
          if (isOrbOrBomb) {
            state.vfx?.spawnFloatingText?.(p.x, p.y - 32, p.kind === 'crimson_orb' ? '绯珠反爆!' : '爆弹反噬!', '#c93a5a', 1.24);
          }
          for (let j = 0; j < targets.length; j++) {
            const o = targets[j];
            if (o === enemy || o.dead) continue;
            if (dist(p.x, p.y, o.x, o.y) <= p.blastRadius + (o.radius || 22)) {
              damageEnemy(state, o, Math.round((p.damage || 20) * (isOrbOrBomb ? 0.95 : 0.65)), {
                isProc: true,
                isReflected: true,
                ignoreArmor: isOrbOrBomb,
                postureFlat: isOrbOrBomb ? 45 : 0,
                knockback: isOrbOrBomb ? 250 : 0,
                angle: angleTo(p.x, p.y, o.x, o.y),
                hitstop: 0
              });
            }
          }
        }
        if (p.reflected && (p.mirrorLv || 0) >= 3 && player) {
          player.iaiCooldownTimer = Math.max(0, (player.iaiCooldownTimer || 0) - 0.55);
        }

        if ((p.pierce || 0) > 0) {
          p.pierce -= 1;
        } else {
          p.dead = true;
          consumed = true;
          break;
        }
      }

      // Player / reflected projectiles can damage and destroy Shura Beacons
      if (!consumed && Array.isArray(state.shuraBeacons)) {
        for (let bIdx = state.shuraBeacons.length - 1; bIdx >= 0; bIdx--) {
          const beacon = state.shuraBeacons[bIdx];
          if (!beacon || beacon.broken || beacon.destroyed) continue;
          if (dist(p.x, p.y, beacon.x, beacon.y) <= (p.radius || 12) + (beacon.radius || 26)) {
            damageShuraBeacon(state, beacon, p.damage || 24, {
              isReflected: Boolean(p.reflected),
              angle: p.angle || 0
            });
            if ((p.pierce || 0) <= 0) {
              p.dead = true;
              consumed = true;
              break;
            }
            p.pierce -= 1;
          }
        }
      }

      if (!consumed && Array.isArray(state.props)) {
        for (let k = 0; k < state.props.length; k++) {
          const prop = state.props[k];
          if (!prop || prop.broken || prop.destroyed || prop.type === 'dummy') continue;
          if (dist(p.x, p.y, prop.x, prop.y) <= (p.radius || 12) + (prop.radius || 22)) {
            if (prop.type === 'sake_jar') {
              damageProp(state, prop, p.damage || 20, { isHeavy: true, angle: p.angle || 0 });
            }
            if ((p.pierce || 0) <= 0) {
              p.dead = true;
              break;
            }
          }
        }
      }
    } else if (player && !player.dead) {
      // Enemy projectile hitting player
      if (dist(p.x, p.y, player.x, player.y) <= (p.radius || 12) + (player.radius || 20) * 0.78) {
        const res = damagePlayer(state, p.damage || 14, p.x, p.y, { isProjectile: true });
        if (res.windBarrier) {
          if (getPerkLevel(state, 'wind_barrier') >= 3 && p.kind !== 'bomb') {
            p.fromPlayer = true;
            p.reflected = true;
            p.vx = -(p.vx || 0) * 1.6;
            p.vy = -(p.vy || 0) * 1.6;
            p.angle = Math.atan2(p.vy, p.vx);
            p.damage = Math.round((p.damage || 16) * 1.8);
          } else {
            p.dead = true;
          }
        } else if (!res.dodged) {
          p.dead = true;
        }
      }
    }
  }

  void timeSec;
}
