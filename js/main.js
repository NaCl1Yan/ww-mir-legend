// ============================================================
// 鸣潮·传奇：苍雷霸业 — 主入口、键鼠操控与 60FPS 主循环
// ============================================================
(function () {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const minimap = document.getElementById('minimapCanvas');

  const engine = new window.GameEngine();
  const renderer = new window.GameRenderer(canvas, minimap);
  const ui = new window.GameUI(engine);

  // 尝试读取本地多角色存档（首次进入弹二选一建号大厅；旧版存档弹迁移弹窗）
  const loadRes = engine.loadGame();
  if (loadRes && loadRes.needsMigration) {
    ui.openModal('v3_migrate', loadRes.legacyData);
  } else if (loadRes && loadRes.needsCharCreate) {
    ui.openModal('char_select', { firstTime: true });
  } else if (loadRes && loadRes.loaded) {
    ui.buildSkillBar();
    ui.updateMuteBtn();
    ui.updateHUD();
    ui.renderLogs();
    if (loadRes.offlineReport) {
      ui.openModal('offline', loadRes.offlineReport);
    }
  }

  // 键盘输入状态
  const keys = {};
  window.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
    const k = e.key.toLowerCase();
    keys[k] = true;

    if (k === 'escape') {
      if (ui.activeModal !== 'v3_migrate' && !ui.lockModal) ui.closeModal();
      return;
    }
    if (k === '1') engine.castHotbarSlot(0);
    else if (k === '2') engine.castHotbarSlot(1);
    else if (k === '3') engine.castHotbarSlot(2);
    else if (k === '4') engine.castHotbarSlot(3);
    else if (k === '5') engine.castHotbarSlot(4);
    else if (k === 'q') engine.usePotion(true);
    else if (k === ' ') {
      e.preventDefault();
      engine.dash();
    } else if (k === 'f') {
      ui.toggleAuto();
    } else if (k === 'b' || k === 'c') {
      ui.openModal('char');
    } else if (k === 'k') {
      ui.openModal('skills');
    } else if (k === 'l') {
      ui.openModal('codex');
    } else if (k === 'e') {
      ui.openModal('enhance');
    } else if (k === 'm') {
      ui.openModal('maps');
    }
  });

  window.addEventListener('keyup', e => {
    keys[e.key.toLowerCase()] = false;
  });

  // 鼠标与手机触屏操控（左键/单指点怪选中或拾取，右键/点空地移动走位）
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  function handleCanvasTap(clientX, clientY, isRightClick) {
    window.SoundEngine.init();
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const world = renderer.screenToWorld(sx, sy);

    if (isRightClick) {
      engine.player.moveTarget = { x: world.x, y: world.y };
      return;
    }

    // 检查是否点击了掉落物
    for (const dr of engine.drops) {
      if (Math.hypot(dr.x - world.x, dr.y - world.y) < 40) {
        engine.player.moveTarget = { x: dr.x, y: dr.y };
        return;
      }
    }
    // 检查是否点击了怪物
    for (const m of engine.mobs) {
      if (Math.hypot(m.x - world.x, m.y - world.y) <= m.radius + 26) {
        engine.player.targetId = m.id;
        if (Math.hypot(engine.player.x - m.x, engine.player.y - m.y) <= 72 + m.radius) {
          if (engine.player.atkCd <= 0) engine.castHotbarSlot(0);
        } else {
          engine.player.moveTarget = { x: m.x, y: m.y };
        }
        return;
      }
    }
    // 否则移动到点击位置
    engine.player.moveTarget = { x: world.x, y: world.y };
  }

  canvas.addEventListener('mousedown', e => {
    if (e.button === 0 || e.button === 2) {
      handleCanvasTap(e.clientX, e.clientY, e.button === 2);
    }
  });

  canvas.addEventListener('touchstart', e => {
    if (e.touches.length > 0) {
      e.preventDefault();
      const t = e.touches[0];
      handleCanvasTap(t.clientX, t.clientY, false);
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', e => {
    if (e.touches.length > 0) {
      e.preventDefault();
      const t = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      const world = renderer.screenToWorld(t.clientX - rect.left, t.clientY - rect.top);
      engine.player.moveTarget = { x: world.x, y: world.y };
    }
  }, { passive: false });

  window.addEventListener('resize', () => renderer.resize());

  // 每 15 秒自动存档 + 关闭页面前保存
  setInterval(() => engine.saveGame(true), 15000);
  window.addEventListener('beforeunload', () => engine.saveGame(true));

  // 主循环
  let lastTime = performance.now();
  let hudAccum = 0;

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    const moveX = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
    const moveY = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);

    engine.update(dt, { moveX, moveY });
    renderer.render(engine);

    hudAccum += dt;
    if (hudAccum >= 0.1) {
      hudAccum = 0;
      ui.updateHUD();
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);

  // 暴露便于调试
  window.__GAME__ = { engine, renderer, ui };
})();
