/**
 * 白昼残樱 · 断风录 — 幕次结构、分支地图与战局编成
 */

import { ARENA } from '../core/constants.js';
import { pick, rand, randInt, shuffle } from '../core/math.js';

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

function makeActCombatWaves(actIdx, col, shuraDepth) {
  const depthBoost = Math.min(3, Math.floor(shuraDepth / 2));

  if (actIdx === 0) {
    if (col === 0) {
      return [
        [{ type: 'ronin', count: 3 + depthBoost }],
        [
          { type: 'ronin', count: 2 + depthBoost },
          { type: 'talisman', count: 1 }
        ]
      ];
    }
    if (col === 1) {
      return [
        [
          { type: 'ronin', count: 2 + depthBoost },
          { type: 'talisman', count: 1 }
        ],
        [
          { type: 'ronin', count: 2 + depthBoost },
          { type: 'talisman', count: 1 },
          { type: 'bomber', count: 1 }
        ]
      ];
    }
    const waves = [
      [
        { type: 'ronin', count: 2 + depthBoost },
        { type: 'talisman', count: 2 }
      ],
      [
        { type: 'samurai', count: 1 },
        { type: 'ronin', count: 2 },
        { type: 'bomber', count: 1 + (col >= 3 ? 1 : 0) }
      ]
    ];
    if (col >= 4) {
      waves.push([
        { type: 'lancer', count: 1 },
        { type: 'samurai', count: 1 },
        { type: 'talisman', count: 1 + (shuraDepth > 0 ? 1 : 0) }
      ]);
    }
    return waves;
  }

  if (actIdx === 1) {
    const waves = [
      [
        { type: 'ninja', count: 2 + depthBoost },
        { type: 'talisman', count: 2 }
      ],
      [
        { type: 'parasol', count: 1 },
        { type: 'lancer', count: 1 + depthBoost },
        { type: 'ronin', count: 2 }
      ]
    ];
    if (col >= 2 || shuraDepth > 0) {
      waves.push([
        { type: 'samurai', count: 1 },
        { type: 'ninja', count: 2 },
        { type: 'bomber', count: 1 }
      ]);
    }
    if (col >= 4) {
      waves[2].push({ type: 'monk', count: 1 });
    }
    return waves;
  }

  // actIdx >= 2: 云海白玉天坛精锐混编
  const lateBoost = col >= 4 ? 1 : 0;
  return [
    [
      { type: 'lancer', count: 2 + (col >= 5 ? 1 : 0) },
      { type: 'talisman', count: 2 + depthBoost }
    ],
    [
      { type: 'monk', count: 1 },
      { type: 'parasol', count: 1 + (col >= 4 && shuraDepth > 0 ? 1 : 0) },
      { type: 'ninja', count: 2 + lateBoost }
    ],
    [
      { type: 'samurai', count: 1 + (shuraDepth > 0 || col >= 4 ? 1 : 0) },
      { type: 'lancer', count: 1 + (col >= 3 ? 1 : 0) },
      { type: 'bomber', count: 1 }
    ]
  ];
}

function makeEliteWaves(actIdx, col, shuraDepth) {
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

export function getEncounterConfig(actIndex = 0, col = 0, nodeType = 'combat', shuraDepth = 0) {
  const safeAct = Math.max(0, Math.min(ACTS.length - 1, actIndex % ACTS.length));
  const props = buildArenaProps(nodeType, safeAct);

  if (nodeType === 'teahouse' || nodeType === 'shop' || nodeType === 'shrine') {
    return {
      waves: [],
      props,
      rewardSilver: 0,
      rewardJade: 0
    };
  }

  const shuraSilverMult = 1 + shuraDepth * 0.25;
  const shuraJadeBonus = shuraDepth * 8;

  if (nodeType === 'boss') {
    return {
      waves: [],
      props,
      rewardSilver: Math.round((130 + safeAct * 45) * shuraSilverMult),
      rewardJade: Math.round(55 + safeAct * 28 + shuraJadeBonus)
    };
  }

  if (nodeType === 'elite') {
    return {
      waves: makeEliteWaves(safeAct, col, shuraDepth),
      props,
      rewardSilver: Math.round((78 + safeAct * 24 + col * 8) * shuraSilverMult),
      rewardJade: Math.round(28 + safeAct * 12 + shuraJadeBonus)
    };
  }

  return {
    waves: makeActCombatWaves(safeAct, col, shuraDepth),
    props,
    rewardSilver: Math.round((46 + safeAct * 16 + col * 7 + randInt(-3, 5)) * shuraSilverMult),
    rewardJade: Math.round(14 + safeAct * 7 + shuraJadeBonus)
  };
}
