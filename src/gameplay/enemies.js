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
  damageEnemy,
  damagePlayer,
  damageProp,
  explodeBomber,
  triggerWallSlam,
  applyPostureDamage,
  triggerParrySuccess
} from './combat.js';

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

export function spawnEnemy(type, x, y, actScale = 1, eliteAffix = null) {
  const safeType = ENEMY_BASE_STATS[type] ? type : 'ronin';
  const base = ENEMY_BASE_STATS[safeType];
  const meta = ENEMY_CATALOG[safeType];
  const scale = Math.max(0.5, actScale || 1);

  let maxHp = Math.round(base.hp * scale);
  let maxPosture = Math.round(base.posture * (0.85 + 0.15 * scale));
  let speed = base.speed;
  let damage = Math.round(base.damage * (0.82 + 0.18 * scale));
  let atkCd = base.atkCd;

  if (safeType !== 'dummy' && eliteAffix) {
    maxHp = Math.round(maxHp * 1.65);
    maxPosture = Math.round(maxPosture * 1.45);
    damage = Math.round(damage * 1.2);
    if (eliteAffix === 'swift' || eliteAffix === 'haste') {
      speed *= 1.28;
      atkCd *= 0.78;
    } else if (eliteAffix === 'armored' || eliteAffix === 'iron') {
      maxHp = Math.round(maxHp * 1.25);
      maxPosture = Math.round(maxPosture * 1.25);
    } else if (eliteAffix === 'frenzied' || eliteAffix === 'frenzy') {
      damage = Math.round(damage * 1.18);
      atkCd *= 0.80;
    }
  }

  return {
    id: `enemy_${_enemyIdCounter++}`,
    type: safeType,
    name: meta.name,
    x: x ?? ARENA.W * 0.5,
    y: y ?? ARENA.H * 0.35,
    vx: 0,
    vy: 0,
    radius: base.radius * (eliteAffix ? 1.12 : 1.0),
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
    blastRadius: opts.blastRadius || 0,
    life: opts.life || 3.2,
    dead: false,
    z: opts.z || 0,
    vz: opts.vz || 0
  };
  state.projectiles.push(proj);
  return proj;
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
  const speedScale = (e.slowTimer > 0 ? 0.65 : 1.0);
  const moveSpd = e.speed * speedScale;
  const frenziedRate = (e.eliteAffix === 'frenzied' || e.eliteAffix === 'frenzy') ? 1.25 : 1.0;

  if (e.state !== 'dash_strike' && e.state !== 'charge' && e.state !== 'windup') {
    e.facing = dx >= -4 ? 1 : -1;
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
      e.attackCd = Math.max(e.attackCd, e.baseAtkCd * 0.45);
    }
    return;
  }

  // Type-specific behaviors
  if (e.type === 'ronin') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      const windupDur = 0.72 / frenziedRate;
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
        e.vx = Math.cos(e.aimAngle) * 440;
        e.vy = Math.sin(e.aimAngle) * 440;
        state.audio?.playWhoosh?.(0);
        state.vfx?.spawnSlash?.({
          x: e.x, y: e.y, angle: e.aimAngle, dir: 1, radius: 66, heavy: false,
          fillStyle: 'rgba(220, 74, 74, 0.45)', edgeStroke: '#dc4a4a', dur: 0.14
        });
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
        e.state = 'recover';
        e.stateTimer = 0.55;
        e.attackCd = e.baseAtkCd;
        e.parryable = false;
        e.parryWindowActive = false;
        e.parryRingProgress = 0;
      }
    } else {
      if (d <= 122 && e.attackCd <= 0) {
        if (tokenBudget && tokenBudget.active >= tokenBudget.max) {
          e.attackCd = rand(0.25, 0.50);
          strafeMeleeWait(e, toPlayer, d, moveSpd, dt);
        } else {
          if (tokenBudget) tokenBudget.active += 1;
          e.state = 'windup';
          e.aimAngle = toPlayer;
          e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
          e.stateTimer = 0.72 / frenziedRate;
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
      const windupDur = 0.92 / frenziedRate;
      e.parryable = true;
      e.parryRingProgress = clamp(1 - e.stateTimer / windupDur, 0, 1.02);
      e.parryWindowActive = e.parryRingProgress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
      if (e.stateTimer <= 0) {
        e.state = 'dash_strike';
        e.stateTimer = 0.24;
        e.dashElapsed = 0;
        e.attackHasHit = false;
        e.parryable = true;
        e.parryWindowActive = true;
        e.parryRingProgress = 1.0;
        e.vx = Math.cos(e.aimAngle) * 320;
        e.vy = Math.sin(e.aimAngle) * 320;
        state.audio?.playWhoosh?.(2);
        state.vfx?.spawnSlash?.({
          x: e.x, y: e.y, angle: e.aimAngle, dir: -1, radius: 92, heavy: true,
          fillStyle: 'rgba(185, 50, 50, 0.56)', edgeStroke: '#fff3cf', dur: 0.17
        });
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
        e.state = 'recover';
        e.stateTimer = 0.85;
        e.attackCd = e.baseAtkCd;
        e.parryable = false;
        e.parryWindowActive = false;
        e.parryRingProgress = 0;
      }
    } else {
      if (d <= 128 && e.attackCd <= 0) {
        if (tokenBudget && tokenBudget.active >= tokenBudget.max) {
          e.attackCd = rand(0.25, 0.50);
          strafeMeleeWait(e, toPlayer, d, moveSpd, dt);
        } else {
          if (tokenBudget) tokenBudget.active += 1;
          e.state = 'windup';
          e.aimAngle = toPlayer;
          e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
          e.stateTimer = 0.92 / frenziedRate;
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
        const isSpread = e.eliteAffix === 'mirror' || Math.random() < 0.45;
        if (isSpread) {
          for (const off of [-0.26, 0, 0.26]) {
            spawnEnemyProjectile(state, {
              x: e.x + Math.cos(toPlayer + off) * 20,
              y: e.y + Math.sin(toPlayer + off) * 20,
              angle: toPlayer + off,
              speed: 290,
              kind: 'talisman',
              damage: e.damage
            });
          }
        } else {
          spawnEnemyProjectile(state, {
            x: e.x + Math.cos(toPlayer) * 20,
            y: e.y + Math.sin(toPlayer) * 20,
            angle: toPlayer,
            speed: 335,
            kind: 'talisman',
            damage: e.damage
          });
        }
        e.state = 'recover';
        e.stateTimer = 0.45;
        e.attackCd = e.baseAtkCd;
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
        e.stateTimer = 0.48;
      }
    }
  } else if (e.type === 'ninja') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      const windupDur = 0.58 / frenziedRate;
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
        e.vx = Math.cos(e.aimAngle) * 620;
        e.vy = Math.sin(e.aimAngle) * 620;
        state.vfx?.spawnAfterimage?.(e.x, e.y, e.facing, '#2c4c57', 0);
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
        e.stateTimer = 0.42;
        e.attackCd = e.baseAtkCd;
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
          // Throw swift shurikens
          for (const off of [-0.16, 0.16]) {
            spawnEnemyProjectile(state, {
              x: e.x, y: e.y, angle: toPlayer + off, speed: 440,
              kind: 'shuriken', radius: 9, damage: Math.round(e.damage * 0.78), color: '#3a4654'
            });
          }
          e.attackCd = e.baseAtkCd * 0.78;
        } else if (d <= 250) {
          if (tokenBudget && tokenBudget.active >= tokenBudget.max) {
            e.attackCd = rand(0.25, 0.50);
            strafeMeleeWait(e, toPlayer, d, moveSpd, dt);
          } else {
            if (tokenBudget) tokenBudget.active += 1;
            e.state = 'windup';
            e.aimAngle = toPlayer;
            e.facing = Math.cos(toPlayer) >= 0 ? 1 : -1;
            e.stateTimer = 0.58 / frenziedRate;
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
        // Release spiral deflectable talisman barrage
        const count = e.eliteAffix ? 8 : 6;
        for (let i = 0; i < count; i++) {
          const a = e.spiralAngle + (Math.PI * 2 * i) / count;
          spawnEnemyProjectile(state, {
            x: e.x + Math.cos(a) * 24,
            y: e.y + Math.sin(a) * 24,
            angle: a,
            speed: 245,
            kind: 'talisman',
            color: '#d9536f',
            damage: e.damage
          });
        }
        e.spiralAngle += 0.45;
        e.state = 'recover';
        e.stateTimer = 0.65;
        e.attackCd = e.baseAtkCd;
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
        // Summon glowing thunder drum ring at player position (1.05s telegraph)
        if (!Array.isArray(state.hazardRings)) state.hazardRings = [];
        const rings = e.eliteAffix ? 2 : 1;
        for (let r = 0; r < rings; r++) {
          const ox = r === 0 ? 0 : rand(-115, 115);
          const oy = r === 0 ? 0 : rand(-115, 115);
          state.hazardRings.push({
            x: clamp(player.x + player.vx * 0.25 + ox, ARENA.MARGIN + 40, ARENA.W - ARENA.MARGIN - 40),
            y: clamp(player.y + player.vy * 0.25 + oy, ARENA.MARGIN + 40, ARENA.H - ARENA.MARGIN - 40),
            radius: 76,
            timer: 1.05,
            maxTimer: 1.05,
            damage: e.damage,
            kind: 'thunder',
            color: '#3b6ea8',
            triggered: false,
            ownerId: e.id
          });
        }
        state.audio?.playThunderDrumWarning?.();
        e.state = 'recover';
        e.stateTimer = 0.60;
        e.attackCd = e.baseAtkCd;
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
        e.state = 'windup';
        e.stateTimer = 0.55;
      }
    }
  } else if (e.type === 'lancer') {
    if (e.state === 'windup') {
      e.stateTimer -= dt;
      const windupDur = 0.88 / frenziedRate;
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
        e.vx = Math.cos(e.aimAngle) * 760;
        e.vy = Math.sin(e.aimAngle) * 760;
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
        e.state = 'recover';
        e.stateTimer = 0.72;
        e.attackCd = e.baseAtkCd;
        e.parryable = false;
        e.parryWindowActive = false;
        e.parryRingProgress = 0;
      }
    } else {
      if (e.attackCd <= 0 && d <= 390) {
        if (tokenBudget && tokenBudget.active >= tokenBudget.max) {
          e.attackCd = rand(0.25, 0.50);
          strafeMeleeWait(e, toPlayer, d, moveSpd, dt);
        } else {
          if (tokenBudget) tokenBudget.active += 1;
          e.state = 'windup';
          e.aimAngle = toPlayer;
          e.stateTimer = 0.88 / frenziedRate;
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
      && (en.state === 'windup' || en.state === 'dash_strike' || en.state === 'charge')
      && (en.postureBrokenTimer || 0) <= 0
      && (en.stunnedTimer || 0) <= 0
    ) {
      activeMeleeCount += 1;
    }
  }
  const maxMeleeTokens = 2 + ((state.run?.shuraDepth || 0) > 0 ? 1 : 0);
  const tokenBudget = { active: activeMeleeCount, max: maxMeleeTokens };

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (!e || e.dead) continue;

    // Decay common visual/status timers
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - safeDt);
    if (e.splitOffset > 0) {
      e.splitOffset = Math.max(0, e.splitOffset - (COMBAT_PHYSICS.SPLIT_OFFSET_HEAVY / COMBAT_PHYSICS.SPLIT_DECAY_DUR) * safeDt);
    }
    if (e.vulnerableTimer > 0) e.vulnerableTimer = Math.max(0, e.vulnerableTimer - safeDt);
    if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - safeDt);
    if (e.wallSlamCd > 0) e.wallSlamCd = Math.max(0, e.wallSlamCd - safeDt);
    e.sx = lerp(e.sx || 1, 1, clamp(safeDt * 14, 0, 1));
    e.sy = lerp(e.sy || 1, 1, clamp(safeDt * 14, 0, 1));

    // Dojo wooden dummy stays rooted
    if (e.isDummy || e.type === 'dummy') {
      continue;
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
            damageEnemy(state, targets[t], Math.round((p.damage || 20) * 0.85), { isProc: true, hitstop: 0 });
          }
        }
      } else if (p.kind === 'bomb' && p.blastRadius > 0) {
        state.vfx?.spawnShockwave?.(p.x, p.y, p.blastRadius, '#dc4a4a', 5.2);
        if (player && dist(p.x, p.y, player.x, player.y) <= p.blastRadius + 14) {
          damagePlayer(state, p.damage || 16, p.x, p.y);
        }
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    // Homing steering for reflected talismans, homing petals, and ink talismans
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
        const turnRate = p.reflected ? 8.8 : 6.4;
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
          applyMark: Boolean(p.applyMark),
          angle: p.angle || 0,
          knockback: p.reflected ? 170 : 65,
          hitstop: p.reflected ? 0.032 : 0,
          postureFlat: p.reflected ? 22 : 0
        });

        if (p.slowEnemy && !enemy.dead) enemy.slowTimer = Math.max(enemy.slowTimer || 0, p.slowDur || 1.8);
        if (p.staggerEnemy && !enemy.dead && !enemy.isBoss) {
          enemy.stunnedTimer = Math.max(enemy.stunnedTimer || 0, 0.45);
          applyPostureDamage(state, enemy, 12, 'ink_talisman');
        }

        // Mirror deflect Lv.2 AoE blast & Lv.3 Iai CD refund
        if (p.reflected && p.blastRadius > 0) {
          state.vfx?.spawnShockwave?.(p.x, p.y, p.blastRadius, '#287eb8', 4.4);
          for (let j = 0; j < targets.length; j++) {
            const o = targets[j];
            if (o === enemy || o.dead) continue;
            if (dist(p.x, p.y, o.x, o.y) <= p.blastRadius + (o.radius || 22)) {
              damageEnemy(state, o, Math.round((p.damage || 20) * 0.65), { isProc: true, hitstop: 0 });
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
