// ============================================================
// 鸣潮·传奇：苍雷霸业 v3.0 — 暗黑4深度重构核心配置
// （12主动技能树+二选一机制改造 / 纯机制暗金威能 / 暗黑4精英词缀 / 严格等级数值曲线）
// ============================================================
(function (global) {
  'use strict';

  const RARITIES = [
    { id: 0, key: 'white',  name: '普通', color: '#cfd8dc', bg: 'rgba(207,216,220,0.10)', beam: false, mult: 1.00, affixMin: 0, affixMax: 0, sellGold: 30,   sellOre: 1 },
    { id: 1, key: 'green',  name: '精良', color: '#4ade80', bg: 'rgba(74,222,128,0.12)',  beam: false, mult: 1.18, affixMin: 1, affixMax: 1, sellGold: 85,   sellOre: 2 },
    { id: 2, key: 'blue',   name: '稀有', color: '#38bdf8', bg: 'rgba(56,189,248,0.14)',  beam: true,  mult: 1.40, affixMin: 1, affixMax: 2, sellGold: 220,  sellOre: 4 },
    { id: 3, key: 'purple', name: '史诗', color: '#c084fc', bg: 'rgba(192,132,252,0.16)', beam: true,  mult: 1.68, affixMin: 2, affixMax: 3, sellGold: 560,  sellOre: 8 },
    { id: 4, key: 'orange', name: '传说', color: '#fb923c', bg: 'rgba(251,146,60,0.18)',  beam: true,  mult: 2.02, affixMin: 3, affixMax: 4, sellGold: 1450, sellOre: 16 },
    { id: 5, key: 'red',    name: '神品', color: '#f43f5e', bg: 'rgba(244,63,94,0.22)',   beam: true,  mult: 2.48, affixMin: 4, affixMax: 5, sellGold: 3600, sellOre: 38 },
    { id: 6, key: 'unique', name: '暗金', color: '#e6b35a', bg: 'linear-gradient(135deg, rgba(168,118,45,0.38), rgba(24,18,10,0.94))', beam: true, mult: 2.95, affixMin: 4, affixMax: 5, sellGold: 8800, sellOre: 95 },
  ];

  const SLOTS = [
    { key: 'weapon',  name: '武器', icon: '⚔', mainStat: 'atk' },
    { key: 'helmet',  name: '头盔', icon: '⛑', mainStat: 'hp'  },
    { key: 'armor',   name: '战甲', icon: '🛡', mainStat: 'def' },
    { key: 'neck',    name: '项链', icon: '◈', mainStat: 'atk' },
    { key: 'wristL',  name: '左镯', icon: '◎', mainStat: 'def' },
    { key: 'wristR',  name: '右镯', icon: '◎', mainStat: 'atk' },
    { key: 'ringL',   name: '左戒', icon: '◇', mainStat: 'atk' },
    { key: 'ringR',   name: '右戒', icon: '◇', mainStat: 'hp'  },
  ];
  const SLOT_MAP = {};
  SLOTS.forEach(s => { SLOT_MAP[s.key] = s; });

  // 经典传奇套装羁绊（收紧平衡，突出构筑成长感）
  const SETS = {
    woma: {
      id: 'woma', name: '沃玛套装', tier: 2, color: '#38bdf8',
      bonuses: {
        2: { desc: '攻击 +8%，生命 +10%', atkPct: 0.08, hpPct: 0.10 },
        4: { desc: '暴击率 +6%，攻击吸血 +2%', critRate: 0.06, lifesteal: 0.02 },
        6: { desc: '声痕产能量 +20%，攻速 +10%', energyGain: 0.20, atkSpd: 0.10 },
      },
    },
    zuma: {
      id: 'zuma', name: '祖玛套装', tier: 4, color: '#c084fc',
      bonuses: {
        2: { desc: '攻击 +12%，防御 +14%', atkPct: 0.12, defPct: 0.14 },
        4: { desc: '暴击伤害 +25%，攻击吸血 +3%', critDmg: 0.25, lifesteal: 0.03 },
        6: { desc: '技能伤害 +18%，冷却缩减 +8%', skillDmg: 0.18, cdr: 0.08 },
      },
    },
    chiyue: {
      id: 'chiyue', name: '赤月圣战套', tier: 5, color: '#fb923c',
      bonuses: {
        2: { desc: '攻击 +16%，生命 +18%', atkPct: 0.16, hpPct: 0.18 },
        4: { desc: '暴击率 +10%，攻击吸血 +4.5%', critRate: 0.10, lifesteal: 0.045 },
        6: { desc: '流血与易伤增效 +25%，攻速 +15%', statusDmg: 0.25, atkSpd: 0.15 },
      },
    },
    leiting: {
      id: 'leiting', name: '雷霆苍龙套', tier: 6, color: '#5eead4',
      bonuses: {
        2: { desc: '攻击 +22%，青龙伤害 +35%', atkPct: 0.22, dragonPct: 0.35 },
        4: { desc: '暴击伤害 +40%，冷却缩减 +10%', critDmg: 0.40, cdr: 0.10 },
        6: { desc: '技能伤害 +26%，声痕产能量 +30%', skillDmg: 0.26, energyGain: 0.30 },
      },
    },
    zhanshen: {
      id: 'zhanshen', name: '战神星辉套', tier: 7, color: '#f59e0b',
      bonuses: {
        2: { desc: '攻击 +28%，防御 +24%', atkPct: 0.28, defPct: 0.24 },
        4: { desc: '暴击率 +14%，暴击伤害 +55%', critRate: 0.14, critDmg: 0.55 },
        6: { desc: '攻击吸血 +7%，对精英/Boss增伤 +22%', lifesteal: 0.07, bossDmgPct: 0.22 },
      },
    },
    tulong: {
      id: 'tulong', name: '屠龙霸主套', tier: 8, color: '#f43f5e',
      bonuses: {
        2: { desc: '全属性 +32%，冷却缩减 +12%', atkPct: 0.32, hpPct: 0.32, defPct: 0.32, cdr: 0.12 },
        4: { desc: '攻速 +22%，攻击吸血 +8%', atkSpd: 0.22, lifesteal: 0.08 },
        6: { desc: '技能伤害 +40%，青龙伤害 +60%，易伤/流血增效 +35%', skillDmg: 0.40, dragonPct: 0.60, statusDmg: 0.35 },
      },
    },
  };

  // 按地图等级段精准匹配的 8 阶装备基底（严格控制曲线，告别提前 20 级碾压）
  const TIER_ITEMS = [
    null,
    {
      tier: 1, reqLv: 1, setId: null, atk: 12, def: 6, hp: 90,
      names: {
        weapon: ['青铜短刃', '乌木剑', '八荒刀'], helmet: ['青铜头盔', '星纹铁盔'],
        armor: ['轻型玄甲', '中型战衣'], neck: ['传统项链', '虎齿微光链'],
        wristL: ['铁手镯', '青铜护腕'], wristR: ['钢手镯', '坚固手套'],
        ringL: ['古铜戒指', '六角戒指'], ringR: ['玻璃星戒', '牛角戒指'],
      },
    },
    {
      tier: 2, reqLv: 10, setId: 'woma', atk: 28, def: 14, hp: 210,
      names: {
        weapon: ['斩马刀', '炼狱战斧', '修罗长刃'], helmet: ['沃玛道盔', '记忆头盔'],
        armor: ['重盔战甲', '沃玛玄袍'], neck: ['幽灵项链', '沃玛记忆链'],
        wristL: ['死神手套', '沃玛左腕'], wristR: ['幽灵手套', '沃玛右腕'],
        ringL: ['龙之戒指', '沃玛战戒'], ringR: ['红宝石星戒', '铂金灵戒'],
      },
    },
    {
      tier: 3, reqLv: 20, setId: 'woma', atk: 58, def: 28, hp: 440,
      names: {
        weapon: ['井中月', '命运之刃', '凌霜长刀'], helmet: ['黑铁头盔', '苍穹铁盔'],
        armor: ['战神盔甲', '幽灵战衣'], neck: ['绿色项链', '疾风声痕链'],
        wristL: ['阎罗手套', '骑士手镯'], wristR: ['骑士右镯', '苍雷护手'],
        ringL: ['力量戒指', '泰坦灵戒'], ringR: ['紫碧螺戒', '复活星环'],
      },
    },
    {
      tier: 4, reqLv: 32, setId: 'zuma', atk: 112, def: 54, hp: 880,
      names: {
        weapon: ['裁决之杖', '骨玉权杖', '龙纹剑'], helmet: ['祖玛圣盔', '黑铁王冠'],
        armor: ['天魔神甲', '圣战宝甲'], neck: ['祖玛绿链', '圣痕吊坠'],
        wristL: ['祖玛骑士镯', '星辉左腕'], wristR: ['祖玛阎罗镯', '星辉右腕'],
        ringL: ['祖玛力量戒', '麻痹星戒'], ringR: ['祖玛护身戒', '祈祷灵戒'],
      },
    },
    {
      tier: 5, reqLv: 44, setId: 'chiyue', atk: 215, def: 105, hp: 1750,
      names: {
        weapon: ['怒斩', '逍遥扇', '血饮星刃'], helmet: ['圣战头盔', '赤月玄冠'],
        armor: ['天尊星甲', '法神赤袍'], neck: ['圣战项链', '赤月血晶链'],
        wristL: ['圣战左镯', '赤月护腕'], wristR: ['圣战右镯', '血魔护手'],
        ringL: ['圣战戒指', '赤月狂戒'], ringR: ['天尊灵戒', '嗜血魔戒'],
      },
    },
    {
      tier: 6, reqLv: 56, setId: 'leiting', atk: 410, def: 195, hp: 3450,
      names: {
        weapon: ['屠龙刀', '霸者之刃', '苍雷斩龙刃'], helmet: ['雷霆战盔', '苍龙角冠'],
        armor: ['雷霆战甲', '魔龙鳞袍'], neck: ['雷霆项链', '苍雷共鸣链'],
        wristL: ['雷霆左腕', '奔雷护镯'], wristR: ['雷霆右腕', '朔雷护手'],
        ringL: ['雷霆战戒', '苍龙震戒'], ringR: ['麻痹苍戒', '雷狱灵戒'],
      },
    },
    {
      tier: 7, reqLv: 70, setId: 'zhanshen', atk: 780, def: 365, hp: 6800,
      names: {
        weapon: ['开天', '镇天星刃', '玄天长刀'], helmet: ['战神王盔', '星辉玄冠'],
        armor: ['凤天魔甲', '凰天战袍'], neck: ['战神项链', '星渊鎏金链'],
        wristL: ['战神左腕', '鎏金星腕'], wristR: ['战神右腕', '裂空护手'],
        ringL: ['战神戒指', '星穹暴戒'], ringR: ['护身神戒', '不朽灵戒'],
      },
    },
    {
      tier: 8, reqLv: 85, setId: 'tulong', atk: 1480, def: 690, hp: 13500,
      names: {
        weapon: ['倚天·共鸣屠龙', '鸣渊开天斩', '沙城霸主神刃'], helmet: ['霸主皇冠', '鸣潮星渊盔'],
        armor: ['霸主龙鳞神甲', '玄穹鎏金圣衣'], neck: ['霸主声痕链', '龙魂共鸣坠'],
        wristL: ['霸主龙纹左镯', '斩星护腕'], wristR: ['霸主龙纹右镯', '破渊护手'],
        ringL: ['沙城至尊麻痹戒', '屠龙神戒'], ringR: ['沙城不灭复活戒', '龙皇星戒'],
      },
    },
  ];

  // 随机词条池（收紧刀刀切割，加入冷却缩减/易伤流血增效等暗黑4构筑词条）
  const AFFIX_POOL = [
    { key: 'cutDmg',     name: '刀刀切割', fmt: v => '+' + Math.round(v),             base: [6, 15],        tierScale: 1.72 },
    { key: 'lifesteal',  name: '攻击吸血', fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.005, 0.012], tierScale: 1.18, cap: 0.055 },
    { key: 'critRate',   name: '暴击几率', fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.012, 0.028], tierScale: 1.15, cap: 0.11 },
    { key: 'critDmg',    name: '暴击伤害', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.05, 0.12],   tierScale: 1.18, cap: 0.45 },
    { key: 'atkSpd',     name: '攻击速度', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.02, 0.045],  tierScale: 1.14, cap: 0.14 },
    { key: 'cdr',        name: '冷却缩减', fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.015, 0.035], tierScale: 1.14, cap: 0.10 },
    { key: 'statusDmg',  name: '状态增伤', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.10],   tierScale: 1.18, cap: 0.35 },
    { key: 'energyGain', name: '能量获取', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.09],   tierScale: 1.15, cap: 0.25 },
    { key: 'atkPct',     name: '攻击加成', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.025, 0.055], tierScale: 1.16, cap: 0.20 },
    { key: 'hpPct',      name: '生命加成', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.03, 0.07],   tierScale: 1.16, cap: 0.25 },
  ];

  // 部位强化曲线（收紧早期膨胀，强调循序渐进）
  const ENHANCE_TABLE = [
    null,
    { lv: 1,  rate: 1.00, gold: 260,    ore: 5,   bonusPct: 0.05, flatAtk: 3,   flatDef: 2,   flatHp: 24   },
    { lv: 2,  rate: 1.00, gold: 520,    ore: 9,   bonusPct: 0.10, flatAtk: 7,   flatDef: 4,   flatHp: 54   },
    { lv: 3,  rate: 0.94, gold: 950,    ore: 14,  bonusPct: 0.16, flatAtk: 12,  flatDef: 7,   flatHp: 95   },
    { lv: 4,  rate: 0.86, gold: 1650,   ore: 22,  bonusPct: 0.22, flatAtk: 19,  flatDef: 11,  flatHp: 150  },
    { lv: 5,  rate: 0.78, gold: 2800,   ore: 32,  bonusPct: 0.30, flatAtk: 29,  flatDef: 16,  flatHp: 230  },
    { lv: 6,  rate: 0.70, gold: 4500,   ore: 46,  bonusPct: 0.38, flatAtk: 42,  flatDef: 24,  flatHp: 340  },
    { lv: 7,  rate: 0.62, gold: 7200,   ore: 65,  bonusPct: 0.48, flatAtk: 60,  flatDef: 34,  flatHp: 490  },
    { lv: 8,  rate: 0.54, gold: 11200,  ore: 90,  bonusPct: 0.59, flatAtk: 84,  flatDef: 48,  flatHp: 700  },
    { lv: 9,  rate: 0.46, gold: 17500,  ore: 125, bonusPct: 0.72, flatAtk: 118, flatDef: 66,  flatHp: 990  },
    { lv: 10, rate: 0.40, gold: 27000,  ore: 170, bonusPct: 0.87, flatAtk: 165, flatDef: 92,  flatHp: 1400 },
    { lv: 11, rate: 0.34, gold: 41000,  ore: 230, bonusPct: 1.04, flatAtk: 230, flatDef: 128, flatHp: 1980 },
    { lv: 12, rate: 0.28, gold: 62000,  ore: 310, bonusPct: 1.25, flatAtk: 320, flatDef: 178, flatHp: 2800 },
    { lv: 13, rate: 0.24, gold: 94000,  ore: 420, bonusPct: 1.50, flatAtk: 445, flatDef: 248, flatHp: 3950 },
    { lv: 14, rate: 0.20, gold: 142000, ore: 560, bonusPct: 1.80, flatAtk: 620, flatDef: 345, flatHp: 5600 },
    { lv: 15, rate: 0.16, gold: 215000, ore: 750, bonusPct: 2.15, flatAtk: 860, flatDef: 480, flatHp: 7900 },
  ];

  const ENHANCE_RESONANCE = [
    { minLv: 5,  name: '星辉初醒 +5',  desc: '全身+5：攻击+6%，能量获取+10%',        atkPct: 0.06, energyGain: 0.10 },
    { minLv: 7,  name: '苍雷涌动 +7',  desc: '全身+7：暴击+5%，吸血+2%，武器青光',    critRate: 0.05, lifesteal: 0.02 },
    { minLv: 10, name: '鎏金共鸣 +10', desc: '全身+10：攻速+10%，冷却缩减+8%，星环',  atkSpd: 0.10, cdr: 0.08 },
    { minLv: 12, name: '鸣渊破界 +12', desc: '全身+12：技能增伤+18%，暴伤+30%',       skillDmg: 0.18, critDmg: 0.30 },
    { minLv: 15, name: '沙城至尊 +15', desc: '全身+15：全属性+22%，状态增伤+30%',     atkPct: 0.22, hpPct: 0.22, defPct: 0.22, statusDmg: 0.30 },
  ];

  // ============================================================
  // 暗黑4 技能集群与 12 个自由组合主动技能（带二选一机制改造分支！）
  // ============================================================
  const SKILL_CLUSTERS = [
    { id: 'basic',    tier: 1, name: '第一层 · 基础技（无CD，产声痕能量）',   reqSpent: 0,  reqLv: 1,  color: '#94a3b8' },
    { id: 'core',     tier: 2, name: '第二层 · 核心技（耗能量无CD连发）',     reqSpent: 2,  reqLv: 3,  color: '#38bdf8' },
    { id: 'defense',  tier: 3, name: '第三层 · 防御与战吼（聚怪/机动/护盾）', reqSpent: 5,  reqLv: 8,  color: '#4ade80' },
    { id: 'mastery',  tier: 4, name: '第四层 · 掌控与召唤（青龙/剑阵）',      reqSpent: 9,  reqLv: 14, color: '#5eead4' },
    { id: 'ultimate', tier: 5, name: '第五层 · 终极解放（核弹级大招）',       reqSpent: 14, reqLv: 22, color: '#fbbf24' },
    { id: 'keystone', tier: 6, name: '第六层 · 终极关键被动（三选一机制核心）', reqSpent: 19, reqLv: 30, color: '#f43f5e', exclusive: true },
  ];

  const ACTIVE_SKILLS = [
    // --- 第 1 层：基础技（产声痕能量） ---
    {
      id: 'basic_slash', cluster: 'basic', tier: 1, maxRank: 5,
      name: '裂空斩', icon: '⚔', color: '#e2e8f0',
      category: '基础', energyDelta: +18, cd: 0, range: 90, mult: 0.92,
      desc: '无冷却重刃顺劈，每击产出 18 点声痕能量，是连发核心技的引擎。',
      branches: {
        A: { name: '断筋裂伤', desc: '命中必定施加 4 秒【流血】，持续造成 65% 攻击流血伤害（可联动烈火引爆）。' },
        B: { name: '破绽洞察', desc: '每第 3 次挥斩必定对命中目标施加 4 秒【易伤】（受到全部伤害 +30%）。' },
      },
    },
    {
      id: 'basic_spark', cluster: 'basic', tier: 1, maxRank: 5,
      name: '苍雷刺', icon: '⚡', color: '#38bdf8',
      category: '基础', energyDelta: +15, cd: 0, range: 185, mult: 0.78,
      desc: '中距离苍雷光枪穿刺目标，产出 15 点声痕能量，适合游走感电流派。',
      branches: {
        A: { name: '感电扩散', desc: '命中后向周围 3 名敌人弹射电弧并全部施加 5 秒【感电】（暴击触发额外雷爆）。' },
        B: { name: '蓄电迅捷', desc: '每次命中叠加 1 层迅雷（攻速 +8%，最高 5 层）并额外回复 4 点声痕能量。' },
      },
    },
    {
      id: 'basic_siphon', cluster: 'basic', tier: 1, maxRank: 5,
      name: '嗜血劈', icon: '🩸', color: '#f43f5e',
      category: '基础', energyDelta: +16, cd: 0, range: 95, mult: 0.85,
      desc: '血刃横扫近身敌人并产出 16 点声痕能量，偏向站撸续航流派。',
      branches: {
        A: { name: '鲜血虹吸', desc: '每劈中 1 名敌人立即回复 2.2% 最大生命（劈进气氛组怪堆瞬间回满！）。' },
        B: { name: '狂怒沸腾', desc: '自身生命低于 70% 时产能量翻倍（+32），并获得 2 秒 20% 减伤。' },
      },
    },

    // --- 第 2 层：核心技（消耗声痕能量，无 CD 连发！） ---
    {
      id: 'core_whirl', cluster: 'core', tier: 2, maxRank: 5,
      name: '半月旋风斩', icon: '☽', color: '#5eead4',
      category: '核心', energyDelta: -26, cd: 0.35, range: 145, mult: 1.48,
      desc: '消耗 26 能量挥出 360° 苍青半月旋风，无冷却连发清扫成群气氛组！',
      branches: {
        A: { name: '黑洞引力', desc: '旋风斩自动将周围 215 范围内所有小怪向身前聚拢，越转怪越密！' },
        B: { name: '飞刃四射', desc: '每次施放向 4 个方向射出穿透青金半月飞刃，远程收割屏幕边缘敌人。' },
      },
    },
    {
      id: 'core_fire', cluster: 'core', tier: 2, maxRank: 5,
      name: '烈火重劈', icon: '🔥', color: '#fb923c',
      category: '核心', energyDelta: -32, cd: 0.45, range: 118, mult: 2.35,
      desc: '消耗 32 能量倾泻鎏金烈火重斩，超高单体与小范围爆发核心技！',
      branches: {
        A: { name: '血炎引爆', desc: '命中带有【流血】的敌人时，立即引爆其剩余全部流血伤害×1.8并造成范围血爆！' },
        B: { name: '熔岩裂地', desc: '重劈在地面撕开持续 3.5 秒的赤金熔岩火海，持续灼烧范围内敌人。' },
      },
    },
    {
      id: 'core_rain', cluster: 'core', tier: 2, maxRank: 5,
      name: '雷霆剑雨', icon: '☄', color: '#60a5fa',
      category: '核心', energyDelta: -28, cd: 0.40, range: 260, mult: 1.62,
      desc: '消耗 28 能量在目标区域降下 5 道苍雷光剑轰炸，中远程群刷神技！',
      branches: {
        A: { name: '易伤轰鸣', desc: '剑雨强制施加 4 秒【易伤】，且对已【感电】目标必定触发暴击！' },
        B: { name: '过载永动', desc: '剑雨每击杀 1 只气氛组小怪立即返还 8 点声痕能量，群怪永动轰炸！' },
      },
    },

    // --- 第 3 层：防御与战吼 ---
    {
      id: 'def_blink', cluster: 'defense', tier: 3, maxRank: 5,
      name: '十步一杀', icon: '💨', color: '#38bdf8',
      category: '机动', energyDelta: +12, cd: 7.5, range: 320, mult: 1.75,
      desc: '化作鸣潮残影瞬移至目标身侧造成范围打击与麻痹，并回复 12 能量。',
      branches: {
        A: { name: '暗杀重置', desc: '十步一杀击杀任意敌人立即缩减 75% 冷却并额外回复 25 声痕能量！' },
        B: { name: '寒霜禁锢', desc: '落点爆发冰霜脉冲冻结周围敌人 2.2 秒，并强制附加 4 秒【易伤】。' },
      },
    },
    {
      id: 'def_shout', cluster: 'defense', tier: 3, maxRank: 5,
      name: '霸王聚怪吼', icon: '🛡', color: '#4ade80',
      category: '防御', energyDelta: +22, cd: 9.0, range: 280, mult: 0.70,
      desc: '震天战吼将 280 范围内所有怪物强行拉至身前，并回复 22 声痕能量！',
      branches: {
        A: { name: '破甲战意', desc: '被聚拢的敌人全部陷入 5 秒【易伤】，且 5 秒内你自身攻击力 +25%。' },
        B: { name: '铁壁圣盾', desc: '立即获得 38% 最大生命的鎏金护盾，并解除冰冻/禁锢且 4 秒霸体免控！' },
      },
    },

    // --- 第 4 层：掌控与召唤 ---
    {
      id: 'mast_dragon', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '唤灵·苍雷青龙', icon: '🐉', color: '#2dd4bf',
      category: '召唤', energyDelta: +15, cd: 14.0, range: 240, mult: 1.45,
      desc: '装配即常驻召唤苍雷青龙助战；主动释放触发青龙雷暴与 7 秒攻速狂暴！',
      branches: {
        A: { name: '雷狱龙息', desc: '青龙每次攻击改为 4 目标连锁闪电，并给命中敌人施加【感电】状态。' },
        B: { name: '护主龙魂', desc: '青龙常驻替你分摊 28% 所受伤害，主动释放时立即回复 25% 最大生命！' },
      },
    },
    {
      id: 'mast_field', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '万刃剑阵', icon: '✦', color: '#c084fc',
      category: '掌控', energyDelta: +10, cd: 12.0, range: 175, mult: 0.75,
      desc: '在脚下展开持续 6 秒的鸣潮星辉剑阵，每 0.45 秒自动切割范围内所有敌人。',
      branches: {
        A: { name: '千刃流血', desc: '剑阵每次切割均叠加【流血】且范围扩大 30%，清怪堆与叠血神技！' },
        B: { name: '共鸣增幅', desc: '身处剑阵内时，核心技能能量消耗降低 40%，攻击速度额外 +30%！' },
      },
    },

    // --- 第 5 层：终极技 ---
    {
      id: 'ult_kaitian', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '开天鸣渊斩', icon: '⚔', color: '#fbbf24',
      category: '终极', energyDelta: 0, cd: 18.0, range: 380, mult: 4.20,
      desc: '解放全部声痕共鸣劈出撕裂地表的金色开天巨剑气，毁灭直线一切敌人！',
      branches: {
        A: { name: '处决星裂', desc: '直接击碎精英怪护盾，且对生命低于 40% 的敌人伤害翻倍！' },
        B: { name: '余震三连', desc: '巨剑气劈出后在沿途留下星渊裂隙，0.5 秒后再次引爆 2 次高额余震！' },
      },
    },
    {
      id: 'ult_overdrive', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '苍龙共鸣解放', icon: '☀', color: '#f59e0b',
      category: '终极', energyDelta: +100, cd: 24.0, range: 260, mult: 1.80,
      desc: '瞬间回满能量并进入 8 秒鸣潮「超频神化」形态，全属性与攻速暴涨！',
      branches: {
        A: { name: '无限怒火', desc: '超频期间声痕能量锁定满值（核心技 0 消耗无限狂甩！）且移速攻速 +45%！' },
        B: { name: '天罚风暴', desc: '超频期间每 0.55 秒自动向周围随机敌人劈下 3 道苍穹天雷轰炸全屏！' },
      },
    },
  ];
  const ACTIVE_SKILL_MAP = {};
  ACTIVE_SKILLS.forEach(s => { ACTIVE_SKILL_MAP[s.id] = s; });

  // 第 6 层：终极关键被动（暗黑4 三选一，彻底改变构筑循环）
  const KEYSTONES = [
    {
      id: 'key_bleed_boom', icon: '🩸', name: '关键被动：鲜血狂潮', color: '#f43f5e',
      desc: '【流血爆炸流】你的【流血】可以暴击；击杀流血敌人时引发 140 范围血爆并将流血传染给所有周围怪物！',
    },
    {
      id: 'key_thunder_lord', icon: '⚡', name: '关键被动：苍雷超载', color: '#38bdf8',
      desc: '【感电减CD流】对【感电】敌人暴击时触发苍穹落雷，并立即缩减你所有冷却中技能 0.65 秒冷却！',
    },
    {
      id: 'key_vuln_exec', icon: '✦', name: '关键被动：声痕破界', color: '#fbbf24',
      desc: '【超频核心流】每累计消耗 90 点声痕能量，下一次核心技进化为「共鸣强化版」（必暴击、+60%伤害、强制施加【易伤】）！',
    },
  ];
  const KEYSTONE_MAP = {};
  KEYSTONES.forEach(k => { KEYSTONE_MAP[k.id] = k; });

  // ============================================================
  // 12 条纯机制改变型【暗金专属威能】（仅红名大 Boss 稀有掉落！）
  // ============================================================
  const ASPECTS = [
    {
      id: 'aspect_twin_dragon', name: '双龙交响之威能', tag: '青龙机制', color: '#5eead4',
      min: 85, max: 145, unit: '%',
      desc: v => `永久召唤第 2 条苍雷青龙协同；每当你施放【核心技】时，双龙立即同步向目标喷射 [${v}%] 攻击力的交叉龙息激光！`,
    },
    {
      id: 'aspect_whirl_blades', name: '剑风乱舞之威能', tag: '核心机制', color: '#38bdf8',
      min: 55, max: 95, unit: '%',
      desc: v => `施放任意【核心技】时，向四周射出 6 道穿透星辉飞剑，造成 [${v}%] 伤害并全部施加【流血】！`,
    },
    {
      id: 'aspect_bleed_detonate', name: '血爆连锁之威能', tag: '流血机制', color: '#f43f5e',
      min: 110, max: 185, unit: '%',
      desc: v => `暴击命中【流血】目标时立即引爆一次猩红血爆，对 145 范围内造成 [${v}%] 伤害并传染流血（每 1.2 秒至多 1 次）。`,
    },
    {
      id: 'aspect_blink_echo', name: '三影千杀之威能', tag: '分身机制', color: '#c084fc',
      min: 60, max: 100, unit: '%',
      desc: v => `施放【十步一杀】或闪避时，在原地召唤 1 名持续 5 秒的鸣潮星辉分身，自动以 [${v}%] 攻击力挥砍并复制核心剑气！`,
    },
    {
      id: 'aspect_shout_vortex', name: '引力坍缩之威能', tag: '聚怪机制', color: '#4ade80',
      min: 4, max: 8, unit: '点',
      desc: v => `施放【霸王聚怪吼】或【半月旋风斩】在中心生成持续 3.5 秒的声痕黑洞持续吸怪，每吸入 1 只怪回复 [${v}点] 声痕能量！`,
    },
    {
      id: 'aspect_kaitian_auto', name: '鸣渊自鸣之威能', tag: '自动大招', color: '#fbbf24',
      min: 75, max: 120, unit: '%',
      desc: v => `每累计消耗 110 点声痕能量，自动免费向最近敌人劈出一道 [${v}%] 威力的【开天鸣渊斩】（无需装配且不进冷却）！`,
    },
    {
      id: 'aspect_chain_arc', name: '九霄连锁之威能', tag: '感电机制', color: '#2dd4bf',
      min: 80, max: 145, unit: '%',
      desc: v => `命中【感电】敌人时触发 5 连跳苍雷闪电链（造成 [${v}%] 雷伤），每次触发使全体技能冷却缩短 0.35 秒！`,
    },
    {
      id: 'aspect_rain_meteor', name: '陨星天降之威能', tag: '陨石机制', color: '#fb923c',
      min: 125, max: 210, unit: '%',
      desc: v => `每 3 次施放【核心技】，在目标头顶额外召唤一颗赤金陨石砸下，造成 [${v}%] 大范围灼烧重击并眩晕敌人 1.4 秒！`,
    },
    {
      id: 'aspect_field_follow', name: '随身剑域之威能', tag: '领域机制', color: '#a855f7',
      min: 15, max: 28, unit: '%',
      desc: v => `你的【万刃剑阵】化作随角色移动的护体剑域，存在期间为你提供 [${v}%] 伤害减免并持续切割近身怪群！`,
    },
    {
      id: 'aspect_kill_frenzy', name: '割草狂欢之威能', tag: '连杀机制', color: '#fde047',
      min: 110, max: 185, unit: '%',
      desc: v => `连杀每累计满 12 斩，自动以自身为中心引爆全屏星辉震荡波（造成 [${v}%] 范围伤害）并瞬间回满声痕能量！`,
    },
    {
      id: 'aspect_shield_nova', name: '圣盾反震之威能', tag: '护盾机制', color: '#e6b35a',
      min: 24, max: 40, unit: '%',
      desc: v => `每 8 秒生成 [${v}%] 最大生命的鎏金护盾（免疫冰冻与禁锢）；护盾破碎或刷新时震退周围敌人并施加【易伤】！`,
    },
    {
      id: 'aspect_overdrive_cd', name: '超频永动之威能', tag: '终极机制', color: '#60a5fa',
      min: 35, max: 60, unit: '%',
      desc: v => `每次击杀【词缀精英怪】立即返还终极技 [${v}%] 冷却时间；施放终极技时自动聚拢全屏怪物并施加【易伤】！`,
    },
  ];
  const ASPECT_MAP = {};
  ASPECTS.forEach(a => { ASPECT_MAP[a.id] = a; });

  // 暗黑4 风格词缀精英怪词缀池（真正可感知的机制威胁！）
  const ELITE_AFFIXES = {
    molten:   { id: 'molten',   name: '熔火', color: '#fb923c', desc: '死后 1.5 秒引爆高伤熔火红圈' },
    frozen:   { id: 'frozen',   name: '冰冻', color: '#38bdf8', desc: '周期召唤冰霜脉冲圈，爆炸冻结 1.4 秒' },
    storm:    { id: 'storm',    name: '雷暴', color: '#a855f7', desc: '周期召唤追踪雷云劈击玩家' },
    vampiric: { id: 'vampiric', name: '吸血', color: '#f43f5e', desc: '攻击命中吸取生命恢复自身' },
    shielded: { id: 'shielded', name: '护盾', color: '#5eead4', desc: '周期展开吸收伤害的青蓝能量盾' },
    jailer:   { id: 'jailer',   name: '禁锢', color: '#c084fc', desc: '周期展开紫色声痕牢笼定身 1.4 秒' },
  };
  const ELITE_AFFIX_KEYS = Object.keys(ELITE_AFFIXES);

  // 经典传奇特戒 / 装备专属效果
  const SPECIAL_EFFECTS = {
    paralyze:  { id: 'paralyze',  name: '麻痹戒效', color: '#38bdf8', desc: '攻击有 12% 概率麻痹敌人 1.5 秒并释放电锁特效。' },
    protect:   { id: 'protect',   name: '护身戒效', color: '#5eead4', desc: '受击时消耗 8 点声痕能量抵消 28% 伤害并弹出护身波纹。' },
    revive:    { id: 'revive',    name: '复活戒效', color: '#fbbf24', desc: '致命伤触发【浴火重生】：原地回满生命并震退敌人（50秒冷却）。' },
    bloodlust: { id: 'bloodlust', name: '嗜血神效', color: '#f43f5e', desc: '生命低于 45% 时激活血怒：吸血翻倍且攻击速度 +20%。' },
  };

  // 外观幻化图鉴
  const APPEARANCES = {
    weapon: [
      { id: 'iron',      name: '青铜古刃',     tier: 1, color: '#94a3b8', trail: '#cbd5e1', desc: '初入玛法的基础铁刃' },
      { id: 'axe',       name: '炼狱巨斧',     tier: 2, color: '#38bdf8', trail: '#7dd3fc', desc: '宽阔双刃重斧，苍蓝寒芒' },
      { id: 'crescent',  name: '井中月弯刀',   tier: 3, color: '#5eead4', trail: '#99f6e4', desc: '修长流光弧月刃，剑气如水' },
      { id: 'scepter',   name: '裁决鎏金杖刃', tier: 4, color: '#d9b872', trail: '#fde68a', desc: '祖玛神殿重器，鎏金声痕环绕' },
      { id: 'twinblade', name: '怒斩血月刃',   tier: 5, color: '#f43f5e', trail: '#fda4af', desc: '赤月双弧血刃，斩出猩红残影' },
      { id: 'tulong',    name: '屠龙苍雷巨刀', tier: 6, color: '#2dd4bf', trail: '#5eead4', desc: '传说宽背龙脊巨刀，电弧奔涌' },
      { id: 'kaitian',   name: '开天鸣渊神剑', tier: 7, color: '#fbbf24', trail: '#fef08a', desc: '悬浮星棱光刃，裂空星辉拖尾' },
    ],
    armor: [
      { id: 'novice',  name: '玄黑漂泊风衣', tier: 1, coat: '#0f141d', trim: '#d9b872', wing: null,      desc: '鸣潮漂泊者经典玄黑鎏金长风衣' },
      { id: 'woma',    name: '沃玛苍鳞战袍', tier: 2, coat: '#0f1f2e', trim: '#38bdf8', wing: null,      desc: '幽蓝流光肩甲与苍鳞风衣' },
      { id: 'zuma',    name: '祖玛鎏金斗篷', tier: 4, coat: '#211810', trim: '#eab308', wing: 'cape',    desc: '高贵古殿鎏金长披风' },
      { id: 'chiyue',  name: '赤月血焰战铠', tier: 5, coat: '#240f17', trim: '#f43f5e', wing: 'flame',   desc: '猩红魔域战甲，背后浮现血焰羽翼' },
      { id: 'thunder', name: '雷霆苍龙光翼', tier: 6, coat: '#0c1d28', trim: '#5eead4', wing: 'thunder', desc: '苍雷晶体龙翼展开，电芒流转' },
      { id: 'emperor', name: '沙城至尊神翼', tier: 7, coat: '#1b1410', trim: '#fbbf24', wing: 'solar',   desc: '鸣渊星辉双翼与赤金龙袍' },
    ],
    helmet: [
      { id: 'none',    name: '凌厉黑发（无饰）', tier: 1, color: '#0b0e14', desc: '展现漂泊者经典黑发金瞳' },
      { id: 'circlet', name: '星纹战额环',     tier: 2, color: '#38bdf8', desc: '苍蓝微光发带额饰' },
      { id: 'horn',    name: '苍雷龙角冠',     tier: 5, color: '#5eead4', desc: '晶莹青龙双角战冠' },
      { id: 'crimson', name: '赤月血晶冕',     tier: 6, color: '#f43f5e', desc: '悬浮猩红星晶王冕' },
      { id: 'halo',    name: '至尊鎏金神环',   tier: 7, color: '#fbbf24', desc: '脑后旋转的鸣潮鎏金声痕光环' },
    ],
  };

  // ============================================================
  // 8 张递进传奇地图（明确等级区间 + 海量气氛组怪群 + 词缀精英 + 高压红名 Boss）
  // ============================================================
  const MAPS = [
    {
      id: 'biqi_city', index: 0, name: '比奇圣城', sub: '安全区 · 休整补给', safe: true,
      recLv: 1, mobLv: 1, tier: 1, width: 1400, height: 1000,
      theme: { bg: '#10151c', grid: 'rgba(217, 184, 114, 0.08)', accent: '#d9b872', tile: 'city' },
      mobs: [], boss: null,
    },
    {
      id: 'biqi_wild', index: 1, name: '比奇野外', sub: 'Lv.1 ~ 10 · 气氛组爽刷入门', safe: false,
      recLv: 1, mobLv: 4, tier: 1, width: 2000, height: 1450,
      fodderTarget: 46, eliteTarget: 4, eliteAffixCount: 1, bossRespawn: 50,
      theme: { bg: '#111a18', grid: 'rgba(94, 234, 212, 0.06)', accent: '#4ade80', tile: 'forest' },
      mobs: [
        { name: '钉耙猫',   hp: 65,  atk: 11, def: 2, exp: 16, gold: 10, speed: 74, radius: 14, color: '#a3e635', shape: 'beast' },
        { name: '半兽喽啰', hp: 95,  atk: 15, def: 4, exp: 22, gold: 14, speed: 68, radius: 16, color: '#65a30d', shape: 'orc' },
        { name: '幼年雪人', hp: 120, atk: 18, def: 5, exp: 26, gold: 17, speed: 62, radius: 18, color: '#94a3b8', shape: 'golem' },
      ],
      eliteTpl: { name: '半兽狂战士', hp: 1350, atk: 44, def: 14, exp: 210, gold: 160, ore: 4, speed: 78, radius: 26 },
      boss: {
        name: '半兽统领', title: '荒野领主', lv: 10,
        hp: 5800, atk: 78, def: 26, exp: 780, gold: 720, ore: 18,
        speed: 82, radius: 36, color: '#f59e0b', shape: 'boss_orc',
        skillName: '裂地战斧', skillCd: 6.0, skillRadius: 130, skillMult: 1.9,
      },
    },
    {
      id: 'skeleton_cave', index: 2, name: '骷髅洞穴', sub: 'Lv.10 ~ 20 · 白骨怪潮', safe: false,
      recLv: 10, mobLv: 14, tier: 2, width: 2050, height: 1500,
      fodderTarget: 50, eliteTarget: 5, eliteAffixCount: 1, bossRespawn: 60,
      theme: { bg: '#13131b', grid: 'rgba(148, 163, 184, 0.07)', accent: '#94a3b8', tile: 'cave' },
      mobs: [
        { name: '骷髅杂兵', hp: 280, atk: 38, def: 14, exp: 48, gold: 28, speed: 78, radius: 15, color: '#cbd5e1', shape: 'skeleton' },
        { name: '骨矛斥候', hp: 340, atk: 45, def: 18, exp: 58, gold: 34, speed: 82, radius: 16, color: '#93c5fd', shape: 'skeleton' },
        { name: '洞穴幼蛆', hp: 250, atk: 34, def: 12, exp: 44, gold: 25, speed: 86, radius: 14, color: '#6ee7b7', shape: 'bug' },
      ],
      eliteTpl: { name: '白骨重甲卫', hp: 4600, atk: 125, def: 46, exp: 640, gold: 460, ore: 8, speed: 82, radius: 27 },
      boss: {
        name: '骷髅精灵王', title: '白骨君主', lv: 20,
        hp: 21000, atk: 215, def: 78, exp: 2600, gold: 2100, ore: 34,
        speed: 90, radius: 38, color: '#f43f5e', shape: 'boss_skeleton',
        skillName: '白骨旋风', skillCd: 5.5, skillRadius: 145, skillMult: 2.0,
      },
    },
    {
      id: 'zombie_mine', index: 3, name: '矿区僵尸洞', sub: 'Lv.20 ~ 32 · 雷电尸潮', safe: false,
      recLv: 20, mobLv: 25, tier: 3, width: 2100, height: 1500,
      fodderTarget: 52, eliteTarget: 5, eliteAffixCount: 1, bossRespawn: 70,
      theme: { bg: '#10151f', grid: 'rgba(56, 189, 248, 0.07)', accent: '#38bdf8', tile: 'mine' },
      mobs: [
        { name: '腐朽矿尸', hp: 760, atk: 88,  def: 36, exp: 115, gold: 66, speed: 68, radius: 16, color: '#64748b', shape: 'orc' },
        { name: '雷电僵尸', hp: 920, atk: 108, def: 42, exp: 138, gold: 80, speed: 74, radius: 17, color: '#38bdf8', shape: 'mage' },
        { name: '矿洞魔蛛', hp: 820, atk: 96,  def: 38, exp: 124, gold: 72, speed: 88, radius: 15, color: '#818cf8', shape: 'bug' },
      ],
      eliteTpl: { name: '尸魔矿主', hp: 13500, atk: 295, def: 115, exp: 1650, gold: 1180, ore: 14, speed: 84, radius: 28 },
      boss: {
        name: '尸王', title: '矿渊暴君', lv: 32,
        hp: 62000, atk: 490, def: 185, exp: 6800, gold: 5200, ore: 56,
        speed: 86, radius: 40, color: '#38bdf8', shape: 'boss_golem',
        skillName: '矿震锁链', skillCd: 5.4, skillRadius: 155, skillMult: 2.1,
      },
    },
    {
      id: 'centipede_cave', index: 4, name: '蜈蚣洞·死亡棺材', sub: 'Lv.32 ~ 44 · 剧毒虫海', safe: false,
      recLv: 32, mobLv: 37, tier: 4, width: 2150, height: 1550,
      fodderTarget: 56, eliteTarget: 5, eliteAffixCount: 2, bossRespawn: 80,
      theme: { bg: '#14111c', grid: 'rgba(168, 85, 247, 0.07)', accent: '#a855f7', tile: 'swamp' },
      mobs: [
        { name: '黑色恶蛆', hp: 1850, atk: 195, def: 82,  exp: 260, gold: 145, speed: 96, radius: 15, color: '#a855f7', shape: 'bug' },
        { name: '毒牙蜈蚣', hp: 2350, atk: 235, def: 98,  exp: 320, gold: 180, speed: 80, radius: 18, color: '#c084fc', shape: 'bug' },
        { name: '跳跳蜂群', hp: 2100, atk: 218, def: 90,  exp: 290, gold: 165, speed: 92, radius: 16, color: '#e879f9', shape: 'bug' },
      ],
      eliteTpl: { name: '邪恶钳虫统领', hp: 36000, atk: 640, def: 260, exp: 4200, gold: 2800, ore: 24, speed: 86, radius: 30 },
      boss: {
        name: '触龙神', title: '毒渊古龙', lv: 44,
        hp: 175000, atk: 1080, def: 410, exp: 17500, gold: 12800, ore: 95,
        speed: 82, radius: 44, color: '#c084fc', shape: 'boss_dragon',
        skillName: '冥毒喷吐', skillCd: 5.2, skillRadius: 170, skillMult: 2.2,
      },
    },
    {
      id: 'zuma_temple', index: 5, name: '祖玛寺庙', sub: 'Lv.44 ~ 56 · 黄金古殿', safe: false,
      recLv: 44, mobLv: 49, tier: 5, width: 2150, height: 1550,
      fodderTarget: 56, eliteTarget: 6, eliteAffixCount: 2, bossRespawn: 90,
      theme: { bg: '#191410', grid: 'rgba(217, 184, 114, 0.09)', accent: '#eab308', tile: 'temple' },
      mobs: [
        { name: '祖玛雕像',   hp: 4600, atk: 430, def: 185, exp: 620, gold: 340, speed: 78, radius: 18, color: '#d9b872', shape: 'golem' },
        { name: '祖玛弓箭手', hp: 4100, atk: 490, def: 165, exp: 640, gold: 355, speed: 84, radius: 16, color: '#facc15', shape: 'mage' },
        { name: '契蛾祭司',   hp: 4400, atk: 460, def: 175, exp: 630, gold: 350, speed: 86, radius: 16, color: '#f59e0b', shape: 'bug' },
      ],
      eliteTpl: { name: '极品祖玛卫士', hp: 92000, atk: 1420, def: 580, exp: 10500, gold: 6800, ore: 40, speed: 90, radius: 31 },
      boss: {
        name: '祖玛教主', title: '古殿神君', lv: 56,
        hp: 460000, atk: 2350, def: 900, exp: 44000, gold: 31000, ore: 155,
        speed: 94, radius: 46, color: '#f59e0b', shape: 'boss_king',
        skillName: '祖玛天火', skillCd: 5.0, skillRadius: 180, skillMult: 2.3,
      },
    },
    {
      id: 'chiyue_lair', index: 6, name: '赤月魔穴', sub: 'Lv.56 ~ 70 · 猩红蛛海', safe: false,
      recLv: 56, mobLv: 62, tier: 6, width: 2200, height: 1600,
      fodderTarget: 58, eliteTarget: 6, eliteAffixCount: 2, bossRespawn: 100,
      theme: { bg: '#1c0f14', grid: 'rgba(244, 63, 94, 0.09)', accent: '#f43f5e', tile: 'crimson' },
      mobs: [
        { name: '月魔蜘蛛', hp: 11200, atk: 960,  def: 410, exp: 1450, gold: 780, speed: 98, radius: 17, color: '#fb7185', shape: 'bug' },
        { name: '暴牙魔蛛', hp: 13200, atk: 1080, def: 460, exp: 1650, gold: 880, speed: 90, radius: 18, color: '#e11d48', shape: 'bug' },
        { name: '血僵尸群', hp: 14500, atk: 1140, def: 490, exp: 1780, gold: 950, speed: 78, radius: 19, color: '#f43f5e', shape: 'orc' },
      ],
      eliteTpl: { name: '双头血魔将', hp: 235000, atk: 3100, def: 1260, exp: 26000, gold: 16500, ore: 66, speed: 92, radius: 33 },
      boss: {
        name: '赤月恶魔', title: '血月灾厄', lv: 70,
        hp: 1220000, atk: 5100, def: 1950, exp: 112000, gold: 76000, ore: 255,
        speed: 78, radius: 50, color: '#f43f5e', shape: 'boss_demon',
        skillName: '赤月地刺', skillCd: 4.8, skillRadius: 200, skillMult: 2.4,
      },
    },
    {
      id: 'molong_hall', index: 7, name: '魔龙殿', sub: 'Lv.70 ~ 85 · 苍雷龙域', safe: false,
      recLv: 70, mobLv: 76, tier: 7, width: 2250, height: 1600,
      fodderTarget: 60, eliteTarget: 6, eliteAffixCount: 2, bossRespawn: 110,
      theme: { bg: '#0d1620', grid: 'rgba(45, 212, 191, 0.09)', accent: '#2dd4bf', tile: 'thunder' },
      mobs: [
        { name: '魔龙破甲兵', hp: 28000, atk: 2150, def: 900,  exp: 3400, gold: 1800, speed: 88, radius: 19, color: '#2dd4bf', shape: 'orc' },
        { name: '魔龙射手',   hp: 25500, atk: 2400, def: 840,  exp: 3500, gold: 1880, speed: 94, radius: 17, color: '#38bdf8', shape: 'mage' },
        { name: '苍雷龙蛾',   hp: 31000, atk: 2300, def: 960,  exp: 3750, gold: 2020, speed: 92, radius: 18, color: '#5eead4', shape: 'bug' },
      ],
      eliteTpl: { name: '魔龙巨力战将', hp: 580000, atk: 6800, def: 2750, exp: 64000, gold: 39000, ore: 110, speed: 94, radius: 34 },
      boss: {
        name: '魔龙教主', title: '雷渊龙王', lv: 85,
        hp: 3200000, atk: 11200, def: 4250, exp: 285000, gold: 185000, ore: 420,
        speed: 98, radius: 52, color: '#2dd4bf', shape: 'boss_dragon',
        skillName: '苍雷龙息', skillCd: 4.6, skillRadius: 215, skillMult: 2.5,
      },
    },
    {
      id: 'sabak_secret', index: 8, name: '沙巴克秘境', sub: 'Lv.85 ~ 100 · 终极神域', safe: false,
      recLv: 85, mobLv: 92, tier: 8, width: 2300, height: 1650,
      fodderTarget: 62, eliteTarget: 6, eliteAffixCount: 2, bossRespawn: 120,
      theme: { bg: '#171217', grid: 'rgba(245, 158, 11, 0.10)', accent: '#f59e0b', tile: 'sabak' },
      mobs: [
        { name: '赤金禁卫',   hp: 68000, atk: 4800, def: 2050, exp: 8200, gold: 4400, speed: 92, radius: 19, color: '#fbbf24', shape: 'orc' },
        { name: '暗之星辉魔', hp: 76000, atk: 5400, def: 2250, exp: 9100, gold: 4900, speed: 96, radius: 19, color: '#f43f5e', shape: 'mage' },
        { name: '沙城魔傀',   hp: 84000, atk: 5100, def: 2450, exp: 9600, gold: 5200, speed: 84, radius: 21, color: '#f97316', shape: 'golem' },
      ],
      eliteTpl: { name: '暗之龙皇亲卫', hp: 1480000, atk: 14800, def: 6100, exp: 160000, gold: 96000, ore: 185, speed: 96, radius: 36 },
      boss: {
        name: '沙巴克暗之龙皇', title: '鸣渊至尊', lv: 100,
        hp: 8600000, atk: 24500, def: 9400, exp: 720000, gold: 480000, ore: 750,
        speed: 100, radius: 58, color: '#fbbf24', shape: 'boss_emperor',
        skillName: '皇权灭世斩', skillCd: 4.3, skillRadius: 235, skillMult: 2.65,
      },
    },
  ];
  const MAP_BY_ID = {};
  MAPS.forEach(m => { MAP_BY_ID[m.id] = m; });

  function expForLevel(lv) {
    return Math.floor(180 * Math.pow(lv, 1.92) + 110 * lv);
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
    SKILL_CLUSTERS,
    ACTIVE_SKILLS,
    ACTIVE_SKILL_MAP,
    KEYSTONES,
    KEYSTONE_MAP,
    ASPECTS,
    ASPECT_MAP,
    ELITE_AFFIXES,
    ELITE_AFFIX_KEYS,
    SPECIAL_EFFECTS,
    APPEARANCES,
    MAPS,
    MAP_BY_ID,
    expForLevel,
  };
})(window);
