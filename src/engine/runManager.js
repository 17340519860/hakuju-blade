/**
 * HAKUJU: Blade of Drifting Petals
 * Run lifecycle, branching act map progression, wave spawning with arrival
 * telegraphs, shrine/teahouse/shop integration, dojo practice, and save persistence.
 */

import { ARENA, ACT_THEMES } from '../core/constants.js';
import { clamp, dist, pick, rand } from '../core/math.js';
import { getMetaBonuses, saveData } from '../core/storage.js';
import { getWeaponById } from '../data/weapons.js';
import {
  PERKS,
  PERK_BASE_MAX_LEVEL,
  RELICS,
  INFINITE_FORGE_UPS,
  getPerkById,
  getRelicById,
  getForgeUpgradeById,
  rollPerkChoices,
  getSchoolCounts
} from '../data/perks.js';
import {
  TEAHOUSE_OPTIONS,
  generateShopInventory,
  pickRandomEvent
} from '../data/events.js';
import {
  ACTS,
  generateActMap,
  getEncounterConfig,
  getShuraEdictById,
  rollShuraEdictChoices,
  computePlayerPowerScore,
  computeAdaptivePressure
} from '../data/stages.js';
import { createPlayer } from '../gameplay/player.js';
import { initRoomCombatBuffs } from '../gameplay/combat.js';
import { spawnEnemy } from '../gameplay/enemies.js';
import { spawnBoss } from '../gameplay/bosses.js';

function getActThemeId(actIndex) {
  const act = ACTS[((actIndex % ACTS.length) + ACTS.length) % ACTS.length] || ACTS[0];
  return act.id || 'act1_sakura';
}

const HUNTER_AFFIX_POOL = [
  'blade_mirror',
  'soul_drain',
  'tether',
  'vanguard',
  'duelist',
  'phantom',
  'frenzied',
  'thunderbound',
  'mirror',
  'volatile'
];

function createEmptyForgeStacks() {
  return {
    forge_edge: 0,
    forge_posture: 0,
    forge_vital: 0,
    forge_iai: 0
  };
}

function getActScale(actIndex, shuraDepth = 0, nodeType = 'combat', col = 0, adaptivePressure = 1.0) {
  const safeCol = nodeType === 'boss' ? 6 : clamp(col ?? 0, 0, 6);
  const safeAct = ((Math.floor(Number(actIndex) || 0) % ACTS.length) + ACTS.length) % ACTS.length;
  const depth = Math.max(0, Math.floor(Number(shuraDepth) || 0));
  let scale;
  if (depth === 0) {
    if (safeAct === 0) {
      scale = 1.00 + safeCol * 0.055;
    } else if (safeAct === 1) {
      scale = 1.62 + safeCol * 0.075;
    } else {
      scale = 2.45 + safeCol * 0.095;
    }
  } else {
    // 严格单调递增：幕次权重采用温和递增，确保跨轮回回到第 1 幕时绝不倒退
    scale = 3.35 * Math.pow(1.52, depth - 1) * (1 + safeAct * 0.06 + safeCol * 0.065);
  }
  const safePressure = Math.max(1.0, Number(adaptivePressure) || 1.0);
  scale *= Math.pow(safePressure, 0.78);
  if (nodeType === 'elite') {
    scale *= 1.14;
  } else if (nodeType === 'boss') {
    scale *= 1.12;
  }
  return Number(scale.toFixed(3));
}

function buildShuraHunterEntry(shuraDepth = 1, adaptivePressure = 1.0) {
  const first = pick(HUNTER_AFFIX_POOL);
  const second = pick(HUNTER_AFFIX_POOL.filter((a) => a !== first)) || 'duelist';
  const needThird = shuraDepth >= 2 || adaptivePressure >= 1.35;
  const third = needThird
    ? (pick(HUNTER_AFFIX_POOL.filter((a) => a !== first && a !== second)) || 'frenzied')
    : null;
  const entry = {
    type: pick(['samurai', 'ninja', 'lancer', 'monk']),
    count: 1,
    eliteAffix: first,
    secondaryAffix: second,
    isShuraHunter: true
  };
  if (third) entry.tertiaryAffix = third;
  return entry;
}

function createPropEntity(raw, idx) {
  const type = raw?.type || 'rock';
  const radius = type === 'rock' ? 25 : (type === 'lantern' ? 22 : (type === 'dummy' ? 22 : 19));
  const maxHp = type === 'sake_jar' ? 28 : (type === 'dummy' ? 99999 : 65);
  return {
    id: `prop_${type}_${idx}_${Math.floor(Math.random() * 100000)}`,
    type,
    x: raw?.x ?? ARENA.W * 0.5,
    y: raw?.y ?? ARENA.H * 0.5,
    radius,
    hp: maxHp,
    maxHp,
    destroyed: false,
    broken: false,
    hitFlash: 0,
    destructible: type === 'sake_jar' || type === 'lantern'
  };
}

function getReachableFromNode(actMap, nodeId) {
  if (!Array.isArray(actMap)) return [];
  if (!nodeId) {
    return actMap.filter((n) => n.col === 0 && !n.cleared).map((n) => n.id);
  }
  const current = actMap.find((n) => n.id === nodeId);
  if (!current || !Array.isArray(current.nextIds)) return [];
  const nodeMap = new Map(actMap.map((n) => [n.id, n]));
  return current.nextIds.filter((id) => {
    const target = nodeMap.get(id);
    return Boolean(target && !target.cleared);
  });
}

function pickSpawnPoint(player, existingPositions, minPlayerDist = 215) {
  const minX = ARENA.MARGIN + 72;
  const maxX = ARENA.W - ARENA.MARGIN - 72;
  const minY = ARENA.MARGIN + 92;
  const maxY = ARENA.H - ARENA.MARGIN - 72;
  const px = player ? player.x : ARENA.W * 0.5;
  const py = player ? player.y : ARENA.H * 0.5;

  let best = { x: minX + 40, y: minY + 40 };
  let bestScore = -1;

  for (let i = 0; i < 36; i++) {
    const x = rand(minX, maxX);
    const y = rand(minY, maxY);
    const dP = dist(x, y, px, py);
    let minOther = 9999;
    for (let j = 0; j < existingPositions.length; j++) {
      const dO = dist(x, y, existingPositions[j].x, existingPositions[j].y);
      if (dO < minOther) minOther = dO;
    }
    if (dP >= minPlayerDist && minOther >= 72) {
      return { x: Math.round(x), y: Math.round(y) };
    }
    const score = Math.min(dP, minPlayerDist) + Math.min(minOther, 90) * 1.4;
    if (score > bestScore) {
      bestScore = score;
      best = { x: Math.round(x), y: Math.round(y) };
    }
  }
  return best;
}

export function createRunState(weaponId, save, mode = 'adventure', opts = {}) {
  const safeMode = mode === 'dojo' ? 'dojo' : 'adventure';
  const startEndless = safeMode !== 'dojo' && Boolean(opts?.endless || (opts?.shuraDepth ?? 0) >= 1);
  const shuraDepth = startEndless ? Math.max(1, Math.floor(Number(opts?.shuraDepth) || 1)) : 0;
  const weapon = getWeaponById(weaponId);
  const metaBonuses = getMetaBonuses(save);
  const player = createPlayer(weapon, metaBonuses);
  player.x = safeMode === 'dojo' ? ARENA.W * 0.36 : ARENA.W * 0.5;
  player.y = ARENA.H * 0.54;
  player.facing = 1;
  player.aimAngle = 0;
  player.damageMult = metaBonuses.dmgMult;
  player.postureDmgMult = metaBonuses.postureDmgMult;
  player.critMultBonus = metaBonuses.critDmgBonus || 0;
  player.execHealBonus = metaBonuses.execHealBonus || 0;
  player.attackSpeedMult = 1.0;
  player.iaiCooldownMult = Number((1 / Math.max(0.5, metaBonuses.iaiRechargeMult)).toFixed(4));

  const actMap = safeMode === 'dojo' ? [] : generateActMap(0, shuraDepth);
  const reachableNodeIds = safeMode === 'dojo'
    ? []
    : actMap.filter((n) => n.col === 0 && !n.cleared).map((n) => n.id);

  const startSilver = safeMode === 'dojo' ? 999 : (20 + (metaBonuses.startSilver || 0) + (startEndless ? 60 : 0));

  const run = {
    mode: safeMode,
    startedInShura: startEndless,
    weaponId: weapon.id,
    weapon,
    baseMetaBonuses: { ...metaBonuses },
    metaBonuses: { ...metaBonuses },
    actIndex: 0,
    shuraDepth,
    activeEdicts: [],
    shuraEdictChoices: [],
    encounterMeta: null,
    shuraRoomsCleared: 0,
    actMap,
    currentNodeId: null,
    currentNodeCol: 0,
    currentNodeType: safeMode === 'dojo' ? 'dojo' : null,
    reachableNodeIds,
    currentWaves: [],
    waveIndex: 0,
    totalWaves: 0,
    roomRewardSilver: 0,
    roomRewardJade: 0,
    roomCleared: false,
    silver: startSilver,
    silverEarned: 0,
    jadeEarned: 0,
    _jadeCommitted: 0,
    perks: {},
    relics: [],
    forgeStacks: createEmptyForgeStacks(),
    eternalEdgeStacks: 0,
    adaptivePressure: 1.0,
    playerPowerScore: 1.0,
    effectiveDamageMult: metaBonuses.dmgMult,
    effectivePostureDmgMult: metaBonuses.postureDmgMult,
    damageMult: metaBonuses.dmgMult,
    postureDmgMult: metaBonuses.postureDmgMult,
    iaiCooldownMult: player.iaiCooldownMult,
    freeRerolls: 0,
    rerollsLeft: 1 + (metaBonuses.bonusRerolls || 0),
    perkRerollCost: 45,
    shopRerollCost: 35,
    usedEventIds: [],
    currentEvent: null,
    shopInventory: null,
    pendingPerkChoices: [],
    perkDraftSource: null,
    foxMaskUsedAct: -1,
    player,
    hp: player.hp,
    maxHp: player.maxHp,
    shield: player.shield || 0,
    boss: null,
    combo: 0,
    comboRank: 'D',
    maxCombo: 0,
    kills: 0,
    parries: 0,
    roomsCleared: 0,
    elapsedSec: 0,
    bestWave: 0,
    finished: false,
    victory: false,
    stats: {
      kills: 0,
      parries: 0,
      maxCombo: 0,
      roomsCleared: 0,
      shuraDepth,
      shuraRoomsCleared: 0,
      silverEarned: 0,
      jadeEarned: 0,
      durationSec: 0
    }
  };

  return run;
}

export class RunManager {
  constructor(game) {
    this.game = game;
    this.run = null;
    this._spawnCounter = 0;
    this._dojoBossIndex = 0;
  }

  _getSave() {
    if (this.game && this.game.save) return this.game.save;
    return {
      jadeSouls: 0,
      upgrades: {
        vitality: 0,
        edge: 0,
        iai_flow: 0,
        silver_pouch: 0,
        parry_grace: 0,
        paper_doll: 0,
        shura_insight: 0,
        blade_luminescence: 0
      },
      unlockedWeapons: ['yukibashiri', 'hotarumaru', 'murasame'],
      discoveredPerks: [],
      discoveredRelics: [],
      defeatedEnemies: {},
      stats: { runs: 0, clears: 0, bestWave: 0, bestCombo: 0, totalKills: 0, totalParries: 0, bestShuraDepth: 0, bestShuraFloor: 0 },
      settings: { muted: false, masterVol: 0.75, bgmVol: 0.45, screenShake: 1.0, showHints: true, touchControlsMode: 'auto', joystickMode: 'dynamic', keybindPreset: 'modern' }
    };
  }

  _updateShuraRecords() {
    if (!this.run || this.run.mode === 'dojo' || (this.run.shuraDepth || 0) <= 0) return;
    const save = this._getSave();
    if (!save.stats) return;
    save.stats.bestShuraDepth = Math.max(save.stats.bestShuraDepth || 0, this.run.shuraDepth || 0);
    save.stats.bestShuraFloor = Math.max(save.stats.bestShuraFloor || 0, this.run.shuraRoomsCleared || 0);
  }

  _persistSave() {
    const save = this._getSave();
    if (save && typeof save === 'object') {
      saveData(save);
    }
  }

  _commitJadeSouls() {
    if (!this.run || this.run.mode === 'dojo') return 0;
    const save = this._getSave();
    const pending = Math.max(0, Math.round(this.run.jadeEarned - (this.run._jadeCommitted || 0)));
    if (pending > 0) {
      save.jadeSouls = Math.max(0, Math.round((save.jadeSouls || 0) + pending));
      this.run._jadeCommitted = (this.run._jadeCommitted || 0) + pending;
      this._persistSave();
    }
    return pending;
  }

  _markPerkDiscovered(perkId) {
    const save = this._getSave();
    if (!Array.isArray(save.discoveredPerks)) save.discoveredPerks = [];
    if (!save.discoveredPerks.includes(perkId)) {
      save.discoveredPerks.push(perkId);
      this._persistSave();
    }
  }

  _markRelicDiscovered(relicId) {
    const save = this._getSave();
    if (!Array.isArray(save.discoveredRelics)) save.discoveredRelics = [];
    if (!save.discoveredRelics.includes(relicId)) {
      save.discoveredRelics.push(relicId);
      this._persistSave();
    }
  }

  _syncRunFromPlayer() {
    if (!this.run || !this.run.player) return;
    const p = this.run.player;
    this.run.hp = clamp(Math.round(p.hp), 0, Math.max(1, Math.round(p.maxHp)));
    this.run.maxHp = Math.max(1, Math.round(p.maxHp));
    this.run.shield = Math.max(0, Math.round(p.shield || 0));
  }

  _ensureForgeStacks() {
    if (!this.run) return createEmptyForgeStacks();
    if (!this.run.forgeStacks || typeof this.run.forgeStacks !== 'object') {
      this.run.forgeStacks = createEmptyForgeStacks();
    }
    for (const def of INFINITE_FORGE_UPS) {
      if (typeof this.run.forgeStacks[def.id] !== 'number') {
        this.run.forgeStacks[def.id] = 0;
      }
    }
    return this.run.forgeStacks;
  }

  _applyForgeUpgrade(forgeId, count = 1) {
    const run = this.run;
    const def = getForgeUpgradeById(forgeId);
    if (!run || !def) return null;
    const stacks = this._ensureForgeStacks();
    const step = Math.max(1, Math.floor(Number(count) || 1));
    stacks[def.id] = Math.max(0, (stacks[def.id] || 0) + step);

    if (def.id === 'forge_vital') {
      const hpAdd = 25 * step;
      run.maxHp = Math.max(40, Math.round((run.maxHp || 100) + hpAdd));
      const healAmt = Math.round(run.maxHp * 0.30);
      run.hp = clamp(Math.round((run.hp || 1) + healAmt), 1, run.maxHp);
      run.shield = Math.max(0, Math.round((run.shield || 0) + 20 * step));
      if (run.player) {
        run.player.maxHp = run.maxHp;
        run.player.hp = run.hp;
        run.player.shield = run.shield;
      }
    }

    this._syncPlayerFromRun();
    return { forge: def, stacks: stacks[def.id] };
  }

  _syncPlayerFromRun() {
    if (!this.run || !this.run.player) return;
    const p = this.run.player;
    const w = this.run.weapon;
    const stacks = this._ensureForgeStacks();
    const baseMeta = this.run.baseMetaBonuses || {};

    const forgeEdge = Math.max(0, Number(stacks.forge_edge) || 0);
    const forgePosture = Math.max(0, Number(stacks.forge_posture) || 0);
    const forgeIai = Math.max(0, Number(stacks.forge_iai) || 0);
    const eternalStacks = Math.max(0, Number(this.run.eternalEdgeStacks) || 0);

    const effectiveDmgMult = Number(
      ((this.run.damageMult || 1) * (1 + forgeEdge * 0.12) * (1 + eternalStacks * 0.05)).toFixed(4)
    );
    const effectivePostureMult = Number(
      ((this.run.postureDmgMult || 1) * (1 + forgePosture * 0.18) * (1 + eternalStacks * 0.05)).toFixed(4)
    );
    const critDmgBonus = Number(((baseMeta.critDmgBonus || 0) + forgePosture * 0.12).toFixed(4));
    const attackSpeedMult = Number((1 + forgeIai * 0.06).toFixed(4));
    const forgeIaiCdMult = Math.max(0.28, Math.pow(0.94, forgeIai));
    const effectiveIaiCdMult = Math.max(0.28, Number(((this.run.iaiCooldownMult || 1) * forgeIaiCdMult).toFixed(4)));
    const execHealBonus = Math.max(0, Number(baseMeta.execHealBonus) || 0);
    const jadeBonusMult = Math.max(1.0, Number(baseMeta.jadeBonusMult) || 1.0);

    p.maxHp = Math.max(40, Math.round(this.run.maxHp));
    p.hp = clamp(Math.round(this.run.hp), 1, p.maxHp);
    p.shield = Math.max(0, Math.round(this.run.shield || 0));
    p.damageMult = effectiveDmgMult;
    p.postureDmgMult = effectivePostureMult;
    p.critMultBonus = critDmgBonus;
    p.attackSpeedMult = attackSpeedMult;
    p.execHealBonus = execHealBonus;
    p.iaiCooldownMult = effectiveIaiCdMult;

    // Recompute effective Iai cooldown considering relics & school resonance
    let cdMult = effectiveIaiCdMult;
    if (this.run.relics.includes('white_feather')) cdMult *= 0.82;
    const counts = getSchoolCounts(this.run);
    if ((counts.iai || 0) >= 2) cdMult *= 0.82;
    p.iaiCooldown = Math.max(0.75, (w?.stats?.iaiCooldown || 4.8) * cdMult);
    p.iaiMaxCooldown = p.iaiCooldown;

    this.run.effectiveDamageMult = effectiveDmgMult;
    this.run.effectivePostureDmgMult = effectivePostureMult;

    // Keep metaBonuses aligned with shrine/teahouse/forge mutations so combat.js sees them directly
    const syncedMeta = {
      ...baseMeta,
      dmgMult: effectiveDmgMult,
      postureDmgMult: effectivePostureMult,
      critDmgBonus,
      attackSpeedMult,
      execHealBonus,
      jadeBonusMult,
      iaiRechargeMult: Number((1 / Math.max(0.28, effectiveIaiCdMult)).toFixed(4))
    };
    this.run.metaBonuses = syncedMeta;

    // Recompute live player power score & adaptive enemy pressure
    this.run.playerPowerScore = computePlayerPowerScore(this.run);
    this.run.adaptivePressure = computeAdaptivePressure(this.run, this.run.shuraDepth || 0);

    if (this.game && this.game.state) {
      this.game.state.metaBonuses = syncedMeta;
      this.game.state.adaptivePressure = this.run.adaptivePressure;
      this.game.state.playerPowerScore = this.run.playerPowerScore;
      this.game.state.forgeStacks = { ...stacks };
      this.game.state.eternalEdgeStacks = eternalStacks;
      this.game.state.effectiveDamageMult = effectiveDmgMult;
      this.game.state.effectivePostureDmgMult = effectivePostureMult;
    }

    this.run.stats.jadeEarned = Math.round(this.run.jadeEarned);
    this.run.stats.silverEarned = Math.round(this.run.silverEarned);
    this.run.stats.kills = this.run.kills;
    this.run.stats.parries = this.run.parries;
    this.run.stats.maxCombo = this.run.maxCombo;
    this.run.stats.bestCombo = this.run.maxCombo;
    this.run.stats.roomsCleared = this.run.roomsCleared;
    this.run.stats.shuraDepth = this.run.shuraDepth || 0;
    this.run.stats.shuraRoomsCleared = this.run.shuraRoomsCleared || 0;
    this.run.stats.playerPowerScore = this.run.playerPowerScore;
    this.run.stats.adaptivePressure = this.run.adaptivePressure;
    this.run.stats.durationSec = Math.floor(this.run.elapsedSec);
  }

  _grantPerk(perkId) {
    if (!this.run) return null;
    const perk = getPerkById(perkId);
    if (!perk) return null;
    const cur = this.run.perks[perkId] || 0;
    const hardCap = perk.maxLevel || 99;
    if (cur >= hardCap) return null;
    const next = cur + 1;
    this.run.perks[perkId] = next;
    this._markPerkDiscovered(perkId);

    // Immediate passive effects on acquire / ascend
    if (perkId === 'unyielding_stance' && next >= 2 && this.run.player) {
      const bonus = next >= 3 ? (35 + Math.max(0, next - 3) * 18) : 20;
      this.run.player.shield = Math.max(this.run.player.shield || 0, bonus);
      this.run.shield = this.run.player.shield;
    }
    this._syncPlayerFromRun();
    return { perk, level: next, isAscend: next > PERK_BASE_MAX_LEVEL };
  }

  _grantRelic(relicId) {
    if (!this.run) return null;
    const relic = getRelicById(relicId);
    if (!relic) return null;
    if (!this.run.relics.includes(relicId)) {
      this.run.relics.push(relicId);
      this._markRelicDiscovered(relicId);
      this._syncPlayerFromRun();
      return relic;
    }
    return null;
  }

  _grantRandomRelic(preferRareOrBetter = true) {
    if (!this.run) return null;
    const unowned = RELICS.filter((r) => !this.run.relics.includes(r.id));
    if (unowned.length === 0) return null;
    const pool = preferRareOrBetter
      ? unowned.filter((r) => r.rarity === 'legendary' || r.rarity === 'rare')
      : unowned;
    const chosen = pick(pool.length > 0 ? pool : unowned);
    return chosen ? this._grantRelic(chosen.id) : null;
  }

  _bindStateForRoom(themeId, isCombat = true) {
    const state = this.game?.state;
    const run = this.run;
    if (!state || !run) return;

    state.run = run;
    state.player = run.player;
    state.weapon = run.weapon;
    state.save = this._getSave();
    state.metaBonuses = run.metaBonuses;
    state.mode = run.mode;
    state.themeId = themeId;
    state.actIndex = run.actIndex;
    state.shuraDepth = run.shuraDepth || 0;
    state.activeEdicts = Array.isArray(run.activeEdicts) ? run.activeEdicts.slice() : [];
    state.shuraEdictChoices = Array.isArray(run.shuraEdictChoices) ? run.shuraEdictChoices.slice() : [];
    state.encounterMeta = run.encounterMeta ? { ...run.encounterMeta } : null;
    state.adaptivePressure = run.adaptivePressure || 1.0;
    state.playerPowerScore = run.playerPowerScore || 1.0;
    state.forgeStacks = { ...this._ensureForgeStacks() };
    state.eternalEdgeStacks = run.eternalEdgeStacks || 0;
    state.effectiveDamageMult = run.effectiveDamageMult || run.damageMult || 1.0;
    state.effectivePostureDmgMult = run.effectivePostureDmgMult || run.postureDmgMult || 1.0;
    state.shuraBeacons = [];
    state.reinforceGraceSec = 0;
    state.reinforceTimer = 0;
    state.beaconInterval = 0;
    state.shuraBeaconTimer = 0;
    state._beaconToggle = 0;
    state.silver = run.silver;
    state.jadeSouls = this._getSave().jadeSouls || 0;
    state.shakeScale = clamp(this._getSave().settings?.screenShake ?? 1.0, 0, 1.8);
    state.enemies = [];
    state.boss = null;
    run.boss = null;
    state.projectiles = [];
    state.props = [];
    state.delayedCuts = [];
    state.pendingSpawns = [];
    state.hazardRings = [];
    state.inkClones = [];
    state.orbitSwords = [];
    state.taijiArrays = [];
    state.lotusSeals = [];
    state.shadowSlashes = [];
    state.bossClones = [];
    state.telegraphs = [];
    state.delayedBlasts = [];
    state.lotusMarks = [];
    state.hitstop = 0;
    state.slowmoTimer = 0;
    state.timeScale = 1.0;
    state.parryFlash = 0;
    state.hurtFlash = 0;
    state.shake = 0;
    state.shakeMag = 0;
    state.shakeX = 0;
    state.shakeY = 0;
    state.wave = 1;
    state.totalWaves = Math.max(1, run.totalWaves || 1);
    state.roomCleared = false;
    state.roomLabel = this._buildRoomLabel();
    state.onKill = (enemy) => this.recordKill(enemy);
    state.onParry = () => {
      this.recordParry();
      state.parryFlash = 1.0;
    };
    state.onPlayerDeath = () => {
      if (this.run && this.run.mode !== 'dojo' && !this.run.finished) {
        this.finishRun(false);
      }
    };
    state.addShake = (mag, angle) => this.game?.addShake?.(mag, angle);

    if (isCombat && run.player) {
      run.player.lungeVx = 0;
      run.player.lungeVy = 0;
      run.player.vx = 0;
      run.player.vy = 0;
      run.player.iaiDashTimer = 0;
      run.player.sheatheTimer = 0;
      run.player.dashTimer = 0;
      run.player.invulnTimer = 0.6;
      run.player.iaiCharges = run.player.iaiMaxCharges;
      run.player.iaiCooldownTimer = 0;
      if (run.mode !== 'dojo') {
        run.player.x = ARENA.W * 0.5;
        run.player.y = ARENA.H * 0.72;
        run.player.aimAngle = -Math.PI * 0.5;
      }
      initRoomCombatBuffs(state);
      this._syncRunFromPlayer();
    }

    this.game?.env?.setTheme?.(themeId);
    this.game?.vfx?.resetForRoom?.(themeId);
  }

  _buildRoomLabel() {
    if (!this.run) return '晨雾樱庭';
    if (this.run.mode === 'dojo') return '演武道场 · 自由演练';
    const act = ACTS[((this.run.actIndex % ACTS.length) + ACTS.length) % ACTS.length] || ACTS[0];
    const colLabel = `第 ${(this.run.currentNodeCol ?? 0) + 1} 层`;
    if (this.run.shuraDepth >= 1) {
      if (this.run.currentNodeType === 'boss') {
        return `修罗 S${this.run.shuraDepth} · ${act.name} · 幕主`;
      }
      const prefix = this.run.currentNodeType === 'elite' ? ' · 精锐' : '';
      const w = Math.min(Math.max(1, this.run.waveIndex + 1), Math.max(1, this.run.totalWaves || 1));
      return `修罗 S${this.run.shuraDepth} · ${act.name}${prefix} · ${colLabel} (${w}/${Math.max(1, this.run.totalWaves || 1)})`;
    }
    if (this.run.currentNodeType === 'boss') {
      return `${act.name} · 幕主战`;
    }
    const prefix = this.run.currentNodeType === 'elite' ? ' · 精锐' : '';
    const w = Math.min(Math.max(1, this.run.waveIndex + 1), Math.max(1, this.run.totalWaves || 1));
    return `${act.name}${prefix} · 波次 ${w}/${Math.max(1, this.run.totalWaves || 1)}`;
  }

  _queueWaveSpawns(waveDefs) {
    const state = this.game?.state;
    const run = this.run;
    if (!state || !run || !Array.isArray(waveDefs)) return;

    const actScale = getActScale(
      run.actIndex,
      run.shuraDepth,
      run.currentNodeType,
      run.currentNodeCol ?? 0,
      run.adaptivePressure || 1.0
    );
    const positions = state.enemies.map((e) => ({ x: e.x, y: e.y }));
    const spawnedNow = [];

    for (let i = 0; i < waveDefs.length; i++) {
      const group = waveDefs[i];
      if (!group || !group.type) continue;
      const count = Math.max(1, group.count || 1);
      for (let k = 0; k < count; k++) {
        const pt = pickSpawnPoint(run.player, positions, 220);
        positions.push(pt);
        this._spawnCounter += 1;
        const entry = {
          id: `spawn_${this._spawnCounter}`,
          type: group.type,
          x: pt.x,
          y: pt.y,
          actScale,
          eliteAffix: group.eliteAffix || null,
          secondaryAffix: group.secondaryAffix || null,
          tertiaryAffix: group.tertiaryAffix || null,
          isShuraHunter: Boolean(group.isShuraHunter),
          timer: 0.45 + (spawnedNow.length % 4) * 0.04,
          maxTimer: 0.45,
          radius: group.isShuraHunter ? 34 : (group.type === 'samurai' || group.type === 'monk' ? 30 : 24)
        };
        state.pendingSpawns.push(entry);
        spawnedNow.push(entry);
      }
    }
  }

  updatePendingSpawns(dt) {
    const state = this.game?.state;
    const run = this.run;
    if (!state || !Array.isArray(state.pendingSpawns) || state.pendingSpawns.length === 0) return;

    for (let i = state.pendingSpawns.length - 1; i >= 0; i--) {
      const sp = state.pendingSpawns[i];
      sp.timer -= dt;
      if (sp.timer <= 0) {
        state.pendingSpawns.splice(i, 1);
        const enemy = spawnEnemy(sp.type, sp.x, sp.y, sp.actScale, sp.eliteAffix, {
          shuraDepth: state.shuraDepth || 0,
          secondaryAffix: sp.secondaryAffix || null,
          tertiaryAffix: sp.tertiaryAffix || null,
          isShuraHunter: Boolean(sp.isShuraHunter),
          activeEdicts: state.activeEdicts || [],
          adaptivePressure: run?.adaptivePressure || state.adaptivePressure || 1.0,
          playerPowerScore: run?.playerPowerScore || state.playerPowerScore || 1.0
        });
        if (enemy) {
          if (sp.tertiaryAffix && !enemy.tertiaryAffix) {
            enemy.tertiaryAffix = sp.tertiaryAffix;
            if (Array.isArray(enemy.affixes) && !enemy.affixes.includes(sp.tertiaryAffix)) {
              enemy.affixes.push(sp.tertiaryAffix);
            }
          }
          if (sp.isShuraHunter && !enemy.isShuraHunter) {
            enemy.isShuraHunter = true;
            enemy.name = enemy.name ? `修罗猎手 · ${enemy.name}` : '修罗猎手';
          }
          state.enemies.push(enemy);
          this.game?.vfx?.spawnShockwave?.(
            sp.x,
            sp.y,
            sp.radius * (sp.isShuraHunter ? 3.0 : 2.1),
            sp.isShuraHunter ? '#7c3aed' : (sp.eliteAffix ? '#dc4a4a' : '#e59ab4'),
            sp.isShuraHunter ? 4.0 : 2.8
          );
          this.game?.vfx?.applyWindImpulse?.(sp.x, sp.y, 0, sp.isShuraHunter ? 150 : 95, 130);
          if (sp.isShuraHunter) {
            this.game?.audio?.playThunderDrumWarning?.();
            this.game?.ui?.showToast?.('修罗猎手突袭降临！斩杀必掉神锻淬玉', 'vermilion');
            this.game?.vfx?.spawnFloatingText?.(sp.x, sp.y - 38, '修罗猎手!', '#7c3aed', 1.38);
          }
        }
      }
    }
  }

  spawnNextWaveEarly() {
    const state = this.game?.state;
    const run = this.run;
    if (!state || !run || run.roomCleared || run.finished) return false;
    if (run.mode === 'dojo' || (run.currentNodeType !== 'combat' && run.currentNodeType !== 'elite')) return false;
    if (run.waveIndex + 1 >= run.currentWaves.length) return false;

    run.waveIndex += 1;
    state.wave = run.waveIndex + 1;
    state.reinforceTimer = 0;
    state.roomLabel = this._buildRoomLabel();
    this._queueWaveSpawns(run.currentWaves[run.waveIndex]);
    this.game?.audio?.playThunderDrumWarning?.();
    this.game?.vfx?.spawnFloatingText?.(
      run.player ? run.player.x : ARENA.W * 0.5,
      (run.player ? run.player.y : ARENA.H * 0.5) - 54,
      '修罗增援!',
      '#dc4a4a',
      1.32
    );
    return true;
  }

  checkWaveAndRoomProgress() {
    const state = this.game?.state;
    const run = this.run;
    if (!state || !run || run.roomCleared || run.finished) return;
    if (run.mode === 'dojo') return;
    if (run.currentNodeType !== 'combat' && run.currentNodeType !== 'elite' && run.currentNodeType !== 'boss') {
      return;
    }

    const aliveEnemies = state.enemies.filter((e) => e && !e.dead);
    const pendingCount = state.pendingSpawns ? state.pendingSpawns.length : 0;
    const bossAlive = Boolean(state.boss && !state.boss.dead && (state.boss.hp ?? 0) > 0);

    if (run.currentNodeType === 'boss') {
      if (!bossAlive && aliveEnemies.length === 0 && pendingCount === 0) {
        this.onRoomCleared();
      }
      return;
    }

    if (aliveEnemies.length === 0 && pendingCount === 0) {
      if (run.waveIndex + 1 < run.currentWaves.length) {
        const wasEarlyClear = (run.shuraDepth || 0) >= 1
          && (state.reinforceGraceSec || 0) > 0
          && (state.reinforceTimer || 0) < state.reinforceGraceSec;
        run.waveIndex += 1;
        state.wave = run.waveIndex + 1;
        state.reinforceTimer = 0;
        state.roomLabel = this._buildRoomLabel();
        this._queueWaveSpawns(run.currentWaves[run.waveIndex]);
        if (wasEarlyClear) {
          state.combo = (state.combo || 0) + 2;
          if (state.player) {
            state.player.iaiCooldownTimer = Math.max(0, (state.player.iaiCooldownTimer || 0) - 0.8);
          }
          run.silver += 10;
          run.silverEarned += 10;
          this.game?.vfx?.spawnFloatingText?.(
            run.player ? run.player.x : ARENA.W * 0.5,
            (run.player ? run.player.y : ARENA.H * 0.5) - 46,
            '速斩先机!',
            '#c49133',
            1.28
          );
        } else {
          this.game?.vfx?.spawnFloatingText?.(
            run.player ? run.player.x : ARENA.W * 0.5,
            (run.player ? run.player.y : ARENA.H * 0.5) - 42,
            `第 ${run.waveIndex + 1} 波`,
            '#3b6ea8',
            1.25
          );
        }
      } else {
        this.onRoomCleared();
      }
    }
  }

  startNewRun(weaponId = 'yukibashiri', opts = {}) {
    const save = this._getSave();
    this.run = createRunState(weaponId, save, 'adventure', opts);
    const themeId = getActThemeId(0);
    this._bindStateForRoom(themeId, false);
    this._syncPlayerFromRun();

    if (this.run.shuraDepth >= 1) {
      this._updateShuraRecords();
      this._persistSave();
      const choices = rollShuraEdictChoices(this.run.activeEdicts, 3);
      this.run.shuraEdictChoices = choices;
      if (this.game?.state) {
        this.game.state.shuraEdictChoices = choices.slice();
      }
      if (choices.length > 0) {
        this.game?.setPhase?.('modal');
        this.game?.audio?.setBgmMode?.('menu');
        this.game?.ui?.showToast?.(`已直入无尽修罗 S${this.run.shuraDepth}`, 'vermilion');
        this.game?.ui?.showScreen?.('shura_edict', {
          run: this.run,
          shuraDepth: this.run.shuraDepth,
          choices
        });
        return this.run;
      }
    }

    this.game?.setPhase?.('map');
    this.game?.audio?.setBgmMode?.('menu');
    this.game?.ui?.showScreen?.('map', {
      run: this.run,
      actIndex: 0,
      map: this.run.actMap,
      currentNodeId: null,
      reachableIds: this.run.reachableNodeIds
    });
    return this.run;
  }

  applyShuraEdict(edictId) {
    const run = this.run;
    if (!run) return false;
    const edict = getShuraEdictById(edictId);
    if (!edict) return false;
    if (!Array.isArray(run.activeEdicts)) run.activeEdicts = [];
    if (!run.activeEdicts.includes(edict.id)) {
      run.activeEdicts.push(edict.id);
    }
    run.shuraEdictChoices = [];
    if (this.game?.state) {
      this.game.state.activeEdicts = run.activeEdicts.slice();
      this.game.state.shuraEdictChoices = [];
    }
    this._updateShuraRecords();
    this._persistSave();
    this.game?.ui?.showToast?.(`颁下修罗律令「${edict.title || edict.name}」`, 'gold');
    this.game?.setPhase?.('map');
    this.game?.audio?.setBgmMode?.('menu');
    this.game?.ui?.showScreen?.('map', {
      run,
      actIndex: run.actIndex,
      map: run.actMap,
      currentNodeId: run.currentNodeId,
      reachableIds: run.reachableNodeIds
    });
    return true;
  }

  startDojo(weaponId = 'yukibashiri') {
    const save = this._getSave();
    this.run = createRunState(weaponId, save, 'dojo');
    this._dojoBossIndex = 0;
    this._bindStateForRoom('act1_sakura', true);
    this._syncPlayerFromRun();

    const state = this.game?.state;
    if (state) {
      state.props = [
        createPropEntity({ type: 'lantern', x: 185, y: 175 }, 0),
        createPropEntity({ type: 'lantern', x: ARENA.W - 185, y: 175 }, 1),
        createPropEntity({ type: 'sake_jar', x: ARENA.W * 0.72, y: ARENA.H * 0.28 }, 2),
        createPropEntity({ type: 'sake_jar', x: ARENA.W * 0.72, y: ARENA.H * 0.74 }, 3)
      ];
      state.enemies = [];
      state.pendingSpawns = [];
    }

    this.spawnDojoDummy('wooden');
    this.game?.setPhase?.('playing');
    this.game?.audio?.setBgmMode?.('calm');
    this.game?.ui?.showScreen?.('hud', { state: this.game?.state || this.run });
    return this.run;
  }

  resetDojo() {
    if (!this.run || this.run.mode !== 'dojo') return;
    const state = this.game?.state;
    if (state) {
      state.enemies = [];
      state.boss = null;
      this.run.boss = null;
      state.bossClones = [];
      state.shadowSlashes = [];
      state.hazardRings = [];
      state.projectiles = [];
      state.delayedCuts = [];
      state.pendingSpawns = [];
      state.inkClones = [];
      state.orbitSwords = [];
      state.taijiArrays = [];
      state.telegraphs = [];
      state.delayedBlasts = [];
      state.lotusMarks = [];
      state.shuraBeacons = [];
      state.combo = 0;
      this.run.combo = 0;
      if (this.run.player) {
        this.run.player.hp = this.run.player.maxHp;
        this.run.player.shield = 0;
        this.run.player.x = ARENA.W * 0.36;
        this.run.player.y = ARENA.H * 0.54;
        this.run.player.iaiCharges = this.run.player.iaiMaxCharges;
        this.run.player.iaiCooldownTimer = 0;
      }
      this._syncRunFromPlayer();
      state.props = [
        createPropEntity({ type: 'lantern', x: 185, y: 175 }, 0),
        createPropEntity({ type: 'lantern', x: ARENA.W - 185, y: 175 }, 1),
        createPropEntity({ type: 'sake_jar', x: ARENA.W * 0.72, y: ARENA.H * 0.28 }, 2),
        createPropEntity({ type: 'sake_jar', x: ARENA.W * 0.72, y: ARENA.H * 0.74 }, 3)
      ];
    }
    this.game?.vfx?.resetForRoom?.('act1_sakura');
    this.game?.audio?.setBgmMode?.('calm');
    this.spawnDojoDummy('wooden');
    this.game?.ui?.showToast?.('演武道场已重整', 'info');
  }

  spawnDojoDummy(kind = 'wooden') {
    const state = this.game?.state;
    if (!state || !this.run) return null;

    if (kind === 'wooden') {
      const dummy = {
        id: `dojo_dummy_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        type: 'dummy',
        name: '练刀木人',
        x: Math.round(ARENA.W * 0.62 + rand(-40, 40)),
        y: Math.round(ARENA.H * 0.52 + rand(-40, 40)),
        vx: 0,
        vy: 0,
        radius: 26,
        hp: 2400,
        maxHp: 2400,
        posture: 0,
        maxPosture: 120,
        postureBrokenTimer: 0,
        speed: 0,
        damage: 0,
        facing: -1,
        state: 'idle',
        stateTimer: 0,
        attackCd: 99,
        parryWindowActive: false,
        parryRingProgress: 0,
        parryable: false,
        sx: 1,
        sy: 1,
        splitOffset: 0,
        splitAngle: 0,
        hitFlash: 0,
        crimsonMarks: 0,
        stunnedTimer: 0,
        eliteAffix: null,
        bobPhase: 0,
        dead: false,
        isDummy: true
      };
      state.enemies.push(dummy);
      this.game?.vfx?.spawnShockwave?.(dummy.x, dummy.y, 58, '#c48f2e', 3);
      return dummy;
    }

    if (kind === 'parry_samurai') {
      const pos = pickSpawnPoint(this.run.player, state.enemies, 190);
      const samurai = spawnEnemy('samurai', pos.x, pos.y, 1.0, null);
      if (samurai) {
        samurai.attackCd = 0.65;
        state.enemies.push(samurai);
        this.game?.vfx?.spawnShockwave?.(pos.x, pos.y, 68, '#dc4a4a', 3);
      }
      return samurai;
    }

    if (kind === 'talisman_shooter') {
      const pos = pickSpawnPoint(this.run.player, state.enemies, 260);
      const shooter = spawnEnemy('talisman', pos.x, pos.y, 1.0, null);
      if (shooter) {
        shooter.attackCd = 0.55;
        state.enemies.push(shooter);
        this.game?.vfx?.spawnShockwave?.(pos.x, pos.y, 64, '#3b6ea8', 3);
      }
      return shooter;
    }

    if (kind === 'wave_test') {
      this._queueWaveSpawns([
        { type: 'ronin', count: 2 },
        { type: 'ninja', count: 1 },
        { type: 'talisman', count: 1 },
        { type: 'lancer', count: 1 }
      ]);
      this.game?.ui?.showToast?.('已召唤混编演练波次', 'indigo');
      return true;
    }

    if (kind === 'boss_spar') {
      const bossIds = ['fujiwara', 'suiyu', 'kyogetsu'];
      const bossId = bossIds[(this._dojoBossIndex || 0) % bossIds.length];
      const actIdx = bossIds.indexOf(bossId);
      this._dojoBossIndex = (actIdx + 1) % bossIds.length;
      const boss = spawnBoss(bossId, getActScale(actIdx, 0, 'boss'));
      if (boss) {
        state.bossClones = [];
        state.shadowSlashes = [];
        state.telegraphs = [];
        state.delayedBlasts = [];
        state.hazardRings = [];
        state.projectiles = [];
        boss.x = ARENA.W * 0.65;
        boss.y = ARENA.H * 0.42;
        state.boss = boss;
        this.run.boss = boss;
        this.game?.audio?.setBgmMode?.('boss');
        this.game?.audio?.playBossPhase?.();
        this.game?.vfx?.spawnShockwave?.(boss.x, boss.y, 92, '#dc4a4a', 3.5);
        this.game?.ui?.showBossBanner?.(boss.name, `${boss.title || '幕主'} · 切磋演练`);
        this.game?.ui?.showToast?.(`幕主切磋：${boss.name} 登场`, 'vermilion');
      }
      return boss;
    }

    return null;
  }

  selectMapNode(nodeId) {
    const run = this.run;
    if (!run || !Array.isArray(run.actMap)) return false;
    const node = run.actMap.find((n) => n.id === nodeId);
    if (!node || node.cleared) return false;

    if (Array.isArray(run.reachableNodeIds) && run.reachableNodeIds.length > 0 && !run.reachableNodeIds.includes(nodeId)) {
      return false;
    }

    run.currentNodeId = node.id;
    run.currentNodeCol = node.col ?? 0;
    run.currentNodeType = node.type;
    run.roomCleared = false;
    run.currentEvent = null;
    run.shopInventory = null;
    run.pendingPerkChoices = [];

    const themeId = getActThemeId(run.actIndex);
    this._syncPlayerFromRun();
    const enc = getEncounterConfig(
      run.actIndex,
      node.col ?? 0,
      node.type,
      run.shuraDepth,
      run.activeEdicts || [],
      run.adaptivePressure || 1.0
    );
    run.encounterMeta = {
      shuraDepth: enc.shuraDepth || 0,
      beaconInterval: enc.beaconInterval || 0,
      reinforceGraceSec: enc.reinforceGraceSec || 0,
      shuraSilverMult: enc.shuraSilverMult || 1,
      shuraJadeBonus: enc.shuraJadeBonus || 0,
      activeEdicts: Array.isArray(enc.activeEdicts) ? enc.activeEdicts.slice() : [],
      adaptivePressure: run.adaptivePressure || 1.0,
      playerPowerScore: run.playerPowerScore || 1.0,
      hasShuraHunter: Boolean(enc.hasShuraHunter)
    };
    run.roomRewardSilver = enc.rewardSilver || 0;
    run.roomRewardJade = enc.rewardJade || 0;

    if (node.type === 'teahouse') {
      this._bindStateForRoom(themeId, false);
      this._syncRunFromPlayer();
      this.game?.setPhase?.('modal');
      this.game?.audio?.setBgmMode?.('calm');
      this.game?.ui?.showScreen?.('teahouse', { run, options: TEAHOUSE_OPTIONS });
      return true;
    }

    if (node.type === 'shop') {
      this._bindStateForRoom(themeId, false);
      this._syncRunFromPlayer();
      run.shopInventory = generateShopInventory(run);
      this.game?.setPhase?.('modal');
      this.game?.audio?.setBgmMode?.('calm');
      this.game?.ui?.showScreen?.('shop', { run, inventory: run.shopInventory });
      return true;
    }

    if (node.type === 'shrine') {
      this._bindStateForRoom(themeId, false);
      this._syncRunFromPlayer();
      const evt = pickRandomEvent(run.usedEventIds);
      run.currentEvent = evt;
      if (evt && evt.id && !run.usedEventIds.includes(evt.id)) {
        run.usedEventIds.push(evt.id);
      }
      this.game?.setPhase?.('modal');
      this.game?.audio?.setBgmMode?.('calm');
      this.game?.ui?.showScreen?.('shrine', { run, event: evt });
      return true;
    }

    if (node.type === 'boss') {
      run.currentWaves = [];
      run.waveIndex = 0;
      run.totalWaves = 1;
      this._bindStateForRoom(themeId, true);
      const state = this.game?.state;
      if (state) {
        state.props = (enc.props || []).map((p, i) => createPropEntity(p, i));
        const act = ACTS[((run.actIndex % ACTS.length) + ACTS.length) % ACTS.length] || ACTS[0];
        const boss = spawnBoss(
          act.bossId,
          getActScale(run.actIndex, run.shuraDepth, 'boss', node.col ?? 6, run.adaptivePressure || 1.0),
          {
            shuraDepth: run.shuraDepth || 0,
            activeEdicts: run.activeEdicts || [],
            adaptivePressure: run.adaptivePressure || 1.0,
            playerPowerScore: run.playerPowerScore || 1.0
          }
        );
        if (boss) {
          boss.x = ARENA.W * 0.5;
          boss.y = ARENA.H * 0.3;
          state.boss = boss;
          run.boss = boss;
        }
        state.beaconInterval = enc.beaconInterval || 0;
        state.shuraBeaconTimer = enc.beaconInterval > 0 ? enc.beaconInterval * 0.7 : 0;
        state.reinforceGraceSec = 0;
        state.reinforceTimer = 0;
      }
      this.game?.setPhase?.('playing');
      this.game?.audio?.setBgmMode?.('boss');
      this.game?.audio?.playBossPhase?.();
      this.game?.ui?.showScreen?.('hud', { state: this.game?.state || run });
      const act = ACTS[((run.actIndex % ACTS.length) + ACTS.length) % ACTS.length] || ACTS[0];
      this.game?.ui?.showBossBanner?.(act.bossName, act.bossTitle || '幕主降临');
      return true;
    }

    // Combat or Elite
    const waves = Array.isArray(enc.waves) ? enc.waves.map((w) => (Array.isArray(w) ? w.map((e) => ({ ...e })) : [])) : [];
    if (enc.hasShuraHunter && waves.length > 0) {
      const targetWaveIdx = waves.length >= 2 ? 1 : 0;
      waves[targetWaveIdx].push(buildShuraHunterEntry(run.shuraDepth || 1, run.adaptivePressure || 1.0));
    }
    run.currentWaves = waves;
    run.waveIndex = 0;
    run.totalWaves = Math.max(1, run.currentWaves.length);
    this._bindStateForRoom(themeId, true);
    const state = this.game?.state;
    if (state) {
      state.props = (enc.props || []).map((p, i) => createPropEntity(p, i));
      state.wave = 1;
      state.totalWaves = run.totalWaves;
      state.reinforceGraceSec = enc.reinforceGraceSec || 0;
      state.reinforceTimer = 0;
      state.beaconInterval = enc.beaconInterval || 0;
      state.shuraBeaconTimer = enc.beaconInterval > 0 ? enc.beaconInterval * 0.55 : 0;
      state.shuraBeacons = [];
      state.roomLabel = this._buildRoomLabel();
    }
    if (run.currentWaves.length > 0) {
      this._queueWaveSpawns(run.currentWaves[0]);
    }
    this.game?.setPhase?.('playing');
    this.game?.audio?.setBgmMode?.('combat');
    this.game?.ui?.showScreen?.('hud', { state: this.game?.state || run });
    return true;
  }

  _markCurrentNodeCleared() {
    const run = this.run;
    if (!run || !run.currentNodeId) return;
    const node = run.actMap.find((n) => n.id === run.currentNodeId);
    if (node) {
      node.cleared = true;
      run.reachableNodeIds = getReachableFromNode(run.actMap, node.id);
    }
  }

  onRoomCleared() {
    const run = this.run;
    if (!run || run.roomCleared) return;
    run.roomCleared = true;
    run.roomsCleared += 1;
    if ((run.shuraDepth || 0) >= 1) {
      run.shuraRoomsCleared = (run.shuraRoomsCleared || 0) + 1;
    }
    run.bestWave = Math.max(run.bestWave, run.roomsCleared);

    if (this.game?.state) {
      this.game.state.shuraBeacons = [];
      this.game.state.reinforceTimer = 0;
      this.game.state.shuraBeaconTimer = 0;
    }

    const save = this._getSave();
    if (save.stats) {
      save.stats.bestWave = Math.max(save.stats.bestWave || 0, run.bestWave);
    }
    this._updateShuraRecords();

    this._markCurrentNodeCleared();

    // Reward calculation with Bamboo Flute relic & Shura Insight meta bonus
    const fluteMultSilver = run.relics.includes('bamboo_flute') ? 1.25 : 1.0;
    const fluteMultJade = run.relics.includes('bamboo_flute') ? 1.20 : 1.0;
    const jadeMetaMult = run.metaBonuses?.jadeBonusMult || 1.0;
    const silverGain = Math.round((run.roomRewardSilver || 0) * fluteMultSilver);
    const jadeGain = Math.round((run.roomRewardJade || 0) * fluteMultJade * jadeMetaMult);

    run.silver += silverGain;
    run.silverEarned += silverGain;
    run.jadeEarned += jadeGain;

    // Eternal Whetstone relic: permanent +5% damage & +5% posture dmg per cleared room (uncapped)
    if (run.relics.includes('eternal_whetstone')) {
      run.eternalEdgeStacks = (run.eternalEdgeStacks || 0) + 1;
      this.game?.ui?.showToast?.(
        `无尽砥石锋意 +1（累计 +${run.eternalEdgeStacks * 5}% 伤/破势）`,
        'gold'
      );
    }

    // Jade Gourd relic: heal 14% max HP per cleared room
    if (run.relics.includes('jade_gourd') && run.player) {
      const healAmt = Math.round(run.player.maxHp * 0.14);
      run.player.hp = Math.min(run.player.maxHp, run.player.hp + healAmt);
      this.game?.ui?.showToast?.(`温玉酒瓢回复 ${healAmt} 气血`, 'jade');
    }

    this._syncRunFromPlayer();
    this._syncPlayerFromRun();

    if (run.currentNodeType === 'boss') {
      const bonusRelic = this._grantRandomRelic(true);
      let unlockedMumei = false;
      if (run.actIndex === 0 && !save.unlockedWeapons.includes('mumei')) {
        save.unlockedWeapons.push('mumei');
        unlockedMumei = true;
      }
      this._commitJadeSouls();
      this._persistSave();

      this.game?.setPhase?.('modal');
      this.game?.audio?.setBgmMode?.('calm');
      this.game?.audio?.playShrineChime?.();
      this.game?.ui?.showScreen?.('act_clear', {
        run,
        actIndex: run.actIndex,
        relic: bonusRelic,
        rewardJade: jadeGain,
        unlockedMumei
      });
      return;
    }

    // Combat or Elite room: open 3-choice perk draft
    const guaranteedRare = run.currentNodeType === 'elite';
    run.perkDraftSource = run.currentNodeType;
    run.pendingPerkChoices = rollPerkChoices(run, 3, guaranteedRare);
    this.game?.setPhase?.('modal');
    this.game?.audio?.setBgmMode?.('calm');
    this.game?.ui?.showScreen?.('perk_draft', {
      run,
      choices: run.pendingPerkChoices,
      rerollsLeft: (run.rerollsLeft || 0) + (run.freeRerolls || 0),
      rerollCost: 0,
      title: guaranteedRare ? '精锐凯旋 · 秘卷悟道' : '战罢悟道 · 择一秘卷',
      subtitle: `获纹银 +${silverGain}、玉魂 +${jadeGain}。择一心法融入剑势。`
    });
  }

  openPerkDraft(isDojoFree = false) {
    const run = this.run;
    if (!run) return [];
    const choices = rollPerkChoices(run, 3, false);
    run.pendingPerkChoices = choices;
    run.perkDraftSource = isDojoFree || run.mode === 'dojo' ? 'dojo' : 'room';
    this.game?.setPhase?.('modal');
    this.game?.ui?.showScreen?.('perk_draft', {
      run,
      choices,
      rerollsLeft: 0,
      rerollCost: 0,
      allowReroll: false,
      title: run.mode === 'dojo' ? '演武道场 · 赐予心法' : '心法悟道',
      subtitle: '择一秘卷立即生效于当前构筑'
    });
    return choices;
  }

  pickPerk(perkId) {
    const run = this.run;
    if (!run) return false;
    const res = this._grantPerk(perkId);
    if (!res) return false;

    run.pendingPerkChoices = [];
    const pickMsg = res.isAscend
      ? `破界精进「${res.perk.name}」Lv.${res.level} (破界+${res.level - PERK_BASE_MAX_LEVEL})`
      : `习得「${res.perk.name}」Lv.${res.level}`;
    this.game?.ui?.showToast?.(pickMsg, res.isAscend ? 'vermilion' : 'indigo');

    if (run.mode === 'dojo' || run.perkDraftSource === 'dojo') {
      this.game?.setPhase?.('playing');
      this.game?.ui?.showScreen?.('hud', { state: this.game?.state || run });
      return true;
    }

    this.game?.setPhase?.('map');
    this.game?.audio?.setBgmMode?.('menu');
    this.game?.ui?.showScreen?.('map', {
      run,
      actIndex: run.actIndex,
      map: run.actMap,
      currentNodeId: run.currentNodeId,
      reachableIds: run.reachableNodeIds
    });
    return true;
  }

  rerollPerks() {
    const run = this.run;
    if (!run || run.mode === 'dojo') return { ok: false, reason: '道场不可重铸' };
    const totalRerolls = (run.rerollsLeft || 0) + (run.freeRerolls || 0);
    if (totalRerolls <= 0) {
      return { ok: false, reason: '逆命重铸次数已用尽' };
    }
    if ((run.rerollsLeft || 0) > 0) {
      run.rerollsLeft -= 1;
    } else if ((run.freeRerolls || 0) > 0) {
      run.freeRerolls -= 1;
    }

    const guaranteedRare = run.perkDraftSource === 'elite';
    const prevIds = (run.pendingPerkChoices || []).map((c) => c.perk?.id).filter(Boolean);
    run.pendingPerkChoices = rollPerkChoices(run, 3, guaranteedRare, prevIds);
    this.game?.ui?.showScreen?.('perk_draft', {
      run,
      choices: run.pendingPerkChoices,
      rerollsLeft: (run.rerollsLeft || 0) + (run.freeRerolls || 0),
      rerollCost: 0,
      title: guaranteedRare ? '精锐凯旋 · 秘卷悟道' : '战罢悟道 · 择一秘卷'
    });
    return { ok: true, choices: run.pendingPerkChoices };
  }

  applyTeahouseChoice(choiceId, upgradePerkId = null) {
    const run = this.run;
    if (!run) return false;
    this._syncRunFromPlayer();

    if (choiceId === 'drink_tea') {
      const healAmt = Math.round(run.maxHp * 0.45);
      run.hp = Math.min(run.maxHp, run.hp + healAmt);
      run.shield = Math.round((run.shield || 0) + 15);
      this.game?.ui?.showToast?.(`樱煎茶回复 ${healAmt} 气血并增 15 护盾`, 'jade');
    } else if (choiceId === 'hone_blade') {
      let upgraded = null;
      if (upgradePerkId && (run.perks[upgradePerkId] || 0) > 0) {
        upgraded = this._grantPerk(upgradePerkId);
      }
      if (!upgraded) {
        const upgradeableIds = Object.keys(run.perks).filter((id) => {
          const p = getPerkById(id);
          return p && (run.perks[id] || 0) > 0 && (run.perks[id] || 0) < (p.maxLevel || 99);
        });
        const belowBase = upgradeableIds.find((id) => (run.perks[id] || 0) < PERK_BASE_MAX_LEVEL);
        const chosenId = belowBase || upgradeableIds[0];
        if (chosenId) upgraded = this._grantPerk(chosenId);
      }
      if (upgraded) {
        const msg = upgraded.isAscend
          ? `破界淬炼「${upgraded.perk.name}」至 Lv.${upgraded.level} (破界+${upgraded.level - PERK_BASE_MAX_LEVEL})`
          : `淬炼「${upgraded.perk.name}」至 Lv.${upgraded.level}`;
        this.game?.ui?.showToast?.(msg, upgraded.isAscend ? 'vermilion' : 'gold');
      } else {
        run.damageMult = Number((run.damageMult + 0.12).toFixed(3));
        this.game?.ui?.showToast?.('砥石开锋，基础伤害 +12%', 'gold');
      }
    } else if (choiceId === 'meditate_iai') {
      run.maxHp += 15;
      run.hp = Math.min(run.maxHp, run.hp + 15);
      run.iaiCooldownMult = Math.max(0.45, Number((run.iaiCooldownMult - 0.06).toFixed(3)));
      run.silver += 25;
      run.silverEarned += 25;
      run.jadeEarned += 12;
      this.game?.ui?.showToast?.('调息凝神：气血上限+15，居合冷却-6%', 'indigo');
    } else {
      return false;
    }

    this._syncPlayerFromRun();
    this._markCurrentNodeCleared();
    this.game?.setPhase?.('map');
    this.game?.audio?.setBgmMode?.('menu');
    this.game?.ui?.showScreen?.('map', {
      run,
      actIndex: run.actIndex,
      map: run.actMap,
      currentNodeId: run.currentNodeId,
      reachableIds: run.reachableNodeIds
    });
    return true;
  }

  buyShopItem(category, index = 0) {
    const run = this.run;
    const inv = run?.shopInventory;
    if (!run || !inv) return { ok: false, reason: '货摊已关闭' };
    this._syncRunFromPlayer();

    if (category === 'perk' || category === 'perks') {
      const entry = inv.perks?.[index];
      if (!entry || entry.sold) return { ok: false, reason: '商品已售罄' };
      const cost = entry.cost ?? 65;
      if (run.silver < cost) return { ok: false, reason: '纹银不足' };
      run.silver -= cost;
      entry.sold = true;
      const pid = entry.perk?.id || entry.id;
      const res = this._grantPerk(pid);
      this._syncPlayerFromRun();
      if (res) {
        const msg = res.isAscend
          ? `破界精进「${res.perk.name}」Lv.${res.level} (破界+${res.level - PERK_BASE_MAX_LEVEL})`
          : `购入「${res.perk.name}」Lv.${res.level}`;
        this.game?.ui?.showToast?.(msg, res.isAscend ? 'vermilion' : 'indigo');
      }
      return { ok: true, item: entry };
    }

    if (category === 'forge' || category === 'forgeItem' || category === 'forgeItems') {
      const entry = inv.forgeItems?.[index];
      if (!entry || entry.sold) return { ok: false, reason: '商品已售罄' };
      const cost = entry.cost ?? 65;
      if (run.silver < cost) return { ok: false, reason: '纹银不足' };
      run.silver -= cost;
      entry.sold = true;
      const fid = entry.forge?.id || entry.id;
      const res = this._applyForgeUpgrade(fid, 1);
      if (res) {
        this.game?.ui?.showToast?.(`神锻淬成「${res.forge.name}」（当前 ${res.stacks} 层）`, 'gold');
      }
      return { ok: true, item: entry };
    }

    if (category === 'relic' || category === 'relics') {
      const entry = inv.relics?.[index];
      if (!entry || entry.sold) return { ok: false, reason: '商品已售罄' };
      const cost = entry.cost ?? 110;
      if (run.silver < cost) return { ok: false, reason: '纹银不足' };
      run.silver -= cost;
      entry.sold = true;
      const rid = entry.relic?.id || entry.id;
      const relic = this._grantRelic(rid);
      this._syncPlayerFromRun();
      if (relic) this.game?.ui?.showToast?.(`获得遗物「${relic.name}」`, 'gold');
      return { ok: true, item: entry };
    }

    if (category === 'heal' || category === 'healItem') {
      const heal = inv.healItem;
      if (!heal || heal.sold) return { ok: false, reason: '补给已售罄' };
      const cost = heal.cost ?? 45;
      if (run.silver < cost) return { ok: false, reason: '纹银不足' };
      run.silver -= cost;
      heal.sold = true;
      const amt = Math.round(run.maxHp * (heal.healPct ?? 0.45));
      run.hp = Math.min(run.maxHp, run.hp + amt);
      run.shield = Math.round((run.shield || 0) + (heal.shieldBonus ?? 15));
      this._syncPlayerFromRun();
      this.game?.ui?.showToast?.(`回复 ${amt} 气血并增 ${heal.shieldBonus ?? 15} 护盾`, 'jade');
      return { ok: true, item: heal };
    }

    if (category === 'rerollToken' || category === 'fate_slip') {
      const item = inv.rerollTokenItem;
      if (!item || item.sold) return { ok: false, reason: '补给已售罄' };
      const cost = item.cost ?? 45;
      if (run.silver < cost) return { ok: false, reason: '纹银不足' };
      run.silver -= cost;
      item.sold = true;
      run.rerollsLeft = (run.rerollsLeft || 0) + (item.rerollGain || 1);
      this._syncPlayerFromRun();
      this.game?.ui?.showToast?.('购入逆命签，心法重铸次数 +1', 'indigo');
      return { ok: true, item };
    }

    return { ok: false, reason: '未知商品类别' };
  }

  rerollShop() {
    const run = this.run;
    if (!run || !run.shopInventory) return { ok: false, reason: '不在锻肆中' };
    const cost = run.shopInventory.rerollCost ?? run.shopRerollCost ?? 35;
    if (run.silver < cost) {
      this.game?.ui?.showToast?.('纹银不足，无法刷新货摊', 'vermilion');
      return { ok: false, reason: '纹银不足' };
    }
    run.silver -= cost;
    run.shopRerollCost = Math.min(80, cost + 10);
    run.shopInventory = generateShopInventory(run);
    run.shopInventory.rerollCost = run.shopRerollCost;
    this.game?.ui?.showScreen?.('shop', { run, inventory: run.shopInventory });
    return { ok: true, inventory: run.shopInventory };
  }

  leaveShop() {
    const run = this.run;
    if (!run) return;
    run.shopInventory = null;
    this._markCurrentNodeCleared();
    this.game?.setPhase?.('map');
    this.game?.audio?.setBgmMode?.('menu');
    this.game?.ui?.showScreen?.('map', {
      run,
      actIndex: run.actIndex,
      map: run.actMap,
      currentNodeId: run.currentNodeId,
      reachableIds: run.reachableNodeIds
    });
  }

  chooseShrineOption(choiceId) {
    const run = this.run;
    const evt = run?.currentEvent;
    if (!run || !evt || !Array.isArray(evt.choices)) {
      return { ok: false, resultText: '神祠静默无声。' };
    }
    const choice = evt.choices.find((c) => c.id === choiceId);
    if (!choice) return { ok: false, resultText: '无效抉择。' };

    this._syncRunFromPlayer();
    if (typeof choice.canSelect === 'function' && !choice.canSelect(run)) {
      return { ok: false, resultText: '当前条件不足。' };
    }

    const beforePerks = new Set(Object.keys(run.perks));
    const beforeRelics = new Set(run.relics);
    const resultText = choice.apply(run) || '白狐微颔，因果已成。';

    for (const pid of Object.keys(run.perks)) {
      if (!beforePerks.has(pid)) this._markPerkDiscovered(pid);
    }
    for (const rid of run.relics) {
      if (!beforeRelics.has(rid)) this._markRelicDiscovered(rid);
    }

    this._syncPlayerFromRun();
    this._persistSave();
    return { ok: true, resultText };
  }

  leaveShrine() {
    const run = this.run;
    if (!run) return;
    run.currentEvent = null;
    this._markCurrentNodeCleared();
    this.game?.setPhase?.('map');
    this.game?.audio?.setBgmMode?.('menu');
    this.game?.ui?.showScreen?.('map', {
      run,
      actIndex: run.actIndex,
      map: run.actMap,
      currentNodeId: run.currentNodeId,
      reachableIds: run.reachableNodeIds
    });
  }

  advanceNextAct() {
    const run = this.run;
    if (!run) return;
    run.actIndex += 1;
    run.roomCleared = false;
    run.currentNodeId = null;
    run.currentNodeCol = 0;
    run.currentNodeType = null;
    run.actMap = generateActMap(run.actIndex, run.shuraDepth);
    run.reachableNodeIds = run.actMap.filter((n) => n.col === 0 && !n.cleared).map((n) => n.id);

    // Partial recovery between acts
    if (run.player) {
      run.player.hp = Math.min(run.player.maxHp, run.player.hp + Math.round(run.player.maxHp * 0.3));
      this._syncRunFromPlayer();
    }

    const themeId = getActThemeId(run.actIndex);
    this._bindStateForRoom(themeId, false);
    this.game?.setPhase?.('map');
    this.game?.audio?.setBgmMode?.('menu');
    this.game?.ui?.showScreen?.('map', {
      run,
      actIndex: run.actIndex,
      map: run.actMap,
      currentNodeId: null,
      reachableIds: run.reachableNodeIds
    });
  }

  enterShuraEndless() {
    const run = this.run;
    if (!run) return;
    run.shuraDepth = (run.shuraDepth || 0) + 1;
    run.actIndex = (run.actIndex + 1) % ACTS.length;
    run.roomCleared = false;
    run.currentNodeId = null;
    run.currentNodeCol = 0;
    run.currentNodeType = null;
    run.encounterMeta = null;
    run.actMap = generateActMap(run.actIndex, run.shuraDepth);
    run.reachableNodeIds = run.actMap.filter((n) => n.col === 0 && !n.cleared).map((n) => n.id);

    const save = this._getSave();
    if (save.stats) {
      save.stats.bestShuraDepth = Math.max(save.stats.bestShuraDepth || 0, run.shuraDepth);
      save.stats.bestShuraFloor = Math.max(save.stats.bestShuraFloor || 0, run.shuraRoomsCleared || 0);
      save.stats.clears = (save.stats.clears || 0) + (run.shuraDepth === 1 && !run.startedInShura ? 1 : 0);
      this._persistSave();
    }

    if (run.player) {
      run.player.hp = Math.min(run.player.maxHp, run.player.hp + Math.round(run.player.maxHp * 0.4));
      this._syncRunFromPlayer();
    }

    const choices = rollShuraEdictChoices(run.activeEdicts || [], 3);
    run.shuraEdictChoices = choices;
    const themeId = getActThemeId(run.actIndex);
    this._bindStateForRoom(themeId, false);
    this._syncPlayerFromRun();
    this.game?.audio?.setBgmMode?.('menu');

    if (choices.length > 0) {
      this.game?.ui?.showToast?.(`已踏入无尽修罗 S${run.shuraDepth}`, 'vermilion');
      this.game?.setPhase?.('modal');
      this.game?.ui?.showScreen?.('shura_edict', {
        run,
        shuraDepth: run.shuraDepth,
        choices
      });
      return;
    }

    this.game?.ui?.showToast?.(`已踏入无尽修罗 S${run.shuraDepth} · 万律皆备，业压升腾`, 'vermilion');
    this.game?.setPhase?.('map');
    this.game?.ui?.showScreen?.('map', {
      run,
      actIndex: run.actIndex,
      map: run.actMap,
      currentNodeId: null,
      reachableIds: run.reachableNodeIds
    });
  }

  recordKill(enemy) {
    const run = this.run;
    if (!run || !enemy || enemy.isDummy || enemy.type === 'dummy') return;
    if (enemy._killRecorded) return;
    enemy._killRecorded = true;

    run.kills += 1;
    run.stats.kills = run.kills;

    if (run.mode !== 'dojo') {
      const fluteSilver = run.relics.includes('bamboo_flute') ? 1.25 : 1;
      const fluteJade = run.relics.includes('bamboo_flute') ? 1.2 : 1;
      const jadeMetaMult = run.metaBonuses?.jadeBonusMult || 1.0;
      const shuraSilverMult = run.encounterMeta?.shuraSilverMult || ((run.shuraDepth || 0) >= 1 ? (1 + run.shuraDepth * 0.28) : 1);
      const shuraEliteJade = (run.shuraDepth || 0) >= 1 && (enemy.eliteAffix || enemy.isBoss) ? Math.min(8, run.shuraDepth) : 0;
      const silverDrop = Math.round((enemy.isBoss ? 40 : (enemy.eliteAffix ? 14 : 6)) * fluteSilver * shuraSilverMult);
      const jadeDrop = Math.round(((enemy.isBoss ? 18 : (enemy.eliteAffix ? 6 : 2)) + shuraEliteJade) * fluteJade * jadeMetaMult);
      run.silver += silverDrop;
      run.silverEarned += silverDrop;
      run.jadeEarned += jadeDrop;

      if (enemy.isShuraHunter) {
        const hunterDepth = Math.max(1, run.shuraDepth || 1);
        const bonusSilver = Math.round((55 + hunterDepth * 20) * fluteSilver);
        const bonusJade = Math.round((24 + hunterDepth * 10) * fluteJade * jadeMetaMult);
        run.silver += bonusSilver;
        run.silverEarned += bonusSilver;
        run.jadeEarned += bonusJade;
        const forgeDef = pick(INFINITE_FORGE_UPS);
        if (forgeDef) {
          this._applyForgeUpgrade(forgeDef.id, 1);
          this.game?.ui?.showToast?.(
            `斩杀修罗猎手！获「${forgeDef.name}」+1、纹银 +${bonusSilver}、玉魂 +${bonusJade}`,
            'gold'
          );
        } else {
          this.game?.ui?.showToast?.(
            `斩杀修罗猎手！获纹银 +${bonusSilver}、玉魂 +${bonusJade}`,
            'gold'
          );
        }
      }

      const save = this._getSave();
      if (!save.defeatedEnemies || typeof save.defeatedEnemies !== 'object') {
        save.defeatedEnemies = {};
      }
      const key = enemy.bossId || enemy.type || 'ronin';
      save.defeatedEnemies[key] = (save.defeatedEnemies[key] || 0) + 1;
      if (save.stats) {
        save.stats.totalKills = (save.stats.totalKills || 0) + 1;
      }
    }
  }

  recordParry() {
    const run = this.run;
    if (!run) return;
    run.parries += 1;
    run.stats.parries = run.parries;
    if (run.mode !== 'dojo') {
      const save = this._getSave();
      if (save.stats) {
        save.stats.totalParries = (save.stats.totalParries || 0) + 1;
      }
    }
  }

  finishRun(victory = false) {
    const run = this.run;
    if (!run) return;
    if (run.finished) return;
    run.finished = true;
    run.victory = Boolean(victory);

    this._syncRunFromPlayer();
    this._syncPlayerFromRun();

    const save = this._getSave();
    if (run.mode !== 'dojo') {
      this._commitJadeSouls();
      if (save.stats) {
        save.stats.runs = (save.stats.runs || 0) + 1;
        if (victory && run.shuraDepth === 0) {
          save.stats.clears = (save.stats.clears || 0) + 1;
        }
        save.stats.bestWave = Math.max(save.stats.bestWave || 0, run.bestWave, run.roomsCleared);
        save.stats.bestCombo = Math.max(save.stats.bestCombo || 0, run.maxCombo);
        save.stats.bestShuraDepth = Math.max(save.stats.bestShuraDepth || 0, run.shuraDepth);
        save.stats.bestShuraFloor = Math.max(save.stats.bestShuraFloor || 0, run.shuraRoomsCleared || 0);
      }
      this._persistSave();
    }

    this.game?.setPhase?.('summary');
    this.game?.audio?.setBgmMode?.(victory ? 'calm' : 'menu');
    this.game?.ui?.showScreen?.('summary', {
      run,
      victory: Boolean(victory),
      actIndex: run.actIndex,
      shuraDepth: run.shuraDepth,
      jadeEarned: Math.round(run.jadeEarned),
      maxCombo: run.maxCombo,
      stats: { ...run.stats }
    });
  }
}
