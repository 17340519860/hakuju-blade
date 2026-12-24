/**
 * HAKUJU: Blade of Drifting Petals
 * Player entity factory, movement physics, lunge damping, buffered inputs,
 * evade dash (with perfect-dodge & Lotus Evade), Iai recharge, and scarf gait.
 */

import { ARENA, COMBAT_PHYSICS } from '../core/constants.js';
import { clamp, lerp, dist, angleTo } from '../core/math.js';
import { getWeaponById } from '../data/weapons.js';
import {
  getPerkLevel,
  hasRelic,
  getResonanceTier,
  scalePerkVal,
  advanceGaleStep,
  getAllTargets,
  getParryWindowBounds,
  getPlayerDamageStats,
  performPlayerSlash,
  performPlayerIai,
  performDashThrustSlash,
  performRiposteSlash,
  performPlayerExecution,
  findExecutableTarget,
  sweepIaiSegmentCut,
  triggerPerfectDodge
} from './combat.js';

export function createPlayer(weapon, metaBonuses = {}) {
  const w = (weapon && weapon.stats) ? weapon : getWeaponById(typeof weapon === 'string' ? weapon : 'yukibashiri');
  const ws = w.stats;
  const meta = metaBonuses || {};

  const maxHp = Math.round(100 + (meta.maxHpBonus || 0));
  const iaiMaxCd = Math.max(1.2, (ws.iaiCooldown || 4.8) / Math.max(0.5, meta.iaiRechargeMult || 1.0));
  const startX = ARENA.W * 0.5;
  const startY = ARENA.H * 0.56;

  const scarfNodes = [];
  for (let i = 0; i < 4; i++) {
    scarfNodes.push({ x: startX - i * 9, y: startY - 10 + i * 1.6 });
  }

  return {
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    radius: 20,
    hp: maxHp,
    maxHp,
    shield: 0,
    facing: 1,
    aimAngle: 0,
    bobY: 0,
    tilt: 0,
    sx: 1,
    sy: 1,
    walkPhase: 0,
    scarfNodes,
    comboStep: 0,
    comboTimer: 0,
    comboSide: 1,
    attackCd: 0,
    activeSlashAngle: 0,
    activeSlashTimer: 0,
    lungeVx: 0,
    lungeVy: 0,
    iaiCharges: ws.iaiMaxCharges || 2,
    iaiMaxCharges: ws.iaiMaxCharges || 2,
    iaiCooldownTimer: 0,
    iaiMaxCooldown: iaiMaxCd,
    iaiCooldown: iaiMaxCd,
    iaiDashTimer: 0,
    iaiStartX: startX,
    iaiStartY: startY,
    iaiEndX: startX,
    iaiEndY: startY,
    iaiTravelTimer: 0,
    iaiTravelMax: 0.065,
    iaiBrakeTimer: 0,
    iaiBrakeMax: 0.085,
    _iaiSheathePlayed: false,
    _iaiFullIntent: false,
    sheatheTimer: 0,
    guardGlintTimer: 0,
    dashCd: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,
    postDashWindow: 0,
    perfectDodgeBuffTimer: 0,
    invulnTimer: 0,
    perfectDodgeCd: 0,
    moveInputX: 0,
    moveInputY: 0,
    parryActiveTimer: 0,
    parryCancelLockout: 0,
    chargeTimer: 0,
    chargeHoldTime: 0,
    isCharging: false,
    chargeReadySignaled: false,
    wasAttackHeld: false,
    riposteWindow: 0,
    riposteTarget: null,
    execTimer: 0,
    thunderRefundCd: 0,
    crimsonRes3Cd: 0,
    crimsonRes3KillsThisRoom: 0,
    inputBuffer: { action: null, timer: 0, priority: 0 },
    swordIntent: 0,
    maxSwordIntent: 5,
    stillWaterTimer: 0,
    stillWaterHits: 0,
    mindsEyeTimer: 0,
    invincibleFlash: 0,
    hitFlash: 0,
    revivesLeft: meta.revives || 0,
    weapon: w,
    iaiChainWindow: 0,
    iaiChainCount: 0,
    attackSpeedMult: 1.0,
    critMultBonus: 0,
    galeStepStacks: 0,
    galeStepSpeedTimer: 0,
    crimsonTempestStacks: 0,
    crimsonTempestTimer: 0,
    unyieldingActive: false,
    dead: false
  };
}

function resolveEffectiveIaiCooldown(player, state) {
  const ws = (player.weapon && player.weapon.stats) || {};
  const meta = (state && state.metaBonuses) || {};
  let cd = (ws.iaiCooldown || 4.8) / Math.max(0.5, meta.iaiRechargeMult || 1.0);
  if (getResonanceTier(state, 'iai') >= 2) cd *= 0.82;
  if (hasRelic(state, 'white_feather')) cd *= 0.82;
  return Math.max(1.0, cd);
}

function updatePlayerGaitAndScarf(player, isMoving, dt, timeSec) {
  const safeDt = clamp(dt || 0.016, 0, 0.06);
  const walkRate = isMoving ? 15.5 : 3.2;
  player.walkPhase = (player.walkPhase || 0) + safeDt * walkRate;

  const targetBob = isMoving
    ? -Math.abs(Math.sin(player.walkPhase)) * 5.2
    : Math.sin(timeSec * 3.0) * 1.45;
  player.bobY = lerp(player.bobY || 0, targetBob, clamp(safeDt * 16, 0, 1));

  const targetTilt = isMoving ? clamp((player.vx || 0) * 0.00055, -0.17, 0.17) : Math.sin(timeSec * 1.8) * 0.018;
  player.tilt = lerp(player.tilt || 0, targetTilt, clamp(safeDt * 13, 0, 1));

  const rec = clamp(safeDt * 15, 0, 1);
  player.sx = lerp(player.sx || 1, 1, rec);
  player.sy = lerp(player.sy || 1, 1, rec);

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

const INPUT_PRIORITIES = {
  dash: 4,
  iai: 3,
  charge_release: 2,
  slash: 1
};

function clearInputBuffer(player) {
  if (!player.inputBuffer || typeof player.inputBuffer !== 'object') {
    player.inputBuffer = { action: null, timer: 0, priority: 0 };
    return;
  }
  player.inputBuffer.action = null;
  player.inputBuffer.timer = 0;
  player.inputBuffer.priority = 0;
}

function resetChargeState(player) {
  player.isCharging = false;
  player.chargeTimer = 0;
  player.chargeHoldTime = 0;
  player.chargeReadySignaled = false;
}

export function bufferPlayerAction(player, action) {
  if (!player || !action) return;
  if (!player.inputBuffer || typeof player.inputBuffer !== 'object') {
    player.inputBuffer = { action: null, timer: 0, priority: 0 };
  }
  const newPriority = INPUT_PRIORITIES[action] || 0;
  if (
    player.inputBuffer.timer <= 0 ||
    !player.inputBuffer.action ||
    newPriority >= (player.inputBuffer.priority || 0)
  ) {
    player.inputBuffer = {
      action,
      timer: COMBAT_PHYSICS.INPUT_BUFFER_SEC,
      priority: newPriority
    };
  }
}

function performEvadeDash(player, moveX, moveY, state) {
  const dashDirX = (Math.abs(moveX) > 0.05 || Math.abs(moveY) > 0.05) ? moveX : Math.cos(player.aimAngle || 0);
  const dashDirY = (Math.abs(moveX) > 0.05 || Math.abs(moveY) > 0.05) ? moveY : Math.sin(player.aimAngle || 0);
  const norm = Math.hypot(dashDirX, dashDirY) || 1;
  const nx = dashDirX / norm;
  const ny = dashDirY / norm;

  const dashCdBase = hasRelic(state, 'wind_chime') ? 0.68 * 0.86 : 0.68;
  player.dashCd = dashCdBase;
  player.dashTimer = 0.19;
  player.invulnTimer = Math.max(player.invulnTimer || 0, 0.25);
  player.dashVx = nx * 690;
  player.dashVy = ny * 690;
  player.facing = nx >= -0.05 ? 1 : -1;
  player.sx = 1.28;
  player.sy = 0.78;

  state.audio?.playWhoosh?.(1);
  const pal = (player.weapon && player.weapon.palette) || {};
  state.vfx?.spawnAfterimage?.(player.x, player.y, player.facing, pal.scarfColor || '#3b6ea8', player.bobY || 0);
  state.vfx?.applyWindImpulse?.(player.x, player.y, Math.atan2(ny, nx), 120, 220);

  // Gale Step perk: dash builds wind step stacks -> 3 triggers cross emerald sword waves
  advanceGaleStep(state, Math.atan2(ny, nx));

  // Lotus Evade perk: drop delayed blooming lotus seal at departure point
  const lotusLv = getPerkLevel(state, 'lotus_evade');
  if (lotusLv > 0) {
    if (!Array.isArray(state.lotusSeals)) state.lotusSeals = [];
    const dmgStats = getPlayerDamageStats(state, { isHeavy: false });
    state.lotusSeals.push({
      x: player.x,
      y: player.y,
      radius: lotusLv >= 4 ? Math.min(130, 84 + (lotusLv - 3) * 8) : (lotusLv >= 2 ? 84 : 68),
      timer: 0.50,
      maxTimer: 0.50,
      damage: Math.round(dmgStats.baseDamage * scalePerkVal(lotusLv, 0.75, 1.15, 1.60, 0.30)),
      marks: lotusLv >= 2 ? 2 : 0,
      isTwin: false
    });
  }

  // Check if dodging narrowly through an imminent enemy attack/projectile -> Perfect Dodge bullet time!
  if ((player.perfectDodgeCd || 0) <= 0) {
    let nearDanger = false;
    const enemies = state.enemies || [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.dead) continue;
      if (e.parryable && (e.parryRingProgress || 0) >= 0.45 && dist(player.x, player.y, e.x, e.y) <= 135 + (e.radius || 22)) {
        nearDanger = true;
        break;
      }
    }
    if (!nearDanger && state.boss && !state.boss.dead && state.boss.parryable && (state.boss.parryRingProgress || 0) >= 0.45) {
      if (dist(player.x, player.y, state.boss.x, state.boss.y) <= 175) {
        nearDanger = true;
      }
    }
    if (!nearDanger && Array.isArray(state.projectiles)) {
      for (let i = 0; i < state.projectiles.length; i++) {
        const p = state.projectiles[i];
        if (!p || p.dead || p.fromPlayer) continue;
        if (dist(player.x, player.y, p.x, p.y) <= 68 + (p.radius || 12)) {
          nearDanger = true;
          break;
        }
      }
    }
    if (nearDanger) {
      triggerPerfectDodge(state, null);
    }
  }
}

export function updatePlayer(player, input, state, dt, timeSec = 0) {
  if (!player || player.dead) return;
  const safeDt = clamp(dt || 0.016, 0, 0.05);
  const inp = input || {};
  const ws = (player.weapon && player.weapon.stats) || {};

  // Sync dynamic Iai cooldown cap (relies on relics/resonances picked mid-run)
  const effIaiCd = resolveEffectiveIaiCooldown(player, state);
  player.iaiMaxCooldown = effIaiCd;
  player.iaiCooldown = effIaiCd;

  // Tick timers
  const prevDashTimer = player.dashTimer || 0;
  if (player.attackCd > 0) player.attackCd = Math.max(0, player.attackCd - safeDt);
  if (player.comboTimer > 0) {
    player.comboTimer = Math.max(0, player.comboTimer - safeDt);
    if (player.comboTimer <= 0) player.comboStep = 0;
  }
  if (player.activeSlashTimer > 0) {
    player.activeSlashTimer = Math.max(0, player.activeSlashTimer - safeDt);
    if (player.activeSlashTimer <= 0) player.unyieldingActive = false;
  }
  if (player.iaiDashTimer > 0) player.iaiDashTimer = Math.max(0, player.iaiDashTimer - safeDt);
  if (player.sheatheTimer > 0) player.sheatheTimer = Math.max(0, player.sheatheTimer - safeDt);
  if (player.guardGlintTimer > 0) player.guardGlintTimer = Math.max(0, player.guardGlintTimer - safeDt);
  if (player.dashCd > 0) player.dashCd = Math.max(0, player.dashCd - safeDt);
  if (player.dashTimer > 0) player.dashTimer = Math.max(0, player.dashTimer - safeDt);
  if ((player.postDashWindow || 0) > 0) player.postDashWindow = Math.max(0, player.postDashWindow - safeDt);
  if (prevDashTimer > 0 && player.dashTimer <= 0) {
    player.postDashWindow = 0.14;
  }
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - safeDt);
  if (player.perfectDodgeCd > 0) player.perfectDodgeCd = Math.max(0, player.perfectDodgeCd - safeDt);
  if ((player.perfectDodgeBuffTimer || 0) > 0) {
    player.perfectDodgeBuffTimer = Math.max(0, player.perfectDodgeBuffTimer - safeDt);
  }
  if ((player.parryActiveTimer || 0) > 0) {
    player.parryActiveTimer = Math.max(0, player.parryActiveTimer - safeDt);
  }
  if ((player.parryCancelLockout || 0) > 0) {
    player.parryCancelLockout = Math.max(0, player.parryCancelLockout - safeDt);
  }
  if ((player.riposteWindow || 0) > 0) {
    player.riposteWindow = Math.max(0, player.riposteWindow - safeDt);
    if (player.riposteWindow <= 0) player.riposteTarget = null;
  }
  if ((player.execTimer || 0) > 0) player.execTimer = Math.max(0, player.execTimer - safeDt);
  if ((player.thunderRefundCd || 0) > 0) player.thunderRefundCd = Math.max(0, player.thunderRefundCd - safeDt);
  if ((player.crimsonRes3Cd || 0) > 0) player.crimsonRes3Cd = Math.max(0, player.crimsonRes3Cd - safeDt);
  if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - safeDt);
  if (player.invincibleFlash > 0) player.invincibleFlash = Math.max(0, player.invincibleFlash - safeDt);
  if (player.stillWaterTimer > 0) {
    player.stillWaterTimer = Math.max(0, player.stillWaterTimer - safeDt);
    if (player.stillWaterTimer <= 0) player.stillWaterHits = 0;
  }
  if (player.mindsEyeTimer > 0) player.mindsEyeTimer = Math.max(0, player.mindsEyeTimer - safeDt);
  if (player.iaiChainWindow > 0) {
    player.iaiChainWindow = Math.max(0, player.iaiChainWindow - safeDt);
    if (player.iaiChainWindow <= 0) player.iaiChainCount = 0;
  }
  if ((player.galeStepSpeedTimer || 0) > 0) {
    player.galeStepSpeedTimer = Math.max(0, player.galeStepSpeedTimer - safeDt);
  }
  if ((player.crimsonTempestTimer || 0) > 0) {
    player.crimsonTempestTimer = Math.max(0, player.crimsonTempestTimer - safeDt);
    if (player.crimsonTempestTimer <= 0) player.crimsonTempestStacks = 0;
  }

  // Recharge Iai charges
  if (player.iaiCharges < player.iaiMaxCharges) {
    if (player.iaiCooldownTimer <= 0) {
      player.iaiCooldownTimer = effIaiCd;
    } else {
      player.iaiCooldownTimer -= safeDt;
      if (player.iaiCooldownTimer <= 0) {
        player.iaiCharges = Math.min(player.iaiMaxCharges, player.iaiCharges + 1);
        player.iaiCooldownTimer = player.iaiCharges < player.iaiMaxCharges ? effIaiCd : 0;
      }
    }
  } else {
    player.iaiCooldownTimer = 0;
  }

  // Directional movement input (stored BEFORE slash execution for vector-coupled lunges)
  let mx = typeof inp.moveX === 'number' ? inp.moveX : ((inp.right ? 1 : 0) - (inp.left ? 1 : 0));
  let my = typeof inp.moveY === 'number' ? inp.moveY : ((inp.down ? 1 : 0) - (inp.up ? 1 : 0));
  const mLen = Math.hypot(mx, my);
  if (mLen > 1) {
    mx /= mLen;
    my /= mLen;
  }
  player.moveInputX = mx;
  player.moveInputY = my;

  // Aim angle from pointer world coords or explicit angle or move vector
  if (typeof inp.aimAngle === 'number' && Number.isFinite(inp.aimAngle)) {
    player.aimAngle = inp.aimAngle;
  } else if (typeof inp.mouseWorldX === 'number' && typeof inp.mouseWorldY === 'number') {
    player.aimAngle = angleTo(player.x, player.y, inp.mouseWorldX, inp.mouseWorldY);
  } else if (mLen > 0.1) {
    player.aimAngle = Math.atan2(my, mx);
  }

  // Three-stage physical Iai traversal (travel -> brake -> recover)
  if ((player.iaiTravelTimer || 0) > 0) {
    player.iaiTravelTimer = Math.max(0, player.iaiTravelTimer - safeDt);
    const progress = clamp(1 - player.iaiTravelTimer / Math.max(0.001, player.iaiTravelMax || 0.065), 0, 1);
    const ease = 1 - Math.pow(1 - progress, 3);
    const prevX = player.x;
    const prevY = player.y;
    player.x = lerp(player.iaiStartX, player.iaiEndX, ease);
    player.y = lerp(player.iaiStartY, player.iaiEndY, ease);

    const pal = (player.weapon && player.weapon.palette) || {};
    state.vfx?.spawnAfterimage?.(player.x, player.y, player.facing, pal.iaiColor || '#3b6ea8', player.bobY || 0);
    sweepIaiSegmentCut(state, prevX, prevY, player.x, player.y, player.aimAngle, Boolean(player._iaiFullIntent));

    if (player.iaiTravelTimer <= 0) {
      player.x = player.iaiEndX;
      player.y = player.iaiEndY;
      player.iaiBrakeTimer = player.iaiBrakeMax || 0.085;
      player.guardGlintTimer = 0.26;
      if (!player._iaiSheathePlayed) {
        player._iaiSheathePlayed = true;
        state.audio?.playSheatheClick?.();
        state.vfx?.spawnSheatheGlint?.(player.x, player.y, pal.iaiColor || '#df4c6b');
      }
    }
  } else if ((player.iaiBrakeTimer || 0) > 0) {
    player.iaiBrakeTimer = Math.max(0, player.iaiBrakeTimer - safeDt);
  }

  // Tick existing input buffer before processing new presses this frame
  if (player.inputBuffer && player.inputBuffer.timer > 0) {
    player.inputBuffer.timer = Math.max(0, player.inputBuffer.timer - safeDt);
    if (player.inputBuffer.timer <= 0) clearInputBuffer(player);
  }

  // Buffer discrete presses by priority (dash:4 > iai:3 > charge_release:2 > slash:1)
  if (inp.iaiPressed) bufferPlayerAction(player, 'iai');
  if (inp.dashPressed) bufferPlayerAction(player, 'dash');

  // Hold-to-Charge Heavy with anti-hold parry protection
  if (inp.attackPressed) {
    bufferPlayerAction(player, 'slash');
    resetChargeState(player);
  }
  if (inp.attackHeld) {
    player.chargeHoldTime = (player.chargeHoldTime || 0) + safeDt;
    if (player.chargeHoldTime >= 0.14 && (player.iaiTravelTimer || 0) <= 0 && (player.execTimer || 0) <= 0) {
      player.isCharging = true;
      player.parryActiveTimer = 0;
      player.chargeTimer = (player.chargeTimer || 0) + safeDt;
      if (player.chargeTimer >= 0.30 && !player.chargeReadySignaled) {
        player.chargeReadySignaled = true;
        const chargePal = (player.weapon && player.weapon.palette) || {};
        state.audio?.playChargeReady?.();
        state.vfx?.spawnChargeGlint?.(player.x, player.y, player.aimAngle, chargePal.iaiColor || '#e8a934');
        state.vfx?.spawnShockwave?.(player.x, player.y, 44, '#e8a934', 2.4);
      }
      if (player.chargeTimer >= 0.75) {
        bufferPlayerAction(player, 'charge_release');
        resetChargeState(player);
      }
    }
  } else if (player.wasAttackHeld) {
    if (player.isCharging && player.chargeTimer >= 0.30) {
      bufferPlayerAction(player, 'charge_release');
    }
    resetChargeState(player);
  }
  player.wasAttackHeld = Boolean(inp.attackHeld);

  // Reactive parry cancel during attackCd > 0
  if (
    inp.attackPressed &&
    player.attackCd > 0 &&
    (player.parryCancelLockout || 0) <= 0 &&
    (player.iaiTravelTimer || 0) <= 0 &&
    (player.execTimer || 0) <= 0
  ) {
    const parryBounds = getParryWindowBounds(state);
    const targets = getAllTargets(state);
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t || t.dead || !t.parryable) continue;
      if (dist(player.x, player.y, t.x, t.y) <= 195) {
        if (t.parryWindowActive || (t.parryRingProgress || 0) >= parryBounds.min) {
          player.attackCd = 0;
          player.parryCancelLockout = 0.24;
          break;
        }
      }
    }
  }

  // Execute buffered actions in strict priority order
  const canChainIai = (ws.iaiMultiDash || 1) >= 2 && (player.iaiChainWindow || 0) > 0 && (player.iaiChainCount || 0) < (ws.iaiMultiDash || 1);
  const inLockedAnim = (player.iaiTravelTimer || 0) > 0 || (player.execTimer || 0) > 0;
  const buffered = player.inputBuffer?.action;

  if (buffered === 'dash' && player.dashCd <= 0 && !inLockedAnim) {
    player.iaiBrakeTimer = 0;
    player.iaiDashTimer = 0;
    resetChargeState(player);
    clearInputBuffer(player);
    performEvadeDash(player, mx, my, state);
  } else if (buffered === 'iai' && !inLockedAnim) {
    const execTarget = findExecutableTarget(state, 200);
    if (execTarget) {
      clearInputBuffer(player);
      resetChargeState(player);
      performPlayerExecution(state, execTarget);
    } else if (player.iaiCharges > 0 || canChainIai) {
      clearInputBuffer(player);
      resetChargeState(player);
      performPlayerIai(state);
    }
  } else if (buffered === 'charge_release' && !inLockedAnim) {
    clearInputBuffer(player);
    player.parryActiveTimer = 0;
    performPlayerSlash(state, true, { isEdgePress: false, isChargedHeavy: true });
  } else if (buffered === 'slash' && !inLockedAnim) {
    const execTarget = findExecutableTarget(state, 145);
    if (execTarget) {
      clearInputBuffer(player);
      performPlayerExecution(state, execTarget);
    } else if ((player.riposteWindow || 0) > 0) {
      clearInputBuffer(player);
      performRiposteSlash(state, player.riposteTarget);
    } else if ((player.dashTimer || 0) > 0 || (player.postDashWindow || 0) > 0) {
      clearInputBuffer(player);
      performDashThrustSlash(state);
    } else if (player.attackCd <= 0) {
      clearInputBuffer(player);
      player.parryActiveTimer = COMBAT_PHYSICS.PLAYER_PARRY_FRAMES_SEC ?? 0.12;
      performPlayerSlash(state, false, { isEdgePress: true });
    }
  } else if (
    inp.attackHeld &&
    !player.isCharging &&
    player.attackCd <= 0 &&
    !inLockedAnim &&
    (player.dashTimer || 0) <= 0
  ) {
    player.parryActiveTimer = 0;
    performPlayerSlash(state, false, { isEdgePress: false });
  }

  // Compute movement speed with relic/perk/resonance bonuses
  let moveSpeed = ws.moveSpeed || 318;
  if (hasRelic(state, 'wind_chime')) moveSpeed *= 1.10;
  if (hasRelic(state, 'shura_bell') && (state.shuraBellStacks || 0) > 0) {
    moveSpeed *= 1 + Math.min(25, state.shuraBellStacks) * 0.015;
  }
  if (getResonanceTier(state, 'wind') >= 3) moveSpeed *= 1.14;
  if ((player.galeStepSpeedTimer || 0) > 0) moveSpeed *= 1.18;
  if ((player.crimsonTempestTimer || 0) > 0 && (player.crimsonTempestStacks || 0) > 0) {
    moveSpeed *= 1 + player.crimsonTempestStacks * 0.04;
  }
  if (getPerkLevel(state, 'still_water') >= 2 && player.stillWaterTimer > 0) moveSpeed *= 1.15;

  // Exponential lunge impulse damping (Math.pow(0.0004, dt))
  const lungeDamp = Math.pow(COMBAT_PHYSICS.LUNGE_DAMPING, safeDt);
  player.lungeVx *= lungeDamp;
  player.lungeVy *= lungeDamp;
  if (Math.abs(player.lungeVx) < 2) player.lungeVx = 0;
  if (Math.abs(player.lungeVy) < 2) player.lungeVy = 0;

  if ((player.iaiTravelTimer || 0) > 0 || (player.execTimer || 0) > 0) {
    player.vx = 0;
    player.vy = 0;
  } else if (player.dashTimer > 0) {
    player.vx = player.dashVx;
    player.vy = player.dashVy;
    if (Math.random() < 0.42) {
      const pal = (player.weapon && player.weapon.palette) || {};
      state.vfx?.spawnAfterimage?.(player.x, player.y, player.facing, pal.scarfColor || '#3b6ea8', player.bobY || 0);
    }
    player.x += player.vx * safeDt;
    player.y += player.vy * safeDt;
  } else {
    let slowFactor = 1.0;
    if ((player.iaiBrakeTimer || 0) > 0) slowFactor = 0.35;
    else if (player.isCharging) slowFactor = 0.78;
    else if (player.activeSlashTimer > 0) slowFactor = 0.75;
    player.vx = mx * moveSpeed * slowFactor + player.lungeVx;
    player.vy = my * moveSpeed * slowFactor + player.lungeVy;
    player.x += player.vx * safeDt;
    player.y += player.vy * safeDt;
  }

  // Update facing when idle-moving
  if (player.activeSlashTimer <= 0 && (player.iaiTravelTimer || 0) <= 0 && (player.execTimer || 0) <= 0) {
    if (Math.abs(mx) > 0.08) {
      player.facing = mx > 0 ? 1 : -1;
    } else if (typeof inp.mouseWorldX === 'number') {
      player.facing = inp.mouseWorldX >= player.x ? 1 : -1;
    } else if (typeof inp.aimAngle === 'number' && Number.isFinite(inp.aimAngle)) {
      const aimCos = Math.cos(inp.aimAngle);
      if (Math.abs(aimCos) > 0.15) {
        player.facing = aimCos >= 0 ? 1 : -1;
      }
    }
  }

  // Push out of unbroken solid props (skip while phasing through Iai travel)
  if ((player.iaiTravelTimer || 0) <= 0 && state && Array.isArray(state.props)) {
    for (let i = 0; i < state.props.length; i++) {
      const p = state.props[i];
      if (!p || p.broken || p.destroyed || p.type === 'dummy') continue;
      const pr = (p.radius || 22) + (player.radius || 20) * 0.72;
      const dx = player.x - p.x;
      const dy = player.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < pr) {
        const push = pr - d;
        player.x += (dx / d) * push;
        player.y += (dy / d) * push;
      }
    }
  }

  // Clamp cleanly inside daylight courtyard arena bounds
  const pad = ARENA.MARGIN + 22;
  player.x = clamp(player.x, pad, ARENA.W - pad);
  player.y = clamp(player.y, pad, ARENA.H - pad);

  const isMoving = mLen > 0.08 && player.dashTimer <= 0 && (player.iaiTravelTimer || 0) <= 0 && (player.execTimer || 0) <= 0;
  updatePlayerGaitAndScarf(player, isMoving, safeDt, timeSec);
}
