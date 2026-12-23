---
name: legend-new-character
description: >-
  End-to-end production workflow for adding a new playable Wuthering Waves character
  (e.g., Phoebe, Camellya, Daniya) to 《鸣潮·传奇：苍雷霸业》, including direct consistent
  image asset generation via the built-in image-generator (Nano Banana) subagent,
  data/engine/renderer/UI integration checklist, and dual-mode verification.
  Use whenever implementing a new playable class or generating character art assets in d:\传奇.
---

# 鸣潮·传奇：新职业制作与一致性生图流水线

在 `d:\传奇` 新增可玩角色（如 `docs/ww-arpg-character-design/` 中的菲比、椿、达妮娅）时，按以下 3 阶段执行：

## 阶段 1：直接调用内置 `image-generator`（Nano Banana）生成全套一致美术图
> **切勿**让用户手动去网页版复制粘贴生图——直接调用内置 `image-generator` subagent 完成全部静态图生成，归位至 `d:\传奇\assets\` 后再通过轮播图 Artifact 给用户验收。

1. **标准 4 件套素材清单**（均采用 `.jpg` 与既有 `assets/` 一致，零文字/零边框/零水印）：
   - `assets/<id>_card.jpg`（`3:4` 竖版选人半身立绘，底部 20% 自然渐暗，头顶留 ~12% 空间）——**必须最先生成**，作为后续角色外观锚点。
   - `assets/<id>_emblem.jpg`（`1:1` 居中对称暗底职业纹章，无人物脸孔，四周留 ~18% 纯黑边距）。
   - `assets/<id>_portrait.jpg`（`1:1` 头像近景特写，**必须引用 `<id>_card` 的生成路径作为视觉参考**，确保发饰/瞳色/衣领 100% 同一人）。
   - `assets/<id>_ult_cutin.jpg`（`16:9` 大招特写横幅，**引用 `<id>_card` 路径**，双眼与核心能量线严格落在画面垂直中间 50% 水平带内以适配斜切条裁切）。
2. **并发与 503 退避守则**：
   - 单轮最多并行 **1~2** 个 `image-generator` 任务；若遇到 Nano Banana 瞬时 `HTTP 503 No capacity available`，用 `schedule(DurationSeconds: 15)` 退避后改为**单张串行重试**，不要连续突发轰炸。
   - 每生成一张立即用 `read_file` 目视验收无文字/无崩坏，并复制到 `d:\传奇\assets\`。
3. **预览验收**：创建带 `carousel` 与 `RequestFeedback: true` 的预览 Artifact 展示全部成图，获用户确认后再开始写代码。

## 阶段 2：四层代码接入清单
1. **`js/data.js`**：
   - 追加职业专属标签至 `TAG_LABELS`、3 阶「协战/献祭」专精数组、并在 `CLASSES` 注册（含 `defaultSkill`、`portrait`/`card`/`emblem`/`ultCutin`、`primaryResource`、`secondaryResources`、`specSystem`、`highlights`）。
   - 追加 `CLASS_TIER_NAMES.<id>`（T1~T8 职业专属兵器与防具命名 + 推荐套装池）。
   - 追加 10~11 主动技（全含 `classId`、`tags`、`lhc`、`hitbox`、`enhanced`、`branches.A/B`）、3 关键被动（`classId`）、12~16 条机制威能（`classId`）与 6 件红名 Boss 专属传世暗金（`SIGNATURE_UNIQUES.<id>`）。
2. **`js/engine.js`**：
   - 在 `createDefaultSecondaryResources()` 显式初始化新职业全部次级资源与计时器。
   - 在 `castSkill` 分发专属技能管线；所有派生伤害强制 `isProc: true`（`LHC = 0`）并设 ICD；在 `recalcStats` / `dealDamageToMob` / `damagePlayer` 接入专精、关键被动、威能与传世暗金。
   - 实现专属自动战斗 AI 分支（远程风筝近墙向地图中心偏转；受定身仍可放技能/解控；兜底基础技回退）。
3. **`js/renderer.js`**：
   - 预加载 `assets/<id>_ult_cutin.jpg`；在 `drawHero` 分流绘制高辨识度 Canvas 2D 实战模型、次级资源可视化与全套技能/领域 VFX。
4. **`js/ui.js` & `css/style.css`**：
   - 在 `updateHUD()` 的 `#hudSubResRow` 渲染该职业专属次级资源条；确保 `buildSkillBar()` 显示职业终极技徽章底纹与免费连招高亮；确认新建角色大厅卡片自动从 `GAME_DATA.CLASSES` 渲染并兼顾 `<= 960px` 手机端。

## 阶段 3：验证与上线
执行 `legend-verify-deploy` 全流程（6 文件语法检查 + 全职业 3000 帧无头挂机与 `GameRenderer` 渲染仿真 + 红装回收与多槽位断言），确认全绿后按需提交推送至 GitHub Pages。
