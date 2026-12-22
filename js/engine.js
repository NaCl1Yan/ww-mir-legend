// ============================================================
// 鸣潮·传奇：苍雷霸业 v2.0 — 核心游戏引擎
// （暗金装备 + 暗黑4威能法典刻印 + 5层暗黑4技能树 + 装备外观幻化 + 传奇特戒特效）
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

  function tierToVisual(slot, tier) {
    if (slot === 'weapon') {
      const map = [null, 'iron', 'axe', 'crescent', 'scepter', 'twinblade', 'tulong', 'kaitian', 'kaitian'];
      return map[clamp(tier, 1, 8)] || 'iron';
    }
    if (slot === 'armor') {
      if (tier >= 7) return 'emperor';
      if (tier === 6) return 'thunder';
      if (tier === 5) return 'chiyue';
      if (tier === 4) return 'zuma';
      if (tier >= 2) return 'woma';
      return 'novice';
    }
    if (slot === 'helmet') {
      if (tier >= 7) return 'halo';
      if (tier === 6) return 'crimson';
      if (tier >= 4) return 'horn';
      if (tier >= 2) return 'circlet';
      return 'none';
    }
    return null;
  }

  class GameEngine {
    constructor() {
      this.resetState();
      this.onEvent = null;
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

      this.player = {
        name: '漂泊战神',
        lv: 1,
        exp: 0,
        gold: 500,
        ore: 20,
        x: 950,
        y: 700,
        vx: 0,
        vy: 0,
        facing: 0,
        hp: 360,
        mp: 160,
        shield: 0,
        shieldCd: 0,
        reviveCd: 0,
        galeStacks: 0,
        galeTimer: 0,
        hitCounter: 0,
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

      // 装备穿戴 & 部位强化（无损继承）
      this.equipped = {};
      this.slotEnhance = {};
      D.SLOTS.forEach(s => {
        this.equipped[s.key] = null;
        this.slotEnhance[s.key] = { lv: 0, blessing: 0 };
      });

      // 暗黑4 技能树加点
      this.skillRanks = {};
      D.SKILL_TREE_NODES.forEach(n => { this.skillRanks[n.id] = 0; });

      // 暗黑4 暗金威能法典（aspectId -> 历史最高 Roll 值）
      this.codex = {};

      // 外观幻化衣橱（'auto' = 跟随当前穿戴装备）
      this.transmog = { weapon: 'auto', armor: 'auto', helmet: 'auto' };
      this.unlockedAppearances = {
        weapon: ['iron'],
        armor: ['novice'],
        helmet: ['none'],
      };

      // 初始赠礼
      this.equipped.weapon = this.generateItem(1, 1, 'weapon');
      this.equipped.armor = this.generateItem(1, 0, 'armor');

      this.bag = [];
      this.bagCap = 80;

      this.currentMapId = 'biqi_wild';
      this.lastCombatMapId = 'biqi_wild';
      this.unlockedMapIdx = 1;

      this.bossTimers = {};
      D.MAPS.forEach(m => {
        if (!m.safe) this.bossTimers[m.id] = 8;
      });

      this.auto = {
        enabled: true,
        useSkills: true,
        autoPotionHp: 0.65,
        autoPotionMp: 0.35,
        autoPickup: true,
        autoEquipBetter: false,
        autoSalvageBelow: 1,
        autoChaseBoss: true,
        dodgeBossSkill: true,
      };

      // 实时战场实体
      this.mobs = [];
      this.drops = [];
      this.effects = [];
      this.floatTexts = [];
      this.afterimages = [];
      this.ambientParticles = [];
      this.clones = [];       // 影刃分身威能召唤的鸣潮星辉分身
      this.groundZones = [];  // 灼烧火海等地面持续区域
      this.logs = [];
      this.announcements = [];

      // 苍雷青龙主灵兽 & 副灵兽（双龙威能激活）
      this.dragon = { active: true, x: this.player.x - 55, y: this.player.y - 35, angle: 0, atkCd: 0, trail: [] };
      this.dragon2 = { active: false, x: this.player.x + 55, y: this.player.y - 35, angle: 0, atkCd: 0, trail: [] };

      this.recalcStats(true);
      this.enterMap(this.currentMapId, true);
      this.addLog('欢迎来到《鸣潮·传奇：苍雷霸业》v2.0！新增暗金威能法典、暗黑4技能树与神兵幻化外观！', '#e6b35a');
    }

    // ========================================================
    // 技能树、暗金威能、特戒特效与外观查询辅助
    // ========================================================
    getNodeRank(id) {
      return (this.skillRanks && this.skillRanks[id]) || 0;
    }

    getTotalSkillPoints() {
      // Lv.1 自带 1 点技能点，之后每升 1 级 +1 点
      return Math.max(1, this.player.lv);
    }

    getSpentSkillPoints() {
      let sum = 0;
      for (const n of D.SKILL_TREE_NODES) {
        sum += this.getNodeRank(n.id);
      }
      return sum;
    }

    getAvailableSkillPoints() {
      return Math.max(0, this.getTotalSkillPoints() - this.getSpentSkillPoints());
    }

    getTierSpentBefore(tier) {
      let sum = 0;
      for (const n of D.SKILL_TREE_NODES) {
        if (n.tier < tier) sum += this.getNodeRank(n.id);
      }
      return sum;
    }

    canUpgradeSkillNode(nodeId) {
      const node = D.SKILL_NODE_MAP[nodeId];
      if (!node) return { ok: false, reason: '节点不存在' };
      if (this.getAvailableSkillPoints() <= 0) return { ok: false, reason: '剩余技能点不足' };
      const cur = this.getNodeRank(nodeId);
      if (cur >= node.maxRank) return { ok: false, reason: '已满级' };

      const tierCfg = D.SKILL_TREE_TIERS.find(t => t.tier === node.tier);
      const spentBefore = this.getTierSpentBefore(node.tier);
      if (tierCfg && spentBefore < tierCfg.reqSpent) {
        return { ok: false, reason: `需在前置层级投入至少 ${tierCfg.reqSpent} 点（当前 ${spentBefore}）` };
      }

      // 互斥关键被动检查（第5层三选一）
      if (node.keystone) {
        const otherKey = D.SKILL_TREE_NODES.find(n => n.keystone && n.id !== nodeId && this.getNodeRank(n.id) > 0);
        if (otherKey) {
          return { ok: false, reason: `终极关键被动仅限三选一（已选：${otherKey.name}）` };
        }
      }
      return { ok: true };
    }

    upgradeSkillNode(nodeId) {
      const chk = this.canUpgradeSkillNode(nodeId);
      if (!chk.ok) {
        this.addLog(chk.reason, '#f87171');
        return false;
      }
      this.skillRanks[nodeId] = this.getNodeRank(nodeId) + 1;
      this.recalcStats(false);
      SFX.playEnhance(true);
      const node = D.SKILL_NODE_MAP[nodeId];
      this.addLog(`✦ 技能树突破：【${node.name}】提升至 ${this.skillRanks[nodeId]}/${node.maxRank} 级！`, '#5eead4');
      this.emit('skillTreeChanged');
      return true;
    }

    resetSkillTree() {
      if (this.getSpentSkillPoints() === 0) return false;
      D.SKILL_TREE_NODES.forEach(n => { this.skillRanks[n.id] = 0; });
      this.recalcStats(false);
      SFX.playPickup();
      this.addLog('✦ 已免费重置全部技能点，可自由构筑全新流派！', '#fbbf24');
      this.emit('skillTreeChanged');
      return true;
    }

    // 获取当前穿戴暗金装中生效的威能数值（同名取最高 Roll，0 表示未激活）
    getAspectVal(aspectId) {
      return (this.activeAspects && this.activeAspects[aspectId]) || 0;
    }

    hasSpecialEffect(effId) {
      return !!(this.activeSpecials && this.activeSpecials[effId]);
    }

    unlockAppearance(category, id) {
      if (!category || !id || !this.unlockedAppearances[category]) return;
      if (!this.unlockedAppearances[category].includes(id)) {
        this.unlockedAppearances[category].push(id);
      }
    }

    setTransmog(category, id) {
      if (!this.transmog[category]) return;
      if (id === 'auto' || (this.unlockedAppearances[category] && this.unlockedAppearances[category].includes(id))) {
        this.transmog[category] = id;
        SFX.playPickup();
        this.emit('appearanceChanged');
      }
    }

    getActiveAppearance() {
      const w = this.equipped.weapon;
      const a = this.equipped.armor;
      const h = this.equipped.helmet;
      const weaponId = this.transmog.weapon !== 'auto' ? this.transmog.weapon : (w ? (w.visualId || tierToVisual('weapon', w.tier)) : 'iron');
      const armorId  = this.transmog.armor  !== 'auto' ? this.transmog.armor  : (a ? (a.visualId || tierToVisual('armor', a.tier)) : 'novice');
      const helmetId = this.transmog.helmet !== 'auto' ? this.transmog.helmet : (h ? (h.visualId || tierToVisual('helmet', h.tier)) : 'none');

      let uniqueCount = 0;
      D.SLOTS.forEach(s => {
        if (this.equipped[s.key] && this.equipped[s.key].rarity === 6) uniqueCount++;
      });

      return {
        weapon: D.APPEARANCES.weapon.find(x => x.id === weaponId) || D.APPEARANCES.weapon[0],
        armor:  D.APPEARANCES.armor.find(x => x.id === armorId)   || D.APPEARANCES.armor[0],
        helmet: D.APPEARANCES.helmet.find(x => x.id === helmetId) || D.APPEARANCES.helmet[0],
        uniqueCount,
      };
    }

    // ========================================================
    // 威能法典：分解暗金收录威能 & 自由刻印至暗金装备
    // ========================================================
    recordAspectToCodex(aspect) {
      if (!aspect || !D.ASPECT_MAP[aspect.id]) return false;
      const prev = this.codex[aspect.id] || 0;
      if (aspect.val > prev) {
        this.codex[aspect.id] = aspect.val;
        const cfg = D.ASPECT_MAP[aspect.id];
        this.addLog(
          prev === 0
            ? `✦ 力量法典新收录暗金威能：【${cfg.name}】(${aspect.val}${cfg.unit})！`
            : `✦ 力量法典威能升级：【${cfg.name}】${prev}${cfg.unit} → ${aspect.val}${cfg.unit}！`,
          '#e6b35a'
        );
        return true;
      }
      return false;
    }

    extractUniqueItem(itemId) {
      const idx = this.bag.findIndex(i => i.id === itemId);
      if (idx === -1) return false;
      const item = this.bag[idx];
      if (item.rarity !== 6 || !item.aspect) {
        this.addLog('只有【暗金】装备才能分解萃取威能！', '#f87171');
        return false;
      }
      if (item.locked) {
        item.locked = false;
      }
      this.recordAspectToCodex(item.aspect);
      const val = this.salvageValue(item);
      this.player.gold += val.gold;
      this.player.ore += val.ore;
      this.bag.splice(idx, 1);
      SFX.playEnhance(true);
      this.addLog(`已分解暗金【${item.name}】并收录威能，获得 +${val.gold.toLocaleString()} 金币、+${val.ore} 黑铁矿。`, '#e6b35a');
      this.emit('inventoryChanged');
      this.emit('codexChanged');
      return true;
    }

    imprintAspect(targetItemId, aspectId) {
      const val = this.codex[aspectId];
      const cfg = D.ASPECT_MAP[aspectId];
      if (!val || !cfg) {
        this.addLog('该威能尚未收录进力量法典！', '#f87171');
        return false;
      }

      // 在已穿戴或背包中找到目标暗金装备
      let item = null;
      for (const s of D.SLOTS) {
        if (this.equipped[s.key] && this.equipped[s.key].id === targetItemId) {
          item = this.equipped[s.key];
          break;
        }
      }
      if (!item) item = this.bag.find(i => i.id === targetItemId);
      if (!item || item.rarity !== 6) {
        this.addLog('只能将威能刻印到【暗金】品阶装备上！', '#f87171');
        return false;
      }

      const costGold = 2500 * item.tier;
      const costOre = 20 * item.tier;
      if (this.player.gold < costGold || this.player.ore < costOre) {
        this.addLog(`刻印材料不足！需要 ${costGold.toLocaleString()} 金币 与 ${costOre} 黑铁矿。`, '#f87171');
        return false;
      }

      this.player.gold -= costGold;
      this.player.ore -= costOre;
      item.aspect = { id: aspectId, val, imprinted: true };
      item.score = this.calcItemScore(item);
      this.recalcStats(false);
      SFX.playEnhance(true);
      this.spawnEffect('enhance_burst', this.player.x, this.player.y, { color: '#e6b35a', radius: 105 });
      this.addLog(`★ 威能刻印成功！【${item.name}】已铭刻【${cfg.name} (${val}${cfg.unit})】！`, '#e6b35a');
      this.emit('inventoryChanged');
      this.emit('codexChanged');
      return true;
    }

    // ========================================================
    // 属性计算（基础 + 装备 + 词条 + 强化继承 + 套装 + 技能树 + 暗金威能 + 特戒）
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
      let cutPct = 0;
      let lifesteal = 0.04;
      let critRate = 0.08;
      let critDmg = 1.65;
      let atkSpd = 0;
      let moveSpdPct = 0;
      let skillDmg = 0;
      let cdr = 0;
      let dropRate = 0;
      let dragonPct = 0;
      let bossDmgPct = 0;

      const setCounts = {};
      const activeAspects = {};
      const activeSpecials = {};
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

          if (item.setId) setCounts[item.setId] = (setCounts[item.setId] || 0) + 1;

          // 暗金威能汇聚（同名取最高数值）
          if (item.rarity === 6 && item.aspect && item.aspect.id) {
            const aid = item.aspect.id;
            if (!activeAspects[aid] || item.aspect.val > activeAspects[aid]) {
              activeAspects[aid] = item.aspect.val;
            }
          }

          // 特戒/装备专属效果
          if (item.specialEffect) {
            activeSpecials[item.specialEffect] = true;
          }

          // 自动解锁穿戴外观
          if (slot.key === 'weapon' || slot.key === 'armor' || slot.key === 'helmet') {
            this.unlockAppearance(slot.key, item.visualId || tierToVisual(slot.key, item.tier));
          }
        }
      });

      this.activeAspects = activeAspects;
      this.activeSpecials = activeSpecials;

      // 套装羁绊
      const activeSets = [];
      Object.keys(setCounts).forEach(setId => {
        const count = setCounts[setId];
        const setCfg = D.SETS[setId];
        if (!setCfg) return;
        const unlocked = [];
        [2, 4, 6].forEach(t => {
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

      // 全身强化共鸣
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

      // 暗黑4 技能树节点加成
      atkPct     += this.getNodeRank('basic_atk') * 0.06;
      atkSpd     += this.getNodeRank('basic_spd') * 0.05;
      moveSpdPct += this.getNodeRank('basic_spd') * 0.03;
      hpPct      += this.getNodeRank('basic_hp')  * 0.08;
      defPct     += this.getNodeRank('basic_hp')  * 0.06;
      cutPct     += this.getNodeRank('core_cut')  * 0.20;
      bossDmgPct += this.getNodeRank('core_cut')  * 0.08;
      dragonPct  += this.getNodeRank('util_dragon') * 0.28;
      lifesteal  += this.getNodeRank('util_leech')  * 0.025;
      critRate   += this.getNodeRank('mast_crit')   * 0.04;
      critDmg    += this.getNodeRank('mast_crit')   * 0.20;
      cdr        += this.getNodeRank('mast_cdr')    * 0.07;

      // 第 5 层终极关键被动
      if (this.getNodeRank('key_thunder') > 0) dragonPct += 1.0;
      if (this.getNodeRank('key_inferno') > 0) critDmg += 0.75;
      if (this.getNodeRank('key_shadow') > 0)  { atkSpd += 0.35; lifesteal += 0.10; }

      // 暗金威能常驻属性加成
      if (activeAspects.twin_dragon) dragonPct += activeAspects.twin_dragon / 100;
      if (activeAspects.fortune_hunter) dropRate += activeAspects.fortune_hunter / 100;
      if (activeAspects.resonance_shield && p.shield > 0) atkPct += 0.25;
      if (activeAspects.gale_fury && p.galeStacks > 0) {
        atkSpd += (activeAspects.gale_fury / 100) * p.galeStacks;
        critRate += 0.02 * p.galeStacks;
      }

      // 嗜血神效（低血狂暴）
      if (activeSpecials.bloodlust && this.stats && p.hp < this.stats.maxHp * 0.5) {
        lifesteal *= 2;
        atkSpd += 0.20;
      }

      // 青龙狂暴光环
      if (p.dragonBuffTimer > 0) {
        atkSpd += 0.25;
        lifesteal += 0.06;
        atkPct += 0.15;
      }

      // 双龙威能实时控制第 2 条苍雷青龙显现
      if (this.dragon2) {
        const shouldDual = !!activeAspects.twin_dragon;
        if (shouldDual && !this.dragon2.active) {
          this.dragon2.active = true;
          this.dragon2.x = p.x + 56;
          this.dragon2.y = p.y - 36;
          this.dragon2.trail = [];
        } else if (!shouldDual) {
          this.dragon2.active = false;
        }
      }

      const finalAtk = Math.round(baseAtk * (1 + atkPct));
      const finalDef = Math.round(baseDef * (1 + defPct));
      const finalMaxHp = Math.round(baseHp * (1 + hpPct));
      const finalMaxMp = Math.round(baseMp);
      const finalCut = Math.round(cutDmg * (1 + cutPct));

      critRate = clamp(critRate, 0.05, 0.95);
      lifesteal = clamp(lifesteal, 0.02, 0.75);
      atkSpd = clamp(atkSpd, 0, 2.8);
      cdr = clamp(cdr, 0, 0.55);

      const aspectBonusPower = Object.keys(activeAspects).length * 1650;
      const power = Math.round(
        finalAtk * 4.2 +
        finalDef * 3.1 +
        finalMaxHp * 0.45 +
        finalCut * 3.5 +
        (critRate * 100) * 35 +
        (critDmg * 100) * 12 +
        (lifesteal * 100) * 45 +
        (atkSpd * 100) * 28 +
        (skillDmg * 100) * 25 +
        aspectBonusPower
      );

      this.stats = {
        atk: finalAtk,
        def: finalDef,
        maxHp: finalMaxHp,
        maxMp: finalMaxMp,
        cutDmg: finalCut,
        lifesteal,
        critRate,
        critDmg,
        atkSpd,
        cdr,
        skillDmg,
        dropRate,
        dragonPct,
        bossDmgPct,
        moveSpeed: Math.round((215 + Math.min(75, atkSpd * 35)) * (1 + moveSpdPct)),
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
    // 装备生成器（含第 7 阶暗金装备 + 随机暗黑4威能 + 经典传奇特戒）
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
        const uniqueChance = 0.008 * (1 + bonus);
        const redChance    = 0.020 * (1 + bonus);
        const orangeChance = 0.062 * (1 + bonus);
        const purpleChance = 0.16  * (1 + bonus * 0.7);
        const blueChance   = 0.32  * (1 + bonus * 0.4);
        const greenChance  = 0.60;
        if (r < uniqueChance) rarityIdx = 6;
        else if (r < redChance) rarityIdx = 5;
        else if (r < orangeChance) rarityIdx = 4;
        else if (r < purpleChance) rarityIdx = 3;
        else if (r < blueChance) rarityIdx = 2;
        else if (r < greenChance) rarityIdx = 1;
        else rarityIdx = 0;
      }
      rarityIdx = clamp(rarityIdx, 0, 6);
      const rar = D.RARITIES[rarityIdx];

      const names = tCfg.names[slotKey];
      const baseName = names[randInt(0, names.length - 1)];
      const finalName = rarityIdx === 6 ? `暗金·${baseName}` : baseName;

      let atkW = 0.35, defW = 0.35, hpW = 0.40;
      if (slotKey === 'weapon') { atkW = 1.45; defW = 0.08; hpW = 0.20; }
      else if (slotKey === 'armor') { atkW = 0.15; defW = 1.35; hpW = 1.25; }
      else if (slotKey === 'helmet') { atkW = 0.18; defW = 0.85; hpW = 1.05; }
      else if (slotKey === 'neck') { atkW = 0.88; defW = 0.25; hpW = 0.45; }
      else if (slotKey === 'wristL' || slotKey === 'wristR') { atkW = 0.62; defW = 0.65; hpW = 0.55; }
      else if (slotKey === 'ringL' || slotKey === 'ringR') { atkW = 0.78; defW = 0.30; hpW = 0.55; }

      const roll = () => rand(0.90, 1.15);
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

      // 套装印记
      let setId = null;
      if (tCfg.setId) {
        if (rarityIdx >= 4 || (rarityIdx === 3 && Math.random() < 0.78) || (rarityIdx === 2 && Math.random() < 0.45)) {
          setId = tCfg.setId;
        }
      }

      // 仅【暗金】装备附带随机暗黑4威能（Aspect）
      let aspect = null;
      if (rarityIdx === 6) {
        const tpl = D.ASPECTS[randInt(0, D.ASPECTS.length - 1)];
        const val = randInt(tpl.min, tpl.max);
        aspect = { id: tpl.id, val, imprinted: false };
      }

      // 经典传奇特戒 / 装备专属特效（戒指/项链高阶概率触发，暗金饰品必带）
      let specialEffect = null;
      if (slotKey === 'ringL' || slotKey === 'ringR' || slotKey === 'neck') {
        const keys = Object.keys(D.SPECIAL_EFFECTS);
        if (rarityIdx === 6) {
          specialEffect = keys[randInt(0, keys.length - 1)];
        } else if (rarityIdx >= 4 && Math.random() < (rarityIdx === 5 ? 0.42 : 0.22)) {
          specialEffect = keys[randInt(0, keys.length - 1)];
        }
      }

      const visualId = tierToVisual(slotKey, rarityIdx === 6 ? Math.min(8, tier + 1) : tier);

      const item = {
        id: nextId('eq'),
        name: finalName,
        slot: slotKey,
        tier,
        reqLv: Math.max(1, tCfg.reqLv - (rarityIdx >= 4 ? 5 : 0)),
        rarity: rarityIdx,
        atk,
        def,
        hp,
        affixes,
        setId,
        aspect,
        specialEffect,
        visualId,
        locked: rarityIdx >= 4,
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
      if (item.aspect) s += 1600 + item.tier * 350;
      if (item.specialEffect) s += 650;
      return Math.round(s);
    }

    // ========================================================
    // 装备穿戴、回收、强化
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
      const enhMsg = enhLv > 0 ? `（无损继承 +${enhLv}）` : '';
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
      if (changed === 0) this.addLog('当前穿戴已是背包最优配置。', '#94a3b8');
      return changed;
    }

    toggleLockItem(itemId) {
      const item = this.bag.find(i => i.id === itemId);
      if (!item) return;
      item.locked = !item.locked;
      this.emit('inventoryChanged');
    }

    salvageValue(item) {
      const rar = D.RARITIES[item.rarity] || D.RARITIES[0];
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
        this.addLog(`【${item.name}】已锁定，请先右键解锁再回收。`, '#fbbf24');
        return false;
      }
      if (item.rarity === 6 && item.aspect) {
        this.recordAspectToCodex(item.aspect);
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
        if (!item.locked && item.rarity <= maxRarity && item.rarity < 6) {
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
      this.clones = [];
      this.groundZones = [];

      this.player.x = map.width * 0.5;
      this.player.y = map.safe ? map.height * 0.56 : map.height * 0.78;
      this.player.moveTarget = null;
      this.player.targetId = null;

      this.dragon.x = this.player.x - 56;
      this.dragon.y = this.player.y - 36;
      this.dragon.trail = [];
      this.dragon2.x = this.player.x + 56;
      this.dragon2.y = this.player.y - 36;
      this.dragon2.trail = [];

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
        for (let i = 0; i < map.maxMobs; i++) {
          this.spawnMob(map, i < 3);
        }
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
      this.mobs.push({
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
      });
    }

    spawnBoss(map) {
      if (!map.boss || this.mobs.some(m => m.isBoss)) return;
      const b = map.boss;
      const x = map.width * 0.5;
      const y = map.height * 0.24;
      this.mobs.push({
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
        skillCfg: { name: b.skillName, cd: b.skillCd, radius: b.skillRadius, mult: b.skillMult },
        casting: null,
        stunTimer: 0,
        hitFlash: 0,
        tier: map.tier,
      });
      SFX.playBossAlert();
      this.addLog(`⚠ 红名领主【${b.name}】已降临【${map.name}】！击败有高几率爆出暗金神装！`, '#f43f5e');
      this.pushAnnouncement(`领主降临 · ${b.name}`, `${map.name} 出现红名大 Boss！`, '#f43f5e');
    }

    // ========================================================
    // 技能释放（深度联动暗金威能形变 + 技能树节点 + 终极被动）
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
      let cdScale = 1 - this.stats.cdr;
      if (skillId === 'blink') cdScale *= (1 - this.getNodeRank('util_blink') * 0.12);
      if (skillId === 'kaitian' && this.getAspectVal('cross_kaitian')) {
        cdScale *= (1 - this.getAspectVal('cross_kaitian') / 100);
      }
      p.skillCds[skillId] = Math.max(0.5, skill.cd * Math.max(0.35, cdScale));
      SFX.playSkill(skillId);

      let target = this.getMobById(p.targetId) || this.findNearestMob(p.x, p.y, 460);
      let angle = aimAngle !== null ? aimAngle : (target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing);
      p.facing = angle;
      p.swingAnim = 1.0;
      p.swingType = skillId;

      const skillBoost = 1 + this.stats.skillDmg;
      const hasInfernoKey = this.getNodeRank('key_inferno') > 0;

      if (skillId === 'halfmoon') {
        const hmRank = this.getNodeRank('core_halfmoon');
        const range = skill.range * (1 + hmRank * 0.12);
        const dmgMult = skill.mult * (1 + hmRank * 0.22) * skillBoost;
        const cycloneVal = this.getAspectVal('cyclone_halfmoon');

        if (cycloneVal > 0) {
          // 暗金威能形变：360° 苍青飓风星璇剑阵 + 双段斩击！
          this.spawnEffect('cyclone_360', p.x, p.y, { radius: range * 1.15, color: '#38bdf8' });
          this.screenShake = Math.max(this.screenShake, 5);
          this.mobs.slice().forEach(m => {
            if (dist(p.x, p.y, m.x, m.y) - m.radius <= range * 1.15) {
              this.dealDamageToMob(m, dmgMult, 1.3, 2.0, '星璇剑阵');
              if (m.hp > 0) this.dealDamageToMob(m, dmgMult * (cycloneVal / 100), 1.0, 1.2, '剑阵二段');
            }
          });
        } else {
          this.spawnEffect('halfmoon', p.x, p.y, { angle, radius: range, color: '#5eead4' });
          this.mobs.slice().forEach(m => {
            const d = dist(p.x, p.y, m.x, m.y) - m.radius;
            if (d <= range) {
              const a = Math.atan2(m.y - p.y, m.x - p.x);
              const diff = Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle)));
              if (diff <= 1.85 || d < 42) {
                this.dealDamageToMob(m, dmgMult, 1.2, 2.0, '半月');
              }
            }
          });
        }
      } else if (skillId === 'fire') {
        const fireRank = this.getNodeRank('core_fire');
        const cx = p.x + Math.cos(angle) * 62;
        const cy = p.y + Math.sin(angle) * 62;
        const dmgMult = skill.mult * (1 + fireRank * 0.25) * skillBoost;
        const extraCrit = fireRank * 0.10 + (hasInfernoKey ? 1.0 : 0);

        this.spawnEffect('fire_slash', cx, cy, { angle, radius: 112, color: '#fb923c' });
        this.screenShake = Math.max(this.screenShake, 7);
        this.mobs.slice().forEach(m => {
          if (dist(cx, cy, m.x, m.y) - m.radius <= 112) {
            this.dealDamageToMob(m, dmgMult, 2.5, 1.3, '烈火', { extraCrit });
          }
        });

        // 焚天陨炎暗金威能：引爆大范围赤金陨炎！
        const meteorVal = this.getAspectVal('meteor_fire');
        if (meteorVal > 0) {
          this.spawnEffect('meteor_blast', cx, cy, { radius: 175, color: '#fb923c' });
          this.screenShake = Math.max(this.screenShake, 10);
          this.mobs.slice().forEach(m => {
            if (dist(cx, cy, m.x, m.y) - m.radius <= 175) {
              this.dealDamageToMob(m, (meteorVal / 100) * skillBoost, 1.5, 1.0, '焚天陨炎', { extraCrit });
            }
          });
        }

        // 赤炎霸主关键被动：留下 3 秒赤金火海
        if (hasInfernoKey) {
          this.groundZones.push({ x: cx, y: cy, radius: 135, timer: 3.0, tick: 0, mult: 0.75 * skillBoost, color: '#fb923c' });
        }
      } else if (skillId === 'blink') {
        const blinkRank = this.getNodeRank('util_blink');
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
        if (blinkRank > 0) {
          p.shield = Math.max(p.shield, Math.round(this.stats.maxHp * (0.08 * blinkRank)));
        }
        this.spawnEffect('blink_nova', p.x, p.y, { radius: 135, color: '#38bdf8' });
        this.screenShake = Math.max(this.screenShake, 6);

        const stunAdd = blinkRank * 0.4;
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= 135) {
            m.stunTimer = Math.max(m.stunTimer, (m.isBoss ? 1.1 : 2.0) + stunAdd);
            this.dealDamageToMob(m, skill.mult * skillBoost, 1.8, 1.2, '十步一杀');
          }
        });

        // 影刃分身暗金威能：落点召唤星辉残影分身持续自动砍怪 5 秒！
        const cloneVal = this.getAspectVal('shadow_clone');
        if (cloneVal > 0) {
          this.clones.push({
            x: p.x + rand(-28, 28),
            y: p.y + rand(-28, 28),
            facing: angle,
            timer: 5.0,
            atkCd: 0.1,
            mult: cloneVal / 100,
          });
          if (this.clones.length > 3) this.clones.shift();
          this.spawnFloatText(p.x, p.y - 52, '✦ 影刃分身降临!', '#c084fc', 14, true);
        }
      } else if (skillId === 'kaitian') {
        const ktRank = this.getNodeRank('mast_kaitian');
        const dmgMult = skill.mult * (1 + ktRank * 0.26) * skillBoost;
        const beamWidth = 92 * (1 + ktRank * 0.15);
        const crossVal = this.getAspectVal('cross_kaitian');
        const extraCrit = hasInfernoKey ? 1.0 : 0;

        const angles = crossVal > 0 ? [angle - 0.26, angle + 0.26] : [angle];
        angles.forEach(ang => {
          this.spawnEffect('kaitian_beam', p.x, p.y, { angle: ang, length: skill.range, width: beamWidth, color: '#f59e0b' });
          const cos = Math.cos(ang), sin = Math.sin(ang);
          this.mobs.slice().forEach(m => {
            const dx = m.x - p.x, dy = m.y - p.y;
            const proj = dx * cos + dy * sin;
            const perp = Math.abs(-dx * sin + dy * cos);
            if (proj >= -25 && proj <= skill.range + m.radius && perp <= beamWidth * 0.65 + m.radius) {
              this.dealDamageToMob(m, dmgMult, 3.0, 1.5, crossVal > 0 ? '裂穹双斩' : '开天斩', { extraCrit });
            }
          });
        });

        this.screenShake = Math.max(this.screenShake, crossVal > 0 ? 15 : 12);
        this.hitStop = 0.04;

        if (hasInfernoKey) {
          const fx = p.x + Math.cos(angle) * 165;
          const fy = p.y + Math.sin(angle) * 165;
          this.groundZones.push({ x: fx, y: fy, radius: 150, timer: 3.0, tick: 0, mult: 0.9 * skillBoost, color: '#fb923c' });
        }
      } else if (skillId === 'dragon') {
        this.dragon.active = true;
        this.dragon.x = p.x + Math.cos(angle) * 50;
        this.dragon.y = p.y + Math.sin(angle) * 50;
        p.dragonBuffTimer = 8.0;
        this.recalcStats(false);
        this.spawnEffect('dragon_roar', p.x, p.y, { radius: 225, color: '#2dd4bf' });
        this.screenShake = Math.max(this.screenShake, 8);
        this.spawnFloatText(p.x, p.y - 46, this.dragon2.active ? '双龙鸣渊·共鸣觉醒!' : '苍雷青龙·共鸣觉醒!', '#5eead4', 16, true);
        if (!map.safe) {
          this.mobs.slice().forEach(m => {
            if (dist(p.x, p.y, m.x, m.y) - m.radius <= 225) {
              this.dealDamageToMob(m, skill.mult * skillBoost * (1 + this.stats.dragonPct), 1.5, 1.5, '青龙雷暴');
            }
          });
        }
      }

      // 暗金威能【天降雷罚】：释放任意主动技能召唤苍穹天雷
      const skyVal = this.getAspectVal('sky_thunder');
      if (skyVal > 0 && !map.safe) {
        const boltTarget = target || this.findNearestMob(p.x, p.y, 400);
        if (boltTarget) {
          this.triggerSkyThunder(boltTarget.x, boltTarget.y, (skyVal / 100) * skillBoost, 0.8);
        }
      }

      return true;
    }

    triggerSkyThunder(tx, ty, mult, stunSec = 0.6) {
      this.spawnEffect('sky_thunder', tx, ty, { radius: 115, color: '#38bdf8' });
      this.mobs.slice().forEach(m => {
        if (dist(tx, ty, m.x, m.y) - m.radius <= 115) {
          if (stunSec > 0) m.stunTimer = Math.max(m.stunTimer, m.isBoss ? stunSec * 0.5 : stunSec);
          this.dealDamageToMob(m, mult, 1.0, 0.6, '天雷', { isProc: true });
        }
      });
    }

    triggerChainLightning(firstMob, mult) {
      const hitIds = new Set([firstMob.id]);
      let curr = firstMob;
      const points = [{ x: curr.x, y: curr.y }];
      this.dealDamageToMob(curr, mult, 0.5, 0.4, '雷链', { isProc: true, isDragon: true });

      for (let hop = 0; hop < 4; hop++) {
        let nextMob = null, bestD = 230;
        for (const m of this.mobs) {
          if (hitIds.has(m.id) || m.hp <= 0) continue;
          const d = dist(curr.x, curr.y, m.x, m.y);
          if (d < bestD) { bestD = d; nextMob = m; }
        }
        if (!nextMob) break;
        hitIds.add(nextMob.id);
        points.push({ x: nextMob.x, y: nextMob.y });
        this.dealDamageToMob(nextMob, mult * 0.85, 0.4, 0.3, '雷链', { isProc: true, isDragon: true });
        curr = nextMob;
      }
      if (points.length >= 2) {
        this.spawnEffect('chain_lightning', points[0].x, points[0].y, { points, color: '#5eead4' });
      }
    }

    performBasicAttack(target) {
      const p = this.player;
      const baseInterval = 0.62;
      p.atkCd = Math.max(0.15, baseInterval / (1 + this.stats.atkSpd));
      p.facing = Math.atan2(target.y - p.y, target.x - p.x);
      p.swingAnim = 1.0;
      p.swingType = 'normal';
      p.hitCounter = (p.hitCounter || 0) + 1;

      const app = this.getActiveAppearance();
      const slashCol = app.weapon.trail || this.getWeaponGlowColor();
      const cleaveR = 55 * (1 + this.getNodeRank('basic_atk') * 0.08);
      this.spawnEffect('slash_arc', p.x, p.y, { angle: p.facing, radius: 76, color: slashCol });

      let hitCount = 0;
      this.mobs.slice().forEach(m => {
        if (m.id === target.id || (hitCount < 4 && dist(target.x, target.y, m.x, m.y) < cleaveR + m.radius)) {
          this.dealDamageToMob(m, 1.0, 1.0, 1.0, null);
          hitCount++;
        }
      });

      // 终极关键被动【血影修罗】：每第 4 次普攻召唤血影残像同步挥出双倍全额斩击！
      if (this.getNodeRank('key_shadow') > 0 && p.hitCounter % 4 === 0 && target.hp > 0) {
        this.afterimages.push({
          x: p.x + Math.cos(p.facing + 0.5) * 26,
          y: p.y + Math.sin(p.facing + 0.5) * 26,
          facing: p.facing,
          alpha: 0.85,
          color: '#f43f5e',
        });
        this.spawnEffect('slash_arc', p.x, p.y, { angle: p.facing, radius: 98, color: '#f43f5e' });
        this.dealDamageToMob(target, 2.0, 1.8, 1.5, '血影连斩', { isProc: true });
      }
    }

    dealDamageToMob(mob, atkMult, cutMult, lifestealMult, tag, opts = {}) {
      if (!mob || mob.hp <= 0) return;
      const st = this.stats;
      const isDragon = !!opts.isDragon;
      const isProc = !!opts.isProc;
      const extraCrit = opts.extraCrit || 0;

      const isCrit = Math.random() < Math.min(1, st.critRate + extraCrit);
      const bossMult = mob.isBoss ? (1 + st.bossDmgPct) : 1.0;
      const rawAtk = st.atk * atkMult * bossMult * rand(0.92, 1.08);
      const mitigated = Math.max(rawAtk * 0.22, rawAtk - mob.def * 0.52);
      const physDmg = Math.round(mitigated * (isCrit ? st.critDmg : 1.0));

      // 暗金威能【破界切割】：暴击增幅切割并附带百分比斩杀真伤
      let finalCutMult = cutMult;
      let executeDmg = 0;
      const trueCutVal = this.getAspectVal('true_cut');
      if (isCrit && trueCutVal > 0) {
        finalCutMult *= (trueCutVal / 100);
        executeDmg = Math.min(st.atk * 5, Math.round(mob.hp * 0.02));
      }

      const cutDmg = Math.round(st.cutDmg * finalCutMult * (isDragon ? 0.65 : 1.0)) + executeDmg;
      const totalDmg = Math.max(1, physDmg + cutDmg);

      mob.hp -= totalDmg;
      mob.hitFlash = 0.14;

      if (!isDragon && !isProc) SFX.playSlash(isCrit);

      // 飘字
      const color = isDragon ? '#5eead4' : (isCrit ? '#fbbf24' : '#f8fafc');
      const label = (isCrit ? '暴击 ' : '') + totalDmg.toLocaleString();
      this.spawnFloatText(mob.x + rand(-18, 18), mob.y - mob.radius - 10, label, color, isCrit ? 19 : 14, isCrit);
      if (cutDmg >= 80 && Math.random() < 0.65) {
        this.spawnFloatText(mob.x + rand(-24, 24), mob.y - mob.radius + 6, `切割+${cutDmg}`, '#f43f5e', 11, false);
      }

      // 吸血
      const heal = Math.round(totalDmg * st.lifesteal * lifestealMult);
      if (heal > 0 && this.player.hp < st.maxHp) {
        this.player.hp = Math.min(st.maxHp, this.player.hp + heal);
        if (heal >= st.maxHp * 0.03) {
          this.spawnFloatText(this.player.x + rand(-12, 12), this.player.y - 36, `+${heal}`, '#4ade80', 12, false);
        }
      }

      // 触发型装备特效与暗金威能（防止递归无限触发，仅非 proc 攻击触发）
      if (!isProc && mob.hp > 0) {
        // 1. 狂雷疾风威能叠层
        if (this.getAspectVal('gale_fury') > 0) {
          const prev = this.player.galeStacks;
          this.player.galeStacks = Math.min(10, prev + 1);
          this.player.galeTimer = 5.0;
          if (this.player.galeStacks !== prev) this.recalcStats(false);
        }
        // 2. 九霄雷链暗金威能
        const chainVal = this.getAspectVal('chain_lightning');
        if (chainVal > 0 && Math.random() < 0.32) {
          this.triggerChainLightning(mob, chainVal / 100);
        }
        // 3. 终极关键被动【苍雷主宰】：22% 降下 200% 苍雷天罚
        if (this.getNodeRank('key_thunder') > 0 && Math.random() < 0.22) {
          this.triggerSkyThunder(mob.x, mob.y, 2.0, 0.4);
        }
        // 4. 经典传奇【麻痹戒效】
        if (this.hasSpecialEffect('paralyze') && Math.random() < 0.14) {
          mob.stunTimer = Math.max(mob.stunTimer, mob.isBoss ? 0.9 : 1.6);
          this.spawnEffect('paralyze_ring', mob.x, mob.y, { radius: mob.radius + 18, color: '#38bdf8' });
          this.spawnFloatText(mob.x, mob.y - mob.radius - 26, '⚡麻痹!', '#38bdf8', 13, true);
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
      const wasFirstBoss = mob.isBoss && p.bossKills === 0;
      p.kills++;
      if (mob.isBoss) p.bossKills++;

      this.spawnEffect('mob_death', mob.x, mob.y, { color: mob.color, radius: mob.radius * 1.8 });

      // 暗金威能【血怒爆裂】：击杀引爆猩红血爆冲击波并回血
      const bloodNovaVal = this.getAspectVal('blood_nova');
      if (bloodNovaVal > 0) {
        this.spawnEffect('blood_nova', mob.x, mob.y, { radius: 135, color: '#f43f5e' });
        p.hp = Math.min(this.stats.maxHp, p.hp + Math.round(this.stats.maxHp * 0.06));
        this.mobs.slice().forEach(other => {
          if (dist(mob.x, mob.y, other.x, other.y) - other.radius <= 135) {
            this.dealDamageToMob(other, bloodNovaVal / 100, 0.8, 0.6, '血爆', { isProc: true });
          }
        });
      }

      // 暗金威能【至尊寻宝】：击杀精英/Boss 缩减全部技能冷却 25%
      if ((mob.isBoss || mob.isElite) && this.getAspectVal('fortune_hunter') > 0) {
        Object.keys(p.skillCds).forEach(k => { p.skillCds[k] *= 0.75; });
      }

      this.gainExp(mob.exp);
      const goldGain = Math.round(mob.gold * rand(0.85, 1.25));
      this.spawnDrop(mob.x + rand(-22, 22), mob.y + rand(-22, 22), 'gold', { amount: goldGain });
      if (mob.ore > 0) {
        this.spawnDrop(mob.x + rand(-26, 26), mob.y + rand(-26, 26), 'ore', { amount: mob.ore });
      }

      const map = D.MAP_BY_ID[this.currentMapId];
      if (mob.isBoss) {
        const dropCount = randInt(5, 7);
        const uniqueChance = wasFirstBoss ? 1.0 : Math.min(0.88, 0.48 + this.stats.dropRate * 0.25);
        const dropsUnique = Math.random() < uniqueChance;

        for (let i = 0; i < dropCount; i++) {
          let forcedRar = null;
          if (i === 0 && dropsUnique) forcedRar = 6; // 暗金巨型光柱！
          else if (i === 0) forcedRar = Math.random() < 0.45 ? 5 : 4;
          else if (i === 1) forcedRar = Math.random() < 0.55 ? 4 : 3;
          else if (i === 2) forcedRar = 3;
          const dropTier = clamp(map.tier + (Math.random() < 0.25 ? 1 : 0), 1, 8);
          const item = this.generateItem(dropTier, forcedRar);
          const ang = (Math.PI * 2 * i) / dropCount + rand(-0.2, 0.2);
          const distR = rand(38, 95);
          this.spawnDrop(mob.x + Math.cos(ang) * distR, mob.y + Math.sin(ang) * distR, 'item', { item });
        }

        this.bossTimers[map.id] = map.bossRespawn;
        this.addLog(`★ 成功斩杀红名领主【${mob.name}】！满地极品光柱已掉落！`, '#fbbf24');

        if (map.index === this.unlockedMapIdx && map.index < D.MAPS.length - 1) {
          this.unlockedMapIdx = map.index + 1;
          const nextMap = D.MAPS[this.unlockedMapIdx];
          this.addLog(`✦ 突破成功！新区域【${nextMap.name}】已解锁！`, '#5eead4');
          this.pushAnnouncement(`新地图解锁 · ${nextMap.name}`, `已击杀 ${mob.name}，前往更强魔域打宝！`, '#5eead4');
          this.emit('mapUnlocked', nextMap);
        }
      } else if (mob.isElite) {
        const count = Math.random() < 0.45 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          let forcedRar = null;
          if (i === 0 && Math.random() < 0.08 * (1 + this.stats.dropRate)) forcedRar = 6;
          else forcedRar = Math.random() < 0.25 ? 3 : (Math.random() < 0.65 ? 2 : null);
          const item = this.generateItem(map.tier, forcedRar);
          this.spawnDrop(mob.x + rand(-34, 34), mob.y + rand(-34, 34), 'item', { item });
        }
      } else {
        const chance = 0.26 * (1 + this.stats.dropRate * 0.35);
        if (Math.random() < chance) {
          const item = this.generateItem(map.tier, null);
          this.spawnDrop(mob.x + rand(-24, 24), mob.y + rand(-24, 24), 'item', { item });
        }
      }
    }

    spawnDrop(x, y, type, data) {
      const map = D.MAP_BY_ID[this.currentMapId];
      this.drops.push({
        id: nextId('drop'),
        x: clamp(x, 40, map.width - 40),
        y: clamp(y, 40, map.height - 40),
        type,
        data,
        age: 0,
        ttl: 95,
      });
      if (type === 'item') {
        const item = data.item;
        const rar = item.rarity;
        if (rar >= 2) SFX.playLoot(rar);
        if (rar === 6) {
          const aspName = item.aspect && D.ASPECT_MAP[item.aspect.id] ? D.ASPECT_MAP[item.aspect.id].name : '';
          this.addLog(`♛ 暗金神光降世！【${item.name}】附带威能「${aspName}」！`, '#e6b35a');
          this.pushAnnouncement(`暗金降临 · ${item.name}`, `携带威能：${aspName}`, '#e6b35a');
        } else if (rar >= 4) {
          this.addLog(`★ 极品爆落！【${D.RARITIES[rar].name}·${item.name}】冲天光柱显现！`, D.RARITIES[rar].color);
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
        // 拾取即自动解锁对应外观图鉴！
        if (item.slot === 'weapon' || item.slot === 'armor' || item.slot === 'helmet') {
          this.unlockAppearance(item.slot, item.visualId || tierToVisual(item.slot, item.tier));
        }

        const cur = this.equipped[item.slot];
        const isUpgrade = (!cur || item.score > cur.score) && item.reqLv <= this.player.lv;

        if (this.auto.enabled && this.auto.autoEquipBetter && isUpgrade) {
          this.equipped[item.slot] = item;
          if (cur) {
            if (cur.rarity <= this.auto.autoSalvageBelow && !cur.locked && cur.rarity < 6) {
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

        // 暗金装备绝不会在拾取时被自动回收！
        const shouldAutoSalvage =
          item.rarity < 6 && (
            (this.auto.autoSalvageBelow >= 0 && item.rarity <= this.auto.autoSalvageBelow && !item.locked && !isUpgrade) ||
            this.bag.length >= this.bagCap
          );

        if (shouldAutoSalvage) {
          const v = this.salvageValue(item);
          this.player.gold += v.gold;
          this.player.ore += v.ore;
          this.spawnFloatText(this.player.x, this.player.y - 46, `自动回收 +${v.gold}金 +${v.ore}矿`, '#d9b872', 11, false);
          SFX.playPickup();
        } else {
          if (this.bag.length >= this.bagCap && item.rarity === 6) {
            // 背包满时腾出一件最低品质非暗金装备给暗金！
            const lowIdx = this.bag.findIndex(x => x.rarity < 6 && !x.locked);
            if (lowIdx !== -1) {
              const v = this.salvageValue(this.bag[lowIdx]);
              this.player.gold += v.gold;
              this.player.ore += v.ore;
              this.bag.splice(lowIdx, 1);
            }
          }
          this.bag.push(item);
          this.spawnFloatText(drop.x, drop.y - 16, `获得 [${item.name}]`, D.RARITIES[item.rarity].color, item.rarity === 6 ? 15 : 12, item.rarity >= 4);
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
        this.spawnFloatText(p.x, p.y - 54, `LEVEL UP! Lv.${p.lv} (+技能点)`, '#fbbf24', 19, true);
        this.addLog(`✦ 共鸣突破！角色升至 Lv.${p.lv}，获得技能点（当前可用 ${this.getAvailableSkillPoints()} 点）！`, '#fbbf24');
        this.emit('skillTreeChanged');
      }
    }

    usePotion(manual = false) {
      const p = this.player;
      if (p.potionCd > 0) return false;
      if (p.hp >= this.stats.maxHp && p.mp >= this.stats.maxMp) return false;
      const leechBoost = 1 + this.getNodeRank('util_leech') * 0.15;
      p.potionCd = Math.max(0.8, 1.6 - this.getNodeRank('util_leech') * 0.15);
      const hpHeal = Math.round(this.stats.maxHp * 0.42 * leechBoost);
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
    // 主帧更新循环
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

      if (p.atkCd > 0) p.atkCd = Math.max(0, p.atkCd - dt);
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.potionCd > 0) p.potionCd = Math.max(0, p.potionCd - dt);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.reviveCd > 0) p.reviveCd = Math.max(0, p.reviveCd - dt);
      if (p.swingAnim > 0) p.swingAnim = Math.max(0, p.swingAnim - dt * 4.2);

      // 狂雷疾风威能层数衰减
      if (p.galeTimer > 0) {
        p.galeTimer = Math.max(0, p.galeTimer - dt);
        if (p.galeTimer === 0 && p.galeStacks > 0) {
          p.galeStacks = 0;
          this.recalcStats(false);
        }
      }

      // 鎏金圣盾威能周期生成
      const shieldVal = this.getAspectVal('resonance_shield');
      if (shieldVal > 0) {
        p.shieldCd = Math.max(0, (p.shieldCd || 0) - dt);
        if (p.shieldCd <= 0) {
          p.shieldCd = 8.0;
          const hadShield = p.shield > 0;
          p.shield = Math.round(this.stats.maxHp * (shieldVal / 100));
          if (!hadShield) this.recalcStats(false);
          this.spawnEffect('shield_pulse', p.x, p.y, { radius: 44, color: '#e6b35a' });
        }
      }

      if (p.dragonBuffTimer > 0) {
        p.dragonBuffTimer = Math.max(0, p.dragonBuffTimer - dt);
        if (p.dragonBuffTimer === 0) this.recalcStats(false);
      }

      Object.keys(p.skillCds).forEach(k => {
        if (p.skillCds[k] > 0) p.skillCds[k] = Math.max(0, p.skillCds[k] - dt);
      });

      const mpRegenMult = 1 + this.getNodeRank('mast_cdr') * 0.30;
      p.mp = Math.min(this.stats.maxMp, p.mp + (map.safe ? 60 : 9 * mpRegenMult) * dt);
      if (map.safe) {
        p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.maxHp * 0.35 * dt);
      } else {
        const hpRegenMult = 1 + this.getNodeRank('util_leech') * 0.15;
        p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.maxHp * 0.012 * hpRegenMult * dt);
      }

      // Boss 刷新后台计时
      D.MAPS.forEach(m => {
        if (!m.safe && m.index <= this.unlockedMapIdx) {
          if (this.bossTimers[m.id] > 0) {
            this.bossTimers[m.id] = Math.max(0, this.bossTimers[m.id] - dt);
            if (this.bossTimers[m.id] === 0) {
              if (m.id === this.currentMapId) this.spawnBoss(m);
              else this.addLog(`⚠ 【${m.name}】红名领主【${m.boss.name}】已刷新！`, '#f43f5e');
            }
          }
        }
      });

      if (this.auto.enabled && !map.safe) {
        if (p.hp / this.stats.maxHp <= this.auto.autoPotionHp || p.mp / this.stats.maxMp <= this.auto.autoPotionMp) {
          this.usePotion(false);
        }
      }

      let moveX = input ? input.moveX : 0;
      let moveY = input ? input.moveY : 0;
      const manualMoving = Math.abs(moveX) > 0.01 || Math.abs(moveY) > 0.01;

      if (manualMoving) {
        p.moveTarget = null;
        const len = Math.hypot(moveX, moveY);
        moveX /= len; moveY /= len;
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
        p.vx = 0; p.vy = 0;
      }

      p.x = clamp(p.x + p.vx * dt, 36, map.width - 36);
      p.y = clamp(p.y + p.vy * dt, 36, map.height - 36);

      if (!this.auto.enabled && !map.safe && p.atkCd <= 0) {
        const tgt = this.getMobById(p.targetId) || this.findNearestMob(p.x, p.y, 85);
        if (tgt && dist(p.x, p.y, tgt.x, tgt.y) <= 68 + tgt.radius) {
          this.performBasicAttack(tgt);
        }
      }

      // 更新主副苍雷青龙
      this.updateDragonEntity(this.dragon, dt, map, 0);
      if (this.dragon2.active) {
        this.updateDragonEntity(this.dragon2, dt, map, Math.PI);
      }

      // 更新影刃分身
      this.updateClones(dt, map);

      // 更新地面灼烧火海
      this.updateGroundZones(dt, map);

      if (!map.safe) {
        const normalCount = this.mobs.filter(m => !m.isBoss).length;
        if (normalCount < map.maxMobs && Math.random() < dt * 1.4) {
          const hasElites = this.mobs.filter(m => m.isElite).length;
          this.spawnMob(map, hasElites < 3 && Math.random() < 0.25);
        }
        this.updateMobs(dt, map);
      }

      for (let i = this.drops.length - 1; i >= 0; i--) {
        const dr = this.drops[i];
        dr.age += dt;
        if (dr.age >= dr.ttl) { this.drops.splice(i, 1); continue; }
        const d = dist(p.x, p.y, dr.x, dr.y);
        if (d < (this.auto.autoPickup ? 115 : 54)) {
          if (d < 30) this.pickupDrop(dr);
          else {
            const ang = Math.atan2(p.y - dr.y, p.x - dr.x);
            dr.x += Math.cos(ang) * 350 * dt;
            dr.y += Math.sin(ang) * 350 * dt;
          }
        }
      }

      for (let i = this.effects.length - 1; i >= 0; i--) {
        this.effects[i].age += dt;
        if (this.effects[i].age >= this.effects[i].duration) this.effects.splice(i, 1);
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].alpha -= dt * 2.2;
        if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        this.floatTexts[i].age += dt;
        this.floatTexts[i].y -= this.floatTexts[i].vy * dt;
        if (this.floatTexts[i].age >= this.floatTexts[i].duration) this.floatTexts.splice(i, 1);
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

      if (this.auto.dodgeBossSkill) {
        const castingBoss = this.mobs.find(m => m.isBoss && m.casting);
        if (castingBoss) {
          const c = castingBoss.casting;
          const d = dist(p.x, p.y, c.x, c.y);
          if (d < c.radius + 18) {
            const away = Math.atan2(p.y - c.y, p.x - c.x);
            if (p.dashCd <= 0 && c.timer < 0.55) { this.dash(away); return; }
            p.vx = Math.cos(away) * this.stats.moveSpeed;
            p.vy = Math.sin(away) * this.stats.moveSpeed;
            p.facing = away;
            p.walkPhase += dt * 11;
            return;
          }
        }
      }

      if (this.auto.autoPickup && this.drops.length > 0) {
        let bestDrop = null, bestScore = Infinity;
        for (const dr of this.drops) {
          const d = dist(p.x, p.y, dr.x, dr.y);
          const priority = dr.type === 'item' && dr.data.item.rarity >= 3 ? 0.30 : 1.0;
          if (d < 340 && d * priority < bestScore) { bestScore = d * priority; bestDrop = dr; }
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

      let target = this.auto.autoChaseBoss ? (this.mobs.find(m => m.isBoss) || null) : null;
      if (!target) target = this.getMobById(p.targetId) || this.findNearestMob(p.x, p.y, 9999);
      if (!target) { p.vx = 0; p.vy = 0; return; }
      p.targetId = target.id;

      const d = dist(p.x, p.y, target.x, target.y);
      const ang = Math.atan2(target.y - p.y, target.x - p.x);
      p.facing = ang;

      if (this.auto.useSkills) {
        if (p.skillCds.dragon <= 0 && p.mp >= 35) this.castSkill('dragon', ang);
        else if (d > 140 && d < 360 && p.skillCds.blink <= 0 && p.mp >= 26) { this.castSkill('blink', ang); return; }
        else if (d <= 290 && p.skillCds.kaitian <= 0 && p.mp >= 40) this.castSkill('kaitian', ang);
        else if (d <= 110 + target.radius && p.skillCds.fire <= 0 && p.mp >= 22) this.castSkill('fire', ang);
        else if (d <= 135 + target.radius && p.skillCds.halfmoon <= 0 && p.mp >= 12) this.castSkill('halfmoon', ang);
      }

      const atkRange = 54 + target.radius;
      if (d > atkRange) {
        p.vx = Math.cos(ang) * this.stats.moveSpeed;
        p.vy = Math.sin(ang) * this.stats.moveSpeed;
        p.walkPhase += dt * 11;
      } else {
        p.vx = 0; p.vy = 0;
        if (p.atkCd <= 0) this.performBasicAttack(target);
      }
    }

    updateDragonEntity(dr, dt, map, phaseOffset) {
      if (!dr || !dr.active) return;
      const p = this.player;
      if (dr.atkCd > 0) dr.atkCd -= dt;

      const target = !map.safe ? this.findNearestMob(p.x, p.y, 400) : null;
      let goalX, goalY;
      if (target) {
        const orbitAng = this.time * 2.4 + phaseOffset;
        goalX = target.x + Math.cos(orbitAng) * (target.radius + 54);
        goalY = target.y + Math.sin(orbitAng) * (target.radius + 54);
        if (dr.atkCd <= 0 && dist(dr.x, dr.y, target.x, target.y) < 200) {
          const spdScale = Math.max(0.45, 1 - this.getNodeRank('util_dragon') * 0.10);
          dr.atkCd = 0.85 * spdScale;
          const mult = 0.68 * (1 + this.stats.dragonPct);
          this.spawnEffect('dragon_lightning', dr.x, dr.y, { tx: target.x, ty: target.y, color: phaseOffset ? '#fbbf24' : '#5eead4' });
          this.dealDamageToMob(target, mult, 0.8, 0.5, '青龙', { isDragon: true });
        }
      } else {
        const orbit = this.time * 1.5 + phaseOffset;
        goalX = p.x + Math.cos(orbit) * 68;
        goalY = p.y + Math.sin(orbit) * 46 - 16;
      }

      const dx = goalX - dr.x, dy = goalY - dr.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        const spd = Math.min(350, 145 + d * 2.2);
        dr.x += (dx / d) * spd * dt;
        dr.y += (dy / d) * spd * dt;
        dr.angle = Math.atan2(dy, dx);
      }
      dr.trail.unshift({ x: dr.x, y: dr.y });
      if (dr.trail.length > 16) dr.trail.pop();
    }

    updateClones(dt, map) {
      for (let i = this.clones.length - 1; i >= 0; i--) {
        const c = this.clones[i];
        c.timer -= dt;
        if (c.timer <= 0) { this.clones.splice(i, 1); continue; }
        c.atkCd -= dt;
        if (!map.safe) {
          const tgt = this.findNearestMob(c.x, c.y, 280);
          if (tgt) {
            const d = dist(c.x, c.y, tgt.x, tgt.y);
            c.facing = Math.atan2(tgt.y - c.y, tgt.x - c.x);
            if (d > 48 + tgt.radius) {
              c.x += Math.cos(c.facing) * 240 * dt;
              c.y += Math.sin(c.facing) * 240 * dt;
            } else if (c.atkCd <= 0) {
              c.atkCd = 0.52;
              this.spawnEffect('slash_arc', c.x, c.y, { angle: c.facing, radius: 64, color: '#c084fc' });
              this.dealDamageToMob(tgt, c.mult, 0.7, 0.4, '影分身', { isProc: true });
            }
          }
        }
      }
    }

    updateGroundZones(dt, map) {
      for (let i = this.groundZones.length - 1; i >= 0; i--) {
        const z = this.groundZones[i];
        z.timer -= dt;
        z.tick -= dt;
        if (z.timer <= 0) { this.groundZones.splice(i, 1); continue; }
        if (!map.safe && z.tick <= 0) {
          z.tick = 0.5;
          this.mobs.slice().forEach(m => {
            if (dist(z.x, z.y, m.x, m.y) - m.radius <= z.radius) {
              this.dealDamageToMob(m, z.mult, 0.4, 0.25, '赤炎灼烧', { isProc: true });
            }
          });
        }
      }
    }

    updateMobs(dt, map) {
      const p = this.player;
      for (const m of this.mobs) {
        if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
        if (m.atkCd > 0) m.atkCd -= dt;
        if (m.stunTimer > 0) { m.stunTimer = Math.max(0, m.stunTimer - dt); continue; }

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
          if (m.isBoss && m.skillCfg) {
            m.skillCd -= dt;
            if (m.skillCd <= 0 && d <= m.skillCfg.radius + 90) {
              m.skillCd = m.skillCfg.cd;
              m.casting = { x: p.x, y: p.y, radius: m.skillCfg.radius, timer: 1.25, duration: 1.25, name: m.skillCfg.name };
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
          m.wanderTimer = (m.wanderTimer || 2) - dt;
          if (m.wanderTimer <= 0) { m.wanderTimer = rand(1.5, 4.0); m.wanderAngle = rand(0, Math.PI * 2); }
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
      let dmg = Math.max(1, Math.round(rawAtk * rand(0.9, 1.1) - this.stats.def * 0.65));

      // 经典传奇【护身戒效】：耗蓝抵消 32% 伤害
      if (this.hasSpecialEffect('protect') && p.mp >= 12) {
        const reduced = Math.round(dmg * 0.32);
        dmg -= reduced;
        p.mp = Math.max(0, p.mp - 10);
        this.spawnEffect('shield_pulse', p.x, p.y, { radius: 36, color: '#5eead4' });
      }

      // 鎏金圣盾吸收
      if (p.shield > 0) {
        const absorb = Math.min(p.shield, dmg);
        p.shield -= absorb;
        dmg -= absorb;
        if (p.shield === 0) this.recalcStats(false);
        if (dmg <= 0) {
          this.spawnFloatText(p.x, p.y - 36, `圣盾抵消 ${absorb}`, '#e6b35a', 12, false);
          return;
        }
      }

      p.hp -= dmg;
      this.spawnFloatText(p.x + rand(-14, 14), p.y - 34, `-${dmg}`, '#f87171', 14, false);

      if (p.hp <= 0) {
        // 经典传奇【复活戒效】：原地满血浴火重生！
        if (this.hasSpecialEffect('revive') && p.reviveCd <= 0) {
          p.hp = this.stats.maxHp;
          p.mp = this.stats.maxMp;
          p.reviveCd = 45;
          p.invulnTimer = 2.0;
          this.spawnEffect('level_up', p.x, p.y, { color: '#fbbf24', radius: 160 });
          this.spawnFloatText(p.x, p.y - 54, '✦ 复活戒效 · 浴火重生!', '#fbbf24', 18, true);
          this.addLog('✦ 触发【复活戒效】！原地满血复活并获得 2 秒无敌！', '#fbbf24');
          return;
        }

        p.hp = this.stats.maxHp;
        p.mp = this.stats.maxMp;
        this.addLog(`你在与【${sourceName}】激战中力竭，已安全传送回比奇圣城复活（装备零损失）！`, '#f87171');
        this.pushAnnouncement('安全复活', '装备无损，可在比奇强化或调整技能树后再战！', '#d9b872');
        this.enterMap('biqi_city', true);
      }
    }

    // ========================================================
    // 工具与特效辅助
    // ========================================================
    getMobById(id) { return id ? (this.mobs.find(m => m.id === id) || null) : null; }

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
        cyclone_360: 0.45,
        fire_slash: 0.42,
        meteor_blast: 0.52,
        blink_nova: 0.42,
        kaitian_beam: 0.56,
        dragon_roar: 0.65,
        dragon_lightning: 0.22,
        chain_lightning: 0.32,
        sky_thunder: 0.42,
        blood_nova: 0.44,
        paralyze_ring: 0.36,
        shield_pulse: 0.36,
        boss_aoe: 0.48,
        mob_death: 0.38,
        heal_ring: 0.45,
        level_up: 0.85,
        enhance_burst: 0.65,
      };
      this.effects.push({ type, x, y, age: 0, duration: opts.duration || durations[type] || 0.35, ...opts });
    }

    spawnFloatText(x, y, text, color, size = 14, bold = false) {
      if (this.floatTexts.length > 65) this.floatTexts.shift();
      this.floatTexts.push({ x, y, text, color, size, bold, vy: bold ? 52 : 36, age: 0, duration: bold ? 1.05 : 0.82 });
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
    // 持久化存档（100% 向前兼容 v1 存档并自动补发技能点与外观）
    // ========================================================
    exportSaveData() {
      return {
        version: 2,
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
        skillRanks: this.skillRanks,
        codex: this.codex,
        transmog: this.transmog,
        unlockedAppearances: this.unlockedAppearances,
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
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.exportSaveData()));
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

        // 兼容 v1 老存档：自动初始化技能树、威能法典、幻化外观
        this.skillRanks = {};
        D.SKILL_TREE_NODES.forEach(n => {
          this.skillRanks[n.id] = (data.skillRanks && data.skillRanks[n.id]) || 0;
        });
        this.codex = data.codex && typeof data.codex === 'object' ? Object.assign({}, data.codex) : {};
        this.transmog = Object.assign({ weapon: 'auto', armor: 'auto', helmet: 'auto' }, data.transmog || {});
        this.unlockedAppearances = {
          weapon: ['iron'],
          armor: ['novice'],
          helmet: ['none'],
        };
        if (data.unlockedAppearances) {
          ['weapon', 'armor', 'helmet'].forEach(cat => {
            if (Array.isArray(data.unlockedAppearances[cat])) {
              data.unlockedAppearances[cat].forEach(id => this.unlockAppearance(cat, id));
            }
          });
        }
        // 把当前背包与穿戴装备的外观也全部解锁
        this.bag.forEach(it => {
          if (it.slot === 'weapon' || it.slot === 'armor' || it.slot === 'helmet') {
            this.unlockAppearance(it.slot, it.visualId || tierToVisual(it.slot, it.tier));
          }
        });

        this.unlockedMapIdx = clamp(data.unlockedMapIdx || 1, 1, D.MAPS.length - 1);
        this.lastCombatMapId = (data.lastCombatMapId && D.MAP_BY_ID[data.lastCombatMapId]) ? data.lastCombatMapId : 'biqi_wild';
        this.currentMapId = (data.currentMapId && D.MAP_BY_ID[data.currentMapId]) ? data.currentMapId : this.lastCombatMapId;
        if (data.bossTimers) Object.assign(this.bossTimers, data.bossTimers);
        if (data.auto) Object.assign(this.auto, data.auto);
        if (typeof data.muted === 'boolean') SFX.setMuted(data.muted);

        this.recalcStats(true);
        this.enterMap(this.currentMapId, true);

        let offlineReport = null;
        if (!rawData && data.savedAt) {
          const elapsedSec = Math.floor((Date.now() - data.savedAt) / 1000);
          if (elapsedSec >= 60) {
            offlineReport = this.applyOfflineProgress(Math.min(elapsedSec, 86400));
          }
        }
        this.emit('inventoryChanged');
        this.emit('skillTreeChanged');
        return { loaded: true, offlineReport };
      } catch (e) {
        return null;
      }
    }

    applyOfflineProgress(seconds) {
      const map = D.MAP_BY_ID[this.lastCombatMapId] || D.MAPS[1];
      if (!map || map.safe) return null;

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

      const gearDrops = [];
      const gearCount = clamp(Math.floor(seconds / 240) + bossKills, 1, 8);
      let autoSalvagedCount = 0;
      for (let i = 0; i < gearCount; i++) {
        let rar = Math.random() < 0.14 ? 4 : (Math.random() < 0.45 ? 3 : 2);
        if (bossKills > 0 && i === 0 && Math.random() < 0.45) rar = 6; // 离线打 Boss 也能出暗金！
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
        seconds, mapName: map.name, totalKills, bossKills,
        expGain, goldGain, oreGain, lvUp: this.player.lv - oldLv,
        gearDrops, autoSalvagedCount,
      };
    }
  }

  global.GameEngine = GameEngine;
})(window);
