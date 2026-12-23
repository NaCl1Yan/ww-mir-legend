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

## 1. 全量语法检查（沙箱内执行）
对所有前端脚本执行语法校验：
```powershell
node --check "d:\传奇\js\audio.js" && node --check "d:\传奇\js\data.js" && node --check "d:\传奇\js\engine.js" && node --check "d:\传奇\js\renderer.js" && node --check "d:\传奇\js\ui.js" && node --check "d:\传奇\js\main.js"
```

## 2. 3000 帧无头挂机与机制仿真（沙箱内执行）
使用 Node `vm` 加载 `audio.js`、`data.js`、`engine.js`，执行至少 **3000 帧（约 100 秒）** 真实挂机循环，并断言以下全部通过：
1. `anyNaN === false`：全程主角与所有怪物/Boss 坐标均为有限数值。
2. `maxStuckFramesInCombat < 40`：战斗中不存在自动战斗卡死（含刷出高级 Boss、误触地图外 `moveTarget`、精英词缀释放场景）。
3. `fodderOrEliteUniques === 0`：气氛组与词缀精英零暗金掉落，仅 Boss 触发暗金概率与保底。
4. 等级差压制生效（低级打高 15+ 级怪物输出压制明显）且旧版存档迁移逻辑正常。

示例验证命令：
```powershell
node -e '
const fs = require("fs"), vm = require("vm");
const sb = {
  window: {}, performance: { now: () => Date.now() },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  Date, Math, Object, Array, Number, String, JSON, Set, console,
};
sb.window = sb;
vm.createContext(sb);
for (const f of ["js/audio.js", "js/data.js", "js/engine.js"]) {
  vm.runInContext(fs.readFileSync("d:/传奇/" + f, "utf8"), sb, { filename: f });
}
const eng = new sb.GameEngine();
eng.player.lv = 2; eng.upgradeActiveSkill("basic_spark"); eng.recalcStats(true);
eng.spawnBoss(sb.GAME_DATA.MAP_BY_ID["biqi_wild"]);
eng.player.moveTarget = { x: -50, y: -50 };
let maxStuck = 0, stuck = 0, lx = eng.player.x, ly = eng.player.y, ls = 0, anyNaN = false;
for (let i = 0; i < 3000; i++) {
  eng.update(1 / 30, { moveX: 0, moveY: 0 });
  if (!Number.isFinite(eng.player.x) || !Number.isFinite(eng.player.y)) anyNaN = true;
  for (const m of eng.mobs) if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) anyNaN = true;
  const moved = Math.hypot(eng.player.x - lx, eng.player.y - ly);
  if (moved < 0.2 && !(eng.player.swingAnim > ls) && eng.player.freezeTimer <= 0 && eng.currentMapId !== "biqi_city") {
    stuck++; if (stuck > maxStuck) maxStuck = stuck;
  } else stuck = 0;
  lx = eng.player.x; ly = eng.player.y; ls = eng.player.swingAnim;
}
if (anyNaN || maxStuck >= 40) process.exit(1);
console.log(JSON.stringify({ ok: true, anyNaN, maxStuck, lv: eng.player.lv, kills: eng.player.kills, elites: eng.player.eliteKills }));
'
```

## 3. 提交并发布至 GitHub Pages
1. 在沙箱内完成提交：`git add -A && git commit -m "<type>(vX.Y): <summary>"`
2. 单独执行 `git push origin main`（Windows 沙箱如阻断 HTTPS 证书，则仅对该单条 push 命令使用 `BypassSandbox: true`）。
3. 提醒用户等待约 30~60 秒刷新 https://nacl1yan.github.io/ww-mir-legend/ 验证线上更新。
