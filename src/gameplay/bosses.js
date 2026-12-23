/**
 * HAKUJU: Blade of Drifting Petals
 * Three multi-phase bosses:
 * - Fujiwara (Act 1 落樱剑豪·藤原残雪): sakura lunges, phantom cross-iai, 2-beat parry
 * - Suiyu (Act 2 竹林鬼伞·翠羽夫人): parasol dash, spiral barrage, 3-parasol illusion dance
 * - Kyogetsu (Act 3 白玉天剑·镜月大君): mirror shards, 3-beat parry flurry, spatial judgement lines
 */

import { ARENA, COMBAT_PHYSICS } from '../core/constants.js';
import {
  clamp,
  lerp,
  dist,
  angleTo,
  angleDiff,
  pointToSegmentDist,
  rand
} from '../core/math.js';
import {
  damagePlayer,
  addScreenShake,
  triggerParrySuccess
} from './combat.js';

export const BOSS_CATALOG = {
  fujiwara: {
    id: 'fujiwara',
    bossId: 'fujiwara',
    name: '藤原残雪',
    title: '落樱剑豪',
    act: 0,
    iconGlyph: '藤',
    desc: '旧庭守护者，以疾速三连落樱突刺与居合残影横绝晨雾。',
    description: '旧庭守护者，以疾速三连落樱突刺与居合残影横绝晨雾。',
    lore: '晨雾樱庭昔日的主人，残瓣未落尽前其刀意亦不肯收鞘。',
    parryTip: '第二阶段留意红环二连拍节奏与交叉居合预告线，顺势弹反即可重创架势。'
  },
  suiyu: {
    id: 'suiyu',
    bossId: 'suiyu',
    name: '翠羽夫人',
    title: '竹林鬼伞',
    act: 1,
    iconGlyph: '羽',
    desc: '隐于竹苑的奇诡巫女，善驱旋伞弹幕与竹枪阵环，二阶段化生三重幻伞。',
    description: '隐于竹苑的奇诡巫女，善驱旋伞弹幕与竹枪阵环，二阶段化生三重幻伞。',
    lore: '羽扇轻摇间万叶成刃，真身常藏于舞伞虚影之后伺机反扑。',
    parryTip: '二阶段紧盯闪烁红环的真身，成功招架可一口气震碎全部幻影伞！'
  },
  kyogetsu: {
    id: 'kyogetsu',
    bossId: 'kyogetsu',
    name: '镜月大君',
    title: '白玉天剑',
    act: 2,
    iconGlyph: '镜',
    desc: '坐镇云海白玉天坛的终极剑圣，统御浮游镜刃、三连弹反狂澜与全屏裁断线。',
    description: '坐镇云海白玉天坛的终极剑圣，统御浮游镜刃、三连弹反狂澜与全屏裁断线。',
    lore: '执白玉天镜裁断昼夜之人，每一道金线落处皆如晴空裂帛。',
    parryTip: '三连快节奏弹反需顺拍接刃；裁断线闪亮前务必退入空隙或借居合无敌穿越。'
  }
};

const BOSS_BASE_STATS = {
  fujiwara: { hp: 820,  posture: 180, speed: 195, damage: 20, radius: 36 },
  suiyu:    { hp: 1080, posture: 200, speed: 215, damage: 22, radius: 35 },
  kyogetsu: { hp: 1420, posture: 240, speed: 205, damage: 25, radius: 38 }
};

export function spawnBoss(bossId, actScale = 1) {
  const safeId = BOSS_BASE_STATS[bossId] ? bossId : 'fujiwara';
  const base = BOSS_BASE_STATS[safeId];
  const meta = BOSS_CATALOG[safeId];
  const scale = Math.max(0.65, actScale || 1);

  const maxHp = Math.round(base.hp * scale);
  const maxPosture = Math.round(base.posture * (0.88 + 0.12 * scale));

  return {
    id: `boss_${safeId}`,
    bossId: safeId,
    type: safeId,
    name: meta.name,
    title: meta.title,
    x: ARENA.W * 0.5,
    y: ARENA.H * 0.28,
    vx: 0,
    vy: 0,
    radius: base.radius,
    hp: maxHp,
    maxHp,
    posture: 0,
    maxPosture,
    postureBrokenTimer: 0,
    postureRegenDelay: 0,
    phase: 1,
    phaseTransitionTimer: 0,
    speed: base.speed,
    damage: Math.round(base.damage * (0.85 + 0.15 * scale)),
    facing: 1,
    state: 'idle',
    stateTimer: 1.0,
    patternIndex: 0,
    subStep: 0,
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
    dead: false,
    isBoss: true,
    isDummy: false,
    parryChainRemaining: 0,
    judgementLines: [],
    aimAngle: 0,
    spiralAngle: 0,
    attackHasHit: false,
    dashElapsed: 0
  };
}

function emitBossProjectile(state, opts) {
  if (!Array.isArray(state.projectiles)) state.projectiles = [];
  const angle = opts.angle || 0;
  const speed = opts.speed || 320;
  const kind = opts.kind || 'talisman';
  state.projectiles.push({
    x: opts.x,
    y: opts.y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle,
    radius: opts.radius || 12,
    kind,
    type: kind,
    color: opts.color || '#dc4a4a',
    damage: opts.damage || 18,
    fromPlayer: false,
    reflected: false,
    homing: false,
    blastRadius: 0,
    life: opts.life || 3.4,
    dead: false,
    z: 0
  });
}

function spawnJudgementLine(boss, x1, y1, x2, y2, delay, width, damage, color) {
  if (!Array.isArray(boss.judgementLines)) boss.judgementLines = [];
  boss.judgementLines.push({
    x1,
    y1,
    x2,
    y2,
    angle: angleTo(x1, y1, x2, y2),
    width,
    timer: delay,
    maxTimer: delay,
    damage,
    color,
    triggered: false
  });
}

function updateJudgementLines(boss, state, dt) {
  if (!Array.isArray(boss.judgementLines) || boss.judgementLines.length === 0) return;
  const player = state.player;
  for (let i = boss.judgementLines.length - 1; i >= 0; i--) {
    const ln = boss.judgementLines[i];
    ln.timer -= dt;
    if (ln.timer > 0) continue;

    boss.judgementLines.splice(i, 1);
    ln.triggered = true;
    state.audio?.playIaiDetonate?.(2);
    state.vfx?.spawnIaiRibbon?.(ln.x1, ln.y1, ln.x2, ln.y2, ln.color || '#d8b268');
    state.vfx?.spawnCutLine?.(
      (ln.x1 + ln.x2) * 0.5,
      (ln.y1 + ln.y2) * 0.5,
      ln.angle,
      Math.hypot(ln.x2 - ln.x1, ln.y2 - ln.y1),
      '#ffffff',
      ln.width * 0.65
    );
    addScreenShake(state, 9.0, ln.angle);

    if (player && !player.dead) {
      const seg = pointToSegmentDist(player.x, player.y, ln.x1, ln.y1, ln.x2, ln.y2);
      if (seg.dist <= ln.width * 0.5 + (player.radius || 18) * 0.7) {
        damagePlayer(state, ln.damage || boss.damage, seg.nearX, seg.nearY);
      }
    }
  }
}

function enterPhaseTwo(boss, state) {
  boss.phase = 2;
  boss.phaseTransitionTimer = 1.15;
  boss.state = 'phase_transition';
  boss.stateTimer = 1.15;
  boss.parryable = false;
  boss.parryWindowActive = false;
  boss.parryRingProgress = 0;
  boss.parryChainRemaining = 0;
  boss.vx = 0;
  boss.vy = 0;
  boss.posture = 0;
  boss.postureBrokenTimer = 0;
  boss.patternIndex = 0;
  boss.subStep = 0;

  state.audio?.playBossPhase?.();
  addScreenShake(state, 14.0);

  if (boss.bossId === 'fujiwara') {
    state.vfx?.spawnShockwave?.(boss.x, boss.y, 290, '#f48fb1', 7.2);
    state.vfx?.applyWindImpulse?.(boss.x, boss.y, 0, 520, 420);
    state.vfx?.spawnFloatingText?.(boss.x, boss.y - 68, '残樱怒放 · 二阶', '#c93a5a', 1.42);
  } else if (boss.bossId === 'suiyu') {
    state.vfx?.spawnShockwave?.(boss.x, boss.y, 290, '#3f9671', 7.2);
    state.vfx?.applyWindImpulse?.(boss.x, boss.y, 0, 520, 420);
    state.vfx?.spawnFloatingText?.(boss.x, boss.y - 68, '三影鬼伞 · 二阶', '#2f7a56', 1.42);
    spawnSuiyuClones(boss, state);
  } else {
    state.vfx?.spawnShockwave?.(boss.x, boss.y, 320, '#d8b268', 8.0);
    state.vfx?.applyWindImpulse?.(boss.x, boss.y, 0, 560, 460);
    state.vfx?.spawnFloatingText?.(boss.x, boss.y - 68, '天镜裁断 · 二阶', '#c4963e', 1.42);
  }
}

function spawnSuiyuClones(boss, state) {
  state.bossClones = [];
  for (let i = 0; i < 3; i++) {
    const a = (Math.PI * 2 * i) / 3;
    state.bossClones.push({
      id: `suiyu_clone_${i}`,
      x: boss.x + Math.cos(a) * 145,
      y: boss.y + Math.sin(a) * 95,
      angle: a,
      orbitR: 155,
      radius: 24,
      dead: false,
      isIllusion: true,
      bobPhase: i * 2.1
    });
  }
}

function updateFujiwara(boss, player, state, dt) {
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const d = Math.hypot(dx, dy) || 0.001;
  const toPlayer = Math.atan2(dy, dx);
  const p2 = boss.phase >= 2;

  if (boss.state === 'idle') {
    boss.facing = dx >= 0 ? 1 : -1;
    boss.vx = lerp(boss.vx, Math.cos(toPlayer) * boss.speed * 0.72, dt * 4);
    boss.vy = lerp(boss.vy, Math.sin(toPlayer) * boss.speed * 0.72, dt * 4);
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      const pat = boss.patternIndex % (p2 ? 4 : 3);
      boss.patternIndex += 1;
      boss.subStep = 0;
      if (pat === 0) {
        // Sakura lunge (3-hit in P1, 2-beat parry combo in P2)
        boss.state = 'sakura_lunge_windup';
        boss.aimAngle = toPlayer;
        boss.parryChainRemaining = p2 ? 1 : 0;
        boss.stateTimer = p2 ? 0.68 : 0.78;
        boss.vx = 0;
        boss.vy = 0;
      } else if (pat === 1) {
        // Fan sakura talismans
        boss.state = 'fan_talisman';
        boss.stateTimer = 0.56;
        boss.aimAngle = toPlayer;
      } else if (pat === 2) {
        // Wide sweeping crescent arc
        boss.state = 'arc_windup';
        boss.aimAngle = toPlayer;
        boss.stateTimer = 0.82;
      } else {
        // P2: Phantom Cross-Iai judgement lines
        boss.state = 'phantom_iai';
        boss.stateTimer = 1.05;
        const cx = player.x;
        const cy = player.y;
        const a1 = rand(-0.55, 0.55);
        const a2 = a1 + Math.PI * 0.5;
        spawnJudgementLine(boss, cx - Math.cos(a1) * 520, cy - Math.sin(a1) * 520, cx + Math.cos(a1) * 520, cy + Math.sin(a1) * 520, 0.92, 34, boss.damage, '#e46278');
        spawnJudgementLine(boss, cx - Math.cos(a2) * 520, cy - Math.sin(a2) * 520, cx + Math.cos(a2) * 520, cy + Math.sin(a2) * 520, 1.08, 34, boss.damage, '#e46278');
      }
    }
  } else if (boss.state === 'parry_chain_next') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'sakura_lunge_windup';
      boss.aimAngle = toPlayer;
      boss.stateTimer = 0.54;
    }
  } else if (boss.state === 'sakura_lunge_windup') {
    const dur = p2 ? 0.68 : 0.78;
    boss.stateTimer -= dt;
    boss.parryable = true;
    boss.parryRingProgress = clamp(1 - boss.stateTimer / dur, 0, 1.02);
    boss.parryWindowActive = boss.parryRingProgress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
    boss.facing = Math.cos(boss.aimAngle) >= 0 ? 1 : -1;
    if (boss.stateTimer <= 0) {
      boss.state = 'sakura_lunge_dash';
      boss.stateTimer = 0.22;
      boss.dashElapsed = 0;
      boss.attackHasHit = false;
      boss.parryable = true;
      boss.parryWindowActive = true;
      boss.parryRingProgress = 1.0;
      boss.vx = Math.cos(boss.aimAngle) * 760;
      boss.vy = Math.sin(boss.aimAngle) * 760;
      state.audio?.playWhoosh?.(2);
      state.vfx?.spawnSlash?.({
        x: boss.x, y: boss.y, angle: boss.aimAngle, dir: boss.subStep % 2 === 0 ? 1 : -1,
        radius: 108, heavy: true, fillStyle: 'rgba(244, 143, 177, 0.58)', edgeStroke: '#dc4a4a', dur: 0.16
      });
    }
  } else if (boss.state === 'sakura_lunge_dash') {
    boss.stateTimer -= dt;
    boss.dashElapsed = (boss.dashElapsed || 0) + dt;
    const inGrace = boss.dashElapsed <= (COMBAT_PHYSICS.PARRY_ACTIVE_GRACE_SEC ?? 0.14) && !boss.attackHasHit;
    boss.parryable = inGrace;
    boss.parryWindowActive = inGrace;
    if (inGrace) boss.parryRingProgress = 1.0;
    if (!boss.attackHasHit && dist(boss.x, boss.y, player.x, player.y) <= boss.radius + 54) {
      if ((player.parryActiveTimer || 0) > 0 && Math.abs(angleDiff(player.aimAngle || 0, angleTo(player.x, player.y, boss.x, boss.y))) <= 1.35) {
        boss.attackHasHit = true;
        boss.vx = 0;
        boss.vy = 0;
        triggerParrySuccess(state, boss);
        return;
      }
      boss.attackHasHit = true;
      boss.parryable = false;
      boss.parryWindowActive = false;
      damagePlayer(state, boss.damage, boss.x, boss.y);
    }
    if (boss.stateTimer <= 0) {
      boss.subStep += 1;
      boss.parryable = false;
      boss.parryWindowActive = false;
      boss.parryRingProgress = 0;
      if (boss.subStep < (p2 ? 2 : 3)) {
        boss.state = 'sakura_lunge_windup';
        boss.aimAngle = toPlayer;
        boss.stateTimer = p2 ? 0.54 : 0.62;
      } else {
        boss.state = 'idle';
        boss.stateTimer = p2 ? 0.72 : 1.05;
      }
    }
  } else if (boss.state === 'fan_talisman') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      const count = p2 ? 7 : 5;
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) * 0.5) * 0.22;
        emitBossProjectile(state, {
          x: boss.x + Math.cos(toPlayer + off) * 32,
          y: boss.y + Math.sin(toPlayer + off) * 32,
          angle: toPlayer + off,
          speed: p2 ? 365 : 320,
          kind: 'talisman',
          color: '#e46278',
          damage: Math.round(boss.damage * 0.78)
        });
      }
      state.audio?.playSwordWave?.();
      boss.state = 'idle';
      boss.stateTimer = p2 ? 0.85 : 1.2;
    }
  } else if (boss.state === 'arc_windup') {
    boss.stateTimer -= dt;
    boss.parryable = true;
    boss.parryRingProgress = clamp(1 - boss.stateTimer / 0.82, 0, 1.02);
    boss.parryWindowActive = boss.parryRingProgress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
    if (boss.stateTimer <= 0) {
      boss.parryable = false;
      boss.parryRingProgress = 0;
      state.audio?.playSwordWave?.();
      state.vfx?.spawnSlash?.({
        x: boss.x, y: boss.y, angle: toPlayer, dir: 1,
        radius: 145, heavy: true, fillStyle: 'rgba(255, 224, 232, 0.72)', edgeStroke: '#c93a5a', dur: 0.18
      });
      emitBossProjectile(state, {
        x: boss.x + Math.cos(toPlayer) * 36, y: boss.y + Math.sin(toPlayer) * 36,
        angle: toPlayer, speed: 440, kind: 'sword_wave', radius: 34, color: '#df4c6b', damage: boss.damage
      });
      if (d <= 155) damagePlayer(state, boss.damage, boss.x, boss.y);
      boss.state = 'idle';
      boss.stateTimer = p2 ? 0.78 : 1.1;
    }
  } else if (boss.state === 'phantom_iai') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'idle';
      boss.stateTimer = 0.9;
    }
  }
}

function updateSuiyu(boss, player, state, dt, timeSec) {
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const toPlayer = Math.atan2(dy, dx);
  const p2 = boss.phase >= 2;

  // Orbit shadow parasols around arena in P2
  if (p2 && Array.isArray(state.bossClones) && state.bossClones.length > 0) {
    for (let i = 0; i < state.bossClones.length; i++) {
      const cl = state.bossClones[i];
      if (cl.dead) continue;
      cl.angle += dt * 1.4;
      cl.x = clamp(boss.x + Math.cos(cl.angle) * cl.orbitR, ARENA.MARGIN + 40, ARENA.W - ARENA.MARGIN - 40);
      cl.y = clamp(boss.y + Math.sin(cl.angle) * (cl.orbitR * 0.65), ARENA.MARGIN + 40, ARENA.H - ARENA.MARGIN - 40);
    }
  }

  if (boss.state === 'idle') {
    boss.facing = dx >= 0 ? 1 : -1;
    const strafe = toPlayer + Math.PI * 0.5;
    boss.vx = lerp(boss.vx, Math.cos(strafe) * boss.speed * 0.55, dt * 4);
    boss.vy = lerp(boss.vy, Math.sin(strafe) * boss.speed * 0.55, dt * 4);
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      const pat = boss.patternIndex % (p2 ? 4 : 3);
      boss.patternIndex += 1;
      if (pat === 0) {
        boss.state = 'parasol_dash_windup';
        boss.aimAngle = toPlayer;
        boss.stateTimer = p2 ? 0.72 : 0.84;
        boss.vx = 0;
        boss.vy = 0;
      } else if (pat === 1) {
        boss.state = 'spiral_barrage';
        boss.stateTimer = p2 ? 1.5 : 1.1;
        boss.subStep = 0;
      } else if (pat === 2) {
        boss.state = 'bamboo_rings';
        boss.stateTimer = 0.75;
        if (!Array.isArray(state.hazardRings)) state.hazardRings = [];
        const ringCount = p2 ? 4 : 3;
        for (let r = 0; r < ringCount; r++) {
          const ox = r === 0 ? 0 : rand(-170, 170);
          const oy = r === 0 ? 0 : rand(-130, 130);
          state.hazardRings.push({
            x: clamp(player.x + ox, ARENA.MARGIN + 50, ARENA.W - ARENA.MARGIN - 50),
            y: clamp(player.y + oy, ARENA.MARGIN + 50, ARENA.H - ARENA.MARGIN - 50),
            radius: 78,
            timer: 1.05,
            maxTimer: 1.05,
            damage: boss.damage,
            kind: 'bamboo',
            color: '#4f9a65',
            triggered: false,
            ownerId: boss.id
          });
        }
      } else {
        // P2: Respawn shadow parasols if shattered and reposition
        if (!state.bossClones || state.bossClones.length === 0) {
          spawnSuiyuClones(boss, state);
        }
        boss.state = 'parasol_dash_windup';
        boss.aimAngle = toPlayer;
        boss.stateTimer = 0.72;
      }
    }
  } else if (boss.state === 'parasol_dash_windup') {
    const dur = p2 ? 0.72 : 0.84;
    boss.stateTimer -= dt;
    boss.parryable = true;
    boss.parryRingProgress = clamp(1 - boss.stateTimer / dur, 0, 1.02);
    boss.parryWindowActive = boss.parryRingProgress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
    boss.facing = Math.cos(boss.aimAngle) >= 0 ? 1 : -1;
    if (boss.stateTimer <= 0) {
      boss.state = 'parasol_dash';
      boss.stateTimer = 0.28;
      boss.dashElapsed = 0;
      boss.parryable = true;
      boss.parryWindowActive = true;
      boss.parryRingProgress = 1.0;
      boss.attackHasHit = false;
      boss.vx = Math.cos(boss.aimAngle) * 790;
      boss.vy = Math.sin(boss.aimAngle) * 790;
      state.audio?.playWhoosh?.(2);
    }
  } else if (boss.state === 'parasol_dash') {
    boss.stateTimer -= dt;
    boss.dashElapsed = (boss.dashElapsed || 0) + dt;
    const inGrace = boss.dashElapsed <= (COMBAT_PHYSICS.PARRY_ACTIVE_GRACE_SEC ?? 0.14) && !boss.attackHasHit;
    boss.parryable = inGrace;
    boss.parryWindowActive = inGrace;
    if (inGrace) boss.parryRingProgress = 1.0;
    if (!boss.attackHasHit && dist(boss.x, boss.y, player.x, player.y) <= boss.radius + 48) {
      if ((player.parryActiveTimer || 0) > 0 && Math.abs(angleDiff(player.aimAngle || 0, angleTo(player.x, player.y, boss.x, boss.y))) <= 1.35) {
        boss.attackHasHit = true;
        boss.vx = 0;
        boss.vy = 0;
        triggerParrySuccess(state, boss);
        return;
      }
      boss.attackHasHit = true;
      boss.parryable = false;
      boss.parryWindowActive = false;
      damagePlayer(state, boss.damage, boss.x, boss.y);
    }
    if (boss.stateTimer <= 0) {
      boss.parryable = false;
      boss.parryWindowActive = false;
      boss.parryRingProgress = 0;
      boss.state = 'idle';
      boss.stateTimer = p2 ? 0.78 : 1.05;
    }
  } else if (boss.state === 'spiral_barrage') {
    boss.stateTimer -= dt;
    boss.subStep += dt;
    if (boss.subStep >= (p2 ? 0.14 : 0.19)) {
      boss.subStep = 0;
      boss.spiralAngle += 0.36;
      const arms = p2 ? 4 : 3;
      for (let i = 0; i < arms; i++) {
        const a = boss.spiralAngle + (Math.PI * 2 * i) / arms;
        emitBossProjectile(state, {
          x: boss.x + Math.cos(a) * 28,
          y: boss.y + Math.sin(a) * 28,
          angle: a,
          speed: p2 ? 290 : 255,
          kind: i % 2 === 0 ? 'feather' : 'talisman',
          color: '#3f9671',
          damage: Math.round(boss.damage * 0.76)
        });
      }
    }
    if (boss.stateTimer <= 0) {
      boss.state = 'idle';
      boss.stateTimer = p2 ? 0.85 : 1.1;
    }
  } else if (boss.state === 'bamboo_rings') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'idle';
      boss.stateTimer = p2 ? 0.8 : 1.0;
    }
  }

  void timeSec;
}

function updateKyogetsu(boss, player, state, dt) {
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const toPlayer = Math.atan2(dy, dx);
  const p2 = boss.phase >= 2;

  if (boss.state === 'idle') {
    boss.facing = dx >= 0 ? 1 : -1;
    boss.vx = lerp(boss.vx, Math.cos(toPlayer + 1.57) * boss.speed * 0.45, dt * 3.5);
    boss.vy = lerp(boss.vy, Math.sin(toPlayer + 1.57) * boss.speed * 0.45, dt * 3.5);
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      const pat = boss.patternIndex % (p2 ? 4 : 3);
      boss.patternIndex += 1;
      boss.subStep = 0;
      if (pat === 0) {
        // Mirror Shard Volley
        boss.state = 'mirror_volley';
        boss.stateTimer = 0.6;
      } else if (pat === 1) {
        // Giant crescent waves
        boss.state = 'crescent_storm';
        boss.stateTimer = p2 ? 1.15 : 0.75;
      } else if (pat === 2) {
        // Signature 3-beat Sekiro parry flurry!
        boss.state = 'parry_flurry_windup';
        boss.aimAngle = toPlayer;
        boss.parryChainRemaining = 2;
        boss.stateTimer = 0.66;
        boss.vx = 0;
        boss.vy = 0;
      } else {
        // P2: Daylight Spatial Judgement Lines across the entire arena!
        boss.state = 'judgement_cast';
        boss.stateTimer = 1.45;
        boss.vx = 0;
        boss.vy = 0;
        const count = 4;
        for (let k = 0; k < count; k++) {
          const isHoriz = k % 2 === 0;
          if (isHoriz) {
            const y = clamp(ARENA.MARGIN + 95 + (k === 0 ? player.y * 0.45 : player.y * 0.85) % (ARENA.H - ARENA.MARGIN * 2 - 140), ARENA.MARGIN + 80, ARENA.H - ARENA.MARGIN - 80);
            spawnJudgementLine(boss, 0, y, ARENA.W, y, 1.05 + k * 0.08, 38, boss.damage, '#d8b268');
          } else {
            const x = clamp(ARENA.MARGIN + 110 + (k === 1 ? player.x * 0.55 : player.x * 0.95) % (ARENA.W - ARENA.MARGIN * 2 - 160), ARENA.MARGIN + 90, ARENA.W - ARENA.MARGIN - 90);
            spawnJudgementLine(boss, x, 0, x, ARENA.H, 1.05 + k * 0.08, 38, boss.damage, '#5c93c4');
          }
        }
        state.vfx?.spawnFloatingText?.(boss.x, boss.y - 68, '空间裁断!', '#c4963e', 1.32);
      }
    }
  } else if (boss.state === 'parry_chain_next') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'parry_flurry_windup';
      boss.aimAngle = toPlayer;
      boss.stateTimer = 0.50;
    }
  } else if (boss.state === 'parry_flurry_windup') {
    const dur = boss.parryChainRemaining === 2 ? 0.66 : 0.50;
    boss.stateTimer -= dt;
    boss.parryable = true;
    boss.parryRingProgress = clamp(1 - boss.stateTimer / dur, 0, 1.02);
    boss.parryWindowActive = boss.parryRingProgress >= COMBAT_PHYSICS.PARRY_WINDOW_MIN;
    boss.facing = Math.cos(boss.aimAngle) >= 0 ? 1 : -1;
    if (boss.stateTimer <= 0) {
      boss.state = 'parry_flurry_strike';
      boss.stateTimer = 0.18;
      boss.dashElapsed = 0;
      boss.parryable = true;
      boss.parryWindowActive = true;
      boss.parryRingProgress = 1.0;
      boss.attackHasHit = false;
      boss.vx = Math.cos(boss.aimAngle) * 720;
      boss.vy = Math.sin(boss.aimAngle) * 720;
      state.audio?.playWhoosh?.(2);
      state.vfx?.spawnSlash?.({
        x: boss.x, y: boss.y, angle: boss.aimAngle, dir: boss.subStep % 2 === 0 ? 1 : -1,
        radius: 120, heavy: true, fillStyle: 'rgba(216, 178, 104, 0.58)', edgeStroke: '#4e7eb3', dur: 0.15
      });
    }
  } else if (boss.state === 'parry_flurry_strike') {
    boss.stateTimer -= dt;
    boss.dashElapsed = (boss.dashElapsed || 0) + dt;
    const inGrace = boss.dashElapsed <= (COMBAT_PHYSICS.PARRY_ACTIVE_GRACE_SEC ?? 0.14) && !boss.attackHasHit;
    boss.parryable = inGrace;
    boss.parryWindowActive = inGrace;
    if (inGrace) boss.parryRingProgress = 1.0;
    if (!boss.attackHasHit && dist(boss.x, boss.y, player.x, player.y) <= boss.radius + 58) {
      if ((player.parryActiveTimer || 0) > 0 && Math.abs(angleDiff(player.aimAngle || 0, angleTo(player.x, player.y, boss.x, boss.y))) <= 1.35) {
        boss.attackHasHit = true;
        boss.vx = 0;
        boss.vy = 0;
        triggerParrySuccess(state, boss);
        return;
      }
      boss.attackHasHit = true;
      boss.parryable = false;
      boss.parryWindowActive = false;
      damagePlayer(state, boss.damage, boss.x, boss.y);
    }
    if (boss.stateTimer <= 0) {
      boss.parryable = false;
      boss.parryWindowActive = false;
      boss.parryRingProgress = 0;
      boss.subStep += 1;
      if (boss.parryChainRemaining > 0) {
        boss.parryChainRemaining -= 1;
        boss.state = 'parry_flurry_windup';
        boss.aimAngle = toPlayer;
        boss.stateTimer = 0.50;
      } else {
        boss.state = 'idle';
        boss.stateTimer = p2 ? 0.85 : 1.15;
      }
    }
  } else if (boss.state === 'mirror_volley') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      const shards = p2 ? 8 : 6;
      for (let i = 0; i < shards; i++) {
        const a = toPlayer + (Math.PI * 2 * i) / shards;
        emitBossProjectile(state, {
          x: boss.x + Math.cos(a) * 52,
          y: boss.y + Math.sin(a) * 52,
          angle: angleTo(boss.x + Math.cos(a) * 52, boss.y + Math.sin(a) * 52, player.x, player.y),
          speed: p2 ? 410 : 350,
          kind: 'mirror_shard',
          color: '#5c93c4',
          damage: Math.round(boss.damage * 0.82)
        });
      }
      state.audio?.playDeflectTalisman?.();
      boss.state = 'idle';
      boss.stateTimer = p2 ? 0.78 : 1.05;
    }
  } else if (boss.state === 'crescent_storm') {
    boss.stateTimer -= dt;
    boss.subStep += dt;
    if (boss.subStep >= 0.34) {
      boss.subStep = 0;
      const spread = p2 ? [-0.28, 0, 0.28] : [-0.20, 0.20];
      for (let i = 0; i < spread.length; i++) {
        emitBossProjectile(state, {
          x: boss.x + Math.cos(toPlayer + spread[i]) * 36,
          y: boss.y + Math.sin(toPlayer + spread[i]) * 36,
          angle: toPlayer + spread[i],
          speed: p2 ? 470 : 410,
          kind: 'sword_wave',
          radius: 36,
          color: '#4e7eb3',
          damage: boss.damage
        });
      }
      state.audio?.playSwordWave?.();
    }
    if (boss.stateTimer <= 0) {
      boss.state = 'idle';
      boss.stateTimer = p2 ? 0.85 : 1.1;
    }
  } else if (boss.state === 'judgement_cast') {
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'idle';
      boss.stateTimer = 0.85;
    }
  }
}

export function updateBoss(boss, state, dt, timeSec = 0) {
  if (!boss || boss.dead) return;
  const safeDt = clamp(dt || 0.016, 0, 0.05);
  const player = state && state.player;
  const pad = ARENA.MARGIN + 38;

  // Decay visual timers
  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - safeDt);
  if (boss.splitOffset > 0) {
    boss.splitOffset = Math.max(0, boss.splitOffset - (COMBAT_PHYSICS.SPLIT_OFFSET_HEAVY / COMBAT_PHYSICS.SPLIT_DECAY_DUR) * safeDt);
  }
  if (boss.vulnerableTimer > 0) boss.vulnerableTimer = Math.max(0, boss.vulnerableTimer - safeDt);
  if (boss.slowTimer > 0) boss.slowTimer = Math.max(0, boss.slowTimer - safeDt);
  boss.sx = lerp(boss.sx || 1, 1, clamp(safeDt * 12, 0, 1));
  boss.sy = lerp(boss.sy || 1, 1, clamp(safeDt * 12, 0, 1));

  // Always update active judgement lines even during stun (fair & crisp)
  updateJudgementLines(boss, state, safeDt);

  // Trigger Phase 2 at <50% HP
  if (boss.phase === 1 && boss.hp > 0 && boss.hp <= boss.maxHp * 0.5) {
    enterPhaseTwo(boss, state);
    return;
  }

  if (boss.phaseTransitionTimer > 0) {
    boss.phaseTransitionTimer = Math.max(0, boss.phaseTransitionTimer - safeDt);
    boss.stateTimer = boss.phaseTransitionTimer;
    if (boss.phaseTransitionTimer <= 0) {
      boss.state = 'idle';
      boss.stateTimer = 0.55;
    }
    return;
  }

  // Posture recovery
  if (boss.postureBrokenTimer > 0) {
    boss.postureBrokenTimer = Math.max(0, boss.postureBrokenTimer - safeDt);
    boss.parryable = false;
    boss.parryWindowActive = false;
    boss.parryRingProgress = 0;
    if (boss.postureBrokenTimer <= 0) {
      boss.posture = Math.round(boss.maxPosture * 0.25);
      boss.state = 'idle';
      boss.stateTimer = 0.45;
    }
  } else if (boss.posture > 0) {
    if ((boss.postureRegenDelay || 0) > 0) {
      boss.postureRegenDelay -= safeDt;
    } else {
      boss.posture = Math.max(0, boss.posture - 7 * safeDt);
    }
  }

  if (boss.stunnedTimer > 0) {
    boss.stunnedTimer = Math.max(0, boss.stunnedTimer - safeDt);
  }

  // Run boss-specific AI
  if (player && !player.dead && boss.postureBrokenTimer <= 0 && boss.stunnedTimer <= 0) {
    if (boss.bossId === 'fujiwara') {
      updateFujiwara(boss, player, state, safeDt);
    } else if (boss.bossId === 'suiyu') {
      updateSuiyu(boss, player, state, safeDt, timeSec);
    } else {
      updateKyogetsu(boss, player, state, safeDt);
    }
  }

  // Apply velocity & smooth damping
  const isDashing = boss.state === 'sakura_lunge_dash' || boss.state === 'parasol_dash' || boss.state === 'parry_flurry_strike';
  const damp = isDashing ? Math.pow(0.28, safeDt) : Math.pow(0.08, safeDt);
  boss.x += (boss.vx || 0) * safeDt;
  boss.y += (boss.vy || 0) * safeDt;
  boss.vx = (boss.vx || 0) * damp;
  boss.vy = (boss.vy || 0) * damp;

  boss.x = clamp(boss.x, pad, ARENA.W - pad);
  boss.y = clamp(boss.y, pad, ARENA.H - pad);
}
