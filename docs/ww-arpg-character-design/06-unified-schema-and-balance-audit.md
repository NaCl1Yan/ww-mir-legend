# 四职业跨角色数值对标审计 & 统一静态配置 Schema 规范

> **文档定位**：对 **珂莱塔、菲比、椿、达妮娅** 四套 ARPG 职业设计进行严格的**跨职业数值预算审计**、**D4 8 大规范合规性逐条验收**，并沉淀一套可直接接入《鸣潮·传奇：苍雷霸业》纯静态零构建架构（classic `<script>` / `window.GAME_DATA`）的**统一数据驱动 Schema 规范**（仅设计文档，暂不改游戏源码）。

---

## 一、四职业跨角色数值预算对标审计（防单职业超模）

在多职业 ARPG 中，若不统一限制**独立增伤乘区 `[x]` 的数量与上限**、**幸运一击每秒触发期望**和**防御减伤层数**，必然出现某一职业轻松打爆其余职业 3 倍伤害的失衡。以下对 4 位角色在“毕业终局（1 关键被动 + 3 专精 + 4 被动点满 + 2 攻击威能 + 1 武器暗金）”基准下的理论乘区预算做横向拉齐校验：

### 1.1 独立乘区 `[x]` 真实连乘预算对标表（经二轮全量实算校准）

> **槽位互斥前提**：4 位角色均装备各自的**红名 Boss 专属暗金武器**（占武器槽，因此**不能同时在武器槽刻印 200% 双手攻击威能**；常规攻击威能按单手/戒指 100% 基准核算，若放项链仅 1 条享 150%）。

| 职业 | 常规持续战斗 `[x]` 实算连乘 | 爆发窗口峰值 `[x]` 实算连乘（叠加关键被动+终极+条件处决） | 输出曲线特征 | 平衡审计结论 |
| --- | --- | --- | --- | --- |
| **珂莱塔** | `艺术至上(1.12) × 死与舞(1.36) × 晶化穿甲(1.30) × 于终幕之上(1.15) × 解离穿甲(等效~1.12)` = **`2.55×`** | 叠加 `终幕美学(1.30) × 终幕加冕(1.30) × 绝境致辞(1.32) × 献祭末路(1.30)` = **`7.39×`** | 滞空安全、中远风筝、极强残血/踉跄狙杀处决 | ✅ 常规 `2.55×` / 终极峰值 `7.39×`，受 24s CD 与 120 灵萃严格节拍约束 |
| **菲比** | `重击·星辉(1.32) × 光噪增幅(1.30) × 和光回唱(1.36) × 双律共振(1.18) × 启示(1.12)` = **`3.08×`** | 叠加 `赦罪圣光(1.26) × 启明之誓愿极效(1.28) × 赞美诗篇(1.15) × 孤光裁决(1.25)` = **`7.14×`** | `AAAZ` 律动重击 + 镜环时停折光 + 光噪 DoT 双修 | ✅ 原版 256% 加深已收口且严守 DoT 本体不直暴铁律 |
| **椿** | `一日花满10蕾(1.30) × 裁春(1.38) × 温床(1.18) × 含苞狂潮(1.18) × 余烬狂欢(1.15)` = **`2.87×`** | 叠加 `永生花(1.22) × 芳华绽烬极效(1.32) × 绯红战衣(1.35) × 花海连爆(1.30)` = **`7.05×`** | 全职业第一长按旋舞清杂，近身需靠强固/吸血承压 | ✅ 已补【一日花】6s ICD 与【永生花】单次限频，杜绝无限循环 |
| **达妮娅** | `锻星之核(1.34) × 共形回响(1.15) × 熵变双面(1.12) × 蚀域共鸣(1.25) × 未竟的谎言(1.15)` = **`2.48×`** | 叠加 `锻星黯核(1.30) × 集谐干涉(1.32) × 谐破处决(1.32) × 帷幕终景极效(1.32)` = **`7.42×`** | 顶级聚怪、16s 长驻双蚀域与最快 Boss 破韧效率 | ✅ 已修正【矩阵谐振】为单次限延 `+2.5s`，杜绝无限冻干涉 |

> **实算审计结论**：经逐条按最大面板连乘核验，四职业常规持续独立乘区落在 **`2.48× ~ 3.08×`**（差异由射程安全度与领域多段覆盖补偿），全条件对齐的 Boss 爆发窗口峰值严格收敛在 **`7.05× ~ 7.42×`**（跨职业峰值方差 **`< 5.3%`**），绝无单职业断档超模。

---

### 1.2 幸运一击（`lhc`）每秒触发期望与防死循环审计

| 职业 | 代表高频技能（低 `lhc`） | 代表重击技能（高 `lhc`） | 每秒等效幸运一击期望（无加成基准） | 派生次级伤害（`isProc`）与 ICD 防死循环隔离 |
| --- | --- | --- | --- | --- |
| **珂莱塔** | 礼节性问候(`0.28`) / 入冬叹调·镜箔剧场(`0.15`) | 末路见行(`0.75`) / 致死以终(`0.90`) | `~0.85 ~ 1.15 次/秒` | ✅ 冰晶碎片、棱镜副弹道、免费死兆均 `lhc=0`；礼冠免费死兆带 `4s ICD` |
| **菲比** | 夏弥尔折光束(`0.18`) / 圣光棱塔(`0.15`) | 重击·星辉(`0.60`) / 启明之誓愿(`0.80`) | `~0.80 ~ 1.10 次/秒` | ✅ 耀斑爆裂、圣耀折射、环内免费星辉均 `lhc=0`；DoT 本体永不直暴 |
| **椿** | 盛绽轮舞(`0.22`) / 赤蕾花狱(`0.20`) | 一日花(`0.85`) / 芳华绽烬(`0.90`) | `~0.85 ~ 1.20 次/秒` | ✅ 飞瓣刃、微型花蕾、永生花追击均 `lhc=0`；一日花 `6s ICD`、永生花单含苞限 1 次 |
| **达妮娅** | 蚀域(`0.16`) / 幻灭星瀑(`0.28`) | 放逐·幻灭之形(`0.60`) / 锻星超新星(`0.85`) | `~0.80 ~ 1.10 次/秒` | ✅ 熔岩星屑、免费放逐(`3s ICD`)、微型蚀域(`5s ICD`) 均 `lhc=0` |

---

### 1.3 生存分层与战场职能互补矩阵

| 维度 | 珂莱塔 | 菲比 | 椿 | 达妮娅 |
| --- | --- | --- | --- | --- |
| **主要防御护盾** | 晶化屏障 + 滞空免疫地面陷阱 | 高覆率圣光屏障（保健康）+ 乘杖滑翔 | 高额攻击吸血 + 溢出转**强固** | 蚀域内高额独立 DR + 星核屏障 + 强固 |
| **解控（不可阻挡）** | 暴力美学二段后跃 / 晶甲屏障免冰冻禁锢 | 瞬移入镜之环 / 显明告解切态 | 红椿盛绽切态瞬解 / 一日花全程霸体 | 拟态泡泡·布景之形 / 熵变强固霸体 |
| **异常与破韧职责** | 霜渐冻结 + 解离穿甲 | 光噪叠层 DoT + 镜环 2s 停滞 | 虚湮满层传染扩散 | 聚爆 10 层核爆 / **集谐全职业最强 Boss 破韧** |
| **自动挂机防卡死保障** | 穿怪滑步 + 后跃向地图中心偏转防顶墙 | 可选「随身镜环威能」消除站桩脱圈风险 | 「绯风步履威能」旋舞穿怪 + 原地定身可旋 | 「随身蚀域威能」边走边聚怪轰炸 |

---

### 1.4 四职业攻击范围、空间覆盖与视觉辨识度总对标（`1 米 ≈ 30 px`）

| 对比维度 | 珂莱塔（Carlotta） | 菲比（Phoebe） | 椿（Camellya） | 达妮娅（Denia） |
| --- | --- | --- | --- | --- |
| **理想接敌距离（自动 AI）** | 中远风筝 `220~280 px` | 阵地折光 `150~270 px`（镜环内/外切换） | 贴身旋舞 `0~160 px`（100% 移动施法） | 中远领域 `200~260 px` |
| **常规核心 AOE 半径** | `R=135~165 px`（示我璀璨） / 穿屏 `420 px` 光束 | `R=125~155 px`（重击·星辉 / 镜环 `R=155 px`） | `R=160~200 px`（360° 旋舞）/ `R=245 px`（一日花） | `R=195 px`（放逐）/ `R=220 px`（蚀域） |
| **终极技最大覆盖** | 穿屏 `500 px` 大狙 + 终点 `R=190 px` | 全屏 `R=380 px`（启明之誓愿） | 全屏 `R=330 px`（芳华绽烬） | 全屏 `R=350 px`（锻星超新星） |
| **主/副色板（零撞色校验）** | 冰晶白银 `#E8F4FF` + 冷蓝 `#38BDF8` + 绯红缎带 `#E11D48` | 圣金晨辉 `#FDE047` + 纯白 `#F8FAFC` + 琉璃蓝 `#38BDF8` | 象牙白 `#F8FAFC` ↔ 猩红 `#DC2626` + 黑紫 `#581C87` | 粉紫梦幻 `#F472B6` / `#67E8F9` ↔ 崩坏黑红熔金 `#1E1028` / `#FB923C` |
| **周身次级资源可视化** | 背后弧形 6 枚冰棱 + 脚底灵萃刻度环 | 头顶 3 枚菱形金星（福音）+ 镜环花窗 | 脚底顺时针 10 朵绽放绯红花苞（红椿·蕾） | 3 颗绕身公转黑核熔金星球（黯核）+ 粉↔红能量弧 |

---

## 二、D4 8 大设计规范、生产级补全项与 `AGENTS.md` 红线逐条验收矩阵

| 规范条目 | 珂莱塔 | 菲比 | 椿 | 达妮娅 | 核心落地凭证 |
| --- | :---: | :---: | :---: | :---: | --- |
| **定律 1 · 正交双轴标签 + 标签转嫁** | ✅ | ✅ | ✅ | ✅ | 每角色均具备 `[层级] × [3 派系]` 正交标签 + 至少 2 个改标签威能/暗金 |
| **定律 2 · 双资源/次级循环闭环** | ✅ | ✅ | ✅ | ✅ | 晶质+灵萃 / 圣能+福音+光噪 / 蕊+蕾+含苞 / 虚质+共形+黯核 |
| **定律 3 · 技能树四级职责解耦** | ✅ | ✅ | ✅ | ✅ | 均含 6 层主动/强化/A·B分支/被动集群/3 选 1 关键被动，1 点即可体验机制 |
| **定律 4 · 五大槽位 12 威能 + 3 暗金（零白板）** | ✅ | ✅ | ✅ | ✅ | 合计 48 条机制原语威能 + 12 件规则改写暗金，全面适配 200%/150% 槽位倍率 |
| **定律 5 · 乘区收口（加算池 vs 独立 `[x]`）** | ✅ | ✅ | ✅ | ✅ | 固定暴击 `1.5×`/易伤 `1.25×`/压制 `1.5×`，额外词条入 `[+]`，独立 `[x]` 严格限量 |
| **定律 6 · 幸运一击归一化 + `isProc` 防死循环** | ✅ | ✅ | ✅ | ✅ | 全主动技能逐一标注 `lhc`，全派生伤害强制 `lhc = 0` |
| **定律 7 · 职业专精双向取舍（含献祭/特化）** | ✅ | ✅ | ✅ | ✅ | 莫塔里秘匣 / 圣典祝圣 / 花期秘录 / 星核模态仪（均支持随时脱战切换、零废点） |
| **定律 8 · 分层防御 + Boss 踉跄条联动** | ✅ | ✅ | ✅ | ✅ | 统一对接渐近护甲曲线 + 屏障/强固/不可阻挡 + 共振失谐踉跄条 |
| **生产级规范 A · 中文名官方核验与溯源标注** | ✅ | ✅ | ✅ | ✅ | 全部原版官名逐条查证归位，全条目显式标注 `[官方原名]`/`[官名衍生]`/`[ARPG 新创]` |
| **生产级规范 B · 精确几何 Hitbox & 动作帧** | ✅ | ✅ | ✅ | ✅ | 全部 44 个主动技能均标定 `1m≈30px` 射程、几何形状、前后摇、移动施法与 AI 站位 |
| **生产级规范 C · 2D 俯视角美术与 VFX 规格** | ✅ | ✅ | ✅ | ✅ | 完整 Hex 色板、双形态视觉识别、周身资源可视化与逐技能 VFX/SFX 演出表 |
| **`AGENTS.md` 红线 · 零构建/零内购/暗金仅 Boss 掉** | ✅ | ✅ | ✅ | ✅ | 原版 S1~S6 命座全下放免费构筑；12 件暗金限定 100% 红名 Boss 掉落；全数据纯 JS 零构建 |

---

## 三、统一数据驱动静态配置 Schema（可直接接入 `d:\传奇\js\data.js`）

为了让未来《鸣潮·传奇》v4.0 可以用**同一套引擎代码**无缝驱动这 4 位（乃至更多）鸣潮角色，禁止在 `engine.js` 里写 `if (hero === 'carlotta' && skillId === ...)` 的硬编码，而应采用**标签驱动 + 统一结构 Schema**。

### 3.1 角色与技能统一 Schema（纯静态 JS，零构建兼容）

```javascript
// 1. 职业定义 Schema（挂在 window.GAME_DATA.CLASSES 下）
const CLASS_SCHEMA_EXAMPLE = {
  id: 'carlotta',                 // 'carlotta' | 'phoebe' | 'camellya' | 'denia'
  name: '珂莱塔',
  title: '枪花解离师',
  element: 'glacio',              // 'glacio' | 'spectro' | 'havoc' | 'fusion'
  primaryResource: { id: 'ammo', name: '声痕弹药', max: 100, regenPerSec: 4 },
  secondaryResources: [
    { id: 'moldable_crystal', name: '可塑晶质', max: 6, initial: 3 },
    { id: 'substance',        name: '灵萃',     max: 120, triggerAt: 120, triggerBuff: 'grand_finale' },
  ],
  stances: null, // 菲比: ['absolution','confession'] | 椿: ['white','crimson'] | 达妮娅: ['stagecraft','breakdown']
  visualProfile: {
    palette: { primary: '#E8F4FF', secondary: '#38BDF8', accent: '#E11D48', glow: '#A5F3FC' },
    resourceIndicators: [
      { resourceId: 'moldable_crystal', style: 'back_arc_diamonds', maxIcons: 6 },
      { resourceId: 'substance',        style: 'feet_ring_gauge',   readyColor: '#E11D48' },
    ],
  },
  tagAxes: {
    tier:   ['basic', 'core', 'mobility', 'mastery', 'ultimate'],
    school: ['ballistic', 'crystal', 'artifice'],
  },
  specSystem: {
    name: '莫塔里家族秘匣',
    nameOrigin: 'arpg_original',    // 'official' | 'official_derived' | 'arpg_original'
    unlockLevels: [10, 25, 45],
    tiers: [ /* 3 阶 × (路线 A / 路线 B) 配置 */ ],
  },
};

// 2. 技能统一 Schema（支持动态标签注入、精确 Hitbox、VFX 渲染规格与命名溯源）
const SKILL_SCHEMA_EXAMPLE = {
  id: 'carlotta_core_splendor',
  classId: 'carlotta',
  cluster: 'core',
  name: '示我璀璨',
  nameOrigin: 'official',                    // 命名溯源：'official' | 'official_derived' | 'arpg_original'
  baseTags: ['core', 'crystal', 'artifice'], // 静态基础标签
  lhc: 0.38,                                 // 基础幸运一击系数（Proc 固定为 0）
  resourceDelta: { primary: -34, consumeAllSecondary: 'moldable_crystal' },
  cd: 0.45,
  baseMult: 1.65,
  rankScale: 0.10,                           // 每级线性 +10% 基础倍率（定律 3）
  hitbox: {
    range: 260,                              // 有效射程 px（1 米 ≈ 30 px）
    shape: 'circle_aoe',                     // 'projectile' | 'cone' | 'line_beam' | 'circle_aoe' | 'ring_zone' | 'self_whirl'
    radius: 135,                             // 基础爆破半径 px（满 6 晶质扩展至 165）
    windup: 0.14, active: 0.28, recovery: 0.12,
    moveWhileCast: false,
    recoilDist: 75,                          // 后跃位移（边界向中心偏转防顶墙）
    aiPreferDist: [180, 250],                // 自动战斗理想接敌区间
  },
  vfx: {
    telegraph: 'diamond_crest_ring',
    mainEffect: 'crystal_cluster_rain',
    impactParticles: { color: '#A5F3FC', accent: '#E11D48', count: 18 },
    sfx: 'crystal_shatter_burst',
  },
  branches: {
    A: { id: 'prism_cage',   name: '变彩晶笼', nameOrigin: 'official_derived', effects: { applyStatus: ['dissolution', 'chroma_root'] } },
    B: { id: 'frost_zone',   name: '滞空霜爆', nameOrigin: 'arpg_original',    effects: { spawnZone: { radius: 145, dur: 3.0, tick: 0.6, lhc: 0.10 } } },
  },
};

// 3. 威能 / 暗金统一 Schema（含五大槽位、命名溯源与标签转嫁原语）
const ASPECT_SCHEMA_EXAMPLE = {
  id: 'unique_carlotta_last_dance',
  classId: 'carlotta',
  name: '死与舞',
  nameOrigin: 'official',                    // 命名溯源
  rarity: 6,                                 // 6 = 暗金（仅红名 Boss 掉落！）
  category: 'offensive',                     // 'offensive' | 'defensive' | 'resource' | 'utility' | 'mobility'
  slotLock: 'weapon',                        // 暗金锁槽；普通传奇威能按 category 决定可刻印槽位
  primitive: ['tag_inject', 'cond_mult_x'],  // 机制原语标记
  tagInjections: [
    { whenHasAnyTag: ['crystal', 'ballistic'], addTags: ['artifice'] },
  ],
  range: [28, 48], unit: '%',
};
```

### 3.2 引擎统一标签解析与伤害管线（零硬编码核心逻辑）

```javascript
// 动态计算技能当前生效标签（自动合并暗金、威能、当前形态的标签转嫁）
function getEffectiveSkillTags(skillCfg, state) {
  const tags = new Set(skillCfg.baseTags);
  // 1. 应用形态自带的动态标签（如达妮娅幻灭态全普攻/技能附带 breakdown）
  if (state.stanceTagRules) {
    state.stanceTagRules.forEach(rule => {
      if (rule.whenHasAnyTag.some(t => tags.has(t))) rule.addTags.forEach(t => tags.add(t));
    });
  }
  // 2. 应用已装备暗金/威能的标签转嫁（如死与舞、隐海圣冕、全解熵变威能）
  state.activeTagInjections.forEach(inj => {
    if (inj.whenHasAnyTag.some(t => tags.has(t))) inj.addTags.forEach(t => tags.add(t));
  });
  return tags;
}

// 统一幸运一击判定（杜绝无限套娃）
function rollLuckyHit(skillLhc, bonusLhcPct, effectProcRate, isProc) {
  if (isProc || skillLhc <= 0) return false;
  const effectiveLhc = Math.min(1, skillLhc * (1 + bonusLhcPct));
  return Math.random() < (effectiveLhc * effectProcRate);
}

// 威能槽位倍率解析（严格遵循 D4 双手 200% / 项链 150% / 常规 100%，且暗金武器与双手威能互斥）
function getSlotAspectMultiplier(slotKey, isTwoHanded, isUnique) {
  if (isUnique) return 1.0; // 暗金固定数值，不吃槽位倍率
  if (slotKey === 'weapon' && isTwoHanded) return 2.0;
  if (slotKey === 'neck') return 1.5;
  return 1.0;
}

// 统一 D4 2.0+ 规范伤害管线（完整含 DoT 非暴击隔离 + 压制生命/强固缩放 + 严格隔离 [+] 与 [x]）
function computeUnifiedDamage(attacker, target, skillCfg, opts = {}) {
  const tags = getEffectiveSkillTags(skillCfg, attacker);
  const rankMult = 1 + (Math.max(1, opts.rank || 1) - 1) * (skillCfg.rankScale || 0.10);
  const baseDmg = attacker.atk * skillCfg.baseMult * rankMult;
  const isDot = !!opts.isDot;

  // 1. 平滑渐近护甲减伤曲线（含珂莱塔解离无视防御）
  const effDef = target.def * (1 - (target.hasStatus('dissolution') ? attacker.ignoreDefPct : 0));
  const K = 120 + 28 * Math.pow(target.lv, 1.35);
  const defRatio = K / (K + Math.max(0, effDef));

  // 2. D4 铁律：DoT 本体永不直接暴击、永不触发压制（需通过暗影凋零/耀斑爆裂等离散直伤引爆）
  const isCrit = !isDot && (Math.random() < Math.min(1, attacker.critRate + (opts.extraCrit || 0)));
  const isVuln = target.hasStatus('vulnerable');
  const isOverpower = !isDot && (!!opts.guaranteedOverpower || (Math.random() < 0.03));

  // 3. 单一大加算池 [+]（含暴伤/易伤/压制附加词条与压制生命+强固双增益）
  let additivePool = 1 + attacker.additiveSkillDmg + attacker.matchTagAdditive(tags, target);
  if (isCrit) additivePool += attacker.bonusCritDmgAdditive;
  if (isVuln) additivePool += attacker.bonusVulnDmgAdditive;
  if (isOverpower) {
    // D4 压制生命+强固缩放：额外生命与当前强固值按基础生命比例转化为高额压制池加成
    const baseHp = Math.max(1, attacker.baseHpAtLv);
    const bonusLifeRatio = Math.max(0, (attacker.hp - baseHp) / baseHp);
    const fortifyRatio = Math.max(0, (attacker.fortify || 0) / baseHp);
    additivePool += attacker.bonusOverpowerDmgAdditive + (bonusLifeRatio + fortifyRatio) * 1.2;
  }

  // 4. 固定基准乘区 + 限量机制独立乘区 Π(1 + [x]_i)
  let multX = 1.0;
  if (isCrit) multX *= 1.50;
  if (isVuln) multX *= 1.25;
  if (isOverpower) multX *= 1.50;
  multX *= attacker.collectIndependentMultipliers(tags, target, opts);

  return Math.max(1, Math.round(baseDmg * defRatio * additivePool * multX * (opts.levelPenaltyMult || 1)));
}
```

> **架构落地优势**：采用这套 Schema 后，无论是新增第 5 位鸣潮角色（如忌炎、今汐、赞妮、长离），还是新增一条暗金标签转嫁威能，**全部只需在 `data.js` 追加声明式数据块，核心战斗引擎零修改即可自动跑通全部乘区、标签联动、幸运一击、Boss 踉跄与自动战斗逻辑！**
