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

## 阶段 1：官方原版参考锚定 + 内置 `image-generator` 生成与绿幕精抠
> **切勿**让用户手动去网页版复制粘贴生图，也**切勿**仅凭文本记忆盲画原版角色——必须先取官方原图作为视觉硬锚点，直接调用内置 `image-generator` subagent 完成全套生成，归位至 `d:\传奇\assets\` 并实图验收。

1. **前置步骤：获取《鸣潮》官方原版立绘参考**：
   - 优先从公开静态 UI 资源（如 `https://wuthering.gg/images/iconrolepile/T_IconRole_Pile_<pinyin>_UI.png`）拉取至 `scratch/refs/`（若站点受 Cloudflare 验证拦截绝不绕过，改换开放静态源或请用户提供参考图），用 `read_file` 逐项核对发色、发饰、瞳色、服装剪裁与武器细节。
2. **标准角色素材清单**（全部锚定官方原版参考图，零文字/零边框/零水印）：
   - `assets/<id>_card.jpg`（`3:4` 竖版选人半身立绘，冷夜庭院暖灯氛围，头顶留 ~12% 空间）——**最先生成**，作为后续立绘锚点。
   - `assets/<id>_ult_cutin.jpg`（`16:9` 大招特写横幅，**同时引用官方原图与 `<id>_card.jpg`**，双眼与核心能量线落在垂直中间 50% 水平带内以适配斜切裁切）。
   - `assets/sprite_<id>.png`（`256×256` 32-bit 精绘 Q 版全身透明精灵）+ `assets/avatar_<id>.png`（`128×128` 精绘 Q 版头像）：
     - 调用 `image-generator` 基于官方原图生成 **2.5 头身 3/4 朝右（若朝左则水平镜像）精绘像素 Q 版、纯 `#00FF00` 绿幕无地面阴影无零散粒子**原图；
     - 用 Windows 内置 `.NET System.Drawing` 执行严格绿幕抠图（严格绿度阈值保护青绿/天蓝衣饰 + 2 轮边缘去绿溢色 + 脚底对齐紧致裁切），导出 `sprite_<id>.png` 与 `avatar_<id>.png`；
     - 将透明精灵合成到深蓝石砖测试背景上，用 `read_file` **目视确认零绿边、无误抠、比例精致**。
   - （可选）`assets/<id>_emblem.jpg`（`1:1` 居中对称暗底职业纹章，无人物脸孔）。
3. **并发、503 与 429 守则**：
   - 优先**单张串行**生成（单轮最多 1~2 个）；遇到 `HTTP 503 No capacity available` 时用 `schedule(DurationSeconds: 15)` 退避后单张重试；若遇到 `HTTP 429` 配额耗尽严禁重试，如实告知用户。
4. **预览验收**：创建带 `carousel` 与 `RequestFeedback: true` 的预览 Artifact 展示立绘与抠图成图，获用户确认后再推进代码接入。

## 阶段 2：五层代码接入清单
1. **`js/data.js`**：
   - 追加职业专属标签至 `TAG_LABELS`、3 阶「协战/献祭」专精数组，并在 `CLASSES` 注册（`portrait` 指向 `assets/avatar_<id>.png`，`card` 指向 `assets/<id>_card.jpg`，`ultCutin` 指向 `assets/<id>_ult_cutin.jpg`）。
   - 追加 `CLASS_TIER_NAMES.<id>`（T1~T8 职业专属兵器与防具命名 + 推荐套装池）。
   - 追加 10~11 主动技（全含 `classId`、`tags`、`lhc`、`hitbox`、`enhanced`、`branches.A/B`）、3 关键被动（`classId`）、12~16 条机制威能（`classId`）与 6 件红名 Boss 专属传世暗金（`SIGNATURE_UNIQUES.<id>`）。
2. **`js/pixel_art.js`**：
   - 严格对照 `js/data.js` 中的真实技能 ID，为新职业全部 10~11 个主动技逐一添加独立 `case` 绘制互不重复的 `24×24` 像素图标（禁止遗漏落入默认分支）。
3. **`js/engine.js`**：
   - 在 `createDefaultSecondaryResources()` 显式初始化新职业全部次级资源与计时器；确保 `transmog.hideTransmog` 隐藏幻化还原原版人物逻辑兼容。
   - 在 `castSkill` 分发专属技能管线；所有派生伤害强制 `isProc: true`（`LHC = 0`）并设 ICD；在 `recalcStats` / `dealDamageToMob` / `damagePlayer` 接入专精、关键被动、威能与传世暗金。
   - 实现专属自动战斗 AI 分支（远程风筝近墙向地图中心偏转；受定身仍可放技能/解控；兜底基础技回退）。
4. **`js/renderer.js`**：
   - 预加载 `assets/sprite_<id>.png` 与 `assets/<id>_ult_cutin.jpg`；在 `drawHero` 中接入精绘 Q 版透明精灵动态渲染（呼吸弹性、奔跑轻跳倾身、攻击前冲/后坐力、`!app.hidden` 幻化羽翼/神环叠层）及次级资源/技能 VFX。
5. **`js/ui.js` & `css/style.css`**：
   - 在 `getLiveHeroPortraitUrl()` 与幻化大预览区接入 `assets/avatar_<id>.png` / `assets/sprite_<id>.png`；在 `updateHUD()` 的 `#hudSubResRow` 渲染该职业专属次级资源条；检查手机竖屏（`<= 960px`）下 `.hud-top-center` 不会遮挡左上角金币/矿石行。

## 阶段 3：验证与上线
执行 `legend-verify-deploy` 全流程（7 文件语法检查 + 全职业 3000 帧无头挂机与 `PIXEL_ART`/`GameRenderer` 仿真 + 全技能图标 100% 唯一性哈希断言 + 实图目视验收 + 红装回收与多槽位断言），确认全绿后按需提交推送至 GitHub Pages。
