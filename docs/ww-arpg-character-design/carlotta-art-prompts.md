# 珂莱塔（Carlotta）网页版 Gemini 美术资源需求与 Prompt 手册

> **适用项目**：《鸣潮·传奇：苍雷霸业》（`d:\传奇`）  
> **交付目标**：为多角色独立存档建号系统与新职业「珂莱塔（Carlotta）」准备高一致性静态立绘、头像、职业徽章与大招特写横幅。  
> **存放目录**：请将最终确认的图片直接保存到 **`d:\传奇\assets\`** 目录下，文件名与下表严格一致（若网页版 Gemini 导出为 `.jpg` / `.jpeg` / `.webp`，保存为下表同名即可，后续接入代码时我会按实际扩展名自动对齐或做格式适配）。

---

## 一、资源总览清单

| 编号 | 建议文件名（放 `d:\传奇\assets\`） | 优先级 | 宽高比 | 建议分辨率 | 游戏内使用位置 |
| :---: | --- | :---: | :---: | :---: | --- |
| **01** | `carlotta_card.png` | **必做（建议最先生成！）** | `3:4` 竖版 | `960×1280` 或更高 | 新建角色二选一卡片、多角色存档槽主立绘 |
| **02** | `carlotta_portrait.png` | **必做** | `1:1` 正方形 | `512×512` ~ `1024×1024` | 左上角 HUD 头像、角色装备面板头像、存档小图标 |
| **03** | `carlotta_emblem.png` | **必做** | `1:1` 正方形 | `512×512` ~ `1024×1024` | 「莫塔里家族秘匣」专精徽章、终极技槽底纹、职业角标 |
| **04** | `carlotta_ult_cutin.png` | **必做** | `16:9` 横版 | `1344×768` ~ `1920×1080` | 释放「新浪潮时代·致死以终」时的战场电影感 Cut-in 横幅 |
| **05** | `rover_card.png` | **可选加分** | `3:4` 竖版 | `960×1280` 或更高 | 漂泊战神选人卡片（若暂不生成，代码将自动复用现有 `hero_portrait.jpg`） |

> **为什么推荐先生成 `01 carlotta_card.png`？**  
> 在网页版 Gemini 中，**先敲定一张最满意的半身立绘（图 01）作为“角色设定锚点”**，再在**同一个对话窗口**里引用/上传图 01 去生成 `02 头像` 和 `04 大招特写`，能让五官、发型、发饰与礼服细节保持极高一致性，避免“三张图画成三个人”。

---

## 二、全局视觉铁律与统一色板

为与《鸣潮·传奇》现有的暗黑哥特黑曜石 UI（深黑蓝底 `#0b0e14` + 暗金边框 `#d9b872`）无缝融合，所有图片遵循以下统一美术规范：

- **画风锚定**：高精二次元厚涂插画（Anime Semi-Realistic Painterly Splash Art / 类似《鸣潮》《明日方舟》六星精二与《暗黑破坏神》冷峻宫廷光影的结合），笔触锐利、冰晶与金属质感通透，**拒绝低幼 Q 版、拒绝塑料 3D 感、拒绝纯白刺眼背景**。
- **核心色板（Hex）**：
  - 冰晶白银（头发 / 枪身主色）：`#E8F4FF`
  - 莫塔里冷蓝（冰晶棱镜 / 眼瞳 / 冷光）：`#38BDF8`
  - 碎钻折射高光：`#A5F3FC`
  - 绯红晚礼服 / 缎带点缀：`#E11D48`
  - 贵族暗黑丝绒背景基底：`#0B101B` ~ `#111827`
- **角色外观固定锚点（珂莱塔）**：
  - **发貌**：银白略带极淡薰衣草冰光的飘逸长发（双侧微卷束发配精致暗金蓝晶发饰），精致高冷瓜子脸，冷冽冰蓝色眼瞳，嘴角微扬带优雅从容的杀意。
  - **服饰**：莫塔里家族歌剧贵族风战斗洋装——黑丝绒与绯红高腰收身礼服裙，缀有银白蕾丝边、雕花暗金扣与折射蓝光的棱面水晶挂饰。
  - **武装**：修长银白雕花冷晶双铳枪（手枪枪身嵌有冰蓝多面体结晶）；开大时组合为科幻贵族风格的冰晶长管狙击步枪。
- **硬性禁令（每条 Prompt 均已内置）**：
  - 严禁出现任何文字、英文单词、数字、LOGO、游戏 UI 血条或画框边线（所有文字与金边由游戏 CSS 渲染）。
  - 严禁画面四周出现白边或纯色边框。

---

## 三、逐张详细规格与可直接复制的 Gemini Prompt

### 图 01（必做 · 建议先画）：选人半身立绘卡 — `carlotta_card.png`

- **尺寸比例**：`3:4` 竖版（建议在提示词中强调 `vertical 3:4 aspect ratio`）
- **展示位置**：多角色独立存档系统的「选择职业 / 新建角色」大厅卡片（大尺寸完整展示，底部 25% 会叠加半透明暗色渐变与职业名文字）
- **构图安全区**：人物位于画面中上部（头顶留 `10%~15%` 呼吸空间，脚/下摆延伸至底部暗影，重要脸部与双手武器放在中上 `70%` 区域，避免被卡片底部文字遮挡）。

#### 中文 Prompt（直接复制给网页版 Gemini）
```text
请生成一张 3:4 竖版高精二次元厚涂角色半身立绘，用于暗黑奇幻 ARPG 游戏的职业选择界面。
角色是一位优雅冷傲的贵族女枪手（莫塔里家族冰晶处决者风格）：银白色泛着淡淡冰蓝光泽的飘逸长发，佩戴精致暗金与蓝水晶发饰，冷冽清澈的冰蓝色眼眸，神情从容而带有一丝危险的优雅。
她身穿黑丝绒与绯红色拼接的欧式贵族战斗晚礼服短裙，饰有白银蕾丝与多面体水晶装饰，双手各持一把修长精致的银白雕花冰晶手枪，枪口隐约散发冰蓝冷光。
角色身后悬浮着 6 枚半透明的菱形冰蓝水晶棱镜，周围漂浮着细碎的钻白冰晶粒子与极淡的绯红丝绒光带。
背景为深邃幽暗的夜间哥特歌剧院穹顶与蓝黑暗影（暗色调，主色 #0B101B 与 #111827），强烈的冷蓝轮廓光勾勒出银发与礼服边缘，画面底部自然渐暗以便叠加界面文字。
人物构图居中偏上，头顶留出适当空间，画风精致细腻、光影层次丰富、质感通透。严禁出现任何文字、水印、边框、Logo 或游戏 UI 元素。
```

#### 英文精调 Prompt（出图质感通常更稳，推荐优先使用）
```text
Create a vertical 3:4 aspect ratio high-end anime semi-realistic painterly character splash art for a dark gothic fantasy ARPG class selection card.
Subject: an elegant, cool-headed aristocratic female gunslinger. Long flowing platinum-silver hair with subtle icy pale-lavender sheen, delicate dark-gold and sapphire crystal hair ornaments, piercing icy sky-blue eyes (#38BDF8), composed aristocratic expression with a hint of lethal grace.
Outfit: tailored gothic opera combat dress in deep obsidian black velvet (#111827) and crimson satin (#E11D48), accented with silver lace, dark-gold filigree, and faceted translucent ice-crystal brooches.
Pose & Weapons: dynamic three-quarter upper-body pose holding a pair of ornate, slender silver-and-cryo flintlock-style futuristic pistols glowing with icy cyan crystal cores (#A5F3FC). Six small faceted diamond-shaped translucent ice crystal prisms float in a graceful arc behind her shoulders, surrounded by shimmering crystal dust and faint crimson ribbon trails.
Lighting & Background: dramatic moody dark gothic opera hall shadow background (#0B101B), crisp cold cyan rim lighting illuminating her silver hair and dress edges, bottom 20% fading naturally into deep dark shadow for UI overlay readability. Leave 12% headroom above her head.
Ultra-detailed brushwork, luminous crystalline reflections, studio gacha splash art quality. No text, no letters, no logo, no UI borders, no frames, no watermark.
```

- **出图自检**：
  - [ ] 比例确实是竖版（高大于宽），人物头顶没被切掉
  - [ ] 银白发 + 冰蓝瞳 + 黑红礼服 + 双铳枪 + 背后菱形浮空冰晶特征清晰
  - [ ] 背景为暗色调，没有大面积刺眼亮白背景，画面无文字

---

### 图 02（必做）：角色头像 — `carlotta_portrait.png`

- **尺寸比例**：`1:1` 正方形
- **展示位置**：主界面左上角 HUD 头像（`44×44px ~ 54×54px` 切角方框）+ 角色面板头像（`64×64px`）+ 存档列表头像
- **构图安全区**：**特写大头/胸像（面部占画面高度约 45%~55%）**，双眼位于画面水平居中、垂直偏上 `42%` 处，四周留 `15%` 暗色边安全区（防止 CSS 切角框裁到耳朵或发饰），**小图缩到 48px 时一眼可辨**！

#### 中文 Prompt（建议在同一对话中附带图 01 发送）
```text
请保持与上一张立绘完全相同的角色外观（银白长发、冰蓝眼瞳、暗金蓝晶发饰、黑红贵族礼服），生成一张 1:1 正方形的游戏角色头像特写。
构图为肩部以上近景特写，面部居中且略微侧头望向镜头，眼神冷冽优雅，一只手轻举银白冰晶手枪靠近肩侧作为点缀，脸颊与银发边缘带有清冷的冰蓝色逆光（#38BDF8）和少量细碎钻白晶尘。
背景为简洁深邃的午夜黑蓝虚化（#0B101B），不要杂乱背景建筑，确保头像缩小到 48x48 像素时轮廓与五官依然清晰醒目。人物头部四周保留约 15% 的暗色安全边距，不要贴边裁切。严禁任何文字、边框或 UI 元素。
```

#### 英文精调 Prompt（推荐附带图 01 发送）
```text
Using the exact same character design from the previous image (platinum-silver hair, icy blue eyes, dark-gold crystal hairpins, black-and-crimson aristocratic opera dress), generate a 1:1 square RPG character portrait icon.
Composition: tight head-and-shoulders close-up centered cleanly in frame, face occupying about 50% of image height, slight three-quarter angle looking confidently toward the viewer, one ornate silver-blue crystal pistol subtly raised near her shoulder.
Lighting & Clarity: clean dark midnight-navy bokeh background (#0B101B) with subtle floating cyan crystal sparks and crisp icy rim light (#38BDF8) + crimson fabric accent (#E11D48) so the silhouette remains instantly readable even when scaled down to a 48x48 pixel HUD icon. Keep 15% dark breathing room around her head for beveled frame cropping.
High-end anime painterly shading, crisp eyes and hair strands. No text, no borders, no frames, no watermark.
```

- **出图自检**：
  - [ ] 缩成缩略图看依然能一眼看清银发、蓝眼和红领口对比
  - [ ] 五官居中，没有被切掉下巴或头顶发饰
  - [ ] 背景干净暗沉，没有多余杂物

---

### 图 03（必做）：莫塔里家族冰晶职业徽章 — `carlotta_emblem.png`

- **尺寸比例**：`1:1` 正方形
- **展示位置**：技能树「莫塔里家族秘匣」专精头图、技能栏终极技槽背景底纹（类似现有青龙徽章 `dragon_emblem.jpg` 的视觉定位）、存档卡片职业角标
- **构图要求**：**完全对称的中心徽章纹章**，四周保留 `18%` 纯黑暗影边距，主体发光高对比。

#### 中文 Prompt
```text
请生成一张 1:1 正方形的暗黑奇幻 ARPG 职业纹章图标（非人物，纯徽章设计），风格庄重华丽、金属与水晶质感极强。
主体设计：以深邃纯黑丝绒暗底（#090D16）为背景，正中央是一枚高度对称的贵族家族徽章——交叉的一对修长银白雕花双枪托举着一颗悬浮的多面体冰蓝钻石棱镜（#38BDF8 与 #A5F3FC 散发清冷微光），棱镜外圈环绕着暗金巴洛克荆棘花纹与两抹暗绯红丝绒缎带装饰（#E11D48），徽章边缘点缀极细的冰晶裂芒与碎钻星光。
构图严格居中对称，徽章主体占画面约 70%，四周留出干净的纯暗黑边缘以便融入深色游戏界面。厚涂写实奇幻图标画风，精雕细琢。严禁出现任何文字、字母、数字或方形画框。
```

#### 英文精调 Prompt
```text
Create a 1:1 square dark fantasy ARPG class emblem icon (no character, pure heraldic crest design).
Subject: a symmetrical, ornate aristocratic crest centered on a deep obsidian-black background (#090D16). At the heart is a luminous faceted icy-blue diamond crystal prism (#38BDF8, #A5F3FC) framed by a pair of crossed slender silver filigree pistols, subtle antique-gold baroque floral scrollwork, and two sharp crimson-ruby accents (#E11D48). Fine crystalline frost shards and diamond light flares radiate softly around the emblem.
Composition: perfectly centered, emblem occupying ~70% of the canvas with clean dark negative space around all edges so it blends seamlessly into a dark RPG UI and skill slot background.
Rich painterly metallic and refractive crystal texture, Diablo-meets-anime luxury crest aesthetic. No text, no letters, no numbers, no outer box border, no watermark.
```

- **出图自检**：
  - [ ] 图案居中对称，没有人物脸孔
  - [ ] 四周边缘足够黑，放进黑金 UI 里不会显得像贴了一块灰方块
  - [ ] 冰蓝水晶 + 银白双枪 + 暗金/绯红点缀辨识度极高

---

### 图 04（必做）：大招「新浪潮时代·致死以终」特写横幅 — `carlotta_ult_cutin.png`

- **尺寸比例**：`16:9` 宽屏横版（游戏中会以斜切电影横幅形式在屏幕上中偏上高速滑入并停留 `0.9s`）
- **展示位置**：释放终极技「新浪潮时代·致死以终」瞬间的全屏气势 Cut-in 演出横幅
- **构图安全区**：**视觉焦点严格锁定在画面中间横向 `55%` 高度带内**（上下各留 20% 动态光效/暗影），因为游戏 CSS 可能会用斜切带（宽扁条）裁切呈现，确保**双眼、眉眼狙击神态与晶化长管狙击镜准星**刚好落在画面中轴水平线上！

#### 中文 Prompt（建议在图 01 的同一对话中发送以锁定角色脸部）
```text
请保持与之前立绘完全相同的银发贵族女枪手角色外观，生成一张 16:9 宽屏横版的日系动作游戏「必杀技特写横幅（Ultimate Cut-in Banner）」，极具电影级爆发张力。
画面构成：极近距离的宽银幕横向动态特写——画面右侧是角色凌厉专注的侧脸与双眸特写（银白长发向左侧疾风飞扬，冷冽发光的冰蓝瞳孔中倒映着一枚精致的菱形狙击准星，神情冷艳决绝），画面左侧延伸出一支正在展开充能的修长银白冰晶长管狙击枪管，枪身环绕着炽烈折射的青白冰晶光环（#A5F3FC）与绯红丝绒能量丝线（#E11D48），漫天碎裂的镜面水晶碎片沿水平方向高速掠过。
构图要求：双眼与狙击枪核心能量线严格落在画面垂直正中央（中间 50% 水平带内），便于游戏用斜切宽屏条裁切展示；背景为极暗蓝黑歌剧星空与高速动态速度线。史诗级二次元动画电影作画品质。严禁任何文字、日文假名、特效字或水印。
```

#### 英文精调 Prompt（推荐在图 01 对话中发送）
```text
Keeping the exact same platinum-silver-haired female aristocratic gunslinger from the previous images, create a 16:9 widescreen anime action RPG "Ultimate Skill Cut-in" cinematic banner.
Composition: extreme dynamic horizontal close-up. On the right third, a sharp side-profile close-up of her face and intensely focused glowing icy-blue eyes (#38BDF8) with a tiny crystal crosshair reflection in her iris, silver hair whipping dramatically toward the left; across the left-to-center, the barrel of her transformed ornate crystalline sniper rifle charging with blazing cyan-white prismatic energy (#A5F3FC), crimson-red energy ribbons (#E11D48), and shattered mirror-crystal shards streaking horizontally at high speed.
Crucial framing rule: keep her eyes and the sniper rifle energy line strictly inside the central horizontal 50% band of the 16:9 frame so the image works cleanly when cropped into a sleek diagonal cinematic cut-in strip. Deep dark midnight-blue speed-line background (#080C14).
Feature-film anime sakuga lighting, explosive crystalline lens flare, razor-sharp painterly detail. Absolutely no text, no manga sound effects, no letters, no borders, no watermark.
```

- **出图自检**：
  - [ ] 横版宽屏，极具大招开启瞬间的速度感与压迫感
  - [ ] 角色眼睛和狙击能量线都在画面垂直正中，上下不会太偏
  - [ ] 画面中没有任何日文/英文拟声词或大招标题文字（文字“新浪潮时代·致死以终”将由游戏动态矢量特效叠加！）

---

### 图 05（可选加分）：漂泊战神选人半身立绘卡 — `rover_card.png`

> **说明**：如果只想先给珂莱塔生图，**可以跳过这一张**——代码会在选人界面自动适配现有的 `assets/hero_portrait.jpg`。但如果你想让新建角色界面的「漂泊战神 vs 珂莱塔」左右两张 `3:4` 竖版大卡片视觉规格 100% 对称霸气，可以顺手生成这一张！

- **尺寸比例**：`3:4` 竖版
- **核心色板**：苍雷金青 `#F5C869` / `#38BDF8` + 暗黑铠袍 `#0F172A` + 青龙雷光 `#22D3EE`

#### 中文 Prompt（可选）
```text
请生成一张 3:4 竖版高精二次元厚涂角色半身立绘，用于暗黑奇幻 ARPG 游戏的职业选择界面（与冰晶女枪手并列展示，保持相同画风与光影质感）。
角色是一位凌厉沉稳的东方苍雷剑士战神（黑发配暗金微挑染，锐利金瞳）：身穿暗黑玄铁与暗金流纹战袍铠甲，单手握持缠绕青金色苍雷电弧的修长战刀/龙纹大剑，周身雷霆环绕，背后暗影中盘踞着一道半透明发着青金光芒的东方苍龙虚影。
背景为雷云翻涌的暗黑苍穹与远古祭坛（深色调 #0B101B），冷青雷光与暖金火光交错勾勒铠甲边缘，画面底部 20% 自然渐暗方便叠加文字。人物居中偏上，头顶留出 12% 呼吸空间。严禁出现任何文字、边框、Logo 或水印。
```

#### 英文精调 Prompt（可选）
```text
Create a vertical 3:4 aspect ratio high-end anime semi-realistic painterly character splash art for a dark gothic fantasy ARPG class selection card, matching the exact painterly quality and dark lighting of an aristocratic icy gunslinger splash art.
Subject: a resolute Eastern thunder-blade warrior. Sharp black hair with subtle dark-gold highlights, fierce amber-gold eyes, wearing sleek obsidian-black and antique-gold battle robes with lightweight dark armor plates. Holding an ornate long blade crackling with azure-and-gold lightning arcs (#38BDF8, #F5C869). Behind him in the dark storm, a majestic translucent spectral azure-gold Eastern dragon coils through thunderclouds.
Lighting & Background: dramatic dark stormy twilight sky (#0B101B), strong azure lightning rim light and warm golden sparks, bottom 20% fading naturally into deep shadow for UI overlay readability. Leave 12% headroom above his head.
Ultra-detailed studio splash art quality. No text, no letters, no logo, no UI borders, no frames, no watermark.
```

---

## 四、网页版 Gemini 出图与落地小贴士

1. **防跑偏铁律（强烈推荐顺序）**：
   - **第 1 步**：新开一个网页版 Gemini 对话，贴入 **图 01（`carlotta_card.png`）** 的英文 Prompt（或中文 Prompt），抽到最满意的 1 张先下载。
   - **第 2 步**：**不要新开对话**！直接在同一个对话中（必要时把刚下载的图 01 拖进对话框作为参考图），依次发送 **图 02（头像）** 和 **图 04（大招特写）**，确保脸型、发饰、礼服 100% 统一。
   - **第 3 步**：另开一个对话生成 **图 03（职业徽章）**（以及可选的 **图 05 漂泊战神**），避免受人物构图干扰。
2. **关于水印与图片格式**：
   - 如果网页版 Gemini 生成图右下角带有极小的白色星标水印，且你懒得手动裁切：**头像与立绘没关系**，我们可以用 CSS 轻微 `scale(1.04)` 或 `object-position` 自动把右下角极小边缘裁在框外，完全不露馅。
   - 无论你下载下来的是 `.png`、`.jpg` 还是 `.webp`，**直接按上面的主文件名放进 `d:\传奇\assets\`**（例如 `carlotta_card.png` 或 `carlotta_card.jpg`），完成后告诉我一声，我在写代码前会先扫描 `d:\传奇\assets\` 里的真实文件名并精确对接！

---

## 五、下一步联调约定

当你把生好的图片放入 `d:\传奇\assets\` 后，直接回复 **“图放好了，开始写代码”**，我会立即按照已对齐的方案执行：
1. 校验 `d:\传奇\assets\` 中所有新图片路径与比例（需要的话自动配齐 CSS 裁切参数）。
2. 实现 **多角色独立存档槽 + 新建角色二选一界面**（老存档自动无损迁入槽位 1，绝不丢档）。
3. 完整实装 **珂莱塔（Carlotta）** 全套玩法（11 个主动技能含强化/二选一分支 + 3 阶莫塔里家族秘匣专精 + 3 关键被动 + 声痕弹药/6 晶质/120 灵萃双资源条 + 12 条威能 + 3 件红名 Boss 专属暗金 + Canvas 2D 精绘实战角色与冰晶/大狙 VFX + 大招 Cut-in 演出）。
4. 运行全套 `node --check` 与 **双职业 3000 帧无头 Node VM 深度压测**验证无 NaN、无卡死、暗金 100% 红名 Boss 专属掉落。
