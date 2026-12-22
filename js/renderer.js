// ============================================================
// 鸣潮·传奇：苍雷霸业 — 鸣潮美学 Canvas 2D 渲染器 + 战术雷达小地图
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
      return {
        x: sx + this.camX,
        y: sy + this.camY,
      };
    }

    render(engine) {
      const ctx = this.ctx;
      const p = engine.player;
      const map = D.MAP_BY_ID[engine.currentMapId];
      if (!map) return;

      // 平滑相机跟踪 + 震屏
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

      // 1. 地面与鸣潮轻科幻古韵地貌
      this.drawGround(ctx, map, engine.time);

      // 2. Boss 预警红圈（绘制在角色下方）
      this.drawBossTelegraphs(ctx, engine);

      // 3. 掉落物光柱与物品标签
      this.drawDrops(ctx, engine);

      // 4. 残影
      this.drawAfterimages(ctx, engine);

      // 5. 怪物（按 Y 排序）
      const sortedMobs = engine.mobs.slice().sort((a, b) => a.y - b.y);
      for (const m of sortedMobs) {
        if (m.x + 120 < this.camX || m.x - 120 > this.camX + this.viewW ||
            m.y + 120 < this.camY || m.y - 120 > this.camY + this.viewH) continue;
        this.drawMob(ctx, m, engine.time, m.id === p.targetId);
      }

      // 6. 苍雷青龙灵兽
      if (engine.dragon.active) {
        this.drawDragon(ctx, engine.dragon, engine.time, p.dragonBuffTimer > 0);
      }

      // 7. 黑发金瞳男漂泊者主角
      this.drawHero(ctx, engine);

      // 8. 技能与打击 VFX
      this.drawEffects(ctx, engine);

      // 9. 环境声痕漂浮光尘
      this.drawAmbientParticles(ctx, engine, map);

      // 10. 伤害/暴击/切割飘字
      this.drawFloatTexts(ctx, engine);

      ctx.restore();

      // 11. 屏幕边缘暗角与鸣潮光晕氛围
      this.drawVignette(ctx, map, p.dragonBuffTimer > 0);

      // 12. 顶部大字系统公告（解锁地图 / Boss降临）
      this.drawAnnouncements(ctx, engine);

      // 13. 更新战术小地图
      if (this.mctx) this.drawMinimap(engine, map);
    }

    drawGround(ctx, map, t) {
      const th = map.theme;
      const startX = Math.floor(this.camX / 96) * 96;
      const endX = Math.min(map.width, this.camX + this.viewW + 96);
      const startY = Math.floor(this.camY / 96) * 96;
      const endY = Math.min(map.height, this.camY + this.viewH + 96);

      // 细锐菱格与石板纹理
      ctx.strokeStyle = th.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = startX; x <= endX; x += 96) {
        ctx.moveTo(x, startY);
        ctx.lineTo(x, endY);
      }
      for (let y = startY; y <= endY; y += 96) {
        ctx.moveTo(startX, y);
        ctx.lineTo(endX, y);
      }
      ctx.stroke();

      // 鸣潮风格微光坐标交叉十字
      ctx.fillStyle = th.accent;
      ctx.globalAlpha = 0.16;
      for (let x = startX; x <= endX; x += 192) {
        for (let y = startY; y <= endY; y += 192) {
          ctx.fillRect(x - 4, y - 0.5, 8, 1);
          ctx.fillRect(x - 0.5, y - 4, 1, 8);
        }
      }
      ctx.globalAlpha = 1;

      // 地图中心特色阵纹
      const cx = map.width * 0.5;
      const cy = map.safe ? map.height * 0.5 : map.height * 0.24;

      ctx.save();
      ctx.translate(cx, cy);
      const rot = t * (map.safe ? 0.18 : -0.25);
      ctx.strokeStyle = map.safe ? 'rgba(217, 184, 114, 0.26)' : th.accent;
      ctx.globalAlpha = map.safe ? 0.55 : 0.22;
      ctx.lineWidth = 1.6;

      // 外共鸣星环
      ctx.beginPath();
      ctx.arc(0, 0, map.safe ? 170 : 120, 0, Math.PI * 2);
      ctx.stroke();

      // 旋转声痕六芒星切角阵
      ctx.rotate(rot);
      ctx.beginPath();
      const r = map.safe ? 135 : 92;
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      // 内环波形
      ctx.rotate(-rot * 2);
      ctx.strokeStyle = map.safe ? '#5eead4' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, 0, map.safe ? 72 : 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 地图地标文字
      ctx.save();
      ctx.font = '600 13px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = map.safe ? 'rgba(217, 184, 114, 0.45)' : 'rgba(244, 63, 94, 0.35)';
      ctx.fillText(map.safe ? '✦ 比奇圣城 · 声痕安全庇护区 ✦' : `⚠ 领主祭坛 · ${map.boss ? map.boss.name : ''}`, cx, cy + (map.safe ? 195 : 142));
      ctx.restore();

      // 地图边界光墙
      ctx.strokeStyle = th.accent;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 3;
      ctx.strokeRect(18, 18, map.width - 36, map.height - 36);
      ctx.globalAlpha = 1;
    }

    drawBossTelegraphs(ctx, engine) {
      for (const m of engine.mobs) {
        if (!m.isBoss || !m.casting) continue;
        const c = m.casting;
        const prog = 1 - Math.max(0, c.timer / c.duration);
        ctx.save();
        ctx.translate(c.x, c.y);

        // 外警示圈
        ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 扩散蓄力内圈
        ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, c.radius * prog, 0, Math.PI * 2);
        ctx.fill();

        // 技能预警文字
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
            dr.y + 180 < this.camY || dr.y - 80 > this.camY + this.viewH) continue;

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
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(-1.5, bob - 1.5, 3, 3);
        } else if (dr.type === 'ore') {
          const bob = Math.sin(t * 4.5 + dr.y) * 2.5;
          ctx.fillStyle = '#94a3b8';
          ctx.strokeStyle = '#5eead4';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, bob - 7);
          ctx.lineTo(6, bob);
          ctx.lineTo(0, bob + 7);
          ctx.lineTo(-6, bob);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (dr.type === 'item') {
          const item = dr.data.item;
          const rar = D.RARITIES[item.rarity];
          const bob = Math.sin(t * 4 + dr.x * 0.1) * 3;

          // 冲天声痕光柱（蓝/紫/橙/红）
          if (rar.beam) {
            const beamH = item.rarity >= 5 ? 210 : (item.rarity === 4 ? 165 : (item.rarity === 3 ? 115 : 75));
            const beamW = item.rarity >= 5 ? 28 : (item.rarity === 4 ? 22 : (item.rarity === 3 ? 15 : 10));
            const grad = ctx.createLinearGradient(0, 0, 0, -beamH);
            grad.addColorStop(0, rar.color);
            grad.addColorStop(0.55, rar.color + '55');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad;
            ctx.globalAlpha = 0.65 + Math.sin(t * 7 + dr.x) * 0.15;
            ctx.fillRect(-beamW * 0.5, -beamH, beamW, beamH);

            // 细亮芯光柱
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = item.rarity >= 4 ? 0.65 : 0.35;
            ctx.fillRect(-1.5, -beamH * 0.85, 3, beamH * 0.85);
            ctx.globalAlpha = 1;

            // 地面光环
            ctx.strokeStyle = rar.color;
            ctx.lineWidth = item.rarity >= 4 ? 2 : 1.2;
            ctx.beginPath();
            ctx.ellipse(0, 4, 15 + Math.sin(t * 5) * 2.5, 7, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          // 装备结晶菱形体
          ctx.fillStyle = rar.color;
          ctx.shadowColor = rar.color;
          ctx.shadowBlur = item.rarity >= 4 ? 14 : 6;
          ctx.beginPath();
          ctx.moveTo(0, bob - 9);
          ctx.lineTo(8, bob);
          ctx.lineTo(0, bob + 9);
          ctx.lineTo(-8, bob);
          ctx.closePath();
          ctx.fill();
          ctx.shadowBlur = 0;

          // 装备名牌（传奇爆装经典）
          ctx.font = (item.rarity >= 4 ? 'bold 12px' : '11px') + ' "Microsoft YaHei", sans-serif';
          const label = item.setId ? `★${item.name}` : item.name;
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(10, 14, 20, 0.78)';
          ctx.fillRect(-tw * 0.5 - 5, -28 + bob, tw + 10, 16);
          ctx.strokeStyle = rar.color + '88';
          ctx.lineWidth = 1;
          ctx.strokeRect(-tw * 0.5 - 5, -28 + bob, tw + 10, 16);
          ctx.fillStyle = rar.color;
          ctx.textAlign = 'center';
          ctx.fillText(label, 0, -16 + bob);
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

    // 鸣潮风：黑发金瞳酷帅男漂泊者 + 玄黑鎏金风衣 + 传奇发光神兵 + 强化星环
    drawHero(ctx, engine) {
      const p = engine.player;
      const t = engine.time;
      const glowColor = engine.getWeaponGlowColor();
      const minEnh = engine.stats ? engine.stats.minEnh : 0;
      const wEnh = engine.slotEnhance.weapon ? engine.slotEnhance.weapon.lv : 0;
      const moveBob = (Math.abs(p.vx) > 5 || Math.abs(p.vy) > 5) ? Math.sin(p.walkPhase) * 2.5 : Math.sin(t * 3) * 1.2;

      ctx.save();
      ctx.translate(p.x, p.y);

      // 脚底阴影
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 17, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 强化共鸣 / 青龙狂暴星环
      if (minEnh >= 5 || p.dragonBuffTimer > 0) {
        ctx.save();
        ctx.rotate(t * 1.2);
        ctx.strokeStyle = p.dragonBuffTimer > 0 ? '#5eead4' : (minEnh >= 15 ? '#f43f5e' : (minEnh >= 10 ? '#fbbf24' : '#38bdf8'));
        ctx.lineWidth = minEnh >= 10 ? 2 : 1.3;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.ellipse(0, 12, 28, 13, 0, 0, Math.PI * 2);
        ctx.stroke();

        // 旋转声痕星点
        for (let i = 0; i < 4; i++) {
          const a = (Math.PI * 0.5) * i + t * 2.2;
          ctx.fillStyle = ctx.strokeStyle;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 28, 12 + Math.sin(a) * 13, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 玄黑鎏金飘逸长风衣（后摆）
      const capeSway = Math.sin(t * 6 + p.walkPhase) * 4;
      ctx.fillStyle = '#0f141d';
      ctx.strokeStyle = '#d9b872';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-11, -4 + moveBob);
      ctx.lineTo(-17 + capeSway * 0.5, 16);
      ctx.lineTo(0 + capeSway * 0.4, 12);
      ctx.lineTo(17 + capeSway * 0.5, 16);
      ctx.lineTo(11, -4 + moveBob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 躯干玄衣 + 鎏金胸纹 + 苍青声痕流光
      ctx.fillStyle = '#18202c';
      ctx.beginPath();
      ctx.roundRect(-10, -11 + moveBob, 20, 21, 5);
      ctx.fill();
      ctx.strokeStyle = '#d9b872';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // 胸口苍青声痕（Tacet Mark）微光
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5, -4 + moveBob);
      ctx.lineTo(0, -8 + moveBob);
      ctx.lineTo(5, -4 + moveBob);
      ctx.lineTo(0, 1 + moveBob);
      ctx.closePath();
      ctx.stroke();

      // 头部 + 锐利黑发 + 金色星瞳
      const headY = -20 + moveBob;
      ctx.fillStyle = '#f8e6d8';
      ctx.beginPath();
      ctx.arc(0, headY, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // 鸣潮风锐利黑发轮廓
      ctx.fillStyle = '#0b0e14';
      ctx.beginPath();
      ctx.arc(0, headY - 2, 10.5, Math.PI * 0.92, Math.PI * 2.08);
      ctx.lineTo(11, headY + 2);
      ctx.lineTo(6, headY - 1);
      ctx.lineTo(2, headY + 2);
      ctx.lineTo(-3, headY - 2);
      ctx.lineTo(-8, headY + 3);
      ctx.lineTo(-11, headY);
      ctx.closePath();
      ctx.fill();

      // 璀璨金瞳（随朝向微偏）
      const eyeOffsetX = Math.cos(p.facing) * 2.6;
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(eyeOffsetX - 3, headY + 1, 1.7, 0, Math.PI * 2);
      ctx.arc(eyeOffsetX + 3, headY + 1, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // 传奇发光神兵（屠龙刀 / 裁决 / 开天等造型随武器阶梯与强化光效演化）
      ctx.save();
      const swingOffset = p.swingAnim > 0 ? Math.sin(p.swingAnim * Math.PI) * 1.65 : -0.35;
      ctx.rotate(p.facing + swingOffset);
      ctx.translate(14, 0);

      const weapon = engine.equipped.weapon;
      const wTier = weapon ? weapon.tier : 1;
      const bladeLen = 22 + Math.min(18, wTier * 2.2);
      const bladeW = wTier >= 6 ? 7.5 : (wTier >= 4 ? 6 : 4.5);

      ctx.shadowColor = glowColor;
      ctx.shadowBlur = wEnh >= 7 ? 16 : (wEnh >= 4 ? 10 : 5);

      // 刀柄与鎏金护手
      ctx.fillStyle = '#d9b872';
      ctx.fillRect(-5, -2, 8, 4);
      ctx.fillRect(2, -6, 3, 12);

      // 霸气宽刃刀身（高阶呈屠龙/开天阔刃形态）
      const bGrad = ctx.createLinearGradient(4, 0, 4 + bladeLen, 0);
      bGrad.addColorStop(0, '#1e293b');
      bGrad.addColorStop(0.45, glowColor);
      bGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(4, -bladeW * 0.5);
      ctx.lineTo(4 + bladeLen * 0.78, -bladeW * 0.72);
      ctx.lineTo(4 + bladeLen, 0);
      ctx.lineTo(4 + bladeLen * 0.72, bladeW * 0.45);
      ctx.lineTo(4, bladeW * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();

      // 角色头顶血条与称号名牌
      const hpPct = Math.max(0, p.hp / engine.stats.maxHp);
      ctx.fillStyle = 'rgba(10, 14, 20, 0.75)';
      ctx.fillRect(-26, -42, 52, 5);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(-25, -41, 50 * hpPct, 3);

      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      const enhTag = wEnh > 0 ? ` [+${wEnh}]` : '';
      ctx.fillText(`Lv.${p.lv} ${p.name}${enhTag}`, 0, -47);

      ctx.restore();
    }

    // 鸣潮风：苍雷青龙灵兽（流光龙躯 + 晶体青鳞 + 苍雷电弧）
    drawDragon(ctx, dr, t, buffed) {
      if (!dr.trail || dr.trail.length < 2) return;
      ctx.save();

      // 龙尾到龙身渐变发光流线
      for (let i = dr.trail.length - 1; i >= 1; i--) {
        const pt = dr.trail[i];
        const ratio = 1 - i / dr.trail.length;
        const r = 3.5 + ratio * (buffed ? 9.5 : 7.5);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(45, 212, 191, 0.78)' : 'rgba(56, 189, 248, 0.72)';
        ctx.shadowColor = '#2dd4bf';
        ctx.shadowBlur = buffed ? 14 : 8;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y + Math.sin(t * 7 + i * 0.7) * 3, r, 0, Math.PI * 2);
        ctx.fill();

        // 鎏金龙脊星辉
        if (i % 3 === 0) {
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - r * 0.45, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 龙头（青龙角 + 金目 + 雷芒）
      ctx.translate(dr.x, dr.y);
      ctx.rotate(dr.angle);
      ctx.shadowColor = '#5eead4';
      ctx.shadowBlur = buffed ? 20 : 12;

      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(2, -9);
      ctx.lineTo(-10, -5);
      ctx.lineTo(-10, 5);
      ctx.lineTo(2, 9);
      ctx.closePath();
      ctx.fill();

      // 鎏金龙角
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -6); ctx.lineTo(-14, -14);
      ctx.moveTo(-2, 6);  ctx.lineTo(-14, 14);
      ctx.stroke();

      // 金色龙瞳
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(4, -3, 2, 0, Math.PI * 2);
      ctx.arc(4, 3, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.restore();
    }

    drawMob(ctx, m, t, isTarget) {
      ctx.save();
      ctx.translate(m.x, m.y);

      const pulse = Math.sin(t * 4 + m.x) * 1.5;

      // 地面阴影
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(0, m.radius * 0.75, m.radius * 0.85, m.radius * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      // 选中目标圈
      if (isTarget) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(0, m.radius * 0.55, m.radius + 8, (m.radius + 8) * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Boss 专属旋转猩红鎏金王座阵
      if (m.isBoss) {
        ctx.save();
        ctx.rotate(-t * 0.9);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.7;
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
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 主体绘制
      const fillCol = m.hitFlash > 0 ? '#ffffff' : m.color;
      ctx.fillStyle = '#141924';
      ctx.strokeStyle = fillCol;
      ctx.lineWidth = m.isBoss ? 3 : 2;
      ctx.shadowColor = fillCol;
      ctx.shadowBlur = m.isBoss ? 18 : (m.isElite ? 10 : 4);

      ctx.beginPath();
      if (m.isBoss) {
        // 八边形威严魔君轮廓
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
        ctx.moveTo(0, -m.radius + pulse);
        ctx.lineTo(m.radius * 0.85, 0);
        ctx.lineTo(m.radius * 0.55, m.radius * 0.9);
        ctx.lineTo(-m.radius * 0.55, m.radius * 0.9);
        ctx.lineTo(-m.radius * 0.85, 0);
        ctx.closePath();
      } else {
        ctx.arc(0, pulse, m.radius, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 凶光双目
      ctx.fillStyle = m.isBoss ? '#fef08a' : (m.hitFlash > 0 ? '#f43f5e' : fillCol);
      const eyeR = m.isBoss ? 4.2 : 2.3;
      ctx.beginPath();
      ctx.arc(-m.radius * 0.28, -m.radius * 0.12 + pulse, eyeR, 0, Math.PI * 2);
      ctx.arc(m.radius * 0.28, -m.radius * 0.12 + pulse, eyeR, 0, Math.PI * 2);
      ctx.fill();

      // 麻痹电弧标记
      if (m.stunTimer > 0) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -m.radius - 6, 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 血条与名字
      const barW = m.isBoss ? 92 : (m.isElite ? 56 : 42);
      const hpPct = Math.max(0, m.hp / m.maxHp);
      ctx.fillStyle = 'rgba(10, 14, 20, 0.82)';
      ctx.fillRect(-barW * 0.5, -m.radius - 16, barW, m.isBoss ? 7 : 5);
      ctx.fillStyle = m.isBoss ? '#f43f5e' : (m.isElite ? '#f59e0b' : '#ef4444');
      ctx.fillRect(-barW * 0.5 + 1, -m.radius - 15, (barW - 2) * hpPct, m.isBoss ? 5 : 3);

      ctx.font = (m.isBoss ? 'bold 13px' : '11px') + ' "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = m.isBoss ? '#fda4af' : (m.isElite ? '#fcd34d' : '#cbd5e1');
      const nameStr = m.isBoss ? `♛ ${m.name}` : m.name;
      ctx.fillText(nameStr, 0, -m.radius - 21);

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
        } else if (ef.type === 'fire_slash') {
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          const r = ef.radius * (0.45 + p * 0.7);
          const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, r);
          grad.addColorStop(0, '#fef08a');
          grad.addColorStop(0.45, 'rgba(251, 146, 60, 0.8)');
          grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          // 十字斩击裂纹
          ctx.rotate(ef.angle);
          ctx.strokeStyle = '#fffbeb';
          ctx.lineWidth = 5 * alpha;
          ctx.beginPath();
          ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
          ctx.moveTo(0, -r * 0.6); ctx.lineTo(0, r * 0.6);
          ctx.stroke();
        } else if (ef.type === 'blink_nova' || ef.type === 'dragon_roar' || ef.type === 'heal_ring' || ef.type === 'level_up' || ef.type === 'enhance_burst') {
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
          // 鸣潮共鸣解放级：开天鸣渊金色大剑气！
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
          ctx.moveTo(0, -w * 0.42);
          ctx.lineTo(len, -w * 0.12);
          ctx.lineTo(len + 36, 0);
          ctx.lineTo(len, w * 0.12);
          ctx.lineTo(0, w * 0.42);
          ctx.closePath();
          ctx.fill();
        } else if (ef.type === 'dragon_lightning') {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#5eead4';
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 14;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(ef.x, ef.y);
          const steps = 5;
          for (let i = 1; i < steps; i++) {
            const frac = i / steps;
            const mx = ef.x + (ef.tx - ef.x) * frac + (Math.random() - 0.5) * 24;
            const my = ef.y + (ef.ty - ef.y) * frac + (Math.random() - 0.5) * 24;
            ctx.lineTo(mx, my);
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
        } else if (ef.type === 'mob_death') {
          ctx.translate(ef.x, ef.y);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ef.color;
          ctx.lineWidth = 2;
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI * 2 * i) / 6 + p * 0.8;
            const r1 = ef.radius * p * 0.4;
            const r2 = ef.radius * (0.4 + p * 0.9);
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
            ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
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

    drawVignette(ctx, map, dragonBuff) {
      const grad = ctx.createRadialGradient(
        this.viewW * 0.5, this.viewH * 0.5, Math.min(this.viewW, this.viewH) * 0.36,
        this.viewW * 0.5, this.viewH * 0.5, Math.max(this.viewW, this.viewH) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, dragonBuff ? 'rgba(13, 60, 68, 0.42)' : 'rgba(6, 9, 14, 0.52)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    drawAnnouncements(ctx, engine) {
      if (engine.announcements.length === 0) return;
      const a = engine.announcements[engine.announcements.length - 1];
      const fade = a.age < 0.35 ? a.age / 0.35 : (a.age > 3.1 ? (3.8 - a.age) / 0.7 : 1);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));

      const cx = this.viewW * 0.5;
      const cy = 92;
      const grad = ctx.createLinearGradient(cx - 220, cy, cx + 220, cy);
      grad.addColorStop(0, 'rgba(10,14,22,0)');
      grad.addColorStop(0.2, 'rgba(10,14,22,0.86)');
      grad.addColorStop(0.8, 'rgba(10,14,22,0.86)');
      grad.addColorStop(1, 'rgba(10,14,22,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 220, cy - 28, 440, 56);

      ctx.strokeStyle = a.color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 170, cy - 28); ctx.lineTo(cx + 170, cy - 28);
      ctx.moveTo(cx - 170, cy + 28); ctx.lineTo(cx + 170, cy + 28);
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

      // 网格线
      mctx.strokeStyle = 'rgba(217,184,114,0.12)';
      mctx.lineWidth = 1;
      mctx.strokeRect(1, 1, w - 2, h - 2);

      const sx = w / map.width;
      const sy = h / map.height;

      // 极品掉落光柱点
      for (const dr of engine.drops) {
        if (dr.type === 'item' && dr.data.item.rarity >= 3) {
          mctx.fillStyle = D.RARITIES[dr.data.item.rarity].color;
          mctx.fillRect(dr.x * sx - 2, dr.y * sy - 2, 4, 4);
        }
      }

      // 怪物点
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

      // 青龙灵兽
      if (engine.dragon.active) {
        mctx.fillStyle = '#5eead4';
        mctx.beginPath();
        mctx.arc(engine.dragon.x * sx, engine.dragon.y * sy, 2.5, 0, Math.PI * 2);
        mctx.fill();
      }

      // 玩家坐标点
      mctx.fillStyle = '#fde047';
      mctx.beginPath();
      mctx.arc(engine.player.x * sx, engine.player.y * sy, 3.5, 0, Math.PI * 2);
      mctx.fill();
    }
  }

  global.GameRenderer = GameRenderer;
})(window);
