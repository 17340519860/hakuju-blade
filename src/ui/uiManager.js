import {
  ACT_THEMES,
  SCHOOL_META,
  RARITY_META,
  SPRITE_ASSETS
} from '../core/constants.js';
import {
  META_UPGRADES,
  getUpgradeCost,
  buyMetaUpgrade,
  refundMetaUpgrades,
  unlockWeaponWithSouls,
  saveData
} from '../core/storage.js';
import { WEAPONS, getWeaponById } from '../data/weapons.js';
import {
  PERKS,
  RELICS,
  getPerkById,
  getRelicById,
  getSchoolCounts,
  getActiveResonances
} from '../data/perks.js';
import { TEAHOUSE_OPTIONS } from '../data/events.js';
import { ACTS, SHURA_EDICTS, ELITE_AFFIX_META, getShuraEdictById, rollShuraEdictChoices } from '../data/stages.js';

const UI_SVG_ICONS = {
  pause: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="8" y1="6" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="18"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.2a9.5 9.5 0 0 1 0 13.6"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>',
  restart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>',
  fullscreen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
  fullscreenExit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg>'
};

const UI_NODE_META = {
  combat: { glyph: '剑', label: '交锋' },
  elite: { glyph: '鬼', label: '精锐' },
  teahouse: { glyph: '茶', label: '茶屋' },
  shop: { glyph: '锻', label: '锻肆' },
  shrine: { glyph: '狐', label: '狐祠' },
  boss: { glyph: '首', label: '幕主' }
};

const UI_MAP_COL_LABELS = ['启程', '初岔', '演武', '中庭', '恶战', '前夜', '天阙'];

const UI_SPRITE_SLOTS = [
  { key: 'playerBodyPng', label: '剑士本体', group: '主角', glyph: '侍' },
  { key: 'katanaPng', label: '佩刀刃身', group: '主角', glyph: '刃' },
  { key: 'enemies.ronin', label: '浪人', group: '敌兵', glyph: '浪' },
  { key: 'enemies.talisman', label: '符咒术师', group: '敌兵', glyph: '符' },
  { key: 'enemies.samurai', label: '重甲武士', group: '敌兵', glyph: '甲' },
  { key: 'enemies.ninja', label: '影忍', group: '敌兵', glyph: '影' },
  { key: 'enemies.parasol', label: '伞姬', group: '敌兵', glyph: '伞' },
  { key: 'enemies.monk', label: '破戒僧', group: '敌兵', glyph: '僧' },
  { key: 'enemies.lancer', label: '长枪足轻', group: '敌兵', glyph: '枪' },
  { key: 'enemies.bomber', label: '火筒手', group: '敌兵', glyph: '炮' },
  { key: 'bosses.fujiwara', label: '藤原幻刃', group: '幕主', glyph: '藤' },
  { key: 'bosses.suiyu', label: '翠羽伞舞', group: '幕主', glyph: '羽' },
  { key: 'bosses.kyogetsu', label: '镜月剑圣', group: '幕主', glyph: '镜' }
];

const UI_SCHOOL_ORDER = ['wind', 'iai', 'thunder', 'crimson', 'ink', 'heavy'];

function uiEscapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function uiClamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function uiComputeComboRank(combo, providedRank) {
  if (typeof providedRank === 'string' && providedRank.trim()) {
    const clean = providedRank.trim();
    if (clean.startsWith('SSS')) return { code: 'SSS', sub: '剑圣' };
    if (clean.startsWith('SS')) return { code: 'SS', sub: '绝影' };
    if (clean.startsWith('S')) return { code: 'S', sub: '无双' };
    if (clean.startsWith('A')) return { code: 'A', sub: '凛冽' };
    if (clean.startsWith('B')) return { code: 'B', sub: '疾风' };
    if (clean.startsWith('C')) return { code: 'C', sub: '利刃' };
    return { code: 'D', sub: '初鸣' };
  }
  if (combo >= 80) return { code: 'SSS', sub: '剑圣' };
  if (combo >= 55) return { code: 'SS', sub: '绝影' };
  if (combo >= 35) return { code: 'S', sub: '无双' };
  if (combo >= 20) return { code: 'A', sub: '凛冽' };
  if (combo >= 10) return { code: 'B', sub: '疾风' };
  if (combo >= 5) return { code: 'C', sub: '利刃' };
  return { code: 'D', sub: '初鸣' };
}

function uiFormatResonanceDesc(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    if (val.name && val.description) return `${val.name}：${val.description}`;
    return val.description || val.desc || val.name || '';
  }
  return String(val);
}

function uiFormatPerkLevelText(perk, lv) {
  if (!perk) return '';
  if (typeof perk.levelText === 'function') {
    try {
      return perk.levelText(lv);
    } catch (_err) {
      return perk.summary || '';
    }
  }
  return perk.summary || '';
}

function uiGetRunPerkLevel(run, perkId) {
  if (!run) return 0;
  const perks = run.perks;
  if (!perks) return 0;
  if (Array.isArray(perks)) {
    const found = perks.find((entry) => (typeof entry === 'string' ? entry === perkId : entry?.id === perkId));
    if (!found) return 0;
    return typeof found === 'string' ? 1 : (found.level ?? found.lv ?? 1);
  }
  if (perks instanceof Map) {
    return perks.get(perkId) || 0;
  }
  if (typeof perks === 'object') {
    const val = perks[perkId];
    if (typeof val === 'number') return val;
    if (val && typeof val === 'object') return val.level ?? val.lv ?? 1;
  }
  return 0;
}

function uiGetRunPerkList(run) {
  if (!run || !run.perks) return [];
  const list = [];
  if (Array.isArray(run.perks)) {
    for (const entry of run.perks) {
      if (typeof entry === 'string') {
        const perk = getPerkById(entry);
        if (perk) list.push({ perk, level: 1 });
      } else if (entry && (entry.id || entry.perk?.id)) {
        const id = entry.id || entry.perk.id;
        const perk = entry.perk || getPerkById(id);
        if (perk) list.push({ perk, level: entry.level ?? entry.lv ?? 1 });
      }
    }
  } else if (run.perks instanceof Map) {
    for (const [id, lv] of run.perks.entries()) {
      const perk = getPerkById(id);
      if (perk && lv > 0) list.push({ perk, level: lv });
    }
  } else if (typeof run.perks === 'object') {
    for (const [id, val] of Object.entries(run.perks)) {
      const lv = typeof val === 'number' ? val : (val?.level ?? val?.lv ?? 0);
      const perk = getPerkById(id);
      if (perk && lv > 0) list.push({ perk, level: lv });
    }
  }
  return list;
}

function uiGetRunRelicList(run) {
  if (!run || !run.relics) return [];
  const list = [];
  const src = run.relics instanceof Set ? Array.from(run.relics) : run.relics;
  if (Array.isArray(src)) {
    for (const entry of src) {
      if (typeof entry === 'string') {
        const relic = getRelicById(entry);
        if (relic) list.push(relic);
      } else if (entry && (entry.id || entry.relic?.id)) {
        const relic = entry.relic || getRelicById(entry.id);
        if (relic) list.push(relic);
      }
    }
  } else if (typeof src === 'object') {
    for (const [id, val] of Object.entries(src)) {
      if (val) {
        const relic = getRelicById(id);
        if (relic) list.push(relic);
      }
    }
  }
  return list;
}

function uiSafeSchoolCounts(run) {
  if (!run) return {};
  try {
    return getSchoolCounts(run) || {};
  } catch (_err) {
    const counts = {};
    for (const { perk } of uiGetRunPerkList(run)) {
      counts[perk.school] = (counts[perk.school] || 0) + 1;
    }
    return counts;
  }
}

function uiSafeResonances(run) {
  if (!run) return [];
  try {
    return getActiveResonances(run) || [];
  } catch (_err) {
    return [];
  }
}

function uiGetSpriteSlotValue(slotKey) {
  if (slotKey.includes('.')) {
    const [group, name] = slotKey.split('.');
    return SPRITE_ASSETS?.[group]?.[name] ?? null;
  }
  return SPRITE_ASSETS?.[slotKey] ?? null;
}

function uiSetSpriteSlotValue(slotKey, value) {
  if (slotKey.includes('.')) {
    const [group, name] = slotKey.split('.');
    if (SPRITE_ASSETS?.[group]) {
      SPRITE_ASSETS[group][name] = value;
    }
    return;
  }
  if (SPRITE_ASSETS && slotKey in SPRITE_ASSETS) {
    SPRITE_ASSETS[slotKey] = value;
  }
}

function uiNormalizeMapNodes(mapData) {
  if (!mapData) return [];
  if (Array.isArray(mapData)) {
    if (mapData.length > 0 && Array.isArray(mapData[0])) {
      return mapData.flat();
    }
    return mapData;
  }
  if (Array.isArray(mapData.nodes)) return mapData.nodes;
  return [];
}

function uiFormatDuration(sec) {
  const total = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function uiGetKeybindPreset(save) {
  return save?.settings?.keybindPreset === 'classic' ? 'classic' : 'modern';
}

function uiGetEdictTone(edictId) {
  if (edictId === 'edict_blood_tether' || edictId === 'edict_blade_duel') return 'gold';
  if (edictId === 'edict_mirror_court' || edictId === 'edict_thunder_altar') return 'indigo';
  if (edictId === 'edict_mirror_duel') return 'jade';
  if (edictId === 'edict_overlord_hunt') return 'crimson';
  return 'vermilion';
}

function uiGetEdictChipClass(edictId) {
  const tone = uiGetEdictTone(edictId);
  if (tone === 'gold') return 'is-gold';
  if (tone === 'indigo') return 'is-indigo';
  if (tone === 'jade') return 'is-jade';
  if (tone === 'crimson') return 'is-crimson';
  return '';
}

function uiGetEdictCardToneClasses(edictId) {
  const tone = uiGetEdictTone(edictId);
  if (tone === 'gold') return { card: 'tone-gold', seal: 'is-gold' };
  if (tone === 'indigo') return { card: 'tone-indigo', seal: 'is-indigo' };
  if (tone === 'jade') return { card: 'tone-jade', seal: 'is-jade' };
  if (tone === 'crimson') return { card: 'tone-crimson', seal: 'is-crimson' };
  return { card: '', seal: '' };
}

function uiGetAdaptivePressure(state, run) {
  const raw = Number(
    state?.adaptivePressure
    ?? run?.adaptivePressure
    ?? state?.shuraPressure
    ?? run?.shuraPressure
    ?? state?.pressureMult
    ?? run?.pressureMult
    ?? state?.encounterMeta?.adaptivePressure
    ?? run?.encounterMeta?.adaptivePressure
    ?? state?.encounterMeta?.pressureMult
    ?? run?.encounterMeta?.pressureMult
    ?? state?.encounterMeta?.pressure
    ?? run?.encounterMeta?.pressure
    ?? 0
  );
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function uiGetForgeStackList(run) {
  if (!run) return [];
  const items = [];
  const metaMap = new Map();
  if (Array.isArray(run.shopInventory?.forgeItems)) {
    for (const fi of run.shopInventory.forgeItems) {
      if (fi && fi.id) metaMap.set(fi.id, fi);
    }
  }
  const src = run.forgeStacks || run.forgePurchases || null;
  if (!src) return items;
  if (src instanceof Map) {
    for (const [id, count] of src.entries()) {
      const n = Number(count) || 0;
      if (n <= 0) continue;
      const meta = metaMap.get(id) || {};
      items.push({ id, name: meta.name || id, glyph: meta.iconGlyph || meta.glyph || '淬', count: n });
    }
  } else if (Array.isArray(src)) {
    for (const entry of src) {
      if (!entry) continue;
      const id = entry.id || entry.key || 'forge';
      const n = Number(entry.stacks ?? entry.count ?? 0) || 0;
      if (n <= 0) continue;
      const meta = metaMap.get(id) || {};
      items.push({ id, name: entry.name || meta.name || id, glyph: entry.iconGlyph || entry.glyph || meta.iconGlyph || meta.glyph || '淬', count: n });
    }
  } else if (typeof src === 'object') {
    for (const [id, val] of Object.entries(src)) {
      const n = typeof val === 'number' ? val : Number(val?.stacks ?? val?.count ?? 0);
      if (!(n > 0)) continue;
      const meta = metaMap.get(id) || (typeof val === 'object' ? val : {});
      items.push({ id, name: meta.name || id, glyph: meta.iconGlyph || meta.glyph || '淬', count: n });
    }
  }
  return items;
}

function uiRenderPerkChipHtml(perk, level, key) {
  const school = SCHOOL_META[perk.school] || {};
  const isAsc = level > 3;
  const lvLabel = isAsc ? `Lv.${level}` : String(level);
  const styleAttr = isAsc ? '' : ` style="border-color:${uiEscapeHtml(school.color || '#336699')}"`;
  return `<span class="hk-mini-chip${isAsc ? ' is-ascended-chip' : ''}" data-tip-key="${key}"${styleAttr}>${uiEscapeHtml(perk.iconGlyph || school.badge || '印')}<span class="hk-chip-lv">${lvLabel}</span></span>`;
}

function uiFormatSchoolResonanceTooltip(school) {
  if (!school) return '集齐同派 2 / 3 / 4 件依次解锁共鸣、极意与终极四相';
  const r2 = uiFormatResonanceDesc(school.resonance2);
  const r3 = uiFormatResonanceDesc(school.resonance3);
  const r4 = uiFormatResonanceDesc(school.resonance4);
  const lines = [];
  if (r2) lines.push(`2件共鸣：${r2}`);
  if (r3) lines.push(`3件极意：${r3}`);
  if (r4) lines.push(`4件终极四相：${r4}`);
  return lines.join('\n') || '集齐同派 2 / 3 / 4 件依次解锁共鸣、极意与终极四相';
}

function uiResolveEdictList(rawEdicts) {
  if (!Array.isArray(rawEdicts)) return [];
  const list = [];
  for (const entry of rawEdicts) {
    const def = typeof entry === 'string' ? getShuraEdictById(entry) : (getShuraEdictById(entry?.id) || entry);
    if (def && def.id) list.push(def);
  }
  return list;
}

function uiRenderTitleHintHtml(preset) {
  if (preset === 'classic') {
    return '<span class="hk-kbd">WASD</span> 移动 <span class="hk-kbd">左键/J</span> 斩击 <span class="hk-kbd">右键/Space/K</span> 居合 <span class="hk-kbd">Shift/L</span> 疾步';
  }
  return '<span class="hk-kbd">WASD</span> 移动 <span class="hk-kbd">左键/J</span> 斩击 <span class="hk-kbd">右键/K/E</span> 居合 <span class="hk-kbd">Space/Shift/L</span> 疾步';
}

function uiRenderHudHintHtml(preset) {
  if (preset === 'classic') {
    return '<span class="hk-kbd">左键</span> 斩击 <span class="hk-kbd">右键/Space</span> 居合 <span class="hk-kbd">Shift</span> 疾步';
  }
  return '<span class="hk-kbd">左键</span> 斩击 <span class="hk-kbd">右键/K/E</span> 居合 <span class="hk-kbd">Space/Shift</span> 疾步';
}

function uiRenderPauseLegendHtml(preset) {
  if (preset === 'classic') {
    return (
      '<div><strong class="hk-serif" style="color:var(--ink-deep);">操刀键位（经典原版）</strong></div>' +
      '<div><span class="hk-kbd">WASD</span> / 方向键：移动</div>' +
      '<div><span class="hk-kbd">左键</span> / <span class="hk-kbd">J</span>：连段挥斩 · 长按蓄力重斩 · 弹反红圈</div>' +
      '<div><span class="hk-kbd">右键</span> / <span class="hk-kbd">Space</span> / <span class="hk-kbd">K</span>：无敌居合穿刺 · 收刀迟爆</div>' +
      '<div><span class="hk-kbd">Shift</span> / <span class="hk-kbd">L</span>：疾步闪避（擦弹触发子弹时间）</div>' +
      '<div class="hk-title-touch-note" style="margin-top:4px;color:var(--indigo);font-weight:600;">触屏操作：左手滑动摇杆移步 · 右下轻点斩击 / 居合 / 疾步</div>'
    );
  }
  return (
    '<div><strong class="hk-serif" style="color:var(--ink-deep);">操刀键位（现代标准）</strong></div>' +
    '<div><span class="hk-kbd">WASD</span> / 方向键：移动</div>' +
    '<div><span class="hk-kbd">左键</span> / <span class="hk-kbd">J</span>：连段挥斩 · 长按蓄力重斩 · 弹反红圈</div>' +
    '<div><span class="hk-kbd">右键</span> / <span class="hk-kbd">K</span> / <span class="hk-kbd">E</span>：无敌居合穿刺 · 收刀迟爆</div>' +
    '<div><span class="hk-kbd">Space</span> / <span class="hk-kbd">Shift</span> / <span class="hk-kbd">L</span>：疾步闪避（擦弹触发子弹时间）</div>' +
    '<div class="hk-title-touch-note" style="margin-top:4px;color:var(--indigo);font-weight:600;">触屏操作：左手滑动摇杆移步 · 右下轻点斩击 / 居合 / 疾步</div>'
  );
}

export class UIManager {
  constructor(rootEl, game) {
    this.rootEl = rootEl;
    this.game = game;

    this.currentScreen = null;
    this.currentPayload = null;
    this.selectedWeaponId = 'yukibashiri';
    this.weaponSelectMode = 'adventure';
    this.selectedHonePerkId = null;
    this.codexTab = 'enemies';
    this.codexSchoolFilter = 'all';
    this.pauseOrigin = 'hud';
    this.shrineResultText = null;
    this.spritePreviews = {};
    this.tooltipData = new Map();

    this._hudRefs = null;
    this._hudCache = {};
    this._lastRankCode = '';
    this._rotateHintDismissed = false;
    this._dojoDrawerOpen = false;

    this._initLayers();
    this._bindGlobalEvents();
  }

  _initLayers() {
    this.rootEl.innerHTML = '';

    this.screenLayer = document.createElement('div');
    this.screenLayer.id = 'ui-screen-layer';

    this.overlayLayer = document.createElement('div');
    this.overlayLayer.id = 'ui-overlay-layer';

    this.toastStack = document.createElement('div');
    this.toastStack.className = 'hk-toast-stack';

    this.tooltipEl = document.createElement('div');
    this.tooltipEl.id = 'ui-tooltip';
    this.tooltipEl.className = 'hk-tooltip';

    this.overlayLayer.appendChild(this.toastStack);
    this.overlayLayer.appendChild(this.tooltipEl);

    this.rootEl.appendChild(this.screenLayer);
    this.rootEl.appendChild(this.overlayLayer);
  }

  _bindGlobalEvents() {
    this._onKeyDown = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (this.currentScreen === 'perk_draft') {
        const key = e.key.toLowerCase();
        if (key === '1' || key === '2' || key === '3') {
          const idx = Number(key) - 1;
          const choices = this._getDraftChoices(this.currentPayload);
          if (choices[idx]) {
            e.preventDefault();
            this._handlePickPerk(choices[idx].perk.id);
          }
        } else if (key === 'r') {
          const btn = this.screenLayer.querySelector('[data-action="reroll-perks"]');
          if (btn && !btn.disabled) {
            e.preventDefault();
            this._handleRerollPerks();
          }
        }
      } else if (this.currentScreen === 'shura_edict') {
        const key = e.key.toLowerCase();
        if (key === '1' || key === '2' || key === '3') {
          const idx = Number(key) - 1;
          const choices = this._getShuraEdictChoices(this.currentPayload);
          if (choices[idx]) {
            e.preventDefault();
            this._handleSelectShuraEdict(choices[idx].id);
          }
        }
      } else if (e.key === 'Escape') {
        if (this.currentScreen === 'codex' || this.currentScreen === 'stele') {
          e.preventDefault();
          this._playUiClick();
          this.showScreen('title');
        } else if (this.currentScreen === 'weapon_select') {
          e.preventDefault();
          this._playUiClick();
          this.showScreen('title');
        } else if (this.currentScreen === 'pause' && this.pauseOrigin === 'title') {
          e.preventDefault();
          this._playUiClick();
          this.showScreen('title');
        }
      }
    };

    this._onPointerOver = (e) => {
      const chip = e.target.closest?.('[data-tip-key]');
      if (!chip) return;
      const tip = this.tooltipData.get(chip.dataset.tipKey);
      if (!tip) return;
      this._showTooltip(tip, e.clientX, e.clientY);
    };

    this._onPointerMove = (e) => {
      if (!this.tooltipEl.classList.contains('is-visible')) return;
      this._positionTooltip(e.clientX, e.clientY);
    };

    this._onPointerOut = (e) => {
      const chip = e.target.closest?.('[data-tip-key]');
      if (!chip) return;
      const rel = e.relatedTarget?.closest?.('[data-tip-key]');
      if (rel === chip) return;
      this._hideTooltip();
    };

    this._onPointerDown = (e) => {
      if (!e.target?.closest?.('[data-tip-key]')) {
        this._hideTooltip();
      }
    };

    this._onFullscreenChange = () => {
      this._syncFullscreenButton();
    };

    this._onViewportChange = () => {
      this._syncRotateHintVisibility();
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('resize', this._onViewportChange);
    window.addEventListener('orientationchange', this._onViewportChange);
    window.visualViewport?.addEventListener?.('resize', this._onViewportChange);
    document.addEventListener('fullscreenchange', this._onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', this._onFullscreenChange);
    this.rootEl.addEventListener('pointerover', this._onPointerOver);
    this.rootEl.addEventListener('pointermove', this._onPointerMove);
    this.rootEl.addEventListener('pointerout', this._onPointerOut);
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('resize', this._onViewportChange);
    window.removeEventListener('orientationchange', this._onViewportChange);
    window.visualViewport?.removeEventListener?.('resize', this._onViewportChange);
    document.removeEventListener('fullscreenchange', this._onFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', this._onFullscreenChange);
    this.rootEl.removeEventListener('pointerover', this._onPointerOver);
    this.rootEl.removeEventListener('pointermove', this._onPointerMove);
    this.rootEl.removeEventListener('pointerout', this._onPointerOut);
    for (const url of Object.values(this.spritePreviews)) {
      if (url && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    }
    this.spritePreviews = {};
  }

  _isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  _syncFullscreenButton() {
    const btn = this._hudRefs?.btnFullscreen;
    if (!btn) return;
    const active = this._isFullscreen();
    btn.innerHTML = active ? UI_SVG_ICONS.fullscreenExit : UI_SVG_ICONS.fullscreen;
    btn.title = active ? '退出全屏' : '全屏游玩';
    btn.setAttribute('aria-label', active ? '退出全屏' : '全屏游玩');
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  _toggleFullscreen() {
    const iosTip = 'iOS Safari 请点击分享 → 添加到主屏幕以全屏游玩';
    const root = document.documentElement;
    try {
      if (this._isFullscreen()) {
        const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
        if (!exitFn) {
          this.showToast(iosTip, 'info');
          return;
        }
        const res = exitFn.call(document);
        if (res && typeof res.catch === 'function') {
          res.catch(() => this.showToast('未能退出全屏', 'info'));
        }
        return;
      }

      const reqFn = root.requestFullscreen || root.webkitRequestFullscreen;
      if (!reqFn) {
        this.showToast(iosTip, 'info');
        return;
      }
      const res = reqFn.call(root);
      if (res && typeof res.catch === 'function') {
        res.catch(() => this.showToast(iosTip, 'info'));
      }
    } catch (_err) {
      this.showToast(iosTip, 'info');
    }
  }

  _getSave() {
    return this.game?.save || {
      jadeSouls: 0,
      upgrades: { vitality: 0, edge: 0, iai_flow: 0, silver_pouch: 0, parry_grace: 0, paper_doll: 0 },
      unlockedWeapons: ['yukibashiri', 'hotarumaru', 'murasame'],
      discoveredPerks: [],
      discoveredRelics: [],
      defeatedEnemies: {},
      stats: { runs: 0, clears: 0, bestWave: 0, bestCombo: 0, totalKills: 0, totalParries: 0, bestShuraDepth: 0, bestShuraFloor: 0 },
      settings: { muted: false, masterVol: 0.75, bgmVol: 0.45, screenShake: 1.0, showHints: true, touchControlsMode: 'auto', joystickMode: 'dynamic', keybindPreset: 'modern' }
    };
  }

  _getRun() {
    return this.currentPayload?.run || this.game?.run || this.game?.runManager?.run || this.game?.state?.run || null;
  }

  _playUiClick() {
    this.game?.audio?.init?.();
    this.game?.audio?.playUiClick?.();
  }

  _playCardSelect() {
    this.game?.audio?.init?.();
    this.game?.audio?.playCardSelect?.();
  }

  _showTooltip(tip, x, y) {
    this.tooltipEl.innerHTML =
      `<div class="hk-tooltip-title">${uiEscapeHtml(tip.title)}</div>` +
      (tip.meta ? `<div class="hk-tooltip-meta">${uiEscapeHtml(tip.meta)}</div>` : '') +
      `<div class="hk-tooltip-desc">${uiEscapeHtml(tip.desc)}</div>`;
    this.tooltipEl.classList.add('is-visible');
    this._positionTooltip(x, y);
  }

  _positionTooltip(x, y) {
    const pad = 14;
    const rect = this.tooltipEl.getBoundingClientRect();
    let left = x + pad;
    let top = y - rect.height - pad;
    if (left + rect.width > window.innerWidth - 10) {
      left = x - rect.width - pad;
    }
    if (top < 10) {
      top = y + pad + 6;
    }
    left = uiClamp(left, 10, Math.max(10, window.innerWidth - rect.width - 10));
    top = uiClamp(top, 10, Math.max(10, window.innerHeight - rect.height - 10));
    this.tooltipEl.style.left = `${left}px`;
    this.tooltipEl.style.top = `${top}px`;
  }

  _hideTooltip() {
    this.tooltipEl.classList.remove('is-visible');
  }

  showToast(text, tone = 'info') {
    const toast = document.createElement('div');
    toast.className = `hk-toast tone-${uiEscapeHtml(tone)}`;
    toast.innerHTML = `<span class="hk-toast-dot"></span><span>${uiEscapeHtml(text)}</span>`;
    this.toastStack.appendChild(toast);

    while (this.toastStack.children.length > 4) {
      this.toastStack.firstChild?.remove();
    }

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 260);
    }, 2900);
  }

  showBossBanner(name, title = '幕主降临') {
    const existing = this.overlayLayer.querySelector('.hk-boss-banner');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.className = 'hk-boss-banner';
    banner.innerHTML =
      `<div class="hk-boss-banner-title">${uiEscapeHtml(title)}</div>` +
      `<div class="hk-boss-banner-name">${uiEscapeHtml(name)}</div>` +
      `<div class="hk-boss-banner-rule"></div>`;
    this.overlayLayer.appendChild(banner);

    window.setTimeout(() => banner.remove(), 3300);
  }

  showScreen(screenName, payload = {}) {
    this._hideTooltip();
    this.currentScreen = screenName;
    this.currentPayload = payload || {};
    this._hudRefs = null;
    this._hudCache = {};

    if (screenName !== 'shrine') {
      this.shrineResultText = null;
    } else if (payload?.resultText) {
      this.shrineResultText = payload.resultText;
    }

    switch (screenName) {
      case 'title':
        this._renderTitle();
        break;
      case 'weapon_select':
        if (payload?.mode) this.weaponSelectMode = payload.mode;
        this._renderWeaponSelect();
        break;
      case 'map':
        this._renderMap();
        break;
      case 'hud':
        this._renderHudShell();
        if (payload?.state || this.game?.run || this.game?.state) {
          this.syncHud(payload?.state || this.game?.state || this.game?.run);
        }
        break;
      case 'perk_draft':
        this._renderPerkDraft();
        break;
      case 'shura_edict':
        this._renderShuraEdict();
        break;
      case 'teahouse':
        this._renderTeahouse();
        break;
      case 'shop':
        this._renderShop();
        break;
      case 'shrine':
        this._renderShrine();
        break;
      case 'stele':
        this._renderStele();
        break;
      case 'codex':
        if (payload?.tab) this.codexTab = payload.tab;
        this._renderCodex();
        break;
      case 'pause':
        if (payload?.from) this.pauseOrigin = payload.from;
        else if (!this.pauseOrigin) this.pauseOrigin = 'hud';
        this._renderPause();
        break;
      case 'act_clear':
        this._renderActClear();
        break;
      case 'summary':
        this._renderSummary();
        break;
      default:
        this.screenLayer.innerHTML = '';
        break;
    }
  }

  /* =========================================================
   * 1. TITLE SCREEN
   * ========================================================= */
  _renderTitle() {
    const save = this._getSave();
    const stats = save.stats || {};
    const unlockedCount = (save.unlockedWeapons || []).length;
    const bestShura = Math.max(0, Number(stats.bestShuraDepth) || 0);

    this.screenLayer.innerHTML = `
      <div class="hk-title-overlay">
        <div class="hk-title-card hk-sheen">
          <div class="hk-title-brand">
            <div class="hk-title-eyebrow">
              <span class="hk-title-line"></span>
              <span>HAKUJU · BLADE OF DRIFTING PETALS</span>
            </div>
            <div class="hk-title-heading-row">
              <div>
                <h1 class="hk-title-main">白昼残樱</h1>
                <div class="hk-title-sub">断 风 录</div>
              </div>
              <div class="hk-seal is-lg">断</div>
            </div>
            <p class="hk-title-desc">
              晨雾樱庭，翠岚竹苑，云海白玉天坛。<br />
              踏步瞬斩，居合蓄势，弹反破势，一刀断风。
            </p>
          </div>
          <div class="hk-title-actions">
            <div class="hk-title-primary-row">
              <button class="hk-btn hk-btn-primary hk-btn-lg" data-action="title-play">踏入征途</button>
              <button class="hk-btn hk-btn-gold hk-btn-lg" data-action="title-shura">无尽修罗${bestShura > 0 ? ` · S${bestShura}` : ''}</button>
            </div>
            <div class="hk-title-subgrid">
              <button class="hk-btn" data-action="title-dojo">演武道场</button>
              <button class="hk-btn" data-action="title-stele">剑心碑</button>
              <button class="hk-btn" data-action="title-codex">百物图鉴</button>
              <button class="hk-btn" data-action="title-settings">设置与贴图</button>
            </div>
          </div>
        </div>

        <div class="hk-title-footer-bar">
          <div class="hk-title-stats hk-glass-soft">
            <span class="hk-currency-dot is-jade"></span>
            <span>玉魂 ${save.jadeSouls || 0}</span>
            <span class="hk-soft">|</span>
            <span>通关 ${stats.clears || 0}</span>
            ${bestShura > 0 ? `<span class="hk-soft">|</span><span>修罗 S${bestShura}</span>` : ''}
            <span class="hk-soft">|</span>
            <span>最高连斩 ${stats.bestCombo || 0}</span>
            <span class="hk-soft">|</span>
            <span>佩刀 ${unlockedCount}/${WEAPONS.length}</span>
          </div>
          <div class="hk-title-hint-pill hk-title-hints hk-glass-soft">
            ${uiRenderTitleHintHtml(uiGetKeybindPreset(save))}
          </div>
          <div class="hk-title-hint-pill hk-title-touch-hint hk-glass-soft">
            左手滑动移步 · 右下轻点斩击 / 居合 / 疾步
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelector('[data-action="title-play"]').addEventListener('click', () => {
      this._playUiClick();
      this.weaponSelectMode = 'adventure';
      if (this.game?.openWeaponSelect) this.game.openWeaponSelect('adventure');
      else this.showScreen('weapon_select', { mode: 'adventure' });
    });
    this.screenLayer.querySelector('[data-action="title-shura"]').addEventListener('click', () => {
      this._playUiClick();
      this.weaponSelectMode = 'shura';
      if (this.game?.openWeaponSelect) this.game.openWeaponSelect('shura');
      else this.showScreen('weapon_select', { mode: 'shura' });
    });
    this.screenLayer.querySelector('[data-action="title-dojo"]').addEventListener('click', () => {
      this._playUiClick();
      this.weaponSelectMode = 'dojo';
      if (this.game?.openWeaponSelect) this.game.openWeaponSelect('dojo');
      else this.showScreen('weapon_select', { mode: 'dojo' });
    });
    this.screenLayer.querySelector('[data-action="title-stele"]').addEventListener('click', () => {
      this._playUiClick();
      if (this.game?.openStele) this.game.openStele();
      else this.showScreen('stele');
    });
    this.screenLayer.querySelector('[data-action="title-codex"]').addEventListener('click', () => {
      this._playUiClick();
      if (this.game?.openCodex) this.game.openCodex();
      else this.showScreen('codex', { tab: 'enemies' });
    });
    this.screenLayer.querySelector('[data-action="title-settings"]').addEventListener('click', () => {
      this._playUiClick();
      this.pauseOrigin = 'title';
      this.showScreen('pause', { from: 'title' });
    });
  }

  /* =========================================================
   * 2. WEAPON SELECTION
   * ========================================================= */
  _renderWeaponSelect() {
    const save = this._getSave();
    const unlocked = new Set(save.unlockedWeapons || ['yukibashiri', 'hotarumaru', 'murasame']);
    if (!unlocked.has(this.selectedWeaponId)) {
      this.selectedWeaponId = WEAPONS[0]?.id || 'yukibashiri';
    }
    const isDojo = this.weaponSelectMode === 'dojo';
    const isShura = this.weaponSelectMode === 'shura';
    const sealText = isDojo ? '武' : (isShura ? '罗' : '刃');
    const sealCls = isDojo ? 'is-indigo' : (isShura ? 'is-gold' : '');
    const modalTitle = isDojo ? '演武道场 · 择刃' : (isShura ? '无尽修罗 · 择刃' : '择刃启程');
    const modalSubtitle = isDojo
      ? '自由测试木人桩、弹反武士、符咒术师与各派心法'
      : (isShura
          ? '直入修罗 S1，开局颁下修罗律令，挑战双词缀精锐、互动灵柱与幕主三阶觉醒'
          : '每把名刀拥有独立斩击手感、居合机制与剑气配色');
    const nextToggleLabel = isDojo ? '切换为冒险模式' : (isShura ? '切换为冒险模式' : '切换为无尽修罗');
    const confirmLabel = isDojo ? '步入道场' : (isShura ? '直入修罗 S1' : '拔刃启程');

    const cardsHtml = WEAPONS.map((w) => {
      const isUnlocked = unlocked.has(w.id);
      const isSelected = w.id === this.selectedWeaponId && isUnlocked;
      const st = w.stats || {};
      const pal = w.palette || {};
      const speedScore = Math.round(uiClamp((0.52 - (st.attackCooldown || 0.28)) / 0.34, 0.15, 1) * 100);
      const dmgScore = Math.round(uiClamp((st.baseDamage || 24) / 56, 0.15, 1) * 100);
      const rangeScore = Math.round(uiClamp((st.slashRadius || 120) / 175, 0.15, 1) * 100);
      const iaiScore = Math.round(uiClamp(((st.iaiDamageMult || 1.4) * (1 + 0.18 * ((st.iaiMaxCharges || 1) - 1))) / 2.6, 0.15, 1) * 100);
      const postureScore = Math.round(uiClamp((st.postureDmgMult || 1) / 1.9, 0.15, 1) * 100);

      const specialTag = st.chargeIai
        ? '剑意蓄势'
        : st.iaiMultiDash >= 2
          ? '二段居合'
          : (st.comboCount >= 4 ? '四段连斩' : (st.critChance >= 0.18 ? '会心流' : '均衡斩势'));

      const unlockCost = w.unlockCost ?? 120;
      const canBuy = !isUnlocked && (save.jadeSouls || 0) >= unlockCost;

      return `
        <div class="hk-weapon-card hk-sheen ${isSelected ? 'is-selected' : ''} ${!isUnlocked ? 'is-locked' : ''}"
             data-weapon-card="${uiEscapeHtml(w.id)}">
          <div class="hk-weapon-swatch" title="刀身与剑气配色">
            <span style="background:${uiEscapeHtml(pal.haoriColor || '#eef2f6')}"></span>
            <span style="background:${uiEscapeHtml(pal.bladeColor || '#d7e2ec')}"></span>
            <span style="background:${uiEscapeHtml(pal.slashFillLight || '#dceaf5')}"></span>
            <span style="background:${uiEscapeHtml(pal.slashEdgeLight || '#336699')}"></span>
            <span style="background:${uiEscapeHtml(pal.iaiColor || '#d64545')}"></span>
          </div>
          <div class="hk-row" style="justify-content:space-between;">
            <div>
              <div class="hk-weapon-name">${uiEscapeHtml(w.name)}</div>
              <div class="hk-weapon-title">${uiEscapeHtml(w.title || '')}</div>
            </div>
            <span class="hk-tag ${isSelected ? 'is-vermilion' : 'is-indigo'}">${uiEscapeHtml(w.styleTag || specialTag)}</span>
          </div>
          <div class="hk-weapon-desc">${uiEscapeHtml(w.description || '')}</div>
          <div class="hk-row-wrap">
            <span class="hk-tag">${uiEscapeHtml(specialTag)}</span>
            <span class="hk-tag">居合 ${st.iaiMaxCharges || 1} 槽</span>
          </div>
          <div class="hk-stat-list">
            <div class="hk-stat-row"><span>斩击威力</span><div class="hk-stat-bar"><span style="width:${dmgScore}%"></span></div><span class="hk-stat-val">${st.baseDamage ?? 0}</span></div>
            <div class="hk-stat-row"><span>挥刃范围</span><div class="hk-stat-bar"><span style="width:${rangeScore}%"></span></div><span class="hk-stat-val">${st.slashRadius ?? 0}</span></div>
            <div class="hk-stat-row"><span>出刀疾速</span><div class="hk-stat-bar"><span style="width:${speedScore}%"></span></div><span class="hk-stat-val">${st.attackCooldown ? st.attackCooldown.toFixed(2) : '-'}</span></div>
            <div class="hk-stat-row"><span>居合潜能</span><div class="hk-stat-bar"><span style="width:${iaiScore}%;background:linear-gradient(90deg,#dc6e6e,#c43b3b)"></span></div><span class="hk-stat-val">${(st.iaiDamageMult || 1).toFixed(1)}x</span></div>
            <div class="hk-stat-row"><span>破势压制</span><div class="hk-stat-bar"><span style="width:${postureScore}%;background:linear-gradient(90deg,#dfb55a,#ba8628)"></span></div><span class="hk-stat-val">${(st.postureDmgMult || 1).toFixed(1)}x</span></div>
          </div>
          ${isUnlocked
            ? `<button class="hk-btn ${isSelected ? 'hk-btn-primary' : ''} hk-btn-sm" data-select-weapon="${uiEscapeHtml(w.id)}">
                 ${isSelected ? '已选定佩刀' : '选定此刀'}
               </button>`
            : `<div style="display:flex;flex-direction:column;gap:6px;">
                 <div class="hk-soft" style="font-size:0.78em;">${uiEscapeHtml(w.unlockHint || '通关第一幕或消耗玉魂解封')}</div>
                 <button class="hk-btn hk-btn-gold hk-btn-sm" data-unlock-weapon="${uiEscapeHtml(w.id)}" ${canBuy ? '' : 'disabled'}>
                   以 ${unlockCost} 玉魂解封
                 </button>
               </div>`
          }
        </div>
      `;
    }).join('');

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal is-wide">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal ${sealCls}">${sealText}</div>
              <div>
                <h2 class="hk-modal-title">${modalTitle}</h2>
                <div class="hk-modal-subtitle">${modalSubtitle}</div>
              </div>
            </div>
            <div class="hk-row">
              <div class="hk-currency-pill"><span class="hk-currency-dot is-jade"></span>玉魂 ${save.jadeSouls || 0}</div>
              <button class="hk-icon-btn" data-action="back-title" title="返回标题">${UI_SVG_ICONS.close}</button>
            </div>
          </div>
          <div class="hk-modal-body">
            <div class="hk-weapon-grid">${cardsHtml}</div>
          </div>
          <div class="hk-modal-footer">
            <button class="hk-btn hk-btn-ghost" data-action="back-title">返回标题</button>
            <div class="hk-row">
              <button class="hk-btn" data-action="toggle-mode">${nextToggleLabel}</button>
              <button class="hk-btn ${isShura ? 'hk-btn-gold' : 'hk-btn-primary'} hk-btn-lg" data-action="confirm-weapon">
                ${confirmLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelectorAll('[data-select-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._playUiClick();
        this.selectedWeaponId = btn.dataset.selectWeapon;
        this._renderWeaponSelect();
      });
    });

    this.screenLayer.querySelectorAll('[data-weapon-card]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const id = card.dataset.weaponCard;
        if (unlocked.has(id) && id !== this.selectedWeaponId) {
          this._playUiClick();
          this.selectedWeaponId = id;
          this._renderWeaponSelect();
        }
      });
    });

    this.screenLayer.querySelectorAll('[data-unlock-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.unlockWeapon;
        const res = unlockWeaponWithSouls(this._getSave(), id);
        if (res && res.ok) {
          if (this.game) this.game.save = res.save;
          saveData(res.save);
          this._playCardSelect();
          this.selectedWeaponId = id;
          this.showToast(`已解封名刀「${getWeaponById(id)?.name || id}」`, 'gold');
          this._renderWeaponSelect();
        } else {
          this.showToast(res?.reason || '玉魂不足，无法解封', 'vermilion');
        }
      });
    });

    this.screenLayer.querySelectorAll('[data-action="back-title"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._playUiClick();
        if (this.game?.returnToTitle) this.game.returnToTitle();
        else this.showScreen('title');
      });
    });

    this.screenLayer.querySelector('[data-action="toggle-mode"]').addEventListener('click', () => {
      this._playUiClick();
      this.weaponSelectMode = isDojo ? 'adventure' : (isShura ? 'adventure' : 'shura');
      this._renderWeaponSelect();
    });

    this.screenLayer.querySelector('[data-action="confirm-weapon"]').addEventListener('click', () => {
      this._playCardSelect();
      const wid = this.selectedWeaponId;
      if (isDojo) {
        if (this.game?.startDojo) this.game.startDojo(wid);
        else if (this.game?.runManager?.startDojo) this.game.runManager.startDojo(wid);
      } else if (isShura) {
        if (this.game?.startShura) this.game.startShura(wid);
        else if (this.game?.runManager?.startNewRun) this.game.runManager.startNewRun(wid, { endless: true });
      } else {
        if (this.game?.startAdventure) this.game.startAdventure(wid);
        else if (this.game?.runManager?.startNewRun) this.game.runManager.startNewRun(wid);
      }
    });
  }

  /* =========================================================
   * 3. BRANCHING ACT MAP
   * ========================================================= */
  _renderMap() {
    const run = this._getRun();
    const actIndex = this.currentPayload?.actIndex ?? run?.actIndex ?? 0;
    const actInfo = ACTS[actIndex] || ACTS[0];
    const theme = ACT_THEMES[actInfo?.id] || {};
    const mapRaw = this.currentPayload?.map || run?.actMap || run?.map || [];
    const nodes = uiNormalizeMapNodes(mapRaw);
    const currentNodeId = this.currentPayload?.currentNodeId ?? run?.currentNodeId ?? null;

    // Group nodes by column (0..6) to compute clean SVG coordinates
    const byCol = [[], [], [], [], [], [], []];
    for (const node of nodes) {
      const c = uiClamp(node.col ?? 0, 0, 6);
      byCol[c].push(node);
    }

    const posMap = new Map();
    const colX = [7, 21.3, 35.6, 50, 64.4, 78.7, 93];
    for (let c = 0; c < 7; c++) {
      const list = byCol[c].sort((a, b) => (a.row ?? 0) - (b.row ?? 0));
      const count = list.length;
      list.forEach((node, idx) => {
        const y = count === 1 ? 54 : 24 + (idx / (count - 1)) * 60;
        posMap.set(node.id, { x: colX[c], y });
      });
    }

    // Determine reachable node IDs
    const explicitReachable = this.currentPayload?.reachableIds || run?.reachableNodeIds;
    const reachableSet = new Set();
    if (Array.isArray(explicitReachable) && explicitReachable.length > 0) {
      for (const id of explicitReachable) reachableSet.add(id);
    } else if (currentNodeId) {
      const cur = nodes.find((n) => n.id === currentNodeId);
      if (cur && Array.isArray(cur.nextIds)) {
        for (const nid of cur.nextIds) {
          const target = nodes.find((n) => n.id === nid);
          if (target && !target.cleared) reachableSet.add(nid);
        }
      }
    } else {
      for (const node of nodes) {
        if ((node.col ?? 0) === 0 && !node.cleared) reachableSet.add(node.id);
      }
    }

    // Build SVG cubic bezier paths
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    let svgEdges = '';
    for (const node of nodes) {
      const p1 = posMap.get(node.id);
      if (!p1 || !Array.isArray(node.nextIds)) continue;
      for (const nid of node.nextIds) {
        const target = nodeMap.get(nid);
        const p2 = posMap.get(nid);
        if (!target || !p2) continue;
        const x1 = p1.x * 12;
        const y1 = p1.y * 4.6;
        const x2 = p2.x * 12;
        const y2 = p2.y * 4.6;
        const cx = (x1 + x2) / 2;

        let stroke = 'rgba(71, 85, 105, 0.25)';
        let dash = 'stroke-dasharray="6 6"';
        let width = '2.4';

        if (node.cleared && target.cleared) {
          stroke = '#2c7a62';
          dash = '';
          width = '3.2';
        } else if ((node.id === currentNodeId || (node.cleared && !currentNodeId)) && reachableSet.has(nid)) {
          stroke = '#d64545';
          dash = '';
          width = '3.4';
        } else if (reachableSet.has(nid)) {
          stroke = 'rgba(214, 69, 69, 0.52)';
          dash = 'stroke-dasharray="7 5"';
          width = '2.8';
        }

        svgEdges += `<path d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="${width}" ${dash} stroke-linecap="round" />`;
      }
    }

    const nodesHtml = nodes.map((node) => {
      const pos = posMap.get(node.id) || { x: 50, y: 50 };
      const meta = UI_NODE_META[node.type] || UI_NODE_META.combat;
      const isReachable = reachableSet.has(node.id);
      const isCleared = Boolean(node.cleared);
      const isCurrent = node.id === currentNodeId;
      const cls = [
        'hk-map-node',
        `type-${node.type}`,
        node.type === 'boss' ? 'is-boss' : '',
        isReachable ? 'is-reachable' : '',
        isCleared ? 'is-cleared' : '',
        isCurrent ? 'is-current' : '',
        !isReachable && !isCleared && !isCurrent ? 'is-locked' : ''
      ].filter(Boolean).join(' ');

      return `
        <div class="${cls}" style="left:${pos.x}%;top:${pos.y}%;">
          <button class="hk-map-node-btn" data-node-id="${uiEscapeHtml(node.id)}" ${isReachable ? '' : 'disabled'}
                  title="${uiEscapeHtml(node.label || meta.label)}">
            ${uiEscapeHtml(meta.glyph)}
          </button>
          <span class="hk-map-node-label">${uiEscapeHtml(node.label || meta.label)}</span>
        </div>
      `;
    }).join('');

    // Build sidebar summary
    this.tooltipData.clear();
    const weapon = run?.weapon || getWeaponById(run?.weaponId || this.selectedWeaponId);
    const player = run?.player || {};
    const perks = uiGetRunPerkList(run);
    const relics = uiGetRunRelicList(run);
    const resonances = uiSafeResonances(run);
    const shuraDepth = run?.shuraDepth || 0;
    const activeEdicts = uiResolveEdictList(run?.activeEdicts);

    const edictChipsHtml = activeEdicts.length
      ? activeEdicts.map((ed, idx) => {
          const toneCls = uiGetEdictChipClass(ed.id);
          const key = `map_edict_${idx}_${ed.id}`;
          this.tooltipData.set(key, {
            title: ed.name || ed.title,
            meta: '修罗律令',
            desc: `压迫：${ed.risk || ''}\n破局：${ed.reward || ed.desc || ''}`
          });
          return `<span class="hk-shura-edict-chip ${toneCls}" data-tip-key="${key}" title="${uiEscapeHtml(ed.desc || ed.risk || '')}">${uiEscapeHtml(ed.title || ed.name)}</span>`;
        }).join('')
      : '';

    const perkChipsHtml = perks.length
      ? perks.map(({ perk, level }, idx) => {
          const school = SCHOOL_META[perk.school] || {};
          const key = `map_perk_${idx}_${perk.id}`;
          const ascMeta = level > 3 ? ` · 破界 +${level - 3}` : '';
          this.tooltipData.set(key, {
            title: `${perk.name} Lv.${level}`,
            meta: `${school.name || perk.school} · ${RARITY_META[perk.rarity]?.name || '凡品'}${ascMeta}`,
            desc: uiFormatPerkLevelText(perk, level)
          });
          return uiRenderPerkChipHtml(perk, level, key);
        }).join('')
      : '<span class="hk-soft" style="font-size:0.82em;">尚未习得心法</span>';

    const forgeStacks = uiGetForgeStackList(run);
    const forgeChipsHtml = forgeStacks.length
      ? forgeStacks.map((fs, idx) => {
          const key = `map_forge_${idx}_${fs.id}`;
          this.tooltipData.set(key, {
            title: `${fs.name}`,
            meta: '神锻淬玉',
            desc: `已叠加淬炼 ×${fs.count}`
          });
          return `<span class="hk-mini-chip is-ascended-chip" data-tip-key="${key}">${uiEscapeHtml(fs.glyph)}<span class="hk-chip-lv">×${fs.count}</span></span>`;
        }).join('')
      : '';

    const relicChipsHtml = relics.length
      ? relics.map((relic, idx) => {
          const key = `map_relic_${idx}_${relic.id}`;
          this.tooltipData.set(key, {
            title: relic.name,
            meta: `遗物 · ${RARITY_META[relic.rarity]?.name || '奇珍'}`,
            desc: relic.detail || relic.summary
          });
          return `<span class="hk-mini-chip is-relic" data-tip-key="${key}">${uiEscapeHtml(relic.iconGlyph || '珍')}</span>`;
        }).join('')
      : '<span class="hk-soft" style="font-size:0.82em;">尚未获得遗物</span>';

    const resHtml = resonances.length
      ? resonances.map((r) => `
          <div class="hk-res-item${(r.tier || 0) >= 4 ? ' is-tier4' : ''}">
            <strong>${uiEscapeHtml(r.name)} (${r.tier}件${(r.tier || 0) >= 4 ? '·四相' : ''})</strong>
            <div class="hk-muted" style="font-size:0.88em;">${uiEscapeHtml(r.description || '')}</div>
          </div>
        `).join('')
      : '<span class="hk-soft" style="font-size:0.82em;">同派 2/3/4 件依次解锁共鸣、极意与四相</span>';

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal is-wide">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-gold">${actIndex + 1}</div>
              <div>
                <h2 class="hk-modal-title">第 ${actIndex + 1} 幕 · ${uiEscapeHtml(actInfo?.name || theme?.name || '征途')}</h2>
                <div class="hk-modal-subtitle">
                  ${uiEscapeHtml(actInfo?.subtitle || theme?.subtitle || '')}
                  ${shuraDepth > 0 ? ` · 无尽修罗 S${shuraDepth}` : ''}
                </div>
              </div>
            </div>
            <div class="hk-row">
              <div class="hk-currency-pill"><span class="hk-currency-dot is-silver"></span>纹银 ${run?.silver ?? 0}</div>
              <div class="hk-currency-pill"><span class="hk-currency-dot is-jade"></span>玉魂 ${this._getSave().jadeSouls ?? 0}</div>
              <button class="hk-icon-btn" data-action="map-pause" title="菜单与设置">${UI_SVG_ICONS.settings}</button>
            </div>
          </div>
          <div class="hk-modal-body">
            <div class="hk-map-layout">
              <div class="hk-map-canvas-wrap">
                <div class="hk-map-canvas-inner">
                  <div class="hk-map-col-labels">
                    ${UI_MAP_COL_LABELS.map((lbl) => `<span>${lbl}</span>`).join('')}
                  </div>
                  <svg class="hk-map-svg" viewBox="0 0 1200 460" preserveAspectRatio="none">${svgEdges}</svg>
                  <div class="hk-map-nodes-layer">${nodesHtml}</div>
                </div>
              </div>
              <aside class="hk-map-sidebar">
                <div>
                  <div class="hk-sidebar-section-title">佩刀与气血</div>
                  <div class="hk-row" style="justify-content:space-between;margin-bottom:6px;">
                    <strong class="hk-serif">${uiEscapeHtml(weapon?.name || '雪走')}</strong>
                    <span class="hk-hp-text">${Math.ceil(player.hp ?? 0)} / ${Math.ceil(player.maxHp ?? 100)}</span>
                  </div>
                  <div class="hk-bar-track is-thin">
                    <div class="hk-bar-fill is-hp" style="width:${uiClamp(((player.hp ?? 0) / Math.max(1, player.maxHp ?? 100)) * 100, 0, 100)}%"></div>
                  </div>
                </div>
                ${shuraDepth > 0 && edictChipsHtml
                  ? `<div>
                       <div class="hk-sidebar-section-title">修罗律令 (${activeEdicts.length})</div>
                       <div class="hk-chip-row">${edictChipsHtml}</div>
                     </div>`
                  : ''
                }
                <div>
                  <div class="hk-sidebar-section-title">流派共鸣</div>
                  <div class="hk-res-list">${resHtml}</div>
                </div>
                <div>
                  <div class="hk-sidebar-section-title">已修心法 (${perks.length})</div>
                  <div class="hk-chip-row">${perkChipsHtml}</div>
                </div>
                <div>
                  <div class="hk-sidebar-section-title">随身遗物 (${relics.length})</div>
                  <div class="hk-chip-row">${relicChipsHtml}</div>
                </div>
                ${forgeChipsHtml
                  ? `<div>
                       <div class="hk-sidebar-section-title">神锻淬玉 (${forgeStacks.reduce((s, x) => s + x.count, 0)}层)</div>
                       <div class="hk-chip-row">${forgeChipsHtml}</div>
                     </div>`
                  : ''
                }
              </aside>
            </div>
          </div>
          <div class="hk-modal-footer">
            <div class="hk-row-wrap hk-soft" style="font-size:0.84em;">
              <span class="hk-tag">剑 交锋</span>
              <span class="hk-tag is-vermilion">鬼 精锐</span>
              <span class="hk-tag is-jade">茶 茶屋</span>
              <span class="hk-tag is-gold">锻 锻肆</span>
              <span class="hk-tag is-indigo">狐 狐祠</span>
              <span class="hk-tag is-vermilion">首 幕主</span>
            </div>
            <span class="hk-muted" style="font-size:0.86em;">点选脉动节点以继续行进</span>
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelectorAll('[data-node-id]').forEach((btn) => {
      if (btn.disabled) return;
      btn.addEventListener('click', () => {
        this._playCardSelect();
        const nodeId = btn.dataset.nodeId;
        if (this.game?.runManager?.selectMapNode) this.game.runManager.selectMapNode(nodeId);
        else if (this.game?.selectMapNode) this.game.selectMapNode(nodeId);
      });
    });

    this.screenLayer.querySelector('[data-action="map-pause"]').addEventListener('click', () => {
      this._playUiClick();
      if (this.game?.togglePause) this.game.togglePause();
      else this.showScreen('pause', { from: 'map' });
    });
  }

  /* =========================================================
   * 4. IN-GAME HUD
   * ========================================================= */
  _isPortraitViewport() {
    if (typeof window === 'undefined') return false;
    const vv = window.visualViewport;
    const w = vv && Number.isFinite(vv.width) && vv.width > 0 ? vv.width : window.innerWidth;
    const h = vv && Number.isFinite(vv.height) && vv.height > 0 ? vv.height : window.innerHeight;
    return h > w;
  }

  _syncRotateHintVisibility() {
    if (!this._hudRefs?.hud) return;
    const shouldShow = !this._rotateHintDismissed && this._isPortraitViewport();
    this._hudRefs.hud.classList.toggle('is-rotate-hint-visible', shouldShow);
  }

  _renderHudShell() {
    this._dojoDrawerOpen = false;
    const isRotateDismissed = this._rotateHintDismissed;
    const showRotateHint = !isRotateDismissed && this._isPortraitViewport();

    this.screenLayer.innerHTML = `
      <div class="hk-hud ${showRotateHint ? 'is-rotate-hint-visible' : ''}" id="hk-hud">
        <div class="hk-hud-top-left">
          <div class="hk-vitals-card hk-glass">
            <div class="hk-vitals-row">
              <div class="hk-weapon-mini">
                <span class="hk-seal is-sm" id="hud-weapon-seal">刃</span>
                <span id="hud-weapon-name">雪走</span>
              </div>
              <span class="hk-hp-text" id="hud-hp-text">100 / 100</span>
            </div>
            <div class="hk-bar-track">
              <div class="hk-bar-fill is-hp" id="hud-hp-fill" style="width:100%"></div>
              <div class="hk-bar-fill is-shield" id="hud-shield-overlay" style="width:0%"></div>
            </div>
            <div class="hk-bar-track is-thin" id="hud-shield-row" style="display:none;">
              <div class="hk-bar-fill is-shield-track" id="hud-shield-fill" style="width:0%"></div>
            </div>
            <div class="hk-iai-row" id="hud-iai-row">
              <span class="hk-iai-label" id="hud-iai-label">居合气槽</span>
              <div class="hk-iai-orbs" id="hud-iai-orbs"></div>
            </div>
            <div class="hk-intent-row" id="hud-intent-row" style="display:none;">
              <div class="hk-intent-head">
                <span>剑意蓄势</span>
                <span id="hud-intent-text">0 / 5</span>
              </div>
              <div class="hk-bar-track is-thin">
                <div class="hk-bar-fill is-intent" id="hud-intent-fill" style="width:0%"></div>
              </div>
            </div>
          </div>
          <div class="hk-hud-currencies">
            <div class="hk-currency-pill hk-glass-soft"><span class="hk-currency-dot is-silver"></span><span id="hud-silver">0</span></div>
            <div class="hk-currency-pill hk-glass-soft"><span class="hk-currency-dot is-jade"></span><span id="hud-jade">0</span></div>
          </div>
        </div>

        <div class="hk-hud-top-center">
          <div class="hk-room-row">
            <div class="hk-room-pill hk-glass-soft" id="hud-room-pill">晨雾樱庭 · 波次 1/1</div>
            <span class="hk-pressure-badge hk-glass-soft" id="hud-pressure-badge" style="display:none;"></span>
          </div>
          <div class="hk-shura-edict-bar" id="hud-shura-edict-bar" style="display:none;"></div>
          <div class="hk-rotate-hint hk-glass-soft ${isRotateDismissed ? 'is-dismissed' : ''}" id="hud-rotate-hint">
            <span>横屏游玩视野更佳</span>
            <button type="button" class="hk-rotate-dismiss" id="hud-rotate-dismiss" aria-label="关闭提示">×</button>
          </div>
          <div class="hk-boss-bar hk-glass is-hidden" id="hud-boss-bar">
            <div class="hk-boss-header">
              <span class="hk-boss-name" id="hud-boss-name">幕主</span>
              <span class="hk-boss-title" id="hud-boss-title">第一幕</span>
            </div>
            <div class="hk-bar-track is-boss">
              <div class="hk-bar-fill is-boss-hp" id="hud-boss-hp-fill" style="width:100%"></div>
            </div>
            <div class="hk-boss-posture-meta">
              <span id="hud-boss-posture-label">架势槽</span>
              <span id="hud-boss-phase-label">壹阶段</span>
            </div>
            <div class="hk-bar-track is-thin">
              <div class="hk-bar-fill is-posture" id="hud-boss-posture-fill" style="width:0%"></div>
            </div>
          </div>
        </div>

        <div class="hk-hud-top-right">
          <div class="hk-hud-controls">
            <button class="hk-icon-btn" id="hud-btn-fullscreen" title="全屏游玩" aria-label="全屏游玩" aria-pressed="false">${UI_SVG_ICONS.fullscreen}</button>
            <button class="hk-icon-btn" id="hud-btn-mute" title="静音切换 (M)">${UI_SVG_ICONS.soundOn}</button>
            <button class="hk-icon-btn" id="hud-btn-restart" title="重新开始">${UI_SVG_ICONS.restart}</button>
            <button class="hk-icon-btn" id="hud-btn-pause" title="暂停与设置 (Esc)">${UI_SVG_ICONS.pause}</button>
          </div>
          <div class="hk-combo-wrap hk-glass is-hidden" id="hud-combo-wrap">
            <div class="hk-combo-num-box">
              <div class="hk-combo-num" id="hud-combo-num">0</div>
              <div class="hk-combo-label">连斩</div>
            </div>
            <div class="hk-rank-seal" id="hud-rank-seal" data-rank="D">
              <span id="hud-rank-code">D</span>
              <span class="hk-rank-sub" id="hud-rank-sub">初鸣</span>
            </div>
          </div>
        </div>

        <div class="hk-hud-bottom-left">
          <div class="hk-chip-row" id="hud-perk-chips"></div>
          <div class="hk-chip-row" id="hud-relic-chips"></div>
        </div>

        <div class="hk-dojo-bar hk-glass" id="hud-dojo-bar" style="display:none;">
          <button type="button" class="hk-dojo-toggle" id="hud-dojo-toggle" aria-expanded="false">演武菜单</button>
          <div class="hk-dojo-items">
            <span class="hk-dojo-badge">演武道场</span>
            <button class="hk-btn hk-btn-sm" data-dojo="wooden">木人桩</button>
            <button class="hk-btn hk-btn-sm" data-dojo="parry_samurai">弹反武士</button>
            <button class="hk-btn hk-btn-sm" data-dojo="talisman_shooter">符咒术师</button>
            <button class="hk-btn hk-btn-sm" data-dojo="wave_test">群敌演练</button>
            <button class="hk-btn hk-btn-primary hk-btn-sm" data-dojo="boss_spar">幕主切磋</button>
            <button class="hk-btn hk-btn-indigo hk-btn-sm" data-dojo="perk">赐予心法</button>
            <button class="hk-btn hk-btn-sm" data-dojo="reset">清空重整</button>
            <button class="hk-btn hk-btn-ghost hk-btn-sm" data-dojo="title">返回标题</button>
          </div>
        </div>

        <div class="hk-hud-bottom-right">
          <div class="hk-hud-controls-hint hk-glass-soft" id="hud-controls-hint">
            ${uiRenderHudHintHtml(uiGetKeybindPreset(this._getSave()))}
          </div>
        </div>
      </div>
    `;

    this._hudRefs = {
      hud: this.screenLayer.querySelector('#hk-hud'),
      weaponSeal: this.screenLayer.querySelector('#hud-weapon-seal'),
      weaponName: this.screenLayer.querySelector('#hud-weapon-name'),
      hpText: this.screenLayer.querySelector('#hud-hp-text'),
      hpFill: this.screenLayer.querySelector('#hud-hp-fill'),
      shieldOverlay: this.screenLayer.querySelector('#hud-shield-overlay'),
      shieldRow: this.screenLayer.querySelector('#hud-shield-row'),
      shieldFill: this.screenLayer.querySelector('#hud-shield-fill'),
      iaiRow: this.screenLayer.querySelector('#hud-iai-row'),
      iaiLabel: this.screenLayer.querySelector('#hud-iai-label'),
      iaiOrbs: this.screenLayer.querySelector('#hud-iai-orbs'),
      intentRow: this.screenLayer.querySelector('#hud-intent-row'),
      intentText: this.screenLayer.querySelector('#hud-intent-text'),
      intentFill: this.screenLayer.querySelector('#hud-intent-fill'),
      silver: this.screenLayer.querySelector('#hud-silver'),
      jade: this.screenLayer.querySelector('#hud-jade'),
      roomPill: this.screenLayer.querySelector('#hud-room-pill'),
      pressureBadge: this.screenLayer.querySelector('#hud-pressure-badge'),
      shuraEdictBar: this.screenLayer.querySelector('#hud-shura-edict-bar'),
      rotateHint: this.screenLayer.querySelector('#hud-rotate-hint'),
      rotateDismiss: this.screenLayer.querySelector('#hud-rotate-dismiss'),
      bossBar: this.screenLayer.querySelector('#hud-boss-bar'),
      bossName: this.screenLayer.querySelector('#hud-boss-name'),
      bossTitle: this.screenLayer.querySelector('#hud-boss-title'),
      bossHpFill: this.screenLayer.querySelector('#hud-boss-hp-fill'),
      bossPostureLabel: this.screenLayer.querySelector('#hud-boss-posture-label'),
      bossPhaseLabel: this.screenLayer.querySelector('#hud-boss-phase-label'),
      bossPostureFill: this.screenLayer.querySelector('#hud-boss-posture-fill'),
      btnFullscreen: this.screenLayer.querySelector('#hud-btn-fullscreen'),
      btnMute: this.screenLayer.querySelector('#hud-btn-mute'),
      btnRestart: this.screenLayer.querySelector('#hud-btn-restart'),
      btnPause: this.screenLayer.querySelector('#hud-btn-pause'),
      comboWrap: this.screenLayer.querySelector('#hud-combo-wrap'),
      comboNum: this.screenLayer.querySelector('#hud-combo-num'),
      rankSeal: this.screenLayer.querySelector('#hud-rank-seal'),
      rankCode: this.screenLayer.querySelector('#hud-rank-code'),
      rankSub: this.screenLayer.querySelector('#hud-rank-sub'),
      perkChips: this.screenLayer.querySelector('#hud-perk-chips'),
      relicChips: this.screenLayer.querySelector('#hud-relic-chips'),
      dojoBar: this.screenLayer.querySelector('#hud-dojo-bar'),
      dojoToggle: this.screenLayer.querySelector('#hud-dojo-toggle'),
      hints: this.screenLayer.querySelector('#hud-controls-hint')
    };

    this._syncFullscreenButton();
    this._syncRotateHintVisibility();

    this._hudRefs.btnFullscreen.addEventListener('click', () => {
      this._playUiClick();
      this._toggleFullscreen();
    });

    this._hudRefs.rotateDismiss.addEventListener('click', () => {
      this._playUiClick();
      this._rotateHintDismissed = true;
      this._hudRefs.rotateHint?.classList.add('is-dismissed');
      this._hudRefs.hud?.classList.remove('is-rotate-hint-visible');
    });

    this._hudRefs.dojoToggle.addEventListener('click', () => {
      this._playUiClick();
      this._dojoDrawerOpen = !this._dojoDrawerOpen;
      this._hudRefs.dojoBar.classList.toggle('is-expanded', this._dojoDrawerOpen);
      this._hudRefs.dojoToggle.setAttribute('aria-expanded', this._dojoDrawerOpen ? 'true' : 'false');
      this._hudRefs.dojoToggle.textContent = this._dojoDrawerOpen ? '收起演武' : '演武菜单';
    });

    this._hudRefs.btnMute.addEventListener('click', () => {
      const save = this._getSave();
      const nextMuted = this.game?.audio?.toggleMute
        ? this.game.audio.toggleMute()
        : !(save.settings?.muted);
      if (save.settings) {
        save.settings.muted = Boolean(nextMuted);
        saveData(save);
      }
      this._hudRefs.btnMute.innerHTML = nextMuted ? UI_SVG_ICONS.soundOff : UI_SVG_ICONS.soundOn;
      this.showToast(nextMuted ? '已静音' : '已恢复音效', 'info');
    });

    this._hudRefs.btnRestart.addEventListener('click', () => {
      this._playUiClick();
      const run = this._getRun();
      const wid = run?.weaponId || run?.weapon?.id || this.selectedWeaponId;
      if (run?.mode === 'dojo') {
        if (this.game?.startDojo) this.game.startDojo(wid);
        else if (this.game?.runManager?.startDojo) this.game.runManager.startDojo(wid);
      } else {
        if (this.game?.restartRun) this.game.restartRun();
        else if (this.game?.startAdventure) this.game.startAdventure(wid);
        else if (this.game?.runManager?.startNewRun) this.game.runManager.startNewRun(wid);
      }
    });

    this._hudRefs.btnPause.addEventListener('click', () => {
      this._playUiClick();
      this.pauseOrigin = 'hud';
      if (this.game?.togglePause) this.game.togglePause();
      else this.showScreen('pause', { from: 'hud' });
    });

    this._hudRefs.dojoBar.querySelectorAll('[data-dojo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._playUiClick();
        const cmd = btn.dataset.dojo;
        if (this._dojoDrawerOpen && (cmd === 'boss_spar' || cmd === 'perk' || cmd === 'title' || cmd === 'reset')) {
          this._dojoDrawerOpen = false;
          this._hudRefs.dojoBar.classList.remove('is-expanded');
          this._hudRefs.dojoToggle.setAttribute('aria-expanded', 'false');
          this._hudRefs.dojoToggle.textContent = '演武菜单';
        }
        if (cmd === 'title') {
          if (this.game?.returnToTitle) this.game.returnToTitle();
          else this.showScreen('title');
          return;
        }
        if (cmd === 'perk') {
          if (this.game?.openDojoPerkDraft) this.game.openDojoPerkDraft();
          else if (this.game?.runManager?.openPerkDraft) this.game.runManager.openPerkDraft(true);
          return;
        }
        if (cmd === 'reset') {
          if (this.game?.resetDojo) this.game.resetDojo();
          else if (this.game?.runManager?.resetDojo) this.game.runManager.resetDojo();
          return;
        }
        if (this.game?.runManager?.spawnDojoDummy) {
          this.game.runManager.spawnDojoDummy(cmd);
        } else if (this.game?.spawnDojoDummy) {
          this.game.spawnDojoDummy(cmd);
        }
      });
    });
  }

  syncHud(state) {
    if (this.currentScreen !== 'hud' || !this._hudRefs || !state) return;
    const refs = this._hudRefs;
    const cache = this._hudCache;
    const run = state.run || state;
    const player = state.player || run.player || {};
    const weapon = state.weapon || run.weapon || getWeaponById(run.weaponId || this.selectedWeaponId);
    const save = state.save || this._getSave();

    // Weapon mini badge
    const wName = weapon?.name || '雪走';
    if (cache.wName !== wName) {
      cache.wName = wName;
      refs.weaponName.textContent = wName;
      refs.weaponSeal.textContent = wName.charAt(0) || '刃';
    }

    // HP & Shield
    const hp = Math.max(0, Math.ceil(player.hp ?? 0));
    const maxHp = Math.max(1, Math.ceil(player.maxHp ?? 100));
    const shield = Math.max(0, Math.ceil(player.shield ?? 0));
    const hpKey = `${hp}/${maxHp}/${shield}`;
    if (cache.hpKey !== hpKey) {
      cache.hpKey = hpKey;
      refs.hpText.textContent = shield > 0 ? `${hp}/${maxHp} +${shield}` : `${hp} / ${maxHp}`;
      refs.hpFill.style.width = `${uiClamp((hp / maxHp) * 100, 0, 100)}%`;
      const shieldPct = uiClamp((shield / maxHp) * 100, 0, 100);
      refs.shieldOverlay.style.width = `${shieldPct}%`;
      if (shield > 0) {
        refs.shieldRow.style.display = '';
        refs.shieldFill.style.width = `${shieldPct}%`;
      } else {
        refs.shieldRow.style.display = 'none';
      }
    }

    // Iai Charge Orbs & Murasame free chain highlight
    const maxCharges = Math.max(1, player.iaiMaxCharges ?? weapon?.stats?.iaiMaxCharges ?? 1);
    const charges = uiClamp(player.iaiCharges ?? maxCharges, 0, maxCharges);
    const cdTotal = Math.max(0.01, player.iaiCooldown ?? weapon?.stats?.iaiCooldown ?? 3.6);
    const cdTimer = Math.max(0, player.iaiCooldownTimer ?? 0);
    const frac = charges < maxCharges ? uiClamp(1 - cdTimer / cdTotal, 0, 1) : 0;
    const iaiChainReady = (weapon?.stats?.iaiMultiDash || 1) >= 2
      && (player.iaiChainWindow || 0) > 0
      && (player.iaiChainCount || 0) < (weapon?.stats?.iaiMultiDash || 1);

    if (cache.maxCharges !== maxCharges) {
      cache.maxCharges = maxCharges;
      refs.iaiOrbs.innerHTML = Array.from({ length: maxCharges })
        .map(() => '<div class="hk-iai-orb"><div class="hk-iai-orb-fill"></div></div>')
        .join('');
    }
    if (cache.iaiChainReady !== iaiChainReady) {
      cache.iaiChainReady = iaiChainReady;
      refs.iaiRow?.classList.toggle('is-chain-ready', iaiChainReady);
      refs.iaiOrbs?.classList.toggle('is-chain-ready', iaiChainReady);
      if (refs.iaiLabel) {
        refs.iaiLabel.textContent = iaiChainReady ? '折返就绪' : '居合气槽';
      }
    }
    const orbEls = refs.iaiOrbs.children;
    for (let i = 0; i < orbEls.length; i++) {
      const orb = orbEls[i];
      const fill = orb.firstChild;
      if (i < charges) {
        if (!orb.classList.contains('is-ready')) orb.classList.add('is-ready');
        fill.style.width = '100%';
      } else {
        if (orb.classList.contains('is-ready')) orb.classList.remove('is-ready');
        fill.style.width = i === charges ? `${Math.round(frac * 100)}%` : '0%';
      }
      if (orb.classList.contains('is-chain-ready') !== iaiChainReady) {
        orb.classList.toggle('is-chain-ready', iaiChainReady);
      }
    }

    // Mumei Sword Intent Gauge
    const showIntent = Boolean(weapon?.stats?.chargeIai || (player.swordIntent ?? 0) > 0);
    const intentMax = player.maxSwordIntent ?? 5;
    const intentRaw = uiClamp(Number(player.swordIntent ?? 0), 0, intentMax);
    const intentRounded = Math.round(intentRaw * 2) / 2;
    const intentDisplay = Number.isInteger(intentRounded) ? String(intentRounded) : intentRounded.toFixed(1);
    const intentReady = intentRaw >= intentMax;
    const intentKey = `${showIntent}:${intentDisplay}/${intentMax}:${intentReady}`;
    if (cache.intentKey !== intentKey) {
      cache.intentKey = intentKey;
      refs.intentRow.style.display = showIntent ? '' : 'none';
      if (showIntent) {
        refs.intentText.textContent = intentReady ? `${intentDisplay} / ${intentMax} · 断空就绪` : `${intentDisplay} / ${intentMax}`;
        refs.intentFill.style.width = `${uiClamp((intentRaw / Math.max(1, intentMax)) * 100, 0, 100)}%`;
      }
    }

    // Currencies
    const silver = Math.floor(state.silver ?? run.silver ?? 0);
    const jade = Math.floor(state.jadeSouls ?? save.jadeSouls ?? 0);
    if (cache.silver !== silver) {
      cache.silver = silver;
      refs.silver.textContent = String(silver);
    }
    if (cache.jade !== jade) {
      cache.jade = jade;
      refs.jade.textContent = String(jade);
    }

    // Room / Wave indicator & Shura Mode styling
    const mode = state.mode || run.mode || 'adventure';
    const shuraDepth = Math.max(0, Number(state.shuraDepth ?? run.shuraDepth ?? 0) || 0);
    if (cache.shuraDepth !== shuraDepth) {
      cache.shuraDepth = shuraDepth;
      refs.hud?.classList.toggle('is-shura-mode', shuraDepth >= 1);
    }

    let roomText;
    if (state.roomLabel) {
      roomText = state.roomLabel;
    } else if (mode === 'dojo') {
      roomText = '演武道场 · 自由演练';
    } else {
      const actIdx = state.actIndex ?? run.actIndex ?? 0;
      const actInfo = ACTS[actIdx] || ACTS[0];
      const wave = (state.wave ?? (run.waveIndex != null ? run.waveIndex + 1 : 1));
      const totalWaves = Math.max(wave, state.totalWaves ?? run.totalWaves ?? run.currentWaves?.length ?? 1);
      const colNum = (run.currentNodeCol ?? 0) + 1;
      roomText = shuraDepth >= 1
        ? `修罗 S${shuraDepth} · ${actInfo?.name || '晨雾樱庭'} · 第 ${colNum} 层 (${wave}/${totalWaves})`
        : `${actInfo?.name || '晨雾樱庭'} · 波次 ${wave}/${totalWaves}`;
    }
    if (cache.roomText !== roomText) {
      cache.roomText = roomText;
      refs.roomPill.textContent = roomText;
    }

    // Compact Adaptive Pressure badge in Endless Shura mode
    const pressureVal = shuraDepth >= 1 ? uiGetAdaptivePressure(state, run) : 0;
    const pressureText = pressureVal > 0 ? `业压 ×${pressureVal.toFixed(2)}` : '';
    if (refs.pressureBadge && cache.pressureText !== pressureText) {
      cache.pressureText = pressureText;
      if (pressureText) {
        refs.pressureBadge.style.display = '';
        refs.pressureBadge.textContent = pressureText;
      } else {
        refs.pressureBadge.style.display = 'none';
        refs.pressureBadge.textContent = '';
      }
    }

    // Active Shura Edict badges below top-center pill
    const activeEdicts = uiResolveEdictList(state.activeEdicts || run.activeEdicts);
    const edictSig = activeEdicts.map((e) => e.id).join(',');
    if (refs.shuraEdictBar && cache.edictSig !== edictSig) {
      cache.edictSig = edictSig;
      if (activeEdicts.length > 0 && shuraDepth >= 1) {
        refs.shuraEdictBar.style.display = 'flex';
        refs.shuraEdictBar.innerHTML = activeEdicts.map((ed) => {
          const toneCls = uiGetEdictChipClass(ed.id);
          const tip = `${ed.name || ed.title}：${ed.risk || ''} / ${ed.reward || ed.desc || ''}`;
          return `<span class="hk-shura-edict-chip ${toneCls}" title="${uiEscapeHtml(tip)}">${uiEscapeHtml(ed.title || ed.name)}</span>`;
        }).join('');
      } else {
        refs.shuraEdictBar.style.display = 'none';
        refs.shuraEdictBar.innerHTML = '';
      }
    }

    // Dojo bar & hints visibility
    if (cache.mode !== mode) {
      cache.mode = mode;
      refs.hud?.classList.toggle('is-dojo-mode', mode === 'dojo');
      refs.dojoBar.style.display = mode === 'dojo' ? 'flex' : 'none';
      refs.hints.style.display = (mode !== 'dojo' && save.settings?.showHints !== false) ? '' : 'none';
    }

    const kbPreset = uiGetKeybindPreset(save);
    if (cache.keybindPreset !== kbPreset) {
      cache.keybindPreset = kbPreset;
      refs.hints.innerHTML = uiRenderHudHintHtml(kbPreset);
    }

    // Mute button icon
    const muted = Boolean(this.game?.audio?.isMuted?.() ?? save.settings?.muted);
    if (cache.muted !== muted) {
      cache.muted = muted;
      refs.btnMute.innerHTML = muted ? UI_SVG_ICONS.soundOff : UI_SVG_ICONS.soundOn;
    }

    // Combo & Dynamic Rank Seal
    const combo = Math.max(0, Math.floor(state.combo ?? run.combo ?? 0));
    const rank = uiComputeComboRank(combo, state.comboRank ?? run.comboRank);
    const comboKey = `${combo}:${rank.code}`;
    if (cache.comboKey !== comboKey) {
      cache.comboKey = comboKey;
      if (combo > 0) {
        refs.comboWrap.classList.remove('is-hidden');
        refs.comboNum.textContent = String(combo);
        refs.rankSeal.dataset.rank = rank.code;
        refs.rankCode.textContent = rank.code;
        refs.rankSub.textContent = rank.sub;
        if (this._lastRankCode !== rank.code || combo % 10 === 0) {
          this._lastRankCode = rank.code;
          refs.rankSeal.classList.remove('is-pop');
          void refs.rankSeal.offsetWidth;
          refs.rankSeal.classList.add('is-pop');
        }
      } else {
        this._lastRankCode = '';
        refs.comboWrap.classList.add('is-hidden');
      }
    }

    // Boss HP & Posture Bar
    const boss = state.boss || run.boss || run.activeBoss || null;
    if (boss && !boss.dead && (boss.hp ?? 0) > 0) {
      refs.bossBar.classList.remove('is-hidden');
      const bHpPct = uiClamp(((boss.hp ?? 0) / Math.max(1, boss.maxHp ?? 1)) * 100, 0, 100);
      const bPosMax = Math.max(1, boss.maxPosture ?? 100);
      const bPosPct = uiClamp(((boss.posture ?? 0) / bPosMax) * 100, 0, 100);
      const isBroken = (boss.postureBrokenTimer ?? 0) > 0 || Boolean(boss.postureBroken);
      const phaseTxt = (boss.phase ?? 1) >= 3
        ? '叁阶段 · 修罗觉醒'
        : ((boss.phase ?? 1) >= 2 ? '贰阶段 · 破绽解放' : '壹阶段');
      const bossKey = `${boss.name}:${Math.round(bHpPct * 10)}:${Math.round(bPosPct * 10)}:${isBroken}:${phaseTxt}`;
      if (cache.bossKey !== bossKey) {
        cache.bossKey = bossKey;
        refs.bossName.textContent = boss.name || '幕主';
        refs.bossTitle.textContent = boss.title || '试炼主宰';
        refs.bossHpFill.style.width = `${bHpPct}%`;
        refs.bossPostureFill.style.width = `${isBroken ? 100 : bPosPct}%`;
        refs.bossPostureFill.classList.toggle('is-broken', isBroken);
        refs.bossPostureLabel.textContent = isBroken ? '架势崩溃 · 可处决' : '架势槽';
        refs.bossPostureLabel.classList.toggle('is-broken-label', isBroken);
        refs.bossPhaseLabel.textContent = phaseTxt;
      }
    } else if (cache.bossKey !== 'none') {
      cache.bossKey = 'none';
      refs.bossBar.classList.add('is-hidden');
    }

    // Active Perk & Relic Mini-Chips (rebuild only on change)
    const perks = uiGetRunPerkList(run);
    const relics = uiGetRunRelicList(run);
    const chipSig = perks.map((p) => `${p.perk.id}:${p.level}`).join(',') + '|' + relics.map((r) => r.id).join(',');
    if (cache.chipSig !== chipSig) {
      cache.chipSig = chipSig;
      this.tooltipData.clear();
      refs.perkChips.innerHTML = perks.map(({ perk, level }, idx) => {
        const school = SCHOOL_META[perk.school] || {};
        const key = `hud_perk_${idx}_${perk.id}`;
        const ascMeta = level > 3 ? ` · 破界 +${level - 3}` : '';
        this.tooltipData.set(key, {
          title: `${perk.name} Lv.${level}`,
          meta: `${school.name || perk.school} · ${RARITY_META[perk.rarity]?.name || '凡品'}${ascMeta}`,
          desc: uiFormatPerkLevelText(perk, level)
        });
        return uiRenderPerkChipHtml(perk, level, key);
      }).join('');

      refs.relicChips.innerHTML = relics.map((relic, idx) => {
        const key = `hud_relic_${idx}_${relic.id}`;
        this.tooltipData.set(key, {
          title: relic.name,
          meta: `遗物 · ${RARITY_META[relic.rarity]?.name || '奇珍'}`,
          desc: relic.detail || relic.summary
        });
        return `<span class="hk-mini-chip is-relic" data-tip-key="${key}">${uiEscapeHtml(relic.iconGlyph || '珍')}</span>`;
      }).join('');
    }
  }

  /* =========================================================
   * 5. PERK DRAFT (3-CHOICE)
   * ========================================================= */
  _getDraftChoices(payload) {
    const run = this._getRun();
    const raw = payload?.choices || run?.pendingPerkChoices || run?.perkDraft || [];
    const list = [];
    for (const item of raw) {
      if (!item) continue;
      if (item.perk) {
        const cur = uiGetRunPerkLevel(run, item.perk.id);
        const nextLevel = item.nextLevel ?? (cur + 1);
        list.push({
          perk: item.perk,
          nextLevel,
          isUpgrade: Boolean(item.isUpgrade ?? (cur > 0)),
          isAscend: Boolean(item.isAscend ?? (nextLevel > 3))
        });
      } else {
        const perk = typeof item === 'string' ? getPerkById(item) : (getPerkById(item.id) || item);
        if (perk) {
          const cur = uiGetRunPerkLevel(run, perk.id);
          const nextLevel = cur + 1;
          list.push({ perk, nextLevel, isUpgrade: cur > 0, isAscend: nextLevel > 3 });
        }
      }
    }
    return list;
  }

  _handlePickPerk(perkId) {
    this._playCardSelect();
    if (this.game?.runManager?.pickPerk) {
      this.game.runManager.pickPerk(perkId);
    } else if (this.game?.pickPerk) {
      this.game.pickPerk(perkId);
    }
  }

  _handleRerollPerks() {
    this._playUiClick();
    if (this.game?.runManager?.rerollPerks) {
      const res = this.game.runManager.rerollPerks();
      if (res === false || (res && res.ok === false)) {
        this.showToast(res?.reason || '逆命重铸次数已用尽', 'vermilion');
      }
    } else if (this.game?.rerollPerks) {
      this.game.rerollPerks();
    }
  }

  _renderPerkDraft() {
    this.tooltipData.clear();
    const run = this._getRun();
    const choices = this._getDraftChoices(this.currentPayload);
    const schoolCounts = uiSafeSchoolCounts(run);
    const rerollsLeft = run ? ((run.rerollsLeft ?? 0) + (run.freeRerolls ?? 0)) : (this.currentPayload?.rerollsLeft ?? 0);
    const silver = run?.silver ?? 0;
    const canReroll = rerollsLeft > 0 && (this.currentPayload?.allowReroll !== false);
    const isDojo = run?.mode === 'dojo';

    const cardsHtml = choices.map((entry, idx) => {
      const { perk, nextLevel, isUpgrade } = entry;
      const isAscend = Boolean(entry.isAscend || nextLevel > 3);
      const school = SCHOOL_META[perk.school] || { name: perk.school, color: '#336699', badge: '印' };
      const rarity = RARITY_META[perk.rarity] || { name: '凡品', color: '#475569' };
      const curLv = Math.max(0, nextLevel - 1);
      const curOwnedCount = schoolCounts[perk.school] || 0;
      const projected = isUpgrade ? curOwnedCount : curOwnedCount + 1;

      const pipHtml = [1, 2, 3, 4].map((step) => {
        const tierCls = step === 4 ? ' is-tier4' : '';
        if (step <= curOwnedCount) return `<span class="hk-res-pip is-filled${tierCls}"></span>`;
        if (!isUpgrade && step === projected) return `<span class="hk-res-pip is-preview${tierCls}"></span>`;
        return `<span class="hk-res-pip${tierCls}"></span>`;
      }).join('');

      let resHint = `共鸣 ${curOwnedCount}/4`;
      if (!isUpgrade && projected === 2) {
        resHint = '达成 2件共鸣';
      } else if (!isUpgrade && projected === 3) {
        resHint = '达成 3件极意';
      } else if (!isUpgrade && projected >= 4) {
        resHint = '达成 4件终极四相';
      } else if (curOwnedCount >= 4) {
        resHint = '已成 4件终极四相';
      } else if (curOwnedCount === 3) {
        resHint = '已成 3件极意 (3/4)';
      } else if (curOwnedCount === 2) {
        resHint = '已成 2件共鸣 (2/4)';
      }
      const resTipKey = `draft_res_${idx}_${perk.id}`;
      this.tooltipData.set(resTipKey, {
        title: `${school.name}流派共鸣 (${Math.min(projected, 4)}/4)`,
        meta: projected >= 4 ? '4件终极四相' : (projected >= 3 ? '3件极意' : (projected >= 2 ? '2件共鸣' : '2件共鸣 / 3件极意 / 4件终极四相')),
        desc: uiFormatSchoolResonanceTooltip(school)
      });

      const badgeHtml = isAscend
        ? `<span class="hk-tag is-ascended-tag">破界 +${nextLevel - 3} · 超凡</span>`
        : `<span class="hk-tag" style="color:${uiEscapeHtml(rarity.color)};border-color:${uiEscapeHtml(rarity.color)}55;">${uiEscapeHtml(rarity.name)}</span>`;

      const levelSubtitle = isAscend
        ? `破界突破 Lv.${curLv} -> Lv.${nextLevel}`
        : (isUpgrade ? `升阶 Lv.${curLv} -> Lv.${nextLevel}` : `新习得 · Lv.${nextLevel}`);

      return `
        <button class="hk-perk-card hk-sheen rarity-${uiEscapeHtml(perk.rarity || 'common')}${isAscend ? ' is-ascended' : ''}" data-pick-perk="${uiEscapeHtml(perk.id)}">
          <div class="hk-perk-top">
            <div class="hk-row">
              <span class="hk-tag" style="color:${uiEscapeHtml(school.color)};border-color:${uiEscapeHtml(school.color)}44;background:${uiEscapeHtml(school.bgTint || 'rgba(51,102,153,0.08)')};">
                ${uiEscapeHtml(school.name)}
              </span>
              ${badgeHtml}
            </div>
            <span class="hk-perk-key-badge">${idx + 1}</span>
          </div>
          <div class="hk-perk-head">
            <div class="hk-seal${isAscend ? ' is-gold' : ''}" style="${isAscend ? '' : `border-color:${uiEscapeHtml(school.color)};color:${uiEscapeHtml(school.color)};`}">
              ${uiEscapeHtml(perk.iconGlyph || school.badge || '印')}
            </div>
            <div>
              <div class="hk-perk-name">${uiEscapeHtml(perk.name)}</div>
              <div class="hk-soft" style="font-size:0.8em;${isAscend ? 'color:#a12f2f;font-weight:700;' : ''}">
                ${levelSubtitle}
              </div>
            </div>
          </div>
          <div class="hk-perk-summary">${uiEscapeHtml(perk.summary || '')}</div>
          <div class="hk-perk-diff">
            ${isUpgrade ? `<span class="hk-perk-diff-prev">当前：${uiEscapeHtml(uiFormatPerkLevelText(perk, curLv))}</span>` : ''}
            <span class="hk-perk-diff-next">${isAscend ? '破界：' : (isUpgrade ? '进阶：' : '效果：')}${uiEscapeHtml(uiFormatPerkLevelText(perk, nextLevel))}</span>
          </div>
          <div class="hk-perk-res-track" data-tip-key="${resTipKey}">
            <span>${uiEscapeHtml(resHint)}</span>
            <div class="hk-res-pips">${pipHtml}</div>
          </div>
        </button>
      `;
    }).join('');

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-indigo">悟</div>
              <div>
                <h2 class="hk-modal-title">${uiEscapeHtml(this.currentPayload?.title || '心法悟道')}</h2>
                <div class="hk-modal-subtitle">${uiEscapeHtml(this.currentPayload?.subtitle || '择一秘卷融入剑势，亦可按数字键 1 / 2 / 3 瞬选')}</div>
              </div>
            </div>
            <div class="hk-currency-pill"><span class="hk-currency-dot is-silver"></span>纹银 ${silver}</div>
          </div>
          <div class="hk-modal-body">
            ${choices.length > 0
              ? `<div class="hk-perk-grid">${cardsHtml}</div>`
              : '<div class="hk-empty-state">当前所有心法皆已修至圆满。</div>'
            }
          </div>
          <div class="hk-modal-footer">
            <span class="hk-soft hk-draft-kb-hint" style="font-size:0.84em;">快捷键：<span class="hk-kbd">1</span> <span class="hk-kbd">2</span> <span class="hk-kbd">3</span> 选取 · <span class="hk-kbd">R</span> 重随</span>
            <span class="hk-soft hk-draft-touch-hint" style="font-size:0.84em;">轻点卡牌选取心法</span>
            <div class="hk-row">
              ${isDojo
                ? '<button class="hk-btn hk-btn-ghost" data-action="close-draft">返回道场</button>'
                : `<button class="hk-btn" data-action="reroll-perks" ${canReroll ? '' : 'disabled'}>逆命重铸 (剩余 ${rerollsLeft} 次)</button>`
              }
              ${choices.length === 0
                ? '<button class="hk-btn hk-btn-primary" data-action="close-draft">继续</button>'
                : ''
              }
            </div>
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelectorAll('[data-pick-perk]').forEach((card) => {
      card.addEventListener('click', () => this._handlePickPerk(card.dataset.pickPerk));
    });

    const rerollBtn = this.screenLayer.querySelector('[data-action="reroll-perks"]');
    if (rerollBtn) {
      rerollBtn.addEventListener('click', () => this._handleRerollPerks());
    }

    const closeBtn = this.screenLayer.querySelector('[data-action="close-draft"]');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        this._playUiClick();
        if (this.game?.closeDraft) this.game.closeDraft();
        else this.showScreen('hud', { state: this.game?.state || run });
      });
    }
  }

  /* =========================================================
   * 5b. SHURA EDICT SELECTION (3-CHOICE)
   * ========================================================= */
  _getShuraEdictChoices(payload) {
    const run = this._getRun();
    const raw = payload?.choices || run?.shuraEdictChoices || [];
    const list = uiResolveEdictList(raw);
    if (list.length > 0) return list;
    return rollShuraEdictChoices(run?.activeEdicts || [], 3);
  }

  _handleSelectShuraEdict(edictId) {
    this._playCardSelect();
    if (this.game?.selectShuraEdict) {
      this.game.selectShuraEdict(edictId);
    } else if (this.game?.runManager?.applyShuraEdict) {
      this.game.runManager.applyShuraEdict(edictId);
    }
  }

  _renderShuraEdict() {
    const run = this._getRun();
    const shuraDepth = Math.max(1, Number(this.currentPayload?.shuraDepth ?? run?.shuraDepth ?? 1) || 1);
    const choices = this._getShuraEdictChoices(this.currentPayload);
    const silverMult = (1 + shuraDepth * 0.25).toFixed(2);
    const jadeBonus = shuraDepth * 8;

    const totalEdicts = Array.isArray(SHURA_EDICTS) && SHURA_EDICTS.length > 0 ? SHURA_EDICTS.length : 8;
    const cardsHtml = choices.map((ed, idx) => {
      const toneCls = uiGetEdictCardToneClasses(ed.id);
      const extraNote = ed.id === 'edict_relentless_tide'
        ? `赏金再 +20% · 玉魂 +${Math.round(shuraDepth * 3 + 4)}`
        : `纹银 x${silverMult} · 玉魂 +${jadeBonus}`;
      return `
        <button class="hk-shura-choice-card hk-sheen ${toneCls.card}" data-shura-edict="${uiEscapeHtml(ed.id)}">
          <div class="hk-perk-top">
            <div class="hk-row">
              <div class="hk-seal is-sm ${toneCls.seal}">${uiEscapeHtml(ed.glyph || '令')}</div>
              <div>
                <div class="hk-perk-name">${uiEscapeHtml(ed.title || ed.name)}</div>
                <div class="hk-soft" style="font-size:0.78em;">${uiEscapeHtml(extraNote)}</div>
              </div>
            </div>
            <span class="hk-perk-key-badge">${idx + 1}</span>
          </div>
          <div class="hk-shura-risk">压迫 · ${uiEscapeHtml(ed.risk || '')}</div>
          <div class="hk-shura-counter">破局 · ${uiEscapeHtml(ed.reward || '')}</div>
          <div class="hk-perk-summary">${uiEscapeHtml(ed.desc || '')}</div>
        </button>
      `;
    }).join('');

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-gold">令</div>
              <div>
                <h2 class="hk-modal-title">修罗律令 · S${shuraDepth}</h2>
                <div class="hk-modal-subtitle">择一修罗契令加诸本重天境，敌军变招与高额破局赏金同步生效</div>
              </div>
            </div>
            <div class="hk-row">
              <div class="hk-currency-pill"><span class="hk-currency-dot is-silver"></span>纹银 x${silverMult}</div>
              <div class="hk-currency-pill"><span class="hk-currency-dot is-jade"></span>玉魂 +${jadeBonus}</div>
            </div>
          </div>
          <div class="hk-modal-body">
            ${choices.length > 0
              ? `<div class="hk-shura-choice-grid">${cardsHtml}</div>`
              : '<div class="hk-empty-state">当前所有修罗律令皆已刻铭。</div>'
            }
          </div>
          <div class="hk-modal-footer">
            <span class="hk-soft hk-draft-kb-hint" style="font-size:0.84em;">快捷键：<span class="hk-kbd">1</span> <span class="hk-kbd">2</span> <span class="hk-kbd">3</span> 颁下律令</span>
            <span class="hk-soft hk-draft-touch-hint" style="font-size:0.84em;">轻点卡牌颁下律令</span>
            ${choices.length === 0
              ? '<button class="hk-btn hk-btn-primary" data-action="skip-edict">踏入修罗</button>'
              : `<span class="hk-tag is-vermilion">已铭 ${run?.activeEdicts?.length || 0} / ${totalEdicts}</span>`
            }
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelectorAll('[data-shura-edict]').forEach((card) => {
      card.addEventListener('click', () => this._handleSelectShuraEdict(card.dataset.shuraEdict));
    });

    const skipBtn = this.screenLayer.querySelector('[data-action="skip-edict"]');
    if (skipBtn) {
      skipBtn.addEventListener('click', () => {
        this._playUiClick();
        if (this.game?.openMap) this.game.openMap();
      });
    }
  }

  /* =========================================================
   * 6. TEAHOUSE (RESTING ROOM)
   * ========================================================= */
  _renderTeahouse() {
    const run = this._getRun();
    const player = run?.player || {};
    const upgradeable = uiGetRunPerkList(run).filter(({ level }) => level >= 1);
    if (!upgradeable.some(({ perk }) => perk.id === this.selectedHonePerkId)) {
      this.selectedHonePerkId = upgradeable[0]?.perk.id || null;
    }

    const options = this.currentPayload?.options || TEAHOUSE_OPTIONS;
    const cardsHtml = options.map((opt) => {
      const isHone = opt.id === 'hone_blade' || String(opt.id).includes('hone');
      const disabled = isHone && upgradeable.length === 0;
      const glyph = opt.id.includes('tea') ? '茶' : isHone ? '淬' : '静';
      const toneClass = opt.id.includes('tea') ? 'is-jade' : isHone ? 'is-gold' : 'is-indigo';

      const honePickerHtml = isHone
        ? (upgradeable.length > 0
            ? `<div class="hk-hone-picker">
                 ${upgradeable.map(({ perk, level }) => {
                   const isAsc = level >= 3;
                   const label = isAsc
                     ? `${perk.name} 破界至 Lv.${level + 1}`
                     : `${perk.name} Lv.${level} -> ${level + 1}`;
                   return `
                     <button type="button" class="hk-hone-chip ${isAsc ? 'is-ascended' : ''} ${perk.id === this.selectedHonePerkId ? 'is-active' : ''}"
                             data-hone-perk="${uiEscapeHtml(perk.id)}">
                       ${uiEscapeHtml(label)}
                     </button>
                   `;
                 }).join('')}
               </div>`
            : '<div class="hk-soft" style="font-size:0.82em;">暂无可淬炼的心法（需先习得至少一项心法）</div>')
        : '';

      return `
        <div class="hk-option-card hk-sheen">
          <div class="hk-row">
            <div class="hk-seal ${toneClass}">${glyph}</div>
            <div>
              <div class="hk-option-title">${uiEscapeHtml(opt.name || opt.label || opt.id)}</div>
              <div class="hk-soft" style="font-size:0.8em;">${uiEscapeHtml(opt.subtitle || '茶屋歇息')}</div>
            </div>
          </div>
          <div class="hk-option-desc">${uiEscapeHtml(opt.description || opt.summary || opt.detail || '')}</div>
          ${honePickerHtml}
          <div style="margin-top:auto;">
            <button class="hk-btn hk-btn-primary" style="width:100%;" data-teahouse-opt="${uiEscapeHtml(opt.id)}" ${disabled ? 'disabled' : ''}>
              选择此项
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-jade">茶</div>
              <div>
                <h2 class="hk-modal-title">白昼茶屋</h2>
                <div class="hk-modal-subtitle">暖阳映席，茶香暂歇。择一休整之道以续前程。</div>
              </div>
            </div>
            <div class="hk-currency-pill">气血 ${Math.ceil(player.hp ?? 0)} / ${Math.ceil(player.maxHp ?? 100)}</div>
          </div>
          <div class="hk-modal-body">
            <div class="hk-option-grid">${cardsHtml}</div>
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelectorAll('[data-hone-perk]').forEach((chip) => {
      chip.addEventListener('click', () => {
        this._playUiClick();
        this.selectedHonePerkId = chip.dataset.honePerk;
        this._renderTeahouse();
      });
    });

    this.screenLayer.querySelectorAll('[data-teahouse-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choiceId = btn.dataset.teahouseOpt;
        const isHone = choiceId === 'hone_blade' || choiceId.includes('hone');
        this.game?.audio?.playHeal?.();
        if (this.game?.runManager?.applyTeahouseChoice) {
          this.game.runManager.applyTeahouseChoice(choiceId, isHone ? this.selectedHonePerkId : undefined);
        } else if (this.game?.applyTeahouseChoice) {
          this.game.applyTeahouseChoice(choiceId, isHone ? this.selectedHonePerkId : undefined);
        }
      });
    });
  }

  /* =========================================================
   * 7. FORGE SHOP
   * ========================================================= */
  _renderShop() {
    const run = this._getRun();
    const inv = this.currentPayload?.inventory || this.currentPayload?.shop || run?.shopInventory || { perks: [], relics: [], healItem: null };
    const silver = run?.silver ?? 0;

    const perksHtml = (inv.perks || []).map((entry, idx) => {
      const perk = entry?.perk || getPerkById(entry?.id) || entry;
      const cost = entry?.cost ?? (perk?.rarity === 'legendary' ? 140 : perk?.rarity === 'rare' ? 95 : 65);
      const sold = Boolean(entry?.sold || entry?.bought);
      const school = SCHOOL_META[perk?.school] || {};
      const canBuy = !sold && silver >= cost;
      const curLv = uiGetRunPerkLevel(run, perk?.id);

      return `
        <div class="hk-shop-item ${sold ? 'is-sold' : ''}">
          <div class="hk-row" style="justify-content:space-between;">
            <span class="hk-tag" style="color:${uiEscapeHtml(school.color || '#336699')}">${uiEscapeHtml(school.name || '心法')}</span>
            <span class="hk-tag">${curLv > 0 ? `Lv.${curLv} -> ${curLv + 1}` : '新心法'}</span>
          </div>
          <div class="hk-row">
            <div class="hk-seal is-sm" style="border-color:${uiEscapeHtml(school.color || '#336699')};color:${uiEscapeHtml(school.color || '#336699')};">${uiEscapeHtml(perk?.iconGlyph || '印')}</div>
            <strong class="hk-serif">${uiEscapeHtml(perk?.name || '秘卷')}</strong>
          </div>
          <div class="hk-muted" style="font-size:0.84em;line-height:1.5;">${uiEscapeHtml(perk?.summary || '')}</div>
          <div style="margin-top:auto;">
            <button class="hk-btn hk-btn-gold hk-btn-sm" style="width:100%;" data-shop-cat="perk" data-shop-idx="${idx}" ${canBuy ? '' : 'disabled'}>
              ${sold ? '已购罄' : `${cost} 纹银购入`}
            </button>
          </div>
        </div>
      `;
    }).join('');

    const relicsHtml = (inv.relics || []).map((entry, idx) => {
      const relic = entry?.relic || getRelicById(entry?.id) || entry;
      const cost = entry?.cost ?? relic?.cost ?? 110;
      const sold = Boolean(entry?.sold || entry?.bought);
      const rarity = RARITY_META[relic?.rarity] || {};
      const canBuy = !sold && silver >= cost;

      return `
        <div class="hk-shop-item ${sold ? 'is-sold' : ''}">
          <div class="hk-row" style="justify-content:space-between;">
            <span class="hk-tag is-gold">遗物</span>
            <span class="hk-tag" style="color:${uiEscapeHtml(rarity.color || '#475569')}">${uiEscapeHtml(rarity.name || '奇珍')}</span>
          </div>
          <div class="hk-row">
            <div class="hk-seal is-sm is-gold">${uiEscapeHtml(relic?.iconGlyph || '珍')}</div>
            <strong class="hk-serif">${uiEscapeHtml(relic?.name || '遗物')}</strong>
          </div>
          <div class="hk-muted" style="font-size:0.84em;line-height:1.5;">${uiEscapeHtml(relic?.detail || relic?.summary || '')}</div>
          <div style="margin-top:auto;">
            <button class="hk-btn hk-btn-gold hk-btn-sm" style="width:100%;" data-shop-cat="relic" data-shop-idx="${idx}" ${canBuy ? '' : 'disabled'}>
              ${sold ? '已购罄' : `${cost} 纹银购入`}
            </button>
          </div>
        </div>
      `;
    }).join('');

    const heal = inv.healItem;
    const healHtml = heal
      ? `
        <div class="hk-shop-item ${heal.sold || heal.bought ? 'is-sold' : ''}">
          <div class="hk-row">
            <div class="hk-seal is-sm is-jade">膳</div>
            <div>
              <strong class="hk-serif">${uiEscapeHtml(heal.name || '白玉饭团')}</strong>
              <div class="hk-muted" style="font-size:0.82em;">恢复 ${Math.round((heal.healPct ?? 0.35) * 100)}% 最大气血</div>
            </div>
          </div>
          <button class="hk-btn hk-btn-sm" data-shop-cat="heal" data-shop-idx="0" ${(!heal.sold && !heal.bought && silver >= (heal.cost ?? 40)) ? '' : 'disabled'}>
            ${(heal.sold || heal.bought) ? '已食用' : `${heal.cost ?? 40} 纹银购入`}
          </button>
        </div>
      `
      : '';

    const token = inv.rerollTokenItem;
    const tokenHtml = token
      ? `
        <div class="hk-shop-item ${token.sold || token.bought ? 'is-sold' : ''}">
          <div class="hk-row">
            <div class="hk-seal is-sm is-indigo">签</div>
            <div>
              <strong class="hk-serif">${uiEscapeHtml(token.name || '逆命签')}</strong>
              <div class="hk-muted" style="font-size:0.82em;">${uiEscapeHtml(token.summary || `心法重铸次数 +${token.rerollGain || 1}`)}</div>
            </div>
          </div>
          <button class="hk-btn hk-btn-sm" data-shop-cat="rerollToken" data-shop-idx="0" ${(!token.sold && !token.bought && silver >= (token.cost ?? 45)) ? '' : 'disabled'}>
            ${(token.sold || token.bought) ? '已购罄' : `${token.cost ?? 45} 纹银购入`}
          </button>
        </div>
      `
      : '';

    const forgeStacksMap = run?.forgeStacks || {};
    const forgeHtml = (inv.forgeItems || []).map((entry, idx) => {
      if (!entry) return '';
      const id = entry.id || entry.key || `forge_${idx}`;
      const name = entry.name || '神锻淬玉';
      const glyph = entry.iconGlyph || entry.glyph || '淬';
      const rawStacks = entry.stacks ?? entry.count ?? entry.boughtCount ?? forgeStacksMap[id] ?? 0;
      const stacks = Math.max(0, Number(typeof rawStacks === 'object' ? (rawStacks?.stacks ?? rawStacks?.count ?? 0) : rawStacks) || 0);
      const cost = Math.max(0, Number(entry.cost ?? entry.price ?? 80) || 0);
      const desc = entry.summary || entry.desc || entry.description || entry.detail || '可无限叠加淬炼，持续突破战力上限。';
      const canBuy = !entry.sold && silver >= cost;

      return `
        <div class="hk-shop-item is-forge-item">
          <div class="hk-row" style="justify-content:space-between;">
            <span class="hk-tag is-ascended-tag">无限淬炼</span>
            <span class="hk-tag is-gold">已淬炼 ×${stacks}</span>
          </div>
          <div class="hk-row">
            <div class="hk-seal is-sm is-gold">${uiEscapeHtml(glyph)}</div>
            <strong class="hk-serif">${uiEscapeHtml(name)}</strong>
          </div>
          <div class="hk-muted" style="font-size:0.84em;line-height:1.5;">${uiEscapeHtml(desc)}</div>
          <div style="margin-top:auto;">
            <button class="hk-btn hk-btn-gold hk-btn-sm" style="width:100%;" data-shop-cat="forge" data-shop-idx="${idx}" ${canBuy ? '' : 'disabled'}>
              ${cost} 纹银淬炼
            </button>
          </div>
        </div>
      `;
    }).join('');

    const suppliesHtml = healHtml + tokenHtml;
    const rerollCost = inv.rerollCost ?? 35;

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal is-wide">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-gold">锻</div>
              <div>
                <h2 class="hk-modal-title">白昼锻肆</h2>
                <div class="hk-modal-subtitle">以纹银购置秘卷、遗物、神锻淬玉与干粮补给</div>
              </div>
            </div>
            <div class="hk-currency-pill"><span class="hk-currency-dot is-silver"></span>纹银 ${silver}</div>
          </div>
          <div class="hk-modal-body">
            ${perksHtml ? `<div class="hk-shop-section"><div class="hk-shop-section-title">心法秘卷</div><div class="hk-shop-grid">${perksHtml}</div></div>` : ''}
            ${forgeHtml ? `<div class="hk-shop-section"><div class="hk-shop-section-title">神锻淬玉 · 无限突破</div><div class="hk-shop-grid">${forgeHtml}</div></div>` : ''}
            ${relicsHtml ? `<div class="hk-shop-section"><div class="hk-shop-section-title">传世遗物</div><div class="hk-shop-grid">${relicsHtml}</div></div>` : ''}
            ${suppliesHtml ? `<div class="hk-shop-section"><div class="hk-shop-section-title">行旅补给</div><div class="hk-shop-grid">${suppliesHtml}</div></div>` : ''}
          </div>
          <div class="hk-modal-footer">
            <button class="hk-btn" data-action="shop-reroll" ${(this.game?.runManager?.rerollShop && silver >= rerollCost) ? '' : 'disabled'} style="${this.game?.runManager?.rerollShop ? '' : 'display:none;'}">
              刷新货摊 (${rerollCost} 银)
            </button>
            <button class="hk-btn hk-btn-primary" data-action="shop-leave">收刃离肆</button>
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelectorAll('[data-shop-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.shopCat;
        const idx = Number(btn.dataset.shopIdx);
        this.game?.audio?.playCoin?.();
        if (this.game?.runManager?.buyShopItem) {
          const res = this.game.runManager.buyShopItem(cat, idx);
          if (res === false || (res && res.ok === false)) {
            this.showToast(res?.reason || '购买失败', 'vermilion');
            return;
          }
          if (this.currentScreen === 'shop') this._renderShop();
        } else if (this.game?.buyShopItem) {
          this.game.buyShopItem(cat, idx);
          if (this.currentScreen === 'shop') this._renderShop();
        }
      });
    });

    const rerollBtn = this.screenLayer.querySelector('[data-action="shop-reroll"]');
    if (rerollBtn) {
      rerollBtn.addEventListener('click', () => {
        this._playUiClick();
        if (this.game?.runManager?.rerollShop) {
          this.game.runManager.rerollShop();
          if (this.currentScreen === 'shop') this._renderShop();
        }
      });
    }

    this.screenLayer.querySelector('[data-action="shop-leave"]').addEventListener('click', () => {
      this._playUiClick();
      if (this.game?.runManager?.leaveShop) this.game.runManager.leaveShop();
      else if (this.game?.openMap) this.game.openMap();
      else this.showScreen('map', { run: this._getRun() });
    });
  }

  /* =========================================================
   * 8. WHITE FOX SHRINE EVENT
   * ========================================================= */
  _renderShrine() {
    const run = this._getRun();
    const evt = this.currentPayload?.event || run?.currentEvent || null;

    if (this.shrineResultText) {
      this.screenLayer.innerHTML = `
        <div class="hk-screen-backdrop">
          <div class="hk-modal is-narrow">
            <div class="hk-modal-header">
              <div class="hk-modal-title-group">
                <div class="hk-seal is-indigo">狐</div>
                <div>
                  <h2 class="hk-modal-title">${uiEscapeHtml(evt?.title || '白狐神祠')}</h2>
                  <div class="hk-modal-subtitle">神明回响</div>
                </div>
              </div>
            </div>
            <div class="hk-modal-body">
              <div class="hk-shrine-narrative">${uiEscapeHtml(this.shrineResultText)}</div>
            </div>
            <div class="hk-modal-footer" style="justify-content:flex-end;">
              <button class="hk-btn hk-btn-primary" data-action="shrine-done">拜谢离去</button>
            </div>
          </div>
        </div>
      `;
      this.screenLayer.querySelector('[data-action="shrine-done"]').addEventListener('click', () => {
        this._playUiClick();
        this.shrineResultText = null;
        if (this.game?.runManager?.leaveShrine) this.game.runManager.leaveShrine();
        else if (this.game?.openMap) this.game.openMap();
        else this.showScreen('map', { run: this._getRun() });
      });
      return;
    }

    const choicesHtml = (evt?.choices || []).map((choice) => {
      let enabled = true;
      if (typeof choice.canSelect === 'function') {
        try { enabled = Boolean(choice.canSelect(run)); } catch (_err) { enabled = true; }
      }
      return `
        <button class="hk-shrine-choice hk-sheen" data-shrine-choice="${uiEscapeHtml(choice.id)}" ${enabled ? '' : 'disabled'}>
          <div>
            <div class="hk-shrine-choice-label">${uiEscapeHtml(choice.label)}</div>
            <div class="hk-shrine-choice-preview">${uiEscapeHtml(choice.preview || '')}</div>
          </div>
          <span class="hk-tag ${enabled ? 'is-indigo' : ''}">${enabled ? '抉择' : '未满足'}</span>
        </button>
      `;
    }).join('');

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal is-narrow">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-indigo">狐</div>
              <div>
                <h2 class="hk-modal-title">${uiEscapeHtml(evt?.title || '白狐神祠')}</h2>
                <div class="hk-modal-subtitle">${uiEscapeHtml(evt?.subtitle || '风过鸟居，铃声微颤')}</div>
              </div>
            </div>
          </div>
          <div class="hk-modal-body">
            <div class="hk-shrine-narrative">${uiEscapeHtml(evt?.narrative || '朱漆鸟居下，一尊覆着残樱的白狐石像静静凝望来人。')}</div>
            <div class="hk-shrine-choices">${choicesHtml}</div>
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelectorAll('[data-shrine-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.shrineChoice;
        this.game?.audio?.playShrineChime?.();
        let res = null;
        if (this.game?.runManager?.chooseShrineOption) {
          res = this.game.runManager.chooseShrineOption(cid);
        } else if (this.game?.chooseShrineOption) {
          res = this.game.chooseShrineOption(cid);
        }
        const msg = typeof res === 'string' ? res : (res?.resultText || res?.message || res?.text || '');
        if (msg && this.currentScreen === 'shrine') {
          this.shrineResultText = msg;
          this.showToast('狐祠赐福已生效', 'indigo');
          this._renderShrine();
        }
      });
    });
  }

  /* =========================================================
   * 9. SWORD HEART STELE (META PROGRESSION)
   * ========================================================= */
  _renderStele() {
    const save = this._getSave();
    const upgrades = save.upgrades || {};
    const souls = save.jadeSouls || 0;

    const cardsHtml = META_UPGRADES.map((up) => {
      const curLv = upgrades[up.id] || 0;
      const maxLv = up.maxLevel ?? up.maxLv ?? 5;
      const isMax = curLv >= maxLv;
      const cost = isMax ? 0 : getUpgradeCost(up.id, curLv);
      const canBuy = !isMax && souls >= cost;

      const pips = Array.from({ length: maxLv })
        .map((_, idx) => `<span class="hk-level-pip ${idx < curLv ? 'is-active' : ''}"></span>`)
        .join('');

      const preview = typeof up.effectText === 'function'
        ? (curLv === 0
            ? `下一级：${up.effectText(1)}`
            : (isMax
                ? `当前：${up.effectText(curLv)}`
                : `当前：${up.effectText(curLv)} → 下一级：${up.effectText(curLv + 1)}`))
        : '';

      return `
        <div class="hk-stele-card hk-sheen">
          <div class="hk-row" style="justify-content:space-between;">
            <div class="hk-row">
              <div class="hk-seal is-sm is-jade">${uiEscapeHtml(up.iconGlyph || (up.name ? up.name.charAt(0) : '心'))}</div>
              <div>
                <div class="hk-serif" style="font-weight:700;font-size:1.08em;">${uiEscapeHtml(up.name)}</div>
                <div class="hk-soft" style="font-size:0.78em;">等级 ${curLv} / ${maxLv}</div>
              </div>
            </div>
            ${isMax ? '<span class="hk-tag is-jade">已圆满</span>' : ''}
          </div>
          <div class="hk-level-pips">${pips}</div>
          <div class="hk-muted" style="font-size:0.86em;line-height:1.55;">${uiEscapeHtml(up.summary || '')}</div>
          ${preview ? `<div class="hk-stele-preview">${uiEscapeHtml(preview)}</div>` : ''}
          <div style="margin-top:auto;">
            <button class="hk-btn ${canBuy ? 'hk-btn-indigo' : ''} hk-btn-sm" style="width:100%;" data-buy-stele="${uiEscapeHtml(up.id)}" ${canBuy ? '' : 'disabled'}>
              ${isMax ? '修为已满' : `凝炼 (${cost} 玉魂)`}
            </button>
          </div>
        </div>
      `;
    }).join('');

    const totalInvested = Object.values(upgrades).reduce((acc, v) => acc + (Number(v) || 0), 0);

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-jade">碑</div>
              <div>
                <h2 class="hk-modal-title">剑心碑</h2>
                <div class="hk-modal-subtitle">以历战凝聚之玉魂砥砺根基，可随时免费重铸洗点</div>
              </div>
            </div>
            <div class="hk-row">
              <div class="hk-currency-pill"><span class="hk-currency-dot is-jade"></span>玉魂 ${souls}</div>
              <button class="hk-icon-btn" data-action="close-stele" title="关闭">${UI_SVG_ICONS.close}</button>
            </div>
          </div>
          <div class="hk-modal-body">
            <div class="hk-stele-grid${META_UPGRADES.length >= 8 ? ' is-eight' : ''}">${cardsHtml}</div>
          </div>
          <div class="hk-modal-footer">
            <button class="hk-btn hk-btn-ghost" data-action="refund-stele" ${totalInvested > 0 ? '' : 'disabled'}>免费重铸返还玉魂</button>
            <button class="hk-btn hk-btn-primary" data-action="close-stele">返回</button>
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelectorAll('[data-buy-stele]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = buyMetaUpgrade(this._getSave(), btn.dataset.buyStele);
        if (res && res.ok) {
          if (this.game) this.game.save = res.save;
          saveData(res.save);
          this._playCardSelect();
          this.showToast('剑心精进一层', 'jade');
          this._renderStele();
        } else {
          this.showToast(res?.reason || '玉魂不足', 'vermilion');
        }
      });
    });

    this.screenLayer.querySelector('[data-action="refund-stele"]').addEventListener('click', () => {
      const res = refundMetaUpgrades(this._getSave());
      if (res && res.save) {
        if (this.game) this.game.save = res.save;
        saveData(res.save);
        this._playUiClick();
        this.showToast(`已返还 ${res.refunded || 0} 玉魂`, 'gold');
        this._renderStele();
      }
    });

    this.screenLayer.querySelectorAll('[data-action="close-stele"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._playUiClick();
        this.showScreen('title');
      });
    });
  }

  /* =========================================================
   * 10. BESTIARY & CODEX
   * ========================================================= */
  _renderCodex() {
    const save = this._getSave();
    const defeatedMap = save.defeatedEnemies || {};
    const discoveredPerks = new Set(save.discoveredPerks || []);
    const discoveredRelics = new Set(save.discoveredRelics || []);

    let bodyHtml = '';

    if (this.codexTab === 'enemies') {
      const raw = this.game?.getBestiaryData?.() || {};
      const enemiesArr = Array.isArray(raw.enemies)
        ? raw.enemies
        : Object.entries(raw.enemies || {}).map(([key, val]) => ({ id: key, ...val }));
      const bossesArr = Array.isArray(raw.bosses)
        ? raw.bosses
        : Object.entries(raw.bosses || {}).map(([key, val]) => ({ id: key, ...val }));

      const renderEntry = (entry, isBoss) => {
        const key = entry.id || entry.type || '';
        const kills = defeatedMap[key] || 0;
        return `
          <div class="hk-codex-card ${isBoss ? 'is-boss' : ''}">
            <div class="hk-row" style="justify-content:space-between;">
              <div class="hk-row">
                <div class="hk-seal is-sm ${isBoss ? '' : 'is-indigo'}">${uiEscapeHtml(entry.iconGlyph || (entry.name ? entry.name.charAt(0) : '敌'))}</div>
                <div>
                  <strong class="hk-serif">${uiEscapeHtml(entry.name || key)}</strong>
                  <div class="hk-soft" style="font-size:0.76em;">${uiEscapeHtml(entry.title || (isBoss ? '幕主' : '敌众'))}</div>
                </div>
              </div>
              <span class="hk-tag ${isBoss ? 'is-vermilion' : ''}">讨伐 ${kills}</span>
            </div>
            <div class="hk-muted" style="font-size:0.83em;line-height:1.5;">${uiEscapeHtml(entry.lore || entry.description || '')}</div>
            ${(entry.tip || entry.parryTip)
              ? `<div style="font-size:0.8em;color:#2c7a62;background:rgba(44,122,98,0.08);padding:6px 9px;border-radius:8px;">破招要领：${uiEscapeHtml(entry.parryTip || entry.tip)}</div>`
              : ''
            }
          </div>
        `;
      };

      const bossSection = bossesArr.length
        ? `<div class="hk-shop-section"><div class="hk-shop-section-title">三幕主宰 (${bossesArr.length})</div><div class="hk-codex-grid">${bossesArr.map((b) => renderEntry(b, true)).join('')}</div></div>`
        : '';
      const enemySection = enemiesArr.length
        ? `<div class="hk-shop-section"><div class="hk-shop-section-title">诸般敌众 (${enemiesArr.length})</div><div class="hk-codex-grid">${enemiesArr.map((e) => renderEntry(e, false)).join('')}</div></div>`
        : '<div class="hk-empty-state">尚未载入敌众图鉴数据。</div>';
      bodyHtml = bossSection + enemySection;
    } else if (this.codexTab === 'perks') {
      const filters = [
        `<button class="hk-tab ${this.codexSchoolFilter === 'all' ? 'is-active' : ''}" data-school-filter="all">全部 (${PERKS.length})</button>`,
        ...UI_SCHOOL_ORDER.map((sid) => {
          const sm = SCHOOL_META[sid];
          return `<button class="hk-tab ${this.codexSchoolFilter === sid ? 'is-active' : ''}" data-school-filter="${sid}">${uiEscapeHtml(sm?.name || sid)}</button>`;
        })
      ].join('');

      const list = this.codexSchoolFilter === 'all'
        ? PERKS
        : PERKS.filter((p) => p.school === this.codexSchoolFilter);

      bodyHtml = `
        <div class="hk-tabs">${filters}</div>
        <div class="hk-codex-grid">
          ${list.map((perk) => {
            const seen = discoveredPerks.has(perk.id);
            const school = SCHOOL_META[perk.school] || {};
            const rarity = RARITY_META[perk.rarity] || {};
            return `
              <div class="hk-codex-card ${seen ? '' : 'is-undiscovered'}">
                <div class="hk-row" style="justify-content:space-between;">
                  <div class="hk-row">
                    <div class="hk-seal is-sm" style="border-color:${uiEscapeHtml(school.color || '#336699')};color:${uiEscapeHtml(school.color || '#336699')};">${uiEscapeHtml(perk.iconGlyph || '印')}</div>
                    <strong class="hk-serif">${uiEscapeHtml(perk.name)}</strong>
                  </div>
                  <span class="hk-tag" style="color:${uiEscapeHtml(rarity.color || '#475569')}">${uiEscapeHtml(rarity.name || '凡品')}</span>
                </div>
                <div class="hk-muted" style="font-size:0.83em;">${uiEscapeHtml(perk.summary)}</div>
                <div class="hk-soft" style="font-size:0.78em;">
                  ${seen ? `Lv.1：${uiEscapeHtml(uiFormatPerkLevelText(perk, 1))}` : '尚未在征途中悟得'}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (this.codexTab === 'affixes') {
      const uniqueAffixes = Object.values(ELITE_AFFIX_META || {}).filter((af) => af && !af.aliasOf);
      const schoolResHtml = UI_SCHOOL_ORDER.map((sid) => {
        const sm = SCHOOL_META[sid];
        if (!sm) return '';
        const r2 = uiFormatResonanceDesc(sm.resonance2);
        const r3 = uiFormatResonanceDesc(sm.resonance3);
        const r4 = uiFormatResonanceDesc(sm.resonance4);
        return `
          <div class="hk-codex-card">
            <div class="hk-row">
              <div class="hk-seal is-sm" style="border-color:${uiEscapeHtml(sm.color || '#336699')};color:${uiEscapeHtml(sm.color || '#336699')};">${uiEscapeHtml(sm.badge || '流')}</div>
              <strong class="hk-serif">${uiEscapeHtml(sm.name || sid)}</strong>
            </div>
            ${r2 ? `<div class="hk-muted" style="font-size:0.8em;"><strong>2件共鸣：</strong>${uiEscapeHtml(r2)}</div>` : ''}
            ${r3 ? `<div class="hk-muted" style="font-size:0.8em;"><strong>3件极意：</strong>${uiEscapeHtml(r3)}</div>` : ''}
            ${r4 ? `<div class="hk-res-item is-tier4" style="font-size:0.8em;"><strong>4件终极四相：</strong>${uiEscapeHtml(r4)}</div>` : ''}
          </div>
        `;
      }).join('');

      const affixCardsHtml = uniqueAffixes.map((af) => `
        <div class="hk-codex-card">
          <div class="hk-row" style="justify-content:space-between;">
            <div class="hk-row">
              <div class="hk-seal is-sm" style="border-color:${uiEscapeHtml(af.color || '#dc4a4a')};color:${uiEscapeHtml(af.color || '#dc4a4a')};">${uiEscapeHtml(af.glyph || '煞')}</div>
              <strong class="hk-serif">${uiEscapeHtml(af.name || af.id)}</strong>
            </div>
            <span class="hk-tag" style="color:${uiEscapeHtml(af.color || '#dc4a4a')};border-color:${uiEscapeHtml(af.color || '#dc4a4a')}44;background:${uiEscapeHtml(af.bgTint || 'rgba(214,69,69,0.08)')};">词缀</span>
          </div>
          <div class="hk-muted" style="font-size:0.82em;line-height:1.5;">${uiEscapeHtml(af.shortDesc || '')}</div>
          ${af.counterplay ? `<div style="font-size:0.79em;color:#2c7a62;background:rgba(44,122,98,0.08);padding:5px 8px;border-radius:8px;">破招要领：${uiEscapeHtml(af.counterplay)}</div>` : ''}
        </div>
      `).join('');

      bodyHtml = `
        <div class="hk-shop-section">
          <div class="hk-shop-section-title">流派共鸣 · 二/三/四相 (${UI_SCHOOL_ORDER.length})</div>
          <div class="hk-codex-grid">${schoolResHtml}</div>
        </div>
        <div class="hk-shop-section">
          <div class="hk-shop-section-title">修罗精锐词缀 (${uniqueAffixes.length})</div>
          <div class="hk-codex-grid">${affixCardsHtml}</div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="hk-codex-grid">
          ${RELICS.map((relic) => {
            const seen = discoveredRelics.has(relic.id);
            const rarity = RARITY_META[relic.rarity] || {};
            return `
              <div class="hk-codex-card ${seen ? '' : 'is-undiscovered'}">
                <div class="hk-row" style="justify-content:space-between;">
                  <div class="hk-row">
                    <div class="hk-seal is-sm is-gold">${uiEscapeHtml(relic.iconGlyph || '珍')}</div>
                    <strong class="hk-serif">${uiEscapeHtml(relic.name)}</strong>
                  </div>
                  <span class="hk-tag" style="color:${uiEscapeHtml(rarity.color || '#475569')}">${uiEscapeHtml(rarity.name || '奇珍')}</span>
                </div>
                <div class="hk-muted" style="font-size:0.83em;">${uiEscapeHtml(relic.detail || relic.summary)}</div>
                <div class="hk-soft" style="font-size:0.78em;">锻肆参考价：${relic.cost ?? 0} 纹银 · ${seen ? '已收录' : '未收录'}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal is-wide">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-indigo">录</div>
              <div>
                <h2 class="hk-modal-title">百物图鉴</h2>
                <div class="hk-modal-subtitle">
                  心法收录 ${discoveredPerks.size}/${PERKS.length} · 遗物收录 ${discoveredRelics.size}/${RELICS.length} · 律令 ${SHURA_EDICTS?.length || 0} 条
                </div>
              </div>
            </div>
            <button class="hk-icon-btn" data-action="close-codex" title="关闭">${UI_SVG_ICONS.close}</button>
          </div>
          <div class="hk-modal-body">
            <div class="hk-tabs">
              <button class="hk-tab ${this.codexTab === 'enemies' ? 'is-active' : ''}" data-codex-tab="enemies">敌酋与幕主</button>
              <button class="hk-tab ${this.codexTab === 'perks' ? 'is-active' : ''}" data-codex-tab="perks">心法 (${PERKS.length})</button>
              <button class="hk-tab ${this.codexTab === 'relics' ? 'is-active' : ''}" data-codex-tab="relics">遗物 (${RELICS.length})</button>
              <button class="hk-tab ${this.codexTab === 'affixes' ? 'is-active' : ''}" data-codex-tab="affixes">共鸣与词缀</button>
            </div>
            ${bodyHtml}
          </div>
          <div class="hk-modal-footer" style="justify-content:flex-end;">
            <button class="hk-btn hk-btn-primary" data-action="close-codex">合上书卷</button>
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelectorAll('[data-codex-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._playUiClick();
        this.codexTab = btn.dataset.codexTab;
        this._renderCodex();
      });
    });

    this.screenLayer.querySelectorAll('[data-school-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._playUiClick();
        this.codexSchoolFilter = btn.dataset.schoolFilter;
        this._renderCodex();
      });
    });

    this.screenLayer.querySelectorAll('[data-action="close-codex"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._playUiClick();
        this.showScreen('title');
      });
    });
  }

  /* =========================================================
   * 11. PAUSE / SETTINGS / CUSTOM PNG SPRITE LOADER
   * ========================================================= */
  _renderPause() {
    const save = this._getSave();
    const settings = save.settings || { muted: false, masterVol: 0.75, bgmVol: 0.45, screenShake: 1.0, showHints: true, touchControlsMode: 'auto', joystickMode: 'dynamic', keybindPreset: 'modern' };
    const touchMode = settings.touchControlsMode || 'auto';
    const joystickMode = settings.joystickMode === 'fixed' ? 'fixed' : 'dynamic';
    const keybindPreset = settings.keybindPreset === 'classic' ? 'classic' : 'modern';
    const fromTitle = this.pauseOrigin === 'title';
    const run = this._getRun();
    const activeShuraDepth = !fromTitle ? Math.max(0, Number(run?.shuraDepth || 0)) : 0;
    const activeEdicts = activeShuraDepth >= 1 ? uiResolveEdictList(run?.activeEdicts) : [];

    const slotsHtml = UI_SPRITE_SLOTS.map((slot) => {
      const loaded = Boolean(uiGetSpriteSlotValue(slot.key));
      const previewUrl = this.spritePreviews[slot.key];
      const safeId = slot.key.replace(/\./g, '_');

      return `
        <div class="hk-sprite-slot">
          <div class="hk-sprite-thumb">
            ${previewUrl
              ? `<img src="${uiEscapeHtml(previewUrl)}" alt="${uiEscapeHtml(slot.label)}" />`
              : `<span>${uiEscapeHtml(slot.glyph)}</span>`
            }
          </div>
          <div class="hk-sprite-info">
            <div class="hk-sprite-name">${uiEscapeHtml(slot.label)}</div>
            <div class="hk-sprite-status ${loaded ? 'is-loaded' : ''}">${loaded ? '已挂载透明PNG' : `${slot.group} · 默认矢量`}</div>
          </div>
          <div class="hk-sprite-actions">
            <label class="hk-file-label" for="hk-file-${safeId}">载入</label>
            <input class="hk-file-input" type="file" accept="image/png,image/webp,image/svg+xml" id="hk-file-${safeId}" data-sprite-slot="${uiEscapeHtml(slot.key)}" />
            ${loaded ? `<button class="hk-btn hk-btn-ghost hk-btn-sm" style="padding:3px 7px;font-size:0.72em;" data-clear-sprite="${uiEscapeHtml(slot.key)}">重置</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal is-wide">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-indigo">${fromTitle ? '设' : '息'}</div>
              <div>
                <h2 class="hk-modal-title">${fromTitle ? '设置与自定义贴图' : '暂歇 · 调整与贴图'}</h2>
                <div class="hk-modal-subtitle">音量、震屏强度及本地透明 PNG 角色/武器/敌人贴图热替换</div>
              </div>
            </div>
            <button class="hk-icon-btn" data-action="pause-resume" title="返回">${UI_SVG_ICONS.close}</button>
          </div>
          <div class="hk-modal-body">
            <div class="hk-settings-layout">
              <div class="hk-settings-panel">
                <div class="hk-sidebar-section-title">音画与手感</div>
                <div class="hk-slider-row">
                  <div class="hk-slider-label"><span>主音量</span><span id="val-master-vol">${Math.round((settings.masterVol ?? 0.75) * 100)}%</span></div>
                  <input class="hk-range" type="range" min="0" max="100" value="${Math.round((settings.masterVol ?? 0.75) * 100)}" id="rng-master-vol" />
                </div>
                <div class="hk-slider-row">
                  <div class="hk-slider-label"><span>古琴背景乐音量</span><span id="val-bgm-vol">${Math.round((settings.bgmVol ?? 0.45) * 100)}%</span></div>
                  <input class="hk-range" type="range" min="0" max="100" value="${Math.round((settings.bgmVol ?? 0.45) * 100)}" id="rng-bgm-vol" />
                </div>
                <div class="hk-slider-row">
                  <div class="hk-slider-label"><span>刀锋震屏强度</span><span id="val-shake">${Math.round(uiClamp(settings.screenShake ?? 1, 0, 1) * 100)}%</span></div>
                  <input class="hk-range" type="range" min="0" max="100" value="${Math.round(uiClamp(settings.screenShake ?? 1, 0, 1) * 100)}" id="rng-shake" />
                </div>
                <label class="hk-toggle-row">
                  <span>全局静音 (M)</span>
                  <input type="checkbox" id="chk-muted" ${settings.muted ? 'checked' : ''} />
                </label>
                <label class="hk-toggle-row">
                  <span>显示底部按键提示</span>
                  <input type="checkbox" id="chk-hints" ${settings.showHints !== false ? 'checked' : ''} />
                </label>
                <div class="hk-touch-setting-row">
                  <span>触控摇杆与按键</span>
                  <div class="hk-segmented" role="group" aria-label="触控摇杆与按键模式">
                    <button type="button" class="hk-seg-btn ${touchMode === 'auto' ? 'is-active' : ''}" data-touch-mode="auto" aria-pressed="${touchMode === 'auto' ? 'true' : 'false'}">自动</button>
                    <button type="button" class="hk-seg-btn ${touchMode === 'on' ? 'is-active' : ''}" data-touch-mode="on" aria-pressed="${touchMode === 'on' ? 'true' : 'false'}">始终开启</button>
                    <button type="button" class="hk-seg-btn ${touchMode === 'off' ? 'is-active' : ''}" data-touch-mode="off" aria-pressed="${touchMode === 'off' ? 'true' : 'false'}">关闭</button>
                  </div>
                </div>
                <div class="hk-touch-setting-row">
                  <span>虚拟摇杆</span>
                  <div class="hk-segmented is-two" role="group" aria-label="虚拟摇杆定位方式">
                    <button type="button" class="hk-seg-btn ${joystickMode === 'dynamic' ? 'is-active' : ''}" data-joystick-mode="dynamic" aria-pressed="${joystickMode === 'dynamic' ? 'true' : 'false'}">动态跟随</button>
                    <button type="button" class="hk-seg-btn ${joystickMode === 'fixed' ? 'is-active' : ''}" data-joystick-mode="fixed" aria-pressed="${joystickMode === 'fixed' ? 'true' : 'false'}">固定左下</button>
                  </div>
                </div>
                <div class="hk-touch-setting-row">
                  <span>操刀键位预设</span>
                  <div class="hk-segmented is-two" role="group" aria-label="操刀键位预设">
                    <button type="button" class="hk-seg-btn ${keybindPreset === 'modern' ? 'is-active' : ''}" data-keybind-preset="modern" aria-pressed="${keybindPreset === 'modern' ? 'true' : 'false'}">现代标准 (Space 闪避)</button>
                    <button type="button" class="hk-seg-btn ${keybindPreset === 'classic' ? 'is-active' : ''}" data-keybind-preset="classic" aria-pressed="${keybindPreset === 'classic' ? 'true' : 'false'}">经典原版 (Space 居合)</button>
                  </div>
                </div>
                <div id="pause-keybind-legend" style="padding-top:6px;border-top:1px solid rgba(30,41,59,0.08);font-size:0.84em;color:var(--ink-muted);line-height:1.8;">
                  ${uiRenderPauseLegendHtml(keybindPreset)}
                </div>
                ${activeShuraDepth >= 1
                  ? `<div style="padding-top:8px;border-top:1px solid rgba(30,41,59,0.08);display:flex;flex-direction:column;gap:6px;">
                       <div class="hk-sidebar-section-title" style="margin:0;">当前修罗 · S${activeShuraDepth}</div>
                       <div class="hk-chip-row">
                         ${activeEdicts.length > 0
                           ? activeEdicts.map((ed) => {
                               const cls = uiGetEdictChipClass(ed.id);
                               return `<span class="hk-shura-edict-chip ${cls}" title="${uiEscapeHtml(ed.desc || ed.risk || '')}">${uiEscapeHtml(ed.title || ed.name)}</span>`;
                             }).join('')
                           : '<span class="hk-soft" style="font-size:0.8em;">尚未铭刻律令</span>'
                         }
                       </div>
                     </div>`
                  : ''
                }
              </div>
              <div class="hk-settings-panel">
                <div class="hk-row" style="justify-content:space-between;">
                  <div class="hk-sidebar-section-title" style="margin:0;">自定义本地 PNG 贴图槽位</div>
                  <span class="hk-tag is-indigo">SPRITE_ASSETS</span>
                </div>
                <div class="hk-soft" style="font-size:0.8em;">选择本机透明背景 PNG，无需联网，立即替换画布中的矢量绘制。</div>
                <div class="hk-sprite-grid">${slotsHtml}</div>
              </div>
            </div>
          </div>
          <div class="hk-modal-footer">
            <button class="hk-btn hk-btn-ghost" data-action="pause-title">${fromTitle ? '返回标题' : '放弃本局并返回标题'}</button>
            <div class="hk-row">
              ${!fromTitle ? '<button class="hk-btn" data-action="pause-restart">重新开始本局</button>' : ''}
              <button class="hk-btn hk-btn-primary" data-action="pause-resume">${fromTitle ? '保存并返回' : '继续战斗'}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const applySettings = () => {
      save.settings = settings;
      saveData(save);
      this.game?.audio?.setMasterVolume?.(settings.masterVol);
      this.game?.audio?.setBgmVolume?.(settings.bgmVol);
      this.game?.applySettings?.(settings);
    };

    const masterRng = this.screenLayer.querySelector('#rng-master-vol');
    const masterVal = this.screenLayer.querySelector('#val-master-vol');
    masterRng.addEventListener('input', () => {
      settings.masterVol = Number(masterRng.value) / 100;
      masterVal.textContent = `${masterRng.value}%`;
      applySettings();
    });

    const bgmRng = this.screenLayer.querySelector('#rng-bgm-vol');
    const bgmVal = this.screenLayer.querySelector('#val-bgm-vol');
    bgmRng.addEventListener('input', () => {
      settings.bgmVol = Number(bgmRng.value) / 100;
      bgmVal.textContent = `${bgmRng.value}%`;
      applySettings();
    });

    const shakeRng = this.screenLayer.querySelector('#rng-shake');
    const shakeVal = this.screenLayer.querySelector('#val-shake');
    shakeRng.addEventListener('input', () => {
      settings.screenShake = uiClamp(Number(shakeRng.value) / 100, 0, 1);
      shakeVal.textContent = `${Math.round(settings.screenShake * 100)}%`;
      applySettings();
    });

    const mutedChk = this.screenLayer.querySelector('#chk-muted');
    mutedChk.addEventListener('change', () => {
      const wantMute = mutedChk.checked;
      const curMute = Boolean(this.game?.audio?.isMuted?.() ?? settings.muted);
      if (wantMute !== curMute && this.game?.audio?.toggleMute) {
        this.game.audio.toggleMute();
      }
      settings.muted = wantMute;
      applySettings();
    });

    const hintsChk = this.screenLayer.querySelector('#chk-hints');
    hintsChk.addEventListener('change', () => {
      settings.showHints = hintsChk.checked;
      this._hudCache.mode = null;
      applySettings();
    });

    const touchModeBtns = this.screenLayer.querySelectorAll('[data-touch-mode]');
    touchModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.touchMode;
        if (nextMode !== 'auto' && nextMode !== 'on' && nextMode !== 'off') return;
        this._playUiClick();
        settings.touchControlsMode = nextMode;
        touchModeBtns.forEach((el) => {
          const isActive = el.dataset.touchMode === nextMode;
          el.classList.toggle('is-active', isActive);
          el.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
        applySettings();
        this.game?.setTouchControlsMode?.(nextMode);
      });
    });

    const joystickModeBtns = this.screenLayer.querySelectorAll('[data-joystick-mode]');
    joystickModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.joystickMode === 'fixed' ? 'fixed' : 'dynamic';
        this._playUiClick();
        settings.joystickMode = nextMode;
        joystickModeBtns.forEach((el) => {
          const isActive = el.dataset.joystickMode === nextMode;
          el.classList.toggle('is-active', isActive);
          el.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
        applySettings();
        if (this.game?.setJoystickMode) {
          this.game.setJoystickMode(nextMode);
        } else {
          this.game?.touchControls?.setJoystickMode?.(nextMode);
        }
      });
    });

    const keybindBtns = this.screenLayer.querySelectorAll('[data-keybind-preset]');
    const legendEl = this.screenLayer.querySelector('#pause-keybind-legend');
    keybindBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPreset = btn.dataset.keybindPreset;
        if (nextPreset !== 'modern' && nextPreset !== 'classic') return;
        this._playUiClick();
        settings.keybindPreset = nextPreset;
        keybindBtns.forEach((el) => {
          const isActive = el.dataset.keybindPreset === nextPreset;
          el.classList.toggle('is-active', isActive);
          el.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
        if (legendEl) {
          legendEl.innerHTML = uiRenderPauseLegendHtml(nextPreset);
        }
        this._hudCache.keybindPreset = null;
        if (this._hudRefs?.hints) {
          this._hudRefs.hints.innerHTML = uiRenderHudHintHtml(nextPreset);
        }
        applySettings();
      });
    });

    this.screenLayer.querySelectorAll('[data-sprite-slot]').forEach((input) => {
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        if (!file) return;
        const slotKey = input.dataset.spriteSlot;
        const oldUrl = this.spritePreviews[slotKey];
        if (oldUrl && oldUrl.startsWith('blob:')) URL.revokeObjectURL(oldUrl);
        this.spritePreviews[slotKey] = URL.createObjectURL(file);

        const done = () => {
          this.showToast(`已载入贴图：${file.name}`, 'jade');
          if (this.currentScreen === 'pause') this._renderPause();
        };
        const fail = (err) => {
          this.showToast(`贴图载入失败：${err?.message || '格式错误'}`, 'vermilion');
          delete this.spritePreviews[slotKey];
          if (this.currentScreen === 'pause') this._renderPause();
        };

        try {
          const result = SPRITE_ASSETS.loadFromFile(slotKey, file);
          if (result && typeof result.then === 'function') {
            result.then(done).catch(fail);
          } else {
            done();
          }
        } catch (err) {
          fail(err);
        }
      });
    });

    this.screenLayer.querySelectorAll('[data-clear-sprite]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotKey = btn.dataset.clearSprite;
        uiSetSpriteSlotValue(slotKey, null);
        const oldUrl = this.spritePreviews[slotKey];
        if (oldUrl && oldUrl.startsWith('blob:')) URL.revokeObjectURL(oldUrl);
        delete this.spritePreviews[slotKey];
        this._playUiClick();
        this.showToast('已恢复默认矢量绘制', 'info');
        this._renderPause();
      });
    });

    this.screenLayer.querySelectorAll('[data-action="pause-resume"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._playUiClick();
        if (fromTitle) {
          this.showScreen('title');
        } else if (this.game?.resume) {
          this.game.resume();
        } else if (this.pauseOrigin === 'map') {
          this.showScreen('map', { run: this._getRun() });
        } else {
          this.showScreen('hud', { state: this.game?.state || this._getRun() });
        }
      });
    });

    const restartBtn = this.screenLayer.querySelector('[data-action="pause-restart"]');
    if (restartBtn) {
      restartBtn.addEventListener('click', () => {
        this._playUiClick();
        const run = this._getRun();
        const wid = run?.weaponId || this.selectedWeaponId;
        if (this.game?.restartRun) this.game.restartRun();
        else if (this.game?.startAdventure) this.game.startAdventure(wid);
        else if (this.game?.runManager?.startNewRun) this.game.runManager.startNewRun(wid);
      });
    }

    this.screenLayer.querySelector('[data-action="pause-title"]').addEventListener('click', () => {
      this._playUiClick();
      if (fromTitle) {
        this.showScreen('title');
      } else if (this.game?.returnToTitle) {
        this.game.returnToTitle();
      } else {
        this.showScreen('title');
      }
    });
  }

  /* =========================================================
   * 12. ACT CLEAR & SHURA CHOICE
   * ========================================================= */
  _renderActClear() {
    const run = this._getRun();
    const actIndex = this.currentPayload?.actIndex ?? run?.actIndex ?? 0;
    const shuraDepth = Math.max(0, Number(this.currentPayload?.shuraDepth ?? run?.shuraDepth ?? 0) || 0);
    const actInfo = ACTS[actIndex] || ACTS[0];
    const isShuraBoss = shuraDepth >= 1;
    const isFinalAct = actIndex >= ACTS.length - 1 || isShuraBoss;
    const bonusRelic = this.currentPayload?.relic || (this.currentPayload?.relicId ? getRelicById(this.currentPayload.relicId) : null);
    const jadeReward = this.currentPayload?.rewardJade ?? 0;
    const nextShuraDepth = shuraDepth + 1;

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal is-narrow">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal is-gold">${isShuraBoss ? '罗' : (isFinalAct ? '胜' : '破')}</div>
              <div>
                <h2 class="hk-modal-title">${isShuraBoss ? `修罗 S${shuraDepth} · 幕主已斩` : (isFinalAct ? '白昼终章 · 断风证道' : `第 ${actIndex + 1} 幕 · 幕主已斩`)}</h2>
                <div class="hk-modal-subtitle">${uiEscapeHtml(actInfo?.bossName || '幕主')} 败走 · ${uiEscapeHtml(actInfo?.name || '')}</div>
              </div>
            </div>
          </div>
          <div class="hk-modal-body">
            <div class="hk-summary-hero">
              <div class="hk-seal is-lg is-gold">${isFinalAct ? '圣' : '印'}</div>
              <div>
                <div class="hk-serif" style="font-size:1.2em;font-weight:700;color:var(--ink-deep);">
                  ${isShuraBoss
                    ? `修罗第 ${shuraDepth} 重幕主伏诛，是否再颁律令晋升修罗 S${nextShuraDepth}？`
                    : (isFinalAct ? '云海白玉天坛已归清朗，是否继续踏入无尽修罗？' : '剑势澄明，整装迈向下一重天光。')}
                </div>
                <div class="hk-muted" style="font-size:0.88em;margin-top:4px;">
                  本次斩获玉魂 <strong style="color:var(--jade);">+${jadeReward}</strong>
                  ${this.currentPayload?.unlockedMumei ? ' · 已解封隐世名刀「无铭」' : ''}
                </div>
              </div>
            </div>
            ${bonusRelic
              ? `<div class="hk-build-panel">
                   <div class="hk-sidebar-section-title">幕主遗物馈赠</div>
                   <div class="hk-row" style="gap:12px;">
                     <div class="hk-seal is-gold">${uiEscapeHtml(bonusRelic.iconGlyph || '珍')}</div>
                     <div>
                       <div class="hk-serif" style="font-weight:700;font-size:1.08em;">${uiEscapeHtml(bonusRelic.name)}</div>
                       <div class="hk-muted" style="font-size:0.86em;">${uiEscapeHtml(bonusRelic.detail || bonusRelic.summary || '')}</div>
                     </div>
                   </div>
                 </div>`
              : ''
            }
          </div>
          <div class="hk-modal-footer" style="justify-content:flex-end;">
            ${isFinalAct
              ? `<button class="hk-btn" data-action="finish-run">归刃结算</button>
                 <button class="hk-btn ${isShuraBoss ? 'hk-btn-gold' : 'hk-btn-primary'} hk-btn-lg" data-action="enter-shura">${isShuraBoss ? `晋升修罗 S${nextShuraDepth} · 择令` : '踏入无尽修罗'}</button>`
              : `<button class="hk-btn hk-btn-primary hk-btn-lg" data-action="next-act">前往下一幕</button>`
            }
          </div>
        </div>
      </div>
    `;

    const nextBtn = this.screenLayer.querySelector('[data-action="next-act"]');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        this._playCardSelect();
        if (this.game?.runManager?.advanceNextAct) this.game.runManager.advanceNextAct();
        else if (this.game?.advanceNextAct) this.game.advanceNextAct();
      });
    }

    const shuraBtn = this.screenLayer.querySelector('[data-action="enter-shura"]');
    if (shuraBtn) {
      shuraBtn.addEventListener('click', () => {
        this._playCardSelect();
        if (this.game?.runManager?.enterShuraEndless) this.game.runManager.enterShuraEndless();
        else if (this.game?.enterShuraEndless) this.game.enterShuraEndless();
      });
    }

    const finishBtn = this.screenLayer.querySelector('[data-action="finish-run"]');
    if (finishBtn) {
      finishBtn.addEventListener('click', () => {
        this._playUiClick();
        if (this.game?.runManager?.finishRun) this.game.runManager.finishRun(true);
        else if (this.game?.finishRun) this.game.finishRun(true);
      });
    }
  }

  /* =========================================================
   * 13. RUN SUMMARY (VICTORY / DEFEAT)
   * ========================================================= */
  _renderSummary() {
    const run = this._getRun();
    const victory = Boolean(this.currentPayload?.victory);
    const stats = this.currentPayload?.stats || run?.stats || {};
    const actIndex = this.currentPayload?.actIndex ?? run?.actIndex ?? 0;
    const shuraDepth = this.currentPayload?.shuraDepth ?? run?.shuraDepth ?? 0;
    const jadeEarned = this.currentPayload?.jadeEarned ?? stats.jadeEarned ?? run?.jadeEarned ?? 0;
    const maxCombo = this.currentPayload?.maxCombo ?? stats.maxCombo ?? run?.maxCombo ?? 0;
    const rank = uiComputeComboRank(maxCombo);

    this.tooltipData.clear();
    const perks = uiGetRunPerkList(run);
    const relics = uiGetRunRelicList(run);
    const activeEdicts = shuraDepth > 0 ? uiResolveEdictList(run?.activeEdicts) : [];
    const weapon = run?.weapon || getWeaponById(run?.weaponId || this.selectedWeaponId);

    const perkChipsHtml = perks.length
      ? perks.map(({ perk, level }, idx) => {
          const school = SCHOOL_META[perk.school] || {};
          const key = `sum_perk_${idx}_${perk.id}`;
          const ascMeta = level > 3 ? ` · 破界 +${level - 3}` : '';
          this.tooltipData.set(key, {
            title: `${perk.name} Lv.${level}`,
            meta: `${school.name || perk.school}${ascMeta}`,
            desc: uiFormatPerkLevelText(perk, level)
          });
          return uiRenderPerkChipHtml(perk, level, key);
        }).join('')
      : '<span class="hk-soft" style="font-size:0.84em;">未习得心法</span>';

    const resonances = uiSafeResonances(run);
    const forgeStacks = uiGetForgeStackList(run);
    const forgeSummaryHtml = forgeStacks.length
      ? `<div class="hk-chip-row" style="margin-top:8px;">
           ${forgeStacks.map((fs, idx) => {
             const key = `sum_forge_${idx}_${fs.id}`;
             this.tooltipData.set(key, {
               title: fs.name,
               meta: '神锻淬玉',
               desc: `已淬炼 ×${fs.count}`
             });
             return `<span class="hk-mini-chip is-ascended-chip" data-tip-key="${key}">${uiEscapeHtml(fs.glyph)}<span class="hk-chip-lv">×${fs.count}</span></span>`;
           }).join('')}
         </div>`
      : '';
    const resSummaryHtml = resonances.length
      ? `<div class="hk-chip-row" style="margin-bottom:8px;">
           ${resonances.map((r) => `<span class="hk-tag ${(r.tier || 0) >= 4 ? 'is-ascended-tag' : 'is-indigo'}">${uiEscapeHtml(r.name)} (${r.tier}件)</span>`).join('')}
         </div>`
      : '';

    const relicChipsHtml = relics.length
      ? relics.map((relic, idx) => {
          const key = `sum_relic_${idx}_${relic.id}`;
          this.tooltipData.set(key, {
            title: relic.name,
            meta: '遗物',
            desc: relic.detail || relic.summary
          });
          return `<span class="hk-mini-chip is-relic" data-tip-key="${key}">${uiEscapeHtml(relic.iconGlyph || '珍')}</span>`;
        }).join('')
      : '<span class="hk-soft" style="font-size:0.84em;">未携带遗物</span>';

    this.screenLayer.innerHTML = `
      <div class="hk-screen-backdrop">
        <div class="hk-modal">
          <div class="hk-modal-header">
            <div class="hk-modal-title-group">
              <div class="hk-seal ${victory ? 'is-gold' : ''}">${victory ? '胜' : '败'}</div>
              <div>
                <h2 class="hk-modal-title">${victory ? (shuraDepth > 0 ? '修罗终章' : '破妄证道') : '刃折樱庭'}</h2>
                <div class="hk-modal-subtitle">
                  抵达第 ${actIndex + 1} 幕${shuraDepth > 0 ? ` · 无尽修罗 S${shuraDepth}` : ''} · 佩刀「${uiEscapeHtml(weapon?.name || '雪走')}」
                </div>
              </div>
            </div>
            <div class="hk-rank-seal" data-rank="${rank.code}">
              <span>${rank.code}</span>
              <span class="hk-rank-sub">${rank.sub}</span>
            </div>
          </div>
          <div class="hk-modal-body">
            <div class="hk-summary-stats">
              <div class="hk-metric-box">
                <div class="hk-metric-val">${stats.kills ?? run?.kills ?? 0}</div>
                <div class="hk-metric-label">讨伐敌数</div>
              </div>
              <div class="hk-metric-box">
                <div class="hk-metric-val is-vermilion">${stats.parries ?? run?.parries ?? 0}</div>
                <div class="hk-metric-label">精准弹反</div>
              </div>
              <div class="hk-metric-box">
                <div class="hk-metric-val">${maxCombo}</div>
                <div class="hk-metric-label">最高连斩</div>
              </div>
              <div class="hk-metric-box">
                <div class="hk-metric-val is-jade">+${jadeEarned}</div>
                <div class="hk-metric-label">获赠玉魂</div>
              </div>
            </div>
            <div class="hk-summary-stats" style="grid-template-columns:repeat(3,minmax(0,1fr));">
              <div class="hk-metric-box">
                <div class="hk-metric-val is-gold">${stats.roomsCleared ?? run?.roomsCleared ?? 0}</div>
                <div class="hk-metric-label">突破房室</div>
              </div>
              <div class="hk-metric-box">
                <div class="hk-metric-val">${stats.silverEarned ?? run?.silver ?? 0}</div>
                <div class="hk-metric-label">纹银积攒</div>
              </div>
              <div class="hk-metric-box">
                <div class="hk-metric-val">${uiFormatDuration(stats.durationSec ?? run?.elapsedSec ?? 0)}</div>
                <div class="hk-metric-label">历战时长</div>
              </div>
            </div>
            <div class="hk-build-panel">
              <div class="hk-sidebar-section-title">本局构筑一览</div>
              ${activeEdicts.length > 0
                ? `<div class="hk-chip-row" style="margin-bottom:8px;">
                     ${activeEdicts.map((ed) => {
                       const cls = uiGetEdictChipClass(ed.id);
                       return `<span class="hk-shura-edict-chip ${cls}" title="${uiEscapeHtml(ed.desc || ed.risk || '')}">${uiEscapeHtml(ed.title || ed.name)}</span>`;
                     }).join('')}
                   </div>`
                : ''
              }
              ${resSummaryHtml}
              <div class="hk-chip-row" style="margin-bottom:8px;">${perkChipsHtml}</div>
              <div class="hk-chip-row">${relicChipsHtml}</div>
              ${forgeSummaryHtml}
            </div>
          </div>
          <div class="hk-modal-footer">
            <button class="hk-btn hk-btn-ghost" data-action="summary-stele">前往剑心碑</button>
            <div class="hk-row">
              <button class="hk-btn" data-action="summary-title">返回标题</button>
              <button class="hk-btn hk-btn-primary hk-btn-lg" data-action="summary-again">再战一局</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.screenLayer.querySelector('[data-action="summary-stele"]').addEventListener('click', () => {
      this._playUiClick();
      this.showScreen('stele');
    });

    this.screenLayer.querySelector('[data-action="summary-title"]').addEventListener('click', () => {
      this._playUiClick();
      if (this.game?.returnToTitle) this.game.returnToTitle();
      else this.showScreen('title');
    });

    this.screenLayer.querySelector('[data-action="summary-again"]').addEventListener('click', () => {
      this._playCardSelect();
      const wid = run?.weaponId || this.selectedWeaponId;
      if (run?.startedInShura || shuraDepth > 0) {
        if (this.game?.startShura) this.game.startShura(wid);
        else if (this.game?.runManager?.startNewRun) this.game.runManager.startNewRun(wid, { endless: true });
      } else {
        if (this.game?.startAdventure) this.game.startAdventure(wid);
        else if (this.game?.runManager?.startNewRun) this.game.runManager.startNewRun(wid);
      }
    });
  }
}
