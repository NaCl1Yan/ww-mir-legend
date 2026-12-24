// ============================================================
// 鸣潮·传奇：鸣渊共鸣 v5.2 — 二次元手绘质感 2.5D 场景与地标引擎 (WorldArt)
// 特性：
//   1. 512×512 四阶周期平滑 FBM 手绘水彩地表 + 精细各生态纹理（草叶/银杏/威尼斯大理石/玉雪石阶）
//   2. 城邦仪式大道（今州玉砌大道 / 拉古那绯金大理石长廊）+ 荒野风化嵌入踏石小径
//   3. 256~320px 柔边手绘 2.5D 树冠/飞檐宫灯/威尼斯铁艺灯/声骸晶簇/雕纹石碑/自然植物贴花
//   4. 严格避开大道与祭坛核心的自然生态群落布景，手机竖屏任意视角皆成画
// ============================================================
(function (global) {
  'use strict';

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
          imageSmoothingEnabled: true,
          createImageData(iw, ih) { return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }; },
          putImageData() {}, clearRect() {}, drawImage() {}, fillRect() {}, strokeRect() {},
          save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
          beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {},
          quadraticCurveTo() {}, bezierCurveTo() {}, rect() {}, roundRect() {}, clip() {},
          fill() {}, stroke() {}, setLineDash() {},
          createLinearGradient() { return { addColorStop() {} }; },
          createRadialGradient() { return { addColorStop() {} }; },
        };
      },
    };
  }

  function hash2(x, y, seed = 1) {
    let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function smoothstep(t) { return t * t * (3 - 2 * t); }

  function tileNoise(u, v, period, seed) {
    const fx = u * period, fy = v * period;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = smoothstep(fx - x0), ty = smoothstep(fy - y0);
    const ix0 = ((x0 % period) + period) % period;
    const iy0 = ((y0 % period) + period) % period;
    const ix1 = (ix0 + 1) % period;
    const iy1 = (iy0 + 1) % period;
    const a = hash2(ix0, iy0, seed);
    const b = hash2(ix1, iy0, seed);
    const c = hash2(ix0, iy1, seed);
    const d = hash2(ix1, iy1, seed);
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }

  function tileFbm(u, v, seed) {
    return (
      tileNoise(u, v, 4, seed) * 0.50 +
      tileNoise(u, v, 8, seed + 17) * 0.28 +
      tileNoise(u, v, 16, seed + 41) * 0.14 +
      tileNoise(u, v, 32, seed + 79) * 0.08
    );
  }

  function hexRgb(hex) {
    const h = String(hex || '#1e293b').replace('#', '');
    const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function lerpRgb(c1, c2, t) {
    return [
      Math.round(c1[0] + (c2[0] - c1[0]) * t),
      Math.round(c1[1] + (c2[1] - c1[1]) * t),
      Math.round(c1[2] + (c2[2] - c1[2]) * t),
    ];
  }

  // 9 大《鸣潮》生态美学调色板（克制高质感手绘明暗层次，烘托角色与残象轮廓！）
  const BIOMES = {
    jinzhou: {
      style: 'courtyard', roadMode: 'avenue', weather: 'ginkgo', culture: 'huanglong',
      groundA: '#263342', groundB: '#324255', groundC: '#1c2633',
      roadStone: '#3a4c60', roadHi: '#536a82', roadEdge: '#1a2430', avenueTint: 'rgba(94, 234, 212, 0.07)',
      accent: '#e5be67', rune: '#5eead4', glow: '#ffb44c',
      foliageDark: '#855314', foliageMid: '#ca8a24', foliageHi: '#fce082',
      roofDark: '#172c38', roofMid: '#244659', roofTrim: '#6ee7d8',
      treeStyle: 'ginkgo', lightTint: 'rgba(255, 214, 138, 0.08)',
    },
    plains: {
      style: 'meadow', roadMode: 'stepping', weather: 'pollen', culture: 'huanglong',
      groundA: '#20372f', groundB: '#2d4b3f', groundC: '#172923',
      roadStone: '#4b5755', roadHi: '#687874', roadEdge: '#1f2e29',
      accent: '#5eead4', rune: '#5eead4', glow: '#ffbc5e',
      foliageDark: '#15382e', foliageMid: '#265c4a', foliageHi: '#52ad87',
      roofDark: '#1d3038', roofMid: '#2d4952', roofTrim: '#d9b872',
      treeStyle: 'pine', lightTint: 'rgba(182, 245, 214, 0.065)',
    },
    mire: {
      style: 'swamp', roadMode: 'stepping', weather: 'spores', culture: 'huanglong',
      groundA: '#19282e', groundB: '#233b42', groundC: '#111d22',
      roadStone: '#35484f', roadHi: '#4e676e', roadEdge: '#121f24',
      accent: '#34d399', rune: '#6ee7b7', glow: '#4ade80',
      foliageDark: '#112f2d', foliageMid: '#1f524a', foliageHi: '#45bd90',
      roofDark: '#16262a', roofMid: '#233b3f', roofTrim: '#4ade80',
      treeStyle: 'willow', lightTint: 'rgba(52, 211, 153, 0.07)',
    },
    mine: {
      style: 'crystal', roadMode: 'stepping', weather: 'frost', culture: 'huanglong',
      groundA: '#1b2738', groundB: '#273a54', groundC: '#121b29',
      roadStone: '#364a66', roadHi: '#547299', roadEdge: '#131d2c',
      accent: '#38bdf8', rune: '#7dd3fc', glow: '#38bdf8',
      foliageDark: '#18344c', foliageMid: '#27577a', foliageHi: '#7dd3fc',
      roofDark: '#15243b', roofMid: '#223a5c', roofTrim: '#7dd3fc',
      treeStyle: 'pine', lightTint: 'rgba(56, 189, 248, 0.07)',
    },
    guixu: {
      style: 'asphalt', roadMode: 'stepping', weather: 'embers', culture: 'huanglong',
      groundA: '#271f22', groundB: '#382b2e', groundC: '#191315',
      roadStone: '#403437', roadHi: '#5c4d50', roadEdge: '#1a1214',
      accent: '#fb923c', rune: '#fbbf24', glow: '#fb923c',
      foliageDark: '#381e1a', foliageMid: '#592d25', foliageHi: '#ea580c',
      roofDark: '#26191b', roofMid: '#3d282b', roofTrim: '#fb923c',
      treeStyle: 'dead', lightTint: 'rgba(251, 146, 60, 0.08)',
    },
    thunder: {
      style: 'basalt', roadMode: 'stepping', weather: 'sparks', culture: 'huanglong',
      groundA: '#1e1c33', groundB: '#2b294a', groundC: '#131224',
      roadStone: '#363459', roadHi: '#524f80', roadEdge: '#141326',
      accent: '#c084fc', rune: '#a855f7', glow: '#c084fc',
      foliageDark: '#241c40', foliageMid: '#3a2c66', foliageHi: '#a855f7',
      roofDark: '#1a1730', roofMid: '#2b264d', roofTrim: '#c084fc',
      treeStyle: 'dead', lightTint: 'rgba(168, 85, 247, 0.08)',
    },
    firmament: {
      style: 'snow', roadMode: 'stepping', weather: 'snow', culture: 'huanglong',
      groundA: '#2a3d52', groundB: '#3b546e', groundC: '#1d2c3d',
      roadStone: '#48607a', roadHi: '#6e8cae', roadEdge: '#1d2a3a',
      accent: '#7dd3fc', rune: '#5eead4', glow: '#ffbe55',
      foliageDark: '#1d3c4c', foliageMid: '#316278', foliageHi: '#eef6ff',
      roofDark: '#1e3045', roofMid: '#2e4a66', roofTrim: '#f1f8ff',
      treeStyle: 'snowpine', lightTint: 'rgba(205, 236, 255, 0.085)',
    },
    ragunna: {
      style: 'marble', roadMode: 'avenue', weather: 'petals', culture: 'rinascita',
      groundA: '#22283d', groundB: '#303954', groundC: '#171c2c',
      roadStone: '#3c4561', roadHi: '#5c698c', roadEdge: '#191e2e', avenueTint: 'rgba(190, 24, 68, 0.16)',
      accent: '#e11d48', rune: '#38bdf8', glow: '#fda4af',
      foliageDark: '#1c2b33', foliageMid: '#2c474f', foliageHi: '#fb7185',
      roofDark: '#3f1729', roofMid: '#682442', roofTrim: '#e5be67',
      treeStyle: 'cypress_rose', lightTint: 'rgba(253, 184, 198, 0.08)',
    },
    abyss: {
      style: 'obsidian', roadMode: 'stepping', weather: 'tacet', culture: 'rinascita',
      groundA: '#1d1421', groundB: '#2e1f33', groundC: '#120b15',
      roadStone: '#35243b', roadHi: '#523859', roadEdge: '#130b16',
      accent: '#f43f5e', rune: '#fbbf24', glow: '#f43f5e',
      foliageDark: '#361121', foliageMid: '#5c1b35', foliageHi: '#f43f5e',
      roofDark: '#210f1a', roofMid: '#38192b', roofTrim: '#e6b35a',
      treeStyle: 'dead', lightTint: 'rgba(244, 63, 94, 0.08)',
    },
  };

  // ============================================================
  // 1. 512×512 高精细无缝手绘水彩地表贴图
  // ============================================================
  function buildSeamlessGround(biome, seed = 1) {
    const S = 512;
    const c = makeCanvas(S, S);
    if (c._headless) return c;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S);
    const data = img.data;

    const cA = hexRgb(biome.groundA);
    const cB = hexRgb(biome.groundB);
    const cC = hexRgb(biome.groundC);

    const step = 2;
    const gridN = S / step;
    const fbmGrid = new Float32Array(gridN * gridN);
    for (let gy = 0; gy < gridN; gy++) {
      const v = gy / gridN;
      for (let gx = 0; gx < gridN; gx++) {
        fbmGrid[gy * gridN + gx] = tileFbm(gx / gridN, v, seed);
      }
    }
    for (let y = 0; y < S; y++) {
      const gy0 = (y >> 1), gy1 = (gy0 + 1) % gridN, fy = (y & 1) * 0.5;
      for (let x = 0; x < S; x++) {
        const gx0 = (x >> 1), gx1 = (gx0 + 1) % gridN, fx = (x & 1) * 0.5;
        const n00 = fbmGrid[gy0 * gridN + gx0], n10 = fbmGrid[gy0 * gridN + gx1];
        const n01 = fbmGrid[gy1 * gridN + gx0], n11 = fbmGrid[gy1 * gridN + gx1];
        const n = (n00 * (1 - fx) + n10 * fx) * (1 - fy) + (n01 * (1 - fx) + n11 * fx) * fy;
        const grain = (hash2(x, y, seed + 3) - 0.5) * 0.028;
        const t = Math.max(0, Math.min(1, n + grain));
        const rgb = t < 0.5 ? lerpRgb(cC, cA, t * 2) : lerpRgb(cA, cB, (t - 0.5) * 2);
        const idx = (y * S + x) * 4;
        data[idx] = rgb[0]; data[idx + 1] = rgb[1]; data[idx + 2] = rgb[2]; data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const drawWrapped = (fn) => {
      for (const ox of [-S, 0, S]) {
        for (const oy of [-S, 0, S]) {
          ctx.save();
          ctx.translate(ox, oy);
          fn();
          ctx.restore();
        }
      }
    };

    // 水彩晕染大色块（斑驳阳光与幽影）
    for (let i = 0; i < 26; i++) {
      const px = hash2(i, 1, seed) * S;
      const py = hash2(i, 2, seed) * S;
      const rx = 46 + hash2(i, 3, seed) * 76;
      const ry = rx * (0.52 + hash2(i, 4, seed) * 0.38);
      const bright = hash2(i, 5, seed) > 0.46;
      drawWrapped(() => {
        const g = ctx.createRadialGradient(px, py, 2, px, py, rx);
        g.addColorStop(0, bright ? 'rgba(255,255,240,0.055)' : 'rgba(5,10,18,0.11)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    if (biome.style === 'meadow') {
      // 中曲台地：柔和暖苔光斑 + 自然风吹斜草簇（有疏密、轻盈笔触，绝非呆板重复 V 字！）+ 零星细野花
      for (let i = 0; i < 12; i++) {
        const mx = hash2(i, 8, seed) * S, my = hash2(i, 9, seed) * S;
        const r = 34 + hash2(i, 10, seed) * 46;
        drawWrapped(() => {
          const mg = ctx.createRadialGradient(mx, my, 4, mx, my, r);
          mg.addColorStop(0, 'rgba(84, 146, 108, 0.14)');
          mg.addColorStop(0.65, 'rgba(46, 92, 68, 0.06)');
          mg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = mg;
          ctx.beginPath(); ctx.ellipse(mx, my, r, r * 0.65, 0.2, 0, Math.PI * 2); ctx.fill();
        });
      }
      // 柔和自然群落草叶（按团簇聚集，轻风斜拂）
      for (let cl = 0; cl < 28; cl++) {
        const cx0 = hash2(cl, 20, seed) * S, cy0 = hash2(cl, 21, seed) * S;
        const subCount = 2 + Math.floor(hash2(cl, 22, seed) * 3);
        for (let s = 0; s < subCount; s++) {
          const gx = cx0 + (hash2(cl * 7 + s, 23, seed) - 0.5) * 38;
          const gy = cy0 + (hash2(cl * 7 + s, 24, seed) - 0.5) * 26;
          const blades = 3 + Math.floor(hash2(cl * 7 + s, 25, seed) * 3);
          const wind = 3.2 + (hash2(cl, 26, seed) - 0.5) * 2.5;
          drawWrapped(() => {
            ctx.fillStyle = 'rgba(8, 20, 16, 0.22)';
            ctx.beginPath(); ctx.ellipse(gx + 1, gy + 1.5, 6.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
            for (let b = 0; b < blades; b++) {
              const bx = gx + (b - (blades - 1) * 0.5) * 2.6;
              const bh = 6 + hash2(cl * 13 + b, 27, seed) * 7.5;
              const lean = wind + (b - (blades - 1) * 0.5) * 2.4;
              ctx.strokeStyle = b % 2 === 0 ? 'rgba(72, 134, 104, 0.44)' : 'rgba(116, 184, 144, 0.36)';
              ctx.lineWidth = 1.25;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(bx, gy);
              ctx.quadraticCurveTo(bx + lean * 0.45, gy - bh * 0.55, bx + lean, gy - bh);
              ctx.stroke();
            }
          });
        }
      }
      // 精致柔光小野花（极小点缀，增强油画感）
      const flCols = ['#fef08a', '#bae6fd', '#fbcfe8', '#d9f99d'];
      for (let i = 0; i < 34; i++) {
        const fx = hash2(i, 30, seed) * S, fy = hash2(i, 31, seed) * S;
        const col = flCols[i % flCols.length];
        drawWrapped(() => {
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.58;
          ctx.beginPath(); ctx.arc(fx, fy, 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 0.32;
          ctx.beginPath(); ctx.arc(fx + 3.2, fy - 1.8, 1.1, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        });
      }
    } else if (biome.style === 'courtyard' || biome.style === 'marble' || biome.style === 'obsidian') {
      const isMarble = biome.style === 'marble';
      const isObs = biome.style === 'obsidian';
      const tileW = 64, tileH = 64;
      for (let row = 0; row < S / tileH; row++) {
        for (let col = 0; col < S / tileW; col++) {
          const x = col * tileW + (isMarble ? 0 : (row % 2) * 32) - (isMarble ? 0 : 16);
          const y = row * tileH;
          const v = hash2(col, row, seed + 50);
          const drawSlab = (ox) => {
            const sx = x + ox;
            const lightCell = isMarble ? ((col + row) % 2 === 0) : (v > 0.52);
            ctx.fillStyle = lightCell
              ? (isMarble ? 'rgba(226, 232, 248, 0.065)' : 'rgba(255,255,255,0.045)')
              : 'rgba(6,10,18,0.13)';
            ctx.fillRect(sx + 1.5, y + 1.5, tileW - 3, tileH - 3);

            // 精致大理石/青石纹脉
            if (isMarble) {
              ctx.strokeStyle = 'rgba(241, 245, 255, 0.045)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(sx + 6 + v * 14, y + 8);
              ctx.quadraticCurveTo(sx + 34, y + 30 + (v - 0.5) * 18, sx + tileW - 8, y + tileH - 10);
              ctx.stroke();
            }

            ctx.strokeStyle = isMarble ? 'rgba(214, 178, 112, 0.24)' : (isObs ? 'rgba(244, 63, 94, 0.16)' : 'rgba(10, 16, 26, 0.42)');
            ctx.lineWidth = 1.2;
            ctx.strokeRect(sx + 1, y + 1, tileW - 2, tileH - 2);

            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sx + 2.5, y + tileH - 2.5); ctx.lineTo(sx + 2.5, y + 2.5); ctx.lineTo(sx + tileW - 2.5, y + 2.5);
            ctx.stroke();

            if (isMarble && (col + row) % 2 === 0) {
              // 威尼斯镀金菱纹微雕
              ctx.strokeStyle = 'rgba(229, 190, 103, 0.22)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(sx + 32, y + 14); ctx.lineTo(sx + 50, y + 32);
              ctx.lineTo(sx + 32, y + 50); ctx.lineTo(sx + 14, y + 32);
              ctx.closePath(); ctx.stroke();
              ctx.fillStyle = 'rgba(225, 29, 72, 0.14)';
              ctx.beginPath();
              ctx.moveTo(sx + 32, y + 26); ctx.lineTo(sx + 38, y + 32);
              ctx.lineTo(sx + 32, y + 38); ctx.lineTo(sx + 26, y + 32);
              ctx.closePath(); ctx.fill();
            }
            if (isObs && v > 0.72) {
              ctx.strokeStyle = 'rgba(244, 63, 94, 0.34)';
              ctx.lineWidth = 1.3;
              ctx.beginPath(); ctx.moveTo(sx + 12, y + 18); ctx.lineTo(sx + 30, y + 34); ctx.lineTo(sx + 50, y + 26); ctx.stroke();
            }
          };
          drawSlab(0);
          if (x < 0) drawSlab(S);
          if (x + tileW > S) drawSlab(-S);
        }
      }
      // 精致落叶：今州扇形金银杏叶 / 拉古那绯红蔷薇花瓣
      if (biome.style === 'courtyard' || isMarble) {
        for (let i = 0; i < 42; i++) {
          const lx = hash2(i, 61, seed) * S, ly = hash2(i, 62, seed) * S;
          const ang = hash2(i, 63, seed) * Math.PI * 2;
          const sc = 0.8 + hash2(i, 64, seed) * 0.55;
          drawWrapped(() => {
            ctx.save(); ctx.translate(lx, ly); ctx.rotate(ang); ctx.scale(sc, sc);
            if (isMarble) {
              ctx.fillStyle = 'rgba(10, 4, 12, 0.25)';
              ctx.beginPath(); ctx.ellipse(1, 1.8, 4.4, 2.6, 0, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = i % 3 === 0 ? '#fda4af' : '#e11d48';
              ctx.globalAlpha = 0.72;
              ctx.beginPath();
              ctx.moveTo(-4, 0); ctx.quadraticCurveTo(0, -4.2, 4.5, -0.5);
              ctx.quadraticCurveTo(0, 3.8, -4, 0); ctx.fill();
            } else {
              // 真实扇形金银杏叶！
              ctx.fillStyle = 'rgba(10, 14, 22, 0.24)';
              ctx.beginPath(); ctx.moveTo(1, 3); ctx.arc(1, 3, 5.2, -2.35, -0.78); ctx.closePath(); ctx.fill();
              ctx.fillStyle = i % 2 === 0 ? '#f6d265' : '#eab308';
              ctx.globalAlpha = 0.76;
              ctx.beginPath(); ctx.moveTo(0, 2); ctx.arc(0, 2, 5.2, -2.35, -0.78); ctx.closePath(); ctx.fill();
            }
            ctx.restore();
          });
        }
      }
    } else if (biome.style === 'swamp') {
      for (let i = 0; i < 8; i++) {
        const px = hash2(i, 70, seed) * S, py = hash2(i, 71, seed) * S;
        const rx = 30 + hash2(i, 72, seed) * 38, ry = rx * 0.54;
        drawWrapped(() => {
          const wg = ctx.createRadialGradient(px, py, 3, px, py, rx);
          wg.addColorStop(0, 'rgba(18, 86, 76, 0.52)');
          wg.addColorStop(0.65, 'rgba(20, 62, 58, 0.30)');
          wg.addColorStop(1, 'rgba(16, 40, 40, 0)');
          ctx.fillStyle = wg;
          ctx.beginPath(); ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(110, 231, 183, 0.24)';
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.ellipse(px - rx * 0.15, py - ry * 0.1, rx * 0.45, ry * 0.35, 0, -2.2, -0.4); ctx.stroke();
        });
      }
      for (let i = 0; i < 46; i++) {
        const gx = hash2(i, 75, seed) * S, gy = hash2(i, 76, seed) * S;
        drawWrapped(() => {
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.36)';
          ctx.lineWidth = 1.2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx - 3, gy - 5, gx - 6, gy - 7); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + 3, gy - 6, gx + 6, gy - 8); ctx.stroke();
        });
      }
    } else if (biome.style === 'snow') {
      // 乘霄山·盘龙崖：淡青雪玉风蚀山岩 + 柔润连绵雪浪积雪 + 零星微露古石阶（告别暗灰地牢砖！）
      for (let i = 0; i < 20; i++) {
        const px = hash2(i, 81, seed) * S, py = hash2(i, 82, seed) * S;
        const rx = 44 + hash2(i, 83, seed) * 68, ry = rx * (0.38 + hash2(i, 84, seed) * 0.24);
        const ang = (hash2(i, 85, seed) - 0.5) * 0.55;
        drawWrapped(() => {
          const sg = ctx.createRadialGradient(px - rx * 0.18, py - ry * 0.22, 4, px, py, rx);
          sg.addColorStop(0, 'rgba(235, 246, 255, 0.34)');
          sg.addColorStop(0.5, 'rgba(186, 224, 248, 0.18)');
          sg.addColorStop(1, 'rgba(140, 185, 220, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath(); ctx.ellipse(px, py, rx, ry, ang, 0, Math.PI * 2); ctx.fill();
        });
      }
      // 风塑雪纹细曲线
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const sx = hash2(i, 86, seed) * S, sy = hash2(i, 87, seed) * S;
        const len = 36 + hash2(i, 88, seed) * 48;
        drawWrapped(() => {
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx + len * 0.5, sy - 9, sx + len, sy - 2);
          ctx.stroke();
        });
      }
      // 零星半埋入雪中的古青石板
      for (let i = 0; i < 10; i++) {
        const sx = hash2(i, 89, seed) * S, sy = hash2(i, 90, seed) * S;
        const sw = 32 + hash2(i, 91, seed) * 26, sh = 20 + hash2(i, 92, seed) * 14;
        drawWrapped(() => {
          ctx.fillStyle = 'rgba(42, 62, 84, 0.42)';
          ctx.beginPath(); ctx.roundRect ? ctx.roundRect(sx, sy, sw, sh, 4) : ctx.rect(sx, sy, sw, sh); ctx.fill();
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.22)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(sx + 4, sy + 2); ctx.lineTo(sx + sw - 4, sy + 2); ctx.stroke();
        });
      }
    } else {
      // 虎口山脉 / 归墟港市 / 无明湾：自然板岩裂隙 + 柔和发光能量脉络
      for (let i = 0; i < 15; i++) {
        const sx = hash2(i, 90, seed) * S, sy = hash2(i, 91, seed) * S;
        const len = 34 + hash2(i, 92, seed) * 58;
        const a1 = hash2(i, 93, seed) * Math.PI * 2;
        const mx = sx + Math.cos(a1) * len * 0.5, my = sy + Math.sin(a1) * len * 0.5;
        const a2 = a1 + (hash2(i, 94, seed) - 0.5) * 1.1;
        const ex = mx + Math.cos(a2) * len * 0.55, ey = my + Math.sin(a2) * len * 0.55;
        drawWrapped(() => {
          ctx.strokeStyle = 'rgba(6, 8, 14, 0.48)'; ctx.lineWidth = 3.8; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.strokeStyle = biome.accent; ctx.globalAlpha = 0.42; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.globalAlpha = 1;
        });
      }
      for (let i = 0; i < 24; i++) {
        const rx = hash2(i, 95, seed) * S, ry = hash2(i, 96, seed) * S;
        const sz = 3 + hash2(i, 97, seed) * 4.5;
        drawWrapped(() => {
          ctx.fillStyle = 'rgba(8,10,16,0.32)';
          ctx.beginPath(); ctx.ellipse(rx + 1, ry + 2, sz * 1.2, sz * 0.65, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = biome.roadStone;
          ctx.beginPath(); ctx.ellipse(rx, ry, sz, sz * 0.6, 0, 0, Math.PI * 2); ctx.fill();
        });
      }
    }
    return c;
  }

  // ============================================================
  // 2. 高精细手绘 2.5D 生态地标精灵（柔边插画风，无生硬黑框塑料感！）
  // ============================================================
  function buildTreeSprite(biome) {
    const W = 240, H = 260;
    const c = makeCanvas(W, H);
    if (c._headless) return c;
    const ctx = c.getContext('2d');
    const cx = W * 0.5;

    // 柔和树荫投影
    const sh = ctx.createRadialGradient(cx, 232, 10, cx, 232, 80);
    sh.addColorStop(0, 'rgba(4, 10, 16, 0.50)');
    sh.addColorStop(0.65, 'rgba(4, 10, 16, 0.22)');
    sh.addColorStop(1, 'rgba(4, 10, 16, 0)');
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.ellipse(cx, 232, 80, 26, 0, 0, Math.PI * 2); ctx.fill();

    // 苍劲手绘树干与树根（柔边木纹，无生硬黑粗框）
    const trunkG = ctx.createLinearGradient(cx - 18, 136, cx + 18, 136);
    trunkG.addColorStop(0, '#5c4132');
    trunkG.addColorStop(0.42, '#412d23');
    trunkG.addColorStop(0.85, '#261a15');
    trunkG.addColorStop(1, '#170f0d');
    ctx.fillStyle = trunkG;
    ctx.strokeStyle = 'rgba(12, 14, 20, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 10, 128);
    ctx.quadraticCurveTo(cx - 12, 186, cx - 28, 232);
    ctx.quadraticCurveTo(cx - 6, 224, cx, 234);
    ctx.quadraticCurveTo(cx + 8, 224, cx + 29, 232);
    ctx.quadraticCurveTo(cx + 12, 186, cx + 10, 128);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 树皮受光高光笔触
    ctx.strokeStyle = 'rgba(165, 130, 104, 0.28)';
    ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 6, 144); ctx.quadraticCurveTo(cx - 8, 186, cx - 15, 222); ctx.stroke();

    if (biome.treeStyle === 'dead') {
      for (const [bx, by, tx, ty] of [[cx, 152, cx - 64, 82], [cx, 142, cx + 62, 76], [cx, 130, cx - 22, 44], [cx, 126, cx + 30, 50]]) {
        ctx.strokeStyle = '#140f12'; ctx.lineWidth = 9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo((bx + tx) * 0.5, by - 22, tx, ty); ctx.stroke();
        ctx.strokeStyle = '#4f3a3c'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo((bx + tx) * 0.5, by - 22, tx, ty); ctx.stroke();
        const eg = ctx.createRadialGradient(tx, ty, 1, tx, ty, 19);
        eg.addColorStop(0, '#ffffff');
        eg.addColorStop(0.35, biome.accent);
        eg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = eg;
        ctx.beginPath(); ctx.arc(tx, ty, 19, 0, Math.PI * 2); ctx.fill();
      }
      return c;
    }

    if (biome.treeStyle === 'cypress_rose') {
      // 拉古那：修长典雅托斯卡纳翠柏 + 细密竖向叶笔触 + 树基/枝侧雅致小簇绯红蔷薇（彻底告别圣诞树圆球！）
      const tiers = [
        { y: 196, rx: 28, ry: 28 }, { y: 162, rx: 25, ry: 30 },
        { y: 126, rx: 21, ry: 30 }, { y: 90,  rx: 16, ry: 28 }, { y: 54, rx: 10, ry: 24 },
      ];
      for (const lv of tiers) {
        for (let k = -2; k <= 2; k++) {
          const px = cx + k * lv.rx * 0.28;
          const py = lv.y + Math.abs(k) * 4;
          const pr = lv.rx * (0.64 - Math.abs(k) * 0.08);
          const g = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.35, 2, px, py, pr);
          g.addColorStop(0, '#3a5e66');
          g.addColorStop(0.55, biome.foliageMid);
          g.addColorStop(1, biome.foliageDark);
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(px, py, pr * 0.85, pr * 1.25, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
      // 细密上扬翠柏针叶笔触
      ctx.lineCap = 'round';
      for (let i = 0; i < 42; i++) {
        const t = i / 41;
        const py = 46 + t * 160;
        const spread = 8 + Math.sin(t * Math.PI * 0.85) * 22;
        const px = cx + (hash2(i, 7, 13) - 0.5) * spread * 2;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(96, 152, 156, 0.52)' : 'rgba(26, 48, 56, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(px, py + 7); ctx.lineTo(px + (px - cx) * 0.14, py - 6); ctx.stroke();
      }
      // 树根与低枝缠绕的精致小簇三瓣蔷薇花
      const roseSprays = [[cx - 22, 214], [cx - 12, 220], [cx + 18, 216], [cx + 26, 208], [cx - 18, 188], [cx + 15, 166], [cx - 14, 142]];
      for (const [rx, ry] of roseSprays) {
        for (let p = 0; p < 3; p++) {
          const a = p * 2.1 + rx * 0.1;
          ctx.fillStyle = p === 0 ? '#fda4af' : '#e11d48';
          ctx.beginPath();
          ctx.ellipse(rx + Math.cos(a) * 2.4, ry + Math.sin(a) * 2.2, 3.2, 2.2, a, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return c;
    }

    if (biome.treeStyle === 'pine' || biome.treeStyle === 'snowpine') {
      // 柔边手绘层叠苍松 / 乘霄山覆雪青松（自然不对称松簇 + 边缘细密松针笔触）
      const isSnow = biome.treeStyle === 'snowpine';
      const layers = [
        { y: 184, w: 84, h: 48, shift: -3 },
        { y: 146, w: 72, h: 46, shift: 4 },
        { y: 110, w: 58, h: 42, shift: -2 },
        { y: 76,  w: 42, h: 38, shift: 2 },
        { y: 48,  w: 25, h: 30, shift: 0 },
      ];
      for (let li = 0; li < layers.length; li++) {
        const lv = layers[li];
        const bx = cx + lv.shift;
        const tufts = 7;
        for (let t = 0; t < tufts; t++) {
          const frac = (t / (tufts - 1)) * 2 - 1;
          const tx = bx + frac * lv.w * 0.76;
          const ty = lv.y + Math.abs(frac) * 8 - (1 - Math.abs(frac)) * 12;
          const tr = (18 + (1 - Math.abs(frac)) * 14) * (1 - li * 0.11);
          const g = ctx.createRadialGradient(tx - tr * 0.35, ty - tr * 0.4, 2, tx, ty, tr * 1.25);
          g.addColorStop(0, biome.foliageMid);
          g.addColorStop(0.55, biome.foliageDark);
          g.addColorStop(1, 'rgba(10, 22, 26, 0.92)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(tx, ty, tr * 1.22, tr * 0.72, frac * 0.28, 0, Math.PI * 2);
          ctx.fill();
          // 枝梢细密手绘松针小芒
          ctx.strokeStyle = isSnow ? 'rgba(186, 230, 253, 0.42)' : 'rgba(82, 173, 135, 0.44)';
          ctx.lineWidth = 1.3; ctx.lineCap = 'round';
          for (let n = -2; n <= 2; n++) {
            const na = (frac >= 0 ? 0.35 : Math.PI - 0.35) + n * 0.22;
            ctx.beginPath();
            ctx.moveTo(tx + Math.cos(na) * tr * 0.7, ty + Math.sin(na) * tr * 0.45);
            ctx.lineTo(tx + Math.cos(na) * tr * 1.28, ty + Math.sin(na) * tr * 0.85);
            ctx.stroke();
          }
        }
        for (let t = 0; t < 5; t++) {
          const frac = (t / 4) * 2 - 1;
          const tx = bx + frac * lv.w * 0.56 - 4;
          const ty = lv.y - lv.h * 0.36 + Math.abs(frac) * 11;
          const tr = (14 + (1 - Math.abs(frac)) * 11) * (1 - li * 0.10);
          const hg = ctx.createRadialGradient(tx - 3, ty - 4, 1, tx, ty, tr * 1.15);
          if (isSnow) {
            hg.addColorStop(0, '#ffffff');
            hg.addColorStop(0.65, '#dbeafe');
            hg.addColorStop(1, 'rgba(147, 197, 253, 0.15)');
          } else {
            hg.addColorStop(0, biome.foliageHi);
            hg.addColorStop(0.65, biome.foliageMid);
            hg.addColorStop(1, 'rgba(20, 56, 44, 0)');
          }
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.ellipse(tx, ty, tr * 1.15, tr * 0.62, frac * 0.24, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return c;
    }

    // 手绘油画风丰茂圆冠大树（今州金银杏 / 怨鸟泽幽绿垂柳 —— 柔边叠叶，零塑料黑框！）
    const clusters = [
      { x: cx - 50, y: 126, r: 42, l: 0 }, { x: cx + 50, y: 128, r: 40, l: 0 },
      { x: cx,      y: 136, r: 46, l: 0 }, { x: cx - 26, y: 112, r: 38, l: 1 },
      { x: cx + 28, y: 114, r: 38, l: 1 }, { x: cx - 44, y: 92,  r: 36, l: 1 },
      { x: cx + 42, y: 96,  r: 34, l: 1 }, { x: cx,      y: 94,  r: 44, l: 1 },
      { x: cx - 24, y: 66,  r: 35, l: 2 }, { x: cx + 22, y: 70,  r: 33, l: 2 },
      { x: cx - 4,  y: 54,  r: 36, l: 2 },
    ];
    for (const pf of clusters) {
      const pg = ctx.createRadialGradient(pf.x - pf.r * 0.36, pf.y - pf.r * 0.38, 3, pf.x, pf.y, pf.r);
      if (pf.l === 2) {
        pg.addColorStop(0, biome.foliageHi);
        pg.addColorStop(0.55, biome.foliageMid);
        pg.addColorStop(1, 'rgba(0,0,0,0)');
      } else if (pf.l === 1) {
        pg.addColorStop(0, biome.foliageMid);
        pg.addColorStop(0.7, biome.foliageDark);
        pg.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        pg.addColorStop(0, biome.foliageDark);
        pg.addColorStop(0.75, 'rgba(14, 18, 26, 0.85)');
        pg.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2); ctx.fill();
    }
    // 顶部洒金碎叶笔触（今州扇形银杏叶 / 垂柳细叶）
    for (let i = 0; i < 64; i++) {
      const a = hash2(i, 3, 9) * Math.PI * 2;
      const d = Math.sqrt(hash2(i, 4, 9)) * 66;
      const lx = cx - 4 + Math.cos(a) * d, ly = 96 + Math.sin(a) * d * 0.66;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(a);
      ctx.fillStyle = i % 4 === 0 ? '#fffbeb' : (i % 2 === 0 ? biome.foliageHi : biome.foliageMid);
      ctx.globalAlpha = 0.68;
      if (biome.treeStyle === 'ginkgo') {
        ctx.beginPath(); ctx.moveTo(0, 3); ctx.arc(0, 3, 7, -2.35, -0.78); ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.ellipse(0, 0, 6, 2.8, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (biome.treeStyle === 'willow') {
      ctx.strokeStyle = 'rgba(69, 189, 144, 0.45)';
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (const wx of [-54, -34, -12, 16, 38, 54]) {
        ctx.beginPath();
        ctx.moveTo(cx + wx, 130);
        ctx.quadraticCurveTo(cx + wx + 6, 170, cx + wx - 4, 210);
        ctx.stroke();
      }
    }
    return c;
  }

  function buildBeaconSprite(biome) {
    const W = 140, H = 210;
    const c = makeCanvas(W, H);
    if (c._headless) return c;
    const ctx = c.getContext('2d');
    const cx = W * 0.5;

    const glow = ctx.createRadialGradient(cx, 178, 6, cx, 178, 58);
    glow.addColorStop(0, biome.rune + '55');
    glow.addColorStop(0.6, biome.rune + '18');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.ellipse(cx, 178, 58, 21, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#1f2b3b'; ctx.strokeStyle = 'rgba(10,14,23,0.75)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(cx, 176, 38, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#33455c';
    ctx.beginPath(); ctx.ellipse(cx, 170, 28, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    for (const dir of [-1, 1]) {
      const wg = ctx.createLinearGradient(cx, 55, cx + dir * 32, 165);
      wg.addColorStop(0, '#7c8ea6'); wg.addColorStop(0.5, '#2b394d'); wg.addColorStop(1, '#141c28');
      ctx.fillStyle = wg;
      ctx.strokeStyle = 'rgba(10,14,23,0.75)'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + dir * 12, 168);
      ctx.quadraticCurveTo(cx + dir * 34, 118, cx + dir * 18, 54);
      ctx.lineTo(cx + dir * 10, 62);
      ctx.quadraticCurveTo(cx + dir * 20, 115, cx + dir * 6, 164);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#e5be67'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + dir * 14, 158);
      ctx.quadraticCurveTo(cx + dir * 28, 115, cx + dir * 16, 62);
      ctx.stroke();
    }

    const cg = ctx.createRadialGradient(cx, 92, 4, cx, 92, 44);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.35, biome.rune + 'cc');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(cx, 92, 44, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = biome.rune;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, 44); ctx.lineTo(cx + 15, 92); ctx.lineTo(cx, 138); ctx.lineTo(cx - 15, 92);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, 58); ctx.lineTo(cx + 7, 92); ctx.lineTo(cx, 124); ctx.lineTo(cx - 7, 92);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(cx, 50, 22, 6, 0, 0, Math.PI * 2); ctx.stroke();
    return c;
  }

  function buildCrystalOutcropSprite(biome) {
    const W = 140, H = 140;
    const c = makeCanvas(W, H);
    if (c._headless) return c;
    const ctx = c.getContext('2d');
    const cx = W * 0.5;

    const ag = ctx.createRadialGradient(cx, 92, 4, cx, 92, 54);
    ag.addColorStop(0, biome.accent + '66');
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag;
    ctx.beginPath(); ctx.arc(cx, 92, 54, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(5,9,16,0.45)';
    ctx.beginPath(); ctx.ellipse(cx, 114, 44, 14, 0, 0, Math.PI * 2); ctx.fill();
    // 多边形岩石基座
    ctx.fillStyle = '#253040'; ctx.strokeStyle = 'rgba(10,14,23,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 34, 112); ctx.lineTo(cx - 24, 98); ctx.lineTo(cx + 22, 96);
    ctx.lineTo(cx + 36, 110); ctx.lineTo(cx + 16, 119); ctx.lineTo(cx - 20, 119);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    const drawShard = (bx, by, w, h, tilt) => {
      ctx.save(); ctx.translate(bx, by); ctx.rotate(tilt);
      const sg = ctx.createLinearGradient(-w, -h, w, 0);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.32, biome.accent);
      sg.addColorStop(1, '#172033');
      ctx.fillStyle = sg;
      ctx.strokeStyle = 'rgba(10,14,23,0.72)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-w, 0); ctx.lineTo(-w * 0.72, -h * 0.72); ctx.lineTo(0, -h);
      ctx.lineTo(w * 0.72, -h * 0.72); ctx.lineTo(w, 0);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.46)';
      ctx.beginPath();
      ctx.moveTo(-w * 0.75, -2); ctx.lineTo(-w * 0.62, -h * 0.7); ctx.lineTo(0, -h + 3); ctx.lineTo(0, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawShard(cx - 24, 108, 13, 54, -0.32);
    drawShard(cx + 24, 108, 12, 50, 0.34);
    drawShard(cx - 8,  110, 11, 40, -0.14);
    drawShard(cx + 4,  112, 17, 80, 0.06);
    return c;
  }

  function buildRuinPillarSprite(biome) {
    const W = 114, H = 198;
    const c = makeCanvas(W, H);
    if (c._headless) return c;
    const ctx = c.getContext('2d');
    const cx = W * 0.5;
    const isRag = biome.culture === 'rinascita';
    const isSnow = biome.style === 'snow';

    ctx.fillStyle = 'rgba(5,9,16,0.46)';
    ctx.beginPath(); ctx.ellipse(cx, 178, 36, 13, 0, 0, Math.PI * 2); ctx.fill();

    // 台座
    const baseG = ctx.createLinearGradient(cx - 32, 152, cx + 32, 178);
    baseG.addColorStop(0, isRag ? '#cbd5e1' : biome.roadHi);
    baseG.addColorStop(1, isRag ? '#334155' : biome.roadEdge);
    ctx.fillStyle = baseG; ctx.strokeStyle = 'rgba(10,14,23,0.72)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - 30, 154, 60, 22, 4) : ctx.rect(cx - 30, 154, 60, 22);
    ctx.fill(); ctx.stroke();

    // 柱身（拉古那为白色大理石凹槽科林斯柱 + 镀金柱头；瑝珑为古韵声痕石碑）
    const colG = ctx.createLinearGradient(cx - 20, 0, cx + 20, 0);
    if (isRag) {
      colG.addColorStop(0, '#e2e8f0'); colG.addColorStop(0.45, '#94a3b8'); colG.addColorStop(1, '#334155');
    } else {
      colG.addColorStop(0, biome.roadHi); colG.addColorStop(0.38, biome.roadStone); colG.addColorStop(1, '#141c28');
    }
    ctx.fillStyle = colG;
    ctx.beginPath();
    if (isRag) {
      ctx.roundRect ? ctx.roundRect(cx - 17, 32, 34, 124, 3) : ctx.rect(cx - 17, 32, 34, 124);
    } else {
      ctx.moveTo(cx - 20, 156); ctx.lineTo(cx - 18, 28); ctx.lineTo(cx, 14);
      ctx.lineTo(cx + 18, 28); ctx.lineTo(cx + 20, 156); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();

    if (isRag) {
      // 柱身立体竖槽 + 金色柱头
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)'; ctx.lineWidth = 1.6;
      for (const fx of [-9, -3, 3, 9]) {
        ctx.beginPath(); ctx.moveTo(cx + fx, 44); ctx.lineTo(cx + fx, 148); ctx.stroke();
      }
      ctx.fillStyle = '#e5be67'; ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - 24, 24, 48, 12, 3) : ctx.rect(cx - 24, 24, 48, 12);
      ctx.fill(); ctx.stroke();
    } else {
      // 发光鸣潮共鸣折纹符文
      ctx.strokeStyle = biome.rune;
      ctx.shadowColor = biome.rune; ctx.shadowBlur = 12;
      ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      for (const ry of [56, 86, 116]) {
        ctx.beginPath();
        ctx.moveTo(cx - 9, ry + 8); ctx.lineTo(cx, ry); ctx.lineTo(cx + 9, ry + 8);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#c8a86b'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(cx - 18, 36); ctx.lineTo(cx + 18, 36); ctx.stroke();
      if (isSnow) {
        // 碑顶积雪帽
        ctx.fillStyle = '#eff6ff';
        ctx.beginPath();
        ctx.moveTo(cx - 17, 30); ctx.quadraticCurveTo(cx, 10, cx + 17, 30);
        ctx.quadraticCurveTo(cx, 36, cx - 17, 30); ctx.fill();
      }
    }
    return c;
  }

  function buildLanternSprite(biome) {
    // 文化区分的高精致手绘灯柱：拉古那威尼斯铁艺复古球灯 vs 瑝珑飞檐朱漆宫灯
    const W = 104, H = 154;
    const c = makeCanvas(W, H);
    if (c._headless) return c;
    const ctx = c.getContext('2d');
    const cx = W * 0.5;
    const isRin = biome.culture === 'rinascita';

    ctx.fillStyle = 'rgba(5,9,16,0.42)';
    ctx.beginPath(); ctx.ellipse(cx - 2, 138, 22, 8, 0, 0, Math.PI * 2); ctx.fill();

    if (isRin) {
      // 威尼斯铁艺卷花宫廷路灯
      const pg = ctx.createLinearGradient(cx - 6, 0, cx + 6, 0);
      pg.addColorStop(0, '#64748b'); pg.addColorStop(0.5, '#1e293b'); pg.addColorStop(1, '#0f172a');
      ctx.fillStyle = pg; ctx.strokeStyle = 'rgba(8,12,20,0.8)'; ctx.lineWidth = 1.4;
      // 铁艺底座
      ctx.beginPath();
      ctx.moveTo(cx - 13, 138); ctx.quadraticCurveTo(cx - 6, 126, cx - 4, 114);
      ctx.lineTo(cx + 4, 114); ctx.quadraticCurveTo(cx + 6, 126, cx + 13, 138);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 纤细铁杆
      ctx.fillRect(cx - 3, 44, 6, 72);
      // 鎏金S型铁艺卷花挑臂
      ctx.strokeStyle = '#e5be67'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, 50);
      ctx.bezierCurveTo(cx + 4, 24, cx + 26, 24, cx + 22, 46);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, 64);
      ctx.quadraticCurveTo(cx + 12, 56, cx + 12, 46);
      ctx.stroke();

      // 发光磨砂水晶灯球
      const lx = cx + 22, ly = 56;
      const lg = ctx.createRadialGradient(lx, ly, 3, lx, ly, 36);
      lg.addColorStop(0, '#fff7ed');
      lg.addColorStop(0.35, biome.glow + 'bb');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(lx, ly, 36, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#fff5e1'; ctx.strokeStyle = '#c8a86b'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(lx, ly, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // 精致金顶冠
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.moveTo(lx - 9, ly - 7); ctx.lineTo(lx, ly - 15); ctx.lineTo(lx + 9, ly - 7); ctx.closePath(); ctx.fill();
      return c;
    }

    // 瑝珑古韵飞檐宫灯柱（雕刻石座 + 朱漆木柱 + 上翘檐帽 + 流苏暖灯）
    ctx.fillStyle = '#3b4a59'; ctx.strokeStyle = 'rgba(10,14,22,0.72)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - 15, 126, 22, 12, 3) : ctx.rect(cx - 15, 126, 22, 12);
    ctx.fill(); ctx.stroke();

    const wg = ctx.createLinearGradient(cx - 9, 0, cx + 1, 0);
    wg.addColorStop(0, '#784838'); wg.addColorStop(0.5, '#4d2d22'); wg.addColorStop(1, '#2b1812');
    ctx.fillStyle = wg;
    ctx.fillRect(cx - 8, 36, 8, 92);
    // 飞檐挑臂
    ctx.fillStyle = '#3d251d';
    ctx.beginPath();
    ctx.moveTo(cx - 14, 38); ctx.quadraticCurveTo(cx + 8, 34, cx + 26, 30);
    ctx.lineTo(cx + 24, 38); ctx.lineTo(cx - 12, 42); ctx.closePath(); ctx.fill();
    // 顶部青瓦小飞檐帽
    ctx.fillStyle = biome.roofMid;
    ctx.beginPath();
    ctx.moveTo(cx - 18, 34); ctx.quadraticCurveTo(cx - 4, 24, cx + 10, 34); ctx.closePath(); ctx.fill();

    const lx = cx + 18, ly = 59;
    const lg = ctx.createRadialGradient(lx, ly, 3, lx, ly, 36);
    lg.addColorStop(0, '#fff7cc');
    lg.addColorStop(0.38, biome.glow + 'aa');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(lx, ly, 36, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = '#c8a86b'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(lx, 36); ctx.lineTo(lx, 44); ctx.stroke();

    // 六角暖光宫灯
    const lanG = ctx.createRadialGradient(lx, ly, 2, lx, ly, 14);
    lanG.addColorStop(0, '#ffffff'); lanG.addColorStop(0.55, '#fde68a'); lanG.addColorStop(1, '#f59e0b');
    ctx.fillStyle = lanG; ctx.strokeStyle = '#5c3324'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(lx - 7, ly - 11); ctx.lineTo(lx + 7, ly - 11);
    ctx.lineTo(lx + 10, ly); ctx.lineTo(lx + 7, ly + 11);
    ctx.lineTo(lx - 7, ly + 11); ctx.lineTo(lx - 10, ly);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // 上下金檐 + 红色流苏
    ctx.fillStyle = '#47251b';
    ctx.fillRect(lx - 9, ly - 13, 18, 3.5);
    ctx.fillRect(lx - 8, ly + 10, 16, 3.5);
    ctx.strokeStyle = '#e11d48'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(lx, ly + 13); ctx.lineTo(lx, ly + 22); ctx.stroke();
    return c;
  }

  function buildPavilionSprite(biome) {
    const W = 320, H = 210;
    const c = makeCanvas(W, H);
    if (c._headless) return c;
    const ctx = c.getContext('2d');
    const isRag = biome.culture === 'rinascita';
    const isSnow = biome.style === 'snow';

    ctx.fillStyle = 'rgba(4,8,15,0.42)';
    ctx.beginPath(); ctx.ellipse(W * 0.5, 188, 144, 24, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = biome.roadStone; ctx.strokeStyle = 'rgba(10,14,23,0.75)'; ctx.lineWidth = 2;
    ctx.fillRect(26, 174, 268, 16); ctx.strokeRect(26, 174, 268, 16);

    const wg = ctx.createLinearGradient(0, 96, 0, 174);
    wg.addColorStop(0, isRag ? '#4b556e' : '#45332d');
    wg.addColorStop(1, isRag ? '#2b3245' : '#261b18');
    ctx.fillStyle = wg;
    ctx.fillRect(36, 98, 248, 76); ctx.strokeRect(36, 98, 248, 76);

    for (const px of [40, 110, 200, 270]) {
      ctx.fillStyle = isRag ? '#cbd5e1' : '#634538';
      ctx.fillRect(px, 98, 10, 76); ctx.strokeRect(px, 98, 10, 76);
    }

    for (const wx of [58, 220]) {
      const winG = ctx.createLinearGradient(wx, 114, wx, 152);
      winG.addColorStop(0, isRag ? '#fbcfe8' : '#ffe58f');
      winG.addColorStop(1, isRag ? '#38bdf8' : '#ff8c24');
      ctx.fillStyle = winG;
      ctx.fillRect(wx, 114, 42, 36);
      ctx.strokeStyle = '#2d1c16'; ctx.lineWidth = 2;
      ctx.strokeRect(wx, 114, 42, 36);
      ctx.beginPath();
      ctx.moveTo(wx + 14, 114); ctx.lineTo(wx + 14, 150);
      ctx.moveTo(wx + 28, 114); ctx.lineTo(wx + 28, 150);
      ctx.moveTo(wx, 132); ctx.lineTo(wx + 42, 132);
      ctx.stroke();
    }

    ctx.fillStyle = '#2c1e1a'; ctx.strokeStyle = 'rgba(10,14,23,0.75)'; ctx.lineWidth = 2;
    ctx.fillRect(132, 112, 56, 62); ctx.strokeRect(132, 112, 56, 62);
    ctx.strokeStyle = '#c8a86b'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(160, 114); ctx.lineTo(160, 172); ctx.stroke();

    const rg = ctx.createLinearGradient(0, 28, 0, 104);
    rg.addColorStop(0, biome.roofMid);
    rg.addColorStop(1, biome.roofDark);
    ctx.fillStyle = rg;
    ctx.strokeStyle = 'rgba(10,14,23,0.8)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(8, 102);
    ctx.quadraticCurveTo(32, 74, 46, 36);
    ctx.lineTo(274, 36);
    ctx.quadraticCurveTo(288, 74, 312, 102);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1.4;
    for (let rx = 56; rx < 268; rx += 16) {
      ctx.beginPath(); ctx.moveTo(rx, 40); ctx.lineTo(rx + (rx - 160) * 0.18, 98); ctx.stroke();
    }
    ctx.strokeStyle = biome.roofTrim; ctx.lineWidth = isSnow ? 7 : 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(46, 36); ctx.lineTo(274, 36); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, 100); ctx.lineTo(306, 100); ctx.stroke();
    return c;
  }

  function buildGateSprite(biome) {
    const W = 240, H = 170;
    const c = makeCanvas(W, H);
    if (c._headless) return c;
    const ctx = c.getContext('2d');
    const isRag = biome.culture === 'rinascita';

    for (const px of [34, 186]) {
      ctx.fillStyle = 'rgba(4,8,15,0.42)';
      ctx.beginPath(); ctx.ellipse(px + 10, 152, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isRag ? '#cbd5e1' : '#573c30';
      ctx.strokeStyle = 'rgba(10,14,23,0.75)'; ctx.lineWidth = 2;
      ctx.fillRect(px, 46, 20, 104); ctx.strokeRect(px, 46, 20, 104);
    }
    ctx.fillStyle = isRag ? '#64748b' : '#4a3228';
    ctx.fillRect(24, 42, 192, 16); ctx.strokeRect(24, 42, 192, 16);

    const rg = ctx.createLinearGradient(0, 14, 0, 48);
    rg.addColorStop(0, biome.roofMid); rg.addColorStop(1, biome.roofDark);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(8, 46); ctx.quadraticCurveTo(26, 24, 38, 16);
    ctx.lineTo(202, 16); ctx.quadraticCurveTo(214, 24, 232, 46);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = biome.roofTrim; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(38, 16); ctx.lineTo(202, 16); ctx.stroke();

    ctx.fillStyle = '#182232'; ctx.strokeStyle = '#e5be67'; ctx.lineWidth = 1.8;
    ctx.fillRect(88, 38, 64, 22); ctx.strokeRect(88, 38, 64, 22);
    for (const lx of [60, 180]) {
      ctx.fillStyle = biome.glow;
      ctx.shadowColor = biome.glow; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.ellipse(lx, 74, 8, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#3b2419'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    return c;
  }

  // 彻底重写地表微景群落：柔边手绘花叶/蕨丛/风化多边形苔石/落叶花瓣阵（100% 告别塑料气泡史莱姆！）
  function buildFloraPatchSprite(biome, variant = 0) {
    const W = 120, H = 88;
    const c = makeCanvas(W, H);
    if (c._headless) return c;
    const ctx = c.getContext('2d');
    const cx = W * 0.5, cy = H * 0.58;

    if (variant === 0) {
      // 柔和贴地投影
      const sh = ctx.createRadialGradient(cx, cy + 6, 4, cx, cy + 6, 40);
      sh.addColorStop(0, 'rgba(4, 10, 16, 0.34)');
      sh.addColorStop(1, 'rgba(4, 10, 16, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath(); ctx.ellipse(cx, cy + 6, 40, 15, 0, 0, Math.PI * 2); ctx.fill();

      if (biome.style === 'courtyard') {
        // 今州：风卷金银杏落叶堆（优雅散落扇形金叶，绝非圆球泡泡！）
        for (let i = 0; i < 20; i++) {
          const a = hash2(i, 1, 7) * Math.PI * 2;
          const d = Math.sqrt(hash2(i, 2, 7)) * 30;
          const lx = cx + Math.cos(a) * d, ly = cy + Math.sin(a) * d * 0.45;
          const rot = hash2(i, 3, 7) * Math.PI * 2;
          ctx.save(); ctx.translate(lx, ly); ctx.rotate(rot);
          ctx.fillStyle = i % 3 === 0 ? '#fef08a' : (i % 2 === 0 ? '#f59e0b' : '#eab308');
          ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.moveTo(0, 3); ctx.arc(0, 3, 7.2, -2.35, -0.78); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        return c;
      }

      if (biome.style === 'marble') {
        // 拉古那：绯红蔷薇花瓣簇与柔蔓叶
        for (let i = 0; i < 6; i++) {
          const ang = -Math.PI + (i / 5) * Math.PI;
          ctx.strokeStyle = 'rgba(54, 106, 98, 0.65)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx, cy + 4);
          ctx.quadraticCurveTo(cx + Math.cos(ang) * 18, cy - 6, cx + Math.cos(ang) * 28, cy + Math.sin(ang) * 8);
          ctx.stroke();
        }
        for (let i = 0; i < 16; i++) {
          const a = hash2(i, 5, 11) * Math.PI * 2;
          const d = Math.sqrt(hash2(i, 6, 11)) * 28;
          const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d * 0.48;
          ctx.save(); ctx.translate(px, py); ctx.rotate(a);
          ctx.fillStyle = i % 3 === 0 ? '#fda4af' : '#e11d48';
          ctx.globalAlpha = 0.82;
          ctx.beginPath();
          ctx.moveTo(-5, 0); ctx.quadraticCurveTo(0, -4.5, 5.5, 0); ctx.quadraticCurveTo(0, 4.5, -5, 0); ctx.fill();
          ctx.restore();
        }
        return c;
      }

      if (biome.style === 'snow') {
        // 乘霄山：柔软雪丘 + 寒冰雪莲
        const sg = ctx.createRadialGradient(cx - 8, cy - 4, 3, cx, cy, 34);
        sg.addColorStop(0, 'rgba(241, 249, 255, 0.85)');
        sg.addColorStop(0.6, 'rgba(186, 224, 248, 0.45)');
        sg.addColorStop(1, 'rgba(148, 197, 235, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.ellipse(cx, cy + 2, 34, 14, -0.08, 0, Math.PI * 2); ctx.fill();
        // 淡青霜莲
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI * 2 * k) / 6;
          ctx.save(); ctx.translate(cx, cy - 2); ctx.rotate(a);
          ctx.fillStyle = k % 2 === 0 ? '#bae6fd' : '#e0f2fe';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6, -5, 12, 0); ctx.quadraticCurveTo(6, 5, 0, 0); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#fde68a';
        ctx.beginPath(); ctx.arc(cx, cy - 2, 2.8, 0, Math.PI * 2); ctx.fill();
        return c;
      }

      // 原野 / 湿地 / 山脉：优雅放射状手绘蕨叶草丛 + 柔光小花（完全无硬黑框圆球！）
      const fronds = 9;
      for (let i = 0; i < fronds; i++) {
        const t = i / (fronds - 1);
        const ang = -Math.PI * 0.92 + t * Math.PI * 0.84;
        const len = 18 + Math.sin(t * Math.PI) * 18;
        const tx = cx + Math.cos(ang) * len * 1.15;
        const ty = cy + Math.sin(ang) * len * 0.72;
        const lg = ctx.createLinearGradient(cx, cy + 4, tx, ty);
        lg.addColorStop(0, biome.foliageDark);
        lg.addColorStop(0.55, biome.foliageMid);
        lg.addColorStop(1, biome.foliageHi);
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(cx, cy + 4);
        ctx.quadraticCurveTo((cx + tx) * 0.5 - 4, (cy + ty) * 0.5 - 6, tx, ty);
        ctx.quadraticCurveTo((cx + tx) * 0.5 + 4, (cy + ty) * 0.5 + 2, cx, cy + 4);
        ctx.fill();
      }
      // 精致柔光野花点缀
      for (const [fx, fy] of [[-14, -6], [2, -14], [15, -5], [-6, -2], [8, -9]]) {
        ctx.fillStyle = biome.accent;
        ctx.globalAlpha = 0.82;
        ctx.beginPath(); ctx.arc(cx + fx, cy + fy, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(cx + fx - 0.6, cy + fy - 0.6, 1.0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      // variant === 1：风化多边形苔石板 / 残破雕纹基石（锋利多面体石块，绝非带尖角的圆史莱姆！）
      const sh = ctx.createRadialGradient(cx, cy + 8, 4, cx, cy + 8, 36);
      sh.addColorStop(0, 'rgba(4, 8, 14, 0.42)');
      sh.addColorStop(1, 'rgba(4, 8, 14, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath(); ctx.ellipse(cx, cy + 8, 36, 13, 0, 0, Math.PI * 2); ctx.fill();

      const drawFacetRock = (ox, oy, sc) => {
        ctx.save(); ctx.translate(cx + ox, cy + oy); ctx.scale(sc, sc);
        // 暗侧立面
        ctx.fillStyle = biome.roadEdge;
        ctx.beginPath();
        ctx.moveTo(-22, 4); ctx.lineTo(-14, -9); ctx.lineTo(10, -11);
        ctx.lineTo(23, 1); ctx.lineTo(16, 11); ctx.lineTo(-15, 11);
        ctx.closePath(); ctx.fill();
        // 受光顶斜面
        const rg = ctx.createLinearGradient(-16, -12, 16, 6);
        rg.addColorStop(0, biome.roadHi);
        rg.addColorStop(1, biome.roadStone);
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(-20, 2); ctx.lineTo(-13, -10); ctx.lineTo(9, -11);
        ctx.lineTo(20, -1); ctx.lineTo(8, 5); ctx.lineTo(-12, 6);
        ctx.closePath(); ctx.fill();
        // 细腻顶部受光棱线
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-12, -9); ctx.lineTo(9, -10); ctx.stroke();
        ctx.restore();
      };
      drawFacetRock(-10, 2, 0.92);
      drawFacetRock(14, 6, 0.62);
      // 柔和苔痕或雪迹覆盖石角
      ctx.fillStyle = biome.style === 'snow' ? 'rgba(236, 246, 255, 0.52)' : (biome.foliageMid + '88');
      ctx.beginPath(); ctx.ellipse(cx - 14, cy - 3, 10, 4.5, -0.2, 0, Math.PI * 2); ctx.fill();
    }
    return c;
  }

  // ============================================================
  // 3. 荒野有机风化踏石大道（仅用于非城邦野外地图；今州/拉古那改用无缝仪式大道！）
  // ============================================================
  function buildRoadStones(map, biome) {
    if (biome && biome.roadMode === 'avenue') return [];
    const stones = [];
    const W = map.width, H = map.height;
    const cx = W * 0.5;
    const topY = map.safe ? 150 : Math.round(H * 0.24) + 128;
    const botY = H - 140;
    const seed = (map.index + 1) * 97;

    for (let y = topY; y <= botY; y += 38) {
      const sway = Math.sin(y * 0.0055 + map.index) * (map.safe ? 6 : 26);
      const cols = 2;
      for (let k = 0; k < cols; k++) {
        const offX = (k - 0.5) * 44 + (hash2(y, k, seed) - 0.5) * 16;
        const w = 32 + hash2(y + 1, k, seed) * 18;
        const h = 20 + hash2(y + 2, k, seed) * 11;
        const rot = (hash2(y + 3, k, seed) - 0.5) * 0.22;
        stones.push({
          x: cx + sway + offX,
          y: y + (hash2(y + 4, k, seed) - 0.5) * 9,
          w, h, rot,
          shade: hash2(y + 5, k, seed),
          moss: hash2(y + 6, k, seed) > 0.62,
        });
      }
    }
    return stones;
  }

  // ============================================================
  // 4. 全地图自然群落布景（严格避开大道与祭坛，保证手机竖屏赏心悦目！）
  // ============================================================
  function buildScenicLayout(map, biome) {
    const decals = [];
    const props = [];
    const W = map.width, H = map.height;
    const cx = Math.round(W * 0.5);
    const cy = map.safe ? Math.round(H * 0.5) : Math.round(H * 0.24);
    const seed = (map.index + 1) * 131;

    const roadCenterX = (y) => cx + Math.sin(y * 0.0055 + map.index) * (map.safe ? 0 : 26);
    const onRoad = (x, y) => {
      if (Math.abs(x - roadCenterX(y)) < 98) return true;
      if (map.safe && Math.abs(y - cy) < 88) return true;
      return false;
    };

    if (map.safe) {
      props.push({ kind: 'beacon', x: cx, y: cy - 22, runeLight: true, tall: true });
      props.push({ kind: 'gate', x: cx, y: 125, light: true, lightOffsets: [[-60, -16], [60, -16]] });
      props.push({ kind: 'pavilion', x: cx - 340, y: 185, light: true, lightOffsets: [[-80, -10], [80, -10]] });
      props.push({ kind: 'pavilion', x: cx + 340, y: 185, light: true, lightOffsets: [[-80, -10], [80, -10]] });
      props.push({ kind: 'pavilion', x: cx - 340, y: H - 100, light: true, lightOffsets: [[-80, -10], [80, -10]] });
      props.push({ kind: 'pavilion', x: cx + 340, y: H - 100, light: true, lightOffsets: [[-80, -10], [80, -10]] });
      for (const [lx, ly] of [[cx - 180, cy - 140], [cx + 180, cy - 140], [cx - 180, cy + 160], [cx + 180, cy + 160]]) {
        props.push({ kind: 'lantern', x: lx, y: ly, light: true, lightOffsets: [[18, -42]] });
      }
      for (const [tx, ty] of [[150, 220], [180, 480], [140, 740], [W - 150, 220], [W - 180, 480], [W - 140, 740], [cx - 340, 450], [cx + 340, 450]]) {
        props.push({ kind: 'tree', x: tx, y: ty, tall: true });
      }
      for (let i = 0; i < 24; i++) {
        const dx = 120 + hash2(i, 1, seed) * (W - 240);
        const dy = 160 + hash2(i, 2, seed) * (H - 300);
        if (Math.hypot(dx - cx, dy - cy) > 185 && !onRoad(dx, dy)) {
          decals.push({ kind: i % 3 === 0 ? 'flora1' : 'flora0', x: Math.round(dx), y: Math.round(dy), scale: 0.78 + hash2(i, 3, seed) * 0.34 });
        }
      }
    } else {
      props.push({ kind: 'ruin_pillar', x: cx - 172, y: cy - 34, runeLight: true, tall: true });
      props.push({ kind: 'ruin_pillar', x: cx + 172, y: cy - 34, runeLight: true, tall: true });
      props.push({ kind: 'crystal', x: cx - 238, y: cy + 38, runeLight: true });
      props.push({ kind: 'crystal', x: cx + 238, y: cy + 38, runeLight: true });

      props.push({ kind: 'beacon', x: cx - 148, y: H - 180, runeLight: true, tall: true });
      props.push({ kind: 'gate', x: cx, y: H - 115, light: true, lightOffsets: [[-60, -16], [60, -16]] });
      props.push({ kind: 'pavilion', x: 290, y: H - 105, light: true, lightOffsets: [[-80, -10], [80, -10]] });
      props.push({ kind: 'pavilion', x: W - 290, y: H - 105, light: true, lightOffsets: [[-80, -10], [80, -10]] });

      const cellX = 330, cellY = 295;
      let idx = 0;
      for (let gy = 180; gy < H - 220; gy += cellY) {
        for (let gx = 170; gx < W - 170; gx += cellX) {
          idx++;
          const px = Math.round(gx + (hash2(idx, 11, seed) - 0.5) * 124);
          const py = Math.round(gy + (hash2(idx, 12, seed) - 0.5) * 100);
          if (Math.hypot(px - cx, py - cy) < 210) continue;
          if (onRoad(px, py)) continue;

          const r = hash2(idx, 13, seed);
          if (r < 0.38) {
            props.push({ kind: 'tree', x: px, y: py, tall: true });
            if (!onRoad(px + 30, py + 16)) decals.push({ kind: 'flora0', x: px + 30, y: py + 16, scale: 0.72 });
          } else if (r < 0.62) {
            props.push({ kind: 'crystal', x: px, y: py, runeLight: true });
            if (!onRoad(px - 24, py + 14)) decals.push({ kind: 'flora1', x: px - 24, y: py + 14, scale: 0.70 });
          } else if (r < 0.80) {
            props.push({ kind: 'lantern', x: px, y: py, light: true, lightOffsets: [[18, -42]] });
          } else {
            props.push({ kind: 'ruin_pillar', x: px, y: py, runeLight: true, tall: true });
            if (!onRoad(px + 24, py + 14)) decals.push({ kind: 'flora1', x: px + 24, y: py + 14, scale: 0.75 });
          }
        }
      }

      // 沿主大道两侧的优雅指引灯柱
      for (let ly = cy + 175; ly < H - 250; ly += 265) {
        const rc = roadCenterX(ly);
        props.push({ kind: 'lantern', x: Math.round(rc - 114), y: Math.round(ly), light: true, lightOffsets: [[18, -42]] });
        props.push({ kind: 'lantern', x: Math.round(rc + 114), y: Math.round(ly + 85), light: true, lightOffsets: [[18, -42]] });
      }

      // 四周边林环抱
      for (let y = 110; y < H - 110; y += 175) {
        props.push({ kind: 'tree', x: 64 + Math.round(hash2(y, 1, seed) * 30), y, tall: true });
        props.push({ kind: 'tree', x: W - 64 - Math.round(hash2(y, 2, seed) * 30), y, tall: true });
      }

      // 地表微景群落（严格避开大道与祭坛！）
      for (let i = 0; i < 48; i++) {
        const dx = 115 + hash2(i, 40, seed) * (W - 230);
        const dy = 115 + hash2(i, 41, seed) * (H - 230);
        if (Math.hypot(dx - cx, dy - cy) < 165) continue;
        if (onRoad(dx, dy)) continue;
        decals.push({
          kind: i % 2 === 0 ? 'flora0' : 'flora1',
          x: Math.round(dx), y: Math.round(dy),
          scale: 0.68 + hash2(i, 42, seed) * 0.36,
        });
      }
    }

    props.sort((a, b) => a.y - b.y);
    return { decals, props };
  }

  const packCache = new Map();

  function getWorldPack(map) {
    const key = (map && map.theme && map.theme.tile) || 'plains';
    const ck = `${map.id}|${key}`;
    if (packCache.has(ck)) return packCache.get(ck);
    const biome = BIOMES[key] || BIOMES.plains;
    const seed = ((map && map.index) || 0) * 37 + 19;
    const layout = buildScenicLayout(map, biome);
    const pack = {
      biome,
      ground: buildSeamlessGround(biome, seed),
      roadStones: buildRoadStones(map, biome),
      sprites: {
        tree: buildTreeSprite(biome),
        beacon: buildBeaconSprite(biome),
        crystal: buildCrystalOutcropSprite(biome),
        ruin_pillar: buildRuinPillarSprite(biome),
        lantern: buildLanternSprite(biome),
        pavilion: buildPavilionSprite(biome),
        gate: buildGateSprite(biome),
        flora0: buildFloraPatchSprite(biome, 0),
        flora1: buildFloraPatchSprite(biome, 1),
      },
      decals: layout.decals,
      props: layout.props,
    };
    packCache.set(ck, pack);
    return pack;
  }

  global.WORLD_ART = {
    BIOMES,
    getWorldPack,
    hash2,
  };
})(window);
