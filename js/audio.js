// ============================================================
// 鸣潮·传奇：苍雷霸业 — Web Audio 合成音效系统 (零外部依赖)
// ============================================================
(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.volume = 0.35;
      this.lastPlay = {};
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(muted) {
      this.muted = !!muted;
    }

    canPlay(key, minIntervalMs) {
      const now = performance.now();
      if (this.lastPlay[key] && now - this.lastPlay[key] < minIntervalMs) {
        return false;
      }
      this.lastPlay[key] = now;
      return true;
    }

    playSlash(isCrit = false) {
      if (this.muted || !this.canPlay('slash', 65)) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // 金属刀风噪声
      const bufferSize = Math.floor(this.ctx.sampleRate * (isCrit ? 0.14 : 0.09));
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isCrit ? 2400 : 1650, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + (isCrit ? 0.13 : 0.08));
      filter.Q.value = 1.6;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this.volume * (isCrit ? 0.55 : 0.32), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isCrit ? 0.14 : 0.09));

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start(now);

      // 暴击金属共鸣音
      if (isCrit) {
        const osc = this.ctx.createOscillator();
        const og = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
        og.gain.setValueAtTime(this.volume * 0.45, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(og);
        og.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      }
    }

    playSkill(type) {
      if (this.muted || !this.canPlay('skill_' + type, 110)) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      if (type === 'halfmoon') {
        this._tone(420, 880, 0.18, 'sawtooth', 0.22);
        this._tone(840, 320, 0.22, 'sine', 0.20, 0.04);
      } else if (type === 'fire') {
        this._tone(180, 75, 0.32, 'sawtooth', 0.40);
        this._tone(620, 220, 0.26, 'triangle', 0.28, 0.02);
      } else if (type === 'blink') {
        this._tone(960, 260, 0.15, 'sine', 0.26);
        this._tone(1420, 680, 0.12, 'triangle', 0.20, 0.03);
      } else if (type === 'kaitian') {
        // 鸣潮共鸣解放质感：低沉共鸣 + 金属高音爆发
        this._tone(120, 52, 0.55, 'sawtooth', 0.48);
        this._tone(587.33, 1174.66, 0.42, 'triangle', 0.28, 0.03);
        this._tone(880, 440, 0.50, 'sine', 0.25, 0.08);
      } else if (type === 'dragon') {
        // 苍雷青龙召唤：电弧吟啸
        this._tone(240, 660, 0.35, 'sawtooth', 0.25);
        this._tone(523.25, 1046.5, 0.45, 'sine', 0.30, 0.08);
        this._tone(783.99, 1567.98, 0.40, 'triangle', 0.22, 0.16);
      }
    }

    playLoot(rarityIdx) {
      if (this.muted || !this.canPlay('loot_' + rarityIdx, 80)) return;
      this.init();
      if (!this.ctx) return;

      if (rarityIdx >= 6) {
        // 暗黑4暗金（Unique）专属厚重低鸣 + 鎏金钟声回响
        this._tone(130.81, 98.0, 0.72, 'sawtooth', 0.42, 0);
        this._tone(523.25, 523.25, 0.45, 'triangle', 0.40, 0.05);
        this._tone(783.99, 783.99, 0.48, 'sine', 0.42, 0.14);
        this._tone(1046.5, 1046.5, 0.60, 'sine', 0.45, 0.24);
        this._tone(1567.98, 1567.98, 0.75, 'triangle', 0.42, 0.36);
      } else if (rarityIdx >= 4) {
        // 橙/红神装冲天光柱经典“叮-嗡-叮”
        this._tone(1046.5, 1046.5, 0.22, 'sine', 0.38, 0);
        this._tone(1318.5, 1318.5, 0.24, 'sine', 0.35, 0.07);
        this._tone(1567.98, 1567.98, 0.35, 'triangle', 0.38, 0.14);
        if (rarityIdx >= 5) {
          this._tone(2093.0, 2093.0, 0.55, 'sine', 0.42, 0.22);
        }
      } else if (rarityIdx >= 2) {
        this._tone(880, 1174, 0.16, 'sine', 0.22, 0);
      } else {
        this._tone(640, 740, 0.09, 'sine', 0.14, 0);
      }
    }

    playPickup() {
      if (this.muted || !this.canPlay('pickup', 60)) return;
      this.init();
      if (!this.ctx) return;
      this._tone(760, 1120, 0.08, 'sine', 0.16, 0);
    }

    playEnhance(success) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      if (success) {
        this._tone(523.25, 523.25, 0.16, 'triangle', 0.30, 0);
        this._tone(659.25, 659.25, 0.18, 'triangle', 0.32, 0.08);
        this._tone(783.99, 783.99, 0.20, 'triangle', 0.34, 0.16);
        this._tone(1046.5, 1046.5, 0.42, 'sine', 0.38, 0.24);
      } else {
        this._tone(260, 180, 0.26, 'sawtooth', 0.25, 0);
        this._tone(190, 120, 0.30, 'triangle', 0.22, 0.08);
      }
    }

    playLevelUp() {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, i) => {
        this._tone(n, n, 0.28, 'triangle', 0.26, i * 0.07);
      });
    }

    playBossAlert() {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      this._tone(150, 110, 0.45, 'sawtooth', 0.32, 0);
      this._tone(300, 220, 0.45, 'triangle', 0.26, 0.18);
    }

    _tone(startFreq, endFreq, duration, type, volScale, delay = 0) {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, now);
      if (endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.volume * volScale, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }
  }

  global.SoundEngine = new SoundEngine();
})(window);
