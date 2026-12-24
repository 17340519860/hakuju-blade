/**
 * 白昼残樱 · 断风录 — 幕次结构、分支地图与战局编成
 */

import { ARENA } from '../core/constants.js';
import { pick, rand, randInt, shuffle } from '../core/math.js';
import { PERK_BASE_MAX_LEVEL, getActiveResonances } from './perks.js';

export const ACTS = [
  {
    index: 0,
    id: 'act1_sakura',
    name: '晨雾樱庭',
    subtitle: '第一幕 · 落花刃影',
    bossId: 'fujiwara',
    bossName: '藤原残雪',
    bossTitle: '旧庭断樱剑客'
  },
  {
    index: 1,
    id: 'act2_bamboo',
    name: '翠岚竹苑',
    subtitle: '第二幕 · 翠影迷伞',
    bossId: 'suiyu',
    bossName: '翠羽夫人',
    bossTitle: '幽竹三影巫女'
  },
  {
    index: 2,
    id: 'act3_jade',
    name: '云海白玉天坛',
    subtitle: '第三幕 · 天镜裁断',
    bossId: 'kyogetsu',
    bossName: '镜月大君',
    bossTitle: '云海极光执刀者'
  }
];

const NODE_LABELS = {
  combat: '交锋',
  elite: '精锐',
  teahouse: '茶屋',
  shop: '锻肆',
  shrine: '狐祠',
  boss: '幕主'
};

const ELITE_AFFIXES = ['swift', 'armored', 'frenzied', 'mirror'];
const SHURA_AFFIX_POOL = [
  'mirror',
  'duelist',
  'vanguard',
  'tether',
  'volatile',
  'phantom',
  'frenzied',
  'thunderbound',
  'soul_drain',
  'blade_mirror'
];

export const ELITE_AFFIX_META = {
  mirror: {
    id: 'mirror',
    glyph: '镜',
    name: '玉镜护身',
    shortDesc: '周身环绕玉镜抵挡轻斩与普通飞弹',
    counterplay: '斩返其镜符击碎全部玉镜并瞬间破势',
    color: '#2c7a62',
    ring: 'rgba(44, 122, 98, 0.58)',
    bgTint: 'rgba(44, 122, 98, 0.12)'
  },
  duelist: {
    id: 'duelist',
    glyph: '连',
    name: '连刃狂拍',
    shortDesc: '近战招式转为二至三拍急促连斩',
    counterplay: '连续招架终拍触发大范围破势并返还居合',
    color: '#dc4a4a',
    ring: 'rgba(220, 74, 74, 0.58)',
    bgTint: 'rgba(220, 74, 74, 0.12)'
  },
  vanguard: {
    id: 'vanguard',
    glyph: '罡',
    name: '霸体罡盾',
    shortDesc: '初始拥有金色罡盾，吸收 65% 轻斩伤害并抗硬直',
    counterplay: '蓄力重斩、居合、招架或撞壁破盾引爆真伤金波',
    color: '#c49133',
    ring: 'rgba(196, 145, 51, 0.62)',
    bgTint: 'rgba(196, 145, 51, 0.13)'
  },
  tether: {
    id: 'tether',
    glyph: '契',
    name: '血契结阵',
    shortDesc: '与邻近同伴结契，赋予 35% 减伤与 25% 攻速',
    counterplay: '斩杀阵主或击退拉开 400px 断契反噬破势',
    color: '#b83232',
    ring: 'rgba(184, 50, 50, 0.58)',
    bgTint: 'rgba(184, 50, 50, 0.12)'
  },
  volatile: {
    id: 'volatile',
    glyph: '业',
    name: '业火樱雷',
    shortDesc: '阵亡或撞壁留下 0.9s 绯莲爆环，敌我皆伤',
    counterplay: '击退敌兵入环造成 3 倍伤害破势，或识破闪避触发子弹时间',
    color: '#d46c92',
    ring: 'rgba(212, 108, 146, 0.62)',
    bgTint: 'rgba(212, 108, 146, 0.13)'
  },
  phantom: {
    id: 'phantom',
    glyph: '影',
    name: '青岚残影',
    shortDesc: '每承受 3 次直击瞬移至身后发动红环奇袭',
    counterplay: '紧盯青岚尾迹，招架奇袭瞬间破势',
    color: '#3b6ea8',
    ring: 'rgba(59, 110, 168, 0.58)',
    bgTint: 'rgba(59, 110, 168, 0.12)'
  },
  frenzied: {
    id: 'frenzied',
    glyph: '狂',
    name: '修罗狂化',
    shortDesc: '气血低于 55% 狂化：移速与攻速 +35%',
    counterplay: '狂化期间承受 1.85 倍架势伤害，宜弹反斩杀',
    color: '#c83e3b',
    ring: 'rgba(200, 62, 59, 0.60)',
    bgTint: 'rgba(200, 62, 59, 0.12)'
  },
  thunderbound: {
    id: 'thunderbound',
    glyph: '雷',
    name: '召雷破法',
    shortDesc: '周期性吟唱 1.35s 召落三重连锁雷环',
    counterplay: '重斩、居合或斩返飞弹打断吟唱，引天雷反噬施法者',
    color: '#2574a9',
    ring: 'rgba(37, 116, 169, 0.60)',
    bgTint: 'rgba(37, 116, 169, 0.12)'
  },
  soul_drain: {
    id: 'soul_drain',
    glyph: '噬',
    name: '噬魂结界',
    shortDesc: '周期展开吸魂法阵回复邻敌架势并汲取护盾',
    counterplay: '重斩/居合/弹反破阵触发全屏反噬破势并补满护盾',
    color: '#7c3aed',
    ring: 'rgba(124, 58, 237, 0.62)',
    bgTint: 'rgba(124, 58, 237, 0.13)'
  },
  blade_mirror: {
    id: 'blade_mirror',
    glyph: '反',
    name: '残心反刺',
    shortDesc: '连受 3 次轻斩进入白金架刀反制姿态，轻斩将被震刀反刺',
    counterplay: '蓄力重斩/居合劈碎反制或招架其反刺直接绝杀破势',
    color: '#d97706',
    ring: 'rgba(217, 119, 6, 0.62)',
    bgTint: 'rgba(217, 119, 6, 0.13)'
  },
  // Backward-compatible aliases
  swift: {
    id: 'swift',
    aliasOf: 'swift',
    glyph: '疾',
    name: '疾风',
    shortDesc: '移速与攻频显著提升',
    counterplay: '掌握更快节奏挥刀招架',
    color: '#2b8a8f',
    ring: 'rgba(43, 138, 143, 0.55)',
    bgTint: 'rgba(43, 138, 143, 0.12)'
  },
  haste: {
    id: 'haste',
    aliasOf: 'swift',
    glyph: '疾',
    name: '疾风',
    shortDesc: '移速与攻频显著提升',
    counterplay: '掌握更快节奏挥刀招架',
    color: '#2b8a8f',
    ring: 'rgba(43, 138, 143, 0.55)',
    bgTint: 'rgba(43, 138, 143, 0.12)'
  },
  armored: {
    id: 'armored',
    aliasOf: 'vanguard',
    glyph: '罡',
    name: '重甲罡躯',
    shortDesc: '气血与架势厚重，修罗境附带金色罡盾',
    counterplay: '以蓄力重斩、居合或招架破除罡盾',
    color: '#c49133',
    ring: 'rgba(196, 145, 51, 0.58)',
    bgTint: 'rgba(196, 145, 51, 0.12)'
  },
  iron: {
    id: 'iron',
    aliasOf: 'vanguard',
    glyph: '罡',
    name: '铁躯罡盾',
    shortDesc: '气血与架势厚重，修罗境附带金色罡盾',
    counterplay: '以蓄力重斩、居合或招架破除罡盾',
    color: '#c49133',
    ring: 'rgba(196, 145, 51, 0.58)',
    bgTint: 'rgba(196, 145, 51, 0.12)'
  },
  frenzy: {
    id: 'frenzy',
    aliasOf: 'frenzied',
    glyph: '狂',
    name: '修罗狂化',
    shortDesc: '气血低于 55% 狂化：移速与攻速 +35%',
    counterplay: '狂化期间承受 1.85 倍架势伤害，宜弹反斩杀',
    color: '#c83e3b',
    ring: 'rgba(200, 62, 59, 0.60)',
    bgTint: 'rgba(200, 62, 59, 0.12)'
  }
};

export const SHURA_EDICTS = [
  {
    id: 'edict_blade_duel',
    name: '修罗剑狱 · 连拍',
    title: '修罗剑狱',
    glyph: '连',
    color: '#dc4a4a',
    bgTint: 'rgba(220, 74, 74, 0.12)',
    risk: '近战精锐追加 +1 连拍招架段数且起手更快',
    reward: '招架终拍引发大范围破势震波并返还 1 层居合充能',
    desc: '近战精锐连斩加拍且起手提速，但完成全段弹反将引发范围破势并返还 1 层居合。'
  },
  {
    id: 'edict_mirror_court',
    name: '白玉镜阵 · 折射',
    title: '白玉镜阵',
    glyph: '镜',
    color: '#2c7a62',
    bgTint: 'rgba(44, 122, 98, 0.12)',
    risk: '远程敌人额外发射可斩返镜符，弹速提升 18%',
    reward: '斩返飞弹速度 +35%，命中直接击碎敌方玉镜与罡盾',
    desc: '远程齐射额外镜符且弹道提速，斩返后的飞弹速度 +35% 并可击碎敌盾。'
  },
  {
    id: 'edict_blood_tether',
    name: '血契连营 · 破阵',
    title: '血契连营',
    glyph: '契',
    color: '#c49133',
    bgTint: 'rgba(196, 145, 51, 0.12)',
    risk: '每波必定出现血契统领，连结强化邻近敌兵',
    reward: '斩杀或拉断血契引发连锁易伤，连击评分 +18%',
    desc: '每波生成血契统领结阵护友，断契反噬触发连锁易伤并提升 18% 连击收益。'
  },
  {
    id: 'edict_crimson_pyre',
    name: '业火残樱 · 借刃',
    title: '业火残樱',
    glyph: '业',
    color: '#d46c92',
    bgTint: 'rgba(212, 108, 146, 0.12)',
    risk: '倒下的精锐与被踢飞火筒手皆会释出业火樱环',
    reward: '将敌兵撞壁推入业火环时，爆环半径直接翻倍',
    desc: '精锐阵亡与火筒手引爆皆留绯莲爆环，借势撞壁推敌入环可令爆炸范围翻倍。'
  },
  {
    id: 'edict_thunder_altar',
    name: '晴昼雷碑 · 抢夺',
    title: '晴昼雷碑',
    glyph: '碑',
    color: '#3b6ea8',
    bgTint: 'rgba(59, 110, 168, 0.12)',
    risk: '交锋房每 11 秒降临雷鼓或绯樱剑碑强化敌军',
    reward: '斩破剑碑反噬全场高额破势并返还 1 层居合充能',
    desc: '战局加速降临修罗剑碑强化敌军，抢先斩破将爆发大范围破势反噬与居合回复。'
  },
  {
    id: 'edict_relentless_tide',
    name: '无尽狂潮 · 速决',
    title: '无尽狂潮',
    glyph: '潮',
    color: '#b83232',
    bgTint: 'rgba(184, 50, 50, 0.12)',
    risk: '拖延战局时增援提前涌入，近战同时出招上限 +1',
    reward: '速决斩敌额外获得 20% 碎银与玉魂，击杀触发 12% 疾风加速',
    desc: '援军加速压境且近战令牌上限 +1，但激进斩杀获 +20% 赏金与击杀移速爆发。'
  },
  {
    id: 'edict_mirror_duel',
    name: '剑镜反锋 · 破招',
    title: '剑镜反锋',
    glyph: '反',
    color: '#d97706',
    bgTint: 'rgba(217, 119, 6, 0.13)',
    risk: '近战精锐更频繁获得残心反刺与噬魂结界',
    reward: '破招或破阵返还 1 层居合，并引发 2.5 倍破势震爆',
    desc: '近战精锐频繁展开残心反刺与噬魂结界，但破招/破阵将返还 1 层居合且引发 2.5 倍破势震爆。'
  },
  {
    id: 'edict_overlord_hunt',
    name: '修罗追猎 · 赏金',
    title: '修罗追猎',
    glyph: '猎',
    color: '#7c3aed',
    bgTint: 'rgba(124, 58, 237, 0.13)',
    risk: '每间交锋房必降临三词缀修罗猎手突袭',
    reward: '斩杀猎手必掉落神锻淬炼加成与巨额纹银玉魂',
    desc: '每间交锋房必降临三词缀修罗猎手突袭，斩杀猎手必得 1 枚神锻淬玉强化与丰厚纹银玉魂。'
  }
];

export function getShuraEdictById(id) {
  if (!id) return null;
  const key = typeof id === 'string' ? id : id.id;
  return SHURA_EDICTS.find((e) => e.id === key) || null;
}

function normalizeEdictIds(activeIds) {
  if (!activeIds) return [];
  const arr = activeIds instanceof Set ? Array.from(activeIds) : (Array.isArray(activeIds) ? activeIds : []);
  return arr
    .map((entry) => (typeof entry === 'string' ? entry : entry?.id))
    .filter((id) => typeof id === 'string' && id.length > 0);
}

function hasEdict(activeEdicts, id) {
  return normalizeEdictIds(activeEdicts).includes(id);
}

export function rollShuraEdictChoices(activeIds = [], count = 3) {
  const taken = new Set(normalizeEdictIds(activeIds));
  const pool = SHURA_EDICTS.filter((e) => !taken.has(e.id));
  const picked = shuffle(pool).slice(0, Math.max(0, count));
  return picked;
}

function pickSafePropPoint(existing, minDist = 115) {
  const minX = ARENA.MARGIN + 110;
  const maxX = ARENA.W - ARENA.MARGIN - 110;
  const minY = ARENA.MARGIN + 95;
  const maxY = ARENA.H - ARENA.MARGIN - 95;
  const cx = ARENA.W * 0.5;
  const cy = ARENA.H * 0.5;

  for (let attempt = 0; attempt < 32; attempt += 1) {
    const x = Math.round(rand(minX, maxX));
    const y = Math.round(rand(minY, maxY));
    const dCenter = Math.hypot(x - cx, y - cy);
    if (dCenter < 140) continue;
    const ok = existing.every((p) => Math.hypot(x - p.x, y - p.y) >= minDist);
    if (ok) return { x, y };
  }
  return { x: minX + 40, y: minY + 40 };
}

function buildArenaProps(nodeType, actIndex) {
  const props = [];
  if (nodeType === 'teahouse' || nodeType === 'shop' || nodeType === 'shrine') {
    const padX = ARENA.MARGIN + 150;
    const padY = ARENA.MARGIN + 135;
    props.push(
      { type: 'lantern', x: padX, y: padY },
      { type: 'lantern', x: ARENA.W - padX, y: padY }
    );
    return props;
  }

  if (nodeType === 'boss') {
    const padX = ARENA.MARGIN + 135;
    const padY = ARENA.MARGIN + 125;
    props.push(
      { type: 'lantern', x: padX, y: padY },
      { type: 'lantern', x: ARENA.W - padX, y: padY },
      { type: 'lantern', x: padX, y: ARENA.H - padY },
      { type: 'lantern', x: ARENA.W - padX, y: ARENA.H - padY },
      { type: 'sake_jar', x: Math.round(ARENA.W * 0.27), y: Math.round(ARENA.H * 0.5) },
      { type: 'sake_jar', x: Math.round(ARENA.W * 0.73), y: Math.round(ARENA.H * 0.5) }
    );
    return props;
  }

  const count = nodeType === 'elite' ? 6 : 4 + (actIndex > 0 ? 1 : 0);
  const typePool = ['lantern', 'sake_jar', 'sake_jar', 'rock', 'lantern', 'rock'];
  for (let i = 0; i < count; i += 1) {
    const pos = pickSafePropPoint(props);
    props.push({
      type: typePool[i % typePool.length],
      x: pos.x,
      y: pos.y
    });
  }
  return props;
}

/**
 * 生成 7 列分支幕次节点图（Col 0 -> Col 6），确保从第 0 列出发必定可达第 6 列首领且无孤立节点。
 */
export function generateActMap(actIndex = 0, shuraDepth = 0) {
  const safeActIdx = Math.max(0, Math.min(ACTS.length - 1, actIndex % ACTS.length));
  const act = ACTS[safeActIdx];

  const col1Types = Math.random() < 0.25
    ? shuffle(['combat', 'shrine'])
    : ['combat', 'combat'];
  const col2Types = shuffle(['combat', 'elite', 'shrine']);
  const col3Types = shuffle(['shop', 'teahouse', 'combat']);
  const col4Types = shuffle(['elite', 'combat', Math.random() < 0.5 ? 'combat' : 'shrine']);
  const col5Types = (shuraDepth > 0 && Math.random() < 0.5)
    ? shuffle(['elite', Math.random() < 0.5 ? 'teahouse' : 'shop'])
    : shuffle(['teahouse', 'shop']);

  const c2MiddleNext = Math.random() < 0.5
    ? [`a${actIndex}_c3_r0`, `a${actIndex}_c3_r1`]
    : [`a${actIndex}_c3_r1`, `a${actIndex}_c3_r2`];
  const c3MiddleNext = Math.random() < 0.5
    ? [`a${actIndex}_c4_r0`, `a${actIndex}_c4_r1`]
    : [`a${actIndex}_c4_r1`, `a${actIndex}_c4_r2`];

  const nodes = [
    // Col 0: 起始战斗
    {
      id: `a${actIndex}_c0_r0`,
      col: 0,
      row: 0,
      type: 'combat',
      label: NODE_LABELS.combat,
      nextIds: [`a${actIndex}_c1_r0`, `a${actIndex}_c1_r1`],
      cleared: false
    },
    // Col 1: 双线初岔
    {
      id: `a${actIndex}_c1_r0`,
      col: 1,
      row: 0,
      type: col1Types[0],
      label: NODE_LABELS[col1Types[0]],
      nextIds: [`a${actIndex}_c2_r0`, `a${actIndex}_c2_r1`],
      cleared: false
    },
    {
      id: `a${actIndex}_c1_r1`,
      col: 1,
      row: 1,
      type: col1Types[1],
      label: NODE_LABELS[col1Types[1]],
      nextIds: [`a${actIndex}_c2_r1`, `a${actIndex}_c2_r2`],
      cleared: false
    },
    // Col 2: 三线前庭
    {
      id: `a${actIndex}_c2_r0`,
      col: 2,
      row: 0,
      type: col2Types[0],
      label: NODE_LABELS[col2Types[0]],
      nextIds: [`a${actIndex}_c3_r0`, `a${actIndex}_c3_r1`],
      cleared: false
    },
    {
      id: `a${actIndex}_c2_r1`,
      col: 2,
      row: 1,
      type: col2Types[1],
      label: NODE_LABELS[col2Types[1]],
      nextIds: c2MiddleNext,
      cleared: false
    },
    {
      id: `a${actIndex}_c2_r2`,
      col: 2,
      row: 2,
      type: col2Types[2],
      label: NODE_LABELS[col2Types[2]],
      nextIds: [`a${actIndex}_c3_r1`, `a${actIndex}_c3_r2`],
      cleared: false
    },
    // Col 3: 三线中庭（休整与市集）
    {
      id: `a${actIndex}_c3_r0`,
      col: 3,
      row: 0,
      type: col3Types[0],
      label: NODE_LABELS[col3Types[0]],
      nextIds: [`a${actIndex}_c4_r0`, `a${actIndex}_c4_r1`],
      cleared: false
    },
    {
      id: `a${actIndex}_c3_r1`,
      col: 3,
      row: 1,
      type: col3Types[1],
      label: NODE_LABELS[col3Types[1]],
      nextIds: c3MiddleNext,
      cleared: false
    },
    {
      id: `a${actIndex}_c3_r2`,
      col: 3,
      row: 2,
      type: col3Types[2],
      label: NODE_LABELS[col3Types[2]],
      nextIds: [`a${actIndex}_c4_r1`, `a${actIndex}_c4_r2`],
      cleared: false
    },
    // Col 4: 三线深庭
    {
      id: `a${actIndex}_c4_r0`,
      col: 4,
      row: 0,
      type: col4Types[0],
      label: NODE_LABELS[col4Types[0]],
      nextIds: [`a${actIndex}_c5_r0`],
      cleared: false
    },
    {
      id: `a${actIndex}_c4_r1`,
      col: 4,
      row: 1,
      type: col4Types[1],
      label: NODE_LABELS[col4Types[1]],
      nextIds: [`a${actIndex}_c5_r0`, `a${actIndex}_c5_r1`],
      cleared: false
    },
    {
      id: `a${actIndex}_c4_r2`,
      col: 4,
      row: 2,
      type: col4Types[2],
      label: NODE_LABELS[col4Types[2]],
      nextIds: [`a${actIndex}_c5_r1`],
      cleared: false
    },
    // Col 5: 决战前夜
    {
      id: `a${actIndex}_c5_r0`,
      col: 5,
      row: 0,
      type: col5Types[0],
      label: NODE_LABELS[col5Types[0]],
      nextIds: [`a${actIndex}_c6_r0`],
      cleared: false
    },
    {
      id: `a${actIndex}_c5_r1`,
      col: 5,
      row: 1,
      type: col5Types[1],
      label: NODE_LABELS[col5Types[1]],
      nextIds: [`a${actIndex}_c6_r0`],
      cleared: false
    },
    // Col 6: 幕次首领
    {
      id: `a${actIndex}_c6_r0`,
      col: 6,
      row: 0,
      type: 'boss',
      label: act.bossName,
      nextIds: [],
      cleared: false
    }
  ];

  return nodes;
}

function extractPerkLevels(run) {
  if (!run || !run.perks) return [];
  const src = run.perks;
  if (src instanceof Map) {
    return Array.from(src.values()).map((v) => (typeof v === 'number' ? v : (v && v.level) || 0));
  }
  if (Array.isArray(src)) {
    return src.map((entry) => (typeof entry === 'string' ? 1 : (entry && entry.level) || 1));
  }
  return Object.values(src).map((v) => (typeof v === 'number' ? v : (v && v.level) || 0));
}

export function computePlayerPowerScore(run) {
  if (!run || typeof run !== 'object') return 1.0;

  const levels = extractPerkLevels(run);
  let totalPerkLevels = 0;
  let ascendedLevels = 0;
  for (let i = 0; i < levels.length; i += 1) {
    const lv = Math.max(0, Number(levels[i]) || 0);
    totalPerkLevels += lv;
    if (lv > PERK_BASE_MAX_LEVEL) {
      ascendedLevels += lv - PERK_BASE_MAX_LEVEL;
    }
  }

  const resonances = getActiveResonances(run);
  let resScore = 0;
  for (let i = 0; i < resonances.length; i += 1) {
    const tier = resonances[i]?.tier || 2;
    if (tier === 4) resScore += 0.68;
    else if (tier === 3) resScore += 0.34;
    else resScore += 0.16;
  }

  const relicCount = Array.isArray(run.relics) ? run.relics.length : 0;
  let forgeTotal = 0;
  if (run.forgeStacks && typeof run.forgeStacks === 'object') {
    for (const val of Object.values(run.forgeStacks)) {
      forgeTotal += Math.max(0, Number(val) || 0);
    }
  }
  const eternalStacks = Math.max(0, Number(run.eternalEdgeStacks) || 0);

  const damageMult = Math.max(
    1.0,
    Number(run.effectiveDamageMult ?? run.player?.damageMult ?? run.damageMult) || 1.0
  );
  const postureDmgMult = Math.max(
    1.0,
    Number(run.effectivePostureDmgMult ?? run.player?.postureDmgMult ?? run.postureDmgMult) || 1.0
  );
  const critMultBonus = Math.max(0, Number(run.player?.critMultBonus ?? run.metaBonuses?.critDmgBonus) || 0);
  const attackSpeedMult = Math.max(1.0, Number(run.player?.attackSpeedMult ?? run.metaBonuses?.attackSpeedMult) || 1.0);

  const perkScore = totalPerkLevels * 0.065 + ascendedLevels * 0.14;
  const relicScore = relicCount * 0.14;
  const forgeScore = forgeTotal * 0.16 + eternalStacks * 0.045;
  const statScore = Math.max(0, damageMult - 1.0) * 0.45
    + Math.max(0, postureDmgMult - 1.0) * 0.22
    + critMultBonus * 0.35
    + Math.max(0, attackSpeedMult - 1.0) * 0.40;

  return Number((1.0 + perkScore + resScore + relicScore + forgeScore + statScore).toFixed(3));
}

export function computeAdaptivePressure(run, shuraDepth = 0) {
  if (!run || typeof run !== 'object') return 1.0;
  const depth = Math.max(0, Math.floor(Number(shuraDepth ?? run.shuraDepth) || 0));
  const actIdx = Math.max(0, Math.floor(Number(run.actIndex) || 0));
  const col = Math.max(0, Math.min(6, Math.floor(Number(run.currentNodeCol) || 0)));

  const power = computePlayerPowerScore(run);
  const expectedPower = depth === 0
    ? 1.0 + actIdx * 1.15 + col * 0.22
    : 4.2 + (depth - 1) * 1.85 + (actIdx % ACTS.length) * 0.65 + col * 0.16;

  const ratio = power / Math.max(0.8, expectedPower);
  if (ratio <= 1.0) return 1.0;

  const excess = ratio - 1.0;
  const pressure = 1.0 + Math.min(1.6, excess * 0.85) + Math.max(0, excess - 1.88) * 0.48;
  return Number(pressure.toFixed(3));
}

function pickShuraAffix(exclude = []) {
  const skip = new Set(exclude.filter(Boolean));
  const candidates = SHURA_AFFIX_POOL.filter((a) => !skip.has(a));
  return pick(candidates.length > 0 ? candidates : SHURA_AFFIX_POOL);
}

function makeShuraEntry(
  type,
  count,
  shuraDepth,
  preferredPrimary = null,
  preferredSecondary = null,
  allowDual = false,
  allowTriple = false,
  preferredTertiary = null
) {
  const primary = preferredPrimary || pickShuraAffix();
  const secondary = allowDual
    ? (preferredSecondary && preferredSecondary !== primary
      ? preferredSecondary
      : pickShuraAffix([primary]))
    : null;
  const tertiary = (allowDual && allowTriple)
    ? (preferredTertiary && preferredTertiary !== primary && preferredTertiary !== secondary
      ? preferredTertiary
      : pickShuraAffix([primary, secondary]))
    : null;
  const entry = { type, count, eliteAffix: primary };
  if (secondary) entry.secondaryAffix = secondary;
  if (tertiary) entry.tertiaryAffix = tertiary;
  return entry;
}

function applyShuraCombatMutations(waves, actIdx, col, shuraDepth, activeEdicts, adaptivePressure = 1.0) {
  const safePressure = Math.max(1.0, Number(adaptivePressure) || 1.0);
  const dualChance = shuraDepth >= 2 ? 1.0 : Math.min(0.9, 0.25 + col * 0.1 + Math.max(0, safePressure - 1.0) * 0.55);
  const tripleEnabled = shuraDepth >= 3 || (shuraDepth >= 2 && safePressure >= 1.35);
  const tripleChance = shuraDepth >= 5 ? 0.65 : (shuraDepth >= 3 ? Math.min(0.55, 0.22 + (shuraDepth - 3) * 0.12 + (safePressure - 1.0) * 0.25) : 0.2);

  const edictTether = hasEdict(activeEdicts, 'edict_blood_tether');
  const edictMirror = hasEdict(activeEdicts, 'edict_mirror_court');
  const edictDuel = hasEdict(activeEdicts, 'edict_blade_duel');
  const edictPyre = hasEdict(activeEdicts, 'edict_crimson_pyre');
  const edictMirrorDuel = hasEdict(activeEdicts, 'edict_mirror_duel');

  const pressureBonus = safePressure >= 1.25 ? Math.min(3, Math.floor((safePressure - 1.0) * 2.2)) : 0;
  let eliteQuota = (shuraDepth === 1
    ? (col >= 3 ? 3 : 2)
    : (shuraDepth === 2 ? (col >= 3 ? 4 : 3) : Math.min(7, 3 + Math.floor(shuraDepth * 0.85))))
    + pressureBonus;

  const meleeTypes = new Set(['ronin', 'samurai', 'ninja', 'lancer']);
  const rangedTypes = new Set(['talisman', 'parasol', 'monk']);

  for (let wIdx = 0; wIdx < waves.length; wIdx++) {
    const wave = waves[wIdx];
    let hasTether = wave.some((e) => e.eliteAffix === 'tether' || e.secondaryAffix === 'tether' || e.tertiaryAffix === 'tether');

    for (let i = 0; i < wave.length && eliteQuota > 0; i++) {
      const entry = wave[i];
      if (!entry || entry.eliteAffix) continue;

      let chosenAffix = pickShuraAffix();
      if (edictMirrorDuel && meleeTypes.has(entry.type) && Math.random() < 0.62) chosenAffix = pick(['blade_mirror', 'soul_drain']);
      else if (edictDuel && meleeTypes.has(entry.type) && Math.random() < 0.55) chosenAffix = 'duelist';
      else if (edictMirror && rangedTypes.has(entry.type) && Math.random() < 0.65) chosenAffix = 'mirror';
      else if (edictPyre && (entry.type === 'bomber' || entry.type === 'lancer') && Math.random() < 0.55) chosenAffix = 'volatile';
      else if (entry.type === 'samurai' && Math.random() < 0.52) chosenAffix = pick(['vanguard', 'tether', 'blade_mirror', 'duelist']);
      else if (entry.type === 'monk' && Math.random() < 0.62) chosenAffix = pick(['thunderbound', 'soul_drain']);
      else if (entry.type === 'ninja' && Math.random() < 0.55) chosenAffix = pick(['phantom', 'duelist', 'blade_mirror']);
      else if (entry.type === 'talisman' && Math.random() < 0.55) chosenAffix = pick(['mirror', 'thunderbound', 'soul_drain']);

      const rollDual = Math.random() < dualChance;
      const rollTriple = tripleEnabled && rollDual && Math.random() < tripleChance;

      if (entry.count > 1) {
        entry.count -= 1;
        wave.splice(i, 0, makeShuraEntry(entry.type, 1, shuraDepth, chosenAffix, null, rollDual, rollTriple));
        i += 1;
      } else {
        entry.eliteAffix = chosenAffix;
        if (rollDual) {
          entry.secondaryAffix = pickShuraAffix([chosenAffix]);
          if (rollTriple) {
            entry.tertiaryAffix = pickShuraAffix([chosenAffix, entry.secondaryAffix]);
          }
        }
      }
      if (chosenAffix === 'tether') hasTether = true;
      eliteQuota -= 1;
    }

    if (edictTether && !hasTether) {
      const allowD = Math.random() < dualChance;
      const allowT = tripleEnabled && allowD && Math.random() < tripleChance;
      wave.unshift(makeShuraEntry(
        actIdx === 0 ? 'samurai' : (wIdx % 2 === 0 ? 'talisman' : 'samurai'),
        1,
        shuraDepth,
        'tether',
        allowD ? pickShuraAffix(['tether']) : null,
        allowD,
        allowT
      ));
    }

    if (edictMirror && wIdx >= 1 && !wave.some((e) => e.eliteAffix === 'mirror' || e.secondaryAffix === 'mirror' || e.tertiaryAffix === 'mirror')) {
      const allowD = Math.random() < dualChance;
      const allowT = tripleEnabled && allowD && shuraDepth >= 4;
      wave.push(makeShuraEntry('talisman', 1, shuraDepth, 'mirror', null, allowD, allowT));
    }

    if (edictMirrorDuel && wIdx >= 1 && !wave.some((e) => e.eliteAffix === 'blade_mirror' || e.eliteAffix === 'soul_drain')) {
      const allowD = shuraDepth >= 2 || Math.random() < dualChance;
      wave.push(makeShuraEntry('samurai', 1, shuraDepth, 'blade_mirror', 'soul_drain', allowD, tripleEnabled));
    }
  }

  return waves;
}

function makeActCombatWaves(actIdx, col, shuraDepth, activeEdicts = [], adaptivePressure = 1.0) {
  const depthBoost = Math.min(7, Math.floor((shuraDepth + 1) / 2));

  if (actIdx === 0) {
    if (col === 0) {
      const waves = [
        [{ type: 'ronin', count: 3 + depthBoost }],
        [
          { type: 'ronin', count: 2 + depthBoost },
          { type: 'talisman', count: 1 + Math.floor(depthBoost / 2) }
        ]
      ];
      return shuraDepth >= 1 ? applyShuraCombatMutations(waves, actIdx, col, shuraDepth, activeEdicts, adaptivePressure) : waves;
    }
    if (col === 1) {
      const waves = [
        [
          { type: 'ronin', count: 2 + depthBoost },
          { type: 'talisman', count: 1 + Math.floor(depthBoost / 2) }
        ],
        [
          { type: 'ronin', count: 2 + depthBoost },
          { type: 'talisman', count: 1 },
          { type: 'bomber', count: 1 + (shuraDepth >= 3 ? 1 : 0) }
        ]
      ];
      return shuraDepth >= 1 ? applyShuraCombatMutations(waves, actIdx, col, shuraDepth, activeEdicts, adaptivePressure) : waves;
    }
    const waves = [
      [
        { type: 'ronin', count: 2 + depthBoost },
        { type: 'talisman', count: 2 + Math.floor(depthBoost / 3) }
      ],
      [
        { type: 'samurai', count: 1 + (shuraDepth >= 3 ? 1 : 0) },
        { type: 'ronin', count: 2 + Math.floor(depthBoost / 2) },
        { type: 'bomber', count: 1 + (col >= 3 ? 1 : 0) }
      ]
    ];
    if (col >= 4 || shuraDepth >= 2) {
      waves.push([
        { type: 'lancer', count: 1 + Math.floor(depthBoost / 2) },
        { type: 'samurai', count: 1 },
        { type: 'talisman', count: 1 + (shuraDepth > 0 ? 1 : 0) }
      ]);
    }
    return shuraDepth >= 1 ? applyShuraCombatMutations(waves, actIdx, col, shuraDepth, activeEdicts, adaptivePressure) : waves;
  }

  if (actIdx === 1) {
    const waves = [
      [
        { type: 'ninja', count: 2 + depthBoost },
        { type: 'talisman', count: 2 + Math.floor(depthBoost / 3) }
      ],
      [
        { type: 'parasol', count: 1 + (shuraDepth >= 3 ? 1 : 0) },
        { type: 'lancer', count: 1 + depthBoost },
        { type: 'ronin', count: 2 }
      ]
    ];
    if (col >= 2 || shuraDepth > 0) {
      waves.push([
        { type: 'samurai', count: 1 + (shuraDepth >= 4 ? 1 : 0) },
        { type: 'ninja', count: 2 + Math.floor(depthBoost / 2) },
        { type: 'bomber', count: 1 }
      ]);
    }
    if (col >= 4 && waves[2]) {
      waves[2].push({ type: 'monk', count: 1 + (shuraDepth >= 4 ? 1 : 0) });
    }
    return shuraDepth >= 1 ? applyShuraCombatMutations(waves, actIdx, col, shuraDepth, activeEdicts, adaptivePressure) : waves;
  }

  // actIdx >= 2: 云海白玉天坛精锐混编
  const lateBoost = col >= 4 ? 1 : 0;
  const waves = [
    [
      { type: 'lancer', count: 2 + (col >= 5 ? 1 : 0) + Math.floor(depthBoost / 2) },
      { type: 'talisman', count: 2 + depthBoost }
    ],
    [
      { type: 'monk', count: 1 + (shuraDepth >= 3 ? 1 : 0) },
      { type: 'parasol', count: 1 + (col >= 4 && shuraDepth > 0 ? 1 : 0) },
      { type: 'ninja', count: 2 + lateBoost + Math.floor(depthBoost / 2) }
    ],
    [
      { type: 'samurai', count: 1 + (shuraDepth > 0 || col >= 4 ? 1 : 0) },
      { type: 'lancer', count: 1 + (col >= 3 ? 1 : 0) },
      { type: 'bomber', count: 1 + (shuraDepth >= 3 ? 1 : 0) }
    ]
  ];
  return shuraDepth >= 1 ? applyShuraCombatMutations(waves, actIdx, col, shuraDepth, activeEdicts, adaptivePressure) : waves;
}

function makeEliteWaves(actIdx, col, shuraDepth, activeEdicts = [], adaptivePressure = 1.0) {
  if (shuraDepth >= 1) {
    const safePressure = Math.max(1.0, Number(adaptivePressure) || 1.0);
    const extra = Math.min(6, Math.floor((shuraDepth + 1) / 2));
    const allowDual = shuraDepth >= 2 || col >= 3 || safePressure >= 1.2;
    const bossCapDual = shuraDepth >= 1;
    const allowTriple = shuraDepth >= 3 || (shuraDepth >= 2 && safePressure >= 1.35);
    const lateBoost = col >= 4 ? 1 : 0;
    const hasTetherEdict = hasEdict(activeEdicts, 'edict_blood_tether');
    const hasMirrorDuel = hasEdict(activeEdicts, 'edict_mirror_duel');

    if (actIdx === 0) {
      return [
        [
          makeShuraEntry('samurai', 1, shuraDepth, 'tether', hasMirrorDuel ? 'blade_mirror' : 'vanguard', bossCapDual, allowTriple),
          makeShuraEntry('talisman', 1, shuraDepth, 'mirror', 'soul_drain', allowDual, false),
          { type: 'ronin', count: 2 + extra }
        ],
        [
          makeShuraEntry('ninja', 1, shuraDepth, hasMirrorDuel ? 'blade_mirror' : 'duelist', 'phantom', allowDual, allowTriple),
          makeShuraEntry('lancer', 1, shuraDepth, 'volatile', null, allowDual, false),
          { type: 'bomber', count: 1 + lateBoost }
        ],
        [
          makeShuraEntry('samurai', 1, shuraDepth, 'vanguard', hasTetherEdict ? 'tether' : 'frenzied', bossCapDual, allowTriple, 'soul_drain'),
          makeShuraEntry('talisman', 1, shuraDepth, 'thunderbound', 'soul_drain', allowDual, allowTriple),
          { type: 'lancer', count: 1 + extra }
        ]
      ];
    }

    if (actIdx === 1) {
      return [
        [
          makeShuraEntry('samurai', 1, shuraDepth, 'tether', 'vanguard', bossCapDual, allowTriple),
          makeShuraEntry('talisman', 1, shuraDepth, 'mirror', 'soul_drain', allowDual, false),
          { type: 'ninja', count: 2 + extra }
        ],
        [
          makeShuraEntry('parasol', 1, shuraDepth, 'mirror', 'thunderbound', allowDual, allowTriple),
          makeShuraEntry('ninja', 1, shuraDepth, hasMirrorDuel ? 'blade_mirror' : 'duelist', 'phantom', allowDual, allowTriple),
          makeShuraEntry('lancer', 1, shuraDepth, 'volatile', 'blade_mirror', allowDual, false)
        ],
        [
          makeShuraEntry('monk', 1, shuraDepth, 'thunderbound', hasTetherEdict ? 'tether' : 'soul_drain', bossCapDual, allowTriple, 'mirror'),
          makeShuraEntry('samurai', 1, shuraDepth, 'duelist', 'frenzied', bossCapDual, allowTriple, 'blade_mirror'),
          { type: 'bomber', count: 1 + lateBoost }
        ]
      ];
    }

    return [
      [
        makeShuraEntry('samurai', 1, shuraDepth, 'tether', 'vanguard', bossCapDual, allowTriple, 'blade_mirror'),
        makeShuraEntry('talisman', 1, shuraDepth, 'mirror', 'thunderbound', allowDual, allowTriple, 'soul_drain'),
        makeShuraEntry('ninja', 1, shuraDepth, 'duelist', 'phantom', allowDual, allowTriple),
        { type: 'lancer', count: 1 + extra }
      ],
      [
        makeShuraEntry('parasol', 1, shuraDepth, 'mirror', 'tether', allowDual, allowTriple),
        makeShuraEntry('lancer', 1, shuraDepth, 'volatile', 'frenzied', allowDual, allowTriple),
        makeShuraEntry('ronin', 1, shuraDepth, hasMirrorDuel ? 'blade_mirror' : 'duelist', 'soul_drain', allowDual, false),
        { type: 'bomber', count: 1 + lateBoost }
      ],
      [
        makeShuraEntry('monk', 1, shuraDepth, 'thunderbound', 'soul_drain', bossCapDual, allowTriple, 'vanguard'),
        makeShuraEntry('samurai', 1, shuraDepth, 'vanguard', 'frenzied', bossCapDual, allowTriple, 'blade_mirror'),
        makeShuraEntry('ninja', 1, shuraDepth, 'phantom', 'duelist', allowDual, allowTriple),
        { type: 'talisman', count: 1 + extra }
      ]
    ];
  }

  const affixA = pick(ELITE_AFFIXES);
  const affixB = pick(ELITE_AFFIXES.filter((a) => a !== affixA)) || affixA;
  const extra = Math.min(2, Math.floor(shuraDepth / 2));
  const lateElite = col >= 4 ? 1 : 0;

  if (actIdx === 0) {
    return [
      [
        { type: 'samurai', count: 1, eliteAffix: affixA },
        { type: 'talisman', count: 2 }
      ],
      [
        { type: 'lancer', count: 1, eliteAffix: affixB },
        { type: 'ronin', count: 2 + extra + lateElite },
        { type: 'bomber', count: 1 }
      ]
    ];
  }

  if (actIdx === 1) {
    return [
      [
        { type: 'parasol', count: 1, eliteAffix: affixA },
        { type: 'ninja', count: 2 + extra + lateElite }
      ],
      [
        { type: 'monk', count: 1, eliteAffix: affixB },
        { type: 'lancer', count: 1 + (lateElite > 0 && shuraDepth > 0 ? 1 : 0) },
        { type: 'talisman', count: 2 }
      ]
    ];
  }

  return [
    [
      { type: 'monk', count: 1, eliteAffix: affixA },
      { type: 'parasol', count: 1, eliteAffix: affixB },
      { type: 'ninja', count: 2 + lateElite }
    ],
    [
      { type: 'samurai', count: 1, eliteAffix: pick(ELITE_AFFIXES) },
      { type: 'lancer', count: 2 + extra },
      { type: 'talisman', count: 2 }
    ],
    [
      { type: 'bomber', count: 1 + extra },
      { type: 'ninja', count: 2 },
      { type: 'samurai', count: 1 + lateElite }
    ]
  ];
}

export function getEncounterConfig(
  actIndex = 0,
  col = 0,
  nodeType = 'combat',
  shuraDepth = 0,
  activeEdicts = [],
  adaptivePressure = 1
) {
  const safeAct = Math.max(0, Math.min(ACTS.length - 1, actIndex % ACTS.length));
  const safeDepth = Math.max(0, Number(shuraDepth) || 0);
  const safePressure = Math.max(1.0, Number(adaptivePressure) || 1.0);
  const edictIds = normalizeEdictIds(activeEdicts);
  const props = buildArenaProps(nodeType, safeAct);

  const hasThunderAltar = edictIds.includes('edict_thunder_altar');
  const hasRelentless = edictIds.includes('edict_relentless_tide');
  const hasOverlordHunt = edictIds.includes('edict_overlord_hunt');
  const shuraSilverMult = Number(
    ((1 + safeDepth * 0.28)
      * (safeDepth > 0 && hasRelentless ? 1.2 : 1.0)
      * (safeDepth > 0 && hasOverlordHunt ? 1.22 : 1.0)).toFixed(3)
  );
  const shuraJadeBonus = safeDepth > 0
    ? safeDepth * 10
      + (hasRelentless ? Math.round(safeDepth * 3 + 4) : 0)
      + (hasOverlordHunt ? Math.round(safeDepth * 4 + 8) : 0)
    : 0;
  const pressureTempoCut = safePressure > 1.0 ? Math.min(2.2, (safePressure - 1.0) * 1.1) : 0;
  const beaconInterval = safeDepth > 0
    ? (hasThunderAltar
      ? Math.max(4.5, 10.5 - (safeDepth - 1) * 0.65 - pressureTempoCut)
      : Math.max(5.5, 12.5 - (safeDepth - 1) * 0.75 - pressureTempoCut))
    : 0;
  const reinforceGraceSec = safeDepth > 0
    ? (hasRelentless
      ? Math.max(2.6, 6.8 - safeDepth * 0.52 - pressureTempoCut * 0.5)
      : Math.max(3.6, 9.6 - safeDepth * 0.62 - pressureTempoCut * 0.5))
    : 0;
  const hasShuraHunter = (nodeType === 'combat' || nodeType === 'elite')
    && safeDepth > 0
    && (hasOverlordHunt || safePressure >= 1.25 || (safeDepth >= 2 && nodeType === 'elite'));

  if (nodeType === 'teahouse' || nodeType === 'shop' || nodeType === 'shrine') {
    return {
      waves: [],
      props,
      rewardSilver: 0,
      rewardJade: 0,
      shuraDepth: safeDepth,
      beaconInterval: 0,
      reinforceGraceSec: 0,
      shuraSilverMult,
      shuraJadeBonus,
      activeEdicts: edictIds,
      adaptivePressure: safePressure,
      hasShuraHunter: false
    };
  }

  if (nodeType === 'boss') {
    return {
      waves: [],
      props,
      rewardSilver: Math.round((130 + safeAct * 45) * shuraSilverMult),
      rewardJade: Math.round(55 + safeAct * 28 + shuraJadeBonus),
      shuraDepth: safeDepth,
      beaconInterval,
      reinforceGraceSec: 0,
      shuraSilverMult,
      shuraJadeBonus,
      activeEdicts: edictIds,
      adaptivePressure: safePressure,
      hasShuraHunter: false
    };
  }

  if (nodeType === 'elite') {
    return {
      waves: makeEliteWaves(safeAct, col, safeDepth, edictIds, safePressure),
      props,
      rewardSilver: Math.round((78 + safeAct * 24 + col * 8) * shuraSilverMult),
      rewardJade: Math.round(28 + safeAct * 12 + shuraJadeBonus),
      shuraDepth: safeDepth,
      beaconInterval,
      reinforceGraceSec,
      shuraSilverMult,
      shuraJadeBonus,
      activeEdicts: edictIds,
      adaptivePressure: safePressure,
      hasShuraHunter
    };
  }

  return {
    waves: makeActCombatWaves(safeAct, col, safeDepth, edictIds, safePressure),
    props,
    rewardSilver: Math.round((46 + safeAct * 16 + col * 7 + randInt(-3, 5)) * shuraSilverMult),
    rewardJade: Math.round(14 + safeAct * 7 + shuraJadeBonus),
    shuraDepth: safeDepth,
    beaconInterval,
    reinforceGraceSec,
    shuraSilverMult,
    shuraJadeBonus,
    activeEdicts: edictIds,
    adaptivePressure: safePressure,
    hasShuraHunter
  };
}
