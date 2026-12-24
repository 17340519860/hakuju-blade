/**
 * HAKUJU: Blade of Drifting Petals
 * Core constants, daylight palettes, combat physics, school/rarity metadata,
 * and runtime drop-in PNG sprite asset hooks.
 */

export const ARENA = {
  W: 1360,
  H: 820,
  MARGIN: 68
};

export const COMBAT_PHYSICS = {
  SLASH_DUR_LIGHT: 0.145,
  SLASH_DUR_HEAVY: 0.168,
  SLASH_HALF_SPAN_LIGHT: 1.24,
  SLASH_HALF_SPAN_HEAVY: 1.58,
  TAIL_POWER: 0.72,
  LUNGE_SPEED_LIGHT: 300,
  LUNGE_SPEED_HEAVY: 390,
  LUNGE_DAMPING: 0.0004,
  HITSTOP_LIGHT: 0.065,
  HITSTOP_HEAVY: 0.085,
  HITSTOP_PARRY: 0.095,
  HITSTOP_IAI_POP: 0.055,
  HITSTOP_CAP: 0.140,
  SPLIT_OFFSET_LIGHT: 8.5,
  SPLIT_OFFSET_HEAVY: 11.0,
  SPLIT_DECAY_DUR: 0.19,
  IAI_SHEATHE_DELAY: 0.18,
  IAI_STAGGER_STEP: 0.04,
  IAI_HIT_RADIUS_PAD: 34,
  INPUT_BUFFER_SEC: 0.18,
  COMBO_RESET_SEC: 0.62,
  PARRY_WINDOW_MIN: 0.56,
  PARRY_WINDOW_MAX: 1.04,
  PARRY_ACTIVE_GRACE_SEC: 0.14,
  PLAYER_PARRY_FRAMES_SEC: 0.12,
  POSTURE_BREAK_STUN: 2.8
};

export const ACT_THEMES = {
  act1_sakura: {
    id: 'act1_sakura',
    name: '晨雾樱庭',
    subtitle: '落樱纷飞的神社石庭',
    particleType: 'petal',
    bgBase: '#efe8db',
    groundBase: '#f4efe6',
    groundAlt: '#ede4d5',
    tileLine: '#dfd5c5',
    tileHighlight: 'rgba(255, 252, 245, 0.72)',
    borderColor: '#e4d8c6',
    borderAccent: '#d9534f',
    railColor: '#d9534f',
    railWood: '#8c6d56',
    shadowColor: 'rgba(116, 98, 86, 0.14)',
    mistColor: 'rgba(255, 248, 242, 0.36)',
    sunRayColor: 'rgba(255, 246, 224, 0.26)',
    waterBase: '#cbe4e8',
    waterDeep: '#b2d5dc',
    waterShimmer: 'rgba(255, 255, 255, 0.58)',
    pondEdge: '#d7cec0',
    cloudLight: '#ffffff',
    cloudMid: '#f6f1ea',
    cloudShadow: '#e6ddd2',
    particleColors: ['#f9a8c4', '#ffd6e5', '#f7b8cf', '#fff2f6'],
    inkMarkColor: 'rgba(62, 54, 58, 0.24)',
    ambientTint: 'rgba(255, 228, 232, 0.10)',
    canopyColor: 'rgba(244, 168, 194, 0.22)',
    branchColor: 'rgba(104, 78, 70, 0.18)',
    textInk: '#1e293b',
    accentColor: '#dc4a4a'
  },
  act2_bamboo: {
    id: 'act2_bamboo',
    name: '翠岚竹苑',
    subtitle: '清风拂竹的溪涧石阶',
    particleType: 'bamboo',
    bgBase: '#e3ede1',
    groundBase: '#eef4ec',
    groundAlt: '#e4eee2',
    tileLine: '#cfdfd0',
    tileHighlight: 'rgba(250, 255, 249, 0.72)',
    borderColor: '#d6e3d4',
    borderAccent: '#4f9a65',
    railColor: '#6f8f6e',
    railWood: '#7a8a68',
    shadowColor: 'rgba(78, 112, 92, 0.15)',
    mistColor: 'rgba(240, 250, 244, 0.38)',
    sunRayColor: 'rgba(246, 255, 228, 0.24)',
    waterBase: '#c7e3de',
    waterDeep: '#a7cec8',
    waterShimmer: 'rgba(255, 255, 255, 0.56)',
    pondEdge: '#b8d4c4',
    cloudLight: '#f8fcf7',
    cloudMid: '#e8f2e8',
    cloudShadow: '#cfe1d2',
    particleColors: ['#67b279', '#88c996', '#519d66', '#b7dfbf'],
    inkMarkColor: 'rgba(46, 70, 56, 0.22)',
    ambientTint: 'rgba(208, 240, 218, 0.12)',
    canopyColor: 'rgba(92, 162, 110, 0.18)',
    branchColor: 'rgba(72, 116, 84, 0.16)',
    textInk: '#1e293b',
    accentColor: '#3f8f5c'
  },
  act3_jade: {
    id: 'act3_jade',
    name: '云海白玉天坛',
    subtitle: '长风破云的日晷高台',
    particleType: 'feather',
    bgBase: '#dbeaf6',
    groundBase: '#f6f8fb',
    groundAlt: '#edf2f8',
    tileLine: '#dce4ef',
    tileHighlight: 'rgba(255, 255, 255, 0.86)',
    borderColor: '#e8eef6',
    borderAccent: '#d8b268',
    railColor: '#d8b268',
    railWood: '#c9a661',
    shadowColor: 'rgba(104, 128, 158, 0.14)',
    mistColor: 'rgba(255, 255, 255, 0.44)',
    sunRayColor: 'rgba(255, 244, 206, 0.30)',
    waterBase: '#cfe6f7',
    waterDeep: '#b2d4ee',
    waterShimmer: 'rgba(255, 255, 255, 0.72)',
    pondEdge: '#d8b268',
    cloudLight: '#ffffff',
    cloudMid: '#eef5fc',
    cloudShadow: '#cfe6f7',
    particleColors: ['#ffffff', '#f5ebd1', '#e8f1fb', '#f3d99d'],
    inkMarkColor: 'rgba(56, 74, 102, 0.20)',
    ambientTint: 'rgba(248, 238, 208, 0.11)',
    canopyColor: 'rgba(216, 178, 104, 0.14)',
    branchColor: 'rgba(182, 148, 86, 0.14)',
    textInk: '#1e293b',
    accentColor: '#c4963e'
  }
};

export const SCHOOL_META = {
  wind: {
    id: 'wind',
    name: '疾风流',
    color: '#2e8b7d',
    bgTint: 'rgba(46, 139, 125, 0.11)',
    badge: '风',
    resonance2Name: '疾风二相 · 追岚',
    resonance2: '挥斩垫步与刃风范围 +18%，攻击速度 +10%',
    resonance3Name: '疾风三相 · 断尘',
    resonance3: '每第 3 次挥斩额外释出一道贯穿风弧（0.65x 伤害，可斩破符箓），移动速度 +14%',
    resonance4Name: '疾风四相 · 万岚绝空',
    resonance4: '攻速再 +14%，每第 2 次挥斩即释双道贯穿风弧，破界疾风心法伤害额外 +18%'
  },
  iai: {
    id: 'iai',
    name: '居合流',
    color: '#dc4a4a',
    bgTint: 'rgba(220, 74, 74, 0.11)',
    badge: '刃',
    resonance2Name: '居合二相 · 藏锋',
    resonance2: '居合充能冷却缩减 18%，居合延迟爆裂伤害 +25%',
    resonance3Name: '居合三相 · 残月',
    resonance3: '居合穿过 2 名及以上敌人（或命中破势态首领）立即返还 1 层居合充能，并在收刀终点散射 4 枚追踪樱刃（每枚 0.32x 伤害）',
    resonance4Name: '居合四相 · 断界一闪',
    resonance4: '居合无敌与延爆范围 +35%，居合击杀或破势触发全屏裂空斩线追击'
  },
  thunder: {
    id: 'thunder',
    name: '鸣雷流',
    color: '#3b6ea8',
    bgTint: 'rgba(59, 110, 168, 0.11)',
    badge: '雷',
    resonance2Name: '鸣雷二相 · 听锋',
    resonance2: '招架判定窗口放宽 +18%，全部架势削减 +28%',
    resonance3Name: '鸣雷三相 · 天罚',
    resonance3: '招架或斩返弹幕时召落双道连锁天雷（主目标 0.95x + 连锁 2 目标）；近战招架成功额外返还 1 层居合充能（1.5s 冷却）',
    resonance4Name: '鸣雷四相 · 九霄天殛',
    resonance4: '招架/暴击召落连锁天雷并施加感电（受伤害 +22%），雷系架势伤害 +35%'
  },
  crimson: {
    id: 'crimson',
    name: '绯樱流',
    color: '#c94c7a',
    bgTint: 'rgba(201, 76, 122, 0.11)',
    badge: '绯',
    resonance2Name: '绯樱二相 · 染绯',
    resonance2: '暴击率 +10%，对带绯印目标伤害 +22%，低血处决阈值额外 +5%（无断命裂隙时提供 8% 杂兵斩杀线）',
    resonance3Name: '绯樱三相 · 尽散',
    resonance3: '击杀带绯印或流血状态敌人时爆发半径 115px 绯樱莲波（0.85x 伤害并传染 1 层绯印），同时回复 3 点气血（0.6s 冷却）',
    resonance4Name: '绯樱四相 · 血樱尽灭',
    resonance4: '绯印爆裂直接附加双倍处决斩杀判定并回复护盾，击杀叠杀意加速'
  },
  ink: {
    id: 'ink',
    name: '水墨流',
    color: '#475569',
    bgTint: 'rgba(71, 85, 105, 0.11)',
    badge: '墨',
    resonance2Name: '水墨二相 · 濡毫',
    resonance2: '墨影分身、护身飞剑、墨符与太极阵持续时间 +30%，水墨系伤害 +22%',
    resonance3Name: '水墨三相 · 泼彩',
    resonance3: '每次释放居合时在起点生成 2 枚追敌墨符（附带 1.2s 减速），并立即刷新所有护身剑影的命中冷却',
    resonance4Name: '水墨四相 · 墨海无涯',
    resonance4: '所有水墨实体与墨域范围 +30%、伤害 +35%，墨影复刻必定暴击'
  },
  heavy: {
    id: 'heavy',
    name: '崩山流',
    color: '#b07b2c',
    bgTint: 'rgba(176, 123, 44, 0.11)',
    badge: '岩',
    resonance2Name: '崩山二相 · 磐石',
    resonance2: '重斩与蓄力破甲斩伤害 +22%，每房间开战获得 15 点护盾，受击击退减半',
    resonance3Name: '崩山三相 · 裂岳',
    resonance3: '对破势目标的重斩暴击倍率提升至 2.0x；敌兵被击退撞击墙垣或庭院器具时承受 2.0x 崩撞伤害并眩晕 1.1s',
    resonance4Name: '崩山四相 · 裂岳碎穹',
    resonance4: '重斩/破甲斩附带碎甲（无视 50% 减伤）与裂地冲击线，开战护盾翻倍'
  }
};

export const RARITY_META = {
  common: {
    name: '凡品',
    color: '#64748b',
    border: 'rgba(148, 163, 184, 0.55)',
    bgTint: 'rgba(241, 245, 249, 0.85)'
  },
  rare: {
    name: '名物',
    color: '#3b6ea8',
    border: 'rgba(59, 110, 168, 0.52)',
    bgTint: 'rgba(232, 241, 252, 0.88)'
  },
  legendary: {
    name: '绝品',
    color: '#c48a28',
    border: 'rgba(216, 178, 104, 0.82)',
    bgTint: 'rgba(255, 248, 229, 0.92)'
  },
  ascended: {
    name: '破界超凡',
    color: '#b83232',
    accent: '#e8a934',
    border: 'rgba(232, 169, 52, 0.92)',
    bgTint: 'rgba(184, 50, 50, 0.14)'
  }
};

const _spriteObjectUrls = new Map();

function resolveSpriteTarget(slotKey) {
  if (typeof slotKey !== 'string' || !slotKey) return null;
  if (slotKey === 'playerBodyPng' || slotKey === 'katanaPng') {
    return { container: SPRITE_ASSETS, key: slotKey, id: slotKey };
  }
  if (slotKey.startsWith('enemies.')) {
    const key = slotKey.slice(8);
    if (key in SPRITE_ASSETS.enemies) {
      return { container: SPRITE_ASSETS.enemies, key, id: `enemies.${key}` };
    }
    return null;
  }
  if (slotKey.startsWith('bosses.')) {
    const key = slotKey.slice(7);
    if (key in SPRITE_ASSETS.bosses) {
      return { container: SPRITE_ASSETS.bosses, key, id: `bosses.${key}` };
    }
    return null;
  }
  if (slotKey in SPRITE_ASSETS.enemies) {
    return { container: SPRITE_ASSETS.enemies, key: slotKey, id: `enemies.${slotKey}` };
  }
  if (slotKey in SPRITE_ASSETS.bosses) {
    return { container: SPRITE_ASSETS.bosses, key: slotKey, id: `bosses.${slotKey}` };
  }
  return null;
}

function revokeSlotObjectUrl(slotId) {
  const prevUrl = _spriteObjectUrls.get(slotId);
  if (prevUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(prevUrl);
    } catch (_err) {
      // ignore cleanup failures
    }
  }
  _spriteObjectUrls.delete(slotId);
}

export const SPRITE_ASSETS = {
  playerBodyPng: null,
  katanaPng: null,
  enemies: {
    ronin: null,
    talisman: null,
    samurai: null,
    ninja: null,
    parasol: null,
    monk: null,
    lancer: null,
    bomber: null
  },
  bosses: {
    fujiwara: null,
    suiyu: null,
    kyogetsu: null
  },

  /**
   * Drop-in runtime PNG override helper.
   * Accepts a slotKey like 'playerBodyPng', 'katanaPng', 'enemies.ronin',
   * 'bosses.fujiwara', or short key 'ronin', and a File/Blob/URL/dataURL (or null to clear).
   */
  loadFromFile(slotKey, fileOrUrl) {
    const target = resolveSpriteTarget(slotKey);
    if (!target) {
      return Promise.reject(new Error(`Unknown sprite asset slot: ${String(slotKey)}`));
    }

    if (fileOrUrl == null || fileOrUrl === '') {
      revokeSlotObjectUrl(target.id);
      target.container[target.key] = null;
      return Promise.resolve(null);
    }

    if (typeof Image === 'undefined') {
      return Promise.resolve(null);
    }

    let src = '';
    let createdObjectUrl = null;
    if (typeof fileOrUrl === 'string') {
      src = fileOrUrl;
    } else if (typeof Blob !== 'undefined' && fileOrUrl instanceof Blob) {
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        createdObjectUrl = URL.createObjectURL(fileOrUrl);
        src = createdObjectUrl;
      } else if (typeof FileReader !== 'undefined') {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            SPRITE_ASSETS.loadFromFile(slotKey, String(reader.result || '')).then(resolve, reject);
          };
          reader.onerror = () => reject(new Error('Failed to read sprite file'));
          reader.readAsDataURL(fileOrUrl);
        });
      } else {
        return Promise.resolve(null);
      }
    } else {
      return Promise.reject(new Error('Invalid sprite source: expected File, Blob, URL string, or null'));
    }

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        revokeSlotObjectUrl(target.id);
        if (createdObjectUrl) {
          _spriteObjectUrls.set(target.id, createdObjectUrl);
        }
        target.container[target.key] = img;
        resolve(img);
      };
      img.onerror = () => {
        if (createdObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          try {
            URL.revokeObjectURL(createdObjectUrl);
          } catch (_err) {
            // ignore cleanup failures
          }
        }
        reject(new Error(`Failed to load sprite image for slot: ${target.id}`));
      };
      img.src = src;
    });
  }
};
