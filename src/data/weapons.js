/**
 * 白昼残樱 · 断风录 — 武器数据契约
 * 四柄手感与构筑迥异的名刀，配色严格遵循白昼日光高对比水墨审美。
 */

export const WEAPONS = [
  {
    id: 'yukibashiri',
    name: '雪走',
    title: '轻岚良业物',
    styleTag: '均衡 · 疾切',
    description: '刀身轻薄如初雪过隙，三段连斩衔接圆融。起手迅疾、踏步舒展，无论弹反抑或居合皆无短板。',
    unlockHint: '初始佩刀',
    unlockCost: 0,
    stats: {
      baseDamage: 30,
      slashRadius: 118,
      attackCooldown: 0.24,
      lungeMult: 1.0,
      comboCount: 3,
      heavyStepIndex: 2,
      critChance: 0.16,
      critMult: 1.75,
      iaiMaxCharges: 2,
      iaiCooldown: 4.8,
      iaiDistance: 292,
      iaiDamageMult: 1.85,
      iaiMultiDash: 1,
      chargeIai: false,
      postureDmgMult: 1.0,
      moveSpeed: 318
    },
    palette: {
      bladeColor: '#f5f9fc',
      guardColor: '#3b6ea8',
      sheathColor: '#dce3ea',
      haoriColor: '#f7f3eb',
      haoriAccent: '#d94f56',
      scarfColor: '#e46278',
      slashFillLight: 'rgba(255, 250, 251, 0.88)',
      slashEdgeLight: '#d94a5a',
      slashFillHeavy: 'rgba(232, 244, 255, 0.92)',
      slashEdgeHeavy: '#2c68a3',
      iaiColor: '#df4c6b'
    }
  },
  {
    id: 'hotarumaru',
    name: '萤丸',
    title: '破阵大太刀',
    styleTag: '重斩 · 崩势',
    description: '刃长重厚，须沉肩踏步方能挥满。二段斩击大开大合，末段横扫兼具广域压制与极高架势击破力。',
    unlockHint: '初始佩刀',
    unlockCost: 0,
    stats: {
      baseDamage: 46,
      slashRadius: 146,
      attackCooldown: 0.34,
      lungeMult: 1.28,
      comboCount: 2,
      heavyStepIndex: 1,
      critChance: 0.14,
      critMult: 1.9,
      iaiMaxCharges: 1,
      iaiCooldown: 6.0,
      iaiDistance: 264,
      iaiDamageMult: 2.35,
      iaiMultiDash: 1,
      chargeIai: false,
      postureDmgMult: 1.45,
      moveSpeed: 288
    },
    palette: {
      bladeColor: '#fcf6e0',
      guardColor: '#b57f24',
      sheathColor: '#3e5c4a',
      haoriColor: '#edf3e9',
      haoriAccent: '#c48f2e',
      scarfColor: '#d48628',
      slashFillLight: 'rgba(255, 250, 224, 0.88)',
      slashEdgeLight: '#c48824',
      slashFillHeavy: 'rgba(255, 232, 178, 0.94)',
      slashEdgeHeavy: '#b34b2b',
      iaiColor: '#d49a26'
    }
  },
  {
    id: 'murasame',
    name: '村雨',
    title: '骤霁双绝刀',
    styleTag: '连段 · 双居合',
    description: '出刀如梅雨斜落，四段连斩节律密如骤鼓。独具二连疾行居合之法，往返穿阵间落雨成锋。',
    unlockHint: '初始佩刀',
    unlockCost: 0,
    stats: {
      baseDamage: 22,
      slashRadius: 108,
      attackCooldown: 0.175,
      lungeMult: 1.12,
      comboCount: 4,
      heavyStepIndex: 3,
      critChance: 0.24,
      critMult: 1.68,
      iaiMaxCharges: 3,
      iaiCooldown: 4.1,
      iaiDistance: 332,
      iaiDamageMult: 1.45,
      iaiMultiDash: 2,
      chargeIai: false,
      postureDmgMult: 0.9,
      moveSpeed: 350
    },
    palette: {
      bladeColor: '#eaf6fa',
      guardColor: '#2c6a8c',
      sheathColor: '#436b7c',
      haoriColor: '#e6f0f5',
      haoriAccent: '#2d5f85',
      scarfColor: '#3988b0',
      slashFillLight: 'rgba(232, 249, 255, 0.88)',
      slashEdgeLight: '#2c7ea6',
      slashFillHeavy: 'rgba(208, 237, 252, 0.93)',
      slashEdgeHeavy: '#1e4e76',
      iaiColor: '#2e88b5'
    }
  },
  {
    id: 'mumei',
    name: '无铭',
    title: '蓄意古素刃',
    styleTag: '剑意 · 爆发',
    description: '刀茎无铭，刃脊微含旧霜。连斩与招架皆可积蓄「剑意」，拔刀居合时尽数倾泻，断金裂石。',
    unlockHint: '通关第一幕或消耗 120 玉魂解锁',
    unlockCost: 120,
    stats: {
      baseDamage: 34,
      slashRadius: 124,
      attackCooldown: 0.26,
      lungeMult: 1.08,
      comboCount: 3,
      heavyStepIndex: 2,
      critChance: 0.2,
      critMult: 1.85,
      iaiMaxCharges: 2,
      iaiCooldown: 5.2,
      iaiDistance: 316,
      iaiDamageMult: 2.05,
      iaiMultiDash: 1,
      chargeIai: true,
      postureDmgMult: 1.25,
      moveSpeed: 314
    },
    palette: {
      bladeColor: '#f8f6f2',
      guardColor: '#a8443e',
      sheathColor: '#696d75',
      haoriColor: '#eceae4',
      haoriAccent: '#363d47',
      scarfColor: '#c2433d',
      slashFillLight: 'rgba(248, 244, 236, 0.90)',
      slashEdgeLight: '#3b4754',
      slashFillHeavy: 'rgba(255, 234, 228, 0.94)',
      slashEdgeHeavy: '#b53a35',
      iaiColor: '#c9433d'
    }
  }
];

/**
 * 根据武器 ID 检索佩刀定义，未命中时回退至初始佩刀雪走。
 */
export function getWeaponById(id) {
  return WEAPONS.find((w) => w.id === id) || WEAPONS[0];
}
