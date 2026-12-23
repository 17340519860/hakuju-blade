/**
 * 白昼残樱 · 断风录 — 心法与遗物数据契约
 * 含 6 大流派 24 项心法（每项 Lv.1~Lv.3）、12 件遗物与流派共鸣判定。
 */

import { SCHOOL_META } from '../core/constants.js';
import { rand, shuffle } from '../core/math.js';

const SCHOOL_IDS = ['wind', 'iai', 'thunder', 'crimson', 'ink', 'heavy'];

export const RESONANCE_DEFS = Object.fromEntries(
  SCHOOL_IDS.map((k) => [
    k,
    {
      2: { name: SCHOOL_META[k].resonance2Name, description: SCHOOL_META[k].resonance2 },
      3: { name: SCHOOL_META[k].resonance3Name, description: SCHOOL_META[k].resonance3 }
    }
  ])
);

export const PERKS = [
  // ---- 疾风流 (wind) ----
  {
    id: 'zanshin_wave',
    name: '残心剑波',
    school: 'wind',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '风',
    summary: '连斩末段向前挥出穿透气刃。',
    levelText: (lv) => [
      '连斩重斩段额外释放 1 道剑波，造成 55% 攻击力伤害。',
      '连斩重斩段释放 1 道宽幅剑波，造成 78% 攻击力伤害并提升 18% 射速。',
      '连斩重斩段释放 3 道扇形剑波，主波 95%、侧波 55% 伤害且可斩破符箓。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'wind_pressure',
    name: '掠风刃压',
    school: 'wind',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '岚',
    summary: '提升挥斩半径与起手攻速，刃风卷散近敌。',
    levelText: (lv) => [
      '挥斩半径 +14%，攻击冷却缩减 8%，轻斩附带微弱击退。',
      '挥斩半径 +22%，攻击冷却缩减 14%，刃风牵引侧翼飞花扰乱敌阵。',
      '挥斩半径 +30%，攻击冷却缩减 20%，重斩击退范围翻倍并削减敌势。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'swallow_combo',
    name: '燕返连锋',
    school: 'wind',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '燕',
    summary: '每次命中叠加疾锋层数，越斩越快。',
    levelText: (lv) => [
      '命中敌兵时获得 1 层疾锋（上限 5 层），每层攻速 +5%、伤害 +3%。',
      '命中叠层上限升至 7 层，每层攻速 +6%、伤害 +4%，衰减时间延长。',
      '叠满层数后每次挥斩自动触发半月回斩，额外造成 42% 攻击力伤害。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'wind_barrier',
    name: '青岚护障',
    school: 'wind',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '障',
    summary: '身周常驻旋风，自动弹偏飞近的低速暗器与符箓。',
    levelText: (lv) => [
      '每隔 6 秒生成 1 层风障，可抵消 1 次飞射物冲击并反推近敌。',
      '冷却缩减至 4.5 秒，风障破散时额外提供 12 点白玉护盾。',
      '冷却缩减至 3 秒，风障可直接将抵消的符箓原路震返敌群。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },

  // ---- 居合流 (iai) ----
  {
    id: 'blood_sakura_iai',
    name: '血樱瞬狱',
    school: 'iai',
    rarity: 'legendary',
    maxLevel: 3,
    iconGlyph: '樱',
    summary: '居合延迟斩若击杀敌兵，立即重铸居合充能。',
    levelText: (lv) => [
      '居合延爆击杀任意敌兵时，立即回满 1 层居合充能并提高 20% 延爆伤。',
      '居合延爆击杀时回满全部居合充能，延爆伤害 +35% 并扩大十字裂幅。',
      '居合延爆击杀额外引发樱花余震，伤害 +55% 且瞬间恢复 4 点气血。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'swallow_shadow_iai',
    name: '燕影返鞘',
    school: 'iai',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '影',
    summary: '拔刀居合后在路径残影处追加一道折返斩痕。',
    levelText: (lv) => [
      '居合轨迹残影在 0.28 秒后二次划裂，造成 55% 居合基础伤害。',
      '残影折返斩造成 80% 居合伤害，并显著拓展判定宽度。',
      '生成交叉双影，折返斩造成 105% 居合伤害并附加短暂失衡。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'still_water',
    name: '明镜止水',
    school: 'iai',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '静',
    summary: '纳刀后短时间内凝神蓄势，下一击必定会心。',
    levelText: (lv) => [
      '居合收刀后获得 1.8 秒止水状态，下一击必暴击且暴伤 +20%。',
      '止水持续 2.5 秒，状态下移速 +15%，首击暴伤 +35%。',
      '止水持续 3.2 秒，前 2 击皆必暴击并额外削减 35% 架势。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'homing_petals',
    name: '归锋落瓣',
    school: 'iai',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '瓣',
    summary: '居合斩空或纳刀时激起追踪樱刃飞向最近敌兵。',
    levelText: (lv) => [
      '每次居合激射 3 片追敌樱刃，每片造成 26% 攻击力伤害。',
      '每次居合激射 5 片追敌樱刃，每片造成 34% 攻击力伤害。',
      '每次居合激射 7 片追敌樱刃，命中可为敌兵叠加绯印。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },

  // ---- 雷鸣流 (thunder) ----
  {
    id: 'thunder_parry',
    name: '鸣雷招架',
    school: 'thunder',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '雷',
    summary: '弹反成功时唤落白昼惊雷，震伤周围敌阵。',
    levelText: (lv) => [
      '弹反成功在目标处落雷，造成 90% 攻击力范围伤害并击退近敌。',
      '落雷伤害升至 135%，并向最近 2 名敌兵折射连锁雷电。',
      '落雷伤害升至 185%，折射 4 名敌兵且额外造成 45% 架势伤害。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'mirror_deflect',
    name: '镜反御符',
    school: 'thunder',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '镜',
    summary: '斩返符箓与暗器后化作倍增锐光直追施术者。',
    levelText: (lv) => [
      '反弹飞射物伤害提升至 1.8 倍，并自动锁定最近敌兵追踪。',
      '反弹伤害提升至 2.4 倍，命中引发小范围爆鸣。',
      '反弹伤害提升至 3.2 倍且穿透沿途敌兵，命中返还少许居合冷却。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'minds_eye',
    name: '心眼通明',
    school: 'thunder',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '眼',
    summary: '放宽招架与完美闪避判定，识破后增伤爆发。',
    levelText: (lv) => [
      '弹反判定窗口 +20%，成功弹反或闪避后 2 秒内伤害 +22%。',
      '弹反窗口 +32%，识破后 2.8 秒内伤害 +35%、攻速 +15%。',
      '弹反窗口 +45%，识破后 3.5 秒内伤害 +50% 并立即回复 1 层居合。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'quake_counter',
    name: '震岳反击',
    school: 'thunder',
    rarity: 'legendary',
    maxLevel: 3,
    iconGlyph: '震',
    summary: '击破敌兵架势时向外席卷金色冲击环。',
    levelText: (lv) => [
      '破防敌兵时释放冲击环，对半径 210 内敌兵造成 110% 攻击力伤害。',
      '冲击半径扩至 270，伤害升至 155% 并额外削减周围 35 点架势。',
      '冲击半径扩至 330，伤害升至 210% 并引发 0.9 秒集体眩晕。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },

  // ---- 落樱流 (crimson) ----
  {
    id: 'crimson_mark',
    name: '绯樱烙印',
    school: 'crimson',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '绯',
    summary: '挥斩与居合为敌兵刻下绯印，满三层即爆裂。',
    levelText: (lv) => [
      '命中附加 1 层绯印，叠满 3 层爆裂造成 85% 攻击力真伤。',
      '叠满 3 层爆裂造成 125% 攻击力伤害并波及周身敌兵。',
      '只需 2 层即刻引爆，造成 150% 伤害并附加短暂易伤。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'execute_rift',
    name: '断命裂隙',
    school: 'crimson',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '断',
    summary: '残血敌兵落入斩杀线后将被一刀两断。',
    levelText: (lv) => [
      '生命低于 16% 的普通敌兵受到斩击时直接处决（首领伤害 +15%）。',
      '斩杀线提高至 22%（精英半效），对首领增伤 +25%。',
      '斩杀线提高至 28%，处决成功时向外溅射绯刃重创邻敌。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'dew_blade',
    name: '朝露饮刃',
    school: 'crimson',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '露',
    summary: '以战养战，连斩与处决可汲取微薄生机。',
    levelText: (lv) => [
      '每击杀 1 名敌兵回复 3 点气血，暴击命中额外有概率回复 1 点。',
      '每击杀回复 5 点气血，每达成 15 连击额外回复 6 点。',
      '每击杀回复 7 点气血，满血溢出的治疗将转化为等量白玉护盾。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'lotus_evade',
    name: '步生红莲',
    school: 'crimson',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '莲',
    summary: '踏步闪避在原处留下一瓣迟爆花印灼伤追兵。',
    levelText: (lv) => [
      '闪避后在起点留下樱莲印，0.5 秒后绽放造成 75% 攻击力伤害。',
      '樱莲绽放造成 115% 伤害并向四周飞散 2 层绯印。',
      '完美闪避触发双生大莲印，造成 160% 伤害并延长时缓效果。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },

  // ---- 水墨流 (ink) ----
  {
    id: 'ink_clone',
    name: '墨影分身',
    school: 'ink',
    rarity: 'legendary',
    maxLevel: 3,
    iconGlyph: '墨',
    summary: '重斩与闪避留下淡墨刀影，延迟重演挥砍轨迹。',
    levelText: (lv) => [
      '重斩留下 1 道墨影，于 0.35 秒后复刻挥砍造成 50% 攻击力伤害。',
      '墨影伤害升至 72%，完美闪避亦会唤出一道墨影。',
      '墨影伤害升至 95%，且可同步复制残心剑波与绯印附加。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'orbit_swords',
    name: '素锋环身',
    school: 'ink',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '环',
    summary: '凝墨成小剑绕体飞旋，自动割伤贴身敌兵。',
    levelText: (lv) => [
      '召唤 2 柄墨玉小剑环身旋转，每次接触造成 24% 攻击力伤害。',
      '数量增至 3 柄，转速提升 25%，每次接触造成 32% 伤害。',
      '数量增至 4 柄，可自动削碎飞来的普通符箓并造成 40% 伤害。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'iai_talismans',
    name: '拔刀镇符',
    school: 'ink',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '符',
    summary: '施展居合时洒落追敌墨符，定身迟滞残敌。',
    levelText: (lv) => [
      '居合起手甩出 2 张墨符，追踪造成 42% 伤害并微弱减速。',
      '甩出 3 张墨符，伤害升至 58%，命中叠加短暂失衡。',
      '甩出 4 张朱墨符，穿透首名目标并在终点小范围炸裂。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'taiji_array',
    name: '太极墨阵',
    school: 'ink',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '阵',
    summary: '于立足之地展开白昼墨圈，缓敌移速并增幅刀锋。',
    levelText: (lv) => [
      '每 9 秒于脚下铺开墨阵 4 秒，阵内敌兵减速 25%、自身伤害 +18%。',
      '冷却降至 7.5 秒，阵内持续削弱敌兵架势并增伤 28%。',
      '冷却降至 6 秒，墨阵收束时向内拉扯敌兵并造成 95% 范围伤害。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },

  // ---- 崩山流 (heavy) ----
  {
    id: 'rock_breaker',
    name: '裂岩重击',
    school: 'heavy',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '岩',
    summary: '显著提高重斩威力与架势击破力。',
    levelText: (lv) => [
      '重斩伤害 +24%，架势伤害 +25%。',
      '重斩伤害 +40%，架势伤害 +45% 并扩展横扫弧度。',
      '重斩伤害 +60%，架势伤害 +70%，对护盾与霸体额外增伤。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'unyielding_stance',
    name: '不动如山',
    school: 'heavy',
    rarity: 'rare',
    maxLevel: 3,
    iconGlyph: '山',
    summary: '挥刀期间稳固下盘，减免受击伤害并生成护盾。',
    levelText: (lv) => [
      '出刀期间获得霸体，受到伤害减免 22%。',
      '减免升至 32%，每进入新战局获得 20 点白玉护盾。',
      '减免升至 42%，新战局护盾升至 35 点且破盾震退周身敌兵。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'wall_slam',
    name: '推山撞壁',
    school: 'heavy',
    rarity: 'common',
    maxLevel: 3,
    iconGlyph: '撞',
    summary: '增强击退力度，令撞上石灯笼、酒坛或壁垣的敌兵重创。',
    levelText: (lv) => [
      '重斩击退 +35%，敌兵撞击壁垣或器物额外承受 65% 攻击力伤害。',
      '重斩击退 +55%，撞击伤害升至 105% 并眩晕 0.7 秒。',
      '撞击伤害升至 150%，眩晕 1.1 秒且引爆邻近酒坛威力 +35%。'
    ][Math.max(0, Math.min(2, lv - 1))]
  },
  {
    id: 'musou_momentum',
    name: '无双势能',
    school: 'heavy',
    rarity: 'legendary',
    maxLevel: 3,
    iconGlyph: '霸',
    summary: '连击数越高，挥刀力量与架势破除越发骇人。',
    levelText: (lv) => [
      '每 5 点连击提升 6% 伤害与 8% 架势破坏，上限 30%。',
      '每 5 点连击提升 9% 伤害与 11% 架势破坏，上限 45%。',
      '每 5 点连击提升 12% 伤害与 15% 架势破坏，上限 60% 并扩大斩痕。'
    ][Math.max(0, Math.min(2, lv - 1))]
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
  }
  return active;
}

function weightedPickCandidate(candidates, schoolCounts, forceRare = false) {
  let total = 0;
  const weights = candidates.map((entry) => {
    let w = 0;
    if (forceRare) {
      w = entry.perk.rarity === 'legendary' ? 32 : entry.perk.rarity === 'rare' ? 68 : 0;
    } else {
      w = entry.perk.rarity === 'legendary' ? 12 : entry.perk.rarity === 'rare' ? 32 : 56;
    }
    if (w > 0) {
      const ownedInSchool = schoolCounts[entry.perk.school] || 0;
      if (!entry.isUpgrade && ownedInSchool === 2) w *= 2.1;
      else if (!entry.isUpgrade && ownedInSchool === 1) w *= 1.32;
      if (entry.isUpgrade) w *= 1.45;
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
  const primaryPool = [];
  const fallbackPool = [];
  for (const perk of PERKS) {
    const curLv = getOwnedPerkLevel(runState, perk.id);
    if (curLv < perk.maxLevel) {
      const entry = {
        perk,
        nextLevel: curLv + 1,
        isUpgrade: curLv > 0
      };
      if (excludeSet.has(perk.id)) {
        fallbackPool.push(entry);
      } else {
        primaryPool.push(entry);
      }
    }
  }

  const chosen = [];
  let primaryRemaining = shuffle(primaryPool);
  let fallbackRemaining = shuffle(fallbackPool);
  const targetCount = Math.min(count, primaryRemaining.length + fallbackRemaining.length);

  for (let i = 0; i < targetCount; i += 1) {
    const usingPrimary = primaryRemaining.length > 0;
    const activeRemaining = usingPrimary ? primaryRemaining : fallbackRemaining;
    const needRare = guaranteedRare && i === 0 && activeRemaining.some((c) => c.perk.rarity !== 'common');
    const picked = weightedPickCandidate(activeRemaining, schoolCounts, needRare);
    chosen.push(picked);
    if (usingPrimary) {
      primaryRemaining = primaryRemaining.filter((c) => c.perk.id !== picked.perk.id);
    } else {
      fallbackRemaining = fallbackRemaining.filter((c) => c.perk.id !== picked.perk.id);
    }
  }
  return chosen;
}
