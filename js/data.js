// ============================================================
// 鸣潮·传奇：苍雷霸业 — 核心世界观、地图、装备、套装、词条与强化配置
// ============================================================
(function (global) {
  'use strict';

  const RARITIES = [
    { id: 0, key: 'white',  name: '普通', color: '#cfd8dc', bg: 'rgba(207,216,220,0.10)', beam: false, mult: 1.0,  affixMin: 0, affixMax: 0, sellGold: 35,   sellOre: 1 },
    { id: 1, key: 'green',  name: '精良', color: '#4ade80', bg: 'rgba(74,222,128,0.12)',  beam: false, mult: 1.22, affixMin: 1, affixMax: 1, sellGold: 95,   sellOre: 2 },
    { id: 2, key: 'blue',   name: '稀有', color: '#38bdf8', bg: 'rgba(56,189,248,0.14)',  beam: true,  mult: 1.48, affixMin: 1, affixMax: 2, sellGold: 240,  sellOre: 4 },
    { id: 3, key: 'purple', name: '史诗', color: '#c084fc', bg: 'rgba(192,132,252,0.16)', beam: true,  mult: 1.82, affixMin: 2, affixMax: 3, sellGold: 620,  sellOre: 8 },
    { id: 4, key: 'orange', name: '传说', color: '#fb923c', bg: 'rgba(251,146,60,0.18)',  beam: true,  mult: 2.30, affixMin: 3, affixMax: 4, sellGold: 1600, sellOre: 18 },
    { id: 5, key: 'red',    name: '神品', color: '#f43f5e', bg: 'rgba(244,63,94,0.22)',   beam: true,  mult: 3.05, affixMin: 4, affixMax: 5, sellGold: 4200, sellOre: 45 },
  ];

  const SLOTS = [
    { key: 'weapon',  name: '武器',   icon: '⚔', mainStat: 'atk' },
    { key: 'helmet',  name: '头盔',   icon: '⛑', mainStat: 'hp'  },
    { key: 'armor',   name: '战甲',   icon: '🛡', mainStat: 'def' },
    { key: 'neck',    name: '项链',   icon: '◈', mainStat: 'atk' },
    { key: 'wristL',  name: '左镯',   icon: '◎', mainStat: 'def' },
    { key: 'wristR',  name: '右镯',   icon: '◎', mainStat: 'atk' },
    { key: 'ringL',   name: '左戒',   icon: '◇', mainStat: 'atk' },
    { key: 'ringR',   name: '右戒',   icon: '◇', mainStat: 'hp'  },
  ];

  const SLOT_MAP = {};
  SLOTS.forEach(s => { SLOT_MAP[s.key] = s; });

  // 经典传奇套装羁绊（2 / 4 / 6 件激活）
  const SETS = {
    woma: {
      id: 'woma',
      name: '沃玛套装',
      tier: 2,
      color: '#38bdf8',
      bonuses: {
        2: { desc: '攻击 +12%，生命 +15%', atkPct: 0.12, hpPct: 0.15 },
        4: { desc: '暴击率 +8%，攻击吸血 +3%', critRate: 0.08, lifesteal: 0.03 },
        6: { desc: '刀刀切割 +180，攻速 +12%', cutDmg: 180, atkSpd: 0.12 },
      },
    },
    zuma: {
      id: 'zuma',
      name: '祖玛套装',
      tier: 4,
      color: '#c084fc',
      bonuses: {
        2: { desc: '攻击 +18%，防御 +20%', atkPct: 0.18, defPct: 0.20 },
        4: { desc: '暴击伤害 +35%，攻击吸血 +5%', critDmg: 0.35, lifesteal: 0.05 },
        6: { desc: '刀刀切割 +520，技能伤害 +22%', cutDmg: 520, skillDmg: 0.22 },
      },
    },
    chiyue: {
      id: 'chiyue',
      name: '赤月圣战套',
      tier: 5,
      color: '#fb923c',
      bonuses: {
        2: { desc: '攻击 +26%，生命 +28%', atkPct: 0.26, hpPct: 0.28 },
        4: { desc: '暴击率 +14%，攻击吸血 +7%', critRate: 0.14, lifesteal: 0.07 },
        6: { desc: '刀刀切割 +1250，攻速 +20%', cutDmg: 1250, atkSpd: 0.20 },
      },
    },
    leiting: {
      id: 'leiting',
      name: '雷霆苍龙套',
      tier: 6,
      color: '#5eead4',
      bonuses: {
        2: { desc: '攻击 +36%，苍雷青龙伤害 +40%', atkPct: 0.36, dragonPct: 0.40 },
        4: { desc: '暴击伤害 +55%，攻击吸血 +9%', critDmg: 0.55, lifesteal: 0.09 },
        6: { desc: '刀刀切割 +2800，技能伤害 +35%', cutDmg: 2800, skillDmg: 0.35 },
      },
    },
    zhanshen: {
      id: 'zhanshen',
      name: '战神星辉套',
      tier: 7,
      color: '#f59e0b',
      bonuses: {
        2: { desc: '攻击 +48%，全防御 +35%', atkPct: 0.48, defPct: 0.35 },
        4: { desc: '暴击率 +18%，暴击伤害 +75%', critRate: 0.18, critDmg: 0.75 },
        6: { desc: '刀刀切割 +5800，攻击吸血 +12%', cutDmg: 5800, lifesteal: 0.12 },
      },
    },
    tulong: {
      id: 'tulong',
      name: '屠龙霸主套',
      tier: 8,
      color: '#f43f5e',
      bonuses: {
        2: { desc: '全属性 +60%，攻击吸血 +12%', atkPct: 0.60, hpPct: 0.60, defPct: 0.60, lifesteal: 0.12 },
        4: { desc: '刀刀切割 +12000，攻速 +30%', cutDmg: 12000, atkSpd: 0.30 },
        6: { desc: '技能伤害 +60%，青龙伤害 +80%，极品爆率 +35%', skillDmg: 0.60, dragonPct: 0.80, dropRate: 0.35 },
      },
    },
  };

  // 按梯队（1~8阶）划分的传奇经典装备名称与数值基底
  const TIER_ITEMS = [
    null,
    // Tier 1: 比奇野外 / 骷髅洞
    {
      tier: 1, reqLv: 1, setId: null,
      atk: 16, def: 8, hp: 110,
      weaponStyle: 'iron',
      names: {
        weapon: ['青铜短刃', '乌木剑', '八荒刀'],
        helmet: ['青铜头盔', '星纹铁盔'],
        armor:  ['轻型玄甲', '中型战衣'],
        neck:   ['传统项链', '虎齿微光链'],
        wristL: ['铁手镯', '青铜护腕'],
        wristR: ['钢手镯', '坚固手套'],
        ringL:  ['古铜戒指', '六角戒指'],
        ringR:  ['玻璃星戒', '牛角戒指'],
      },
    },
    // Tier 2: 骷髅洞 / 僵尸洞（沃玛套）
    {
      tier: 2, reqLv: 12, setId: 'woma',
      atk: 38, def: 18, hp: 260,
      weaponStyle: 'azure',
      names: {
        weapon: ['斩马刀', '炼狱战斧', '修罗长刃'],
        helmet: ['沃玛道盔', '记忆头盔'],
        armor:  ['重盔战甲', '沃玛玄袍'],
        neck:   ['幽灵项链', '沃玛记忆链'],
        wristL: ['死神手套', '沃玛左腕'],
        wristR: ['幽灵手套', '沃玛右腕'],
        ringL:  ['龙之戒指', '沃玛战戒'],
        ringR:  ['红宝石星戒', '铂金灵戒'],
      },
    },
    // Tier 3: 蜈蚣洞（过渡高阶）
    {
      tier: 3, reqLv: 24, setId: 'woma',
      atk: 78, def: 36, hp: 560,
      weaponStyle: 'azure',
      names: {
        weapon: ['井中月', '命运之刃', '凌霜长刀'],
        helmet: ['黑铁头盔', '苍穹铁盔'],
        armor:  ['战神盔甲', '幽灵战衣'],
        neck:   ['绿色项链', '疾风声痕链'],
        wristL: ['阎罗手套', '骑士手镯'],
        wristR: ['骑士右镯', '苍雷护手'],
        ringL:  ['力量戒指', '泰坦灵戒'],
        ringR:  ['紫碧螺戒', '复活星环'],
      },
    },
    // Tier 4: 祖玛寺庙（祖玛套）
    {
      tier: 4, reqLv: 35, setId: 'zuma',
      atk: 155, def: 72, hp: 1180,
      weaponStyle: 'gold',
      names: {
        weapon: ['裁决之杖', '骨玉权杖', '龙纹剑'],
        helmet: ['祖玛圣盔', '黑铁王冠'],
        armor:  ['天魔神甲', '圣战宝甲'],
        neck:   ['祖玛绿链', '圣痕吊坠'],
        wristL: ['祖玛骑士镯', '星辉左腕'],
        wristR: ['祖玛阎罗镯', '星辉右腕'],
        ringL:  ['祖玛力量戒', '麻痹星戒'],
        ringR:  ['祖玛护身戒', '祈祷灵戒'],
      },
    },
    // Tier 5: 赤月魔穴（赤月圣战套）
    {
      tier: 5, reqLv: 48, setId: 'chiyue',
      atk: 310, def: 145, hp: 2450,
      weaponStyle: 'crimson',
      names: {
        weapon: ['怒斩', '逍遥扇', '血饮星刃'],
        helmet: ['圣战头盔', '赤月玄冠'],
        armor:  ['天尊星甲', '法神赤袍'],
        neck:   ['圣战项链', '赤月血晶链'],
        wristL: ['圣战左镯', '赤月护腕'],
        wristR: ['圣战右镯', '血魔护手'],
        ringL:  ['圣战戒指', '赤月狂戒'],
        ringR:  ['天尊灵戒', '嗜血魔戒'],
      },
    },
    // Tier 6: 魔龙岭（雷霆苍龙套）
    {
      tier: 6, reqLv: 62, setId: 'leiting',
      atk: 620, def: 280, hp: 5100,
      weaponStyle: 'thunder',
      names: {
        weapon: ['屠龙刀', '霸者之刃', '苍雷斩龙刃'],
        helmet: ['雷霆战盔', '苍龙角冠'],
        armor:  ['雷霆战甲', '魔龙鳞袍'],
        neck:   ['雷霆项链', '苍雷共鸣链'],
        wristL: ['雷霆左腕', '奔雷护镯'],
        wristR: ['雷霆右腕', '朔雷护手'],
        ringL:  ['雷霆战戒', '苍龙震戒'],
        ringR:  ['麻痹苍戒', '雷狱灵戒'],
      },
    },
    // Tier 7: 魔龙殿深处 / 沙巴克外围（战神星辉套）
    {
      tier: 7, reqLv: 78, setId: 'zhanshen',
      atk: 1220, def: 540, hp: 10500,
      weaponStyle: 'solar',
      names: {
        weapon: ['开天', '镇天星刃', '玄天长刀'],
        helmet: ['战神王盔', '星辉玄冠'],
        armor:  ['凤天魔甲', '凰天战袍'],
        neck:   ['战神项链', '星渊鎏金链'],
        wristL: ['战神左镯', '鎏金星腕'],
        wristR: ['战神右镯', '裂空护手'],
        ringL:  ['战神戒指', '星穹暴戒'],
        ringR:  ['护身神戒', '不朽灵戒'],
      },
    },
    // Tier 8: 沙巴克秘境（屠龙霸主套）
    {
      tier: 8, reqLv: 95, setId: 'tulong',
      atk: 2450, def: 1050, hp: 22000,
      weaponStyle: 'mythic',
      names: {
        weapon: ['倚天·共鸣屠龙', '鸣渊开天斩', '沙城霸主神刃'],
        helmet: ['霸主皇冠', '鸣潮星渊盔'],
        armor:  ['霸主龙鳞神甲', '玄穹鎏金圣衣'],
        neck:   ['霸主声痕链', '龙魂共鸣坠'],
        wristL: ['霸主龙纹左镯', '斩星护腕'],
        wristR: ['霸主龙纹右镯', '破渊护手'],
        ringL:  ['沙城至尊麻痹戒', '屠龙神戒'],
        ringR:  ['沙城不灭复活戒', '龙皇星戒'],
      },
    },
  ];

  // 随机极品词条池
  const AFFIX_POOL = [
    { key: 'cutDmg',    name: '刀刀切割', fmt: v => '+' + Math.round(v),           base: [18, 45],     tierScale: 2.05 },
    { key: 'lifesteal', name: '攻击吸血', fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.008, 0.018], tierScale: 1.24, cap: 0.09 },
    { key: 'critRate',  name: '暴击几率', fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.015, 0.035], tierScale: 1.18, cap: 0.14 },
    { key: 'critDmg',   name: '暴击伤害', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.06, 0.14],   tierScale: 1.22, cap: 0.60 },
    { key: 'atkSpd',    name: '攻击速度', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.02, 0.05],   tierScale: 1.16, cap: 0.18 },
    { key: 'atkPct',    name: '攻击加成', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.03, 0.07],   tierScale: 1.20, cap: 0.28 },
    { key: 'hpPct',     name: '生命加成', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.09],   tierScale: 1.20, cap: 0.35 },
    { key: 'skillDmg',  name: '技能增伤', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.09],   tierScale: 1.20, cap: 0.35 },
    { key: 'dropRate',  name: '极品爆率', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.03, 0.08],   tierScale: 1.18, cap: 0.30 },
  ];

  // 强化 +1 ~ +15 曲线（无损继承在槽位上，不碎不掉级，失败积攒祝福值必成）
  const ENHANCE_TABLE = [
    null,
    { lv: 1,  rate: 1.00, gold: 200,    ore: 4,   bonusPct: 0.08,  flatAtk: 6,    flatDef: 3,   flatHp: 45   },
    { lv: 2,  rate: 1.00, gold: 420,    ore: 7,   bonusPct: 0.16,  flatAtk: 14,   flatDef: 7,   flatHp: 100  },
    { lv: 3,  rate: 0.95, gold: 780,    ore: 12,  bonusPct: 0.25,  flatAtk: 24,   flatDef: 12,  flatHp: 175  },
    { lv: 4,  rate: 0.88, gold: 1350,   ore: 18,  bonusPct: 0.35,  flatAtk: 38,   flatDef: 19,  flatHp: 280  },
    { lv: 5,  rate: 0.80, gold: 2200,   ore: 26,  bonusPct: 0.46,  flatAtk: 56,   flatDef: 28,  flatHp: 420  },
    { lv: 6,  rate: 0.72, gold: 3500,   ore: 38,  bonusPct: 0.58,  flatAtk: 82,   flatDef: 42,  flatHp: 620  },
    { lv: 7,  rate: 0.64, gold: 5600,   ore: 54,  bonusPct: 0.72,  flatAtk: 118,  flatDef: 60,  flatHp: 900  },
    { lv: 8,  rate: 0.56, gold: 8800,   ore: 75,  bonusPct: 0.88,  flatAtk: 165,  flatDef: 84,  flatHp: 1300 },
    { lv: 9,  rate: 0.48, gold: 13500,  ore: 102, bonusPct: 1.06,  flatAtk: 230,  flatDef: 115, flatHp: 1850 },
    { lv: 10, rate: 0.42, gold: 21000,  ore: 140, bonusPct: 1.28,  flatAtk: 320,  flatDef: 160, flatHp: 2600 },
    { lv: 11, rate: 0.36, gold: 32000,  ore: 190, bonusPct: 1.54,  flatAtk: 440,  flatDef: 220, flatHp: 3650 },
    { lv: 12, rate: 0.30, gold: 48000,  ore: 255, bonusPct: 1.85,  flatAtk: 600,  flatDef: 300, flatHp: 5100 },
    { lv: 13, rate: 0.26, gold: 72000,  ore: 340, bonusPct: 2.22,  flatAtk: 820,  flatDef: 410, flatHp: 7100 },
    { lv: 14, rate: 0.22, gold: 108000, ore: 450, bonusPct: 2.65,  flatAtk: 1120, flatDef: 560, flatHp: 9800 },
    { lv: 15, rate: 0.18, gold: 165000, ore: 600, bonusPct: 3.20,  flatAtk: 1550, flatDef: 780, flatHp: 13800},
  ];

  // 全身强化共鸣里程碑
  const ENHANCE_RESONANCE = [
    { minLv: 5,  name: '星辉初醒 +5',  desc: '全身+5：攻击+10%，切割+120',         atkPct: 0.10, cutDmg: 120 },
    { minLv: 7,  name: '苍雷涌动 +7',  desc: '全身+7：暴击+8%，吸血+3%，武器青光',  critRate: 0.08, lifesteal: 0.03 },
    { minLv: 10, name: '鎏金共鸣 +10', desc: '全身+10：攻速+15%，切割+900，星环护体', atkSpd: 0.15, cutDmg: 900 },
    { minLv: 12, name: '鸣渊破界 +12', desc: '全身+12：技能伤害+30%，暴伤+45%',      skillDmg: 0.30, critDmg: 0.45 },
    { minLv: 15, name: '沙城至尊 +15', desc: '全身+15：全属性+35%，切割+3500，至尊金光', atkPct: 0.35, hpPct: 0.35, defPct: 0.35, cutDmg: 3500 },
  ];

  // 单职业全能战神技能（鸣潮视觉 × 传奇经典内核）
  const SKILLS = [
    {
      id: 'halfmoon',
      key: '1',
      name: '半月星弧',
      subtitle: '广域半月群攻',
      cd: 2.4,
      mp: 12,
      mult: 1.55,
      range: 145,
      color: '#5eead4',
      icon: '☽',
      desc: '挥出 210° 青金星弧半月刀光，对前方扇形内所有敌人造成 155% 攻击伤害并触发双倍吸血。',
    },
    {
      id: 'fire',
      key: '2',
      name: '烈火共鸣',
      subtitle: '鎏金重斩爆发',
      cd: 5.0,
      mp: 22,
      mult: 2.85,
      range: 125,
      color: '#fb923c',
      icon: '🔥',
      desc: '引动鎏金烈火与声痕重劈，造成 285% 爆发伤害并附加 2.5 倍刀刀切割真伤。',
    },
    {
      id: 'blink',
      key: '3',
      name: '十步一杀',
      subtitle: '瞬影突袭麻痹',
      cd: 7.5,
      mp: 26,
      mult: 2.15,
      range: 340,
      color: '#38bdf8',
      icon: '⚡',
      desc: '化作鸣潮残影瞬移至目标身侧，爆发声痕冲击波造成 215% 范围伤害并麻痹 1.8 秒。',
    },
    {
      id: 'kaitian',
      key: '4',
      name: '开天鸣渊斩',
      subtitle: '共鸣解放剑气',
      cd: 11.0,
      mp: 40,
      mult: 3.90,
      range: 360,
      color: '#f59e0b',
      icon: '✦',
      desc: '解放全部声痕共鸣，劈出撕裂地表的金色开天剑波，对直线大范围造成 390% 毁灭伤害与 3 倍切割！',
    },
    {
      id: 'dragon',
      key: '5',
      name: '唤灵·苍雷青龙',
      subtitle: '召唤神兽助战',
      cd: 16.0,
      mp: 35,
      mult: 1.40,
      range: 260,
      color: '#2dd4bf',
      icon: '🐉',
      desc: '召唤/强化鸣潮苍雷青龙灵兽协同战斗（常驻陪伴），释放时触发青龙雷暴并获得 8 秒狂暴攻速与吸血光环。',
    },
  ];

  // 比奇安全区 + 8张经典传奇地图
  const MAPS = [
    {
      id: 'biqi_city',
      index: 0,
      name: '比奇圣城',
      sub: '安全区 · 休整补给',
      safe: true,
      recLv: 1,
      tier: 1,
      width: 1400,
      height: 1000,
      theme: {
        bg: '#10151c',
        grid: 'rgba(217, 184, 114, 0.08)',
        accent: '#d9b872',
        mist: 'rgba(94, 234, 212, 0.05)',
        tile: 'city',
      },
      mobs: [],
      boss: null,
    },
    {
      id: 'biqi_wild',
      index: 1,
      name: '比奇野外',
      sub: '初入玛法 · 推荐 Lv.1+',
      safe: false,
      recLv: 1,
      tier: 1,
      width: 1900,
      height: 1400,
      maxMobs: 22,
      bossRespawn: 45,
      theme: {
        bg: '#111a18',
        grid: 'rgba(94, 234, 212, 0.06)',
        accent: '#4ade80',
        mist: 'rgba(52, 211, 153, 0.06)',
        tile: 'forest',
      },
      mobs: [
        { name: '钉耙猫',   hp: 150,  atk: 12,  def: 3,  exp: 24,  gold: 18, speed: 68, radius: 17, color: '#a3e635', shape: 'beast' },
        { name: '半兽人',   hp: 240,  atk: 18,  def: 6,  exp: 36,  gold: 26, speed: 64, radius: 20, color: '#65a30d', shape: 'orc' },
        { name: '森林雪人', hp: 340,  atk: 23,  def: 9,  exp: 52,  gold: 38, speed: 58, radius: 23, color: '#94a3b8', shape: 'golem' },
      ],
      boss: {
        name: '半兽统领',
        title: '荒野领主',
        hp: 2600, atk: 52, def: 18, exp: 420, gold: 450, ore: 14,
        speed: 78, radius: 34, color: '#f59e0b', shape: 'boss_orc',
        skillName: '裂地战斧', skillCd: 6.5, skillRadius: 125, skillMult: 1.9,
      },
    },
    {
      id: 'skeleton_cave',
      index: 2,
      name: '骷髅洞穴',
      sub: '阴森古墓 · 推荐 Lv.10+',
      safe: false,
      recLv: 10,
      tier: 2,
      width: 2000,
      height: 1450,
      maxMobs: 24,
      bossRespawn: 55,
      theme: {
        bg: '#13131b',
        grid: 'rgba(148, 163, 184, 0.07)',
        accent: '#94a3b8',
        mist: 'rgba(148, 163, 184, 0.07)',
        tile: 'cave',
      },
      mobs: [
        { name: '骷髅战士', hp: 640,  atk: 42,  def: 16, exp: 95,  gold: 68, speed: 74, radius: 19, color: '#cbd5e1', shape: 'skeleton' },
        { name: '骷髅战将', hp: 920,  atk: 56,  def: 24, exp: 135, gold: 96, speed: 78, radius: 21, color: '#93c5fd', shape: 'skeleton' },
        { name: '洞蛆斥候', hp: 780,  atk: 48,  def: 20, exp: 112, gold: 80, speed: 82, radius: 18, color: '#6ee7b7', shape: 'bug' },
      ],
      boss: {
        name: '骷髅精灵王',
        title: '白骨君主',
        hp: 9500, atk: 135, def: 46, exp: 1450, gold: 1350, ore: 28,
        speed: 88, radius: 36, color: '#f43f5e', shape: 'boss_skeleton',
        skillName: '白骨旋风', skillCd: 6.0, skillRadius: 140, skillMult: 2.0,
      },
    },
    {
      id: 'zombie_mine',
      index: 3,
      name: '矿区僵尸洞',
      sub: '废弃玄矿 · 推荐 Lv.20+',
      safe: false,
      recLv: 20,
      tier: 3,
      width: 2000,
      height: 1500,
      maxMobs: 25,
      bossRespawn: 65,
      theme: {
        bg: '#10151f',
        grid: 'rgba(56, 189, 248, 0.07)',
        accent: '#38bdf8',
        mist: 'rgba(56, 189, 248, 0.07)',
        tile: 'mine',
      },
      mobs: [
        { name: '腐朽僵尸', hp: 1650, atk: 96,  def: 40, exp: 230, gold: 165, speed: 62, radius: 20, color: '#64748b', shape: 'orc' },
        { name: '雷电僵尸', hp: 2150, atk: 122, def: 48, exp: 310, gold: 220, speed: 68, radius: 21, color: '#38bdf8', shape: 'mage' },
        { name: '矿洞魔蛛', hp: 1900, atk: 110, def: 44, exp: 270, gold: 195, speed: 82, radius: 20, color: '#818cf8', shape: 'bug' },
      ],
      boss: {
        name: '尸王',
        title: '矿渊暴君',
        hp: 26000, atk: 295, def: 105, exp: 3600, gold: 3200, ore: 48,
        speed: 82, radius: 38, color: '#38bdf8', shape: 'boss_golem',
        skillName: '矿震锁链', skillCd: 5.8, skillRadius: 150, skillMult: 2.1,
      },
    },
    {
      id: 'centipede_cave',
      index: 4,
      name: '蜈蚣洞·死亡棺材',
      sub: '幽暗虫巢 · 推荐 Lv.32+',
      safe: false,
      recLv: 32,
      tier: 4,
      width: 2100,
      height: 1550,
      maxMobs: 26,
      bossRespawn: 75,
      theme: {
        bg: '#14111c',
        grid: 'rgba(168, 85, 247, 0.07)',
        accent: '#a855f7',
        mist: 'rgba(168, 85, 247, 0.07)',
        tile: 'swamp',
      },
      mobs: [
        { name: '黑色恶蛆', hp: 4100, atk: 215, def: 86,  exp: 540, gold: 380, speed: 92, radius: 19, color: '#a855f7', shape: 'bug' },
        { name: '巨型蜈蚣', hp: 5200, atk: 255, def: 104, exp: 680, gold: 470, speed: 74, radius: 23, color: '#c084fc', shape: 'bug' },
        { name: '邪恶钳虫', hp: 6600, atk: 305, def: 128, exp: 860, gold: 610, speed: 78, radius: 25, color: '#e879f9', shape: 'golem' },
      ],
      boss: {
        name: '触龙神',
        title: '毒渊古龙',
        hp: 72000, atk: 620, def: 225, exp: 9200, gold: 7600, ore: 82,
        speed: 78, radius: 42, color: '#c084fc', shape: 'boss_dragon',
        skillName: '冥毒喷吐', skillCd: 5.5, skillRadius: 165, skillMult: 2.2,
      },
    },
    {
      id: 'zuma_temple',
      index: 5,
      name: '祖玛寺庙',
      sub: '黄金古殿 · 推荐 Lv.44+',
      safe: false,
      recLv: 44,
      tier: 5,
      width: 2100,
      height: 1550,
      maxMobs: 26,
      bossRespawn: 85,
      theme: {
        bg: '#191410',
        grid: 'rgba(217, 184, 114, 0.09)',
        accent: '#eab308',
        mist: 'rgba(234, 179, 8, 0.06)',
        tile: 'temple',
      },
      mobs: [
        { name: '祖玛雕像', hp: 10500, atk: 470, def: 190, exp: 1350, gold: 920,  speed: 72, radius: 22, color: '#d9b872', shape: 'golem' },
        { name: '祖玛弓箭手', hp: 9200, atk: 540, def: 165, exp: 1420, gold: 980,  speed: 80, radius: 20, color: '#facc15', shape: 'mage' },
        { name: '祖玛卫士', hp: 13800, atk: 610, def: 245, exp: 1800, gold: 1250, speed: 84, radius: 24, color: '#f59e0b', shape: 'orc' },
      ],
      boss: {
        name: '祖玛教主',
        title: '古殿神君',
        hp: 185000, atk: 1280, def: 460, exp: 23000, gold: 18500, ore: 135,
        speed: 92, radius: 44, color: '#f59e0b', shape: 'boss_king',
        skillName: '祖玛天火', skillCd: 5.2, skillRadius: 175, skillMult: 2.3,
      },
    },
    {
      id: 'chiyue_lair',
      index: 6,
      name: '赤月魔穴',
      sub: '猩红魔域 · 推荐 Lv.58+',
      safe: false,
      recLv: 58,
      tier: 6,
      width: 2200,
      height: 1600,
      maxMobs: 26,
      bossRespawn: 95,
      theme: {
        bg: '#1c0f14',
        grid: 'rgba(244, 63, 94, 0.09)',
        accent: '#f43f5e',
        mist: 'rgba(244, 63, 94, 0.08)',
        tile: 'crimson',
      },
      mobs: [
        { name: '月魔蜘蛛', hp: 25000, atk: 1050, def: 410, exp: 3200, gold: 2150, speed: 94, radius: 21, color: '#fb7185', shape: 'bug' },
        { name: '血巨人',   hp: 34000, atk: 1260, def: 520, exp: 4200, gold: 2800, speed: 74, radius: 26, color: '#e11d48', shape: 'golem' },
        { name: '双头金刚', hp: 41000, atk: 1450, def: 610, exp: 5100, gold: 3450, speed: 80, radius: 27, color: '#f43f5e', shape: 'orc' },
      ],
      boss: {
        name: '赤月恶魔',
        title: '血月灾厄',
        hp: 480000, atk: 2750, def: 960, exp: 58000, gold: 44000, ore: 220,
        speed: 74, radius: 48, color: '#f43f5e', shape: 'boss_demon',
        skillName: '赤月地刺', skillCd: 4.8, skillRadius: 195, skillMult: 2.4,
      },
    },
    {
      id: 'molong_hall',
      index: 7,
      name: '魔龙殿',
      sub: '苍雷龙域 · 推荐 Lv.74+',
      safe: false,
      recLv: 74,
      tier: 7,
      width: 2200,
      height: 1600,
      maxMobs: 26,
      bossRespawn: 105,
      theme: {
        bg: '#0d1620',
        grid: 'rgba(45, 212, 191, 0.09)',
        accent: '#2dd4bf',
        mist: 'rgba(45, 212, 191, 0.08)',
        tile: 'thunder',
      },
      mobs: [
        { name: '魔龙力士', hp: 64000, atk: 2450, def: 920,  exp: 7600,  gold: 5100, speed: 82, radius: 25, color: '#2dd4bf', shape: 'golem' },
        { name: '魔龙战将', hp: 78000, atk: 2850, def: 1120, exp: 9200,  gold: 6200, speed: 88, radius: 26, color: '#38bdf8', shape: 'orc' },
        { name: '魔龙巨蛾', hp: 70000, atk: 3150, def: 980,  exp: 8600,  gold: 5800, speed: 92, radius: 24, color: '#5eead4', shape: 'mage' },
      ],
      boss: {
        name: '魔龙教主',
        title: '雷渊龙王',
        hp: 1250000, atk: 5800, def: 2050, exp: 145000, gold: 105000, ore: 360,
        speed: 96, radius: 50, color: '#2dd4bf', shape: 'boss_dragon',
        skillName: '苍雷龙息', skillCd: 4.6, skillRadius: 210, skillMult: 2.5,
      },
    },
    {
      id: 'sabak_secret',
      index: 8,
      name: '沙巴克秘境',
      sub: '终极神域 · 推荐 Lv.90+',
      safe: false,
      recLv: 90,
      tier: 8,
      width: 2300,
      height: 1650,
      maxMobs: 28,
      bossRespawn: 120,
      theme: {
        bg: '#171217',
        grid: 'rgba(245, 158, 11, 0.10)',
        accent: '#f59e0b',
        mist: 'rgba(244, 63, 94, 0.08)',
        tile: 'sabak',
      },
      mobs: [
        { name: '赤金禁卫',   hp: 155000, atk: 5400, def: 2100, exp: 18500, gold: 12500, speed: 90, radius: 25, color: '#fbbf24', shape: 'orc' },
        { name: '暗之星辉魔', hp: 185000, atk: 6200, def: 2400, exp: 22500, gold: 15000, speed: 92, radius: 26, color: '#f43f5e', shape: 'mage' },
        { name: '沙城石魔皇', hp: 225000, atk: 6900, def: 2800, exp: 26500, gold: 17800, speed: 80, radius: 28, color: '#f97316', shape: 'golem' },
      ],
      boss: {
        name: '沙巴克暗之龙皇',
        title: '鸣渊至尊',
        hp: 3400000, atk: 12500, def: 4400, exp: 380000, gold: 280000, ore: 620,
        speed: 98, radius: 56, color: '#fbbf24', shape: 'boss_emperor',
        skillName: '皇权灭世斩', skillCd: 4.4, skillRadius: 230, skillMult: 2.65,
      },
    },
  ];

  const MAP_BY_ID = {};
  MAPS.forEach(m => { MAP_BY_ID[m.id] = m; });

  // 经验需求公式（耐玩中变）
  function expForLevel(lv) {
    return Math.floor(140 * Math.pow(lv, 1.85) + 80 * lv);
  }

  global.GAME_DATA = {
    RARITIES,
    SLOTS,
    SLOT_MAP,
    SETS,
    TIER_ITEMS,
    AFFIX_POOL,
    ENHANCE_TABLE,
    ENHANCE_RESONANCE,
    SKILLS,
    MAPS,
    MAP_BY_ID,
    expForLevel,
  };
})(window);
