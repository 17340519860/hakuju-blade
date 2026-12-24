/**
 * 白昼残樱 · 断风录 — 心法、遗物、神锻淬玉与破界共鸣数据契约
 * 含 6 大流派 30 项心法（基础 Lv.1~Lv.3，破界 Lv.4~Lv.99）、
 * 18 件遗物、4 项无限叠加神锻淬玉与 2/3/4 相流派共鸣判定。
 */

import { SCHOOL_META } from '../core/constants.js';
import { rand, shuffle } from '../core/math.js';

const SCHOOL_IDS = ['wind', 'iai', 'thunder', 'crimson', 'ink', 'heavy'];

export const PERK_BASE_MAX_LEVEL = 3;
const PERK_HARD_MAX_LEVEL = 99;

export const RESONANCE_DEFS = Object.fromEntries(
  SCHOOL_IDS.map((k) => [
    k,
    {
      2: { name: SCHOOL_META[k].resonance2Name, description: SCHOOL_META[k].resonance2 },
      3: { name: SCHOOL_META[k].resonance3Name, description: SCHOOL_META[k].resonance3 },
      4: { name: SCHOOL_META[k].resonance4Name, description: SCHOOL_META[k].resonance4 }
    }
  ])
);

function buildLevelText(lv, baseLines, ascendFormatter) {
  const safeLv = Math.max(1, Math.floor(Number(lv) || 1));
  if (safeLv <= PERK_BASE_MAX_LEVEL) {
    return baseLines[Math.min(baseLines.length - 1, safeLv - 1)] || baseLines[0] || '';
  }
  const ascendTier = safeLv - PERK_BASE_MAX_LEVEL;
  if (typeof ascendFormatter === 'function') {
    return `【破界 +${ascendTier}】${ascendFormatter(ascendTier, safeLv)}`;
  }
  return `【破界 +${ascendTier}】在 Lv.3 极意基础上，威力 +${ascendTier * 22}%、触发范围与频次进一步突破。`;
}

export const PERKS = [
  // ---- 疾风流 (wind) ----
  {
    id: 'zanshin_wave',
    name: '残心剑波',
    school: 'wind',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '风',
    summary: '连斩末段向前挥出穿透气刃。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '连斩重斩段额外释放 1 道剑波，造成 55% 攻击力伤害。',
        '连斩重斩段释放 1 道宽幅剑波，造成 78% 攻击力伤害并提升 18% 射速。',
        '连斩重斩段释放 3 道扇形剑波，主波 95%、侧波 55% 伤害且可斩破符箓。'
      ],
      (a) => `剑波威力再 +${a * 24}%（主波 ${95 + a * 24}% 攻击力），扇形风幅 +${Math.min(90, a * 12)}%，射速 +${a * 10}%${a >= 2 ? `，并追加 ${Math.min(4, Math.floor(a / 2) * 2)} 道副风波` : ''}。`
    )
  },
  {
    id: 'wind_pressure',
    name: '掠风刃压',
    school: 'wind',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '岚',
    summary: '提升挥斩半径与起手攻速，刃风卷散近敌。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '挥斩半径 +14%，攻击冷却缩减 8%，轻斩附带微弱击退。',
        '挥斩半径 +22%，攻击冷却缩减 14%，刃风牵引侧翼飞花扰乱敌阵。',
        '挥斩半径 +30%，攻击冷却缩减 20%，重斩击退范围翻倍并削减敌势。'
      ],
      (a) => `挥斩半径再 +${a * 6}%（累计 +${30 + a * 6}%），攻击冷却再缩减 ${Math.min(35, a * 4)}%，刃风破势与击退威力 +${a * 18}%。`
    )
  },
  {
    id: 'swallow_combo',
    name: '燕返连锋',
    school: 'wind',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '燕',
    summary: '每次命中叠加疾锋层数，越斩越快。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '命中敌兵时获得 1 层疾锋（上限 5 层），每层攻速 +5%、伤害 +3%。',
        '命中叠层上限升至 7 层，每层攻速 +6%、伤害 +4%，衰减时间延长。',
        '叠满层数后每次挥斩自动触发半月回斩，额外造成 42% 攻击力伤害。'
      ],
      (a) => `疾锋上限升至 ${7 + a * 2} 层，每层伤害再 +${a}%、攻速 +${Math.min(12, 6 + Math.floor(a * 0.8))}%；半月回斩威力升至 ${42 + a * 20}% 攻击力。`
    )
  },
  {
    id: 'wind_barrier',
    name: '青岚护障',
    school: 'wind',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '障',
    summary: '身周常驻旋风，自动弹偏飞近的低速暗器与符箓。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '每隔 6 秒生成 1 层风障，可抵消 1 次飞射物冲击并反推近敌。',
        '冷却缩减至 4.5 秒，风障破散时额外提供 12 点白玉护盾。',
        '冷却缩减至 3 秒，风障可直接将抵消的符箓原路震返敌群。'
      ],
      (a) => `风障冷却降至 ${Math.max(1.0, 3.0 - a * 0.3).toFixed(1)} 秒，破散白玉护盾升至 ${12 + a * 10} 点，震返伤害 +${a * 28}%。`
    )
  },
  {
    id: 'gale_step',
    name: '断空风步',
    school: 'wind',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '步',
    summary: '闪避与连斩积攒风压，每 3 步唤出十字追踪疾风斩。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '闪避或每 3 次挥斩积满风压，自动向最近敌兵唤出十字疾风斩（65% 攻击力伤害）。',
        '疾风斩威力升至 95% 攻击力，追踪范围扩大 30% 并穿透沿途敌兵。',
        '只需 2 步即可唤出强化双十字风刃（125% 伤害），命中降低目标 20% 移速。'
      ],
      (a) => `十字疾风斩威力再 +${a * 26}%（累计 ${125 + a * 26}% 攻击力），追踪范围 +${a * 12}%，并额外附加 ${a * 18}% 破势冲击。`
    )
  },

  // ---- 居合流 (iai) ----
  {
    id: 'blood_sakura_iai',
    name: '血樱瞬狱',
    school: 'iai',
    rarity: 'legendary',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '樱',
    summary: '居合延迟斩若击杀敌兵，立即重铸居合充能。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '居合延爆击杀任意敌兵时，立即回满 1 层居合充能并提高 20% 延爆伤。',
        '居合延爆击杀时回满全部居合充能，延爆伤害 +35% 并扩大十字裂幅。',
        '居合延爆击杀额外引发樱花余震，伤害 +55% 且瞬间恢复 4 点气血。'
      ],
      (a) => `延爆伤害再 +${a * 28}%（累计 +${55 + a * 28}%），樱花余震范围 +${a * 14}%，击杀回复气血升至 ${4 + a * 2} 点并返还全部居合。`
    )
  },
  {
    id: 'swallow_shadow_iai',
    name: '燕影返鞘',
    school: 'iai',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '影',
    summary: '拔刀居合后在路径残影处追加一道折返斩痕。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '居合轨迹残影在 0.28 秒后二次划裂，造成 55% 居合基础伤害。',
        '残影折返斩造成 80% 居合伤害，并显著拓展判定宽度。',
        '生成交叉双影，折返斩造成 105% 居合伤害并附加短暂失衡。'
      ],
      (a) => `交叉双影折返斩升至 ${105 + a * 25}% 居合伤害，判定宽度再 +${a * 10}%，失衡时长延长 ${Math.min(1.5, a * 0.15).toFixed(2)} 秒。`
    )
  },
  {
    id: 'still_water',
    name: '明镜止水',
    school: 'iai',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '静',
    summary: '纳刀后短时间内凝神蓄势，下一击必定会心。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '居合收刀后获得 1.8 秒止水状态，下一击必暴击且暴伤 +20%。',
        '止水持续 2.5 秒，状态下移速 +15%，首击暴伤 +35%。',
        '止水持续 3.2 秒，前 2 击皆必暴击并额外削减 35% 架势。'
      ],
      (a) => `止水持续 ${(3.2 + a * 0.35).toFixed(2)} 秒，前 ${2 + Math.floor(a / 2)} 击必暴击，暴伤累计 +${35 + a * 18}%，架势削减 +${35 + a * 14}%。`
    )
  },
  {
    id: 'homing_petals',
    name: '归锋落瓣',
    school: 'iai',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '瓣',
    summary: '居合斩空或纳刀时激起追踪樱刃飞向最近敌兵。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '每次居合激射 3 片追敌樱刃，每片造成 26% 攻击力伤害。',
        '每次居合激射 5 片追敌樱刃，每片造成 34% 攻击力伤害。',
        '每次居合激射 7 片追敌樱刃，命中可为敌兵叠加绯印。'
      ],
      (a) => `追敌樱刃增至 ${7 + a * 2} 片，每片伤害升至 ${34 + a * 14}% 攻击力，并提高绯印引爆连锁效率。`
    )
  },
  {
    id: 'flash_sheathe',
    name: '一闪拔刀',
    school: 'iai',
    rarity: 'legendary',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '闪',
    summary: '居合纳刀引发额外全屏裂空追斩，提高破势敌斩杀线。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '居合纳刀瞬间释放 1 道全屏裂空斩线（85% 居合伤），破势敌兵斩杀线 +10%。',
        '裂空追斩提升至 125% 居合伤，对破势或残血目标追加双倍破势裂击。',
        '纳刀释放交叉双裂空线（160% 居合伤），破势敌兵斩杀线 +20% 且无视部分罡盾。'
      ],
      (a) => `裂空追斩伤害升至 ${160 + a * 32}% 居合伤，斩杀线累计 +${Math.min(45, 20 + a * 4)}%，穿透减伤再提高 ${Math.min(80, a * 10)}%。`
    )
  },

  // ---- 鸣雷流 (thunder) ----
  {
    id: 'thunder_parry',
    name: '鸣雷招架',
    school: 'thunder',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '雷',
    summary: '弹反成功时唤落白昼惊雷，震伤周围敌阵。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '弹反成功在目标处落雷，造成 90% 攻击力范围伤害并击退近敌。',
        '落雷伤害升至 135%，并向最近 2 名敌兵折射连锁雷电。',
        '落雷伤害升至 185%，折射 4 名敌兵且额外造成 45% 架势伤害。'
      ],
      (a) => `落雷伤害升至 ${185 + a * 35}% 攻击力，连锁折射 ${4 + a} 名敌兵，额外架势伤害累计 +${45 + a * 16}%。`
    )
  },
  {
    id: 'mirror_deflect',
    name: '镜反御符',
    school: 'thunder',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '镜',
    summary: '斩返符箓与暗器后化作倍增锐光直追施术者。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '反弹飞射物伤害提升至 1.8 倍，并自动锁定最近敌兵追踪。',
        '反弹伤害提升至 2.4 倍，命中引发小范围爆鸣。',
        '反弹伤害提升至 3.2 倍且穿透沿途敌兵，命中返还少许居合冷却。'
      ],
      (a) => `反弹伤害倍率升至 ${(3.2 + a * 0.65).toFixed(2)}x，爆鸣半径 +${a * 16}%，命中返还居合冷却再 +${(a * 0.15).toFixed(2)} 秒。`
    )
  },
  {
    id: 'minds_eye',
    name: '心眼通明',
    school: 'thunder',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '眼',
    summary: '放宽招架与完美闪避判定，识破后增伤爆发。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '弹反判定窗口 +20%，成功弹反或闪避后 2 秒内伤害 +22%。',
        '弹反窗口 +32%，识破后 2.8 秒内伤害 +35%、攻速 +15%。',
        '弹反窗口 +45%，识破后 3.5 秒内伤害 +50% 并立即回复 1 层居合。'
      ],
      (a) => `识破状态延长至 ${(3.5 + a * 0.4).toFixed(1)} 秒，增伤升至 +${50 + a * 18}%、攻速 +${15 + a * 6}%，弹反窗口累计 +${Math.min(85, 45 + a * 5)}%。`
    )
  },
  {
    id: 'quake_counter',
    name: '震岳反击',
    school: 'thunder',
    rarity: 'legendary',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '震',
    summary: '击破敌兵架势时向外席卷金色冲击环。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '破防敌兵时释放冲击环，对半径 210 内敌兵造成 110% 攻击力伤害。',
        '冲击半径扩至 270，伤害升至 155% 并额外削减周围 35 点架势。',
        '冲击半径扩至 330，伤害升至 210% 并引发 0.9 秒集体眩晕。'
      ],
      (a) => `冲击半径扩至 ${330 + a * 30}，伤害升至 ${210 + a * 38}% 攻击力，架势削减增至 ${35 + a * 15} 点。`
    )
  },
  {
    id: 'heaven_sunder',
    name: '天雷引锋',
    school: 'thunder',
    rarity: 'legendary',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '殛',
    summary: '暴击与破势直接唤落天雷并附加感电易伤。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '暴击或击破敌势时有 45% 概率唤落天雷（110% 伤害），并施加 3 秒感电（受伤 +18%）。',
        '天雷触发率升至 70%，伤害 150%，感电易伤提升至 +26% 并可连锁 2 名近敌。',
        '暴击与破势必定唤落天雷（195% 伤害），感电易伤 +34% 并额外削减 30 点架势。'
      ],
      (a) => `天雷伤害升至 ${195 + a * 36}% 攻击力，感电易伤升至 +${Math.min(80, 34 + a * 6)}%，连锁目标 +${a} 名。`
    )
  },

  // ---- 绯樱流 (crimson) ----
  {
    id: 'crimson_mark',
    name: '绯樱烙印',
    school: 'crimson',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '绯',
    summary: '挥斩与居合为敌兵刻下绯印，满三层即爆裂。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '命中附加 1 层绯印，叠满 3 层爆裂造成 85% 攻击力真伤。',
        '叠满 3 层爆裂造成 125% 攻击力伤害并波及周身敌兵。',
        '只需 2 层即刻引爆，造成 150% 伤害并附加短暂易伤。'
      ],
      (a) => `绯印爆裂真伤升至 ${150 + a * 30}% 攻击力，溅射半径 +${a * 16}%，易伤倍率额外 +${a * 5}%。`
    )
  },
  {
    id: 'execute_rift',
    name: '断命裂隙',
    school: 'crimson',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '断',
    summary: '残血敌兵落入斩杀线后将被一刀两断。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '生命低于 16% 的普通敌兵受到斩击时直接处决（首领伤害 +15%）。',
        '斩杀线提高至 22%（精英半效），对首领增伤 +25%。',
        '斩杀线提高至 28%，处决成功时向外溅射绯刃重创邻敌。'
      ],
      (a) => `普通敌兵斩杀线升至 ${Math.min(50, 28 + a * 3)}%（精英半效），对首领增伤累计 +${25 + a * 12}%，溅射伤害 +${a * 28}%。`
    )
  },
  {
    id: 'dew_blade',
    name: '朝露饮刃',
    school: 'crimson',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '露',
    summary: '以战养战，连斩与处决可汲取微薄生机。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '每击杀 1 名敌兵回复 3 点气血，暴击命中额外有概率回复 1 点。',
        '每击杀回复 5 点气血，每达成 15 连击额外回复 6 点。',
        '每击杀回复 7 点气血，满血溢出的治疗将转化为等量白玉护盾。'
      ],
      (a) => `每击杀回复升至 ${7 + a * 2} 点气血，溢流转化护盾倍率升至 ${Math.round((1 + a * 0.25) * 100)}%，连击回血额外 +${a * 3}。`
    )
  },
  {
    id: 'lotus_evade',
    name: '步生红莲',
    school: 'crimson',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '莲',
    summary: '踏步闪避在原处留下一瓣迟爆花印灼伤追兵。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '闪避后在起点留下樱莲印，0.5 秒后绽放造成 75% 攻击力伤害。',
        '樱莲绽放造成 115% 伤害并向四周飞散 2 层绯印。',
        '完美闪避触发双生大莲印，造成 160% 伤害并延长时缓效果。'
      ],
      (a) => `莲印绽放威力升至 ${160 + a * 32}% 攻击力，绽放半径 +${a * 14}%，飞散绯印额外附加 +${a * 12}% 真伤。`
    )
  },
  {
    id: 'crimson_tempest',
    name: '血樱漫天',
    school: 'crimson',
    rarity: 'legendary',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '岚',
    summary: '绯印爆裂激射追踪血樱斩丝，连杀触发嗜血攻速爆发。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '绯印爆裂激射 3 道追踪血樱斩丝（48% 伤害），击杀获得 3 秒 +10% 攻速杀意。',
        '斩丝增至 5 道（68% 伤害），杀意可叠加 3 层（攻速与暴率递增）。',
        '斩丝增至 7 道（90% 伤害）并可再染绯印，杀意上限升至 5 层且满层必暴击。'
      ],
      (a) => `血樱斩丝增至 ${7 + a * 2} 道，每道威力升至 ${90 + a * 20}% 攻击力，杀意攻速加成再 +${a * 5}%。`
    )
  },

  // ---- 水墨流 (ink) ----
  {
    id: 'ink_clone',
    name: '墨影分身',
    school: 'ink',
    rarity: 'legendary',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '墨',
    summary: '重斩与闪避留下淡墨刀影，延迟重演挥砍轨迹。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '重斩留下 1 道墨影，于 0.35 秒后复刻挥砍造成 50% 攻击力伤害。',
        '墨影伤害升至 72%，完美闪避亦会唤出一道墨影。',
        '墨影伤害升至 95%，且可同步复制残心剑波与绯印附加。'
      ],
      (a) => `墨影复刻伤害升至 ${95 + a * 26}% 攻击力，挥砍范围 +${a * 10}%，并降低 ${Math.min(0.2, a * 0.03).toFixed(2)} 秒延迟。`
    )
  },
  {
    id: 'orbit_swords',
    name: '素锋环身',
    school: 'ink',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '环',
    summary: '凝墨成小剑绕体飞旋，自动割伤贴身敌兵。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '召唤 2 柄墨玉小剑环身旋转，每次接触造成 24% 攻击力伤害。',
        '数量增至 3 柄，转速提升 25%，每次接触造成 32% 伤害。',
        '数量增至 4 柄，可自动削碎飞来的普通符箓并造成 40% 伤害。'
      ],
      (a) => `素锋数量升至 ${Math.min(10, 4 + Math.ceil(a / 2))} 柄，单剑伤害升至 ${40 + a * 16}% 攻击力，转速再 +${a * 10}%。`
    )
  },
  {
    id: 'iai_talismans',
    name: '拔刀镇符',
    school: 'ink',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '符',
    summary: '施展居合时洒落追敌墨符，定身迟滞残敌。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '居合起手甩出 2 张墨符，追踪造成 42% 伤害并微弱减速。',
        '甩出 3 张墨符，伤害升至 58%，命中叠加短暂失衡。',
        '甩出 4 张朱墨符，穿透首名目标并在终点小范围炸裂。'
      ],
      (a) => `朱墨符增至 ${4 + a} 张，单符伤害升至 ${58 + a * 20}% 攻击力，炸裂范围 +${a * 14}%。`
    )
  },
  {
    id: 'taiji_array',
    name: '太极墨阵',
    school: 'ink',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '阵',
    summary: '于立足之地展开白昼墨圈，缓敌移速并增幅刀锋。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '每 9 秒于脚下铺开墨阵 4 秒，阵内敌兵减速 25%、自身伤害 +18%。',
        '冷却降至 7.5 秒，阵内持续削弱敌兵架势并增伤 28%。',
        '冷却降至 6 秒，墨阵收束时向内拉扯敌兵并造成 95% 范围伤害。'
      ],
      (a) => `墨阵冷却降至 ${Math.max(2.6, 6.0 - a * 0.4).toFixed(1)} 秒，增伤升至 +${28 + a * 12}%，收束爆破升至 ${95 + a * 28}% 攻击力。`
    )
  },
  {
    id: 'ink_domain',
    name: '墨海乾坤',
    school: 'ink',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '海',
    summary: '重斩在脚下泼墨成域，域内剑光扩大且持续腐蚀敌军架势与护盾。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '重斩留下半径 140 的墨域 3.5 秒，域内敌兵每秒损失 12 点架势与 10% 护盾。',
        '墨域扩至 175 半径，自身域内挥斩范围 +20% 并持续腐蚀敌军移速。',
        '墨域扩至 210 半径，域内敌军每秒承受 45% 墨蚀真伤且护盾削蚀翻倍。'
      ],
      (a) => `墨域半径扩至 ${210 + a * 18}，墨蚀真伤升至 ${45 + a * 18}% 攻击力/秒，架势腐蚀再 +${a * 10} 点/秒。`
    )
  },

  // ---- 崩山流 (heavy) ----
  {
    id: 'rock_breaker',
    name: '裂岩重击',
    school: 'heavy',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '岩',
    summary: '显著提高重斩威力与架势击破力。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '重斩伤害 +24%，架势伤害 +25%。',
        '重斩伤害 +40%，架势伤害 +45% 并扩展横扫弧度。',
        '重斩伤害 +60%，架势伤害 +70%，对护盾与霸体额外增伤。'
      ],
      (a) => `重斩伤害累计 +${60 + a * 24}%，架势伤害累计 +${70 + a * 25}%，对罡盾与霸体破甲系数再 +${a * 14}%。`
    )
  },
  {
    id: 'unyielding_stance',
    name: '不动如山',
    school: 'heavy',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '山',
    summary: '挥刀期间稳固下盘，减免受击伤害并生成护盾。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '出刀期间获得霸体，受到伤害减免 22%。',
        '减免升至 32%，每进入新战局获得 20 点白玉护盾。',
        '减免升至 42%，新战局护盾升至 35 点且破盾震退周身敌兵。'
      ],
      (a) => `出刀减伤升至 ${Math.min(72, 42 + a * 4)}%，每战局白玉护盾升至 ${35 + a * 18} 点，破盾反震伤害 +${a * 35}%。`
    )
  },
  {
    id: 'wall_slam',
    name: '推山撞壁',
    school: 'heavy',
    rarity: 'common',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '撞',
    summary: '增强击退力度，令撞上石灯笼、酒坛或壁垣的敌兵重创。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '重斩击退 +35%，敌兵撞击壁垣或器物额外承受 65% 攻击力伤害。',
        '重斩击退 +55%，撞击伤害升至 105% 并眩晕 0.7 秒。',
        '撞击伤害升至 150%，眩晕 1.1 秒且引爆邻近酒坛威力 +35%。'
      ],
      (a) => `撞壁崩击伤害升至 ${150 + a * 34}% 攻击力，击退距离再 +${a * 10}%，酒坛引爆威力累计 +${35 + a * 18}%。`
    )
  },
  {
    id: 'musou_momentum',
    name: '无双势能',
    school: 'heavy',
    rarity: 'legendary',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '霸',
    summary: '连击数越高，挥刀力量与架势破除越发骇人。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '每 5 点连击提升 6% 伤害与 8% 架势破坏，上限 30%。',
        '每 5 点连击提升 9% 伤害与 11% 架势破坏，上限 45%。',
        '每 5 点连击提升 12% 伤害与 15% 架势破坏，上限 60% 并扩大斩痕。'
      ],
      (a) => `势能伤害与破势上限升至 ${60 + a * 20}%，每 5 点连击额外加成再 +${a * 2}%。`
    )
  },
  {
    id: 'earth_shatter',
    name: '震地裂空',
    school: 'heavy',
    rarity: 'rare',
    baseMaxLevel: PERK_BASE_MAX_LEVEL,
    maxLevel: PERK_HARD_MAX_LEVEL,
    iconGlyph: '裂',
    summary: '重斩与蓄力破甲斩向前撕裂地脉冲击线并击碎敌方罡盾与铠甲。',
    levelText: (lv) => buildLevelText(
      lv,
      [
        '重斩向前撕裂地脉冲击线（80% 伤害），对敌方罡盾与护甲造成 1.6 倍碎甲伤。',
        '地脉冲击线长度 +30%，伤害升至 115%，命中震起碎石额外削减 35 点架势。',
        '地脉冲击线分叉为三道（150% 伤害），对罡盾伤害升至 2.4 倍并短暂浮空失衡。'
      ],
      (a) => `三道地脉冲击伤害升至 ${150 + a * 30}% 攻击力，碎甲倍率升至 ${(2.4 + a * 0.25).toFixed(2)}x，架势削减 +${a * 16} 点。`
    )
  }
];

export const RELICS = [
  {
    id: 'wind_chime',
    name: '晴岚风铃',
    rarity: 'common',
    cost: 75,
    iconGlyph: '铃',
    summary: '移速 +10%，闪避冷却缩减 14%。',
    detail: '悬于庭廊下的玻璃风铃，微风掠过即令步法轻灵半分。'
  },
  {
    id: 'old_tassel',
    name: '旧穗刀绪',
    rarity: 'common',
    cost: 80,
    iconGlyph: '绪',
    summary: '基础攻击力 +12%，连击衰减时间延长 25%。',
    detail: '柄尾微褪色的绯色织绪，握在掌心时刀势更稳。'
  },
  {
    id: 'jade_gourd',
    name: '温玉酒瓢',
    rarity: 'common',
    cost: 85,
    iconGlyph: '瓢',
    summary: '每清除 1 间战室回复 14% 最大生命。',
    detail: '盛满清露的白玉小瓢，战后小啜一口便可舒缓筋骨。'
  },
  {
    id: 'silver_comb',
    name: '折樱银梳',
    rarity: 'rare',
    cost: 120,
    iconGlyph: '梳',
    summary: '暴击率 +12%，暴击伤害 +20%。',
    detail: '齿间仍夹着半片干樱的银梳，冷锋闪过处难留全形。'
  },
  {
    id: 'iron_tsuba',
    name: '古铁刀锷',
    rarity: 'common',
    cost: 85,
    iconGlyph: '锷',
    summary: '架势伤害 +24%，弹反判定窗口 +10%。',
    detail: '历经百战仍未变形的素铁护手，接刃时声如古钟。'
  },
  {
    id: 'white_feather',
    name: '云鹤白羽',
    rarity: 'rare',
    cost: 115,
    iconGlyph: '羽',
    summary: '居合冷却缩减 18%，居合突进距离 +15%。',
    detail: '自云海白玉天坛拾得的鹤羽，轻盈得仿佛不涉尘土。'
  },
  {
    id: 'crimson_lacquer',
    name: '朱漆鞘纹',
    rarity: 'rare',
    cost: 125,
    iconGlyph: '漆',
    summary: '重斩伤害 +22%，居合延迟爆裂伤害 +25%。',
    detail: '鞘面绘有流云残樱，拔刀一瞬蓄势尤为凌厉。'
  },
  {
    id: 'inkstone',
    name: '松烟旧砚',
    rarity: 'rare',
    cost: 110,
    iconGlyph: '砚',
    summary: '所有水墨与符箓效果伤害 +28%，范围 +15%。',
    detail: '久浸松烟墨韵的青石旧砚，落笔之处皆可成锋。'
  },
  {
    id: 'bamboo_flute',
    name: '翠竹短笛',
    rarity: 'common',
    cost: 70,
    iconGlyph: '笛',
    summary: '每场战斗银两获取 +25%，玉魂获取 +20%。',
    detail: '商旅与剑客间流传的青竹短笛，吹响时常引得旧主遗珍。'
  },
  {
    id: 'fox_mask',
    name: '白狐半面',
    rarity: 'legendary',
    cost: 165,
    iconGlyph: '狐',
    summary: '每幕首次濒死时免疫致命伤，并震退周围敌兵回复 30% 生命。',
    detail: '白狐神社供奉多年的素瓷半面，唇角微弯，不辨喜怒。'
  },
  {
    id: 'golden_fan',
    name: '鎏金舞扇',
    rarity: 'legendary',
    cost: 160,
    iconGlyph: '扇',
    summary: '连击达到 20 以上时全伤害 +28%，并每秒缓慢补充 1 点护盾。',
    detail: '合拢可作铁骨，展开耀如晨日，专配行云流水之刀路。'
  },
  {
    id: 'mirror_shard',
    name: '碎镜残片',
    rarity: 'legendary',
    cost: 170,
    iconGlyph: '魄',
    summary: '每次弹反或斩反符箓立即回复 6 点气血，并缩减 1.2 秒居合冷却。',
    detail: '不知何代古镜崩裂的一角，依然清晰映出杀机落来的那一瞬。'
  },
  {
    id: 'shura_bell',
    name: '修罗魂铃',
    rarity: 'legendary',
    cost: 175,
    iconGlyph: '魂',
    summary: '本战室每击杀 1 敌伤害 +3%、移速 +1.5%（上限 25 层）。',
    detail: '悬于残刃之端的铜铃，每饮一缕杀意便震出急促高鸣。'
  },
  {
    id: 'thunder_magatama',
    name: '雷霆勾玉',
    rarity: 'rare',
    cost: 130,
    iconGlyph: '勾',
    summary: '暴击有 40% 概率落雷并施加 3 秒感电（受伤害 +20%）。',
    detail: '青白玉中封印着半线雷弧，刀锋会心之时便轰然贯落。'
  },
  {
    id: 'sakura_hairpin',
    name: '绯樱金簪',
    rarity: 'rare',
    cost: 125,
    iconGlyph: '簪',
    summary: '居合延迟爆裂额外释放十字绯樱波并附加 1 层绯印。',
    detail: '鎏金枝上凝着一点永不凋谢的朱樱，出鞘即曳出十字花痕。'
  },
  {
    id: 'dragon_scale',
    name: '苍龙逆鳞',
    rarity: 'legendary',
    cost: 180,
    iconGlyph: '鳞',
    summary: '单次受击超过 25% 最大气血时减伤 40% 并反震周围敌兵 60 点架势。',
    detail: '冷硬如寒铁的旧鳞，唯在致命重击压身时逆鸣反震。'
  },
  {
    id: 'eclipse_mirror',
    name: '蚀月古镜',
    rarity: 'legendary',
    cost: 185,
    iconGlyph: '蚀',
    summary: '招架或完美闪避立得 18 点护盾并劈出反击月光斩线。',
    detail: '镜缘蚀缺如朔月，却能将敌势尽数折作一道凛冽白光。'
  },
  {
    id: 'eternal_whetstone',
    name: '无尽砥石',
    rarity: 'legendary',
    cost: 190,
    iconGlyph: '砥',
    summary: '每清除 1 间战室永久 +5% 全伤害与 +5% 架势破除（无上限）。',
    detail: '历经百战未见损减的青灰古砥，每过一局锋锐更添半分。'
  }
];

export const INFINITE_FORGE_UPS = [
  {
    id: 'forge_edge',
    name: '赤金锻锋玉',
    iconGlyph: '锋',
    rarity: 'rare',
    baseCost: 65,
    summary: '全伤害永久 +12%（叠加无上限）。',
    detail: '融炼赤金火砂而成的淬刃玉髓，每重锻一次锋芒再拔高一层。'
  },
  {
    id: 'forge_posture',
    name: '崩岳破势玉',
    iconGlyph: '岳',
    rarity: 'rare',
    baseCost: 70,
    summary: '架势破除 +18%、暴击伤害 +12%（叠加无上限）。',
    detail: '沉若山岳的玄金压玉，令每一击都带着裂甲碎势的余震。'
  },
  {
    id: 'forge_vital',
    name: '白玉灵泉玉',
    iconGlyph: '泉',
    rarity: 'common',
    baseCost: 55,
    summary: '最大气血 +25、立即回复 30% 气血并增 20 护盾（叠加无上限）。',
    detail: '温润剔透的凝泉白玉，握于掌中即刻生出绵长气机。'
  },
  {
    id: 'forge_iai',
    name: '迅雷超频玉',
    iconGlyph: '频',
    rarity: 'legendary',
    baseCost: 85,
    summary: '居合冷却缩减 6%（下限 0.28x）、攻击速度 +6%（叠加无上限）。',
    detail: '内蕴高频雷纹的细长玉片，强行催动拔刀与收鞘的极限节拍。'
  }
];

function getOwnedPerkLevel(runState, perkId) {
  if (!runState || !runState.perks) return 0;
  const src = runState.perks;
  if (src instanceof Map) {
    const val = src.get(perkId);
    return typeof val === 'number' ? val : (val && val.level) || 0;
  }
  if (Array.isArray(src)) {
    const found = src.find((entry) => (typeof entry === 'string' ? entry === perkId : entry && entry.id === perkId));
    if (!found) return 0;
    return typeof found === 'string' ? 1 : (found.level || 1);
  }
  const raw = src[perkId];
  return typeof raw === 'number' ? raw : (raw && raw.level) || 0;
}

export function getPerkById(id) {
  return PERKS.find((p) => p.id === id) || null;
}

export function getRelicById(id) {
  return RELICS.find((r) => r.id === id) || null;
}

export function getForgeUpgradeById(id) {
  return INFINITE_FORGE_UPS.find((u) => u.id === id) || null;
}

export function isPerkAscended(lv) {
  return Number(lv) > PERK_BASE_MAX_LEVEL;
}

export function getPerkTierLabel(lv) {
  const safeLv = Math.max(0, Math.floor(Number(lv) || 0));
  if (safeLv <= 0) return '未习得';
  if (safeLv <= PERK_BASE_MAX_LEVEL) return `Lv.${safeLv}`;
  return `Lv.${safeLv} · 破界+${safeLv - PERK_BASE_MAX_LEVEL}`;
}

export function getAscendedPerkCount(runState) {
  let count = 0;
  for (const perk of PERKS) {
    if (getOwnedPerkLevel(runState, perk.id) > PERK_BASE_MAX_LEVEL) {
      count += 1;
    }
  }
  return count;
}

export function getSchoolCounts(runState) {
  const counts = { wind: 0, iai: 0, thunder: 0, crimson: 0, ink: 0, heavy: 0 };
  for (const perk of PERKS) {
    if (getOwnedPerkLevel(runState, perk.id) > 0) {
      counts[perk.school] += 1;
    }
  }
  return counts;
}

export function getActiveResonances(runState) {
  const counts = getSchoolCounts(runState);
  const active = [];
  for (const school of SCHOOL_IDS) {
    const n = counts[school];
    if (n >= 2) {
      active.push({
        school,
        tier: 2,
        name: RESONANCE_DEFS[school][2].name,
        description: RESONANCE_DEFS[school][2].description
      });
    }
    if (n >= 3) {
      active.push({
        school,
        tier: 3,
        name: RESONANCE_DEFS[school][3].name,
        description: RESONANCE_DEFS[school][3].description
      });
    }
    if (n >= 4) {
      active.push({
        school,
        tier: 4,
        name: RESONANCE_DEFS[school][4].name,
        description: RESONANCE_DEFS[school][4].description
      });
    }
  }
  return active;
}

function weightedPickCandidate(candidates, schoolCounts, forceRare = false, ascendWeightBonus = 0) {
  let total = 0;
  const weights = candidates.map((entry) => {
    let w = 0;
    if (forceRare) {
      if (entry.isAscend) {
        w = entry.perk.rarity === 'legendary' ? 58 : 44;
      } else {
        w = entry.perk.rarity === 'legendary' ? 32 : entry.perk.rarity === 'rare' ? 68 : 0;
      }
    } else {
      w = entry.perk.rarity === 'legendary' ? 14 : entry.perk.rarity === 'rare' ? 34 : 52;
    }
    if (w > 0) {
      const ownedInSchool = schoolCounts[entry.perk.school] || 0;
      if (!entry.isUpgrade && ownedInSchool === 3) w *= 2.35;
      else if (!entry.isUpgrade && ownedInSchool === 2) w *= 2.15;
      else if (!entry.isUpgrade && ownedInSchool === 1) w *= 1.32;

      if (entry.isAscend) {
        // 鼓励玩家将主力核心心法持续破界到 Lv.4 / Lv.5 / Lv.8+
        const levelDecay = Math.max(0.75, 1.0 - Math.max(0, entry.nextLevel - 5) * 0.04);
        w *= (1.65 + ascendWeightBonus) * levelDecay;
      } else if (entry.isUpgrade) {
        w *= 1.48;
      }
    }
    total += w;
    return w;
  });

  if (total <= 0) {
    return candidates[0];
  }
  let roll = rand(0, total);
  for (let i = 0; i < candidates.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export function rollPerkChoices(runState, count = 3, guaranteedRare = false, excludeIds = []) {
  const schoolCounts = getSchoolCounts(runState);
  const excludeSet = new Set(Array.isArray(excludeIds) ? excludeIds : []);
  const shuraDepth = Math.max(0, Number(runState?.shuraDepth) || 0);
  const ascendWeightBonus = Math.max(0, Number(runState?.metaBonuses?.ascendWeightBonus) || 0);

  const regularPrimary = [];
  const regularFallback = [];
  const ascendPrimary = [];
  const ascendFallback = [];
  let maxedBaseCount = 0;

  for (const perk of PERKS) {
    const curLv = getOwnedPerkLevel(runState, perk.id);
    const maxLv = perk.maxLevel || PERK_HARD_MAX_LEVEL;
    if (curLv >= PERK_BASE_MAX_LEVEL) {
      maxedBaseCount += 1;
    }
    if (curLv >= maxLv) continue;

    const isAscend = curLv >= PERK_BASE_MAX_LEVEL;
    const entry = {
      perk,
      nextLevel: curLv + 1,
      isUpgrade: curLv > 0,
      isAscend
    };

    if (isAscend) {
      if (excludeSet.has(perk.id)) ascendFallback.push(entry);
      else ascendPrimary.push(entry);
    } else if (excludeSet.has(perk.id)) {
      regularFallback.push(entry);
    } else {
      regularPrimary.push(entry);
    }
  }

  const allowAscendInMain = shuraDepth >= 1
    || maxedBaseCount >= 3
    || (regularPrimary.length + regularFallback.length) < count;

  let primaryPool = allowAscendInMain ? regularPrimary.concat(ascendPrimary) : regularPrimary.slice();
  let fallbackPool = allowAscendInMain ? regularFallback.concat(ascendFallback) : regularFallback.slice();

  // 若普通池+exclude 仍不足 count，自动开放破界池兜底
  if ((primaryPool.length + fallbackPool.length) < count && !allowAscendInMain) {
    primaryPool = primaryPool.concat(ascendPrimary);
    fallbackPool = fallbackPool.concat(ascendFallback);
  }

  // 极端兜底：如果全部心法达到 99 级，仍返回可重复突破条目保证永不出现空池
  if (primaryPool.length === 0 && fallbackPool.length === 0) {
    const emergency = shuffle(PERKS).slice(0, Math.min(count, PERKS.length)).map((perk) => {
      const curLv = getOwnedPerkLevel(runState, perk.id);
      return {
        perk,
        nextLevel: curLv + 1,
        isUpgrade: true,
        isAscend: true
      };
    });
    return emergency;
  }

  const chosen = [];
  let primaryRemaining = shuffle(primaryPool);
  let fallbackRemaining = shuffle(fallbackPool);
  const targetCount = Math.min(count, primaryRemaining.length + fallbackRemaining.length);

  for (let i = 0; i < targetCount; i += 1) {
    const usingPrimary = primaryRemaining.length > 0;
    const activeRemaining = usingPrimary ? primaryRemaining : fallbackRemaining;
    const needRare = guaranteedRare
      && i === 0
      && activeRemaining.some((c) => c.perk.rarity !== 'common' || c.isAscend);
    const picked = weightedPickCandidate(activeRemaining, schoolCounts, needRare, ascendWeightBonus);
    chosen.push(picked);
    if (usingPrimary) {
      primaryRemaining = primaryRemaining.filter((c) => c.perk.id !== picked.perk.id);
    } else {
      fallbackRemaining = fallbackRemaining.filter((c) => c.perk.id !== picked.perk.id);
    }
  }
  return chosen;
}
