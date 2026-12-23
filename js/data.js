// ============================================================
// 鸣潮·传奇：苍雷霸业 v4.0 — 暗黑4 2.0+ 数据驱动底层框架配置
// （多职业注册表 / 正交技能标签与标签转嫁 / 幸运一击系数 / 职业专精双向取舍 / 统一异常状态与几何判定底座）
// ============================================================
(function (global) {
  'use strict';

  const FRAMEWORK_VERSION = 4;

  // 正交技能标签中英展示字典（层级轴 × 派系轴，供引擎与 UI 统一驱动）
  const TAG_LABELS = {
    basic:     { name: '基础', color: '#94a3b8' },
    core:      { name: '核心', color: '#38bdf8' },
    defense:   { name: '防御', color: '#4ade80' },
    mobility:  { name: '机动', color: '#38bdf8' },
    mastery:   { name: '掌控', color: '#c084fc' },
    ultimate:  { name: '终极', color: '#fbbf24' },
    thunder:   { name: '苍雷', color: '#38bdf8' },
    blood:     { name: '鲜血', color: '#f43f5e' },
    star:      { name: '星辉', color: '#fbbf24' },
    dragon:    { name: '青龙', color: '#2dd4bf' },
    ballistic: { name: '实弹', color: '#e8f4ff' },
    crystal:   { name: '晶化', color: '#38bdf8' },
    artifice:  { name: '技艺', color: '#e11d48' },
  };

  // D4 五大威能类别及槽位经济元数据（双手 200% / 项链 150% / 常规 100%）
  const ASPECT_CATEGORIES = {
    offensive: { id: 'offensive', name: '攻击威能', color: '#fb923c', slots: ['weapon', 'neck', 'ringL', 'ringR', 'wristR'] },
    defensive: { id: 'defensive', name: '防御威能', color: '#4ade80', slots: ['helmet', 'armor', 'neck', 'wristL'] },
    resource:  { id: 'resource',  name: '资源威能', color: '#38bdf8', slots: ['ringL', 'ringR', 'neck', 'helmet'] },
    utility:   { id: 'utility',   name: '通用威能', color: '#c084fc', slots: ['helmet', 'armor', 'wristL', 'wristR', 'neck'] },
    mobility:  { id: 'mobility',  name: '机动威能', color: '#5eead4', slots: ['neck', 'wristL', 'wristR'] },
  };

  // 统一异常状态注册表（内置现有状态 + 预留鸣潮六大异常与偏谐标准元数据）
  const STATUS_DEFS = {
    bleed:           { id: 'bleed',           name: '流血',     icon: '🩸', color: '#f43f5e', isDot: true,  maxStacks: 1 },
    shock:           { id: 'shock',           name: '感电',     icon: '⚡', color: '#38bdf8', isDot: false, maxStacks: 1 },
    vulnerable:      { id: 'vulnerable',      name: '易伤',     icon: '✦',  color: '#c084fc', isDot: false, maxStacks: 1, baseMult: 1.25 },
    dissolution:     { id: 'dissolution',     name: '解离',     icon: '◈',  color: '#7dd3fc', isDot: false, maxStacks: 1, ignoreDef: 0.18 },
    glacio_chafe:    { id: 'glacio_chafe',    name: '霜渐效应', icon: '❄',  color: '#38bdf8', isDot: false, maxStacks: 6 },
    spectro_frazzle: { id: 'spectro_frazzle', name: '光噪效应', icon: '☀',  color: '#fde047', isDot: true,  maxStacks: 10 },
    havoc_bane:      { id: 'havoc_bane',      name: '虚湮效应', icon: '✿',  color: '#e11d48', isDot: false, maxStacks: 6 },
    fusion_burst:    { id: 'fusion_burst',    name: '聚爆效应', icon: '🔥', color: '#fb923c', isDot: false, maxStacks: 10 },
    tune_strain:     { id: 'tune_strain',     name: '集谐干涉', icon: '◎',  color: '#f472b6', isDot: false, maxStacks: 1 },
  };

  // 职业专精：苍龙灵契（借鉴 D4 亡者之书 + 灵物恩惠，3 阶 × 协战 / 献祭 随时可切）
  const DRAGON_SPECS = [
    {
      tier: 1, reqLv: 10, name: '第一灵契 · 龙魂传承',
      A: { id: 'dragon_inherit',  name: '协战·龙魂百承', color: '#2dd4bf', desc: '苍雷青龙 100% 继承本体暴击/攻速/状态增伤；青龙每第 6 击引爆范围苍雷核爆（LHC=0）。' },
      B: { id: 'sac_blade',       name: '献祭·斩龙剑意', color: '#fbbf24', sacrificeDragon: true, desc: '收起青龙禁用协战：自身暴击几率 +8%，全部【核心】与【星辉】技能独立增伤 +18%[x]！' },
    },
    {
      tier: 2, reqLv: 25, name: '第二灵契 · 声痕节律',
      A: { id: 'dragon_siphon',   name: '协战·汲能龙息', color: '#38bdf8', desc: '青龙每次命中额外为你回复 5 点声痕能量，并使目标【感电】与【易伤】延长 1.5 秒。' },
      B: { id: 'sac_tempo',       name: '献祭·疾风声痕', color: '#c084fc', sacrificeDragon: true, desc: '收起青龙禁用协战：冷却缩减 +10%（乘算）、机制攻速 +12%（Cap 2）、幸运一击几率 +20%！' },
    },
    {
      tier: 3, reqLv: 45, name: '第三灵契 · 护体灵障',
      A: { id: 'dragon_aegis',    name: '协战·护主龙鳞', color: '#4ade80', desc: '青龙在场时常驻分摊 20% 伤害（独立乘算 DR），每 7 秒自动赋予 18% 最大生命鎏金屏障。' },
      B: { id: 'sac_fortify',     name: '献祭·霸体强固', color: '#f43f5e', sacrificeDragon: true, desc: '收起青龙禁用协战：攻击命中叠加【强固】；处于强固态时减伤 +15% 且健康（≥80%HP）独立增伤 +16%[x]！' },
    },
  ];

  // 珂莱塔职业专精：莫塔里家族秘匣（3 阶 × 冰晶折射流 vs 献祭·孤胆艺术流）
  const CARLOTTA_SPECS = [
    {
      tier: 1, reqLv: 10, name: '第一秘匣 · 晶质装填',
      A: { id: 'prism_auto', name: '协战·棱镜自动装填', color: '#38bdf8', desc: '每消耗 3 枚【可塑晶质】自动在场中生成 1 座【冰晶棱镜】（上限 3 座，100% 继承面板，折射弹道向 2 名敌人弹射）。' },
      B: { id: 'sac_silver', name: '献祭·纯银枪膛', color: '#e11d48', sacrificeSummon: true, desc: '禁用冰晶棱镜：声痕弹药上限 +30，【实弹】技能暴击几率 +10%，幸运一击几率 +20%！' },
    },
    {
      tier: 2, reqLv: 25, name: '第二秘匣 · 解离雕琢',
      A: { id: 'prism_chafe', name: '协战·霜渐扩散', color: '#a5f3fc', desc: '冰晶棱镜折射必叠 2 层【霜渐】，叠满 6 层立即引爆【变彩冻结】（2 秒硬控 + 高额 Boss 踉跄）！' },
      B: { id: 'sac_dissolve', name: '献祭·绝对解离', color: '#f43f5e', sacrificeSummon: true, desc: '禁用冰晶棱镜：【解离】无视防御由 18% 升至 28%，对已【解离】目标暴击独立增伤 +15%[x]！' },
    },
    {
      tier: 3, reqLv: 45, name: '第三秘匣 · 终幕礼赞',
      A: { id: 'prism_concerto', name: '协战·镜花协奏', color: '#38bdf8', desc: '激活【终幕状态】时，全部在场棱镜同步齐射高能冰束并为你赋予 20% 最大生命晶化屏障！' },
      B: { id: 'sac_execute', name: '献祭·末路处决', color: '#fbbf24', sacrificeSummon: true, desc: '禁用冰晶棱镜：激活【终幕】后下一次【技艺】/【终极】对生命 <40% 或踉跄敌人独立增伤 +30%[x]！' },
    },
  ];

  // 声明式多职业注册表（支持独立多存档槽新建与无缝扩展新职业）
  const CLASSES = [
    {
      id: 'rover_thunder',
      name: '漂泊战神',
      title: '苍雷青龙 · 共鸣剑尊',
      archetype: '近战重刃 · 召唤/献祭双修',
      element: 'thunder',
      elementLabel: '苍雷 · 星辉',
      defaultSkill: 'basic_slash',
      portrait: 'assets/hero_portrait.jpg',
      card: 'assets/rover_card.jpg',
      emblem: 'assets/dragon_emblem.jpg',
      ultCutin: null,
      primaryResource: { id: 'energy', name: '声痕能量', max: 100, regenPerSec: 0 },
      secondaryResources: [],
      stances: null,
      tagAxes: {
        tier: ['basic', 'core', 'defense', 'mastery', 'ultimate'],
        school: ['thunder', 'blood', 'star', 'dragon'],
      },
      visualProfile: {
        palette: { primary: '#5eead4', secondary: '#38bdf8', accent: '#fbbf24', dark: '#0f141d' },
      },
      specSystem: { name: '苍龙灵契（协战 / 献祭）', icon: '🐉', sacrificeLabel: '青龙', tiers: DRAGON_SPECS },
      highlights: [
        '半月旋风聚怪割草 + 烈火血爆重斩，打击感拉满',
        '苍龙灵契：可带双青龙 100% 继承协战，或献祭走独狼剑意',
        '开天鸣渊斩 + 苍龙共鸣解放，稳定近战推图开荒首选',
      ],
    },
    {
      id: 'carlotta',
      name: '珂莱塔',
      title: '枪花解离师 · 莫塔里冰晶处决者',
      archetype: '中远程双枪 · 冰晶棱镜 / 致死大狙',
      element: 'glacio',
      elementLabel: '冷凝 · 冰晶',
      defaultSkill: 'c_basic_silent',
      portrait: 'assets/carlotta_portrait.jpg',
      card: 'assets/carlotta_card.jpg',
      emblem: 'assets/carlotta_emblem.jpg',
      ultCutin: 'assets/carlotta_ult_cutin.jpg',
      primaryResource: { id: 'energy', name: '声痕弹药', max: 100, regenPerSec: 0 },
      secondaryResources: [
        { id: 'crystals', name: '可塑晶质', max: 6, color: '#38bdf8' },
        { id: 'substance', name: '灵萃', max: 120, color: '#e11d48' },
      ],
      stances: null,
      tagAxes: {
        tier: ['basic', 'core', 'defense', 'mastery', 'ultimate'],
        school: ['ballistic', 'crystal', 'artifice'],
      },
      visualProfile: {
        palette: { primary: '#e8f4ff', secondary: '#38bdf8', accent: '#e11d48', highlight: '#a5f3fc', dark: '#111827' },
      },
      specSystem: { name: '莫塔里家族秘匣（折射 / 献祭）', icon: '💎', sacrificeLabel: '冰晶棱镜', tiers: CARLOTTA_SPECS },
      highlights: [
        '双枪装填 6 枚【可塑晶质】→ 倾泻转化 120【灵萃】激活【终幕】刷 CD',
        '【暴力美学】贴身定身 → 3 秒内 0 弹药滞空衔接【示我璀璨】规避红圈',
        '大招【新浪潮时代·致死以终】4 发穿屏死兆 + 终结巨狙核爆特写',
      ],
    },
  ];
  const CLASS_MAP = {};
  CLASSES.forEach(c => { CLASS_MAP[c.id] = c; });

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
    montelli: {
      id: 'montelli', name: '莫塔里家族套', tier: 3, color: '#38bdf8',
      bonuses: {
        2: { desc: '暴击率 +8%，资源消耗降低 +10%', critRate: 0.08, resourceCostRed: 0.10 },
        4: { desc: '暴击伤害 +35%，幸运一击 +15%', critDmg: 0.35, luckyHit: 0.15 },
        6: { desc: '技能伤害 +24%，状态增伤 +28%，移速 +12%', skillDmg: 0.24, statusDmg: 0.28, moveSpd: 0.12 },
      },
    },
    glacio_opera: {
      id: 'glacio_opera', name: '终幕冰晶歌剧套', tier: 5, color: '#a5f3fc',
      bonuses: {
        2: { desc: '攻击 +18%，冷却缩减 +10%', atkPct: 0.18, cdr: 0.10 },
        4: { desc: '对精英/Boss增伤 +22%，资源上限 +20', bossDmgPct: 0.22, maxEnergyFlat: 20 },
        6: { desc: '暴击伤害 +55%，伤害减免 +12%，技能伤害 +30%', critDmg: 0.55, drPct: 0.12, skillDmg: 0.30 },
      },
    },
    void_echo: {
      id: 'void_echo', name: '鸣渊回响圣套', tier: 7, color: '#c084fc',
      bonuses: {
        2: { desc: '攻击 +26%，幸运一击 +18%', atkPct: 0.26, luckyHit: 0.18 },
        4: { desc: '压制增伤 +45%，伤害减免 +10%', overpowerDmg: 0.45, drPct: 0.10 },
        6: { desc: '技能伤害 +36%，冷却缩减 +12%，对Boss增伤 +26%', skillDmg: 0.36, cdr: 0.12, bossDmgPct: 0.26 },
      },
    },
    immortal_emperor: {
      id: 'immortal_emperor', name: '不朽星穹至尊套', tier: 8, color: '#fde047',
      bonuses: {
        2: { desc: '全属性 +30%，资源消耗降低 +15%', atkPct: 0.30, hpPct: 0.30, defPct: 0.30, resourceCostRed: 0.15 },
        4: { desc: '暴击率 +14%，伤害减免 +14%，资源上限 +25', critRate: 0.14, drPct: 0.14, maxEnergyFlat: 25 },
        6: { desc: '技能伤害 +45%，对Boss增伤 +32%，幸运一击 +25%', skillDmg: 0.45, bossDmgPct: 0.32, luckyHit: 0.25 },
      },
    },
  };

  // 珂莱塔（铳枪/歌剧礼服/家族印记）按 T1~T8 分阶职业专属装备基底命名池
  const CLASS_TIER_NAMES = {
    carlotta: [
      null,
      { setPool: [null], weapon: ['银镀燧发铳', '见习冷晶双枪', '黑铁短铳'], helmet: ['丝绒发卡', '素银耳坠冠'], armor: ['夜礼战斗短裙', '黑绒修身礼服'], neck: ['家族入门银链', '微光冰滴坠'], wristL: ['蕾丝左护腕', '银扣袖环'], wristR: ['准星右护腕', '冷钢扳机套'], ringL: ['蓝晶银戒', '家徽戒'], ringR: ['微光指环', '白银冷戒'] },
      { setPool: ['woma', 'montelli'], weapon: ['冰棱双轮铳', '莫塔里礼仪双枪', '冷蓝长筒铳'], helmet: ['冰滴贵族发饰', '蓝晶礼帽'], armor: ['绯红缎带洋装', '夜幕歌剧礼裙'], neck: ['冷晶吊坠', '莫塔里银徽链'], wristL: ['冰纹左护腕', '霜花护袖'], wristR: ['精密右护腕', '弹匣快装镯'], ringL: ['冰晶瞄准戒', '蓝宝石家戒'], ringR: ['冷银护心戒', '霜雾星戒'] },
      { setPool: ['montelli', 'woma'], weapon: ['碎钻左轮双铳', '拉古那雕花双枪', '寒镜穿甲铳'], helmet: ['蓝宝石荆棘冠', '冰棱发冠'], armor: ['莫塔里晚礼战裙', '绯黑丝绒礼甲'], neck: ['折射棱晶链', '贵族冰心坠'], wristL: ['霜晶左镯', '镜面护腕'], wristR: ['极速装填右镯', '银翼扳机护手'], ringL: ['解离印记戒', '莫塔里左印戒'], ringR: ['华尔兹灵戒', '碎冰星环'] },
      { setPool: ['montelli', 'zuma'], weapon: ['镀色晶化双枪', '镜花折射长铳', '猩红歌剧双铳'], helmet: ['歌剧女伶晶冕', '暗金蓝晶冠'], armor: ['猩红高腰战斗裙', '冷晶镶嵌礼服'], neck: ['终幕前奏吊坠', '冰蓝星痕链'], wristL: ['镀色银左镯', '寒镜护腕'], wristR: ['致命优雅右镯', '晶碎护手'], ringL: ['处决焦点戒', '猩红宝石戒'], ringR: ['冰晶屏障戒', '莫塔里右印戒'] },
      { setPool: ['glacio_opera', 'chiyue'], weapon: ['霜晶猎手双铳', '赤绒冷晶狙枪', '优雅谢幕双枪'], helmet: ['极寒咏叹调冠', '绯钻礼冠'], armor: ['终幕歌剧长裙', '绯红碎钻战衣'], neck: ['入冬叹调项链', '霜晶棱镜链'], wristL: ['咏叹左护腕', '冰翼袖镯'], wristR: ['连射右护腕', '霜刃护手'], ringL: ['变彩晶笼戒', '猩红终幕戒'], ringR: ['冰心守望戒', '霜华共鸣戒'] },
      { setPool: ['glacio_opera', 'leiting'], weapon: ['死兆雏形双枪', '万华镜棱狙铳', '苍蓝冰凰双铳'], helmet: ['镜箔星晶皇冠', '冰渊女王冕'], armor: ['万华冰晶华服', '苍蓝绯羽战裙'], neck: ['镜花协奏链', '拉古那至尊坠'], wristL: ['棱镜折射左镯', '碎镜护腕'], wristR: ['超载弹匣右镯', '星晶护手'], ringL: ['绝境致辞戒', '镜向破甲戒'], ringR: ['冰霜不朽戒', '晶心护身戒'] },
      { setPool: ['void_echo', 'zhanshen'], weapon: ['新浪潮晶化双狙', '末路见行重铳', '星渊碎镜双枪'], helmet: ['终幕加冕神冠', '星辉冰晶冕'], armor: ['鸣渊冰晶圣裙', '绯钻星穹礼甲'], neck: ['鸣渊回响吊坠', '终幕星轨链'], wristL: ['星渊晶质左镯', '裂空护袖'], wristR: ['终幕装填右镯', '致命星腕'], ringL: ['寂与亡星戒', '破界解离戒'], ringR: ['不灭晶盾戒', '星穹霜戒'] },
      { setPool: ['immortal_emperor', 'void_echo'], weapon: ['致死以终·至尊双狙', '拉古那皇权晶铳', '永恒终幕神枪'], helmet: ['永恒冰晶帝冕', '莫塔里至尊皇冠'], armor: ['永恒歌剧神圣裙', '星穹绯红帝袍'], neck: ['永恒终幕声痕链', '苍穹碎钻神坠'], wristL: ['帝王冰棱左镯', '永恒折射护腕'], wristR: ['帝王终幕右镯', '破界连射护手'], ringL: ['至尊处决神戒', '永恒解离印戒'], ringR: ['至尊不朽晶戒', '星穹复活戒'] },
    ],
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

  // 随机词条池（扩充至 18 条，覆盖攻/防/资源/减耗/移速/Boss伤/技能伤/幸运一击/压制）
  const AFFIX_POOL = [
    { key: 'cutDmg',          name: '刀刀切割', fmt: v => '+' + Math.round(v),             base: [6, 15],        tierScale: 1.72 },
    { key: 'lifesteal',       name: '攻击吸血', fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.005, 0.012], tierScale: 1.18, cap: 0.055 },
    { key: 'critRate',        name: '暴击几率', fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.012, 0.028], tierScale: 1.15, cap: 0.11 },
    { key: 'critDmg',         name: '暴击伤害', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.05, 0.12],   tierScale: 1.18, cap: 0.45 },
    { key: 'atkSpd',          name: '攻击速度', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.02, 0.045],  tierScale: 1.14, cap: 0.14 },
    { key: 'cdr',             name: '冷却缩减', fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.015, 0.035], tierScale: 1.14, cap: 0.10 },
    { key: 'statusDmg',       name: '状态增伤', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.10],   tierScale: 1.18, cap: 0.35 },
    { key: 'skillDmg',        name: '技能增伤', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.095],  tierScale: 1.17, cap: 0.32 },
    { key: 'bossDmgPct',      name: '精英领主伤', fmt: v => '+' + Math.round(v * 100) + '%', base: [0.04, 0.10],  tierScale: 1.16, cap: 0.30 },
    { key: 'energyGain',      name: '能量获取', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.09],   tierScale: 1.15, cap: 0.25 },
    { key: 'resourceCostRed', name: '消耗降低', fmt: v => '-' + Math.round(v * 100) + '%',  base: [0.02, 0.05],   tierScale: 1.12, cap: 0.14 },
    { key: 'maxEnergyFlat',   name: '资源上限', fmt: v => '+' + Math.round(v),              base: [4, 9],         tierScale: 1.16, cap: 24 },
    { key: 'luckyHit',        name: '幸运一击', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.03, 0.07],   tierScale: 1.14, cap: 0.22 },
    { key: 'overpowerDmg',    name: '压制增伤', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.06, 0.14],   tierScale: 1.18, cap: 0.50 },
    { key: 'drPct',           name: '伤害减免', fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.015, 0.035], tierScale: 1.14, cap: 0.10 },
    { key: 'moveSpd',         name: '移动速度', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.025, 0.055], tierScale: 1.12, cap: 0.15 },
    { key: 'atkPct',          name: '攻击加成', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.025, 0.055], tierScale: 1.16, cap: 0.20 },
    { key: 'hpPct',           name: '生命加成', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.03, 0.07],   tierScale: 1.16, cap: 0.25 },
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
      id: 'basic_slash', classId: 'rover_thunder', cluster: 'basic', tier: 1, maxRank: 5,
      name: '裂空斩', icon: '⚔', color: '#e2e8f0',
      category: '基础', tags: ['basic', 'star'], lhc: 0.55,
      energyDelta: +18, cd: 0, range: 90, mult: 0.92,
      hitbox: { shape: 'cone', radius: 90, angle: 155, moveWhileCast: false },
      enhanced: '强化：命中任意目标时为你叠加 2% 最大生命【强固】。',
      desc: '无冷却重刃顺劈，每击产出 18 点声痕能量，是连发核心技的引擎。',
      branches: {
        A: { name: '断筋裂伤', desc: '命中必定施加 4 秒【流血】，持续造成 65% 攻击流血伤害（可联动烈火引爆）。' },
        B: { name: '破绽洞察', desc: '每第 3 次挥斩必定对命中目标施加 4 秒【易伤】（基础独立 ×1.25）。' },
      },
    },
    {
      id: 'basic_spark', classId: 'rover_thunder', cluster: 'basic', tier: 1, maxRank: 5,
      name: '苍雷刺', icon: '⚡', color: '#38bdf8',
      category: '基础', tags: ['basic', 'thunder'], lhc: 0.50,
      energyDelta: +15, cd: 0, range: 185, mult: 0.78,
      hitbox: { shape: 'projectile', radius: 185, width: 20, moveWhileCast: false },
      enhanced: '强化：对已【感电】目标暴击率额外 +8%。',
      desc: '中距离苍雷光枪穿刺目标，产出 15 点声痕能量，适合游走感电流派。',
      branches: {
        A: { name: '感电扩散', desc: '命中后向周围 3 名敌人弹射电弧并全部施加 5 秒【感电】（暴击触发额外雷爆）。' },
        B: { name: '蓄电迅捷', desc: '每次命中叠加 1 层迅雷（机制攻速 +8% Cap 2，最高 5 层）并额外回复 4 点声痕能量。' },
      },
    },
    {
      id: 'basic_siphon', classId: 'rover_thunder', cluster: 'basic', tier: 1, maxRank: 5,
      name: '嗜血劈', icon: '🩸', color: '#f43f5e',
      category: '基础', tags: ['basic', 'blood'], lhc: 0.45,
      energyDelta: +16, cd: 0, range: 95, mult: 0.85,
      hitbox: { shape: 'circle_aoe', radius: 95, moveWhileCast: false },
      enhanced: '强化：溢出治疗的 50% 自动转化为【强固】值。',
      desc: '血刃横扫近身敌人并产出 16 点声痕能量，偏向站撸续航流派。',
      branches: {
        A: { name: '鲜血虹吸', desc: '每劈中 1 名敌人立即回复 2.2% 最大生命（劈进气氛组怪堆瞬间回满！）。' },
        B: { name: '狂怒沸腾', desc: '自身生命低于 70% 时产能量翻倍（+32），并获得 2.5 秒 20% 独立减伤。' },
      },
    },

    // --- 第 2 层：核心技（消耗声痕能量，无 CD 连发！） ---
    {
      id: 'core_whirl', classId: 'rover_thunder', cluster: 'core', tier: 2, maxRank: 5,
      name: '半月旋风斩', icon: '☽', color: '#5eead4',
      category: '核心', tags: ['core', 'star'], lhc: 0.25,
      energyDelta: -26, cd: 0.35, range: 145, mult: 1.48,
      hitbox: { shape: 'self_whirl', radius: 145, moveWhileCast: true },
      enhanced: '强化：命中 ≥3 名敌人时返还 4 点声痕能量。',
      desc: '消耗 26 能量挥出 360° 苍青半月旋风，无冷却连发清扫成群气氛组！',
      branches: {
        A: { name: '黑洞引力', desc: '旋风斩自动将周围 215 范围内所有小怪向身前聚拢，越转怪越密！' },
        B: { name: '飞刃四射', desc: '每次施放向 4 个方向射出穿透青金半月飞刃，远程收割屏幕边缘敌人。' },
      },
    },
    {
      id: 'core_fire', classId: 'rover_thunder', cluster: 'core', tier: 2, maxRank: 5,
      name: '烈火重劈', icon: '🔥', color: '#fb923c',
      category: '核心', tags: ['core', 'blood'], lhc: 0.70,
      energyDelta: -32, cd: 0.45, range: 118, mult: 2.35,
      hitbox: { shape: 'circle_aoe', radius: 115, offset: 58, moveWhileCast: false },
      enhanced: '强化：高幸运一击重击，命中必定推进 Boss 6% 共振失谐条。',
      desc: '消耗 32 能量倾泻鎏金烈火重斩，超高单体与小范围爆发核心技！',
      branches: {
        A: { name: '血炎引爆', desc: '命中带有【流血】的敌人时，立即引爆其剩余全部流血伤害×1.8并造成范围血爆！' },
        B: { name: '熔岩裂地', desc: '重劈在地面撕开持续 3.5 秒的赤金熔岩火海，持续灼烧范围内敌人。' },
      },
    },
    {
      id: 'core_rain', classId: 'rover_thunder', cluster: 'core', tier: 2, maxRank: 5,
      name: '雷霆剑雨', icon: '☄', color: '#60a5fa',
      category: '核心', tags: ['core', 'thunder'], lhc: 0.30,
      energyDelta: -28, cd: 0.40, range: 260, mult: 1.62,
      hitbox: { shape: 'circle_aoe', radius: 145, moveWhileCast: false },
      enhanced: '强化：轰炸区域每命中 1 名【感电】敌人，推进 Boss 2% 共振失谐条。',
      desc: '消耗 28 能量在目标区域降下 5 道苍雷光剑轰炸，中远程群刷神技！',
      branches: {
        A: { name: '易伤轰鸣', desc: '剑雨强制施加 4 秒【易伤】，且对已【感电】目标必定触发暴击！' },
        B: { name: '过载永动', desc: '剑雨每击杀 1 只气氛组小怪立即返还 8 点声痕能量，群怪永动轰炸！' },
      },
    },

    // --- 第 3 层：防御与战吼 ---
    {
      id: 'def_blink', classId: 'rover_thunder', cluster: 'defense', tier: 3, maxRank: 5,
      name: '十步一杀', icon: '💨', color: '#38bdf8',
      category: '机动', tags: ['defense', 'mobility', 'thunder'], lhc: 0.50,
      energyDelta: +12, cd: 7.5, range: 320, mult: 1.75,
      hitbox: { shape: 'dash_nova', range: 320, radius: 135, moveWhileCast: true },
      enhanced: '强化：对 Boss 强力推进 22% 共振失谐条并获得 0.45s 瞬移无敌帧。',
      desc: '化作鸣潮残影瞬移至目标身侧造成范围打击与麻痹，并回复 12 能量。',
      branches: {
        A: { name: '暗杀重置', desc: '十步一杀击杀任意敌人立即缩减 75% 冷却并额外回复 25 声痕能量！' },
        B: { name: '寒霜禁锢', desc: '落点爆发冰霜脉冲冻结周围敌人 2.2 秒（Boss 推进 30% 踉跄），并附加 4 秒【易伤】。' },
      },
    },
    {
      id: 'def_shout', classId: 'rover_thunder', cluster: 'defense', tier: 3, maxRank: 5,
      name: '霸王聚怪吼', icon: '🛡', color: '#4ade80',
      category: '防御', tags: ['defense', 'star'], lhc: 0.35,
      energyDelta: +22, cd: 9.0, range: 280, mult: 0.70,
      hitbox: { shape: 'circle_aoe', radius: 280, moveWhileCast: true },
      enhanced: '强化：施放立即获得 18% 最大生命【强固】并推进周围 Boss 14% 踉跄条。',
      desc: '震天战吼将 280 范围内所有怪物强行拉至身前，并回复 22 声痕能量！',
      branches: {
        A: { name: '破甲战意', desc: '被聚拢的敌人全部陷入 5 秒【易伤】，且 5 秒内你自身攻击力 +25%。' },
        B: { name: '铁壁圣盾', desc: '立即获得 38% 最大生命的鎏金护盾，并解除冰冻/禁锢且 4 秒霸体免控！' },
      },
    },

    // --- 第 4 层：掌控与召唤 ---
    {
      id: 'mast_dragon', classId: 'rover_thunder', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '唤灵·苍雷青龙', icon: '🐉', color: '#2dd4bf',
      category: '召唤', tags: ['mastery', 'dragon', 'thunder'], lhc: 0.40,
      energyDelta: +15, cd: 14.0, range: 240, mult: 1.45,
      hitbox: { shape: 'circle_aoe', radius: 220, moveWhileCast: true },
      enhanced: '强化：青龙 100% 继承本体暴击率与攻速，主动释放触发 7s 龙魂狂暴。',
      desc: '装配即常驻召唤苍雷青龙助战；主动释放触发青龙雷暴与 7 秒攻速狂暴！',
      branches: {
        A: { name: '雷狱龙息', desc: '青龙每次攻击改为 4 目标连锁闪电，并给命中敌人施加【感电】状态。' },
        B: { name: '护主龙魂', desc: '青龙常驻替你分摊 28% 所受伤害（乘算 DR），主动释放时立即回复 25% 最大生命！' },
      },
    },
    {
      id: 'mast_field', classId: 'rover_thunder', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '万刃剑阵', icon: '✦', color: '#c084fc',
      category: '掌控', tags: ['mastery', 'star'], lhc: 0.14,
      energyDelta: +10, cd: 12.0, range: 175, mult: 0.75,
      hitbox: { shape: 'ring_zone', radius: 175, tick: 0.45, dur: 6.0, moveWhileCast: true },
      enhanced: '强化：剑阵内每切割 5 次为你叠加 4% 最大生命【强固】。',
      desc: '在脚下展开持续 6 秒的鸣潮星辉剑阵，每 0.45 秒自动切割范围内所有敌人。',
      branches: {
        A: { name: '千刃流血', desc: '剑阵每次切割均叠加【流血】且范围扩大 30%，清怪堆与叠血神技！' },
        B: { name: '共鸣增幅', desc: '身处剑阵内时，核心技能能量消耗降低 40%，机制攻速额外 +30%（Cap 2）！' },
      },
    },

    // --- 第 5 层：终极技 ---
    {
      id: 'ult_kaitian', classId: 'rover_thunder', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '开天鸣渊斩', icon: '⚔', color: '#fbbf24',
      category: '终极', tags: ['ultimate', 'star'], lhc: 0.85,
      energyDelta: 0, cd: 18.0, range: 380, mult: 4.20,
      hitbox: { shape: 'line_beam', length: 380, width: 96, moveWhileCast: false },
      enhanced: '强化：超高幸运一击（85%），直接推进 Boss 28% 共振失谐条且满强固时必定压制！',
      desc: '解放全部声痕共鸣劈出撕裂地表的金色开天巨剑气，毁灭直线一切敌人！',
      branches: {
        A: { name: '处决星裂', desc: '直接击碎精英怪护盾，且对生命低于 40% 或踉跄倒地的敌人伤害翻倍！' },
        B: { name: '余震三连', desc: '巨剑气劈出后在沿途留下星渊裂隙，0.5 秒后再次引爆 2 次高额余震！' },
      },
    },
    {
      id: 'ult_overdrive', classId: 'rover_thunder', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '苍龙共鸣解放', icon: '☀', color: '#f59e0b',
      category: '终极', tags: ['ultimate', 'dragon', 'thunder'], lhc: 0.45,
      energyDelta: +100, cd: 24.0, range: 260, mult: 1.80,
      hitbox: { shape: 'circle_aoe', radius: 240, moveWhileCast: true },
      enhanced: '强化：立即获得 4 秒【不可阻挡】并补满 30% 最大生命【强固】。',
      desc: '瞬间回满能量并进入 8 秒鸣潮「超频神化」形态，全属性与攻速暴涨！',
      branches: {
        A: { name: '无限怒火', desc: '超频期间声痕能量锁定满值（核心技 0 消耗无限狂甩！）且移速攻速 +45%！' },
        B: { name: '天罚风暴', desc: '超频期间每 0.55 秒自动向周围随机敌人劈下 3 道苍穹天雷轰炸全屏！' },
      },
    },
    // ============================================================
    // 珂莱塔（Carlotta）全 11 主动技能（完整对齐 02-carlotta-design.md）
    // ============================================================
    // --- 第 1 层：基础技（无 CD，产声痕弹药 + 装填可塑晶质） ---
    {
      id: 'c_basic_silent', classId: 'carlotta', cluster: 'basic', tier: 1, maxRank: 5,
      name: '缄默执行', icon: '🔫', color: '#e8f4ff',
      category: '基础', tags: ['basic', 'ballistic'], lhc: 0.55,
      energyDelta: +16, crystalDelta: +1, cd: 0, range: 300, mult: 0.86,
      hitbox: { shape: 'projectile', radius: 300, width: 16, moveWhileCast: true },
      enhanced: '强化：第 2 枪命中额外回复 4 点声痕弹药且本次暴击率 +4%。',
      desc: '银白双铳高速二连点射，穿透首个目标，产出 16 弹药并装填 1 枚【可塑晶质】。',
      branches: {
        A: { name: '镀色银弹', desc: '每第 3 轮射击必定对命中目标施加 4 秒【解离】（无视 18% 防御力）。' },
        B: { name: '贵族滑步', desc: '命中叠加【优雅】（移速 +5%、机制攻速 +6% Cap 2，上限 5 层）。' },
      },
    },
    {
      id: 'c_basic_courtesy', classId: 'carlotta', cluster: 'basic', tier: 1, maxRank: 5,
      name: '礼节性问候', icon: '❄', color: '#38bdf8',
      category: '基础', tags: ['basic', 'crystal'], lhc: 0.28,
      energyDelta: +14, crystalDelta: +1, cd: 0, range: 215, mult: 0.72,
      hitbox: { shape: 'cone', radius: 215, angle: 58, moveWhileCast: false },
      enhanced: '强化：跃步滞空 0.25s 规避地面持续伤害；命中 ≥3 发弹丸额外装填 +1 晶质。',
      desc: '轻盈跃起向扇形射出 5 枚冰晶散弹，产出 14 弹药与 1 晶质，中距群刷叠霜神技。',
      branches: {
        A: { name: '霜渐霰弹', desc: '每枚冰晶散弹施加 1 层【霜渐】（满 6 层触发【变彩冻结】并推 Boss 踉跄）。' },
        B: { name: '晶屑回收', desc: '单次施放命中 ≥3 名敌人时，立即回复 5% 最大生命晶化屏障。' },
      },
    },

    // --- 第 2 层：核心技（耗声痕弹药与晶质，转化灵萃） ---
    {
      id: 'c_core_necessity', classId: 'carlotta', cluster: 'core', tier: 2, maxRank: 5,
      name: '必要性手段', icon: '💎', color: '#a5f3fc',
      category: '核心', tags: ['core', 'ballistic', 'artifice'], lhc: 0.45,
      energyDelta: -24, crystalCost: 1, cd: 0.36, range: 320, mult: 1.72,
      hitbox: { shape: 'projectile', radius: 320, width: 22, moveWhileCast: true },
      enhanced: '强化：消耗【可塑晶质】施放时暴击几率额外 +8%，并转化 +20 点【灵萃】。',
      desc: '消耗 24 弹药（优先耗 1 晶质转 +20 灵萃）倾泻高能三连晶弹，第 3 弹附带冰晶溅射！',
      branches: {
        A: { name: '晶碎贯通', desc: '消耗晶质时改为 100% 穿透直线晶束，并对沿途全部目标施加 4 秒【易伤】。' },
        B: { name: '弹雨连奏', desc: '击杀目标立即返还 10 点弹药，且 2.5 秒内核心攻速额外 +25%（Cap 2）。' },
      },
    },
    {
      id: 'c_core_dazzle', classId: 'carlotta', cluster: 'core', tier: 2, maxRank: 5,
      name: '示我璀璨', icon: '✧', color: '#38bdf8',
      category: '核心', tags: ['core', 'crystal', 'artifice'], lhc: 0.38,
      energyDelta: -34, crystalCost: 'all', cd: 0.48, range: 265, mult: 1.65,
      hitbox: { shape: 'circle_aoe', radius: 145, moveWhileCast: true },
      enhanced: '强化：0.35s 滞空后跃免疫地面红圈！接在【暴力美学】后 3s 内 0 弹药免费二段触发；耗 ≥3 晶质额外 +20 灵萃。',
      desc: '优雅后跃清空全部【可塑晶质】（每枚 +18% 倍率并转 20 灵萃）轰下漫天晶簇雨！',
      branches: {
        A: { name: '变彩晶笼', desc: '中心强制施加 1.8 秒【变彩】硬控（Boss 推进 22% 踉跄）并附加 5 秒【解离】。' },
        B: { name: '滞空霜爆', desc: '落点留下持续 3 秒的冰晶雷区，每 0.6 秒炸裂造成范围冷凝伤害（LHC=0.10）。' },
      },
    },
    {
      id: 'c_core_imminent', classId: 'carlotta', cluster: 'core', tier: 2, maxRank: 5,
      name: '末路见行', icon: '⚡', color: '#e11d48',
      category: '核心', tags: ['core', 'ballistic', 'crystal'], lhc: 0.75,
      energyDelta: -30, cd: 0.55, range: 420, mult: 2.15,
      hitbox: { shape: 'line_beam', length: 420, width: 64, moveWhileCast: false },
      enhanced: '强化：处于【终幕就绪】时免费施放并必定施加【解离】且期间免疫打断！',
      desc: '蓄力展开晶化重炮轰出穿屏宽幅棱镜光束，高幸运一击且直线全穿透！',
      branches: {
        A: { name: '限制性策略', desc: '满灵萃/终幕状态施放立即缩减全部非终极技能 4 秒冷却（原版 EE→Z 刷 E 核心轴！）。' },
        B: { name: '棱镜过载', desc: '命中【解离】或【冻结】目标必定暴击，并向周围 2 敌二次折射晶束。' },
      },
    },

    // --- 第 3 层：机动与防御技 ---
    {
      id: 'c_mob_violence', classId: 'carlotta', cluster: 'defense', tier: 3, maxRank: 5,
      name: '暴力美学', icon: '💃', color: '#e11d48',
      category: '机动', tags: ['defense', 'mobility', 'artifice'], lhc: 0.50,
      energyDelta: +14, crystalDelta: +2, cd: 7.5, range: 245, mult: 1.55,
      hitbox: { shape: 'dash_nova', range: 245, radius: 105, moveWhileCast: true },
      enhanced: '强化：瞬步踢击施加 1.8s【变彩】并装填 +2 晶质，同时开启 3 秒【示我璀璨】0 弹药免费连招窗！',
      desc: '瞬步切入踢击并近距点射，施加【变彩】硬控并立即装填 2 枚【可塑晶质】！',
      branches: {
        A: { name: '优雅谢幕', desc: '解除冰冻/禁锢并获 2 秒【不可阻挡】，同时在原地留下延迟引爆的冰晶雷。' },
        B: { name: '破绽截击', desc: '打断精英/Boss 蓄力红圈直削 25% 共振失谐条，并瞬间装满 6 枚【可塑晶质】！' },
      },
    },
    {
      id: 'c_mob_waltz', classId: 'carlotta', cluster: 'defense', tier: 3, maxRank: 5,
      name: '切步华尔兹', icon: '🛡', color: '#a5f3fc',
      category: '防御', tags: ['defense', 'mobility', 'crystal'], lhc: 0.20,
      energyDelta: +20, cd: 9.0, range: 165, mult: 0.75,
      hitbox: { shape: 'dash_nova', range: 165, radius: 85, moveWhileCast: true },
      enhanced: '强化：立即获得 35% 最大生命【晶化屏障】持续 4 秒并解除禁锢/冰冻。',
      desc: '化作冰蓝晶影优雅滑步脱离险境，回复 20 弹药并展开高额【晶化屏障】。',
      branches: {
        A: { name: '寒镜折射', desc: '屏障激活瞬间向周围 4 敌自动射出反击冰棱并施加 4 秒【易伤】。' },
        B: { name: '轻盈步法', desc: '滑步后 4 秒移速 +30%，且接下来 2 次【技艺】技能独立增伤 +18%[x]！' },
      },
    },

    // --- 第 4 层：掌控与阵域技 ---
    {
      id: 'c_mast_theater', classId: 'carlotta', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '入冬叹调·镜箔剧场', icon: '🎭', color: '#38bdf8',
      category: '掌控', tags: ['mastery', 'crystal', 'artifice'], lhc: 0.15,
      energyDelta: +12, crystalDelta: +2, cd: 13.0, range: 280, mult: 0.70,
      hitbox: { shape: 'ring_zone', radius: 175, tick: 0.5, dur: 6.0, moveWhileCast: true },
      enhanced: '强化：展开即装填 +2 晶质并回复 25 灵萃；持续牵引小怪聚拢并叠【霜渐】！',
      desc: '展开持续 6 秒的菱形冰晶剧场，向中心牵引小怪并持续叠加【霜渐】与造成冷凝伤。',
      branches: {
        A: { name: '折射走廊', desc: '你的【实弹】弹道穿过剧场时折射分裂出额外穿透弹丸（+65% 伤害）！' },
        B: { name: '剧场减压', desc: '剧场存在期间，施放所有核心技声痕弹药消耗降低 35%！' },
      },
    },
    {
      id: 'c_mast_closing', classId: 'carlotta', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '致辞·霜晶狙镜', icon: '🎯', color: '#f43f5e',
      category: '掌控', tags: ['mastery', 'ballistic'], lhc: 0.60,
      energyDelta: +15, cd: 11.0, range: 400, mult: 1.45,
      hitbox: { shape: 'projectile', radius: 400, width: 24, moveWhileCast: true },
      enhanced: '强化：优先锁定红名 Boss/词缀精英施加 6 秒【处决焦点】（受暴伤加算 +45% 且施加解离）。',
      desc: '投射莫塔里家族菱形狙镜锁定高价值目标 6 秒，大幅增幅暴击处决伤害并回 15 弹药！',
      branches: {
        A: { name: '镜向标记', desc: '对标记目标每打出 3 次暴击，天降追踪冰矛轰击周围（LHC=0）。' },
        B: { name: '连锁悬赏', desc: '被标记目标死亡时，立即传染给下一名高血敌人并返还 50% 冷却！' },
      },
    },

    // --- 第 5 层：终极技（2 选 1 装栏） ---
    {
      id: 'c_ult_fatal', classId: 'carlotta', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '新浪潮时代·致死以终', icon: '♛', color: '#e11d48',
      category: '终极', tags: ['ultimate', 'ballistic', 'artifice'], lhc: 0.65,
      energyDelta: 0, cd: 24.0, range: 460, mult: 2.25,
      hitbox: { shape: 'line_beam', length: 460, width: 64, moveWhileCast: true },
      enhanced: '强化：展开 8 秒【枪花轮舞】+ 35% 屏障免打断！连射 4 发穿屏狙击【死兆】后轰出终结巨炮【致死以终】！',
      desc: '莫塔里歌剧终幕！进入【枪花轮舞】形态展开晶化大狙，4 发【死兆】铺垫后倾泻穿屏核爆【致死以终】！',
      branches: {
        A: { name: '镜向穿甲', desc: '每发【死兆】必挂【解离】与【易伤】并推进 Boss 8% 踉跄，【致死以终】推进 24% 踉跄！' },
        B: { name: '终幕加冕', desc: '携带【终幕状态】开启时，全段独立增伤 +30%[x] 且最后一发【致死以终】必定暴击！' },
      },
    },
    {
      id: 'c_ult_mirrors', classId: 'carlotta', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '美或死·万镜崩塌', icon: '💠', color: '#38bdf8',
      category: '终极', tags: ['ultimate', 'crystal', 'artifice'], lhc: 0.30,
      energyDelta: 0, cd: 22.0, range: 340, mult: 1.55,
      hitbox: { shape: 'ring_zone', radius: 320, tick: 0.45, dur: 6.0, moveWhileCast: true },
      enhanced: '强化：脱手全屏召唤 6 面巨型晶镜持续 6 秒高频折射冰束，结束瞬间引爆全屏冰晶坍缩！',
      desc: '展开 6 面莫塔里悬浮巨镜封锁战场 6 秒，交错折射穿透激光网并在终结时引爆全屏雪晶核爆！',
      branches: {
        A: { name: '极寒封幕', desc: '展开瞬间冻结周围非 Boss 敌人 2.5 秒，并直接推进 Boss 35% 共振失谐条！' },
        B: { name: '霜晶坍缩', desc: '最终碎裂吞噬全屏【霜渐】，每层使终爆独立增伤 +12%[x]（最高 +120%[x]）！' },
      },
    },
  ];
  const ACTIVE_SKILL_MAP = {};
  ACTIVE_SKILLS.forEach(s => { ACTIVE_SKILL_MAP[s.id] = s; });

  // 第 6 层：终极关键被动（暗黑4 三选一，按职业分流，彻底改变构筑循环）
  const KEYSTONES = [
    {
      id: 'key_bleed_boom', classId: 'rover_thunder', icon: '🩸', name: '关键被动：鲜血狂潮', color: '#f43f5e',
      desc: '【流血爆炸流】你的【流血】可以暴击；击杀流血敌人时引发 140 范围血爆并将流血传染给所有周围怪物！',
    },
    {
      id: 'key_thunder_lord', classId: 'rover_thunder', icon: '⚡', name: '关键被动：苍雷超载', color: '#38bdf8',
      desc: '【感电减CD流】对【感电】敌人暴击时触发苍穹落雷，并立即缩减你所有冷却中技能 0.65 秒冷却！',
    },
    {
      id: 'key_vuln_exec', classId: 'rover_thunder', icon: '✦', name: '关键被动：声痕破界', color: '#fbbf24',
      desc: '【超频核心流】每累计消耗 90 点声痕能量，下一次核心技进化为「共鸣强化版」（必暴击、+60%伤害、强制施加【易伤】）！',
    },
    {
      id: 'c_key_finale', classId: 'carlotta', icon: '♛', name: '关键被动：寂与亡·终幕美学', color: '#e11d48',
      desc: '【致死大狙核爆流】灵萃上限需求降至 100；激活【终幕】后下一次【技艺】/【终极】额外 +30%[x]；若为【致死以终】，终点再爆一次 65% 回响晶爆！',
    },
    {
      id: 'c_key_kaleido', classId: 'carlotta', icon: '💠', name: '关键被动：碎镜万华', color: '#38bdf8',
      desc: '【冰晶多段清屏流】【晶化】技能暴击向周围 3 敌迸射穿透冰片（LHC=0），【霜渐】上限升至 8 层；触发冻结或 Boss 踉跄时立即重置【示我璀璨】与【镜箔剧场】冷却！',
    },
    {
      id: 'c_key_elegance', classId: 'carlotta', icon: '💃', name: '关键被动：致命优雅', color: '#a5f3fc',
      desc: '【走射快枪点杀流】距目标 >140 且 3 秒内使用过机动/闪避时：攻速 +25%（Cap 2）、【实弹】+28%[x]，每第 4 发实弹免费追射 1 次【必要性手段】（LHC=0）！',
    },
  ];
  const KEYSTONE_MAP = {};
  KEYSTONES.forEach(k => { KEYSTONE_MAP[k.id] = k; });

  // ============================================================
  // 24 条纯机制改变型【暗金专属威能】（每职业 12 条，仅红名大 Boss 稀有掉落！）
  // ============================================================
  const ASPECTS = [
    {
      id: 'aspect_twin_dragon', classId: 'rover_thunder', name: '双龙交响之威能', tag: '青龙机制', category: 'offensive',
      primitive: ['tag_inject', 'proc_cast'], color: '#5eead4',
      tagInjections: [{ whenHasAnyTag: ['core'], addTags: ['dragon'] }],
      min: 85, max: 145, unit: '%',
      desc: v => `【标签转嫁】你的所有【核心】技同时获得【青龙】标签（享青龙加成）；并召唤第 2 条青龙，施放核心技时双龙同步喷射 [${v}%] 交叉龙息激光！`,
    },
    {
      id: 'aspect_whirl_blades', classId: 'rover_thunder', name: '剑风乱舞之威能', tag: '核心机制', category: 'offensive',
      primitive: ['tag_inject', 'geometry'], color: '#38bdf8',
      tagInjections: [{ whenHasAnyTag: ['core'], addTags: ['blood'] }],
      min: 55, max: 95, unit: '%',
      desc: v => `【标签转嫁】你的所有【核心】技同时获得【鲜血】标签；施放核心技时向四周射出 6 道穿透星辉飞剑，造成 [${v}%] 伤害并施加【流血】！`,
    },
    {
      id: 'aspect_bleed_detonate', classId: 'rover_thunder', name: '血爆连锁之威能', tag: '流血机制', category: 'offensive',
      primitive: ['proc_cast'], color: '#f43f5e',
      min: 110, max: 185, unit: '%',
      desc: v => `暴击命中【流血】目标时引爆猩红血爆，对 145 范围造成 [${v}%] 伤害并传染流血（ICD 1.2s，LHC=0）。`,
    },
    {
      id: 'aspect_blink_echo', classId: 'rover_thunder', name: '三影千杀之威能', tag: '分身机制', category: 'mobility',
      primitive: ['proc_cast'], color: '#c084fc',
      min: 60, max: 100, unit: '%',
      desc: v => `施放【十步一杀】或闪避时，在原地召唤持续 5 秒的星辉分身，以 [${v}%] 攻击力挥砍并复制核心剑气！`,
    },
    {
      id: 'aspect_shout_vortex', classId: 'rover_thunder', name: '引力坍缩之威能', tag: '聚怪机制', category: 'resource',
      primitive: ['geometry', 'resource_flip'], color: '#4ade80',
      min: 4, max: 8, unit: '点',
      desc: v => `施放【霸王聚怪吼】或【半月旋风斩】在中心生成持续 3.5 秒的声痕黑洞持续吸怪，每吸入 1 只怪回复 [${v}点] 声痕能量！`,
    },
    {
      id: 'aspect_kaitian_auto', classId: 'rover_thunder', name: '鸣渊自鸣之威能', tag: '自动大招', category: 'offensive',
      primitive: ['proc_cast', 'resource_flip'], color: '#fbbf24',
      min: 75, max: 120, unit: '%',
      desc: v => `每累计消耗 110 点声痕能量，自动免费向最近敌人劈出 [${v}%] 威力的【开天鸣渊斩】（ICD 3s，LHC=0）！`,
    },
    {
      id: 'aspect_chain_arc', classId: 'rover_thunder', name: '九霄连锁之威能', tag: '感电机制', category: 'utility',
      primitive: ['tag_inject', 'proc_cast'], color: '#2dd4bf',
      tagInjections: [{ whenHasAnyTag: ['basic'], addTags: ['thunder'] }],
      min: 80, max: 145, unit: '%',
      desc: v => `【标签转嫁】基础技同时获【苍雷】标签；*幸运一击*：命中【感电】敌人至多 65% 概率触发 5 连跳闪电链（[${v}%] 雷伤）并缩减全技能 CD 0.35s！`,
    },
    {
      id: 'aspect_rain_meteor', classId: 'rover_thunder', name: '陨星天降之威能', tag: '陨石机制', category: 'offensive',
      primitive: ['proc_cast'], color: '#fb923c',
      min: 125, max: 210, unit: '%',
      desc: v => `每 3 次施放【核心技】，在目标头顶召唤赤金陨石砸下，造成 [${v}%] 灼烧重击并眩晕 1.4s（Boss 推进 18% 踉跄）！`,
    },
    {
      id: 'aspect_field_follow', classId: 'rover_thunder', name: '随身剑域之威能', tag: '领域机制', category: 'defensive',
      primitive: ['geometry'], color: '#a855f7',
      min: 15, max: 28, unit: '%',
      desc: v => `你的【万刃剑阵】化作随角色移动的护体剑域，存在期间为你提供 [${v}%] 独立减伤并持续切割近身怪群！`,
    },
    {
      id: 'aspect_kill_frenzy', classId: 'rover_thunder', name: '割草狂欢之威能', tag: '连杀机制', category: 'resource',
      primitive: ['resource_flip', 'proc_cast'], color: '#fde047',
      min: 110, max: 185, unit: '%',
      desc: v => `连杀每累计满 12 斩，自动以自身为中心引爆全屏星辉震荡波（[${v}%] 伤害，LHC=0）并瞬间回满声痕能量！`,
    },
    {
      id: 'aspect_shield_nova', classId: 'rover_thunder', name: '圣盾反震之威能', tag: '护盾机制', category: 'defensive',
      primitive: ['geometry'], color: '#e6b35a',
      min: 24, max: 40, unit: '%',
      desc: v => `每 8 秒生成 [${v}%] 最大生命的鎏金屏障（免冰冻/禁锢）；屏障破碎或刷新时震退周围敌人、施加【易伤】并推进 Boss 10% 踉跄！`,
    },
    {
      id: 'aspect_overdrive_cd', classId: 'rover_thunder', name: '超频永动之威能', tag: '终极机制', category: 'utility',
      primitive: ['resource_flip'], color: '#60a5fa',
      min: 35, max: 60, unit: '%',
      desc: v => `每次击杀【词缀精英怪】立即返还终极技 [${v}%] 冷却时间；施放终极技时自动聚拢全屏怪物并施加【易伤】！`,
    },
    {
      id: 'aspect_blood_nova_core', classId: 'rover_thunder', name: '血浪核心之威能', tag: '鲜血强固', category: 'defensive',
      primitive: ['proc_cast', 'barrier'], color: '#f43f5e',
      min: 6, max: 10, unit: '%',
      desc: v => `每第 2 次施放【核心技】引爆猩红血浪（155 范围刷新【流血】）并为你叠加 [${v}%] 最大生命【强固】！`,
    },
    {
      id: 'aspect_thunder_step', classId: 'rover_thunder', name: '雷影瞬步之威能', tag: '雷影机动', category: 'mobility',
      primitive: ['proc_cast'], color: '#38bdf8',
      min: 95, max: 155, unit: '%',
      desc: v => `施放【十步一杀】或闪避时，在位移路径落下 3 道苍穹天雷柱，各造成 [${v}%] 雷伤并施加【感电】！`,
    },
    {
      id: 'aspect_dragon_frenzy', classId: 'rover_thunder', name: '龙魂共鸣之威能', tag: '龙魂回能', category: 'resource',
      primitive: ['resource_flip'], color: '#2dd4bf',
      min: 3, max: 6, unit: '点',
      desc: v => `青龙在场或超频期间，每次暴击为你回复 [${v}点] 声痕能量（ICD 0.5s），并延长龙魂狂暴 0.35 秒！`,
    },
    {
      id: 'aspect_overpower_quake', classId: 'rover_thunder', name: '压制震地之威能', tag: '压制震波', category: 'offensive',
      primitive: ['proc_cast', 'stagger'], color: '#f97316',
      min: 120, max: 190, unit: '%',
      desc: v => `触发【压制】重击时在目标脚下炸裂星渊震波（[${v}%] 伤害，LHC=0），眩晕周围小怪 1.5s 并推进 Boss 16% 踉跄！`,
    },

    // --- 珂莱塔（Carlotta）专属 12 条机制威能 ---
    {
      id: 'c_asp_twin_omen', classId: 'carlotta', name: '死兆双生之威能', tag: '大狙形态', category: 'offensive',
      primitive: ['geometry'], color: '#e11d48',
      min: 45, max: 75, unit: '%',
      desc: v => `【死兆】与【末路见行】额外召唤 2 道交叉晶体副弹道（[${v}%] 伤害）并附带【变彩】减速与踉跄推进！`,
    },
    {
      id: 'c_asp_pierce_art', classId: 'carlotta', name: '晶化穿甲之威能', tag: '解离乘区', category: 'offensive',
      primitive: ['cond_mult'], color: '#38bdf8',
      min: 18, max: 30, unit: '%',
      desc: v => `对同时处于【解离】与【易伤】状态的目标，所有【技艺】技能获得 [${v}%][x] 独立增伤！`,
    },
    {
      id: 'c_asp_dazzle_echo', classId: 'carlotta', name: '璀璨回响之威能', tag: '连带爆破', category: 'offensive',
      primitive: ['proc_cast'], color: '#a5f3fc',
      min: 55, max: 85, unit: '%',
      desc: v => `【示我璀璨】一次性消耗满 6 枚【可塑晶质】时，延迟 0.6 秒原地二次引爆 [${v}%] 冰晶核爆（LHC=0）！`,
    },
    {
      id: 'c_asp_prism_volley', classId: 'carlotta', name: '棱镜连射之威能', tag: '标签转嫁', category: 'offensive',
      primitive: ['tag_inject', 'proc_cast'], color: '#38bdf8',
      tagInjections: [{ whenHasAnyTag: ['ballistic'], addTags: ['crystal'] }],
      min: 60, max: 105, unit: '%',
      desc: v => `【标签转嫁】你的所有【实弹】技能同时获得【晶化】标签；每 3 次实弹射击触发追踪冰晶棱束造成 [${v}%] 伤害！`,
    },
    {
      id: 'c_asp_closing_exec', classId: 'carlotta', name: '绝境致辞之威能', tag: '终极处决', category: 'offensive',
      primitive: ['cond_mult'], color: '#fbbf24',
      min: 20, max: 32, unit: '%',
      desc: v => `对生命低于 45% 或处于共振失谐倒地的敌人，你的【终极】技能获得 [${v}%][x] 独立处决增伤！`,
    },
    {
      id: 'c_asp_crystal_aegis', classId: 'carlotta', name: '晶甲护体之威能', tag: '屏障续航', category: 'defensive',
      primitive: ['barrier'], color: '#5eead4',
      min: 4, max: 7, unit: '%',
      desc: v => `每消耗 1 枚【可塑晶质】叠加 [${v}%] 最大生命晶化屏障（上限 60%），拥有屏障时免疫冰冻与禁锢！`,
    },
    {
      id: 'c_asp_calm_retreat', classId: 'carlotta', name: '冷静后撤之威能', tag: '机动减伤', category: 'defensive',
      primitive: ['dr'], color: '#4ade80',
      min: 16, max: 26, unit: '%',
      desc: v => `施放【机动】技或闪避后 4 秒内获得 [${v}%] 独立减伤，并清除身周 180 范围内一枚精英预警危险圈！`,
    },
    {
      id: 'c_asp_endless_mag', classId: 'carlotta', name: '无限弹匣之威能', tag: '幸运回能', category: 'resource',
      primitive: ['resource_flip'], color: '#38bdf8',
      min: 25, max: 40, unit: '弹',
      desc: v => `*幸运一击*：【技艺】技能命中【解离】目标有至多 25% 概率瞬间回复 [${v}弹] 声痕弹药与 +2 枚晶质！`,
    },
    {
      id: 'c_asp_finale_echo', classId: 'carlotta', name: '终幕回响之威能', tag: '灵萃返还', category: 'resource',
      primitive: ['resource_flip'], color: '#e11d48',
      min: 30, max: 50, unit: '%',
      desc: v => `轰出【致死以终】或【万镜崩塌】后，立即返还 [${v}%] 灵萃进度并瞬间装填 4 枚【可塑晶质】！`,
    },
    {
      id: 'c_asp_dispersion_lock', classId: 'carlotta', name: '变彩定格之威能', tag: '控场破韧', category: 'utility',
      primitive: ['stagger'], color: '#c084fc',
      min: 40, max: 70, unit: '%',
      desc: v => `【暴力美学】与【镜箔剧场】推进 Boss 共振失谐效率提升 [${v}%]，击破 Boss 失谐条瞬间刷新全部非终极 CD！`,
    },
    {
      id: 'c_asp_mobile_curtain', classId: 'carlotta', name: '移动镜幕之威能', tag: '移动领域', category: 'utility',
      primitive: ['geometry'], color: '#7dd3fc',
      min: 15, max: 28, unit: '%',
      desc: v => `你的【入冬叹调·镜箔剧场】改为随角色移动的护体镜幕，场内【霜渐】叠层翻倍并额外提供 [${v}%] 独立减伤！`,
    },
    {
      id: 'c_asp_gun_waltz', classId: 'carlotta', name: '枪舞华尔兹之威能', tag: '走射迅捷', category: 'mobility',
      primitive: ['speed_cd'], color: '#f472b6',
      min: 18, max: 30, unit: '%',
      desc: v => `【枪花轮舞】或机动后 4 秒内移速提升 [${v}%]，闪避冷却缩减 30% 且每次闪避自动装填 +1 枚【可塑晶质】！`,
    },
    {
      id: 'c_asp_shatter_nova', classId: 'carlotta', name: '碎霜连环之威能', tag: '冰爆传染', category: 'offensive',
      primitive: ['proc_cast'], color: '#a5f3fc',
      min: 95, max: 155, unit: '%',
      desc: v => `触发【变彩冻结】或击杀带有【霜渐】的敌人时，引爆 145 范围寒霜新星（[${v}%] 伤害，LHC=0）并向周围传染 2 层霜渐！`,
    },
    {
      id: 'c_asp_prism_laser', classId: 'carlotta', name: '双镜交错之威能', tag: '棱镜增幅', category: 'offensive',
      primitive: ['cond_mult'], color: '#38bdf8',
      min: 25, max: 45, unit: '%',
      desc: v => `场上存在 ≥2 座【冰晶棱镜】时，棱镜攻击进化为高能折射激光，棱镜与【晶化】技能独立增伤 +[${v}%][x]！`,
    },
    {
      id: 'c_asp_opera_encore', classId: 'carlotta', name: '歌剧安可之威能', tag: '晶质返还', category: 'resource',
      primitive: ['resource_flip'], color: '#e11d48',
      min: 30, max: 50, unit: '%',
      desc: v => `【末路见行】或【示我璀璨】打出暴击时有 [${v}%] 概率立即返还 1 枚【可塑晶质】与 +15 点【灵萃】（ICD 1.2s）！`,
    },
    {
      id: 'c_asp_glacio_mark', classId: 'carlotta', name: '霜印穿心之威能', tag: '狙镜追踪', category: 'utility',
      primitive: ['proc_cast'], color: '#f43f5e',
      min: 75, max: 125, unit: '%',
      desc: v => `【致辞·霜晶狙镜】锁定目标期间，每 0.85 秒自动天降追踪冰刃轰击目标（[${v}%] 伤害，LHC=0）并叠加 1 层【霜渐】！`,
    },

    // --- 10 条全职业通用暗黑4经典机制威能（双职业皆可掉落、收录与刻印！） ---
    {
      id: 'u_asp_disobedience', classId: 'all', name: '违抗铁壁之威能', tag: '通用·叠甲', category: 'defensive',
      primitive: ['dr'], color: '#4ade80',
      min: 3, max: 6, unit: '%',
      desc: v => `【全职业通用】每次造成伤害叠加 1 层铁壁（防御力 +[${v}%]，上限 12 层，持续 4 秒），越战越坚不可摧！`,
    },
    {
      id: 'u_asp_edgemaster', classId: 'all', name: '御能大师之威能', tag: '通用·满能增伤', category: 'offensive',
      primitive: ['cond_mult'], color: '#fbbf24',
      min: 16, max: 26, unit: '%',
      desc: v => `【全职业通用】根据施放技能时当前主资源比例，最多获得 +[${v}%][x] 独立增伤（满资源收益最大化）！`,
    },
    {
      id: 'u_asp_expectant', classId: 'all', name: '蓄势待发之威能', tag: '通用·基核联动', category: 'offensive',
      primitive: ['cond_mult'], color: '#fb923c',
      min: 30, max: 45, unit: '%',
      desc: v => `【全职业通用】每次施放【基础技】使下一次【核心技】独立增伤 +12%[x]，最高可叠至 +[${v}%][x]！`,
    },
    {
      id: 'u_asp_conceited', classId: 'all', name: '傲慢屏障之威能', tag: '通用·有盾增伤', category: 'offensive',
      primitive: ['cond_mult'], color: '#5eead4',
      min: 16, max: 26, unit: '%',
      desc: v => `【全职业通用】当你身上存在任意护盾或晶化屏障时，造成的所有伤害获得 +[${v}%][x] 独立增伤！`,
    },
    {
      id: 'u_asp_accelerating', classId: 'all', name: '极速暴走之威能', tag: '通用·暴击攻速', category: 'offensive',
      primitive: ['speed_cd'], color: '#38bdf8',
      min: 18, max: 30, unit: '%',
      desc: v => `【全职业通用】【核心技】打出暴击后，5 秒内机制攻击速度提升 +[${v}%]（入 Cap 2 突破常规攻速上限）！`,
    },
    {
      id: 'u_asp_inner_calm', classId: 'all', name: '心静如水之威能', tag: '通用·站桩独立', category: 'offensive',
      primitive: ['cond_mult'], color: '#fde047',
      min: 18, max: 30, unit: '%',
      desc: v => `【全职业通用】站立原地输出每秒独立增伤 +8%[x]，最高 +[${v}%][x]（移动后仍缓冲保留 1.5 秒）！`,
    },
    {
      id: 'u_asp_might', classId: 'all', name: '坚毅猛击之威能', tag: '通用·基础减伤', category: 'defensive',
      primitive: ['dr'], color: '#4ade80',
      min: 16, max: 24, unit: '%',
      desc: v => `【全职业通用】每次施放【基础技】后 5 秒内获得 [${v}%] 独立伤害减免（严格乘算递减）！`,
    },
    {
      id: 'u_asp_shared_misery', classId: 'all', name: '灾厄传染之威能', tag: '通用·异常扩散', category: 'utility',
      primitive: ['proc_cast'], color: '#c084fc',
      min: 35, max: 55, unit: '%',
      desc: v => `【全职业通用】*幸运一击*：命中带异常状态的敌人有 [${v}%] 概率将【易伤/流血/感电/解离/霜渐】扩散给周围 165 内全部敌人（ICD 1.5s）！`,
    },
    {
      id: 'u_asp_ghostwalker', classId: 'all', name: '幽灵疾步之威能', tag: '通用·疾步星痕', category: 'mobility',
      primitive: ['speed_cd'], color: '#a5f3fc',
      min: 22, max: 35, unit: '%',
      desc: v => `【全职业通用】处于【不可阻挡】或闪避后 4 秒内移速 +[${v}%]，且闪避瞬间震退近身小怪并施加【易伤】！`,
    },
    {
      id: 'u_asp_umbral', classId: 'all', name: '暗影回响之威能', tag: '通用·控场回能', category: 'resource',
      primitive: ['resource_flip'], color: '#818cf8',
      min: 6, max: 12, unit: '点',
      desc: v => `【全职业通用】每次对敌人施加硬控或推进 Boss 共振失谐条时，立即回复 [${v}点] 主资源（ICD 0.5s）！`,
    },
  ];
  const ASPECT_MAP = {};
  ASPECTS.forEach(a => { ASPECT_MAP[a.id] = a; });

  // 红名 Boss 专属职业传世暗金（双职业共 12 件，严格 100% 仅由红名大 Boss 稀有掉落，彻底改写 BD！）
  const SIGNATURE_UNIQUES = {
    rover_thunder: [
      {
        id: 'uniq_thunder_blade', name: '苍渊鸣雷古剑', slot: 'weapon', color: '#38bdf8',
        tagInjections: [{ whenHasAnyTag: ['star', 'blood'], addTags: ['thunder'] }],
        min: 90, max: 150, unit: '%',
        desc: v => `【传世暗金·标签转嫁】将全部【星辉】与【鲜血】技能注入【苍雷】标签；暴击命中【感电】目标时劈落连锁苍雷剑光（[${v}%] 伤害，ICD 1.2s，LHC=0）！`,
      },
      {
        id: 'uniq_dragon_crown', name: '太古青龙星冕', slot: 'helmet', color: '#2dd4bf',
        min: 14, max: 22, unit: '%',
        desc: v => `【传世暗金·龙皇御令】青龙在场时全技能额外获得 +[${v}%][x] 独立增伤（献祭独狼流同样全额生效！），且【苍龙共鸣解放】持续时间延长 3 秒！`,
      },
      {
        id: 'uniq_blood_plate', name: '赤月不灭神铠', slot: 'armor', color: '#f43f5e',
        min: 25, max: 40, unit: '%',
        desc: v => `【传世暗金·强固血爆】【强固】态减伤由 15% 升至 24%；每 5 秒将自身强固值的 [${v}%] 引爆为 170 范围猩红冲击波并施加 4 秒【流血】！`,
      },
      {
        id: 'uniq_star_pendant', name: '鸣渊星轨吊坠', slot: 'neck', color: '#fbbf24',
        min: 24, max: 38, unit: '%',
        desc: v => `【传世暗金·开天处决】【开天鸣渊斩】与【烈火重劈】必定施加【易伤】；对生命 <45% 或共振失谐倒地敌人独立增伤 +[${v}%][x]！`,
      },
      {
        id: 'uniq_paralyze_band', name: '沙城太古麻痹神戒', slot: 'ringL', color: '#5eead4',
        min: 45, max: 75, unit: '%',
        desc: v => `【传世暗金·破韧回响】所有攻击推进 Boss 共振失谐效率提升 +[${v}%]；击破 Boss 失谐条瞬间回满声痕能量并立即刷新【开天鸣渊斩】冷却！`,
      },
      {
        id: 'uniq_overlord_bracer', name: '霸王裂空护腕', slot: 'wristR', color: '#fb923c',
        min: 4, max: 6, unit: '%',
        desc: v => `【传世暗金·霸意压制】每次【基础技】叠 1 层霸意（上限 8 层），下一次【核心技】清空层数，每层 +[${v}%][x] 独立增伤，满 8 层必定触发【压制】！`,
      },
    ],
    carlotta: [
      {
        id: 'uniq_last_dance', name: '死与舞', slot: 'weapon', color: '#e11d48',
        tagInjections: [{ whenHasAnyTag: ['crystal', 'ballistic'], addTags: ['artifice'] }],
        min: 22, max: 36, unit: '%',
        desc: v => `【传世暗金·标签转嫁】将你的全部【晶化】与【实弹】技能同时注入【技艺】标签；施放【暴力美学】或【致死以终】后 6 秒内，【技艺】技能独立增伤 +[${v}%][x]！`,
      },
      {
        id: 'uniq_mirror_crown', name: '镜向箔礼冠', slot: 'helmet', color: '#38bdf8',
        min: 70, max: 110, unit: '%',
        desc: v => `【传世暗金·形态压缩】【死兆】由 4 发压缩为 2 发超载双联狙击（单发伤害 ×2.5，总伤 +25%）；且每次打满灵萃激活【终幕】时自动免费射 1 发 [${v}%] 威力【死兆】（ICD 4s，LHC=0）！`,
      },
      {
        id: 'uniq_crystal_gown', name: '莫塔里晶心裙', slot: 'armor', color: '#a5f3fc',
        min: 5, max: 8, unit: '%',
        desc: v => `【传世暗金·公转棱镜】【冰晶棱镜】上限 +2 且改为绕身公转悬浮；每座棱镜提供 [${v}%] 独立减伤，受到致命伤时碎裂 1 座棱镜抵挡致死并震退周围敌人（ICD 35s）！`,
      },
      {
        id: 'uniq_crimson_signet', name: '莫塔里猩红印戒', slot: 'ringL', color: '#f43f5e',
        min: 18, max: 28, unit: '%',
        desc: v => `【传世暗金·解离蔓延】施加【解离】时自动蔓延至周围 140 范围内所有敌人；对同时带有【解离】与【霜渐】的目标暴击独立增伤 +[${v}%][x]！`,
      },
      {
        id: 'uniq_prism_pendant', name: '拉古那折射吊坠', slot: 'neck', color: '#38bdf8',
        min: 80, max: 130, unit: '%',
        desc: v => `【传世暗金·折射晶矛】施放【核心】或【掌控】技能时，额外向随机敌人射出追踪折射晶矛造成 [${v}%] 伤害并叠加 2 层【霜渐】（ICD 0.8s，LHC=0）！`,
      },
      {
        id: 'uniq_silver_cuff', name: '镀色银匣护腕', slot: 'wristR', color: '#e8f4ff',
        min: 20, max: 35, unit: '%',
        desc: v => `【传世暗金·扩容弹匣】【可塑晶质】上限由 6 枚扩容至 8 枚！且消耗晶质转化【灵萃】的效率额外提升 +[${v}%]！`,
      },
    ],
  };
  const SIGNATURE_UNIQUE_MAP = {};
  Object.keys(SIGNATURE_UNIQUES).forEach(cid => {
    SIGNATURE_UNIQUES[cid].forEach(u => { SIGNATURE_UNIQUE_MAP[u.id] = u; });
  });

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
      { id: 'none',    name: '原版默认发型',   tier: 1, color: '#232a32', desc: '展示角色官方原版经典造型' },
      { id: 'circlet', name: '星纹战额环',     tier: 2, color: '#38bdf8', desc: '苍蓝微光发带额饰' },
      { id: 'horn',    name: '苍雷龙角冠',     tier: 5, color: '#5eead4', desc: '晶莹青龙双角战冠' },
      { id: 'crimson', name: '赤月血晶冕',     tier: 6, color: '#f43f5e', desc: '悬浮猩红星晶王冕' },
      { id: 'halo',    name: '至尊鎏金神环',   tier: 7, color: '#fbbf24', desc: '脑后旋转的鸣潮鎏金声痕光环' },
    ],
    cape: [
      { id: 'scarf_crimson', name: '朱砂围巾',     tier: 1, color: '#d62848', desc: '落霞同款飘逸朱砂长围巾' },
      { id: 'scarf_teal',    name: '苍雷围巾',     tier: 1, color: '#2dd4bf', desc: '共鸣流光青碧围巾' },
      { id: 'cape_gold',     name: '鎏金贵族披风', tier: 1, color: '#c89b4b', desc: '深纹鎏金礼服披风' },
      { id: 'cape_frost',    name: '初雪寒月披风', tier: 1, color: '#38bdf8', desc: '黎那汐塔寒霜披风' },
      { id: 'wing_thunder',  name: '苍雷晶翼',     tier: 1, color: '#5eead4', desc: '高频声痕结晶双翼' },
      { id: 'wing_crimson',  name: '赤霄血焰翼',   tier: 1, color: '#e11d48', desc: '莫塔里绯红晶焰双翼' },
      { id: 'none',          name: '隐去披风',     tier: 1, color: '#64748b', desc: '纯净展现服装背部剪裁' },
    ],
    hair: [
      { id: 'default', name: '原版发色', tier: 1, color: '#e2e8f0', desc: '官方原版经典发色（漂泊者黑 / 珂莱塔银白）' },
      { id: 'frost',   name: '初雪霜银', tier: 1, color: '#bae6fd', desc: '清冷初雪霜色发泽' },
      { id: 'rose',    name: '欧泊樱辉', tier: 1, color: '#fbcfe8', desc: '淡淡欧泊晶彩发泽' },
      { id: 'crimson', name: '暗夜绯棕', tier: 1, color: '#881337', desc: '深邃暗夜酒红发泽' },
    ],
    presets: [
      { id: 'canon',   name: '原版经典', weapon: 'iron',     armor: 'novice',  helmet: 'none',    cape: 'auto',          hair: 'default' },
      { id: 'snow',    name: '落霞初雪', weapon: 'crescent', armor: 'woma',    helmet: 'circlet', cape: 'scarf_crimson', hair: 'default' },
      { id: 'crimson', name: '赤霄盛装', weapon: 'twinblade',armor: 'chiyue',  helmet: 'crimson', cape: 'wing_crimson',  hair: 'default' },
      { id: 'thunder', name: '苍雷龙域', weapon: 'tulong',   armor: 'thunder', helmet: 'horn',    cape: 'wing_thunder',  hair: 'frost'   },
      { id: 'gold',    name: '寒月鎏金', weapon: 'kaitian',  armor: 'emperor', helmet: 'halo',    cape: 'cape_gold',     hair: 'default' },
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
      eliteTpl: { name: '半兽狂战士', hp: 780, atk: 28, def: 10, exp: 185, gold: 140, ore: 4, speed: 74, radius: 26 },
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
    FRAMEWORK_VERSION,
    TAG_LABELS,
    ASPECT_CATEGORIES,
    STATUS_DEFS,
    DRAGON_SPECS,
    CARLOTTA_SPECS,
    CLASSES,
    CLASS_MAP,
    RARITIES,
    SLOTS,
    SLOT_MAP,
    SETS,
    TIER_ITEMS,
    CLASS_TIER_NAMES,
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
    SIGNATURE_UNIQUES,
    SIGNATURE_UNIQUE_MAP,
    ELITE_AFFIXES,
    ELITE_AFFIX_KEYS,
    SPECIAL_EFFECTS,
    APPEARANCES,
    MAPS,
    MAP_BY_ID,
    expForLevel,
  };
})(window);
