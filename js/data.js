// ============================================================
// 鸣潮·传奇：鸣渊共鸣 v5.0 — 100%《鸣潮》原版中文世界观 × 暗黑4 2.0+ 数据驱动底座
// （9 大鸣潮生态地图 / 40 种官方残象与红名 Boss / 10 套原版合鸣套装 / 纯正珂莱塔与漂泊者机制）
// ============================================================
(function (global) {
  'use strict';

  const FRAMEWORK_VERSION = 5;

  // 正交技能标签中英展示字典（层级轴 × 派系轴）
  const TAG_LABELS = {
    basic:     { name: '基础', color: '#94a3b8' },
    core:      { name: '核心', color: '#38bdf8' },
    defense:   { name: '防御', color: '#4ade80' },
    mobility:  { name: '机动', color: '#38bdf8' },
    mastery:   { name: '掌控', color: '#c084fc' },
    ultimate:  { name: '终极', color: '#fbbf24' },
    thunder:   { name: '导电', color: '#38bdf8' },
    blood:     { name: '湮灭', color: '#f43f5e' },
    star:      { name: '衍射', color: '#fbbf24' },
    dragon:    { name: '声骸', color: '#2dd4bf' },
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

  // 统一异常状态注册表
  const STATUS_DEFS = {
    bleed:           { id: 'bleed',           name: '湮灭蚀伤', icon: '🩸', color: '#f43f5e', isDot: true,  maxStacks: 1 },
    shock:           { id: 'shock',           name: '感电',     icon: '⚡', color: '#38bdf8', isDot: false, maxStacks: 1 },
    vulnerable:      { id: 'vulnerable',      name: '易伤',     icon: '✦',  color: '#c084fc', isDot: false, maxStacks: 1, baseMult: 1.25 },
    dissolution:     { id: 'dissolution',     name: '解离',     icon: '◈',  color: '#7dd3fc', isDot: false, maxStacks: 1, ignoreDef: 0.18 },
    glacio_chafe:    { id: 'glacio_chafe',    name: '霜渐效应', icon: '❄',  color: '#38bdf8', isDot: false, maxStacks: 6 },
    spectro_frazzle: { id: 'spectro_frazzle', name: '光噪效应', icon: '☀',  color: '#fde047', isDot: true,  maxStacks: 10 },
    havoc_bane:      { id: 'havoc_bane',      name: '虚湮效应', icon: '✿',  color: '#e11d48', isDot: false, maxStacks: 6 },
    fusion_burst:    { id: 'fusion_burst',    name: '聚爆效应', icon: '🔥', color: '#fb923c', isDot: false, maxStacks: 10 },
    tune_strain:     { id: 'tune_strain',     name: '集谐干涉', icon: '◎',  color: '#f472b6', isDot: false, maxStacks: 1 },
  };

  // 漂泊者职业专精：声骸灵契（3 阶 × 岁主游龙协战 vs 独鸣剑意献祭）
  const DRAGON_SPECS = [
    {
      tier: 1, reqLv: 10, name: '第一共鸣 · 游龙同频',
      A: { id: 'dragon_inherit',  name: '协战·岁主游龙', color: '#2dd4bf', desc: '共鸣游龙声骸 100% 继承本体暴击/攻速/状态增伤；游龙每第 6 击引爆范围鸣雷核爆（LHC=0）。' },
      B: { id: 'sac_blade',       name: '独鸣·断空剑意', color: '#fbbf24', sacrificeDragon: true, desc: '收起协战声骸：自身暴击几率 +8%，全部【核心】与【衍射】技能独立增伤 +18%[x]！' },
    },
    {
      tier: 2, reqLv: 25, name: '第二共鸣 · 声痕节律',
      A: { id: 'dragon_siphon',   name: '协战·汲能龙息', color: '#38bdf8', desc: '共鸣游龙每次命中额外为你回复 5 点共鸣能量，并使目标【感电】与【易伤】延长 1.5 秒。' },
      B: { id: 'sac_tempo',       name: '独鸣·疾风迅刀', color: '#c084fc', sacrificeDragon: true, desc: '收起协战声骸：冷却缩减 +10%（乘算）、机制攻速 +12%（Cap 2）、幸运一击几率 +20%！' },
    },
    {
      tier: 3, reqLv: 45, name: '第三共鸣 · 护体灵障',
      A: { id: 'dragon_aegis',    name: '协战·龙鳞护主', color: '#4ade80', desc: '游龙在场时常驻分摊 20% 伤害（独立乘算 DR），每 7 秒自动赋予 18% 最大生命共鸣护盾。' },
      B: { id: 'sac_fortify',     name: '独鸣·霸体强固', color: '#f43f5e', sacrificeDragon: true, desc: '收起协战声骸：攻击命中叠加【强固】；处于强固态时减伤 +15% 且健康（≥80%HP）独立增伤 +16%[x]！' },
    },
  ];

  // 珂莱塔职业专精：莫塔里技艺 · 晶质改装（100% 纯原版枪斗/晶簇/解离机制，无虚构棱镜塔！）
  const CARLOTTA_SPECS = [
    {
      tier: 1, reqLv: 10, name: '第一改装 · 欧泊弹匣',
      A: { id: 'opal_burst',   name: '晶簇·自动迸射', color: '#38bdf8', desc: '每消耗 3 枚【可塑晶质】立即向周围 2 名敌人自动迸射追踪欧泊晶簇（100% 继承面板暴击与增伤，LHC=0）。' },
      B: { id: 'sac_silver',   name: '实弹·纯银膛线', color: '#e11d48', desc: '强化双枪实弹膛压：声痕弹药上限 +30，【实弹】技能暴击几率 +10%，幸运一击几率 +20%！' },
    },
    {
      tier: 2, reqLv: 25, name: '第二改装 · 解离雕琢',
      A: { id: 'chafe_bloom',  name: '晶簇·变彩极寒', color: '#a5f3fc', desc: '欧泊晶簇与【晶化】技能额外叠 1 层【霜渐】，叠满 6 层引爆【变彩冻结】（2 秒硬控 + 高额 Boss 失谐）！' },
      B: { id: 'sac_dissolve', name: '解构·绝对解离', color: '#f43f5e', desc: '【解离】无视防御由 18% 升至 28%，对已【解离】目标暴击独立增伤 +15%[x]！' },
    },
    {
      tier: 3, reqLv: 45, name: '第三改装 · 终幕礼赞',
      A: { id: 'finale_volley', name: '终幕·晶幕齐射', color: '#38bdf8', desc: '打满【灵萃】激活【终幕】瞬间，立即展开 22% 最大生命晶化屏障并向 3 敌齐射高能冰晶穿甲弹！' },
      B: { id: 'sac_execute',   name: '终幕·末路处决', color: '#fbbf24', desc: '激活【终幕】后下一次【技艺】/【终极】对生命 <40% 或共振失谐敌人独立增伤 +30%[x]！' },
    },
  ];

  // 声明式多职业注册表
  const CLASSES = [
    {
      id: 'rover_thunder',
      name: '漂泊者',
      title: '鸣渊共鸣者 · 迅刀游龙',
      archetype: '近战迅刀 · 声骸协战 / 独鸣双修',
      element: 'spectro',
      elementLabel: '衍射 · 鸣雷',
      defaultSkill: 'basic_slash',
      portrait: 'assets/avatar_rover.png',
      card: 'assets/rover_card.jpg',
      emblem: 'assets/dragon_emblem.jpg',
      ultCutin: null,
      primaryResource: { id: 'energy', name: '共鸣能量', max: 100, regenPerSec: 0 },
      secondaryResources: [],
      stances: null,
      tagAxes: {
        tier: ['basic', 'core', 'defense', 'mastery', 'ultimate'],
        school: ['star', 'thunder', 'blood', 'dragon'],
      },
      visualProfile: {
        palette: { primary: '#5eead4', secondary: '#38bdf8', accent: '#fbbf24', dark: '#0f141d' },
      },
      specSystem: { name: '声骸灵契（协战 / 独鸣）', icon: '🐉', sacrificeLabel: '协战游龙', tiers: DRAGON_SPECS },
      highlights: [
        '辨音斩 + 旋音破阵聚怪割草，激昂斩裂引爆高额共鸣重伤',
        '声骸灵契：可召唤岁主共鸣游龙 100% 继承协战，或切换独鸣剑意',
        '时滞·定格星阵随身控场 + 共鸣解放【回响之音·破空】横扫战局',
      ],
    },
    {
      id: 'carlotta',
      name: '珂莱塔',
      title: '莫塔里枪花 · 冰晶解离师',
      archetype: '中远程双铳 · 解构重塑 / 致死大狙',
      element: 'glacio',
      elementLabel: '冷凝 · 冰晶',
      defaultSkill: 'c_basic_silent',
      portrait: 'assets/avatar_carlotta.png',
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
      specSystem: { name: '莫塔里技艺 · 晶质改装', icon: '💎', sacrificeLabel: '欧泊晶簇', tiers: CARLOTTA_SPECS },
      highlights: [
        '100% 还原原版连招轴：装填 6【可塑晶质】→ 倾泻转 120【灵萃】→【末路见行】刷全 CD',
        '【暴力美学】贴身定身【变彩】→ 3 秒 0 弹药滞空衔接【示我璀璨】漫天晶簇雨',
        '共鸣解放【新浪潮时代·致死以终】4 发穿屏【死兆】积【镜向箔】+ 终结巨狙核爆',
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
    { key: 'helmet',  name: '头饰', icon: '⛑', mainStat: 'hp'  },
    { key: 'armor',   name: '礼装', icon: '🛡', mainStat: 'def' },
    { key: 'neck',    name: '声骸链', icon: '◈', mainStat: 'atk' },
    { key: 'wristL',  name: '左腕', icon: '◎', mainStat: 'def' },
    { key: 'wristR',  name: '右腕', icon: '◎', mainStat: 'atk' },
    { key: 'ringL',   name: '左戒', icon: '◇', mainStat: 'atk' },
    { key: 'ringR',   name: '右戒', icon: '◇', mainStat: 'hp'  },
  ];
  const SLOT_MAP = {};
  SLOTS.forEach(s => { SLOT_MAP[s.key] = s; });

  // 10 套《鸣潮》官方声骸合鸣套装（2/4/6 件羁绊）
  const SETS = {
    qingyun: {
      id: 'qingyun', name: '轻云出月', tier: 2, color: '#94a3b8',
      bonuses: {
        2: { desc: '攻击 +8%，生命 +10%', atkPct: 0.08, hpPct: 0.10 },
        4: { desc: '暴击率 +6%，攻击吸血 +2%', critRate: 0.06, lifesteal: 0.02 },
        6: { desc: '共鸣产能量 +20%，攻速 +10%', energyGain: 0.20, atkSpd: 0.10 },
      },
    },
    linglie: {
      id: 'linglie', name: '凌冽决断之心', tier: 3, color: '#38bdf8',
      bonuses: {
        2: { desc: '暴击率 +8%，资源消耗降低 +10%', critRate: 0.08, resourceCostRed: 0.10 },
        4: { desc: '暴击伤害 +35%，幸运一击 +15%', critDmg: 0.35, luckyHit: 0.15 },
        6: { desc: '技能伤害 +24%，状态增伤 +28%，移速 +12%', skillDmg: 0.24, statusDmg: 0.28, moveSpd: 0.12 },
      },
    },
    fuxing: {
      id: 'fuxing', name: '浮星祛暗', tier: 4, color: '#fde047',
      bonuses: {
        2: { desc: '攻击 +12%，防御 +14%', atkPct: 0.12, defPct: 0.14 },
        4: { desc: '暴击伤害 +25%，攻击吸血 +3%', critDmg: 0.25, lifesteal: 0.03 },
        6: { desc: '技能伤害 +18%，冷却缩减 +8%', skillDmg: 0.18, cdr: 0.08 },
      },
    },
    rongshan: {
      id: 'rongshan', name: '熔山裂谷', tier: 5, color: '#fb923c',
      bonuses: {
        2: { desc: '攻击 +16%，生命 +18%', atkPct: 0.16, hpPct: 0.18 },
        4: { desc: '暴击率 +10%，攻击吸血 +4.5%', critRate: 0.10, lifesteal: 0.045 },
        6: { desc: '异常与易伤增效 +25%，攻速 +15%', statusDmg: 0.25, atkSpd: 0.15 },
      },
    },
    ningye: {
      id: 'ningye', name: '凝夜白霜', tier: 5, color: '#a5f3fc',
      bonuses: {
        2: { desc: '攻击 +18%，冷却缩减 +10%', atkPct: 0.18, cdr: 0.10 },
        4: { desc: '对精英/Boss增伤 +22%，资源上限 +20', bossDmgPct: 0.22, maxEnergyFlat: 20 },
        6: { desc: '暴击伤害 +55%，伤害减免 +12%，技能伤害 +30%', critDmg: 0.55, drPct: 0.12, skillDmg: 0.30 },
      },
    },
    chekong: {
      id: 'chekong', name: '彻空冥雷', tier: 6, color: '#c084fc',
      bonuses: {
        2: { desc: '攻击 +22%，声骸游龙伤害 +35%', atkPct: 0.22, dragonPct: 0.35 },
        4: { desc: '暴击伤害 +40%，冷却缩减 +10%', critDmg: 0.40, cdr: 0.10 },
        6: { desc: '技能伤害 +26%，共鸣产能量 +30%', skillDmg: 0.26, energyGain: 0.30 },
      },
    },
    chenri: {
      id: 'chenri', name: '沉日劫明', tier: 7, color: '#f43f5e',
      bonuses: {
        2: { desc: '攻击 +28%，防御 +24%', atkPct: 0.28, defPct: 0.24 },
        4: { desc: '暴击率 +14%，暴击伤害 +55%', critRate: 0.14, critDmg: 0.55 },
        6: { desc: '攻击吸血 +7%，对精英/Boss增伤 +22%', lifesteal: 0.07, bossDmgPct: 0.22 },
      },
    },
    gaotian: {
      id: 'gaotian', name: '高天共奏之曲', tier: 7, color: '#38bdf8',
      bonuses: {
        2: { desc: '攻击 +26%，幸运一击 +18%', atkPct: 0.26, luckyHit: 0.18 },
        4: { desc: '压制增伤 +45%，伤害减免 +10%', overpowerDmg: 0.45, drPct: 0.10 },
        6: { desc: '技能伤害 +36%，冷却缩减 +12%，对Boss增伤 +26%', skillDmg: 0.36, cdr: 0.12, bossDmgPct: 0.26 },
      },
    },
    xiaogu: {
      id: 'xiaogu', name: '啸谷长风', tier: 8, color: '#5eead4',
      bonuses: {
        2: { desc: '全属性 +32%，冷却缩减 +12%', atkPct: 0.32, hpPct: 0.32, defPct: 0.32, cdr: 0.12 },
        4: { desc: '攻速 +22%，攻击吸血 +8%', atkSpd: 0.22, lifesteal: 0.08 },
        6: { desc: '技能伤害 +40%，声骸伤害 +60%，异常增效 +35%', skillDmg: 0.40, dragonPct: 0.60, statusDmg: 0.35 },
      },
    },
    wuwei: {
      id: 'wuwei', name: '无惧浪涛之勇', tier: 8, color: '#fbbf24',
      bonuses: {
        2: { desc: '全属性 +30%，资源消耗降低 +15%', atkPct: 0.30, hpPct: 0.30, defPct: 0.30, resourceCostRed: 0.15 },
        4: { desc: '暴击率 +14%，伤害减免 +14%，资源上限 +25', critRate: 0.14, drPct: 0.14, maxEnergyFlat: 25 },
        6: { desc: '技能伤害 +45%，对Boss增伤 +32%，幸运一击 +25%', skillDmg: 0.45, bossDmgPct: 0.32, luckyHit: 0.25 },
      },
    },
  };

  // 珂莱塔（《鸣潮》官方佩枪 + 拉古那/莫塔里礼装）T1~T8 命名池
  const CLASS_TIER_NAMES = {
    carlotta: [
      null,
      { setPool: [null], weapon: ['教学佩枪', '原初佩枪·穿林', '源能佩枪·测叁'], helmet: ['绯红丝绒发带', '素银花饰发卡'], armor: ['莫塔里日常洋装', '白褶修身礼服'], neck: ['拉古那银链', '欧泊微光吊坠'], wristL: ['蕾丝左护腕', '素银袖扣'], wristR: ['准星右护腕', '精工扳机套'], ringL: ['蓝晶家徽戒', '素银指环'], ringR: ['初雪微光戒', '白银冷戒'] },
      { setPool: ['qingyun', 'linglie'], weapon: ['戍关佩枪·平云', '远行者佩枪·洞察', '暗夜佩枪·暗星'], helmet: ['青花绯缎发带', '蓝晶礼帽'], armor: ['绯红滚边短礼装', '拉古那夜礼裙'], neck: ['冷晶吊坠', '莫塔里家徽链'], wristL: ['冰纹左护腕', '霜花护袖'], wristR: ['精密右护腕', '弹匣快装镯'], ringL: ['冰晶瞄准戒', '莫塔里左印戒'], ringR: ['冷银护心戒', '霜雾星戒'] },
      { setPool: ['linglie', 'qingyun'], weapon: ['穿击枪-26型', '悖论喷流', '华彩乐段'], helmet: ['欧泊荆棘发饰', '冰棱贵族冠'], armor: ['莫塔里晚礼战裙', '绯青丝绒短披'], neck: ['欧泊棱晶链', '莫塔里冰心坠'], wristL: ['霜晶左镯', '晶面护腕'], wristR: ['极速装填右镯', '银翼扳机护手'], ringL: ['解离印记戒', '青蓝家徽戒'], ringR: ['华尔兹灵戒', '碎冰星环'] },
      { setPool: ['linglie', 'fuxing'], weapon: ['无眠烈火', '风流的寓言诗', '虚饰的华尔兹'], helmet: ['拉古那歌剧冠', '暗金蓝晶饰'], armor: ['绯红高腰战礼裙', '欧泊镶嵌华服'], neck: ['终幕前奏吊坠', '黎那汐塔星痕链'], wristL: ['镀色银左镯', '寒霜护腕'], wristR: ['致命优雅右镯', '晶碎护手'], ringL: ['处决焦点戒', '猩红宝石戒'], ringR: ['冰晶屏障戒', '莫塔里右印戒'] },
      { setPool: ['ningye', 'rongshan'], weapon: ['飞逝', '停驻之烟', '奔雷·冰棱改'], helmet: ['极寒咏叹调冠', '绯钻礼冠'], armor: ['咏叹回廊礼长裙', '绯红碎钻战衣'], neck: ['入冬叹调项链', '霜晶欧泊链'], wristL: ['咏叹左护腕', '冰翼袖镯'], wristR: ['连射右护腕', '霜刃护手'], ringL: ['变彩晶笼戒', '猩红终幕戒'], ringR: ['冰心守望戒', '霜华共鸣戒'] },
      { setPool: ['ningye', 'chekong'], weapon: ['停驻之烟·超频', '林间的咏叹调', '溢彩荧辉'], helmet: ['镜向箔星晶冠', '寒霜女王冕'], armor: ['莫塔里晶彩华服', '绯羽战礼裙'], neck: ['拉古那礼赞链', '欧泊至尊坠'], wristL: ['晶簇左镯', '碎霜护腕'], wristR: ['超载弹匣右镯', '星晶护手'], ringL: ['绝境致辞戒', '解离破甲戒'], ringR: ['寒霜不朽戒', '晶心护身戒'] },
      { setPool: ['gaotian', 'chenri'], weapon: ['死与舞·初鸣', '光影双生', '永远的启明星'], helmet: ['终幕加冕神冠', '星辉冰晶冕'], armor: ['黎那汐塔圣礼裙', '绯钻星穹礼甲'], neck: ['高天共奏吊坠', '终幕星轨链'], wristL: ['星渊晶质左镯', '裂空护袖'], wristR: ['终幕装填右镯', '致命星腕'], ringL: ['寂与亡星戒', '破界解离戒'], ringR: ['不灭晶盾戒', '星穹霜戒'] },
      { setPool: ['wuwei', 'gaotian'], weapon: ['死与舞·致死终幕', '宙算仪轨·双铳', '拉古那皇权晶铳'], helmet: ['永恒冰晶帝冕', '莫塔里至尊皇冠'], armor: ['永恒歌剧神圣裙', '星穹绯红帝袍'], neck: ['永恒终幕声痕链', '苍穹欧泊神坠'], wristL: ['帝王冰棱左镯', '永恒晶簇护腕'], wristR: ['帝王终幕右镯', '破界连射护手'], ringL: ['至尊处决神戒', '永恒解离印戒'], ringR: ['至尊不朽晶戒', '星穹复苏戒'] },
    ],
  };

  // 漂泊者（《鸣潮》官方迅刀/长刃 + 瑝珑/黑海岸/乘霄山/黎那汐塔装束）T1~T8 命名池
  const TIER_ITEMS = [
    null,
    {
      tier: 1, reqLv: 1, setId: null, atk: 12, def: 6, hp: 90,
      names: {
        weapon: ['教学迅刀', '原初迅刀·鸣雨', '源能迅刀·测贰'], helmet: ['今州戍卫额带', '黑银声痕发扣'],
        armor: ['漂泊玄黑短外套', '今州夜行风衣'], neck: ['瑝珑入门声骸链', '微光星痕坠'],
        wristL: ['玄布绷带左腕', '轻钢护腕'], wristR: ['战术右护腕', '黑石剑手环'],
        ringL: ['青铜声痕戒', '瑝珑铁戒'], ringR: ['微光指环', '中曲石戒'],
      },
    },
    {
      tier: 2, reqLv: 10, setId: 'qingyun', atk: 28, def: 14, hp: 210,
      names: {
        weapon: ['戍关迅刀·镇海', '远行者迅刀·旅迹', '暗夜迅刀·黑闪'], helmet: ['轻云护额', '今州青铁冠'],
        armor: ['轻云出月战衣', '夜归军轻甲'], neck: ['轻云共鸣链', '中曲信标坠'],
        wristL: ['夜归左护腕', '轻云护袖'], wristR: ['夜归右护腕', '迅刀剑腕'],
        ringL: ['轻云战戒', '今州印戒'], ringR: ['出月灵戒', '白银护心戒'],
      },
    },
    {
      tier: 3, reqLv: 20, setId: 'qingyun', atk: 58, def: 28, hp: 440,
      names: {
        weapon: ['瞬斩刀-18型', '今州守望', '西升'], helmet: ['怨鸟泽玄冠', '苍青声痕盔'],
        armor: ['虎口矿渊重装', '今州边庭风衣'], neck: ['哀声共鸣链', '疾风声痕链'],
        wristL: ['戍关左护镯', '苍青护腕'], wristR: ['戍关右护镯', '鸣雷剑手'],
        ringL: ['边庭力量戒', '声骸频段戒'], ringR: ['幽潭灵戒', '星轨复苏环'],
      },
    },
    {
      tier: 4, reqLv: 32, setId: 'fuxing', atk: 112, def: 54, hp: 880,
      names: {
        weapon: ['行进序曲', '不归孤军', '飞景'], helmet: ['浮星祛暗冠', '鎏金声痕冕'],
        armor: ['浮星御暗长袍', '归墟星辉战甲'], neck: ['浮星吊坠', '黑海岸信标链'],
        wristL: ['浮星左护腕', '鎏金左腕'], wristR: ['浮星右护腕', '鎏金剑手'],
        ringL: ['祛暗星戒', '时滞印戒'], ringR: ['浮星护身戒', '共鸣祈祷戒'],
      },
    },
    {
      tier: 5, reqLv: 44, setId: 'rongshan', atk: 215, def: 105, hp: 1750,
      names: {
        weapon: ['永夜长明', '叙别的罗曼史', '心之锚'], helmet: ['熔山烈焰冠', '燎照黑铁盔'],
        armor: ['熔山裂谷战铠', '焚焰玄黑袍'], neck: ['熔山星核链', '归墟赤晶链'],
        wristL: ['熔山左护腕', '赤铁护腕'], wristR: ['熔山右护腕', '炽炎剑手'],
        ringL: ['焚焰狂戒', '熔岩星戒'], ringR: ['赤阳灵戒', '不灭战戒'],
      },
    },
    {
      tier: 6, reqLv: 56, setId: 'chekong', atk: 410, def: 195, hp: 3450,
      names: {
        weapon: ['千古洑流', '赫奕流明', '苍鳞千嶂'], helmet: ['彻空冥雷冠', '朔雷龙角冕'],
        armor: ['彻空冥雷战甲', '乘霄雪域龙袍'], neck: ['彻空共鸣链', '岁主龙魂坠'],
        wristL: ['冥雷左护腕', '朔雷护镯'], wristR: ['冥雷右护腕', '奔雷剑手'],
        ringL: ['彻空雷戒', '岁主共鸣戒'], ringR: ['雷渊麻痹戒', '乘霄灵戒'],
      },
    },
    {
      tier: 7, reqLv: 70, setId: 'chenri', atk: 780, def: 365, hp: 6800,
      names: {
        weapon: ['裁春', '血誓盟约', '焰光裁定'], helmet: ['沉日劫明冠', '星渊鎏金冕'],
        armor: ['沉日劫明神铠', '黑海岸终焉袍'], neck: ['沉日星轨链', '鸣渊回响坠'],
        wristL: ['沉日左护腕', '星渊护腕'], wristR: ['沉日右护腕', '裂空剑手'],
        ringL: ['劫明暴君戒', '星穹处决戒'], ringR: ['暗海护身戒', '不朽灵戒'],
      },
    },
    {
      tier: 8, reqLv: 85, setId: 'xiaogu', atk: 1480, def: 690, hp: 13500,
      names: {
        weapon: ['千古洑流·岁主终鸣', '驭冕铸雷之权', '不屈命定之冠·刃'], helmet: ['岁主终焉皇冠', '啸谷长风神冕'],
        armor: ['啸谷岁主神铠', '索拉里斯至尊圣衣'], neck: ['岁主声痕神链', '索拉里斯星核坠'],
        wristL: ['啸谷龙纹左腕', '斩星护腕'], wristR: ['啸谷龙纹右腕', '破渊剑手'],
        ringL: ['索拉里斯麻痹神戒', '终焉裁决戒'], ringR: ['岁主不灭复苏戒', '星海龙魂戒'],
      },
    },
  ];

  // 随机词条池（18 条）
  const AFFIX_POOL = [
    { key: 'cutDmg',          name: '额外共鸣伤', fmt: v => '+' + Math.round(v),             base: [6, 15],        tierScale: 1.72 },
    { key: 'lifesteal',       name: '攻击汲取',   fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.005, 0.012], tierScale: 1.18, cap: 0.055 },
    { key: 'critRate',        name: '暴击几率',   fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.012, 0.028], tierScale: 1.15, cap: 0.11 },
    { key: 'critDmg',         name: '暴击伤害',   fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.05, 0.12],   tierScale: 1.18, cap: 0.45 },
    { key: 'atkSpd',          name: '攻击速度',   fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.02, 0.045],  tierScale: 1.14, cap: 0.14 },
    { key: 'cdr',             name: '冷却缩减',   fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.015, 0.035], tierScale: 1.14, cap: 0.10 },
    { key: 'statusDmg',       name: '异常增伤',   fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.10],   tierScale: 1.18, cap: 0.35 },
    { key: 'skillDmg',        name: '共鸣技能伤', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.095],  tierScale: 1.17, cap: 0.32 },
    { key: 'bossDmgPct',      name: '残象领主伤', fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.10],   tierScale: 1.16, cap: 0.30 },
    { key: 'energyGain',      name: '共鸣效率',   fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.04, 0.09],   tierScale: 1.15, cap: 0.25 },
    { key: 'resourceCostRed', name: '消耗降低',   fmt: v => '-' + Math.round(v * 100) + '%',  base: [0.02, 0.05],   tierScale: 1.12, cap: 0.14 },
    { key: 'maxEnergyFlat',   name: '资源上限',   fmt: v => '+' + Math.round(v),              base: [4, 9],         tierScale: 1.16, cap: 24 },
    { key: 'luckyHit',        name: '幸运一击',   fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.03, 0.07],   tierScale: 1.14, cap: 0.22 },
    { key: 'overpowerDmg',    name: '压制增伤',   fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.06, 0.14],   tierScale: 1.18, cap: 0.50 },
    { key: 'drPct',           name: '伤害减免',   fmt: v => '+' + (v * 100).toFixed(1) + '%', base: [0.015, 0.035], tierScale: 1.14, cap: 0.10 },
    { key: 'moveSpd',         name: '移动速度',   fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.025, 0.055], tierScale: 1.12, cap: 0.15 },
    { key: 'atkPct',          name: '攻击加成',   fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.025, 0.055], tierScale: 1.16, cap: 0.20 },
    { key: 'hpPct',           name: '生命加成',   fmt: v => '+' + Math.round(v * 100) + '%',  base: [0.03, 0.07],   tierScale: 1.16, cap: 0.25 },
  ];

  // 部位调谐强化曲线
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
    { minLv: 5,  name: '共鸣初醒 +5',  desc: '全身+5：攻击+6%，共鸣效率+10%',      atkPct: 0.06, energyGain: 0.10 },
    { minLv: 7,  name: '声痕涌动 +7',  desc: '全身+7：暴击+5%，吸血+2%，武器流光',  critRate: 0.05, lifesteal: 0.02 },
    { minLv: 10, name: '鎏金谐振 +10', desc: '全身+10：攻速+10%，冷却缩减+8%，星环', atkSpd: 0.10, cdr: 0.08 },
    { minLv: 12, name: '鸣渊破界 +12', desc: '全身+12：技能增伤+18%，暴伤+30%',     skillDmg: 0.18, critDmg: 0.30 },
    { minLv: 15, name: '岁主至尊 +15', desc: '全身+15：全属性+22%，异常增伤+30%',   atkPct: 0.22, hpPct: 0.22, defPct: 0.22, statusDmg: 0.30 },
  ];

  // 技能树 6 层集群
  const SKILL_CLUSTERS = [
    { id: 'basic',    tier: 1, name: '第一层 · 基础常态技（无CD，产共鸣资源）', reqSpent: 0,  reqLv: 1,  color: '#94a3b8' },
    { id: 'core',     tier: 2, name: '第二层 · 核心回路技（耗资源连发倾泻）',   reqSpent: 2,  reqLv: 3,  color: '#38bdf8' },
    { id: 'defense',  tier: 3, name: '第三层 · 机动与防御（闪避/解控/护盾）',   reqSpent: 5,  reqLv: 8,  color: '#4ade80' },
    { id: 'mastery',  tier: 4, name: '第四层 · 共鸣掌控（爆发/声骸/处决锁敌）', reqSpent: 9,  reqLv: 14, color: '#5eead4' },
    { id: 'ultimate', tier: 5, name: '第五层 · 共鸣解放（大招核爆清屏）',       reqSpent: 14, reqLv: 22, color: '#fbbf24' },
    { id: 'keystone', tier: 6, name: '第六层 · 终极关键被动（三选一流派核心）', reqSpent: 19, reqLv: 30, color: '#f43f5e', exclusive: true },
  ];

  // ============================================================
  // 双职业 23 主动技能（12 漂泊者原版共鸣命名 + 11 纯正原版珂莱塔！）
  // ============================================================
  const ACTIVE_SKILLS = [
    // ---- 漂泊者（12 主动技） ----
    {
      id: 'basic_slash', classId: 'rover_thunder', cluster: 'basic', tier: 1, maxRank: 5,
      name: '辨音斩', icon: '⚔', color: '#e2e8f0',
      category: '基础', tags: ['basic', 'star'], lhc: 0.55,
      energyDelta: +18, cd: 0, range: 92, mult: 0.92,
      hitbox: { shape: 'cone', radius: 92, angle: 155, moveWhileCast: false },
      enhanced: '强化：命中任意目标时为你叠加 2% 最大生命【强固】。',
      desc: '无冷却迅刀连段顺劈，每击产出 18 点共鸣能量，是连发核心技的引擎。',
      branches: {
        A: { name: '湮灭裂痕', desc: '命中必定施加 4 秒【湮灭蚀伤】，持续造成 65% 攻击蚀伤（可联动激昂斩裂引爆）。' },
        B: { name: '微尘破绽', desc: '每第 3 次挥斩必定对命中目标施加 4 秒【易伤】（基础独立 ×1.25）。' },
      },
    },
    {
      id: 'basic_spark', classId: 'rover_thunder', cluster: 'basic', tier: 1, maxRank: 5,
      name: '激流震击', icon: '⚡', color: '#38bdf8',
      category: '基础', tags: ['basic', 'thunder'], lhc: 0.50,
      energyDelta: +15, cd: 0, range: 190, mult: 0.78,
      hitbox: { shape: 'projectile', radius: 190, width: 20, moveWhileCast: false },
      enhanced: '强化：对已【感电】目标暴击率额外 +8%。',
      desc: '中距离高频导电剑芒穿刺目标，产出 15 点共鸣能量，适合游走感电流派。',
      branches: {
        A: { name: '高频感电', desc: '命中后向周围 3 名敌人弹射电弧并全部施加 5 秒【感电】（暴击触发额外雷爆）。' },
        B: { name: '共鸣加速', desc: '每次命中叠加 1 层迅雷（机制攻速 +8% Cap 2，最高 5 层）并额外回复 4 点共鸣能量。' },
      },
    },
    {
      id: 'basic_siphon', classId: 'rover_thunder', cluster: 'basic', tier: 1, maxRank: 5,
      name: '暗涌汲取', icon: '🩸', color: '#f43f5e',
      category: '基础', tags: ['basic', 'blood'], lhc: 0.45,
      energyDelta: +16, cd: 0, range: 96, mult: 0.85,
      hitbox: { shape: 'circle_aoe', radius: 96, moveWhileCast: false },
      enhanced: '强化：溢出治疗的 50% 自动转化为【强固】值。',
      desc: '暗金湮灭刃气横扫近身敌人并产出 16 点共鸣能量，偏向站撸续航流派。',
      branches: {
        A: { name: '暗影虹吸', desc: '每劈中 1 名敌人立即回复 2.2% 最大生命（劈进怪堆瞬间回满！）。' },
        B: { name: '临渊沸腾', desc: '自身生命低于 70% 时产能量翻倍（+32），并获得 2.5 秒 20% 独立减伤。' },
      },
    },
    {
      id: 'core_whirl', classId: 'rover_thunder', cluster: 'core', tier: 2, maxRank: 5,
      name: '旋音破阵', icon: '☽', color: '#5eead4',
      category: '核心', tags: ['core', 'star'], lhc: 0.25,
      energyDelta: -26, cd: 0.35, range: 148, mult: 1.48,
      hitbox: { shape: 'self_whirl', radius: 148, moveWhileCast: true },
      enhanced: '强化：命中 ≥3 名敌人时返还 4 点共鸣能量。',
      desc: '消耗 26 能量挥出 360° 暗金衍射旋风刃，无冷却连发清扫成群残象！',
      branches: {
        A: { name: '引力回响', desc: '旋音破阵自动将周围 215 范围内所有小怪向身前聚拢，越转怪越密！' },
        B: { name: '光刃四散', desc: '每次施放向 4 个方向射出穿透青金剑气，远程收割屏幕边缘敌人。' },
      },
    },
    {
      id: 'core_fire', classId: 'rover_thunder', cluster: 'core', tier: 2, maxRank: 5,
      name: '激昂斩裂', icon: '🔥', color: '#fb923c',
      category: '核心', tags: ['core', 'blood'], lhc: 0.70,
      energyDelta: -32, cd: 0.45, range: 120, mult: 2.35,
      hitbox: { shape: 'circle_aoe', radius: 118, offset: 58, moveWhileCast: false },
      enhanced: '强化：高幸运一击重击，命中必定推进 Boss 6% 共振失谐条。',
      desc: '消耗 32 能量倾泻暗金重刃裂空劈斩，超高单体与小范围爆发核心技！',
      branches: {
        A: { name: '蚀伤引爆', desc: '命中带有【湮灭蚀伤】的敌人时，立即引爆其剩余全部蚀伤×1.8并造成范围湮灭爆破！' },
        B: { name: '炽痕裂地', desc: '重斩在地面撕开持续 3.5 秒的炽金共鸣裂隙，持续灼烧范围内敌人。' },
      },
    },
    {
      id: 'core_rain', classId: 'rover_thunder', cluster: 'core', tier: 2, maxRank: 5,
      name: '星坠剑雨', icon: '☄', color: '#60a5fa',
      category: '核心', tags: ['core', 'thunder'], lhc: 0.30,
      energyDelta: -28, cd: 0.40, range: 265, mult: 1.62,
      hitbox: { shape: 'circle_aoe', radius: 148, moveWhileCast: false },
      enhanced: '强化：轰炸区域每命中 1 名【感电】敌人，推进 Boss 2% 共振失谐条。',
      desc: '消耗 28 能量在目标区域降下 5 道衍射星辉光剑轰炸，中远程群刷神技！',
      branches: {
        A: { name: '易伤轰鸣', desc: '剑雨强制施加 4 秒【易伤】，且对已【感电】目标必定触发暴击！' },
        B: { name: '过载永动', desc: '剑雨每击杀 1 只气氛组残象立即返还 8 点共鸣能量，群怪永动轰炸！' },
      },
    },
    {
      id: 'def_blink', classId: 'rover_thunder', cluster: 'defense', tier: 3, maxRank: 5,
      name: '声骸瞬步', icon: '💨', color: '#38bdf8',
      category: '机动', tags: ['defense', 'mobility', 'thunder'], lhc: 0.50,
      energyDelta: +12, cd: 7.5, range: 320, mult: 1.75,
      hitbox: { shape: 'dash_nova', range: 320, radius: 135, moveWhileCast: true },
      enhanced: '强化：对 Boss 强力推进 22% 共振失谐条并获得 0.45s 瞬移无敌帧。',
      desc: '化作暗金共鸣残影瞬移至目标身侧造成范围斩击与麻痹，并回复 12 能量。',
      branches: {
        A: { name: '瞬影重置', desc: '声骸瞬步击杀任意敌人立即缩减 75% 冷却并额外回复 25 共鸣能量！' },
        B: { name: '霜凝定身', desc: '落点爆发冷凝脉冲冻结周围敌人 2.2 秒（Boss 推进 30% 失谐），并附加 4 秒【易伤】。' },
      },
    },
    {
      id: 'def_shout', classId: 'rover_thunder', cluster: 'defense', tier: 3, maxRank: 5,
      name: '震荡声波', icon: '🛡', color: '#4ade80',
      category: '防御', tags: ['defense', 'star'], lhc: 0.35,
      energyDelta: +22, cd: 9.0, range: 280, mult: 0.70,
      hitbox: { shape: 'circle_aoe', radius: 280, moveWhileCast: true },
      enhanced: '强化：施放立即获得 18% 最大生命【强固】并推进周围 Boss 14% 失谐条。',
      desc: '解放共鸣声波将 280 范围内所有残象强行拉至身前，并回复 22 共鸣能量！',
      branches: {
        A: { name: '破甲战意', desc: '被聚拢的敌人全部陷入 5 秒【易伤】，且 5 秒内你自身攻击力 +25%。' },
        B: { name: '共鸣壁垒', desc: '立即获得 38% 最大生命的鎏金护盾，并解除冰冻/禁锢且 4 秒霸体免控！' },
      },
    },
    {
      id: 'mast_dragon', classId: 'rover_thunder', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '异相·共鸣游龙', icon: '🐉', color: '#2dd4bf',
      category: '声骸', tags: ['mastery', 'dragon', 'thunder'], lhc: 0.40,
      energyDelta: +15, cd: 14.0, range: 240, mult: 1.45,
      hitbox: { shape: 'circle_aoe', radius: 220, moveWhileCast: true },
      enhanced: '强化：共鸣游龙 100% 继承本体暴击率与攻速，主动释放触发 7s 游龙狂暴。',
      desc: '装配即常驻召唤岁主共鸣游龙协战；主动释放触发游龙雷暴与 7 秒攻速狂暴！',
      branches: {
        A: { name: '雷狱龙息', desc: '游龙每次攻击改为 4 目标连锁闪电，并给命中敌人施加【感电】状态。' },
        B: { name: '护主龙魂', desc: '游龙常驻替你分摊 28% 所受伤害（乘算 DR），主动释放时立即回复 25% 最大生命！' },
      },
    },
    {
      id: 'mast_field', classId: 'rover_thunder', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '时滞·定格星阵', icon: '✦', color: '#c084fc',
      category: '掌控', tags: ['mastery', 'star'], lhc: 0.14,
      energyDelta: +10, cd: 12.0, range: 180, mult: 0.78,
      hitbox: { shape: 'ring_zone', radius: 180, tick: 0.45, dur: 6.0, moveWhileCast: true },
      enhanced: '强化：随角色移动的 6 秒时滞星阵！每切割 5 次为你叠加 4% 最大生命【强固】。',
      desc: '原版衍射延奏【时滞】！以自身为圆心展开随身移动的 6 秒星辉时滞环，自动切割近身残象！',
      branches: {
        A: { name: '千刃蚀伤', desc: '时滞环每次切割均叠加【湮灭蚀伤】且范围扩大 30%，贴脸割草叠伤神技！' },
        B: { name: '时滞增幅', desc: '时滞环存在期间，核心技能能量消耗降低 40%，机制攻速额外 +30%（Cap 2）！' },
      },
    },
    {
      id: 'ult_kaitian', classId: 'rover_thunder', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '回响之音·破空', icon: '⚔', color: '#fbbf24',
      category: '终极', tags: ['ultimate', 'star'], lhc: 0.85,
      energyDelta: 0, cd: 18.0, range: 390, mult: 4.20,
      hitbox: { shape: 'line_beam', length: 390, width: 96, moveWhileCast: false },
      enhanced: '强化：超高幸运一击（85%），直接推进 Boss 28% 共振失谐条且满强固时必定压制！',
      desc: '原版共鸣解放【回响之音】！解放全部声痕劈出撕裂地表的暗金巨剑气，毁灭直线一切残象！',
      branches: {
        A: { name: '处决星裂', desc: '直接击碎精英怪护盾，且对生命低于 40% 或失谐倒地的敌人伤害翻倍！' },
        B: { name: '余震三连', desc: '巨剑气劈出后在沿途留下星渊裂隙，0.5 秒后再次引爆 2 次高额余震！' },
      },
    },
    {
      id: 'ult_overdrive', classId: 'rover_thunder', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '临渊解放·超频', icon: '☀', color: '#f59e0b',
      category: '终极', tags: ['ultimate', 'dragon', 'thunder'], lhc: 0.45,
      energyDelta: +100, cd: 24.0, range: 260, mult: 1.80,
      hitbox: { shape: 'circle_aoe', radius: 240, moveWhileCast: true },
      enhanced: '强化：立即获得 4 秒【不可阻挡】并补满 30% 最大生命【强固】。',
      desc: '瞬间回满能量并进入 8 秒【临渊暗涌超频】形态，全属性与攻速暴涨！',
      branches: {
        A: { name: '无限共鸣', desc: '超频期间共鸣能量锁定满值（核心技 0 消耗无限狂甩！）且移速攻速 +45%！' },
        B: { name: '苍穹天雷', desc: '超频期间每 0.55 秒自动向周围随机敌人劈下 3 道高频雷柱轰炸全屏！' },
      },
    },

    // ============================================================
    // 珂莱塔（Carlotta）全 11 主动技能 — 100% 还原原版枪斗/晶质/灵萃/终幕美学！
    // （彻底移除虚构的“镜箔剧场站桩领域”与菲比的“折射镜环”！）
    // ============================================================
    {
      id: 'c_basic_silent', classId: 'carlotta', cluster: 'basic', tier: 1, maxRank: 5,
      name: '缄默执行', icon: '🔫', color: '#e8f4ff',
      category: '基础', tags: ['basic', 'ballistic'], lhc: 0.55,
      energyDelta: +16, crystalDelta: +1, cd: 0, range: 305, mult: 0.86,
      hitbox: { shape: 'projectile', radius: 305, width: 16, moveWhileCast: true },
      enhanced: '强化：第 2 枪命中额外回复 4 点声痕弹药且本次暴击率 +4%。',
      desc: '莫塔里双铳高速二连点射，穿透首个目标，产出 16 弹药并装填 1 枚【可塑晶质】。',
      branches: {
        A: { name: '镀色银弹', desc: '每第 3 轮射击必定对命中目标施加 4 秒【解离】（无视 18% 防御力）。' },
        B: { name: '贵族滑步', desc: '命中叠加【优雅】（移速 +5%、机制攻速 +6% Cap 2，上限 5 层）。' },
      },
    },
    {
      id: 'c_basic_courtesy', classId: 'carlotta', cluster: 'basic', tier: 1, maxRank: 5,
      name: '礼节性问候', icon: '❄', color: '#38bdf8',
      category: '基础', tags: ['basic', 'crystal'], lhc: 0.28,
      energyDelta: +14, crystalDelta: +1, cd: 0, range: 220, mult: 0.74,
      hitbox: { shape: 'cone', radius: 220, angle: 58, moveWhileCast: false },
      enhanced: '强化：轻盈跃空 0.25s 规避地面伤害；命中 ≥2 敌额外装填 +1 晶质。',
      desc: '空中优雅跳射出 5 枚冰晶散弹，产出 14 弹药与 1 晶质，中距群刷叠霜神技。',
      branches: {
        A: { name: '霜渐霰弹', desc: '每枚冰晶散弹施加 1 层【霜渐】（满 6 层触发【变彩冻结】并推 Boss 失谐）。' },
        B: { name: '晶屑护身', desc: '单次施放命中 ≥3 名敌人时，立即回复 5% 最大生命晶化屏障。' },
      },
    },
    {
      id: 'c_core_necessity', classId: 'carlotta', cluster: 'core', tier: 2, maxRank: 5,
      name: '必要性手段', icon: '💎', color: '#a5f3fc',
      category: '核心', tags: ['core', 'ballistic', 'artifice'], lhc: 0.45,
      energyDelta: -24, crystalCost: 1, cd: 0.36, range: 325, mult: 1.72,
      hitbox: { shape: 'projectile', radius: 325, width: 22, moveWhileCast: true },
      enhanced: '强化：消耗【可塑晶质】施放时暴击几率额外 +8%，并转化 +20 点【灵萃】。',
      desc: '消耗 24 弹药（优先耗 1 晶质转 +20 灵萃）倾泻高能三连欧泊晶弹，第 3 弹附带冰晶溅射！',
      branches: {
        A: { name: '晶碎贯通', desc: '消耗晶质时改为 100% 穿透直线晶束，并对沿途全部目标施加 4 秒【易伤】。' },
        B: { name: '弹雨连奏', desc: '击杀目标立即返还 10 点弹药，且 2.5 秒内核心攻速额外 +25%（Cap 2）。' },
      },
    },
    {
      id: 'c_core_dazzle', classId: 'carlotta', cluster: 'core', tier: 2, maxRank: 5,
      name: '示我璀璨', icon: '✧', color: '#38bdf8',
      category: '核心', tags: ['core', 'crystal', 'artifice'], lhc: 0.38,
      energyDelta: -34, crystalCost: 'all', cd: 0.48, range: 270, mult: 1.65,
      hitbox: { shape: 'circle_aoe', radius: 148, moveWhileCast: true },
      enhanced: '强化：0.35s 滞空后跃免疫地面红圈！接在【暴力美学】后 3s 内 0 弹药免费二段触发；耗 ≥3 晶质额外 +20 灵萃。',
      desc: '共鸣技能二段！优雅后跃清空全部【可塑晶质】（每枚 +18% 倍率并转 20 灵萃）轰下漫天欧泊晶簇雨！',
      branches: {
        A: { name: '变彩晶笼', desc: '中心强制施加 1.8 秒【变彩】定身（Boss 推进 22% 失谐）并附加 5 秒【解离】。' },
        B: { name: '滞空霜爆', desc: '晶雨落点延迟 0.5 秒二次绽放欧泊碎晶爆破（145 范围冷凝重击，LHC=0）。' },
      },
    },
    {
      id: 'c_core_imminent', classId: 'carlotta', cluster: 'core', tier: 2, maxRank: 5,
      name: '末路见行', icon: '⚡', color: '#e11d48',
      category: '核心', tags: ['core', 'ballistic', 'crystal'], lhc: 0.75,
      energyDelta: -30, cd: 0.55, range: 430, mult: 2.18,
      hitbox: { shape: 'line_beam', length: 430, width: 64, moveWhileCast: false },
      enhanced: '强化：满【灵萃】触发【终幕就绪】时免费施放并必定施加【解离】且免疫打断！',
      desc: '原版共鸣回路重击！展开晶化重炮轰出穿屏宽幅欧泊光束，满灵萃触发终幕循环核心！',
      branches: {
        A: { name: '限制性策略', desc: '满灵萃/终幕状态施放立即缩减全部非终极技能 4 秒冷却（原版 EE→Z 刷 E 核心轴！）。' },
        B: { name: '欧泊过载', desc: '命中【解离】或【冻结】目标必定暴击，并在目标身上引爆额外十字冰晶裂斩！' },
      },
    },
    {
      id: 'c_mob_violence', classId: 'carlotta', cluster: 'defense', tier: 3, maxRank: 5,
      name: '暴力美学', icon: '💃', color: '#e11d48',
      category: '机动', tags: ['defense', 'mobility', 'artifice'], lhc: 0.50,
      energyDelta: +14, crystalDelta: +2, cd: 7.5, range: 245, mult: 1.55,
      hitbox: { shape: 'dash_nova', range: 245, radius: 105, moveWhileCast: true },
      enhanced: '强化：瞬步踢击施加 1.8s【变彩】并装填 +2 晶质，同时开启 3 秒【示我璀璨】0 弹药免费连招窗！',
      desc: '共鸣技能一段！瞬步切入踢击并近距点射，施加【变彩】硬控并立即装填 2 枚【可塑晶质】！',
      branches: {
        A: { name: '优雅谢幕', desc: '解除冰冻/禁锢并获 2 秒【不可阻挡】，同时在起跳点留下延迟引爆的绯红晶雷。' },
        B: { name: '破绽截击', desc: '打断精英/Boss 蓄力红圈直削 25% 共振失谐条，并瞬间装满 6 枚【可塑晶质】！' },
      },
    },
    {
      id: 'c_mob_waltz', classId: 'carlotta', cluster: 'defense', tier: 3, maxRank: 5,
      name: '切步华尔兹', icon: '🛡', color: '#a5f3fc',
      category: '防御', tags: ['defense', 'mobility', 'crystal'], lhc: 0.20,
      energyDelta: +20, cd: 9.0, range: 165, mult: 0.78,
      hitbox: { shape: 'dash_nova', range: 165, radius: 88, moveWhileCast: true },
      enhanced: '强化：立即获得 35% 最大生命【晶化屏障】持续 4 秒并解除禁锢/冰冻，自动装填 +1 晶质。',
      desc: '化作冰蓝晶影优雅滑步脱离险境，回复 20 弹药并展开高额【晶化屏障】。',
      branches: {
        A: { name: '华尔兹回射', desc: '滑步瞬间向周围 4 敌顺手齐射反击晶弹并施加 4 秒【易伤】。' },
        B: { name: '轻盈步法', desc: '滑步后 4 秒移速 +30%，且接下来 2 次【技艺】技能独立增伤 +18%[x]！' },
      },
    },
    {
      id: 'c_mast_dispersion', classId: 'carlotta', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '入冬叹调·晶簇引爆', icon: '❄', color: '#38bdf8',
      category: '掌控', tags: ['mastery', 'crystal', 'artifice'], lhc: 0.45,
      energyDelta: +16, crystalDelta: +3, cd: 10.5, range: 320, mult: 1.68,
      hitbox: { shape: 'circle_aoe', radius: 190, moveWhileCast: true },
      enhanced: '强化：原版变奏【入冬叹调】！瞬发回复 +3 枚【可塑晶质】与 +30 点【灵萃】，并引爆全场【解离/霜渐】晶簇！',
      desc: '瞬间跃射三枚高能欧泊晶楔直补 3 晶质与 30 灵萃，并引爆视野内所有带【解离/霜渐】敌人的晶化共鸣！（零站桩！）',
      branches: {
        A: { name: '解构重塑', desc: '命中范围强制施加 5 秒【解离】并向爆心聚拢小怪，推进 Boss 18% 共振失谐！' },
        B: { name: '欧泊速装', desc: '立即缩减【暴力美学】40% 冷却，且接下来 4 秒内所有核心技弹药消耗降低 35%！' },
      },
    },
    {
      id: 'c_mast_closing', classId: 'carlotta', cluster: 'mastery', tier: 4, maxRank: 5,
      name: '莫塔里狙印·破绽', icon: '🎯', color: '#f43f5e',
      category: '掌控', tags: ['mastery', 'ballistic'], lhc: 0.60,
      energyDelta: +15, cd: 10.0, range: 410, mult: 1.55,
      hitbox: { shape: 'projectile', radius: 410, width: 24, moveWhileCast: true },
      enhanced: '强化：优先锁定红名 Boss/词缀精英施加 6 秒【处决焦点】（受暴伤加算 +45% 且施加解离）。',
      desc: '射出莫塔里家族红宝石狙印弹锁定高价值目标 6 秒，大幅增幅暴击处决伤害并回 15 弹药！',
      branches: {
        A: { name: '欧泊追刺', desc: '对标记目标每打出 3 次暴击，天降追踪欧泊晶矛轰击周围（LHC=0）。' },
        B: { name: '连锁悬赏', desc: '被标记目标死亡时，立即传染给下一名高血敌人并返还 50% 冷却！' },
      },
    },
    {
      id: 'c_ult_fatal', classId: 'carlotta', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '新浪潮时代·致死以终', icon: '♛', color: '#e11d48',
      category: '终极', tags: ['ultimate', 'ballistic', 'artifice'], lhc: 0.65,
      energyDelta: 0, cd: 23.0, range: 470, mult: 2.30,
      hitbox: { shape: 'line_beam', length: 470, width: 66, moveWhileCast: true },
      enhanced: '强化：展开 8 秒【枪花轮舞】+ 35% 屏障免打断！连射 4 发穿屏【死兆】积【镜向箔】后轰出【致死以终】！',
      desc: '原版共鸣解放！进入【枪花轮舞】形态展开晶化大狙，4 发穿屏【死兆】铺垫后倾泻终结巨炮【致死以终】！',
      branches: {
        A: { name: '镜向箔穿甲', desc: '每发【死兆】必挂【解离】与【易伤】并推进 Boss 8% 失谐，【致死以终】推进 24% 失谐！' },
        B: { name: '终幕加冕', desc: '携带【终幕状态】开启时，全段独立增伤 +30%[x] 且最后一发【致死以终】必定暴击！' },
      },
    },
    {
      id: 'c_ult_curtain', classId: 'carlotta', cluster: 'ultimate', tier: 5, maxRank: 5,
      name: '致辞·红绒终幕曲', icon: '🌹', color: '#f43f5e',
      category: '终极', tags: ['ultimate', 'crystal', 'artifice'], lhc: 0.35,
      energyDelta: 0, cd: 21.0, range: 380, mult: 1.70,
      hitbox: { shape: 'circle_aoe', radius: 340, moveWhileCast: true },
      enhanced: '强化：原版延奏【致辞】爆发！跃空脱手连射 10 发追踪欧泊穿甲弹，随后引爆全场绯红冰晶终结核爆！',
      desc: '莫塔里歌剧谢幕礼！无需站桩，瞬间向视野内全敌倾泻 10 发追踪红蓝欧泊穿甲晶弹并引爆终结爆破！',
      branches: {
        A: { name: '极寒封幕', desc: '首轮齐射冻结周围非 Boss 残象 2.5 秒，并直接推进 Boss 35% 共振失谐条！' },
        B: { name: '美或死', desc: '终结核爆吞噬全场【霜渐】，每层使终爆独立增伤 +12%[x]（最高 +120%[x]）！' },
      },
    },
  ];
  const ACTIVE_SKILL_MAP = {};
  ACTIVE_SKILLS.forEach(s => { ACTIVE_SKILL_MAP[s.id] = s; });

  // 第 6 层：终极关键被动（按职业分流三选一）
  const KEYSTONES = [
    {
      id: 'key_bleed_boom', classId: 'rover_thunder', icon: '🩸', name: '关键被动：暗潮湮爆', color: '#f43f5e',
      desc: '【蚀伤爆炸流】你的【湮灭蚀伤】可以暴击；击杀蚀伤敌人时引发 145 范围湮爆并将蚀伤传染给周围所有残象！',
    },
    {
      id: 'key_thunder_lord', classId: 'rover_thunder', icon: '⚡', name: '关键被动：鸣雷超载', color: '#38bdf8',
      desc: '【感电减CD流】对【感电】敌人暴击时触发苍穹落雷，并立即缩减你所有冷却中技能 0.65 秒冷却！',
    },
    {
      id: 'key_vuln_exec', classId: 'rover_thunder', icon: '✦', name: '关键被动：声痕破界', color: '#fbbf24',
      desc: '【超频核心流】每累计消耗 90 点共鸣能量，下一次核心技进化为「共鸣强化版」（必暴击、+60%伤害、强制施加【易伤】）！',
    },
    {
      id: 'c_key_finale', classId: 'carlotta', icon: '♛', name: '关键被动：寂与亡·终幕美学', color: '#e11d48',
      desc: '【致死大狙核爆流】灵萃上限需求降至 100；激活【终幕】后下一次【技艺】/【终极】额外 +30%[x]；若为【致死以终】，终点再爆一次 65% 回响晶爆！',
    },
    {
      id: 'c_key_kaleido', classId: 'carlotta', icon: '💎', name: '关键被动：解构万华', color: '#38bdf8',
      desc: '【冰晶多段清屏流】【晶化】技能暴击向周围 3 敌迸射穿透冰片（LHC=0），【霜渐】上限升至 8 层；触发冻结或 Boss 失谐时立即重置【示我璀璨】与【入冬叹调】冷却！',
    },
    {
      id: 'c_key_elegance', classId: 'carlotta', icon: '💃', name: '关键被动：致命优雅', color: '#a5f3fc',
      desc: '【走射快枪点杀流】距目标 >140 且 3 秒内使用过机动/闪避时：攻速 +25%（Cap 2）、【实弹】+28%[x]，每第 4 发实弹免费追射 1 次【必要性手段】（LHC=0）！',
    },
  ];
  const KEYSTONE_MAP = {};
  KEYSTONES.forEach(k => { KEYSTONE_MAP[k.id] = k; });

  // ============================================================
  // 42 条纯机制改变型【暗金专属威能】（漂泊者 16 + 珂莱塔 16 + 全职业通用 10）
  // ============================================================
  const ASPECTS = [
    // --- 漂泊者 16 条 ---
    {
      id: 'aspect_twin_dragon', classId: 'rover_thunder', name: '双龙共鸣之威能', tag: '声骸机制', category: 'offensive',
      primitive: ['tag_inject', 'proc_cast'], color: '#5eead4',
      tagInjections: [{ whenHasAnyTag: ['core'], addTags: ['dragon'] }],
      min: 85, max: 145, unit: '%',
      desc: v => `【标签转嫁】你的所有【核心】技同时获得【声骸】标签；并召唤第 2 条共鸣游龙，施放核心技时双龙同步喷射 [${v}%] 交叉龙息光束！`,
    },
    {
      id: 'aspect_whirl_blades', classId: 'rover_thunder', name: '旋音光刃之威能', tag: '核心机制', category: 'offensive',
      primitive: ['tag_inject', 'geometry'], color: '#38bdf8',
      tagInjections: [{ whenHasAnyTag: ['core'], addTags: ['blood'] }],
      min: 55, max: 95, unit: '%',
      desc: v => `【标签转嫁】你的所有【核心】技同时获得【湮灭】标签；施放核心技时向四周射出 6 道穿透星辉飞剑，造成 [${v}%] 伤害并施加【湮灭蚀伤】！`,
    },
    {
      id: 'aspect_bleed_detonate', classId: 'rover_thunder', name: '蚀爆连锁之威能', tag: '湮灭机制', category: 'offensive',
      primitive: ['proc_cast'], color: '#f43f5e',
      min: 110, max: 185, unit: '%',
      desc: v => `暴击命中【湮灭蚀伤】目标时引爆猩红湮爆，对 145 范围造成 [${v}%] 伤害并传染蚀伤（ICD 1.2s，LHC=0）。`,
    },
    {
      id: 'aspect_blink_echo', classId: 'rover_thunder', name: '三影残响之威能', tag: '残影机制', category: 'mobility',
      primitive: ['proc_cast'], color: '#c084fc',
      min: 60, max: 100, unit: '%',
      desc: v => `施放【声骸瞬步】或闪避时，在原地召唤持续 5 秒的共鸣残影，以 [${v}%] 攻击力挥砍并复制核心剑气！`,
    },
    {
      id: 'aspect_shout_vortex', classId: 'rover_thunder', name: '引力坍缩之威能', tag: '聚怪机制', category: 'resource',
      primitive: ['geometry', 'resource_flip'], color: '#4ade80',
      min: 4, max: 8, unit: '点',
      desc: v => `施放【震荡声波】或【旋音破阵】在中心生成持续 3.5 秒的声痕引力场持续吸怪，每吸入 1 只怪回复 [${v}点] 共鸣能量！`,
    },
    {
      id: 'aspect_kaitian_auto', classId: 'rover_thunder', name: '回响自鸣之威能', tag: '自动大招', category: 'offensive',
      primitive: ['proc_cast', 'resource_flip'], color: '#fbbf24',
      min: 75, max: 120, unit: '%',
      desc: v => `每累计消耗 110 点共鸣能量，自动免费向最近敌人劈出 [${v}%] 威力的【回响之音·破空】（ICD 3s，LHC=0）！`,
    },
    {
      id: 'aspect_chain_arc', classId: 'rover_thunder', name: '九霄连锁之威能', tag: '感电机制', category: 'utility',
      primitive: ['tag_inject', 'proc_cast'], color: '#2dd4bf',
      tagInjections: [{ whenHasAnyTag: ['basic'], addTags: ['thunder'] }],
      min: 80, max: 145, unit: '%',
      desc: v => `【标签转嫁】基础技同时获【导电】标签；*幸运一击*：命中【感电】敌人至多 65% 概率触发 5 连跳闪电链（[${v}%] 雷伤）并缩减全技能 CD 0.35s！`,
    },
    {
      id: 'aspect_rain_meteor', classId: 'rover_thunder', name: '陨星天降之威能', tag: '陨星机制', category: 'offensive',
      primitive: ['proc_cast'], color: '#fb923c',
      min: 125, max: 210, unit: '%',
      desc: v => `每 3 次施放【核心技】，在目标头顶召唤赤金陨星砸下，造成 [${v}%] 灼烧重击并眩晕 1.4s（Boss 推进 18% 失谐）！`,
    },
    {
      id: 'aspect_field_follow', classId: 'rover_thunder', name: '时滞御界之威能', tag: '时滞护体', category: 'defensive',
      primitive: ['geometry'], color: '#a855f7',
      min: 16, max: 28, unit: '%',
      desc: v => `你的【时滞·定格星阵】范围扩大 25% 且切割频率提升，存在期间为你提供 [${v}%] 独立减伤！`,
    },
    {
      id: 'aspect_kill_frenzy', classId: 'rover_thunder', name: '割草共鸣之威能', tag: '连杀机制', category: 'resource',
      primitive: ['resource_flip', 'proc_cast'], color: '#fde047',
      min: 110, max: 185, unit: '%',
      desc: v => `连杀每累计满 12 斩，自动以自身为中心引爆全屏衍射震荡波（[${v}%] 伤害，LHC=0）并瞬间回满共鸣能量！`,
    },
    {
      id: 'aspect_shield_nova', classId: 'rover_thunder', name: '圣盾反震之威能', tag: '护盾机制', category: 'defensive',
      primitive: ['geometry'], color: '#e6b35a',
      min: 24, max: 40, unit: '%',
      desc: v => `每 8 秒生成 [${v}%] 最大生命的鎏金护盾（免冰冻/禁锢）；护盾破碎或刷新时震退周围敌人、施加【易伤】并推进 Boss 10% 失谐！`,
    },
    {
      id: 'aspect_overdrive_cd', classId: 'rover_thunder', name: '超频永动之威能', tag: '终极机制', category: 'utility',
      primitive: ['resource_flip'], color: '#60a5fa',
      min: 35, max: 60, unit: '%',
      desc: v => `每次击杀【词缀精英】立即返还终极技 [${v}%] 冷却时间；施放终极技时自动聚拢全屏残象并施加【易伤】！`,
    },
    {
      id: 'aspect_blood_nova_core', classId: 'rover_thunder', name: '暗涌强固之威能', tag: '湮灭强固', category: 'defensive',
      primitive: ['proc_cast', 'barrier'], color: '#f43f5e',
      min: 6, max: 10, unit: '%',
      desc: v => `每第 2 次施放【核心技】引爆暗红冲击波（155 范围刷新【湮灭蚀伤】）并为你叠加 [${v}%] 最大生命【强固】！`,
    },
    {
      id: 'aspect_thunder_step', classId: 'rover_thunder', name: '雷影瞬步之威能', tag: '雷影机动', category: 'mobility',
      primitive: ['proc_cast'], color: '#38bdf8',
      min: 95, max: 155, unit: '%',
      desc: v => `施放【声骸瞬步】或闪避时，在位移路径落下 3 道高频雷柱，各造成 [${v}%] 雷伤并施加【感电】！`,
    },
    {
      id: 'aspect_dragon_frenzy', classId: 'rover_thunder', name: '游龙回能之威能', tag: '声骸回能', category: 'resource',
      primitive: ['resource_flip'], color: '#2dd4bf',
      min: 3, max: 6, unit: '点',
      desc: v => `共鸣游龙在场或超频期间，每次暴击为你回复 [${v}点] 共鸣能量（ICD 0.5s），并延长游龙狂暴 0.35 秒！`,
    },
    {
      id: 'aspect_overpower_quake', classId: 'rover_thunder', name: '压制震地之威能', tag: '压制震波', category: 'offensive',
      primitive: ['proc_cast', 'stagger'], color: '#f97316',
      min: 120, max: 190, unit: '%',
      desc: v => `触发【压制】重击时在目标脚下炸裂星渊震波（[${v}%] 伤害，LHC=0），眩晕周围小怪 1.5s 并推进 Boss 16% 失谐！`,
    },

    // --- 珂莱塔 16 条（100% 纯原版双枪/欧泊晶簇/解离/大狙机制） ---
    {
      id: 'c_asp_twin_omen', classId: 'carlotta', name: '死兆双生之威能', tag: '大狙形态', category: 'offensive',
      primitive: ['geometry'], color: '#e11d48',
      min: 45, max: 75, unit: '%',
      desc: v => `【死兆】与【末路见行】额外召唤 2 道交叉晶体副弹道（[${v}%] 伤害）并附带【变彩】减速与失谐推进！`,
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
      id: 'c_asp_prism_volley', classId: 'carlotta', name: '欧泊连射之威能', tag: '标签转嫁', category: 'offensive',
      primitive: ['tag_inject', 'proc_cast'], color: '#38bdf8',
      tagInjections: [{ whenHasAnyTag: ['ballistic'], addTags: ['crystal'] }],
      min: 60, max: 105, unit: '%',
      desc: v => `【标签转嫁】你的所有【实弹】技能同时获得【晶化】标签；每 3 次实弹射击自动追射追踪欧泊晶束造成 [${v}%] 伤害！`,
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
      desc: v => `轰出【致死以终】或【红绒终幕曲】后，立即返还 [${v}%] 灵萃进度并瞬间装填 4 枚【可塑晶质】！`,
    },
    {
      id: 'c_asp_dispersion_lock', classId: 'carlotta', name: '变彩定格之威能', tag: '控场破韧', category: 'utility',
      primitive: ['stagger'], color: '#c084fc',
      min: 40, max: 70, unit: '%',
      desc: v => `【暴力美学】与【入冬叹调·晶簇引爆】推进 Boss 共振失谐效率提升 [${v}%]，击破 Boss 失谐条瞬间刷新全部非终极 CD！`,
    },
    {
      id: 'c_asp_winter_ward', classId: 'carlotta', name: '入冬晶幕之威能', tag: '晶幕减伤', category: 'utility',
      primitive: ['dr'], color: '#7dd3fc',
      min: 16, max: 28, unit: '%',
      desc: v => `施放【入冬叹调·晶簇引爆】后 5 秒内获得 [${v}%] 独立减伤，且所有攻击叠加【霜渐】层数翻倍！`,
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
      id: 'c_asp_opal_overload', classId: 'carlotta', name: '欧泊超载之威能', tag: '晶簇增幅', category: 'offensive',
      primitive: ['cond_mult'], color: '#38bdf8',
      min: 22, max: 38, unit: '%',
      desc: v => `持有 ≥3 枚【可塑晶质】或处于【终幕就绪】时，你的【晶化】技能与欧泊晶簇追击独立增伤 +[${v}%][x]！`,
    },
    {
      id: 'c_asp_opera_encore', classId: 'carlotta', name: '歌剧安可之威能', tag: '晶质返还', category: 'resource',
      primitive: ['resource_flip'], color: '#e11d48',
      min: 30, max: 50, unit: '%',
      desc: v => `【末路见行】或【示我璀璨】打出暴击时有 [${v}%] 概率立即返还 1 枚【可塑晶质】与 +15 点【灵萃】（ICD 1.2s）！`,
    },
    {
      id: 'c_asp_glacio_mark', classId: 'carlotta', name: '霜印穿心之威能', tag: '狙印追踪', category: 'utility',
      primitive: ['proc_cast'], color: '#f43f5e',
      min: 75, max: 125, unit: '%',
      desc: v => `【莫塔里狙印·破绽】锁定目标期间，每 0.85 秒自动天降追踪冰刃轰击目标（[${v}%] 伤害，LHC=0）并叠加 1 层【霜渐】！`,
    },

    // --- 10 条全职业通用威能 ---
    {
      id: 'u_asp_disobedience', classId: 'all', name: '违抗铁壁之威能', tag: '通用·叠甲', category: 'defensive',
      primitive: ['dr'], color: '#4ade80', min: 3, max: 6, unit: '%',
      desc: v => `【全职业通用】每次造成伤害叠加 1 层铁壁（防御力 +[${v}%]，上限 12 层，持续 4 秒），越战越坚不可摧！`,
    },
    {
      id: 'u_asp_edgemaster', classId: 'all', name: '御能大师之威能', tag: '通用·满能增伤', category: 'offensive',
      primitive: ['cond_mult'], color: '#fbbf24', min: 16, max: 26, unit: '%',
      desc: v => `【全职业通用】根据施放技能时当前主资源比例，最多获得 +[${v}%][x] 独立增伤（满资源收益最大化）！`,
    },
    {
      id: 'u_asp_expectant', classId: 'all', name: '蓄势待发之威能', tag: '通用·基核联动', category: 'offensive',
      primitive: ['cond_mult'], color: '#fb923c', min: 30, max: 45, unit: '%',
      desc: v => `【全职业通用】每次施放【基础技】使下一次【核心技】独立增伤 +12%[x]，最高可叠至 +[${v}%][x]！`,
    },
    {
      id: 'u_asp_conceited', classId: 'all', name: '傲慢屏障之威能', tag: '通用·有盾增伤', category: 'offensive',
      primitive: ['cond_mult'], color: '#5eead4', min: 16, max: 26, unit: '%',
      desc: v => `【全职业通用】当你身上存在任意护盾或晶化屏障时，造成的所有伤害获得 +[${v}%][x] 独立增伤！`,
    },
    {
      id: 'u_asp_accelerating', classId: 'all', name: '极速暴走之威能', tag: '通用·暴击攻速', category: 'offensive',
      primitive: ['speed_cd'], color: '#38bdf8', min: 18, max: 30, unit: '%',
      desc: v => `【全职业通用】【核心技】打出暴击后，5 秒内机制攻击速度提升 +[${v}%]（入 Cap 2 突破常规攻速上限）！`,
    },
    {
      id: 'u_asp_inner_calm', classId: 'all', name: '心静如水之威能', tag: '通用·站桩独立', category: 'offensive',
      primitive: ['cond_mult'], color: '#fde047', min: 18, max: 30, unit: '%',
      desc: v => `【全职业通用】站立原地输出每秒独立增伤 +8%[x]，最高 +[${v}%][x]（移动后仍缓冲保留 1.5 秒）！`,
    },
    {
      id: 'u_asp_might', classId: 'all', name: '坚毅猛击之威能', tag: '通用·基础减伤', category: 'defensive',
      primitive: ['dr'], color: '#4ade80', min: 16, max: 24, unit: '%',
      desc: v => `【全职业通用】每次施放【基础技】后 5 秒内获得 [${v}%] 独立伤害减免（严格乘算递减）！`,
    },
    {
      id: 'u_asp_shared_misery', classId: 'all', name: '灾厄传染之威能', tag: '通用·异常扩散', category: 'utility',
      primitive: ['proc_cast'], color: '#c084fc', min: 35, max: 55, unit: '%',
      desc: v => `【全职业通用】*幸运一击*：命中带异常状态的敌人有 [${v}%] 概率将【易伤/蚀伤/感电/解离/霜渐】扩散给周围 165 内全部敌人（ICD 1.5s）！`,
    },
    {
      id: 'u_asp_ghostwalker', classId: 'all', name: '幽灵疾步之威能', tag: '通用·疾步星痕', category: 'mobility',
      primitive: ['speed_cd'], color: '#a5f3fc', min: 22, max: 35, unit: '%',
      desc: v => `【全职业通用】处于【不可阻挡】或闪避后 4 秒内移速 +[${v}%]，且闪避瞬间震退近身小怪并施加【易伤】！`,
    },
    {
      id: 'u_asp_umbral', classId: 'all', name: '暗影回响之威能', tag: '通用·控场回能', category: 'resource',
      primitive: ['resource_flip'], color: '#818cf8', min: 6, max: 12, unit: '点',
      desc: v => `【全职业通用】每次对敌人施加硬控或推进 Boss 共振失谐条时，立即回复 [${v}点] 主资源（ICD 0.5s）！`,
    },
  ];
  const ASPECT_MAP = {};
  ASPECTS.forEach(a => { ASPECT_MAP[a.id] = a; });

  // 红名 Boss 专属职业传世暗金（12 件，100% 仅由红名大 Boss 稀有掉落）
  const SIGNATURE_UNIQUES = {
    rover_thunder: [
      {
        id: 'uniq_thunder_blade', name: '千古洑流·共鸣', slot: 'weapon', color: '#38bdf8',
        tagInjections: [{ whenHasAnyTag: ['star', 'blood'], addTags: ['thunder'] }],
        min: 90, max: 150, unit: '%',
        desc: v => `【传世暗金·标签转嫁】将全部【衍射】与【湮灭】技能注入【导电】标签；暴击命中【感电】目标时劈落连锁雷光剑芒（[${v}%] 伤害，ICD 1.2s，LHC=0）！`,
      },
      {
        id: 'uniq_dragon_crown', name: '岁主青龙星冕', slot: 'helmet', color: '#2dd4bf',
        min: 14, max: 22, unit: '%',
        desc: v => `【传世暗金·岁主御令】共鸣游龙在场时全技能额外获得 +[${v}%][x] 独立增伤（独鸣剑意流同样全额生效！），且【临渊解放·超频】持续延长 3 秒！`,
      },
      {
        id: 'uniq_blood_plate', name: '今州不灭玄铠', slot: 'armor', color: '#f43f5e',
        min: 25, max: 40, unit: '%',
        desc: v => `【传世暗金·强固湮爆】【强固】态减伤由 15% 升至 24%；每 5 秒将自身强固值的 [${v}%] 引爆为 170 范围暗红冲击波并施加 4 秒【湮灭蚀伤】！`,
      },
      {
        id: 'uniq_star_pendant', name: '黑海岸星轨坠', slot: 'neck', color: '#fbbf24',
        min: 24, max: 38, unit: '%',
        desc: v => `【传世暗金·回响处决】【回响之音·破空】与【激昂斩裂】必定施加【易伤】；对生命 <45% 或共振失谐倒地敌人独立增伤 +[${v}%][x]！`,
      },
      {
        id: 'uniq_paralyze_band', name: '时滞共鸣星戒', slot: 'ringL', color: '#5eead4',
        min: 45, max: 75, unit: '%',
        desc: v => `【传世暗金·破韧回响】所有攻击推进 Boss 共振失谐效率提升 +[${v}%]；击破 Boss 失谐条瞬间回满共鸣能量并立即刷新【回响之音·破空】冷却！`,
      },
      {
        id: 'uniq_overlord_bracer', name: '鸣渊裂空护腕', slot: 'wristR', color: '#fb923c',
        min: 4, max: 6, unit: '%',
        desc: v => `【传世暗金·蓄鸣压制】每次【基础技】叠 1 层鸣意（上限 8 层），下一次【核心技】清空层数，每层 +[${v}%][x] 独立增伤，满 8 层必定触发【压制】！`,
      },
    ],
    carlotta: [
      {
        id: 'uniq_last_dance', name: '死与舞', slot: 'weapon', color: '#e11d48',
        tagInjections: [{ whenHasAnyTag: ['crystal', 'ballistic'], addTags: ['artifice'] }],
        min: 22, max: 36, unit: '%',
        desc: v => `【传世暗金·专武标签转嫁】将你的全部【晶化】与【实弹】技能同时注入【技艺】标签；施放【暴力美学】或【致死以终】后 6 秒内，【技艺】技能独立增伤 +[${v}%][x]！`,
      },
      {
        id: 'uniq_mirror_crown', name: '镜向箔礼冠', slot: 'helmet', color: '#38bdf8',
        min: 70, max: 110, unit: '%',
        desc: v => `【传世暗金·形态压缩】【死兆】由 4 发压缩为 2 发超载双联狙击（单发伤害 ×2.5，总伤 +25%）；且每次打满灵萃激活【终幕】时自动免费射 1 发 [${v}%] 威力【死兆】（ICD 4s，LHC=0）！`,
      },
      {
        id: 'uniq_crystal_gown', name: '莫塔里晶心裙', slot: 'armor', color: '#a5f3fc',
        min: 14, max: 24, unit: '%',
        desc: v => `【传世暗金·欧泊护心】常驻提供 [${v}%] 独立减伤与 +15% 移动速度；受到致命伤时碎裂护心欧泊抵挡致死、回 35% 血并震退周围敌人（ICD 35s）！`,
      },
      {
        id: 'uniq_crimson_signet', name: '莫塔里猩红印戒', slot: 'ringL', color: '#f43f5e',
        min: 18, max: 28, unit: '%',
        desc: v => `【传世暗金·解离蔓延】施加【解离】时自动蔓延至周围 145 范围内所有敌人；对同时带有【解离】与【霜渐】的目标暴击独立增伤 +[${v}%][x]！`,
      },
      {
        id: 'uniq_prism_pendant', name: '拉古那欧泊吊坠', slot: 'neck', color: '#38bdf8',
        min: 80, max: 130, unit: '%',
        desc: v => `【传世暗金·追踪晶矛】施放【核心】或【掌控】技能时，额外向随机敌人射出追踪欧泊晶矛造成 [${v}%] 伤害并叠加 2 层【霜渐】（ICD 0.8s，LHC=0）！`,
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

  // 词缀精英池
  const ELITE_AFFIXES = {
    molten:   { id: 'molten',   name: '熔火', color: '#fb923c', desc: '死后 1.5 秒引爆高伤热熔红圈' },
    frozen:   { id: 'frozen',   name: '冷凝', color: '#38bdf8', desc: '周期召唤寒霜脉冲圈，爆炸冻结 1.4 秒' },
    storm:    { id: 'storm',    name: '导电', color: '#a855f7', desc: '周期召唤高频雷云劈击玩家' },
    vampiric: { id: 'vampiric', name: '汲能', color: '#f43f5e', desc: '攻击命中吸取生命恢复自身' },
    shielded: { id: 'shielded', name: '晶盾', color: '#5eead4', desc: '周期展开吸收伤害的青蓝能量盾' },
    jailer:   { id: 'jailer',   name: '禁锢', color: '#c084fc', desc: '周期展开紫色声痕牢笼定身 1.4 秒' },
  };
  const ELITE_AFFIX_KEYS = Object.keys(ELITE_AFFIXES);

  // 特殊装备词缀
  const SPECIAL_EFFECTS = {
    paralyze:  { id: 'paralyze',  name: '导电麻痹', color: '#38bdf8', desc: '攻击有 12% 概率麻痹敌人 1.5 秒并释放电锁特效。' },
    protect:   { id: 'protect',   name: '声骸护身', color: '#5eead4', desc: '受击时消耗 8 点共鸣能量抵消 28% 伤害并弹出护身波纹。' },
    revive:    { id: 'revive',    name: '复苏回响', color: '#fbbf24', desc: '致命伤触发【共鸣复苏】：原地回满生命并震退敌人（50秒冷却）。' },
    bloodlust: { id: 'bloodlust', name: '超频嗜血', color: '#f43f5e', desc: '生命低于 45% 时激活超频：吸血翻倍且攻击速度 +20%。' },
  };

  // 外观幻化图鉴（纯鸣潮风格，默认支持一键隐藏幻化展示官方原版立绘人物）
  const APPEARANCES = {
    weapon: [
      { id: 'iron',      name: '原初迅刀·鸣雨', tier: 1, color: '#94a3b8', trail: '#cbd5e1', desc: '初入今州的基础迅刀' },
      { id: 'axe',       name: '今州守望重刃',  tier: 2, color: '#38bdf8', trail: '#7dd3fc', desc: '边庭制式重刃，苍蓝流光' },
      { id: 'crescent',  name: '千古洑流',      tier: 3, color: '#5eead4', trail: '#99f6e4', desc: '常驻五星迅刀，清辉如水' },
      { id: 'scepter',   name: '赫奕流明',      tier: 4, color: '#d9b872', trail: '#fde68a', desc: '暗金流明圣刃，星痕环绕' },
      { id: 'twinblade', name: '死与舞·绯红',   tier: 5, color: '#f43f5e', trail: '#fda4af', desc: '莫塔里绯红欧泊晶刃' },
      { id: 'tulong',    name: '苍鳞千嶂',      tier: 6, color: '#2dd4bf', trail: '#5eead4', desc: '青龙共鸣重刃，电弧奔涌' },
      { id: 'kaitian',   name: '岁主终鸣神剑',  tier: 7, color: '#fbbf24', trail: '#fef08a', desc: '悬浮星棱光刃，裂空星辉拖尾' },
    ],
    armor: [
      { id: 'novice',  name: '原版官方礼装',   tier: 1, coat: '#0f141d', trim: '#d9b872', wing: null,      desc: '官方原版角色经典剪裁' },
      { id: 'woma',    name: '今州夜归战袍',   tier: 2, coat: '#0f1f2e', trim: '#38bdf8', wing: null,      desc: '夜归军制式幽蓝肩甲' },
      { id: 'zuma',    name: '黑海岸鎏金斗篷', tier: 4, coat: '#211810', trim: '#eab308', wing: 'cape',    desc: '黑海岸守望者鎏金披风' },
      { id: 'chiyue',  name: '莫塔里绯红晶翼', tier: 5, coat: '#240f17', trim: '#f43f5e', wing: 'flame',   desc: '绯红欧泊光羽，歌剧盛装' },
      { id: 'thunder', name: '乘霄岁主龙翼',   tier: 6, coat: '#0c1d28', trim: '#5eead4', wing: 'thunder', desc: '岁主高频结晶双翼展开' },
      { id: 'emperor', name: '索拉里斯星穹翼', tier: 7, coat: '#1b1410', trim: '#fbbf24', wing: 'solar',   desc: '金耀声痕星环与神翼' },
    ],
    helmet: [
      { id: 'none',    name: '原版默认发型',   tier: 1, color: '#232a32', desc: '展示角色官方原版经典造型' },
      { id: 'circlet', name: '拉古那星纹额饰', tier: 2, color: '#38bdf8', desc: '欧泊冰蓝发带额饰' },
      { id: 'horn',    name: '岁主苍龙角冠',   tier: 5, color: '#5eead4', desc: '晶莹青龙共鸣双角' },
      { id: 'crimson', name: '莫塔里绯钻王冕', tier: 6, color: '#f43f5e', desc: '悬浮猩红欧泊王冕' },
      { id: 'halo',    name: '声痕鎏金光环',   tier: 7, color: '#fbbf24', desc: '脑后旋转的鸣潮鎏金四芒光环' },
    ],
    cape: [
      { id: 'scarf_crimson', name: '朱砂围巾',     tier: 1, color: '#d62848', desc: '飘逸绯红长围巾' },
      { id: 'scarf_teal',    name: '今州青岚围巾', tier: 1, color: '#2dd4bf', desc: '共鸣流光青碧围巾' },
      { id: 'cape_gold',     name: '黑海岸金披风', tier: 1, color: '#c89b4b', desc: '深纹鎏金礼服披风' },
      { id: 'cape_frost',    name: '乘霄初雪披风', tier: 1, color: '#38bdf8', desc: '乘霄山寒霜披风' },
      { id: 'wing_thunder',  name: '岁主晶翼',     tier: 1, color: '#5eead4', desc: '高频声痕结晶双翼' },
      { id: 'wing_crimson',  name: '绯红欧泊翼',   tier: 1, color: '#e11d48', desc: '莫塔里绯红晶焰双翼' },
      { id: 'none',          name: '隐去披风',     tier: 1, color: '#64748b', desc: '纯净展现服装背部剪裁' },
    ],
    hair: [
      { id: 'default', name: '原版发色', tier: 1, color: '#e2e8f0', desc: '官方原版经典发色（漂泊者黑 / 珂莱塔银白）' },
      { id: 'frost',   name: '乘霄霜银', tier: 1, color: '#bae6fd', desc: '清冷初雪霜色发泽' },
      { id: 'rose',    name: '欧泊樱辉', tier: 1, color: '#fbcfe8', desc: '淡淡欧泊晶彩发泽' },
      { id: 'crimson', name: '暗夜绯棕', tier: 1, color: '#881337', desc: '深邃暗夜酒红发泽' },
    ],
    presets: [
      { id: 'canon',   name: '原版经典', weapon: 'iron',      armor: 'novice',  helmet: 'none',    cape: 'auto',          hair: 'default' },
      { id: 'snow',    name: '乘霄初雪', weapon: 'crescent',  armor: 'woma',    helmet: 'circlet', cape: 'scarf_crimson', hair: 'default' },
      { id: 'crimson', name: '莫塔里盛装', weapon: 'twinblade', armor: 'chiyue', helmet: 'crimson', cape: 'wing_crimson',  hair: 'default' },
      { id: 'thunder', name: '岁主龙域', weapon: 'tulong',    armor: 'thunder', helmet: 'horn',    cape: 'wing_thunder',  hair: 'frost'   },
      { id: 'gold',    name: '黑海岸鎏金', weapon: 'kaitian', armor: 'emperor', helmet: 'halo',    cape: 'cape_gold',     hair: 'default' },
    ],
  };

  // ============================================================
  // 9 张《鸣潮》原版多生态递进地图 + 40 种官方残象/精英/红名 Boss 精灵
  // ============================================================
  const MAPS = [
    {
      id: 'jinzhou_city', index: 0, name: '今州城', sub: '安全区 · 边庭中枢信标', safe: true,
      recLv: 1, mobLv: 1, tier: 1, width: 1400, height: 1000,
      theme: { bg: '#101722', grid: 'rgba(229, 190, 103, 0.08)', accent: '#e5be67', tile: 'jinzhou' },
      mobs: [], boss: null,
    },
    {
      id: 'central_plains', index: 1, name: '中曲台地', sub: 'Lv.1 ~ 10 · 残象初现', safe: false,
      recLv: 1, mobLv: 4, tier: 1, width: 2000, height: 1450,
      fodderTarget: 46, eliteTarget: 4, eliteAffixCount: 1, bossRespawn: 50,
      theme: { bg: '#0f1c18', grid: 'rgba(74, 222, 128, 0.06)', accent: '#4ade80', tile: 'plains' },
      mobs: [
        { name: '呜咔咔',   hp: 65,  atk: 11, def: 2, exp: 16, gold: 10, speed: 76, radius: 16, color: '#a78bfa', shape: 'beast',  sprite: 'assets/mobs/mob_wukaka.png' },
        { name: '叮咚咚',   hp: 88,  atk: 14, def: 4, exp: 21, gold: 13, speed: 70, radius: 16, color: '#7dd3fc', shape: 'golem',  sprite: 'assets/mobs/mob_dingdong.png' },
        { name: '先锋幼岩', hp: 118, atk: 18, def: 5, exp: 26, gold: 17, speed: 64, radius: 18, color: '#94a3b8', shape: 'golem',  sprite: 'assets/mobs/mob_vanguard.png' },
      ],
      eliteTpl: { name: '箭簇熊', hp: 780, atk: 28, def: 10, exp: 185, gold: 140, ore: 4, speed: 74, radius: 28, sprite: 'assets/mobs/elite_chasm.png' },
      boss: {
        name: '鸣钟之龟', title: '钟鸣古兽', lv: 10,
        hp: 5800, atk: 78, def: 26, exp: 780, gold: 720, ore: 18,
        speed: 78, radius: 42, color: '#5eead4', shape: 'boss_golem', sprite: 'assets/mobs/boss_bellturtle.png',
        skillName: '古钟震荡波', skillCd: 6.0, skillRadius: 135, skillMult: 1.9,
      },
    },
    {
      id: 'dim_forest', index: 2, name: '怨鸟泽', sub: 'Lv.10 ~ 20 · 诡谲雾林', safe: false,
      recLv: 10, mobLv: 14, tier: 2, width: 2050, height: 1500,
      fodderTarget: 50, eliteTarget: 5, eliteAffixCount: 1, bossRespawn: 60,
      theme: { bg: '#0e191c', grid: 'rgba(52, 211, 153, 0.07)', accent: '#34d399', tile: 'mire' },
      mobs: [
        { name: '刺玫菇（稚形）', hp: 270, atk: 37, def: 13, exp: 48, gold: 28, speed: 76, radius: 16, color: '#a855f7', shape: 'bug',   sprite: 'assets/mobs/mob_shroom.png' },
        { name: '咔嚓嚓',         hp: 330, atk: 44, def: 17, exp: 58, gold: 34, speed: 82, radius: 17, color: '#fb923c', shape: 'orc',   sprite: 'assets/mobs/mob_kachacha.png' },
        { name: '游弋蝶',         hp: 250, atk: 34, def: 12, exp: 45, gold: 26, speed: 88, radius: 15, color: '#5eead4', shape: 'bug',   sprite: 'assets/mobs/mob_butterfly.png' },
      ],
      eliteTpl: { name: '车刃镰', hp: 4600, atk: 125, def: 46, exp: 640, gold: 460, ore: 8, speed: 84, radius: 29, sprite: 'assets/mobs/elite_carapace.png' },
      boss: {
        name: '哀声鸷', title: '泽渊哀翼', lv: 20,
        hp: 21000, atk: 215, def: 78, exp: 2600, gold: 2100, ore: 34,
        speed: 92, radius: 44, color: '#c4b5fd', shape: 'boss_dragon', sprite: 'assets/mobs/boss_aix.png',
        skillName: '哀鸣羽暴', skillCd: 5.5, skillRadius: 148, skillMult: 2.0,
      },
    },
    {
      id: 'tiger_maw', index: 3, name: '虎口山脉', sub: 'Lv.20 ~ 32 · 辉萤矿渊', safe: false,
      recLv: 20, mobLv: 25, tier: 3, width: 2100, height: 1500,
      fodderTarget: 52, eliteTarget: 5, eliteAffixCount: 1, bossRespawn: 70,
      theme: { bg: '#0e1726', grid: 'rgba(56, 189, 248, 0.08)', accent: '#38bdf8', tile: 'mine' },
      mobs: [
        { name: '冷凝棱镜', hp: 780, atk: 92,  def: 36, exp: 118, gold: 68, speed: 74, radius: 17, color: '#38bdf8', shape: 'mage',  sprite: 'assets/mobs/mob_glacioprism.png' },
        { name: '釉变幼岩', hp: 920, atk: 106, def: 42, exp: 138, gold: 80, speed: 70, radius: 17, color: '#5eead4', shape: 'golem', sprite: 'assets/mobs/mob_glazerock.png' },
        { name: '咕咕河豚', hp: 820, atk: 96,  def: 38, exp: 124, gold: 72, speed: 84, radius: 16, color: '#7dd3fc', shape: 'beast', sprite: 'assets/mobs/mob_puffer.png' },
      ],
      eliteTpl: { name: '巡哨机傀', hp: 13500, atk: 295, def: 115, exp: 1650, gold: 1180, ore: 14, speed: 84, radius: 30, sprite: 'assets/mobs/elite_sentinel.png' },
      boss: {
        name: '辉萤军势', title: '冰窟寒主', lv: 32,
        hp: 62000, atk: 490, def: 185, exp: 6800, gold: 5200, ore: 56,
        speed: 88, radius: 44, color: '#38bdf8', shape: 'boss_golem', sprite: 'assets/mobs/boss_lampylumen.png',
        skillName: '辉萤冰簇阵', skillCd: 5.4, skillRadius: 158, skillMult: 2.1,
      },
    },
    {
      id: 'guixu_port', index: 4, name: '归墟港市', sub: 'Lv.32 ~ 44 · 焚焰残垣', safe: false,
      recLv: 32, mobLv: 37, tier: 4, width: 2150, height: 1550,
      fodderTarget: 56, eliteTarget: 5, eliteAffixCount: 2, bossRespawn: 80,
      theme: { bg: '#191112', grid: 'rgba(251, 146, 60, 0.08)', accent: '#fb923c', tile: 'guixu' },
      mobs: [
        { name: '熔火虫',   hp: 1850, atk: 195, def: 82,  exp: 260, gold: 145, speed: 94, radius: 16, color: '#fb923c', shape: 'bug',   sprite: 'assets/mobs/mob_lavalarva.png' },
        { name: '热熔棱镜', hp: 2350, atk: 235, def: 98,  exp: 320, gold: 180, speed: 80, radius: 18, color: '#f97316', shape: 'mage',  sprite: 'assets/mobs/mob_fusionprism.png' },
        { name: '通行灯偶', hp: 2100, atk: 218, def: 90,  exp: 290, gold: 165, speed: 86, radius: 17, color: '#ef4444', shape: 'golem', sprite: 'assets/mobs/mob_traffic.png' },
      ],
      eliteTpl: { name: '岩蛛S4型', hp: 36000, atk: 640, def: 260, exp: 4200, gold: 2800, ore: 24, speed: 88, radius: 31, sprite: 'assets/mobs/elite_spider.png' },
      boss: {
        name: '燎照之骑', title: '焚焰骑将', lv: 44,
        hp: 175000, atk: 1080, def: 410, exp: 17500, gold: 12800, ore: 95,
        speed: 96, radius: 46, color: '#fb923c', shape: 'boss_demon', sprite: 'assets/mobs/boss_inferno.png',
        skillName: '焚焰冲锋斩', skillCd: 5.2, skillRadius: 172, skillMult: 2.2,
      },
    },
    {
      id: 'whining_mire', index: 5, name: '无明湾·无音区', sub: 'Lv.44 ~ 56 · 朔雷海蚀', safe: false,
      recLv: 44, mobLv: 49, tier: 5, width: 2150, height: 1550,
      fodderTarget: 56, eliteTarget: 6, eliteAffixCount: 2, bossRespawn: 90,
      theme: { bg: '#131122', grid: 'rgba(168, 85, 247, 0.09)', accent: '#a855f7', tile: 'thunder' },
      mobs: [
        { name: '阿嗞嗞',   hp: 4400, atk: 440, def: 175, exp: 620, gold: 340, speed: 84, radius: 17, color: '#fde047', shape: 'mage',  sprite: 'assets/mobs/mob_azizi.png' },
        { name: '呼咻咻',   hp: 4100, atk: 485, def: 165, exp: 640, gold: 355, speed: 90, radius: 16, color: '#5eead4', shape: 'bug',   sprite: 'assets/mobs/mob_huxiuxiu.png' },
        { name: '气动棱镜', hp: 4600, atk: 460, def: 185, exp: 635, gold: 350, speed: 82, radius: 18, color: '#34d399', shape: 'golem', sprite: 'assets/mobs/mob_aeroprism.png' },
      ],
      eliteTpl: { name: '聚械机偶', hp: 92000, atk: 1420, def: 580, exp: 10500, gold: 6800, ore: 40, speed: 88, radius: 32, sprite: 'assets/mobs/elite_mech.png' },
      boss: {
        name: '朔雷之鳞', title: '雷渊裁决', lv: 56,
        hp: 460000, atk: 2350, def: 900, exp: 44000, gold: 31000, ore: 155,
        speed: 96, radius: 48, color: '#a855f7', shape: 'boss_thunder', sprite: 'assets/mobs/boss_thundering.png',
        skillName: '朔雷天罚落', skillCd: 5.0, skillRadius: 182, skillMult: 2.3,
      },
    },
    {
      id: 'mt_firmament', index: 6, name: '乘霄山·盘龙崖', sub: 'Lv.56 ~ 70 · 岁主初雪', safe: false,
      recLv: 56, mobLv: 62, tier: 6, width: 2200, height: 1600,
      fodderTarget: 58, eliteTarget: 6, eliteAffixCount: 2, bossRespawn: 100,
      theme: { bg: '#111a26', grid: 'rgba(125, 211, 252, 0.09)', accent: '#7dd3fc', tile: 'firmament' },
      mobs: [
        { name: '寒霜陆龟', hp: 12200, atk: 980,  def: 430, exp: 1520, gold: 820, speed: 78, radius: 18, color: '#7dd3fc', shape: 'golem', sprite: 'assets/mobs/mob_hoartoise.png' },
        { name: '衍射棱镜', hp: 13000, atk: 1080, def: 455, exp: 1650, gold: 880, speed: 86, radius: 18, color: '#fde047', shape: 'mage',  sprite: 'assets/mobs/mob_spectroprism.png' },
        { name: '愚金幼岩', hp: 14200, atk: 1130, def: 485, exp: 1760, gold: 940, speed: 82, radius: 19, color: '#fbbf24', shape: 'golem', sprite: 'assets/mobs/mob_foolrock.png' },
      ],
      eliteTpl: { name: '游鳞机枢', hp: 235000, atk: 3100, def: 1260, exp: 26000, gold: 16500, ore: 66, speed: 92, radius: 33, sprite: 'assets/mobs/elite_lumiscale.png' },
      boss: {
        name: '角', title: '今州岁主 · 共鸣试炼', lv: 70,
        hp: 1220000, atk: 5100, def: 1950, exp: 112000, gold: 76000, ore: 255,
        speed: 90, radius: 52, color: '#fbbf24', shape: 'boss_dragon', sprite: 'assets/mobs/boss_jue.png',
        skillName: '岁主时序天雷', skillCd: 4.8, skillRadius: 202, skillMult: 2.4,
      },
    },
    {
      id: 'ragunna_suburb', index: 7, name: '拉古那·咏叹回廊', sub: 'Lv.70 ~ 85 · 黎那汐塔', safe: false,
      recLv: 70, mobLv: 76, tier: 7, width: 2250, height: 1600,
      fodderTarget: 60, eliteTarget: 6, eliteAffixCount: 2, bossRespawn: 110,
      theme: { bg: '#151926', grid: 'rgba(225, 29, 72, 0.09)', accent: '#e11d48', tile: 'ragunna' },
      mobs: [
        { name: '浮灵偶·海德', hp: 28000, atk: 2150, def: 900,  exp: 3400, gold: 1800, speed: 90, radius: 18, color: '#c084fc', shape: 'mage',  sprite: 'assets/mobs/mob_nimbus.png' },
        { name: '魔术先生',   hp: 25800, atk: 2380, def: 840,  exp: 3520, gold: 1880, speed: 94, radius: 17, color: '#60a5fa', shape: 'mage',  sprite: 'assets/mobs/mob_magician.png' },
        { name: '欺诈奇藏',   hp: 31000, atk: 2300, def: 960,  exp: 3750, gold: 2040, speed: 88, radius: 19, color: '#f43f5e', shape: 'golem', sprite: 'assets/mobs/mob_chest.png' },
      ],
      eliteTpl: { name: '浮灵偶', hp: 580000, atk: 6800, def: 2750, exp: 64000, gold: 39000, ore: 110, speed: 94, radius: 34, sprite: 'assets/mobs/elite_chopchop.png' },
      boss: {
        name: '罗蕾莱', title: '夜幕歌伶', lv: 85,
        hp: 3200000, atk: 11200, def: 4250, exp: 285000, gold: 185000, ore: 420,
        speed: 98, radius: 52, color: '#38bdf8', shape: 'boss_king', sprite: 'assets/mobs/boss_lorelei.png',
        skillName: '苍月夜曲咏叹', skillCd: 4.6, skillRadius: 216, skillMult: 2.5,
      },
    },
    {
      id: 'tacet_abyss', index: 8, name: '悲叹墓岛·无音深渊', sub: 'Lv.85 ~ 100 · 终焉歌剧', safe: false,
      recLv: 85, mobLv: 92, tier: 8, width: 2300, height: 1650,
      fodderTarget: 62, eliteTarget: 6, eliteAffixCount: 2, bossRespawn: 120,
      theme: { bg: '#160d17', grid: 'rgba(244, 63, 94, 0.10)', accent: '#f43f5e', tile: 'abyss' },
      mobs: [
        { name: '湮灭棱镜', hp: 68000, atk: 4800, def: 2050, exp: 8200, gold: 4400, speed: 90, radius: 19, color: '#c084fc', shape: 'mage',  sprite: 'assets/mobs/mob_havocprism.png' },
        { name: '晶螯蝎',   hp: 76000, atk: 5350, def: 2250, exp: 9100, gold: 4900, speed: 94, radius: 19, color: '#fb7185', shape: 'bug',   sprite: 'assets/mobs/mob_crab.png' },
        { name: '寂寞小姐', hp: 82000, atk: 5100, def: 2420, exp: 9600, gold: 5200, speed: 88, radius: 20, color: '#f43f5e', shape: 'orc',   sprite: 'assets/mobs/mob_loneliness.png' },
      ],
      eliteTpl: { name: '巨布偶', hp: 1480000, atk: 14800, def: 6100, exp: 160000, gold: 96000, ore: 185, speed: 96, radius: 36, sprite: 'assets/mobs/elite_cuddle.png' },
      boss: {
        name: '赫卡忒', title: '终焉歌剧主宰', lv: 100,
        hp: 8600000, atk: 24500, def: 9400, exp: 720000, gold: 480000, ore: 750,
        speed: 100, radius: 56, color: '#e11d48', shape: 'boss_emperor', sprite: 'assets/mobs/boss_hecate.png',
        skillName: '终焉绯红轮舞', skillCd: 4.3, skillRadius: 235, skillMult: 2.65,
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
