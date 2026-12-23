/**
 * Comprehensive headless Node.js verification suite for HAKUJU: Blade of Drifting Petals.
 * Validates data catalogs, combat feel invariants, all 8 enemies + dummy + 3 bosses (P1/P2),
 * full RunManager adventure/shura/dojo flows, HakujuGame hitstop behavior, and single-file bundle integrity.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// Minimal in-memory localStorage stub for Node verification
function installStorageStub() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(String(k), String(v)); },
    removeItem: (k) => { store.delete(String(k)); },
    clear: () => { store.clear(); }
  };
}

// Lightweight Canvas 2D mock context capturing draw calls cleanly
function createMockCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const calls = { arc: 0, fill: 0, stroke: 0 };
  return {
    calls,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setTransform: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: () => { calls.arc += 1; },
    arcTo: noop,
    ellipse: noop,
    rect: noop,
    clip: noop,
    fill: () => { calls.fill += 1; },
    stroke: () => { calls.stroke += 1; },
    fillRect: noop,
    strokeRect: noop,
    setLineDash: noop,
    fillText: noop,
    strokeText: noop,
    drawImage: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic'
  };
}

function createAudioSpy() {
  const log = [];
  const rec = (name) => (...args) => { log.push({ name, args }); };
  return {
    log,
    init: rec('init'),
    playWhoosh: rec('playWhoosh'),
    playMeatCleave: rec('playMeatCleave'),
    playParryClang: rec('playParryClang'),
    playSheatheClick: rec('playSheatheClick'),
    playIaiDash: rec('playIaiDash'),
    playIaiDetonate: rec('playIaiDetonate'),
    playDeflectTalisman: rec('playDeflectTalisman'),
    playThunderStrike: rec('playThunderStrike'),
    playSwordWave: rec('playSwordWave'),
    playPlayerHit: rec('playPlayerHit'),
    playGuardBreak: rec('playGuardBreak'),
    playBossPhase: rec('playBossPhase'),
    playUiClick: rec('playUiClick'),
    playCardSelect: rec('playCardSelect'),
    playCoin: rec('playCoin'),
    playHeal: rec('playHeal'),
    playShrineChime: rec('playShrineChime'),
    playThunderDrumWarning: rec('playThunderDrumWarning'),
    playChargeReady: rec('playChargeReady'),
    playExecutionSlash: rec('playExecutionSlash'),
    setBgmMode: rec('setBgmMode'),
    setMasterVolume: rec('setMasterVolume'),
    setBgmVolume: rec('setBgmVolume'),
    toggleMute: () => false,
    setMuted: rec('setMuted'),
    isMuted: () => false
  };
}

function checkAllMapsReachable(generateActMap, iterationsPerAct = 50) {
  for (let actIdx = 0; actIdx < 3; actIdx++) {
    for (let iter = 0; iter < iterationsPerAct; iter++) {
      const shuraDepth = iter % 3 === 2 ? 1 : 0;
      const nodes = generateActMap(actIdx, shuraDepth);
      assert.ok(Array.isArray(nodes) && nodes.length >= 10, `Act ${actIdx} map should have >= 10 nodes`);
      const nodeMap = new Map(nodes.map((n) => [n.id, n]));
      const cols = nodes.map((n) => n.col);
      const maxCol = Math.max(...cols);
      assert.equal(maxCol, 6, `Act ${actIdx} iter ${iter}: expected maxCol === 6, got ${maxCol}`);

      const colSet = new Set(cols);
      for (let c = 0; c <= 6; c++) {
        assert.ok(colSet.has(c), `Act ${actIdx} iter ${iter}: missing col ${c}`);
      }

      const startId = `a${actIdx}_c0_r0`;
      const bossId = `a${actIdx}_c6_r0`;
      const startNode = nodeMap.get(startId);
      const bossNode = nodeMap.get(bossId);
      assert.ok(startNode && startNode.col === 0, `Act ${actIdx} missing start node ${startId}`);
      assert.ok(bossNode && bossNode.col === 6 && bossNode.type === 'boss', `Act ${actIdx} missing boss node ${bossId}`);

      const inDegree = new Map(nodes.map((n) => [n.id, 0]));
      for (const n of nodes) {
        if (n.col < 6) {
          assert.ok(Array.isArray(n.nextIds) && n.nextIds.length >= 1, `Act ${actIdx} node ${n.id} has no outgoing edge`);
        }
        for (const nid of n.nextIds || []) {
          assert.ok(nodeMap.has(nid), `Act ${actIdx} dangling edge ${n.id} -> ${nid}`);
          inDegree.set(nid, (inDegree.get(nid) || 0) + 1);
        }
      }
      for (const n of nodes) {
        if (n.col > 0) {
          assert.ok((inDegree.get(n.id) || 0) >= 1, `Act ${actIdx} node ${n.id} has 0 incoming edges`);
        }
      }

      // BFS from a{act}_c0_r0
      const seen = new Set([startId]);
      const q = [startNode];
      while (q.length > 0) {
        const cur = q.shift();
        for (const nid of cur.nextIds || []) {
          if (!seen.has(nid)) {
            seen.add(nid);
            q.push(nodeMap.get(nid));
          }
        }
      }
      assert.equal(seen.size, nodes.length, `Act ${actIdx} iter ${iter}: unreachable nodes from ${startId}`);
      assert.ok(seen.has(bossId), `Act ${actIdx} iter ${iter}: ${bossId} unreachable from ${startId}`);

      // Reverse reachability: every node can reach bossId
      const revAdj = new Map(nodes.map((n) => [n.id, []]));
      for (const n of nodes) {
        for (const nid of n.nextIds || []) revAdj.get(nid).push(n.id);
      }
      const canReachBoss = new Set([bossId]);
      const rq = [bossId];
      while (rq.length > 0) {
        const cur = rq.shift();
        for (const prevId of revAdj.get(cur) || []) {
          if (!canReachBoss.has(prevId)) {
            canReachBoss.add(prevId);
            rq.push(prevId);
          }
        }
      }
      assert.equal(canReachBoss.size, nodes.length, `Act ${actIdx} iter ${iter}: dead-end node cannot reach ${bossId}`);
    }
  }
}

function createMockElement(tagName = 'div') {
  const el = {
    tagName: String(tagName).toUpperCase(),
    id: '',
    className: '',
    innerHTML: '',
    textContent: '',
    dataset: {},
    style: {},
    children: [],
    disabled: false,
    classList: {
      add: () => {},
      remove: () => {},
      toggle: () => {},
      contains: () => false
    },
    setAttribute: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    querySelector: () => createMockElement('button'),
    querySelectorAll: () => []
  };
  return el;
}

async function run() {
  installStorageStub();

  const { ARENA, COMBAT_PHYSICS, ACT_THEMES, SCHOOL_META, RARITY_META, SPRITE_ASSETS } = await import('../src/core/constants.js');
  const { loadSave, saveData, buyMetaUpgrade, refundMetaUpgrades, unlockWeaponWithSouls, getMetaBonuses, META_UPGRADES } = await import('../src/core/storage.js');
  const { WEAPONS, getWeaponById } = await import('../src/data/weapons.js');
  const { PERKS, RELICS, RESONANCE_DEFS, getPerkById, getRelicById, rollPerkChoices, getSchoolCounts, getActiveResonances } = await import('../src/data/perks.js');
  const { SHRINE_EVENTS, TEAHOUSE_OPTIONS, generateShopInventory, pickRandomEvent } = await import('../src/data/events.js');
  const { ACTS, generateActMap, getEncounterConfig } = await import('../src/data/stages.js');
  const { VfxManager, drawCrescentSmear } = await import('../src/render/vfx.js');
  const { createPlayer, updatePlayer, bufferPlayerAction } = await import('../src/gameplay/player.js');
  const { ENEMY_CATALOG, spawnEnemy, updateEnemies, updateProjectiles } = await import('../src/gameplay/enemies.js');
  const { BOSS_CATALOG, spawnBoss, updateBoss } = await import('../src/gameplay/bosses.js');
  const {
    queueIaiDelayedCuts,
    performPlayerSlash,
    performPlayerIai,
    performPlayerExecution,
    updateDelayedCuts,
    damageEnemy,
    damagePlayer,
    triggerParrySuccess,
    addHitstop,
    updateCombatExtras,
    initRoomCombatBuffs
  } = await import('../src/gameplay/combat.js');
  const { createRunState, RunManager } = await import('../src/engine/runManager.js');
  const { HakujuGame } = await import('../src/engine/game.js');
  const { UIManager } = await import('../src/ui/uiManager.js');

  let passed = 0;
  const check = (name, fn) => {
    fn();
    passed += 1;
    console.log(`[PASS] ${name}`);
  };

  // 1. Static catalogs & data contracts
  check('Catalogs: 4 weapons, 24 perks (4/school), 12 relics, 8 shrine events, 3 acts', () => {
    assert.equal(WEAPONS.length, 4);
    assert.deepEqual(WEAPONS.map((w) => w.id).sort(), ['hotarumaru', 'mumei', 'murasame', 'yukibashiri']);
    assert.equal(getWeaponById('unknown_id').id, 'yukibashiri');

    assert.equal(PERKS.length, 24);
    const bySchool = {};
    for (const p of PERKS) {
      bySchool[p.school] = (bySchool[p.school] || 0) + 1;
      assert.ok(SCHOOL_META[p.school], `Missing SCHOOL_META for ${p.school}`);
      assert.ok(RARITY_META[p.rarity], `Missing RARITY_META for ${p.rarity}`);
      for (let lv = 1; lv <= 3; lv++) {
        const txt = p.levelText(lv);
        assert.ok(typeof txt === 'string' && txt.length > 0, `Empty levelText for ${p.id} lv${lv}`);
      }
    }
    for (const school of ['wind', 'iai', 'thunder', 'crimson', 'ink', 'heavy']) {
      assert.equal(bySchool[school], 4, `School ${school} expected 4 perks`);
    }

    assert.equal(RELICS.length, 12);
    assert.equal(SHRINE_EVENTS.length, 8);
    assert.equal(TEAHOUSE_OPTIONS.length, 3);
    assert.equal(ACTS.length, 3);
    assert.ok(ACT_THEMES.act1_sakura && ACT_THEMES.act2_bamboo && ACT_THEMES.act3_jade);
    assert.ok(typeof SPRITE_ASSETS.loadFromFile === 'function');

    // Run every shrine event choice against cloned state safely
    for (const evt of SHRINE_EVENTS) {
      assert.ok(evt.choices.length >= 2);
      for (const ch of evt.choices) {
        const mockRun = {
          hp: 90,
          maxHp: 110,
          shield: 5,
          silver: 120,
          jadeEarned: 40,
          perks: { zanshin_wave: 1 },
          relics: [],
          damageMult: 1,
          postureDmgMult: 1,
          iaiCooldownMult: 1,
          freeRerolls: 0
        };
        if (typeof ch.canSelect === 'function') {
          assert.equal(typeof ch.canSelect(mockRun), 'boolean');
        }
        const out = ch.apply(mockRun);
        assert.ok(typeof out === 'string' && out.length > 0);
        assert.ok(Number.isFinite(mockRun.hp) && mockRun.hp >= 1);
        assert.ok(Number.isFinite(mockRun.damageMult));
      }
    }

    const pickedEvt = pickRandomEvent([SHRINE_EVENTS[0].id]);
    assert.ok(pickedEvt && pickedEvt.id !== SHRINE_EVENTS[0].id);

    const inv = generateShopInventory({ actIndex: 1, perks: { wind_pressure: 1 }, relics: ['wind_chime'] });
    assert.ok(inv.perks.length > 0 && inv.relics.length > 0 && inv.healItem);
    assert.ok(getPerkById('blood_sakura_iai'));
    assert.ok(getRelicById('mirror_shard'));
  });

  // 2. Map generation & encounters (v2 Assertion #8: 7 columns x 50 runs per act)
  check('Stage maps (v2 #8): 3 acts x 50 runs, 7 columns (0..6), all reachable & no dead ends', () => {
    checkAllMapsReachable(generateActMap, 50);
    for (let a = 0; a < 3; a++) {
      for (const nt of ['combat', 'elite', 'boss', 'teahouse', 'shop', 'shrine']) {
        const enc = getEncounterConfig(a, nt === 'boss' ? 6 : 2, nt, 1);
        assert.ok(Array.isArray(enc.props));
        assert.ok(Array.isArray(enc.waves));
        if (nt === 'combat' || nt === 'elite') {
          assert.ok(enc.waves.length >= 1);
        }
      }
    }
  });

  // 3. Storage & Sword Heart Stele meta-progression
  check('Storage: buy, refund, unlockWeaponWithSouls, getMetaBonuses', () => {
    let save = loadSave();
    save.jadeSouls = 500;
    saveData(save);
    assert.equal(META_UPGRADES.length, 6);

    const b1 = buyMetaUpgrade(save, 'vitality');
    assert.equal(b1.ok, true);
    assert.equal(b1.save.upgrades.vitality, 1);
    const bonuses = getMetaBonuses(b1.save);
    assert.equal(bonuses.maxHpBonus, 15);

    const rf = refundMetaUpgrades(b1.save);
    assert.equal(rf.save.upgrades.vitality, 0);
    assert.equal(rf.save.jadeSouls, 500);

    const ul = unlockWeaponWithSouls(rf.save, 'mumei');
    assert.equal(ul.ok, true);
    assert.ok(ul.save.unlockedWeapons.includes('mumei'));
  });

  // 4. Combat feel invariants
  check('Combat Feel: eccentric crescent smear + whiff 0ms vs capped hitstop + lunge damping', () => {
    const ctx = createMockCtx();
    for (const u of [0, 0.25, 0.5, 0.9]) {
      drawCrescentSmear(ctx, { x: 100, y: 100, angle: 0.4, dir: 1, radius: 118, heavy: false, t: u }, '#fff', '#d94a5a');
    }
    assert.ok(ctx.calls.arc > 0 && ctx.calls.fill > 0 && ctx.calls.stroke > 0);

    const audio = createAudioSpy();
    const vfx = new VfxManager();
    const save = loadSave();
    const run = createRunState('yukibashiri', save, 'adventure');
    const state = {
      run,
      player: run.player,
      weapon: run.weapon,
      metaBonuses: run.metaBonuses,
      enemies: [],
      boss: null,
      projectiles: [],
      props: [],
      delayedCuts: [],
      hitstop: 0,
      shake: 0,
      combo: 0,
      audio,
      vfx
    };
    initRoomCombatBuffs(state);

    // Whiff slash => 0ms hitstop; forward push retains crisp 240..480 step-in lunge
    state.player.x = 500;
    state.player.y = 400;
    state.player.aimAngle = 0;
    state.player.moveInputX = 1;
    state.player.moveInputY = 0;
    performPlayerSlash(state, false);
    assert.equal(state.hitstop, 0, 'Whiff must produce 0ms hitstop');
    const lunge0 = Math.hypot(state.player.lungeVx, state.player.lungeVy);
    assert.ok(lunge0 >= 240 && lunge0 <= 480, `Expected forward step-in lunge 240..480, got ${lunge0}`);

    // Verify exponential lunge damping
    const prevLunge = state.player.lungeVx;
    updatePlayer(state.player, {}, state, 0.05, 0.05);
    const expectedDamp = prevLunge * Math.pow(COMBAT_PHYSICS.LUNGE_DAMPING, 0.05);
    assert.ok(Math.abs(state.player.lungeVx - expectedDamp) < 5, 'Lunge damping mismatch');

    // Hitstop stacking cap <= 0.140s
    addHitstop(state, 0.065);
    addHitstop(state, 0.085);
    addHitstop(state, 0.095);
    assert.ok(state.hitstop <= COMBAT_PHYSICS.HITSTOP_CAP + 1e-6, `Hitstop exceeded cap: ${state.hitstop}`);

    // Meat hit sets non-zero hitstop
    state.hitstop = 0;
    state.player.attackCd = 0;
    const target = spawnEnemy('ronin', state.player.x + 65, state.player.y, 1, null);
    state.enemies.push(target);
    state.player.aimAngle = 0;
    performPlayerSlash(state, false);
    assert.ok(state.hitstop > 0, 'Meat hit must apply hitstop');
    assert.ok(state.hitstop <= COMBAT_PHYSICS.HITSTOP_CAP);
    assert.ok(target.splitOffset >= 7, 'Meat hit must set splitOffset >= 7');
  });

  // 5. Iai delayed cuts timing & Blood Sakura 100% recharge on kill
  check('Iai: delayedCuts timing (0.18 + order*0.04) & blood_sakura_iai refund on kill', () => {
    const e1 = spawnEnemy('ronin', 260, 300, 1, null);
    const e2 = spawnEnemy('ronin', 360, 300, 1, null);
    const e3 = spawnEnemy('ronin', 460, 300, 1, null);
    const q = [];
    queueIaiDelayedCuts(200, 300, 520, 300, 0, [e3, e1, e2], q, { baseDamage: 80 });
    assert.equal(q.length, 3);
    assert.equal(q[0].enemy, e1);
    assert.ok(Math.abs(q[0].timer - COMBAT_PHYSICS.IAI_SHEATHE_DELAY) < 1e-6);
    assert.ok(Math.abs(q[1].timer - (COMBAT_PHYSICS.IAI_SHEATHE_DELAY + COMBAT_PHYSICS.IAI_STAGGER_STEP)) < 1e-6);
    assert.ok(Math.abs(q[2].timer - (COMBAT_PHYSICS.IAI_SHEATHE_DELAY + COMBAT_PHYSICS.IAI_STAGGER_STEP * 2)) < 1e-6);

    // Live performPlayerIai + blood_sakura_iai kill refund
    const audio = createAudioSpy();
    const vfx = new VfxManager();
    const save = loadSave();
    const run = createRunState('yukibashiri', save, 'adventure');
    run.perks.blood_sakura_iai = 2; // Lv 2 refunds full charges on kill
    const state = {
      run,
      player: run.player,
      weapon: run.weapon,
      metaBonuses: run.metaBonuses,
      enemies: [],
      boss: null,
      projectiles: [],
      props: [],
      delayedCuts: [],
      hitstop: 0,
      shake: 0,
      combo: 0,
      audio,
      vfx
    };
    initRoomCombatBuffs(state);
    state.player.x = 260;
    state.player.y = 400;
    state.player.aimAngle = 0;
    state.player.iaiCharges = 1;
    const frail = spawnEnemy('ronin', 360, 400, 1, null);
    frail.hp = 10;
    state.enemies.push(frail);

    performPlayerIai(state);
    assert.equal(state.player.iaiCharges, 0);
    assert.ok(state.delayedCuts.length >= 1);
    // Advance past sheathe delay
    updateDelayedCuts(state, 0.35);
    assert.equal(frail.dead, true);
    assert.equal(state.player.iaiCharges, state.player.iaiMaxCharges, 'blood_sakura_iai Lv2 must refund full Iai charges on kill');
    assert.ok(audio.log.some((x) => x.name === 'playSheatheClick'));
    assert.ok(audio.log.some((x) => x.name === 'playIaiDetonate'));
  });

  // 6. Sekiro parry clang, posture break, and talisman deflection + mirror_deflect
  check('Parry & Deflect: shrinking red ring clang, posture break, mirror_deflect multiplier', () => {
    const audio = createAudioSpy();
    const vfx = new VfxManager();
    const save = loadSave();
    const run = createRunState('yukibashiri', save, 'adventure');
    run.perks.mirror_deflect = 2; // 2.4x multiplier
    const state = {
      run,
      player: run.player,
      weapon: run.weapon,
      metaBonuses: run.metaBonuses,
      enemies: [],
      boss: null,
      projectiles: [],
      props: [],
      delayedCuts: [],
      hitstop: 0,
      shake: 0,
      combo: 0,
      audio,
      vfx
    };
    initRoomCombatBuffs(state);
    state.player.x = 500;
    state.player.y = 400;
    state.player.aimAngle = 0;
    state.player.iaiCharges = 0;

    // Parry test
    const samurai = spawnEnemy('samurai', 565, 400, 1, null);
    samurai.parryable = true;
    samurai.parryRingProgress = 0.85;
    samurai.parryWindowActive = true;
    samurai.posture = samurai.maxPosture - 5;
    state.enemies.push(samurai);

    triggerParrySuccess(state, samurai);
    assert.ok(audio.log.some((x) => x.name === 'playParryClang'));
    assert.ok(state.hitstop >= COMBAT_PHYSICS.HITSTOP_PARRY);
    assert.ok(samurai.postureBrokenTimer > 0, 'Parry should shatter posture into stun');
    assert.ok(state.player.iaiCharges >= 1, 'Parry should refund Iai charge');

    // Projectile deflection + mirror_deflect Lv2 (2.4x)
    state.player.attackCd = 0;
    const enemyTarget = spawnEnemy('talisman', 760, 400, 1, null);
    state.enemies.push(enemyTarget);
    const proj = {
      x: 560,
      y: 400,
      vx: -260,
      vy: 0,
      angle: Math.PI,
      radius: 14,
      kind: 'talisman',
      damage: 20,
      fromPlayer: false,
      reflected: false,
      dead: false,
      life: 4.0
    };
    state.projectiles.push(proj);
    performPlayerSlash(state, false);
    assert.equal(proj.reflected, true, 'Player slash must deflect enemy talisman');
    assert.equal(proj.fromPlayer, true);
    assert.ok(proj.damage >= 47, `Expected mirror_deflect Lv2 damage ~48, got ${proj.damage}`);
    assert.ok(audio.log.some((x) => x.name === 'playDeflectTalisman'));

    // Also test damagePlayer with Paper Doll revive
    state.player.invulnTimer = 0;
    state.player.revivesLeft = 1;
    damagePlayer(state, 9999, 700, 400);
    assert.ok(state.player.hp > 0 && state.player.revivesLeft === 0, 'Paper doll revive should save player');
  });

  // 7. All 8 enemies + dummy + all 3 bosses (Phase 1 & Phase 2)
  check('Entities: spawn & simulate all 8 enemies, dummy, and 3 bosses across P1 & P2', () => {
    const expectedEnemies = ['ronin', 'talisman', 'samurai', 'ninja', 'parasol', 'monk', 'lancer', 'bomber'];
    for (const key of [...expectedEnemies, 'dummy']) {
      assert.ok(ENEMY_CATALOG[key], `Missing ENEMY_CATALOG entry for ${key}`);
    }
    assert.equal(Object.keys(BOSS_CATALOG).length, 3);

    const audio = createAudioSpy();
    const vfx = new VfxManager();
    const save = loadSave();
    const run = createRunState('yukibashiri', save, 'adventure');
    const state = {
      run,
      player: run.player,
      weapon: run.weapon,
      metaBonuses: run.metaBonuses,
      enemies: [],
      boss: null,
      projectiles: [],
      props: [],
      delayedCuts: [],
      hazardRings: [],
      hitstop: 0,
      shake: 0,
      combo: 0,
      audio,
      vfx
    };
    initRoomCombatBuffs(state);

    for (const type of [...expectedEnemies, 'dummy']) {
      const e = spawnEnemy(type, 820, 400, 1.2, type === 'samurai' ? 'armored' : null);
      assert.ok(e && e.maxHp > 0 && e.radius > 0);
      state.enemies.push(e);
    }
    for (let step = 0; step < 30; step++) {
      state.player.invulnTimer = 2;
      updateEnemies(state, 0.05, step * 0.05);
      updateProjectiles(state, 0.05, step * 0.05);
      updateCombatExtras(state, 0.05, step * 0.05);
    }
    for (const e of state.enemies) {
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `Enemy ${e.type} produced NaN pos`);
      assert.ok(e.x >= 0 && e.x <= ARENA.W && e.y >= 0 && e.y <= ARENA.H, `Enemy ${e.type} left arena`);
    }

    // Test all 3 bosses in Phase 1 and Phase 2
    for (const bossId of ['fujiwara', 'suiyu', 'kyogetsu']) {
      state.enemies = [];
      state.projectiles = [];
      state.hazardRings = [];
      const boss = spawnBoss(bossId, 1.1);
      assert.ok(boss && boss.phase === 1);
      state.boss = boss;
      for (let i = 0; i < 20; i++) {
        state.player.invulnTimer = 2;
        updateBoss(boss, state, 0.05, i * 0.05);
      }
      // Drop below 50% HP to trigger Phase 2 transition
      damageEnemy(state, boss, Math.round(boss.maxHp * 0.58), { ignoreArmor: true, hitstop: 0 });
      for (let i = 0; i < 25; i++) {
        state.player.invulnTimer = 2;
        updateBoss(boss, state, 0.05, 1 + i * 0.05);
      }
      assert.equal(boss.phase, 2, `Boss ${bossId} should transition to Phase 2 below 50% HP`);
      assert.ok(Number.isFinite(boss.x) && Number.isFinite(boss.y), `Boss ${bossId} produced NaN pos`);
    }
  });

  // 8. Full RunManager Adventure -> Teahouse -> Shop -> Shrine -> Act Clear -> Shura -> Finish + Dojo
  check('RunManager: adventure lifecycle, perks/relics/shrine sync, mumei unlock, shura, dojo', () => {
    const save = loadSave();
    save.unlockedWeapons = ['yukibashiri', 'hotarumaru', 'murasame'];
    save.jadeSouls = 0;
    save.stats = { runs: 0, clears: 0, bestWave: 0, bestCombo: 0, totalKills: 0, totalParries: 0, bestShuraDepth: 0 };

    const screens = [];
    const mockGame = {
      save,
      state: { themeId: 'act1_sakura' },
      audio: createAudioSpy(),
      vfx: new VfxManager(),
      env: { setTheme: () => {} },
      ui: {
        showScreen: (name, payload) => { screens.push({ name, payload }); },
        showToast: () => {},
        showBossBanner: () => {}
      },
      setPhase: () => {}
    };

    const rm = new RunManager(mockGame);
    mockGame.runManager = rm;
    rm.startNewRun('yukibashiri');
    assert.equal(screens.at(-1).name, 'map');

    // Start Col 0 combat node
    const firstNode = rm.run.actMap.find((n) => n.col === 0);
    assert.ok(rm.selectMapNode(firstNode.id));
    assert.ok(mockGame.state.pendingSpawns.length > 0, 'Wave should start with arrival telegraph pendingSpawns');
    rm.updatePendingSpawns(1.0);
    assert.ok(mockGame.state.enemies.length > 0, 'Enemies should materialize after telegraph');

    // Clear all waves in node
    while (!rm.run.roomCleared) {
      rm.updatePendingSpawns(1.0);
      for (const e of mockGame.state.enemies) {
        e.dead = true;
        e.hp = 0;
        rm.recordKill(e);
      }
      mockGame.state.enemies = [];
      rm.checkWaveAndRoomProgress();
    }
    assert.equal(screens.at(-1).name, 'perk_draft');
    const draftChoices = rm.run.pendingPerkChoices;
    assert.equal(draftChoices.length, 3);
    assert.ok(rm.pickPerk(draftChoices[0].perk.id));
    assert.equal(screens.at(-1).name, 'map');

    // Ensure school resonance helpers operate on run object shape
    rm.run.perks.wind_pressure = 1;
    rm.run.perks.zanshin_wave = 1;
    assert.equal(getSchoolCounts(rm.run).wind, 2);
    assert.ok(getActiveResonances(rm.run).some((r) => r.school === 'wind' && r.tier === 2));
    assert.equal(rollPerkChoices(rm.run, 3, true).length, 3);

    // Teahouse
    const teaNode = rm.run.actMap.find((n) => n.type === 'teahouse') || { id: 'tmp_tea', col: 2, type: 'teahouse', nextIds: [] };
    if (!rm.run.actMap.includes(teaNode)) rm.run.actMap.push(teaNode);
    rm.run.reachableNodeIds.push(teaNode.id);
    rm.run.player.hp = 50;
    assert.ok(rm.selectMapNode(teaNode.id));
    assert.equal(screens.at(-1).name, 'teahouse');
    assert.ok(rm.applyTeahouseChoice('drink_tea'));
    assert.ok(rm.run.player.hp > 50);

    // Shop
    rm.run.silver = 500;
    const shopNode = rm.run.actMap.find((n) => n.type === 'shop') || { id: 'tmp_shop', col: 2, type: 'shop', nextIds: [] };
    if (!rm.run.actMap.includes(shopNode)) rm.run.actMap.push(shopNode);
    rm.run.reachableNodeIds.push(shopNode.id);
    assert.ok(rm.selectMapNode(shopNode.id));
    assert.equal(screens.at(-1).name, 'shop');
    assert.equal(rm.buyShopItem('perk', 0).ok, true);
    assert.equal(rm.buyShopItem('relic', 0).ok, true);
    assert.equal(rm.buyShopItem('heal', 0).ok, true);
    const rerollsBeforeShop = rm.run.rerollsLeft;
    assert.equal(rm.buyShopItem('rerollToken', 0).ok, true, 'Shop fate_slip (rerollToken) should be purchasable');
    assert.equal(rm.run.rerollsLeft, rerollsBeforeShop + 1);
    assert.equal(rm.rerollShop().ok, true);
    rm.leaveShop();

    // Shrine sync check
    const shrineNode = { id: 'tmp_shrine', col: 2, type: 'shrine', nextIds: [] };
    rm.run.actMap.push(shrineNode);
    rm.run.reachableNodeIds.push(shrineNode.id);
    assert.ok(rm.selectMapNode(shrineNode.id));
    assert.equal(screens.at(-1).name, 'shrine');
    const chosen = rm.run.currentEvent.choices.find((c) => !c.canSelect || c.canSelect(rm.run));
    const shRes = rm.chooseShrineOption(chosen.id);
    assert.equal(shRes.ok, true);
    assert.equal(rm.run.player.hp, rm.run.hp, 'Shrine HP must sync to live player');
    rm.leaveShrine();

    // Act 1 Boss -> unlocks mumei
    const bossNode = rm.run.actMap.find((n) => n.type === 'boss');
    rm.run.reachableNodeIds.push(bossNode.id);
    assert.ok(rm.selectMapNode(bossNode.id));
    assert.ok(mockGame.state.boss && mockGame.state.boss.bossId === 'fujiwara');
    mockGame.state.boss.dead = true;
    mockGame.state.boss.hp = 0;
    rm.recordKill(mockGame.state.boss);
    rm.checkWaveAndRoomProgress();
    assert.equal(screens.at(-1).name, 'act_clear');
    assert.ok(save.unlockedWeapons.includes('mumei'), 'Clearing Act 1 Boss must unlock mumei');

    const soulsAfterAct1 = save.jadeSouls;
    assert.ok(soulsAfterAct1 > 0);
    rm.advanceNextAct();
    assert.equal(rm.run.actIndex, 1);

    // Advance to Act 3 Boss & enter Shura endless
    rm.advanceNextAct();
    assert.equal(rm.run.actIndex, 2);
    rm.enterShuraEndless();
    assert.equal(rm.run.shuraDepth, 1);
    const totalEarned = Math.round(rm.run.jadeEarned);
    rm.finishRun(true);
    assert.equal(screens.at(-1).name, 'summary');
    assert.equal(save.jadeSouls, soulsAfterAct1 + Math.max(0, totalEarned - soulsAfterAct1), 'Jade souls must never double-count');

    // Dojo practice flow
    rm.startDojo('murasame');
    assert.equal(rm.run.mode, 'dojo');
    assert.ok(mockGame.state.enemies.some((e) => e.type === 'dummy'));
    rm.spawnDojoDummy('parry_samurai');
    rm.spawnDojoDummy('talisman_shooter');
    rm.spawnDojoDummy('wave_test');
    const dojoChoices = rm.openPerkDraft(true);
    assert.equal(dojoChoices.length, 3);
    assert.ok(rm.pickPerk(dojoChoices[0].perk.id));
    rm.resetDojo();
    assert.ok(mockGame.state.enemies.some((e) => e.type === 'dummy'));
  });

  // 9. HakujuGame headless loop & hitstop integrity
  check('HakujuGame: headless tick, demo title animation, hitstop freezes player physics, bestiary complete', () => {
    const game = new HakujuGame(null, null);
    const bestiary = game.getBestiaryData();
    for (const key of ['ronin', 'talisman', 'samurai', 'ninja', 'parasol', 'monk', 'lancer', 'bomber', 'dummy']) {
      assert.ok(bestiary.enemies[key], `Bestiary missing enemy ${key}`);
    }
    assert.equal(Object.keys(bestiary.bosses).length, 3);

    // Step title screen live demo animation
    for (let i = 0; i < 60; i++) game.step(0.03);
    assert.ok(game.timeSec > 1.5);

    // Start adventure combat node & confirm hitstop freezes physics while decaying shake & hitstop timer
    game.startAdventure('yukibashiri');
    const first = game.run.actMap.find((n) => n.col === 0);
    game.selectMapNode(first.id);
    game.state.hitstop = 0.095;
    game.addShake(12, 0.2);
    const startX = game.state.player.x;
    game.input.right = true;
    game.step(0.04);
    assert.equal(game.state.player.x, startX, 'Player must freeze during hitstop');
    assert.ok(game.state.hitstop < 0.095, 'Hitstop timer must tick down during hitstop');
    assert.ok(game.state.shakeX !== 0 || game.state.shakeY !== 0, 'Shake must update during hitstop');
    game.destroy();
  });

  // 11. v2 Assertion #1: Dash/Charge parry grace window (lancer charge @ 0.06s & fujiwara sakura_lunge_dash @ 0.05s)
  check('v2 #1 Dash Parry Grace: lancer charge (0.06s) & fujiwara sakura_lunge_dash (0.05s) parryable without contact dmg', () => {
    const makeState = () => {
      const audio = createAudioSpy();
      const vfx = new VfxManager();
      const save = loadSave();
      const run = createRunState('yukibashiri', save, 'adventure');
      const st = {
        run,
        player: run.player,
        weapon: run.weapon,
        metaBonuses: run.metaBonuses,
        enemies: [],
        boss: null,
        projectiles: [],
        props: [],
        delayedCuts: [],
        hazardRings: [],
        hitstop: 0,
        shake: 0,
        combo: 0,
        audio,
        vfx
      };
      initRoomCombatBuffs(st);
      st.player.x = 500;
      st.player.y = 400;
      st.player.aimAngle = 0;
      st.player.invulnTimer = 0;
      return st;
    };

    // Case A: Lancer at 0.06s into `charge`
    const stL = makeState();
    const lancer = spawnEnemy('lancer', 590, 400, 1, null);
    lancer.state = 'charge';
    lancer.stateTimer = 0.36;
    lancer.dashElapsed = 0;
    lancer.aimAngle = Math.PI;
    lancer.vx = -760;
    lancer.vy = 0;
    lancer.attackHasHit = false;
    lancer.parryable = true;
    lancer.parryWindowActive = true;
    lancer.parryRingProgress = 1.0;
    stL.enemies.push(lancer);

    updateEnemies(stL, 0.03, 0.03);
    updateEnemies(stL, 0.03, 0.06);
    assert.equal(lancer.state, 'charge');
    assert.equal(lancer.parryable, true, 'Lancer must stay parryable at 0.06s into charge');
    assert.equal(lancer.parryWindowActive, true);
    const hpBeforeL = stL.player.hp;
    updatePlayer(stL.player, { attackPressed: true, attackHeld: false, aimAngle: 0 }, stL, 0.016, 0.08);
    assert.ok(stL.audio.log.some((x) => x.name === 'playParryClang'), 'Single attackPressed must parry charging lancer');
    assert.equal(stL.player.hp, hpBeforeL, 'Parrying charging lancer must avoid contact damage');

    // Case B: Fujiwara at 0.05s into `sakura_lunge_dash`
    const stF = makeState();
    const fuji = spawnBoss('fujiwara', 1.0);
    fuji.x = 610;
    fuji.y = 400;
    fuji.state = 'sakura_lunge_dash';
    fuji.stateTimer = 0.22;
    fuji.dashElapsed = 0;
    fuji.aimAngle = Math.PI;
    fuji.vx = -760;
    fuji.vy = 0;
    fuji.attackHasHit = false;
    fuji.parryable = true;
    fuji.parryWindowActive = true;
    fuji.parryRingProgress = 1.0;
    stF.boss = fuji;

    updateBoss(fuji, stF, 0.025, 0.025);
    updateBoss(fuji, stF, 0.025, 0.05);
    assert.equal(fuji.state, 'sakura_lunge_dash');
    assert.equal(fuji.parryable, true, 'Fujiwara must stay parryable at 0.05s into sakura_lunge_dash');
    assert.equal(fuji.parryWindowActive, true);
    const hpBeforeF = stF.player.hp;
    updatePlayer(stF.player, { attackPressed: true, attackHeld: false, aimAngle: 0 }, stF, 0.016, 0.07);
    assert.ok(stF.audio.log.some((x) => x.name === 'playParryClang'), 'Single attackPressed must parry dashing Fujiwara');
    assert.equal(stF.player.hp, hpBeforeF, 'Parrying dashing Fujiwara must avoid contact damage');
  });

  // 12. v2 Assertion #2: Hold-attack anti-parry guard
  check('v2 #2 Hold-Attack Guard: attackPressed=false & attackHeld=true keeps parryActiveTimer===0 and does not parry', () => {
    const audio = createAudioSpy();
    const vfx = new VfxManager();
    const save = loadSave();
    const run = createRunState('yukibashiri', save, 'adventure');
    const st = {
      run,
      player: run.player,
      weapon: run.weapon,
      metaBonuses: run.metaBonuses,
      enemies: [],
      boss: null,
      projectiles: [],
      props: [],
      delayedCuts: [],
      hitstop: 0,
      shake: 0,
      combo: 0,
      audio,
      vfx
    };
    initRoomCombatBuffs(st);
    st.player.x = 500;
    st.player.y = 400;
    st.player.aimAngle = 0;
    st.player.attackCd = 0;

    const ronin = spawnEnemy('ronin', 565, 400, 1, null);
    ronin.parryable = true;
    ronin.parryWindowActive = true;
    ronin.parryRingProgress = 0.88;
    st.enemies.push(ronin);

    updatePlayer(st.player, { attackPressed: false, attackHeld: true, aimAngle: 0 }, st, 0.016, 0.016);
    assert.equal(st.player.parryActiveTimer, 0, 'Held auto-combo must force parryActiveTimer === 0');
    assert.equal(audio.log.some((x) => x.name === 'playParryClang'), false, 'Held auto-combo must never auto-parry enemy');
  });

  // 13. v2 Assertion #3: Murasame 2-stage free chain Iai
  check('v2 #3 Murasame Chain Iai: 1st cast leaves charges=0 & chainWindow>0, 2nd cast within 0.5s succeeds and clears window', () => {
    const audio = createAudioSpy();
    const vfx = new VfxManager();
    const save = loadSave();
    const run = createRunState('murasame', save, 'adventure');
    const st = {
      run,
      player: run.player,
      weapon: run.weapon,
      metaBonuses: run.metaBonuses,
      enemies: [],
      boss: null,
      projectiles: [],
      props: [],
      delayedCuts: [],
      hitstop: 0,
      shake: 0,
      combo: 0,
      audio,
      vfx
    };
    initRoomCombatBuffs(st);
    st.player.x = 400;
    st.player.y = 400;
    st.player.aimAngle = 0;
    st.player.iaiCharges = 1;

    const r1 = performPlayerIai(st);
    assert.equal(r1.ok, true);
    assert.equal(st.player.iaiCharges, 0);
    assert.ok(st.player.iaiChainWindow > 0, 'Murasame 1st Iai must open iaiChainWindow');

    // Step 0.15s (< 0.5s) to finish 0.065s travel segment while staying well inside 0.85s chain window
    for (let i = 0; i < 6; i++) {
      updatePlayer(st.player, {}, st, 0.025, i * 0.025);
    }
    assert.ok(st.player.iaiChainWindow > 0);
    st.player.aimAngle = Math.PI;
    const r2 = performPlayerIai(st);
    assert.equal(r2.ok, true, 'Murasame 2nd chain Iai within 0.5s must succeed with 0 charges');
    assert.equal(st.player.iaiCharges, 0);
    assert.equal(st.player.iaiChainWindow, 0, 'Murasame chain window must clear after 2nd dash');
  });

  // 14. v2 Assertion #4: Mumei Sword Intent remainder preservation & 5-stack transformation
  check('v2 #4 Mumei Sword Intent: 2.5 -> 0.5 remainder preserved; 5.0 triggers full vacuum burst + 60% posture shatter', () => {
    const audio = createAudioSpy();
    const vfx = new VfxManager();
    const save = loadSave();
    const run = createRunState('mumei', save, 'adventure');
    const st = {
      run,
      player: run.player,
      weapon: run.weapon,
      metaBonuses: run.metaBonuses,
      enemies: [],
      boss: null,
      projectiles: [],
      props: [],
      delayedCuts: [],
      hitstop: 0,
      shake: 0,
      combo: 0,
      audio,
      vfx
    };
    initRoomCombatBuffs(st);
    st.player.x = 300;
    st.player.y = 400;
    st.player.aimAngle = 0;
    st.player.iaiCharges = 2;
    st.player.swordIntent = 2.5;

    const res1 = performPlayerIai(st);
    assert.equal(res1.ok, true);
    assert.ok(Math.abs(st.player.swordIntent - 0.5) < 1e-6, `Expected 0.5 swordIntent remainder, got ${st.player.swordIntent}`);

    // Finish travel before 5-stack full-intent test
    st.player.iaiTravelTimer = 0;
    st.player.iaiBrakeTimer = 0;
    st.player.iaiDashTimer = 0;
    st.player.x = 300;
    st.player.y = 400;
    st.player.aimAngle = 0;
    st.player.swordIntent = 5.0;
    st.hitstop = 0;

    const pathTarget = spawnEnemy('samurai', 450, 400, 1.5, null);
    pathTarget.posture = 0;
    const endPosX = 300 + run.weapon.stats.iaiDistance;
    const endAreaTarget = spawnEnemy('samurai', endPosX, 400 + 115, 1.5, null);
    const endAreaHpBefore = endAreaTarget.hp;
    st.enemies.push(pathTarget, endAreaTarget);

    const res5 = performPlayerIai(st);
    assert.equal(res5.ok, true);
    assert.equal(st.player.swordIntent, 0);
    assert.ok(pathTarget.posture >= Math.round(pathTarget.maxPosture * 0.60) || pathTarget.postureBrokenTimer > 0,
      '5-stack Mumei Iai must apply >= 60% maxPosture shatter to pierced targets');
    assert.ok(endAreaTarget.hp < endAreaHpBefore, '5-stack Mumei Iai must trigger 165px endpoint vacuum shockwave damage');
    assert.ok(st.hitstop >= 0.09, `Expected >= 0.095s hitstop from full-intent burst, got ${st.hitstop}`);
  });

  // 15. v2 Assertion #5: School resonance single source of truth & Thunder Res3 1.5s Iai refund
  check('v2 #5 Resonance SSoT & Thunder Res3: SCHOOL_META === RESONANCE_DEFS & 1.5s cooldown melee parry refund', () => {
    for (const k of ['wind', 'iai', 'thunder', 'crimson', 'ink', 'heavy']) {
      assert.ok(SCHOOL_META[k], `Missing SCHOOL_META.${k}`);
      assert.ok(RESONANCE_DEFS[k], `Missing RESONANCE_DEFS.${k}`);
      assert.equal(RESONANCE_DEFS[k][2].description, SCHOOL_META[k].resonance2, `Resonance2 mismatch for ${k}`);
      assert.equal(RESONANCE_DEFS[k][3].description, SCHOOL_META[k].resonance3, `Resonance3 mismatch for ${k}`);
      assert.equal(RESONANCE_DEFS[k][2].name, SCHOOL_META[k].resonance2Name, `Resonance2 name mismatch for ${k}`);
      assert.equal(RESONANCE_DEFS[k][3].name, SCHOOL_META[k].resonance3Name, `Resonance3 name mismatch for ${k}`);
    }

    const audio = createAudioSpy();
    const vfx = new VfxManager();
    const save = loadSave();
    const run = createRunState('yukibashiri', save, 'adventure');
    run.perks = { thunder_parry: 1, mirror_deflect: 1, minds_eye: 1 }; // 3 thunder perks -> Res3 active
    const st = {
      run,
      player: run.player,
      weapon: run.weapon,
      metaBonuses: run.metaBonuses,
      enemies: [],
      boss: null,
      projectiles: [],
      props: [],
      delayedCuts: [],
      hitstop: 0,
      shake: 0,
      combo: 0,
      audio,
      vfx
    };
    initRoomCombatBuffs(st);
    st.player.iaiCharges = 0;
    st.player.iaiCooldownTimer = st.player.iaiMaxCooldown;
    st.player.thunderRefundCd = 0;

    const e1 = spawnEnemy('samurai', 560, 400, 1, null);
    st.enemies.push(e1);
    triggerParrySuccess(st, e1);
    assert.equal(st.player.iaiCharges, 1, 'Thunder Res3 melee parry must refund 1 Iai charge');
    assert.ok(st.player.thunderRefundCd >= 1.49, 'Thunder Res3 refund must trigger 1.5s cooldown');

    // Immediate second parry within 1.5s cooldown must NOT trigger extra Thunder Res3 charge refund
    st.player.iaiCharges = 0;
    st.player.iaiCooldownTimer = st.player.iaiMaxCooldown;
    const e2 = spawnEnemy('samurai', 570, 400, 1, null);
    st.enemies.push(e2);
    triggerParrySuccess(st, e2);
    assert.equal(st.player.iaiCharges, 0, 'Thunder Res3 must respect 1.5s refund cooldown');
  });

  // 16. v2 Assertion #6: Sword Heart Stele renders without arrow-function source leak
  check('v2 #6 Stele UI: _renderStele() contains zero "=>" or "${" and renders summary & level previews', () => {
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    globalThis.document = {
      createElement: (tag) => createMockElement(tag),
      addEventListener: () => {},
      removeEventListener: () => {}
    };
    globalThis.window = {
      addEventListener: () => {},
      removeEventListener: () => {},
      setTimeout: () => 0,
      innerWidth: 1360,
      innerHeight: 820
    };
    try {
      const save = loadSave();
      save.jadeSouls = 300;
      save.upgrades.vitality = 2;
      save.upgrades.paper_doll = 1;
      const rootEl = createMockElement('div');
      const ui = new UIManager(rootEl, { save, audio: createAudioSpy() });
      ui._renderStele();
      const html = ui.screenLayer.innerHTML;
      assert.ok(html.length > 200, 'Stele HTML should render non-empty content');
      assert.equal(html.includes('=>'), false, 'Stele HTML leaked arrow function source "=>"');
      assert.equal(html.includes('${'), false, 'Stele HTML leaked template literal "${"');
      for (const up of META_UPGRADES) {
        assert.ok(html.includes(up.summary), `Stele HTML missing summary for ${up.id}`);
      }
      assert.ok(html.includes('当前：最大气血 +30 → 下一级：最大气血 +45'), 'Stele HTML missing mid-level preview');
      assert.ok(html.includes('下一级：伤害 +8%'), 'Stele HTML missing Lv0 next-level preview');
      assert.ok(html.includes('当前：已启封（每局 1 次）'), 'Stele HTML missing max-level preview');
      ui.destroy();
    } finally {
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
    }
  });

  // 17. v2 Assertion #7: Backstep lunge cancellation & Posture-Break Execution (0 Iai cost & posture reset)
  check('v2 #7 Backstep Lunge & Execution: moveX=-1/aim=0 => lungeVx<=0; execution deals burst, costs 0 Iai, resets posture', () => {
    const audio = createAudioSpy();
    const vfx = new VfxManager();
    const save = loadSave();
    const run = createRunState('yukibashiri', save, 'adventure');
    const st = {
      run,
      player: run.player,
      weapon: run.weapon,
      metaBonuses: run.metaBonuses,
      enemies: [],
      boss: null,
      projectiles: [],
      props: [],
      delayedCuts: [],
      hitstop: 0,
      shake: 0,
      combo: 0,
      audio,
      vfx
    };
    initRoomCombatBuffs(st);
    st.player.x = 600;
    st.player.y = 400;
    st.player.aimAngle = 0;

    // Backstep slash: move left (-1) while aiming right (0)
    updatePlayer(st.player, { moveX: -1, moveY: 0, aimAngle: 0, attackPressed: true }, st, 0.016, 0.016);
    assert.ok(st.player.lungeVx <= 0, `Expected backstep lungeVx <= 0, got ${st.player.lungeVx}`);

    // Posture-Break Execution via Iai button (0 Iai charge consumed, posture & timer reset)
    st.player.attackCd = 0;
    st.player.iaiCharges = 1;
    const boss = spawnBoss('fujiwara', 1.2);
    boss.x = st.player.x + 120;
    boss.y = st.player.y;
    boss.posture = boss.maxPosture;
    boss.postureBrokenTimer = 2.5;
    st.boss = boss;
    const bossHpBefore = boss.hp;

    updatePlayer(st.player, { iaiPressed: true, aimAngle: 0 }, st, 0.016, 0.05);
    const bossDmgDealt = bossHpBefore - boss.hp;
    assert.ok(bossDmgDealt > 0, 'Execution must deal burst damage to posture-broken Boss');
    assert.ok(bossDmgDealt <= Math.round(boss.maxHp * 0.18) + 1, `Boss execution exceeded 18% cap: ${bossDmgDealt}/${boss.maxHp}`);
    assert.equal(st.player.iaiCharges, 1, 'Execution triggered by Iai key must consume 0 Iai charges');
    assert.equal(boss.posture, 0, 'Execution must reset target posture to 0');
    assert.equal(boss.postureBrokenTimer, 0, 'Execution must reset target postureBrokenTimer to 0');

    // Direct hitstop buffer check (v2 bonus sanity)
    assert.equal(typeof bufferPlayerAction, 'function');
    assert.equal(typeof performPlayerExecution, 'function');
  });

  // 18. Single-file bundle integrity check (dist/hakuju-blade.html & docs/index.html)
  check('Bundle: dist/hakuju-blade.html & docs/index.html exist, zero external URLs, zero type=module, valid JS', () => {
    const bundlePath = path.join(ROOT, 'dist', 'hakuju-blade.html');
    const docsPath = path.join(ROOT, 'docs', 'index.html');
    assert.ok(fs.existsSync(bundlePath), 'dist/hakuju-blade.html missing — run scripts/build-singlefile.mjs first');
    assert.ok(fs.existsSync(docsPath), 'docs/index.html missing — run scripts/build-singlefile.mjs first');
    const html = fs.readFileSync(bundlePath, 'utf8');
    const docsHtml = fs.readFileSync(docsPath, 'utf8');
    assert.equal(html, docsHtml, 'docs/index.html must match dist/hakuju-blade.html');
    assert.ok(html.length > 50000, 'Bundle unexpectedly small');
    assert.ok(!/type=["']module["']/i.test(html), 'Found leftover type="module" script tag');
    assert.ok(!/href=["']\.\/src\//i.test(html), 'Found leftover external local src href');
    assert.ok(!/src=["']\.\/src\//i.test(html), 'Found leftover external local src attribute');
    assert.ok(!/https?:\/\//i.test(html), 'Bundle must contain zero external HTTP/HTTPS URLs');

    const match = html.match(/<script>([\s\S]*?)<\/script>/i);
    assert.ok(match && match[1], 'Inline <script> payload missing');
    const scriptCode = match[1];
    new Function(scriptCode);
    new vm.Script(scriptCode, { filename: 'dist/hakuju-blade.html' });
  });

  console.log(`\nALL ${passed} VERIFICATION SUITES PASSED.`);
}

run().catch((err) => {
  console.error('\nVERIFICATION FAILED:', err);
  process.exit(1);
});
