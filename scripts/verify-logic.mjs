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
    setBgmMode: rec('setBgmMode'),
    setMasterVolume: rec('setMasterVolume'),
    setBgmVolume: rec('setBgmVolume'),
    toggleMute: () => false,
    setMuted: rec('setMuted'),
    isMuted: () => false
  };
}

function checkAllMapsReachable(generateActMap) {
  for (let actIdx = 0; actIdx < 3; actIdx++) {
    const nodes = generateActMap(actIdx);
    assert.ok(Array.isArray(nodes) && nodes.length >= 6, `Act ${actIdx} map should have >= 6 nodes`);
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const cols = new Set(nodes.map((n) => n.col));
    for (let c = 0; c <= 4; c++) {
      assert.ok(cols.has(c), `Act ${actIdx} map missing col ${c}`);
    }
    const startNodes = nodes.filter((n) => n.col === 0);
    const bossNodes = nodes.filter((n) => n.type === 'boss' && n.col === 4);
    assert.equal(bossNodes.length, 1, `Act ${actIdx} should have 1 boss node in col 4`);

    // BFS from col 0
    const seen = new Set(startNodes.map((n) => n.id));
    const q = [...startNodes];
    while (q.length > 0) {
      const cur = q.shift();
      for (const nid of cur.nextIds || []) {
        assert.ok(nodeMap.has(nid), `Act ${actIdx} dangling edge ${cur.id} -> ${nid}`);
        if (!seen.has(nid)) {
          seen.add(nid);
          q.push(nodeMap.get(nid));
        }
      }
    }
    assert.equal(seen.size, nodes.length, `Act ${actIdx} map has unreachable nodes`);
    assert.ok(seen.has(bossNodes[0].id), `Act ${actIdx} boss unreachable`);
  }
}

async function run() {
  installStorageStub();

  const { ARENA, COMBAT_PHYSICS, ACT_THEMES, SCHOOL_META, RARITY_META, SPRITE_ASSETS } = await import('../src/core/constants.js');
  const { loadSave, saveData, buyMetaUpgrade, refundMetaUpgrades, unlockWeaponWithSouls, getMetaBonuses, META_UPGRADES } = await import('../src/core/storage.js');
  const { WEAPONS, getWeaponById } = await import('../src/data/weapons.js');
  const { PERKS, RELICS, getPerkById, getRelicById, rollPerkChoices, getSchoolCounts, getActiveResonances } = await import('../src/data/perks.js');
  const { SHRINE_EVENTS, TEAHOUSE_OPTIONS, generateShopInventory, pickRandomEvent } = await import('../src/data/events.js');
  const { ACTS, generateActMap, getEncounterConfig } = await import('../src/data/stages.js');
  const { VfxManager, drawCrescentSmear } = await import('../src/render/vfx.js');
  const { createPlayer, updatePlayer } = await import('../src/gameplay/player.js');
  const { ENEMY_CATALOG, spawnEnemy, updateEnemies, updateProjectiles } = await import('../src/gameplay/enemies.js');
  const { BOSS_CATALOG, spawnBoss, updateBoss } = await import('../src/gameplay/bosses.js');
  const {
    queueIaiDelayedCuts,
    performPlayerSlash,
    performPlayerIai,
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

  // 2. Map generation & encounters
  check('Stage maps: 3 acts, 5 columns, all reachable, encounters valid', () => {
    checkAllMapsReachable(generateActMap);
    for (let a = 0; a < 3; a++) {
      for (const nt of ['combat', 'elite', 'boss', 'teahouse', 'shop', 'shrine']) {
        const enc = getEncounterConfig(a, nt === 'boss' ? 4 : 1, nt, 1);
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

    // Whiff slash => 0ms hitstop
    state.player.x = 500;
    state.player.y = 400;
    state.player.aimAngle = 0;
    performPlayerSlash(state, false);
    assert.equal(state.hitstop, 0, 'Whiff must produce 0ms hitstop');
    const lunge0 = Math.hypot(state.player.lungeVx, state.player.lungeVy);
    assert.ok(lunge0 >= 250 && lunge0 <= 480, `Expected step-in lunge 250..480, got ${lunge0}`);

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
  check('Iai: delayedCuts timing (0.22 + order*0.045) & blood_sakura_iai refund on kill', () => {
    const e1 = spawnEnemy('ronin', 260, 300, 1, null);
    const e2 = spawnEnemy('ronin', 360, 300, 1, null);
    const e3 = spawnEnemy('ronin', 460, 300, 1, null);
    const q = [];
    queueIaiDelayedCuts(200, 300, 520, 300, 0, [e3, e1, e2], q, { baseDamage: 80 });
    assert.equal(q.length, 3);
    assert.equal(q[0].enemy, e1);
    assert.ok(Math.abs(q[0].timer - 0.22) < 1e-6);
    assert.ok(Math.abs(q[1].timer - (0.22 + 0.045)) < 1e-6);
    assert.ok(Math.abs(q[2].timer - (0.22 + 0.090)) < 1e-6);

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

  // 10. Single-file bundle integrity check
  check('Bundle: dist/hakuju-blade.html exists, zero external URLs, zero type=module, valid JS', () => {
    const bundlePath = path.join(ROOT, 'dist', 'hakuju-blade.html');
    assert.ok(fs.existsSync(bundlePath), 'dist/hakuju-blade.html missing — run scripts/build-singlefile.mjs first');
    const html = fs.readFileSync(bundlePath, 'utf8');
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
