---
name: legend-verify-deploy
description: >-
  Run JS syntax checks, 3000-frame headless Node VM combat/AI soak verification
  (detecting NaN coordinates, auto-battle freezes, level suppression, and Boss-only Unique drops),
  and deploy updates of 《鸣潮·传奇：苍雷霸业》 to GitHub Pages.
  Use whenever modifying game logic, balance, AI, rendering, or publishing a new version in d:\传奇.
---

# 鸣潮·传奇：验证与上线流水线

在修改 `d:\传奇` 下的游戏代码后，按以下顺序执行完整验证与 GitHub Pages 部署：

## 1. 全量语法检查（7 文件，沙箱内执行）
对所有前端脚本执行语法校验：
```powershell
node --check "d:\传奇\js\audio.js" && node --check "d:\传奇\js\data.js" && node --check "d:\传奇\js\pixel_art.js" && node --check "d:\传奇\js\engine.js" && node --check "d:\传奇\js\renderer.js" && node --check "d:\传奇\js\ui.js" && node --check "d:\传奇\js\main.js"
```

## 2. 全职业 3000 帧无头挂机 + 像素引擎与渲染器仿真（沙箱内执行）
使用 Node `vm` 同时加载 `audio.js`、`data.js`、`pixel_art.js`、`engine.js` **与 `renderer.js`**（注入带 `createImageData/putImageData` 的 Canvas `Proxy` Stub 与 `FakeImage`），对 `GAME_DATA.CLASSES` 中每个已注册职业执行 **3000 帧（约 100 秒）** 真实挂机与周期 `renderer.render(eng)`，并断言以下全部通过：
1. `anyNaN === false`：全程主角、怪物、Boss 与召唤物（青龙/冰晶棱镜等）坐标均为有限数值。
2. `maxIdleFrames < 45`：无自动战斗卡死（位移、击杀或 `swingAnim > 0.7` 视为活跃，兼顾远程风筝职业站桩输出高血 Boss；同时覆盖界外 `moveTarget` 与刷出 Boss）。
3. `fodderOrEliteUniques === 0`：气氛组与词缀精英零暗金掉落，仅 Boss 触发暗金概率与保底。
4. `renderer.render(eng)` 零异常：拦截 `drawHero` / `drawMapProps` / `drawGroundZones` / `drawMinimap` 等渲染期运行错误（防止 `edit_file` 误匹配等 `node --check` 查不出的问题）。
5. **红装回收与多槽位隔离断言**：新生成 `rarity === 5` 默认 `locked === false`，`salvageBatch(5)` 回收红装并保留 `rarity === 6`；多槽位切档数据隔离且旧版存档迁移正常。
6. 等级差压制生效（低级打高 15+ 级怪物输出压制明显）。
7. **技能像素图标 100% 唯一性断言**：统计 `GAME_DATA.ACTIVE_SKILLS` 全部技能在 `PIXEL_ART.getIconCanvas('skill', sk.id, ...)` 渲染出的 RGBA 哈希集合，必须满足 `uniqueSkillIcons === ACTIVE_SKILLS.length`，彻底杜绝技能 ID 失配导致图标雷同。
8. **全地图像素包 + 隐藏幻化断言**：校验全部地图 `PIXEL_ART.getMapThemePack(m)`、全部 Boss/小怪精灵、`sprite_<id>.png` 渲染路径以及 `eng.toggleHideTransmog()` 正确返回 `hidden: true` 与原版 `novice` 外观。

## 2.5 视觉改动实图目视门禁（触及 `pixel_art.js` 或精灵图时必做）
凡修改像素光栅绘制、角色精灵图或绿幕抠图后，必须使用纯 Node `zlib` PNG 编码或 `.NET System.Drawing` 将精灵/图标合成至深色石砖预览图（输出至 `scratch/`）并用 `read_file` 目视验收，确认无图层遮挡、无绿边、细节清晰后再提交推送。

示例验证命令：
```powershell
node -e '
const fs = require("fs"), vm = require("vm");
const store = {}, noop = () => {};
const fakeCtx = new Proxy({ measureText: t => ({ width: String(t).length * 7 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData: noop }, { get: (t, p) => (p in t ? t[p] : noop) });
const mkCanvas = (w = 1280, h = 720) => { const c = { width: w, height: h, _rgba: null, parentElement: { getBoundingClientRect: () => ({ width: w, height: h }) }, toDataURL: () => "data:image/png;base64,ok" }; c.getContext = () => new Proxy({ ...fakeCtx, putImageData: img => { c._rgba = new Uint8ClampedArray(img.data); } }, { get: (t, p) => (p in t ? t[p] : noop) }); return c; };
class FakeImage { constructor() { this.complete = true; this.naturalWidth = 256; this.naturalHeight = 256; } }
const sb = {
  window: { devicePixelRatio: 1 }, devicePixelRatio: 1, performance: { now: () => Date.now() }, Image: FakeImage,
  document: { createElement: () => mkCanvas(64, 64) },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  Date, Math, Object, Array, Number, String, JSON, Set, Map, Uint8ClampedArray, console,
};
sb.window = sb;
vm.createContext(sb);
for (const f of ["js/audio.js", "js/data.js", "js/pixel_art.js", "js/engine.js", "js/renderer.js"]) {
  vm.runInContext(fs.readFileSync("d:/传奇/" + f, "utf8"), sb, { filename: f });
}
const eng = new sb.GameEngine();
const renderer = new sb.GameRenderer(mkCanvas(1280, 720), mkCanvas(174, 104));
const skillHashes = new Set(sb.GAME_DATA.ACTIVE_SKILLS.map(sk => Buffer.from(sb.PIXEL_ART.getIconCanvas("skill", sk.id, sk.color, sk.classId)._rgba).toString("base64")));
if (skillHashes.size !== sb.GAME_DATA.ACTIVE_SKILLS.length) process.exit(1);
const report = {};
for (const cls of sb.GAME_DATA.CLASSES) {
  eng.createCharacterSlot(cls.id, cls.name + "_test");
  eng.spawnBoss(sb.GAME_DATA.MAP_BY_ID["biqi_wild"]);
  eng.player.moveTarget = { x: -50, y: -50 };
  let maxIdle = 0, idle = 0, lx = eng.player.x, ly = eng.player.y, lk = 0, anyNaN = false, badUniq = 0;
  for (let i = 0; i < 3000; i++) {
    eng.update(1 / 30, { moveX: 0, moveY: 0 });
    if (i % 15 === 0) renderer.render(eng);
    if (!Number.isFinite(eng.player.x) || !Number.isFinite(eng.player.y)) anyNaN = true;
    for (const m of eng.mobs) if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) anyNaN = true;
    for (const dr of eng.drops) if (dr.type === "item" && dr.data.item.rarity === 6 && eng.player.bossKills === 0) badUniq++;
    const active = Math.hypot(eng.player.x - lx, eng.player.y - ly) >= 0.05 || eng.player.kills !== lk || eng.player.swingAnim > 0.7;
    if (!active && eng.player.freezeTimer <= 0 && eng.currentMapId !== "biqi_city") { idle++; if (idle > maxIdle) maxIdle = idle; } else idle = 0;
    lx = eng.player.x; ly = eng.player.y; lk = eng.player.kills;
  }
  const red = eng.generateItem(5, 5), uniq = eng.generateItem(5, 6);
  eng.bag.push(red, uniq);
  const salv = eng.salvageBatch(5);
  if (anyNaN || maxIdle >= 45 || badUniq > 0 || red.locked || !uniq.locked || salv.count < 1 || !eng.bag.some(x => x.id === uniq.id)) process.exit(1);
  report[cls.id] = { lv: eng.player.lv, kills: eng.player.kills, anyNaN, maxIdle, badUniq };
}
console.log(JSON.stringify({ ok: true, classes: report }));
'
```

## 3. 提交并发布至 GitHub Pages
1. 在沙箱内完成提交：`git add -A && git commit -m "<type>(vX.Y): <summary>"`
2. 单独执行 `git push origin main`（Windows 沙箱如阻断 HTTPS 证书，则仅对该单条 push 命令使用 `BypassSandbox: true`）。
3. 提醒用户等待约 30~60 秒刷新 https://nacl1yan.github.io/ww-mir-legend/ 验证线上更新。
