// ============================================================
// 鸣潮·传奇：苍雷霸业 v4.2 — 32-bit 高密精绘像素渲染引擎 (HD Pixel Art)
// 特性：离屏整数像素光栅 + 四阶色相明暗 + Bayer 抖动 + 自动 1px 黑描边
//       官方原版忠实度双职业纸娃娃（漂泊者/珂莱塔）+ 6类小怪/7大Boss
//       + 24×24 全套像素装备/技能/功能图标 + 48×48 落霞质感砖石/建筑/符文石柱
// ============================================================
(function (global) {
  'use strict';

  const OUTLINE = '#0a0e17';
  const BAYER2 = [[0, 2], [3, 1]];

  function hexToRgba(hex, a = 255) {
    if (!hex) return [0, 0, 0, 0];
    if (Array.isArray(hex)) return hex;
    let h = String(hex).trim();
    if (h[0] === '#') h = h.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    if (!Number.isFinite(n)) return [200, 200, 200, a];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
  }

  function shiftCol(hex, lumDelta, coolShift = 0) {
    const [r, g, b, a] = hexToRgba(hex);
    const nr = Math.max(0, Math.min(255, Math.round(r + lumDelta - coolShift * 0.45)));
    const ng = Math.max(0, Math.min(255, Math.round(g + lumDelta - coolShift * 0.12)));
    const nb = Math.max(0, Math.min(255, Math.round(b + lumDelta + coolShift * 0.7)));
    return [nr, ng, nb, a];
  }

  function ramp(baseHex) {
    return {
      dark: shiftCol(baseHex, -52, 18),
      sh:   shiftCol(baseHex, -26, 10),
      mid:  hexToRgba(baseHex),
      hi:   shiftCol(baseHex, 30, -8),
      spec: shiftCol(baseHex, 64, -14),
    };
  }

  function hash2(x, y, seed = 1) {
    let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function makeCanvas(w, h) {
    if (typeof document !== 'undefined' && document.createElement) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    return {
      width: w, height: h, _headless: true,
      getContext() {
        return {
          imageSmoothingEnabled: false,
          createImageData(iw, ih) { return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }; },
          putImageData() {}, clearRect() {}, drawImage() {}, fillRect() {},
          save() {}, restore() {}, translate() {}, scale() {},
        };
      },
      toDataURL() { return ''; },
    };
  }

  // ------------------------------------------------------------
  // 整数像素缓冲区（支持基础图形、Bayer 抖动、扫描线多边形与自动黑描边）
  // ------------------------------------------------------------
  class PixelBuf {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.data = new Uint8ClampedArray(w * h * 4);
    }

    px(x, y, col) {
      const ix = Math.round(x), iy = Math.round(y);
      if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
      const c = Array.isArray(col) ? col : hexToRgba(col);
      if (c[3] <= 0) return;
      const idx = (iy * this.w + ix) * 4;
      if (c[3] >= 250 || this.data[idx + 3] === 0) {
        this.data[idx] = c[0];
        this.data[idx + 1] = c[1];
        this.data[idx + 2] = c[2];
        this.data[idx + 3] = c[3];
      } else {
        const a = c[3] / 255, ia = 1 - a;
        this.data[idx] = Math.round(c[0] * a + this.data[idx] * ia);
        this.data[idx + 1] = Math.round(c[1] * a + this.data[idx + 1] * ia);
        this.data[idx + 2] = Math.round(c[2] * a + this.data[idx + 2] * ia);
        this.data[idx + 3] = Math.min(255, Math.round(c[3] + this.data[idx + 3] * ia));
      }
    }

    getAlpha(x, y) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
      return this.data[(y * this.w + x) * 4 + 3];
    }

    rect(x, y, w, h, col) {
      const c = Array.isArray(col) ? col : hexToRgba(col);
      const x0 = Math.max(0, Math.round(x));
      const y0 = Math.max(0, Math.round(y));
      const x1 = Math.min(this.w, Math.round(x + w));
      const y1 = Math.min(this.h, Math.round(y + h));
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) this.px(xx, yy, c);
      }
    }

    ditherRect(x, y, w, h, c1, c2, threshold = 2) {
      const a = Array.isArray(c1) ? c1 : hexToRgba(c1);
      const b = Array.isArray(c2) ? c2 : hexToRgba(c2);
      const x0 = Math.max(0, Math.round(x));
      const y0 = Math.max(0, Math.round(y));
      const x1 = Math.min(this.w, Math.round(x + w));
      const y1 = Math.min(this.h, Math.round(y + h));
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          this.px(xx, yy, BAYER2[yy & 1][xx & 1] < threshold ? b : a);
        }
      }
    }

    gradRect(x, y, w, h, colTop, colBot) {
      const a = Array.isArray(colTop) ? colTop : hexToRgba(colTop);
      const b = Array.isArray(colBot) ? colBot : hexToRgba(colBot);
      const x0 = Math.max(0, Math.round(x));
      const y0 = Math.max(0, Math.round(y));
      const x1 = Math.min(this.w, Math.round(x + w));
      const y1 = Math.min(this.h, Math.round(y + h));
      const span = Math.max(1, y1 - y0 - 1);
      for (let yy = y0; yy < y1; yy++) {
        const t = (yy - y0) / span;
        for (let xx = x0; xx < x1; xx++) {
          const thr = (BAYER2[yy & 1][xx & 1] + 0.5) / 4;
          this.px(xx, yy, t > thr ? b : a);
        }
      }
    }

    ell(cx, cy, rx, ry, col, hiCol = null, shCol = null) {
      const c = Array.isArray(col) ? col : hexToRgba(col);
      const hi = hiCol ? (Array.isArray(hiCol) ? hiCol : hexToRgba(hiCol)) : null;
      const sh = shCol ? (Array.isArray(shCol) ? shCol : hexToRgba(shCol)) : null;
      const x0 = Math.max(0, Math.floor(cx - rx));
      const x1 = Math.min(this.w - 1, Math.ceil(cx + rx));
      const y0 = Math.max(0, Math.floor(cy - ry));
      const y1 = Math.min(this.h - 1, Math.ceil(cy + ry));
      const rx2 = Math.max(0.25, rx * rx), ry2 = Math.max(0.25, ry * ry);
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const dx = xx - cx, dy = yy - cy;
          const d = (dx * dx) / rx2 + (dy * dy) / ry2;
          if (d <= 1.0) {
            let pick = c;
            if (hi && (dx / rx + dy / ry) < -0.45) pick = hi;
            else if (sh && (dx / rx + dy / ry) > 0.42) pick = sh;
            this.px(xx, yy, pick);
          }
        }
      }
    }

    line(x0, y0, x1, y1, col, thickness = 1) {
      const c = Array.isArray(col) ? col : hexToRgba(col);
      let ix0 = Math.round(x0), iy0 = Math.round(y0);
      const ix1 = Math.round(x1), iy1 = Math.round(y1);
      const dx = Math.abs(ix1 - ix0), dy = Math.abs(iy1 - iy0);
      const sx = ix0 < ix1 ? 1 : -1, sy = iy0 < iy1 ? 1 : -1;
      let err = dx - dy;
      for (let step = 0; step < 512; step++) {
        if (thickness <= 1) this.px(ix0, iy0, c);
        else this.rect(ix0 - Math.floor(thickness / 2), iy0 - Math.floor(thickness / 2), thickness, thickness, c);
        if (ix0 === ix1 && iy0 === iy1) break;
        const e2 = err * 2;
        if (e2 > -dy) { err -= dy; ix0 += sx; }
        if (e2 < dx) { err += dx; iy0 += sy; }
      }
    }

    poly(pts, col) {
      if (!pts || pts.length < 3) return;
      const c = Array.isArray(col) ? col : hexToRgba(col);
      let minY = this.h, maxY = 0;
      for (const p of pts) {
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
      const y0 = Math.max(0, Math.floor(minY));
      const y1 = Math.min(this.h - 1, Math.ceil(maxY));
      for (let y = y0; y <= y1; y++) {
        const xs = [];
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const yi = pts[i][1], yj = pts[j][1];
          if ((yi <= y && yj > y) || (yj <= y && yi > y)) {
            xs.push(pts[i][0] + ((y - yi) / (yj - yi)) * (pts[j][0] - pts[i][0]));
          }
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const lx = Math.max(0, Math.floor(xs[k]));
          const rx = Math.min(this.w - 1, Math.ceil(xs[k + 1]));
          for (let x = lx; x <= rx; x++) this.px(x, y, c);
        }
      }
    }

    outline(col = OUTLINE, includeDiag = false) {
      const c = Array.isArray(col) ? col : hexToRgba(col);
      const marks = [];
      const dirs = includeDiag
        ? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]
        : [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          if (this.getAlpha(x, y) > 20) continue;
          let hit = false;
          for (let d = 0; d < dirs.length; d++) {
            if (this.getAlpha(x + dirs[d][0], y + dirs[d][1]) > 140) { hit = true; break; }
          }
          if (hit) marks.push([x, y]);
        }
      }
      for (const [x, y] of marks) this.px(x, y, c);
    }

    flipX() {
      const out = new PixelBuf(this.w, this.h);
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          const src = (y * this.w + x) * 4;
          const dst = (y * this.w + (this.w - 1 - x)) * 4;
          out.data[dst] = this.data[src];
          out.data[dst + 1] = this.data[src + 1];
          out.data[dst + 2] = this.data[src + 2];
          out.data[dst + 3] = this.data[src + 3];
        }
      }
      return out;
    }

    whiteFlash() {
      const out = new PixelBuf(this.w, this.h);
      for (let i = 0; i < this.data.length; i += 4) {
        if (this.data[i + 3] > 20) {
          out.data[i] = 255;
          out.data[i + 1] = 250;
          out.data[i + 2] = 245;
          out.data[i + 3] = this.data[i + 3];
        }
      }
      return out;
    }

    toCanvas() {
      const c = makeCanvas(this.w, this.h);
      const ctx = c.getContext('2d');
      if (ctx && ctx.createImageData && !c._headless) {
        const img = ctx.createImageData(this.w, this.h);
        img.data.set(this.data);
        ctx.putImageData(img, 0, 0);
      }
      return c;
    }
  }

  // ============================================================
  // 1. 双职业 32-bit 高密像素纸娃娃（44×52，严格对齐鸣潮官方原版立绘）
  // ============================================================
  const HERO_W = 44, HERO_H = 52;
  const heroCache = new Map();
  const portraitUrlCache = new Map();

  const CAPE_PALETTES = {
    auto: null,
    scarf_crimson: { main: '#d62848', hi: '#ff5d78', sh: '#87152c', style: 'scarf' },
    scarf_teal:    { main: '#2dd4bf', hi: '#8ef8ea', sh: '#0f766e', style: 'scarf' },
    cape_gold:     { main: '#c89b4b', hi: '#f7d886', sh: '#7a5620', style: 'cape' },
    cape_frost:    { main: '#38bdf8', hi: '#bae6fd', sh: '#1e4e79', style: 'cape' },
    wing_thunder:  { main: '#2dd4bf', hi: '#99f6e4', sh: '#0d5e69', style: 'wing' },
    wing_crimson:  { main: '#e11d48', hi: '#fda4af', sh: '#7f1d38', style: 'wing' },
    none:          { style: 'none' },
  };

  function resolveArmorColors(classId, armorId) {
    if (classId === 'carlotta') {
      const map = {
        novice:  { dress: '#f2f4fa', dressSh: '#c6cde0', bolero: '#d81e5b', boleroSh: '#8a123b', lining: '#0e667c', trim: '#e6c373', brooch: '#1e3044' },
        woma:    { dress: '#e8f4fc', dressSh: '#a9cde4', bolero: '#2563eb', boleroSh: '#17377d', lining: '#38bdf8', trim: '#cbd5e1', brooch: '#172554' },
        zuma:    { dress: '#faf4e6', dressSh: '#d7c39a', bolero: '#9f1239', boleroSh: '#5c0b22', lining: '#ca8a04', trim: '#f5cc66', brooch: '#3b2410' },
        chiyue:  { dress: '#26141e', dressSh: '#150a10', bolero: '#e11d48', boleroSh: '#7f112d', lining: '#fda4af', trim: '#f43f5e', brooch: '#fbbf24' },
        thunder: { dress: '#eef6fc', dressSh: '#b4d6e8', bolero: '#0f766e', boleroSh: '#0a4448', lining: '#5eead4', trim: '#fde68a', brooch: '#115e59' },
        emperor: { dress: '#fff8ea', dressSh: '#e2cfa3', bolero: '#b91c4c', boleroSh: '#6d0e2c', lining: '#fbbf24', trim: '#fef08a', brooch: '#451a03' },
      };
      return map[armorId] || map.novice;
    }
    // 男漂泊者（严格对齐官方原版：灰底金领高领打底 + 哑光玄黑挽袖夹克 + 白色金十字腰包）
    const map = {
      novice:  { inner: '#7e8893', innerSh: '#555e68', coat: '#242a32', coatSh: '#141820', trim: '#e2be68', pouch: '#e9edf5', accent: '#38bdf8' },
      woma:    { inner: '#4c6582', innerSh: '#2f4259', coat: '#182b40', coatSh: '#0e1928', trim: '#5ecbff', pouch: '#cbd5e1', accent: '#38bdf8' },
      zuma:    { inner: '#5a4e42', innerSh: '#3a3028', coat: '#2b2017', coatSh: '#19120c', trim: '#f0c45c', pouch: '#f5e8c8', accent: '#eab308' },
      chiyue:  { inner: '#4a2530', innerSh: '#2e141c', coat: '#29121a', coatSh: '#17090e', trim: '#f43f5e', pouch: '#e2d4d8', accent: '#fb7185' },
      thunder: { inner: '#274c58', innerSh: '#17323c', coat: '#132732', coatSh: '#0b1820', trim: '#5eead4', pouch: '#e0f7f4', accent: '#2dd4bf' },
      emperor: { inner: '#4b3b24', innerSh: '#2d2314', coat: '#241b12', coatSh: '#140f0a', trim: '#fbbf24', pouch: '#fff4d6', accent: '#fde047' },
    };
    return map[armorId] || map.novice;
  }

  function resolveCapeConfig(classId, armorId, capeId) {
    if (capeId && capeId !== 'auto' && CAPE_PALETTES[capeId]) return CAPE_PALETTES[capeId];
    if (armorId === 'chiyue') return CAPE_PALETTES.wing_crimson;
    if (armorId === 'thunder') return CAPE_PALETTES.wing_thunder;
    if (armorId === 'emperor') return { main: '#f59e0b', hi: '#fef08a', sh: '#92400e', style: 'wing' };
    if (armorId === 'zuma') return CAPE_PALETTES.cape_gold;
    return classId === 'carlotta'
      ? { main: '#d81e5b', hi: '#f45b88', sh: '#7e1036', style: 'ribbon' }
      : { main: '#1f252d', hi: '#3a4554', sh: '#10141a', style: 'strap' };
  }

  function drawHeroCapeLayer(buf, cx, cy, cape, frame, attack) {
    if (!cape || cape.style === 'none') return;
    const wave = frame === 1 ? -1 : (frame === 2 ? 1 : 0);
    const attShift = attack ? -2 : 0;

    if (cape.style === 'scarf') {
      // 落霞村同款飘逸朱砂围巾
      buf.poly([
        [cx - 3, cy + 2], [cx - 12 + attShift, cy + 1 + wave], [cx - 17 + attShift, cy + 4 + wave],
        [cx - 14 + attShift, cy + 7 + wave], [cx - 4, cy + 6],
      ], cape.main);
      buf.line(cx - 4, cy + 2, cx - 15 + attShift, cy + 3 + wave, cape.hi, 1);
      buf.line(cx - 5, cy + 6, cx - 14 + attShift, cy + 6 + wave, cape.sh, 1);
    } else if (cape.style === 'cape') {
      buf.poly([
        [cx - 6, cy + 2], [cx + 5, cy + 2],
        [cx + 8, cy + 16 + wave], [cx - 10 + attShift, cy + 16 + wave],
      ], cape.sh);
      buf.poly([
        [cx - 5, cy + 3], [cx + 4, cy + 3],
        [cx + 6, cy + 15 + wave], [cx - 8 + attShift, cy + 15 + wave],
      ], cape.main);
      buf.line(cx - 8 + attShift, cy + 15 + wave, cx + 6, cy + 15 + wave, cape.hi, 1);
    } else if (cape.style === 'wing') {
      // 精致 32-bit 像素羽翼
      for (const dir of [-1, 1]) {
        const flap = wave * dir;
        buf.poly([
          [cx + dir * 4, cy + 3],
          [cx + dir * 16, cy - 5 + flap],
          [cx + dir * 18, cy + 2 + flap],
          [cx + dir * 13, cy + 9 + flap],
          [cx + dir * 5, cy + 9],
        ], cape.sh);
        buf.poly([
          [cx + dir * 5, cy + 4],
          [cx + dir * 15, cy - 3 + flap],
          [cx + dir * 16, cy + 2 + flap],
          [cx + dir * 11, cy + 7 + flap],
          [cx + dir * 5, cy + 8],
        ], cape.main);
        buf.line(cx + dir * 6, cy + 3, cx + dir * 14, cy - 2 + flap, cape.hi, 1);
      }
    } else if (cape.style === 'ribbon') {
      // 珂莱塔官方后方大号玫红条纹蝴蝶结飘带
      buf.poly([[cx - 4, cy - 11], [cx - 12, cy - 14 + wave], [cx - 11, cy - 7 + wave], [cx - 4, cy - 8]], cape.main);
      buf.line(cx - 5, cy - 11, cx - 11, cy - 12 + wave, '#f3d0dc', 1);
      buf.poly([[cx - 5, cy - 7], [cx - 12, cy - 3 + wave], [cx - 10, cy + 1 + wave], [cx - 4, cy - 5]], cape.sh);
    } else if (cape.style === 'strap') {
      // 男漂泊者官方背后两条黑色科技风飘带 + 低马尾尾梢
      buf.line(cx - 4, cy + 4, cx - 11 + attShift, cy + 12 + wave, cape.main, 2);
      buf.line(cx - 5, cy + 9, cx - 14 + attShift, cy + 15 + wave, cape.hi, 1);
      buf.line(cx + 3, cy + 4, cx + 9, cy + 12 - wave, cape.sh, 1);
    }
  }

  function drawRoverWeapon(buf, cx, cy, weaponId, attack, frame) {
    const palMap = {
      iron:      { blade: '#cfd8e4', hi: '#ffffff', sh: '#687689', guard: '#252c36', gem: '#38bdf8', len: 15, wide: 2 },
      axe:       { blade: '#7dd3fc', hi: '#e0f2fe', sh: '#0284c7', guard: '#475569', gem: '#38bdf8', len: 15, wide: 4, isAxe: true },
      crescent:  { blade: '#5eead4', hi: '#ccfbf1', sh: '#0f766e', guard: '#d9b872', gem: '#2dd4bf', len: 16, wide: 2, curved: true },
      scepter:   { blade: '#f2c96b', hi: '#fef3c7', sh: '#a16207', guard: '#78350f', gem: '#fbbf24', len: 16, wide: 3 },
      twinblade: { blade: '#fb7185', hi: '#ffe4e6', sh: '#be123c', guard: '#2a121b', gem: '#f43f5e', len: 16, wide: 3 },
      tulong:    { blade: '#2dd4bf', hi: '#ccfbf1', sh: '#0f5c5c', guard: '#f59e0b', gem: '#fbbf24', len: 17, wide: 4 },
      kaitian:   { blade: '#fde047', hi: '#ffffff', sh: '#ca8a04', guard: '#0ea5e9', gem: '#5eead4', len: 18, wide: 3 },
    };
    const w = palMap[weaponId] || palMap.iron;
    const hx = cx + 7, hy = cy + 6 + (frame === 1 ? 1 : 0);
    const dx = attack ? 13 : 11;
    const dy = attack ? 2 : -11;

    // 剑柄与护手
    buf.line(hx - 2, hy + 2, hx + 1, hy - 1, '#1e242d', 2);
    buf.rect(hx - 1, hy - 2, 4, 3, w.guard);
    buf.px(hx + 1, hy - 1, w.gem);

    if (w.isAxe) {
      buf.line(hx + 1, hy - 1, hx + dx, hy + dy, '#475569', 2);
      const ax = hx + dx - 1, ay = hy + dy + 1;
      buf.poly([[ax - 3, ay - 3], [ax + 4, ay - 5], [ax + 5, ay + 2], [ax - 1, ay + 3]], w.blade);
      buf.line(ax + 3, ay - 4, ax + 4, ay + 1, w.hi, 1);
    } else if (w.curved) {
      buf.line(hx + 1, hy - 2, hx + Math.round(dx * 0.6), hy + Math.round(dy * 0.55) - 1, w.blade, 2);
      buf.line(hx + Math.round(dx * 0.6), hy + Math.round(dy * 0.55) - 1, hx + dx, hy + dy - 1, w.hi, 2);
      buf.line(hx + 2, hy - 1, hx + dx - 1, hy + dy + 1, w.sh, 1);
    } else {
      // 官方迅刀 / 宽背屠龙 / 开天光刃
      buf.line(hx + 1, hy - 1, hx + dx, hy + dy, w.sh, w.wide);
      buf.line(hx + 1, hy - 2, hx + dx, hy + dy - 1, w.blade, Math.max(1, w.wide - 1));
      buf.line(hx + 2, hy - 2, hx + dx, hy + dy - 1, w.hi, 1);
      // 剑身声痕亮纹（官方迅刀护手上方幽蓝光槽）
      buf.px(hx + 3, hy - 3, w.gem);
      buf.px(hx + 4, hy - 4, w.gem);
    }
  }

  function drawCarlottaWeapon(buf, cx, cy, weaponId, attack, sniperMode) {
    const palMap = {
      iron:      { body: '#e8edf6', hi: '#ffffff', sh: '#8e9ab0', gem: '#e11d48', gold: '#e5c16c' },
      axe:       { body: '#bae6fd', hi: '#f0f9ff', sh: '#0284c7', gem: '#38bdf8', gold: '#cbd5e1' },
      crescent:  { body: '#ccfbf1', hi: '#ffffff', sh: '#0f766e', gem: '#2dd4bf', gold: '#e5c16c' },
      scepter:   { body: '#fef3c7', hi: '#ffffff', sh: '#b45309', gem: '#f43f5e', gold: '#fbbf24' },
      twinblade: { body: '#ffe4e6', hi: '#ffffff', sh: '#be123c', gem: '#e11d48', gold: '#f59e0b' },
      tulong:    { body: '#cffafe', hi: '#ffffff', sh: '#0e7490', gem: '#f43f5e', gold: '#fde047' },
      kaitian:   { body: '#f5f3ff', hi: '#ffffff', sh: '#7c3aed', gem: '#fb7185', gold: '#fef08a' },
    };
    const w = palMap[weaponId] || palMap.iron;
    const hx = cx + 7, hy = cy + 5;

    if (sniperMode) {
      // 枪花轮舞：华丽银白红宝石狙击长枪
      buf.rect(hx - 3, hy - 1, 17, 3, w.sh);
      buf.rect(hx - 2, hy - 2, 16, 2, w.body);
      buf.line(hx - 1, hy - 2, hx + 13, hy - 2, w.hi, 1);
      buf.rect(hx + 2, hy - 4, 6, 2, w.gold); // 瞄准镜
      buf.px(hx + 7, hy - 4, w.gem);
      buf.rect(hx + 3, hy - 1, 4, 2, w.gem);  // 红宝石晶核
      buf.px(hx + 14, hy - 1, '#7dd3fc');     // 枪口冷凝辉光
      return;
    }

    // 右手：官方银白红宝石欧泊手枪（精致燧发科幻左轮造型）
    buf.rect(hx - 1, hy, 2, 4, '#2a2228'); // 握把
    if (attack) {
      buf.rect(hx, hy - 2, 10, 3, w.sh);
      buf.rect(hx, hy - 3, 10, 2, w.body);
      buf.line(hx + 1, hy - 3, hx + 9, hy - 3, w.hi, 1);
      buf.rect(hx + 3, hy - 2, 3, 2, w.gem);
      buf.px(hx + 10, hy - 2, '#99f6e4');
    } else {
      buf.line(hx, hy, hx + 7, hy - 6, w.sh, 3);
      buf.line(hx, hy - 1, hx + 7, hy - 7, w.body, 2);
      buf.line(hx + 1, hy - 1, hx + 7, hy - 7, w.hi, 1);
      buf.px(hx + 3, hy - 3, w.gem);
      buf.px(hx + 4, hy - 4, w.gold);
    }

    // 左手上方：官方悬浮红宝石晶核 + 银白晶簇碎片
    const fx = cx - 10, fy = cy + 1;
    buf.poly([[fx, fy - 3], [fx + 2, fy], [fx, fy + 3], [fx - 2, fy]], '#e11d48');
    buf.px(fx, fy - 1, '#fda4af');
    buf.px(fx - 4, fy - 2, '#e2e8f0');
    buf.px(fx + 4, fy - 1, '#e2e8f0');
    buf.px(fx, fy - 5, '#bae6fd');
  }

  function drawHeroBackHair(buf, classId, cx, hy, hairStyle) {
    if (classId === 'carlotta') {
      const hairBase = hairStyle === 'frost' ? '#dbeafe' : (hairStyle === 'rose' ? '#fce7f3' : '#e6ebf2');
      const hairR = ramp(hairBase);
      // 后方飘逸银白长发（严格绘制在身体与脸庞最底层，绝不挡脸！）
      buf.poly([[cx - 9, hy - 3], [cx + 8, hy - 3], [cx + 11, hy + 20], [cx - 12, hy + 21]], hairR.sh);
      buf.poly([[cx - 8, hy - 2], [cx + 7, hy - 2], [cx + 9, hy + 18], [cx - 10, hy + 19]], hairR.mid);
      buf.line(cx - 8, hy + 4, cx - 10, hy + 17, hairR.hi, 1);
      buf.line(cx + 7, hy + 4, cx + 8, hy + 16, hairR.hi, 1);
      // 背后发尾层次暗影
      buf.line(cx - 6, hy + 16, cx - 6, hy + 19, hairR.dark, 1);
      buf.line(cx + 5, hy + 15, cx + 5, hy + 18, hairR.dark, 1);
    } else {
      const hairBase = hairStyle === 'frost' ? '#cbd5e1' : (hairStyle === 'crimson' ? '#4c1d2e' : '#1f252d');
      const hairR = ramp(hairBase);
      // 男漂泊者后颈微长发尾
      buf.rect(cx - 6, hy + 1, 12, 6, hairR.dark);
      buf.poly([[cx - 5, hy + 5], [cx - 9, hy + 9], [cx - 4, hy + 8]], hairR.sh);
    }
  }

  function drawHeroFrontHair(buf, classId, cx, hy, helmetId, hairStyle) {
    if (classId === 'carlotta') {
      const hairBase = hairStyle === 'frost' ? '#dbeafe' : (hairStyle === 'rose' ? '#fce7f3' : '#eceff5');
      const hairR = ramp(hairBase);
      // 头顶圆润刘海发冠（仅覆盖额头上方 hy-8..hy-3，完整露出一整张脸与大眼睛！）
      buf.ell(cx, hy - 5.2, 7.0, 3.6, hairR.mid, hairR.hi, hairR.sh);
      // 额前 M 字八字中分刘海（中间留出额头三角，两侧微垂至眉梢）
      buf.poly([[cx - 6, hy - 5], [cx - 1, hy - 5], [cx - 3, hy - 1], [cx - 6, hy - 1]], hairR.hi);
      buf.poly([[cx + 1, hy - 5], [cx + 6, hy - 5], [cx + 6, hy - 1], [cx + 3, hy - 1]], hairR.hi);
      buf.px(cx - 2, hy - 3, hairR.sh);
      buf.px(cx + 2, hy - 3, hairR.sh);
      // 脸颊外侧修颜细长鬓角（严格在脸庞外缘 cx-7 和 cx+6，不挡眼）
      buf.rect(cx - 7, hy - 3, 2, 11, hairR.mid);
      buf.rect(cx + 6, hy - 3, 2, 11, hairR.mid);
      buf.line(cx - 7, hy + 2, cx - 7, hy + 7, hairR.hi, 1);
      buf.line(cx + 7, hy + 2, cx + 7, hy + 7, hairR.hi, 1);
      buf.line(cx - 5, hy - 1, cx - 5, hy + 5, hairR.sh, 1);
      buf.line(cx + 5, hy - 1, cx + 5, hy + 5, hairR.sh, 1);
      // 标志性俏皮呆毛
      buf.line(cx + 1, hy - 8, cx + 4, hy - 11, hairR.hi, 1);
      buf.px(cx + 5, hy - 10, hairR.mid);
      // 官方玫红发箍 + 3 朵深青蓝小花蝴蝶结
      buf.line(cx - 6, hy - 7, cx + 5, hy - 7, '#d81e5b', 1);
      buf.rect(cx - 5, hy - 8, 2, 2, '#0e667c');
      buf.rect(cx - 1, hy - 9, 2, 2, '#0e667c');
      buf.rect(cx + 3, hy - 8, 2, 2, '#0e667c');
      buf.px(cx - 4, hy - 8, '#5eead4');
      buf.px(cx, hy - 9, '#5eead4');
    } else {
      // 官方男漂泊者：凌乱层次纯黑短发（仅覆头顶与眉梢，清晰露出琥珀金瞳！）
      const hairBase = hairStyle === 'frost' ? '#cbd5e1' : (hairStyle === 'crimson' ? '#4c1d2e' : '#232a32');
      const hairR = ramp(hairBase);
      buf.ell(cx, hy - 5.2, 7.2, 3.8, hairR.mid, hairR.hi, hairR.sh);
      buf.poly([[cx - 6, hy - 6], [cx - 2, hy - 10], [cx + 2, hy - 9], [cx + 6, hy - 6]], hairR.mid);
      buf.line(cx - 3, hy - 8, cx + 3, hy - 8, hairR.hi, 1);
      buf.px(cx - 1, hy - 10, hairR.hi);
      // 两侧锋利鬓角 + 眉梢碎刘海（不挡眼睛）
      buf.rect(cx - 7, hy - 4, 2, 7, hairR.sh);
      buf.rect(cx + 6, hy - 4, 2, 7, hairR.sh);
      buf.rect(cx - 5, hy - 3, 2, 2, hairR.dark);
      buf.rect(cx - 1, hy - 3, 2, 2, hairR.mid);
      buf.rect(cx + 3, hy - 3, 2, 2, hairR.dark);
      buf.px(cx - 6, hy + 3, '#0f172a'); // 左耳黑耳钉
    }

    // 幻化头冠/神环叠层
    if (helmetId === 'circlet') {
      buf.line(cx - 6, hy - 6, cx + 6, hy - 6, '#38bdf8', 1);
      buf.rect(cx - 1, hy - 7, 2, 2, '#e0f2fe');
    } else if (helmetId === 'horn') {
      buf.line(cx - 5, hy - 8, cx - 9, hy - 13, '#2dd4bf', 2);
      buf.line(cx + 5, hy - 8, cx + 9, hy - 13, '#2dd4bf', 2);
      buf.px(cx - 9, hy - 13, '#ccfbf1');
      buf.px(cx + 9, hy - 13, '#ccfbf1');
    } else if (helmetId === 'crimson') {
      buf.poly([[cx - 4, hy - 9], [cx, hy - 13], [cx + 4, hy - 9]], '#e11d48');
      buf.px(cx, hy - 11, '#fda4af');
    } else if (helmetId === 'halo') {
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        buf.px(cx + Math.cos(a) * 10, hy - 5 + Math.sin(a) * 6, i % 2 === 0 ? '#fbbf24' : '#fef08a');
      }
    }
  }

  function renderHeroBuffer(opts) {
    const {
      classId = 'rover_thunder',
      armorId = 'novice',
      weaponId = 'iron',
      helmetId = 'none',
      capeId = 'auto',
      hairStyle = 'default',
      frame = 0,
      attack = false,
      sniperMode = false,
      facing = 1,
    } = opts || {};

    const buf = new PixelBuf(HERO_W, HERO_H);
    const cx = 22;
    const bob = frame === 1 ? -1 : 0;
    const cy = 25 + bob;
    const hy = cy - 9;

    const cape = resolveCapeConfig(classId, armorId, capeId);
    const arm = resolveArmorColors(classId, armorId);

    // 1. 披风 / 围巾 / 光翼 / 蝴蝶结飘带（最底层）
    drawHeroCapeLayer(buf, cx, cy, cape, frame, attack);

    // 1.5 后方长发底层（必须在身体与脸庞之前绘制，绝不挡脸！）
    drawHeroBackHair(buf, classId, cx, hy, hairStyle);

    // 2. 腿部与战靴（迈步帧）
    const lStep = frame === 1 ? -2 : (frame === 2 ? 2 : 0);
    const rStep = -lStep;
    if (classId === 'carlotta') {
      buf.rect(cx - 4 + lStep, cy + 12, 3, 3, '#fde7dc');
      buf.rect(cx + 1 + rStep, cy + 12, 3, 3, '#fde7dc');
      buf.rect(cx - 4 + lStep, cy + 15, 3, 6, '#1c212e');
      buf.rect(cx + 1 + rStep, cy + 15, 3, 6, '#1c212e');
      buf.px(cx - 3 + lStep, cy + 16, '#475569');
      buf.px(cx + 2 + rStep, cy + 16, '#475569');
      buf.px(cx - 4 + lStep, cy + 20, '#d81e5b');
      buf.px(cx + 1 + rStep, cy + 20, '#d81e5b');
    } else {
      buf.rect(cx - 4 + lStep, cy + 11, 3, 7, '#222831');
      buf.rect(cx + 1 + rStep, cy + 11, 3, 7, '#1a1f27');
      buf.rect(cx - 4 + lStep, cy + 17, 4, 4, '#14181f');
      buf.rect(cx + 1 + rStep, cy + 17, 4, 4, '#14181f');
      buf.px(cx - 3 + lStep, cy + 18, '#64748b');
      buf.px(cx + 2 + rStep, cy + 18, '#64748b');
    }

    // 3. 躯干与官方服装细节（加清晰内部结构暗线）
    if (classId === 'carlotta') {
      // 纯白高领百褶连衣裙主体
      buf.poly([
        [cx - 4, cy - 2], [cx + 4, cy - 2],
        [cx + 8, cy + 13], [cx - 8, cy + 13],
      ], arm.dress);
      // 裙摆折叠暗纹（高对比青灰阴影，轮廓清晰）
      buf.line(cx - 5, cy + 7, cx - 6, cy + 12, '#9ba6bf', 1);
      buf.line(cx + 5, cy + 7, cx + 6, cy + 12, '#9ba6bf', 1);
      buf.line(cx - 1, cy + 7, cx - 1, cy + 12, '#b4bed4', 1);
      buf.line(cx - 7, cy + 12, cx + 7, cy + 12, '#8b96b0', 1);
      // 玫红颈圈 + 白色小领结 + 青宝石 + 金链
      buf.rect(cx - 3, cy - 3, 6, 2, arm.bolero);
      buf.rect(cx - 2, cy - 1, 4, 1, '#ffffff');
      buf.px(cx, cy - 1, '#38bdf8');
      buf.line(cx, cy, cx, cy + 4, arm.trim, 1);
      // 深蓝菱形腰饰 + 两侧玫红条纹束带
      buf.poly([[cx, cy + 3], [cx + 2, cy + 6], [cx, cy + 9], [cx - 2, cy + 6]], arm.brooch);
      buf.px(cx, cy + 6, '#38bdf8');
      buf.line(cx - 5, cy + 5, cx - 2, cy + 6, arm.bolero, 1);
      buf.line(cx + 2, cy + 6, cx + 5, cy + 5, arm.bolero, 1);
      // 玫红短披肩与深青内衬宽开衩垂袖
      buf.poly([[cx - 7, cy - 1], [cx - 4, cy - 2], [cx - 5, cy + 9], [cx - 10, cy + 11]], arm.bolero);
      buf.poly([[cx + 4, cy - 2], [cx + 7, cy - 1], [cx + 10, cy + 10], [cx + 5, cy + 8]], arm.bolero);
      buf.line(cx - 8, cy + 4, cx - 9, cy + 10, arm.lining, 2);
      buf.line(cx + 8, cy + 4, cx + 9, cy + 9, arm.lining, 2);
      buf.line(cx - 6, cy, cx - 8, cy + 7, '#f7c8d8', 1);
      // 细微手臂与左手黑薄纱手套 + 右手青宝石蕾丝腕环
      buf.rect(cx - 8, cy + 3, 2, 4, '#36272c');
      buf.rect(cx + 6, cy + 3, 2, 3, '#fde7dc');
      buf.rect(cx + 6, cy + 5, 2, 2, '#334155');
      buf.px(cx + 7, cy + 5, '#38bdf8');
    } else {
      // 官方男漂泊者：灰底金领高领打底 + 玄黑挽袖科技风夹克
      buf.rect(cx - 4, cy - 2, 8, 13, arm.inner);
      buf.rect(cx - 3, cy - 3, 6, 2, arm.innerSh);
      buf.line(cx - 3, cy - 3, cx + 3, cy - 3, arm.trim, 1);
      buf.line(cx, cy - 1, cx, cy + 2, arm.trim, 1);
      buf.rect(cx - 6, cy - 2, 4, 11, arm.coat);
      buf.rect(cx + 2, cy - 2, 4, 11, arm.coat);
      buf.rect(cx - 6, cy - 2, 2, 10, arm.coatSh);
      buf.rect(cx + 4, cy - 2, 2, 10, arm.coatSh);
      buf.px(cx - 4, cy + 1, '#64748b');
      buf.px(cx + 3, cy + 1, '#64748b');
      buf.rect(cx - 8, cy, 2, 4, arm.coat);
      buf.rect(cx - 8, cy + 4, 2, 3, '#f7d9c4');
      buf.rect(cx - 8, cy + 6, 2, 2, '#1f252e');
      buf.rect(cx + 6, cy, 2, 3, arm.coat);
      buf.rect(cx + 6, cy + 3, 2, 2, '#f1f5f9');
      buf.rect(cx + 6, cy + 5, 2, 3, '#1f252e');
      buf.px(cx + 7, cy + 5, arm.trim);
      buf.rect(cx - 5, cy + 9, 10, 2, '#181d25');
      buf.px(cx, cy + 9, '#94a3b8');
      buf.rect(cx - 6, cy + 9, 3, 4, arm.pouch);
      buf.px(cx - 5, cy + 11, arm.trim);
      buf.rect(cx + 3, cy + 9, 2, 3, arm.trim);
    }

    // 4. 清晰精致面部与五官（带下巴轮廓暗线、睫毛、双色虹膜与高光点！）
    buf.rect(cx - 1, hy + 5, 3, 2, '#e2b59c'); // 颈部
    buf.ell(cx, hy + 1, 5.8, 5.4, '#fde6d4', '#fff4ea', '#e6b89e');
    // 下巴轮廓线让脸和白裙/白发彻底分明
    buf.line(cx - 3, hy + 5, cx + 3, hy + 5, '#c48f78', 1);
    buf.px(cx - 4, hy + 4, '#c48f78');
    buf.px(cx + 4, hy + 4, '#c48f78');

    if (classId === 'carlotta') {
      // 珂莱塔：深睫毛 + 紫青双色大眼 + 白色高光 + 淡粉腮红 + 红宝石耳坠 + 微笑
      buf.rect(cx - 4, hy - 1, 3, 1, '#1a1626'); // 左睫毛
      buf.rect(cx + 1, hy - 1, 3, 1, '#1a1626'); // 右睫毛
      buf.rect(cx - 3, hy, 2, 2, '#7c3aed');     // 左眼紫瞳
      buf.px(cx - 2, hy + 1, '#38bdf8');         // 下沿青蓝
      buf.px(cx - 3, hy, '#ffffff');             // 高光点
      buf.rect(cx + 2, hy, 2, 2, '#7c3aed');     // 右眼紫瞳
      buf.px(cx + 3, hy + 1, '#38bdf8');
      buf.px(cx + 2, hy, '#ffffff');
      buf.px(cx - 4, hy + 2, '#f5b0b0');         // 淡粉腮红
      buf.px(cx + 4, hy + 2, '#f5b0b0');
      buf.px(cx, hy + 3, '#d98484');             // 精致小巧微笑唇点
      buf.px(cx - 6, hy + 3, '#e11d48');         // 红耳坠
      buf.px(cx + 5, hy + 3, '#e11d48');
    } else {
      // 男漂泊者：锋利黑眉睫 + 璀璨琥珀金瞳
      buf.rect(cx - 4, hy - 1, 3, 1, '#141820');
      buf.rect(cx + 1, hy - 1, 3, 1, '#141820');
      buf.rect(cx - 3, hy, 2, 2, '#b45309');
      buf.px(cx - 2, hy, '#facc15');
      buf.px(cx - 3, hy, '#fef9c3');
      buf.rect(cx + 2, hy, 2, 2, '#b45309');
      buf.px(cx + 3, hy, '#facc15');
      buf.px(cx + 2, hy, '#fef9c3');
      buf.px(cx, hy + 3, '#c48f78');
    }

    // 5. 前刘海、发箍、呆毛与头冠（绝不遮挡眼睛和脸庞！）
    drawHeroFrontHair(buf, classId, cx, hy, helmetId, hairStyle);

    // 6. 武器
    if (classId === 'carlotta') {
      drawCarlottaWeapon(buf, cx, cy, weaponId, attack, sniperMode);
    } else {
      drawRoverWeapon(buf, cx, cy, weaponId, attack, frame);
    }

    // 7. 统一 1px 干净黑描边
    buf.outline(OUTLINE);

    return facing < 0 ? buf.flipX() : buf;
  }

  function getHeroSprite(opts) {
    const key = [
      opts.classId || 'rover_thunder',
      opts.armorId || 'novice',
      opts.weaponId || 'iron',
      opts.helmetId || 'none',
      opts.capeId || 'auto',
      opts.hairStyle || 'default',
      opts.frame || 0,
      opts.attack ? 1 : 0,
      opts.sniperMode ? 1 : 0,
      (opts.facing || 1) < 0 ? -1 : 1,
    ].join('|');
    let hit = heroCache.get(key);
    if (!hit) {
      if (heroCache.size > 320) heroCache.clear();
      hit = renderHeroBuffer(opts).toCanvas();
      heroCache.set(key, hit);
    }
    return hit;
  }

  function getHeroPortraitDataUrl(opts) {
    const key = [
      opts.classId || 'rover_thunder',
      opts.armorId || 'novice',
      opts.weaponId || 'iron',
      opts.helmetId || 'none',
      opts.capeId || 'auto',
      opts.hairStyle || 'default',
    ].join('|');
    if (portraitUrlCache.has(key)) return portraitUrlCache.get(key);
    const sprite = getHeroSprite({ ...opts, frame: 0, attack: false, sniperMode: false, facing: 1 });
    const c = makeCanvas(64, 64);
    const ctx = c.getContext('2d');
    if (ctx && !c._headless) {
      ctx.fillStyle = '#182436';
      ctx.fillRect(0, 0, 64, 64);
      // 柔和顶部光
      const g = ctx.createRadialGradient(32, 24, 4, 32, 32, 34);
      g.addColorStop(0, opts.classId === 'carlotta' ? 'rgba(216,30,91,0.22)' : 'rgba(56,189,248,0.20)');
      g.addColorStop(1, 'rgba(10,15,24,0.65)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      ctx.imageSmoothingEnabled = false;
      // 截取角色上半身放大 2.4x 展示在头像框内
      ctx.drawImage(sprite, 4, 2, 36, 36, -2, 0, 68, 68);
    }
    const url = c.toDataURL ? c.toDataURL('image/png') : '';
    if (url) portraitUrlCache.set(key, url);
    return url;
  }

  // ============================================================
  // 2. 灵宠（小苍雷灵龙 & 欧泊冰晶浮游炮）32-bit 像素精灵
  // ============================================================
  const petCache = new Map();

  function getCompanionSprite(kind, frame = 0) {
    const key = `${kind}|${frame}`;
    if (petCache.has(key)) return petCache.get(key);

    if (kind === 'prism') {
      const buf = new PixelBuf(24, 28);
      const cx = 12, cy = 14 + (frame % 2 === 0 ? 0 : -1);
      // 外环浮游碎晶
      buf.poly([[cx - 8, cy - 2], [cx - 5, cy - 4], [cx - 6, cy + 1]], '#e2e8f0');
      buf.poly([[cx + 8, cy - 2], [cx + 5, cy - 4], [cx + 6, cy + 1]], '#e2e8f0');
      buf.poly([[cx, cy - 11], [cx + 2, cy - 7], [cx - 2, cy - 7]], '#bae6fd');
      // 中心欧泊红宝石主棱柱
      buf.poly([[cx, cy - 7], [cx + 5, cy], [cx, cy + 8], [cx - 5, cy]], '#0284c7');
      buf.poly([[cx, cy - 6], [cx + 3, cy], [cx, cy + 6], [cx - 3, cy]], '#e11d48');
      buf.poly([[cx - 1, cy - 4], [cx + 1, cy - 1], [cx - 1, cy + 2], [cx - 2, cy - 1]], '#fda4af');
      buf.px(cx - 1, cy - 3, '#ffffff');
      buf.outline(OUTLINE);
      const c = buf.toCanvas();
      petCache.set(key, c);
      return c;
    }

    // 苍雷小灵龙 / 鎏金双龙（可爱威武的东方小龙精灵）
    const isGold = kind === 'dragon_gold';
    const r = ramp(isGold ? '#f59e0b' : '#2dd4bf');
    const accent = isGold ? '#5eead4' : '#fde047';
    const buf = new PixelBuf(32, 26);
    const bob = frame % 2 === 0 ? 0 : -1;
    // 蜿蜒小龙身 + 尾焰
    buf.ell(10, 15 + bob, 6, 4, r.mid, r.hi, r.sh);
    buf.ell(6, 13 - bob, 4, 3, r.sh, r.mid, r.dark);
    buf.poly([[2, 11 - bob], [6, 9 - bob], [5, 14 - bob]], accent);
    // 龙头 + 双角 + 炯炯白眼
    buf.ell(20, 12 + bob, 6, 5, r.mid, r.hi, r.sh);
    buf.rect(24, 11 + bob, 4, 3, r.hi);
    buf.line(18, 8 + bob, 14, 3 + bob, accent, 2);
    buf.line(21, 7 + bob, 19, 3 + bob, accent, 2);
    buf.rect(22, 10 + bob, 2, 2, '#ffffff');
    buf.px(23, 10 + bob, '#0f172a');
    // 脊背光鳍
    buf.px(13, 10 + bob, accent);
    buf.px(10, 10 + bob, accent);
    buf.outline(OUTLINE);
    const c = buf.toCanvas();
    petCache.set(key, c);
    return c;
  }

  // ============================================================
  // 3. 32-bit 怪物、精英与 7 大红名 Boss 像素精灵
  // ============================================================
  const mobCache = new Map();

  function renderMobBuffer(shape, baseColor, isBoss, isElite, frame = 0) {
    const size = isBoss ? 64 : (isElite ? 42 : 32);
    const buf = new PixelBuf(size, size);
    const cx = Math.floor(size * 0.5);
    const cy = Math.floor(size * 0.54);
    const bob = frame % 2 === 0 ? 0 : -1;
    const r = ramp(baseColor || '#94a3b8');

    if (isBoss) {
      drawBossShape(buf, shape, cx, cy + bob, r, frame);
    } else {
      const sc = isElite ? 1.25 : 1.0;
      drawNormalMobShape(buf, shape, cx, cy + bob, r, sc, isElite, frame);
    }

    buf.outline(OUTLINE);
    return buf;
  }

  function drawNormalMobShape(buf, shape, cx, cy, r, sc, isElite, frame) {
    const step = frame % 2 === 0 ? -1 : 1;
    if (shape === 'beast') {
      // 钉耙猫 / 霜狼：有尖耳、四肢、尾巴与小兵器/利爪
      buf.ell(cx, cy + 2, 8 * sc, 5.5 * sc, r.mid, r.hi, r.sh);
      buf.ell(cx + 5 * sc, cy - 3 * sc, 5 * sc, 4.5 * sc, r.mid, r.hi, r.sh);
      // 尖耳
      buf.poly([[cx + 2 * sc, cy - 6 * sc], [cx + 4 * sc, cy - 11 * sc], [cx + 6 * sc, cy - 6 * sc]], r.hi);
      buf.poly([[cx + 6 * sc, cy - 6 * sc], [cx + 8 * sc, cy - 10 * sc], [cx + 9 * sc, cy - 5 * sc]], r.sh);
      // 尾巴
      buf.line(cx - 7 * sc, cy + 1, cx - 12 * sc, cy - 4 * sc + step, r.hi, Math.round(2 * sc));
      // 四爪
      buf.rect(cx - 5 * sc + step, cy + 6 * sc, 2 * sc, 4 * sc, r.dark);
      buf.rect(cx + 3 * sc - step, cy + 6 * sc, 2 * sc, 4 * sc, r.dark);
      // 眼睛与利齿
      buf.rect(cx + 6 * sc, cy - 4 * sc, 2, 2, isElite ? '#fde047' : '#ffffff');
      buf.px(cx + 7 * sc, cy - 4 * sc, '#dc2626');
    } else if (shape === 'skeleton') {
      // 白骨骷髅兵：清晰颅骨、肋骨、暗披风与骨矛
      buf.rect(cx - 4 * sc, cy - 1, 8 * sc, 8 * sc, '#1e293b'); // 暗色内衬
      buf.rect(cx - 3 * sc, cy, 6 * sc, 1, '#e2e8f0');
      buf.rect(cx - 3 * sc, cy + 2, 6 * sc, 1, '#cbd5e1');
      buf.rect(cx - 2 * sc, cy + 4, 4 * sc, 1, '#94a3b8');
      buf.ell(cx, cy - 6 * sc, 5 * sc, 4.5 * sc, '#f1f5f9', '#ffffff', '#94a3b8');
      buf.rect(cx - 3 * sc, cy - 6 * sc, 2, 2, '#0f172a');
      buf.rect(cx + 1 * sc, cy - 6 * sc, 2, 2, '#0f172a');
      buf.px(cx - 2 * sc, cy - 6 * sc, isElite ? '#fbbf24' : '#38bdf8');
      buf.px(cx + 2 * sc, cy - 6 * sc, isElite ? '#fbbf24' : '#38bdf8');
      // 腿与长矛
      buf.rect(cx - 3 * sc + step, cy + 7 * sc, 2, 4 * sc, '#cbd5e1');
      buf.rect(cx + 1 * sc - step, cy + 7 * sc, 2, 4 * sc, '#cbd5e1');
      buf.line(cx + 6 * sc, cy + 8 * sc, cx + 9 * sc, cy - 10 * sc, '#78716c', 1);
      buf.poly([[cx + 8 * sc, cy - 11 * sc], [cx + 10 * sc, cy - 13 * sc], [cx + 11 * sc, cy - 8 * sc]], r.hi);
    } else if (shape === 'bug') {
      // 毒虫/蜘蛛/蜈蚣：甲壳节段 + 6 条节肢 + 亮眼
      for (let i = -1; i <= 1; i++) {
        buf.line(cx + i * 4 * sc, cy + 2, cx + i * 7 * sc - 3, cy + 8 * sc + (i % 2 ? step : -step), r.dark, 1);
        buf.line(cx + i * 4 * sc, cy + 2, cx + i * 7 * sc + 3, cy + 8 * sc - (i % 2 ? step : -step), r.dark, 1);
      }
      buf.ell(cx - 4 * sc, cy + 1, 5.5 * sc, 4.5 * sc, r.sh, r.mid, r.dark);
      buf.ell(cx + 2 * sc, cy, 6.5 * sc, 5 * sc, r.mid, r.hi, r.sh);
      buf.px(cx + 4 * sc, cy - 2 * sc, r.spec);
      buf.rect(cx + 5 * sc, cy - 1, 2, 2, '#fde047');
      buf.rect(cx + 7 * sc, cy + 1, 2, 2, '#f43f5e');
    } else if (shape === 'mage') {
      // 兜帽法师 / 弓箭手：深兜帽长袍 + 发光法杖
      buf.poly([[cx - 6 * sc, cy + 9 * sc], [cx - 4 * sc, cy - 2 * sc], [cx + 4 * sc, cy - 2 * sc], [cx + 6 * sc, cy + 9 * sc]], r.sh);
      buf.poly([[cx - 4 * sc, cy + 8 * sc], [cx - 3 * sc, cy - 2 * sc], [cx + 3 * sc, cy - 2 * sc], [cx + 4 * sc, cy + 8 * sc]], r.mid);
      buf.poly([[cx - 5 * sc, cy - 2 * sc], [cx, cy - 11 * sc], [cx + 5 * sc, cy - 2 * sc]], r.dark);
      buf.rect(cx - 3 * sc, cy - 5 * sc, 6 * sc, 3 * sc, '#0f172a');
      buf.px(cx - 2 * sc, cy - 4 * sc, r.spec);
      buf.px(cx + 2 * sc, cy - 4 * sc, r.spec);
      // 发光法杖
      buf.line(cx + 7 * sc, cy + 9 * sc, cx + 7 * sc, cy - 9 * sc, '#785a3a', 2);
      buf.ell(cx + 7 * sc, cy - 10 * sc, 2.6 * sc, 2.6 * sc, r.hi, '#ffffff', r.mid);
    } else if (shape === 'golem') {
      // 幼年雪人 / 祖玛雕像：厚重石块/雪毛块 + 宽肩
      buf.rect(cx - 7 * sc, cy - 4 * sc, 14 * sc, 11 * sc, r.mid);
      buf.rect(cx - 7 * sc, cy - 4 * sc, 14 * sc, 3 * sc, r.hi);
      buf.rect(cx - 5 * sc, cy - 10 * sc, 10 * sc, 6 * sc, r.mid);
      buf.rect(cx - 4 * sc, cy - 9 * sc, 8 * sc, 2 * sc, r.hi);
      buf.rect(cx - 10 * sc, cy - 2 * sc + step, 3 * sc, 8 * sc, r.sh);
      buf.rect(cx + 7 * sc, cy - 2 * sc - step, 3 * sc, 8 * sc, r.sh);
      buf.rect(cx - 5 * sc + step, cy + 7 * sc, 4 * sc, 4 * sc, r.dark);
      buf.rect(cx + 1 * sc - step, cy + 7 * sc, 4 * sc, 4 * sc, r.dark);
      buf.rect(cx - 3 * sc, cy - 7 * sc, 2, 2, '#facc15');
      buf.rect(cx + 1 * sc, cy - 7 * sc, 2, 2, '#facc15');
    } else {
      // 半兽战士 / 尸魔（默认 orc）
      buf.rect(cx - 6 * sc, cy - 2 * sc, 12 * sc, 10 * sc, r.sh);
      buf.rect(cx - 5 * sc, cy - 2 * sc, 10 * sc, 8 * sc, r.mid);
      buf.ell(cx, cy - 7 * sc, 5 * sc, 4.5 * sc, r.mid, r.hi, r.sh);
      // 獠牙与牛角盔
      buf.px(cx - 3 * sc, cy - 4 * sc, '#ffffff');
      buf.px(cx + 2 * sc, cy - 4 * sc, '#ffffff');
      buf.rect(cx - 3 * sc, cy - 7 * sc, 2, 2, '#facc15');
      buf.rect(cx + 1 * sc, cy - 7 * sc, 2, 2, '#facc15');
      buf.rect(cx - 4 * sc + step, cy + 8 * sc, 3 * sc, 4 * sc, r.dark);
      buf.rect(cx + 1 * sc - step, cy + 8 * sc, 3 * sc, 4 * sc, r.dark);
      // 战斧
      buf.line(cx + 7 * sc, cy + 5 * sc, cx + 9 * sc, cy - 8 * sc, '#785a3a', 2);
      buf.poly([[cx + 7 * sc, cy - 8 * sc], [cx + 12 * sc, cy - 10 * sc], [cx + 12 * sc, cy - 4 * sc], [cx + 8 * sc, cy - 5 * sc]], '#cbd5e1');
    }

    // 词缀精英金色肩甲与头冠
    if (isElite) {
      buf.rect(cx - 9, cy - 5, 4, 4, '#f59e0b');
      buf.rect(cx + 5, cy - 5, 4, 4, '#f59e0b');
      buf.px(cx - 8, cy - 5, '#fef08a');
      buf.px(cx + 6, cy - 5, '#fef08a');
      buf.poly([[cx - 4, cy - 13], [cx, cy - 17], [cx + 4, cy - 13]], '#fbbf24');
    }
  }

  function drawBossShape(buf, shape, cx, cy, r, frame) {
    const step = frame % 2 === 0 ? -1 : 1;
    // 威严披风/尾光衬底
    buf.poly([[cx - 16, cy - 8], [cx + 16, cy - 8], [cx + 20, cy + 20], [cx - 20, cy + 20]], r.dark);

    if (shape === 'boss_dragon' || shape === 'boss_thunder') {
      // 触龙神 / 魔龙教主：展翼巨龙 + 龙角 + 能量龙核
      const wingC = shape === 'boss_thunder' ? '#2dd4bf' : '#a855f7';
      const wingR = ramp(wingC);
      for (const dir of [-1, 1]) {
        buf.poly([
          [cx + dir * 7, cy - 4], [cx + dir * 27, cy - 18 + step * 2],
          [cx + dir * 28, cy + 2 + step], [cx + dir * 18, cy + 12], [cx + dir * 8, cy + 8],
        ], wingR.sh);
        buf.poly([
          [cx + dir * 8, cy - 3], [cx + dir * 24, cy - 14 + step * 2],
          [cx + dir * 24, cy + step], [cx + dir * 16, cy + 9], [cx + dir * 8, cy + 6],
        ], wingR.mid);
        buf.line(cx + dir * 9, cy - 3, cx + dir * 23, cy - 13 + step * 2, wingR.hi, 2);
      }
      buf.ell(cx, cy + 4, 13, 14, r.mid, r.hi, r.sh);
      buf.ell(cx, cy + 5, 7, 8, wingR.hi, '#ffffff', wingR.mid); // 龙胸晶核
      buf.ell(cx, cy - 11, 10, 8, r.mid, r.hi, r.sh);
      // 巨型龙角
      buf.line(cx - 7, cy - 16, cx - 16, cy - 26, '#fbbf24', 3);
      buf.line(cx + 7, cy - 16, cx + 16, cy - 26, '#fbbf24', 3);
      buf.rect(cx - 6, cy - 12, 4, 3, '#fef08a');
      buf.rect(cx + 2, cy - 12, 4, 3, '#fef08a');
    } else if (shape === 'boss_demon') {
      // 赤月恶魔：猩红黑曜魔核 + 蛛骨魔爪 + 燃烧邪眼
      for (const dir of [-1, 1]) {
        buf.line(cx + dir * 10, cy, cx + dir * 25, cy - 12 + step * 2, '#9f1239', 3);
        buf.line(cx + dir * 25, cy - 12 + step * 2, cx + dir * 28, cy + 14, '#fda4af', 2);
        buf.line(cx + dir * 10, cy + 6, cx + dir * 22, cy + 18 - step, '#be123c', 3);
      }
      buf.ell(cx, cy, 15, 16, '#2a0f18', '#521a2d', '#14060b');
      buf.ell(cx, cy - 1, 11, 12, r.mid, r.hi, r.sh);
      // 燃烧魔眼
      buf.ell(cx, cy - 2, 6, 4, '#fef08a', '#ffffff', '#f59e0b');
      buf.rect(cx - 1, cy - 5, 2, 6, '#9f1239');
      // 恶魔双角
      buf.line(cx - 8, cy - 12, cx - 17, cy - 25, '#f43f5e', 3);
      buf.line(cx + 8, cy - 12, cx + 17, cy - 25, '#f43f5e', 3);
    } else {
      // 半兽统领 / 骷髅精灵王 / 尸王 / 祖玛教主：重铠领主 + 王冠 + 巨兵
      buf.rect(cx - 13, cy - 6, 26, 20, r.sh);
      buf.rect(cx - 11, cy - 5, 22, 17, r.mid);
      // 金色/亮色胸甲纹路与肩甲
      buf.rect(cx - 17, cy - 8, 7, 8, '#fbbf24');
      buf.rect(cx + 10, cy - 8, 7, 8, '#fbbf24');
      buf.rect(cx - 16, cy - 7, 5, 3, '#fef08a');
      buf.rect(cx + 11, cy - 7, 5, 3, '#fef08a');
      buf.rect(cx - 5, cy - 2, 10, 10, r.hi);
      // 头颅（骷髅王为白骨，其余为铁面/兽首）
      const headC = shape === 'boss_skeleton' ? '#f1f5f9' : r.mid;
      const hR = ramp(headC);
      buf.ell(cx, cy - 13, 9, 8, hR.mid, hR.hi, hR.sh);
      // 威严王冠/双角
      buf.poly([[cx - 9, cy - 19], [cx - 6, cy - 26], [cx - 2, cy - 20], [cx, cy - 27], [cx + 2, cy - 20], [cx + 6, cy - 26], [cx + 9, cy - 19]], '#fbbf24');
      buf.px(cx, cy - 24, '#f43f5e');
      // 发光双眼
      buf.rect(cx - 5, cy - 14, 3, 3, '#fef08a');
      buf.rect(cx + 2, cy - 14, 3, 3, '#fef08a');
      // 巨型战斧/权杖
      buf.line(cx + 18, cy + 16, cx + 22, cy - 20, '#785a3a', 3);
      buf.poly([[cx + 15, cy - 22], [cx + 28, cy - 25], [cx + 29, cy - 10], [cx + 17, cy - 13]], '#e2e8f0');
      buf.line(cx + 26, cy - 24, cx + 27, cy - 11, '#ffffff', 2);
      // 双腿
      buf.rect(cx - 9 + step, cy + 14, 6, 9, r.dark);
      buf.rect(cx + 3 - step, cy + 14, 6, 9, r.dark);
    }
  }

  function getMobSprite(m, frame = 0, hitFlash = false) {
    const key = `${m.shape || 'orc'}|${m.color || '#94a3b8'}|${m.isBoss ? 2 : (m.isElite ? 1 : 0)}|${frame & 1}|${hitFlash ? 1 : 0}`;
    let hit = mobCache.get(key);
    if (!hit) {
      if (mobCache.size > 260) mobCache.clear();
      const buf = renderMobBuffer(m.shape || 'orc', m.color || '#94a3b8', !!m.isBoss, !!m.isElite, frame & 1);
      hit = (hitFlash ? buf.whiteFlash() : buf).toCanvas();
      mobCache.set(key, hit);
    }
    return hit;
  }

  // ============================================================
  // 4. 24×24 全套精绘像素图标（装备 / 技能 / UI 功能 / 掉落）
  // ============================================================
  const iconCanvasCache = new Map();
  const iconUrlCache = new Map();

  function renderIconBuffer(kind, key, colorHex = '#d9b872', sub = '') {
    const buf = new PixelBuf(24, 24);
    const r = ramp(colorHex || '#d9b872');

    if (kind === 'slot' || kind === 'item') {
      const slot = key;
      const isGun = sub === 'carlotta' && slot === 'weapon';
      if (slot === 'weapon' && isGun) {
        // 珂莱塔精致银白红宝石手枪图标
        buf.line(6, 17, 9, 13, '#47363c', 3);
        buf.line(7, 13, 18, 6, r.sh, 4);
        buf.line(7, 12, 18, 5, r.mid, 3);
        buf.line(8, 11, 18, 5, r.hi, 1);
        buf.rect(11, 9, 3, 3, '#e11d48');
        buf.px(12, 9, '#fda4af');
        buf.px(19, 5, '#7dd3fc');
      } else if (slot === 'weapon') {
        // 传奇神兵利剑斜置图标（落霞同款斜角长剑）
        buf.line(4, 19, 8, 15, '#785a3a', 2);
        buf.line(6, 13, 10, 17, '#e2be68', 2);
        buf.line(9, 14, 19, 4, r.sh, 3);
        buf.line(9, 13, 19, 3, r.mid, 2);
        buf.line(10, 12, 19, 3, r.spec, 1);
        buf.px(8, 15, '#38bdf8');
      } else if (slot === 'armor') {
        // 战铠/礼服胸甲
        buf.poly([[6, 5], [10, 5], [12, 8], [14, 5], [18, 5], [20, 10], [17, 11], [17, 19], [7, 19], [7, 11], [4, 10]], r.mid);
        buf.rect(9, 9, 6, 8, r.sh);
        buf.line(7, 6, 17, 6, r.hi, 1);
        buf.rect(11, 9, 2, 6, '#e2be68');
      } else if (slot === 'helmet') {
        // 战盔/贵族发冠
        buf.ell(12, 12, 7, 6, r.mid, r.hi, r.sh);
        buf.rect(7, 13, 10, 5, r.sh);
        buf.rect(9, 13, 6, 2, '#0f172a');
        buf.poly([[10, 6], [12, 3], [14, 6]], '#fbbf24');
      } else if (slot === 'ring') {
        // 宝石戒指
        buf.ell(12, 14, 6, 5, '#d9b872', '#fef08a', '#926c27');
        buf.ell(12, 14, 3.3, 2.6, [0, 0, 0, 0]);
        buf.poly([[12, 5], [15, 8], [12, 11], [9, 8]], r.mid);
        buf.px(11, 7, r.spec);
      } else if (slot === 'necklace') {
        // 声痕项链
        for (let i = 0; i <= 10; i++) {
          const a = Math.PI * (0.15 + 0.7 * (i / 10));
          buf.px(12 + Math.cos(a) * 7, 7 + Math.sin(a) * 6, '#d9b872');
        }
        buf.poly([[12, 11], [15, 15], [12, 20], [9, 15]], r.mid);
        buf.px(11, 14, r.spec);
      } else {
        // 战靴
        buf.rect(7, 5, 6, 10, r.mid);
        buf.rect(7, 13, 11, 5, r.sh);
        buf.rect(8, 6, 2, 8, r.hi);
        buf.rect(7, 17, 11, 2, '#1e293b');
      }
    } else if (kind === 'ui') {
      if (key === 'bag') {
        // 落霞同款棕金像素皮包
        buf.rect(5, 8, 14, 11, '#b47438');
        buf.rect(5, 8, 14, 5, '#d6924a');
        buf.rect(6, 13, 12, 5, '#8f5524');
        buf.rect(9, 5, 6, 3, '#8f5524');
        buf.rect(10, 6, 4, 2, [0, 0, 0, 0]);
        buf.rect(10, 11, 4, 3, '#fbbf24');
      } else if (key === 'skills') {
        // 星辰棱晶
        buf.poly([[12, 3], [15, 9], [21, 12], [15, 15], [12, 21], [9, 15], [3, 12], [9, 9]], '#38bdf8');
        buf.poly([[12, 6], [14, 10], [18, 12], [14, 14], [12, 18], [10, 14], [6, 12], [10, 10]], '#e0f2fe');
      } else if (key === 'codex') {
        // 暗金威能法典
        buf.rect(5, 4, 14, 16, '#8f3f1d');
        buf.rect(7, 5, 11, 14, '#c25e28');
        buf.rect(6, 4, 2, 16, '#5c2610');
        buf.poly([[12, 8], [15, 12], [12, 16], [9, 12]], '#fbbf24');
        buf.px(12, 11, '#ffffff');
      } else if (key === 'enhance') {
        // 锻造铁锤
        buf.line(6, 18, 15, 9, '#9a683a', 2);
        buf.poly([[11, 5], [16, 4], [20, 8], [16, 12], [12, 9]], '#94a3b8');
        buf.line(13, 6, 17, 6, '#f8fafc', 1);
      } else if (key === 'maps') {
        // 世界地图卷轴
        buf.rect(4, 6, 16, 12, '#d9c398');
        buf.rect(5, 7, 14, 10, '#ebdcb8');
        buf.line(8, 14, 12, 10, '#2563eb', 1);
        buf.line(12, 10, 16, 12, '#2563eb', 1);
        buf.rect(15, 11, 2, 2, '#e11d48');
      } else if (key === 'auto') {
        // 齿轮/内挂剑
        buf.ell(12, 12, 6, 6, '#64748b', '#cbd5e1', '#334155');
        buf.ell(12, 12, 2.5, 2.5, '#0f172a');
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8;
          buf.rect(11 + Math.cos(a) * 7, 11 + Math.sin(a) * 7, 2, 2, '#94a3b8');
        }
      } else if (key === 'potion') {
        // 红药瓶
        buf.rect(10, 4, 4, 3, '#cbd5e1');
        buf.rect(9, 7, 6, 2, '#94a3b8');
        buf.ell(12, 15, 6, 6, '#e11d48', '#fb7185', '#9f1239');
        buf.px(9, 13, '#ffffff');
      } else if (key === 'gold') {
        buf.ell(9, 16, 5, 3, '#d97706', '#fbbf24', '#92400e');
        buf.ell(15, 15, 5, 3, '#f59e0b', '#fef08a', '#b45309');
        buf.ell(12, 12, 5, 3, '#fbbf24', '#ffffff', '#d97706');
      } else if (key === 'ore') {
        buf.poly([[12, 4], [18, 10], [16, 19], [8, 19], [6, 10]], '#38bdf8');
        buf.poly([[12, 6], [15, 11], [12, 17], [9, 11]], '#bae6fd');
        buf.px(11, 8, '#ffffff');
      } else if (key === 'wardrobe') {
        buf.poly([[12, 4], [18, 10], [16, 19], [8, 19], [6, 10]], '#d81e5b');
        buf.poly([[12, 6], [15, 11], [12, 17], [9, 11]], '#f8fafc');
        buf.px(12, 5, '#fbbf24');
      } else if (key === 'dodge') {
        buf.line(5, 14, 15, 8, '#5eead4', 2);
        buf.line(8, 17, 18, 11, '#38bdf8', 2);
        buf.poly([[14, 6], [20, 7], [17, 13]], '#e0f2fe');
      } else {
        buf.poly([[12, 4], [19, 12], [12, 20], [5, 12]], r.mid);
        buf.px(12, 10, r.spec);
      }
    } else if (kind === 'skill') {
      // 双职业 23 个主动技能全部独立定制 24×24 像素图标（绝不重复！）
      const sk = String(key || '');
      switch (sk) {
        // ---- 珂莱塔 11 主动技 ----
        case 'c_basic_silent': // 缄默执行：银白红宝石手枪 + 冰蓝枪口闪光
          buf.line(5, 18, 8, 13, '#3b2b33', 3);
          buf.rect(6, 9, 11, 4, '#94a3b8');
          buf.rect(6, 8, 11, 2, '#f1f5f9');
          buf.rect(9, 10, 3, 2, '#e11d48');
          buf.poly([[18, 9], [22, 7], [20, 10], [22, 13], [18, 11]], '#7dd3fc');
          break;
        case 'c_basic_courtesy': // 礼节性问候：三枚扇形冰晶飞针
          buf.line(4, 15, 17, 5, '#38bdf8', 2); buf.px(18, 4, '#ffffff');
          buf.line(4, 17, 20, 12, '#bae6fd', 2); buf.px(21, 12, '#ffffff');
          buf.line(6, 19, 19, 19, '#e11d48', 2); buf.px(20, 19, '#fda4af');
          break;
        case 'c_core_necessity': // 必要手段：交叉双枪 + 猩红星芒
          buf.line(5, 17, 17, 6, '#e2e8f0', 2);
          buf.line(19, 17, 7, 6, '#bae6fd', 2);
          buf.poly([[12, 5], [14, 10], [19, 12], [14, 14], [12, 19], [10, 14], [5, 12], [10, 10]], '#e11d48');
          buf.px(12, 12, '#ffffff');
          break;
        case 'c_core_dazzle': // 示我璀璨：漫天红白欧泊晶簇倾泻
          buf.poly([[6, 4], [9, 8], [6, 12], [3, 8]], '#38bdf8');
          buf.poly([[14, 3], [18, 8], [14, 13], [10, 8]], '#e11d48');
          buf.poly([[19, 10], [21, 14], [19, 18], [17, 14]], '#bae6fd');
          buf.poly([[9, 13], [13, 17], [9, 21], [5, 17]], '#fda4af');
          buf.px(14, 6, '#ffffff');
          buf.px(6, 7, '#ffffff');
          break;
        case 'c_core_imminent': // 末路见行：金红终幕贯通激光破晶
          buf.line(3, 19, 21, 5, '#e11d48', 5);
          buf.line(3, 19, 21, 5, '#fbbf24', 3);
          buf.line(4, 18, 20, 6, '#ffffff', 1);
          buf.poly([[16, 4], [20, 8], [16, 12], [12, 8]], '#7dd3fc');
          break;
        case 'c_mob_violence': // 暴力美学：凌空绯红缎带飞跃弧
          for (let i = 0; i < 14; i++) {
            const a = Math.PI * 1.15 - i * 0.17;
            buf.rect(12 + Math.cos(a) * 8, 14 + Math.sin(a) * 8, 2, 2, i > 9 ? '#fde047' : '#e11d48');
          }
          buf.poly([[17, 4], [21, 6], [19, 11]], '#7dd3fc');
          buf.px(9, 16, '#fda4af');
          break;
        case 'c_mob_waltz': // 切步华尔兹：冰蓝舞步旋花 + 冰玫瑰
          buf.ell(12, 12, 7, 7, '#0e4c6b', '#38bdf8', '#092d42');
          buf.ell(12, 12, 4, 4, '#bae6fd', '#ffffff', '#38bdf8');
          buf.line(4, 18, 10, 14, '#e11d48', 2);
          buf.line(14, 10, 20, 6, '#e11d48', 2);
          buf.px(12, 12, '#e11d48');
          break;
        case 'c_mast_dispersion': // 入冬叹调·晶簇引爆：绯红欧泊晶簇三重爆裂
          buf.poly([[12, 2], [15, 9], [12, 14], [9, 9]], '#e11d48');
          buf.poly([[4, 9], [9, 12], [6, 18], [2, 13]], '#38bdf8');
          buf.poly([[20, 9], [22, 13], [18, 18], [15, 12]], '#38bdf8');
          buf.poly([[12, 13], [16, 17], [12, 22], [8, 17]], '#fda4af');
          buf.px(12, 8, '#ffffff');
          buf.px(12, 16, '#ffffff');
          break;
        case 'c_mast_closing': // 莫塔里狙印·破绽：鲜红狙击十字准星锁晶
          buf.ell(12, 12, 7, 7, [0, 0, 0, 0]);
          for (let i = 0; i < 20; i++) {
            const a = (Math.PI * 2 * i) / 20;
            buf.px(12 + Math.cos(a) * 7, 12 + Math.sin(a) * 7, '#e11d48');
          }
          buf.line(12, 2, 12, 22, '#f43f5e', 1);
          buf.line(2, 12, 22, 12, '#f43f5e', 1);
          buf.poly([[12, 8], [15, 12], [12, 16], [9, 12]], '#7dd3fc');
          buf.px(12, 12, '#ffffff');
          break;
        case 'c_ult_fatal': // 新浪潮时代·致死以终：银白红宝石长狙 + 玫瑰绽放
          buf.line(3, 18, 20, 6, '#e2e8f0', 3);
          buf.line(4, 17, 20, 6, '#ffffff', 1);
          buf.rect(9, 10, 4, 3, '#e11d48');
          buf.rect(8, 7, 5, 2, '#fbbf24');
          buf.poly([[18, 4], [22, 5], [20, 9]], '#38bdf8');
          buf.ell(6, 17, 3, 3, '#e11d48', '#fda4af', '#881337');
          break;
        case 'c_ult_curtain': // 致辞·红绒终幕曲：绯红玫瑰晶弹齐射星幕
          buf.line(3, 19, 14, 7, '#e11d48', 2);
          buf.line(7, 20, 18, 6, '#38bdf8', 2);
          buf.line(11, 21, 21, 10, '#fda4af', 2);
          buf.poly([[16, 3], [20, 7], [16, 11], [12, 7]], '#e11d48');
          buf.poly([[16, 5], [18, 7], [16, 9], [14, 7]], '#ffffff');
          buf.px(6, 7, '#bae6fd'); buf.px(20, 16, '#fde047');
          break;

        // ---- 苍雷漂泊者 12 主动技 ----
        case 'basic_slash': // 弧月剑斩：青白斜月剑气
          buf.line(4, 19, 19, 4, '#0f766e', 4);
          buf.line(5, 18, 19, 4, '#5eead4', 2);
          buf.line(6, 17, 19, 4, '#ffffff', 1);
          break;
        case 'basic_spark': // 雷霆闪烁：苍蓝落雷闪电
          buf.poly([[14, 3], [7, 12], [12, 12], [9, 21], [18, 10], [13, 10]], '#38bdf8');
          buf.line(13, 5, 10, 12, '#ffffff', 1);
          break;
        case 'basic_siphon': // 噬血虹吸：猩红弯刃 + 血珠
          buf.line(5, 18, 17, 5, '#9f1239', 3);
          buf.line(6, 17, 17, 5, '#f43f5e', 2);
          buf.ell(16, 16, 4, 4, '#e11d48', '#fda4af', '#881337');
          break;
        case 'core_whirl': // 旋风半月：360° 苍青剑气回旋
          for (let i = 0; i < 18; i++) {
            const a = i * 0.34;
            buf.rect(11 + Math.cos(a) * 7, 11 + Math.sin(a) * 7, 2, 2, i > 12 ? '#ffffff' : '#5eead4');
          }
          buf.ell(12, 12, 3, 3, '#fbbf24', '#ffffff', '#b45309');
          break;
        case 'core_fire': // 烈火重斩：赤金烈焰巨刃
          buf.poly([[12, 3], [19, 11], [16, 19], [8, 19], [5, 11]], '#ea580c');
          buf.poly([[12, 6], [16, 12], [14, 18], [10, 18], [8, 12]], '#fbbf24');
          buf.line(12, 7, 12, 18, '#ffffff', 2);
          break;
        case 'core_rain': // 九霄雷雨：三道落雷齐降
          buf.ell(12, 6, 7, 3, '#475569', '#94a3b8', '#1e293b');
          buf.line(7, 9, 5, 19, '#38bdf8', 2);
          buf.line(12, 9, 12, 21, '#fde047', 2);
          buf.line(17, 9, 19, 19, '#5eead4', 2);
          break;
        case 'def_blink': // 雷影瞬步：青蓝疾影箭头
          buf.line(4, 15, 14, 9, '#0284c7', 2);
          buf.line(7, 18, 17, 12, '#5eead4', 2);
          buf.poly([[13, 5], [21, 7], [17, 15]], '#e0f2fe');
          break;
        case 'def_shout': // 苍雷战吼：鎏金护盾 + 声波环
          buf.poly([[6, 5], [18, 5], [18, 13], [12, 20], [6, 13]], '#c89b4b');
          buf.poly([[8, 7], [16, 7], [16, 12], [12, 17], [8, 12]], '#fef08a');
          buf.px(12, 11, '#38bdf8');
          break;
        case 'mast_dragon': // 苍雷青龙：东方苍龙龙头
          buf.ell(13, 13, 6, 5, '#2dd4bf', '#99f6e4', '#0f766e');
          buf.line(10, 9, 6, 4, '#fbbf24', 2);
          buf.line(14, 8, 12, 3, '#fbbf24', 2);
          buf.rect(15, 11, 2, 2, '#ffffff');
          buf.line(4, 18, 9, 15, '#5eead4', 2);
          break;
        case 'mast_field': // 鸣渊剑域：插地光剑 + 地面阵环
          buf.ell(12, 17, 8, 3, '#0e7490', '#5eead4', '#083344');
          buf.line(12, 3, 12, 17, '#e2e8f0', 2);
          buf.line(8, 8, 16, 8, '#fbbf24', 2);
          buf.px(12, 4, '#ffffff');
          break;
        case 'ult_kaitian': // 开天辟地：冲天金青圣剑光柱
          buf.rect(9, 2, 6, 18, '#d97706');
          buf.rect(10, 2, 4, 18, '#fde047');
          buf.rect(11, 2, 2, 18, '#ffffff');
          buf.line(5, 15, 19, 15, '#5eead4', 2);
          break;
        case 'ult_overdrive': // 超频解放：黄金共鸣核心爆发
          buf.poly([[12, 3], [15, 9], [21, 12], [15, 15], [12, 21], [9, 15], [3, 12], [9, 9]], '#fbbf24');
          buf.poly([[12, 6], [14, 10], [18, 12], [14, 14], [12, 18], [10, 14], [6, 12], [10, 10]], '#ffffff');
          buf.px(12, 12, '#38bdf8');
          break;
        default:
          buf.line(4, 19, 19, 4, r.sh, 4);
          buf.line(5, 18, 19, 4, r.mid, 2);
          buf.line(6, 17, 19, 4, '#ffffff', 1);
          break;
      }
    }

    buf.outline(OUTLINE);
    return buf;
  }

  function getIconCanvas(kind, key, colorHex, sub = '') {
    const ck = `${kind}|${key}|${colorHex || ''}|${sub || ''}`;
    let c = iconCanvasCache.get(ck);
    if (!c) {
      if (iconCanvasCache.size > 400) iconCanvasCache.clear();
      c = renderIconBuffer(kind, key, colorHex, sub).toCanvas();
      iconCanvasCache.set(ck, c);
    }
    return c;
  }

  function getIconDataUrl(kind, key, colorHex, sub = '') {
    const ck = `${kind}|${key}|${colorHex || ''}|${sub || ''}`;
    if (iconUrlCache.has(ck)) return iconUrlCache.get(ck);
    const c = getIconCanvas(kind, key, colorHex, sub);
    const url = c.toDataURL ? c.toDataURL('image/png') : '';
    if (url) iconUrlCache.set(ck, url);
    return url;
  }

  // ============================================================
  // 5. 48×48 全 9 图专属《鸣潮》多生态 HD-2D 像素场景引擎
  //    （今州城 / 中曲台地 / 怨鸟泽 / 虎口山脉 / 归墟港市 / 无明湾 / 乘霄山 / 拉古那 / 悲叹墓岛）
  // ============================================================
  const mapPackCache = new Map();

  const TILE_PALETTES = {
    jinzhou:   { style: 'courtyard', base: '#2c394b', mortar: '#192230', hi: '#41546d', accent: '#e5be67', detail: '#d4a246', detailSh: '#7c5d26', glow: '#ffad42', rune: '#5eead4', foliage: '#c78a26', foliageHi: '#f6d265', roof: '#1d3645', roofTrim: '#5eead4', wall: '#3b2d29', weather: 'ginkgo' },
    plains:    { style: 'meadow',    base: '#213630', mortar: '#142420', hi: '#2f4d43', accent: '#4ade80', detail: '#648f74', detailSh: '#1a2f28', glow: '#ffb347', rune: '#5eead4', foliage: '#235143', foliageHi: '#4da07b', roof: '#243a40', roofTrim: '#c8a86b', wall: '#3c312b', weather: 'pollen' },
    mire:      { style: 'swamp',     base: '#1e2c32', mortar: '#101a1e', hi: '#2c4149', accent: '#34d399', detail: '#22c55e', detailSh: '#124034', glow: '#34d399', rune: '#6ee7b7', foliage: '#1c3b38', foliageHi: '#34d399', roof: '#1d2d30', roofTrim: '#34d399', wall: '#263136', weather: 'spores' },
    mine:      { style: 'crystal',   base: '#1f2b3d', mortar: '#111826', hi: '#30435e', accent: '#38bdf8', detail: '#7dd3fc', detailSh: '#1d4d73', glow: '#38bdf8', rune: '#7dd3fc', foliage: '#1f415c', foliageHi: '#7dd3fc', roof: '#1b2b42', roofTrim: '#38bdf8', wall: '#2c3545', weather: 'frost' },
    guixu:     { style: 'asphalt',   base: '#2a2224', mortar: '#161113', hi: '#3f3235', accent: '#fb923c', detail: '#f97316', detailSh: '#7c2d12', glow: '#fb923c', rune: '#fbbf24', foliage: '#452420', foliageHi: '#fb923c', roof: '#2a1d1f', roofTrim: '#f97316', wall: '#382a29', weather: 'embers' },
    thunder:   { style: 'basalt',    base: '#212036', mortar: '#121121', hi: '#333152', accent: '#a855f7', detail: '#c084fc', detailSh: '#4c1d95', glow: '#c084fc', rune: '#a855f7', foliage: '#2d234d', foliageHi: '#c084fc', roof: '#1d1a33', roofTrim: '#c084fc', wall: '#29263d', weather: 'sparks' },
    firmament: { style: 'snowbrick', base: '#253447', mortar: '#15202e', hi: '#374c66', accent: '#7dd3fc', detail: '#d8e7f6', detailSh: '#86a2bf', glow: '#ff9d3b', rune: '#5eead4', foliage: '#264554', foliageHi: '#e2effa', roof: '#1f3045', roofTrim: '#e2effa', wall: '#3a2b27', weather: 'snow' },
    ragunna:   { style: 'marble',    base: '#2b3348', mortar: '#1a2030', hi: '#414d6b', accent: '#e11d48', detail: '#e2e8f0', detailSh: '#64748b', glow: '#fda4af', rune: '#38bdf8', foliage: '#6e1c36', foliageHi: '#fb7185', roof: '#4a1b2e', roofTrim: '#e5be67', wall: '#3b3c4f', weather: 'petals' },
    abyss:     { style: 'obsidian',  base: '#221723', mortar: '#120b14', hi: '#362338', accent: '#f43f5e', detail: '#e11d48', detailSh: '#6b122b', glow: '#f43f5e', rune: '#fbbf24', foliage: '#451426', foliageHi: '#f43f5e', roof: '#26111c', roofTrim: '#e6b35a', wall: '#2b1b26', weather: 'tacet' },
  };

  function makeBiomeTile(pal, variant, isRoad = false) {
    const W = 48, H = 48;
    const buf = new PixelBuf(W, H);

    if (isRoad) {
      // 精致中央石板大道（带边沿金/玉纹路）
      buf.rect(0, 0, W, H, pal.mortar);
      const rHi = shiftCol(pal.hi, 14, 0);
      const rMid = shiftCol(pal.base, 10, 0);
      for (let row = 0; row < 3; row++) {
        const y = row * 16;
        const off = (row % 2) * 12;
        for (let col = -1; col < 3; col++) {
          const bx = col * 24 + off;
          buf.rect(bx + 1, y + 1, 22, 14, rMid);
          buf.rect(bx + 1, y + 1, 22, 2, rHi);
          buf.rect(bx + 1, y + 13, 22, 2, pal.base);
          if ((col + row) % 2 === 0) buf.px(bx + 11, y + 7, pal.accent);
        }
      }
      return buf.toCanvas();
    }

    if (pal.style === 'meadow') {
      // 中曲台地：苍翠分层草地 + 镶嵌古石块 + 细草簇与野花
      buf.rect(0, 0, W, H, pal.base);
      for (let y = 0; y < H; y += 6) {
        for (let x = 0; x < W; x += 6) {
          const n = hash2(x, y, variant * 17 + 3);
          if (n > 0.68) buf.rect(x, y, 6, 6, pal.hi);
          else if (n < 0.22) buf.rect(x, y, 6, 6, pal.mortar);
        }
      }
      for (let i = 0; i < 12; i++) {
        const gx = Math.floor(hash2(i, variant, 31) * 42) + 3;
        const gy = Math.floor(hash2(i, variant, 57) * 42) + 3;
        buf.line(gx, gy, gx - 1, gy - 3, pal.detail, 1);
        buf.line(gx + 1, gy, gx + 2, gy - 2, pal.accent, 1);
      }
      if (variant === 1 || variant === 3) {
        // 风化古石板残片
        buf.rect(10, 16, 18, 10, pal.mortar);
        buf.rect(11, 17, 16, 8, '#3f5250');
        buf.rect(11, 17, 16, 1, '#68827e');
      }
      if (variant === 2) {
        buf.px(16, 14, '#fde047'); buf.px(32, 30, '#bae6fd'); buf.px(24, 38, '#fda4af');
      }
      return buf.toCanvas();
    }

    if (pal.style === 'swamp') {
      // 怨鸟泽：暗青苔石 + 幽绿浅滩水洼与微光孢子苔
      buf.rect(0, 0, W, H, pal.mortar);
      for (let row = 0; row < 4; row++) {
        const y = row * 12;
        const off = (row % 2) * 12;
        for (let col = -1; col < 3; col++) {
          const bx = col * 24 + off;
          const n = hash2(col + row * 5, variant, 23);
          buf.rect(bx + 1, y + 1, 22, 10, n > 0.55 ? pal.hi : pal.base);
          buf.rect(bx + 1, y + 1, 22, 1, shiftCol(pal.hi, 10, 2));
        }
      }
      if (variant === 1 || variant === 3) {
        const sx = variant === 1 ? 18 : 30;
        const sy = variant === 1 ? 22 : 30;
        buf.ell(sx, sy, 12, 6, pal.detailSh);
        buf.ell(sx, sy, 9, 4, '#1b5e4b');
        buf.line(sx - 4, sy - 1, sx + 3, sy - 1, pal.accent, 1);
      }
      if (variant === 2) {
        buf.ell(14, 34, 4, 2, pal.detail);
        buf.px(14, 33, '#a7f3d0');
        buf.ell(34, 14, 3, 2, pal.detail);
      }
      return buf.toCanvas();
    }

    if (pal.style === 'marble') {
      // 拉古那：黎那汐塔大理石菱格花砖 + 鎏金镶边
      buf.rect(0, 0, W, H, pal.mortar);
      for (let ty = 0; ty < 2; ty++) {
        for (let tx = 0; tx < 2; tx++) {
          const ox = tx * 24, oy = ty * 24;
          const light = (tx + ty) % 2 === 0;
          buf.rect(ox + 1, oy + 1, 22, 22, light ? pal.hi : pal.base);
          buf.rect(ox + 1, oy + 1, 22, 1, light ? shiftCol(pal.hi, 22, 0) : pal.hi);
          buf.rect(ox + 2, oy + 2, 20, 20, light ? pal.hi : pal.base);
          // 菱形金饰
          buf.poly([[ox + 12, oy + 7], [ox + 17, oy + 12], [ox + 12, oy + 17], [ox + 7, oy + 12]], light ? '#343f5c' : '#232a3e');
          buf.px(ox + 12, oy + 12, '#c8a86b');
        }
      }
      if (variant === 1 || variant === 3) {
        // 飘落的莫塔里红玫瑰花瓣与欧泊微晶
        buf.px(10, 14, '#e11d48'); buf.px(11, 14, '#fda4af');
        buf.px(34, 32, '#38bdf8'); buf.px(35, 31, '#e0f2fe');
      }
      return buf.toCanvas();
    }

    if (pal.style === 'asphalt' || pal.style === 'basalt' || pal.style === 'obsidian') {
      // 归墟港市 / 无明湾 / 悲叹墓岛：重型板岩/公路方砖 + 发光裂痕与能量脉纹
      buf.rect(0, 0, W, H, pal.mortar);
      const step = pal.style === 'obsidian' ? 24 : 16;
      for (let y = 0; y < H; y += step) {
        const off = ((y / step) % 2) * (step / 2);
        for (let x = -step; x < W + step; x += step) {
          const n = hash2(x, y, variant * 11 + 7);
          const col = n > 0.62 ? pal.hi : (n < 0.25 ? shiftCol(pal.base, -8, 4) : pal.base);
          buf.rect(x + off + 1, y + 1, step - 2, step - 2, col);
          buf.rect(x + off + 1, y + 1, step - 2, 1, shiftCol(pal.hi, 12, 0));
        }
      }
      if (variant === 1 || variant === 3) {
        // 发光熔火/雷蚀/无音裂痕
        buf.line(8, 12, 20, 22, pal.detailSh, 3);
        buf.line(20, 22, 36, 18, pal.detailSh, 3);
        buf.line(8, 12, 20, 22, pal.detail, 1);
        buf.line(20, 22, 36, 18, pal.accent, 1);
        buf.px(20, 22, '#ffffff');
      }
      if (variant === 2 && pal.style === 'asphalt') {
        // 斑驳公路标线
        buf.rect(20, 6, 4, 14, '#6b5b3e');
        buf.rect(20, 28, 4, 14, '#6b5b3e');
      }
      if (variant === 2 && pal.style === 'obsidian') {
        buf.poly([[24, 16], [30, 24], [24, 32], [18, 24]], pal.detailSh);
        buf.px(24, 24, '#fbbf24');
      }
      return buf.toCanvas();
    }

    // courtyard (今州城) / snowbrick (乘霄山) / crystal (虎口山脉)：高密交错青灰砖 + 生态细节
    buf.rect(0, 0, W, H, pal.mortar);
    const rowH = 12;
    for (let row = 0; row < 4; row++) {
      const y = row * rowH;
      const offset = (row % 2) * 12;
      for (let col = -1; col < 3; col++) {
        const bx = col * 24 + offset;
        const n = hash2(col + row * 7, variant, 13);
        const cBody = n > 0.65 ? pal.hi : (n < 0.25 ? shiftCol(pal.base, -10, 4) : pal.base);
        const cTop = shiftCol(pal.hi, 14, 2);
        const cBot = shiftCol(pal.base, -18, 6);
        buf.rect(bx + 1, y + 1, 22, rowH - 2, cBody);
        buf.rect(bx + 1, y + 1, 22, 1, cTop);
        buf.rect(bx + 1, y + rowH - 2, 22, 1, cBot);
        if (n > 0.45) {
          buf.px(bx + 6, y + 5, pal.mortar);
          buf.px(bx + 15, y + 7, cTop);
        }
      }
    }
    if (pal.style === 'snowbrick' && (variant === 1 || variant === 3)) {
      const sx = variant === 1 ? 14 : 32, sy = variant === 1 ? 18 : 34;
      buf.ell(sx, sy + 1, 12, 4.8, pal.detailSh);
      buf.ell(sx, sy, 10, 3.4, pal.detail);
      buf.px(sx - 3, sy - 1, '#ffffff'); buf.px(sx + 2, sy - 1, '#ffffff');
    } else if (pal.style === 'courtyard' && (variant === 1 || variant === 3)) {
      // 今州金银杏落叶与青玉地砖徽纹
      buf.px(12, 16, '#f6d265'); buf.px(13, 17, '#c78a26');
      buf.px(32, 34, '#f6d265'); buf.px(31, 35, '#e5be67');
      if (variant === 3) {
        buf.rect(20, 20, 8, 8, '#233042');
        buf.px(24, 24, '#5eead4');
      }
    } else if (pal.style === 'crystal' && (variant === 1 || variant === 3)) {
      // 虎口矿脉发光辉萤晶屑
      buf.poly([[14, 16], [19, 20], [14, 24], [9, 20]], pal.detailSh);
      buf.poly([[14, 18], [17, 20], [14, 22], [11, 20]], pal.detail);
      buf.px(14, 19, '#ffffff');
    } else if (variant === 2) {
      buf.ell(12, 34, 4, 2.5, pal.hi);
      buf.line(28, 10, 34, 15, pal.mortar, 1);
      buf.line(34, 15, 39, 14, pal.mortar, 1);
    }
    return buf.toCanvas();
  }

  function makeBeaconSprite(pal) {
    // 44×84 鸣潮标志性【中枢信标】：悬浮四芒星能量塔 + 环形石基 + 发光能量核心
    const buf = new PixelBuf(44, 84);
    const cx = 22;
    buf.ell(cx, 74, 18, 6, pal.mortar);
    buf.ell(cx, 72, 15, 5, pal.hi, pal.detail, pal.base);
    buf.rect(cx - 8, 60, 16, 12, '#243447');
    buf.rect(cx - 6, 61, 12, 10, '#3a506b');
    // 两侧弧翼支架
    buf.poly([[cx - 12, 62], [cx - 15, 34], [cx - 9, 26], [cx - 7, 58]], '#465e7d');
    buf.poly([[cx + 12, 62], [cx + 15, 34], [cx + 9, 26], [cx + 7, 58]], '#465e7d');
    buf.line(cx - 13, 36, cx - 9, 56, '#c8a86b', 1);
    buf.line(cx + 13, 36, cx + 9, 56, '#c8a86b', 1);
    // 悬浮能量核心菱晶
    buf.poly([[cx, 8], [cx + 9, 28], [cx, 48], [cx - 9, 28]], pal.rune);
    buf.poly([[cx, 13], [cx + 6, 28], [cx, 43], [cx - 6, 28]], '#e0f2fe');
    buf.poly([[cx, 19], [cx + 3, 28], [cx, 37], [cx - 3, 28]], '#ffffff');
    // 顶部星芒环
    buf.line(cx - 12, 18, cx + 12, 18, '#fde68a', 1);
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function makeCrystalClusterSprite(pal) {
    // 44×52 生态晶簇 / 熔火晶石 / 荧光巨菇 / 玫瑰晶丛
    const buf = new PixelBuf(44, 52);
    const cx = 22;
    buf.ell(cx, 44, 15, 5, pal.mortar);
    buf.ell(cx, 42, 13, 4, pal.base);
    // 三支错落立体晶柱
    const spires = [
      { dx: -10, h: 24, w: 6, col: pal.detailSh, hi: pal.detail },
      { dx: 9,   h: 22, w: 6, col: pal.detailSh, hi: pal.accent },
      { dx: 0,   h: 34, w: 8, col: pal.accent,   hi: '#ffffff' },
    ];
    for (const s of spires) {
      const bx = cx + s.dx;
      buf.poly([[bx - s.w, 42], [bx - s.w * 0.6, 42 - s.h * 0.72], [bx, 42 - s.h], [bx + s.w * 0.6, 42 - s.h * 0.72], [bx + s.w, 42]], s.col);
      buf.poly([[bx - s.w * 0.5, 40], [bx, 42 - s.h + 2], [bx + s.w * 0.15, 40]], s.hi);
    }
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function makeHouseSprite(pal) {
    // 144×96 生态定制建筑（今州琉璃瓦阁 / 乘霄初雪古屋 / 拉古那彩窗歌剧亭 / 归墟残垣）
    const W = 144, H = 96;
    const buf = new PixelBuf(W, H);
    const isSnow = pal.style === 'snowbrick';
    const isRagunna = pal.style === 'marble';
    const winTop = isRagunna ? '#fda4af' : (pal.style === 'mire' ? '#6ee7b7' : '#ffd266');
    const winBot = isRagunna ? '#38bdf8' : (pal.style === 'mire' ? '#059669' : '#ff8c24');

    buf.rect(10, 46, 124, 44, '#1b181d');
    buf.rect(12, 48, 120, 40, pal.wall);
    for (const x of [14, 46, 94, 126]) {
      buf.rect(x, 46, 5, 42, isRagunna ? '#cbd5e1' : '#4a3329');
      buf.rect(x + 1, 46, 1, 42, isRagunna ? '#ffffff' : '#694a3b');
    }
    buf.rect(10, 86, 124, 5, pal.hi);
    buf.rect(10, 86, 124, 2, isSnow ? pal.detail : pal.roofTrim);

    for (const wx of [22, 102]) {
      buf.rect(wx - 1, 56, 20, 18, '#1b1414');
      buf.gradRect(wx, 57, 18, 16, winTop, winBot);
      buf.line(wx + 6, 57, wx + 6, 72, '#3b241d', 1);
      buf.line(wx + 12, 57, wx + 12, 72, '#3b241d', 1);
      buf.line(wx, 62, wx + 17, 62, '#3b241d', 1);
      buf.line(wx, 68, wx + 17, 68, '#3b241d', 1);
    }
    buf.rect(58, 54, 28, 32, '#23191b');
    buf.rect(60, 56, 11, 29, '#3d2c28');
    buf.rect(73, 56, 11, 29, '#3d2c28');
    buf.px(69, 70, '#e5be67'); buf.px(75, 70, '#e5be67');

    // 飞檐屋顶
    buf.poly([[2, 48], [16, 14], [128, 14], [142, 48]], pal.roof);
    for (let y = 18; y < 46; y += 6) {
      buf.line(14 - (y - 18) * 0.3, y, 130 + (y - 18) * 0.3, y, pal.mortar, 1);
      for (let x = 18; x < 126; x += 8) {
        buf.rect(x, y + 1, 6, 4, shiftCol(pal.roof, 18, 2));
        buf.px(x + 1, y + 1, shiftCol(pal.roof, 34, 0));
      }
    }
    buf.rect(14, 12, 116, 4, pal.roofTrim);
    buf.rect(14, 12, 116, 1, '#ffffff');
    if (isSnow) {
      for (let x = 6; x < 138; x += 10) {
        const h = 4 + Math.floor(hash2(x, 1, 7) * 5);
        buf.rect(x, 44, 8, h, pal.detail);
        buf.rect(x, 44, 8, 2, '#ffffff');
      }
    } else {
      buf.rect(4, 46, 136, 3, pal.roofTrim);
    }
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function makePineSprite(pal) {
    // 48×64 生态树木（今州金银杏 / 乘霄雪松 / 中曲青松 / 拉古那绯红蔷薇树 / 怨鸟泽荧光古木）
    const W = 48, H = 64;
    const buf = new PixelBuf(W, H);
    const cx = 24;
    buf.rect(cx - 3, 45, 6, 14, '#4a3329');
    buf.rect(cx - 2, 45, 2, 14, '#694a3b');
    buf.ell(cx, 58, 11, 3.5, pal.mortar);
    buf.ell(cx, 57, 9, 2.5, pal.style === 'snowbrick' ? pal.detail : pal.hi);

    if (pal.style === 'courtyard' || pal.style === 'marble' || pal.style === 'swamp') {
      // 丰茂圆冠银杏/蔷薇/荧光古树
      buf.ell(cx, 30, 17, 15, pal.foliage);
      buf.ell(cx - 7, 25, 11, 10, pal.foliage);
      buf.ell(cx + 8, 26, 10, 9, pal.foliage);
      buf.ell(cx - 4, 21, 11, 8, pal.foliageHi);
      buf.ell(cx + 6, 22, 8, 7, pal.foliageHi);
      buf.px(cx - 6, 18, '#ffffff'); buf.px(cx + 5, 19, '#ffffff');
    } else {
      // 4 层针叶松冠（带雪帽或晶光）
      const tiers = [
        { y: 48, w: 19, h: 15 }, { y: 37, w: 16, h: 14 },
        { y: 26, w: 13, h: 13 }, { y: 16, w: 9,  h: 12 },
      ];
      for (const tr of tiers) {
        buf.poly([[cx - tr.w, tr.y], [cx, tr.y - tr.h], [cx + tr.w, tr.y]], pal.foliage);
        buf.poly([[cx - tr.w + 3, tr.y - 3], [cx, tr.y - tr.h], [cx + tr.w - 3, tr.y - 3]], pal.foliageHi);
        buf.line(cx - tr.w + 6, tr.y - 6, cx, tr.y - tr.h + 1, '#ffffff', 1);
      }
    }
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function makeLanternPostSprite(pal) {
    // 32×52 生态灯柱（今州红金宫灯 / 乘霄暖灯 / 拉古那彩灯 / 归墟路灯 / 怨鸟泽灵灯）
    const buf = new PixelBuf(32, 52);
    buf.ell(12, 47, 7, 2.8, pal.mortar);
    buf.ell(12, 46, 5.5, 2, pal.hi);
    buf.rect(10, 14, 4, 32, pal.style === 'marble' ? '#cbd5e1' : '#4a3329');
    buf.rect(11, 14, 1, 32, pal.style === 'marble' ? '#ffffff' : '#6d4c3d');
    buf.rect(8, 13, 17, 3, '#5c3f31');
    buf.rect(9, 12, 15, 2, pal.roofTrim);
    buf.line(21, 16, 21, 20, '#94a3b8', 1);
    buf.rect(18, 20, 7, 2, '#3b2419');
    buf.rect(17, 22, 9, 10, pal.glow);
    buf.rect(19, 23, 5, 8, '#fff3c4');
    buf.rect(20, 25, 3, 4, '#ffffff');
    buf.rect(18, 32, 7, 2, '#3b2419');
    buf.line(21, 34, 21, 37, pal.accent, 1);
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function makeFenceSprite(pal) {
    const buf = new PixelBuf(52, 28);
    const isStone = pal.style === 'marble' || pal.style === 'courtyard' || pal.style === 'obsidian';
    const cMain = isStone ? '#64748b' : '#5a3d30';
    const cHi = isStone ? '#cbd5e1' : '#87604c';
    buf.rect(3, 11, 46, 4, cMain);
    buf.rect(3, 18, 46, 3, pal.mortar);
    for (const x of [6, 23, 40]) {
      buf.rect(x, 7, 6, 17, cMain);
      buf.rect(x + 1, 7, 2, 16, cHi);
      buf.rect(x, 6, 6, 3, pal.style === 'snowbrick' ? pal.detail : pal.roofTrim);
    }
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function makeRunePillarSprite(pal) {
    // 36×76 鸣潮声痕符文方碑（Boss 战区守护柱）
    const buf = new PixelBuf(36, 76);
    buf.ell(18, 70, 14, 4, pal.mortar);
    buf.rect(6, 62, 24, 8, pal.hi);
    buf.rect(7, 62, 22, 2, pal.roofTrim);
    buf.rect(10, 12, 16, 50, pal.base);
    buf.rect(11, 12, 5, 50, pal.hi);
    buf.rect(22, 12, 4, 50, pal.mortar);
    buf.rect(7, 8, 22, 5, pal.hi);
    buf.rect(8, 6, 20, 3, pal.roofTrim);
    buf.rect(10, 6, 16, 1, '#ffffff');
    // 鸣潮四芒星 + 折纹共鸣符
    for (const ry of [24, 36, 48]) {
      buf.line(18, ry, 14, ry + 4, pal.rune, 2);
      buf.line(18, ry, 22, ry + 4, pal.rune, 2);
      buf.px(18, ry, '#ffffff');
    }
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function makeSignpostSprite(pal) {
    const buf = new PixelBuf(32, 36);
    buf.ell(16, 32, 6, 2.2, pal.mortar);
    buf.rect(14, 16, 4, 16, '#4f3528');
    buf.poly([[6, 8], [22, 8], [27, 13], [22, 18], [6, 18]], '#6e4c3a');
    buf.line(7, 9, 22, 9, pal.roofTrim, 1);
    buf.line(11, 13, 21, 13, '#fde68a', 1);
    buf.px(19, 12, '#fde68a'); buf.px(19, 14, '#fde68a');
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function makeGateSprite(pal) {
    // 116×82 今州/拉古那生态牌坊大门
    const buf = new PixelBuf(116, 82);
    for (const x of [16, 90]) {
      buf.rect(x, 22, 10, 54, pal.style === 'marble' ? '#94a3b8' : '#4e3429');
      buf.rect(x + 2, 22, 2, 54, pal.style === 'marble' ? '#f8fafc' : '#735040');
      buf.ell(x + 5, 76, 9, 3.2, pal.roofTrim);
    }
    buf.rect(10, 20, 96, 8, pal.wall);
    buf.poly([[4, 22], [14, 6], [102, 6], [112, 22]], pal.roof);
    buf.rect(12, 5, 92, 4, pal.roofTrim);
    buf.rect(14, 5, 88, 2, '#ffffff');
    buf.rect(42, 18, 32, 12, '#1a2332');
    buf.rect(43, 19, 30, 10, '#2a374b');
    buf.rect(46, 23, 24, 2, '#e2be68');
    for (const lx of [28, 82]) {
      buf.rect(lx, 30, 8, 11, pal.glow);
      buf.rect(lx + 2, 32, 4, 7, '#fff3c4');
      buf.px(lx + 3, 34, '#ffffff');
      buf.rect(lx + 1, 28, 6, 2, '#3b2419');
      buf.rect(lx + 1, 41, 6, 2, '#3b2419');
    }
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function makeBossStoneSprite(pal) {
    const buf = new PixelBuf(20, 14);
    buf.ell(10, 7, 8, 5, pal.mortar);
    buf.ell(10, 6, 7, 4, pal.hi, pal.detail, pal.base);
    buf.outline(OUTLINE);
    return buf.toCanvas();
  }

  function buildMapProps(map, pal) {
    const props = [];
    const W = map.width, H = map.height;
    const cx = Math.round(W * 0.5);
    const cy = map.safe ? Math.round(H * 0.5) : Math.round(H * 0.24);

    if (map.safe) {
      // 今州城主广场：中央鸣潮中枢信标 + 四周琉璃瓦阁 + 牌坊 + 宫灯 + 银杏林
      props.push({ kind: 'beacon', x: cx, y: cy - 38, runeLight: true });
      props.push({ kind: 'gate', x: cx, y: 120, light: true, lightOffsets: [[-30, -8], [30, -8]] });
      props.push({ kind: 'house', x: cx - 320, y: 155, light: true, lightOffsets: [[-48, 8], [48, 8]] });
      props.push({ kind: 'house', x: cx + 320, y: 155, light: true, lightOffsets: [[-48, 8], [48, 8]] });
      props.push({ kind: 'house', x: cx - 340, y: H - 115, light: true, lightOffsets: [[-48, 8], [48, 8]] });
      props.push({ kind: 'house', x: cx + 340, y: H - 115, light: true, lightOffsets: [[-48, 8], [48, 8]] });
      props.push({ kind: 'signpost', x: cx + 215, y: cy - 20 });
      for (let fx = 140; fx < W - 140; fx += 96) {
        if (Math.abs(fx - cx) > 130) {
          props.push({ kind: 'fence', x: fx, y: 245 });
          props.push({ kind: 'fence', x: fx, y: H - 220 });
        }
      }
      for (const [lx, ly] of [[cx - 210, cy - 150], [cx + 210, cy - 150], [cx - 210, cy + 160], [cx + 210, cy + 160]]) {
        props.push({ kind: 'lantern', x: lx, y: ly, light: true, lightOffsets: [[8, -14]] });
      }
      for (let i = 0; i < 26; i++) {
        const px = i < 13 ? (72 + (i % 2) * 56) : (W - 72 - (i % 2) * 56);
        const py = 95 + (i % 13) * 70;
        props.push({ kind: 'pine', x: px, y: py });
      }
    } else {
      // 全 8 张战斗图统一达到标杆级高密度生态布景！
      // 1. Boss 领主区域：双高耸声痕符文石柱 + 侧翼晶簇
      props.push({ kind: 'rune_pillar', x: cx - 165, y: cy - 42, runeLight: true });
      props.push({ kind: 'rune_pillar', x: cx + 165, y: cy - 42, runeLight: true });
      props.push({ kind: 'crystal_cluster', x: cx - 245, y: cy + 25, runeLight: true });
      props.push({ kind: 'crystal_cluster', x: cx + 245, y: cy + 25, runeLight: true });

      // 2. 南侧安全入口据点（信标 + 牌坊/楼阁 + 围栏 + 路标）
      props.push({ kind: 'beacon', x: cx - 135, y: H - 175, runeLight: true });
      props.push({ kind: 'gate', x: cx, y: H - 120, light: true, lightOffsets: [[-30, -8], [30, -8]] });
      props.push({ kind: 'house', x: 270, y: H - 110, light: true, lightOffsets: [[-48, 8], [48, 8]] });
      props.push({ kind: 'house', x: W - 270, y: H - 110, light: true, lightOffsets: [[-48, 8], [48, 8]] });
      props.push({ kind: 'signpost', x: cx + 175, y: Math.round(H * 0.56) });
      for (let fx = 160; fx < W - 160; fx += 140) {
        if (Math.abs(fx - cx) > 175) props.push({ kind: 'fence', x: fx, y: H - 235 });
      }

      // 3. 中部战场生态地标：暖灯柱 + 发光晶簇/遗迹柱（形成高低层次但绝不卡住走位）
      const lPts = [
        [cx - 260, cy + 95], [cx + 260, cy + 95],
        [W * 0.24, H * 0.48], [W * 0.76, H * 0.48],
        [W * 0.28, H * 0.74], [W * 0.72, H * 0.74],
      ];
      for (const [lx, ly] of lPts) {
        props.push({ kind: 'lantern', x: Math.round(lx), y: Math.round(ly), light: true, lightOffsets: [[8, -14]] });
      }
      const cPts = [
        [W * 0.17, H * 0.30], [W * 0.83, H * 0.30],
        [W * 0.16, H * 0.62], [W * 0.84, H * 0.62],
        [cx - 320, H * 0.56], [cx + 320, H * 0.56],
      ];
      for (const [kx, ky] of cPts) {
        props.push({ kind: 'crystal_cluster', x: Math.round(kx), y: Math.round(ky), runeLight: true });
      }

      // 4. 地图四周高密度生态林带/晶柱群环抱
      const isTreeBiome = ['plains', 'mire', 'firmament', 'ragunna'].includes(pal.style);
      const borderKind = isTreeBiome ? 'pine' : 'rune_pillar';
      const altKind = isTreeBiome ? 'crystal_cluster' : 'pine';
      const step = isTreeBiome ? 88 : 135;
      let bi = 0;
      for (let y = 95; y < H - 105; y += step) {
        const useAlt = (bi++ % 3 === 2);
        const k = useAlt ? altKind : borderKind;
        props.push({ kind: k, x: 62 + Math.round(hash2(y, 1, map.index + 1) * 38), y, runeLight: k !== 'pine' });
        props.push({ kind: k, x: W - 62 - Math.round(hash2(y, 2, map.index + 1) * 38), y, runeLight: k !== 'pine' });
      }
      for (let x = 150; x < W - 150; x += 120) {
        if (Math.abs(x - cx) > 230) {
          props.push({ kind: borderKind, x: Math.round(x), y: 74, runeLight: borderKind !== 'pine' });
        }
      }
    }
    return props.sort((a, b) => a.y - b.y);
  }

  function getMapThemePack(map) {
    const tileKey = (map && map.theme && map.theme.tile) || 'plains';
    const cacheKey = `${map.id}|${tileKey}`;
    if (mapPackCache.has(cacheKey)) return mapPackCache.get(cacheKey);
    const pal = TILE_PALETTES[tileKey] || TILE_PALETTES.plains;
    const pack = {
      pal,
      tiles: [0, 1, 2, 3].map(v => makeBiomeTile(pal, v, false)),
      roadTile: makeBiomeTile(pal, 0, true),
      sprites: {
        beacon: makeBeaconSprite(pal),
        crystal_cluster: makeCrystalClusterSprite(pal),
        house: makeHouseSprite(pal),
        gate: makeGateSprite(pal),
        pine: makePineSprite(pal),
        lantern: makeLanternPostSprite(pal),
        fence: makeFenceSprite(pal),
        rune_pillar: makeRunePillarSprite(pal),
        signpost: makeSignpostSprite(pal),
        boss_stone: makeBossStoneSprite(pal),
      },
      props: buildMapProps(map, pal),
    };
    mapPackCache.set(cacheKey, pack);
    return pack;
  }

  global.PIXEL_ART = {
    HERO_W,
    HERO_H,
    CAPE_PALETTES,
    getHeroSprite,
    getHeroPortraitDataUrl,
    getCompanionSprite,
    getMobSprite,
    getIconCanvas,
    getIconDataUrl,
    getMapThemePack,
    hash2,
  };
})(window);
