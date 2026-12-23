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
      if (typeof Image !== 'undefined') {
        const img = new Image();
        img.src = 'assets/carlotta_ult_cutin.jpg';
        this.cutinImages['assets/carlotta_ult_cutin.jpg'] = img;
      }
      this.resize();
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

      const sortedMobs = engine.mobs.slice().sort((a, b) => a.y - b.y);
      const markedId = p.secondaryResources && p.secondaryResources.markedTimer > 0 ? p.secondaryResources.markedMobId : null;
      for (const m of sortedMobs) {
        if (m.x + 120 < this.camX || m.x - 120 > this.camX + this.viewW ||
            m.y + 120 < this.camY || m.y - 120 > this.camY + this.viewH) continue;
        m._isClosingMarked = !!(markedId && m.id === markedId);
        this.drawMob(ctx, m, engine.time, m.id === p.targetId, p.lv);
      }

      if (engine.dragon.active) this.drawDragon(ctx, engine.dragon, engine.time, p.dragonBuffTimer > 0, false);
      if (engine.dragon2 && engine.dragon2.active) this.drawDragon(ctx, engine.dragon2, engine.time, p.dragonBuffTimer > 0, true);
      if (engine.prisms && engine.prisms.length > 0) this.drawPrisms(ctx, engine);

      this.drawHero(ctx, engine);
      this.drawProjectiles(ctx, engine);
      this.drawEffects(ctx, engine);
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

      ctx.fillStyle = th.accent;
      ctx.globalAlpha = 0.16;
      for (let x = startX; x <= endX; x += 192) {
        for (let y = startY; y <= endY; y += 192) {
          ctx.fillRect(x - 4, y - 0.5, 8, 1);
          ctx.fillRect(x - 0.5, y - 4, 1, 8);
        }
      }
      ctx.globalAlpha = 1;

      const cx = map.width * 0.5;
      const cy = map.safe ? map.height * 0.5 : map.height * 0.24;

      ctx.save();
      ctx.translate(cx, cy);
      const rot = t * (map.safe ? 0.18 : -0.25);
      ctx.strokeStyle = map.safe ? 'rgba(217, 184, 114, 0.26)' : th.accent;
      ctx.globalAlpha = map.safe ? 0.55 : 0.22;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, map.safe ? 170 : 120, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(rot);
      ctx.beginPath();
      const r = map.safe ? 135 : 92;
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.rotate(-rot * 2);
      ctx.strokeStyle = map.safe ? '#5eead4' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, 0, map.safe ? 72 : 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = '600 13px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = map.safe ? 'rgba(217, 184, 114, 0.45)' : 'rgba(244, 63, 94, 0.35)';
      ctx.fillText(map.safe ? '✦ 比奇圣城 · 声痕安全庇护区 ✦' : `⚠ 领主祭坛 · ${map.boss ? map.boss.name : ''}`, cx, cy + (map.safe ? 195 : 142));
      ctx.restore();

      ctx.strokeStyle = th.accent;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 3;
      ctx.strokeRect(18, 18, map.width - 36, map.height - 36);
      ctx.globalAlpha = 1;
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
          // 万刃剑阵：紫色星辉法阵 + 8把高速旋转光剑
          ctx.strokeStyle = '#c084fc';
          ctx.fillStyle = 'rgba(192, 132, 252, 0.12)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.rotate(t * 2.8);
          for (let i = 0; i < 8; i++) {
            const a = (Math.PI * 2 * i) / 8;
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = '#e9d5ff';
            ctx.fillRect(z.radius * 0.68, -2, 22, 4);
            ctx.restore();
          }
        } else if (z.kind === 'vortex') {
          // 声痕黑洞引力漩涡
          ctx.rotate(-t * 3.2);
          ctx.strokeStyle = '#4ade80';
          ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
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
        } else if (z.kind === 'mirror_theater') {
          // 珂莱塔【入冬叹调·镜箔剧场】：旋转菱形冰晶剧场 + 四角镜柱 + 碎钻漩涡
          ctx.fillStyle = 'rgba(56, 189, 248, 0.10)';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(0, -z.radius); ctx.lineTo(z.radius, 0); ctx.lineTo(0, z.radius); ctx.lineTo(-z.radius, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.rotate(t * 0.9);
          ctx.strokeStyle = '#a5f3fc';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([10, 7]);
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * 0.65, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          for (let i = 0; i < 4; i++) {
            const a = (Math.PI * 0.5) * i;
            const px = Math.cos(a) * z.radius * 0.78, py = Math.sin(a) * z.radius * 0.78;
            ctx.fillStyle = '#e8f4ff';
            ctx.beginPath();
            ctx.moveTo(px, py - 12); ctx.lineTo(px + 6, py); ctx.lineTo(px, py + 12); ctx.lineTo(px - 6, py);
            ctx.closePath();
            ctx.fill();
          }
        } else if (z.kind === 'dazzle_mines') {
          // 示我璀璨 B【滞空霜爆】冰晶雷区
          ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.strokeStyle = '#a5f3fc';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI * 2 * i) / 6 + t * 0.6;
            const r = z.radius * 0.55;
            ctx.fillStyle = i % 2 === 0 ? '#a5f3fc' : '#e11d48';
            ctx.beginPath();
            ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (z.kind === 'mirror_ring') {
          // 珂莱塔终极【美或死·万镜崩塌】：6 面巨型悬浮冰镜交错折射激光网！
          const pts = [];
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI * 2 * i) / 6 + t * 0.45;
            pts.push({ x: Math.cos(a) * z.radius * 0.88, y: Math.sin(a) * z.radius * 0.88 });
          }
          ctx.strokeStyle = 'rgba(165, 243, 252, 0.55)';
          ctx.lineWidth = 2.2;
          for (let i = 0; i < 6; i++) {
            const p1 = pts[i], p2 = pts[(i + 2) % 6];
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          }
          ctx.strokeStyle = '#e11d48';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * (0.2 + (1 - z.timer / 6.0) * 0.75), 0, Math.PI * 2);
          ctx.stroke();
          pts.forEach(pt => {
            ctx.fillStyle = '#e8f4ff';
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(pt.x, pt.y - 16); ctx.lineTo(pt.x + 10, pt.y); ctx.lineTo(pt.x, pt.y + 16); ctx.lineTo(pt.x - 10, pt.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          });
        } else {
          // 熔岩火海
          const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, z.radius);
          grad.addColorStop(0, 'rgba(254, 240, 138, 0.48)');
          grad.addColorStop(0.55, 'rgba(251, 146, 60, 0.36)');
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
        ctx.shadowColor = pr.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = pr.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(16, 0); ctx.lineTo(-10, -7); ctx.lineTo(-4, 0); ctx.lineTo(-10, 7);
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
        ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, c.radius * prog, 0, Math.PI * 2);
        ctx.fill();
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
          const bob = Math.sin(t * 5 + dr.x) * 2.5;
          ctx.fillStyle = '#facc15';
          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(0, bob, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        } else if (dr.type === 'ore') {
          const bob = Math.sin(t * 4.5 + dr.y) * 2.5;
          ctx.fillStyle = '#94a3b8';
          ctx.strokeStyle = '#5eead4';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, bob - 7); ctx.lineTo(6, bob); ctx.lineTo(0, bob + 7); ctx.lineTo(-6, bob);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (dr.type === 'item') {
          const item = dr.data.item;
          const rar = D.RARITIES[item.rarity] || D.RARITIES[0];
          const isUnique = item.rarity === 6;
          const bob = Math.sin(t * 4 + dr.x * 0.1) * 3;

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

            // 暗金专属双芯光柱 + 旋转星辉环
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

          ctx.fillStyle = rar.color;
          ctx.shadowColor = rar.color;
          ctx.shadowBlur = isUnique ? 20 : (item.rarity >= 4 ? 14 : 6);
          const sz = isUnique ? 11 : 8.5;
          ctx.beginPath();
          ctx.moveTo(0, bob - sz); ctx.lineTo(sz * 0.9, bob); ctx.lineTo(0, bob + sz); ctx.lineTo(-sz * 0.9, bob);
          ctx.closePath();
          ctx.fill();
          ctx.shadowBlur = 0;

          ctx.font = (isUnique ? 'bold 13px' : (item.rarity >= 4 ? 'bold 12px' : '11px')) + ' "Microsoft YaHei", sans-serif';
          const label = isUnique ? `♛ ${item.name}` : (item.setId ? `★${item.name}` : item.name);
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = isUnique ? 'rgba(26, 18, 8, 0.92)' : 'rgba(10, 14, 20, 0.78)';
          ctx.fillRect(-tw * 0.5 - 6, -30 + bob, tw + 12, 18);
          ctx.strokeStyle = isUnique ? '#e6b35a' : rar.color + '88';
          ctx.lineWidth = isUnique ? 1.6 : 1;
          ctx.strokeRect(-tw * 0.5 - 6, -30 + bob, tw + 12, 18);
          ctx.fillStyle = isUnique ? '#fde68a' : rar.color;
          ctx.textAlign = 'center';
          ctx.fillText(label, 0, -17 + bob);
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

    // 珂莱塔【冰晶棱镜】驻场/公转实体渲染
    drawPrisms(ctx, engine) {
      const t = engine.time;
      for (const pr of engine.prisms) {
        ctx.save();
        ctx.translate(pr.x, pr.y + Math.sin(t * 5 + pr.angle) * 3.5);
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.fillStyle = 'rgba(165, 243, 252, 0.78)';
        ctx.strokeStyle = '#e8f4ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -14); ctx.lineTo(8, 0); ctx.lineTo(0, 14); ctx.lineTo(-8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, 12, t * 2, t * 2 + Math.PI * 1.2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // ========================================================
    // 主角渲染分流：漂泊战神 vs 珂莱塔（Canvas 2D 精绘实战角色）
    // ========================================================
    drawHero(ctx, engine) {
      if (engine.player && engine.player.classId === 'carlotta') {
        this.drawCarlottaHero(ctx, engine);
        return;
      }
      const p = engine.player;
      const t = engine.time;
      const app = engine.getActiveAppearance();
      const glowColor = engine.getWeaponGlowColor();
      const minEnh = engine.stats ? engine.stats.minEnh : 0;
      const wEnh = engine.slotEnhance.weapon ? engine.slotEnhance.weapon.lv : 0;
      const moveBob = (Math.abs(p.vx) > 5 || Math.abs(p.vy) > 5) ? Math.sin(p.walkPhase) * 2.5 : Math.sin(t * 3) * 1.2;

      ctx.save();
      ctx.translate(p.x, p.y);

      // 脚底阴影
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(0, 17, 19, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 暗金装备周身共鸣星阵（穿戴任意暗金即显现，件数越多越华丽！）
      if (app.uniqueCount > 0) {
        ctx.save();
        ctx.translate(0, 12);
        ctx.rotate(t * 0.9);
        ctx.strokeStyle = '#e6b35a';
        ctx.shadowColor = '#e6b35a';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.ellipse(0, 0, 34, 16, 0, 0, Math.PI * 2);
        ctx.stroke();
        const nodes = Math.min(8, 2 + app.uniqueCount);
        for (let i = 0; i < nodes; i++) {
          const a = (Math.PI * 2 * i) / nodes + t * 1.8;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 34, Math.sin(a) * 16, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 强化共鸣 / 青龙狂暴 / 超频解放脚底星环
      if (minEnh >= 5 || p.dragonBuffTimer > 0 || p.overdriveTimer > 0) {
        ctx.save();
        ctx.strokeStyle = p.overdriveTimer > 0 ? '#fbbf24' : (p.dragonBuffTimer > 0 ? '#5eead4' : (minEnh >= 15 ? '#f43f5e' : (minEnh >= 10 ? '#fbbf24' : '#38bdf8')));
        ctx.lineWidth = (p.overdriveTimer > 0 || minEnh >= 10) ? 2.4 : 1.4;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.ellipse(0, 12, p.overdriveTimer > 0 ? 34 : 27, p.overdriveTimer > 0 ? 16 : 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 背后披风 / 战铠光翼（随战甲外观变化！）
      this.drawHeroWings(ctx, app.armor, t, moveBob);

      // 玄黑/战甲长风衣后摆
      const capeSway = Math.sin(t * 6 + p.walkPhase) * 4;
      ctx.fillStyle = app.armor.coat;
      ctx.strokeStyle = app.armor.trim;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-11, -4 + moveBob);
      ctx.lineTo(-18 + capeSway * 0.5, 16);
      ctx.lineTo(0 + capeSway * 0.4, 12);
      ctx.lineTo(18 + capeSway * 0.5, 16);
      ctx.lineTo(11, -4 + moveBob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 躯干战甲 + 鎏金/元素肩甲
      ctx.fillStyle = app.armor.coat;
      ctx.beginPath();
      ctx.roundRect(-10.5, -11 + moveBob, 21, 21, 5);
      ctx.fill();
      ctx.strokeStyle = app.armor.trim;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 肩甲高光（祖玛阶梯以上更明显）
      if (app.armor.tier >= 2) {
        ctx.fillStyle = app.armor.trim;
        ctx.beginPath();
        ctx.arc(-11, -7 + moveBob, 4.2, 0, Math.PI * 2);
        ctx.arc(11, -7 + moveBob, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 胸口声痕（Tacet Mark）
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5, -4 + moveBob); ctx.lineTo(0, -8 + moveBob); ctx.lineTo(5, -4 + moveBob); ctx.lineTo(0, 1 + moveBob);
      ctx.closePath();
      ctx.stroke();

      // 脑后悬浮神环（至尊鎏金神环头饰）
      const headY = -20 + moveBob;
      if (app.helmet.id === 'halo') {
        ctx.save();
        ctx.translate(0, headY - 3);
        ctx.rotate(t * 1.5);
        ctx.strokeStyle = '#fbbf24';
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = (Math.PI * 0.5) * i;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 16, Math.sin(a) * 16, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 头部 + 锐利黑发 + 璀璨金瞳
      ctx.fillStyle = '#f8e6d8';
      ctx.beginPath();
      ctx.arc(0, headY, 9.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0b0e14';
      ctx.beginPath();
      ctx.arc(0, headY - 2, 10.5, Math.PI * 0.92, Math.PI * 2.08);
      ctx.lineTo(11, headY + 2); ctx.lineTo(6, headY - 1); ctx.lineTo(2, headY + 2);
      ctx.lineTo(-3, headY - 2); ctx.lineTo(-8, headY + 3); ctx.lineTo(-11, headY);
      ctx.closePath();
      ctx.fill();

      const eyeOffsetX = Math.cos(p.facing) * 2.6;
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(eyeOffsetX - 3, headY + 1, 1.7, 0, Math.PI * 2);
      ctx.arc(eyeOffsetX + 3, headY + 1, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // 头冠/角冠饰品
      this.drawHeroHelmet(ctx, app.helmet, headY, t);

      // 7 大传奇神兵独立建模！
      ctx.save();
      const swingOffset = p.swingAnim > 0 ? Math.sin(p.swingAnim * Math.PI) * 1.7 : -0.35;
      ctx.rotate(p.facing + swingOffset);
      ctx.translate(14, 0);
      this.drawHeroWeapon(ctx, app.weapon, glowColor, wEnh, t);
      ctx.restore();

      // 鎏金圣盾可视护罩
      if (p.shield > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(230, 179, 90, 0.85)';
        ctx.fillStyle = 'rgba(230, 179, 90, 0.12)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -4, 30 + Math.sin(t * 6) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 超频解放金身电弧 / 冰冻与禁锢受控视觉
      if (p.overdriveTimer > 0 && Math.random() < 0.45) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        const a1 = Math.random() * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a1) * 14, Math.sin(a1) * 14);
        ctx.lineTo(Math.cos(a1 + 0.7) * 32, Math.sin(a1 + 0.7) * 28);
        ctx.stroke();
      }
      if (p.freezeTimer > 0) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -4, 25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.rootTimer > 0) {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, 12, 24, 11, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 头顶血条、护盾条、强固外框与胶囊名牌（抬高并加底衬防与怪物文字糊在一起）
      const hpPct = Math.max(0, p.hp / engine.stats.maxHp);
      const fortified = engine.isFortified && engine.isFortified();
      ctx.fillStyle = 'rgba(10, 14, 20, 0.85)';
      ctx.fillRect(-28, -46, 56, 6);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(-27, -45, 54 * hpPct, 4);
      if ((p.fortify || 0) > 0) {
        const ftPct = Math.min(1, p.fortify / engine.stats.maxHp);
        ctx.fillStyle = fortified ? 'rgba(244, 63, 94, 0.72)' : 'rgba(244, 63, 94, 0.42)';
        ctx.fillRect(-27, -43, 54 * ftPct, 2);
        if (fortified) {
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(-28.5, -46.5, 57, 7);
        }
      }
      if (p.shield > 0) {
        const shPct = Math.min(1, p.shield / engine.stats.maxHp);
        ctx.fillStyle = '#e6b35a';
        ctx.fillRect(-27, -45, 54 * shPct, 2);
      }

      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      const enhTag = wEnh > 0 ? ` +${wEnh}` : '';
      const heroLabel = `Lv.${p.lv} ${p.name}${enhTag}`;
      const hw = ctx.measureText(heroLabel).width;
      ctx.fillStyle = 'rgba(8, 12, 18, 0.78)';
      ctx.beginPath();
      ctx.roundRect(-hw * 0.5 - 6, -64, hw + 12, 16, 4);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = app.uniqueCount >= 3 ? '#fde68a' : '#f8fafc';
      ctx.fillText(heroLabel, 0, -52);

      ctx.restore();
    }

    // 珂莱塔实战精绘模型：银白飘逸长发 + 绯红黑底歌剧战斗洋装 + 双铳枪/晶化大狙 + 6 悬浮晶质 + 脚底灵萃环
    drawCarlottaHero(ctx, engine) {
      const p = engine.player;
      const sr = p.secondaryResources || {};
      const t = engine.time;
      const app = engine.getActiveAppearance();
      const moveBob = (Math.abs(p.vx) > 5 || Math.abs(p.vy) > 5) ? Math.sin(p.walkPhase) * 2.4 : Math.sin(t * 3.2) * 1.1;
      const airLift = (sr.airborneTimer || 0) > 0 ? -14 : 0;
      const inGunDance = (sr.gunDanceTimer || 0) > 0;
      const maxSub = engine.getSubstanceThreshold ? engine.getSubstanceThreshold() : 120;
      const subRatio = sr.finaleReady ? 1 : Math.min(1, (sr.substance || 0) / maxSub);

      ctx.save();
      ctx.translate(p.x, p.y);

      // 脚底阴影
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 17, airLift < 0 ? 13 : 18, airLift < 0 ? 6 : 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 脚底【灵萃 (0~120)】冰晶刻度弧（满 120 激活【终幕】亮绯红+钻白双流光！）
      ctx.save();
      ctx.translate(0, 12);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 31, 14.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (subRatio > 0.01) {
        ctx.strokeStyle = sr.finaleReady ? '#e11d48' : '#38bdf8';
        ctx.shadowColor = sr.finaleReady ? '#e11d48' : '#a5f3fc';
        ctx.shadowBlur = sr.finaleReady ? 14 : 7;
        ctx.lineWidth = sr.finaleReady ? 3.0 : 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 31, 14.5, 0, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * subRatio);
        ctx.stroke();
      }
      ctx.restore();

      // 暗金装备周身共鸣环
      if (app.uniqueCount > 0) {
        ctx.save();
        ctx.translate(0, 12);
        ctx.rotate(t * 0.9);
        ctx.strokeStyle = '#e6b35a';
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 36, 17, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.translate(0, airLift);

      // 背后 120° 弧形悬浮的【可塑晶质 (0~6 / 银匣护腕 0~8)】
      const crystals = sr.crystals || 0;
      const maxC = engine.getMaxCrystals ? engine.getMaxCrystals() : 6;
      for (let i = 0; i < maxC; i++) {
        const a = -Math.PI * 0.88 + (i / Math.max(1, maxC - 1)) * Math.PI * 0.76;
        const cx = Math.cos(a) * 28;
        const cy = -12 + Math.sin(a) * 18 + Math.sin(t * 4.5 + i) * 2;
        const lit = i < crystals;
        ctx.save();
        ctx.translate(cx, cy);
        if (lit) {
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#e8f4ff';
          ctx.shadowColor = '#a5f3fc';
          ctx.shadowBlur = 8;
        } else {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
        }
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -5.5); ctx.lineTo(3.6, 0); ctx.lineTo(0, 5.5); ctx.lineTo(-3.6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 绯红丝绒飘带后摆
      const sway = Math.sin(t * 6.5 + p.walkPhase) * 4.5;
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-6, -2 + moveBob);
      ctx.quadraticCurveTo(-18 + sway * 0.5, 8, -22 + sway, 16);
      ctx.moveTo(6, -2 + moveBob);
      ctx.quadraticCurveTo(18 + sway * 0.5, 8, 22 + sway, 16);
      ctx.stroke();

      // 黑丝绒与绯红歌剧战斗洋装裙摆 + 白银蕾丝滚边
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = '#e8f4ff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-9, -4 + moveBob);
      ctx.lineTo(-17 + sway * 0.35, 14);
      ctx.lineTo(0, 11);
      ctx.lineTo(17 + sway * 0.35, 14);
      ctx.lineTo(9, -4 + moveBob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 绯红收腰礼服上身 + 冰蓝胸晶
      ctx.fillStyle = '#9f1239';
      ctx.beginPath();
      ctx.roundRect(-9.5, -11 + moveBob, 19, 17, 4);
      ctx.fill();
      ctx.strokeStyle = '#d9b872';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#a5f3fc';
      ctx.beginPath();
      ctx.moveTo(0, -9 + moveBob); ctx.lineTo(3.5, -5 + moveBob); ctx.lineTo(0, -1 + moveBob); ctx.lineTo(-3.5, -5 + moveBob);
      ctx.closePath();
      ctx.fill();

      // 银白飘逸双侧长发后层
      const headY = -20 + moveBob;
      ctx.fillStyle = '#dbeafe';
      ctx.beginPath();
      ctx.moveTo(-10, headY - 1);
      ctx.quadraticCurveTo(-17 + sway * 0.4, headY + 12, -13 + sway * 0.5, headY + 21);
      ctx.lineTo(-6, headY + 11);
      ctx.moveTo(10, headY - 1);
      ctx.quadraticCurveTo(17 + sway * 0.4, headY + 12, 13 + sway * 0.5, headY + 21);
      ctx.lineTo(6, headY + 11);
      ctx.fill();

      // 面庞 + 铂金银发刘海 + 冷冽冰蓝眼瞳 + 暗金蓝晶发饰
      ctx.fillStyle = '#fff1f2';
      ctx.beginPath();
      ctx.arc(0, headY, 9.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e8f4ff';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(0, headY - 2, 10.2, Math.PI * 0.9, Math.PI * 2.1);
      ctx.lineTo(10, headY + 2); ctx.lineTo(5, headY - 1); ctx.lineTo(1, headY + 2);
      ctx.lineTo(-4, headY - 1); ctx.lineTo(-9, headY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 暗金蓝晶发饰
      ctx.fillStyle = '#d9b872';
      ctx.beginPath();
      ctx.arc(-8.5, headY - 5, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-8.5, headY - 5, 1.4, 0, Math.PI * 2);
      ctx.fill();

      const eyeX = Math.cos(p.facing) * 2.4;
      ctx.fillStyle = '#38bdf8';
      ctx.shadowColor = '#a5f3fc';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(eyeX - 3, headY + 1, 1.7, 0, Math.PI * 2);
      ctx.arc(eyeX + 3, headY + 1, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // 武装：常态银蓝双铳枪 / 【枪花轮舞】展开修长晶化大狙！
      ctx.save();
      ctx.rotate(p.facing);
      if (inGunDance) {
        ctx.shadowColor = '#e11d48';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#e8f4ff';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.fillRect(8, -3, 38, 6);
        ctx.strokeRect(8, -3, 38, 6);
        ctx.fillStyle = '#e11d48';
        ctx.fillRect(14, -1.5, 12, 3);
        ctx.fillStyle = '#a5f3fc';
        ctx.beginPath();
        ctx.arc(46, 0, 3.6 + Math.sin(t * 16) * 1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const recoil = p.swingAnim > 0 ? -p.swingAnim * 4.5 : 0;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#e8f4ff';
        ctx.fillRect(11 + recoil, -8, 16, 3.4);
        ctx.fillRect(11 - recoil * 0.5, 4.6, 16, 3.4);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(14 + recoil, -7.2, 6, 1.8);
        ctx.fillRect(14 - recoil * 0.5, 5.4, 6, 1.8);
      }
      ctx.restore();

      // 【枪花轮舞】头顶 4 枚猩红菱形【镜向箔】余弹指示！
      if (inGunDance && (sr.gunDanceShots || 0) > 0) {
        const total = (sr.gunDanceMax || 4) + 1;
        const left = sr.gunDanceShots;
        for (let i = 0; i < total; i++) {
          const px = (i - (total - 1) * 0.5) * 11;
          const py = headY - 22;
          const isFinal = i === total - 1;
          const active = i >= (total - left);
          ctx.fillStyle = active ? (isFinal ? '#fbbf24' : '#e11d48') : 'rgba(148,163,184,0.35)';
          ctx.beginPath();
          ctx.moveTo(px, py - 5); ctx.lineTo(px + 3.5, py); ctx.lineTo(px, py + 5); ctx.lineTo(px - 3.5, py);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 晶化屏障护罩
      if (p.shield > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(165, 243, 252, 0.85)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -4, 30 + Math.sin(t * 6) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (p.freezeTimer > 0) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -6, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.rootTimer > 0) {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 6, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 头顶简明血条 + 强固层 + 莫塔里名牌胶囊
      const hpPct = engine.stats ? Math.max(0, p.hp / engine.stats.maxHp) : 1;
      ctx.fillStyle = 'rgba(10,14,22,0.82)';
      ctx.fillRect(-24, -42, 48, 5);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(-23, -41, 46 * hpPct, 3);
      if (p.fortify > 0 && engine.stats) {
        const fPct = Math.min(1, p.fortify / engine.stats.maxHp);
        ctx.fillStyle = engine.isFortified() ? '#fb7185' : 'rgba(251, 113, 133, 0.55)';
        ctx.fillRect(-23, -38, 46 * fPct, 2);
      }

      const nameTag = `${p.name} Lv.${p.lv}`;
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      const nw = ctx.measureText(nameTag).width;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.roundRect(-nw * 0.5 - 6, -59, nw + 12, 15, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e8f4ff';
      ctx.fillText(nameTag, 0, -48);

      ctx.restore();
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
      const c1 = isTwin ? 'rgba(251, 191, 36, 0.80)' : 'rgba(45, 212, 191, 0.78)';
      const c2 = isTwin ? 'rgba(245, 158, 11, 0.72)' : 'rgba(56, 189, 248, 0.72)';
      const headCol = isTwin ? '#fde68a' : '#5eead4';

      for (let i = dr.trail.length - 1; i >= 1; i--) {
        const pt = dr.trail[i];
        const ratio = 1 - i / dr.trail.length;
        const r = 3.5 + ratio * (buffed ? 9.5 : 7.5);
        ctx.fillStyle = i % 2 === 0 ? c1 : c2;
        ctx.shadowColor = headCol;
        ctx.shadowBlur = buffed ? 14 : 8;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y + Math.sin(t * 7 + i * 0.7) * 3, r, 0, Math.PI * 2);
        ctx.fill();
        if (i % 3 === 0) {
          ctx.fillStyle = isTwin ? '#5eead4' : '#fde68a';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - r * 0.45, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.translate(dr.x, dr.y);
      ctx.rotate(dr.angle);
      ctx.shadowColor = headCol;
      ctx.shadowBlur = buffed ? 20 : 12;
      ctx.fillStyle = headCol;
      ctx.beginPath();
      ctx.moveTo(14, 0); ctx.lineTo(2, -9); ctx.lineTo(-10, -5); ctx.lineTo(-10, 5); ctx.lineTo(2, 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isTwin ? '#5eead4' : '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -6); ctx.lineTo(-14, -14);
      ctx.moveTo(-2, 6);  ctx.lineTo(-14, 14);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4, -3, 2, 0, Math.PI * 2);
      ctx.arc(4, 3, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    drawMob(ctx, m, t, isTarget, playerLv = 1) {
      ctx.save();
      ctx.translate(m.x, m.y);
      const pulse = Math.sin(t * 4 + m.x) * 1.4;

      ctx.fillStyle = 'rgba(0,0,0,0.40)';
      ctx.beginPath();
      ctx.ellipse(0, m.radius * 0.75, m.radius * 0.85, m.radius * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      if (isTarget) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(0, m.radius * 0.55, m.radius + 8, (m.radius + 8) * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (m.isBoss) {
        ctx.save();
        ctx.rotate(-t * 0.9);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius + 14, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6;
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * (m.radius + 14), Math.sin(a) * (m.radius + 14), 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (m.isElite) {
        // 暗黑4词缀精英专属旋转双环
        ctx.save();
        ctx.rotate(t * 1.3);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, m.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const fillCol = m.hitFlash > 0 ? '#ffffff' : (m.freezeTimer > 0 ? '#7dd3fc' : m.color);
      ctx.fillStyle = '#141924';
      ctx.strokeStyle = fillCol;
      ctx.lineWidth = m.isBoss ? 3 : (m.isElite ? 2.4 : 1.6);
      ctx.shadowColor = fillCol;
      ctx.shadowBlur = m.isBoss ? 18 : (m.isElite ? 12 : 3);

      ctx.beginPath();
      if (m.isBoss) {
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8 + Math.PI / 8;
          const r = m.radius * (i % 2 === 0 ? 1.06 : 0.88) + pulse;
          const px = Math.cos(a) * r, py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else if (m.shape === 'bug') {
        ctx.ellipse(0, pulse, m.radius * 1.1, m.radius * 0.78, 0, 0, Math.PI * 2);
      } else if (m.shape === 'skeleton' || m.shape === 'mage') {
        ctx.moveTo(0, -m.radius + pulse); ctx.lineTo(m.radius * 0.85, 0);
        ctx.lineTo(m.radius * 0.55, m.radius * 0.9); ctx.lineTo(-m.radius * 0.55, m.radius * 0.9);
        ctx.lineTo(-m.radius * 0.85, 0); ctx.closePath();
      } else {
        ctx.arc(0, pulse, m.radius, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 精英能量护盾可视球
      if (m.shield > 0) {
        ctx.strokeStyle = '#5eead4';
        ctx.fillStyle = 'rgba(94, 234, 212, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 精英与 Boss 威严角饰轮廓
      if (m.isElite || m.isBoss) {
        ctx.strokeStyle = m.isBoss ? '#fbbf24' : '#f59e0b';
        ctx.lineWidth = m.isBoss ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(-m.radius * 0.55, -m.radius * 0.65);
        ctx.lineTo(-m.radius * 0.95, -m.radius * 1.15);
        ctx.moveTo(m.radius * 0.55, -m.radius * 0.65);
        ctx.lineTo(m.radius * 0.95, -m.radius * 1.15);
        ctx.stroke();
      }

      ctx.fillStyle = m.isBoss ? '#fef08a' : (m.hitFlash > 0 ? '#f43f5e' : fillCol);
      const eyeR = m.isBoss ? 4.2 : (m.isElite ? 3 : 2);
      ctx.beginPath();
      ctx.arc(-m.radius * 0.28, -m.radius * 0.12 + pulse, eyeR, 0, Math.PI * 2);
      ctx.arc(m.radius * 0.28, -m.radius * 0.12 + pulse, eyeR, 0, Math.PI * 2);
      ctx.fill();

      // 血条 + 护盾条 + Boss 共振失谐（踉跄条）
      const showBar = m.isBoss || m.isElite || m.hp < m.maxHp;
      if (showBar) {
        const barW = m.isBoss ? 96 : (m.isElite ? 66 : 34);
        const hpPct = Math.max(0, m.hp / m.maxHp);
        ctx.fillStyle = 'rgba(10, 14, 20, 0.86)';
        ctx.fillRect(-barW * 0.5, -m.radius - 15, barW, m.isBoss ? 7 : (m.isElite ? 6 : 4));
        ctx.fillStyle = m.isBoss ? '#f43f5e' : (m.isElite ? '#f59e0b' : '#ef4444');
        ctx.fillRect(-barW * 0.5 + 1, -m.radius - 14, (barW - 2) * hpPct, m.isBoss ? 5 : (m.isElite ? 4 : 2));
        if (m.shield > 0 && m.maxShield > 0) {
          const shPct = Math.min(1, m.shield / m.maxShield);
          ctx.fillStyle = '#5eead4';
          ctx.fillRect(-barW * 0.5 + 1, -m.radius - 14, (barW - 2) * shPct, 2);
        }
        // 红名 Boss 专属黄色共振失谐条（满条 5s 紫金破防倒地！）
        if (m.isBoss) {
          const broken = (m.staggerBrokenTimer || 0) > 0;
          const stPct = broken ? Math.min(1, m.staggerBrokenTimer / 5.0) : Math.min(1, (m.stagger || 0) / (m.maxStagger || 100));
          ctx.fillStyle = 'rgba(10, 14, 20, 0.88)';
          ctx.fillRect(-barW * 0.5, -m.radius - 7, barW, 4);
          ctx.fillStyle = broken ? '#c084fc' : '#facc15';
          ctx.fillRect(-barW * 0.5 + 1, -m.radius - 6, (barW - 2) * stPct, 2);
        }
      }

      // 状态图标
      let statusStr = '';
      if ((m.staggerBrokenTimer || 0) > 0) statusStr += '💥失谐';
      if (m.dissolutionTimer > 0) statusStr += '◈';
      if ((m.chafeStacks || 0) > 0) statusStr += `❄${m.chafeStacks}`;
      if (m.vulnTimer > 0) statusStr += '✦';
      if (m.bleedTimer > 0) statusStr += '🩸';
      if (m.shockTimer > 0) statusStr += '⚡';
      if (m.freezeTimer > 0) statusStr += '❄';

      // 珂莱塔【致辞·霜晶狙镜】旋转菱形准星
      if (m._isClosingMarked) {
        ctx.save();
        ctx.rotate(t * 2.2);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2;
        const r = m.radius + 14;
        ctx.beginPath();
        ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      // 变彩多面体冰晶封冻滤镜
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
        ctx.fillStyle = 'rgba(10, 14, 22, 0.78)';
        ctx.beginPath();
        ctx.roundRect(-lw * 0.5 - 5, -m.radius - 33, lw + 10, 16, 4);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = overLv ? '#f87171' : (m.isBoss ? '#fda4af' : '#fcd34d');
        ctx.fillText(label, 0, -m.radius - 21);

        if (m.isElite && m.affixes && m.affixes.length > 0) {
          const afNames = m.affixes.map(k => (D.ELITE_AFFIXES[k] ? D.ELITE_AFFIXES[k].name : k)).join(' · ');
          const afLbl = `[${afNames}]`;
          ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
          const aw = ctx.measureText(afLbl).width;
          ctx.fillStyle = 'rgba(88, 28, 135, 0.78)';
          ctx.beginPath();
          ctx.roundRect(-aw * 0.5 - 5, -m.radius - 49, aw + 10, 14, 3);
          ctx.fill();
          ctx.fillStyle = '#f3e8ff';
          ctx.fillText(afLbl, 0, -m.radius - 39);
        }
      } else if (statusStr) {
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(statusStr, 0, -m.radius - 19);
      }

      ctx.restore();
    }

    drawEffects(ctx, engine) {
      for (const ef of engine.effects) {
        const p = Math.min(1, ef.age / ef.duration);
        const alpha = 1 - p;
        ctx.save();

        if (ef.type === 'slash_arc') {
          ctx.translate(ef.x, ef.y);
          ctx.rotate(ef.angle);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ef.color;
          ctx.shadowColor = ef.color;
          ctx.shadowBlur = 14;
          ctx.lineWidth = 8 * (1 - p * 0.5);
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.85 + p * 0.25), -1.1, 1.1);
          ctx.stroke();
        } else if (ef.type === 'halfmoon') {
          ctx.translate(ef.x, ef.y);
          ctx.rotate(ef.angle);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#5eead4';
          ctx.shadowColor = '#5eead4';
          ctx.shadowBlur = 20;
          ctx.lineWidth = 18 * (1 - p * 0.65);
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.7 + p * 0.35), -1.85, 1.85);
          ctx.stroke();
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 5 * (1 - p * 0.5);
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.78 + p * 0.32), -1.65, 1.65);
          ctx.stroke();
        } else if (ef.type === 'cyclone_360') {
          // 暗金威能形变：360° 苍青双层星璇剑阵！
          ctx.translate(ef.x, ef.y);
          ctx.rotate(p * Math.PI * 2.5);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#38bdf8';
          ctx.shadowColor = '#5eead4';
          ctx.shadowBlur = 22;
          ctx.lineWidth = 14 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.55 + p * 0.45), 0, Math.PI * 1.75);
          ctx.stroke();
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 6 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * (0.4 + p * 0.5), Math.PI, Math.PI * 2.8);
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
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ef.color || '#38bdf8';
          ctx.shadowColor = ef.color || '#a5f3fc';
          ctx.shadowBlur = 14;
          ctx.lineWidth = (ef.width || 4.5) * alpha;
          ctx.beginPath();
          ctx.moveTo(ef.x, ef.y); ctx.lineTo(ef.tx, ef.ty);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1.5, (ef.width || 4.5) * 0.35 * alpha);
          ctx.stroke();
        } else if (ef.type === 'cryo_shatter' || ef.type === 'dazzle_rain' || ef.type === 'mirror_collapse') {
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          const r = ef.radius * (0.28 + p * 0.82);
          const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.45, (ef.color || '#38bdf8') + 'aa');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          const shards = ef.type === 'mirror_collapse' ? 12 : 8;
          ctx.strokeStyle = ef.type === 'dazzle_rain' ? '#e11d48' : '#e8f4ff';
          ctx.lineWidth = ef.type === 'mirror_collapse' ? 3 : 2;
          for (let i = 0; i < shards; i++) {
            const a = (Math.PI * 2 * i) / shards + p * 0.6;
            const sx = Math.cos(a) * r * 0.55, sy = Math.sin(a) * r * 0.55;
            const ex = Math.cos(a) * r * 1.05, ey = Math.sin(a) * r * 1.05;
            ctx.beginPath();
            ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
            ctx.stroke();
          }
        } else if (ef.type === 'sniper_beam' || ef.type === 'fatal_beam') {
          ctx.translate(ef.x, ef.y);
          ctx.rotate(ef.angle);
          ctx.globalAlpha = alpha;
          const len = ef.length * Math.min(1, p * 3.4);
          const w = ef.width * (1 - p * 0.45);
          const isFatal = ef.type === 'fatal_beam';
          const grad = ctx.createLinearGradient(0, -w * 0.5, 0, w * 0.5);
          grad.addColorStop(0, 'rgba(225, 29, 72, 0)');
          grad.addColorStop(0.22, isFatal ? 'rgba(225, 29, 72, 0.92)' : 'rgba(56, 189, 248, 0.85)');
          grad.addColorStop(0.5, '#ffffff');
          grad.addColorStop(0.78, 'rgba(165, 243, 252, 0.90)');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.shadowColor = isFatal ? '#e11d48' : '#38bdf8';
          ctx.shadowBlur = isFatal ? 28 : 18;
          ctx.fillRect(0, -w * 0.44, len, w * 0.88);
          ctx.strokeStyle = isFatal ? '#fde047' : '#e8f4ff';
          ctx.lineWidth = isFatal ? 3 : 2;
          for (let k = 1; k <= (isFatal ? 3 : 2); k++) {
            const rx = len * (k / (isFatal ? 3.6 : 2.6));
            ctx.beginPath();
            ctx.ellipse(rx, 0, 8, w * 0.55, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (ef.type === 'mob_death') {
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ef.color;
          ctx.lineWidth = 2;
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI * 2 * i) / 6 + p * 0.8;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * ef.radius * p * 0.4, Math.sin(a) * ef.radius * p * 0.4);
            ctx.lineTo(Math.cos(a) * ef.radius * (0.4 + p * 0.9), Math.sin(a) * ef.radius * (0.4 + p * 0.9));
            ctx.stroke();
          }
        }

        ctx.restore();
      }
    }

    drawAmbientParticles(ctx, engine, map) {
      ctx.save();
      for (const pt of engine.ambientParticles) {
        if (pt.x < this.camX - 10 || pt.x > this.camX + this.viewW + 10 ||
            pt.y < this.camY - 10 || pt.y > this.camY + this.viewH + 10) continue;
        ctx.globalAlpha = pt.alpha * (0.6 + Math.sin(engine.time * 2 + pt.phase) * 0.4);
        ctx.fillStyle = map.theme.accent;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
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
      const x = this.viewW - 24;
      const y = this.viewH * 0.44;
      ctx.textAlign = 'right';
      ctx.font = 'italic 900 32px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(`${engine.comboCount} 连杀`, x + 2, y + 2);
      ctx.fillStyle = engine.comboCount >= 30 ? '#fbbf24' : (engine.comboCount >= 15 ? '#5eead4' : '#e2e8f0');
      ctx.fillText(`${engine.comboCount} 连杀`, x, y);
      ctx.font = '700 12px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#d9b872';
      const title = engine.comboCount >= 50 ? '✦ 割草战神 · 势不可挡 ✦' : (engine.comboCount >= 20 ? '✦ 清屏风暴 ✦' : '✦ 声痕连斩 ✦');
      ctx.fillText(title, x, y + 18);
      ctx.restore();
    }

    drawAnnouncements(ctx, engine) {
      if (engine.announcements.length === 0) return;
      const a = engine.announcements[engine.announcements.length - 1];
      const fade = a.age < 0.35 ? a.age / 0.35 : (a.age > 3.1 ? (3.8 - a.age) / 0.7 : 1);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));

      const cx = this.viewW * 0.5;
      const cy = 92;
      const grad = ctx.createLinearGradient(cx - 240, cy, cx + 240, cy);
      grad.addColorStop(0, 'rgba(10,14,22,0)');
      grad.addColorStop(0.2, 'rgba(10,14,22,0.88)');
      grad.addColorStop(0.8, 'rgba(10,14,22,0.88)');
      grad.addColorStop(1, 'rgba(10,14,22,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 240, cy - 30, 480, 60);

      ctx.strokeStyle = a.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 185, cy - 30); ctx.lineTo(cx + 185, cy - 30);
      ctx.moveTo(cx - 185, cy + 30); ctx.lineTo(cx + 185, cy + 30);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '700 18px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = a.color;
      ctx.fillText(a.title, cx, cy - 2);
      ctx.font = '12px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(a.sub, cx, cy + 18);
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
