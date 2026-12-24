// ============================================================
// 鸣潮·传奇：苍雷霸业 v4.0 — 暗黑4 2.0+ 数据驱动核心引擎
// （动态技能标签与转嫁 / 乘区收口+压制+强固 / 幸运一击与ICD护栏 / 平滑护甲曲线 / Boss共振失谐条 / 职业专精双向取舍）
// ============================================================
(function (global) {
  'use strict';

  const D = global.GAME_DATA;
  const SFX = global.SoundEngine;
  const SAVE_KEY = 'ww_mir_legend_save_v1';
  const SLOTS_STORE_KEY = 'ww_mir_legend_slots_v1';
  const BACKUP_KEY = 'ww_mir_legend_save_v4_backup';
  const CURRENT_SAVE_VERSION = 5;
  const MAX_CHAR_SLOTS = 4;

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
      this.activeSlotId = null;
      this.resetState('rover_thunder');
      this.onEvent = null;
    }

    emit(type, payload) {
      if (typeof this.onEvent === 'function') this.onEvent(type, payload);
    }

    getClassConfig(classId = null) {
      const cid = classId || (this.player && this.player.classId) || 'rover_thunder';
      return D.CLASS_MAP[cid] || D.CLASS_MAP.rover_thunder;
    }
    isCarlotta() {
      return !!(this.player && this.player.classId === 'carlotta');
    }
    getClassSkills(classId = null) {
      const cid = classId || (this.player && this.player.classId) || 'rover_thunder';
      return D.ACTIVE_SKILLS.filter(s => (s.classId || 'rover_thunder') === cid);
    }
    getClassKeystones(classId = null) {
      const cid = classId || (this.player && this.player.classId) || 'rover_thunder';
      return D.KEYSTONES.filter(k => (k.classId || 'rover_thunder') === cid);
    }
    getClassAspects(classId = null, mode = 'all') {
      const cid = classId || (this.player && this.player.classId) || 'rover_thunder';
      if (mode === 'class') return D.ASPECTS.filter(a => (a.classId || 'rover_thunder') === cid);
      if (mode === 'universal') return D.ASPECTS.filter(a => a.classId === 'all');
      return D.ASPECTS.filter(a => (a.classId || 'rover_thunder') === cid || a.classId === 'all');
    }
    getMaxCrystals() {
      return this.getSignatureUniqueVal('uniq_silver_cuff') > 0 ? 8 : 6;
    }
    getDefaultBasicSkillId(classId = null) {
      const cls = this.getClassConfig(classId);
      return (cls && cls.defaultSkill) || 'basic_slash';
    }
    getMaxEnergy() {
      return (this.stats && this.stats.maxEnergy) || 100;
    }
    createDefaultSecondaryResources() {
      return {
        crystals: 0,
        substance: 0,
        finaleReady: false,
        gunDanceShots: 0,
        gunDanceMax: 4,
        gunDanceTimer: 0,
        gunDanceShotCd: 0,
        gunDanceEmpowered: false,
        freeDazzleTimer: 0,
        airborneTimer: 0,
        crystalSpentForPrism: 0,
        ballisticCount: 0,
        eleganceStacks: 0,
        eleganceTimer: 0,
        mobilityGraceTimer: 0,
        waltzArtificeCharges: 0,
        deathDanceBuffTimer: 0,
        markedMobId: null,
        markedTimer: 0,
        markedCritCount: 0,
        bulletChainBuffTimer: 0,
        winterDiscountTimer: 0,
        winterWardTimer: 0,
        disobedienceStacks: 0,
        disobedienceTimer: 0,
        expectantStacks: 0,
        accelTimer: 0,
        mightTimer: 0,
        ghostTimer: 0,
        standStillTime: 0,
        innerCalmGrace: 0,
        overlordStacks: 0,
        bloodPlateCd: 5.0,
        glacioMarkTick: 0,
      };
    }

    resetState(classId = 'rover_thunder', customName = null) {
      const cls = D.CLASS_MAP[classId] || D.CLASS_MAP.rover_thunder;
      const defaultSkill = cls.defaultSkill || 'basic_slash';
      this.time = 0;
      this.screenShake = 0;
      this.hitStop = 0;
      this.ultCutin = null;

      this.player = {
        classId: cls.id,
        name: (customName && String(customName).trim()) ? String(customName).trim().slice(0, 12) : cls.name,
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
        energy: 40, // 主资源（漂泊战神=声痕能量 / 珂莱塔=声痕弹药）
        fortify: 0, // D4 强固值 (0~maxHp，>=当前生命激活 15% 独立减伤与压制增益)
        fortifyDecayDelay: 0,
        dragonAegisCd: 0,
        secondaryResources: this.createDefaultSecondaryResources(),
        stance: null,
        icds: {},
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
        bossPity: 0,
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

      // 暗黑4 主动技能树（Lv.1 默认解锁职业基础技并装入 1 号槽位，再额外给 1 点自由技能点）
      this.skillRanks = {};
      this.skillBranches = {};
      D.ACTIVE_SKILLS.forEach(s => {
        this.skillRanks[s.id] = 0;
        this.skillBranches[s.id] = null;
      });
      this.skillRanks[defaultSkill] = 1;
      this.keystone = null;
      this.classSpecs = { 1: null, 2: null, 3: null };

      // 5 格自由组合主动技能栏
      this.hotbar = [defaultSkill, null, null, null, null];

      // 暗金威能法典
      this.codex = {};

      // 外观幻化衣橱（落霞式分层纸娃娃：武器/铠甲/头饰/披风/发色 + 一键隐藏幻化展示原版人物）
      this.transmog = { weapon: 'auto', armor: 'auto', helmet: 'auto', cape: 'auto', hair: 'default', hideTransmog: false };
      this.unlockedAppearances = {
        weapon: D.APPEARANCES.weapon.map(x => x.id),
        armor:  D.APPEARANCES.armor.map(x => x.id),
        helmet: D.APPEARANCES.helmet.map(x => x.id),
        cape:   D.APPEARANCES.cape.map(x => x.id),
        hair:   D.APPEARANCES.hair.map(x => x.id),
      };

      this.equipped.weapon = this.generateItem(1, 0, 'weapon');
      this.equipped.armor = this.generateItem(1, 0, 'armor');

      this.bag = [];
      this.bagCap = 80;

      this.currentMapId = 'central_plains';
      this.lastCombatMapId = 'central_plains';
      this.unlockedMapIdx = 1;

      this.bossTimers = {};
      D.MAPS.forEach(m => { if (!m.safe) this.bossTimers[m.id] = 22; });

      this.auto = {
        enabled: true,
        useSkills: true,
        autoPotionHp: 0.60,
        autoPickup: true,
        autoEquipBetter: false,
        autoSalvageBelow: 2,
        autoChaseBoss: true,
        dodgeBossSkill: true,
      };

      // 实时战场实体
      this.mobs = [];
      this.drops = [];
      this.effects = [];
      this.particles = [];
      this.floatTexts = [];
      this.afterimages = [];
      this.ambientParticles = [];
      this.clones = [];
      this.prisms = [];       // 珂莱塔冰晶棱镜（驻场 / 晶心裙公转）
      this.groundZones = [];  // 熔岩火海 / 万刃剑阵 / 声痕黑洞 / 镜箔剧场 / 滞空霜爆雷区 / 万镜崩塌
      this.hazards = [];      // 精英怪熔火自爆 / 冰冻脉冲 / 雷暴预警
      this.projectiles = [];  // 穿透飞剑 / 珂莱塔实弹与冰晶散弹
      this.pendingAftershocks = []; // 开天余震 / 璀璨回响 / 优雅谢幕雷延迟队列
      this.logs = [];
      this.announcements = [];

      // 苍雷青龙（仅漂泊战神装配且未献祭时出战）
      this.dragon = { active: false, x: this.player.x - 55, y: this.player.y - 35, angle: 0, atkCd: 0, hitCount: 0, trail: [] };
      this.dragon2 = { active: false, x: this.player.x + 55, y: this.player.y - 35, angle: 0, atkCd: 0, hitCount: 0, trail: [] };

      this.recalcStats(true);
      this.enterMap(this.currentMapId, true);
      if (cls.id === 'carlotta') {
        this.addLog('✦ 莫塔里二小姐【珂莱塔】抵达今州！装填【可塑晶质】→ 倾泻转【灵萃】→【末路见行】刷 CD →【致死以终】！', '#38bdf8');
      } else {
        this.addLog('✦ 漂泊者已苏醒于【中曲台地】！全套《鸣潮》多生态地图、40 种官方残象与合鸣套装现已上线！', '#e6b35a');
      }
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
      for (const s of this.getClassSkills()) {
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
      for (const s of this.getClassSkills()) {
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
      const defBasic = this.getDefaultBasicSkillId();
      const defSk = D.ACTIVE_SKILL_MAP[defBasic];
      D.ACTIVE_SKILLS.forEach(s => {
        this.skillRanks[s.id] = 0;
        this.skillBranches[s.id] = null;
      });
      this.skillRanks[defBasic] = 1;
      this.keystone = null;
      this.hotbar = [defBasic, null, null, null, null];
      this.recalcStats(false);
      SFX.playPickup();
      this.addLog(`✦ 已免费重置全部技能点，保留基础技【${defSk ? defSk.name : defBasic}】！`, '#fbbf24');
      this.emit('skillTreeChanged');
      return true;
    }

    // ========================================================
    // D4 2.0+ 底层通用机制：ICD / 职业专精 / 动态标签转嫁 / 幸运一击 / 护甲曲线 / 强固 / Boss 踉跄条
    // ========================================================
    isIcdReady(key) {
      return !this.player.icds || (this.player.icds[key] || 0) <= 0;
    }
    setIcd(key, sec) {
      if (!this.player.icds) this.player.icds = {};
      this.player.icds[key] = Math.max(0, sec);
    }

    getClassSpec(tier) {
      return (this.classSpecs && this.classSpecs[tier]) || null;
    }
    isSpecSacrificed() {
      if (!this.classSpecs) return false;
      return this.classSpecs[1] === 'B' || this.classSpecs[2] === 'B' || this.classSpecs[3] === 'B';
    }
    isDragonSacrificed() {
      return this.isSpecSacrificed();
    }
    selectClassSpec(tier, route) {
      const cls = this.getClassConfig();
      const tiers = (cls && cls.specSystem && cls.specSystem.tiers) || D.DRAGON_SPECS;
      const cfg = tiers && tiers.find(x => x.tier === tier);
      if (!cfg || (route !== 'A' && route !== 'B')) return false;
      if (this.player.lv < cfg.reqLv) {
        this.addLog(`【${cfg.name}】需要角色达到 Lv.${cfg.reqLv} 解锁！`, '#f87171');
        return false;
      }
      this.classSpecs[tier] = this.classSpecs[tier] === route ? null : route;
      this.recalcStats(false);
      SFX.playEnhance(true);
      const chosen = this.classSpecs[tier] ? cfg[this.classSpecs[tier]] : null;
      const sysName = (cls && cls.specSystem && cls.specSystem.name) || '职业专精';
      this.addLog(
        chosen ? `✦ ${sysName}切换：【${cfg.name}】→「${chosen.name}」！` : `✦ 已取消【${cfg.name}】专精配置。`,
        chosen ? chosen.color : '#94a3b8'
      );
      this.emit('skillTreeChanged');
      return true;
    }

    // 动态解析技能当前有效标签（基础标签 + 威能/暗金标签转嫁 + 未来形态标签规则）
    getEffectiveSkillTags(skillId) {
      const sk = D.ACTIVE_SKILL_MAP[skillId];
      const tags = new Set(sk && Array.isArray(sk.tags) ? sk.tags : []);
      if (this.activeTagInjections && this.activeTagInjections.length > 0) {
        for (const inj of this.activeTagInjections) {
          if (inj.whenHasAnyTag.some(t => tags.has(t))) {
            inj.addTags.forEach(t => tags.add(t));
          }
        }
      }
      return tags;
    }

    // D4 幸运一击归一化判定（派生伤害 isProc 强制为 false，根绝无限套娃）
    rollLuckyHit(skillId, procRate, isProc = false) {
      if (isProc || procRate <= 0) return false;
      const sk = skillId ? D.ACTIVE_SKILL_MAP[skillId] : null;
      const baseLhc = sk && Number.isFinite(sk.lhc) ? sk.lhc : 0.35;
      if (baseLhc <= 0) return false;
      const bonus = (this.stats && this.stats.luckyHit) || 0;
      const effLhc = Math.min(1, baseLhc * (1 + bonus));
      return Math.random() < (effLhc * procRate);
    }

    // D4 S11 平滑渐近护甲减伤曲线（按本项目 1~100 级防御量级精准校准，消除破防悬崖）
    calcArmorMitigation(def, refLv, ignoreDefPct = 0) {
      const effDef = Math.max(0, (def || 0) * (1 - clamp(ignoreDefPct || 0, 0, 0.75)));
      const K = 24 + 5.5 * Math.pow(Math.max(1, refLv || 1), 1.35);
      return K / (K + effDef);
    }

    // D4 威能槽位倍率（双手 200% / 项链 150% / 暗金固定 100%）
    getSlotAspectMultiplier(slotKey, isTwoHanded = false, isUnique = true) {
      if (isUnique) return 1.0;
      if (slotKey === 'weapon' && isTwoHanded) return 2.0;
      if (slotKey === 'neck') return 1.5;
      return 1.0;
    }

    gainFortify(amount) {
      if (!amount || amount <= 0 || !this.stats) return;
      const p = this.player;
      p.fortify = Math.min(this.stats.maxHp, (p.fortify || 0) + Math.round(amount));
      p.fortifyDecayDelay = 4.0;
    }
    isFortified() {
      const p = this.player;
      return (p.fortify || 0) > 0 && p.fortify >= p.hp;
    }

    // 统一控场与 Boss 共振失谐（踉跄条 Stagger）接口
    applyControlOrStagger(mob, ccType, dur, staggerAmount = 12) {
      if (!mob || mob.hp <= 0) return;
      if (mob.isBoss) {
        if ((mob.staggerBrokenTimer || 0) > 0) return; // 倒地期间不再重复累积
        mob.maxStagger = mob.maxStagger || 100;
        const paraBand = this.getSignatureUniqueVal('uniq_paralyze_band');
        const effStagger = paraBand > 0 ? Math.round(staggerAmount * (1 + paraBand / 100)) : staggerAmount;
        mob.stagger = Math.min(mob.maxStagger, (mob.stagger || 0) + effStagger);
        // 通用威能【暗影回响】：控场/推踉跄回主资源（ICD 0.5s）
        const umbralVal = this.getAspectVal('u_asp_umbral');
        if (umbralVal > 0 && this.isIcdReady('u_umbral')) {
          this.setIcd('u_umbral', 0.5);
          this.gainEnergy(umbralVal);
        }
        if (mob.stagger >= mob.maxStagger) {
          mob.stagger = 0;
          mob.staggerBrokenTimer = 5.0;
          mob.casting = null; // 立即打断 Boss 蓄力红圈！
          this.applyVulnerable(mob, 5.0);
          this.screenShake = Math.max(this.screenShake, 10);
          this.spawnEffect('blink_nova', mob.x, mob.y, { radius: mob.radius + 75, color: '#fbbf24' });
          this.spawnFloatText(mob.x, mob.y - mob.radius - 32, '⚡ 共振失谐! 破防倒地 5s!', '#fbbf24', 17, true);
          this.addLog(`✦ 击破红名领主【${mob.name}】共振失谐条！Boss 陷入 5 秒破防倒地（易伤 +30%[x] 承伤）！`, '#fbbf24');
          // 漂泊战神【沙城太古麻痹神戒】：破韧瞬间回满能量并刷新开天斩 CD！
          if (paraBand > 0) {
            this.player.energy = this.getMaxEnergy();
            this.player.skillCds.ult_kaitian = 0;
            this.spawnFloatText(this.player.x, this.player.y - 54, '✦ 太古麻痹·满能刷开天!', '#5eead4', 14, true);
          }
          // 珂莱塔破韧联动：变彩定格威能刷全非终极 CD / 解构万华重置示我璀璨与入冬叹调 CD
          if (this.isCarlotta()) {
            if (this.getAspectVal('c_asp_dispersion_lock') > 0) this.reduceNonUltimateCooldowns(99);
            if (this.keystone === 'c_key_kaleido') {
              this.player.skillCds.c_core_dazzle = 0;
              this.player.skillCds.c_mast_dispersion = 0;
              this.spawnFloatText(this.player.x, this.player.y - 52, '💎 解构万华·刷新CD!', '#38bdf8', 13, true);
            }
          }
        }
        return;
      }
      const umbralVal = this.getAspectVal('u_asp_umbral');
      if (umbralVal > 0 && this.isIcdReady('u_umbral')) {
        this.setIcd('u_umbral', 0.5);
        this.gainEnergy(umbralVal);
      }
      if (ccType === 'freeze' || ccType === 'dispersion') {
        mob.freezeTimer = Math.max(mob.freezeTimer || 0, dur);
        if (ccType === 'dispersion') mob.dispersionTimer = Math.max(mob.dispersionTimer || 0, dur);
      } else {
        mob.stunTimer = Math.max(mob.stunTimer || 0, dur);
      }
    }

    // ========================================================
    // 暗金威能法典、特戒与外观幻化
    // ========================================================
    getAspectVal(aspectId) { return (this.activeAspects && this.activeAspects[aspectId]) || 0; }
    getSignatureUniqueVal(uniqId) { return (this.activeSignatureUniques && this.activeSignatureUniques[uniqId]) || 0; }
    hasSpecialEffect(effId) { return !!(this.activeSpecials && this.activeSpecials[effId]); }

    unlockAppearance(category, id) {
      if (!category || !id || !this.unlockedAppearances[category]) return;
      if (!this.unlockedAppearances[category].includes(id)) this.unlockedAppearances[category].push(id);
    }

    setTransmog(category, id) {
      if (!(category in this.transmog)) return;
      if (category === 'hideTransmog') {
        this.transmog.hideTransmog = !!id;
        SFX.playPickup();
        this.emit('appearanceChanged');
        return;
      }
      if (id === 'auto' || id === 'default' || (this.unlockedAppearances[category] && this.unlockedAppearances[category].includes(id))) {
        this.transmog[category] = id;
        this.transmog.hideTransmog = false;
        SFX.playPickup();
        this.emit('appearanceChanged');
      }
    }

    toggleHideTransmog() {
      this.transmog.hideTransmog = !this.transmog.hideTransmog;
      SFX.playPickup();
      this.emit('appearanceChanged');
    }

    applyTransmogPreset(preset) {
      if (!preset) return;
      this.transmog.weapon = preset.weapon || 'auto';
      this.transmog.armor  = preset.armor  || 'auto';
      this.transmog.helmet = preset.helmet || 'auto';
      this.transmog.cape   = preset.cape   || 'auto';
      this.transmog.hair   = preset.hair   || 'default';
      this.transmog.hideTransmog = false;
      SFX.playPickup();
      this.emit('appearanceChanged');
    }

    getActiveAppearance() {
      let uniqueCount = 0;
      D.SLOTS.forEach(s => { if (this.equipped[s.key] && this.equipped[s.key].rarity === 6) uniqueCount++; });
      // 开启「隐藏幻化」时屏蔽所有装备与幻化覆盖，100% 展示《鸣潮》原版人物造型！
      if (this.transmog.hideTransmog) {
        return {
          weapon: D.APPEARANCES.weapon[0],
          armor:  D.APPEARANCES.armor[0],
          helmet: D.APPEARANCES.helmet[0],
          capeId: 'auto',
          hairStyle: 'default',
          hidden: true,
          uniqueCount,
        };
      }
      const w = this.equipped.weapon, a = this.equipped.armor, h = this.equipped.helmet;
      const weaponId = this.transmog.weapon !== 'auto' ? this.transmog.weapon : (w ? (w.visualId || tierToVisual('weapon', w.tier)) : 'iron');
      const armorId  = this.transmog.armor  !== 'auto' ? this.transmog.armor  : (a ? (a.visualId || tierToVisual('armor', a.tier)) : 'novice');
      const helmetId = this.transmog.helmet !== 'auto' ? this.transmog.helmet : (h ? (h.visualId || tierToVisual('helmet', h.tier)) : 'none');
      return {
        weapon: D.APPEARANCES.weapon.find(x => x.id === weaponId) || D.APPEARANCES.weapon[0],
        armor:  D.APPEARANCES.armor.find(x => x.id === armorId)   || D.APPEARANCES.armor[0],
        helmet: D.APPEARANCES.helmet.find(x => x.id === helmetId) || D.APPEARANCES.helmet[0],
        capeId: this.transmog.cape || 'auto',
        hairStyle: this.transmog.hair || 'default',
        hidden: false,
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
      this.addLog(`已分解暗金【${item.name}】并收录威能，获得 +${val.gold.toLocaleString()} 贝币、+${val.ore} 调谐器。`, '#e6b35a');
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
        this.addLog(`刻印材料不足！需要 ${costGold.toLocaleString()} 贝币与 ${costOre} 调谐器。`, '#f87171');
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

      const baseHpAtLv = 210 + lv * 38 + Math.floor(Math.pow(lv, 1.38) * 4.8);
      let baseAtk = 14 + lv * 4.5 + Math.floor(Math.pow(lv, 1.28) * 0.85);
      let baseDef = 6  + lv * 2.2 + Math.floor(Math.pow(lv, 1.22) * 0.45);
      let baseHp  = baseHpAtLv;

      let atkPct = 0, defPct = 0, hpPct = 0;
      let cutDmg = 4 + lv;
      let lifesteal = 0.025;
      let critRate = 0.06;
      let critDmg = 1.50; // D4 2.0 固定基础暴击 1.50x，额外暴伤词条汇总入大加算池 [+]
      let bonusCritDmgAdditive = 0.05;
      let atkSpdCap1 = 0; // Cap 1：装备/套装/共鸣（上限 +100%）
      let atkSpdCap2 = 0; // Cap 2：机制/Buff/职业专精（上限 +100%）
      let cdrFactor = 1.0; // D4 乘算冷却缩减因子 1 - Π(1 - cdr_i)
      let skillDmg = 0;
      let statusDmg = 0;
      let energyGain = 0;
      let resourceCostRed = 0;
      let maxEnergyFlat = 0;
      let drFactor = 1.0;
      let moveSpdBonus = 0;
      let luckyHit = 0;
      let overpowerDmg = 0;
      let dragonPct = 0;
      let bossDmgPct = 0;

      const setCounts = {};
      const activeAspects = {};
      const activeSignatureUniques = {};
      const activeSpecials = {};
      const activeTagInjections = [];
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
              else if (af.key === 'critDmg') { critDmg += af.val; bonusCritDmgAdditive += af.val; }
              else if (af.key === 'atkSpd') atkSpdCap1 += af.val;
              else if (af.key === 'cdr') cdrFactor *= (1 - clamp(af.val, 0, 0.35));
              else if (af.key === 'statusDmg') statusDmg += af.val;
              else if (af.key === 'skillDmg') skillDmg += af.val;
              else if (af.key === 'bossDmgPct') bossDmgPct += af.val;
              else if (af.key === 'energyGain') energyGain += af.val;
              else if (af.key === 'resourceCostRed') resourceCostRed += af.val;
              else if (af.key === 'maxEnergyFlat') maxEnergyFlat += af.val;
              else if (af.key === 'drPct') drFactor *= (1 - clamp(af.val, 0, 0.25));
              else if (af.key === 'moveSpd') moveSpdBonus += af.val;
              else if (af.key === 'luckyHit') luckyHit += af.val;
              else if (af.key === 'overpowerDmg') overpowerDmg += af.val;
              else if (af.key === 'atkPct') atkPct += af.val;
              else if (af.key === 'hpPct') hpPct += af.val;
            });
          }

          if (item.setId) setCounts[item.setId] = (setCounts[item.setId] || 0) + 1;
          if (item.rarity === 6 && item.aspect && D.ASPECT_MAP[item.aspect.id]) {
            const aid = item.aspect.id;
            if (!activeAspects[aid] || item.aspect.val > activeAspects[aid]) activeAspects[aid] = item.aspect.val;
          }
          if (item.rarity === 6 && item.uniqueEffect && D.SIGNATURE_UNIQUE_MAP && D.SIGNATURE_UNIQUE_MAP[item.uniqueEffect.id]) {
            const uid = item.uniqueEffect.id;
            if (!activeSignatureUniques[uid] || item.uniqueEffect.val > activeSignatureUniques[uid]) activeSignatureUniques[uid] = item.uniqueEffect.val;
          }
          if (item.specialEffect) activeSpecials[item.specialEffect] = true;
          if (slot.key === 'weapon' || slot.key === 'armor' || slot.key === 'helmet') {
            this.unlockAppearance(slot.key, item.visualId || tierToVisual(slot.key, item.tier));
          }
        }
      });

      this.activeAspects = activeAspects;
      this.activeSignatureUniques = activeSignatureUniques;
      this.activeSpecials = activeSpecials;
      Object.keys(activeAspects).forEach(aid => {
        const cfg = D.ASPECT_MAP[aid];
        if (cfg && Array.isArray(cfg.tagInjections)) {
          cfg.tagInjections.forEach(inj => activeTagInjections.push(inj));
        }
      });
      Object.keys(activeSignatureUniques).forEach(uid => {
        const cfg = D.SIGNATURE_UNIQUE_MAP[uid];
        if (cfg && Array.isArray(cfg.tagInjections)) {
          cfg.tagInjections.forEach(inj => activeTagInjections.push(inj));
        }
      });
      this.activeTagInjections = activeTagInjections;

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
            if (b.critDmg) { critDmg += b.critDmg; bonusCritDmgAdditive += b.critDmg; }
            if (b.atkSpd) atkSpdCap1 += b.atkSpd;
            if (b.cdr) cdrFactor *= (1 - clamp(b.cdr, 0, 0.35));
            if (b.skillDmg) skillDmg += b.skillDmg;
            if (b.statusDmg) statusDmg += b.statusDmg;
            if (b.energyGain) energyGain += b.energyGain;
            if (b.resourceCostRed) resourceCostRed += b.resourceCostRed;
            if (b.maxEnergyFlat) maxEnergyFlat += b.maxEnergyFlat;
            if (b.drPct) drFactor *= (1 - clamp(b.drPct, 0, 0.30));
            if (b.moveSpd) moveSpdBonus += b.moveSpd;
            if (b.luckyHit) luckyHit += b.luckyHit;
            if (b.overpowerDmg) overpowerDmg += b.overpowerDmg;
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
          if (r.critDmg) { critDmg += r.critDmg; bonusCritDmgAdditive += r.critDmg; }
          if (r.atkSpd) atkSpdCap1 += r.atkSpd;
          if (r.cdr) cdrFactor *= (1 - clamp(r.cdr, 0, 0.35));
          if (r.skillDmg) skillDmg += r.skillDmg;
          if (r.statusDmg) statusDmg += r.statusDmg;
          if (r.energyGain) energyGain += r.energyGain;
        }
      });

      let maxEnergy = 100 + Math.round(maxEnergyFlat);
      const sr = p.secondaryResources || {};

      // 全职业通用威能动态 Buff（违抗铁壁/极速暴走/幽灵疾步）
      const disVal = this.getAspectVal('u_asp_disobedience');
      if (disVal > 0 && sr.disobedienceStacks > 0) defPct += sr.disobedienceStacks * (disVal / 100);
      const accVal = this.getAspectVal('u_asp_accelerating');
      if (accVal > 0 && sr.accelTimer > 0) atkSpdCap2 += accVal / 100;
      const ghostVal = this.getAspectVal('u_asp_ghostwalker');
      if (ghostVal > 0 && (sr.ghostTimer > 0 || p.unstoppableTimer > 0)) moveSpdBonus += ghostVal / 100;

      // 职业专精面板加成（按职业分流：苍龙灵契 vs 莫塔里家族秘匣）
      if (this.isCarlotta()) {
        if (this.getClassSpec(1) === 'B') {
          maxEnergy += 30;
          luckyHit += 0.20;
        }
        if (this.isSpecSacrificed() && this.prisms && this.prisms.length > 0) {
          this.prisms = [];
        }
        if (sr.eleganceStacks > 0) atkSpdCap2 += sr.eleganceStacks * 0.06;
        if (sr.bulletChainBuffTimer > 0) atkSpdCap2 += 0.25;
        if (this.keystone === 'c_key_elegance' && sr.mobilityGraceTimer > 0) atkSpdCap2 += 0.25;
      } else {
        if (this.getClassSpec(1) === 'B') critRate += 0.08;
        if (this.getClassSpec(2) === 'B') {
          cdrFactor *= (1 - 0.10);
          atkSpdCap2 += 0.12;
          luckyHit += 0.20;
        }
      }

      // 实时动态战斗 Buff（全部入攻速 Cap 2）
      if (p.sparkStacks > 0) atkSpdCap2 += p.sparkStacks * 0.08;
      if (p.shoutBuffTimer > 0) atkPct += 0.25;
      if (p.dragonBuffTimer > 0) { atkSpdCap2 += 0.22; atkPct += 0.14; }
      if (p.overdriveTimer > 0) {
        atkPct += 0.25;
        atkSpdCap2 += this.getSkillBranch('ult_overdrive') === 'A' ? 0.45 : 0.25;
      }
      if (this.isPlayerInFieldBuff()) atkSpdCap2 += 0.30;
      if (activeSpecials.bloodlust && this.stats && p.hp < this.stats.maxHp * 0.45) {
        lifesteal *= 2; atkSpdCap2 += 0.20;
      }

      // 苍雷青龙显现逻辑：仅漂泊战神未献祭且装配【唤灵·苍雷青龙】或穿戴【双龙交响威能】才召唤！
      const sacrificed = this.isDragonSacrificed();
      const hasDragonSkill = !this.isCarlotta() && !sacrificed && this.hotbar.includes('mast_dragon') && this.getSkillRank('mast_dragon') > 0;
      const hasTwinAspect = !this.isCarlotta() && !sacrificed && !!activeAspects.aspect_twin_dragon;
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
      atkSpdCap1 = clamp(atkSpdCap1, 0, 1.0);
      atkSpdCap2 = clamp(atkSpdCap2, 0, 1.0);
      const atkSpd = atkSpdCap1 + atkSpdCap2; // D4 双上限总计最高 +200%
      const cdr = clamp(1 - cdrFactor, 0, 0.60);
      luckyHit = clamp(luckyHit, 0, 1.50);

      let moveBonus = (p.overdriveTimer > 0 && this.getSkillBranch('ult_overdrive') === 'A' ? 1.25 : 1.0) + clamp(moveSpdBonus, 0, 0.65);
      if (this.isCarlotta()) {
        if (sr.eleganceStacks > 0) moveBonus += sr.eleganceStacks * 0.05;
        if (sr.mobilityGraceTimer > 0 && this.getSkillBranch('c_mob_waltz') === 'B') moveBonus += 0.30;
        if (this.getSignatureUniqueVal('uniq_crystal_gown') > 0) moveBonus += 0.15;
        const gunWaltz = this.getAspectVal('c_asp_gun_waltz');
        if (gunWaltz > 0 && (sr.gunDanceTimer > 0 || sr.mobilityGraceTimer > 0)) moveBonus += gunWaltz / 100;
        if (sr.gunDanceTimer > 0) moveBonus *= 0.82; // 枪花轮舞稳态走射
      }

      const power = Math.round(
        finalAtk * 4.2 + finalDef * 3.1 + finalMaxHp * 0.45 + cutDmg * 2.5 +
        (critRate * 100) * 30 + (critDmg * 100) * 10 + (lifesteal * 100) * 35 +
        (atkSpd * 100) * 24 + (cdr * 100) * 28 + (luckyHit * 100) * 18 +
        (Object.keys(activeAspects).length + Object.keys(activeSignatureUniques).length) * 1400
      );

      this.stats = {
        atk: finalAtk, def: finalDef, maxHp: finalMaxHp, baseHpAtLv, maxEnergy,
        cutDmg: Math.round(cutDmg), lifesteal, critRate, critDmg, bonusCritDmgAdditive,
        atkSpd, atkSpdCap1, atkSpdCap2, cdr,
        skillDmg, statusDmg, energyGain, resourceCostRed: clamp(resourceCostRed, 0, 0.45),
        gearDrFactor: clamp(drFactor, 0.50, 1.0),
        luckyHit, overpowerDmg, dragonPct, bossDmgPct,
        moveSpeed: Math.round((215 + Math.min(60, atkSpd * 30)) * moveBonus),
        power, minEnh, totalEnh, activeSets, activeResonances,
      };

      if (refillHp) p.hp = this.stats.maxHp;
      else p.hp = Math.min(p.hp, this.stats.maxHp);
      p.energy = Math.min(p.energy, maxEnergy);
      p.fortify = Math.min(p.fortify || 0, this.stats.maxHp);
    }

    isPlayerInFieldBuff() {
      if (!this.groundZones) return false;
      const p = this.player;
      return this.groundZones.some(z => z.kind === 'field' && z.branch === 'B' && dist(p.x, p.y, z.x, z.y) <= z.radius);
    }

    isTheaterDiscountActive() {
      const sr = this.player && this.player.secondaryResources;
      return !!(sr && (sr.winterDiscountTimer || 0) > 0);
    }

    gainEnergy(amount) {
      if (amount <= 0) return;
      const gain = amount * (1 + (this.stats ? this.stats.energyGain : 0));
      this.player.energy = Math.min(this.getMaxEnergy(), this.player.energy + gain);
    }

    spendEnergy(cost) {
      const p = this.player;
      if (p.overdriveTimer > 0 && this.getSkillBranch('ult_overdrive') === 'A') return true; // 无限怒火免费释放！
      let finalCost = this.isPlayerInFieldBuff() ? Math.round(cost * 0.6) : cost;
      if (this.isCarlotta() && this.isTheaterDiscountActive()) finalCost = Math.round(finalCost * 0.65);
      if (this.stats && this.stats.resourceCostRed > 0) finalCost = Math.max(1, Math.round(finalCost * (1 - this.stats.resourceCostRed)));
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

      // 暗金威能【鸣渊自鸣】：累计消耗 110 能量自动免费劈出开天鸣渊斩！（ICD 3s 防无限刷）
      const autoKtVal = this.getAspectVal('aspect_kaitian_auto');
      if (autoKtVal > 0 && this.isIcdReady('kaitian_auto')) {
        p.energySpentForAuto += finalCost;
        if (p.energySpentForAuto >= 110) {
          p.energySpentForAuto -= 110;
          this.setIcd('kaitian_auto', 3.0);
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

      const classNameCfg = (D.CLASS_TIER_NAMES && D.CLASS_TIER_NAMES[this.player.classId] && D.CLASS_TIER_NAMES[this.player.classId][tier]) || null;
      const names = (classNameCfg && classNameCfg[slotKey]) ? classNameCfg[slotKey] : tCfg.names[slotKey];
      const baseName = names[randInt(0, names.length - 1)];
      let finalName = rarityIdx === 6 ? `暗金·${baseName}` : baseName;
      let uniqueEffect = null;

      // 职业传世暗金（严格 100% 仅由红名大 Boss 稀有掉落：双职业各 6 件！）
      const sigPool = (rarityIdx === 6 && D.SIGNATURE_UNIQUES && D.SIGNATURE_UNIQUES[this.player.classId]) || null;
      if (sigPool && sigPool.length > 0 && !forcedSlot && Math.random() < 0.42) {
        const sig = sigPool[randInt(0, sigPool.length - 1)];
        const sigSlotObj = D.SLOT_MAP[sig.slot];
        if (sigSlotObj) {
          uniqueEffect = { id: sig.id, val: randInt(sig.min, sig.max) };
          finalName = `传世暗金·${sig.name}`;
          forcedSlot = sig.slot;
        }
      }
      const effSlotKey = forcedSlot || slotKey;

      let atkW = 0.35, defW = 0.35, hpW = 0.40;
      if (effSlotKey === 'weapon') { atkW = 1.45; defW = 0.08; hpW = 0.20; }
      else if (effSlotKey === 'armor') { atkW = 0.15; defW = 1.35; hpW = 1.25; }
      else if (effSlotKey === 'helmet') { atkW = 0.18; defW = 0.85; hpW = 1.05; }
      else if (effSlotKey === 'neck') { atkW = 0.88; defW = 0.25; hpW = 0.45; }
      else if (effSlotKey === 'wristL' || effSlotKey === 'wristR') { atkW = 0.62; defW = 0.65; hpW = 0.55; }
      else if (effSlotKey === 'ringL' || effSlotKey === 'ringR') { atkW = 0.78; defW = 0.30; hpW = 0.55; }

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
        const isInt = af.key === 'cutDmg' || af.key === 'maxEnergyFlat';
        affixes.push({ key: af.key, name: af.name, val: isInt ? Math.round(raw) : Number(raw.toFixed(4)) });
      }

      let setId = null;
      const setCandidates = [];
      if (classNameCfg && Array.isArray(classNameCfg.setPool)) {
        classNameCfg.setPool.forEach(sid => { if (sid && D.SETS[sid]) setCandidates.push(sid); });
      }
      if (tCfg.setId && !setCandidates.includes(tCfg.setId)) setCandidates.push(tCfg.setId);
      if (tier >= 6 && !setCandidates.includes('void_echo')) setCandidates.push('void_echo');
      if (tier >= 8 && !setCandidates.includes('immortal_emperor')) setCandidates.push('immortal_emperor');
      if (setCandidates.length > 0 && !uniqueEffect) {
        if (rarityIdx >= 4 || (rarityIdx === 3 && Math.random() < 0.75) || (rarityIdx === 2 && Math.random() < 0.42)) {
          setId = setCandidates[randInt(0, setCandidates.length - 1)];
        }
      }

      let aspect = null;
      if (rarityIdx === 6 && !uniqueEffect) {
        const classAsps = this.getClassAspects();
        const aspList = classAsps.length > 0 ? classAsps : D.ASPECTS;
        const tpl = aspList[randInt(0, aspList.length - 1)];
        aspect = { id: tpl.id, val: randInt(tpl.min, tpl.max), imprinted: false };
      }

      let specialEffect = null;
      if (effSlotKey === 'ringL' || effSlotKey === 'ringR' || effSlotKey === 'neck') {
        const keys = Object.keys(D.SPECIAL_EFFECTS);
        if (rarityIdx === 6) specialEffect = keys[randInt(0, keys.length - 1)];
        else if (rarityIdx >= 4 && Math.random() < (rarityIdx === 5 ? 0.35 : 0.16)) specialEffect = keys[randInt(0, keys.length - 1)];
      }

      const visualId = tierToVisual(effSlotKey, rarityIdx === 6 ? Math.min(8, tier + 1) : tier);
      const item = {
        id: nextId('eq'), name: finalName, slot: effSlotKey, tier,
        reqLv: Math.max(1, tCfg.reqLv - (rarityIdx === 6 ? 2 : 0)),
        rarity: rarityIdx, atk, def, hp, affixes, setId, aspect, uniqueEffect, specialEffect, visualId,
        locked: rarityIdx >= 6, // 仅稀有暗金默认自动上锁！神品红装可自由回收，也可手动上锁防误拆！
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
          else if (af.key === 'skillDmg') s += af.val * 2000;
          else if (af.key === 'bossDmgPct') s += af.val * 1900;
          else if (af.key === 'energyGain') s += af.val * 1600;
          else if (af.key === 'resourceCostRed') s += af.val * 2200;
          else if (af.key === 'maxEnergyFlat') s += af.val * 24;
          else if (af.key === 'drPct') s += af.val * 2900;
          else if (af.key === 'moveSpd') s += af.val * 1200;
          else if (af.key === 'luckyHit') s += af.val * 1800;
          else if (af.key === 'overpowerDmg') s += af.val * 1100;
          else if (af.key === 'atkPct') s += af.val * 2400;
          else if (af.key === 'hpPct') s += af.val * 1400;
        });
      }
      if (item.setId) s += item.tier * 140;
      if (item.aspect) s += 1500 + item.tier * 320;
      if (item.uniqueEffect) s += 1950 + item.tier * 360;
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

    unlockAllNonUniques() {
      let cnt = 0;
      this.bag.forEach(item => {
        if (item.rarity < 6 && item.locked) { item.locked = false; cnt++; }
      });
      if (cnt > 0) {
        SFX.playPickup();
        this.addLog(`🔓 已一键解锁背包中 ${cnt} 件非暗金装备（含神品红装），现在可直接一键回收！`, '#5eead4');
        this.emit('inventoryChanged');
      } else {
        this.addLog('背包中没有已锁定的非暗金装备。', '#94a3b8');
      }
      return cnt;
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
        this.addLog(`一键回收 ${count} 件装备 → +${totalGold.toLocaleString()} 贝币，+${totalOre} 调谐器`, '#d9b872');
        this.emit('inventoryChanged');
      } else this.addLog('背包中没有符合条件的未锁定装备可回收。', '#94a3b8');
      return { count, totalGold, totalOre };
    }

    enhanceSlot(slotKey) {
      const st = this.slotEnhance[slotKey];
      if (!st || st.lv >= 15) return { ok: false };
      const nextCfg = D.ENHANCE_TABLE[st.lv + 1];
      if (this.player.gold < nextCfg.gold || this.player.ore < nextCfg.ore) {
        this.addLog(`材料不足！调谐强化至 +${nextCfg.lv} 需要 ${nextCfg.gold.toLocaleString()} 贝币与 ${nextCfg.ore} 调谐器。`, '#f87171');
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
      this.particles = [];
      this.floatTexts = [];
      this.afterimages = [];
      this.clones = [];
      this.prisms = [];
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
      for (let i = 0; i < 90; i++) {
        this.ambientParticles.push({
          x: rand(0, map.width), y: rand(0, map.height),
          r: rand(1.6, 3.6), vy: rand(10, 26), vx: rand(-12, 12),
          alpha: rand(0.22, 0.62), phase: rand(0, 6.28),
        });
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
          radius: tpl.radius, color: tpl.color, shape: tpl.shape, sprite: tpl.sprite || null,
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
        radius: e.radius, color: '#f59e0b', shape: 'golem', sprite: e.sprite || null,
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
        radius: b.radius, color: b.color, shape: b.shape, sprite: b.sprite || null,
        maxHp: b.hp, hp: b.hp, shield: 0, maxShield: 0,
        atk: b.atk, def: b.def, exp: b.exp, gold: b.gold, ore: b.ore,
        speed: b.speed, atkCd: 1.0,
        skillCd: b.skillCd * 0.7,
        skillCfg: { name: b.skillName, cd: b.skillCd, radius: b.skillRadius, mult: b.skillMult },
        casting: null,
        stagger: 0, maxStagger: 100, staggerBrokenTimer: 0,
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
      const sr = p.secondaryResources || (p.secondaryResources = this.createDefaultSecondaryResources());
      const canBreakFreeze = skillId === 'def_shout' || skillId === 'c_mob_waltz' || (skillId === 'c_mob_violence' && this.getSkillBranch('c_mob_violence') === 'A');
      if (p.freezeTimer > 0 && !canBreakFreeze) return false;

      // 珂莱塔大招【新浪潮时代·致死以终】二段连射期间不受主 CD 阻拦，按 0.36s 射速连续打出死兆→致死以终
      const inGunDance = skillId === 'c_ult_fatal' && sr.gunDanceTimer > 0 && sr.gunDanceShots > 0;
      if (inGunDance) {
        if ((sr.gunDanceShotCd || 0) > 0) return false;
      } else if ((p.skillCds[skillId] || 0) > 0) {
        return false;
      }

      const map = D.MAP_BY_ID[this.currentMapId];
      if (map.safe && skillId !== 'mast_dragon' && skillId !== 'def_shout' && skillId !== 'c_mob_waltz') {
        this.addLog('今州城为安全区，无法施放攻击技能。', '#94a3b8');
        return false;
      }

      // 能量消耗（核心技：含珂莱塔暴力美学后 3s 0 弹药示我璀璨 & 满灵萃 0 弹药末路见行）
      const freeDazzle = skillId === 'c_core_dazzle' && (sr.freeDazzleTimer || 0) > 0;
      const freeImminent = skillId === 'c_core_imminent' && !!sr.finaleReady;
      if (sk.energyDelta < 0 && !freeDazzle && !freeImminent) {
        if (!this.spendEnergy(-sk.energyDelta)) return false;
      }

      // 冷却计算
      if (inGunDance) {
        sr.gunDanceShotCd = Math.max(0.24, 0.38 / (1 + this.stats.atkSpd * 0.35));
      } else if (sk.cd > 0) {
        const cdScale = sk.cluster === 'core' ? Math.max(0.25, 1 / (1 + this.stats.atkSpd * 0.5)) : Math.max(0.40, 1 - this.stats.cdr);
        p.skillCds[skillId] = sk.cd * cdScale;
      } else {
        // 基础技共用普攻节奏
        p.atkCd = Math.max(0.16, 0.56 / (1 + this.stats.atkSpd));
      }

      const branch = this.getSkillBranch(skillId);
      const rankMult = 1 + (rank - 1) * 0.10; // D4 规范：主动升级每级线性 +10% 基底倍率
      const skillBoost = rankMult; // 技能增伤统一在 dealDamageToMob 大加算池结算，避免重复乘算！

      let target = this.getMobById(p.targetId) || this.findNearestMob(p.x, p.y, 480);
      let angle = aimAngle !== null ? aimAngle : (target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing);
      if (!Number.isFinite(angle)) angle = p.facing || 0;
      p.facing = angle;
      p.swingAnim = 1.0;
      p.swingType = skillId;

      // 通用基础技触发器：坚毅猛击(5s减伤) / 蓄势待发(叠层) / 霸王裂空护腕(叠霸意)
      if (sk.cluster === 'basic') {
        if (this.getAspectVal('u_asp_might') > 0) sr.mightTimer = 5.0;
        if (this.getAspectVal('u_asp_expectant') > 0) sr.expectantStacks = Math.min(4, (sr.expectantStacks || 0) + 1);
        if (this.getSignatureUniqueVal('uniq_overlord_bracer') > 0) sr.overlordStacks = Math.min(8, (sr.overlordStacks || 0) + 1);
      }
      // 通用核心技触发：锁定本次核心消耗的蓄势待发/霸意层数
      if (sk.cluster === 'core') {
        p._castExpectantStacks = sr.expectantStacks || 0;
        p._castOverlordStacks = sr.overlordStacks || 0;
        sr.expectantStacks = 0;
        sr.overlordStacks = 0;
      } else {
        p._castExpectantStacks = 0;
        p._castOverlordStacks = 0;
      }

      // 珂莱塔全 11 主动技分发至专属战斗管线
      if (sk.classId === 'carlotta') {
        const res = this.castCarlottaSkill(skillId, sk, rankMult, branch, angle, target, map, inGunDance, freeDazzle);
        // 传世暗金【拉古那折射吊坠】：施放核心/掌控技自动射追踪晶矛叠 2 层霜渐 (ICD 0.8s)
        const pendVal = this.getSignatureUniqueVal('uniq_prism_pendant');
        if (pendVal > 0 && (sk.cluster === 'core' || sk.cluster === 'mastery') && this.isIcdReady('prism_pendant')) {
          const mt = target || this.findNearestMob(p.x, p.y, 420);
          if (mt) {
            this.setIcd('prism_pendant', 0.8);
            this.spawnEffect('prism_beam', p.x, p.y, { tx: mt.x, ty: mt.y, color: '#38bdf8' });
            this.applyGlacioChafe(mt, 2);
            this.dealDamageToMob(mt, pendVal / 100, 0.35, 0.3, { skillId, isProc: true });
          }
        }
        return res;
      }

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
              this.dealDamageToMob(m, sk.mult * rankMult, 1.0, 1.0, { skillId });
            }
          }
        });
        if (hitAny) {
          this.gainEnergy(sk.energyDelta);
          this.gainFortify(this.stats.maxHp * 0.02); // D4 强化节点
        }
      } else if (skillId === 'basic_spark') {
        const hitTgt = target && dist(p.x, p.y, target.x, target.y) <= sk.range + 40 ? target : this.findNearestMob(p.x, p.y, sk.range + 40);
        if (hitTgt) {
          this.spawnEffect('dragon_lightning', p.x, p.y, { tx: hitTgt.x, ty: hitTgt.y, color: '#38bdf8' });
          this.dealDamageToMob(hitTgt, sk.mult * rankMult, 0.8, 0.8, { skillId, extraCrit: hitTgt.shockTimer > 0 ? 0.08 : 0 });
          this.gainEnergy(sk.energyDelta + (branch === 'B' ? 4 : 0));
          if (branch === 'A') {
            this.applyShock(hitTgt, 5.0);
            const pts = [{ x: hitTgt.x, y: hitTgt.y }];
            let cnt = 0;
            this.mobs.slice().forEach(m => {
              if (m.id !== hitTgt.id && cnt < 3 && dist(hitTgt.x, hitTgt.y, m.x, m.y) <= 165) {
                cnt++; pts.push({ x: m.x, y: m.y });
                this.applyShock(m, 5.0);
                this.dealDamageToMob(m, sk.mult * 0.65 * rankMult, 0.4, 0.4, { skillId, isProc: true });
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
            this.dealDamageToMob(m, sk.mult * rankMult, 0.9, 1.3, { skillId });
          }
        });
        if (hits > 0) {
          const lowHp = p.hp < this.stats.maxHp * 0.7;
          this.gainEnergy(sk.energyDelta * (branch === 'B' && lowHp ? 2 : 1));
          if (branch === 'A') {
            const heal = Math.round(this.stats.maxHp * Math.min(0.18, hits * 0.022));
            const overheal = Math.max(0, (p.hp + heal) - this.stats.maxHp);
            p.hp = Math.min(this.stats.maxHp, p.hp + heal);
            if (overheal > 0) this.gainFortify(overheal * 0.5); // D4 强化节点：溢出转强固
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
        let hitCount = 0;
        this.mobs.slice().forEach(m => {
          const d = dist(p.x, p.y, m.x, m.y) - m.radius;
          if (branch === 'A' && !m.isBoss && d <= 220 && d > 36) {
            const pull = Math.atan2(p.y - m.y, p.x - m.x);
            m.x += Math.cos(pull) * 58;
            m.y += Math.sin(pull) * 58;
          }
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= radius) {
            hitCount++;
            if (isEmpowered) this.applyVulnerable(m, 4.0);
            this.dealDamageToMob(m, sk.mult * skillBoost * empMult, 1.0, 1.2, { skillId, extraCrit: empCrit });
          }
        });
        if (hitCount >= 3) this.gainEnergy(4); // D4 强化节点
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
            if (m.isBoss) this.applyControlOrStagger(m, 'stun', 0, 6); // 强化节点：推 Boss 6% 踉跄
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
            this.dealDamageToMob(m, sk.mult * skillBoost * empMult, 1.5, 1.1, { skillId, extraCrit: empCrit });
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
            if (m.isBoss && m.shockTimer > 0) this.applyControlOrStagger(m, 'stun', 0, 4);
            const guaranteedCrit = (branch === 'A' && m.shockTimer > 0) ? 1.0 : empCrit;
            const before = m.hp > 0;
            this.dealDamageToMob(m, sk.mult * skillBoost * empMult, 0.9, 0.8, { skillId, extraCrit: guaranteedCrit });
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
        // 雷影瞬步威能：位移路径落下 3 道天雷柱
        const thStepVal = this.getAspectVal('aspect_thunder_step');
        if (thStepVal > 0) this.triggerThunderStep(startX, startY, destX, destY, thStepVal / 100);
        this.gainEnergy(sk.energyDelta);
        this.spawnEffect('blink_nova', p.x, p.y, { radius: 135, color: branch === 'B' ? '#7dd3fc' : '#38bdf8' });

        let killed = false;
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= 135) {
            if (branch === 'B') {
              this.applyControlOrStagger(m, 'freeze', 2.2, 30);
              this.applyVulnerable(m, 4.0);
            } else {
              this.applyControlOrStagger(m, 'stun', 1.6, 22);
            }
            const alive = m.hp > 0;
            this.dealDamageToMob(m, sk.mult * skillBoost, 1.2, 1.0, { skillId });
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
        this.gainFortify(this.stats.maxHp * 0.18); // 强化节点：获 18% 强固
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
            } else {
              this.applyControlOrStagger(m, 'stun', 0, 14);
            }
            if (branch === 'A') this.applyVulnerable(m, 5.0);
            this.dealDamageToMob(m, sk.mult * skillBoost, 0.5, 0.5, { skillId });
          }
        });

        if (this.getAspectVal('aspect_shout_vortex') > 0) {
          this.groundZones.push({ kind: 'vortex', x: p.x, y: p.y, radius: 260, timer: 3.5, tick: 0, energyPerMob: this.getAspectVal('aspect_shout_vortex'), color: '#4ade80' });
        }
      }

      // ---------- 第 4 层：掌控与召唤 ----------
      else if (skillId === 'mast_dragon') {
        SFX.playSkill('dragon');
        if (!this.isDragonSacrificed()) this.dragon.active = true;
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
              this.dealDamageToMob(m, sk.mult * skillBoost, 1.0, 1.0, { skillId });
            }
          });
        }
      } else if (skillId === 'mast_field') {
        SFX.playSkill('halfmoon');
        this.gainEnergy(sk.energyDelta);
        const followBoost = this.getAspectVal('aspect_field_follow') > 0 ? 1.25 : 1.0;
        const radius = sk.range * (branch === 'A' ? 1.3 : 1.0) * followBoost;
        this.groundZones.push({
          kind: 'field',
          x: p.x, y: p.y, radius,
          timer: 6.0, tick: 0, tickCount: 0,
          mult: sk.mult * skillBoost,
          branch,
          followPlayer: true, // 原版衍射【时滞】随身星阵，告别站桩！
          color: '#c084fc',
        });
        this.spawnFloatText(p.x, p.y - 48, '✦ 时滞·定格星阵!', '#c084fc', 15, true);
      }

      // ---------- 第 5 层：终极技 ----------
      else if (skillId === 'ult_kaitian') {
        this.fireKaitianBeam(angle, sk.mult * skillBoost, '开天斩', true, branch);
      } else if (skillId === 'ult_overdrive') {
        SFX.playSkill('kaitian');
        p.energy = this.getMaxEnergy();
        p.overdriveTimer = 8.0 + (this.getSignatureUniqueVal('uniq_dragon_crown') > 0 ? 3.0 : 0);
        p.overdriveTick = 0;
        p.unstoppableTimer = Math.max(p.unstoppableTimer, 4.0);
        this.gainFortify(this.stats.maxHp * 0.30); // 强化节点
        this.recalcStats(false);
        this.spawnEffect('level_up', p.x, p.y, { radius: 220, color: '#fbbf24' });
        this.screenShake = Math.max(this.screenShake, 10);
        this.spawnFloatText(p.x, p.y - 54, '☀ 苍龙共鸣解放!', '#fbbf24', 18, true);
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= 240) {
            this.dealDamageToMob(m, sk.mult * skillBoost, 1.5, 1.0, { skillId });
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
                this.applyControlOrStagger(m, 'stun', 1.4, 18);
                this.dealDamageToMob(m, metVal / 100, 1.0, 0.5, { isProc: true });
              }
            });
          }
        }
        // 4. 血浪核心威能：每第 2 次核心技引爆猩红血浪并叠强固
        const bCoreVal = this.getAspectVal('aspect_blood_nova_core');
        if (bCoreVal > 0 && p.coreCastCount % 2 === 0) {
          this.gainFortify(Math.round(this.stats.maxHp * (bCoreVal / 100)));
          this.spawnEffect('blood_nova', p.x, p.y, { radius: 155, color: '#f43f5e' });
          this.mobs.slice().forEach(m => {
            if (dist(p.x, p.y, m.x, m.y) - m.radius <= 155) {
              this.applyBleed(m, Math.max(m.bleedDps || 0, this.stats.atk * 0.7), 4.0);
              this.dealDamageToMob(m, 0.85, 0.3, 0.3, { isProc: true });
            }
          });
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
            if (m.hp < m.maxHp * 0.40 || (m.staggerBrokenTimer || 0) > 0) finalMult *= 2.0;
          }
          if (isManual && m.isBoss) this.applyControlOrStagger(m, 'stun', 0, 28); // 强化节点：推进 28% 踉跄
          this.dealDamageToMob(m, finalMult, 2.0, 1.2, {
            skillId: 'ult_kaitian',
            isProc: !isManual,
            guaranteedOverpower: isManual && this.isFortified(),
          });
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

    // ========================================================
    // 珂莱塔（Carlotta）专属资源循环 / 冰晶棱镜 / 11 主动技完整管线
    // ========================================================
    getSubstanceThreshold() {
      return this.keystone === 'c_key_finale' ? 100 : 120;
    }

    gainCrystals(n) {
      if (!n || n <= 0) return;
      const sr = this.player.secondaryResources;
      sr.crystals = Math.min(this.getMaxCrystals(), (sr.crystals || 0) + n);
    }

    consumeCrystals(reqCount) {
      const sr = this.player.secondaryResources;
      const cur = sr.crystals || 0;
      const used = Math.min(cur, reqCount === 'all' ? cur : Math.max(0, reqCount));
      if (used <= 0) return 0;
      sr.crystals = cur - used;

      // 每耗 1 枚晶质转化 +20 点【灵萃】（镀色银匣护腕增幅转化效率！）
      const cuffVal = this.getSignatureUniqueVal('uniq_silver_cuff');
      const subGain = Math.round(used * 20 * (1 + cuffVal / 100));
      this.gainSubstance(subGain);

      // 威能【晶甲护体】：每次消耗晶质叠加 4~7% 最大生命屏障（上限 60%）
      const aegisVal = this.getAspectVal('c_asp_crystal_aegis');
      if (aegisVal > 0 && this.stats) {
        const cap = Math.round(this.stats.maxHp * 0.60);
        const add = Math.round(this.stats.maxHp * (aegisVal / 100) * used);
        this.player.shield = Math.min(cap, (this.player.shield || 0) + add);
      }

      // 第一秘匣 A【棱镜自动装填】：每消耗 3 枚晶质自动召唤 1 座【冰晶棱镜】
      if (this.getClassSpec(1) === 'A' && !this.isSpecSacrificed()) {
        sr.crystalSpentForPrism = (sr.crystalSpentForPrism || 0) + used;
        while (sr.crystalSpentForPrism >= 3) {
          sr.crystalSpentForPrism -= 3;
          this.fireOpalBurst(2, 1.05);
        }
      }
      return used;
    }

    fireOpalBurst(count = 2, mult = 1.05) {
      const p = this.player;
      const targets = this.mobs
        .filter(m => m.hp > 0 && dist(p.x, p.y, m.x, m.y) <= 380)
        .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))
        .slice(0, count);
      if (targets.length === 0) return;
      const overloadVal = this.getAspectVal('c_asp_opal_overload');
      const sr = p.secondaryResources || {};
      const ovMult = (overloadVal > 0 && ((sr.crystals || 0) >= 3 || sr.finaleReady)) ? (1 + overloadVal / 100) : 1.0;
      targets.forEach(m => {
        this.spawnEffect('prism_beam', p.x, p.y - 10, { tx: m.x, ty: m.y, color: '#38bdf8', width: 5.5 });
        this.spawnEffect('cryo_shatter', m.x, m.y, { radius: 46, color: '#a5f3fc' });
        if (this.getClassSpec(2) === 'A') this.applyGlacioChafe(m, 2);
        else this.applyGlacioChafe(m, 1);
        this.dealDamageToMob(m, mult * ovMult, 0.35, 0.3, { skillId: 'c_basic_courtesy', isProc: true });
      });
    }

    gainSubstance(amount) {
      if (!amount || amount <= 0) return;
      const sr = this.player.secondaryResources;
      const maxSub = this.getSubstanceThreshold();
      if (sr.finaleReady) {
        sr.substance = maxSub;
        return;
      }
      sr.substance = Math.min(maxSub, (sr.substance || 0) + amount);
      if (sr.substance >= maxSub) {
        sr.substance = 0;
        sr.finaleReady = true;
        this.reduceNonUltimateCooldowns(4.0);
        this.spawnEffect('blink_nova', this.player.x, this.player.y, { radius: 115, color: '#e11d48' });
        this.spawnFloatText(this.player.x, this.player.y - 56, '♛ 终幕就绪! (-4s全CD)', '#e11d48', 15, true);

        // 第三改装 A【终幕·晶幕齐射】：激活终幕瞬间展开 22% 晶化屏障并向 3 敌免费齐射高能冰晶穿甲弹
        if (this.getClassSpec(3) === 'A') {
          this.player.shield = Math.max(this.player.shield || 0, Math.round(this.stats.maxHp * 0.22));
          this.fireOpalBurst(3, 1.35);
        }

        // 传世暗金【镜向箔礼冠】：激活终幕时免费射 1 发 [70~110%] 死兆（ICD 4s，LHC=0）
        const crownVal = this.getSignatureUniqueVal('uniq_mirror_crown');
        if (crownVal > 0 && this.isIcdReady('mirror_crown_omen')) {
          this.setIcd('mirror_crown_omen', 4.0);
          const tgt = this.findNearestMob(this.player.x, this.player.y, 460);
          const ang = tgt ? Math.atan2(tgt.y - this.player.y, tgt.x - this.player.x) : this.player.facing;
          this.fireSniperBeam(ang, 2.2 * (crownVal / 100), '镜向死兆', true, null, true);
        }
      }
    }

    reduceNonUltimateCooldowns(sec) {
      const cds = this.player.skillCds;
      Object.keys(cds).forEach(k => {
        const sk = D.ACTIVE_SKILL_MAP[k];
        if (cds[k] > 0 && (!sk || sk.cluster !== 'ultimate')) {
          cds[k] = Math.max(0, cds[k] - sec);
        }
      });
    }

    applyDissolution(mob, dur = 4.5, spread = true) {
      if (!mob || mob.hp <= 0) return;
      mob.dissolutionTimer = Math.max(mob.dissolutionTimer || 0, dur);
      // 传世暗金【莫塔里猩红印戒】：施加解离时蔓延至周围 140 范围！
      if (spread && this.getSignatureUniqueVal('uniq_crimson_signet') > 0) {
        this.mobs.slice().forEach(o => {
          if (o.id !== mob.id && o.hp > 0 && dist(mob.x, mob.y, o.x, o.y) <= 140) {
            o.dissolutionTimer = Math.max(o.dissolutionTimer || 0, dur);
          }
        });
      }
    }

    applyGlacioChafe(mob, stacks = 1) {
      if (!mob || mob.hp <= 0 || stacks <= 0) return;
      const sr = this.player && this.player.secondaryResources;
      if (this.isCarlotta() && sr && (sr.winterWardTimer || 0) > 0) stacks *= 2;
      const maxStacks = this.keystone === 'c_key_kaleido' ? 8 : 6;
      mob.chafeTimer = Math.max(mob.chafeTimer || 0, 5.5);
      mob.chafeStacks = Math.min(maxStacks, (mob.chafeStacks || 0) + stacks);
      if (mob.chafeStacks >= maxStacks) {
        mob.chafeStacks = 0;
        this.applyDispersion(mob, 2.0, 26);
        this.spawnEffect('cryo_shatter', mob.x, mob.y, { radius: mob.radius + 45, color: '#a5f3fc' });
        this.spawnFloatText(mob.x, mob.y - mob.radius - 26, '❄ 变彩冻结!', '#a5f3fc', 14, true);
        // 威能【碎霜连环】：触发变彩冻结引爆 145 范围寒霜新星并传染 2 层霜渐
        const shatVal = this.getAspectVal('c_asp_shatter_nova');
        if (shatVal > 0 && this.isIcdReady('shatter_nova')) {
          this.setIcd('shatter_nova', 0.8);
          this.spawnEffect('dazzle_rain', mob.x, mob.y, { radius: 145, color: '#a5f3fc' });
          this.mobs.slice().forEach(o => {
            if (o.id !== mob.id && dist(mob.x, mob.y, o.x, o.y) - o.radius <= 145) {
              o.chafeTimer = Math.max(o.chafeTimer || 0, 5.5);
              o.chafeStacks = Math.min(maxStacks - 1, (o.chafeStacks || 0) + 2);
              this.dealDamageToMob(o, shatVal / 100, 0.35, 0.3, { skillId: 'c_basic_courtesy', isProc: true });
            }
          });
        }
        if (this.keystone === 'c_key_kaleido') {
          this.player.skillCds.c_core_dazzle = 0;
          this.player.skillCds.c_mast_dispersion = 0;
        }
      }
    }

    applyDispersion(mob, dur = 1.8, baseStagger = 20) {
      if (!mob || mob.hp <= 0) return;
      const lockBonus = 1 + (this.getAspectVal('c_asp_dispersion_lock') / 100);
      this.applyControlOrStagger(mob, 'dispersion', dur, Math.round(baseStagger * lockBonus));
    }

    spawnPrism(x, y) {
      if (this.isSpecSacrificed()) return;
      const map = D.MAP_BY_ID[this.currentMapId];
      const hasGown = this.getSignatureUniqueVal('uniq_crystal_gown') > 0;
      const cap = hasGown ? 5 : 3;
      const px = clamp(Number.isFinite(x) ? x : this.player.x, 48, map.width - 48);
      const py = clamp(Number.isFinite(y) ? y : this.player.y, 48, map.height - 48);
      this.prisms.push({
        x: px, y: py, timer: 14.0, atkCd: 0.25,
        angle: rand(0, Math.PI * 2), orbitOffset: rand(0, Math.PI * 2),
      });
      while (this.prisms.length > cap) this.prisms.shift();
      this.spawnEffect('cryo_shatter', px, py, { radius: 36, color: '#38bdf8' });
    }

    firePrismVolley(pr, mult = 0.72) {
      if (!pr) return;
      const targets = this.mobs
        .filter(m => m.hp > 0 && dist(pr.x, pr.y, m.x, m.y) <= 340)
        .sort((a, b) => dist(pr.x, pr.y, a.x, a.y) - dist(pr.x, pr.y, b.x, b.y))
        .slice(0, 2);
      if (targets.length === 0) return;
      const prismLaserVal = this.getAspectVal('c_asp_prism_laser');
      const laserMult = (prismLaserVal > 0 && this.prisms.length >= 2) ? (1 + prismLaserVal / 100) : 1.0;
      targets.forEach(m => {
        this.spawnEffect('prism_beam', pr.x, pr.y, { tx: m.x, ty: m.y, color: laserMult > 1 ? '#38bdf8' : '#a5f3fc', width: laserMult > 1 ? 6 : 4 });
        if (this.getClassSpec(2) === 'A') this.applyGlacioChafe(m, 2);
        this.dealDamageToMob(m, mult * laserMult, 0.35, 0.3, { skillId: 'c_basic_courtesy', isProc: true });
      });
    }

    updatePrisms(dt, map) {
      if (!this.prisms || this.prisms.length === 0) return;
      const p = this.player;
      const hasGown = this.getSignatureUniqueVal('uniq_crystal_gown') > 0;
      for (let i = this.prisms.length - 1; i >= 0; i--) {
        const pr = this.prisms[i];
        pr.timer -= dt;
        pr.angle = (pr.angle || 0) + dt * 2.4;
        if (pr.timer <= 0 || this.isSpecSacrificed()) {
          this.prisms.splice(i, 1);
          continue;
        }
        if (hasGown) {
          const a = this.time * 2.1 + (Math.PI * 2 * i) / Math.max(1, this.prisms.length);
          pr.x = clamp(p.x + Math.cos(a) * 64, 36, map.width - 36);
          pr.y = clamp(p.y + Math.sin(a) * 48 - 6, 36, map.height - 36);
        }
        pr.atkCd -= dt;
        if (!map.safe && pr.atkCd <= 0) {
          pr.atkCd = Math.max(0.42, 1.15 / (1 + this.stats.atkSpd * 0.65));
          this.firePrismVolley(pr, 0.68);
        }
      }
    }

    onCarlottaBallisticShot(angle, target, skillId) {
      const sr = this.player.secondaryResources;
      sr.ballisticCount = (sr.ballisticCount || 0) + 1;
      // 棱镜连射威能：每 3 次实弹射出追踪霜束
      const pvVal = this.getAspectVal('c_asp_prism_volley');
      if (pvVal > 0 && sr.ballisticCount % 3 === 0) {
        const mt = target || this.findNearestMob(this.player.x, this.player.y, 380);
        if (mt) {
          this.spawnEffect('prism_beam', this.player.x, this.player.y, { tx: mt.x, ty: mt.y, color: '#38bdf8' });
          this.applyGlacioChafe(mt, 1);
          this.dealDamageToMob(mt, pvVal / 100, 0.35, 0.3, { skillId, isProc: true });
        }
      }
      // 关键被动【致命优雅】：每第 4 发实弹免费追射 1 次必要性手段（LHC=0）
      if (this.keystone === 'c_key_elegance' && sr.mobilityGraceTimer > 0 && sr.ballisticCount % 4 === 0 && target && dist(this.player.x, this.player.y, target.x, target.y) > 140) {
        this.spawnEffect('cryo_shot', this.player.x, this.player.y, { tx: target.x, ty: target.y, color: '#a5f3fc', width: 5 });
        this.dealDamageToMob(target, 1.45, 0.5, 0.3, { skillId: 'c_core_necessity', isProc: true });
      }
    }

    fireSniperBeam(angle, mult, label, isProc = false, branch = null, isOmen = true) {
      const p = this.player;
      SFX.playSkill(isOmen ? 'blink' : 'kaitian');
      const len = isOmen ? 460 : 420;
      const w = isOmen ? 50 : 64;
      this.spawnEffect('sniper_beam', p.x, p.y, { angle, length: len, width: w, color: isOmen ? '#e11d48' : '#38bdf8' });
      this.screenShake = Math.max(this.screenShake, isOmen ? 7 : 8);

      const hitBeam = (ang, mMult, procFlag) => {
        const cos = Math.cos(ang), sin = Math.sin(ang);
        this.mobs.slice().forEach(m => {
          const dx = m.x - p.x, dy = m.y - p.y;
          const proj = dx * cos + dy * sin;
          const perp = Math.abs(-dx * sin + dy * cos);
          if (proj >= -20 && proj <= len + m.radius && perp <= w * 0.62 + m.radius) {
            if (isOmen && branch === 'A') {
              this.applyDissolution(m, 5.0);
              this.applyVulnerable(m, 5.0);
              if (m.isBoss) this.applyControlOrStagger(m, 'stun', 0, 8);
            }
            if (!isOmen && !procFlag && this.player.secondaryResources.finaleReady) this.applyDissolution(m, 5.0);
            const gCrit = (!isOmen && branch === 'B' && (m.dissolutionTimer > 0 || m.freezeTimer > 0)) ? 1.0 : 0;
            this.dealDamageToMob(m, mMult, 1.2, 0.8, {
              skillId: isOmen ? 'c_ult_fatal' : 'c_core_imminent',
              isProc: procFlag,
              extraCrit: gCrit,
            });
            if (!isOmen && branch === 'B' && !procFlag && (m.dissolutionTimer > 0 || m.freezeTimer > 0)) {
              let cnt = 0;
              this.mobs.slice().forEach(o => {
                if (o.id !== m.id && cnt < 2 && dist(m.x, m.y, o.x, o.y) <= 210) {
                  cnt++;
                  this.spawnEffect('prism_beam', m.x, m.y, { tx: o.x, ty: o.y, color: '#a5f3fc' });
                  this.dealDamageToMob(o, mMult * 0.55, 0.3, 0.2, { skillId: 'c_core_imminent', isProc: true });
                }
              });
            }
          }
        });
      };

      hitBeam(angle, mult, isProc);

      // 死兆双生之威能：召唤 2 道交叉晶体副弹道
      const twinVal = this.getAspectVal('c_asp_twin_omen');
      if (twinVal > 0 && !isProc) {
        const subMult = mult * (twinVal / 100);
        [-0.22, 0.22].forEach(off => {
          this.spawnEffect('sniper_beam', p.x, p.y, { angle: angle + off, length: len * 0.88, width: 24, color: '#38bdf8' });
          hitBeam(angle + off, subMult, true);
        });
      }
    }

    fireFatalFinale(angle, mult, branch, empowered) {
      const p = this.player;
      SFX.playSkill('kaitian');
      this.spawnEffect('fatal_beam', p.x, p.y, { angle, length: 500, width: 110, color: '#e11d48' });
      this.screenShake = Math.max(this.screenShake, 15);
      this.hitStop = 0.05;
      this.spawnFloatText(p.x, p.y - 58, '♛ 致死以终!', '#e11d48', 20, true);

      const cos = Math.cos(angle), sin = Math.sin(angle);
      const endX = p.x + cos * 380, endY = p.y + sin * 380;
      const gCrit = (branch === 'B' && empowered) ? 1.0 : 0;
      const bonusX = (branch === 'B' && empowered) ? 1.30 : 1.0;

      this.mobs.slice().forEach(m => {
        const dx = m.x - p.x, dy = m.y - p.y;
        const proj = dx * cos + dy * sin;
        const perp = Math.abs(-dx * sin + dy * cos);
        const inLine = proj >= -25 && proj <= 500 + m.radius && perp <= 70 + m.radius;
        const inEnd = dist(endX, endY, m.x, m.y) - m.radius <= 190;
        if (inLine || inEnd) {
          this.applyDissolution(m, 6.0);
          if (branch === 'A' && m.isBoss) this.applyControlOrStagger(m, 'stun', 0, 24);
          this.dealDamageToMob(m, mult * bonusX, 2.2, 1.2, { skillId: 'c_ult_fatal', extraCrit: gCrit });
        }
      });

      // 关键被动【寂与亡·终幕美学】：终点再爆 65% 回响晶爆
      if (this.keystone === 'c_key_finale') {
        this.pendingAftershocks.push({ kind: 'finale_echo', timer: 0.35, x: endX, y: endY, radius: 195, mult: mult * 0.65 });
      }
      // 终幕回响威能：返还 30~50% 灵萃 + 4 晶质
      const echoVal = this.getAspectVal('c_asp_finale_echo');
      if (echoVal > 0) {
        this.gainCrystals(4);
        this.gainSubstance(Math.round(this.getSubstanceThreshold() * (echoVal / 100)));
      }
      // 死与舞 6s 增伤窗
      if (this.getSignatureUniqueVal('uniq_last_dance') > 0) {
        p.secondaryResources.deathDanceBuffTimer = 6.0;
      }
    }

    castCarlottaSkill(skillId, sk, rankMult, branch, angle, target, map, inGunDance, freeDazzle) {
      const p = this.player;
      const sr = p.secondaryResources;
      const tags = this.getEffectiveSkillTags(skillId);

      // 消耗【终幕状态】的独立增伤判定（对技艺/终极生效）
      let finaleMult = 1.0;
      let consumedFinale = false;
      if (sr.finaleReady && (tags.has('artifice') || tags.has('ultimate') || skillId === 'c_core_imminent')) {
        finaleMult = 1.35 * (this.keystone === 'c_key_finale' ? 1.30 : 1.0);
        consumedFinale = true;
        sr.finaleReady = false;
      }

      // 轻盈步法：下 2 次 artifice +18%[x]
      let waltzMult = 1.0;
      if (sr.waltzArtificeCharges > 0 && tags.has('artifice')) {
        sr.waltzArtificeCharges--;
        waltzMult = 1.18;
      }

      const castMult = rankMult * finaleMult * waltzMult;

      if (skillId === 'c_basic_silent') {
        p.basicHitCount++;
        const len = sk.range;
        const tx = p.x + Math.cos(angle) * len, ty = p.y + Math.sin(angle) * len;
        this.spawnEffect('cryo_shot', p.x, p.y, { tx, ty, color: '#e8f4ff', width: 4 });
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const hits = this.mobs
          .filter(m => {
            const dx = m.x - p.x, dy = m.y - p.y;
            const proj = dx * cos + dy * sin, perp = Math.abs(-dx * sin + dy * cos);
            return proj >= 0 && proj <= len + m.radius && perp <= 24 + m.radius;
          })
          .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))
          .slice(0, 2); // 穿透首个目标最多打 2 敌
        if (hits.length > 0) {
          this.gainEnergy(sk.energyDelta + 4); // 强化节点第 2 枪回 +4 弹药
          this.gainCrystals(1);
          hits.forEach(m => {
            if (branch === 'A' && p.basicHitCount % 3 === 0) this.applyDissolution(m, 4.0);
            this.dealDamageToMob(m, sk.mult * castMult, 0.85, 0.85, { skillId, extraCrit: 0.04 });
          });
          if (branch === 'B') {
            sr.eleganceStacks = Math.min(5, (sr.eleganceStacks || 0) + 1);
            sr.eleganceTimer = 5.0;
            this.recalcStats(false);
          }
        } else {
          this.gainEnergy(Math.round(sk.energyDelta * 0.5));
        }
        this.onCarlottaBallisticShot(angle, target, skillId);
      } else if (skillId === 'c_basic_courtesy') {
        sr.airborneTimer = Math.max(sr.airborneTimer || 0, 0.25); // 滞空规避地面伤害
        let hitCount = 0;
        const hitMap = new Map();
        for (let i = 0; i < 5; i++) {
          const a = angle + (i - 2) * 0.21;
          this.projectiles.push({
            x: p.x, y: p.y, vx: Math.cos(a) * 680, vy: Math.sin(a) * 680,
            life: 0.34, radius: 14, mult: sk.mult * 0.42 * castMult, color: '#38bdf8',
            hitIds: new Set(), skillId, applyChafe: branch === 'A' ? 1 : 0, isCryo: true,
          });
        }
        // 即时近中距结算手感 + 晶质装填
        this.mobs.slice().forEach(m => {
          const d = dist(p.x, p.y, m.x, m.y) - m.radius;
          if (d <= sk.range) {
            const a = Math.atan2(m.y - p.y, m.x - p.x);
            if (Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) <= 0.55) {
              hitCount++;
              hitMap.set(m.id, (hitMap.get(m.id) || 0) + 1);
            }
          }
        });
        this.gainEnergy(sk.energyDelta);
        this.gainCrystals(hitCount >= 2 ? 2 : 1); // 强化节点多弹命中额外 +1 晶质
        if (branch === 'B' && hitCount >= 3) {
          p.shield = Math.min(Math.round(this.stats.maxHp * 0.6), (p.shield || 0) + Math.round(this.stats.maxHp * 0.05));
        }
      } else if (skillId === 'c_core_necessity') {
        const usedC = this.consumeCrystals(1);
        const cx = target ? target.x : p.x + Math.cos(angle) * 240;
        const cy = target ? target.y : p.y + Math.sin(angle) * 240;
        const extraCrit = usedC > 0 ? 0.08 : 0;
        let killed = false;
        if (branch === 'A' && usedC > 0) {
          this.spawnEffect('sniper_beam', p.x, p.y, { angle, length: 340, width: 30, color: '#a5f3fc' });
          const cos = Math.cos(angle), sin = Math.sin(angle);
          this.mobs.slice().forEach(m => {
            const dx = m.x - p.x, dy = m.y - p.y;
            const proj = dx * cos + dy * sin, perp = Math.abs(-dx * sin + dy * cos);
            if (proj >= 0 && proj <= 340 + m.radius && perp <= 28 + m.radius) {
              this.applyVulnerable(m, 4.0);
              const alive = m.hp > 0;
              this.dealDamageToMob(m, sk.mult * 1.15 * castMult, 1.0, 0.9, { skillId, extraCrit });
              if (alive && m.hp <= 0) killed = true;
            }
          });
        } else {
          this.spawnEffect('cryo_shot', p.x, p.y, { tx: cx, ty: cy, color: '#a5f3fc', width: 7 });
          this.spawnEffect('cryo_shatter', cx, cy, { radius: 78, color: '#38bdf8' });
          this.mobs.slice().forEach(m => {
            if (dist(cx, cy, m.x, m.y) - m.radius <= 78) {
              const alive = m.hp > 0;
              this.dealDamageToMob(m, sk.mult * castMult, 1.0, 0.9, { skillId, extraCrit });
              if (alive && m.hp <= 0) killed = true;
            }
          });
        }
        if (branch === 'B' && killed) {
          this.gainEnergy(10);
          sr.bulletChainBuffTimer = 2.5;
          this.recalcStats(false);
        }
        this.onCarlottaBallisticShot(angle, target, skillId);
      } else if (skillId === 'c_core_dazzle') {
        if (freeDazzle) sr.freeDazzleTimer = 0;
        const usedC = this.consumeCrystals('all');
        if (usedC >= 3) this.gainSubstance(20); // 强化节点额外 +20 灵萃
        const tx = target ? target.x : p.x + Math.cos(angle) * 165;
        const ty = target ? target.y : p.y + Math.sin(angle) * 165;
        const radius = usedC >= 6 ? 165 : 138;
        const dazzleMult = sk.mult * (1 + usedC * 0.18) * castMult;

        // 0.35s 滞空后跃免疫地面红圈！（防顶墙：近边界向地图中心偏转）
        sr.airborneTimer = Math.max(sr.airborneTimer || 0, 0.35);
        let backAng = angle + Math.PI;
        if (p.x < 100 || p.x > map.width - 100 || p.y < 100 || p.y > map.height - 100) {
          backAng = Math.atan2(map.height * 0.5 - p.y, map.width * 0.5 - p.x);
        }
        const rx = clamp(p.x + Math.cos(backAng) * 72, 42, map.width - 42);
        const ry = clamp(p.y + Math.sin(backAng) * 72, 42, map.height - 42);
        this.afterimages.push({ x: p.x, y: p.y, facing: angle, alpha: 0.65, color: '#38bdf8' });
        p.x = rx; p.y = ry;

        SFX.playSkill('fire');
        this.spawnEffect('dazzle_rain', tx, ty, { radius, color: '#38bdf8' });
        this.screenShake = Math.max(this.screenShake, 7);
        this.mobs.slice().forEach(m => {
          if (dist(tx, ty, m.x, m.y) - m.radius <= radius) {
            this.applyGlacioChafe(m, 1);
            if (branch === 'A') {
              this.applyDispersion(m, 1.8, 22);
              this.applyDissolution(m, 5.0);
            }
            this.dealDamageToMob(m, dazzleMult, 1.2, 0.9, { skillId });
          }
        });
        if (branch === 'B') {
          // 滞空霜爆：0.5s 后原地二次欧泊碎晶绽放（清爽无丑陋地面圈）
          this.pendingAftershocks.push({ kind: 'dazzle_echo', timer: 0.5, x: tx, y: ty, radius: 145, mult: 1.15 * rankMult });
        }
        // 璀璨回响威能：满 6 晶质 0.6s 二次核爆
        const echoVal = this.getAspectVal('c_asp_dazzle_echo');
        if (echoVal > 0 && usedC >= 6) {
          this.pendingAftershocks.push({ kind: 'dazzle_echo', timer: 0.6, x: tx, y: ty, radius: 165, mult: dazzleMult * (echoVal / 100) });
        }
      } else if (skillId === 'c_core_imminent') {
        if (consumedFinale && branch === 'A') {
          this.reduceNonUltimateCooldowns(4.0);
          this.spawnFloatText(p.x, p.y - 52, '✦ 限制性策略 -4sCD!', '#a5f3fc', 14, true);
        }
        if (consumedFinale) p.unstoppableTimer = Math.max(p.unstoppableTimer, 1.2);
        this.fireSniperBeam(angle, sk.mult * castMult, '末路见行', false, branch, false);
        this.onCarlottaBallisticShot(angle, target, skillId);
      } else if (skillId === 'c_mob_violence') {
        SFX.playSkill('blink');
        const startX = p.x, startY = p.y;
        const destX = clamp(target && dist(p.x, p.y, target.x, target.y) <= sk.range + 40 ? target.x - Math.cos(angle) * Math.max(30, target.radius + 14) : p.x + Math.cos(angle) * 145, 42, map.width - 42);
        const destY = clamp(target && dist(p.x, p.y, target.x, target.y) <= sk.range + 40 ? target.y - Math.sin(angle) * Math.max(30, target.radius + 14) : p.y + Math.sin(angle) * 145, 42, map.height - 42);
        for (let i = 0; i < 4; i++) {
          const frac = i / 4;
          this.afterimages.push({ x: startX + (destX - startX) * frac, y: startY + (destY - startY) * frac, facing: angle, alpha: 0.6 - i * 0.1, color: '#e11d48' });
        }
        if (p.rootTimer <= 0) { p.x = destX; p.y = destY; } // 被定身也可原地踢击不卡死！
        p.invulnTimer = Math.max(p.invulnTimer, 0.35);
        sr.mobilityGraceTimer = 4.0;
        sr.freeDazzleTimer = 3.0; // 开启 3s 0 弹药示我璀璨二段窗！
        this.gainEnergy(sk.energyDelta);
        this.gainCrystals(2);
        if (this.getSignatureUniqueVal('uniq_last_dance') > 0) sr.deathDanceBuffTimer = 6.0;
        this.onCarlottaMobilityCleanse();

        if (branch === 'A') {
          p.freezeTimer = 0; p.rootTimer = 0; p.unstoppableTimer = Math.max(p.unstoppableTimer, 2.0);
          this.pendingAftershocks.push({ kind: 'dazzle_echo', timer: 0.65, x: startX, y: startY, radius: 115, mult: 1.2 * rankMult });
        }
        this.spawnEffect('cryo_shatter', p.x, p.y, { radius: 110, color: '#e11d48' });
        let interruptedBoss = false;
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= 110) {
            if (branch === 'B' && m.isBoss && m.casting) {
              m.casting = null;
              interruptedBoss = true;
              this.applyDispersion(m, 1.8, 25);
            } else {
              this.applyDispersion(m, 1.8, 18);
            }
            this.applyDissolution(m, 4.5);
            this.dealDamageToMob(m, sk.mult * castMult, 1.0, 0.9, { skillId });
          }
        });
        if (interruptedBoss) {
          sr.crystals = 6;
          this.spawnFloatText(p.x, p.y - 54, '✦ 破绽截击! 瞬满6晶质!', '#fbbf24', 14, true);
        }
      } else if (skillId === 'c_mob_waltz') {
        SFX.playSkill('blink');
        let slideAng = angle + Math.PI * 0.5;
        if (p.x < 100 || p.x > map.width - 100 || p.y < 100 || p.y > map.height - 100) {
          slideAng = Math.atan2(map.height * 0.5 - p.y, map.width * 0.5 - p.x);
        }
        const sx = p.x, sy = p.y;
        const dx = clamp(p.x + Math.cos(slideAng) * 145, 42, map.width - 42);
        const dy = clamp(p.y + Math.sin(slideAng) * 145, 42, map.height - 42);
        for (let i = 0; i < 4; i++) {
          const frac = i / 4;
          this.afterimages.push({ x: sx + (dx - sx) * frac, y: sy + (dy - sy) * frac, facing: angle, alpha: 0.58 - i * 0.1, color: '#a5f3fc' });
        }
        p.x = dx; p.y = dy;
        p.freezeTimer = 0; p.rootTimer = 0;
        p.invulnTimer = Math.max(p.invulnTimer, 0.35);
        p.shield = Math.max(p.shield || 0, Math.round(this.stats.maxHp * 0.35));
        sr.mobilityGraceTimer = 4.0;
        this.gainEnergy(sk.energyDelta);
        this.gainCrystals(1);
        this.onCarlottaMobilityCleanse();
        this.spawnEffect('shield_pulse', p.x, p.y, { radius: 85, color: '#a5f3fc' });

        if (branch === 'A') {
          this.mobs.filter(m => dist(p.x, p.y, m.x, m.y) <= 280).slice(0, 4).forEach(m => {
            this.spawnEffect('cryo_shot', p.x, p.y, { tx: m.x, ty: m.y, color: '#a5f3fc', width: 5 });
            this.applyVulnerable(m, 4.0);
            this.dealDamageToMob(m, sk.mult * castMult, 0.5, 0.4, { skillId });
          });
        } else if (branch === 'B') {
          sr.waltzArtificeCharges = 2;
          this.recalcStats(false);
        }
      } else if (skillId === 'c_mast_dispersion') {
        // 原版变奏【入冬叹调·晶簇引爆】：零站桩！瞬射三枚欧泊晶楔 + 直补 3 晶质与 30 灵萃 + 引爆视野内所有解离/霜渐目标！
        SFX.playSkill('halfmoon');
        const tx = target ? target.x : p.x + Math.cos(angle) * 190;
        const ty = target ? target.y : p.y + Math.sin(angle) * 190;
        this.gainEnergy(sk.energyDelta);
        this.gainCrystals(3);
        this.gainSubstance(30);
        if (this.getAspectVal('c_asp_winter_ward') > 0) sr.winterWardTimer = 5.0;
        if (branch === 'B') {
          if (p.skillCds.c_mob_violence > 0) p.skillCds.c_mob_violence *= 0.6;
          sr.winterDiscountTimer = 4.0;
        }
        for (let k = -1; k <= 1; k++) {
          const a = angle + k * 0.22;
          const bx = p.x + Math.cos(a) * 210, by = p.y + Math.sin(a) * 210;
          this.spawnEffect('cryo_shot', p.x, p.y - 8, { tx: bx, ty: by, color: k === 0 ? '#e11d48' : '#38bdf8', width: 7 });
        }
        this.spawnEffect('dazzle_rain', tx, ty, { radius: 190, color: '#38bdf8' });
        this.screenShake = Math.max(this.screenShake, 8);
        this.spawnFloatText(p.x, p.y - 52, '❄ 入冬叹调·晶簇引爆!', '#38bdf8', 15, true);
        let detonateCnt = 0;
        this.mobs.slice().forEach(m => {
          const dT = dist(tx, ty, m.x, m.y) - m.radius;
          const dP = dist(p.x, p.y, m.x, m.y);
          const hasMark = (m.dissolutionTimer > 0) || ((m.chafeStacks || 0) > 0);
          if (dT <= 190) {
            if (branch === 'A') {
              this.applyDissolution(m, 5.0);
              if (!m.isBoss && dT > 26) {
                const pullAng = Math.atan2(ty - m.y, tx - m.x);
                m.x = clamp(m.x + Math.cos(pullAng) * 62, 40, map.width - 40);
                m.y = clamp(m.y + Math.sin(pullAng) * 62, 40, map.height - 40);
              } else if (m.isBoss) {
                this.applyDispersion(m, 0.1, 18);
              }
            }
            this.applyGlacioChafe(m, 2);
            this.dealDamageToMob(m, sk.mult * castMult, 1.0, 0.85, { skillId });
          } else if (hasMark && dP <= 380 && detonateCnt < 8) {
            detonateCnt++;
            this.spawnEffect('cryo_shatter', m.x, m.y, { radius: 72, color: '#e11d48' });
            this.dealDamageToMob(m, sk.mult * 0.85 * castMult, 0.5, 0.4, { skillId, isProc: true });
          }
        });
      } else if (skillId === 'c_mast_closing') {
        SFX.playSkill('blink');
        // 强制优先锁定红名 Boss > 词缀精英 > 最近目标
        const bestTgt = this.mobs.find(m => m.isBoss && dist(p.x, p.y, m.x, m.y) <= 460)
          || this.mobs.find(m => m.isElite && dist(p.x, p.y, m.x, m.y) <= 440)
          || target;
        this.gainEnergy(sk.energyDelta);
        if (bestTgt) {
          sr.markedMobId = bestTgt.id;
          sr.markedTimer = 6.0;
          sr.markedCritCount = 0;
          this.applyDissolution(bestTgt, 6.0);
          this.spawnEffect('cryo_shot', p.x, p.y, { tx: bestTgt.x, ty: bestTgt.y, color: '#f43f5e', width: 6 });
          this.spawnFloatText(bestTgt.x, bestTgt.y - bestTgt.radius - 26, '🎯 处决焦点锁定!', '#f43f5e', 14, true);
          this.dealDamageToMob(bestTgt, sk.mult * castMult, 1.0, 0.8, { skillId });
        }
      } else if (skillId === 'c_ult_fatal') {
        const hasCrown = this.getSignatureUniqueVal('uniq_mirror_crown') > 0;
        if (!inGunDance) {
          // 开幕！播放电影级 16:9 大招 Cut-in 横幅 + 进入 8 秒【枪花轮舞】！
          const totalOmens = hasCrown ? 2 : 4;
          sr.gunDanceMax = totalOmens;
          sr.gunDanceShots = totalOmens + 1; // 前 N 发死兆 + 最后 1 发致死以终
          sr.gunDanceTimer = 8.0;
          sr.gunDanceShotCd = 0.22;
          sr.gunDanceEmpowered = consumedFinale;
          p.unstoppableTimer = Math.max(p.unstoppableTimer, 8.0);
          p.shield = Math.max(p.shield || 0, Math.round(this.stats.maxHp * 0.35));
          this.ultCutin = {
            timer: 0.95, duration: 0.95, classId: 'carlotta',
            title: '新浪潮时代 · 致死以终', sub: '「艺术，即是致死的优雅。」',
            img: 'assets/carlotta_ult_cutin.jpg',
          };
          this.screenShake = Math.max(this.screenShake, 10);
          this.spawnFloatText(p.x, p.y - 58, '♛ 新浪潮时代 · 枪花轮舞!', '#e11d48', 18, true);
          // 开幕即射第 1 发死兆，爽感零延迟！
          sr.gunDanceShots--;
          const shotMult = sk.mult * (hasCrown ? 2.5 : 1.0) * (branch === 'B' && sr.gunDanceEmpowered ? 1.30 : 1.0) * castMult;
          this.fireSniperBeam(angle, shotMult, '死兆', false, branch, true);
        } else {
          sr.gunDanceShots--;
          if (sr.gunDanceShots > 0) {
            const shotMult = sk.mult * (hasCrown ? 2.5 : 1.0) * (branch === 'B' && sr.gunDanceEmpowered ? 1.30 : 1.0) * rankMult;
            this.fireSniperBeam(angle, shotMult, '死兆', false, branch, true);
          } else {
            sr.gunDanceTimer = 0;
            this.fireFatalFinale(angle, sk.mult * 2.25 * rankMult, branch, sr.gunDanceEmpowered);
            sr.gunDanceEmpowered = false;
          }
        }
      } else if (skillId === 'c_ult_curtain') {
        // 原版延奏【致辞·红绒终幕曲】：跃空脱手 10 发追踪红蓝欧泊穿甲弹 + 终结绯红冰晶核爆（零站桩、不抢菲比镜环！）
        SFX.playSkill('kaitian');
        sr.airborneTimer = Math.max(sr.airborneTimer || 0, 0.55);
        p.unstoppableTimer = Math.max(p.unstoppableTimer, 2.0);
        this.screenShake = Math.max(this.screenShake, 10);
        this.spawnFloatText(p.x, p.y - 58, '🌹 致辞·红绒终幕曲!', '#e11d48', 18, true);
        this.spawnEffect('blink_nova', p.x, p.y, { radius: 150, color: '#e11d48' });
        if (branch === 'A') {
          this.mobs.slice().forEach(m => {
            if (dist(p.x, p.y, m.x, m.y) <= 360) this.applyDispersion(m, 2.5, 35);
          });
        }
        // 排程 10 发高速追踪欧泊晶弹（每 0.12s 一发）+ 第 1.35s 终结绯红核爆！
        for (let k = 0; k < 10; k++) {
          this.pendingAftershocks.push({
            kind: 'curtain_salvo', timer: 0.05 + k * 0.11,
            mult: sk.mult * 0.42 * castMult, branch,
          });
        }
        const tx = target ? target.x : p.x + Math.cos(angle) * 200;
        const ty = target ? target.y : p.y + Math.sin(angle) * 200;
        this.pendingAftershocks.push({
          kind: 'curtain_finale', timer: 1.28, x: tx, y: ty,
          radius: 310, mult: sk.mult * 2.55 * castMult, branch,
        });
        const echoVal = this.getAspectVal('c_asp_finale_echo');
        if (echoVal > 0) {
          this.gainCrystals(4);
          this.gainSubstance(Math.round(this.getSubstanceThreshold() * (echoVal / 100)));
        }
      }

      return true;
    }

    onCarlottaMobilityCleanse() {
      // 冷静后撤威能：清除身周 180 内一枚精英危险圈
      if (this.getAspectVal('c_asp_calm_retreat') > 0 && this.hazards.length > 0) {
        const idx = this.hazards.findIndex(h => dist(this.player.x, this.player.y, h.x, h.y) <= 180 + h.radius);
        if (idx !== -1) {
          const h = this.hazards.splice(idx, 1)[0];
          this.spawnEffect('cryo_shatter', h.x, h.y, { radius: 48, color: '#4ade80' });
          this.spawnFloatText(h.x, h.y - 18, '✦ 净化危险圈!', '#4ade80', 12, true);
        }
      }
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
      const p = this.player;
      const isDragon = !!opts.isDragon;
      const isProc = !!opts.isProc;
      const isDot = !!opts.isDot;
      const skillId = opts.skillId || null;
      const extraCrit = opts.extraCrit || 0;
      const tags = skillId ? this.getEffectiveSkillTags(skillId) : new Set();
      if (isDragon) tags.add('dragon');

      const pen = this.getLevelPenalty(mob.lv);

      // 珂莱塔职业额外暴击与解离破甲计算
      const sr = p.secondaryResources || {};
      let classExtraCrit = 0;
      let ignoreDef = opts.ignoreDefPct || 0;
      if (mob.dissolutionTimer > 0) {
        const dissIgnore = (this.isCarlotta() && this.getClassSpec(2) === 'B') ? 0.28 : 0.18;
        ignoreDef = Math.max(ignoreDef, dissIgnore);
      }
      if (this.isCarlotta() && this.getClassSpec(1) === 'B' && tags.has('ballistic')) {
        classExtraCrit += 0.10;
      }

      // D4 铁律：DoT 本体永不直接暴击或压制
      const isCrit = !isDot && (Math.random() < Math.min(1, st.critRate + extraCrit + classExtraCrit));
      const isVuln = mob.vulnTimer > 0;
      const overlordForceOp = tags.has('core') && (p._castOverlordStacks || 0) >= 8 && this.getSignatureUniqueVal('uniq_overlord_bracer') > 0;
      const isOverpower = !isDot && !isProc && (!!opts.guaranteedOverpower || overlordForceOp || Math.random() < 0.03);

      // 1. D4 S11 平滑渐近护甲减伤曲线（取代线性减法）
      const defRatio = this.calcArmorMitigation(mob.def, mob.lv, ignoreDef);

      // 2. D4 2.0+ 单一大加算池 [+]（汇聚技能增伤/状态伤/对Boss伤/额外暴伤/压制生命+强固双增益）
      let additivePool = 1.0;
      if (tags.size > 0 && !tags.has('basic')) additivePool += st.skillDmg;
      if (mob.isBoss || mob.isElite) additivePool += st.bossDmgPct;
      if (isVuln || mob.bleedTimer > 0 || mob.shockTimer > 0 || mob.dissolutionTimer > 0 || (mob.chafeStacks || 0) > 0) additivePool += st.statusDmg;
      if (tags.has('dragon')) additivePool += st.dragonPct;
      if (isCrit) {
        additivePool += st.bonusCritDmgAdditive;
        if (this.isCarlotta() && sr.markedMobId === mob.id && sr.markedTimer > 0) additivePool += 0.45;
      }
      if (isOverpower) {
        const baseHp = Math.max(1, st.baseHpAtLv || 250);
        const bonusLifeRatio = Math.max(0, (p.hp - baseHp) / baseHp);
        const fortifyRatio = Math.max(0, (p.fortify || 0) / baseHp);
        additivePool += (st.overpowerDmg || 0) + (bonusLifeRatio + fortifyRatio) * 1.1;
      }

      // 3. 固定基础独立乘区 + 稀缺机制独立乘区 Π(1 + [x]_i)
      let multX = 1.0;
      if (isCrit) multX *= 1.50;
      if (isVuln) multX *= 1.25;
      if (isOverpower) multX *= 1.50;
      if ((mob.staggerBrokenTimer || 0) > 0) multX *= 1.30; // Boss 共振失谐倒地破防独立乘区！
      // 全职业通用威能独立乘区（御能大师 / 蓄势待发 / 傲慢屏障 / 心静如水）
      const edgeVal = this.getAspectVal('u_asp_edgemaster');
      if (edgeVal > 0 && !isProc) multX *= (1 + (edgeVal / 100) * clamp(p.energy / this.getMaxEnergy(), 0, 1));
      const expVal = this.getAspectVal('u_asp_expectant');
      if (expVal > 0 && tags.has('core') && (p._castExpectantStacks || 0) > 0) multX *= (1 + Math.min(expVal / 100, p._castExpectantStacks * 0.12));
      const concVal = this.getAspectVal('u_asp_conceited');
      if (concVal > 0 && p.shield > 0) multX *= (1 + concVal / 100);
      const calmVal = this.getAspectVal('u_asp_inner_calm');
      if (calmVal > 0 && ((sr.standStillTime || 0) > 0 || (sr.innerCalmGrace || 0) > 0)) {
        multX *= (1 + Math.min(calmVal / 100, (sr.standStillTime || 0) * 0.08));
      }

      if (this.isCarlotta()) {
        if (this.getClassSpec(2) === 'B' && isCrit && mob.dissolutionTimer > 0) multX *= 1.15;
        if (this.getClassSpec(3) === 'B' && (tags.has('artifice') || tags.has('ultimate')) && (mob.hp < mob.maxHp * 0.40 || (mob.staggerBrokenTimer || 0) > 0)) multX *= 1.30;
        const pierceArt = this.getAspectVal('c_asp_pierce_art');
        if (pierceArt > 0 && tags.has('artifice') && mob.dissolutionTimer > 0 && isVuln) multX *= (1 + pierceArt / 100);
        const closingExec = this.getAspectVal('c_asp_closing_exec');
        if (closingExec > 0 && tags.has('ultimate') && (mob.hp < mob.maxHp * 0.45 || (mob.staggerBrokenTimer || 0) > 0)) multX *= (1 + closingExec / 100);
        const opalOverload = this.getAspectVal('c_asp_opal_overload');
        if (opalOverload > 0 && tags.has('crystal') && ((sr.crystals || 0) >= 3 || sr.finaleReady)) multX *= (1 + opalOverload / 100);
        const lastDance = this.getSignatureUniqueVal('uniq_last_dance');
        if (lastDance > 0 && tags.has('artifice') && (sr.deathDanceBuffTimer || 0) > 0) multX *= (1 + lastDance / 100);
        const crimSignet = this.getSignatureUniqueVal('uniq_crimson_signet');
        if (crimSignet > 0 && isCrit && mob.dissolutionTimer > 0 && (mob.chafeStacks || 0) > 0) multX *= (1 + crimSignet / 100);
        if (this.keystone === 'c_key_elegance' && tags.has('ballistic') && (sr.mobilityGraceTimer || 0) > 0 && dist(p.x, p.y, mob.x, mob.y) > 140) multX *= 1.28;
      } else {
        if (this.getClassSpec(1) === 'B' && (tags.has('core') || tags.has('star'))) multX *= 1.18;
        if (this.getClassSpec(3) === 'B' && this.isFortified() && p.hp >= st.maxHp * 0.80) multX *= 1.16;
        const dragonCrown = this.getSignatureUniqueVal('uniq_dragon_crown');
        if (dragonCrown > 0 && (this.dragon.active || this.isDragonSacrificed())) multX *= (1 + dragonCrown / 100);
        const starPend = this.getSignatureUniqueVal('uniq_star_pendant');
        if (starPend > 0 && (skillId === 'ult_kaitian' || skillId === 'core_fire')) {
          this.applyVulnerable(mob, 5.0);
          if (mob.hp < mob.maxHp * 0.45 || (mob.staggerBrokenTimer || 0) > 0) multX *= (1 + starPend / 100);
        }
        const ovBracer = this.getSignatureUniqueVal('uniq_overlord_bracer');
        if (ovBracer > 0 && tags.has('core') && (p._castOverlordStacks || 0) > 0) multX *= (1 + p._castOverlordStacks * (ovBracer / 100));
      }

      const rawDmg = st.atk * atkMult * defRatio * additivePool * multX * rand(0.92, 1.08);
      const cutDmg = Math.round(st.cutDmg * cutMult * (isDragon ? 0.5 : 1.0));
      const totalDmg = Math.max(1, Math.round((rawDmg + cutDmg) * pen.dmgDealtMult));

      if (mob.shield > 0) {
        const ab = Math.min(mob.shield, totalDmg);
        mob.shield -= ab;
        mob.hp -= (totalDmg - ab);
      } else {
        mob.hp -= totalDmg;
      }
      mob.hitFlash = 0.14;
      // 实时命中打击粒子反馈（欧泊冰晶/绯红星火/苍金剑花）
      if (this.particles && this.particles.length < 220) {
        const pCol = this.isCarlotta() ? (isCrit ? '#e11d48' : '#7dd3fc') : (isCrit ? '#fbbf24' : '#5eead4');
        this.spawnParticles(mob.x, mob.y - mob.radius * 0.35, isCrit ? 7 : 4, {
          color: pCol, altColor: '#ffffff', speed: isCrit ? 155 : 105, size: isCrit ? 4.8 : 3.4,
          life: isCrit ? 0.42 : 0.30, shape: 'diamond',
        });
      }

      if (!isDragon && !isProc) SFX.playSlash(isCrit || isOverpower);

      // D4 规范飘字颜色：暴击+压制=炽橙、纯压制=浅蓝、易伤=紫、暴击=金
      const color = pen.suppressed ? '#94a3b8'
        : (isCrit && isOverpower ? '#f97316'
        : (isOverpower ? '#38bdf8'
        : (isDragon ? '#5eead4'
        : (isVuln ? '#c084fc'
        : (isCrit ? '#fbbf24' : '#f8fafc')))));
      const prefix = pen.suppressed ? '压制 '
        : (isCrit && isOverpower ? '暴压 '
        : (isOverpower ? '压制 '
        : (isCrit ? '暴击 ' : '')));
      const fontSize = (isCrit && isOverpower) ? 20 : ((isCrit || isOverpower) ? 18 : 13);
      this.spawnFloatText(mob.x + rand(-16, 16), mob.y - mob.radius - 10, prefix + totalDmg.toLocaleString(), color, fontSize, isCrit || isOverpower);

      // 吸血 + 献祭·霸体强固叠强固
      const heal = Math.round(totalDmg * st.lifesteal * lifestealMult);
      if (heal > 0 && p.hp < st.maxHp) {
        p.hp = Math.min(st.maxHp, p.hp + heal);
      }
      if (!isProc && !this.isCarlotta() && this.getClassSpec(3) === 'B') {
        this.gainFortify(Math.round(st.maxHp * 0.025));
      }

      // 机制联动触发（统一经由 D4 幸运一击 rollLuckyHit，且 isProc 强制隔绝死循环）
      if (!isProc && mob.hp > 0) {
        // 全职业通用命中联动：违抗铁壁 / 极速暴走 / 灾厄传染
        if (this.getAspectVal('u_asp_disobedience') > 0) {
          const prev = sr.disobedienceStacks || 0;
          sr.disobedienceStacks = Math.min(12, prev + 1);
          sr.disobedienceTimer = 4.0;
          if (sr.disobedienceStacks !== prev) this.recalcStats(false);
        }
        if (isCrit && tags.has('core') && this.getAspectVal('u_asp_accelerating') > 0) {
          const wasOff = (sr.accelTimer || 0) <= 0;
          sr.accelTimer = 5.0;
          if (wasOff) this.recalcStats(false);
        }
        const miseryVal = this.getAspectVal('u_asp_shared_misery');
        if (miseryVal > 0 && this.isIcdReady('shared_misery') && (mob.vulnTimer > 0 || mob.bleedTimer > 0 || mob.shockTimer > 0 || mob.dissolutionTimer > 0 || (mob.chafeStacks || 0) > 0) && this.rollLuckyHit(skillId, miseryVal / 100, isProc)) {
          this.setIcd('shared_misery', 1.5);
          this.spawnEffect('blink_nova', mob.x, mob.y, { radius: 165, color: '#c084fc' });
          this.mobs.slice().forEach(o => {
            if (o.id !== mob.id && o.hp > 0 && dist(mob.x, mob.y, o.x, o.y) <= 165) {
              if (mob.vulnTimer > 0) this.applyVulnerable(o, 4.0);
              if (mob.bleedTimer > 0) this.applyBleed(o, mob.bleedDps || st.atk * 0.5, 4.0);
              if (mob.shockTimer > 0) this.applyShock(o, 4.0);
              if (mob.dissolutionTimer > 0) this.applyDissolution(o, 4.0, false);
              if ((mob.chafeStacks || 0) > 0) o.chafeStacks = Math.min(5, (o.chafeStacks || 0) + 1);
            }
          });
        }

        // 漂泊战神新增威能/传世暗金联动：压制震地 / 龙魂共鸣 / 苍渊鸣雷古剑
        if (!this.isCarlotta()) {
          const opQuake = this.getAspectVal('aspect_overpower_quake');
          if (isOverpower && opQuake > 0) {
            this.spawnEffect('meteor_blast', mob.x, mob.y, { radius: 155, color: '#f97316' });
            this.mobs.slice().forEach(o => {
              if (dist(mob.x, mob.y, o.x, o.y) - o.radius <= 155) {
                this.applyControlOrStagger(o, 'stun', 1.5, 16);
                this.dealDamageToMob(o, opQuake / 100, 0.4, 0.3, { isProc: true });
              }
            });
          }
          const drFrenzy = this.getAspectVal('aspect_dragon_frenzy');
          if (isCrit && drFrenzy > 0 && (this.dragon.active || p.overdriveTimer > 0) && this.isIcdReady('dragon_frenzy')) {
            this.setIcd('dragon_frenzy', 0.5);
            this.gainEnergy(drFrenzy);
            if (p.dragonBuffTimer > 0) p.dragonBuffTimer = Math.min(10, p.dragonBuffTimer + 0.35);
          }
          const thBlade = this.getSignatureUniqueVal('uniq_thunder_blade');
          if (isCrit && thBlade > 0 && mob.shockTimer > 0 && this.isIcdReady('thunder_blade')) {
            this.setIcd('thunder_blade', 1.2);
            this.spawnEffect('sky_thunder', mob.x, mob.y, { radius: 120, color: '#38bdf8' });
            this.mobs.slice().forEach(o => {
              if (dist(mob.x, mob.y, o.x, o.y) - o.radius <= 120) {
                this.dealDamageToMob(o, thBlade / 100, 0.4, 0.3, { isProc: true });
              }
            });
          }
        }

        // 珂莱塔专属命中联动（无限弹匣 / 歌剧安可 / 碎镜万华 / 镜向标记冰矛）
        if (this.isCarlotta()) {
          const encoreVal = this.getAspectVal('c_asp_opera_encore');
          if (isCrit && encoreVal > 0 && (skillId === 'c_core_imminent' || skillId === 'c_core_dazzle') && this.isIcdReady('opera_encore') && Math.random() < encoreVal / 100) {
            this.setIcd('opera_encore', 1.2);
            this.gainCrystals(1);
            this.gainSubstance(15);
            this.spawnFloatText(p.x, p.y - 46, '🎭 歌剧安可 +1晶质', '#e11d48', 12, true);
          }
          const endlessVal = this.getAspectVal('c_asp_endless_mag');
          if (endlessVal > 0 && tags.has('artifice') && mob.dissolutionTimer > 0 && this.rollLuckyHit(skillId, 0.25, isProc)) {
            this.gainEnergy(endlessVal);
            this.gainCrystals(2);
            this.spawnFloatText(p.x, p.y - 44, `✦ 无限弹匣 +${endlessVal}弹`, '#38bdf8', 12, false);
          }
          if (isCrit && tags.has('crystal') && this.keystone === 'c_key_kaleido') {
            let cnt = 0;
            this.mobs.slice().forEach(o => {
              if (o.id !== mob.id && cnt < 3 && dist(mob.x, mob.y, o.x, o.y) <= 175) {
                cnt++;
                this.spawnEffect('prism_beam', mob.x, mob.y, { tx: o.x, ty: o.y, color: '#a5f3fc' });
                this.applyGlacioChafe(o, 1);
                this.dealDamageToMob(o, 0.55, 0.2, 0.2, { skillId, isProc: true });
              }
            });
          }
          if (isCrit && sr.markedMobId === mob.id && sr.markedTimer > 0 && this.getSkillBranch('c_mast_closing') === 'A') {
            sr.markedCritCount = (sr.markedCritCount || 0) + 1;
            if (sr.markedCritCount % 3 === 0) {
              this.spawnEffect('cryo_shatter', mob.x, mob.y, { radius: 72, color: '#f43f5e' });
              this.mobs.slice().forEach(o => {
                if (dist(mob.x, mob.y, o.x, o.y) - o.radius <= 72) {
                  this.dealDamageToMob(o, 1.15, 0.3, 0.2, { skillId: 'c_mast_closing', isProc: true });
                }
              });
            }
          }
        }
        // 感电 + 暴击 -> 苍雷超载关键被动
        if (isCrit && mob.shockTimer > 0) {
          if (this.keystone === 'key_thunder_lord') {
            this.reduceAllCooldowns(0.65);
            this.spawnEffect('sky_thunder', mob.x, mob.y, { radius: 95, color: '#38bdf8' });
            this.mobs.slice().forEach(o => {
              if (dist(mob.x, mob.y, o.x, o.y) - o.radius <= 95) this.dealDamageToMob(o, 1.15, 0.3, 0.3, { isProc: true, isDragon: true });
            });
          }
        }
        // 九霄连锁暗金威能（经由幸运一击归一化）
        const chainVal = this.getAspectVal('aspect_chain_arc');
        if (chainVal > 0 && mob.shockTimer > 0 && this.rollLuckyHit(skillId, 0.65, isProc)) {
          this.triggerChainLightning(mob, chainVal / 100);
          this.reduceAllCooldowns(0.35);
        }
        // 血爆连锁暗金威能（ICD 1.2s）
        const bleedDetVal = this.getAspectVal('aspect_bleed_detonate');
        if (bleedDetVal > 0 && isCrit && mob.bleedTimer > 0 && p.bleedDetonateCd <= 0) {
          p.bleedDetonateCd = 1.2;
          this.spawnEffect('blood_nova', mob.x, mob.y, { radius: 145, color: '#f43f5e' });
          this.mobs.slice().forEach(o => {
            if (dist(mob.x, mob.y, o.x, o.y) - o.radius <= 145) {
              this.applyBleed(o, mob.bleedDps, 4.0);
              this.dealDamageToMob(o, bleedDetVal / 100, 0.4, 0.4, { isProc: true });
            }
          });
        }
        // 麻痹戒效（经由幸运一击归一化 + Boss 转踉跄）
        if (this.hasSpecialEffect('paralyze') && this.rollLuckyHit(skillId, 0.28, isProc)) {
          this.applyControlOrStagger(mob, 'stun', 1.5, 14);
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

      // 威能【碎霜连环】：击杀带霜渐敌人引爆寒霜新星
      if (this.isCarlotta() && (mob.chafeStacks || 0) > 0) {
        const shatVal = this.getAspectVal('c_asp_shatter_nova');
        if (shatVal > 0 && this.isIcdReady('shatter_nova')) {
          this.setIcd('shatter_nova', 0.8);
          this.spawnEffect('cryo_shatter', mob.x, mob.y, { radius: 145, color: '#a5f3fc' });
          this.mobs.slice().forEach(o => {
            if (dist(mob.x, mob.y, o.x, o.y) - o.radius <= 145) {
              o.chafeTimer = Math.max(o.chafeTimer || 0, 5.5);
              o.chafeStacks = Math.min(5, (o.chafeStacks || 0) + 2);
              this.dealDamageToMob(o, shatVal / 100, 0.3, 0.25, { skillId: 'c_basic_courtesy', isProc: true });
            }
          });
        }
      }

      // 珂莱塔【致辞·霜晶狙镜 B 连锁悬赏】：标记死亡自动传染并返还 50% CD
      if (this.isCarlotta() && p.secondaryResources && p.secondaryResources.markedMobId === mob.id && this.getSkillBranch('c_mast_closing') === 'B') {
        if (p.skillCds.c_mast_closing > 0) p.skillCds.c_mast_closing *= 0.5;
        const nextTgt = this.findNearestMob(mob.x, mob.y, 420);
        if (nextTgt) {
          p.secondaryResources.markedMobId = nextTgt.id;
          p.secondaryResources.markedTimer = 6.0;
          this.applyDissolution(nextTgt, 5.0);
          this.spawnFloatText(nextTgt.x, nextTgt.y - nextTgt.radius - 20, '🎯 连锁悬赏!', '#f43f5e', 13, true);
        } else {
          p.secondaryResources.markedMobId = null;
          p.secondaryResources.markedTimer = 0;
        }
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
        this.spawnFloatText(drop.x, drop.y - 12, `+${drop.data.amount} 调谐器`, '#5eead4', 11, false);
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
      p.x = destX; p.y = destY;
      p.dashCd = (this.isCarlotta() && this.getAspectVal('c_asp_gun_waltz') > 0) ? 1.4 : 2.0;
      p.invulnTimer = 0.35; p.rootTimer = 0;
      const thStepVal = this.getAspectVal('aspect_thunder_step');
      if (thStepVal > 0) this.triggerThunderStep(startX, startY, destX, destY, thStepVal / 100);
      if (this.getAspectVal('u_asp_ghostwalker') > 0) {
        p.secondaryResources.ghostTimer = 4.0;
        this.recalcStats(false);
        this.mobs.slice().forEach(m => {
          if (dist(p.x, p.y, m.x, m.y) - m.radius <= 115) {
            this.applyVulnerable(m, 4.0);
            if (!m.isBoss) {
              const away = Math.atan2(m.y - p.y, m.x - p.x);
              m.x += Math.cos(away) * 48; m.y += Math.sin(away) * 48;
            }
          }
        });
      }
      if (this.isCarlotta()) {
        const sr = p.secondaryResources;
        sr.mobilityGraceTimer = 4.0;
        if (this.getAspectVal('c_asp_gun_waltz') > 0) this.gainCrystals(1);
        this.onCarlottaMobilityCleanse();
      }
      SFX.playSkill('blink');
      return true;
    }

    triggerThunderStep(sx, sy, ex, ey, mult) {
      for (let i = 0; i < 3; i++) {
        const frac = (i + 0.5) / 3;
        const tx = sx + (ex - sx) * frac, ty = sy + (ey - sy) * frac;
        this.spawnEffect('sky_thunder', tx, ty, { radius: 85, color: '#38bdf8' });
        this.mobs.slice().forEach(m => {
          if (dist(tx, ty, m.x, m.y) - m.radius <= 85) {
            this.applyShock(m, 4.5);
            this.dealDamageToMob(m, mult, 0.3, 0.3, { isProc: true });
          }
        });
      }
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

      // 通用 ICD 递减与强固脱战衰减
      if (p.icds) {
        Object.keys(p.icds).forEach(k => { if (p.icds[k] > 0) p.icds[k] = Math.max(0, p.icds[k] - dt); });
      }
      if (this.ultCutin) {
        this.ultCutin.timer -= dt;
        if (this.ultCutin.timer <= 0) this.ultCutin = null;
      }
      if (p.secondaryResources) {
        const sr = p.secondaryResources;
        if (sr.gunDanceShotCd > 0) sr.gunDanceShotCd = Math.max(0, sr.gunDanceShotCd - dt);
        if (sr.gunDanceTimer > 0) {
          sr.gunDanceTimer = Math.max(0, sr.gunDanceTimer - dt);
          if (sr.gunDanceTimer === 0) { sr.gunDanceShots = 0; sr.gunDanceEmpowered = false; this.recalcStats(false); }
        }
        if (sr.freeDazzleTimer > 0) sr.freeDazzleTimer = Math.max(0, sr.freeDazzleTimer - dt);
        if (sr.airborneTimer > 0) sr.airborneTimer = Math.max(0, sr.airborneTimer - dt);
        if (sr.eleganceTimer > 0) {
          sr.eleganceTimer = Math.max(0, sr.eleganceTimer - dt);
          if (sr.eleganceTimer === 0 && sr.eleganceStacks > 0) { sr.eleganceStacks = 0; this.recalcStats(false); }
        }
        if (sr.mobilityGraceTimer > 0) {
          sr.mobilityGraceTimer = Math.max(0, sr.mobilityGraceTimer - dt);
          if (sr.mobilityGraceTimer === 0) this.recalcStats(false);
        }
        if (sr.deathDanceBuffTimer > 0) sr.deathDanceBuffTimer = Math.max(0, sr.deathDanceBuffTimer - dt);
        if (sr.bulletChainBuffTimer > 0) {
          sr.bulletChainBuffTimer = Math.max(0, sr.bulletChainBuffTimer - dt);
          if (sr.bulletChainBuffTimer === 0) this.recalcStats(false);
        }
        if (sr.winterDiscountTimer > 0) sr.winterDiscountTimer = Math.max(0, sr.winterDiscountTimer - dt);
        if (sr.winterWardTimer > 0) sr.winterWardTimer = Math.max(0, sr.winterWardTimer - dt);
        if (sr.markedTimer > 0) {
          sr.markedTimer = Math.max(0, sr.markedTimer - dt);
          const gmVal = this.getAspectVal('c_asp_glacio_mark');
          if (gmVal > 0 && sr.markedMobId && !map.safe) {
            sr.glacioMarkTick = (sr.glacioMarkTick || 0) - dt;
            if (sr.glacioMarkTick <= 0) {
              sr.glacioMarkTick = 0.85;
              const mk = this.getMobById(sr.markedMobId);
              if (mk && mk.hp > 0) {
                this.spawnEffect('cryo_shatter', mk.x, mk.y, { radius: 68, color: '#f43f5e' });
                this.applyGlacioChafe(mk, 1);
                this.dealDamageToMob(mk, gmVal / 100, 0.3, 0.25, { skillId: 'c_mast_closing', isProc: true });
              }
            }
          }
          if (sr.markedTimer === 0) sr.markedMobId = null;
        }
        // 全职业通用威能计时器 + 赤月不灭神铠周期血爆
        if (sr.disobedienceTimer > 0) {
          sr.disobedienceTimer = Math.max(0, sr.disobedienceTimer - dt);
          if (sr.disobedienceTimer === 0 && sr.disobedienceStacks > 0) { sr.disobedienceStacks = 0; this.recalcStats(false); }
        }
        if (sr.accelTimer > 0) {
          sr.accelTimer = Math.max(0, sr.accelTimer - dt);
          if (sr.accelTimer === 0) this.recalcStats(false);
        }
        if (sr.mightTimer > 0) sr.mightTimer = Math.max(0, sr.mightTimer - dt);
        if (sr.ghostTimer > 0) {
          sr.ghostTimer = Math.max(0, sr.ghostTimer - dt);
          if (sr.ghostTimer === 0) this.recalcStats(false);
        }
        const movingNow = Math.hypot(p.vx, p.vy) > 12;
        if (movingNow) {
          if (sr.innerCalmGrace > 0) sr.innerCalmGrace = Math.max(0, sr.innerCalmGrace - dt);
          else sr.standStillTime = 0;
        } else {
          sr.standStillTime = Math.min(4.0, (sr.standStillTime || 0) + dt);
          sr.innerCalmGrace = 1.5;
        }
        const bPlateVal = this.getSignatureUniqueVal('uniq_blood_plate');
        if (bPlateVal > 0 && !map.safe && p.fortify > 0) {
          sr.bloodPlateCd = (sr.bloodPlateCd || 5.0) - dt;
          if (sr.bloodPlateCd <= 0) {
            sr.bloodPlateCd = 5.0;
            const pulseDmg = Math.max(10, Math.round(p.fortify * (bPlateVal / 100)));
            this.spawnEffect('blood_nova', p.x, p.y, { radius: 170, color: '#f43f5e' });
            this.mobs.slice().forEach(m => {
              if (dist(p.x, p.y, m.x, m.y) - m.radius <= 170) {
                this.applyBleed(m, this.stats.atk * 0.65, 4.0);
                this.applyRawTrueDamage(m, pulseDmg);
              }
            });
          }
        }
      }
      if (p.fortifyDecayDelay > 0) p.fortifyDecayDelay = Math.max(0, p.fortifyDecayDelay - dt);
      else if (p.fortify > 0) p.fortify = Math.max(0, p.fortify - this.stats.maxHp * 0.03 * dt);

      // 第三灵契 A【协战·护主龙鳞】：每 7s 自动赋予 18% 屏障
      if (!this.isCarlotta() && this.getClassSpec(3) === 'A' && this.dragon && this.dragon.active) {
        if (p.dragonAegisCd > 0) p.dragonAegisCd = Math.max(0, p.dragonAegisCd - dt);
        else {
          p.dragonAegisCd = 7.0;
          p.shield = Math.max(p.shield, Math.round(this.stats.maxHp * 0.18));
        }
      }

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
        // 即使被冰冻，若装备了解控技则自动解控！
        if (this.auto.enabled && !map.safe) {
          if (this.hotbar.includes('def_shout') && this.getSkillBranch('def_shout') === 'B' && (p.skillCds.def_shout || 0) <= 0) {
            this.castSkill('def_shout');
          } else if (this.hotbar.includes('c_mob_waltz') && (p.skillCds.c_mob_waltz || 0) <= 0) {
            this.castSkill('c_mob_waltz');
          } else if (this.hotbar.includes('c_mob_violence') && this.getSkillBranch('c_mob_violence') === 'A' && (p.skillCds.c_mob_violence || 0) <= 0) {
            this.castSkill('c_mob_violence');
          }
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

      // 手动模式下近身自动用已装配的基础技攻击
      if (!this.auto.enabled && !map.safe && p.atkCd <= 0 && p.freezeTimer <= 0) {
        const basicId = this.hotbar.find(id => id && D.ACTIVE_SKILL_MAP[id] && D.ACTIVE_SKILL_MAP[id].cluster === 'basic') || this.getDefaultBasicSkillId();
        const sk = D.ACTIVE_SKILL_MAP[basicId];
        const tgt = this.getMobById(p.targetId) || this.findNearestMob(p.x, p.y, sk.range + 20);
        if (tgt && dist(p.x, p.y, tgt.x, tgt.y) <= sk.range + tgt.radius) this.castSkill(basicId);
      }

      // 更新主副青龙、冰晶棱镜、影分身、飞行弹道、地面领域、精英词缀预警、延迟余震
      this.updateDragonEntity(this.dragon, dt, map, 0);
      if (this.dragon2.active) this.updateDragonEntity(this.dragon2, dt, map, Math.PI);
      this.updatePrisms(dt, map);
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
      if (this.particles) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const pt = this.particles[i];
          pt.age += dt;
          if (pt.age >= pt.life) { this.particles.splice(i, 1); continue; }
          pt.x += pt.vx * dt; pt.y += pt.vy * dt;
          pt.vx *= Math.pow(pt.drag || 0.92, dt * 60);
          pt.vy *= Math.pow(pt.drag || 0.92, dt * 60);
          pt.vy += (pt.gravity || 0) * dt;
          pt.rot = (pt.rot || 0) + (pt.vrot || 0) * dt;
        }
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) { this.afterimages[i].alpha -= dt * 2.2; if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1); }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) { const ft = this.floatTexts[i]; ft.age += dt; ft.y -= ft.vy * dt; if (ft.age >= ft.duration) this.floatTexts.splice(i, 1); }
      for (let i = this.announcements.length - 1; i >= 0; i--) { this.announcements[i].age += dt; if (this.announcements[i].age >= 3.8) this.announcements.splice(i, 1); }
      this.ambientParticles.forEach(pt => {
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.y > map.height) { pt.y = 0; pt.x = rand(0, map.width); }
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

      // 珂莱塔远程风筝与全轴技能循环 AI
      if (this.isCarlotta()) {
        this.updateCarlottaAutoAI(dt, map, canMove, target, d, ang);
        return;
      }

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
      if (!basicSk) basicSk = this.getClassSkills().find(s => s.cluster === 'basic' && this.getSkillRank(s.id) > 0) || D.ACTIVE_SKILL_MAP[this.getDefaultBasicSkillId()];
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

    updateCarlottaAutoAI(dt, map, canMove, target, d, ang) {
      const p = this.player;
      const sr = p.secondaryResources || {};

      if (this.auto.useSkills && p.freezeTimer <= 0) {
        // 1. 处于【枪花轮舞】时优先自动连续射出死兆 → 致死以终！
        if (sr.gunDanceTimer > 0 && sr.gunDanceShots > 0 && (sr.gunDanceShotCd || 0) <= 0 && d <= 480) {
          p.vx = 0; p.vy = 0;
          this.castSkill('c_ult_fatal', ang);
          return;
        }
        const eq = this.hotbar.map(id => id && D.ACTIVE_SKILL_MAP[id]).filter(Boolean);
        // 2. 暴力美学后的 3s 0 弹药免费【示我璀璨】衔接！
        if ((sr.freeDazzleTimer || 0) > 0 && eq.some(s => s.id === 'c_core_dazzle') && (p.skillCds.c_core_dazzle || 0) <= 0 && d <= 290) {
          this.castSkill('c_core_dazzle', ang);
          return;
        }
        // 3. 满灵萃终幕就绪：优先大招或【末路见行】刷全 CD！
        if (sr.finaleReady) {
          for (const id of ['c_ult_fatal', 'c_ult_curtain', 'c_core_imminent']) {
            const sk = eq.find(s => s.id === id);
            if (sk && (p.skillCds[id] || 0) <= 0 && d <= sk.range + target.radius) {
              this.castSkill(id, ang);
              return;
            }
          }
        }
        // 4. 掌控/机动/终极技（精准配合原版轴：缺晶质或目标带印记优先放【入冬叹调】！）
        for (const sk of eq) {
          if (sk.cluster === 'basic' || sk.cluster === 'core') continue;
          if ((p.skillCds[sk.id] || 0) > 0) continue;
          if (sk.id === 'c_mob_waltz' && p.shield > this.stats.maxHp * 0.15 && d > 125) continue;
          if (sk.id === 'c_mob_violence' && (d > sk.range + 20 || !canMove)) continue;
          if (sk.id === 'c_mast_dispersion' && (sr.crystals || 0) >= this.getMaxCrystals() && !target.dissolutionTimer && !(target.chafeStacks > 0)) continue;
          if (d <= sk.range + target.radius + 25) {
            this.castSkill(sk.id, ang);
            return;
          }
        }
        // 5. 核心倾泻技（示我璀璨优先 3+ 晶质；必要性手段有弹即倾泻）
        for (const sk of eq) {
          if (sk.cluster !== 'core') continue;
          if ((p.skillCds[sk.id] || 0) > 0) continue;
          if (sk.id === 'c_core_dazzle' && (sr.crystals || 0) < 2 && (sr.freeDazzleTimer || 0) <= 0) continue;
          const need = this.isTheaterDiscountActive() ? Math.round(-sk.energyDelta * 0.65) : -sk.energyDelta;
          const free = (sk.id === 'c_core_imminent' && sr.finaleReady) || (sk.id === 'c_core_dazzle' && (sr.freeDazzleTimer || 0) > 0);
          if ((free || p.energy >= need) && d <= sk.range + target.radius) {
            this.castSkill(sk.id, ang);
            return;
          }
        }
      }

      // 6. 远程走射风筝与基础技装填晶质（兜底回退基础技防发呆，近墙偏转地图中心防卡墙！）
      let basicSk = this.hotbar.map(id => id && D.ACTIVE_SKILL_MAP[id]).find(s => s && s.cluster === 'basic' && this.getSkillRank(s.id) > 0);
      if (!basicSk) basicSk = this.getClassSkills().find(s => s.cluster === 'basic' && this.getSkillRank(s.id) > 0) || D.ACTIVE_SKILL_MAP.c_basic_silent;
      const maxRange = Math.max(150, basicSk.range - 20) + target.radius;
      const minKiteDist = 115 + target.radius;

      if (d > maxRange && canMove) {
        p.vx = Math.cos(ang) * this.stats.moveSpeed;
        p.vy = Math.sin(ang) * this.stats.moveSpeed;
        p.walkPhase += dt * 11;
      } else if (d < minKiteDist && canMove && p.atkCd > 0.08) {
        let away = ang + Math.PI;
        const nearWall = p.x < 100 || p.x > map.width - 100 || p.y < 100 || p.y > map.height - 100;
        if (nearWall) away = Math.atan2(map.height * 0.5 - p.y, map.width * 0.5 - p.x);
        p.vx = Math.cos(away) * this.stats.moveSpeed * 0.88;
        p.vy = Math.sin(away) * this.stats.moveSpeed * 0.88;
        p.walkPhase += dt * 11;
      } else {
        p.vx = 0; p.vy = 0;
        if (d <= maxRange + 32 && p.atkCd <= 0 && p.freezeTimer <= 0) {
          if (this.getSkillRank(basicSk.id) > 0) this.castSkill(basicSk.id, ang);
          else {
            p.atkCd = 0.48;
            this.dealDamageToMob(target, 0.82, 0.8, 0.8);
            this.gainEnergy(14);
            this.gainCrystals(1);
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
          } else {
            this.applyControlOrStagger(m, 'stun', 0, 10);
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
          // D4 S4 召唤物 100% 攻速继承（受第一灵契 A 强化）
          const inheritSpd = this.getClassSpec(1) === 'A' ? (1 + this.stats.atkSpd * 0.65) : (1 + this.stats.atkSpd * 0.3);
          dr.atkCd = Math.max(0.32, 0.90 / inheritSpd);
          dr.hitCount = (dr.hitCount || 0) + 1;
          const mult = 0.58; // dragonPct 统一在 dealDamageToMob 通过 dragon 标签结算
          if (this.getSkillBranch('mast_dragon') === 'A') {
            this.applyShock(target, 5.0);
            this.triggerChainLightning(target, mult * 0.78);
          } else {
            this.spawnEffect('dragon_lightning', dr.x, dr.y, { tx: target.x, ty: target.y, color: phaseOffset ? '#fbbf24' : '#5eead4' });
            this.dealDamageToMob(target, mult, 0.5, 0.4, { isDragon: true, isProc: true });
          }
          // 第一灵契 A：青龙每第 6 击引爆范围苍雷核爆（借鉴孟德恩之戒！）
          if (this.getClassSpec(1) === 'A' && dr.hitCount % 6 === 0) {
            this.spawnEffect('sky_thunder', target.x, target.y, { radius: 135, color: '#2dd4bf' });
            this.mobs.slice().forEach(o => {
              if (dist(target.x, target.y, o.x, o.y) - o.radius <= 135) {
                this.dealDamageToMob(o, 1.55, 0.4, 0.3, { isDragon: true, isProc: true });
              }
            });
          }
          // 第二灵契 A：青龙命中回声痕能量并延长感电/易伤
          if (this.getClassSpec(2) === 'A') {
            this.gainEnergy(5);
            if (target.shockTimer > 0) target.shockTimer = Math.min(8, target.shockTimer + 1.5);
            if (target.vulnTimer > 0) target.vulnTimer = Math.min(8, target.vulnTimer + 1.5);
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
            if (pr.applyChafe) this.applyGlacioChafe(m, pr.applyChafe);
            this.dealDamageToMob(m, pr.mult, 0.4, 0.3, { skillId: pr.skillId || null, isProc: !pr.skillId });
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
        if (z.timer <= 0) {
          this.groundZones.splice(i, 1);
          continue;
        }
        if (!map.safe && z.tick <= 0) {
          z.tick = (z.kind === 'field' && this.getAspectVal('aspect_field_follow') > 0) ? 0.36 : 0.45;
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
            let hitAnyField = false;
            this.mobs.slice().forEach(m => {
              if (dist(z.x, z.y, m.x, m.y) - m.radius <= z.radius) {
                hitAnyField = true;
                if (z.kind === 'field' && z.branch === 'A') this.applyBleed(m, this.stats.atk * 0.5, 4.0);
                this.dealDamageToMob(m, z.mult, 0.3, 0.25, { skillId: z.kind === 'field' ? 'mast_field' : null, isProc: true });
              }
            });
            if (hitAnyField && z.kind === 'field') {
              z.tickCount = (z.tickCount || 0) + 1;
              if (z.tickCount % 5 === 0) this.gainFortify(this.stats.maxHp * 0.04); // 时滞强化节点
            }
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
            const isGroundFloor = h.kind === 'molten' || h.kind === 'frozen';
            if (isGroundFloor && p.secondaryResources && (p.secondaryResources.airborneTimer || 0) > 0) {
              this.spawnFloatText(p.x, p.y - 44, '✧ 滞空规避!', '#a5f3fc', 13, true);
              continue;
            }
            this.damagePlayer(h.dmg, h.kind === 'molten' ? '精英·熔火自爆' : (h.kind === 'frozen' ? '精英·冰冻脉冲' : '精英·雷暴风暴'), h.mobLv || this.player.lv);
            const shieldImmune = p.shield > 0 && (this.getAspectVal('aspect_shield_nova') > 0 || this.getAspectVal('c_asp_crystal_aegis') > 0);
            if (h.kind === 'frozen' && p.unstoppableTimer <= 0 && !shieldImmune) {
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
          if (a.kind === 'dazzle_echo' || a.kind === 'finale_echo') {
            this.spawnEffect('cryo_shatter', a.x, a.y, { radius: a.radius || 160, color: a.kind === 'finale_echo' ? '#e11d48' : '#a5f3fc' });
            this.screenShake = Math.max(this.screenShake, 7);
            this.mobs.slice().forEach(m => {
              if (dist(a.x, a.y, m.x, m.y) - m.radius <= (a.radius || 160)) {
                this.dealDamageToMob(m, a.mult, 0.5, 0.4, { skillId: a.kind === 'finale_echo' ? 'c_ult_fatal' : 'c_core_dazzle', isProc: true });
              }
            });
          } else if (a.kind === 'curtain_salvo') {
            const p = this.player;
            const cands = this.mobs.filter(m => m.hp > 0 && dist(p.x, p.y, m.x, m.y) <= 440);
            if (cands.length > 0) {
              const mt = cands[randInt(0, cands.length - 1)];
              const col = Math.random() < 0.5 ? '#e11d48' : '#38bdf8';
              this.spawnEffect('cryo_shot', p.x + rand(-24, 24), p.y - 26 + rand(-12, 12), { tx: mt.x, ty: mt.y, color: col, width: 6 });
              this.spawnEffect('cryo_shatter', mt.x, mt.y, { radius: 52, color: col });
              this.applyGlacioChafe(mt, 1);
              this.dealDamageToMob(mt, a.mult, 0.4, 0.3, { skillId: 'c_ult_curtain', isProc: true });
            }
          } else if (a.kind === 'curtain_finale') {
            let chafeConsumed = 0;
            this.mobs.slice().forEach(m => {
              if (dist(a.x, a.y, m.x, m.y) - m.radius <= a.radius && (m.chafeStacks || 0) > 0) {
                chafeConsumed += m.chafeStacks;
                if (a.branch === 'B') m.chafeStacks = 0;
              }
            });
            const bonus = a.branch === 'B' ? (1 + Math.min(1.20, chafeConsumed * 0.12)) : 1.0;
            this.spawnEffect('mirror_collapse', a.x, a.y, { radius: a.radius, color: '#e11d48' });
            this.screenShake = Math.max(this.screenShake, 12);
            this.hitStop = 0.04;
            this.mobs.slice().forEach(m => {
              if (dist(a.x, a.y, m.x, m.y) - m.radius <= a.radius) {
                this.dealDamageToMob(m, a.mult * bonus, 1.8, 0.9, { skillId: 'c_ult_curtain', isProc: true });
              }
            });
          } else {
            this.fireKaitianBeam(a.angle, a.mult, '回响余震', false);
          }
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
        if (m.dissolutionTimer > 0) m.dissolutionTimer = Math.max(0, m.dissolutionTimer - dt);
        if (m.dispersionTimer > 0) m.dispersionTimer = Math.max(0, m.dispersionTimer - dt);
        if (m.chafeTimer > 0) {
          m.chafeTimer = Math.max(0, m.chafeTimer - dt);
          if (m.chafeTimer === 0) m.chafeStacks = 0;
        }

        // 流血持续掉血（D4 DoT 规范：DoT 本体不直暴；鲜血狂潮按暴率触发离散直伤血爆！）
        if (m.bleedTimer > 0) {
          m.bleedTimer = Math.max(0, m.bleedTimer - dt);
          m._bleedTick = (m._bleedTick || 0) + dt;
          if (m._bleedTick >= 0.5) {
            m._bleedTick = 0;
            const bDmg = Math.round(m.bleedDps * 0.5 * (1 + this.stats.statusDmg) * (m.vulnTimer > 0 ? 1.25 : 1));
            this.applyRawTrueDamage(m, bDmg);
            if (m.hp > 0 && this.keystone === 'key_bleed_boom' && Math.random() < this.stats.critRate * 0.45) {
              this.dealDamageToMob(m, 0.75, 0.2, 0.2, { isProc: true, extraCrit: 1.0 });
            }
            if (m.hp <= 0) continue;
          }
        }

        // Boss 共振失谐倒地计时（5 秒完全瘫痪 + 破防承伤）
        if (m.staggerBrokenTimer > 0) { m.staggerBrokenTimer = Math.max(0, m.staggerBrokenTimer - dt); continue; }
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
                const shieldImmune = p.shield > 0 && (this.getAspectVal('aspect_shield_nova') > 0 || this.getAspectVal('c_asp_crystal_aegis') > 0);
                if (p.unstoppableTimer <= 0 && !shieldImmune) {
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
      // 1. D4 S11 平滑渐近护甲减伤曲线
      const armorRatio = this.calcArmorMitigation(this.stats.def, mobLv);
      let dmgFactor = 1.0;

      // 2. D4 多源减伤严格乘算递减 Π(1 - dr_i)，永不出现 100% 免疫
      if (this.stats && this.stats.gearDrFactor < 1) dmgFactor *= this.stats.gearDrFactor;
      if (this.isFortified()) dmgFactor *= (this.getSignatureUniqueVal('uniq_blood_plate') > 0 ? 0.76 : 0.85); // 强固态减伤（赤月不灭神铠 24%）
      const mightVal = this.getAspectVal('u_asp_might');
      if (mightVal > 0 && p.secondaryResources && (p.secondaryResources.mightTimer || 0) > 0) dmgFactor *= (1 - clamp(mightVal / 100, 0, 0.35));
      if (p.siphonBuffTimer > 0) dmgFactor *= 0.80;
      if (this.dragon.active && this.getSkillBranch('mast_dragon') === 'B') dmgFactor *= 0.72;
      if (!this.isCarlotta() && this.dragon.active && this.getClassSpec(3) === 'A') dmgFactor *= 0.80; // 协战·护主龙鳞
      const fieldFollowVal = this.getAspectVal('aspect_field_follow');
      if (fieldFollowVal > 0 && this.groundZones.some(z => z.kind === 'field' && z.followPlayer)) {
        dmgFactor *= (1 - clamp(fieldFollowVal / 100, 0, 0.50));
      }
      if (this.isCarlotta()) {
        const calmDr = this.getAspectVal('c_asp_calm_retreat');
        if (calmDr > 0 && p.secondaryResources && (p.secondaryResources.mobilityGraceTimer || 0) > 0) {
          dmgFactor *= (1 - clamp(calmDr / 100, 0, 0.45));
        }
        const winterWardDr = this.getAspectVal('c_asp_winter_ward');
        if (winterWardDr > 0 && p.secondaryResources && (p.secondaryResources.winterWardTimer || 0) > 0) {
          dmgFactor *= (1 - clamp(winterWardDr / 100, 0, 0.40));
        }
        const gownVal = this.getSignatureUniqueVal('uniq_crystal_gown');
        if (gownVal > 0) {
          dmgFactor *= (1 - clamp(gownVal / 100, 0, 0.30));
        }
      }
      if (this.hasSpecialEffect('protect') && p.energy >= 8) {
        dmgFactor *= 0.72;
        p.energy = Math.max(0, p.energy - 8);
        this.spawnEffect('shield_pulse', p.x, p.y, { radius: 36, color: '#5eead4' });
      }

      let dmg = Math.max(1, Math.round(rawAtk * rand(0.9, 1.1) * armorRatio * dmgFactor * pen.dmgTakenMult));

      if (p.shield > 0) {
        const ab = Math.min(p.shield, dmg);
        p.shield -= ab; dmg -= ab;
        if (p.shield === 0 && this.getAspectVal('aspect_shield_nova') > 0) this.triggerShieldNova();
        if (dmg <= 0) { this.spawnFloatText(p.x, p.y - 36, `盾挡 ${ab}`, '#e6b35a', 12, false); return; }
      }

      p.hp -= dmg;
      if (p.fortify > 0) p.fortify = Math.max(0, p.fortify - Math.round(dmg * 0.45));
      this.spawnFloatText(p.x + rand(-14, 14), p.y - 34, `-${dmg}`, '#f87171', 14, false);

      if (p.hp <= 0) {
        // 传世暗金【莫塔里晶心裙】：欧泊护心碎裂抵挡致命伤（ICD 35s）
        if (this.isCarlotta() && this.getSignatureUniqueVal('uniq_crystal_gown') > 0 && this.isIcdReady('crystal_gown_save')) {
          this.setIcd('crystal_gown_save', 35);
          p.hp = Math.round(this.stats.maxHp * 0.35);
          p.invulnTimer = 1.6;
          this.spawnEffect('cryo_shatter', p.x, p.y, { radius: 165, color: '#a5f3fc' });
          this.mobs.slice().forEach(m => {
            if (!m.isBoss && dist(p.x, p.y, m.x, m.y) <= 165) {
              const away = Math.atan2(m.y - p.y, m.x - p.x);
              m.x += Math.cos(away) * 65; m.y += Math.sin(away) * 65;
            }
          });
          this.spawnFloatText(p.x, p.y - 54, '💎 晶心裙欧泊抵死!', '#a5f3fc', 17, true);
          return;
        }
        if (this.hasSpecialEffect('revive') && p.reviveCd <= 0) {
          p.hp = this.stats.maxHp; p.reviveCd = 50; p.invulnTimer = 2.0;
          this.spawnEffect('level_up', p.x, p.y, { color: '#fbbf24', radius: 160 });
          this.spawnFloatText(p.x, p.y - 54, '✦ 复苏回响 · 满血重生!', '#fbbf24', 18, true);
          return;
        }
        p.hp = this.stats.maxHp; p.freezeTimer = 0; p.rootTimer = 0;
        this.addLog(`你在与【${sourceName}】激战中力竭，已安全传回【今州城】中枢信标（不掉装）！`, '#f87171');
        this.pushAnnouncement('信标安全复苏', '升级、点技能树或调谐强化装备后再挑战高阶残象！', '#d9b872');
        this.enterMap('jinzhou_city', true);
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

    spawnParticles(x, y, count = 6, opts = {}) {
      if (!this.particles) this.particles = [];
      for (let i = 0; i < count; i++) {
        if (this.particles.length >= 220) this.particles.shift();
        const a = opts.angle !== undefined ? (opts.angle + rand(-(opts.spread || 0.6), (opts.spread || 0.6))) : rand(0, Math.PI * 2);
        const spd = (opts.speed || 120) * rand(0.45, 1.25);
        this.particles.push({
          x: x + rand(-6, 6), y: y + rand(-6, 6),
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd + (opts.vyBias || 0),
          size: (opts.size || 4) * rand(0.65, 1.35),
          color: (opts.altColor && Math.random() < 0.35) ? opts.altColor : (opts.color || '#38bdf8'),
          shape: opts.shape || 'diamond',
          age: 0, life: (opts.life || 0.40) * rand(0.7, 1.25),
          rot: rand(0, Math.PI * 2), vrot: rand(-7, 7),
          drag: opts.drag || 0.91, gravity: opts.gravity || 0,
        });
      }
    }

    spawnEffect(type, x, y, opts = {}) {
      const durations = {
        slash_arc: 0.28, halfmoon: 0.38, cyclone_360: 0.46, fire_slash: 0.46, meteor_blast: 0.55,
        blink_nova: 0.44, kaitian_beam: 0.62, dragon_roar: 0.64, dragon_lightning: 0.28,
        dragon_laser: 0.38, chain_lightning: 0.34, sky_thunder: 0.44, blood_nova: 0.46,
        paralyze_ring: 0.38, shield_pulse: 0.40, boss_aoe: 0.50, mob_death: 0.42,
        heal_ring: 0.48, level_up: 0.90, enhance_burst: 0.68,
        cryo_shot: 0.30, dazzle_rain: 0.56, sniper_beam: 0.48, fatal_beam: 0.68,
        mirror_collapse: 0.64, prism_beam: 0.32, cryo_shatter: 0.46,
      };
      this.effects.push({ type, x, y, age: 0, duration: opts.duration || durations[type] || 0.38, ...opts });
      // 自动伴生高能战斗粒子，让每帧动作都张力拉满！
      if (type === 'cryo_shot' || type === 'prism_beam') {
        const ang = Math.atan2((opts.ty || y) - y, (opts.tx || x) - x);
        this.spawnParticles(x + Math.cos(ang) * 18, y - 24 + Math.sin(ang) * 12, 5, { color: '#e11d48', altColor: '#bae6fd', angle: ang, spread: 0.45, speed: 160, size: 4.0, life: 0.32 });
        if (opts.tx !== undefined) this.spawnParticles(opts.tx, opts.ty, 6, { color: opts.color || '#38bdf8', altColor: '#ffffff', speed: 130, size: 4.5, life: 0.38 });
      } else if (type === 'cryo_shatter' || type === 'dazzle_rain' || type === 'mirror_collapse') {
        this.spawnParticles(x, y, type === 'mirror_collapse' ? 22 : 13, { color: '#38bdf8', altColor: '#e11d48', speed: type === 'mirror_collapse' ? 230 : 165, size: 5.5, life: 0.52 });
      } else if (type === 'sniper_beam' || type === 'fatal_beam') {
        this.spawnParticles(x, y - 24, type === 'fatal_beam' ? 18 : 10, { color: '#e11d48', altColor: '#fde047', angle: opts.angle || 0, spread: 0.35, speed: 240, size: 5.5, life: 0.50 });
      } else if (type === 'slash_arc' || type === 'halfmoon' || type === 'cyclone_360') {
        this.spawnParticles(x, y - 16, type === 'slash_arc' ? 6 : 11, { color: opts.color || '#5eead4', altColor: '#fde68a', angle: opts.angle, spread: 1.1, speed: 155, size: 4.4, life: 0.38, shape: 'spark' });
      } else if (type === 'mob_death') {
        this.spawnParticles(x, y - 12, 10, { color: '#fde68a', altColor: opts.color || '#38bdf8', speed: 115, size: 4.5, life: 0.55, vyBias: -45 });
      }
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
    // 存档、v4 旧存档检测与二选一平滑迁移
    // ========================================================
    exportSaveData() {
      return {
        version: CURRENT_SAVE_VERSION,
        savedAt: Date.now(),
        player: {
          classId: this.player.classId || 'rover_thunder',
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
        classSpecs: this.classSpecs,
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

    // ========================================================
    // 多角色独立存档槽系统（最多 4 槽位，无缝兼容并自动接入老单档）
    // ========================================================
    readSlotsStore() {
      try {
        const raw = localStorage.getItem(SLOTS_STORE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.slots)) return parsed;
        return null;
      } catch (e) { return null; }
    }

    writeSlotsStore(store) {
      try {
        localStorage.setItem(SLOTS_STORE_KEY, JSON.stringify(store));
        return true;
      } catch (e) { return false; }
    }

    listSaveSlots() {
      const store = this.readSlotsStore();
      if (!store) return [];
      return store.slots.map(s => {
        const d = s.data || {};
        const pl = d.player || {};
        const cid = (pl.classId && D.CLASS_MAP[pl.classId]) ? pl.classId : 'rover_thunder';
        const map = D.MAP_BY_ID[d.currentMapId] || D.MAPS[1];
        return {
          slotId: s.slotId,
          classId: cid,
          name: pl.name || D.CLASS_MAP[cid].name,
          lv: pl.lv || 1,
          kills: pl.kills || 0,
          bossKills: pl.bossKills || 0,
          mapName: map ? map.name : '中曲台地',
          savedAt: d.savedAt || s.updatedAt || Date.now(),
          active: s.slotId === this.activeSlotId,
        };
      });
    }

    createCharacterSlot(classId, customName = null) {
      const store = this.readSlotsStore() || { activeSlotId: null, slots: [] };
      if (store.slots.length >= MAX_CHAR_SLOTS) {
        this.addLog(`最多支持 ${MAX_CHAR_SLOTS} 个独立角色存档槽，请先删除闲置角色！`, '#f87171');
        return null;
      }
      // 切出前保存当前角色
      if (this.activeSlotId) this.saveGame(true);

      const slotId = nextId('slot');
      this.activeSlotId = slotId;
      this.resetState(classId, customName);
      const snap = this.exportSaveData();
      store.slots.push({ slotId, updatedAt: Date.now(), data: snap });
      store.activeSlotId = slotId;
      this.writeSlotsStore(store);
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(snap)); } catch (e) {}
      this.emit('classChanged');
      this.emit('inventoryChanged');
      this.emit('skillTreeChanged');
      return slotId;
    }

    switchCharacterSlot(slotId) {
      const store = this.readSlotsStore();
      if (!store) return false;
      const target = store.slots.find(s => s.slotId === slotId);
      if (!target || !target.data) return false;
      if (this.activeSlotId && this.activeSlotId !== slotId) this.saveGame(true);
      this.activeSlotId = slotId;
      store.activeSlotId = slotId;
      this.writeSlotsStore(store);
      const res = this.loadGame(target.data, true);
      if (res && res.loaded) {
        this.saveGame(true);
        this.emit('classChanged');
        return true;
      }
      return false;
    }

    deleteCharacterSlot(slotId) {
      const store = this.readSlotsStore();
      if (!store) return false;
      const idx = store.slots.findIndex(s => s.slotId === slotId);
      if (idx === -1) return false;
      store.slots.splice(idx, 1);
      if (this.activeSlotId === slotId) {
        this.activeSlotId = store.slots[0] ? store.slots[0].slotId : null;
        store.activeSlotId = this.activeSlotId;
        this.writeSlotsStore(store);
        if (store.slots[0]) {
          this.loadGame(store.slots[0].data, true);
          this.emit('classChanged');
        }
      } else {
        this.writeSlotsStore(store);
      }
      return true;
    }

    saveGame(silent = true) {
      try {
        const snap = this.exportSaveData();
        localStorage.setItem(SAVE_KEY, JSON.stringify(snap));
        const store = this.readSlotsStore() || { activeSlotId: null, slots: [] };
        if (!this.activeSlotId) {
          this.activeSlotId = store.activeSlotId || nextId('slot');
        }
        const idx = store.slots.findIndex(s => s.slotId === this.activeSlotId);
        if (idx !== -1) {
          store.slots[idx].data = snap;
          store.slots[idx].updatedAt = Date.now();
        } else {
          store.slots.push({ slotId: this.activeSlotId, updatedAt: Date.now(), data: snap });
        }
        store.activeSlotId = this.activeSlotId;
        this.writeSlotsStore(store);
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

    startFreshV3FromLegacy(classId = 'rover_thunder') {
      try {
        const old = localStorage.getItem(SLOTS_STORE_KEY) || localStorage.getItem(SAVE_KEY);
        if (old) localStorage.setItem(BACKUP_KEY, old);
        localStorage.removeItem(SLOTS_STORE_KEY);
      } catch (e) {}
      this.activeSlotId = nextId('slot');
      this.resetState(classId);
      this.saveGame(true);
      this.emit('classChanged');
      this.addLog('✦ 已开启全新 v5.0《鸣潮》原版赛季档（旧版存档已自动备份在浏览器中）！', '#5eead4');
    }

    migrateLegacySave(data) {
      if (!data || !data.player) return false;
      try { localStorage.setItem(BACKUP_KEY, JSON.stringify(data)); } catch (e) {}
      const fromVer = data.version || 1;
      const cid = (data.player.classId && D.CLASS_MAP[data.player.classId]) ? data.player.classId : 'rover_thunder';

      this.resetState(cid, data.player.name || null);
      this.player.lv = clamp(data.player.lv || 1, 1, 120);
      this.player.exp = data.player.exp || 0;
      this.player.gold = (data.player.gold || 500) + 1200;
      this.player.ore = (data.player.ore || 20) + 25;
      this.player.kills = data.player.kills || 0;
      this.player.eliteKills = data.player.eliteKills || 0;
      this.player.bossKills = data.player.bossKills || 0;
      this.player.bossPity = data.player.bossPity || 0;

      // 保留部位强化，将旧版传奇名装备全部重铸为同阶《鸣潮》官方命名与合鸣套装装备！
      const eqTier = clamp(Math.ceil(this.player.lv / 12), 1, 8);
      D.SLOTS.forEach(s => {
        if (data.slotEnhance && data.slotEnhance[s.key]) this.slotEnhance[s.key] = data.slotEnhance[s.key];
        const oldEq = data.equipped && data.equipped[s.key];
        if (oldEq) {
          const fresh = this.generateItem(clamp(oldEq.tier || eqTier, 1, 8), clamp(oldEq.rarity || 2, 0, 5), s.key);
          this.equipped[s.key] = fresh;
        }
      });

      // 重映射旧技能 ID（如 c_mast_theater -> c_mast_dispersion, c_ult_mirrors -> c_ult_curtain）
      const skillRemap = { c_mast_theater: 'c_mast_dispersion', c_ult_mirrors: 'c_ult_curtain' };
      if (fromVer >= 3) {
        D.ACTIVE_SKILLS.forEach(s => {
          this.skillRanks[s.id] = (data.skillRanks && data.skillRanks[s.id]) || 0;
          this.skillBranches[s.id] = (data.skillBranches && data.skillBranches[s.id]) || null;
        });
        Object.keys(skillRemap).forEach(oldId => {
          const newId = skillRemap[oldId];
          if (data.skillRanks && data.skillRanks[oldId] > 0) {
            this.skillRanks[newId] = data.skillRanks[oldId];
            this.skillBranches[newId] = (data.skillBranches && data.skillBranches[oldId]) || null;
          }
        });
        const defBasic = this.getDefaultBasicSkillId();
        if (this.getSpentSkillPoints() === 0) this.skillRanks[defBasic] = 1;
        this.keystone = (data.keystone && D.KEYSTONE_MAP[data.keystone]) ? data.keystone : null;
        if (Array.isArray(data.hotbar) && data.hotbar.length === 5) {
          this.hotbar = data.hotbar.map(id => {
            const nid = skillRemap[id] || id;
            return (nid && D.ACTIVE_SKILL_MAP[nid]) ? nid : null;
          });
        }
        if (data.codex && typeof data.codex === 'object') {
          Object.keys(data.codex).forEach(k => { if (D.ASPECT_MAP[k]) this.codex[k] = data.codex[k]; });
        }
        if (data.transmog) this.transmog = Object.assign({ weapon: 'auto', armor: 'auto', helmet: 'auto', cape: 'auto', hair: 'default', hideTransmog: false }, data.transmog);
      }

      // 将旧背包装备折算为贝币与调谐器，杜绝旧传奇名污染新赛季背包
      const oldBag = Array.isArray(data.bag) ? data.bag : [];
      let bonusGold = 0, bonusOre = 0;
      oldBag.forEach(it => {
        const v = this.salvageValue(it);
        bonusGold += v.gold; bonusOre += v.ore;
      });
      this.player.gold += bonusGold;
      this.player.ore += bonusOre;

      this.unlockedMapIdx = clamp(data.unlockedMapIdx || 1, 1, D.MAPS.length - 1);
      if (!this.activeSlotId) this.activeSlotId = nextId('slot');
      this.recalcStats(true);
      this.enterMap('central_plains', true);
      this.saveGame(true);
      this.addLog(`✦ 已将旧档升级至 v5.0《鸣潮》新赛季！旧装备已重铸/折算 +${bonusGold.toLocaleString()} 贝币、+${bonusOre} 调谐器！`, '#5eead4');
      this.emit('classChanged');
      this.emit('inventoryChanged');
      this.emit('skillTreeChanged');
      return true;
    }

    loadGame(rawData = null, skipOffline = false) {
      try {
        let data = rawData;
        if (!data) {
          const store = this.readSlotsStore();
          if (store && store.slots.length > 0) {
            const active = store.slots.find(s => s.slotId === store.activeSlotId) || store.slots[0];
            this.activeSlotId = active.slotId;
            data = active.data;
          } else {
            const legacy = this.peekSavedData();
            if (!legacy || !legacy.player) {
              return { needsCharCreate: true };
            }
            if ((legacy.version || 1) < CURRENT_SAVE_VERSION) {
              return { needsMigration: true, legacyData: legacy };
            }
            // v4 单档无损升级为多槽位 1 号槽！
            this.activeSlotId = nextId('slot');
            data = legacy;
            this.writeSlotsStore({ activeSlotId: this.activeSlotId, slots: [{ slotId: this.activeSlotId, updatedAt: Date.now(), data }] });
          }
        }
        if (!data || !data.player) return { needsCharCreate: true };
        if (!rawData && (data.version || 1) < CURRENT_SAVE_VERSION) {
          return { needsMigration: true, legacyData: data };
        }
        if (rawData && (data.version || 1) < CURRENT_SAVE_VERSION) {
          this.migrateLegacySave(data);
          return { loaded: true, offlineReport: null };
        }

        const cid = (data.player.classId && D.CLASS_MAP[data.player.classId]) ? data.player.classId : 'rover_thunder';
        this.resetState(cid, data.player.name || null);
        Object.assign(this.player, data.player);
        this.player.classId = cid;
        this.player.secondaryResources = this.createDefaultSecondaryResources();
        this.player.icds = {};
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
        const defBasic = this.getDefaultBasicSkillId();
        if (this.getSpentSkillPoints() === 0) this.skillRanks[defBasic] = 1;
        this.keystone = (data.keystone && D.KEYSTONE_MAP[data.keystone]) ? data.keystone : null;
        this.classSpecs = { 1: null, 2: null, 3: null };
        if (data.classSpecs && typeof data.classSpecs === 'object') {
          [1, 2, 3].forEach(t => { if (data.classSpecs[t] === 'A' || data.classSpecs[t] === 'B') this.classSpecs[t] = data.classSpecs[t]; });
        }
        this.hotbar = Array.isArray(data.hotbar) && data.hotbar.length === 5 ? data.hotbar.slice() : [defBasic, null, null, null, null];
        this.codex = data.codex && typeof data.codex === 'object' ? Object.assign({}, data.codex) : {};
        this.transmog = Object.assign({ weapon: 'auto', armor: 'auto', helmet: 'auto', cape: 'auto', hair: 'default', hideTransmog: false }, data.transmog || {});
        this.unlockedAppearances = {
          weapon: D.APPEARANCES.weapon.map(x => x.id),
          armor:  D.APPEARANCES.armor.map(x => x.id),
          helmet: D.APPEARANCES.helmet.map(x => x.id),
          cape:   D.APPEARANCES.cape.map(x => x.id),
          hair:   D.APPEARANCES.hair.map(x => x.id),
        };
        this.unlockedMapIdx = clamp(data.unlockedMapIdx || 1, 1, D.MAPS.length - 1);
        this.lastCombatMapId = (data.lastCombatMapId && D.MAP_BY_ID[data.lastCombatMapId]) ? data.lastCombatMapId : 'central_plains';
        this.currentMapId = (data.currentMapId && D.MAP_BY_ID[data.currentMapId]) ? data.currentMapId : this.lastCombatMapId;
        if (data.bossTimers) Object.assign(this.bossTimers, data.bossTimers);
        if (data.auto) Object.assign(this.auto, data.auto);
        if (typeof data.muted === 'boolean') SFX.setMuted(data.muted);

        this.recalcStats(true);
        this.enterMap(this.currentMapId, true);

        let offlineReport = null;
        if (!rawData && !skipOffline && data.savedAt) {
          const elapsedSec = Math.floor((Date.now() - data.savedAt) / 1000);
          if (elapsedSec >= 60) offlineReport = this.applyOfflineProgress(Math.min(elapsedSec, 86400));
        }
        this.emit('classChanged');
        this.emit('inventoryChanged');
        this.emit('skillTreeChanged');
        return { loaded: true, offlineReport };
      } catch (e) { return { needsCharCreate: true }; }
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
