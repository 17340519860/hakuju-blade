/**
 * HAKUJU: Blade of Drifting Petals
 * Permanent meta-progression (Sword Heart Stele), unlock management,
 * and Node-safe localStorage persistence.
 */

const SAVE_KEY = 'hakuju_blade_save_v1';
const DEFAULT_UNLOCKED_WEAPONS = ['yukibashiri', 'hotarumaru', 'murasame'];
const WEAPON_UNLOCK_COSTS = {
  mumei: 120
};

export const META_UPGRADES = [
  {
    id: 'vitality',
    name: '气血本源',
    iconGlyph: '命',
    maxLevel: 5,
    costs: [20, 35, 55, 80, 110],
    summary: '每级提升最大气血 +15',
    effectText: (lv) => `最大气血 +${lv * 15}`
  },
  {
    id: 'edge',
    name: '淬刃锻锋',
    iconGlyph: '锋',
    maxLevel: 5,
    costs: [25, 45, 70, 100, 135],
    summary: '每级提升全部斩击伤害 +8%',
    effectText: (lv) => `伤害 +${lv * 8}%`
  },
  {
    id: 'iai_flow',
    name: '明镜止水',
    iconGlyph: '镜',
    maxLevel: 4,
    costs: [30, 55, 85, 120],
    summary: '每级提升居合回充速度 +12%',
    effectText: (lv) => `居合回充 +${lv * 12}%`
  },
  {
    id: 'silver_pouch',
    name: '行囊纹银',
    iconGlyph: '银',
    maxLevel: 4,
    costs: [20, 40, 65, 95],
    summary: '每级开局额外携带 +35 纹银',
    effectText: (lv) => `初始纹银 +${lv * 35}`
  },
  {
    id: 'parry_grace',
    name: '心眼修为',
    iconGlyph: '心',
    maxLevel: 3,
    costs: [35, 70, 115],
    summary: '每级放宽招架窗口 +8%，并提升架势伤害 +12%',
    effectText: (lv) => `招架窗 +${lv * 8}% / 架势伤 +${lv * 12}%`
  },
  {
    id: 'paper_doll',
    name: '替身纸人',
    iconGlyph: '替',
    maxLevel: 1,
    costs: [100],
    summary: '每局获得 1 次免死复活，回复 45% 气血并震开周围敌人',
    effectText: (lv) => (lv >= 1 ? '已启封（每局 1 次）' : '未启封')
  }
];

function getUpgradeDef(upgradeId) {
  return META_UPGRADES.find((u) => u.id === upgradeId) || null;
}

function getSafeStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch (_err) {
    return null;
  }
  return null;
}

function toSafeInt(value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function toSafeFloat(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function createDefaultSave() {
  return {
    jadeSouls: 0,
    upgrades: {
      vitality: 0,
      edge: 0,
      iai_flow: 0,
      silver_pouch: 0,
      parry_grace: 0,
      paper_doll: 0
    },
    unlockedWeapons: DEFAULT_UNLOCKED_WEAPONS.slice(),
    discoveredPerks: [],
    discoveredRelics: [],
    defeatedEnemies: {},
    stats: {
      runs: 0,
      clears: 0,
      bestWave: 0,
      bestCombo: 0,
      totalKills: 0,
      totalParries: 0,
      bestShuraDepth: 0,
      bestShuraFloor: 0
    },
    settings: {
      muted: false,
      masterVol: 0.75,
      bgmVol: 0.45,
      screenShake: 1.0,
      showHints: true,
      touchControlsMode: 'auto',
      joystickMode: 'dynamic',
      keybindPreset: 'modern'
    }
  };
}

function sanitizeSave(raw) {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;

  base.jadeSouls = toSafeInt(raw.jadeSouls, 0, 0);

  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (let i = 0; i < META_UPGRADES.length; i++) {
      const def = META_UPGRADES[i];
      base.upgrades[def.id] = toSafeInt(raw.upgrades[def.id], 0, 0, def.maxLevel);
    }
  }

  const weaponSet = new Set(DEFAULT_UNLOCKED_WEAPONS);
  if (Array.isArray(raw.unlockedWeapons)) {
    for (let i = 0; i < raw.unlockedWeapons.length; i++) {
      const w = raw.unlockedWeapons[i];
      if (typeof w === 'string' && w.trim()) {
        weaponSet.add(w.trim());
      }
    }
  }
  base.unlockedWeapons = Array.from(weaponSet);

  if (Array.isArray(raw.discoveredPerks)) {
    base.discoveredPerks = Array.from(
      new Set(raw.discoveredPerks.filter((x) => typeof x === 'string' && x.trim()))
    );
  }
  if (Array.isArray(raw.discoveredRelics)) {
    base.discoveredRelics = Array.from(
      new Set(raw.discoveredRelics.filter((x) => typeof x === 'string' && x.trim()))
    );
  }

  if (raw.defeatedEnemies && typeof raw.defeatedEnemies === 'object') {
    const cleanEnemies = {};
    const keys = Object.keys(raw.defeatedEnemies);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (typeof k === 'string' && k.trim()) {
        cleanEnemies[k] = toSafeInt(raw.defeatedEnemies[k], 0, 0);
      }
    }
    base.defeatedEnemies = cleanEnemies;
  }

  if (raw.stats && typeof raw.stats === 'object') {
    base.stats.runs = toSafeInt(raw.stats.runs, 0, 0);
    base.stats.clears = toSafeInt(raw.stats.clears, 0, 0);
    base.stats.bestWave = toSafeInt(raw.stats.bestWave, 0, 0);
    base.stats.bestCombo = toSafeInt(raw.stats.bestCombo, 0, 0);
    base.stats.totalKills = toSafeInt(raw.stats.totalKills, 0, 0);
    base.stats.totalParries = toSafeInt(raw.stats.totalParries, 0, 0);
    base.stats.bestShuraDepth = toSafeInt(raw.stats.bestShuraDepth, 0, 0);
    base.stats.bestShuraFloor = toSafeInt(raw.stats.bestShuraFloor, 0, 0);
  }

  if (raw.settings && typeof raw.settings === 'object') {
    base.settings.muted = !!raw.settings.muted;
    base.settings.masterVol = toSafeFloat(raw.settings.masterVol, 0.75, 0, 1);
    base.settings.bgmVol = toSafeFloat(raw.settings.bgmVol, 0.45, 0, 1);
    base.settings.screenShake = toSafeFloat(raw.settings.screenShake, 1.0, 0, 1);
    base.settings.showHints = raw.settings.showHints !== false;
    const tcm = raw.settings.touchControlsMode;
    base.settings.touchControlsMode = (tcm === 'on' || tcm === 'off' || tcm === 'auto') ? tcm : 'auto';
    const jm = raw.settings.joystickMode;
    base.settings.joystickMode = (jm === 'fixed' || jm === 'dynamic') ? jm : 'dynamic';
    const kp = raw.settings.keybindPreset;
    base.settings.keybindPreset = (kp === 'modern' || kp === 'classic') ? kp : 'modern';
  }

  return base;
}

export function loadSave() {
  const storage = getSafeStorage();
  if (!storage) {
    return createDefaultSave();
  }
  try {
    const rawText = storage.getItem(SAVE_KEY);
    if (!rawText) return createDefaultSave();
    const parsed = JSON.parse(rawText);
    return sanitizeSave(parsed);
  } catch (_err) {
    return createDefaultSave();
  }
}

export function saveData(data) {
  const clean = sanitizeSave(data);
  const storage = getSafeStorage();
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(clean));
    return true;
  } catch (_err) {
    return false;
  }
}

export function getUpgradeCost(upgradeId, currentLevel) {
  const def = getUpgradeDef(upgradeId);
  if (!def) return 0;
  const lv = toSafeInt(currentLevel, 0, 0, def.maxLevel);
  if (lv >= def.maxLevel) return 0;
  return def.costs[lv] ?? 0;
}

export function buyMetaUpgrade(save, upgradeId) {
  const clean = sanitizeSave(save);
  const def = getUpgradeDef(upgradeId);
  if (!def) {
    return { ok: false, save: clean, reason: 'invalid_upgrade' };
  }
  const currentLevel = clean.upgrades[def.id] || 0;
  if (currentLevel >= def.maxLevel) {
    return { ok: false, save: clean, reason: 'max_level' };
  }
  const cost = getUpgradeCost(def.id, currentLevel);
  if (clean.jadeSouls < cost) {
    return { ok: false, save: clean, reason: 'insufficient_souls' };
  }

  clean.jadeSouls -= cost;
  clean.upgrades[def.id] = currentLevel + 1;
  saveData(clean);
  return { ok: true, save: clean, reason: null };
}

export function refundMetaUpgrades(save) {
  const clean = sanitizeSave(save);
  let refunded = 0;
  for (let i = 0; i < META_UPGRADES.length; i++) {
    const def = META_UPGRADES[i];
    const lv = clean.upgrades[def.id] || 0;
    for (let step = 0; step < lv; step++) {
      refunded += def.costs[step] ?? 0;
    }
    clean.upgrades[def.id] = 0;
  }
  clean.jadeSouls += refunded;
  saveData(clean);
  return { save: clean, refunded };
}

export function unlockWeaponWithSouls(save, weaponId) {
  const clean = sanitizeSave(save);
  if (typeof weaponId !== 'string' || !weaponId.trim()) {
    return { ok: false, save: clean, reason: 'invalid_weapon' };
  }
  const id = weaponId.trim();
  if (clean.unlockedWeapons.includes(id)) {
    return { ok: false, save: clean, reason: 'already_unlocked' };
  }
  const cost = WEAPON_UNLOCK_COSTS[id];
  if (cost == null) {
    return { ok: false, save: clean, reason: 'unknown_weapon' };
  }
  if (clean.jadeSouls < cost) {
    return { ok: false, save: clean, reason: 'insufficient_souls' };
  }

  clean.jadeSouls -= cost;
  clean.unlockedWeapons.push(id);
  saveData(clean);
  return { ok: true, save: clean, reason: null };
}

export function getMetaBonuses(save) {
  const clean = sanitizeSave(save);
  const u = clean.upgrades;
  return {
    maxHpBonus: u.vitality * 15,
    dmgMult: Number((1 + u.edge * 0.08).toFixed(4)),
    iaiRechargeMult: Number((1 + u.iai_flow * 0.12).toFixed(4)),
    startSilver: u.silver_pouch * 35,
    parryWindowBonus: Number((u.parry_grace * 0.08).toFixed(4)),
    postureDmgMult: Number((1 + u.parry_grace * 0.12).toFixed(4)),
    revives: u.paper_doll >= 1 ? 1 : 0,
    bonusRerolls: 0
  };
}
