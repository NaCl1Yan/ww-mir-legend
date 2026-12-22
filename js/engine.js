// ============================================================
// 鸣潮·传奇：苍雷霸业 — 核心游戏引擎（战斗/装备/套装/强化继承/挂机/离线/存档）
// ============================================================
(function (global) {
  'use strict';

  const D = global.GAME_DATA;
  const SFX = global.SoundEngine;
  const SAVE_KEY = 'ww_mir_legend_save_v1';

  let uidCounter = 1;
  function nextId(prefix = 'id') {
    return prefix + '_' + Date.now().toString(36) + '_' + (uidCounter++);
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }
  function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
  }
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }
  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  class GameEngine {
    constructor() {
      this.resetState();
      this.onEvent = null; // UI 回调钩子
    }

    emit(type, payload) {
      if (typeof this.onEvent === 'function') {
        this.onEvent(type, payload);
      }
    }

    resetState() {
      this.time = 0;
      this.screenShake = 0;
      this.hitStop = 0;

      // 角色基础与持久化状态
      this.player = {
        name: '漂泊战神',
        lv: 1,
        exp: 0,
        gold: 500,
        ore: 20, // 黑铁矿
        x: 950,
        y: 700,
        vx: 0,
        vy: 0,
        facing: 0,
        hp: 360,
        mp: 160,
        atkCd: 0,
        dashCd: 0,
        potionCd: 0,
        dragonBuffTimer: 0,
        invulnTimer: 0,
        swingAnim: 0,
        swingType: 'normal',
        walkPhase: 0,
        targetId: null,
        moveTarget: null,
        kills: 0,
        bossKills: 0,
        skillCds: { halfmoon: 0, fire: 0, blink: 0, kaitian: 0, dragon: 0 },
      };

      // 装备穿戴 & 部位强化（无损继承核心）
      this.equipped = {};
      this.slotEnhance = {};
      D.SLOTS.forEach(s => {
        this.equipped[s.key] = null;
        this.slotEnhance[s.key] = { lv: 0, blessing: 0 };
      });

      // 初始赠礼：一把新手法宝青铜短刃 + 轻型玄甲
      this.equipped.weapon = this.generateItem(1, 1, 'weapon');
      this.equipped.armor = this.generateItem(1, 0, 'armor');

      // 背包（最大 80 格）
      this.bag = [];
      this.bagCap = 80;

      // 地图进度
      this.currentMapId = 'biqi_wild';
      this.lastCombatMapId = 'biqi_wild';
      this.unlockedMapIdx = 1; // 0: 比奇城, 1: 比奇野外 默认解锁

      // 各图 Boss 刷新倒计时（0 = 已就绪/存活）
      this.bossTimers = {};
      D.MAPS.forEach(m => {
        if (!m.safe) this.bossTimers[m.id] = 8; // 首次开局8秒刷首只Boss
      });

      // 良心免费内挂设置
      this.auto = {
        enabled: true,
        useSkills: true,
        autoPotionHp: 0.65,
        autoPotionMp: 0.35,
        autoPickup: true,
        autoEquipBetter: false,
        autoSalvageBelow: 1, // 自动回收 <= 精良(1) 的非升级装；-1 表示关闭
        autoChaseBoss: true,
        dodgeBossSkill: true,
      };

      // 实时战场实体（非持久化）
      this.mobs = [];
      this.drops = [];
      this.effects = [];
      this.floatTexts = [];
      this.afterimages = [];
      this.ambientParticles = [];
      this.logs = [];
      this.announcements = [];

      // 苍雷青龙灵兽（鸣潮风常驻协同灵兽）
      this.dragon = {
        active: true,
        x: this.player.x - 55,
        y: this.player.y - 35,
        angle: 0,
        atkCd: 0,
        breathCd: 0,
        trail: [],
      };

      this.recalcStats(true);
      this.enterMap(this.currentMapId, true);
      this.addLog('欢迎来到《鸣潮·传奇：苍雷霸业》！全功能免费内挂已就绪，零广告纯享刷宝。', '#5eead4');
    }

    // ========================================================
    // 属性计算（基础 + 装备 + 词条 + 部位强化继承 + 强化共鸣 + 套装羁绊）
    // ========================================================
    recalcStats(refillHpMp = false) {
      const p = this.player;
      const lv = p.lv;

      let baseAtk = 22 + lv * 9 + Math.floor(Math.pow(lv, 1.38) * 1.6);
      let baseDef = 10 + lv * 4 + Math.floor(Math.pow(lv, 1.28) * 0.85);
      let baseHp  = 300 + lv * 68 + Math.floor(Math.pow(lv, 1.48) * 10);
      let baseMp  = 140 + lv * 14;

      let atkPct = 0;
      let defPct = 0;
      let hpPct  = 0;
      let cutDmg = 20 + lv * 3;
      let lifesteal = 0.04; // 战神自带 4% 基础吸血
      let critRate = 0.08;
      let critDmg = 1.65;
      let atkSpd = 0;
      let skillDmg = 0;
      let dropRate = 0;
      let dragonPct = 0;

      const setCounts = {};
      let minEnh = 15;
      let totalEnh = 0;

      D.SLOTS.forEach(slot => {
        const enh = this.slotEnhance[slot.key] || { lv: 0, blessing: 0 };
        const enhData = enh.lv > 0 ? D.ENHANCE_TABLE[enh.lv] : null;
        if (enh.lv < minEnh) minEnh = enh.lv;
        totalEnh += enh.lv;

        const item = this.equipped[slot.key];
        const mult = enhData ? (1 + enhData.bonusPct) : 1;

        if (enhData) {
          baseAtk += enhData.flatAtk;
          baseDef += enhData.flatDef;
          baseHp  += enhData.flatHp;
        }

        if (item) {
          baseAtk += Math.round((item.atk || 0) * mult);
          baseDef += Math.round((item.def || 0) * mult);
          baseHp  += Math.round((item.hp  || 0) * mult);

          if (item.affixes) {
            item.affixes.forEach(af => {
              if (af.key === 'cutDmg') cutDmg += af.val;
              else if (af.key === 'lifesteal') lifesteal += af.val;
              else if (af.key === 'critRate') critRate += af.val;
              else if (af.key === 'critDmg') critDmg += af.val;
              else if (af.key === 'atkSpd') atkSpd += af.val;
              else if (af.key === 'atkPct') atkPct += af.val;
              else if (af.key === 'hpPct') hpPct += af.val;
              else if (af.key === 'skillDmg') skillDmg += af.val;
              else if (af.key === 'dropRate') dropRate += af.val;
            });
          }

          if (item.setId) {
            setCounts[item.setId] = (setCounts[item.setId] || 0) + 1;
          }
        }
      });

      // 套装羁绊激活
      const activeSets = [];
      Object.keys(setCounts).forEach(setId => {
        const count = setCounts[setId];
        const setCfg = D.SETS[setId];
        if (!setCfg) return;
        const tiers = [2, 4, 6];
        const unlocked = [];
        tiers.forEach(t => {
          if (count >= t && setCfg.bonuses[t]) {
            const b = setCfg.bonuses[t];
            unlocked.push({ pieces: t, desc: b.desc });
            if (b.atkPct) atkPct += b.atkPct;
            if (b.defPct) defPct += b.defPct;
            if (b.hpPct) hpPct += b.hpPct;
            if (b.cutDmg) cutDmg += b.cutDmg;
            if (b.lifesteal) lifesteal += b.lifesteal;
            if (b.critRate) critRate += b.critRate;
            if (b.critDmg) critDmg += b.critDmg;
            if (b.atkSpd) atkSpd += b.atkSpd;
            if (b.skillDmg) skillDmg += b.skillDmg;
            if (b.dropRate) dropRate += b.dropRate;
            if (b.dragonPct) dragonPct += b.dragonPct;
          }
        });
        activeSets.push({ id: setId, name: setCfg.name, color: setCfg.color, count, unlocked });
      });

      // 全身强化共鸣加成
      const activeResonances = [];
      D.ENHANCE_RESONANCE.forEach(r => {
        if (minEnh >= r.minLv) {
          activeResonances.push(r);
          if (r.atkPct) atkPct += r.atkPct;
          if (r.defPct) defPct += r.defPct;
          if (r.hpPct) hpPct += r.hpPct;
          if (r.cutDmg) cutDmg += r.cutDmg;
          if (r.lifesteal) lifesteal += r.lifesteal;
          if (r.critRate) critRate += r.critRate;
          if (r.critDmg) critDmg += r.critDmg;
          if (r.atkSpd) atkSpd += r.atkSpd;
          if (r.skillDmg) skillDmg += r.skillDmg;
        }
      });

      // 青龙狂暴光环临时加成
      const dragonBuff = p.dragonBuffTimer > 0;
      if (dragonBuff) {
        atkSpd += 0.25;
        lifesteal += 0.06;
        atkPct += 0.15;
      }

      const finalAtk = Math.round(baseAtk * (1 + atkPct));
      const finalDef = Math.round(baseDef * (1 + defPct));
      const finalMaxHp = Math.round(baseHp * (1 + hpPct));
      const finalMaxMp = Math.round(baseMp);

      critRate = clamp(critRate, 0.05, 0.90);
      lifesteal = clamp(lifesteal, 0.02, 0.65);
      atkSpd = clamp(atkSpd, 0, 2.2);

      // 综合战力计算
      const power = Math.round(
        finalAtk * 4.2 +
        finalDef * 3.1 +
        finalMaxHp * 0.45 +
        cutDmg * 3.5 +
        (critRate * 100) * 35 +
        (critDmg * 100) * 12 +
        (lifesteal * 100) * 45 +
        (atkSpd * 100) * 28 +
        (skillDmg * 100) * 25
      );

      this.stats = {
        atk: finalAtk,
        def: finalDef,
        maxHp: finalMaxHp,
        maxMp: finalMaxMp,
        cutDmg: Math.round(cutDmg),
        lifesteal,
        critRate,
        critDmg,
        atkSpd,
        skillDmg,
        dropRate,
        dragonPct,
        moveSpeed: 215 + Math.min(70, atkSpd * 35),
        power,
        minEnh,
        totalEnh,
        activeSets,
        activeResonances,
      };

      if (refillHpMp) {
        p.hp = this.stats.maxHp;
        p.mp = this.stats.maxMp;
      } else {
        p.hp = Math.min(p.hp, this.stats.maxHp);
        p.mp = Math.min(p.mp, this.stats.maxMp);
      }
    }

    // ========================================================
    // 装备生成器（6阶品质 + 经典名称 + 随机极品词条 + 评分）
    // ========================================================
    generateItem(tier, forcedRarity = null, forcedSlot = null) {
      tier = clamp(tier, 1, 8);
      const tCfg = D.TIER_ITEMS[tier];
      const slotObj = forcedSlot ? D.SLOT_MAP[forcedSlot] : D.SLOTS[randInt(0, D.SLOTS.length - 1)];
      const slotKey = slotObj.key;

      let rarityIdx = forcedRarity;
      if (rarityIdx === null) {
        const bonus = this.stats ? (this.stats.dropRate || 0) : 0;
        const r = Math.random();
        const redChance    = 0.012 * (1 + bonus);
        const orangeChance = 0.048 * (1 + bonus);
        const purpleChance = 0.14  * (1 + bonus * 0.7);
        const blueChance   = 0.30  * (1 + bonus * 0.4);
        const greenChance  = 0.58;
        if (r < redChance) rarityIdx = 5;
        else if (r < orangeChance) rarityIdx = 4;
        else if (r < purpleChance) rarityIdx = 3;
        else if (r < blueChance) rarityIdx = 2;
        else if (r < greenChance) rarityIdx = 1;
        else rarityIdx = 0;
      }
      rarityIdx = clamp(rarityIdx, 0, 5);
      const rar = D.RARITIES[rarityIdx];

      const names = tCfg.names[slotKey];
      const baseName = names[randInt(0, names.length - 1)];

      // 部位属性权重
      let atkW = 0.35, defW = 0.35, hpW = 0.40;
      if (slotKey === 'weapon') { atkW = 1.45; defW = 0.08; hpW = 0.20; }
      else if (slotKey === 'armor') { atkW = 0.15; defW = 1.35; hpW = 1.25; }
      else if (slotKey === 'helmet') { atkW = 0.18; defW = 0.85; hpW = 1.05; }
      else if (slotKey === 'neck') { atkW = 0.88; defW = 0.25; hpW = 0.45; }
      else if (slotKey === 'wristL' || slotKey === 'wristR') { atkW = 0.62; defW = 0.65; hpW = 0.55; }
      else if (slotKey === 'ringL' || slotKey === 'ringR') { atkW = 0.78; defW = 0.30; hpW = 0.55; }

      const roll = () => rand(0.88, 1.15);
      const atk = Math.max(0, Math.round(tCfg.atk * atkW * rar.mult * roll()));
      const def = Math.max(0, Math.round(tCfg.def * defW * rar.mult * roll()));
      const hp  = Math.max(0, Math.round(tCfg.hp  * hpW  * rar.mult * roll()));

      // 词条生成
      const affixCount = randInt(rar.affixMin, rar.affixMax);
      const pool = D.AFFIX_POOL.slice();
      const affixes = [];
      for (let i = 0; i < affixCount && pool.length > 0; i++) {
        const idx = randInt(0, pool.length - 1);
        const af = pool.splice(idx, 1)[0];
        let raw = rand(af.base[0], af.base[1]) * Math.pow(af.tierScale, tier - 1) * (0.85 + rarityIdx * 0.11);
        if (af.cap) raw = Math.min(af.cap, raw);
        const val = af.key === 'cutDmg' ? Math.round(raw) : Number(raw.toFixed(4));
        affixes.push({ key: af.key, name: af.name, val });
      }

      // 品质达到蓝色及以上才更容易携带套装印记（橙/红必带套装）
      let setId = null;
      if (tCfg.setId) {
        if (rarityIdx >= 4 || (rarityIdx === 3 && Math.random() < 0.78) || (rarityIdx === 2 && Math.random() < 0.45)) {
          setId = tCfg.setId;
        }
      }

      const item = {
        id: nextId('eq'),
        name: baseName,
        slot: slotKey,
        tier,
        reqLv: Math.max(1, tCfg.reqLv - (rarityIdx >= 4 ? 4 : 0)),
        rarity: rarityIdx,
        atk,
        def,
        hp,
        affixes,
        setId,
        weaponStyle: slotKey === 'weapon' ? tCfg.weaponStyle : null,
        locked: rarityIdx >= 4, // 传说/神品默认上锁防误回收
      };
      item.score = this.calcItemScore(item);
      return item;
    }

    calcItemScore(item) {
      if (!item) return 0;
      let s = (item.atk || 0) * 4.2 + (item.def || 0) * 3.1 + (item.hp || 0) * 0.45;
      if (item.affixes) {
        item.affixes.forEach(af => {
          if (af.key === 'cutDmg') s += af.val * 3.2;
          else if (af.key === 'lifesteal') s += af.val * 4200;
          else if (af.key === 'critRate') s += af.val * 3200;
          else if (af.key === 'critDmg') s += af.val * 1100;
          else if (af.key === 'atkSpd') s += af.val * 2600;
          else if (af.key === 'atkPct') s += af.val * 2800;
          else if (af.key === 'hpPct') s += af.val * 1600;
          else if (af.key === 'skillDmg') s += af.val * 2100;
          else if (af.key === 'dropRate') s += af.val * 1400;
        });
      }
      if (item.setId) s += item.tier * 180;
      return Math.round(s);
    }

    // ========================================================
    // 装备穿戴、回收、强化（部位无损继承）
    // ========================================================
    equipItem(itemId) {
      const idx = this.bag.findIndex(i => i.id === itemId);
      if (idx === -1) return false;
      const item = this.bag[idx];
      if (item.reqLv > this.player.lv) {
        this.addLog(`等级不足！穿戴【${item.name}】需要 Lv.${item.reqLv}`, '#f87171');
        return false;
      }
      const old = this.equipped[item.slot];
      this.equipped[item.slot] = item;
      this.bag.splice(idx, 1);
      if (old) this.bag.push(old);
      this.recalcStats(false);
      SFX.playPickup();
      const enhLv = this.slotEnhance[item.slot].lv;
      const enhMsg = enhLv > 0 ? `（自动无损继承 +${enhLv} 强化）` : '';
      this.addLog(`已穿戴【${item.name}】${enhMsg}`, D.RARITIES[item.rarity].color);
      this.emit('inventoryChanged');
      return true;
    }

    autoEquipAllBest() {
      let changed = 0;
      D.SLOTS.forEach(slot => {
        const cur = this.equipped[slot.key];
        const curScore = cur ? cur.score : 0;
        let bestIdx = -1;
        let bestScore = curScore;
        this.bag.forEach((item, idx) => {
          if (item.slot === slot.key && item.reqLv <= this.player.lv && item.score > bestScore) {
            bestScore = item.score;
            bestIdx = idx;
          }
        });
        if (bestIdx !== -1) {
          this.equipItem(this.bag[bestIdx].id);
          changed++;
        }
      });
      if (changed === 0) {
        this.addLog('当前穿戴已是背包最优配置。', '#94a3b8');
      }
      return changed;
    }

    toggleLockItem(itemId) {
      const item = this.bag.find(i => i.id === itemId);
      if (!item) return;
      item.locked = !item.locked;
      this.emit('inventoryChanged');
    }

    salvageValue(item) {
      const rar = D.RARITIES[item.rarity];
      const tierMult = Math.pow(1.62, item.tier - 1);
      return {
        gold: Math.round(rar.sellGold * tierMult),
        ore: Math.max(1, Math.round(rar.sellOre * (1 + (item.tier - 1) * 0.55))),
      };
    }

    salvageItem(itemId) {
      const idx = this.bag.findIndex(i => i.id === itemId);
      if (idx === -1) return false;
      const item = this.bag[idx];
      if (item.locked) {
        this.addLog(`【${item.name}】已锁定，请先解锁再回收。`, '#fbbf24');
        return false;
      }
      const val = this.salvageValue(item);
      this.player.gold += val.gold;
      this.player.ore += val.ore;
      this.bag.splice(idx, 1);
      SFX.playPickup();
      this.emit('inventoryChanged');
      return val;
    }

    salvageBatch(maxRarity) {
      let count = 0, totalGold = 0, totalOre = 0;
      const keep = [];
      this.bag.forEach(item => {
        if (!item.locked && item.rarity <= maxRarity) {
          const v = this.salvageValue(item);
          totalGold += v.gold;
          totalOre += v.ore;
          count++;
        } else {
          keep.push(item);
        }
      });
      this.bag = keep;
      if (count > 0) {
        this.player.gold += totalGold;
        this.player.ore += totalOre;
        SFX.playPickup();
        this.addLog(`一键回收 ${count} 件装备 → +${totalGold.toLocaleString()} 金币，+${totalOre} 黑铁矿`, '#d9b872');
        this.emit('inventoryChanged');
      } else {
        this.addLog('背包中没有符合条件的未锁定装备可回收。', '#94a3b8');
      }
      return { count, totalGold, totalOre };
    }

    enhanceSlot(slotKey) {
      const st = this.slotEnhance[slotKey];
      if (!st) return { ok: false, reason: '无效槽位' };
      if (st.lv >= 15) return { ok: false, reason: '已达最高强化 +15' };
      const nextCfg = D.ENHANCE_TABLE[st.lv + 1];
      if (this.player.gold < nextCfg.gold) {
        this.addLog(`金币不足！强化至 +${nextCfg.lv} 需要 ${nextCfg.gold.toLocaleString()} 金币。`, '#f87171');
        return { ok: false, reason: '金币不足' };
      }
      if (this.player.ore < nextCfg.ore) {
        this.addLog(`黑铁矿不足！强化至 +${nextCfg.lv} 需要 ${nextCfg.ore} 块黑铁矿。`, '#f87171');
        return { ok: false, reason: '黑铁矿不足' };
      }

      this.player.gold -= nextCfg.gold;
      this.player.ore -= nextCfg.ore;

      const guaranteed = st.blessing >= 100;
      const success = guaranteed || Math.random() < nextCfg.rate;

      if (success) {
        st.lv += 1;
        st.blessing = 0;
        this.recalcStats(false);
        SFX.playEnhance(true);
        const slotName = D.SLOT_MAP[slotKey].name;
        this.addLog(`★ 强化成功！【${slotName}】共鸣强化提升至 +${st.lv}（换装永久继承）！`, '#fbbf24');
        this.spawnEffect('enhance_burst', this.player.x, this.player.y, { color: '#fbbf24', radius: 95 });
        this.emit('enhanceResult', { success: true, slotKey, lv: st.lv });
        return { ok: true, success: true, lv: st.lv };
      } else {
        // 良心保底：不掉级不碎装，积累祝福值，满100必成
        const gain = Math.ceil(100 / Math.max(2, Math.round(1.5 / nextCfg.rate)));
        st.blessing = Math.min(100, st.blessing + gain);
        SFX.playEnhance(false);
        const slotName = D.SLOT_MAP[slotKey].name;
        this.addLog(`【${slotName}】共鸣波动未突破（不掉级），祝福值 +${gain}% → ${st.blessing}%`, '#94a3b8');
        this.emit('enhanceResult', { success: false, slotKey, lv: st.lv, blessing: st.blessing });
        return { ok: true, success: false, lv: st.lv, blessing: st.blessing };
      }
    }

    // ========================================================
    // 地图切换与怪物/Boss 生成
    // ========================================================
    enterMap(mapId, silent = false) {
      const map = D.MAP_BY_ID[mapId];
      if (!map) return false;
      if (!map.safe && map.index > this.unlockedMapIdx) {
        this.addLog(`【${map.name}】尚未解锁！请先击杀前一张地图的红名大 Boss。`, '#f87171');
        return false;
      }

      this.currentMapId = mapId;
      if (!map.safe) this.lastCombatMapId = mapId;

      this.mobs = [];
      this.drops = [];
      this.effects = [];
      this.floatTexts = [];
      this.afterimages = [];

      // 玩家出生点
      this.player.x = map.width * 0.5;
      this.player.y = map.safe ? map.height * 0.56 : map.height * 0.78;
      this.player.moveTarget = null;
      this.player.targetId = null;

      // 苍雷青龙跟随传送
      this.dragon.x = this.player.x - 56;
      this.dragon.y = this.player.y - 36;
      this.dragon.trail = [];

      // 生成环境声痕粒子
      this.ambientParticles = [];
      for (let i = 0; i < 42; i++) {
        this.ambientParticles.push({
          x: rand(0, map.width),
          y: rand(0, map.height),
          r: rand(1.2, 3.2),
          vy: rand(-16, -5),
          vx: rand(-6, 6),
          alpha: rand(0.15, 0.55),
          phase: rand(0, Math.PI * 2),
        });
      }

      if (map.safe) {
        this.player.hp = this.stats.maxHp;
        this.player.mp = this.stats.maxMp;
      } else {
        // 刷满普通怪 & 部分精英怪
        for (let i = 0; i < map.maxMobs; i++) {
          this.spawnMob(map, i < 3);
        }
        // 若该图 Boss 已就绪则立即刷新
        if ((this.bossTimers[map.id] || 0) <= 0) {
          this.spawnBoss(map);
        }
      }

      if (!silent) {
        this.addLog(`已传送至【${map.name}】 — ${map.sub}`, map.theme.accent);
        this.pushAnnouncement(`进入区域：${map.name}`, map.sub, map.theme.accent);
      }
      this.emit('mapChanged', map);
      return true;
    }

    spawnMob(map, isElite = false) {
      if (!map.mobs || map.mobs.length === 0) return;
      const tpl = map.mobs[randInt(0, map.mobs.length - 1)];
      let x, y;
      for (let tries = 0; tries < 10; tries++) {
        x = rand(120, map.width - 120);
        y = rand(120, map.height - 120);
        if (dist(x, y, this.player.x, this.player.y) > 220) break;
      }
      const mult = isElite ? 2.4 : 1.0;
      const mob = {
        id: nextId('mob'),
        name: (isElite ? '【精英】' : '') + tpl.name,
        isBoss: false,
        isElite,
        x, y,
        homeX: x, homeY: y,
        vx: 0, vy: 0,
        radius: tpl.radius * (isElite ? 1.22 : 1),
        color: isElite ? '#f59e0b' : tpl.color,
        shape: tpl.shape,
        maxHp: Math.round(tpl.hp * mult),
        hp: Math.round(tpl.hp * mult),
        atk: Math.round(tpl.atk * (isElite ? 1.45 : 1)),
        def: Math.round(tpl.def * (isElite ? 1.25 : 1)),
        exp: Math.round(tpl.exp * (isElite ? 3.2 : 1)),
        gold: Math.round(tpl.gold * (isElite ? 3.0 : 1)),
        ore: isElite ? Math.max(2, map.tier * 2) : (Math.random() < 0.35 ? 1 : 0),
        speed: tpl.speed,
        atkCd: rand(0.3, 1.1),
        stunTimer: 0,
        hitFlash: 0,
        wanderTimer: rand(1, 3),
        wanderAngle: rand(0, Math.PI * 2),
        tier: map.tier,
      };
      this.mobs.push(mob);
    }

    spawnBoss(map) {
      if (!map.boss) return;
      if (this.mobs.some(m => m.isBoss)) return;
      const b = map.boss;
      const x = map.width * 0.5;
      const y = map.height * 0.24;
      const boss = {
        id: nextId('boss'),
        name: b.name,
        title: b.title,
        isBoss: true,
        isElite: false,
        x, y,
        homeX: x, homeY: y,
        vx: 0, vy: 0,
        radius: b.radius,
        color: b.color,
        shape: b.shape,
        maxHp: b.hp,
        hp: b.hp,
        atk: b.atk,
        def: b.def,
        exp: b.exp,
        gold: b.gold,
        ore: b.ore,
        speed: b.speed,
        atkCd: 1.0,
        skillCd: b.skillCd * 0.7,
        skillCfg: {
          name: b.skillName,
          cd: b.skillCd,
          radius: b.skillRadius,
          mult: b.skillMult,
        },
        casting: null, // { x, y, radius, timer, duration, name }
        stunTimer: 0,
        hitFlash: 0,
        tier: map.tier,
      };
      this.mobs.push(boss);
      SFX.playBossAlert();
      this.addLog(`⚠ 红名领主【${b.name}】已降临【${map.name}】！击败必爆极品光柱！`, '#f43f5e');
      this.pushAnnouncement(`领主降临 · ${b.name}`, `${map.name} 出现红名大 Boss！`, '#f43f5e');
    }

    // ========================================================
    // 技能释放与战斗伤害核心
    // ========================================================
    castSkill(skillId, aimAngle = null) {
      const skill = D.SKILLS.find(s => s.id === skillId);
      if (!skill) return false;
      const p = this.player;
      if (p.skillCds[skillId] > 0) return false;
      if (p.mp < skill.mp) return false;

      const map = D.MAP_BY_ID[this.currentMapId];
      if (map.safe && skillId !== 'dragon') {
        this.addLog('比奇圣城为安全区，无法施放攻击技能。', '#94a3b8');
        return false;
      }

      p.mp -= skill.mp;
      p.skillCds[skillId] = skill.cd;
      SFX.playSkill(skillId);

      // 寻找方向或目标
      let target = this.getMobById(p.targetId) || this.findNearestMob(p.x, p.y, 460);
      let angle = aimAngle !== null ? aimAngle : (target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing);
      p.facing = angle;
      p.swingAnim = 1.0;
      p.swingType = skillId;

      const skillBoost = 1 + this.stats.skillDmg;

      if (skillId === 'halfmoon') {
        // 半月星弧：210°广域扇形 + 双倍吸血
        this.spawnEffect('halfmoon', p.x, p.y, { angle, radius: skill.range, color: '#5eead4' });
        this.mobs.slice().forEach(m => {
          const d = dist(p.x, p.y, m.x, m.y) - m.radius;
          if (d <= skill.range) {
            const a = Math.atan2(m.y - p.y, m.x - p.x);
            let diff = Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle)));
            if (diff <= 1.85 || d < 42) {
              this.dealDamageToMob(m, skill.mult * skillBoost, 1.2, 2.0, '半月');
            }
          }
        });
      } else if (skillId === 'fire') {
        // 烈火共鸣：鎏金烈火重斩 + 2.5倍切割
        const cx = p.x + Math.cos(angle) * 62;
        const cy = p.y + Math.sin(angle) * 62;
        this.spawnEffect('fire_slash', cx, cy, { angle, radius: 105, color: '#fb923c' });
        this.screenShake = Math.max(this.screenShake, 7);
        this.mobs.slice().forEach(m => {
          if (dist(cx, cy, m.x, m.y) - m.radius <= 105) {
            this.dealDamageToMob(m, skill.mult * skillBoost, 2.5, 1.3, '烈火');
          }
        });
      } else if (skillId === 'blink') {
        // 十步一杀：残影瞬移 + 麻痹
        const startX = p.x, startY = p.y;
        let destX, destY;
        if (target && dist(p.x, p.y, target.x, target.y) <= skill.range + 60) {
          const a = Math.atan2(target.y - p.y, target.x - p.x);
          destX = target.x - Math.cos(a) * Math.max(30, target.radius + 16);
          destY = target.y - Math.sin(a) * Math.max(30, target.radius + 16);
        } else {
          destX = p.x + Math.cos(angle) * 230;
          destY = p.y + Math.sin(angle) * 230;
        }
        destX = clamp(destX, 40, map.width - 40);
        destY = clamp(destY, 40, map.height - 40);

        // 生成鸣潮风残影链
        for (let i = 0; i < 5; i++) {
          const t = i / 5;
          this.afterimages.push({
            x: startX + (destX - startX) * t,
            y: startY + (destY - startY) * t,
            facing: angle,
            alpha: 0.65 - i * 0.1,
            color: '#38bdf8',
          });
        }
        p.x = destX;
        p.y = destY;
        p.invulnTimer = 0.45;
        this.spawnEffect('blink_nova', p.x, p.y, { radius: 130, color: '#38bdf8' });
        this.screenShake = Math.max(this.screenShake, 6);
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= 130) {
            m.stunTimer = Math.max(m.stunTimer, m.isBoss ? 1.1 : 2.0);
            this.dealDamageToMob(m, skill.mult * skillBoost, 1.8, 1.2, '十步一杀');
          }
        });
      } else if (skillId === 'kaitian') {
        // 开天鸣渊斩：共鸣解放级巨型金色剑气
        this.spawnEffect('kaitian_beam', p.x, p.y, { angle, length: skill.range, width: 92, color: '#f59e0b' });
        this.screenShake = Math.max(this.screenShake, 12);
        this.hitStop = 0.04;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        this.mobs.slice().forEach(m => {
          const dx = m.x - p.x, dy = m.y - p.y;
          const proj = dx * cos + dy * sin;
          const perp = Math.abs(-dx * sin + dy * cos);
          if (proj >= -25 && proj <= skill.range + m.radius && perp <= 58 + m.radius) {
            this.dealDamageToMob(m, skill.mult * skillBoost, 3.0, 1.5, '开天斩');
          }
        });
      } else if (skillId === 'dragon') {
        // 唤灵·苍雷青龙：召唤/强化 + 青龙雷暴 + 8秒狂暴吸血攻速光环
        this.dragon.active = true;
        this.dragon.x = p.x + Math.cos(angle) * 50;
        this.dragon.y = p.y + Math.sin(angle) * 50;
        p.dragonBuffTimer = 8.0;
        this.recalcStats(false);
        this.spawnEffect('dragon_roar', p.x, p.y, { radius: 220, color: '#2dd4bf' });
        this.screenShake = Math.max(this.screenShake, 8);
        this.spawnFloatText(p.x, p.y - 46, '苍雷青龙·共鸣觉醒!', '#5eead4', 16, true);
        if (!map.safe) {
          this.mobs.slice().forEach(m => {
            if (dist(p.x, p.y, m.x, m.y) - m.radius <= 220) {
              this.dealDamageToMob(m, skill.mult * skillBoost * (1 + this.stats.dragonPct), 1.5, 1.5, '青龙雷暴');
            }
          });
        }
      }
      return true;
    }

    performBasicAttack(target) {
      const p = this.player;
      const baseInterval = 0.62;
      p.atkCd = Math.max(0.18, baseInterval / (1 + this.stats.atkSpd));
      p.facing = Math.atan2(target.y - p.y, target.x - p.x);
      p.swingAnim = 1.0;
      p.swingType = 'normal';

      this.spawnEffect('slash_arc', p.x, p.y, { angle: p.facing, radius: 74, color: this.getWeaponGlowColor() });

      // 战神普攻自带小范围顺劈
      let hitCount = 0;
      this.mobs.slice().forEach(m => {
        if (m.id === target.id || (hitCount < 3 && dist(target.x, target.y, m.x, m.y) < 55 + m.radius)) {
          this.dealDamageToMob(m, 1.0, 1.0, 1.0, null);
          hitCount++;
        }
      });
    }

    dealDamageToMob(mob, atkMult, cutMult, lifestealMult, tag, isDragon = false) {
      if (!mob || mob.hp <= 0) return;
      const st = this.stats;
      const isCrit = Math.random() < st.critRate;
      const rawAtk = st.atk * atkMult * rand(0.92, 1.08);
      const mitigated = Math.max(rawAtk * 0.22, rawAtk - mob.def * 0.52);
      const physDmg = Math.round(mitigated * (isCrit ? st.critDmg : 1.0));
      const cutDmg = Math.round(st.cutDmg * cutMult * (isDragon ? 0.65 : 1.0));
      const totalDmg = Math.max(1, physDmg + cutDmg);

      mob.hp -= totalDmg;
      mob.hitFlash = 0.14;

      if (!isDragon) SFX.playSlash(isCrit);

      // 飘血跳字（区分暴击、切割、青龙）
      const color = isDragon ? '#5eead4' : (isCrit ? '#fbbf24' : '#f8fafc');
      const label = (isCrit ? '暴击 ' : '') + totalDmg.toLocaleString();
      this.spawnFloatText(mob.x + rand(-18, 18), mob.y - mob.radius - 10, label, color, isCrit ? 19 : 14, isCrit);
      if (cutDmg >= 80 && Math.random() < 0.65) {
        this.spawnFloatText(mob.x + rand(-24, 24), mob.y - mob.radius + 6, `切割+${cutDmg}`, '#f43f5e', 11, false);
      }

      // 攻击吸血
      const heal = Math.round(totalDmg * st.lifesteal * lifestealMult);
      if (heal > 0 && this.player.hp < st.maxHp) {
        this.player.hp = Math.min(st.maxHp, this.player.hp + heal);
        if (heal >= st.maxHp * 0.03) {
          this.spawnFloatText(this.player.x + rand(-12, 12), this.player.y - 36, `+${heal}`, '#4ade80', 12, false);
        }
      }

      if (mob.hp <= 0) {
        this.onMobKilled(mob);
      }
    }

    onMobKilled(mob) {
      const idx = this.mobs.findIndex(m => m.id === mob.id);
      if (idx !== -1) this.mobs.splice(idx, 1);

      const p = this.player;
      p.kills++;
      if (mob.isBoss) p.bossKills++;

      // 死亡声痕粒子爆发
      this.spawnEffect('mob_death', mob.x, mob.y, { color: mob.color, radius: mob.radius * 1.8 });

      // 经验与基础货币
      this.gainExp(mob.exp);
      const goldGain = Math.round(mob.gold * rand(0.85, 1.25));
      this.spawnDrop(mob.x + rand(-22, 22), mob.y + rand(-22, 22), 'gold', { amount: goldGain });
      if (mob.ore > 0) {
        this.spawnDrop(mob.x + rand(-26, 26), mob.y + rand(-26, 26), 'ore', { amount: mob.ore });
      }

      const map = D.MAP_BY_ID[this.currentMapId];
      // 装备掉落计算
      if (mob.isBoss) {
        // 红名大 Boss 狂爆 5~7 件装备 + 必出高阶光柱！
        const dropCount = randInt(5, 7);
        for (let i = 0; i < dropCount; i++) {
          let forcedRar = null;
          if (i === 0) forcedRar = Math.random() < (0.28 + this.stats.dropRate * 0.35) ? 5 : 4; // 保底橙/红神光柱！
          else if (i === 1) forcedRar = Math.random() < 0.55 ? 4 : 3;
          else if (i === 2) forcedRar = 3;
          const dropTier = clamp(map.tier + (Math.random() < 0.25 ? 1 : 0), 1, 8);
          const item = this.generateItem(dropTier, forcedRar);
          const ang = (Math.PI * 2 * i) / dropCount + rand(-0.2, 0.2);
          const distR = rand(38, 92);
          this.spawnDrop(mob.x + Math.cos(ang) * distR, mob.y + Math.sin(ang) * distR, 'item', { item });
        }

        // 重置该图 Boss 刷新倒计时
        this.bossTimers[map.id] = map.bossRespawn;
        this.addLog(`★ 成功斩杀红名领主【${mob.name}】！满地极品光柱已掉落！`, '#fbbf24');

        // 解锁下一张地图！
        if (map.index === this.unlockedMapIdx && map.index < D.MAPS.length - 1) {
          this.unlockedMapIdx = map.index + 1;
          const nextMap = D.MAPS[this.unlockedMapIdx];
          this.addLog(`✦ 突破成功！新区域【${nextMap.name}】已解锁，可随时传送挑战！`, '#5eead4');
          this.pushAnnouncement(`新地图解锁 · ${nextMap.name}`, `已击杀 ${mob.name}，前往更强魔域打宝！`, '#5eead4');
          this.emit('mapUnlocked', nextMap);
        }
      } else if (mob.isElite) {
        // 精英怪必爆 1~2 件装备
        const count = Math.random() < 0.45 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const forcedRar = Math.random() < 0.25 ? 3 : (Math.random() < 0.65 ? 2 : null);
          const item = this.generateItem(map.tier, forcedRar);
          this.spawnDrop(mob.x + rand(-34, 34), mob.y + rand(-34, 34), 'item', { item });
        }
      } else {
        // 小怪约 26% 概率爆装备
        const chance = 0.26 * (1 + this.stats.dropRate * 0.35);
        if (Math.random() < chance) {
          const item = this.generateItem(map.tier, null);
          this.spawnDrop(mob.x + rand(-24, 24), mob.y + rand(-24, 24), 'item', { item });
        }
      }
    }

    spawnDrop(x, y, type, data) {
      const map = D.MAP_BY_ID[this.currentMapId];
      const drop = {
        id: nextId('drop'),
        x: clamp(x, 40, map.width - 40),
        y: clamp(y, 40, map.height - 40),
        type,
        data,
        age: 0,
        ttl: 90,
      };
      this.drops.push(drop);
      if (type === 'item') {
        const rar = data.item.rarity;
        if (rar >= 2) SFX.playLoot(rar);
        if (rar >= 4) {
          const rName = D.RARITIES[rar].name;
          this.addLog(`★ 极品爆落！【${rName}·${data.item.name}】冲天光柱显现！`, D.RARITIES[rar].color);
        }
      }
    }

    pickupDrop(drop) {
      const idx = this.drops.findIndex(d => d.id === drop.id);
      if (idx !== -1) this.drops.splice(idx, 1);

      if (drop.type === 'gold') {
        this.player.gold += drop.data.amount;
        this.spawnFloatText(drop.x, drop.y - 12, `+${drop.data.amount} 金币`, '#facc15', 11, false);
        SFX.playPickup();
      } else if (drop.type === 'ore') {
        this.player.ore += drop.data.amount;
        this.spawnFloatText(drop.x, drop.y - 12, `+${drop.data.amount} 黑铁矿`, '#94a3b8', 11, false);
        SFX.playPickup();
      } else if (drop.type === 'item') {
        const item = drop.data.item;
        const cur = this.equipped[item.slot];
        const isUpgrade = (!cur || item.score > cur.score) && item.reqLv <= this.player.lv;

        // 良心内挂：自动穿戴更强装备
        if (this.auto.enabled && this.auto.autoEquipBetter && isUpgrade) {
          this.equipped[item.slot] = item;
          if (cur) {
            if (cur.rarity <= this.auto.autoSalvageBelow && !cur.locked) {
              const v = this.salvageValue(cur);
              this.player.gold += v.gold;
              this.player.ore += v.ore;
            } else if (this.bag.length < this.bagCap) {
              this.bag.push(cur);
            }
          }
          this.recalcStats(false);
          this.addLog(`自动换装：穿戴【${item.name}】战力提升！`, D.RARITIES[item.rarity].color);
          this.emit('inventoryChanged');
          SFX.playPickup();
          return;
        }

        // 良心内挂：按品质自动回收废装（若开启自动回收且低于阈值且不是更好装备，或者背包满了）
        const shouldAutoSalvage =
          (this.auto.autoSalvageBelow >= 0 && item.rarity <= this.auto.autoSalvageBelow && !item.locked && !isUpgrade) ||
          this.bag.length >= this.bagCap;

        if (shouldAutoSalvage) {
          const v = this.salvageValue(item);
          this.player.gold += v.gold;
          this.player.ore += v.ore;
          this.spawnFloatText(this.player.x, this.player.y - 46, `自动回收 +${v.gold}金 +${v.ore}矿`, '#d9b872', 11, false);
          SFX.playPickup();
        } else {
          this.bag.push(item);
          this.spawnFloatText(drop.x, drop.y - 16, `获得 [${item.name}]`, D.RARITIES[item.rarity].color, 12, item.rarity >= 4);
          SFX.playPickup();
          this.emit('inventoryChanged');
        }
      }
    }

    gainExp(amount) {
      const p = this.player;
      p.exp += amount;
      let leveled = false;
      while (p.exp >= D.expForLevel(p.lv) && p.lv < 150) {
        p.exp -= D.expForLevel(p.lv);
        p.lv += 1;
        leveled = true;
      }
      if (leveled) {
        this.recalcStats(true);
        SFX.playLevelUp();
        this.spawnEffect('level_up', p.x, p.y, { color: '#fbbf24', radius: 110 });
        this.spawnFloatText(p.x, p.y - 54, `LEVEL UP! Lv.${p.lv}`, '#fbbf24', 20, true);
        this.addLog(`✦ 共鸣突破！角色升至 Lv.${p.lv}，生命与内力完全恢复！`, '#fbbf24');
      }
    }

    usePotion(manual = false) {
      const p = this.player;
      if (p.potionCd > 0) return false;
      if (p.hp >= this.stats.maxHp && p.mp >= this.stats.maxMp) return false;
      p.potionCd = 1.6;
      const hpHeal = Math.round(this.stats.maxHp * 0.42);
      const mpHeal = Math.round(this.stats.maxMp * 0.55);
      p.hp = Math.min(this.stats.maxHp, p.hp + hpHeal);
      p.mp = Math.min(this.stats.maxMp, p.mp + mpHeal);
      this.spawnEffect('heal_ring', p.x, p.y, { color: '#4ade80', radius: 46 });
      this.spawnFloatText(p.x, p.y - 42, `+${hpHeal} HP`, '#4ade80', 13, false);
      if (manual) SFX.playPickup();
      return true;
    }

    dash(angle = null) {
      const p = this.player;
      if (p.dashCd > 0) return false;
      const map = D.MAP_BY_ID[this.currentMapId];
      const dir = angle !== null ? angle : p.facing;
      const startX = p.x, startY = p.y;
      const destX = clamp(p.x + Math.cos(dir) * 165, 36, map.width - 36);
      const destY = clamp(p.y + Math.sin(dir) * 165, 36, map.height - 36);
      for (let i = 0; i < 4; i++) {
        const t = i / 4;
        this.afterimages.push({
          x: startX + (destX - startX) * t,
          y: startY + (destY - startY) * t,
          facing: dir,
          alpha: 0.55 - i * 0.1,
          color: '#5eead4',
        });
      }
      p.x = destX;
      p.y = destY;
      p.dashCd = 1.8;
      p.invulnTimer = 0.35;
      SFX.playSkill('blink');
      return true;
    }

    getWeaponGlowColor() {
      const wEnh = this.slotEnhance.weapon ? this.slotEnhance.weapon.lv : 0;
      if (wEnh >= 15) return '#f43f5e';
      if (wEnh >= 12) return '#fbbf24';
      if (wEnh >= 10) return '#f59e0b';
      if (wEnh >= 7)  return '#5eead4';
      if (wEnh >= 4)  return '#38bdf8';
      const w = this.equipped.weapon;
      if (w && w.rarity >= 4) return D.RARITIES[w.rarity].color;
      return '#d9b872';
    }

    // ========================================================
    // 主帧更新循环 (dt 秒)
    // ========================================================
    update(dt, input) {
      dt = Math.min(dt, 0.05);
      this.time += dt;

      if (this.hitStop > 0) {
        this.hitStop -= dt;
        return;
      }
      if (this.screenShake > 0) {
        this.screenShake = Math.max(0, this.screenShake - dt * 28);
      }

      const p = this.player;
      const map = D.MAP_BY_ID[this.currentMapId];

      // 冷却与恢复
      if (p.atkCd > 0) p.atkCd = Math.max(0, p.atkCd - dt);
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.potionCd > 0) p.potionCd = Math.max(0, p.potionCd - dt);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.swingAnim > 0) p.swingAnim = Math.max(0, p.swingAnim - dt * 4.2);

      if (p.dragonBuffTimer > 0) {
        p.dragonBuffTimer = Math.max(0, p.dragonBuffTimer - dt);
        if (p.dragonBuffTimer === 0) this.recalcStats(false);
      }

      Object.keys(p.skillCds).forEach(k => {
        if (p.skillCds[k] > 0) p.skillCds[k] = Math.max(0, p.skillCds[k] - dt);
      });

      // 自然回蓝与安全区极速回血
      p.mp = Math.min(this.stats.maxMp, p.mp + (map.safe ? 60 : 9) * dt);
      if (map.safe) {
        p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.maxHp * 0.35 * dt);
      } else {
        p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.maxHp * 0.012 * dt);
      }

      // 所有已解锁地图的 Boss 刷新倒计时在后台同步计时
      D.MAPS.forEach(m => {
        if (!m.safe && m.index <= this.unlockedMapIdx) {
          if (this.bossTimers[m.id] > 0) {
            this.bossTimers[m.id] = Math.max(0, this.bossTimers[m.id] - dt);
            if (this.bossTimers[m.id] === 0) {
              if (m.id === this.currentMapId) {
                this.spawnBoss(m);
              } else {
                this.addLog(`⚠ 【${m.name}】红名领主【${m.boss.name}】已刷新！可点击地图追踪前往。`, '#f43f5e');
              }
            }
          }
        }
      });

      // 自动喝药（良心内挂随时生效）
      if (this.auto.enabled && !map.safe) {
        if (p.hp / this.stats.maxHp <= this.auto.autoPotionHp || p.mp / this.stats.maxMp <= this.auto.autoPotionMp) {
          this.usePotion(false);
        }
      }

      // 玩家移动与挂机控制
      let moveX = input ? input.moveX : 0;
      let moveY = input ? input.moveY : 0;
      const manualMoving = Math.abs(moveX) > 0.01 || Math.abs(moveY) > 0.01;

      if (manualMoving) {
        p.moveTarget = null;
        const len = Math.hypot(moveX, moveY);
        moveX /= len;
        moveY /= len;
        p.vx = moveX * this.stats.moveSpeed;
        p.vy = moveY * this.stats.moveSpeed;
        p.facing = Math.atan2(moveY, moveX);
        p.walkPhase += dt * 11;
      } else if (p.moveTarget) {
        const dx = p.moveTarget.x - p.x;
        const dy = p.moveTarget.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 10) {
          p.moveTarget = null;
          p.vx = 0; p.vy = 0;
        } else {
          p.vx = (dx / d) * this.stats.moveSpeed;
          p.vy = (dy / d) * this.stats.moveSpeed;
          p.facing = Math.atan2(dy, dx);
          p.walkPhase += dt * 11;
        }
      } else if (this.auto.enabled && !map.safe) {
        this.updateAutoAI(dt, map);
      } else {
        p.vx = 0;
        p.vy = 0;
      }

      p.x = clamp(p.x + p.vx * dt, 36, map.width - 36);
      p.y = clamp(p.y + p.vy * dt, 36, map.height - 36);

      // 手动普攻（当玩家不在挂机、有锁定目标且靠近时自动平砍）
      if (!this.auto.enabled && !map.safe && p.atkCd <= 0) {
        const tgt = this.getMobById(p.targetId) || this.findNearestMob(p.x, p.y, 85);
        if (tgt && dist(p.x, p.y, tgt.x, tgt.y) <= 68 + tgt.radius) {
          this.performBasicAttack(tgt);
        }
      }

      // 苍雷青龙灵兽 AI 更新
      this.updateDragon(dt, map);

      // 怪物补刷与 AI 更新
      if (!map.safe) {
        const normalCount = this.mobs.filter(m => !m.isBoss).length;
        if (normalCount < map.maxMobs && Math.random() < dt * 1.4) {
          const hasElites = this.mobs.filter(m => m.isElite).length;
          this.spawnMob(map, hasElites < 3 && Math.random() < 0.25);
        }
        this.updateMobs(dt, map);
      }

      // 掉落物更新与自动拾取
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const dr = this.drops[i];
        dr.age += dt;
        if (dr.age >= dr.ttl) {
          this.drops.splice(i, 1);
          continue;
        }
        const d = dist(p.x, p.y, dr.x, dr.y);
        // 近身磁吸拾取
        if (d < (this.auto.autoPickup ? 110 : 54)) {
          if (d < 30) {
            this.pickupDrop(dr);
          } else {
            const ang = Math.atan2(p.y - dr.y, p.x - dr.x);
            dr.x += Math.cos(ang) * 340 * dt;
            dr.y += Math.sin(ang) * 340 * dt;
          }
        }
      }

      // 特效、残影、飘字、环境粒子更新
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const ef = this.effects[i];
        ef.age += dt;
        if (ef.age >= ef.duration) this.effects.splice(i, 1);
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].alpha -= dt * 2.2;
        if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.age += dt;
        ft.y -= ft.vy * dt;
        if (ft.age >= ft.duration) this.floatTexts.splice(i, 1);
      }
      for (let i = this.announcements.length - 1; i >= 0; i--) {
        this.announcements[i].age += dt;
        if (this.announcements[i].age >= 3.8) this.announcements.splice(i, 1);
      }
      this.ambientParticles.forEach(pt => {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.y < 0) { pt.y = map.height; pt.x = rand(0, map.width); }
        if (pt.x < 0) pt.x = map.width;
        if (pt.x > map.width) pt.x = 0;
      });
    }

    updateAutoAI(dt, map) {
      const p = this.player;

      // 1. 若有 Boss 正在蓄力红圈且玩家在圈内，智能闪避！
      if (this.auto.dodgeBossSkill) {
        const castingBoss = this.mobs.find(m => m.isBoss && m.casting);
        if (castingBoss) {
          const c = castingBoss.casting;
          const d = dist(p.x, p.y, c.x, c.y);
          if (d < c.radius + 18) {
            const away = Math.atan2(p.y - c.y, p.x - c.x);
            if (p.dashCd <= 0 && c.timer < 0.55) {
              this.dash(away);
              return;
            }
            p.vx = Math.cos(away) * this.stats.moveSpeed;
            p.vy = Math.sin(away) * this.stats.moveSpeed;
            p.facing = away;
            p.walkPhase += dt * 11;
            return;
          }
        }
      }

      // 2. 优先捡取附近高价值掉落光柱（橙/红/紫或近距离掉落）
      if (this.auto.autoPickup && this.drops.length > 0) {
        let bestDrop = null;
        let bestScore = Infinity;
        for (const dr of this.drops) {
          const d = dist(p.x, p.y, dr.x, dr.y);
          const priority = dr.type === 'item' && dr.data.item.rarity >= 3 ? 0.35 : 1.0;
          if (d < 320 && d * priority < bestScore) {
            bestScore = d * priority;
            bestDrop = dr;
          }
        }
        if (bestDrop && dist(p.x, p.y, bestDrop.x, bestDrop.y) > 26) {
          const ang = Math.atan2(bestDrop.y - p.y, bestDrop.x - p.x);
          p.vx = Math.cos(ang) * this.stats.moveSpeed;
          p.vy = Math.sin(ang) * this.stats.moveSpeed;
          p.facing = ang;
          p.walkPhase += dt * 11;
          return;
        }
      }

      // 3. 寻敌（优先追踪本图红名 Boss -> 精英 -> 最近小怪）
      let target = null;
      if (this.auto.autoChaseBoss) {
        target = this.mobs.find(m => m.isBoss) || null;
      }
      if (!target) {
        target = this.getMobById(p.targetId);
      }
      if (!target) {
        target = this.findNearestMob(p.x, p.y, 9999);
      }
      if (!target) {
        p.vx = 0; p.vy = 0;
        return;
      }
      p.targetId = target.id;

      const d = dist(p.x, p.y, target.x, target.y);
      const ang = Math.atan2(target.y - p.y, target.x - p.x);
      p.facing = ang;

      // 4. 智能施放技能
      if (this.auto.useSkills) {
        if (p.skillCds.dragon <= 0 && p.mp >= 35) {
          this.castSkill('dragon', ang);
        } else if (d > 140 && d < 360 && p.skillCds.blink <= 0 && p.mp >= 26) {
          this.castSkill('blink', ang);
          return;
        } else if (d <= 290 && p.skillCds.kaitian <= 0 && p.mp >= 40) {
          this.castSkill('kaitian', ang);
        } else if (d <= 110 + target.radius && p.skillCds.fire <= 0 && p.mp >= 22) {
          this.castSkill('fire', ang);
        } else if (d <= 130 + target.radius && p.skillCds.halfmoon <= 0 && p.mp >= 12) {
          this.castSkill('halfmoon', ang);
        }
      }

      // 5. 移动逼近或普攻
      const atkRange = 54 + target.radius;
      if (d > atkRange) {
        p.vx = Math.cos(ang) * this.stats.moveSpeed;
        p.vy = Math.sin(ang) * this.stats.moveSpeed;
        p.walkPhase += dt * 11;
      } else {
        p.vx = 0;
        p.vy = 0;
        if (p.atkCd <= 0) {
          this.performBasicAttack(target);
        }
      }
    }

    updateDragon(dt, map) {
      const dr = this.dragon;
      if (!dr.active) return;
      const p = this.player;
      if (dr.atkCd > 0) dr.atkCd -= dt;
      if (dr.breathCd > 0) dr.breathCd -= dt;

      // 寻找附近怪物攻击，否则绕主角优雅盘旋
      const target = !map.safe ? this.findNearestMob(p.x, p.y, 380) : null;
      let goalX, goalY;
      if (target) {
        const orbitAng = this.time * 2.4;
        goalX = target.x + Math.cos(orbitAng) * (target.radius + 54);
        goalY = target.y + Math.sin(orbitAng) * (target.radius + 54);
        if (dr.atkCd <= 0 && dist(dr.x, dr.y, target.x, target.y) < 190) {
          dr.atkCd = 0.85;
          const mult = 0.68 * (1 + this.stats.dragonPct);
          this.spawnEffect('dragon_lightning', dr.x, dr.y, { tx: target.x, ty: target.y, color: '#5eead4' });
          this.dealDamageToMob(target, mult, 0.8, 0.5, '青龙', true);
        }
      } else {
        const orbit = this.time * 1.5;
        goalX = p.x + Math.cos(orbit) * 68;
        goalY = p.y + Math.sin(orbit) * 46 - 16;
      }

      const dx = goalX - dr.x;
      const dy = goalY - dr.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        const spd = Math.min(340, 140 + d * 2.2);
        dr.x += (dx / d) * spd * dt;
        dr.y += (dy / d) * spd * dt;
        dr.angle = Math.atan2(dy, dx);
      }

      dr.trail.unshift({ x: dr.x, y: dr.y });
      if (dr.trail.length > 16) dr.trail.pop();
    }

    updateMobs(dt, map) {
      const p = this.player;
      for (const m of this.mobs) {
        if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
        if (m.atkCd > 0) m.atkCd -= dt;
        if (m.stunTimer > 0) {
          m.stunTimer = Math.max(0, m.stunTimer - dt);
          continue;
        }

        // Boss 预警技能处理
        if (m.isBoss && m.casting) {
          m.casting.timer -= dt;
          if (m.casting.timer <= 0) {
            const c = m.casting;
            m.casting = null;
            this.spawnEffect('boss_aoe', c.x, c.y, { radius: c.radius, color: m.color });
            this.screenShake = Math.max(this.screenShake, 9);
            if (dist(p.x, p.y, c.x, c.y) <= c.radius + 14) {
              this.damagePlayer(m.atk * m.skillCfg.mult, m.name + '·' + c.name);
            }
          }
          continue;
        }

        const d = dist(m.x, m.y, p.x, p.y);
        const aggroRange = m.isBoss ? 520 : 280;

        if (d < aggroRange) {
          // Boss 释放预警范围技
          if (m.isBoss && m.skillCfg) {
            m.skillCd -= dt;
            if (m.skillCd <= 0 && d <= m.skillCfg.radius + 90) {
              m.skillCd = m.skillCfg.cd;
              m.casting = {
                x: p.x,
                y: p.y,
                radius: m.skillCfg.radius,
                timer: 1.25,
                duration: 1.25,
                name: m.skillCfg.name,
              };
              this.spawnFloatText(m.x, m.y - m.radius - 20, `【${m.skillCfg.name}】蓄力!`, '#f43f5e', 14, true);
              continue;
            }
          }

          const stopDist = m.radius + 26;
          if (d > stopDist) {
            const ang = Math.atan2(p.y - m.y, p.x - m.x);
            m.x = clamp(m.x + Math.cos(ang) * m.speed * dt, 40, map.width - 40);
            m.y = clamp(m.y + Math.sin(ang) * m.speed * dt, 40, map.height - 40);
          } else if (m.atkCd <= 0) {
            m.atkCd = m.isBoss ? 1.15 : 1.35;
            this.damagePlayer(m.atk, m.name);
          }
        } else {
          // 自由巡逻
          m.wanderTimer = (m.wanderTimer || 2) - dt;
          if (m.wanderTimer <= 0) {
            m.wanderTimer = rand(1.5, 4.0);
            m.wanderAngle = rand(0, Math.PI * 2);
          }
          m.x = clamp(m.x + Math.cos(m.wanderAngle) * m.speed * 0.25 * dt, 50, map.width - 50);
          m.y = clamp(m.y + Math.sin(m.wanderAngle) * m.speed * 0.25 * dt, 50, map.height - 50);
        }
      }
    }

    damagePlayer(rawAtk, sourceName) {
      const p = this.player;
      if (p.invulnTimer > 0) {
        this.spawnFloatText(p.x, p.y - 40, '闪避!', '#5eead4', 13, false);
        return;
      }
      const dmg = Math.max(1, Math.round(rawAtk * rand(0.9, 1.1) - this.stats.def * 0.65));
      p.hp -= dmg;
      this.spawnFloatText(p.x + rand(-14, 14), p.y - 34, `-${dmg}`, '#f87171', 14, false);

      if (p.hp <= 0) {
        // 阵亡安全回城，不掉任何装备
        p.hp = this.stats.maxHp;
        p.mp = this.stats.maxMp;
        this.addLog(`你在与【${sourceName}】激战中力竭，已安全传送回比奇圣城复活（装备零损失）！`, '#f87171');
        this.pushAnnouncement('安全复活', '装备无损，可在比奇强化装备后再次出征！', '#d9b872');
        this.enterMap('biqi_city', true);
      }
    }

    // ========================================================
    // 工具与特效辅助
    // ========================================================
    getMobById(id) {
      if (!id) return null;
      return this.mobs.find(m => m.id === id) || null;
    }

    findNearestMob(x, y, maxDist) {
      let best = null, bestD = maxDist;
      for (const m of this.mobs) {
        const d = dist(x, y, m.x, m.y);
        if (d < bestD) { bestD = d; best = m; }
      }
      return best;
    }

    spawnEffect(type, x, y, opts = {}) {
      const durations = {
        slash_arc: 0.22,
        halfmoon: 0.34,
        fire_slash: 0.42,
        blink_nova: 0.42,
        kaitian_beam: 0.56,
        dragon_roar: 0.65,
        dragon_lightning: 0.22,
        boss_aoe: 0.48,
        mob_death: 0.38,
        heal_ring: 0.45,
        level_up: 0.85,
        enhance_burst: 0.65,
      };
      this.effects.push({
        type,
        x,
        y,
        age: 0,
        duration: opts.duration || durations[type] || 0.35,
        ...opts,
      });
    }

    spawnFloatText(x, y, text, color, size = 14, bold = false) {
      if (this.floatTexts.length > 60) this.floatTexts.shift();
      this.floatTexts.push({
        x, y, text, color, size, bold,
        vy: bold ? 52 : 36,
        age: 0,
        duration: bold ? 1.05 : 0.82,
      });
    }

    addLog(msg, color = '#cbd5e1') {
      const d = new Date();
      const ts = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
      this.logs.unshift({ ts, msg, color });
      if (this.logs.length > 60) this.logs.pop();
      this.emit('logAdded');
    }

    pushAnnouncement(title, sub, color = '#d9b872') {
      this.announcements.push({ title, sub, color, age: 0 });
    }

    // ========================================================
    // 持久化存档、离线挂机收益、JSON 导入/导出
    // ========================================================
    exportSaveData() {
      return {
        version: 1,
        savedAt: Date.now(),
        player: {
          name: this.player.name,
          lv: this.player.lv,
          exp: this.player.exp,
          gold: this.player.gold,
          ore: this.player.ore,
          kills: this.player.kills,
          bossKills: this.player.bossKills,
        },
        equipped: this.equipped,
        slotEnhance: this.slotEnhance,
        bag: this.bag,
        currentMapId: this.currentMapId,
        lastCombatMapId: this.lastCombatMapId,
        unlockedMapIdx: this.unlockedMapIdx,
        bossTimers: this.bossTimers,
        auto: this.auto,
        muted: SFX.muted,
      };
    }

    saveGame(silent = true) {
      try {
        const data = this.exportSaveData();
        localStorage.setItem(SAVE_KEY, JSON.stringify(data));
        if (!silent) this.addLog('存档已安全保存至本地浏览器！', '#5eead4');
        return true;
      } catch (e) {
        return false;
      }
    }

    loadGame(rawData = null) {
      try {
        let data = rawData;
        if (!data) {
          const str = localStorage.getItem(SAVE_KEY);
          if (!str) return null;
          data = JSON.parse(str);
        }
        if (!data || !data.player) return null;

        Object.assign(this.player, data.player);
        this.equipped = {};
        this.slotEnhance = {};
        D.SLOTS.forEach(s => {
          this.equipped[s.key] = (data.equipped && data.equipped[s.key]) || null;
          this.slotEnhance[s.key] = (data.slotEnhance && data.slotEnhance[s.key]) || { lv: 0, blessing: 0 };
        });
        this.bag = Array.isArray(data.bag) ? data.bag : [];
        this.unlockedMapIdx = clamp(data.unlockedMapIdx || 1, 1, D.MAPS.length - 1);
        this.lastCombatMapId = (data.lastCombatMapId && D.MAP_BY_ID[data.lastCombatMapId]) ? data.lastCombatMapId : 'biqi_wild';
        this.currentMapId = (data.currentMapId && D.MAP_BY_ID[data.currentMapId]) ? data.currentMapId : this.lastCombatMapId;
        if (data.bossTimers) Object.assign(this.bossTimers, data.bossTimers);
        if (data.auto) Object.assign(this.auto, data.auto);
        if (typeof data.muted === 'boolean') SFX.setMuted(data.muted);

        this.recalcStats(true);
        this.enterMap(this.currentMapId, true);

        // 计算离线挂机收益（离线 >= 60秒，上限 24 小时）
        let offlineReport = null;
        if (!rawData && data.savedAt) {
          const elapsedSec = Math.floor((Date.now() - data.savedAt) / 1000);
          if (elapsedSec >= 60) {
            offlineReport = this.applyOfflineProgress(Math.min(elapsedSec, 86400));
          }
        }
        this.emit('inventoryChanged');
        return { loaded: true, offlineReport };
      } catch (e) {
        return null;
      }
    }

    applyOfflineProgress(seconds) {
      const map = D.MAP_BY_ID[this.lastCombatMapId] || D.MAPS[1];
      if (!map || map.safe) return null;

      // 基于当前挂机地图的常规刷怪速率模拟离线产出
      const avgMob = map.mobs[1] || map.mobs[0];
      const killsPerMin = clamp(12 + this.stats.atkSpd * 8, 10, 28);
      const totalKills = Math.floor((seconds / 60) * killsPerMin);
      const bossKills = Math.floor(seconds / Math.max(90, map.bossRespawn * 1.6));

      const expGain = Math.round(totalKills * avgMob.exp * 0.72 + bossKills * map.boss.exp * 0.65);
      let goldGain = Math.round(totalKills * avgMob.gold * 0.78 + bossKills * map.boss.gold * 0.75);
      let oreGain = Math.round(totalKills * 0.42 * map.tier + bossKills * map.boss.ore * 0.7);

      const oldLv = this.player.lv;
      this.gainExp(expGain);
      this.player.kills += totalKills;
      this.player.bossKills += bossKills;

      // 生成离线极品装备（按离线时长给 1~8 件蓝~红装）
      const gearDrops = [];
      const gearCount = clamp(Math.floor(seconds / 240) + bossKills, 1, 8);
      let autoSalvagedCount = 0;
      for (let i = 0; i < gearCount; i++) {
        const minRar = bossKills > 0 && i === 0 ? 3 : 2;
        const rar = Math.max(minRar, Math.random() < 0.14 ? 4 : (Math.random() < 0.45 ? 3 : 2));
        const item = this.generateItem(map.tier, rar);
        if (this.bag.length < this.bagCap) {
          this.bag.push(item);
          gearDrops.push(item);
        } else {
          const v = this.salvageValue(item);
          goldGain += v.gold;
          oreGain += v.ore;
          autoSalvagedCount++;
        }
      }

      this.player.gold += goldGain;
      this.player.ore += oreGain;

      return {
        seconds,
        mapName: map.name,
        totalKills,
        bossKills,
        expGain,
        goldGain,
        oreGain,
        lvUp: this.player.lv - oldLv,
        gearDrops,
        autoSalvagedCount,
      };
    }
  }

  global.GameEngine = GameEngine;
})(window);
