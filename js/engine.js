// ============================================================
// 鸣潮·传奇：苍雷霸业 v3.0 — 暗黑4深度重构核心引擎
// （声痕能量循环 / 12主动技自由装配+二选一机制分支 / 三层怪群生态 / 等级差压制 / Boss专属暗金保底）
// ============================================================
(function (global) {
  'use strict';

  const D = global.GAME_DATA;
  const SFX = global.SoundEngine;
  const SAVE_KEY = 'ww_mir_legend_save_v1';
  const BACKUP_KEY = 'ww_mir_legend_save_v2_backup';

  let uidCounter = 1;
  function nextId(prefix = 'id') {
    return prefix + '_' + Date.now().toString(36) + '_' + (uidCounter++);
  }
  function rand(min, max) { return min + Math.random() * (max - min); }
  function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }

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
      if (typeof this.onEvent === 'function') this.onEvent(type, payload);
    }

    resetState() {
      this.time = 0;
      this.screenShake = 0;
      this.hitStop = 0;

      this.player = {
        name: '漂泊战神',
        lv: 1,
        exp: 0,
        gold: 300,
        ore: 12,
        x: 950,
        y: 720,
        vx: 0,
        vy: 0,
        facing: 0,
        hp: 260,
        energy: 40, // 声痕能量 (0~100)
        shield: 0,
        shieldCd: 0,
        reviveCd: 0,
        freezeTimer: 0,
        rootTimer: 0,
        unstoppableTimer: 0,
        shoutBuffTimer: 0,
        overdriveTimer: 0,
        overdriveTick: 0,
        sparkStacks: 0,
        sparkTimer: 0,
        siphonBuffTimer: 0,
        basicHitCount: 0,
        coreCastCount: 0,
        energySpentForAuto: 0,
        energySpentForKey: 0,
        empoweredNextCore: false,
        bleedDetonateCd: 0,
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
        eliteKills: 0,
        bossKills: 0,
        bossPity: 0, // Boss 暗金隐形保底计数
        skillCds: {},
      };

      // 连杀割草气氛计数器
      this.comboCount = 0;
      this.comboTimer = 0;
      this.comboMilestone = 0;

      // 装备与部位强化
      this.equipped = {};
      this.slotEnhance = {};
      D.SLOTS.forEach(s => {
        this.equipped[s.key] = null;
        this.slotEnhance[s.key] = { lv: 0, blessing: 0 };
      });

      // 暗黑4 主动技能树（Lv.1 默认解锁【裂空斩】并装备在 1 号槽位，再额外给 1 点初始自由技能点）
      this.skillRanks = {};
      this.skillBranches = {}; // skillId -> 'A' | 'B' | null (消耗1点解锁，之后可免费切A/B)
      D.ACTIVE_SKILLS.forEach(s => {
        this.skillRanks[s.id] = 0;
        this.skillBranches[s.id] = null;
      });
      this.skillRanks.basic_slash = 1;
      this.keystone = null; // 第6层终极关键被动（三选一）

      // 5 格自由组合主动技能栏
      this.hotbar = ['basic_slash', null, null, null, null];

      // 暗金威能法典
      this.codex = {};

      // 外观幻化衣橱
      this.transmog = { weapon: 'auto', armor: 'auto', helmet: 'auto' };
      this.unlockedAppearances = { weapon: ['iron'], armor: ['novice'], helmet: ['none'] };

      this.equipped.weapon = this.generateItem(1, 0, 'weapon');
      this.equipped.armor = this.generateItem(1, 0, 'armor');

      this.bag = [];
      this.bagCap = 80;

      this.currentMapId = 'biqi_wild';
      this.lastCombatMapId = 'biqi_wild';
      this.unlockedMapIdx = 1;

      this.bossTimers = {};
      D.MAPS.forEach(m => { if (!m.safe) this.bossTimers[m.id] = 22; });

      this.auto = {
        enabled: true,
        useSkills: true,
        autoPotionHp: 0.60,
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
      this.clones = [];
      this.groundZones = [];  // 熔岩火海 / 万刃剑阵 / 声痕黑洞
      this.hazards = [];      // 精英怪熔火自爆 / 冰冻脉冲 / 雷暴预警
      this.projectiles = [];  // 穿透飞剑 / 陨石等飞行特效实体
      this.pendingAftershocks = []; // 开天余震延迟队列
      this.logs = [];
      this.announcements = [];

      // 苍雷青龙（仅当装配【唤灵·苍雷青龙】或激活双龙威能时出战！）
      this.dragon = { active: false, x: this.player.x - 55, y: this.player.y - 35, angle: 0, atkCd: 0, trail: [] };
      this.dragon2 = { active: false, x: this.player.x + 55, y: this.player.y - 35, angle: 0, atkCd: 0, trail: [] };

      this.recalcStats(true);
      this.enterMap(this.currentMapId, true);
      this.addLog('欢迎来到《鸣潮·传奇》v3.0 暗黑重构版！升级在技能树解锁 12 大技能并自由配招，暗金装备仅由红名领主稀有掉落！', '#e6b35a');
    }

    // ========================================================
    // 等级差软压制公式（彻底杜绝提前几十级乱杀新图）
    // ========================================================
    getLevelPenalty(mobLv) {
      const diff = (mobLv || 1) - this.player.lv;
      if (diff <= 5) return { diff, dmgDealtMult: 1.0, dmgTakenMult: 1.0, suppressed: false, reductionPct: 0 };
      const excess = diff - 5;
      const dmgDealtMult = Math.max(0.08, Math.pow(0.80, excess));
      const dmgTakenMult = 1 + excess * 0.18;
      return {
        diff,
        dmgDealtMult,
        dmgTakenMult,
        suppressed: true,
        reductionPct: Math.round((1 - dmgDealtMult) * 100),
      };
    }

    getCurrentMapPenalty() {
      const map = D.MAP_BY_ID[this.currentMapId];
      if (!map || map.safe) return { suppressed: false, reductionPct: 0, diff: 0 };
      return this.getLevelPenalty(map.mobLv);
    }

    // ========================================================
    // 暗黑4 技能树系统（逐层解锁 + 二选一机制改造 + 自由装进 5 格技能栏）
    // ========================================================
    getSkillRank(id) { return (this.skillRanks && this.skillRanks[id]) || 0; }
    getSkillBranch(id) { return (this.skillBranches && this.skillBranches[id]) || null; }

    getTotalSkillPoints() {
      // Lv.1 自带 2 点（裂空斩占1点 + 1点自由点），每升 1 级 +1 点
      return this.player.lv + 1;
    }

    getSpentSkillPoints() {
      let sum = 0;
      for (const s of D.ACTIVE_SKILLS) {
        sum += this.getSkillRank(s.id);
        if (this.getSkillBranch(s.id)) sum += 1;
      }
      if (this.keystone) sum += 1;
      return sum;
    }

    getAvailableSkillPoints() {
      return Math.max(0, this.getTotalSkillPoints() - this.getSpentSkillPoints());
    }

    getTierSpentBefore(tier) {
      let sum = 0;
      for (const s of D.ACTIVE_SKILLS) {
        if (s.tier < tier) {
          sum += this.getSkillRank(s.id);
          if (this.getSkillBranch(s.id)) sum += 1;
        }
      }
      return sum;
    }

    isClusterUnlocked(tier) {
      const c = D.SKILL_CLUSTERS.find(x => x.tier === tier);
      if (!c) return false;
      return this.player.lv >= c.reqLv && this.getTierSpentBefore(tier) >= c.reqSpent;
    }

    canUpgradeActiveSkill(skillId) {
      const sk = D.ACTIVE_SKILL_MAP[skillId];
      if (!sk) return { ok: false, reason: '无效技能' };
      if (this.getAvailableSkillPoints() <= 0) return { ok: false, reason: '剩余技能点不足' };
      const cur = this.getSkillRank(skillId);
      if (cur >= sk.maxRank) return { ok: false, reason: '已达最高等级' };
      const cluster = D.SKILL_CLUSTERS.find(c => c.tier === sk.tier);
      if (this.player.lv < cluster.reqLv) return { ok: false, reason: `需要角色达到 Lv.${cluster.reqLv}` };
      const spent = this.getTierSpentBefore(sk.tier);
      if (spent < cluster.reqSpent) return { ok: false, reason: `需在前置层投入 ${cluster.reqSpent} 点（当前 ${spent}）` };
      return { ok: true };
    }

    upgradeActiveSkill(skillId) {
      const chk = this.canUpgradeActiveSkill(skillId);
      if (!chk.ok) { this.addLog(chk.reason, '#f87171'); return false; }
      const wasZero = this.getSkillRank(skillId) === 0;
      this.skillRanks[skillId] = this.getSkillRank(skillId) + 1;

      // 首次解锁新技能时，如果技能栏有空位自动装入！
      if (wasZero && !this.hotbar.includes(skillId)) {
        const emptyIdx = this.hotbar.indexOf(null);
        if (emptyIdx !== -1) this.hotbar[emptyIdx] = skillId;
      }

      this.recalcStats(false);
      SFX.playEnhance(true);
      const sk = D.ACTIVE_SKILL_MAP[skillId];
      this.addLog(`✦ 解锁/强化技能：【${sk.name}】Lv.${this.skillRanks[skillId]}/${sk.maxRank}`, sk.color);
      this.emit('skillTreeChanged');
      return true;
    }

    selectSkillBranch(skillId, branchKey) {
      if (branchKey !== 'A' && branchKey !== 'B') return false;
      const sk = D.ACTIVE_SKILL_MAP[skillId];
      if (!sk) return false;
      if (this.getSkillRank(skillId) <= 0) {
        this.addLog(`请先投入 1 点解锁【${sk.name}】！`, '#f87171');
        return false;
      }
      const cur = this.getSkillBranch(skillId);
      if (cur === branchKey) return true;
      if (!cur) {
        // 首次开启机制分支消耗 1 技能点；开启后可在 A / B 之间免费自由切换！
        if (this.getAvailableSkillPoints() <= 0) {
          this.addLog('需要 1 点技能点开启该技能的机制改造分支！', '#f87171');
          return false;
        }
      }
      this.skillBranches[skillId] = branchKey;
      this.recalcStats(false);
      SFX.playEnhance(true);
      this.addLog(`✦ 机制改造激活：【${sk.name}】→「${sk.branches[branchKey].name}」！`, '#5eead4');
      this.emit('skillTreeChanged');
      return true;
    }

    selectKeystone(keyId) {
      const k = D.KEYSTONE_MAP[keyId];
      if (!k) return false;
      if (!this.isClusterUnlocked(6)) {
        this.addLog('第 6 层终极关键被动需要 Lv.30 且前置投入 19 点技能点！', '#f87171');
        return false;
      }
      if (this.keystone === keyId) return true;
      if (!this.keystone && this.getAvailableSkillPoints() <= 0) {
        this.addLog('需要 1 点技能点激活终极关键被动！', '#f87171');
        return false;
      }
      this.keystone = keyId;
      this.recalcStats(false);
      SFX.playEnhance(true);
      this.addLog(`♛ 终极关键被动激活：【${k.name}】！`, k.color);
      this.emit('skillTreeChanged');
      return true;
    }

    equipSkillToHotbar(skillId, slotIdx) {
      if (slotIdx < 0 || slotIdx > 4) return false;
      if (skillId !== null && this.getSkillRank(skillId) <= 0) {
        this.addLog('请先在技能树解锁该技能再装配！', '#f87171');
        return false;
      }
      // 如果该技能已在别的槽位，交换位置
      const existing = this.hotbar.indexOf(skillId);
      if (existing !== -1 && skillId !== null) {
        const prev = this.hotbar[slotIdx];
        this.hotbar[slotIdx] = skillId;
        this.hotbar[existing] = prev;
      } else {
        this.hotbar[slotIdx] = skillId;
      }
      this.recalcStats(false);
      SFX.playPickup();
      this.emit('skillTreeChanged');
      return true;
    }

    resetSkillTree() {
      D.ACTIVE_SKILLS.forEach(s => {
        this.skillRanks[s.id] = 0;
        this.skillBranches[s.id] = null;
      });
      this.skillRanks.basic_slash = 1;
      this.keystone = null;
      this.hotbar = ['basic_slash', null, null, null, null];
      this.recalcStats(false);
      SFX.playPickup();
      this.addLog('✦ 已免费重置全部技能点，保留基础技【裂空斩】！', '#fbbf24');
      this.emit('skillTreeChanged');
      return true;
    }

    // ========================================================
    // 暗金威能法典、特戒与外观幻化
    // ========================================================
    getAspectVal(aspectId) { return (this.activeAspects && this.activeAspects[aspectId]) || 0; }
    hasSpecialEffect(effId) { return !!(this.activeSpecials && this.activeSpecials[effId]); }

    unlockAppearance(category, id) {
      if (!category || !id || !this.unlockedAppearances[category]) return;
      if (!this.unlockedAppearances[category].includes(id)) this.unlockedAppearances[category].push(id);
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
      const w = this.equipped.weapon, a = this.equipped.armor, h = this.equipped.helmet;
      const weaponId = this.transmog.weapon !== 'auto' ? this.transmog.weapon : (w ? (w.visualId || tierToVisual('weapon', w.tier)) : 'iron');
      const armorId  = this.transmog.armor  !== 'auto' ? this.transmog.armor  : (a ? (a.visualId || tierToVisual('armor', a.tier)) : 'novice');
      const helmetId = this.transmog.helmet !== 'auto' ? this.transmog.helmet : (h ? (h.visualId || tierToVisual('helmet', h.tier)) : 'none');
      let uniqueCount = 0;
      D.SLOTS.forEach(s => { if (this.equipped[s.key] && this.equipped[s.key].rarity === 6) uniqueCount++; });
      return {
        weapon: D.APPEARANCES.weapon.find(x => x.id === weaponId) || D.APPEARANCES.weapon[0],
        armor:  D.APPEARANCES.armor.find(x => x.id === armorId)   || D.APPEARANCES.armor[0],
        helmet: D.APPEARANCES.helmet.find(x => x.id === helmetId) || D.APPEARANCES.helmet[0],
        uniqueCount,
      };
    }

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
      if (item.rarity !== 6 || !item.aspect) return false;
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
      if (!val || !cfg) return false;
      let item = null;
      for (const s of D.SLOTS) {
        if (this.equipped[s.key] && this.equipped[s.key].id === targetItemId) { item = this.equipped[s.key]; break; }
      }
      if (!item) item = this.bag.find(i => i.id === targetItemId);
      if (!item || item.rarity !== 6) return false;

      const costGold = 2500 * item.tier;
      const costOre = 20 * item.tier;
      if (this.player.gold < costGold || this.player.ore < costOre) {
        this.addLog(`刻印材料不足！需要 ${costGold.toLocaleString()} 金币与 ${costOre} 黑铁矿。`, '#f87171');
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
    // 收紧重平衡后的角色属性计算（强调装备、强化与 BD 机制成长）
    // ========================================================
    recalcStats(refillHp = false) {
      const p = this.player;
      const lv = p.lv;

      let baseAtk = 14 + lv * 4.5 + Math.floor(Math.pow(lv, 1.28) * 0.85);
      let baseDef = 6  + lv * 2.2 + Math.floor(Math.pow(lv, 1.22) * 0.45);
      let baseHp  = 210 + lv * 38 + Math.floor(Math.pow(lv, 1.38) * 4.8);

      let atkPct = 0, defPct = 0, hpPct = 0;
      let cutDmg = 4 + lv;
      let lifesteal = 0.025;
      let critRate = 0.06;
      let critDmg = 1.55;
      let atkSpd = 0;
      let cdr = 0;
      let skillDmg = 0;
      let statusDmg = 0;
      let energyGain = 0;
      let dragonPct = 0;
      let bossDmgPct = 0;

      const setCounts = {};
      const activeAspects = {};
      const activeSpecials = {};
      let minEnh = 15, totalEnh = 0;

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
              else if (af.key === 'cdr') cdr += af.val;
              else if (af.key === 'statusDmg') statusDmg += af.val;
              else if (af.key === 'energyGain') energyGain += af.val;
              else if (af.key === 'atkPct') atkPct += af.val;
              else if (af.key === 'hpPct') hpPct += af.val;
            });
          }

          if (item.setId) setCounts[item.setId] = (setCounts[item.setId] || 0) + 1;
          if (item.rarity === 6 && item.aspect && D.ASPECT_MAP[item.aspect.id]) {
            const aid = item.aspect.id;
            if (!activeAspects[aid] || item.aspect.val > activeAspects[aid]) activeAspects[aid] = item.aspect.val;
          }
          if (item.specialEffect) activeSpecials[item.specialEffect] = true;
          if (slot.key === 'weapon' || slot.key === 'armor' || slot.key === 'helmet') {
            this.unlockAppearance(slot.key, item.visualId || tierToVisual(slot.key, item.tier));
          }
        }
      });

      this.activeAspects = activeAspects;
      this.activeSpecials = activeSpecials;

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
            if (b.lifesteal) lifesteal += b.lifesteal;
            if (b.critRate) critRate += b.critRate;
            if (b.critDmg) critDmg += b.critDmg;
            if (b.atkSpd) atkSpd += b.atkSpd;
            if (b.cdr) cdr += b.cdr;
            if (b.skillDmg) skillDmg += b.skillDmg;
            if (b.statusDmg) statusDmg += b.statusDmg;
            if (b.energyGain) energyGain += b.energyGain;
            if (b.dragonPct) dragonPct += b.dragonPct;
            if (b.bossDmgPct) bossDmgPct += b.bossDmgPct;
          }
        });
        activeSets.push({ id: setId, name: setCfg.name, color: setCfg.color, count, unlocked });
      });

      const activeResonances = [];
      D.ENHANCE_RESONANCE.forEach(r => {
        if (minEnh >= r.minLv) {
          activeResonances.push(r);
          if (r.atkPct) atkPct += r.atkPct;
          if (r.defPct) defPct += r.defPct;
          if (r.hpPct) hpPct += r.hpPct;
          if (r.lifesteal) lifesteal += r.lifesteal;
          if (r.critRate) critRate += r.critRate;
          if (r.critDmg) critDmg += r.critDmg;
          if (r.atkSpd) atkSpd += r.atkSpd;
          if (r.cdr) cdr += r.cdr;
          if (r.skillDmg) skillDmg += r.skillDmg;
          if (r.statusDmg) statusDmg += r.statusDmg;
          if (r.energyGain) energyGain += r.energyGain;
        }
      });

      // 实时动态战斗 Buff
      if (p.sparkStacks > 0) atkSpd += p.sparkStacks * 0.08;
      if (p.shoutBuffTimer > 0) atkPct += 0.25;
      if (p.dragonBuffTimer > 0) { atkSpd += 0.22; atkPct += 0.14; }
      if (p.overdriveTimer > 0) {
        atkPct += 0.25;
        atkSpd += this.getSkillBranch('ult_overdrive') === 'A' ? 0.45 : 0.25;
      }
      if (this.isPlayerInFieldBuff()) atkSpd += 0.30;
      if (activeSpecials.bloodlust && this.stats && p.hp < this.stats.maxHp * 0.45) {
        lifesteal *= 2; atkSpd += 0.20;
      }

      // 苍雷青龙显现逻辑：装配了【唤灵·苍雷青龙】才召唤主青龙；穿戴【双龙交响威能】额外召唤双龙！
      const hasDragonSkill = this.hotbar.includes('mast_dragon') && this.getSkillRank('mast_dragon') > 0;
      const hasTwinAspect = !!activeAspects.aspect_twin_dragon;
      if (this.dragon) {
        const want1 = hasDragonSkill || hasTwinAspect;
        if (want1 && !this.dragon.active) { this.dragon.active = true; this.dragon.x = p.x - 56; this.dragon.y = p.y - 36; this.dragon.trail = []; }
        else if (!want1) this.dragon.active = false;
      }
      if (this.dragon2) {
        const want2 = hasTwinAspect;
        if (want2 && !this.dragon2.active) { this.dragon2.active = true; this.dragon2.x = p.x + 56; this.dragon2.y = p.y - 36; this.dragon2.trail = []; }
        else if (!want2) this.dragon2.active = false;
      }

      const finalAtk = Math.round(baseAtk * (1 + atkPct));
      const finalDef = Math.round(baseDef * (1 + defPct));
      const finalMaxHp = Math.round(baseHp * (1 + hpPct));
      critRate = clamp(critRate, 0.05, 0.90);
      lifesteal = clamp(lifesteal, 0.015, 0.45);
      atkSpd = clamp(atkSpd, 0, 2.2);
      cdr = clamp(cdr, 0, 0.50);

      const moveBonus = p.overdriveTimer > 0 && this.getSkillBranch('ult_overdrive') === 'A' ? 1.25 : 1.0;

      const power = Math.round(
        finalAtk * 4.2 + finalDef * 3.1 + finalMaxHp * 0.45 + cutDmg * 2.5 +
        (critRate * 100) * 30 + (critDmg * 100) * 10 + (lifesteal * 100) * 35 +
        (atkSpd * 100) * 24 + (cdr * 100) * 28 + Object.keys(activeAspects).length * 1400
      );

      this.stats = {
        atk: finalAtk, def: finalDef, maxHp: finalMaxHp, maxEnergy: 100,
        cutDmg: Math.round(cutDmg), lifesteal, critRate, critDmg, atkSpd, cdr,
        skillDmg, statusDmg, energyGain, dragonPct, bossDmgPct,
        moveSpeed: Math.round((215 + Math.min(60, atkSpd * 30)) * moveBonus),
        power, minEnh, totalEnh, activeSets, activeResonances,
      };

      if (refillHp) p.hp = this.stats.maxHp;
      else p.hp = Math.min(p.hp, this.stats.maxHp);
    }

    isPlayerInFieldBuff() {
      if (!this.groundZones) return false;
      const p = this.player;
      return this.groundZones.some(z => z.kind === 'field' && z.branch === 'B' && dist(p.x, p.y, z.x, z.y) <= z.radius);
    }

    gainEnergy(amount) {
      if (amount <= 0) return;
      const gain = amount * (1 + (this.stats ? this.stats.energyGain : 0));
      this.player.energy = Math.min(100, this.player.energy + gain);
    }

    spendEnergy(cost) {
      const p = this.player;
      if (p.overdriveTimer > 0 && this.getSkillBranch('ult_overdrive') === 'A') return true; // 无限怒火免费释放！
      const finalCost = this.isPlayerInFieldBuff() ? Math.round(cost * 0.6) : cost;
      if (p.energy < finalCost) return false;
      p.energy = Math.max(0, p.energy - finalCost);

      // 关键被动【声痕破界】：累计消耗 90 能量强化下一次核心技
      if (this.keystone === 'key_vuln_exec') {
        p.energySpentForKey += finalCost;
        if (p.energySpentForKey >= 90) {
          p.energySpentForKey -= 90;
          p.empoweredNextCore = true;
          this.spawnFloatText(p.x, p.y - 54, '✦ 声痕破界就绪!', '#fbbf24', 13, true);
        }
      }

      // 暗金威能【鸣渊自鸣】：累计消耗 110 能量自动免费劈出开天鸣渊斩！
      const autoKtVal = this.getAspectVal('aspect_kaitian_auto');
      if (autoKtVal > 0) {
        p.energySpentForAuto += finalCost;
        if (p.energySpentForAuto >= 110) {
          p.energySpentForAuto -= 110;
          const tgt = this.findNearestMob(p.x, p.y, 420);
          const ang = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : p.facing;
          this.fireKaitianBeam(ang, 3.6 * (autoKtVal / 100), '鸣渊自鸣', false);
        }
      }
      return true;
    }

    // ========================================================
    // 装备生成（暗金严格仅由 Boss 传入 forcedRarity = 6 生成！）
    // ========================================================
    generateItem(tier, forcedRarity = null, forcedSlot = null) {
      tier = clamp(tier, 1, 8);
      const tCfg = D.TIER_ITEMS[tier];
      const slotObj = forcedSlot ? D.SLOT_MAP[forcedSlot] : D.SLOTS[randInt(0, D.SLOTS.length - 1)];
      const slotKey = slotObj.key;

      let rarityIdx = forcedRarity;
      if (rarityIdx === null) {
        // 普通自然随机上限为 5（神品红装），永不随机出暗金！
        const r = Math.random();
        if (r < 0.015) rarityIdx = 5;
        else if (r < 0.055) rarityIdx = 4;
        else if (r < 0.16) rarityIdx = 3;
        else if (r < 0.34) rarityIdx = 2;
        else if (r < 0.64) rarityIdx = 1;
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

      const roll = () => rand(0.90, 1.14);
      const atk = Math.max(0, Math.round(tCfg.atk * atkW * rar.mult * roll()));
      const def = Math.max(0, Math.round(tCfg.def * defW * rar.mult * roll()));
      const hp  = Math.max(0, Math.round(tCfg.hp  * hpW  * rar.mult * roll()));

      const affixCount = randInt(rar.affixMin, rar.affixMax);
      const pool = D.AFFIX_POOL.slice();
      const affixes = [];
      for (let i = 0; i < affixCount && pool.length > 0; i++) {
        const idx = randInt(0, pool.length - 1);
        const af = pool.splice(idx, 1)[0];
        let raw = rand(af.base[0], af.base[1]) * Math.pow(af.tierScale, tier - 1) * (0.85 + rarityIdx * 0.09);
        if (af.cap) raw = Math.min(af.cap, raw);
        affixes.push({ key: af.key, name: af.name, val: af.key === 'cutDmg' ? Math.round(raw) : Number(raw.toFixed(4)) });
      }

      let setId = null;
      if (tCfg.setId) {
        if (rarityIdx >= 4 || (rarityIdx === 3 && Math.random() < 0.75) || (rarityIdx === 2 && Math.random() < 0.42)) setId = tCfg.setId;
      }

      let aspect = null;
      if (rarityIdx === 6) {
        const tpl = D.ASPECTS[randInt(0, D.ASPECTS.length - 1)];
        aspect = { id: tpl.id, val: randInt(tpl.min, tpl.max), imprinted: false };
      }

      let specialEffect = null;
      if (slotKey === 'ringL' || slotKey === 'ringR' || slotKey === 'neck') {
        const keys = Object.keys(D.SPECIAL_EFFECTS);
        if (rarityIdx === 6) specialEffect = keys[randInt(0, keys.length - 1)];
        else if (rarityIdx >= 4 && Math.random() < (rarityIdx === 5 ? 0.35 : 0.16)) specialEffect = keys[randInt(0, keys.length - 1)];
      }

      const visualId = tierToVisual(slotKey, rarityIdx === 6 ? Math.min(8, tier + 1) : tier);
      const item = {
        id: nextId('eq'), name: finalName, slot: slotKey, tier,
        reqLv: Math.max(1, tCfg.reqLv - (rarityIdx === 6 ? 2 : 0)),
        rarity: rarityIdx, atk, def, hp, affixes, setId, aspect, specialEffect, visualId,
        locked: rarityIdx >= 5,
      };
      item.score = this.calcItemScore(item);
      return item;
    }

    calcItemScore(item) {
      if (!item) return 0;
      let s = (item.atk || 0) * 4.2 + (item.def || 0) * 3.1 + (item.hp || 0) * 0.45;
      if (item.affixes) {
        item.affixes.forEach(af => {
          if (af.key === 'cutDmg') s += af.val * 2.5;
          else if (af.key === 'lifesteal') s += af.val * 3500;
          else if (af.key === 'critRate') s += af.val * 2800;
          else if (af.key === 'critDmg') s += af.val * 950;
          else if (af.key === 'atkSpd') s += af.val * 2400;
          else if (af.key === 'cdr') s += af.val * 2800;
          else if (af.key === 'statusDmg') s += af.val * 1800;
          else if (af.key === 'energyGain') s += af.val * 1600;
          else if (af.key === 'atkPct') s += af.val * 2400;
          else if (af.key === 'hpPct') s += af.val * 1400;
        });
      }
      if (item.setId) s += item.tier * 140;
      if (item.aspect) s += 1500 + item.tier * 320;
      if (item.specialEffect) s += 550;
      return Math.round(s);
    }

    // ========================================================
    // 装备穿戴、回收、部位无损强化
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
      this.addLog(`已穿戴【${item.name}】${enhLv > 0 ? `（无损继承 +${enhLv}）` : ''}`, D.RARITIES[item.rarity].color);
      this.emit('inventoryChanged');
      return true;
    }

    autoEquipAllBest() {
      let changed = 0;
      D.SLOTS.forEach(slot => {
        const cur = this.equipped[slot.key];
        let bestIdx = -1, bestScore = cur ? cur.score : 0;
        this.bag.forEach((item, idx) => {
          if (item.slot === slot.key && item.reqLv <= this.player.lv && item.score > bestScore) {
            bestScore = item.score; bestIdx = idx;
          }
        });
        if (bestIdx !== -1) { this.equipItem(this.bag[bestIdx].id); changed++; }
      });
      if (changed === 0) this.addLog('当前穿戴已是背包最优配置。', '#94a3b8');
      return changed;
    }

    toggleLockItem(itemId) {
      const item = this.bag.find(i => i.id === itemId);
      if (item) { item.locked = !item.locked; this.emit('inventoryChanged'); }
    }

    salvageValue(item) {
      const rar = D.RARITIES[item.rarity] || D.RARITIES[0];
      return {
        gold: Math.round(rar.sellGold * Math.pow(1.58, item.tier - 1)),
        ore: Math.max(1, Math.round(rar.sellOre * (1 + (item.tier - 1) * 0.5))),
      };
    }

    salvageBatch(maxRarity) {
      let count = 0, totalGold = 0, totalOre = 0;
      const keep = [];
      this.bag.forEach(item => {
        if (!item.locked && item.rarity <= maxRarity && item.rarity < 6) {
          const v = this.salvageValue(item);
          totalGold += v.gold; totalOre += v.ore; count++;
        } else keep.push(item);
      });
      this.bag = keep;
      if (count > 0) {
        this.player.gold += totalGold;
        this.player.ore += totalOre;
        SFX.playPickup();
        this.addLog(`一键回收 ${count} 件装备 → +${totalGold.toLocaleString()} 金币，+${totalOre} 黑铁矿`, '#d9b872');
        this.emit('inventoryChanged');
      } else this.addLog('背包中没有符合条件的未锁定装备可回收。', '#94a3b8');
      return { count, totalGold, totalOre };
    }

    enhanceSlot(slotKey) {
      const st = this.slotEnhance[slotKey];
      if (!st || st.lv >= 15) return { ok: false };
      const nextCfg = D.ENHANCE_TABLE[st.lv + 1];
      if (this.player.gold < nextCfg.gold || this.player.ore < nextCfg.ore) {
        this.addLog(`材料不足！强化至 +${nextCfg.lv} 需要 ${nextCfg.gold.toLocaleString()} 金币与 ${nextCfg.ore} 黑铁矿。`, '#f87171');
        return { ok: false };
      }
      this.player.gold -= nextCfg.gold;
      this.player.ore -= nextCfg.ore;

      if (st.blessing >= 100 || Math.random() < nextCfg.rate) {
        st.lv += 1; st.blessing = 0;
        this.recalcStats(false);
        SFX.playEnhance(true);
        this.addLog(`★ 强化成功！【${D.SLOT_MAP[slotKey].name}】部位强化提升至 +${st.lv}！`, '#fbbf24');
        this.spawnEffect('enhance_burst', this.player.x, this.player.y, { color: '#fbbf24', radius: 95 });
        this.emit('enhanceResult', { success: true, slotKey, lv: st.lv });
        return { ok: true, success: true, lv: st.lv };
      } else {
        const gain = Math.ceil(100 / Math.max(2, Math.round(1.5 / nextCfg.rate)));
        st.blessing = Math.min(100, st.blessing + gain);
        SFX.playEnhance(false);
        this.addLog(`【${D.SLOT_MAP[slotKey].name}】共鸣未突破（不掉级），祝福值 +${gain}% → ${st.blessing}%`, '#94a3b8');
        this.emit('enhanceResult', { success: false, slotKey, lv: st.lv, blessing: st.blessing });
        return { ok: true, success: false, lv: st.lv, blessing: st.blessing };
      }
    }

    // ========================================================
    // 地图切换 + 三层怪群生态生成（海量成团气氛组 + 暗黑4词缀精英 + 红名 Boss）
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
      this.hazards = [];
      this.projectiles = [];
      this.pendingAftershocks = [];

      this.player.x = map.width * 0.5;
      this.player.y = map.safe ? map.height * 0.56 : map.height * 0.80;
      this.player.moveTarget = null;
      this.player.targetId = null;

      this.dragon.x = this.player.x - 56; this.dragon.y = this.player.y - 36; this.dragon.trail = [];
      this.dragon2.x = this.player.x + 56; this.dragon2.y = this.player.y - 36; this.dragon2.trail = [];

      this.ambientParticles = [];
      for (let i = 0; i < 42; i++) {
        this.ambientParticles.push({ x: rand(0, map.width), y: rand(0, map.height), r: rand(1.2, 3.0), vy: rand(-16, -5), vx: rand(-6, 6), alpha: rand(0.15, 0.5), phase: rand(0, 6.28) });
      }

      if (map.safe) {
        this.player.hp = this.stats.maxHp;
      } else {
        // 1. 生成 4~6 支【词缀精英小队】（每队 1 只暗黑4词缀精英 + 5 只气氛组小弟）
        for (let i = 0; i < map.eliteTarget; i++) {
          this.spawnElitePack(map);
        }
        // 2. 补充纯【气氛组怪潮团】（每团 6~8 只扎堆，爽快一招清屏！）
        while (this.mobs.filter(m => m.role === 'fodder').length < map.fodderTarget) {
          this.spawnFodderPack(map, randInt(6, 8));
        }
        if ((this.bossTimers[map.id] || 0) <= 0) this.spawnBoss(map);
      }

      if (!silent) {
        const pen = this.getCurrentMapPenalty();
        const warn = pen.suppressed ? ` ⚠ 越级压制：输出 -${pen.reductionPct}%！` : '';
        this.addLog(`已传送至【${map.name}】（${map.sub}）${warn}`, pen.suppressed ? '#f43f5e' : map.theme.accent);
        this.pushAnnouncement(`进入区域：${map.name}`, pen.suppressed ? `⚠ 怪物等级过高！当前伤害压制 -${pen.reductionPct}%` : map.sub, pen.suppressed ? '#f43f5e' : map.theme.accent);
      }
      this.emit('mapChanged', map);
      return true;
    }

    pickPackCenter(map) {
      for (let tries = 0; tries < 12; tries++) {
        const cx = rand(160, map.width - 160);
        const cy = rand(180, map.height - 160);
        if (dist(cx, cy, this.player.x, this.player.y) > 250) return { x: cx, y: cy };
      }
      return { x: rand(160, map.width - 160), y: rand(180, map.height - 160) };
    }

    spawnFodderPack(map, count = 7, forcedCenter = null) {
      if (!map.mobs || map.mobs.length === 0) return;
      const center = forcedCenter || this.pickPackCenter(map);
      const tpl = map.mobs[randInt(0, map.mobs.length - 1)];
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + rand(-0.3, 0.3);
        const r = rand(18, 72);
        const x = clamp(center.x + Math.cos(ang) * r, 55, map.width - 55);
        const y = clamp(center.y + Math.sin(ang) * r, 55, map.height - 55);
        this.mobs.push({
          id: nextId('fod'),
          name: tpl.name,
          role: 'fodder',
          isBoss: false,
          isElite: false,
          lv: Math.max(1, map.mobLv + randInt(-2, 1)),
          x, y, homeX: x, homeY: y,
          radius: tpl.radius, color: tpl.color, shape: tpl.shape,
          maxHp: tpl.hp, hp: tpl.hp, shield: 0, maxShield: 0,
          atk: tpl.atk, def: tpl.def, exp: tpl.exp, gold: tpl.gold, ore: 0,
          speed: tpl.speed, atkCd: rand(0.4, 1.2),
          stunTimer: 0, freezeTimer: 0, bleedTimer: 0, bleedDps: 0, vulnTimer: 0, shockTimer: 0,
          hitFlash: 0, wanderTimer: rand(1, 3), wanderAngle: rand(0, 6.28),
          tier: map.tier,
        });
      }
    }

    spawnElitePack(map) {
      if (!map.eliteTpl) return;
      const center = this.pickPackCenter(map);
      const e = map.eliteTpl;
      // 随机抽 1~2 个暗黑4精英词缀
      const pool = D.ELITE_AFFIX_KEYS.slice();
      const affixes = [];
      const count = map.eliteAffixCount || 1;
      for (let i = 0; i < count && pool.length > 0; i++) {
        affixes.push(pool.splice(randInt(0, pool.length - 1), 1)[0]);
      }
      const hasShield = affixes.includes('shielded');
      const maxShield = hasShield ? Math.round(e.hp * 0.32) : 0;

      this.mobs.push({
        id: nextId('elt'),
        name: e.name,
        role: 'elite',
        isBoss: false,
        isElite: true,
        affixes,
        affixCd: rand(2.5, 4.5),
        lv: map.mobLv + 2,
        x: center.x, y: center.y, homeX: center.x, homeY: center.y,
        radius: e.radius, color: '#f59e0b', shape: 'golem',
        maxHp: e.hp, hp: e.hp, shield: maxShield, maxShield,
        atk: e.atk, def: e.def, exp: e.exp, gold: e.gold, ore: e.ore,
        speed: e.speed, atkCd: 1.0,
        stunTimer: 0, freezeTimer: 0, bleedTimer: 0, bleedDps: 0, vulnTimer: 0, shockTimer: 0,
        hitFlash: 0, wanderTimer: 2, wanderAngle: rand(0, 6.28),
        tier: map.tier,
      });

      // 精英怪身边配 5 只气氛组小弟护卫！
      this.spawnFodderPack(map, 5, center);
    }

    spawnBoss(map) {
      if (!map.boss || this.mobs.some(m => m.isBoss)) return;
      const b = map.boss;
      const x = map.width * 0.5, y = map.height * 0.24;
      this.mobs.push({
        id: nextId('boss'),
        name: b.name, title: b.title,
        role: 'boss', isBoss: true, isElite: false,
        lv: b.lv || map.mobLv + 4,
        x, y, homeX: x, homeY: y,
        radius: b.radius, color: b.color, shape: b.shape,
        maxHp: b.hp, hp: b.hp, shield: 0, maxShield: 0,
        atk: b.atk, def: b.def, exp: b.exp, gold: b.gold, ore: b.ore,
        speed: b.speed, atkCd: 1.0,
        skillCd: b.skillCd * 0.7,
        skillCfg: { name: b.skillName, cd: b.skillCd, radius: b.skillRadius, mult: b.skillMult },
        casting: null,
        stunTimer: 0, freezeTimer: 0, bleedTimer: 0, bleedDps: 0, vulnTimer: 0, shockTimer: 0,
        hitFlash: 0, wanderTimer: rand(1.5, 3.5), wanderAngle: rand(0, Math.PI * 2), tier: map.tier,
      });
      SFX.playBossAlert();
      const pityPct = Math.min(100, Math.round((0.15 + this.player.bossPity * 0.14) * 100));
      this.addLog(`⚠ 红名领主【${b.name} Lv.${b.lv}】已降临【${map.name}】！当前暗金爆率：${pityPct}%（Boss专属）`, '#f43f5e');
      this.pushAnnouncement(`领主降临 · ${b.name} (Lv.${b.lv})`, `唯一暗金掉落源 · 当前爆率 ${pityPct}%`, '#f43f5e');
    }

    // ========================================================
    // 12 大暗黑4主动技能释放引擎（支持自由装配 + 全部机制分支 + 暗金威能联动！）
    // ========================================================
    castHotbarSlot(slotIdx) {
      const skillId = this.hotbar[slotIdx];
      if (!skillId) return false;
      return this.castSkill(skillId);
    }

    castSkill(skillId, aimAngle = null) {
      const sk = D.ACTIVE_SKILL_MAP[skillId];
      if (!sk) return false;
      const rank = this.getSkillRank(skillId);
      if (rank <= 0) return false;

      const p = this.player;
      if (p.freezeTimer > 0 && skillId !== 'def_shout') return false;
      if ((p.skillCds[skillId] || 0) > 0) return false;

      const map = D.MAP_BY_ID[this.currentMapId];
      if (map.safe && skillId !== 'mast_dragon' && skillId !== 'def_shout') {
        this.addLog('比奇圣城为安全区，无法施放攻击技能。', '#94a3b8');
        return false;
      }

      // 能量消耗（核心技）
      if (sk.energyDelta < 0) {
        if (!this.spendEnergy(-sk.energyDelta)) return false;
      }

      // 冷却计算
      if (sk.cd > 0) {
        const cdScale = sk.cluster === 'core' ? Math.max(0.25, 1 / (1 + this.stats.atkSpd * 0.5)) : Math.max(0.40, 1 - this.stats.cdr);
        p.skillCds[skillId] = sk.cd * cdScale;
      } else {
        // 基础技共用普攻节奏
        p.atkCd = Math.max(0.16, 0.56 / (1 + this.stats.atkSpd));
      }

      const branch = this.getSkillBranch(skillId);
      const rankMult = 1 + (rank - 1) * 0.14;
      const skillBoost = (1 + this.stats.skillDmg) * rankMult;

      let target = this.getMobById(p.targetId) || this.findNearestMob(p.x, p.y, 460);
      let angle = aimAngle !== null ? aimAngle : (target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing);
      p.facing = angle;
      p.swingAnim = 1.0;
      p.swingType = skillId;

      // 是否触发关键被动【声痕破界】核心技超频强化
      let isEmpowered = false;
      if (sk.cluster === 'core' && p.empoweredNextCore) {
        p.empoweredNextCore = false;
        isEmpowered = true;
      }
      const empMult = isEmpowered ? 1.60 : 1.0;
      const empCrit = isEmpowered ? 1.0 : 0;

      // ---------- 第 1 层：基础技（产能量） ----------
      if (skillId === 'basic_slash') {
        p.basicHitCount++;
        const app = this.getActiveAppearance();
        this.spawnEffect('slash_arc', p.x, p.y, { angle, radius: 92, color: app.weapon.trail || '#e2e8f0' });
        let hitAny = false;
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= sk.range) {
            const a = Math.atan2(m.y - p.y, m.x - p.x);
            if (Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) <= 1.35 || dist(p.x, p.y, m.x, m.y) < 42) {
              hitAny = true;
              if (branch === 'A') this.applyBleed(m, this.stats.atk * 0.65 * rankMult, 4.0);
              if (branch === 'B' && p.basicHitCount % 3 === 0) this.applyVulnerable(m, 4.0);
              this.dealDamageToMob(m, sk.mult * rankMult, 1.0, 1.0);
            }
          }
        });
        if (hitAny) this.gainEnergy(sk.energyDelta);
      } else if (skillId === 'basic_spark') {
        const hitTgt = target && dist(p.x, p.y, target.x, target.y) <= sk.range + 40 ? target : this.findNearestMob(p.x, p.y, sk.range + 40);
        if (hitTgt) {
          this.spawnEffect('dragon_lightning', p.x, p.y, { tx: hitTgt.x, ty: hitTgt.y, color: '#38bdf8' });
          this.dealDamageToMob(hitTgt, sk.mult * rankMult, 0.8, 0.8);
          this.gainEnergy(sk.energyDelta + (branch === 'B' ? 4 : 0));
          if (branch === 'A') {
            this.applyShock(hitTgt, 5.0);
            const pts = [{ x: hitTgt.x, y: hitTgt.y }];
            let cnt = 0;
            this.mobs.slice().forEach(m => {
              if (m.id !== hitTgt.id && cnt < 3 && dist(hitTgt.x, hitTgt.y, m.x, m.y) <= 165) {
                cnt++; pts.push({ x: m.x, y: m.y });
                this.applyShock(m, 5.0);
                this.dealDamageToMob(m, sk.mult * 0.65 * rankMult, 0.4, 0.4, { isProc: true });
              }
            });
            if (pts.length > 1) this.spawnEffect('chain_lightning', pts[0].x, pts[0].y, { points: pts, color: '#38bdf8' });
          } else if (branch === 'B') {
            const prev = p.sparkStacks;
            p.sparkStacks = Math.min(5, prev + 1);
            p.sparkTimer = 4.5;
            if (p.sparkStacks !== prev) this.recalcStats(false);
          }
        } else {
          this.spawnEffect('slash_arc', p.x, p.y, { angle, radius: 75, color: '#38bdf8' });
        }
      } else if (skillId === 'basic_siphon') {
        this.spawnEffect('slash_arc', p.x, p.y, { angle, radius: 98, color: '#f43f5e' });
        let hits = 0;
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= sk.range) {
            hits++;
            this.dealDamageToMob(m, sk.mult * rankMult, 0.9, 1.3);
          }
        });
        if (hits > 0) {
          const lowHp = p.hp < this.stats.maxHp * 0.7;
          this.gainEnergy(sk.energyDelta * (branch === 'B' && lowHp ? 2 : 1));
          if (branch === 'A') {
            const heal = Math.round(this.stats.maxHp * Math.min(0.18, hits * 0.022));
            p.hp = Math.min(this.stats.maxHp, p.hp + heal);
            this.spawnFloatText(p.x, p.y - 40, `+${heal}`, '#4ade80', 12, false);
          } else if (branch === 'B' && lowHp) {
            p.siphonBuffTimer = 2.5;
          }
        }
      }

      // ---------- 第 2 层：核心技（耗能量无 CD 连发！） ----------
      else if (skillId === 'core_whirl') {
        SFX.playSkill('halfmoon');
        const radius = sk.range * (isEmpowered ? 1.35 : 1.0);
        this.spawnEffect('cyclone_360', p.x, p.y, { radius, color: isEmpowered ? '#fbbf24' : '#5eead4' });
        this.mobs.slice().forEach(m => {
          const d = dist(p.x, p.y, m.x, m.y) - m.radius;
          if (branch === 'A' && !m.isBoss && d <= 220 && d > 36) {
            const pull = Math.atan2(p.y - m.y, p.x - m.x);
            m.x += Math.cos(pull) * 58;
            m.y += Math.sin(pull) * 58;
          }
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= radius) {
            if (isEmpowered) this.applyVulnerable(m, 4.0);
            this.dealDamageToMob(m, sk.mult * skillBoost * empMult, 1.0, 1.2, { extraCrit: empCrit });
          }
        });
        if (branch === 'B') {
          // 飞刃四射：4 个方向穿透半月飞刃
          for (let i = 0; i < 4; i++) {
            const a = angle + (Math.PI * 0.5) * i;
            this.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(a) * 440, vy: Math.sin(a) * 440, life: 0.72, radius: 20, mult: 0.85 * skillBoost, color: '#5eead4', hitIds: new Set() });
          }
        }
        // 引力坍缩暗金威能
        if (this.getAspectVal('aspect_shout_vortex') > 0) {
          this.groundZones.push({ kind: 'vortex', x: p.x, y: p.y, radius: 220, timer: 3.5, tick: 0, energyPerMob: this.getAspectVal('aspect_shout_vortex'), color: '#4ade80' });
        }
      } else if (skillId === 'core_fire') {
        SFX.playSkill('fire');
        const cx = p.x + Math.cos(angle) * 58;
        const cy = p.y + Math.sin(angle) * 58;
        const radius = 115 * (isEmpowered ? 1.35 : 1.0);
        this.spawnEffect('fire_slash', cx, cy, { angle, radius, color: '#fb923c' });
        this.screenShake = Math.max(this.screenShake, 7);
        this.mobs.slice().forEach(m => {
          if (dist(cx, cy, m.x, m.y) - m.radius <= radius) {
            if (isEmpowered) this.applyVulnerable(m, 4.0);
            // 分支 A 血炎引爆：引爆全部剩余流血！
            if (branch === 'A' && m.bleedTimer > 0 && m.bleedDps > 0) {
              const burst = Math.round(m.bleedDps * m.bleedTimer * 1.8 * (1 + this.stats.statusDmg));
              m.bleedTimer = 0;
              this.spawnEffect('blood_nova', m.x, m.y, { radius: 130, color: '#f43f5e' });
              this.spawnFloatText(m.x, m.y - m.radius - 26, `血炎引爆 ${burst}!`, '#f43f5e', 16, true);
              this.mobs.slice().forEach(o => {
                if (dist(m.x, m.y, o.x, o.y) - o.radius <= 130) this.applyRawTrueDamage(o, burst);
              });
            }
            this.dealDamageToMob(m, sk.mult * skillBoost * empMult, 1.5, 1.1, { extraCrit: empCrit });
          }
        });
        if (branch === 'B') {
          this.groundZones.push({ kind: 'burn', x: cx, y: cy, radius: 125, timer: 3.5, tick: 0, mult: 0.55 * skillBoost, color: '#fb923c' });
        }
      } else if (skillId === 'core_rain') {
        SFX.playSkill('blink');
        const tx = target ? target.x : p.x + Math.cos(angle) * 160;
        const ty = target ? target.y : p.y + Math.sin(angle) * 160;
        const radius = 145 * (isEmpowered ? 1.3 : 1.0);
        for (let i = 0; i < 5; i++) {
          this.spawnEffect('sky_thunder', tx + rand(-radius * 0.6, radius * 0.6), ty + rand(-radius * 0.6, radius * 0.6), { radius: 75, color: '#60a5fa' });
        }
        let kills = 0;
        this.mobs.slice().forEach(m => {
          if (dist(tx, ty, m.x, m.y) - m.radius <= radius) {
            if (branch === 'A' || isEmpowered) this.applyVulnerable(m, 4.0);
            const guaranteedCrit = (branch === 'A' && m.shockTimer > 0) ? 1.0 : empCrit;
            const before = m.hp > 0;
            this.dealDamageToMob(m, sk.mult * skillBoost * empMult, 0.9, 0.8, { extraCrit: guaranteedCrit });
            if (before && m.hp <= 0) kills++;
          }
        });
        if (branch === 'B' && kills > 0) {
          this.gainEnergy(kills * 8);
          this.spawnFloatText(p.x, p.y - 46, `过载回能 +${kills * 8}`, '#38bdf8', 12, false);
        }
      }

      // ---------- 第 3 层：防御与战吼 ----------
      else if (skillId === 'def_blink') {
        SFX.playSkill('blink');
        const startX = p.x, startY = p.y;
        let destX = target && dist(p.x, p.y, target.x, target.y) <= sk.range + 60
          ? target.x - Math.cos(angle) * Math.max(28, target.radius + 14)
          : p.x + Math.cos(angle) * 230;
        let destY = target && dist(p.x, p.y, target.x, target.y) <= sk.range + 60
          ? target.y - Math.sin(angle) * Math.max(28, target.radius + 14)
          : p.y + Math.sin(angle) * 230;
        destX = clamp(destX, 40, map.width - 40);
        destY = clamp(destY, 40, map.height - 40);

        for (let i = 0; i < 5; i++) {
          const t = i / 5;
          this.afterimages.push({ x: startX + (destX - startX) * t, y: startY + (destY - startY) * t, facing: angle, alpha: 0.65 - i * 0.1, color: '#38bdf8' });
        }
        // 三影千杀暗金威能：原地留分身！
        const cloneVal = this.getAspectVal('aspect_blink_echo');
        if (cloneVal > 0) this.spawnShadowClone(startX, startY, angle, cloneVal / 100);

        p.x = destX; p.y = destY; p.invulnTimer = 0.45;
        this.gainEnergy(sk.energyDelta);
        this.spawnEffect('blink_nova', p.x, p.y, { radius: 135, color: branch === 'B' ? '#7dd3fc' : '#38bdf8' });

        let killed = false;
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= 135) {
            if (branch === 'B') {
              m.freezeTimer = Math.max(m.freezeTimer, m.isBoss ? 0.9 : 2.2);
              this.applyVulnerable(m, 4.0);
            } else {
              m.stunTimer = Math.max(m.stunTimer, m.isBoss ? 0.8 : 1.6);
            }
            const alive = m.hp > 0;
            this.dealDamageToMob(m, sk.mult * skillBoost, 1.2, 1.0);
            if (alive && m.hp <= 0) killed = true;
          }
        });
        if (branch === 'A' && killed) {
          p.skillCds[skillId] *= 0.25;
          this.gainEnergy(25);
          this.spawnFloatText(p.x, p.y - 52, '✦ 暗杀重置!', '#5eead4', 14, true);
        }
      } else if (skillId === 'def_shout') {
        SFX.playSkill('dragon');
        this.gainEnergy(sk.energyDelta);
        this.spawnEffect('dragon_roar', p.x, p.y, { radius: sk.range, color: '#4ade80' });
        this.screenShake = Math.max(this.screenShake, 7);

        if (branch === 'A') {
          p.shoutBuffTimer = 5.0;
          this.recalcStats(false);
        } else if (branch === 'B') {
          p.shield = Math.max(p.shield, Math.round(this.stats.maxHp * 0.38));
          p.freezeTimer = 0; p.rootTimer = 0; p.unstoppableTimer = 4.0;
          this.spawnFloatText(p.x, p.y - 48, '✦ 铁壁霸体!', '#4ade80', 14, true);
        }

        this.mobs.slice().forEach(m => {
          const d = dist(p.x, p.y, m.x, m.y);
          if (d <= sk.range) {
            if (!m.isBoss) {
              const angToMe = Math.atan2(p.y - m.y, p.x - m.x);
              m.x = p.x - Math.cos(angToMe) * rand(38, 65);
              m.y = p.y - Math.sin(angToMe) * rand(38, 65);
            }
            if (branch === 'A') this.applyVulnerable(m, 5.0);
            this.dealDamageToMob(m, sk.mult * skillBoost, 0.5, 0.5);
          }
        });

        if (this.getAspectVal('aspect_shout_vortex') > 0) {
          this.groundZones.push({ kind: 'vortex', x: p.x, y: p.y, radius: 260, timer: 3.5, tick: 0, energyPerMob: this.getAspectVal('aspect_shout_vortex'), color: '#4ade80' });
        }
      }

      // ---------- 第 4 层：掌控与召唤 ----------
      else if (skillId === 'mast_dragon') {
        SFX.playSkill('dragon');
        this.dragon.active = true;
        p.dragonBuffTimer = 7.0;
        this.gainEnergy(sk.energyDelta);
        this.recalcStats(false);
        this.spawnEffect('dragon_roar', p.x, p.y, { radius: 220, color: '#2dd4bf' });
        if (branch === 'B') {
          const heal = Math.round(this.stats.maxHp * 0.25);
          p.hp = Math.min(this.stats.maxHp, p.hp + heal);
          this.spawnFloatText(p.x, p.y - 46, `护主龙魂 +${heal}`, '#4ade80', 14, true);
        }
        if (!map.safe) {
          this.mobs.slice().forEach(m => {
            if (dist(p.x, p.y, m.x, m.y) - m.radius <= 220) {
              if (branch === 'A') this.applyShock(m, 5.0);
              this.dealDamageToMob(m, sk.mult * skillBoost * (1 + this.stats.dragonPct), 1.0, 1.0);
            }
          });
        }
      } else if (skillId === 'mast_field') {
        SFX.playSkill('halfmoon');
        this.gainEnergy(sk.energyDelta);
        const radius = sk.range * (branch === 'A' ? 1.3 : 1.0);
        this.groundZones.push({
          kind: 'field',
          x: p.x, y: p.y, radius,
          timer: 6.0, tick: 0,
          mult: sk.mult * skillBoost,
          branch,
          followPlayer: this.getAspectVal('aspect_field_follow') > 0,
          color: '#c084fc',
        });
        this.spawnFloatText(p.x, p.y - 48, '✦ 万刃剑阵展开!', '#c084fc', 15, true);
      }

      // ---------- 第 5 层：终极技 ----------
      else if (skillId === 'ult_kaitian') {
        this.fireKaitianBeam(angle, sk.mult * skillBoost, '开天斩', true, branch);
      } else if (skillId === 'ult_overdrive') {
        SFX.playSkill('kaitian');
        p.energy = 100;
        p.overdriveTimer = 8.0;
        p.overdriveTick = 0;
        p.unstoppableTimer = Math.max(p.unstoppableTimer, 4.0);
        this.recalcStats(false);
        this.spawnEffect('level_up', p.x, p.y, { radius: 220, color: '#fbbf24' });
        this.screenShake = Math.max(this.screenShake, 10);
        this.spawnFloatText(p.x, p.y - 54, '☀ 苍龙共鸣解放!', '#fbbf24', 18, true);
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= 240) {
            this.dealDamageToMob(m, sk.mult * skillBoost, 1.5, 1.0);
          }
        });
      }

      // ---------- 暗金威能全局机制钩子 ----------
      if (sk.cluster === 'core' && !map.safe) {
        p.coreCastCount++;
        // 1. 双龙交响：释放核心技双龙同步喷射交叉龙息激光！
        const twinVal = this.getAspectVal('aspect_twin_dragon');
        if (twinVal > 0 && target) {
          [this.dragon, this.dragon2].forEach(dr => {
            if (dr && dr.active) {
              this.spawnEffect('dragon_laser', dr.x, dr.y, { tx: target.x, ty: target.y, color: dr === this.dragon2 ? '#fbbf24' : '#5eead4' });
              this.mobs.slice().forEach(m => {
                if (dist(target.x, target.y, m.x, m.y) - m.radius <= 85) {
                  this.dealDamageToMob(m, (twinVal / 100) * (1 + this.stats.dragonPct), 0.5, 0.4, { isProc: true, isDragon: true });
                }
              });
            }
          });
        }
        // 2. 剑风乱舞：向四周射出 6 道穿透星辉飞剑并施加流血！
        const bladeVal = this.getAspectVal('aspect_whirl_blades');
        if (bladeVal > 0) {
          for (let i = 0; i < 6; i++) {
            const a = angle + (Math.PI * 2 * i) / 6;
            this.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(a) * 410, vy: Math.sin(a) * 410, life: 0.65, radius: 18, mult: bladeVal / 100, applyBleed: true, color: '#38bdf8', hitIds: new Set() });
          }
        }
        // 3. 陨星天降：每 3 次核心技召唤赤金陨石轰炸！
        const metVal = this.getAspectVal('aspect_rain_meteor');
        if (metVal > 0 && p.coreCastCount % 3 === 0) {
          const mt = target || this.findNearestMob(p.x, p.y, 350);
          if (mt) {
            this.spawnEffect('meteor_blast', mt.x, mt.y, { radius: 165, color: '#fb923c' });
            this.screenShake = Math.max(this.screenShake, 9);
            this.mobs.slice().forEach(m => {
              if (dist(mt.x, mt.y, m.x, m.y) - m.radius <= 165) {
                m.stunTimer = Math.max(m.stunTimer, m.isBoss ? 0.6 : 1.4);
                this.dealDamageToMob(m, metVal / 100, 1.0, 0.5, { isProc: true });
              }
            });
          }
        }
      }

      // 4. 超频永动：施放终极技时自动聚拢全屏怪物并施加易伤
      if (sk.cluster === 'ultimate' && this.getAspectVal('aspect_overdrive_cd') > 0 && !map.safe) {
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) <= 380) {
            if (!m.isBoss) {
              const a = Math.atan2(p.y - m.y, p.x - m.x);
              m.x = p.x - Math.cos(a) * rand(45, 85);
              m.y = p.y - Math.sin(a) * rand(45, 85);
            }
            this.applyVulnerable(m, 5.0);
          }
        });
      }

      return true;
    }

    fireKaitianBeam(angle, mult, tag, isManual, branch = null) {
      const p = this.player;
      SFX.playSkill('kaitian');
      this.spawnEffect('kaitian_beam', p.x, p.y, { angle, length: 380, width: 96, color: '#fbbf24' });
      this.screenShake = Math.max(this.screenShake, 12);
      if (isManual) this.hitStop = 0.04;

      const cos = Math.cos(angle), sin = Math.sin(angle);
      this.mobs.slice().forEach(m => {
        const dx = m.x - p.x, dy = m.y - p.y;
        const proj = dx * cos + dy * sin;
        const perp = Math.abs(-dx * sin + dy * cos);
        if (proj >= -25 && proj <= 380 + m.radius && perp <= 62 + m.radius) {
          let finalMult = mult;
          if (branch === 'A') {
            if (m.shield > 0 && !m.isBoss) { m.shield = 0; this.spawnFloatText(m.x, m.y - m.radius - 20, '破盾!', '#fbbf24', 14, true); }
            if (m.hp < m.maxHp * 0.40) finalMult *= 2.0;
          }
          this.dealDamageToMob(m, finalMult, 2.0, 1.2, { isProc: !isManual });
        }
      });

      if (branch === 'B') {
        this.pendingAftershocks.push(
          { timer: 0.45, x: p.x, y: p.y, angle, mult: mult * 0.65 },
          { timer: 0.90, x: p.x, y: p.y, angle, mult: mult * 0.65 }
        );
      }
    }

    spawnShadowClone(x, y, facing, mult) {
      this.clones.push({ x, y, facing, timer: 5.0, atkCd: 0.12, mult });
      if (this.clones.length > 3) this.clones.shift();
      this.spawnFloatText(x, y - 48, '✦ 星辉影分身!', '#c084fc', 13, true);
    }

    // 状态施加辅助
    applyBleed(mob, dps, dur) {
      if (!mob || mob.hp <= 0) return;
      mob.bleedTimer = Math.max(mob.bleedTimer || 0, dur);
      mob.bleedDps = Math.max(mob.bleedDps || 0, Math.round(dps));
    }
    applyVulnerable(mob, dur) {
      if (!mob || mob.hp <= 0) return;
      mob.vulnTimer = Math.max(mob.vulnTimer || 0, dur);
    }
    applyShock(mob, dur) {
      if (!mob || mob.hp <= 0) return;
      mob.shockTimer = Math.max(mob.shockTimer || 0, dur);
    }

    // ========================================================
    // 核心伤害计算（含等级差压制 + 易伤 + 感电 + 护盾 + 流血暴击联动）
    // ========================================================
    applyRawTrueDamage(mob, dmg) {
      if (!mob || mob.hp <= 0 || dmg <= 0) return;
      const pen = this.getLevelPenalty(mob.lv);
      const finalDmg = Math.max(1, Math.round(dmg * pen.dmgDealtMult));
      if (mob.shield > 0) {
        const ab = Math.min(mob.shield, finalDmg);
        mob.shield -= ab;
        mob.hp -= (finalDmg - ab);
      } else {
        mob.hp -= finalDmg;
      }
      mob.hitFlash = 0.1;
      if (mob.hp <= 0) this.onMobKilled(mob);
    }

    dealDamageToMob(mob, atkMult, cutMult = 1.0, lifestealMult = 1.0, opts = {}) {
      if (!mob || mob.hp <= 0) return;
      const st = this.stats;
      const isDragon = !!opts.isDragon;
      const isProc = !!opts.isProc;
      const extraCrit = opts.extraCrit || 0;

      const pen = this.getLevelPenalty(mob.lv);
      const isCrit = Math.random() < Math.min(1, st.critRate + extraCrit);
      const vulnMult = mob.vulnTimer > 0 ? (1.30 + st.statusDmg * 0.4) : 1.0;
      const bossMult = (mob.isBoss || mob.isElite) ? (1 + st.bossDmgPct) : 1.0;

      const rawAtk = st.atk * atkMult * bossMult * vulnMult * rand(0.92, 1.08);
      const mitigated = Math.max(rawAtk * 0.16, rawAtk - mob.def * 0.62);
      const physDmg = Math.round(mitigated * (isCrit ? st.critDmg : 1.0));
      const cutDmg = Math.round(st.cutDmg * cutMult * (isDragon ? 0.5 : 1.0));
      const totalDmg = Math.max(1, Math.round((physDmg + cutDmg) * pen.dmgDealtMult));

      if (mob.shield > 0) {
        const ab = Math.min(mob.shield, totalDmg);
        mob.shield -= ab;
        mob.hp -= (totalDmg - ab);
      } else {
        mob.hp -= totalDmg;
      }
      mob.hitFlash = 0.13;

      if (!isDragon && !isProc) SFX.playSlash(isCrit);

      // 飘字（越级压制显示暗灰，易伤/暴击高亮）
      const color = pen.suppressed ? '#94a3b8' : (isDragon ? '#5eead4' : (mob.vulnTimer > 0 ? '#c084fc' : (isCrit ? '#fbbf24' : '#f8fafc')));
      const prefix = pen.suppressed ? '压制 ' : (isCrit ? '暴击 ' : '');
      this.spawnFloatText(mob.x + rand(-16, 16), mob.y - mob.radius - 10, prefix + totalDmg.toLocaleString(), color, isCrit ? 18 : 13, isCrit);

      // 吸血
      const heal = Math.round(totalDmg * st.lifesteal * lifestealMult);
      if (heal > 0 && this.player.hp < st.maxHp) {
        this.player.hp = Math.min(st.maxHp, this.player.hp + heal);
      }

      // 机制联动触发
      if (!isProc && mob.hp > 0) {
        // 感电 + 暴击 -> 苍雷超载关键被动 / 感电爆裂
        if (isCrit && mob.shockTimer > 0) {
          if (this.keystone === 'key_thunder_lord') {
            this.reduceAllCooldowns(0.65);
            this.spawnEffect('sky_thunder', mob.x, mob.y, { radius: 95, color: '#38bdf8' });
            this.mobs.slice().forEach(o => {
              if (dist(mob.x, mob.y, o.x, o.y) - o.radius <= 95) this.dealDamageToMob(o, 1.15, 0.3, 0.3, { isProc: true, isDragon: true });
            });
          }
        }
        // 九霄连锁暗金威能
        const chainVal = this.getAspectVal('aspect_chain_arc');
        if (chainVal > 0 && mob.shockTimer > 0 && Math.random() < 0.45) {
          this.triggerChainLightning(mob, chainVal / 100);
          this.reduceAllCooldowns(0.35);
        }
        // 血爆连锁暗金威能
        const bleedDetVal = this.getAspectVal('aspect_bleed_detonate');
        if (bleedDetVal > 0 && isCrit && mob.bleedTimer > 0 && this.player.bleedDetonateCd <= 0) {
          this.player.bleedDetonateCd = 1.2;
          this.spawnEffect('blood_nova', mob.x, mob.y, { radius: 145, color: '#f43f5e' });
          this.mobs.slice().forEach(o => {
            if (dist(mob.x, mob.y, o.x, o.y) - o.radius <= 145) {
              this.applyBleed(o, mob.bleedDps, 4.0);
              this.dealDamageToMob(o, bleedDetVal / 100, 0.4, 0.4, { isProc: true });
            }
          });
        }
        // 麻痹戒效
        if (this.hasSpecialEffect('paralyze') && Math.random() < 0.12) {
          mob.stunTimer = Math.max(mob.stunTimer, mob.isBoss ? 0.8 : 1.5);
          this.spawnEffect('paralyze_ring', mob.x, mob.y, { radius: mob.radius + 16, color: '#38bdf8' });
        }
      }

      if (mob.hp <= 0) this.onMobKilled(mob);
    }

    reduceAllCooldowns(sec) {
      const cds = this.player.skillCds;
      Object.keys(cds).forEach(k => { if (cds[k] > 0) cds[k] = Math.max(0, cds[k] - sec); });
    }

    triggerChainLightning(firstMob, mult) {
      const hitIds = new Set([firstMob.id]);
      let curr = firstMob;
      const pts = [{ x: curr.x, y: curr.y }];
      this.dealDamageToMob(curr, mult, 0.3, 0.3, { isProc: true, isDragon: true });
      for (let hop = 0; hop < 4; hop++) {
        let nextMob = null, bestD = 220;
        for (const m of this.mobs) {
          if (hitIds.has(m.id) || m.hp <= 0) continue;
          const d = dist(curr.x, curr.y, m.x, m.y);
          if (d < bestD) { bestD = d; nextMob = m; }
        }
        if (!nextMob) break;
        hitIds.add(nextMob.id);
        pts.push({ x: nextMob.x, y: nextMob.y });
        this.applyShock(nextMob, 4.0);
        this.dealDamageToMob(nextMob, mult * 0.82, 0.3, 0.3, { isProc: true, isDragon: true });
        curr = nextMob;
      }
      if (pts.length >= 2) this.spawnEffect('chain_lightning', pts[0].x, pts[0].y, { points: pts, color: '#5eead4' });
    }

    // ========================================================
    // 击杀结算（气氛组连杀爽感 / 词缀精英熔火自爆与紫橙红装 / Boss 唯一稀有暗金！）
    // ========================================================
    onMobKilled(mob) {
      const idx = this.mobs.findIndex(m => m.id === mob.id);
      if (idx !== -1) this.mobs.splice(idx, 1);

      const p = this.player;
      p.kills++;
      if (mob.isElite) p.eliteKills++;
      if (mob.isBoss) p.bossKills++;

      // 割草连杀计数 + 击杀回声痕能量！
      this.comboCount++;
      this.comboTimer = 4.5;
      this.gainEnergy(mob.role === 'fodder' ? 5 : 15);

      if (this.comboCount % 12 === 0) {
        const frenzyVal = this.getAspectVal('aspect_kill_frenzy');
        if (frenzyVal > 0) {
          p.energy = 100;
          this.spawnEffect('dragon_roar', p.x, p.y, { radius: 240, color: '#fde047' });
          this.mobs.slice().forEach(o => {
            if (dist(p.x, p.y, o.x, o.y) - o.radius <= 240) this.dealDamageToMob(o, frenzyVal / 100, 0.5, 0.5, { isProc: true });
          });
          this.spawnFloatText(p.x, p.y - 58, `✦ ${this.comboCount}连杀·星辉爆破!`, '#fde047', 16, true);
        }
      }

      // 终极关键被动【鲜血狂潮】：击杀流血怪引发范围血爆并传染流血！
      if (this.keystone === 'key_bleed_boom' && mob.bleedTimer > 0) {
        this.spawnEffect('blood_nova', mob.x, mob.y, { radius: 145, color: '#f43f5e' });
        this.mobs.slice().forEach(o => {
          if (dist(mob.x, mob.y, o.x, o.y) - o.radius <= 145) {
            this.applyBleed(o, Math.max(mob.bleedDps, this.stats.atk * 0.6), 4.0);
            this.dealDamageToMob(o, 0.85, 0.3, 0.3, { isProc: true });
          }
        });
      }

      // 精英【熔火】词缀：死后 1.55 秒原地点燃高伤熔火自爆！
      if (mob.isElite && mob.affixes && mob.affixes.includes('molten')) {
        this.hazards.push({ kind: 'molten', x: mob.x, y: mob.y, radius: 110, timer: 1.55, duration: 1.55, dmg: mob.atk * 2.1, color: '#fb923c' });
      }

      // 超频永动威能：杀精英缩减终极技冷却
      if (mob.isElite) {
        const ovVal = this.getAspectVal('aspect_overdrive_cd');
        if (ovVal > 0) {
          ['ult_kaitian', 'ult_overdrive'].forEach(u => {
            if (p.skillCds[u] > 0) p.skillCds[u] *= (1 - ovVal / 100);
          });
        }
      }

      this.spawnEffect('mob_death', mob.x, mob.y, { color: mob.color, radius: mob.radius * 1.7 });
      this.gainExp(mob.exp);

      const map = D.MAP_BY_ID[this.currentMapId];

      // 掉落分级（严格区分气氛组 / 词缀精英 / Boss 专属暗金！）
      if (mob.isBoss) {
        this.spawnDrop(mob.x + rand(-20, 20), mob.y + rand(-20, 20), 'gold', { amount: Math.round(mob.gold * rand(0.9, 1.2)) });
        this.spawnDrop(mob.x + rand(-25, 25), mob.y + rand(-25, 25), 'ore', { amount: mob.ore });

        // 暗金装备唯一掉落源：基础 15% + 隐形保底每次 +14%（最多 7 次必出！）
        const uniqueChance = Math.min(1.0, 0.15 + p.bossPity * 0.14);
        const gotUnique = Math.random() < uniqueChance;
        if (gotUnique) p.bossPity = 0;
        else p.bossPity++;

        const dropCount = randInt(4, 5);
        for (let i = 0; i < dropCount; i++) {
          let rar = null;
          if (i === 0 && gotUnique) rar = 6; // 稀有暗金！
          else if (i === 0) rar = Math.random() < 0.35 ? 5 : 4;
          else if (i === 1) rar = Math.random() < 0.50 ? 4 : 3;
          else rar = Math.random() < 0.50 ? 3 : 2;
          const item = this.generateItem(map.tier, rar);
          const ang = (Math.PI * 2 * i) / dropCount + rand(-0.2, 0.2);
          this.spawnDrop(mob.x + Math.cos(ang) * rand(40, 88), mob.y + Math.sin(ang) * rand(40, 88), 'item', { item });
        }

        this.bossTimers[map.id] = map.bossRespawn;
        this.addLog(
          gotUnique
            ? `♛ 奇迹降临！斩杀【${mob.name}】爆出稀有暗金神装！`
            : `★ 成功斩杀红名领主【${mob.name}】！（暗金保底蓄能 ${p.bossPity}/6，下次爆率 ${Math.min(100, Math.round((0.15 + p.bossPity * 0.14) * 100))}%）`,
          gotUnique ? '#e6b35a' : '#fbbf24'
        );

        if (map.index === this.unlockedMapIdx && map.index < D.MAPS.length - 1) {
          this.unlockedMapIdx = map.index + 1;
          const nextMap = D.MAPS[this.unlockedMapIdx];
          this.addLog(`✦ 地图解锁：【${nextMap.name}】(${nextMap.sub}) 已开放！`, '#5eead4');
          this.pushAnnouncement(`新地图解锁 · ${nextMap.name}`, nextMap.sub, '#5eead4');
          this.emit('mapUnlocked', nextMap);
        }
      } else if (mob.isElite) {
        // 词缀精英：必掉黑铁矿 + 金币 + 1~2 件蓝/紫/橙/红高阶装（0% 暗金！）
        this.spawnDrop(mob.x + rand(-18, 18), mob.y + rand(-18, 18), 'gold', { amount: Math.round(mob.gold * rand(0.9, 1.2)) });
        this.spawnDrop(mob.x + rand(-22, 22), mob.y + rand(-22, 22), 'ore', { amount: mob.ore });
        const cnt = Math.random() < 0.45 ? 2 : 1;
        for (let i = 0; i < cnt; i++) {
          const r = Math.random();
          const rar = r < 0.06 ? 5 : (r < 0.24 ? 4 : (r < 0.62 ? 3 : 2));
          const item = this.generateItem(map.tier, rar);
          this.spawnDrop(mob.x + rand(-34, 34), mob.y + rand(-34, 34), 'item', { item });
        }
      } else {
        // 气氛组小怪：少量金币 + 仅 7% 低阶装，绝不掉暗金！
        if (Math.random() < 0.45) this.spawnDrop(mob.x, mob.y, 'gold', { amount: Math.round(mob.gold * rand(0.85, 1.2)) });
        if (Math.random() < 0.07) {
          const rar = Math.random() < 0.2 ? 2 : (Math.random() < 0.55 ? 1 : 0);
          this.spawnDrop(mob.x, mob.y, 'item', { item: this.generateItem(map.tier, rar) });
        }
      }
    }

    spawnDrop(x, y, type, data) {
      const map = D.MAP_BY_ID[this.currentMapId];
      this.drops.push({ id: nextId('drop'), x: clamp(x, 40, map.width - 40), y: clamp(y, 40, map.height - 40), type, data, age: 0, ttl: 95 });
      if (type === 'item') {
        const item = data.item;
        if (item.rarity >= 2) SFX.playLoot(item.rarity);
        if (item.rarity === 6) {
          const aspName = item.aspect && D.ASPECT_MAP[item.aspect.id] ? D.ASPECT_MAP[item.aspect.id].name : '';
          this.pushAnnouncement(`♛ 暗金神装降世 · ${item.name}`, `携带机制威能：${aspName}`, '#e6b35a');
        }
      }
    }

    pickupDrop(drop) {
      const idx = this.drops.findIndex(d => d.id === drop.id);
      if (idx !== -1) this.drops.splice(idx, 1);

      if (drop.type === 'gold') {
        this.player.gold += drop.data.amount;
      } else if (drop.type === 'ore') {
        this.player.ore += drop.data.amount;
        this.spawnFloatText(drop.x, drop.y - 12, `+${drop.data.amount} 黑铁矿`, '#5eead4', 11, false);
        SFX.playPickup();
      } else if (drop.type === 'item') {
        const item = drop.data.item;
        if (item.slot === 'weapon' || item.slot === 'armor' || item.slot === 'helmet') {
          this.unlockAppearance(item.slot, item.visualId || tierToVisual(item.slot, item.tier));
        }
        const cur = this.equipped[item.slot];
        const isUpgrade = (!cur || item.score > cur.score) && item.reqLv <= this.player.lv;

        if (this.auto.enabled && this.auto.autoEquipBetter && isUpgrade) {
          this.equipped[item.slot] = item;
          if (cur) {
            if (cur.rarity <= this.auto.autoSalvageBelow && !cur.locked && cur.rarity < 6) {
              const v = this.salvageValue(cur); this.player.gold += v.gold; this.player.ore += v.ore;
            } else if (this.bag.length < this.bagCap) this.bag.push(cur);
          }
          this.recalcStats(false);
          this.emit('inventoryChanged');
          SFX.playPickup();
          return;
        }

        const shouldAutoSalvage = item.rarity < 6 && (
          (this.auto.autoSalvageBelow >= 0 && item.rarity <= this.auto.autoSalvageBelow && !item.locked && !isUpgrade) ||
          this.bag.length >= this.bagCap
        );

        if (shouldAutoSalvage) {
          const v = this.salvageValue(item);
          this.player.gold += v.gold; this.player.ore += v.ore;
        } else {
          if (this.bag.length >= this.bagCap && item.rarity === 6) {
            const lowIdx = this.bag.findIndex(x => x.rarity < 6 && !x.locked);
            if (lowIdx !== -1) {
              const v = this.salvageValue(this.bag[lowIdx]);
              this.player.gold += v.gold; this.player.ore += v.ore;
              this.bag.splice(lowIdx, 1);
            }
          }
          this.bag.push(item);
          if (item.rarity >= 3) this.spawnFloatText(drop.x, drop.y - 16, `获得 [${item.name}]`, D.RARITIES[item.rarity].color, item.rarity === 6 ? 15 : 12, item.rarity >= 4);
          SFX.playPickup();
          this.emit('inventoryChanged');
        }
      }
    }

    gainExp(amount) {
      const p = this.player;
      p.exp += amount;
      let leveled = false;
      while (p.exp >= D.expForLevel(p.lv) && p.lv < 120) {
        p.exp -= D.expForLevel(p.lv);
        p.lv += 1;
        leveled = true;
      }
      if (leveled) {
        this.recalcStats(true);
        SFX.playLevelUp();
        this.spawnEffect('level_up', p.x, p.y, { color: '#fbbf24', radius: 110 });
        this.spawnFloatText(p.x, p.y - 54, `LEVEL UP! Lv.${p.lv} (+1技能点)`, '#fbbf24', 19, true);
        this.addLog(`✦ 升级 Lv.${p.lv}！获得 1 点技能点（可用 ${this.getAvailableSkillPoints()} 点，按 K 解锁新技能）！`, '#fbbf24');
        this.emit('skillTreeChanged');
      }
    }

    usePotion(manual = false) {
      const p = this.player;
      if (p.potionCd > 0 || p.hp >= this.stats.maxHp) return false;
      p.potionCd = 2.2;
      const heal = Math.round(this.stats.maxHp * 0.40);
      p.hp = Math.min(this.stats.maxHp, p.hp + heal);
      this.spawnEffect('heal_ring', p.x, p.y, { color: '#4ade80', radius: 46 });
      this.spawnFloatText(p.x, p.y - 42, `+${heal} HP`, '#4ade80', 13, false);
      if (manual) SFX.playPickup();
      return true;
    }

    dash(angle = null) {
      const p = this.player;
      if (p.dashCd > 0 || p.freezeTimer > 0) return false;
      const map = D.MAP_BY_ID[this.currentMapId];
      const dir = angle !== null ? angle : p.facing;
      const startX = p.x, startY = p.y;
      const destX = clamp(p.x + Math.cos(dir) * 165, 36, map.width - 36);
      const destY = clamp(p.y + Math.sin(dir) * 165, 36, map.height - 36);
      for (let i = 0; i < 4; i++) {
        const t = i / 4;
        this.afterimages.push({ x: startX + (destX - startX) * t, y: startY + (destY - startY) * t, facing: dir, alpha: 0.55 - i * 0.1, color: '#5eead4' });
      }
      const cloneVal = this.getAspectVal('aspect_blink_echo');
      if (cloneVal > 0) this.spawnShadowClone(startX, startY, dir, cloneVal / 100);
      p.x = destX; p.y = destY; p.dashCd = 2.0; p.invulnTimer = 0.35; p.rootTimer = 0;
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
      return w && w.rarity >= 4 ? D.RARITIES[w.rarity].color : '#d9b872';
    }

    // ========================================================
    // 主帧更新循环
    // ========================================================
    update(dt, input) {
      dt = Math.min(dt, 0.05);
      this.time += dt;
      if (this.hitStop > 0) { this.hitStop -= dt; return; }
      if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 28);

      const p = this.player;
      const map = D.MAP_BY_ID[this.currentMapId];

      // 冷却与状态计时
      if (p.atkCd > 0) p.atkCd = Math.max(0, p.atkCd - dt);
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.potionCd > 0) p.potionCd = Math.max(0, p.potionCd - dt);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.reviveCd > 0) p.reviveCd = Math.max(0, p.reviveCd - dt);
      if (p.freezeTimer > 0) p.freezeTimer = Math.max(0, p.freezeTimer - dt);
      if (p.rootTimer > 0) p.rootTimer = Math.max(0, p.rootTimer - dt);
      if (p.unstoppableTimer > 0) p.unstoppableTimer = Math.max(0, p.unstoppableTimer - dt);
      if (p.siphonBuffTimer > 0) p.siphonBuffTimer = Math.max(0, p.siphonBuffTimer - dt);
      if (p.bleedDetonateCd > 0) p.bleedDetonateCd = Math.max(0, p.bleedDetonateCd - dt);
      if (p.swingAnim > 0) p.swingAnim = Math.max(0, p.swingAnim - dt * 4.2);

      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - dt);
        if (this.comboTimer === 0) this.comboCount = 0;
      }

      if (p.sparkTimer > 0) {
        p.sparkTimer = Math.max(0, p.sparkTimer - dt);
        if (p.sparkTimer === 0 && p.sparkStacks > 0) { p.sparkStacks = 0; this.recalcStats(false); }
      }
      if (p.shoutBuffTimer > 0) {
        p.shoutBuffTimer = Math.max(0, p.shoutBuffTimer - dt);
        if (p.shoutBuffTimer === 0) this.recalcStats(false);
      }
      if (p.dragonBuffTimer > 0) {
        p.dragonBuffTimer = Math.max(0, p.dragonBuffTimer - dt);
        if (p.dragonBuffTimer === 0) this.recalcStats(false);
      }
      if (p.overdriveTimer > 0) {
        p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
        if (this.getSkillBranch('ult_overdrive') === 'A') p.energy = 100;
        if (this.getSkillBranch('ult_overdrive') === 'B' && !map.safe) {
          p.overdriveTick -= dt;
          if (p.overdriveTick <= 0) {
            p.overdriveTick = 0.55;
            for (let i = 0; i < 3; i++) {
              const cand = this.mobs.filter(m => dist(p.x, p.y, m.x, m.y) <= 340);
              if (cand.length > 0) {
                const m = cand[randInt(0, cand.length - 1)];
                this.spawnEffect('sky_thunder', m.x, m.y, { radius: 85, color: '#fbbf24' });
                this.dealDamageToMob(m, 1.35, 0.5, 0.4, { isProc: true });
              }
            }
          }
        }
        if (p.overdriveTimer === 0) this.recalcStats(false);
      }

      // 圣盾反震暗金威能
      const shVal = this.getAspectVal('aspect_shield_nova');
      if (shVal > 0) {
        p.shieldCd = Math.max(0, (p.shieldCd || 0) - dt);
        if (p.shieldCd <= 0) {
          p.shieldCd = 8.0;
          p.shield = Math.round(this.stats.maxHp * (shVal / 100));
          p.freezeTimer = 0; p.rootTimer = 0;
          this.triggerShieldNova();
        }
      }

      Object.keys(p.skillCds).forEach(k => { if (p.skillCds[k] > 0) p.skillCds[k] = Math.max(0, p.skillCds[k] - dt); });

      // 能量缓慢自然维持在 20（逼出真正的基础技产怒 → 核心技泄怒循环！）
      if (p.energy < 20) p.energy = Math.min(20, p.energy + 4 * dt);
      if (map.safe) p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.maxHp * 0.35 * dt);
      else p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.maxHp * 0.006 * dt);

      // Boss 后台刷新计时
      D.MAPS.forEach(m => {
        if (!m.safe && m.index <= this.unlockedMapIdx && this.bossTimers[m.id] > 0) {
          this.bossTimers[m.id] = Math.max(0, this.bossTimers[m.id] - dt);
          if (this.bossTimers[m.id] === 0) {
            if (m.id === this.currentMapId) this.spawnBoss(m);
            else this.addLog(`⚠ 【${m.name}】红名领主【${m.boss.name}】已刷新！`, '#f43f5e');
          }
        }
      });

      if (this.auto.enabled && !map.safe && p.hp / this.stats.maxHp <= this.auto.autoPotionHp) this.usePotion(false);

      // 移动与受控判断（冰冻禁止操作；禁锢仅定身但允许照常普攻与放技能/解控！）
      const canMove = p.freezeTimer <= 0 && p.rootTimer <= 0;
      let moveX = input ? input.moveX : 0, moveY = input ? input.moveY : 0;
      const manualMoving = Math.abs(moveX) > 0.01 || Math.abs(moveY) > 0.01;

      if (p.freezeTimer > 0) {
        p.vx = 0; p.vy = 0;
        // 即使被冰冻，若装备了【霸王聚怪吼·铁壁圣盾】自动解控！
        if (this.auto.enabled && !map.safe && this.hotbar.includes('def_shout') && this.getSkillBranch('def_shout') === 'B' && (p.skillCds.def_shout || 0) <= 0) {
          this.castSkill('def_shout');
        }
      } else if (manualMoving && canMove) {
        p.moveTarget = null;
        const len = Math.hypot(moveX, moveY);
        p.vx = (moveX / len) * this.stats.moveSpeed;
        p.vy = (moveY / len) * this.stats.moveSpeed;
        p.facing = Math.atan2(moveY, moveX);
        p.walkPhase += dt * 11;
      } else if (p.moveTarget && canMove) {
        const tx = clamp(p.moveTarget.x, 44, map.width - 44);
        const ty = clamp(p.moveTarget.y, 44, map.height - 44);
        p.moveTarget.timer = (p.moveTarget.timer || 0) + dt;
        const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
        if (d < 14 || p.moveTarget.timer > 3.2) { p.moveTarget = null; p.vx = 0; p.vy = 0; }
        else { p.vx = (dx / d) * this.stats.moveSpeed; p.vy = (dy / d) * this.stats.moveSpeed; p.facing = Math.atan2(dy, dx); p.walkPhase += dt * 11; }
      } else if (this.auto.enabled && !map.safe) {
        this.updateAutoAI(dt, map, canMove);
      } else {
        p.vx = 0; p.vy = 0;
      }

      if (!canMove) { p.vx = 0; p.vy = 0; }
      if (Number.isFinite(p.vx) && Number.isFinite(p.vy)) {
        p.x = clamp(p.x + p.vx * dt, 36, map.width - 36);
        p.y = clamp(p.y + p.vy * dt, 36, map.height - 36);
      }

      // 手动模式下近身自动用已装配的基础技挥砍
      if (!this.auto.enabled && !map.safe && p.atkCd <= 0 && p.freezeTimer <= 0) {
        const basicId = this.hotbar.find(id => id && D.ACTIVE_SKILL_MAP[id] && D.ACTIVE_SKILL_MAP[id].cluster === 'basic') || 'basic_slash';
        const sk = D.ACTIVE_SKILL_MAP[basicId];
        const tgt = this.getMobById(p.targetId) || this.findNearestMob(p.x, p.y, sk.range + 20);
        if (tgt && dist(p.x, p.y, tgt.x, tgt.y) <= sk.range + tgt.radius) this.castSkill(basicId);
      }

      // 更新主副青龙、影分身、飞行剑刃、地面领域、精英词缀预警、延迟余震
      this.updateDragonEntity(this.dragon, dt, map, 0);
      if (this.dragon2.active) this.updateDragonEntity(this.dragon2, dt, map, Math.PI);
      this.updateClones(dt, map);
      this.updateProjectiles(dt, map);
      this.updateGroundZones(dt, map);
      this.updateHazards(dt, map);
      this.updatePendingAftershocks(dt);

      // 怪物补刷（气氛组怪群 + 词缀精英）
      if (!map.safe) {
        const fodderCnt = this.mobs.filter(m => m.role === 'fodder').length;
        const eliteCnt = this.mobs.filter(m => m.role === 'elite').length;
        if (fodderCnt < map.fodderTarget - 6 && Math.random() < dt * 1.6) {
          this.spawnFodderPack(map, randInt(6, 8));
        }
        if (eliteCnt < map.eliteTarget && Math.random() < dt * 0.35) {
          this.spawnElitePack(map);
        }
        this.updateMobs(dt, map);
      }

      // 掉落拾取
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const dr = this.drops[i];
        dr.age += dt;
        if (dr.age >= dr.ttl) { this.drops.splice(i, 1); continue; }
        const d = dist(p.x, p.y, dr.x, dr.y);
        if (d < (this.auto.autoPickup ? 125 : 54)) {
          if (d < 30) this.pickupDrop(dr);
          else { const ang = Math.atan2(p.y - dr.y, p.x - dr.x); dr.x += Math.cos(ang) * 380 * dt; dr.y += Math.sin(ang) * 380 * dt; }
        }
      }

      for (let i = this.effects.length - 1; i >= 0; i--) { this.effects[i].age += dt; if (this.effects[i].age >= this.effects[i].duration) this.effects.splice(i, 1); }
      for (let i = this.afterimages.length - 1; i >= 0; i--) { this.afterimages[i].alpha -= dt * 2.2; if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1); }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) { const ft = this.floatTexts[i]; ft.age += dt; ft.y -= ft.vy * dt; if (ft.age >= ft.duration) this.floatTexts.splice(i, 1); }
      for (let i = this.announcements.length - 1; i >= 0; i--) { this.announcements[i].age += dt; if (this.announcements[i].age >= 3.8) this.announcements.splice(i, 1); }
      this.ambientParticles.forEach(pt => {
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.y < 0) { pt.y = map.height; pt.x = rand(0, map.width); }
        if (pt.x < 0) pt.x = map.width; if (pt.x > map.width) pt.x = 0;
      });
    }

    // 智能暗黑4内挂 AI（修复防卡死、防贴墙、防低级自杀冲高级Boss、定身仍可反击）
    updateAutoAI(dt, map, canMove = true) {
      const p = this.player;

      // 1. 优先躲避 Boss 红圈与精英熔火/冰冻/雷暴危险预警圈（贴墙时自动向地图中心绕行）
      if (canMove && this.auto.dodgeBossSkill) {
        let danger = null;
        const castingBoss = this.mobs.find(m => m.isBoss && m.casting);
        if (castingBoss && dist(p.x, p.y, castingBoss.casting.x, castingBoss.casting.y) < castingBoss.casting.radius + 18) {
          danger = castingBoss.casting;
        }
        if (!danger) {
          for (const h of this.hazards) {
            if (dist(p.x, p.y, h.x, h.y) < h.radius + 16) { danger = h; break; }
          }
        }
        if (danger) {
          let away = Math.atan2(p.y - danger.y, p.x - danger.x);
          const nearWall = p.x < 90 || p.x > map.width - 90 || p.y < 90 || p.y > map.height - 90;
          if (nearWall) away = Math.atan2(map.height * 0.5 - p.y, map.width * 0.5 - p.x);
          if (p.dashCd <= 0 && danger.timer < 0.55) { this.dash(away); return; }
          p.vx = Math.cos(away) * this.stats.moveSpeed;
          p.vy = Math.sin(away) * this.stats.moveSpeed;
          p.facing = away;
          p.walkPhase += dt * 11;
          return;
        }
      }

      // 2. 捡高阶掉落光柱
      if (canMove && this.auto.autoPickup && this.drops.length > 0) {
        let bestDrop = null, bestScore = Infinity;
        for (const dr of this.drops) {
          if (dr.type !== 'item' && dr.type !== 'ore') continue;
          const d = dist(p.x, p.y, dr.x, dr.y);
          if (!Number.isFinite(d)) continue;
          const pri = dr.type === 'item' && dr.data.item.rarity >= 3 ? 0.25 : 1.0;
          if (d < 340 && d * pri < bestScore) { bestScore = d * pri; bestDrop = dr; }
        }
        if (bestDrop && dist(p.x, p.y, bestDrop.x, bestDrop.y) > 26) {
          const ang = Math.atan2(bestDrop.y - p.y, bestDrop.x - p.x);
          p.vx = Math.cos(ang) * this.stats.moveSpeed; p.vy = Math.sin(ang) * this.stats.moveSpeed;
          p.facing = ang; p.walkPhase += dt * 11; return;
        }
      }

      // 3. 寻敌：优先可安全击杀的同级 Boss（不自动冲向越级压制 Boss 送死） -> 保持贴身敌 -> 最近怪群
      let target = null;
      if (this.auto.autoChaseBoss) {
        const boss = this.mobs.find(m => m.isBoss && Number.isFinite(m.x) && Number.isFinite(m.y));
        if (boss && !this.getLevelPenalty(boss.lv).suppressed) {
          target = boss;
        }
      }
      if (!target) {
        const curTgt = this.getMobById(p.targetId);
        if (curTgt && Number.isFinite(curTgt.x) && Number.isFinite(curTgt.y)) {
          // 如果当前目标不在身边且脚边有更近的怪，优先打脚边怪防被围殴
          const nearMob = this.findNearestMob(p.x, p.y, 140);
          target = (nearMob && dist(p.x, p.y, curTgt.x, curTgt.y) > 190) ? nearMob : curTgt;
        } else {
          target = this.findNearestMob(p.x, p.y, 9999);
        }
      }
      if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) { p.vx = 0; p.vy = 0; return; }
      p.targetId = target.id;

      const d = dist(p.x, p.y, target.x, target.y);
      const ang = Math.atan2(target.y - p.y, target.x - p.x);
      p.facing = ang;

      // 4. 智能遍历玩家装配的 5 格技能栏
      if (this.auto.useSkills && p.freezeTimer <= 0) {
        const equippedSkills = this.hotbar.map(id => id && D.ACTIVE_SKILL_MAP[id]).filter(Boolean);
        for (const sk of equippedSkills) {
          if (sk.cluster === 'basic' || sk.cluster === 'core') continue;
          if ((p.skillCds[sk.id] || 0) > 0) continue;
          if (sk.id === 'def_blink' && canMove && d > 130 && d <= sk.range + 40) { this.castSkill(sk.id, ang); return; }
          if (sk.id !== 'def_blink' && d <= sk.range + target.radius + 30) { this.castSkill(sk.id, ang); }
        }
        for (const sk of equippedSkills) {
          if (sk.cluster !== 'core') continue;
          if ((p.skillCds[sk.id] || 0) > 0) continue;
          const need = this.isPlayerInFieldBuff() ? Math.round(-sk.energyDelta * 0.6) : -sk.energyDelta;
          const free = p.overdriveTimer > 0 && this.getSkillBranch('ult_overdrive') === 'A';
          if ((free || p.energy >= need) && d <= sk.range + target.radius) {
            p.vx = 0; p.vy = 0;
            this.castSkill(sk.id, ang);
            return;
          }
        }
      }

      // 5. 移动逼近并用已解锁的基础技产能量（兜底查找任意已解锁基础技）
      let basicSk = this.hotbar.map(id => id && D.ACTIVE_SKILL_MAP[id]).find(s => s && s.cluster === 'basic' && this.getSkillRank(s.id) > 0);
      if (!basicSk) basicSk = D.ACTIVE_SKILLS.find(s => s.cluster === 'basic' && this.getSkillRank(s.id) > 0) || D.ACTIVE_SKILL_MAP.basic_slash;
      const atkRange = Math.max(58, basicSk.range - 12) + target.radius;

      if (d > atkRange && canMove) {
        p.vx = Math.cos(ang) * this.stats.moveSpeed;
        p.vy = Math.sin(ang) * this.stats.moveSpeed;
        p.walkPhase += dt * 11;
      } else {
        p.vx = 0; p.vy = 0;
        if (d <= atkRange + 28 && p.atkCd <= 0 && p.freezeTimer <= 0) {
          if (this.getSkillRank(basicSk.id) > 0) this.castSkill(basicSk.id, ang);
          else {
            p.atkCd = 0.52;
            this.dealDamageToMob(target, 0.85, 1.0, 1.0);
            this.gainEnergy(14);
          }
        }
      }
    }

    triggerShieldNova() {
      const p = this.player;
      this.spawnEffect('shield_pulse', p.x, p.y, { radius: 135, color: '#e6b35a' });
      this.mobs.slice().forEach(m => {
        if (dist(p.x, p.y, m.x, m.y) - m.radius <= 135) {
          this.applyVulnerable(m, 4.0);
          if (!m.isBoss) {
            const away = Math.atan2(m.y - p.y, m.x - p.x);
            m.x += Math.cos(away) * 55; m.y += Math.sin(away) * 55;
          }
        }
      });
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
          dr.atkCd = 0.90;
          const mult = 0.58 * (1 + this.stats.dragonPct);
          if (this.getSkillBranch('mast_dragon') === 'A') {
            this.applyShock(target, 5.0);
            this.triggerChainLightning(target, mult * 0.78);
          } else {
            this.spawnEffect('dragon_lightning', dr.x, dr.y, { tx: target.x, ty: target.y, color: phaseOffset ? '#fbbf24' : '#5eead4' });
            this.dealDamageToMob(target, mult, 0.5, 0.4, { isDragon: true });
          }
        }
      } else {
        const orbit = this.time * 1.5 + phaseOffset;
        goalX = p.x + Math.cos(orbit) * 68;
        goalY = p.y + Math.sin(orbit) * 46 - 16;
      }
      const dx = goalX - dr.x, dy = goalY - dr.y, d = Math.hypot(dx, dy);
      if (d > 4) { const spd = Math.min(350, 145 + d * 2.2); dr.x += (dx / d) * spd * dt; dr.y += (dy / d) * spd * dt; dr.angle = Math.atan2(dy, dx); }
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
            if (d > 48 + tgt.radius) { c.x += Math.cos(c.facing) * 240 * dt; c.y += Math.sin(c.facing) * 240 * dt; }
            else if (c.atkCd <= 0) {
              c.atkCd = 0.55;
              this.spawnEffect('slash_arc', c.x, c.y, { angle: c.facing, radius: 66, color: '#c084fc' });
              this.dealDamageToMob(tgt, c.mult, 0.5, 0.3, { isProc: true });
            }
          }
        }
      }
    }

    updateProjectiles(dt, map) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.life -= dt;
        pr.x += pr.vx * dt; pr.y += pr.vy * dt;
        if (pr.life <= 0 || pr.x < 0 || pr.x > map.width || pr.y < 0 || pr.y > map.height) {
          this.projectiles.splice(i, 1); continue;
        }
        this.mobs.slice().forEach(m => {
          if (!pr.hitIds.has(m.id) && dist(pr.x, pr.y, m.x, m.y) <= pr.radius + m.radius) {
            pr.hitIds.add(m.id);
            if (pr.applyBleed) this.applyBleed(m, this.stats.atk * 0.55, 4.0);
            this.dealDamageToMob(m, pr.mult, 0.4, 0.3, { isProc: true });
          }
        });
      }
    }

    updateGroundZones(dt, map) {
      const p = this.player;
      for (let i = this.groundZones.length - 1; i >= 0; i--) {
        const z = this.groundZones[i];
        z.timer -= dt;
        z.tick -= dt;
        if (z.followPlayer) { z.x = p.x; z.y = p.y; }
        if (z.timer <= 0) { this.groundZones.splice(i, 1); continue; }
        if (!map.safe && z.tick <= 0) {
          z.tick = 0.45;
          if (z.kind === 'vortex') {
            let pulled = 0;
            this.mobs.slice().forEach(m => {
              const d = dist(z.x, z.y, m.x, m.y);
              if (!m.isBoss && d <= z.radius && d > 28) {
                const ang = Math.atan2(z.y - m.y, z.x - m.x);
                m.x += Math.cos(ang) * 52; m.y += Math.sin(ang) * 52;
                pulled++;
              }
            });
            if (pulled > 0 && z.energyPerMob) this.gainEnergy(Math.min(25, pulled * z.energyPerMob * 0.4));
          } else {
            this.mobs.slice().forEach(m => {
              if (dist(z.x, z.y, m.x, m.y) - m.radius <= z.radius) {
                if (z.kind === 'field' && z.branch === 'A') this.applyBleed(m, this.stats.atk * 0.5, 4.0);
                this.dealDamageToMob(m, z.mult, 0.3, 0.25, { isProc: true });
              }
            });
          }
        }
      }
    }

    updateHazards(dt, map) {
      const p = this.player;
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        h.timer -= dt;
        if (h.timer <= 0) {
          this.hazards.splice(i, 1);
          this.spawnEffect(h.kind === 'storm' ? 'sky_thunder' : 'boss_aoe', h.x, h.y, { radius: h.radius, color: h.color });
          if (dist(p.x, p.y, h.x, h.y) <= h.radius + 12) {
            this.damagePlayer(h.dmg, h.kind === 'molten' ? '精英·熔火自爆' : (h.kind === 'frozen' ? '精英·冰冻脉冲' : '精英·雷暴风暴'), h.mobLv || this.player.lv);
            if (h.kind === 'frozen' && p.unstoppableTimer <= 0 && !(p.shield > 0 && this.getAspectVal('aspect_shield_nova') > 0)) {
              p.freezeTimer = Math.max(p.freezeTimer, 1.4);
              this.spawnFloatText(p.x, p.y - 48, '❄ 冰冻!', '#38bdf8', 15, true);
            }
          }
        }
      }
    }

    updatePendingAftershocks(dt) {
      for (let i = this.pendingAftershocks.length - 1; i >= 0; i--) {
        const a = this.pendingAftershocks[i];
        a.timer -= dt;
        if (a.timer <= 0) {
          this.pendingAftershocks.splice(i, 1);
          this.fireKaitianBeam(a.angle, a.mult, '开天余震', false);
        }
      }
    }

    updateMobs(dt, map) {
      const p = this.player;
      for (let i = this.mobs.length - 1; i >= 0; i--) {
        const m = this.mobs[i];
        if (!m) continue;
        if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
        if (m.atkCd > 0) m.atkCd -= dt;
        if (m.vulnTimer > 0) m.vulnTimer = Math.max(0, m.vulnTimer - dt);
        if (m.shockTimer > 0) m.shockTimer = Math.max(0, m.shockTimer - dt);

        // 流血持续掉血（每秒结算，鲜血狂潮可暴击！）
        if (m.bleedTimer > 0) {
          m.bleedTimer = Math.max(0, m.bleedTimer - dt);
          m._bleedTick = (m._bleedTick || 0) + dt;
          if (m._bleedTick >= 0.5) {
            m._bleedTick = 0;
            const canCrit = this.keystone === 'key_bleed_boom' && Math.random() < this.stats.critRate;
            const bDmg = Math.round(m.bleedDps * 0.5 * (1 + this.stats.statusDmg) * (canCrit ? this.stats.critDmg : 1));
            this.applyRawTrueDamage(m, bDmg);
            if (m.hp <= 0) continue;
          }
        }

        if (m.freezeTimer > 0) { m.freezeTimer = Math.max(0, m.freezeTimer - dt); continue; }
        if (m.stunTimer > 0) { m.stunTimer = Math.max(0, m.stunTimer - dt); continue; }

        if (m.isBoss && m.casting) {
          m.casting.timer -= dt;
          if (m.casting.timer <= 0) {
            const c = m.casting; m.casting = null;
            this.spawnEffect('boss_aoe', c.x, c.y, { radius: c.radius, color: m.color });
            this.screenShake = Math.max(this.screenShake, 9);
            if (dist(p.x, p.y, c.x, c.y) <= c.radius + 14) this.damagePlayer(m.atk * m.skillCfg.mult, m.name + '·' + c.name, m.lv);
          }
          continue;
        }

        const d = dist(m.x, m.y, p.x, p.y);
        const aggroRange = m.isBoss ? 520 : (m.isElite ? 360 : 250);

        if (d < aggroRange) {
          // 暗黑4 词缀精英技能释放！
          if (m.isElite && m.affixes) {
            m.affixCd -= dt;
            if (m.affixCd <= 0) {
              m.affixCd = rand(5.2, 6.8);
              const af = m.affixes[randInt(0, m.affixes.length - 1)];
              if (af === 'frozen') {
                this.hazards.push({ kind: 'frozen', x: p.x + rand(-24, 24), y: p.y + rand(-24, 24), radius: 88, timer: 1.35, duration: 1.35, dmg: m.atk * 1.1, mobLv: m.lv, color: '#38bdf8' });
              } else if (af === 'storm') {
                this.hazards.push({ kind: 'storm', x: p.x, y: p.y, radius: 75, timer: 1.05, duration: 1.05, dmg: m.atk * 1.25, mobLv: m.lv, color: '#a855f7' });
              } else if (af === 'shielded') {
                m.shield = m.maxShield || Math.round(m.maxHp * 0.32);
                this.spawnEffect('shield_pulse', m.x, m.y, { radius: m.radius + 18, color: '#5eead4' });
              } else if (af === 'jailer' && d < 280) {
                if (p.unstoppableTimer <= 0 && !(p.shield > 0 && this.getAspectVal('aspect_shield_nova') > 0)) {
                  p.rootTimer = Math.max(p.rootTimer, 1.4);
                  this.spawnEffect('paralyze_ring', p.x, p.y, { radius: 42, color: '#c084fc' });
                  this.spawnFloatText(p.x, p.y - 48, '⛓ 精英禁锢!', '#c084fc', 14, true);
                }
              }
            }
          }

          // Boss 技能蓄力
          if (m.isBoss && m.skillCfg) {
            m.skillCd -= dt;
            if (m.skillCd <= 0 && d <= m.skillCfg.radius + 90) {
              m.skillCd = m.skillCfg.cd;
              m.casting = { x: p.x, y: p.y, radius: m.skillCfg.radius, timer: 1.25, duration: 1.25, name: m.skillCfg.name };
              this.spawnFloatText(m.x, m.y - m.radius - 20, `【${m.skillCfg.name}】蓄力!`, '#f43f5e', 14, true);
              continue;
            }
          }

          const stopDist = m.radius + 24;
          if (d > stopDist) {
            const ang = Math.atan2(p.y - m.y, p.x - m.x);
            m.x = clamp(m.x + Math.cos(ang) * m.speed * dt, 40, map.width - 40);
            m.y = clamp(m.y + Math.sin(ang) * m.speed * dt, 40, map.height - 40);
          } else if (m.atkCd <= 0) {
            m.atkCd = m.isBoss ? 1.15 : (m.isElite ? 1.25 : 1.55);
            this.damagePlayer(m.atk, m.name, m.lv);
            if (m.isElite && m.affixes && m.affixes.includes('vampiric')) {
              m.hp = Math.min(m.maxHp, m.hp + Math.round(m.maxHp * 0.05));
            }
          }
        } else {
          if (!Number.isFinite(m.wanderAngle)) m.wanderAngle = rand(0, 6.28);
          m.wanderTimer = (m.wanderTimer || 2) - dt;
          if (m.wanderTimer <= 0) { m.wanderTimer = rand(1.5, 4.0); m.wanderAngle = rand(0, 6.28); }
          m.x = clamp(m.x + Math.cos(m.wanderAngle) * m.speed * 0.22 * dt, 50, map.width - 50);
          m.y = clamp(m.y + Math.sin(m.wanderAngle) * m.speed * 0.22 * dt, 50, map.height - 50);
        }
      }
    }

    damagePlayer(rawAtk, sourceName, mobLv = 1) {
      const p = this.player;
      if (p.invulnTimer > 0) { this.spawnFloatText(p.x, p.y - 40, '闪避!', '#5eead4', 13, false); return; }

      const pen = this.getLevelPenalty(mobLv);
      let dmg = Math.max(1, Math.round((rawAtk * rand(0.9, 1.1) - this.stats.def * 0.62) * pen.dmgTakenMult));

      // 各种减伤机制
      if (p.siphonBuffTimer > 0) dmg = Math.round(dmg * 0.80);
      if (this.dragon.active && this.getSkillBranch('mast_dragon') === 'B') dmg = Math.round(dmg * 0.72);
      const fieldFollowVal = this.getAspectVal('aspect_field_follow');
      if (fieldFollowVal > 0 && this.groundZones.some(z => z.kind === 'field' && z.followPlayer)) {
        dmg = Math.round(dmg * (1 - fieldFollowVal / 100));
      }
      if (this.hasSpecialEffect('protect') && p.energy >= 8) {
        dmg = Math.round(dmg * 0.72);
        p.energy = Math.max(0, p.energy - 8);
        this.spawnEffect('shield_pulse', p.x, p.y, { radius: 36, color: '#5eead4' });
      }

      if (p.shield > 0) {
        const ab = Math.min(p.shield, dmg);
        p.shield -= ab; dmg -= ab;
        if (p.shield === 0 && this.getAspectVal('aspect_shield_nova') > 0) this.triggerShieldNova();
        if (dmg <= 0) { this.spawnFloatText(p.x, p.y - 36, `盾挡 ${ab}`, '#e6b35a', 12, false); return; }
      }

      p.hp -= dmg;
      this.spawnFloatText(p.x + rand(-14, 14), p.y - 34, `-${dmg}`, '#f87171', 14, false);

      if (p.hp <= 0) {
        if (this.hasSpecialEffect('revive') && p.reviveCd <= 0) {
          p.hp = this.stats.maxHp; p.reviveCd = 50; p.invulnTimer = 2.0;
          this.spawnEffect('level_up', p.x, p.y, { color: '#fbbf24', radius: 160 });
          this.spawnFloatText(p.x, p.y - 54, '✦ 复活戒效 · 浴火重生!', '#fbbf24', 18, true);
          return;
        }
        p.hp = this.stats.maxHp; p.freezeTimer = 0; p.rootTimer = 0;
        this.addLog(`你在与【${sourceName}】激战中力竭，已安全回比奇城复活（不掉装）！`, '#f87171');
        this.pushAnnouncement('安全复活', '升级、点技能树或强化装备后再挑战高阶地图！', '#d9b872');
        this.enterMap('biqi_city', true);
      }
    }

    // ========================================================
    // 工具与特效
    // ========================================================
    getMobById(id) { return id ? (this.mobs.find(m => m.id === id) || null) : null; }
    findNearestMob(x, y, maxDist) {
      let best = null, bestD = maxDist;
      for (const m of this.mobs) { const d = dist(x, y, m.x, m.y); if (d < bestD) { bestD = d; best = m; } }
      return best;
    }

    spawnEffect(type, x, y, opts = {}) {
      const durations = {
        slash_arc: 0.20, halfmoon: 0.32, cyclone_360: 0.42, fire_slash: 0.40, meteor_blast: 0.50,
        blink_nova: 0.40, kaitian_beam: 0.56, dragon_roar: 0.62, dragon_lightning: 0.22,
        dragon_laser: 0.34, chain_lightning: 0.30, sky_thunder: 0.38, blood_nova: 0.42,
        paralyze_ring: 0.35, shield_pulse: 0.36, boss_aoe: 0.46, mob_death: 0.34,
        heal_ring: 0.45, level_up: 0.85, enhance_burst: 0.65,
      };
      this.effects.push({ type, x, y, age: 0, duration: opts.duration || durations[type] || 0.35, ...opts });
    }

    spawnFloatText(x, y, text, color, size = 14, bold = false) {
      if (this.floatTexts.length > 65) this.floatTexts.shift();
      this.floatTexts.push({ x, y, text, color, size, bold, vy: bold ? 52 : 36, age: 0, duration: bold ? 1.0 : 0.78 });
    }

    addLog(msg, color = '#cbd5e1') {
      const d = new Date();
      const ts = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
      this.logs.unshift({ ts, msg, color });
      if (this.logs.length > 60) this.logs.pop();
      this.emit('logAdded');
    }

    pushAnnouncement(title, sub, color = '#d9b872') {
      this.announcements.push({ title, sub, color, age: 0 });
    }

    // ========================================================
    // 存档、v3 旧存档检测与二选一迁移
    // ========================================================
    exportSaveData() {
      return {
        version: 3,
        savedAt: Date.now(),
        player: {
          name: this.player.name, lv: this.player.lv, exp: this.player.exp,
          gold: this.player.gold, ore: this.player.ore,
          kills: this.player.kills, eliteKills: this.player.eliteKills,
          bossKills: this.player.bossKills, bossPity: this.player.bossPity,
        },
        equipped: this.equipped,
        slotEnhance: this.slotEnhance,
        bag: this.bag,
        skillRanks: this.skillRanks,
        skillBranches: this.skillBranches,
        keystone: this.keystone,
        hotbar: this.hotbar,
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
        if (!silent) this.addLog('存档已安全保存！', '#5eead4');
        return true;
      } catch (e) { return false; }
    }

    peekSavedData() {
      try {
        const str = localStorage.getItem(SAVE_KEY);
        return str ? JSON.parse(str) : null;
      } catch (e) { return null; }
    }

    startFreshV3FromLegacy() {
      try {
        const old = localStorage.getItem(SAVE_KEY);
        if (old) localStorage.setItem(BACKUP_KEY, old);
      } catch (e) {}
      this.resetState();
      this.saveGame(true);
      this.addLog('✦ 已开启全新 v3.0 暗黑赛季档（旧版存档已备份在浏览器中）！', '#5eead4');
    }

    migrateLegacySave(data) {
      if (!data || !data.player) return false;
      try { localStorage.setItem(BACKUP_KEY, JSON.stringify(data)); } catch (e) {}

      this.resetState();
      this.player.name = data.player.name || '漂泊战神';
      this.player.lv = clamp(data.player.lv || 1, 1, 120);
      this.player.exp = data.player.exp || 0;
      this.player.gold = data.player.gold || 500;
      this.player.ore = data.player.ore || 20;
      this.player.kills = data.player.kills || 0;
      this.player.bossKills = data.player.bossKills || 0;

      // 保留部位强化等级、已解锁外观，重算旧装备以适配 v3 新平衡与新威能池
      D.SLOTS.forEach(s => {
        if (data.slotEnhance && data.slotEnhance[s.key]) this.slotEnhance[s.key] = data.slotEnhance[s.key];
        const eq = data.equipped && data.equipped[s.key];
        if (eq) {
          if (eq.rarity === 6 && (!eq.aspect || !D.ASPECT_MAP[eq.aspect.id])) {
            const tpl = D.ASPECTS[randInt(0, D.ASPECTS.length - 1)];
            eq.aspect = { id: tpl.id, val: randInt(tpl.min, tpl.max), imprinted: false };
          }
          eq.score = this.calcItemScore(eq);
          this.equipped[s.key] = eq;
        }
      });

      // 旧背包过多旧暗金自动折算为金币与黑铁矿，保留最多 4 件最高阶暗金防爆包
      const oldBag = Array.isArray(data.bag) ? data.bag : [];
      let keptUniques = 0, bonusGold = 0, bonusOre = 0;
      oldBag.sort((a, b) => (b.tier || 1) - (a.tier || 1)).forEach(it => {
        if (it.rarity === 6) {
          if (keptUniques < 4) {
            keptUniques++;
            if (!it.aspect || !D.ASPECT_MAP[it.aspect.id]) {
              const tpl = D.ASPECTS[randInt(0, D.ASPECTS.length - 1)];
              it.aspect = { id: tpl.id, val: randInt(tpl.min, tpl.max), imprinted: false };
            }
            it.score = this.calcItemScore(it);
            this.bag.push(it);
          } else {
            const v = this.salvageValue(it);
            bonusGold += v.gold; bonusOre += v.ore;
          }
        } else if (this.bag.length < this.bagCap) {
          it.score = this.calcItemScore(it);
          this.bag.push(it);
        }
      });
      this.player.gold += bonusGold;
      this.player.ore += bonusOre;

      this.unlockedMapIdx = clamp(data.unlockedMapIdx || 1, 1, D.MAPS.length - 1);
      this.recalcStats(true);
      this.enterMap('biqi_wild', true);
      this.saveGame(true);
      this.addLog(`✦ 旧档已迁移至 v3.0！技能点已重置（可用 ${this.getAvailableSkillPoints()} 点），多余旧暗金已折算 +${bonusGold.toLocaleString()} 金币。`, '#5eead4');
      this.emit('inventoryChanged');
      this.emit('skillTreeChanged');
      return true;
    }

    loadGame(rawData = null) {
      try {
        const data = rawData || this.peekSavedData();
        if (!data || !data.player) return null;
        if (!rawData && (data.version || 1) < 3) {
          return { needsMigration: true, legacyData: data };
        }
        if (rawData && (data.version || 1) < 3) {
          this.migrateLegacySave(data);
          return { loaded: true, offlineReport: null };
        }

        Object.assign(this.player, data.player);
        this.equipped = {};
        this.slotEnhance = {};
        D.SLOTS.forEach(s => {
          this.equipped[s.key] = (data.equipped && data.equipped[s.key]) || null;
          this.slotEnhance[s.key] = (data.slotEnhance && data.slotEnhance[s.key]) || { lv: 0, blessing: 0 };
        });
        this.bag = Array.isArray(data.bag) ? data.bag : [];
        this.skillRanks = {};
        this.skillBranches = {};
        D.ACTIVE_SKILLS.forEach(s => {
          this.skillRanks[s.id] = (data.skillRanks && data.skillRanks[s.id]) || 0;
          this.skillBranches[s.id] = (data.skillBranches && data.skillBranches[s.id]) || null;
        });
        if (this.getSpentSkillPoints() === 0) this.skillRanks.basic_slash = 1;
        this.keystone = (data.keystone && D.KEYSTONE_MAP[data.keystone]) ? data.keystone : null;
        this.hotbar = Array.isArray(data.hotbar) && data.hotbar.length === 5 ? data.hotbar.slice() : ['basic_slash', null, null, null, null];
        this.codex = data.codex && typeof data.codex === 'object' ? Object.assign({}, data.codex) : {};
        this.transmog = Object.assign({ weapon: 'auto', armor: 'auto', helmet: 'auto' }, data.transmog || {});
        this.unlockedAppearances = { weapon: ['iron'], armor: ['novice'], helmet: ['none'] };
        if (data.unlockedAppearances) {
          ['weapon', 'armor', 'helmet'].forEach(cat => {
            if (Array.isArray(data.unlockedAppearances[cat])) data.unlockedAppearances[cat].forEach(id => this.unlockAppearance(cat, id));
          });
        }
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
          if (elapsedSec >= 60) offlineReport = this.applyOfflineProgress(Math.min(elapsedSec, 86400));
        }
        this.emit('inventoryChanged');
        this.emit('skillTreeChanged');
        return { loaded: true, offlineReport };
      } catch (e) { return null; }
    }

    applyOfflineProgress(seconds) {
      const map = D.MAP_BY_ID[this.lastCombatMapId] || D.MAPS[1];
      if (!map || map.safe) return null;
      const pen = this.getLevelPenalty(map.mobLv);
      const effMult = pen.dmgDealtMult;
      const avgMob = map.mobs[1] || map.mobs[0];
      const totalKills = Math.floor((seconds / 60) * 24 * effMult);
      const eliteKills = Math.floor((seconds / 60) * 1.4 * effMult);

      const expGain = Math.round(totalKills * avgMob.exp * 0.65 + eliteKills * map.eliteTpl.exp * 0.75);
      let goldGain = Math.round(totalKills * avgMob.gold * 0.70 + eliteKills * map.eliteTpl.gold * 0.75);
      let oreGain = Math.round(eliteKills * map.eliteTpl.ore * 0.75);

      const oldLv = this.player.lv;
      this.gainExp(expGain);
      this.player.kills += totalKills;
      this.player.eliteKills += eliteKills;

      // 离线只产出精英级紫/橙装，绝不滥发暗金！
      const gearDrops = [];
      const gearCount = clamp(Math.floor(eliteKills / 3), 1, 6);
      let autoSalvagedCount = 0;
      for (let i = 0; i < gearCount; i++) {
        const rar = Math.random() < 0.22 ? 4 : (Math.random() < 0.65 ? 3 : 2);
        const item = this.generateItem(map.tier, rar);
        if (this.bag.length < this.bagCap) { this.bag.push(item); gearDrops.push(item); }
        else { const v = this.salvageValue(item); goldGain += v.gold; oreGain += v.ore; autoSalvagedCount++; }
      }
      this.player.gold += goldGain;
      this.player.ore += oreGain;

      return { seconds, mapName: map.name, totalKills, bossKills: eliteKills, expGain, goldGain, oreGain, lvUp: this.player.lv - oldLv, gearDrops, autoSalvagedCount };
    }
  }

  global.GameEngine = GameEngine;
})(window);
