/**
 * 白昼残樱 · 断风录 — 白狐神社奇遇、茶屋休整与锻刀铺清单
 * 文辞以白描与结构性两难为主，每次抉择皆伴有明晰的得失权衡。
 */

import { clamp, pick, randInt, shuffle } from '../core/math.js';
import {
  PERKS,
  PERK_BASE_MAX_LEVEL,
  RELICS,
  INFINITE_FORGE_UPS,
  getRelicById,
  rollPerkChoices
} from './perks.js';

function ensureRunContainers(run) {
  if (!run.perks || typeof run.perks !== 'object' || Array.isArray(run.perks)) {
    const mapped = {};
    if (Array.isArray(run.perks)) {
      for (const entry of run.perks) {
        if (typeof entry === 'string') mapped[entry] = (mapped[entry] || 0) + 1;
        else if (entry && entry.id) mapped[entry.id] = entry.level || 1;
      }
    }
    run.perks = mapped;
  }
  if (!Array.isArray(run.relics)) run.relics = [];
  if (!run.forgeStacks || typeof run.forgeStacks !== 'object') run.forgeStacks = {};
  if (typeof run.silver !== 'number') run.silver = 0;
  if (typeof run.jadeEarned !== 'number') run.jadeEarned = 0;
  if (typeof run.damageMult !== 'number') run.damageMult = 1;
  if (typeof run.postureDmgMult !== 'number') run.postureDmgMult = 1;
  if (typeof run.iaiCooldownMult !== 'number') run.iaiCooldownMult = 1;
  if (typeof run.freeRerolls !== 'number') run.freeRerolls = 0;
  if (typeof run.rerollsLeft !== 'number') run.rerollsLeft = 0;
  if (typeof run.shield !== 'number') run.shield = 0;
  if (typeof run.maxHp !== 'number') run.maxHp = 100;
  if (typeof run.hp !== 'number') run.hp = run.maxHp;
}

function addSilver(run, delta) {
  ensureRunContainers(run);
  run.silver = Math.max(0, Math.round(run.silver + delta));
}

function addJade(run, delta) {
  ensureRunContainers(run);
  run.jadeEarned = Math.max(0, Math.round(run.jadeEarned + delta));
}

function adjustHp(run, delta) {
  ensureRunContainers(run);
  run.hp = clamp(Math.round(run.hp + delta), 1, Math.max(1, Math.round(run.maxHp)));
}

function adjustMaxHp(run, delta, healDelta = false) {
  ensureRunContainers(run);
  const nextMax = Math.max(40, Math.round(run.maxHp + delta));
  const diff = nextMax - run.maxHp;
  run.maxHp = nextMax;
  if (healDelta && diff > 0) {
    run.hp = clamp(run.hp + diff, 1, run.maxHp);
  } else {
    run.hp = clamp(run.hp, 1, run.maxHp);
  }
}

function grantRandomRelic(run, rarityFilter = null) {
  ensureRunContainers(run);
  const unowned = RELICS.filter((r) => !run.relics.includes(r.id) && (!rarityFilter || r.rarity === rarityFilter));
  const fallback = RELICS.filter((r) => !run.relics.includes(r.id));
  const pool = unowned.length > 0 ? unowned : fallback;
  if (pool.length === 0) return null;
  const relic = pick(pool);
  run.relics.push(relic.id);
  return relic;
}

function grantSpecificRelicOrFallback(run, preferredId, fallbackRarity = 'rare') {
  ensureRunContainers(run);
  if (!run.relics.includes(preferredId)) {
    const relic = getRelicById(preferredId);
    if (relic) {
      run.relics.push(relic.id);
      return relic;
    }
  }
  return grantRandomRelic(run, fallbackRarity);
}

function grantPerkByFilter(run, filterFn, preferUpgrade = false) {
  ensureRunContainers(run);
  const maxAllowed = (p) => p.maxLevel || 99;
  const baseMatch = (p, lv) => lv < maxAllowed(p) && (!filterFn || filterFn(p, lv));

  let candidates = [];
  if (preferUpgrade) {
    // 优先精进未满 3 级的已有心法，全部满 3 级则允许直接破界升至 Lv.4+
    const regularUps = PERKS.filter((p) => {
      const lv = run.perks[p.id] || 0;
      return lv > 0 && lv < PERK_BASE_MAX_LEVEL && baseMatch(p, lv);
    });
    const ascendUps = PERKS.filter((p) => {
      const lv = run.perks[p.id] || 0;
      return lv >= PERK_BASE_MAX_LEVEL && baseMatch(p, lv);
    });
    candidates = regularUps.length > 0 ? regularUps : ascendUps;
  } else {
    // 优先新学或未满 3 级，不足时开放已满 3 级心法破界
    const regularPool = PERKS.filter((p) => {
      const lv = run.perks[p.id] || 0;
      return lv < PERK_BASE_MAX_LEVEL && baseMatch(p, lv);
    });
    const ascendPool = PERKS.filter((p) => {
      const lv = run.perks[p.id] || 0;
      return lv >= PERK_BASE_MAX_LEVEL && baseMatch(p, lv);
    });
    candidates = regularPool.length > 0 ? regularPool : ascendPool;
  }

  if (candidates.length === 0) return null;
  const perk = pick(candidates);
  const nextLv = (run.perks[perk.id] || 0) + 1;
  run.perks[perk.id] = nextLv;
  return { perk, nextLv, isAscend: nextLv > PERK_BASE_MAX_LEVEL };
}

export const SHRINE_EVENTS = [
  {
    id: 'broken_katana_entrust',
    title: '断刀武士的托付',
    subtitle: '白狐廊下',
    narrative: '石阶边倚着一具早已冷透的素甲。他膝上横着半截锈刃与一封未拆的辞世帖，信封上只有一行淡墨：勿寄归乡，但求折剑入土。',
    choices: [
      {
        id: 'break_blade',
        label: '代他折断残锋祭狐',
        preview: '最大生命 -15%，换取 1 件稀有遗物与 1 项新心法。',
        canSelect: (run) => (run.maxHp || 100) >= 60,
        apply: (run) => {
          const loss = Math.round(run.maxHp * 0.15);
          adjustMaxHp(run, -loss, false);
          const relic = grantRandomRelic(run, 'rare');
          const perkGain = grantPerkByFilter(run, null, false);
          const parts = [`最大生命减少 ${loss}`];
          if (relic) parts.push(`获遗物「${relic.name}」`);
          if (perkGain) parts.push(`习得「${perkGain.perk.name}」Lv.${perkGain.nextLv}`);
          return `铁声干脆，锈刃断入苔藓。${parts.join('，')}。`;
        }
      },
      {
        id: 'take_silver',
        label: '收下缠刃银布与碎银',
        preview: '获得 85 纹银与 18 玉魂。',
        canSelect: () => true,
        apply: (run) => {
          addSilver(run, 85);
          addJade(run, 18);
          return '袋中碎银尚带冷露。你未看那封信，转身步入雾色。获得 85 纹银、18 玉魂。';
        }
      },
      {
        id: 'leave_water',
        label: '舀一碗清水置于阶前',
        preview: '回复 30% 最大生命，获得 12 玉魂。',
        canSelect: () => true,
        apply: (run) => {
          const heal = Math.round((run.maxHp || 100) * 0.3);
          adjustHp(run, heal);
          addJade(run, 12);
          return `白昼风静，碗面浮着一片樱瓣。回复 ${heal} 点生命，获得 12 玉魂。`;
        }
      }
    ]
  },
  {
    id: 'nameless_stele',
    title: '无铭石碑',
    subtitle: '残雨碑亭',
    narrative: '碑面名字已被经年雨水磨平，只余三道由深转浅的斜向刻痕。指腹触及处仍有一线割肤的凉意，仿佛上一位留痕者仓促收手。',
    choices: [
      {
        id: 'trace_with_blood',
        label: '以掌血拓下旧剑纹',
        preview: '损失 18 生命，随机升级 1 项已有心法（若无则领悟 1 项新心法）。',
        canSelect: (run) => (run.hp || 0) > 22,
        apply: (run) => {
          adjustHp(run, -18);
          const up = grantPerkByFilter(run, null, true) || grantPerkByFilter(run, null, false);
          if (!up) {
            run.damageMult += 0.1;
            return '血痕渗入旧槽，碑面无可再授之法，刃意却更锋锐。伤害 +10%。';
          }
          return `旧纹如线贯入经脉。损失 18 生命，「${up.perk.name}」精进至 Lv.${up.nextLv}${up.isAscend ? `（破界+${up.nextLv - PERK_BASE_MAX_LEVEL}）` : ''}。`;
        }
      },
      {
        id: 'offer_silver',
        label: '刮去青苔献祭纹银',
        preview: '消耗 55 纹银，获得 28 玉魂与 22 点白玉护盾。',
        canSelect: (run) => (run.silver || 0) >= 55,
        apply: (run) => {
          addSilver(run, -55);
          addJade(run, 28);
          run.shield = Math.round((run.shield || 0) + 22);
          return '石隙微响，苔屑散落如纸灰。消耗 55 纹银，获得 28 玉魂与 22 点护盾。';
        }
      },
      {
        id: 'walk_away',
        label: '背转身，不记前人死路',
        preview: '气血至少回复至 60%，不取他物。',
        canSelect: () => true,
        apply: (run) => {
          ensureRunContainers(run);
          const floorHp = Math.round(run.maxHp * 0.6);
          if (run.hp < floorHp) {
            const gain = floorHp - run.hp;
            run.hp = floorHp;
            return `你未曾回头辨认刀路，气息反而稳了下来。回复 ${gain} 点生命。`;
          }
          return '你静静迈过碑影，衣角未沾半点尘土。无得无失。';
        }
      }
    ]
  },
  {
    id: 'twin_parasols',
    title: '双生纸伞',
    subtitle: '石桥雾口',
    narrative: '桥栏并倚两柄纸伞：朱绘者伞骨间渗着干涸铁腥，素白者冷得像一段积雪。桥上空无一人，只余潮水轻拍桥墩。',
    choices: [
      {
        id: 'crimson_umbrella',
        label: '执起朱绘纸伞',
        preview: '损失当前 22% 生命，伤害永久 +15% 并尝试获 1 件稀有遗物。',
        canSelect: (run) => (run.hp || 0) > 15,
        apply: (run) => {
          const loss = Math.max(1, Math.round(run.hp * 0.22));
          adjustHp(run, -loss);
          run.damageMult += 0.15;
          const relic = grantRandomRelic(run, 'rare');
          const rText = relic ? `，并得遗物「${relic.name}」` : '';
          return `朱伞甫开，风里便多了一分血锈味。损失 ${loss} 生命，伤害 +15%${rText}。`;
        }
      },
      {
        id: 'white_umbrella',
        label: '执起素白纸伞',
        preview: '消耗 45 纹银，最大生命 +25 并即刻回复 25 生命。',
        canSelect: (run) => (run.silver || 0) >= 45,
        apply: (run) => {
          addSilver(run, -45);
          adjustMaxHp(run, 25, true);
          return '素伞挡住天光，寒意退入骨缝。消耗 45 纹银，最大生命 +25 并回复 25 生命。';
        }
      },
      {
        id: 'leave_both',
        label: '两柄皆不碰触',
        preview: '获得 40 纹银与 10 玉魂。',
        canSelect: () => true,
        apply: (run) => {
          addSilver(run, 40);
          addJade(run, 10);
          return '你于桥心拾得一枚旧银锭，任双伞继续候着各自的主人。获得 40 纹银、10 玉魂。';
        }
      }
    ]
  },
  {
    id: 'inked_crane',
    title: '染墨白鹤',
    subtitle: '石灯枯松',
    narrative: '石台上落着一具折翼白鹤塑像，喙间衔着一页尚未干透的墨符。松烟墨水沿鹤羽缓缓滴落，在石缝里汇出细细的河道。',
    choices: [
      {
        id: 'clean_wings',
        label: '斥资买布拭净鹤羽',
        preview: '消耗 50 纹银，习得 1 项稀有/传说心法并获 16 玉魂。',
        canSelect: (run) => (run.silver || 0) >= 50,
        apply: (run) => {
          addSilver(run, -50);
          const got = grantPerkByFilter(run, (p) => p.rarity !== 'common', false) || grantPerkByFilter(run, null, false);
          addJade(run, 16);
          const pText = got ? `领悟「${got.perk.name}」Lv.${got.nextLv}` : '心境更为澄明，伤害 +8%';
          if (!got) run.damageMult += 0.08;
          return `墨污褪去，白鹤如欲展翅。消耗 50 纹银，${pText}，获得 16 玉魂。`;
        }
      },
      {
        id: 'take_talisman',
        label: '抽走墨符拆解其纹',
        preview: '损失 12 生命，随机习得 1 项水墨或雷鸣流派心法。',
        canSelect: (run) => (run.hp || 0) > 16,
        apply: (run) => {
          adjustHp(run, -12);
          const got = grantPerkByFilter(run, (p) => p.school === 'ink' || p.school === 'thunder', false) || grantPerkByFilter(run, null, false);
          const pText = got ? `习得「${got.perk.name}」Lv.${got.nextLv}` : '额外获 20 玉魂';
          if (!got) addJade(run, 20);
          return `墨纸割破指节，微鸣声久不散去。损失 12 生命，${pText}。`;
        }
      },
      {
        id: 'release_wind',
        label: '拨开枯枝放风吹干',
        preview: '回复 20% 生命，额外获得 1 次免费心法重随与 35 纹银。',
        canSelect: () => true,
        apply: (run) => {
          const heal = Math.round((run.maxHp || 100) * 0.2);
          adjustHp(run, heal);
          run.rerollsLeft = (run.rerollsLeft || 0) + 1;
          addSilver(run, 35);
          return `晨风卷走最后一线湿气。回复 ${heal} 生命，获 1 次免费重随与 35 纹银。`;
        }
      }
    ]
  },
  {
    id: 'life_mirror',
    title: '借命古镜',
    subtitle: '神龛深处',
    narrative: '铜镜蒙着一层薄雾，映出的并非你此刻的面容，而是上一刻尚未出鞘的剪影。镜背小字端正冰冷：以彼易此，不问悔否。',
    choices: [
      {
        id: 'pawn_vitality',
        label: '典当气血换取锋锐',
        preview: '最大生命 -18%，伤害永久 +22%。',
        canSelect: (run) => (run.maxHp || 100) >= 65,
        apply: (run) => {
          const loss = Math.round(run.maxHp * 0.18);
          adjustMaxHp(run, -loss, false);
          run.damageMult += 0.22;
          return `镜中身影率先拔刀，冷光刺眼。最大生命减少 ${loss}，伤害永久 +22%。`;
        }
      },
      {
        id: 'pawn_edge',
        label: '典当锋锐换取生机',
        preview: '伤害 -8%，最大生命 +35 并回复至满值。',
        canSelect: () => true,
        apply: (run) => {
          ensureRunContainers(run);
          run.damageMult = Math.max(0.55, Number((run.damageMult - 0.08).toFixed(2)));
          adjustMaxHp(run, 35, false);
          run.hp = run.maxHp;
          return '刀锋略钝，胸臆却久违地松弛下来。伤害 -8%，最大生命 +35 且气血回满。';
        }
      },
      {
        id: 'cover_mirror',
        label: '以白布覆镜而去',
        preview: '回复 25 生命，获得 20 玉魂。',
        canSelect: () => true,
        apply: (run) => {
          adjustHp(run, 25);
          addJade(run, 20);
          return '你没有去问另一个自己的结局。回复 25 生命，获得 20 玉魂。';
        }
      }
    ]
  },
  {
    id: 'sakura_go_board',
    title: '落樱棋局',
    subtitle: '苔庭石枰',
    narrative: '青石棋枰上黑白子胶着半盘，一瓣晚樱恰巧盖住气眼。下棋的两人都不见踪影，唯留一盏凉茶与数枚压角的纹银。',
    choices: [
      {
        id: 'force_ko',
        label: '强行提子搏杀残劫',
        preview: '五成几率获 1 件传说遗物与 60 纹银；否则损失 26 生命仍得 30 纹银。',
        canSelect: (run) => (run.hp || 0) > 30,
        apply: (run) => {
          if (Math.random() < 0.5) {
            const relic = grantRandomRelic(run, 'legendary');
            addSilver(run, 60);
            const rText = relic ? `遗物「${relic.name}」` : '玉魂 30';
            if (!relic) addJade(run, 30);
            return `落子清脆，一举打穿残局。获得 ${rText} 与 60 纹银。`;
          }
          adjustHp(run, -26);
          addSilver(run, 30);
          return '误入对方紧气陷阱，掌心被棋边震裂。损失 26 生命，仅取回 30 纹银。';
        }
      },
      {
        id: 'settle_peace',
        label: '稳步收官放弃争劫',
        preview: '升级或新获 1 项心法，并获 35 纹银。',
        canSelect: () => true,
        apply: (run) => {
          const got = grantPerkByFilter(run, null, true) || grantPerkByFilter(run, null, false);
          addSilver(run, 35);
          const pText = got ? `「${got.perk.name}」升至 Lv.${got.nextLv}${got.isAscend ? `（破界+${got.nextLv - PERK_BASE_MAX_LEVEL}）` : ''}` : '另得 15 玉魂';
          if (!got) addJade(run, 15);
          return `两色收平，各退半步。${pText}，获得 35 纹银。`;
        }
      },
      {
        id: 'sweep_stones',
        label: '扫平棋子取走银两',
        preview: '获得 95 纹银，但损失 10 玉魂。',
        canSelect: () => true,
        apply: (run) => {
          addSilver(run, 95);
          addJade(run, -10);
          return '玉石混响，盘面再无章法。获得 95 纹银，失去 10 玉魂。';
        }
      }
    ]
  },
  {
    id: 'snow_tea_mat',
    title: '残雪茶席',
    subtitle: '檐角空席',
    narrative: '竹席铺在半阴半阳处，两只素杯盛着尚带余温的煎茶。对面坐垫压出微陷的褶皱，旁边搁着一块用了一半的细砥石。',
    choices: [
      {
        id: 'drink_warm_tea',
        label: '独饮残茶暂歇片刻',
        preview: '回复 40% 最大生命并获 15 点白玉护盾。',
        canSelect: () => true,
        apply: (run) => {
          const heal = Math.round((run.maxHp || 100) * 0.4);
          adjustHp(run, heal);
          run.shield = Math.round((run.shield || 0) + 15);
          return `茶汤微涩而后回甘。回复 ${heal} 生命，并获得 15 点白玉护盾。`;
        }
      },
      {
        id: 'use_whetstone',
        label: '借砥石重新开锋',
        preview: '消耗 40 纹银，伤害 +10% 且居合冷却缩减 8%。',
        canSelect: (run) => (run.silver || 0) >= 40,
        apply: (run) => {
          addSilver(run, -40);
          run.damageMult += 0.1;
          run.iaiCooldownMult = Math.max(0.45, Number((run.iaiCooldownMult - 0.08).toFixed(2)));
          return '砂石细鸣间，刃口重现青亮白线。伤害 +10%，居合冷却 -8%。';
        }
      },
      {
        id: 'read_inscription',
        label: '誊记席边残破刀铭',
        preview: '损失 14 生命，习得 1 项居合或疾风心法。',
        canSelect: (run) => (run.hp || 0) > 18,
        apply: (run) => {
          adjustHp(run, -14);
          const got = grantPerkByFilter(run, (p) => p.school === 'iai' || p.school === 'wind', false) || grantPerkByFilter(run, null, false);
          const pText = got ? `习得「${got.perk.name}」Lv.${got.nextLv}` : '获得 22 玉魂';
          if (!got) addJade(run, 22);
          return `强记他人步法略伤经络。损失 14 生命，${pText}。`;
        }
      }
    ]
  },
  {
    id: 'still_wind_chime',
    title: '止水风铃',
    subtitle: '长廊尽头',
    narrative: '穿堂风猛烈地吹过，整排玻璃与青铜铃都在叮当乱响，唯独最角落的一枚旧铜铃纹丝不动，连系着的绯绳都笔直垂落。',
    choices: [
      {
        id: 'strike_chime',
        label: '弹刃试击止水铜铃',
        preview: '损失 18 生命，获得遗物「晴岚风铃」（若已持有则改获稀有遗物）。',
        canSelect: (run) => (run.hp || 0) > 22,
        apply: (run) => {
          adjustHp(run, -18);
          const relic = grantSpecificRelicOrFallback(run, 'wind_chime', 'rare');
          const rText = relic ? `「${relic.name}」` : '30 玉魂';
          if (!relic) addJade(run, 30);
          return `一声清响震落檐尘，余音绕梁不绝。损失 18 生命，获得 ${rText}。`;
        }
      },
      {
        id: 'take_clapper',
        label: '截下铜舌熔入护手',
        preview: '架势伤害永久 +18%，并获 20 玉魂。',
        canSelect: () => true,
        apply: (run) => {
          ensureRunContainers(run);
          run.postureDmgMult += 0.18;
          addJade(run, 20);
          return '从此迎刃时更添一分沉重余震。架势伤害 +18%，获得 20 玉魂。';
        }
      },
      {
        id: 'listen_and_leave',
        label: '静听片刻便即离去',
        preview: '回复 18% 生命并获得 50 纹银。',
        canSelect: () => true,
        apply: (run) => {
          const heal = Math.round((run.maxHp || 100) * 0.18);
          adjustHp(run, heal);
          addSilver(run, 50);
          return `风声稍歇，心神澄净。回复 ${heal} 生命，并获得 50 纹银。`;
        }
      }
    ]
  }
];

export const TEAHOUSE_OPTIONS = [
  {
    id: 'drink_tea',
    name: '啜饮樱煎茶',
    label: '啜饮樱煎茶',
    description: '回复 45% 最大生命，并额外补强 15 点白玉护盾。',
    iconGlyph: '茶',
    healPct: 0.45,
    shieldBonus: 15
  },
  {
    id: 'hone_blade',
    name: '砥石淬刃',
    label: '砥石淬刃',
    description: '选定 1 项已有心法精进 1 级（含 Lv.3 破界升阶）；若无可用心法则基础伤害永久 +12%。',
    iconGlyph: '砥',
    supportsPerkUpgrade: true,
    fallbackDmgBonus: 0.12
  },
  {
    id: 'meditate_iai',
    name: '闭目调息',
    label: '闭目调息',
    description: '最大生命 +15（同步回复）、居合冷却缩减 6%，并整理行囊得 25 纹银与 12 玉魂。',
    iconGlyph: '息',
    maxHpBonus: 15,
    iaiCooldownCut: 0.06,
    silverBonus: 25,
    jadeBonus: 12
  }
];

export function generateShopInventory(runState) {
  const actIdx = (runState && typeof runState.actIndex === 'number') ? runState.actIndex : 0;
  const shuraDepth = Math.max(0, Number(runState?.shuraDepth) || 0);
  const priceScale = 1 + actIdx * 0.1 + shuraDepth * 0.16;
  const forgeStacks = (runState && runState.forgeStacks && typeof runState.forgeStacks === 'object')
    ? runState.forgeStacks
    : {};

  const perkPicks = rollPerkChoices(runState, 3, actIdx >= 1 || shuraDepth >= 1);
  const perks = perkPicks.map((entry) => {
    const base = entry.perk.rarity === 'legendary' ? 155 : entry.perk.rarity === 'rare' ? 105 : 65;
    const ascendPremium = entry.isAscend
      ? (1.22 + Math.max(0, (entry.nextLevel || 4) - 4) * 0.08)
      : 1.0;
    return {
      perk: entry.perk,
      nextLevel: entry.nextLevel,
      isUpgrade: entry.isUpgrade,
      isAscend: Boolean(entry.isAscend),
      cost: Math.round(base * priceScale * ascendPremium),
      sold: false
    };
  });

  const ownedRelics = (runState && Array.isArray(runState.relics)) ? runState.relics : [];
  const availableRelics = shuffle(RELICS.filter((r) => !ownedRelics.includes(r.id)));
  const relics = availableRelics.slice(0, 2).map((relic) => ({
    relic,
    cost: Math.round((relic.cost + randInt(-6, 8)) * priceScale),
    sold: false
  }));

  // 遗物全部集齐时，由额外高阶神锻淬玉承接货架容量（常规 2 项，遗物已空则推出 4 项）
  const forgeCount = relics.length === 0 ? INFINITE_FORGE_UPS.length : 2;
  const forgeItems = shuffle(INFINITE_FORGE_UPS).slice(0, forgeCount).map((up) => {
    const stack = Math.max(0, Number(forgeStacks[up.id]) || 0);
    const cost = Math.round(up.baseCost * (1 + stack * 0.28 + shuraDepth * 0.22));
    return {
      forge: up,
      id: up.id,
      name: up.name,
      iconGlyph: up.iconGlyph,
      rarity: up.rarity,
      summary: up.summary,
      description: up.summary,
      currentStack: stack,
      nextStack: stack + 1,
      cost,
      sold: false
    };
  });

  return {
    perks,
    relics,
    forgeItems,
    healItem: {
      name: '白露玉露膏',
      description: '即刻回复 45% 最大生命，并增补 15 点白玉护盾。',
      cost: Math.round((45 + actIdx * 10) * priceScale),
      healPct: 0.45,
      shieldBonus: 15,
      sold: false
    },
    rerollTokenItem: {
      id: 'fate_slip',
      name: '逆命签',
      description: '战后悟道心法重铸次数 +1。',
      cost: Math.round(45 * (1 + shuraDepth * 0.12)),
      rerollGain: 1,
      sold: false
    }
  };
}

export function pickRandomEvent(usedEventIds = []) {
  const used = new Set(Array.isArray(usedEventIds) ? usedEventIds : []);
  const fresh = SHRINE_EVENTS.filter((e) => !used.has(e.id));
  const pool = fresh.length > 0 ? fresh : SHRINE_EVENTS;
  return pick(pool);
}
