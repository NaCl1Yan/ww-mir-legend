// ============================================================
// 鸣潮·传奇：苍雷霸业 v2.0 — 鸣潮美学 Canvas 2D 渲染器
// （7大独立神兵建模 + 6套战甲披风光翼 + 5种头冠光环 + 暗金巨柱 + 威能形变特效）
// ============================================================
(function (global) {
  'use strict';

  const D = global.GAME_DATA;

  class GameRenderer {
    constructor(canvas, minimapCanvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.mini = minimapCanvas;
      this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
      this.camX = 0;
      this.camY = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.cutinImages = {};
      this.heroSprites = {};
      this.mobSprites = {};
      if (typeof Image !== 'undefined') {
        const img = new Image();
        img.src = 'assets/carlotta_ult_cutin.jpg';
        this.cutinImages['assets/carlotta_ult_cutin.jpg'] = img;
        const sc = new Image(); sc.src = 'assets/sprite_carlotta.png';
        const sr = new Image(); sr.src = 'assets/sprite_rover.png';
        this.heroSprites.carlotta = sc;
        this.heroSprites.rover_thunder = sr;
      }
      this.resize();
    }

    getMobImage(src) {
      if (!src || typeof Image === 'undefined') return null;
      let im = this.mobSprites[src];
      if (!im) {
        im = new Image();
        im.src = src;
        this.mobSprites[src] = im;
      }
      return (im.complete && im.naturalWidth > 0) ? im : null;
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.viewW = Math.max(320, Math.floor(rect.width));
      this.viewH = Math.max(240, Math.floor(rect.height));
      this.canvas.width = Math.floor(this.viewW * this.dpr);
      this.canvas.height = Math.floor(this.viewH * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    screenToWorld(sx, sy) {
      return { x: sx + this.camX, y: sy + this.camY };
    }

    render(engine) {
      const ctx = this.ctx;
      const p = engine.player;
      const map = D.MAP_BY_ID[engine.currentMapId];
      if (!map) return;

      let targetCamX = p.x - this.viewW * 0.5;
      let targetCamY = p.y - this.viewH * 0.5;
      targetCamX = Math.max(0, Math.min(Math.max(0, map.width - this.viewW), targetCamX));
      targetCamY = Math.max(0, Math.min(Math.max(0, map.height - this.viewH), targetCamY));
      this.camX += (targetCamX - this.camX) * 0.16;
      this.camY += (targetCamY - this.camY) * 0.16;

      let shakeX = 0, shakeY = 0;
      if (engine.screenShake > 0.2) {
        shakeX = (Math.random() - 0.5) * engine.screenShake * 1.4;
        shakeY = (Math.random() - 0.5) * engine.screenShake * 1.4;
      }

      ctx.save();
      ctx.fillStyle = map.theme.bg;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      ctx.translate(-Math.round(this.camX + shakeX), -Math.round(this.camY + shakeY));

      this.drawGround(ctx, map, engine.time);
      this.drawGroundZones(ctx, engine);
      this.drawHazards(ctx, engine);
      this.drawBossTelegraphs(ctx, engine);
      this.drawDrops(ctx, engine);
      this.drawAfterimages(ctx, engine);
      this.drawClones(ctx, engine);

      // 真正 2.5D 深度 Y-Sorting：主角、残象/Boss 与高精细生态地标共同按脚底 Y 排序（遮挡自动半透防挡视线！）
      const markedId = p.secondaryResources && p.secondaryResources.markedTimer > 0 ? p.secondaryResources.markedMobId : null;
      const WA = global.WORLD_ART;
      const wPack = WA && WA.getWorldPack ? WA.getWorldPack(map) : null;
      const renderList = [{ kind: 'hero', y: p.y }];
      for (const m of engine.mobs) {
        if (m.x + 150 < this.camX || m.x - 150 > this.camX + this.viewW ||
            m.y + 150 < this.camY || m.y - 150 > this.camY + this.viewH) continue;
        m._isClosingMarked = !!(markedId && m.id === markedId);
        renderList.push({ kind: 'mob', y: m.y, obj: m });
      }
      if (wPack && wPack.props) {
        for (const pr of wPack.props) {
          if (pr.x + 220 < this.camX || pr.x - 220 > this.camX + this.viewW ||
              pr.y + 240 < this.camY || pr.y - 240 > this.camY + this.viewH) continue;
          renderList.push({ kind: 'prop', y: pr.y, obj: pr });
        }
      }
      renderList.sort((a, b) => a.y - b.y);
      for (const item of renderList) {
        if (item.kind === 'hero') this.drawHero(ctx, engine);
        else if (item.kind === 'mob') this.drawMob(ctx, item.obj, engine.time, item.obj.id === p.targetId, p.lv);
        else this.drawSingleWorldProp(ctx, wPack, item.obj, engine);
      }

      if (engine.dragon.active) this.drawDragon(ctx, engine.dragon, engine.time, p.dragonBuffTimer > 0, false);
      if (engine.dragon2 && engine.dragon2.active) this.drawDragon(ctx, engine.dragon2, engine.time, p.dragonBuffTimer > 0, true);
      if (engine.prisms && engine.prisms.length > 0) this.drawPrisms(ctx, engine);

      this.drawProjectiles(ctx, engine);
      this.drawEffects(ctx, engine);
      this.drawCombatParticles(ctx, engine);
      this.drawMapLighting(ctx, map, engine.time);
      this.drawAmbientParticles(ctx, engine, map);
      this.drawFloatTexts(ctx, engine);

      ctx.restore();

      const gunDanceOn = !!(p.secondaryResources && p.secondaryResources.gunDanceTimer > 0);
      this.drawVignette(ctx, map, p.dragonBuffTimer > 0 || p.overdriveTimer > 0 || gunDanceOn, gunDanceOn);
      this.drawUltCutin(ctx, engine);
      this.drawComboCounter(ctx, engine);
      this.drawAnnouncements(ctx, engine);
      if (this.mctx) this.drawMinimap(engine, map);
    }

    drawGround(ctx, map, t) {
      const th = map.theme;
      const WA = global.WORLD_ART;
      const cx = map.width * 0.5;
      const cy = map.safe ? map.height * 0.5 : map.height * 0.24;

      if (WA && WA.getWorldPack) {
        const pack = WA.getWorldPack(map);
        const biome = pack.biome;
        const gImg = pack.ground;

        // 1. 512×512 高精细无缝手绘地表贴图（平滑抗锯齿，彻底告别马赛克地砖！）
        if (gImg && !gImg._headless) {
          const S = gImg.width || 512;
          const x0 = Math.max(0, Math.floor(this.camX / S) * S);
          const x1 = Math.min(map.width, Math.ceil((this.camX + this.viewW) / S) * S);
          const y0 = Math.max(0, Math.floor(this.camY / S) * S);
          const y1 = Math.min(map.height, Math.ceil((this.camY + this.viewH) / S) * S);
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          for (let y = y0; y < y1; y += S) {
            for (let x = x0; x < x1; x += S) {
              ctx.drawImage(gImg, x, y, S, S);
            }
          }
          ctx.restore();
        }

        // 2. 城邦仪式镶金大道（今州/拉古那）或 荒野风化嵌入踏石小径（彻底告别粗糙堆砖！）
        if (biome.roadMode === 'avenue') {
          ctx.save();
          const avW = map.safe ? 132 : 112;
          const topY = map.safe ? 128 : cy + 110;
          const botY = map.height - 118;
          const drawAvenueStrip = (x0, y0, w, h, vertical) => {
            ctx.fillStyle = 'rgba(8, 12, 20, 0.24)';
            ctx.fillRect(x0 - 4, y0 - 4, w + 8, h + 8);
            ctx.fillStyle = biome.avenueTint || 'rgba(200, 168, 107, 0.08)';
            ctx.fillRect(x0, y0, w, h);
            ctx.strokeStyle = 'rgba(217, 184, 114, 0.38)';
            ctx.lineWidth = 1.6;
            if (vertical) {
              ctx.beginPath();
              ctx.moveTo(x0 + 4, y0); ctx.lineTo(x0 + 4, y0 + h);
              ctx.moveTo(x0 + w - 4, y0); ctx.lineTo(x0 + w - 4, y0 + h);
              ctx.stroke();
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
              ctx.lineWidth = 1;
              for (let y = y0 + 28; y < y0 + h - 20; y += 56) {
                ctx.beginPath();
                ctx.moveTo(x0 + w * 0.5, y - 14); ctx.lineTo(x0 + w * 0.5 + 16, y);
                ctx.lineTo(x0 + w * 0.5, y + 14); ctx.lineTo(x0 + w * 0.5 - 16, y);
                ctx.closePath(); ctx.stroke();
              }
            } else {
              ctx.beginPath();
              ctx.moveTo(x0, y0 + 4); ctx.lineTo(x0 + w, y0 + 4);
              ctx.moveTo(x0, y0 + h - 4); ctx.lineTo(x0 + w, y0 + h - 4);
              ctx.stroke();
            }
          };
          drawAvenueStrip(cx - avW * 0.5, topY, avW, botY - topY, true);
          if (map.safe) {
            drawAvenueStrip(140, cy - 52, cx - 140 - 150, 104, false);
            drawAvenueStrip(cx + 150, cy - 52, map.width - 140 - (cx + 150), 104, false);
          }
          ctx.restore();
        } else if (pack.roadStones && pack.roadStones.length > 0) {
          ctx.save();
          const topY = map.safe ? 150 : cy + 120;
          const botY = map.height - 130;
          ctx.strokeStyle = 'rgba(6, 10, 16, 0.20)';
          ctx.lineWidth = 104;
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let y = topY; y <= botY; y += 36) {
            const sway = Math.sin(y * 0.0055 + map.index) * (map.safe ? 6 : 26);
            if (y === topY) ctx.moveTo(cx + sway, y);
            else ctx.lineTo(cx + sway, y);
          }
          ctx.stroke();

          for (const st of pack.roadStones) {
            if (st.x + 60 < this.camX || st.x - 60 > this.camX + this.viewW ||
                st.y + 40 < this.camY || st.y - 40 > this.camY + this.viewH) continue;
            ctx.save();
            ctx.translate(st.x, st.y);
            ctx.rotate(st.rot);
            const hw = st.w * 0.5, hh = st.h * 0.5;
            ctx.fillStyle = 'rgba(5, 9, 15, 0.26)';
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(-hw + 1.5, -hh + 2.5, st.w, st.h, 6) : ctx.rect(-hw + 1.5, -hh + 2.5, st.w, st.h);
            ctx.fill();
            ctx.fillStyle = st.shade > 0.52 ? biome.roadHi : biome.roadStone;
            ctx.globalAlpha = 0.72;
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(-hw, -hh, st.w, st.h, 6) : ctx.rect(-hw, -hh, st.w, st.h);
            ctx.fill();
            ctx.strokeStyle = 'rgba(10, 16, 22, 0.34)';
            ctx.lineWidth = 1.0;
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.beginPath(); ctx.moveTo(-hw + 5, -hh + 2); ctx.lineTo(hw - 5, -hh + 2); ctx.stroke();
            if (st.moss && biome.style === 'meadow') {
              ctx.fillStyle = 'rgba(62, 128, 96, 0.32)';
              ctx.beginPath(); ctx.ellipse(-hw + 6, hh - 3, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
          ctx.restore();
        }

        // 3. 嵌入式雕刻 Boss 无音区祭坛 / 今州中枢广场（告别浮空小石子与挡视线浮字！）
        const ringR = map.safe ? 168 : 138;
        if (cx + ringR + 40 >= this.camX && cx - ringR - 40 <= this.camX + this.viewW &&
            cy + ringR + 40 >= this.camY && cy - ringR - 40 <= this.camY + this.viewH) {
          ctx.save();
          ctx.translate(cx, cy);
          // 沉降石雕圆盘底座
          const pg = ctx.createRadialGradient(0, 0, ringR * 0.15, 0, 0, ringR);
          pg.addColorStop(0, biome.roadHi + '44');
          pg.addColorStop(0.75, biome.roadStone + '55');
          pg.addColorStop(1, 'rgba(6, 10, 16, 0.45)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.ellipse(0, 0, ringR, ringR * 0.68, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = biome.roadEdge;
          ctx.lineWidth = 3;
          ctx.stroke();

          // 外圈扇形石板雕缝
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 1.4;
          for (let i = 0; i < 16; i++) {
            const a = (Math.PI * 2 * i) / 16;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * ringR * 0.72, Math.sin(a) * ringR * 0.68 * 0.72);
            ctx.lineTo(Math.cos(a) * ringR * 0.98, Math.sin(a) * ringR * 0.68 * 0.98);
            ctx.stroke();
          }

          // 内嵌鸣潮微光声痕星环 + 缓转能量弧（柔和克制，营造呼吸氛围）
          ctx.strokeStyle = map.safe ? 'rgba(229, 190, 103, 0.34)' : (biome.accent + '48');
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(0, 0, ringR * 0.72, ringR * 0.68 * 0.72, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(0, 0, ringR * 0.44, ringR * 0.68 * 0.44, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = map.safe ? 'rgba(94, 234, 212, 0.52)' : (biome.rune + '78');
          ctx.lineWidth = 2.2;
          const rotA = t * 0.42;
          ctx.beginPath();
          ctx.ellipse(0, 0, ringR * 0.72, ringR * 0.68 * 0.72, 0, rotA, rotA + 0.95);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(0, 0, ringR * 0.72, ringR * 0.68 * 0.72, 0, rotA + Math.PI, rotA + Math.PI + 0.95);
          ctx.stroke();

          // 祭坛中央四芒星浮雕
          const starR = ringR * 0.32;
          ctx.fillStyle = map.safe ? 'rgba(94, 234, 212, 0.14)' : (biome.accent + '1c');
          ctx.beginPath();
          ctx.moveTo(0, -starR * 0.68); ctx.lineTo(starR * 0.22, -starR * 0.14);
          ctx.lineTo(starR, 0); ctx.lineTo(starR * 0.22, starR * 0.14);
          ctx.lineTo(0, starR * 0.68); ctx.lineTo(-starR * 0.22, starR * 0.14);
          ctx.lineTo(-starR, 0); ctx.lineTo(-starR * 0.22, -starR * 0.14);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 4. 地表微景群落（花丛、岩石、矮晶簇，画在角色脚下，让手机竖屏一屏即成画！）
        if (pack.decals && pack.decals.length > 0) {
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          for (const dc of pack.decals) {
            const sp = pack.sprites[dc.kind];
            if (!sp || sp._headless) continue;
            const dw = Math.round(sp.width * (dc.scale || 1));
            const dh = Math.round(sp.height * (dc.scale || 1));
            const dx = Math.round(dc.x - dw * 0.5);
            const dy = Math.round(dc.y - dh * 0.65);
            if (dx + dw < this.camX - 20 || dx > this.camX + this.viewW + 20 ||
                dy + dh < this.camY - 20 || dy > this.camY + this.viewH + 20) continue;
            ctx.drawImage(sp, dx, dy, dw, dh);
          }
          ctx.restore();
        }
      } else {
        const startX = Math.floor(this.camX / 96) * 96;
        const endX = Math.min(map.width, this.camX + this.viewW + 96);
        const startY = Math.floor(this.camY / 96) * 96;
        const endY = Math.min(map.height, this.camY + this.viewH + 96);
        ctx.strokeStyle = th.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = startX; x <= endX; x += 96) { ctx.moveTo(x, startY); ctx.lineTo(x, endY); }
        for (let y = startY; y <= endY; y += 96) { ctx.moveTo(startX, y); ctx.lineTo(endX, y); }
        ctx.stroke();
      }

      // 柔和地图边界金线框
      ctx.strokeStyle = 'rgba(200, 168, 107, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, map.width - 36, map.height - 36);
    }

    drawSingleWorldProp(ctx, pack, pr, engine) {
      if (!pack || !pack.sprites) return;
      const sp = pack.sprites[pr.kind];
      if (!sp || sp._headless) return;
      const p = engine.player;
      const t = engine.time;
      const scaleMap = {
        tree: 0.92, beacon: 0.92, crystal: 0.84, ruin_pillar: 0.88,
        lantern: 0.85, pavilion: 0.95, gate: 0.92,
      };
      const sc = scaleMap[pr.kind] || 0.9;
      const dw = Math.round(sp.width * sc);
      const dh = Math.round(sp.height * sc);
      const floatY = pr.kind === 'beacon' ? Math.round(Math.sin(t * 2.4 + pr.x) * 4) : 0;
      const dx = Math.round(pr.x - dw * 0.5);
      const dy = Math.round(pr.y - dh * 0.88 + floatY);

      // 主角走到高大树冠/石碑后方时自动轻柔半透，绝不遮挡人物与残象！
      let alpha = 1.0;
      if (pr.tall && p.y < pr.y && p.y > pr.y - dh * 0.85 && Math.abs(p.x - pr.x) < dw * 0.48) {
        alpha = 0.44;
      }
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = alpha;
      ctx.drawImage(sp, dx, dy, dw, dh);
      ctx.restore();
    }

    drawMapProps() {}

    drawMapLighting(ctx, map, t) {
      const WA = global.WORLD_ART;
      const pack = WA && WA.getWorldPack ? WA.getWorldPack(map) : null;
      if (!pack || !pack.props) return;
      const flicker = 0.93 + Math.sin(t * 4.2) * 0.07;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const pr of pack.props) {
        if (!pr.light && !pr.runeLight) continue;
        if (pr.x + 240 < this.camX || pr.x - 240 > this.camX + this.viewW ||
            pr.y + 240 < this.camY || pr.y - 240 > this.camY + this.viewH) continue;
        if (pr.light) {
          const offs = pr.lightOffsets || [[0, -32]];
          for (const [ox, oy] of offs) {
            const lx = pr.x + ox, ly = pr.y + oy;
            const rad = (pr.kind === 'pavilion' ? 140 : 108) * flicker;
            const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, rad);
            g.addColorStop(0, 'rgba(255, 195, 92, 0.24)');
            g.addColorStop(0.5, 'rgba(255, 140, 42, 0.09)');
            g.addColorStop(1, 'rgba(255, 120, 20, 0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(lx, ly, rad, 0, Math.PI * 2); ctx.fill();
          }
        } else if (pr.runeLight) {
          const lx = pr.x, ly = pr.y - 46;
          const rad = (pr.kind === 'beacon' ? 135 : 96) * flicker;
          const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, rad);
          g.addColorStop(0, pack.biome.rune + '2b');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(lx, ly, rad, 0, Math.PI * 2); ctx.fill();
        }
      }
      // 柔和斜向 2.5D 大气丁达尔光束（随时间轻缓浮动，提升整体画面质感！）
      const sx = this.camX + this.viewW * 0.25 + Math.sin(t * 0.22) * 85;
      const sy = this.camY + this.viewH * 0.12;
      const sunG = ctx.createRadialGradient(sx, sy, 20, sx, sy, Math.max(this.viewW, this.viewH) * 0.72);
      sunG.addColorStop(0, pack.biome.lightTint || 'rgba(255,255,255,0.05)');
      sunG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sunG;
      ctx.fillRect(this.camX, this.camY, this.viewW, this.viewH);
      ctx.restore();
    }

    drawGroundZones(ctx, engine) {
      if (!engine.groundZones) return;
      const t = engine.time;
      for (const z of engine.groundZones) {
        ctx.save();
        ctx.translate(z.x, z.y);
        const alpha = Math.min(1, z.timer / 0.6) * 0.72;
        ctx.globalAlpha = alpha;

        if (z.kind === 'field') {
          // 漂泊者【时滞·定格星阵】：高雅轻透时钟星环 + 8把高速旋转金紫光刃（绝不遮挡人物！）
          ctx.strokeStyle = 'rgba(216, 180, 254, 0.65)';
          ctx.fillStyle = 'rgba(192, 132, 252, 0.07)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * 0.86, 0, Math.PI * 2);
          ctx.stroke();
          // 时滞刻度指针
          ctx.rotate(-t * 1.1);
          for (let k = 0; k < 12; k++) {
            const a = (Math.PI * 2 * k) / 12;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * z.radius * 0.86, Math.sin(a) * z.radius * 0.86);
            ctx.lineTo(Math.cos(a) * z.radius, Math.sin(a) * z.radius);
            ctx.stroke();
          }
          ctx.rotate(t * 4.2);
          for (let i = 0; i < 8; i++) {
            const a = (Math.PI * 2 * i) / 8;
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = '#fde68a';
            ctx.beginPath();
            ctx.moveTo(z.radius * 0.72 + 16, 0);
            ctx.lineTo(z.radius * 0.72, -3.5);
            ctx.lineTo(z.radius * 0.72 - 8, 0);
            ctx.lineTo(z.radius * 0.72, 3.5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        } else if (z.kind === 'vortex') {
          // 声痕引力漩涡
          ctx.rotate(-t * 3.2);
          ctx.strokeStyle = '#4ade80';
          ctx.fillStyle = 'rgba(16, 185, 129, 0.10)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.setLineDash([12, 8]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * 0.45, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          // 炽痕裂地
          const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, z.radius);
          grad.addColorStop(0, 'rgba(254, 240, 138, 0.44)');
          grad.addColorStop(0.55, 'rgba(251, 146, 60, 0.30)');
          grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([8, 6]);
          ctx.rotate(t * 1.4);
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * 0.85, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawHazards(ctx, engine) {
      if (!engine.hazards) return;
      for (const h of engine.hazards) {
        const prog = 1 - Math.max(0, h.timer / h.duration);
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.fillStyle = h.color + '22';
        ctx.strokeStyle = h.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = h.color + '55';
        ctx.beginPath();
        ctx.arc(0, 0, h.radius * prog, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        const lbl = h.kind === 'molten' ? '🔥 熔火自爆!' : (h.kind === 'frozen' ? '❄ 冰冻脉冲!' : '⚡ 雷暴劈击!');
        ctx.fillText(lbl, 0, 4);
        ctx.restore();
      }
    }

    drawProjectiles(ctx, engine) {
      if (!engine.projectiles) return;
      for (const pr of engine.projectiles) {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(Math.atan2(pr.vy, pr.vx));
        // 鸣潮风格多层流光尾迹 + 欧泊菱晶弹头
        const tailGrad = ctx.createLinearGradient(-34, 0, 14, 0);
        tailGrad.addColorStop(0, 'rgba(255,255,255,0)');
        tailGrad.addColorStop(0.55, (pr.color || '#38bdf8') + 'aa');
        tailGrad.addColorStop(1, '#ffffff');
        ctx.fillStyle = tailGrad;
        ctx.beginPath();
        ctx.moveTo(16, 0); ctx.lineTo(-34, -5); ctx.lineTo(-24, 0); ctx.lineTo(-34, 5);
        ctx.closePath();
        ctx.fill();

        ctx.shadowColor = pr.color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = pr.color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(18, 0); ctx.lineTo(2, -6.5); ctx.lineTo(-10, 0); ctx.lineTo(2, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    drawBossTelegraphs(ctx, engine) {
      for (const m of engine.mobs) {
        if (!m.isBoss || !m.casting) continue;
        const c = m.casting;
        const prog = 1 - Math.max(0, c.timer / c.duration);
        ctx.save();
        ctx.translate(c.x, c.y);
        const bgGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, c.radius);
        bgGrad.addColorStop(0, 'rgba(225, 29, 72, 0.05)');
        bgGrad.addColorStop(0.8, 'rgba(225, 29, 72, 0.18)');
        bgGrad.addColorStop(1, 'rgba(244, 63, 94, 0.42)');
        ctx.fillStyle = bgGrad;
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.92)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(225, 29, 72, 0.30)';
        ctx.beginPath();
        ctx.arc(0, 0, c.radius * prog, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // 四芒星预警刻度
        ctx.fillStyle = '#fecdd3';
        for (let i = 0; i < 4; i++) {
          const a = (Math.PI * 0.5) * i;
          const sx = Math.cos(a) * c.radius, sy = Math.sin(a) * c.radius;
          ctx.beginPath();
          ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 5, sy); ctx.lineTo(sx, sy + 6); ctx.lineTo(sx - 5, sy);
          ctx.closePath();
          ctx.fill();
        }
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fecdd3';
        ctx.fillText(`⚠ ${c.name}`, 0, 4);
        ctx.restore();
      }
    }

    drawDrops(ctx, engine) {
      const t = engine.time;
      for (const dr of engine.drops) {
        if (dr.x + 80 < this.camX || dr.x - 80 > this.camX + this.viewW ||
            dr.y + 280 < this.camY || dr.y - 80 > this.camY + this.viewH) continue;

        ctx.save();
        ctx.translate(dr.x, dr.y);

        if (dr.type === 'gold') {
          const bob = Math.sin(t * 5 + dr.x) * 2;
          const PA = global.PIXEL_ART;
          const ic = PA && PA.getIconCanvas ? PA.getIconCanvas('ui', 'gold', '#fbbf24') : null;
          if (ic && !ic._headless) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(ic, -12, Math.round(bob - 12), 24, 24);
          } else {
            ctx.fillStyle = '#facc15';
            ctx.beginPath(); ctx.arc(0, bob, 5.5, 0, Math.PI * 2); ctx.fill();
          }
        } else if (dr.type === 'ore') {
          const bob = Math.sin(t * 4.5 + dr.y) * 2;
          const PA = global.PIXEL_ART;
          const ic = PA && PA.getIconCanvas ? PA.getIconCanvas('ui', 'ore', '#38bdf8') : null;
          if (ic && !ic._headless) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(ic, -12, Math.round(bob - 12), 24, 24);
          } else {
            ctx.fillStyle = '#94a3b8';
            ctx.beginPath(); ctx.moveTo(0, bob - 7); ctx.lineTo(6, bob); ctx.lineTo(0, bob + 7); ctx.lineTo(-6, bob); ctx.closePath(); ctx.fill();
          }
        } else if (dr.type === 'item') {
          const item = dr.data.item;
          const rar = D.RARITIES[item.rarity] || D.RARITIES[0];
          const isUnique = item.rarity === 6;
          const bob = Math.sin(t * 4 + dr.x * 0.1) * 2.5;

          if (rar.beam) {
            const beamH = isUnique ? 280 : (item.rarity >= 5 ? 210 : (item.rarity === 4 ? 165 : (item.rarity === 3 ? 115 : 75)));
            const beamW = isUnique ? 38 : (item.rarity >= 5 ? 28 : (item.rarity === 4 ? 22 : (item.rarity === 3 ? 15 : 10)));
            const grad = ctx.createLinearGradient(0, 0, 0, -beamH);
            grad.addColorStop(0, rar.color);
            grad.addColorStop(0.55, isUnique ? 'rgba(230,179,90,0.45)' : rar.color + '55');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad;
            ctx.globalAlpha = (isUnique ? 0.82 : 0.65) + Math.sin(t * 7 + dr.x) * 0.15;
            ctx.fillRect(-beamW * 0.5, -beamH, beamW, beamH);

            ctx.fillStyle = isUnique ? '#fffbeb' : '#ffffff';
            ctx.globalAlpha = isUnique ? 0.9 : (item.rarity >= 4 ? 0.65 : 0.35);
            ctx.fillRect(isUnique ? -2.5 : -1.5, -beamH * 0.9, isUnique ? 5 : 3, beamH * 0.9);
            ctx.globalAlpha = 1;

            ctx.strokeStyle = rar.color;
            ctx.lineWidth = isUnique ? 2.6 : (item.rarity >= 4 ? 2 : 1.2);
            ctx.beginPath();
            ctx.ellipse(0, 4, (isUnique ? 24 : 15) + Math.sin(t * 5) * 3, isUnique ? 11 : 7, 0, 0, Math.PI * 2);
            ctx.stroke();

            if (isUnique) {
              ctx.strokeStyle = '#fef08a';
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.ellipse(0, 4, 34 + Math.cos(t * 4) * 3, 15, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          // 地面真实 24×24 像素装备图标（落霞同款！）
          const PA = global.PIXEL_ART;
          const ic = PA && PA.getIconCanvas ? PA.getIconCanvas('item', item.slot, rar.color, engine.player ? engine.player.classId : '') : null;
          if (ic && !ic._headless) {
            ctx.imageSmoothingEnabled = false;
            const iconSz = isUnique ? 34 : 28;
            ctx.drawImage(ic, -iconSz * 0.5, Math.round(bob - iconSz * 0.6), iconSz, iconSz);
          } else {
            ctx.fillStyle = rar.color;
            const sz = isUnique ? 11 : 8.5;
            ctx.beginPath();
            ctx.moveTo(0, bob - sz); ctx.lineTo(sz * 0.9, bob); ctx.lineTo(0, bob + sz); ctx.lineTo(-sz * 0.9, bob);
            ctx.closePath();
            ctx.fill();
          }

          ctx.font = (isUnique ? 'bold 12px' : 'bold 11px') + ' "Microsoft YaHei", sans-serif';
          const label = isUnique ? `${item.name} ♛` : (item.setId ? `${item.name} ◇` : item.name);
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = isUnique ? 'rgba(26, 18, 8, 0.92)' : 'rgba(13, 21, 34, 0.88)';
          ctx.fillRect(-tw * 0.5 - 6, -34 + bob, tw + 12, 17);
          ctx.strokeStyle = isUnique ? '#e6b35a' : rar.color + '99';
          ctx.lineWidth = isUnique ? 1.5 : 1;
          ctx.strokeRect(-tw * 0.5 - 6, -34 + bob, tw + 12, 17);
          ctx.fillStyle = isUnique ? '#fde68a' : rar.color;
          ctx.textAlign = 'center';
          ctx.fillText(label, 0, -21 + bob);
        }

        ctx.restore();
      }
    }

    drawAfterimages(ctx, engine) {
      for (const ai of engine.afterimages) {
        ctx.save();
        ctx.translate(ai.x, ai.y);
        ctx.globalAlpha = Math.max(0, ai.alpha);
        ctx.fillStyle = ai.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawClones(ctx, engine) {
      if (!engine.clones) return;
      const t = engine.time;
      for (const c of engine.clones) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.globalAlpha = Math.min(0.85, c.timer * 0.5) * (0.72 + Math.sin(t * 12) * 0.12);
        ctx.fillStyle = 'rgba(192, 132, 252, 0.45)';
        ctx.strokeStyle = '#e9d5ff';
        ctx.shadowColor = '#c084fc';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 1.6;
        // 残影分身剪影
        ctx.beginPath();
        ctx.moveTo(-11, -6); ctx.lineTo(-15, 15); ctx.lineTo(15, 15); ctx.lineTo(11, -6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -17, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 分身光刃
        ctx.rotate(c.facing);
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(10, 0); ctx.lineTo(36, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 珂莱塔【冰晶棱镜】驻场/公转实体渲染（32-bit 高密像素红晶棱柱）
    drawPrisms(ctx, engine) {
      const t = engine.time;
      const PA = global.PIXEL_ART;
      const fr = Math.floor(t * 4) & 1;
      const sp = PA && PA.getCompanionSprite ? PA.getCompanionSprite('prism', fr) : null;
      for (const pr of engine.prisms) {
        ctx.save();
        ctx.translate(pr.x, pr.y + Math.sin(t * 5 + pr.angle) * 3.5);
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        if (sp && !sp._headless) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(sp, -21, -24, 42, 49);
        } else {
          ctx.fillStyle = 'rgba(165, 243, 252, 0.78)';
          ctx.beginPath();
          ctx.moveTo(0, -14); ctx.lineTo(8, 0); ctx.lineTo(0, 14); ctx.lineTo(-8, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(225, 29, 72, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 16, t * 2.2, t * 2.2 + Math.PI * 1.15);
        ctx.stroke();
        ctx.restore();
      }
    }

    // ========================================================
    // 主角渲染分流：32-bit 官方原版高密像素纸娃娃（漂泊者 / 珂莱塔）
    // ========================================================
    drawHero(ctx, engine) {
      const p = engine.player;
      const t = engine.time;
      const isCarlotta = p.classId === 'carlotta';
      const sr = p.secondaryResources || {};
      const app = engine.getActiveAppearance();
      const minEnh = engine.stats ? engine.stats.minEnh : 0;
      const wEnh = engine.slotEnhance.weapon ? engine.slotEnhance.weapon.lv : 0;
      const moving = Math.abs(p.vx) > 6 || Math.abs(p.vy) > 6;
      const frame = moving ? (1 + (Math.floor(p.walkPhase * 1.5) & 1)) : 0;
      const facing = Math.cos(p.facing) < -0.05 ? -1 : 1;
      const airLift = isCarlotta && (sr.airborneTimer || 0) > 0 ? -16 : 0;
      const inGunDance = isCarlotta && (sr.gunDanceTimer || 0) > 0;

      ctx.save();
      ctx.translate(p.x, p.y);

      ctx.fillStyle = 'rgba(5, 8, 15, 0.54)';
      ctx.beginPath();
      ctx.ellipse(0, 19, airLift < 0 ? 15 : 22, airLift < 0 ? 6 : 9, 0, 0, Math.PI * 2);
      ctx.fill();

      if (isCarlotta) {
        const maxSub = engine.getSubstanceThreshold ? engine.getSubstanceThreshold() : 120;
        const subRatio = sr.finaleReady ? 1 : Math.min(1, (sr.substance || 0) / maxSub);
        ctx.save();
        ctx.translate(0, 14);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 32, 14.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (subRatio > 0.01) {
          ctx.strokeStyle = sr.finaleReady ? '#e11d48' : '#38bdf8';
          ctx.shadowColor = sr.finaleReady ? '#e11d48' : '#a5f3fc';
          ctx.shadowBlur = sr.finaleReady ? 14 : 7;
          ctx.lineWidth = sr.finaleReady ? 3.0 : 2.2;
          ctx.beginPath();
          ctx.ellipse(0, 0, 32, 14.5, 0, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * subRatio);
          ctx.stroke();
        }
        ctx.restore();
      } else if (minEnh >= 5 || p.dragonBuffTimer > 0 || p.overdriveTimer > 0) {
        ctx.save();
        ctx.strokeStyle = p.overdriveTimer > 0 ? '#fbbf24' : (p.dragonBuffTimer > 0 ? '#5eead4' : (minEnh >= 15 ? '#f43f5e' : (minEnh >= 10 ? '#fbbf24' : '#38bdf8')));
        ctx.lineWidth = (p.overdriveTimer > 0 || minEnh >= 10) ? 2.4 : 1.4;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.ellipse(0, 14, p.overdriveTimer > 0 ? 35 : 28, p.overdriveTimer > 0 ? 16 : 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (app.uniqueCount > 0) {
        ctx.save();
        ctx.translate(0, 14);
        ctx.rotate(t * 0.9);
        ctx.strokeStyle = '#e6b35a';
        ctx.shadowColor = '#e6b35a';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.ellipse(0, 0, 37, 17, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.translate(0, airLift);

      if (isCarlotta) {
        const crystals = sr.crystals || 0;
        const maxC = engine.getMaxCrystals ? engine.getMaxCrystals() : 6;
        for (let i = 0; i < maxC; i++) {
          const a = -Math.PI * 0.88 + (i / Math.max(1, maxC - 1)) * Math.PI * 0.76;
          const cx = Math.cos(a) * 32;
          const cy = -18 + Math.sin(a) * 18 + Math.sin(t * 4.5 + i) * 2;
          const lit = i < crystals;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.fillStyle = lit ? '#38bdf8' : 'rgba(148,163,184,0.22)';
          ctx.strokeStyle = lit ? '#e8f4ff' : 'rgba(148,163,184,0.45)';
          if (lit) { ctx.shadowColor = '#a5f3fc'; ctx.shadowBlur = 8; }
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, -6); ctx.lineTo(3.8, 0); ctx.lineTo(0, 6); ctx.lineTo(-3.8, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 幻化羽翼 / 披风 / 头冠光环叠层（开启「隐藏幻化」时不显示，100% 纯净展示鸣潮原版角色！）
      if (!app.hidden && app.armor && app.armor.wing) {
        this.drawHeroWings(ctx, app.armor, t, moving ? Math.sin(p.walkPhase * 1.4) * 2.5 : Math.sin(t * 3) * 1.2);
      }
      if (!app.hidden && app.helmet && app.helmet.id === 'halo') {
        ctx.save();
        ctx.translate(0, -64);
        ctx.rotate(t * 1.4);
        ctx.strokeStyle = '#fbbf24';
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 优先渲染画师级 32-bit 高清精绘 Q 版透明精灵（带呼吸弹性、奔跑轻跳与出招前冲！）
      const chibiImg = this.heroSprites && this.heroSprites[p.classId];
      if (chibiImg && chibiImg.complete && chibiImg.naturalWidth > 0) {
        const hopY = moving ? -Math.abs(Math.sin(p.walkPhase * 1.5)) * 6.5 : 0;
        const breathe = moving ? 0 : Math.sin(t * 3.4) * 0.025;
        const tilt = moving ? Math.sin(p.walkPhase * 1.5) * 0.065 : 0;
        const swingKick = p.swingAnim > 0 ? Math.sin(p.swingAnim * Math.PI) : 0;
        const lungeX = swingKick * (isCarlotta ? -3.5 : 6.5);
        const drawSz = isCarlotta ? 96 : 94;

        ctx.save();
        ctx.translate(lungeX * facing, 20 + hopY);
        ctx.scale(facing * (1 - breathe * 0.6), 1 + breathe);
        ctx.rotate(tilt + (isCarlotta ? -swingKick * 0.05 : swingKick * 0.14));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        // 柔和底光增强暗砖对比度（不抢细节）
        if (inGunDance) {
          ctx.shadowColor = '#e11d48';
          ctx.shadowBlur = 14;
        } else if (p.overdriveTimer > 0) {
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 14;
        }
        ctx.drawImage(chibiImg, -drawSz * 0.5, -drawSz, drawSz, drawSz);
        ctx.shadowBlur = 0;

        // 珂莱塔【枪花轮舞】期间在持枪位叠加晶化狙击光束枪管辉光
        if (inGunDance) {
          ctx.fillStyle = '#e8f4ff';
          ctx.strokeStyle = '#38bdf8';
          ctx.shadowColor = '#e11d48';
          ctx.shadowBlur = 12;
          ctx.lineWidth = 1.4;
          ctx.fillRect(16, -54, 34, 4.5);
          ctx.strokeRect(16, -54, 34, 4.5);
          ctx.fillStyle = '#e11d48';
          ctx.fillRect(22, -53, 10, 2.5);
          ctx.fillStyle = '#a5f3fc';
          ctx.beginPath();
          ctx.arc(51, -51.8, 3.2 + Math.sin(t * 16) * 0.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.restore();
      } else {
        const PA = global.PIXEL_ART;
        if (PA && PA.getHeroSprite) {
          const sp = PA.getHeroSprite({
            classId: p.classId,
            armorId: app.armor ? app.armor.id : 'novice',
            weaponId: app.weapon ? app.weapon.id : 'iron',
            helmetId: app.helmet ? app.helmet.id : 'none',
            capeId: app.capeId || 'auto',
            hairStyle: app.hairStyle || 'default',
            frame,
            attack: p.swingAnim > 0.25,
            sniperMode: inGunDance,
            facing,
          });
          if (sp && !sp._headless) {
            ctx.imageSmoothingEnabled = false;
            const dw = Math.round(sp.width * 1.85);
            const dh = Math.round(sp.height * 1.85);
            ctx.drawImage(sp, Math.round(-dw * 0.5), Math.round(-dh + 24), dw, dh);
          }
        }
      }

      if (inGunDance && (sr.gunDanceShots || 0) > 0) {
        const total = (sr.gunDanceMax || 4) + 1;
        const left = sr.gunDanceShots;
        for (let i = 0; i < total; i++) {
          const px = (i - (total - 1) * 0.5) * 11;
          const py = -74;
          const isFinal = i === total - 1;
          const active = i >= (total - left);
          ctx.fillStyle = active ? (isFinal ? '#fbbf24' : '#e11d48') : 'rgba(148,163,184,0.35)';
          ctx.beginPath();
          ctx.moveTo(px, py - 5); ctx.lineTo(px + 3.5, py); ctx.lineTo(px, py + 5); ctx.lineTo(px - 3.5, py);
          ctx.closePath();
          ctx.fill();
        }
      }

      if (p.shield > 0) {
        // 精致鸣潮环绕欧泊/鎏金晶盾（柔光底环 + 3 枚 3D 透视公转护心菱晶，彻底告别生硬单线大圆圈！）
        ctx.save();
        const shCol = isCarlotta ? '#7dd3fc' : '#f6d265';
        const shCore = isCarlotta ? '#e0f2fe' : '#fffbeb';
        // 柔和脚底护盾微光椭圆
        ctx.strokeStyle = isCarlotta ? 'rgba(125, 211, 252, 0.45)' : 'rgba(230, 179, 90, 0.48)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 15, 36, 15, 0, 0, Math.PI * 2);
        ctx.stroke();
        // 3 枚公转立体菱晶护盾（环绕腰际高度，绝不挡脸！）
        for (let i = 0; i < 3; i++) {
          const a = t * 2.4 + (Math.PI * 2 * i) / 3;
          const ox = Math.cos(a) * 34;
          const oy = -18 + Math.sin(a) * 11;
          const front = Math.sin(a) >= 0;
          ctx.save();
          ctx.translate(ox, oy);
          ctx.globalAlpha = front ? 0.92 : 0.40;
          ctx.fillStyle = shCol;
          ctx.strokeStyle = shCore;
          if (front) { ctx.shadowColor = shCol; ctx.shadowBlur = 10; }
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, -8); ctx.lineTo(5.5, 0); ctx.lineTo(0, 8); ctx.lineTo(-5.5, 0);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
      if (p.overdriveTimer > 0 && Math.random() < 0.45) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        const a1 = Math.random() * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a1) * 14, -12 + Math.sin(a1) * 14);
        ctx.lineTo(Math.cos(a1 + 0.7) * 34, -12 + Math.sin(a1 + 0.7) * 28);
        ctx.stroke();
      }
      if (p.freezeTimer > 0) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -12, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.rootTimer > 0) {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(0, 14, 26, 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const hpPct = engine.stats ? Math.max(0, p.hp / engine.stats.maxHp) : 1;
      const fortified = engine.isFortified && engine.isFortified();
      ctx.fillStyle = 'rgba(12, 18, 30, 0.88)';
      ctx.fillRect(-26, -80, 52, 6);
      ctx.fillStyle = '#cf3d47';
      ctx.fillRect(-25, -79, 50 * hpPct, 4);
      if ((p.fortify || 0) > 0 && engine.stats) {
        const ftPct = Math.min(1, p.fortify / engine.stats.maxHp);
        ctx.fillStyle = fortified ? '#fb7185' : 'rgba(251, 113, 133, 0.55)';
        ctx.fillRect(-25, -77, 50 * ftPct, 2);
      }
      if (p.shield > 0 && engine.stats) {
        const shPct = Math.min(1, p.shield / engine.stats.maxHp);
        ctx.fillStyle = '#e6b35a';
        ctx.fillRect(-25, -79, 50 * shPct, 2);
      }

      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      const enhTag = wEnh > 0 ? ` +${wEnh}` : '';
      const heroLabel = `Lv.${p.lv} ${p.name}${enhTag}`;
      const hw = ctx.measureText(heroLabel).width;
      ctx.fillStyle = 'rgba(14, 22, 36, 0.86)';
      ctx.fillRect(-hw * 0.5 - 6, -98, hw + 12, 16);
      ctx.strokeStyle = app.uniqueCount >= 3 ? '#e6b35a' : 'rgba(200, 168, 107, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-hw * 0.5 - 6, -98, hw + 12, 16);
      ctx.textAlign = 'center';
      ctx.fillStyle = app.uniqueCount >= 3 ? '#fde68a' : '#f1f5f9';
      ctx.fillText(heroLabel, 0, -86);

      ctx.restore();
    }

    drawCarlottaHero(ctx, engine) {
      return this.drawHero(ctx, engine);
    }

    drawHeroWings(ctx, armor, t, bob) {
      if (!armor.wing) return;
      const flap = Math.sin(t * 5.2) * 5;
      ctx.save();
      ctx.translate(0, -6 + bob);

      if (armor.wing === 'cape') {
        ctx.fillStyle = 'rgba(234, 179, 8, 0.25)';
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-12, -2); ctx.lineTo(-24, 18); ctx.lineTo(24, 18); ctx.lineTo(12, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (armor.wing === 'flame' || armor.wing === 'thunder' || armor.wing === 'solar') {
        const col = armor.wing === 'flame' ? '#f43f5e' : (armor.wing === 'thunder' ? '#5eead4' : '#fbbf24');
        const col2 = armor.wing === 'flame' ? '#fb923c' : (armor.wing === 'thunder' ? '#38bdf8' : '#fef08a');
        ctx.shadowColor = col;
        ctx.shadowBlur = 14;
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(side, 1);
          // 主光翼
          const grad = ctx.createLinearGradient(6, 0, 36, -18 + flap);
          grad.addColorStop(0, col);
          grad.addColorStop(1, col2 + '44');
          ctx.fillStyle = grad;
          ctx.strokeStyle = col2;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(8, -2);
          ctx.lineTo(34, -18 + flap);
          ctx.lineTo(28, -2 + flap * 0.6);
          ctx.lineTo(36, 4 + flap * 0.5);
          ctx.lineTo(20, 10);
          ctx.lineTo(8, 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    drawHeroHelmet(ctx, helmet, headY, t) {
      if (helmet.id === 'none' || helmet.id === 'halo') return;
      ctx.save();
      ctx.translate(0, headY);
      if (helmet.id === 'circlet') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -1, 10, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else if (helmet.id === 'horn') {
        ctx.strokeStyle = '#5eead4';
        ctx.shadowColor = '#5eead4';
        ctx.shadowBlur = 8;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-6, -8); ctx.quadraticCurveTo(-15, -16, -11, -24);
        ctx.moveTo(6, -8);  ctx.quadraticCurveTo(15, -16, 11, -24);
        ctx.stroke();
      } else if (helmet.id === 'crimson') {
        ctx.fillStyle = '#f43f5e';
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 10;
        const hover = Math.sin(t * 4) * 1.5;
        ctx.beginPath();
        ctx.moveTo(-8, -11 + hover); ctx.lineTo(-4, -18 + hover); ctx.lineTo(0, -13 + hover);
        ctx.lineTo(4, -18 + hover); ctx.lineTo(8, -11 + hover);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawHeroWeapon(ctx, weaponApp, glowColor, wEnh, t) {
      const id = weaponApp.id;
      const auraCol = wEnh >= 7 ? glowColor : weaponApp.color;
      ctx.shadowColor = auraCol;
      ctx.shadowBlur = wEnh >= 7 ? 18 : (wEnh >= 4 ? 12 : 7);

      // 通用刀柄与鎏金护手
      ctx.fillStyle = '#d9b872';
      ctx.fillRect(-6, -2, 9, 4);
      ctx.fillRect(2, -6.5, 3, 13);

      if (id === 'axe') {
        // 炼狱双刃巨斧
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(4, -1.8, 28, 3.6);
        const grad = ctx.createLinearGradient(18, -14, 34, 14);
        grad.addColorStop(0, '#1e293b'); grad.addColorStop(0.6, '#38bdf8'); grad.addColorStop(1, '#ffffff');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(18, -2); ctx.quadraticCurveTo(24, -15, 34, -11); ctx.lineTo(31, -2);
        ctx.lineTo(31, 2); ctx.lineTo(34, 11); ctx.quadraticCurveTo(24, 15, 18, 2);
        ctx.closePath();
        ctx.fill();
      } else if (id === 'crescent') {
        // 井中月修长弯刀
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(4, 1);
        ctx.quadraticCurveTo(24, -9, 40, -1);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.quadraticCurveTo(24, -8, 39, -1);
        ctx.stroke();
      } else if (id === 'scepter') {
        // 裁决之杖（重器鎏金龙杖）
        ctx.fillStyle = '#d9b872';
        ctx.fillRect(4, -2.6, 30, 5.2);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(36, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = auraCol;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(36, 0, 9.5 + Math.sin(t * 6) * 1.2, 0, Math.PI * 2);
        ctx.stroke();
      } else if (id === 'twinblade') {
        // 怒斩血月双弧刃
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.moveTo(4, -3); ctx.quadraticCurveTo(22, -12, 38, -2); ctx.lineTo(32, 0);
        ctx.lineTo(38, 2); ctx.quadraticCurveTo(22, 12, 4, 3);
        ctx.closePath();
        ctx.fill();
      } else if (id === 'tulong') {
        // 屠龙刀！宽背黑金龙脊大刀 + 苍雷纹
        const grad = ctx.createLinearGradient(4, 0, 44, 0);
        grad.addColorStop(0, '#0f172a'); grad.addColorStop(0.55, '#2dd4bf'); grad.addColorStop(1, '#fef08a');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(4, -5);
        ctx.lineTo(14, -7.5); ctx.lineTo(18, -5.5); ctx.lineTo(26, -8.5); ctx.lineTo(34, -7.5);
        ctx.lineTo(44, -1);
        ctx.lineTo(36, 5.5);
        ctx.lineTo(4, 4.2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (id === 'kaitian') {
        // 开天鸣渊星剑：超长宽刃 + 悬浮光棱！
        const grad = ctx.createLinearGradient(4, 0, 48, 0);
        grad.addColorStop(0, '#1e1b4b'); grad.addColorStop(0.45, '#fbbf24'); grad.addColorStop(0.8, '#5eead4'); grad.addColorStop(1, '#ffffff');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(4, -4.5); ctx.lineTo(38, -6.5); ctx.lineTo(49, 0); ctx.lineTo(38, 6.5); ctx.lineTo(4, 4.5);
        ctx.closePath();
        ctx.fill();
        // 两侧浮游鸣潮光棱
        const shift = Math.sin(t * 7) * 2;
        ctx.fillStyle = '#5eead4';
        ctx.fillRect(14, -11 - shift, 14, 2);
        ctx.fillRect(14, 9 + shift, 14, 2);
      } else {
        // 青铜古刃
        const grad = ctx.createLinearGradient(4, 0, 28, 0);
        grad.addColorStop(0, '#334155'); grad.addColorStop(1, '#e2e8f0');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(4, -2.8); ctx.lineTo(25, -3.5); ctx.lineTo(30, 0); ctx.lineTo(25, 2.8); ctx.lineTo(4, 2.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    drawDragon(ctx, dr, t, buffed, isTwin) {
      if (!dr.trail || dr.trail.length < 2) return;
      ctx.save();
      const c1 = isTwin ? 'rgba(251, 191, 36, 0.70)' : 'rgba(45, 212, 191, 0.68)';
      const headCol = isTwin ? '#fde68a' : '#5eead4';

      for (let i = dr.trail.length - 1; i >= 2; i--) {
        const pt = dr.trail[i];
        const ratio = 1 - i / dr.trail.length;
        const r = 2.8 + ratio * (buffed ? 7.5 : 5.5);
        ctx.fillStyle = c1;
        ctx.globalAlpha = ratio * 0.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y + Math.sin(t * 7 + i * 0.7) * 3, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const PA = global.PIXEL_ART;
      const sp = PA && PA.getCompanionSprite ? PA.getCompanionSprite(isTwin ? 'dragon_gold' : 'dragon_cyan', Math.floor(t * 5) & 1) : null;
      ctx.translate(dr.x, dr.y + Math.sin(t * 6) * 3);
      if (sp && !sp._headless) {
        ctx.shadowColor = headCol;
        ctx.shadowBlur = buffed ? 16 : 8;
        ctx.imageSmoothingEnabled = false;
        const flip = Math.cos(dr.angle) < 0 ? -1 : 1;
        ctx.scale(flip, 1);
        const sc = buffed ? 1.85 : 1.55;
        ctx.drawImage(sp, Math.round(-sp.width * sc * 0.5), Math.round(-sp.height * sc * 0.5), Math.round(sp.width * sc), Math.round(sp.height * sc));
      } else {
        ctx.fillStyle = headCol;
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    drawMob(ctx, m, t, isTarget, playerLv = 1) {
      ctx.save();
      ctx.translate(m.x, m.y);
      const pulse = Math.sin(t * 4 + m.x) * 1.2;

      ctx.fillStyle = 'rgba(5, 8, 15, 0.48)';
      ctx.beginPath();
      ctx.ellipse(0, m.radius * 0.72, m.radius * 0.9, m.radius * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      if (isTarget) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(0, m.radius * 0.65, m.radius + 9, (m.radius + 9) * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (m.isBoss) {
        ctx.save();
        ctx.rotate(-t * 0.8);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.0;
        ctx.globalAlpha = 0.68;
        ctx.beginPath();
        ctx.ellipse(0, m.radius * 0.45, m.radius + 18, (m.radius + 18) * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (m.isElite) {
        ctx.save();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.ellipse(0, m.radius * 0.55, m.radius + 10, (m.radius + 10) * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 优先渲染 40 种《鸣潮》高精细官方透明残象/Boss PNG 精灵（与主角精绘 Q 版同级画质！）
      const hdImg = m.sprite ? this.getMobImage(m.sprite) : null;
      if (hdImg) {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        const facingX = (m.vx || 0) > 6 ? -1 : 1; // 原图朝左为主，向右移动时水平镜像
        const seed = (m.x || 0) * 0.03 + (m.y || 0) * 0.02;
        const breath = 1 + Math.sin(t * 4.2 + seed) * 0.032;
        const bob = Math.sin(t * 5.0 + seed) * (m.isBoss ? 3.2 : 2.0);
        const drawSize = m.isBoss ? 128 : (m.isElite ? 84 : 52);
        ctx.translate(0, Math.round(m.radius * 0.68 + bob));
        ctx.scale(facingX * (2 - breath), breath);
        if (m.hitFlash > 0) {
          ctx.shadowColor = '#ffffff';
          ctx.shadowBlur = 18;
        } else if (m.isBoss) {
          ctx.shadowColor = m.color || '#f43f5e';
          ctx.shadowBlur = 16;
        } else if (m.isElite) {
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 10;
        }
        ctx.drawImage(hdImg, -drawSize * 0.5, -drawSize, drawSize, drawSize);
        if (m.hitFlash > 0) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.45;
          ctx.drawImage(hdImg, -drawSize * 0.5, -drawSize, drawSize, drawSize);
        }
        ctx.restore();
      } else {
        const PA = global.PIXEL_ART;
        const frame = Math.floor(t * 4.5 + (m.id || 0)) & 1;
        const sp = PA && PA.getMobSprite ? PA.getMobSprite(m, frame, m.hitFlash > 0) : null;
        if (sp && !sp._headless) {
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          const facingX = (m.vx || 0) < -4 ? -1 : 1;
          ctx.scale(facingX, 1);
          const sc = m.isBoss ? 2.0 : (m.isElite ? 1.85 : 1.65);
          const dw = Math.round(sp.width * sc);
          const dh = Math.round(sp.height * sc);
          ctx.drawImage(sp, Math.round(-dw * 0.5), Math.round(-dh + m.radius * 0.82 + pulse), dw, dh);
          ctx.restore();
        } else {
          ctx.fillStyle = m.color || '#94a3b8';
          ctx.beginPath(); ctx.arc(0, pulse, m.radius, 0, Math.PI * 2); ctx.fill();
        }
      }

      if (m.freezeTimer > 0) {
        ctx.fillStyle = 'rgba(125, 211, 252, 0.28)';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -m.radius * 0.2, m.radius + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (m.shield > 0) {
        ctx.strokeStyle = '#5eead4';
        ctx.fillStyle = 'rgba(94, 234, 212, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -m.radius * 0.15, m.radius + 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      const barTop = -(m.isBoss ? 104 : (m.isElite ? 70 : 44));
      const showBar = m.isBoss || m.isElite || m.hp < m.maxHp;
      if (showBar) {
        const barW = m.isBoss ? 104 : (m.isElite ? 68 : 38);
        const hpPct = Math.max(0, m.hp / m.maxHp);
        ctx.fillStyle = 'rgba(10, 14, 22, 0.90)';
        ctx.fillRect(-barW * 0.5, barTop, barW, m.isBoss ? 7 : (m.isElite ? 6 : 4));
        ctx.fillStyle = m.isBoss ? '#e11d48' : (m.isElite ? '#f59e0b' : '#cf3d47');
        ctx.fillRect(-barW * 0.5 + 1, barTop + 1, (barW - 2) * hpPct, m.isBoss ? 5 : (m.isElite ? 4 : 2));
        if (m.shield > 0 && m.maxShield > 0) {
          const shPct = Math.min(1, m.shield / m.maxShield);
          ctx.fillStyle = '#5eead4';
          ctx.fillRect(-barW * 0.5 + 1, barTop + 1, (barW - 2) * shPct, 2);
        }
        if (m.isBoss) {
          const broken = (m.staggerBrokenTimer || 0) > 0;
          const stPct = broken ? Math.min(1, m.staggerBrokenTimer / 5.0) : Math.min(1, (m.stagger || 0) / (m.maxStagger || 100));
          ctx.fillStyle = 'rgba(10, 14, 22, 0.90)';
          ctx.fillRect(-barW * 0.5, barTop + 8, barW, 4);
          ctx.fillStyle = broken ? '#c084fc' : '#facc15';
          ctx.fillRect(-barW * 0.5 + 1, barTop + 9, (barW - 2) * stPct, 2);
        }
      }

      let statusStr = '';
      if ((m.staggerBrokenTimer || 0) > 0) statusStr += '失谐';
      if (m.dissolutionTimer > 0) statusStr += '◈';
      if ((m.chafeStacks || 0) > 0) statusStr += `霜${m.chafeStacks}`;
      if (m.vulnTimer > 0) statusStr += '✦';
      if (m.bleedTimer > 0) statusStr += '血';
      if (m.shockTimer > 0) statusStr += '雷';
      if (m.freezeTimer > 0) statusStr += '冰';

      if (m._isClosingMarked) {
        ctx.save();
        ctx.rotate(t * 2.2);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2;
        const r = m.radius + 16;
        ctx.beginPath();
        ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      if ((m.dispersionTimer || 0) > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(165, 243, 252, 0.28)';
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -m.radius - 6); ctx.lineTo(m.radius + 4, 0); ctx.lineTo(0, m.radius + 6); ctx.lineTo(-m.radius - 4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      const overLv = (m.lv || 1) > playerLv + 5;
      if (m.isBoss || m.isElite) {
        ctx.font = (m.isBoss ? 'bold 12px' : 'bold 11px') + ' "Microsoft YaHei", sans-serif';
        const lvTag = overLv ? `☠Lv.${m.lv}` : `Lv.${m.lv}`;
        const label = `${m.isBoss ? '♛ ' : '★ '}${m.name} ${lvTag}${statusStr ? ' ' + statusStr : ''}`;
        const lw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(12, 18, 30, 0.86)';
        ctx.fillRect(-lw * 0.5 - 6, barTop - 20, lw + 12, 17);
        ctx.strokeStyle = m.isBoss ? 'rgba(225, 29, 72, 0.7)' : 'rgba(200, 168, 107, 0.6)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-lw * 0.5 - 6, barTop - 20, lw + 12, 17);
        ctx.textAlign = 'center';
        ctx.fillStyle = overLv ? '#f87171' : (m.isBoss ? '#fde68a' : '#fcd34d');
        ctx.fillText(label, 0, barTop - 7);

        if (m.isElite && m.affixes && m.affixes.length > 0) {
          const afNames = m.affixes.map(k => (D.ELITE_AFFIXES[k] ? D.ELITE_AFFIXES[k].name : k)).join(' · ');
          const afLbl = `[${afNames}]`;
          ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
          const aw = ctx.measureText(afLbl).width;
          ctx.fillStyle = 'rgba(56, 22, 84, 0.86)';
          ctx.fillRect(-aw * 0.5 - 5, barTop - 36, aw + 10, 14);
          ctx.fillStyle = '#f3e8ff';
          ctx.fillText(afLbl, 0, barTop - 26);
        }
      } else if (statusStr) {
        ctx.font = '10px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(statusStr, 0, barTop - 5);
      }

      ctx.restore();
    }

    drawEffects(ctx, engine) {
      for (const ef of engine.effects) {
        const p = Math.min(1, ef.age / ef.duration);
        const alpha = 1 - p;
        ctx.save();

        if (ef.type === 'slash_arc' || ef.type === 'halfmoon') {
          // 二次元锋利两头收尖月牙剑气（真实偏心双圆弧弯月轮廓，非平头粗带！）
          ctx.translate(ef.x, ef.y - 16);
          ctx.rotate(ef.angle + (ef.type === 'halfmoon' ? p * 0.55 : p * 0.25));
          ctx.globalAlpha = alpha;
          const isHalf = ef.type === 'halfmoon';
          const rOut = ef.radius * (0.76 + p * 0.30);
          const span = isHalf ? 1.58 : 1.08;
          const waist = (isHalf ? 30 : 18) * (1 - p * 0.42);
          const drawSharpCrescent = (ro, w, col, blur) => {
            // 构造两端精确收尖于 (ro*cos(±span), ro*sin(±span))、中央厚 w 的真实新月形！
            const tipX = ro * Math.cos(span);
            const tipY = ro * Math.sin(span);
            const innerApex = ro - w;
            // 求过三点 (tipX, -tipY), (innerApex, 0), (tipX, tipY) 的内弧圆心 (cxIn, 0) 与半径 rIn
            const denom = 2 * (tipX - innerApex);
            const cxIn = Math.abs(denom) > 0.5 ? ((tipX * tipX + tipY * tipY - innerApex * innerApex) / denom) : -w;
            const rIn = Math.abs(innerApex - cxIn);
            const aTop = Math.atan2(tipY, tipX - cxIn);
            ctx.fillStyle = col;
            ctx.shadowColor = col;
            ctx.shadowBlur = blur;
            ctx.beginPath();
            ctx.arc(0, 0, ro, -span, span, false);
            ctx.arc(cxIn, 0, rIn, aTop, -aTop, true);
            ctx.closePath();
            ctx.fill();
          };
          drawSharpCrescent(rOut, waist, isHalf ? '#5eead4' : (ef.color || '#5eead4'), 22);
          drawSharpCrescent(rOut - 1, waist * 0.52, '#fde68a', 10);
          drawSharpCrescent(rOut - 2, waist * 0.22, '#ffffff', 4);
          // 剑风残痕细弧
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.shadowBlur = 0;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, rOut * 0.84, -span * 0.72, span * 0.55);
          ctx.stroke();
        } else if (ef.type === 'cyclone_360') {
          ctx.translate(ef.x, ef.y);
          ctx.rotate(p * Math.PI * 2.8);
          ctx.globalAlpha = alpha;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#38bdf8';
          ctx.shadowColor = '#5eead4';
          ctx.shadowBlur = 24;
          ctx.lineWidth = 16 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.52 + p * 0.48), 0, Math.PI * 1.78);
          ctx.stroke();
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 7 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.38 + p * 0.52), Math.PI, Math.PI * 2.85);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.58 + p * 0.45), 0.15, Math.PI * 1.55);
          ctx.stroke();
        } else if (ef.type === 'fire_slash' || ef.type === 'meteor_blast') {
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          const r = ef.radius * (0.45 + p * 0.7);
          const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, r);
          grad.addColorStop(0, '#fffbeb');
          grad.addColorStop(0.45, 'rgba(251, 146, 60, 0.85)');
          grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          if (ef.type === 'meteor_blast') {
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 4 * alpha;
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (ef.type === 'sky_thunder') {
          // 苍穹天雷柱
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#ffffff';
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 24;
          ctx.lineWidth = 10 * alpha;
          ctx.beginPath();
          ctx.moveTo(0, -280);
          ctx.lineTo(-14, -180); ctx.lineTo(12, -90); ctx.lineTo(0, 0);
          ctx.stroke();
          ctx.strokeStyle = '#5eead4';
          ctx.lineWidth = 3 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.3 + p * 0.8), 0, Math.PI * 2);
          ctx.stroke();
        } else if (ef.type === 'chain_lightning' && ef.points) {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#5eead4';
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 16;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ef.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else {
              const prev = ef.points[idx - 1];
              ctx.lineTo((prev.x + pt.x) * 0.5 + (Math.random() - 0.5) * 18, (prev.y + pt.y) * 0.5 + (Math.random() - 0.5) * 18);
              ctx.lineTo(pt.x, pt.y);
            }
          });
          ctx.stroke();
        } else if (ef.type === 'blood_nova') {
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          const r = ef.radius * (0.25 + p * 0.85);
          const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, r);
          grad.addColorStop(0, 'rgba(244,63,94,0.75)');
          grad.addColorStop(1, 'rgba(244,63,94,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fda4af';
          ctx.lineWidth = 3 * alpha;
          ctx.stroke();
        } else if (ef.type === 'blink_nova' || ef.type === 'dragon_roar' || ef.type === 'heal_ring' || ef.type === 'level_up' || ef.type === 'enhance_burst' || ef.type === 'paralyze_ring' || ef.type === 'shield_pulse') {
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          const r = ef.radius * (0.25 + p * 0.85);
          ctx.strokeStyle = ef.color;
          ctx.shadowColor = ef.color;
          ctx.shadowBlur = 18;
          ctx.lineWidth = (ef.type === 'dragon_roar' ? 7 : 4) * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
          ctx.stroke();
        } else if (ef.type === 'kaitian_beam') {
          ctx.translate(ef.x, ef.y);
          ctx.rotate(ef.angle);
          ctx.globalAlpha = alpha;
          const len = ef.length * Math.min(1, p * 2.6);
          const w = ef.width * (1 - p * 0.45);
          const grad = ctx.createLinearGradient(0, -w * 0.5, 0, w * 0.5);
          grad.addColorStop(0, 'rgba(245, 158, 11, 0)');
          grad.addColorStop(0.25, 'rgba(245, 158, 11, 0.85)');
          grad.addColorStop(0.5, '#ffffff');
          grad.addColorStop(0.75, 'rgba(94, 234, 212, 0.85)');
          grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = grad;
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 24;
          ctx.beginPath();
          ctx.moveTo(0, -w * 0.42); ctx.lineTo(len, -w * 0.12); ctx.lineTo(len + 36, 0);
          ctx.lineTo(len, w * 0.12); ctx.lineTo(0, w * 0.42);
          ctx.closePath();
          ctx.fill();
        } else if (ef.type === 'dragon_laser') {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ef.color || '#5eead4';
          ctx.shadowColor = ef.color || '#5eead4';
          ctx.shadowBlur = 20;
          ctx.lineWidth = 10 * alpha;
          ctx.beginPath();
          ctx.moveTo(ef.x, ef.y); ctx.lineTo(ef.tx, ef.ty);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3 * alpha;
          ctx.stroke();
        } else if (ef.type === 'dragon_lightning') {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ef.color || '#5eead4';
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 14;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(ef.x, ef.y);
          for (let i = 1; i < 5; i++) {
            const frac = i / 5;
            ctx.lineTo(ef.x + (ef.tx - ef.x) * frac + (Math.random() - 0.5) * 24, ef.y + (ef.ty - ef.y) * frac + (Math.random() - 0.5) * 24);
          }
          ctx.lineTo(ef.tx, ef.ty);
          ctx.stroke();
        } else if (ef.type === 'boss_aoe') {
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, ef.radius);
          grad.addColorStop(0, 'rgba(255,255,255,0.85)');
          grad.addColorStop(0.45, ef.color + 'bb');
          grad.addColorStop(1, 'rgba(244,63,94,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius, 0, Math.PI * 2);
          ctx.fill();
        } else if (ef.type === 'cryo_shot' || ef.type === 'prism_beam') {
          // 珂莱塔欧泊冰晶枪口星芒 + 多层绯红/冰蓝流光弹道 + 命爆菱晶
          ctx.globalAlpha = alpha;
          const sx0 = ef.x, sy0 = ef.y - 24;
          const dx = ef.tx - sx0, dy = ef.ty - sy0;
          const ang = Math.atan2(dy, dx);
          const len = Math.hypot(dx, dy);
          ctx.save();
          ctx.translate(sx0, sy0);
          ctx.rotate(ang);
          const bw = (ef.width || 6) * (1.4 - p * 0.55);
          const bg = ctx.createLinearGradient(0, 0, len, 0);
          bg.addColorStop(0, 'rgba(225, 29, 72, 0.35)');
          bg.addColorStop(0.4, (ef.color || '#38bdf8') + 'dd');
          bg.addColorStop(1, '#ffffff');
          ctx.fillStyle = bg;
          ctx.shadowColor = ef.color || '#38bdf8';
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.moveTo(14, -bw * 0.25); ctx.lineTo(len, -bw * 0.65); ctx.lineTo(len + 14, 0);
          ctx.lineTo(len, bw * 0.65); ctx.lineTo(14, bw * 0.25);
          ctx.closePath();
          ctx.fill();
          // 白热内芯
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(16, -bw * 0.16, Math.max(0, len - 14), bw * 0.32);
          // 枪口四芒星闪焰
          if (p < 0.55) {
            const ms = (1 - p / 0.55) * 20;
            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = '#e11d48'; ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.moveTo(18 + ms, 0); ctx.lineTo(18, -ms * 0.36); ctx.lineTo(18 - ms * 0.5, 0); ctx.lineTo(18, ms * 0.36);
            ctx.closePath();
            ctx.fill();
          }
          // 命中端旋转红蓝菱晶花
          ctx.fillStyle = '#e0f2fe';
          const is = 11 * alpha;
          ctx.beginPath();
          ctx.moveTo(len, -is); ctx.lineTo(len + is * 0.85, 0); ctx.lineTo(len, is); ctx.lineTo(len - is * 0.85, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (ef.type === 'cryo_shatter' || ef.type === 'dazzle_rain' || ef.type === 'mirror_collapse') {
          // 珂莱塔欧泊多面体碎晶绽放 + 示我璀璨天降晶矛光束！
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          const r = ef.radius * (0.24 + p * 0.86);
          // 天降多面体冰晶矛束（示我璀璨 / 红绒终幕曲）
          if ((ef.type === 'dazzle_rain' || ef.type === 'mirror_collapse') && p < 0.65) {
            const lp = 1 - p / 0.65;
            const lances = ef.type === 'mirror_collapse' ? 9 : 6;
            for (let k = 0; k < lances; k++) {
              const a = (Math.PI * 2 * k) / lances + 0.35;
              const lx = Math.cos(a) * ef.radius * 0.52;
              const ly = Math.sin(a) * ef.radius * 0.36;
              const topY = ly - 155 * lp;
              const col = k % 2 === 0 ? 'rgba(56,189,248,0.88)' : 'rgba(225,29,72,0.88)';
              const lg = ctx.createLinearGradient(lx, topY, lx, ly + 8);
              lg.addColorStop(0, 'rgba(56,189,248,0)');
              lg.addColorStop(0.55, col);
              lg.addColorStop(1, '#ffffff');
              ctx.fillStyle = lg;
              ctx.beginPath();
              ctx.moveTo(lx, topY);
              ctx.lineTo(lx + 4.5, ly - 14);
              ctx.lineTo(lx, ly + 8);
              ctx.lineTo(lx - 4.5, ly - 14);
              ctx.closePath(); ctx.fill();
            }
          }
          const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.32, (ef.color || '#38bdf8') + 'cc');
          grad.addColorStop(0.7, 'rgba(225, 29, 72, 0.28)');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = ef.type === 'mirror_collapse' ? '#fda4af' : '#bae6fd';
          ctx.lineWidth = (ef.type === 'mirror_collapse' ? 4 : 2.8) * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
          ctx.stroke();

          const shards = ef.type === 'mirror_collapse' ? 14 : (ef.type === 'dazzle_rain' ? 10 : 8);
          for (let i = 0; i < shards; i++) {
            const a = (Math.PI * 2 * i) / shards + p * 0.45;
            const d0 = r * (0.35 + (i % 3) * 0.16);
            const sz = (ef.type === 'mirror_collapse' ? 15 : 10) * (1 - p * 0.35);
            ctx.save();
            ctx.rotate(a);
            ctx.translate(d0, 0);
            ctx.fillStyle = i % 3 === 0 ? '#e11d48' : (i % 2 === 0 ? '#38bdf8' : '#ffffff');
            ctx.beginPath();
            ctx.moveTo(sz, 0); ctx.lineTo(0, -sz * 0.42); ctx.lineTo(-sz * 0.7, 0); ctx.lineTo(0, sz * 0.42);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        } else if (ef.type === 'sniper_beam' || ef.type === 'fatal_beam') {
          // 珂莱塔【末路见行 / 死兆 / 致死以终】：枪口八芒星聚能爆发 + 锥形展开穿屏炮束 + 音爆晶环（绝不平头遮脸！）
          ctx.translate(ef.x, ef.y);
          ctx.rotate(ef.angle);
          ctx.globalAlpha = alpha;
          const startX = 26;
          const len = Math.max(40, ef.length * Math.min(1, p * 3.8));
          const w = ef.width * (1.05 - p * 0.50);
          const isFatal = ef.type === 'fatal_beam';

          // 猩红激光瞄准细线延长穿屏
          ctx.strokeStyle = isFatal ? 'rgba(225, 29, 72, 0.85)' : 'rgba(125, 211, 252, 0.7)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(startX, 0); ctx.lineTo(ef.length * 1.15, 0);
          ctx.stroke();

          // 主光束（从枪口 startX 优雅锥形展开，末端尖锐穿透！）
          const grad = ctx.createLinearGradient(0, -w * 0.55, 0, w * 0.55);
          grad.addColorStop(0, 'rgba(225, 29, 72, 0)');
          grad.addColorStop(0.22, isFatal ? 'rgba(225, 29, 72, 0.94)' : 'rgba(56, 189, 248, 0.88)');
          grad.addColorStop(0.5, '#ffffff');
          grad.addColorStop(0.78, 'rgba(165, 243, 252, 0.92)');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.shadowColor = isFatal ? '#e11d48' : '#38bdf8';
          ctx.shadowBlur = isFatal ? 28 : 18;
          ctx.beginPath();
          ctx.moveTo(startX - 4, 0);
          ctx.lineTo(startX + 18, -w * 0.44);
          ctx.lineTo(len, -w * 0.22);
          ctx.lineTo(len + 32, 0);
          ctx.lineTo(len, w * 0.22);
          ctx.lineTo(startX + 18, w * 0.44);
          ctx.closePath();
          ctx.fill();

          // 枪口璀璨八芒星爆发
          const mfR = (isFatal ? 26 : 18) * (1 - p * 0.35);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (Math.PI * i) / 4;
            const r = i % 2 === 0 ? mfR : mfR * 0.28;
            const px = startX + Math.cos(a) * r, py = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath(); ctx.fill();

          // 沿途音爆晶环 + 碎晶火花
          ctx.strokeStyle = isFatal ? '#fde047' : '#e8f4ff';
          ctx.lineWidth = isFatal ? 2.6 : 1.8;
          const rings = isFatal ? 4 : 2;
          for (let k = 1; k <= rings; k++) {
            const rx = startX + (len - startX) * (k / (rings + 0.55));
            ctx.beginPath();
            ctx.ellipse(rx, 0, 8, w * (0.58 - k * 0.05), 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          for (let s = 0; s < (isFatal ? 10 : 6); s++) {
            const sx = startX + (len - startX) * ((s + 0.5) / (isFatal ? 10 : 6));
            const sy = Math.sin(s * 2.4 + p * 8) * w * (0.45 + p * 0.5);
            ctx.fillStyle = s % 2 === 0 ? '#e11d48' : '#bae6fd';
            ctx.beginPath();
            ctx.moveTo(sx + 6, sy); ctx.lineTo(sx, sy - 4); ctx.lineTo(sx - 6, sy); ctx.lineTo(sx, sy + 4);
            ctx.closePath();
            ctx.fill();
          }
        } else if (ef.type === 'mob_death') {
          // 鸣潮残象频率消散光尘（金/主题菱形数据粒子爆发）
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 2.2 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.3 + p * 0.9), 0, Math.PI * 2);
          ctx.stroke();
          for (let i = 0; i < 8; i++) {
            const a = (Math.PI * 2 * i) / 8 + p * 0.7;
            const d = ef.radius * (0.25 + p * 1.1);
            const px = Math.cos(a) * d, py = Math.sin(a) * d - p * 18;
            ctx.fillStyle = i % 2 === 0 ? (ef.color || '#fbbf24') : '#ffffff';
            ctx.beginPath();
            ctx.moveTo(px, py - 5); ctx.lineTo(px + 4, py); ctx.lineTo(px, py + 5); ctx.lineTo(px - 4, py);
            ctx.closePath();
            ctx.fill();
          }
        }

        ctx.restore();
      }
    }

    drawCombatParticles(ctx, engine) {
      if (!engine.particles || engine.particles.length === 0) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const pt of engine.particles) {
        if (pt.x < this.camX - 24 || pt.x > this.camX + this.viewW + 24 ||
            pt.y < this.camY - 24 || pt.y > this.camY + this.viewH + 24) continue;
        const p = Math.min(1, pt.age / pt.life);
        const alpha = (1 - p) * (1 - p * 0.3);
        const sz = pt.size * (1 - p * 0.45);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        if (pt.shape === 'spark') {
          ctx.beginPath();
          ctx.moveTo(sz * 2.1, 0); ctx.lineTo(0, -sz * 0.45); ctx.lineTo(-sz * 1.4, 0); ctx.lineTo(0, sz * 0.45);
          ctx.closePath(); ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -sz * 1.35); ctx.lineTo(sz * 0.82, 0); ctx.lineTo(0, sz * 1.35); ctx.lineTo(-sz * 0.82, 0);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    drawAmbientParticles(ctx, engine, map) {
      const WA = global.WORLD_ART;
      const pack = WA && WA.getWorldPack ? WA.getWorldPack(map) : null;
      const weather = (pack && pack.biome && pack.biome.weather) || 'pollen';
      ctx.save();
      for (const pt of engine.ambientParticles) {
        if (pt.x < this.camX - 12 || pt.x > this.camX + this.viewW + 12 ||
            pt.y < this.camY - 12 || pt.y > this.camY + this.viewH + 12) continue;
        const tw = 0.55 + Math.sin(engine.time * 2.4 + pt.phase) * 0.45;
        ctx.globalAlpha = pt.alpha * tw;
        if (weather === 'snow') {
          ctx.fillStyle = '#e8f4ff';
          ctx.fillRect(Math.round(pt.x), Math.round(pt.y), Math.max(2, pt.r * 1.5), Math.max(2, pt.r * 1.5));
        } else if (weather === 'ginkgo' || weather === 'petals') {
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(engine.time * 1.8 + pt.phase);
          ctx.fillStyle = weather === 'ginkgo' ? '#f6d265' : '#fda4af';
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.r * 1.9, pt.r * 0.9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (weather === 'embers' || weather === 'sparks') {
          ctx.fillStyle = weather === 'embers' ? '#fb923c' : '#c084fc';
          ctx.fillRect(pt.x, pt.y, pt.r * 1.2, pt.r * 2.4);
        } else if (weather === 'tacet') {
          ctx.fillStyle = '#f43f5e';
          const s = pt.r * 1.6;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y - s); ctx.lineTo(pt.x + s * 0.7, pt.y); ctx.lineTo(pt.x, pt.y + s); ctx.lineTo(pt.x - s * 0.7, pt.y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = map.theme.accent;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawFloatTexts(ctx, engine) {
      ctx.save();
      ctx.textAlign = 'center';
      for (const ft of engine.floatTexts) {
        const p = ft.age / ft.duration;
        ctx.globalAlpha = Math.max(0, 1 - Math.pow(p, 2));
        const scale = ft.bold && p < 0.18 ? 1.25 : 1.0;
        ctx.font = `${ft.bold ? '800' : '600'} ${Math.round(ft.size * scale)}px "Segoe UI", "Microsoft YaHei", sans-serif`;
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillText(ft.text, ft.x + 1.2, ft.y + 1.2);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }

    drawVignette(ctx, map, dragonBuff, crimsonCurtain = false) {
      const grad = ctx.createRadialGradient(
        this.viewW * 0.5, this.viewH * 0.5, Math.min(this.viewW, this.viewH) * 0.36,
        this.viewW * 0.5, this.viewH * 0.5, Math.max(this.viewW, this.viewH) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, crimsonCurtain ? 'rgba(120, 14, 48, 0.42)' : (dragonBuff ? 'rgba(13, 60, 68, 0.42)' : 'rgba(6, 9, 14, 0.52)'));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    // 珂莱塔大招【新浪潮时代·致死以终】16:9 电影感斜切 Cut-in 横幅演出！
    drawUltCutin(ctx, engine) {
      const ci = engine.ultCutin;
      if (!ci || ci.timer <= 0) return;
      const prog = 1 - Math.max(0, ci.timer / ci.duration);
      const enter = Math.min(1, prog / 0.16);
      const exit = prog > 0.78 ? Math.max(0, (1 - prog) / 0.22) : 1;
      const alpha = enter * exit;
      const slideX = (1 - enter) * 180 - (1 - exit) * 140;

      const stripH = Math.min(200, Math.max(118, this.viewH * 0.25));
      const stripY = this.viewH * 0.27;
      const w = this.viewW;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(slideX, 0);

      ctx.beginPath();
      ctx.moveTo(0, stripY + 14);
      ctx.lineTo(w, stripY - 14);
      ctx.lineTo(w, stripY + stripH - 14);
      ctx.lineTo(0, stripY + stripH + 14);
      ctx.closePath();
      ctx.save();
      ctx.clip();

      ctx.fillStyle = '#080c14';
      ctx.fillRect(0, stripY - 20, w, stripH + 40);

      const img = ci.img && this.cutinImages ? this.cutinImages[ci.img] : null;
      if (img && img.complete && img.naturalWidth > 0) {
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const drawW = Math.min(w, Math.max(w * 0.78, (stripH + 44) * imgAspect));
        const drawH = drawW / imgAspect;
        const dx = (w - drawW) * 0.5;
        const dy = stripY + stripH * 0.5 - drawH * 0.5;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      }

      const ov = ctx.createLinearGradient(0, stripY, w * 0.55, stripY);
      ov.addColorStop(0, 'rgba(8, 12, 20, 0.85)');
      ov.addColorStop(0.55, 'rgba(8, 12, 20, 0.35)');
      ov.addColorStop(1, 'rgba(8, 12, 20, 0)');
      ctx.fillStyle = ov;
      ctx.fillRect(0, stripY - 20, w, stripH + 40);

      ctx.textAlign = 'left';
      const tx = Math.max(24, w * 0.06);
      ctx.font = 'italic 900 ' + (w < 640 ? '20px' : '28px') + ' "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(ci.title, tx + 2, stripY + stripH * 0.48 + 2);
      ctx.fillStyle = '#e8f4ff';
      ctx.fillText(ci.title, tx, stripY + stripH * 0.48);
      ctx.font = '600 ' + (w < 640 ? '11px' : '14px') + ' "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#a5f3fc';
      ctx.fillText(ci.sub || '', tx, stripY + stripH * 0.48 + 24);
      ctx.restore();

      ctx.strokeStyle = '#38bdf8';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, stripY + 14); ctx.lineTo(w, stripY - 14);
      ctx.stroke();
      ctx.strokeStyle = '#e11d48';
      ctx.shadowColor = '#e11d48';
      ctx.beginPath();
      ctx.moveTo(0, stripY + stripH + 14); ctx.lineTo(w, stripY + stripH - 14);
      ctx.stroke();

      ctx.restore();
    }

    drawComboCounter(ctx, engine) {
      if (engine.comboCount < 5 || engine.comboTimer <= 0) return;
      const alpha = Math.min(1, engine.comboTimer / 0.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      // 动态贴合右上角雷达/菜单盒下方（无论是否显示 Boss 寻路或展开按钮，PC/手机皆零重叠！）
      const isCompact = this.viewW <= 960;
      const x = this.viewW - (isCompact ? 10 : 14);
      let topAnchor = isCompact ? 230 : 272;
      if (typeof document !== 'undefined' && document.querySelector) {
        const tr = document.querySelector('.hud-top-right');
        if (tr && tr.getBoundingClientRect) {
          const r = tr.getBoundingClientRect();
          if (r && r.bottom > 40) topAnchor = Math.round(r.bottom) + 8;
        }
      }
      if (isCompact && engine.announcements && engine.announcements.length > 0) {
        topAnchor += 56;
      }
      const txt = `${engine.comboCount} 连杀`;
      const title = engine.comboCount >= 50 ? '割草战神' : (engine.comboCount >= 20 ? '清屏风暴' : '声痕连斩');
      ctx.font = 'italic 900 ' + (isCompact ? '17px' : '21px') + ' "Segoe UI", "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(txt).width;
      const bw = Math.max(92, tw + 22);
      const bh = isCompact ? 36 : 40;
      ctx.fillStyle = 'rgba(12, 18, 30, 0.84)';
      ctx.strokeStyle = engine.comboCount >= 30 ? 'rgba(251, 191, 36, 0.78)' : 'rgba(94, 234, 212, 0.58)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(x - bw, topAnchor, bw, bh);
      ctx.strokeRect(x - bw, topAnchor, bw, bh);

      ctx.textAlign = 'right';
      ctx.fillStyle = engine.comboCount >= 30 ? '#fbbf24' : (engine.comboCount >= 15 ? '#5eead4' : '#e2e8f0');
      ctx.fillText(txt, x - 8, topAnchor + (isCompact ? 19 : 22));
      ctx.font = '700 10px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#d9b872';
      ctx.fillText(`✦ ${title}`, x - 8, topAnchor + (isCompact ? 31 : 35));
      ctx.restore();
    }

    drawAnnouncements(ctx, engine) {
      if (engine.announcements.length === 0) return;
      const a = engine.announcements[engine.announcements.length - 1];
      const fade = a.age < 0.35 ? a.age / 0.35 : (a.age > 3.1 ? (3.8 - a.age) / 0.7 : 1);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));

      const isCompact = this.viewW <= 960;
      const cx = this.viewW * 0.5;
      let cy = 96;
      if (isCompact) {
        cy = 232;
        if (typeof document !== 'undefined' && document.querySelector) {
          const tc = document.querySelector('.hud-top-center');
          const tr = document.querySelector('.hud-top-right');
          const b1 = tc && tc.getBoundingClientRect ? tc.getBoundingClientRect().bottom : 0;
          const b2 = tr && tr.getBoundingClientRect ? tr.getBoundingClientRect().bottom : 0;
          const maxB = Math.max(b1, b2);
          if (maxB > 40) cy = Math.round(maxB) + 34;
        }
      }
      const halfW = isCompact ? Math.min(182, this.viewW * 0.46) : 240;
      const halfH = isCompact ? 24 : 30;
      const grad = ctx.createLinearGradient(cx - halfW, cy, cx + halfW, cy);
      grad.addColorStop(0, 'rgba(10,14,22,0)');
      grad.addColorStop(0.18, 'rgba(10,14,22,0.90)');
      grad.addColorStop(0.82, 'rgba(10,14,22,0.90)');
      grad.addColorStop(1, 'rgba(10,14,22,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - halfW, cy - halfH, halfW * 2, halfH * 2);

      const lineHalf = halfW * 0.76;
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - lineHalf, cy - halfH); ctx.lineTo(cx + lineHalf, cy - halfH);
      ctx.moveTo(cx - lineHalf, cy + halfH); ctx.lineTo(cx + lineHalf, cy + halfH);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `700 ${isCompact ? 15 : 18}px "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = a.color;
      ctx.fillText(a.title, cx, cy - (isCompact ? 2 : 2));
      ctx.font = `${isCompact ? 10.5 : 12}px "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(a.sub, cx, cy + (isCompact ? 14 : 18));
      ctx.restore();
    }

    drawMinimap(engine, map) {
      const mctx = this.mctx;
      const w = this.mini.width;
      const h = this.mini.height;
      mctx.clearRect(0, 0, w, h);
      mctx.fillStyle = '#0c1118';
      mctx.fillRect(0, 0, w, h);
      mctx.strokeStyle = 'rgba(217,184,114,0.12)';
      mctx.lineWidth = 1;
      mctx.strokeRect(1, 1, w - 2, h - 2);

      const sx = w / map.width, sy = h / map.height;

      for (const dr of engine.drops) {
        if (dr.type === 'item' && dr.data.item.rarity >= 3) {
          mctx.fillStyle = D.RARITIES[dr.data.item.rarity].color;
          const s = dr.data.item.rarity === 6 ? 6 : 4;
          mctx.fillRect(dr.x * sx - s * 0.5, dr.y * sy - s * 0.5, s, s);
        }
      }

      for (const m of engine.mobs) {
        if (m.isBoss) {
          mctx.fillStyle = '#f43f5e';
          mctx.beginPath();
          mctx.arc(m.x * sx, m.y * sy, 4.5, 0, Math.PI * 2);
          mctx.fill();
          mctx.strokeStyle = '#fde047';
          mctx.lineWidth = 1;
          mctx.stroke();
        } else if (m.isElite) {
          mctx.fillStyle = '#f59e0b';
          mctx.fillRect(m.x * sx - 1.5, m.y * sy - 1.5, 3, 3);
        } else {
          mctx.fillStyle = 'rgba(239,68,68,0.65)';
          mctx.fillRect(m.x * sx - 1, m.y * sy - 1, 2, 2);
        }
      }

      if (engine.dragon.active) {
        mctx.fillStyle = '#5eead4';
        mctx.beginPath();
        mctx.arc(engine.dragon.x * sx, engine.dragon.y * sy, 2.5, 0, Math.PI * 2);
        mctx.fill();
      }
      if (engine.dragon2 && engine.dragon2.active) {
        mctx.fillStyle = '#fde68a';
        mctx.beginPath();
        mctx.arc(engine.dragon2.x * sx, engine.dragon2.y * sy, 2.5, 0, Math.PI * 2);
        mctx.fill();
      }

      mctx.fillStyle = '#fde047';
      mctx.beginPath();
      mctx.arc(engine.player.x * sx, engine.player.y * sy, 3.5, 0, Math.PI * 2);
      mctx.fill();
    }
  }

  global.GameRenderer = GameRenderer;
})(window);
