// ============================================================
// 鸣潮·传奇：苍雷霸业 v3.0 — UI 交互控制器
// （动态 5 格自由技能栏 / 暗黑4 12主动技+二选一分支技能树 / 暗金威能法典 / 幻化衣橱 / 旧档迁移弹窗）
// ============================================================
(function (global) {
  'use strict';

  const D = global.GAME_DATA;
  const SFX = global.SoundEngine;

  function fmtAffix(af) {
    const def = D.AFFIX_POOL.find(a => a.key === af.key);
    return def ? `${af.name} ${def.fmt(af.val)}` : `${af.name} +${af.val}`;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  }
  function fmtDurationCN(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return `${h}小时${m}分`;
    if (m > 0) return `${m}分${s}秒`;
    return `${s}秒`;
  }

  class GameUI {
    constructor(engine) {
      this.engine = engine;
      this.activeModal = null;
      this.selectedEnhanceSlot = 'weapon';
      this.bagSalvageFilter = 1;
      this.selectedCodexAspectId = null;
      this.selectedImprintItemId = null;
      this.codexFilter = 'all'; // 'all' | 'class' | 'universal'
      this.selectedHotbarSlot = 1; // 在技能树界面默认指向待装配的槽位

      this.tooltipEl = document.getElementById('itemTooltip');
      this.backdropEl = document.getElementById('modalBackdrop');
      this.modalTitleEl = document.getElementById('modalTitle');
      this.modalBodyEl = document.getElementById('modalBody');
      this.sheetBackdropEl = document.getElementById('itemSheetBackdrop');
      this.sheetCardEl = document.getElementById('itemSheetCard');

      this.buildSkillBar();
      this.bindStaticEvents();

      this.engine.onEvent = (type) => {
        if (type === 'logAdded') this.renderLogs();
        else if (type === 'classChanged') {
          this.selectedCodexAspectId = null;
          this.selectedImprintItemId = null;
          this.buildSkillBar();
          this.updateHUD();
          this.renderLogs();
        }
        else if (type === 'inventoryChanged') {
          if (this.activeModal === 'char') this.renderCharModal();
          else if (this.activeModal === 'codex') this.renderCodexModal();
        }
        else if (type === 'skillTreeChanged') {
          this.buildSkillBar();
          if (this.activeModal === 'skills') this.renderSkillTreeModal();
        }
        else if (type === 'codexChanged' && this.activeModal === 'codex') this.renderCodexModal();
        else if (type === 'appearanceChanged') { this.updateHUD(); if (this.activeModal === 'wardrobe') this.renderWardrobeModal(); }
        else if (type === 'enhanceResult' && this.activeModal === 'enhance') this.renderEnhanceModal();
        else if ((type === 'mapChanged' || type === 'mapUnlocked') && this.activeModal === 'maps') this.renderMapsModal();
      };

      this.applyStaticPixelIcons();
      this.renderLogs();
      this.updateHUD();
    }

    pxIconHtml(kind, key, color = '#d9b872', sub = '', size = 22) {
      const PA = global.PIXEL_ART;
      const url = PA && PA.getIconDataUrl ? PA.getIconDataUrl(kind, key, color, sub) : '';
      if (!url) return '';
      return `<img class="px-ico" src="${url}" width="${size}" height="${size}" alt="" />`;
    }

    getLiveHeroPortraitUrl() {
      const e = this.engine;
      if (e.player && e.player.classId === 'carlotta') return 'assets/avatar_carlotta.png';
      return 'assets/avatar_rover.png';
    }

    applyStaticPixelIcons() {
      const map = [
        ['#btnNavChar .nav-ico', 'ui', 'bag', '#d6924a', 22],
        ['#btnNavSkills .nav-ico', 'ui', 'skills', '#38bdf8', 22],
        ['#btnNavCodex .nav-ico', 'ui', 'codex', '#c25e28', 22],
        ['#btnNavEnhance .nav-ico', 'ui', 'enhance', '#94a3b8', 22],
        ['#btnNavMaps .nav-ico', 'ui', 'maps', '#d9c398', 22],
        ['#btnNavAuto .nav-ico', 'ui', 'auto', '#94a3b8', 22],
      ];
      map.forEach(([sel, k, key, col, sz]) => {
        const el = document.querySelector(sel);
        const h = this.pxIconHtml(k, key, col, '', sz);
        if (el && h) el.innerHTML = h;
      });
    }

    // 动态渲染 5 格自由装配技能栏 + Q 药剂 + F 内挂
    buildSkillBar() {
      const bar = document.getElementById('skillBar');
      bar.innerHTML = '';

      for (let idx = 0; idx < 5; idx++) {
        const skillId = this.engine.hotbar[idx];
        const sk = skillId ? D.ACTIVE_SKILL_MAP[skillId] : null;
        const div = document.createElement('div');
        div.id = 'hbslot_' + idx;

        if (!sk) {
          div.className = 'skill-slot empty-slot';
          div.title = `空技能槽 [${idx + 1}]：点击打开技能树解锁并自由装配技能`;
          div.innerHTML = `
            <span class="sk-key">${idx + 1}</span>
            <span class="sk-icon" style="color:#64748b;font-size:16px;">＋</span>
            <span class="sk-name" style="color:#64748b">待装配</span>
          `;
          div.addEventListener('click', () => {
            this.selectedHotbarSlot = idx;
            this.openModal('skills');
          });
        } else {
          const br = this.engine.getSkillBranch(sk.id);
          const brTxt = br ? `\n机制分支：${sk.branches[br].name} — ${sk.branches[br].desc}` : '';
          const costStr = sk.energyDelta > 0 ? `+${sk.energyDelta}` : (sk.energyDelta < 0 ? `${sk.energyDelta}` : '');
          const costCol = sk.energyDelta > 0 ? '#4ade80' : '#38bdf8';
          const isDragonEmblem = sk.id === 'mast_dragon';
          const isCarlottaEmblem = sk.id === 'c_ult_fatal' || sk.id === 'c_ult_mirrors';
          const pxSk = this.pxIconHtml('skill', sk.id, sk.color, this.engine.player.classId, 26);
          div.className = 'skill-slot' + ((isDragonEmblem || isCarlottaEmblem) ? ' dragon-slot' : '');
          div.title = `${sk.name} [${idx + 1}] (${sk.category})\n${sk.desc}${brTxt}`;
          div.innerHTML = `
            <span class="sk-key">${idx + 1}</span>
            ${costStr ? `<span class="sk-cost" style="color:${costCol}">${costStr}</span>` : ''}
            <span class="sk-icon">${pxSk || sk.icon}</span>
            <span class="sk-name">${sk.name.slice(0, 4)}</span>
            <div class="sk-cd-mask" id="cd_slot_${idx}"></div>
          `;
          div.addEventListener('click', () => this.engine.castHotbarSlot(idx));
        }
        bar.appendChild(div);
      }

      const pot = document.createElement('div');
      pot.className = 'skill-slot';
      pot.id = 'btnPotionSlot';
      pot.title = '瞬回声痕药剂 [Q]：立即回复 40% 生命';
      pot.innerHTML = `<span class="sk-key">Q</span><span class="sk-icon">${this.pxIconHtml('ui', 'potion', '#e11d48', '', 26) || '✚'}</span><span class="sk-name">声痕药</span><div class="sk-cd-mask" id="cd_potion"></div>`;
      pot.addEventListener('click', () => this.engine.usePotion(true));
      bar.appendChild(pot);

      const autoBtn = document.createElement('button');
      autoBtn.className = 'ww-btn ' + (this.engine.auto.enabled ? 'active' : '');
      autoBtn.id = 'btnToggleAuto';
      autoBtn.style.height = '56px';
      autoBtn.style.flexDirection = 'column';
      autoBtn.style.justifyContent = 'center';
      autoBtn.style.minWidth = '66px';
      autoBtn.title = '一键切换免费智能内挂 [F]';
      autoBtn.innerHTML = `<span>${this.pxIconHtml('ui', 'auto', '#5eead4', '', 20) || '✦'}</span><span id="autoBtnLabel">${this.engine.auto.enabled ? '挂机中' : '手动中'}</span>`;
      autoBtn.addEventListener('click', () => this.toggleAuto());
      bar.appendChild(autoBtn);
    }

    bindStaticEvents() {
      document.getElementById('btnOpenCharAvatar').addEventListener('click', () => this.openModal('char'));
      document.getElementById('btnNavChar').addEventListener('click', () => this.openModal('char'));
      document.getElementById('btnNavSkills').addEventListener('click', () => this.openModal('skills'));
      document.getElementById('btnNavCodex').addEventListener('click', () => this.openModal('codex'));
      document.getElementById('btnNavEnhance').addEventListener('click', () => this.openModal('enhance'));
      document.getElementById('btnNavMaps').addEventListener('click', () => this.openModal('maps'));
      document.getElementById('btnQuickMaps').addEventListener('click', () => this.openModal('maps'));
      document.getElementById('btnNavAuto').addEventListener('click', () => this.openModal('auto'));
      const btnCharSel = document.getElementById('btnOpenCharSelect');
      if (btnCharSel) btnCharSel.addEventListener('click', () => { this.closeMobileMenu(); this.openModal('char_select'); });
      document.getElementById('btnOpenWardrobe').addEventListener('click', () => { this.closeMobileMenu(); this.openModal('wardrobe'); });
      document.getElementById('btnBackCity').addEventListener('click', () => { this.closeMobileMenu(); this.engine.enterMap('biqi_city'); });
      document.getElementById('btnReturnBattle').addEventListener('click', () => {
        const dst = this.engine.lastCombatMapId || 'biqi_wild';
        this.engine.enterMap(dst);
      });

      const menuBtn = document.getElementById('btnToggleMenu');
      const menuEl = document.getElementById('topActionsMenu');
      if (menuBtn && menuEl) {
        menuBtn.addEventListener('click', ev => { ev.stopPropagation(); menuEl.classList.toggle('open'); });
        document.addEventListener('click', () => menuEl.classList.remove('open'));
      }

      document.getElementById('btnMute').addEventListener('click', () => {
        SFX.setMuted(!SFX.muted);
        this.updateMuteBtn();
        this.engine.saveGame(true);
      });
      document.getElementById('btnSaveNow').addEventListener('click', () => { this.closeMobileMenu(); this.engine.saveGame(false); });

      if (this.sheetBackdropEl) {
        this.sheetBackdropEl.addEventListener('click', e => {
          if (e.target === this.sheetBackdropEl) this.closeItemSheet();
        });
      }

      document.getElementById('btnTrackBoss').addEventListener('click', () => {
        const boss = this.engine.mobs.find(m => m.isBoss);
        if (boss) {
          this.engine.player.targetId = boss.id;
          this.engine.player.moveTarget = { x: boss.x, y: boss.y };
        }
      });

      document.getElementById('modalClose').addEventListener('click', () => {
        if (this.activeModal !== 'v3_migrate' && !this.lockModal) this.closeModal();
      });
      this.backdropEl.addEventListener('click', e => {
        if (e.target === this.backdropEl && this.activeModal !== 'v3_migrate' && !this.lockModal) this.closeModal();
      });
      this.updateMuteBtn();
    }

    updateMuteBtn() {
      document.getElementById('btnMute').textContent = SFX.muted ? '🔇 已静音' : '🔊 音效开';
    }

    closeMobileMenu() {
      const m = document.getElementById('topActionsMenu');
      if (m) m.classList.remove('open');
    }

    isTouchUI() {
      return window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 960;
    }

    closeItemSheet() {
      if (this.sheetBackdropEl) this.sheetBackdropEl.classList.remove('open');
    }

    openItemSheet(item, isBagItem) {
      if (!item || !this.sheetBackdropEl || !this.sheetCardEl) return;
      const e = this.engine;
      const rar = D.RARITIES[item.rarity] || D.RARITIES[0];
      const cur = isBagItem ? e.equipped[item.slot] : null;
      const scoreDiff = cur ? item.score - cur.score : item.score;

      let aspectHtml = '';
      if (item.uniqueEffect && D.SIGNATURE_UNIQUE_MAP && D.SIGNATURE_UNIQUE_MAP[item.uniqueEffect.id]) {
        const sig = D.SIGNATURE_UNIQUE_MAP[item.uniqueEffect.id];
        aspectHtml = `<div class="tt-aspect" style="border-left-color:${sig.color};background:rgba(225,29,72,0.14);"><div style="font-weight:700;color:#fda4af;margin-bottom:2px;">♛ 传世暗金 · ${sig.name} <span style="color:#cbd5e1;font-weight:400;">[${sig.min}~${sig.max}${sig.unit}]</span></div><div>${sig.desc(item.uniqueEffect.val)}</div></div>`;
      } else if (item.aspect && D.ASPECT_MAP[item.aspect.id]) {
        const cfg = D.ASPECT_MAP[item.aspect.id];
        aspectHtml = `<div class="tt-aspect"><div style="font-weight:700;color:#fbbf24;margin-bottom:2px;">♛ ${cfg.name} ${item.aspect.imprinted ? '(已刻印)' : ''} <span style="color:#cbd5e1;font-weight:400;">[${cfg.min}~${cfg.max}${cfg.unit}]</span></div><div>${cfg.desc(item.aspect.val)}</div></div>`;
      }
      let specialHtml = '';
      if (item.specialEffect && D.SPECIAL_EFFECTS[item.specialEffect]) {
        const sp = D.SPECIAL_EFFECTS[item.specialEffect];
        specialHtml = `<div class="tt-special" style="border-left-color:${sp.color}"><b style="color:${sp.color}">◈ 传奇特技 · ${sp.name}</b><br/>${sp.desc}</div>`;
      }
      let setHtml = '';
      if (item.setId && D.SETS[item.setId]) {
        const s = D.SETS[item.setId];
        setHtml = `<div class="tt-set"><div style="color:${s.color};font-weight:700;">★ ${s.name}</div><div>[2件] ${s.bonuses[2].desc}</div><div>[4件] ${s.bonuses[4].desc}</div><div>[6件] ${s.bonuses[6].desc}</div></div>`;
      }

      const diffHtml = isBagItem
        ? (scoreDiff >= 0 ? `<span class="tt-diff-up">▲ 对比当前装备 +${scoreDiff} 评分</span>` : `<span class="tt-diff-dn">▼ 对比当前装备 ${scoreDiff} 评分</span>`)
        : `<span style="color:#fbbf24">当前穿戴 · 部位无损强化 +${e.slotEnhance[item.slot].lv}</span>`;

      const actionsHtml = isBagItem ? `
        <div class="sheet-actions">
          <button class="ww-btn active" id="shEquipBtn" style="justify-content:center;">⚔ 穿戴装备</button>
          <button class="ww-btn gold" id="shLockBtn" style="justify-content:center;">${item.locked ? '🔓 解锁装备' : '🔒 锁定防回收'}</button>
          ${item.rarity === 6
            ? `<button class="ww-btn danger" id="shExtractBtn" style="grid-column:1/-1;justify-content:center;">♛ 分解暗金并收录威能进法典</button>`
            : `<button class="ww-btn danger" id="shSalvageBtn" style="justify-content:center;">♻ 回收换金币/矿</button><button class="ww-btn" id="shCloseBtn" style="justify-content:center;">关闭</button>`
          }
          ${item.rarity === 6 ? `<button class="ww-btn" id="shCloseBtn" style="grid-column:1/-1;justify-content:center;">关闭</button>` : ''}
        </div>
      ` : `
        <div class="sheet-actions">
          <button class="ww-btn gold" id="shGoEnhanceBtn" style="justify-content:center;">⚒ 前往部位强化</button>
          <button class="ww-btn" id="shCloseBtn" style="justify-content:center;">关闭</button>
        </div>
      `;

      this.sheetCardEl.style.borderColor = rar.color;
      this.sheetCardEl.innerHTML = `
        <div class="tt-head">
          <span class="tt-name" style="color:${item.rarity === 6 ? '#fde68a' : rar.color}">${item.rarity === 6 ? '♛ ' : ''}${item.name}</span>
          <span style="font-size:12px;color:${rar.color}">${rar.name} · T${item.tier}</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12px;color:#94a3b8;margin-bottom:6px;">
          <span>部位：${D.SLOT_MAP[item.slot].name}</span>
          <span style="color:${item.reqLv > e.player.lv ? '#f87171' : '#cbd5e1'}">穿戴需求 Lv.${item.reqLv}</span>
        </div>
        <div style="margin-bottom:7px;font-size:12px;">${diffHtml}</div>
        <div style="font-size:12px;line-height:1.6;">
          ${item.atk ? `<div>基础攻击：<b style="color:#fff">+${item.atk}</b></div>` : ''}
          ${item.def ? `<div>基础防御：<b style="color:#fff">+${item.def}</b></div>` : ''}
          ${item.hp  ? `<div>基础生命：<b style="color:#fff">+${item.hp}</b></div>` : ''}
        </div>
        ${item.affixes && item.affixes.length > 0 ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);font-size:12px;">${item.affixes.map(af => `<div class="tt-affix">✦ ${fmtAffix(af)}</div>`).join('')}</div>` : ''}
        ${aspectHtml}${specialHtml}${setHtml}
        ${actionsHtml}
      `;
      this.sheetBackdropEl.classList.add('open');

      const closeBtn = document.getElementById('shCloseBtn');
      if (closeBtn) closeBtn.addEventListener('click', () => this.closeItemSheet());
      const eqBtn = document.getElementById('shEquipBtn');
      if (eqBtn) eqBtn.addEventListener('click', () => { e.equipItem(item.id); this.closeItemSheet(); });
      const lkBtn = document.getElementById('shLockBtn');
      if (lkBtn) lkBtn.addEventListener('click', () => { e.toggleLockItem(item.id); this.openItemSheet(item, true); });
      const svBtn = document.getElementById('shSalvageBtn');
      if (svBtn) svBtn.addEventListener('click', () => {
        if (item.locked) { e.addLog('已锁定，请先点解锁再回收！', '#fbbf24'); return; }
        const v = e.salvageValue(item);
        const idx = e.bag.findIndex(x => x.id === item.id);
        if (idx !== -1) { e.bag.splice(idx, 1); e.player.gold += v.gold; e.player.ore += v.ore; SFX.playPickup(); e.emit('inventoryChanged'); }
        this.closeItemSheet();
      });
      const exBtn = document.getElementById('shExtractBtn');
      if (exBtn) exBtn.addEventListener('click', () => { e.extractUniqueItem(item.id); this.closeItemSheet(); });
      const goEnh = document.getElementById('shGoEnhanceBtn');
      if (goEnh) goEnh.addEventListener('click', () => { this.closeItemSheet(); this.selectedEnhanceSlot = item.slot; this.openModal('enhance'); });
    }

    toggleAuto() {
      this.engine.auto.enabled = !this.engine.auto.enabled;
      this.engine.addLog(this.engine.auto.enabled ? '✦ 已开启智能内挂：自动释放装配的暗黑4技能循环、躲避精英词缀与 Boss 红圈。' : '已切换手动操作模式。', '#5eead4');
      this.updateHUD();
    }

    updateHUD() {
      const e = this.engine;
      const p = e.player;
      const st = e.stats;
      const map = D.MAP_BY_ID[e.currentMapId];

      const cls = e.getClassConfig();
      const maxEn = e.getMaxEnergy();
      const avImg = document.getElementById('hudAvatarImg');
      const livePxUrl = this.getLiveHeroPortraitUrl();
      if (avImg && livePxUrl && avImg.getAttribute('src') !== livePxUrl) {
        avImg.setAttribute('src', livePxUrl);
        avImg.setAttribute('alt', cls ? cls.name : '角色');
        avImg.classList.add('px-avatar');
      }

      document.getElementById('hudLv').textContent = 'Lv.' + p.lv;
      document.getElementById('hudName').textContent = p.name;
      document.getElementById('hudPower').textContent = '战力 ' + st.power.toLocaleString();

      const hpPct = Math.max(0, Math.min(100, (p.hp / st.maxHp) * 100));
      const enPct = Math.max(0, Math.min(100, (p.energy / maxEn) * 100));
      const expPct = Math.max(0, Math.min(100, (p.exp / D.expForLevel(p.lv)) * 100));
      const resName = (cls && cls.primaryResource && cls.primaryResource.name) || '声痕能量';

      document.getElementById('hudHpBar').style.width = hpPct.toFixed(1) + '%';
      document.getElementById('hudHpText').textContent = `${Math.ceil(p.hp).toLocaleString()} / ${st.maxHp.toLocaleString()}${p.shield > 0 ? ` (+${p.shield}盾)` : ''}`;
      document.getElementById('hudMpBar').style.width = enPct.toFixed(1) + '%';
      document.getElementById('hudMpText').textContent = `${resName} ${Math.floor(p.energy)} / ${maxEn}`;
      document.getElementById('hudExpBar').style.width = expPct.toFixed(1) + '%';

      // 珂莱塔次级资源槽：6 枚可塑晶质 + 灵萃进度条/终幕就绪高亮
      const subRow = document.getElementById('hudSubResRow');
      if (subRow) {
        if (e.isCarlotta()) {
          subRow.style.display = 'flex';
          const sr = p.secondaryResources || {};
          const cCnt = sr.crystals || 0;
          const maxC = e.getMaxCrystals ? e.getMaxCrystals() : 6;
          const maxSub = e.getSubstanceThreshold();
          const subPct = sr.finaleReady ? 100 : Math.min(100, Math.round(((sr.substance || 0) / maxSub) * 100));
          let pips = '';
          for (let i = 0; i < maxC; i++) pips += `<span class="crystal-pip ${i < cCnt ? 'lit' : ''}"></span>`;
          subRow.innerHTML = `
            <div class="crystal-pips" title="可塑晶质 (${cCnt}/${maxC})">${pips}</div>
            <div class="substance-mini-wrap" title="灵萃 (${sr.finaleReady ? '终幕就绪!' : Math.floor(sr.substance || 0) + '/' + maxSub})">
              <div class="substance-mini-fill ${sr.finaleReady ? 'finale' : ''}" style="width:${subPct}%"></div>
              <div class="substance-mini-text">${sr.finaleReady ? '♛ 终幕就绪' : `灵萃 ${Math.floor(sr.substance || 0)}/${maxSub}`}</div>
            </div>
          `;
        } else {
          subRow.style.display = 'none';
        }
      }

      document.getElementById('hudGold').textContent = p.gold.toLocaleString();
      document.getElementById('hudOre').textContent = p.ore.toLocaleString();

      const pen = e.getCurrentMapPenalty();
      document.getElementById('hudMapName').textContent = map.name;
      const retBtn = document.getElementById('btnReturnBattle');
      if (retBtn) retBtn.style.display = map.safe ? 'inline-flex' : 'none';
      const subEl = document.getElementById('hudMapSub');
      if (pen.suppressed) {
        subEl.innerHTML = `<span style="color:#f43f5e;font-weight:700;">☠ 越级 -${pen.reductionPct}%</span>`;
      } else {
        subEl.textContent = map.sub;
      }

      document.getElementById('hudCoords').textContent = `${Math.round(p.x / 10)}, ${Math.round(p.y / 10)}`;
      document.getElementById('bagCountBadge').textContent = `${e.bag.length}/${e.bagCap}`;

      const availPts = e.getAvailableSkillPoints();
      const spEl = document.getElementById('skillPtsBadge');
      if (spEl) spEl.textContent = availPts > 0 ? `+${availPts}` : '';
      const cxEl = document.getElementById('codexBadge');
      if (cxEl) {
        const clsAsps = e.getClassAspects();
        const unlockedCls = clsAsps.filter(a => e.codex[a.id] > 0).length;
        cxEl.textContent = `${unlockedCls}/${clsAsps.length}`;
      }

      const bossStatusEl = document.getElementById('hudBossStatus');
      const trackBtn = document.getElementById('btnTrackBoss');
      if (map.safe) {
        bossStatusEl.innerHTML = '<span style="color:#4ade80;">安全区 · 自动回满状态</span>';
        trackBtn.style.display = 'none';
      } else {
        const liveBoss = e.mobs.find(m => m.isBoss);
        if (liveBoss) {
          bossStatusEl.innerHTML = `<span class="boss-alive">♛ ${liveBoss.name} Lv.${liveBoss.lv}</span>`;
          trackBtn.style.display = 'inline-flex';
        } else {
          bossStatusEl.innerHTML = `<span style="color:#94a3b8;">${map.boss.name}: <b style="color:#fbbf24">${fmtTime(e.bossTimers[map.id] || 0)}</b></span>`;
          trackBtn.style.display = 'none';
        }
      }

      // 动态更新 5 格自由技能栏 CD、免费二段连招高光与能量不足灰显
      const sr = p.secondaryResources || {};
      for (let i = 0; i < 5; i++) {
        const sid = e.hotbar[i];
        const slotEl = document.getElementById('hbslot_' + i);
        const maskEl = document.getElementById('cd_slot_' + i);
        if (!sid || !slotEl || !maskEl) continue;
        const sk = D.ACTIVE_SKILL_MAP[sid];
        const inGunDance = sid === 'c_ult_fatal' && (sr.gunDanceTimer || 0) > 0 && (sr.gunDanceShots || 0) > 0;
        const cd = inGunDance ? (sr.gunDanceShotCd || 0) : (p.skillCds[sid] || 0);
        if (cd > 0.08) {
          slotEl.classList.add('on-cd');
          maskEl.textContent = cd >= 1 ? Math.ceil(cd) : cd.toFixed(1);
        } else {
          slotEl.classList.remove('on-cd');
        }
        const freeDazzle = sid === 'c_core_dazzle' && (sr.freeDazzleTimer || 0) > 0;
        const freeImminent = sid === 'c_core_imminent' && !!sr.finaleReady;
        slotEl.classList.toggle('free-chain', freeDazzle || freeImminent || inGunDance);

        let need = sk.energyDelta < 0 ? -sk.energyDelta : 0;
        if (need > 0 && e.isPlayerInFieldBuff()) need = Math.round(need * 0.6);
        if (need > 0 && e.isCarlotta() && e.isTheaterDiscountActive()) need = Math.round(need * 0.65);
        const free = freeDazzle || freeImminent || (p.overdriveTimer > 0 && e.getSkillBranch('ult_overdrive') === 'A');
        if (need > 0 && !free && p.energy < need) slotEl.classList.add('no-energy');
        else slotEl.classList.remove('no-energy');
      }

      const potEl = document.getElementById('btnPotionSlot');
      const potMask = document.getElementById('cd_potion');
      if (potEl && potMask) {
        if (p.potionCd > 0.05) { potEl.classList.add('on-cd'); potMask.textContent = p.potionCd.toFixed(1); }
        else potEl.classList.remove('on-cd');
      }

      const autoBtn = document.getElementById('btnToggleAuto');
      const autoLabel = document.getElementById('autoBtnLabel');
      if (autoBtn && autoLabel) {
        autoBtn.classList.toggle('active', e.auto.enabled);
        autoLabel.textContent = e.auto.enabled ? '挂机中' : '手动中';
      }

      if (this.activeModal === 'maps') {
        D.MAPS.forEach(m => {
          if (m.safe) return;
          const el = document.getElementById('map_boss_cd_' + m.id);
          if (!el) return;
          if (m.index > e.unlockedMapIdx) el.innerHTML = '<span style="color:#64748b">未解锁</span>';
          else if ((m.id === e.currentMapId && e.mobs.some(x => x.isBoss)) || (e.bossTimers[m.id] || 0) <= 0) {
            el.innerHTML = `<span class="boss-alive">♛ ${m.boss.name} (Lv.${m.boss.lv}) 已刷新!</span>`;
          } else {
            el.innerHTML = `<span style="color:#94a3b8">${m.boss.name} 倒计时: <b style="color:#fbbf24">${fmtTime(e.bossTimers[m.id])}</b></span>`;
          }
        });
      }
    }

    renderLogs() {
      const list = document.getElementById('logList');
      list.innerHTML = this.engine.logs.slice(0, 26).map(l =>
        `<div><span class="log-ts">[${l.ts}]</span><span style="color:${l.color}">${l.msg}</span></div>`
      ).join('');
    }

    openModal(name, extra = null) {
      if (this.activeModal === name && name !== 'offline' && name !== 'v3_migrate' && name !== 'char_select') {
        this.closeModal();
        return;
      }
      this.activeModal = name;
      this.lockModal = !!(extra && extra.firstTime);
      this.hideTooltip();
      this.backdropEl.classList.add('open');

      if (name === 'char') this.renderCharModal();
      else if (name === 'char_select') this.renderCharSelectModal(extra);
      else if (name === 'skills') this.renderSkillTreeModal();
      else if (name === 'codex') this.renderCodexModal();
      else if (name === 'wardrobe') this.renderWardrobeModal();
      else if (name === 'enhance') this.renderEnhanceModal();
      else if (name === 'maps') this.renderMapsModal();
      else if (name === 'auto') this.renderAutoModal();
      else if (name === 'offline') this.renderOfflineModal(extra);
      else if (name === 'v3_migrate') this.renderV3MigrateModal(extra);
    }

    closeModal() {
      this.activeModal = null;
      this.lockModal = false;
      this.hideTooltip();
      this.backdropEl.classList.remove('open');
    }

    // ========================================================
    // 多角色独立存档大厅 & 二选一职业建号界面
    // ========================================================
    renderCharSelectModal(opts = null) {
      const e = this.engine;
      const firstTime = !!(opts && opts.firstTime);
      const slots = e.listSaveSlots();
      this.modalTitleEl.innerHTML = firstTime
        ? `<span>✦ 选择你的首发职业 · 开启玛法共鸣征程</span>`
        : `<span>👥 角色大厅 · 多角色独立存档槽 (${slots.length}/4)</span>`;

      const slotsHtml = slots.length > 0 ? `
        <div style="font-size:13px;font-weight:700;color:var(--gold-bright);margin-bottom:8px;">◈ 已有独立角色存档（独立等级 / 装备 / 威能法典）</div>
        <div class="char-slots-bar">
          ${slots.map(s => {
            const cls = D.CLASS_MAP[s.classId] || D.CLASS_MAP.rover_thunder;
            return `
              <div class="char-slot-card ${s.active ? 'active' : ''}">
                <img class="char-slot-avatar" src="${cls.portrait}" alt="${cls.name}" />
                <div style="flex:1;min-width:0;">
                  <div style="font-size:13px;font-weight:700;color:${s.active ? '#5eead4' : '#fde68a'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${s.name} <span style="font-size:11px;color:#94a3b8;">Lv.${s.lv}</span>
                  </div>
                  <div style="font-size:10px;color:#cbd5e1;margin-top:2px;">${cls.name} · ${s.mapName}</div>
                  <div style="font-size:10px;color:#94a3b8;margin-top:2px;">斩怪 ${s.kills} · 领主 ${s.bossKills}</div>
                  <div style="display:flex;gap:5px;margin-top:6px;">
                    ${s.active
                      ? `<button class="ww-btn sm active" data-closehall="1" style="flex:1;justify-content:center;">✦ 当前游玩中</button>`
                      : `<button class="ww-btn sm gold" data-switchslot="${s.slotId}" style="flex:1;justify-content:center;">⚡ 切换进场</button>`
                    }
                    ${slots.length > 1 ? `<button class="ww-btn sm danger" data-delslot="${s.slotId}" title="删除该存档槽">🗑</button>` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : '';

      const canCreate = slots.length < 4;
      const createHtml = canCreate ? `
        <div style="font-size:13px;font-weight:700;color:var(--teal);margin-bottom:8px;">✦ 新建独立角色（从 Lv.1 完整开荒体验）</div>
        <div class="class-pick-grid">
          ${D.CLASSES.map(cls => {
            const isC = cls.id === 'carlotta';
            const accent = isC ? '#38bdf8' : '#fbbf24';
            return `
              <div class="class-pick-card ${isC ? 'carlotta' : ''}">
                <div class="class-pick-art">
                  <img src="${cls.card}" alt="${cls.name}" />
                  <img class="class-pick-emblem" src="${cls.emblem}" alt="${cls.name}徽章" />
                  <div class="class-pick-overlay">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <span style="font-size:19px;font-weight:800;color:#fff;text-shadow:0 2px 8px #000;">${cls.name}</span>
                      <span style="font-size:10px;padding:2px 7px;border:1px solid ${accent};color:${accent};background:rgba(8,12,20,0.82);">${cls.elementLabel}</span>
                    </div>
                    <div style="font-size:11px;color:#e2e8f0;margin-top:2px;">${cls.title}</div>
                  </div>
                </div>
                <div class="class-pick-body">
                  <div style="font-size:11px;font-weight:700;color:${accent};">${cls.archetype}</div>
                  <ul class="class-pick-list">
                    ${(cls.highlights || []).map(h => `<li>${h}</li>`).join('')}
                  </ul>
                  <div style="margin-top:auto;padding-top:6px;display:flex;flex-direction:column;gap:6px;">
                    <input class="class-name-input" id="newName_${cls.id}" maxlength="12" placeholder="自定义角色名（默认：${cls.name}）" />
                    <button class="ww-btn ${isC ? 'active' : 'gold'}" data-createclass="${cls.id}" style="width:100%;justify-content:center;font-weight:700;">
                      ✦ 选择【${cls.name}】开启征程
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `<div style="padding:12px;text-align:center;color:#94a3b8;font-size:12px;">已达到 4 个角色槽位上限，删除任意闲置槽位后可新建角色。</div>`;

      this.modalBodyEl.innerHTML = slotsHtml + createHtml;

      this.modalBodyEl.querySelectorAll('[data-closehall]').forEach(btn => {
        btn.addEventListener('click', () => this.closeModal());
      });
      this.modalBodyEl.querySelectorAll('[data-switchslot]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (e.switchCharacterSlot(btn.dataset.switchslot)) {
            this.buildSkillBar();
            this.updateHUD();
            this.renderLogs();
            this.closeModal();
          }
        });
      });
      this.modalBodyEl.querySelectorAll('[data-delslot]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (confirm('确定永久删除该独立角色存档吗？此操作无法撤销！')) {
            e.deleteCharacterSlot(btn.dataset.delslot);
            this.buildSkillBar();
            this.updateHUD();
            this.renderCharSelectModal({ firstTime: e.listSaveSlots().length === 0 });
          }
        });
      });
      this.modalBodyEl.querySelectorAll('[data-createclass]').forEach(btn => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.createclass;
          const inp = document.getElementById('newName_' + cid);
          const customName = inp ? inp.value.trim() : '';
          if (e.createCharacterSlot(cid, customName || null)) {
            this.buildSkillBar();
            this.updateHUD();
            this.renderLogs();
            this.closeModal();
          }
        });
      });
    }

    // ========================================================
    // 0. v4.0 检测到旧版存档二选一弹窗
    // ========================================================
    renderV3MigrateModal(legacyData) {
      const e = this.engine;
      const fromVer = (legacyData && legacyData.version) || 1;
      this.modalTitleEl.innerHTML = `<span>✦ v4.0 暗黑4 2.0 底层框架 · 存档升级</span>`;
      const oldLv = legacyData && legacyData.player ? legacyData.player.lv : 1;
      const oldUniques = Array.isArray(legacyData.bag) ? legacyData.bag.filter(i => i.rarity === 6).length : 0;

      this.modalBodyEl.innerHTML = `
        <div style="padding:8px 4px;line-height:1.65;">
          <div style="font-size:15px;font-weight:700;color:var(--gold-bright);margin-bottom:8px;">检测到本地 v${fromVer} 旧版存档（Lv.${oldLv} · 背包含 ${oldUniques} 件暗金）</div>
          <div style="font-size:12px;color:#cbd5e1;margin-bottom:14px;">
            本次 <b>v4.0 D4 2.0+ 底层框架升级</b> 新增与重构了：<br/>
            • <b>正交技能标签 + 标签转嫁 + 幸运一击</b>：全技能纳入动态标签与幸运一击归一化，暗金威能支持跨标签联动。<br/>
            • <b>收口乘区 + 强固压制 + 平滑护甲曲线</b>：暴击/易伤/压制采用固定基础乘区，新增强固减伤与 Boss 共振失谐（踉跄条）。<br/>
            • <b>职业专精·苍龙灵契</b>：Lv.10/25/45 解锁 3 阶「青龙 100% 继承协战 vs 献祭独狼乘区」随时切换！
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(230px, 1fr));gap:12px;">
            <div style="padding:14px;background:rgba(217,184,114,0.08);border:1.5px solid var(--border-gold);clip-path:var(--cut-sm);">
              <div style="font-size:14px;font-weight:700;color:var(--gold-bright);margin-bottom:6px;">↺ 安全升级至 v4.0（推荐）</div>
              <div style="font-size:11px;color:#cbd5e1;margin-bottom:12px;">${fromVer >= 3 ? `无损保留你的 Lv.${oldLv} 等级、技能配招、威能法典、装备与部位强化，直接启用 v4.0 底层框架与苍龙灵契！` : `保留你的 Lv.${oldLv} 等级、金币、黑铁矿与部位强化，按等级补发技能点并清理旧版溢出暗金。`}（旧档自动备份）</div>
              <button class="ww-btn gold" id="btnChooseMigrateV3" style="width:100%;justify-content:center;">安全迁移至 v4.0</button>
            </div>
            <div style="padding:14px;background:rgba(94,234,212,0.08);border:1.5px solid var(--teal);clip-path:var(--cut-sm);">
              <div style="font-size:14px;font-weight:700;color:var(--teal);margin-bottom:6px;">✦ 开启全新 v4.0 赛季档</div>
              <div style="font-size:11px;color:#cbd5e1;margin-bottom:12px;">从 Lv.1 完整体验 v4.0 平滑护甲曲线、苍龙灵契与 Boss 共振失谐破防成长节奏！（旧档自动保留备份）</div>
              <button class="ww-btn active" id="btnChooseFreshV3" style="width:100%;justify-content:center;">开启全新 v4.0 赛季</button>
            </div>
          </div>
        </div>
      `;

      document.getElementById('btnChooseFreshV3').addEventListener('click', () => {
        e.startFreshV3FromLegacy();
        this.buildSkillBar();
        this.updateHUD();
        this.closeModal();
      });
      document.getElementById('btnChooseMigrateV3').addEventListener('click', () => {
        e.migrateLegacySave(legacyData);
        this.buildSkillBar();
        this.updateHUD();
        this.closeModal();
        this.openModal('skills');
      });
    }

    // ========================================================
    // 1. 暗黑4 12主动技能树 + 二选一机制改造 + 自由装配 5 格技能栏
    // ========================================================
    renderSkillTreeModal() {
      const e = this.engine;
      const avail = e.getAvailableSkillPoints();
      const spent = e.getSpentSkillPoints();
      const total = e.getTotalSkillPoints();

      this.modalTitleEl.innerHTML = `<span>✦ 暗黑4 主动技能树 · 机制改造与自由配招</span>`;

      // 顶部：5 格自由技能栏配招槽
      const hotbarHtml = e.hotbar.map((sid, idx) => {
        const sk = sid ? D.ACTIVE_SKILL_MAP[sid] : null;
        const picking = this.selectedHotbarSlot === idx;
        return `
          <div class="hb-slot-card ${picking ? 'picking' : ''}" data-pickhb="${idx}">
            <div style="font-size:10px;color:${picking ? '#5eead4' : '#94a3b8'};">按键 [${idx + 1}] ${picking ? '· 待装配' : ''}</div>
            <div style="font-size:13px;font-weight:700;color:${sk ? sk.color : '#64748b'};margin-top:3px;">
              ${sk ? `${sk.icon} ${sk.name}` : '空槽位'}
            </div>
          </div>
        `;
      }).join('');

      // 6 层技能集群
      const clustersHtml = D.SKILL_CLUSTERS.map(cl => {
        const spentBefore = e.getTierSpentBefore(cl.tier);
        const lvOk = e.player.lv >= cl.reqLv;
        const ptsOk = spentBefore >= cl.reqSpent;
        const unlocked = lvOk && ptsOk;

        if (cl.tier === 6) {
          // 第 6 层：终极关键被动三选一（按当前职业分流）
          const keysHtml = e.getClassKeystones().map(k => {
            const active = e.keystone === k.id;
            return `
              <div class="st-node keystone ${active ? 'invested' : ''} ${!unlocked ? 'locked' : ''}" data-keystone="${k.id}">
                <div class="st-node-top">
                  <span style="color:${active ? '#fde68a' : k.color}">${k.icon} ${k.name}</span>
                  <span class="st-node-rank">${active ? '已激活' : '三选一'}</span>
                </div>
                <div class="st-node-desc">${k.desc}</div>
              </div>
            `;
          }).join('');
          return `
            <div class="st-tier-block ${unlocked ? 'unlocked' : ''}">
              <div class="st-tier-head">
                <span style="font-weight:700;color:${cl.color}">${cl.name}</span>
                <span style="color:${unlocked ? '#4ade80' : '#f87171'}">
                  ${unlocked ? '✓ 已解锁（消耗1点激活，激活后可免费切换）' : `🔒 需 Lv.${cl.reqLv}（当前${e.player.lv}）且前层投入 ${cl.reqSpent} 点（当前${spentBefore}）`}
                </span>
              </div>
              <div class="st-nodes-row">${keysHtml}</div>
            </div>
          `;
        }

        const skills = e.getClassSkills().filter(s => s.tier === cl.tier);
        const cardsHtml = skills.map(sk => {
          const rank = e.getSkillRank(sk.id);
          const br = e.getSkillBranch(sk.id);
          const slotIdx = e.hotbar.indexOf(sk.id);
          const energyTag = sk.energyDelta > 0 ? `产+${sk.energyDelta}能` : (sk.energyDelta < 0 ? `耗${-sk.energyDelta}能` : `CD ${sk.cd}s`);
          const canUp = e.canUpgradeActiveSkill(sk.id);
          const effTags = e.getEffectiveSkillTags ? Array.from(e.getEffectiveSkillTags(sk.id)) : (sk.tags || []);
          const baseSet = new Set(sk.tags || []);
          const tagsHtml = effTags.map(t => {
            const info = (D.TAG_LABELS && D.TAG_LABELS[t]) || { name: t, color: '#94a3b8' };
            const injected = !baseSet.has(t);
            return `<span style="display:inline-block;padding:0 4px;margin-right:3px;border-radius:3px;font-size:9px;border:1px solid ${injected ? '#fbbf24' : info.color};color:${injected ? '#fde68a' : info.color};background:${injected ? 'rgba(251,191,36,0.18)' : 'rgba(15,23,42,0.55)'};">${injected ? '★' : ''}${info.name}</span>`;
          }).join('');
          const lhcPct = Math.round((sk.lhc || 0) * (1 + (e.stats ? e.stats.luckyHit : 0)) * 100);

          return `
            <div class="st-node ${rank > 0 ? 'invested' : ''} ${!unlocked ? 'locked' : ''}">
              <div class="st-node-top">
                <span style="color:${rank > 0 ? sk.color : '#cbd5e1'}">${sk.icon} ${sk.name}</span>
                <span class="st-node-rank">Lv.${rank}/${sk.maxRank}</span>
              </div>
              <div style="font-size:10px;color:#94a3b8;display:flex;justify-content:space-between;align-items:center;">
                <span>${energyTag} · 幸运 ${Math.min(100, lhcPct)}%</span>
                <span>${slotIdx !== -1 ? `<b style="color:#4ade80;">✓ 已装 [${slotIdx + 1}]</b>` : ''}</span>
              </div>
              <div style="margin:3px 0 2px;">${tagsHtml}</div>
              <div class="st-node-desc">${sk.desc}</div>
              ${sk.enhanced ? `<div style="font-size:10px;color:#7dd3fc;margin:2px 0 4px;line-height:1.35;">✦ ${sk.enhanced}</div>` : ''}

              <div style="display:flex;gap:5px;margin-top:4px;">
                <button class="ww-btn sm ${canUp.ok ? 'gold' : ''}" data-upskill="${sk.id}" style="flex:1;justify-content:center;${!canUp.ok ? 'opacity:0.45;' : ''}">
                  ${rank === 0 ? '+ 解锁技能' : (rank < sk.maxRank ? '+ 升1级' : '已满级')}
                </button>
                ${rank > 0 ? `<button class="ww-btn sm active" data-equipskill="${sk.id}" style="flex:1;justify-content:center;">装入槽位[${this.selectedHotbarSlot + 1}]</button>` : ''}
              </div>

              <div class="branch-row">
                <button class="branch-btn ${br === 'A' ? 'active' : ''}" data-brskill="${sk.id}" data-brkey="A" title="${sk.branches.A.desc}">
                  <b style="color:${br === 'A' ? '#5eead4' : '#e2e8f0'}">${br === 'A' ? '✓ ' : ''}A·${sk.branches.A.name}</b><br/>
                  <span>${sk.branches.A.desc}</span>
                </button>
                <button class="branch-btn ${br === 'B' ? 'active' : ''}" data-brskill="${sk.id}" data-brkey="B" title="${sk.branches.B.desc}">
                  <b style="color:${br === 'B' ? '#5eead4' : '#e2e8f0'}">${br === 'B' ? '✓ ' : ''}B·${sk.branches.B.name}</b><br/>
                  <span>${sk.branches.B.desc}</span>
                </button>
              </div>
            </div>
          `;
        }).join('');

        return `
          <div class="st-tier-block ${unlocked ? 'unlocked' : ''}">
            <div class="st-tier-head">
              <span style="font-weight:700;color:${cl.color}">${cl.name}</span>
              <span style="color:${unlocked ? '#4ade80' : '#f87171'}">
                ${unlocked ? '✓ 层级已解锁' : `🔒 需 Lv.${cl.reqLv}（当前${e.player.lv}）且前层投入 ${cl.reqSpent} 点（当前${spentBefore}）`}
              </span>
            </div>
            <div class="st-nodes-row" style="grid-template-columns:repeat(${skills.length === 2 ? 2 : 3}, 1fr);">${cardsHtml}</div>
          </div>
        `;
      }).join('');

      // 动态职业专精（漂泊战神=苍龙灵契 / 珂莱塔=莫塔里家族秘匣）
      const cls = e.getClassConfig();
      const specSys = (cls && cls.specSystem) || { name: '苍龙灵契（协战 / 献祭）', icon: '🐉', sacrificeLabel: '青龙', tiers: D.DRAGON_SPECS };
      const specsHtml = (specSys.tiers || []).map(sp => {
        const cur = e.getClassSpec ? e.getClassSpec(sp.tier) : null;
        const ok = e.player.lv >= sp.reqLv;
        return `
          <div style="background:rgba(15,23,42,0.55);border:1px solid ${ok ? 'rgba(94,234,212,0.28)' : 'rgba(148,163,184,0.16)'};padding:7px 8px;border-radius:4px;opacity:${ok ? 1 : 0.55};">
            <div style="font-size:11px;font-weight:700;color:${ok ? '#fde68a' : '#94a3b8'};display:flex;justify-content:space-between;margin-bottom:5px;">
              <span>${sp.name}</span><span>${ok ? '免费切换' : `🔒 Lv.${sp.reqLv}`}</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
              <button class="branch-btn ${cur === 'A' ? 'active' : ''}" data-spec-tier="${sp.tier}" data-spec-route="A" style="text-align:left;">
                <b style="color:${sp.A.color};">${cur === 'A' ? '✓ ' : ''}${sp.A.name}</b><br/><span>${sp.A.desc}</span>
              </button>
              <button class="branch-btn ${cur === 'B' ? 'active' : ''}" data-spec-tier="${sp.tier}" data-spec-route="B" style="text-align:left;">
                <b style="color:${sp.B.color};">${cur === 'B' ? '✓ ' : ''}${sp.B.name}</b><br/><span>${sp.B.desc}</span>
              </button>
            </div>
          </div>
        `;
      }).join('');

      this.modalBodyEl.innerHTML = `
        <div class="skill-tree-header">
          <div>
            <span style="font-size:14px;font-weight:700;color:var(--gold-bright);">可用技能点：<b style="color:#5eead4;font-size:17px;">${avail}</b></span>
            <span style="color:var(--text-sub);margin-left:10px;">已投入 ${spent}/${total} 点 · 解锁机制分支消耗1点，之后免费切A/B</span>
          </div>
          <button class="ww-btn sm danger" id="btnResetSkillTree">↺ 免费洗点</button>
        </div>
        <div style="font-size:12px;color:var(--teal);margin-bottom:6px;">✦ 自由技能栏配招（先点选下方槽位 [1~5]，再点击任意已解锁技能装入）：</div>
        <div class="hotbar-picker">${hotbarHtml}</div>
        <div style="margin:10px 0 12px;padding:10px;border:1px solid rgba(230,179,90,0.35);background:rgba(24,18,10,0.45);">
          <div style="font-size:12px;font-weight:700;color:#fbbf24;margin-bottom:6px;">${specSys.icon || '✦'} 职业专精 · ${specSys.name}（任选「献祭」则禁用${specSys.sacrificeLabel || '召唤物'}并激活强力本体独立乘区！）</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(260px, 1fr));gap:8px;">${specsHtml}</div>
        </div>
        ${clustersHtml}
      `;

      document.getElementById('btnResetSkillTree').addEventListener('click', () => e.resetSkillTree());
      this.modalBodyEl.querySelectorAll('[data-spec-tier]').forEach(btn => {
        btn.addEventListener('click', () => e.selectClassSpec(Number(btn.dataset.specTier), btn.dataset.specRoute));
      });
      this.modalBodyEl.querySelectorAll('[data-pickhb]').forEach(el => {
        el.addEventListener('click', () => { this.selectedHotbarSlot = Number(el.dataset.pickhb); this.renderSkillTreeModal(); });
      });
      this.modalBodyEl.querySelectorAll('[data-upskill]').forEach(btn => {
        btn.addEventListener('click', () => e.upgradeActiveSkill(btn.dataset.upskill));
      });
      this.modalBodyEl.querySelectorAll('[data-equipskill]').forEach(btn => {
        btn.addEventListener('click', () => e.equipSkillToHotbar(btn.dataset.equipskill, this.selectedHotbarSlot));
      });
      this.modalBodyEl.querySelectorAll('[data-brskill]').forEach(btn => {
        btn.addEventListener('click', () => e.selectSkillBranch(btn.dataset.brskill, btn.dataset.brkey));
      });
      this.modalBodyEl.querySelectorAll('[data-keystone]').forEach(el => {
        el.addEventListener('click', () => e.selectKeystone(el.dataset.keystone));
      });
    }

    // ========================================================
    // 2. 角色装备与背包面板
    // ========================================================
    renderCharModal() {
      const e = this.engine;
      const st = e.stats;
      const cls = e.getClassConfig();
      this.modalTitleEl.innerHTML = `<span>⚔ ${e.player.name} (${cls.name}) · 装备套装与背包</span><div style="display:flex;gap:6px;"><button class="ww-btn sm active" id="btnCharToSelect">👥 切换/建号</button><button class="ww-btn sm gold" id="btnCharToWardrobe">✨ 幻化</button></div>`;

      const slotsHtml = D.SLOTS.map(s => {
        const item = e.equipped[s.key];
        const enh = e.slotEnhance[s.key].lv;
        const rarColor = item ? D.RARITIES[item.rarity].color : '#64748b';
        const pxIco = this.pxIconHtml('item', s.key, item ? rarColor : '#475569', e.player.classId, 24);
        return `
          <div class="slot-card" data-eqslot="${s.key}" style="border-color:${item ? rarColor + 'aa' : 'rgba(200,168,107,0.22)'}">
            <div class="slot-card-top"><span style="display:inline-flex;align-items:center;gap:5px;">${pxIco}${s.name}</span><span class="slot-enh-tag">${enh > 0 ? '+' + enh : ''}</span></div>
            <div class="slot-item-name" style="color:${rarColor}">${item ? (item.rarity === 6 ? '♛ ' : '') + item.name : '未穿戴'}</div>
          </div>
        `;
      }).join('');

      const activeAspectKeys = Object.keys(e.activeAspects || {});
      const activeSigKeys = Object.keys(e.activeSignatureUniques || {});
      const sigHtml = activeSigKeys.map(uid => {
        const sig = D.SIGNATURE_UNIQUE_MAP && D.SIGNATURE_UNIQUE_MAP[uid];
        if (!sig) return '';
        const v = e.activeSignatureUniques[uid];
        return `<div class="set-chip" style="border-left-color:${sig.color};background:rgba(225,29,72,0.14);">
          <div style="color:#fda4af;font-weight:700;">♛ 传世暗金·${sig.name} [${v}${sig.unit}]</div>
          <div style="color:#cbd5e1;">${sig.desc(v)}</div>
        </div>`;
      }).join('');
      const aspectsHtml = sigHtml + activeAspectKeys.map(aid => {
        const cfg = D.ASPECT_MAP[aid];
        const v = e.activeAspects[aid];
        return `<div class="set-chip" style="border-left-color:#e6b35a;background:rgba(168,118,45,0.14);">
          <div style="color:#fde68a;font-weight:700;">♛ ${cfg.name} [${v}${cfg.unit}]</div>
          <div style="color:#cbd5e1;">${cfg.desc(v)}</div>
        </div>`;
      }).join('');

      const setsHtml = st.activeSets.length > 0
        ? st.activeSets.map(s => `
            <div class="set-chip" style="border-left-color:${s.color}">
              <div style="color:${s.color};font-weight:700;">${s.name} (${s.count}/6)</div>
              ${s.unlocked.length > 0 ? s.unlocked.map(u => `<div style="color:#4ade80;">✓ [${u.pieces}件] ${u.desc}</div>`).join('') : `<div style="color:#64748b;">再穿戴 ${2 - s.count} 件激活 2 件套</div>`}
            </div>
          `).join('')
        : `<div style="font-size:11px;color:#64748b;padding:4px 0;">穿戴同名传奇套装（沃玛/祖玛/赤月/雷霆/战神/屠龙）激活羁绊！</div>`;

      const sortedBag = e.bag.slice().sort((a, b) => b.rarity - a.rarity || b.score - a.score);
      const bagHtml = sortedBag.length === 0
        ? `<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:48px 0;">背包空空如也，去野外猎杀词缀精英与红名领主吧！</div>`
        : sortedBag.map(item => {
            const rar = D.RARITIES[item.rarity] || D.RARITIES[0];
            const cur = e.equipped[item.slot];
            const isUp = (!cur || item.score > cur.score) && item.reqLv <= e.player.lv;
            const cantWear = item.reqLv > e.player.lv;
            const isUniq = item.rarity === 6;
            const pxIco = this.pxIconHtml('item', item.slot, rar.color, e.player.classId, 24);
            return `
              <div class="item-cell ${isUniq ? 'is-unique' : ''}" data-bagid="${item.id}" style="border-color:${rar.color};background:${rar.bg}">
                <div class="ic-slot">
                  <span style="display:inline-flex;align-items:center;gap:4px;">${pxIco}<span>T${item.tier}</span></span>
                  <span>${item.locked ? '<span class="item-lock">🔒</span>' : ''}${isUp ? '<span class="item-up">▲</span>' : ''}</span>
                </div>
                <div class="ic-name" style="color:${isUniq ? '#fde68a' : rar.color}">${isUniq ? '♛ ' : (item.setId ? '★' : '')}${item.name}</div>
                <div class="ic-meta"><span>评分 ${item.score}</span><span style="color:${cantWear ? '#f87171' : '#94a3b8'}">Lv.${item.reqLv}</span></div>
              </div>
            `;
          }).join('');

      this.modalBodyEl.innerHTML = `
        <div class="char-grid">
          <div class="equip-panel">
            <div class="equip-hero-showcase">
              <img class="px-avatar" src="${this.getLiveHeroPortraitUrl()}" alt="${cls.name}" />
              <div style="flex:1;">
                <div style="font-size:15px;font-weight:700;color:var(--gold-bright);">${e.player.name} <span style="font-size:12px;color:var(--teal)">Lv.${e.player.lv}</span></div>
                <div style="font-size:11px;color:#94a3b8;margin-top:1px;">${cls.title}</div>
                <div style="font-size:12px;color:#fbbf24;margin-top:3px;">综合战力：<b>${st.power.toLocaleString()}</b></div>
                <div style="font-size:11px;color:var(--text-sub);margin-top:3px;">斩怪 ${e.player.kills} · 精英 ${e.player.eliteKills || 0} · 领主 ${e.player.bossKills}</div>
                <div style="font-size:11px;color:#e6b35a;margin-top:2px;">暗金威能：${activeAspectKeys.length + activeSigKeys.length} 条 · 全身强化 +${st.minEnh}</div>
              </div>
            </div>
            <div class="equip-slots-grid">${slotsHtml}</div>
            <div class="stat-grid">
              <div class="stat-row"><span class="stat-k">攻击力</span><span class="stat-v gold">${st.atk.toLocaleString()}</span></div>
              <div class="stat-row"><span class="stat-k">防御力</span><span class="stat-v">${st.def.toLocaleString()}</span></div>
              <div class="stat-row"><span class="stat-k">生命上限</span><span class="stat-v">${st.maxHp.toLocaleString()}</span></div>
              <div class="stat-row"><span class="stat-k">刀刀切割</span><span class="stat-v highlight">+${st.cutDmg.toLocaleString()}</span></div>
              <div class="stat-row"><span class="stat-k">攻击吸血</span><span class="stat-v highlight">${(st.lifesteal * 100).toFixed(1)}%</span></div>
              <div class="stat-row"><span class="stat-k">暴击几率</span><span class="stat-v">${(st.critRate * 100).toFixed(1)}%</span></div>
              <div class="stat-row"><span class="stat-k">暴击伤害</span><span class="stat-v">${Math.round(st.critDmg * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">攻击速度</span><span class="stat-v" title="Cap1装备 + Cap2机制">+${Math.round(st.atkSpd * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">冷却缩减</span><span class="stat-v">+${Math.round(st.cdr * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">技能增伤</span><span class="stat-v highlight">+${Math.round((st.skillDmg || 0) * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">消耗降低</span><span class="stat-v">-${Math.round((st.resourceCostRed || 0) * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">装备减伤</span><span class="stat-v">${Math.round((1 - (st.gearDrFactor || 1)) * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">状态增伤</span><span class="stat-v highlight">+${Math.round(st.statusDmg * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">幸运一击</span><span class="stat-v highlight">+${Math.round((st.luckyHit || 0) * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">压制增伤</span><span class="stat-v">+${Math.round((st.overpowerDmg || 0) * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">当前强固</span><span class="stat-v" style="color:${e.isFortified && e.isFortified() ? '#fb7185' : '#94a3b8'}">${Math.round(e.player.fortify || 0).toLocaleString()}${e.isFortified && e.isFortified() ? ' (减伤15%)' : ''}</span></div>
            </div>
            <div class="set-summary">${aspectsHtml}${setsHtml}</div>
          </div>

          <div>
            <div class="bag-toolbar">
              <div style="font-size:13px;font-weight:700;color:var(--gold);">背包空间 (${e.bag.length} / ${e.bagCap})</div>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <button class="ww-btn sm active" id="btnAutoEquipAll">▲ 一键穿戴最强</button>
                <button class="ww-btn sm" id="btnUnlockNonUniques" title="一键解锁背包中已锁定的非暗金装备（含红装），便于批量回收">🔓 解锁非暗金</button>
                <select id="selBatchSalvage">
                  <option value="0" ${this.bagSalvageFilter === 0 ? 'selected' : ''}>回收普通(白)</option>
                  <option value="1" ${this.bagSalvageFilter === 1 ? 'selected' : ''}>回收精良(绿)及以下</option>
                  <option value="2" ${this.bagSalvageFilter === 2 ? 'selected' : ''}>回收稀有(蓝)及以下</option>
                  <option value="3" ${this.bagSalvageFilter === 3 ? 'selected' : ''}>回收史诗(紫)及以下</option>
                  <option value="4" ${this.bagSalvageFilter === 4 ? 'selected' : ''}>回收传说(橙)及以下</option>
                  <option value="5" ${this.bagSalvageFilter === 5 ? 'selected' : ''}>回收神品(红)及以下</option>
                </select>
                <button class="ww-btn sm gold" id="btnBatchSalvage">♻ 一键回收</button>
              </div>
            </div>
            <div class="bag-grid">${bagHtml}</div>
          </div>
        </div>
      `;

      const btnToSel = document.getElementById('btnCharToSelect');
      if (btnToSel) btnToSel.addEventListener('click', () => this.openModal('char_select'));
      document.getElementById('btnCharToWardrobe').addEventListener('click', () => this.openModal('wardrobe'));
      document.getElementById('btnAutoEquipAll').addEventListener('click', () => e.autoEquipAllBest());
      const btnUnl = document.getElementById('btnUnlockNonUniques');
      if (btnUnl) btnUnl.addEventListener('click', () => e.unlockAllNonUniques());
      const sel = document.getElementById('selBatchSalvage');
      sel.addEventListener('change', () => { this.bagSalvageFilter = Number(sel.value); });
      document.getElementById('btnBatchSalvage').addEventListener('click', () => e.salvageBatch(this.bagSalvageFilter));

      this.modalBodyEl.querySelectorAll('.slot-card').forEach(el => {
        const key = el.dataset.eqslot;
        el.addEventListener('mouseenter', ev => { if (!this.isTouchUI() && e.equipped[key]) this.showTooltip(e.equipped[key], ev, false); });
        el.addEventListener('mousemove', ev => { if (!this.isTouchUI()) this.moveTooltip(ev); });
        el.addEventListener('mouseleave', () => this.hideTooltip());
        el.addEventListener('click', () => {
          if (this.isTouchUI() && e.equipped[key]) this.openItemSheet(e.equipped[key], false);
          else { this.selectedEnhanceSlot = key; this.openModal('enhance'); }
        });
      });

      this.modalBodyEl.querySelectorAll('.item-cell').forEach(el => {
        const id = el.dataset.bagid;
        const item = e.bag.find(i => i.id === id);
        if (!item) return;
        el.addEventListener('mouseenter', ev => { if (!this.isTouchUI()) this.showTooltip(item, ev, true); });
        el.addEventListener('mousemove', ev => { if (!this.isTouchUI()) this.moveTooltip(ev); });
        el.addEventListener('mouseleave', () => this.hideTooltip());
        el.addEventListener('click', () => {
          this.hideTooltip();
          if (this.isTouchUI()) this.openItemSheet(item, true);
          else e.equipItem(id);
        });
        el.addEventListener('contextmenu', ev => { ev.preventDefault(); e.toggleLockItem(id); });
      });
    }

    // ========================================================
    // 3. 暗金威能法典 & 刻印（标注 Boss 专属掉落与保底概率）
    // ========================================================
    renderCodexModal() {
      const e = this.engine;
      const allClassAsps = e.getClassAspects(null, 'all');
      const onlyClassAsps = e.getClassAspects(null, 'class');
      const univAsps = e.getClassAspects(null, 'universal');
      const classAsps = this.codexFilter === 'class' ? onlyClassAsps : (this.codexFilter === 'universal' ? univAsps : allClassAsps);
      const unlockedCount = allClassAsps.filter(a => e.codex[a.id] > 0).length;
      const pityPct = Math.min(100, Math.round((0.15 + (e.player.bossPity || 0) * 0.14) * 100));
      const cls = e.getClassConfig();
      this.modalTitleEl.innerHTML = `<span>♛ ${cls.name} · 暗金威能法典（仅红名Boss稀有掉落 · 当前爆率 ${pityPct}%）</span>`;

      if (!this.selectedCodexAspectId || !e.codex[this.selectedCodexAspectId] || !allClassAsps.some(a => a.id === this.selectedCodexAspectId)) {
        const firstUnl = allClassAsps.find(a => e.codex[a.id] > 0);
        this.selectedCodexAspectId = firstUnl ? firstUnl.id : null;
      }

      const allUniques = [];
      D.SLOTS.forEach(s => { if (e.equipped[s.key] && e.equipped[s.key].rarity === 6 && !e.equipped[s.key].uniqueEffect) allUniques.push({ item: e.equipped[s.key], where: '已穿戴' }); });
      e.bag.forEach(it => { if (it.rarity === 6 && !it.uniqueEffect) allUniques.push({ item: it, where: '背包中' }); });
      if (!this.selectedImprintItemId || !allUniques.some(x => x.item.id === this.selectedImprintItemId)) {
        this.selectedImprintItemId = allUniques.length > 0 ? allUniques[0].item.id : null;
      }

      const sigList = (D.SIGNATURE_UNIQUES && D.SIGNATURE_UNIQUES[e.player.classId]) || [];
      const sigCodexHtml = sigList.length > 0 ? `
        <div style="margin-bottom:10px;padding:8px 10px;background:rgba(225,29,72,0.08);border:1px solid rgba(225,29,72,0.38);">
          <div style="font-size:12px;font-weight:700;color:#fda4af;margin-bottom:5px;">♛ 红名 Boss 专属传世暗金（独立词条，不可被刻印覆盖）</div>
          ${sigList.map(sig => `<div style="font-size:11px;color:#cbd5e1;margin-bottom:4px;line-height:1.4;"><b style="color:${sig.color}">【${sig.name}】</b>(${D.SLOT_MAP[sig.slot].name})：${sig.desc(`${sig.min}~${sig.max}`)}</div>`).join('')}
        </div>
      ` : '';

      const codexHtml = classAsps.map(a => {
        const bestVal = e.codex[a.id] || 0;
        const unlocked = bestVal > 0;
        const selected = unlocked && this.selectedCodexAspectId === a.id;
        return `
          <div class="aspect-card ${unlocked ? 'unlocked' : 'locked'} ${selected ? 'selected' : ''}" data-aspectid="${a.id}">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">
              <span style="font-weight:700;color:${unlocked ? '#fde68a' : '#64748b'};">♛ ${a.name}</span>
              <span style="font-size:11px;color:${a.color};">${a.tag} · ${unlocked ? `已收录 ${bestVal}${a.unit}` : '未收录'}</span>
            </div>
            <div style="font-size:11px;color:${unlocked ? '#cbd5e1' : '#64748b'};line-height:1.4;">${a.desc(unlocked ? bestVal : `${a.min}~${a.max}`)}</div>
          </div>
        `;
      }).join('');

      const targetObj = allUniques.find(x => x.item.id === this.selectedImprintItemId);
      const selAsp = this.selectedCodexAspectId ? D.ASPECT_MAP[this.selectedCodexAspectId] : null;
      const selVal = selAsp ? e.codex[selAsp.id] : 0;

      const uniqueOptionsHtml = allUniques.length === 0
        ? `<div style="font-size:12px;color:#64748b;padding:10px 0;">暂无暗金装备。暗金 100% 仅由地图红名大 Boss 稀有掉落（当前爆率 ${pityPct}%，最多连刷 7 次 Boss 必保底出 1 件）！</div>`
        : allUniques.map(({ item, where }) => {
            const curAsp = item.aspect && D.ASPECT_MAP[item.aspect.id];
            return `
              <div class="aspect-card unlocked ${item.id === this.selectedImprintItemId ? 'selected' : ''}" data-imprintid="${item.id}" style="margin-bottom:6px;">
                <div style="display:flex;justify-content:space-between;font-size:12px;"><b style="color:#fde68a;">♛ ${item.name}</b><span style="color:#5eead4;">${where} · T${item.tier}</span></div>
                <div style="font-size:11px;color:#cbd5e1;margin-top:2px;">当前威能：${curAsp ? `${curAsp.name} [${item.aspect.val}${curAsp.unit}]` : '无'}</div>
              </div>
            `;
          }).join('');

      const costGold = targetObj ? 2500 * targetObj.item.tier : 0;
      const costOre = targetObj ? 20 * targetObj.item.tier : 0;

      const bagUniques = e.bag.filter(it => it.rarity === 6 && it.aspect);
      const extractHtml = bagUniques.length === 0
        ? `<div style="font-size:11px;color:#64748b;">背包中没有闲置暗金装备可分解萃取。</div>`
        : bagUniques.map(it => {
            const cfg = it.aspect && D.ASPECT_MAP[it.aspect.id];
            const prev = cfg ? (e.codex[cfg.id] || 0) : 0;
            const status = !cfg ? '' : (prev === 0 ? '<span style="color:#4ade80;">★ 新收录!</span>' : (it.aspect.val > prev ? `<span style="color:#fbbf24;">▲ 升级 ${prev}→${it.aspect.val}!</span>` : '<span style="color:#94a3b8;">法典已有更高值</span>'));
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;background:rgba(20,16,10,0.85);border:1px solid rgba(230,179,90,0.4);margin-bottom:6px;">
                <div><div style="font-size:12px;font-weight:700;color:#fde68a;">${it.name} ${status}</div><div style="font-size:11px;color:#cbd5e1;">${cfg ? `${cfg.name} [${it.aspect.val}${cfg.unit}]` : ''}</div></div>
                <button class="ww-btn sm danger" data-extractid="${it.id}">分解收录</button>
              </div>
            `;
          }).join('');

      this.modalBodyEl.innerHTML = `
        ${sigCodexHtml}
        <div class="codex-layout">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
              <span style="font-size:13px;font-weight:700;color:#e6b35a;">纯机制暗金威能法典 (${unlockedCount} / ${allClassAsps.length})</span>
              <div style="display:flex;gap:4px;">
                <button class="ww-btn sm ${this.codexFilter === 'all' ? 'active' : ''}" data-cfilter="all">全部 (${allClassAsps.length})</button>
                <button class="ww-btn sm ${this.codexFilter === 'class' ? 'active' : ''}" data-cfilter="class">${cls.name}专属 (${onlyClassAsps.length})</button>
                <button class="ww-btn sm ${this.codexFilter === 'universal' ? 'active' : ''}" data-cfilter="universal">全职业通用 (${univAsps.length})</button>
              </div>
            </div>
            <div class="codex-list">${codexHtml}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div style="background:rgba(12,16,24,0.86);border:1px solid var(--border-gold);padding:12px;">
              <div style="font-size:13px;font-weight:700;color:var(--gold-bright);margin-bottom:8px;">✦ 威能刻印台（自由替换任意暗金装威能）</div>
              <div style="max-height:165px;overflow-y:auto;margin-bottom:8px;">${uniqueOptionsHtml}</div>
              ${targetObj && selAsp ? `
                <div style="font-size:11px;color:#cbd5e1;margin-bottom:8px;padding:7px;background:rgba(230,179,90,0.1);border-left:3px solid #e6b35a;">
                  将为 <b style="color:#fde68a">${targetObj.item.name}</b> 刻印：<b style="color:#5eead4">${selAsp.name} [${selVal}${selAsp.unit}]</b><br/>
                  消耗：<b style="color:#facc15">${costGold.toLocaleString()} 金币</b> + <b style="color:#5eead4">${costOre} 黑铁矿</b>
                </div>
                <button class="ww-btn gold" id="btnDoImprint" style="width:100%;justify-content:center;">♛ 立即刻印暗金威能</button>
              ` : `<div style="font-size:11px;color:#94a3b8;">分解闲置暗金收录威能后，即可在此无限次刻印到你的毕业暗金上！</div>`}
            </div>
            <div style="background:rgba(12,16,24,0.86);border:1px solid rgba(255,255,255,0.1);padding:12px;">
              <div style="font-size:13px;font-weight:700;color:var(--teal);margin-bottom:8px;">♻ 分解背包暗金 · 永久收录至法典</div>
              <div style="max-height:150px;overflow-y:auto;">${extractHtml}</div>
            </div>
          </div>
        </div>
      `;

      this.modalBodyEl.querySelectorAll('[data-cfilter]').forEach(btn => {
        btn.addEventListener('click', () => { this.codexFilter = btn.dataset.cfilter; this.renderCodexModal(); });
      });
      this.modalBodyEl.querySelectorAll('[data-aspectid]').forEach(el => {
        el.addEventListener('click', () => { if (e.codex[el.dataset.aspectid]) { this.selectedCodexAspectId = el.dataset.aspectid; this.renderCodexModal(); } });
      });
      this.modalBodyEl.querySelectorAll('[data-imprintid]').forEach(el => {
        el.addEventListener('click', () => { this.selectedImprintItemId = el.dataset.imprintid; this.renderCodexModal(); });
      });
      const impBtn = document.getElementById('btnDoImprint');
      if (impBtn) impBtn.addEventListener('click', () => e.imprintAspect(this.selectedImprintItemId, this.selectedCodexAspectId));
      this.modalBodyEl.querySelectorAll('[data-extractid]').forEach(btn => {
        btn.addEventListener('click', () => e.extractUniqueItem(btn.dataset.extractid));
      });
    }

    // ========================================================
    // 4. 外观幻化衣橱（落霞村图5同款：大号 32-bit 纸娃娃实时预览 + 套装试穿 + 分部位像素选格）
    // ========================================================
    renderWardrobeModal() {
      const e = this.engine;
      const app = e.getActiveAppearance();
      const cls = e.getClassConfig();
      this.modalTitleEl.innerHTML = `<span>✨ 幻化衣橱 · ${cls.name}（实时同步像素小人与头像）</span>`;

      const presetsHtml = (D.APPEARANCES.presets || []).map(pr =>
        `<button class="ww-btn sm" data-wpreset="${pr.id}">${pr.name}</button>`
      ).join('');

      const renderCat = (catKey, title, slotHint, autoLabel = '随') => {
        const list = D.APPEARANCES[catKey] || [];
        const cur = e.transmog[catKey];
        const autoVal = catKey === 'hair' ? 'default' : 'auto';
        const curObj = list.find(x => x.id === cur);
        const curName = cur === autoVal ? (catKey === 'hair' ? '原版发色' : '跟随当前装备') : (curObj ? curObj.name : cur);

        const autoTile = catKey === 'hair' ? '' : `
          <div class="wardrobe-tile ${cur === 'auto' ? 'active' : ''}" data-wcat="${catKey}" data-wid="auto" title="跟随当前穿戴装备">
            <span class="wt-auto">${autoLabel}</span>
          </div>`;

        const tiles = list.map(a => {
          const isAct = cur === a.id;
          let iconHtml = '';
          if (slotHint === 'weapon' || slotHint === 'armor' || slotHint === 'helmet') {
            iconHtml = this.pxIconHtml('item', slotHint, a.color || a.trim || '#d9b872', e.player.classId, 28);
          } else {
            iconHtml = `<span class="wt-swatch" style="background:${a.color || '#d9b872'}"></span>`;
          }
          return `
            <div class="wardrobe-tile ${isAct ? 'active' : ''}" data-wcat="${catKey}" data-wid="${a.id}" title="${a.name}：${a.desc}">
              ${iconHtml}
              <span class="wt-lbl">${a.name.slice(0, 4)}</span>
            </div>
          `;
        }).join('');

        return `
          <div class="wardrobe-section">
            <div class="wardrobe-cat-head">
              <span style="font-weight:700;color:#eef2f6;">${title}</span>
              <span style="color:var(--gold-bright);font-size:12px;">${curName}</span>
            </div>
            <div class="wardrobe-tile-grid">${autoTile}${tiles}</div>
          </div>
        `;
      };

      const isHidden = !!e.transmog.hideTransmog;
      this.modalBodyEl.innerHTML = `
        <div class="wardrobe-stage">
          <canvas id="wardrobePreviewCanvas" width="220" height="176"></canvas>
          <div class="wardrobe-stage-caption">当前预览：${cls.name} · ${isHidden ? '原版人物造型（已隐藏装备/幻化外观）' : `${app.weapon.name} / ${app.armor.name}`}</div>
        </div>
        <div class="wardrobe-presets">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <span style="font-size:12px;color:var(--gold);font-weight:700;">原版展示 & 试穿套装</span>
            <button class="ww-btn sm ${isHidden ? 'active' : 'gold'}" id="btnWardrobeHide">${isHidden ? '✓ 已隐藏幻化（展示原版人物）' : '👁 隐藏幻化（展示原版人物）'}</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
            ${presetsHtml}
            <button class="ww-btn sm ${!isHidden ? 'active' : ''}" id="btnWardrobeAllAuto">全部跟随装备</button>
            <button class="ww-btn sm gold" id="btnWardrobeRandom">随机外观</button>
          </div>
          <div style="font-size:11px;color:var(--text-sub);">${isHidden ? '已开启隐藏模式：无论穿戴任何装备，战场小人与头像均始终展示《鸣潮》原版人物外观（不影响装备属性）。' : '全部外观开放自由幻化。选择「随」实时显示穿戴装备外观，或点右上角一键隐藏还原原版人物。'}</div>
        </div>
        <div style="${isHidden ? 'opacity:0.45;' : ''}">
          ${renderCat('weapon', '武器', 'weapon')}
          ${renderCat('armor', '铠甲 / 礼服', 'armor')}
          ${renderCat('helmet', '头饰 / 神环', 'helmet')}
          ${renderCat('cape', '披风 / 围巾 / 光翼', 'cape')}
          ${renderCat('hair', '发色', 'hair')}
        </div>
      `;

      // 绘制画师级 32-bit 精绘 Q 版角色预览（支持羽翼/神环幻化效果与隐藏幻化纯原版展示）
      const cv = document.getElementById('wardrobePreviewCanvas');
      if (cv) {
        const cctx = cv.getContext('2d');
        const drawStage = (img) => {
          cctx.clearRect(0, 0, cv.width, cv.height);
          cctx.fillStyle = '#131d2d';
          cctx.fillRect(0, 0, cv.width, cv.height);
          const g = cctx.createRadialGradient(cv.width * 0.5, cv.height * 0.48, 10, cv.width * 0.5, cv.height * 0.5, 95);
          g.addColorStop(0, e.isCarlotta() ? 'rgba(216,30,91,0.22)' : 'rgba(56,189,248,0.22)');
          g.addColorStop(1, 'rgba(10,16,26,0)');
          cctx.fillStyle = g;
          cctx.fillRect(0, 0, cv.width, cv.height);
          // 脚底阴影
          cctx.fillStyle = 'rgba(0,0,0,0.42)';
          cctx.beginPath();
          cctx.ellipse(cv.width * 0.5, cv.height - 18, 46, 10, 0, 0, Math.PI * 2);
          cctx.fill();
          // 未隐藏时预览羽翼/光环效果
          if (!app.hidden && app.armor && app.armor.wing && global.GameRenderer) {
            cctx.save();
            cctx.translate(cv.width * 0.5, cv.height - 54);
            cctx.scale(1.6, 1.6);
            global.GameRenderer.prototype.drawHeroWings.call({}, cctx, app.armor, 0.5, 0);
            cctx.restore();
          }
          if (!app.hidden && app.helmet && app.helmet.id === 'halo') {
            cctx.save();
            cctx.strokeStyle = '#fbbf24';
            cctx.lineWidth = 2.2;
            cctx.beginPath();
            cctx.arc(cv.width * 0.5, 42, 24, 0, Math.PI * 2);
            cctx.stroke();
            cctx.restore();
          }
          if (img && img.complete && img.naturalWidth > 0) {
            cctx.imageSmoothingEnabled = true;
            cctx.imageSmoothingQuality = 'high';
            const sz = 152;
            cctx.drawImage(img, Math.round((cv.width - sz) * 0.5), cv.height - sz - 12, sz, sz);
          }
        };
        const srcPath = e.isCarlotta() ? 'assets/sprite_carlotta.png' : 'assets/sprite_rover.png';
        const prevImg = new Image();
        prevImg.onload = () => drawStage(prevImg);
        prevImg.src = srcPath;
        if (prevImg.complete) drawStage(prevImg);
      }

      this.modalBodyEl.querySelectorAll('.wardrobe-tile').forEach(el => {
        el.addEventListener('click', () => e.setTransmog(el.dataset.wcat, el.dataset.wid));
      });
      this.modalBodyEl.querySelectorAll('[data-wpreset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const pr = (D.APPEARANCES.presets || []).find(x => x.id === btn.dataset.wpreset);
          if (pr) e.applyTransmogPreset(pr);
        });
      });
      const hideBtn = document.getElementById('btnWardrobeHide');
      if (hideBtn) hideBtn.addEventListener('click', () => e.toggleHideTransmog());
      const allAutoBtn = document.getElementById('btnWardrobeAllAuto');
      if (allAutoBtn) allAutoBtn.addEventListener('click', () => e.applyTransmogPreset({ weapon: 'auto', armor: 'auto', helmet: 'auto', cape: 'auto', hair: 'default' }));
      const rndBtn = document.getElementById('btnWardrobeRandom');
      if (rndBtn) rndBtn.addEventListener('click', () => {
        const pick = arr => arr[Math.floor(Math.random() * arr.length)].id;
        e.applyTransmogPreset({
          weapon: pick(D.APPEARANCES.weapon),
          armor:  pick(D.APPEARANCES.armor),
          helmet: pick(D.APPEARANCES.helmet),
          cape:   pick(D.APPEARANCES.cape),
          hair:   pick(D.APPEARANCES.hair),
        });
      });
    }

    // ========================================================
    // 5. 部位强化
    // ========================================================
    renderEnhanceModal() {
      const e = this.engine;
      const key = this.selectedEnhanceSlot;
      const slot = D.SLOT_MAP[key];
      const st = e.slotEnhance[key];
      const curCfg = st.lv > 0 ? D.ENHANCE_TABLE[st.lv] : { bonusPct: 0, flatAtk: 0, flatDef: 0, flatHp: 0 };
      const nextCfg = st.lv < 15 ? D.ENHANCE_TABLE[st.lv + 1] : null;
      const eqItem = e.equipped[key];
      this.modalTitleEl.innerHTML = `<span>⚒ 声痕锻造 · 部位强化（换装 100% 无损继承）</span>`;

      const listHtml = D.SLOTS.map(s => {
        const sEnh = e.slotEnhance[s.key], eq = e.equipped[s.key];
        return `<button class="enhance-slot-btn ${s.key === key ? 'selected' : ''}" data-eslot="${s.key}"><span>${s.icon} ${s.name} <span style="font-size:11px;color:${eq ? D.RARITIES[eq.rarity].color : '#64748b'}">${eq ? eq.name : '(空)'}</span></span><span style="color:#fbbf24;font-weight:700;">+${sEnh.lv}</span></button>`;
      }).join('');

      const resonanceHtml = D.ENHANCE_RESONANCE.map(r => {
        const active = e.stats.minEnh >= r.minLv;
        return `<div style="font-size:11px;padding:5px 8px;background:rgba(16,22,34,0.8);border-left:3px solid ${active ? '#5eead4' : '#334155'};color:${active ? '#e2e8f0' : '#64748b'}"><b style="color:${active ? '#5eead4' : '#94a3b8'}">${active ? '✓ ' : ''}${r.name}</b> — ${r.desc}</div>`;
      }).join('');

      const anvilHtml = nextCfg ? `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:18px;font-weight:700;color:var(--gold-bright);">${slot.icon} ${slot.name}部位 <span style="color:var(--teal)">+${st.lv} → +${nextCfg.lv}</span></div>
            <div style="font-size:12px;color:var(--text-sub);margin-top:3px;">当前穿戴：${eqItem ? `<b style="color:${D.RARITIES[eqItem.rarity].color}">${eqItem.name}</b>` : '未穿戴'}</div>
          </div>
          <div style="text-align:right;font-size:12px;"><div>金币：<b style="color:#facc15">${e.player.gold.toLocaleString()}</b></div><div>黑铁矿：<b style="color:#5eead4">${e.player.ore.toLocaleString()}</b></div></div>
        </div>
        <div class="stat-grid" style="margin:6px 0;">
          <div class="stat-row"><span class="stat-k">装备属性倍率</span><span class="stat-v">+${Math.round(curCfg.bonusPct * 100)}% → <b style="color:#4ade80">+${Math.round(nextCfg.bonusPct * 100)}%</b></span></div>
          <div class="stat-row"><span class="stat-k">部位附加攻击</span><span class="stat-v">+${curCfg.flatAtk} → <b style="color:#4ade80">+${nextCfg.flatAtk}</b></span></div>
          <div class="stat-row"><span class="stat-k">部位附加防御</span><span class="stat-v">+${curCfg.flatDef} → <b style="color:#4ade80">+${nextCfg.flatDef}</b></span></div>
          <div class="stat-row"><span class="stat-k">部位附加生命</span><span class="stat-v">+${curCfg.flatHp} → <b style="color:#4ade80">+${nextCfg.flatHp}</b></span></div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
            <span>成功率：<b style="color:${st.blessing >= 100 ? '#4ade80' : '#fbbf24'}">${st.blessing >= 100 ? '100%（保底必成!）' : Math.round(nextCfg.rate * 100) + '%'}</b></span>
            <span style="color:var(--teal);">保底祝福：${st.blessing}% / 100%</span>
          </div>
          <div class="blessing-bar"><div class="blessing-fill" style="width:${st.blessing}%"></div></div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:rgba(16,22,34,0.8);border:1px solid var(--border-subtle);">
          <div style="font-size:13px;">消耗：<span style="color:${e.player.gold >= nextCfg.gold ? '#facc15' : '#f87171'};font-weight:700;">◈ ${nextCfg.gold.toLocaleString()}</span> &nbsp; <span style="color:${e.player.ore >= nextCfg.ore ? '#5eead4' : '#f87171'};font-weight:700;">◆ ${nextCfg.ore} 矿</span></div>
          <div style="display:flex;gap:8px;"><button class="ww-btn gold" id="btnDoEnhance">✦ 强化</button><button class="ww-btn active" id="btnDoEnhanceUntilUp">⚡ 强化至升级</button></div>
        </div>
      ` : `<div style="text-align:center;padding:28px 0;font-size:20px;font-weight:800;color:#fbbf24;">✦ ${slot.name}部位已达至尊满级 +15 ✦</div>`;

      this.modalBodyEl.innerHTML = `<div class="enhance-layout"><div class="enhance-slot-list">${listHtml}</div><div class="enhance-anvil">${anvilHtml}<div style="margin-top:6px;"><div style="font-size:12px;font-weight:700;color:var(--gold);margin-bottom:6px;">全身强化共鸣（当前最低 +${e.stats.minEnh}）</div><div style="display:flex;flex-direction:column;gap:5px;">${resonanceHtml}</div></div></div></div>`;

      this.modalBodyEl.querySelectorAll('.enhance-slot-btn').forEach(btn => { btn.addEventListener('click', () => { this.selectedEnhanceSlot = btn.dataset.eslot; this.renderEnhanceModal(); }); });
      const doBtn = document.getElementById('btnDoEnhance');
      if (doBtn) doBtn.addEventListener('click', () => { e.enhanceSlot(key); this.renderEnhanceModal(); });
      const upBtn = document.getElementById('btnDoEnhanceUntilUp');
      if (upBtn) upBtn.addEventListener('click', () => { const sLv = e.slotEnhance[key].lv; for (let i = 0; i < 15; i++) { const r = e.enhanceSlot(key); if (!r.ok || e.slotEnhance[key].lv > sLv) break; } this.renderEnhanceModal(); });
    }

    // ========================================================
    // 6. 世界地图 & Boss 追踪（显示越级警告与 Boss 暗金保底概率）
    // ========================================================
    renderMapsModal() {
      const e = this.engine;
      const pityPct = Math.min(100, Math.round((0.15 + (e.player.bossPity || 0) * 0.14) * 100));
      this.modalTitleEl.innerHTML = `<span>◈ 玛法世界传送阵 · 红名领主（暗金爆率 ${pityPct}%）</span>`;

      const cards = D.MAPS.map(m => {
        const locked = !m.safe && m.index > e.unlockedMapIdx;
        const isCurrent = e.currentMapId === m.id;
        const pen = !m.safe ? e.getLevelPenalty(m.mobLv) : { suppressed: false };
        const setCfg = D.TIER_ITEMS[m.tier] && D.TIER_ITEMS[m.tier].setId ? D.SETS[D.TIER_ITEMS[m.tier].setId] : null;
        return `
          <div class="map-card ${isCurrent ? 'current' : ''} ${locked ? 'locked' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:14px;font-weight:700;color:${m.theme.accent}">${m.name}</span>
              <span style="font-size:11px;color:${pen.suppressed ? '#f43f5e' : '#94a3b8'};">${m.safe ? '安全区' : (pen.suppressed ? `☠ 越级-${pen.reductionPct}%` : `T${m.tier} · Lv.${m.mobLv}`)}</span>
            </div>
            <div style="font-size:11px;color:var(--text-sub);">${m.sub}</div>
            ${!m.safe ? `
              <div style="font-size:11px;color:#cbd5e1;">精英产出：${setCfg ? `<span style="color:${setCfg.color};font-weight:700">${setCfg.name}</span>` : '新手装'} · <span style="color:#e6b35a;">Boss专属暗金</span></div>
              <div style="font-size:11px;" id="map_boss_cd_${m.id}">检测中...</div>
            ` : `<div style="font-size:11px;color:#4ade80;">主城自动回满生命，安全休整。</div>`}
            <div style="margin-top:4px;">
              ${locked
                ? `<button class="ww-btn sm" disabled style="opacity:0.5;cursor:not-allowed;width:100%;justify-content:center;">🔒 击杀上张图 Boss 解锁</button>`
                : isCurrent
                  ? `<button class="ww-btn sm active" style="width:100%;justify-content:center;">✦ 当前所在区域</button>`
                  : `<button class="ww-btn sm gold" data-gomap="${m.id}" style="width:100%;justify-content:center;">⚡ 立即传送</button>`
              }
            </div>
          </div>
        `;
      }).join('');

      this.modalBodyEl.innerHTML = `<div class="map-grid">${cards}</div>`;
      this.modalBodyEl.querySelectorAll('[data-gomap]').forEach(btn => { btn.addEventListener('click', () => { if (e.enterMap(btn.dataset.gomap)) this.closeModal(); }); });
      this.updateHUD();
    }

    // ========================================================
    // 7. 内挂与存档
    // ========================================================
    renderAutoModal() {
      const e = this.engine, a = e.auto;
      this.modalTitleEl.innerHTML = `<span>⚙ 免费全功能良心内挂 & 存档管理</span>`;
      this.modalBodyEl.innerHTML = `
        <div class="setting-row"><div><label>开启自动挂机战斗 [F]</label><div class="setting-desc">智能识别你装配的 5 个暗黑4技能，自动基础产怒 + 核心连发</div></div><input type="checkbox" id="optAutoEnabled" ${a.enabled ? 'checked' : ''} /></div>
        <div class="setting-row"><div><label>自动释放技能栏技能</label><div class="setting-desc">自动衔接防御、聚怪战吼、召唤、核心与终极技能</div></div><input type="checkbox" id="optUseSkills" ${a.useSkills ? 'checked' : ''} /></div>
        <div class="setting-row"><div><label>自动磁吸拾取掉落物与光柱</label><div class="setting-desc">优先捡取精英紫/橙/红装与 Boss 暗金巨柱</div></div><input type="checkbox" id="optAutoPickup" ${a.autoPickup ? 'checked' : ''} /></div>
        <div class="setting-row"><div><label>自动躲避精英词缀（熔火/冰冻/雷暴）与 Boss 红圈</label><div class="setting-desc">检测危险预警圈时自动走位或瞬步躲开</div></div><input type="checkbox" id="optDodgeBoss" ${a.dodgeBossSkill ? 'checked' : ''} /></div>
        <div class="setting-row"><div><label>拾取到更高评分装备时自动穿戴</label><div class="setting-desc">建议手动挑暗金威能与套装词条</div></div><input type="checkbox" id="optAutoEquip" ${a.autoEquipBetter ? 'checked' : ''} /></div>
        <div class="setting-row"><div><label>拾取自动回收阈值（暗金永不自动回收）</label><div class="setting-desc">低阶废装自动折算金币与黑铁矿</div></div>
          <select id="optSalvageBelow">
            <option value="-1" ${a.autoSalvageBelow === -1 ? 'selected' : ''}>关闭自动回收</option>
            <option value="0"  ${a.autoSalvageBelow === 0 ? 'selected' : ''}>自动回收 普通(白)</option>
            <option value="1"  ${a.autoSalvageBelow === 1 ? 'selected' : ''}>自动回收 精良(绿) 及以下</option>
            <option value="2"  ${a.autoSalvageBelow === 2 ? 'selected' : ''}>自动回收 稀有(蓝) 及以下</option>
            <option value="3"  ${a.autoSalvageBelow === 3 ? 'selected' : ''}>自动回收 史诗(紫) 及以下</option>
            <option value="4"  ${a.autoSalvageBelow === 4 ? 'selected' : ''}>自动回收 传说(橙) 及以下</option>
            <option value="5"  ${a.autoSalvageBelow === 5 ? 'selected' : ''}>自动回收 神品(红) 及以下</option>
          </select>
        </div>
        <div class="setting-row"><div><label>自动喝药血量阈值：<b id="lblHpThresh" style="color:var(--teal)">${Math.round(a.autoPotionHp * 100)}%</b></label></div><input type="range" id="optHpThresh" min="25" max="90" value="${Math.round(a.autoPotionHp * 100)}" /></div>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-gold);">
          <div style="font-size:14px;font-weight:700;color:var(--gold-bright);margin-bottom:8px;">◈ 本地存档与备份</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="ww-btn sm active" id="btnAutoOpenCharSelect">👥 角色大厅 / 新建角色</button>
            <button class="ww-btn sm active" id="btnExportSave">导出当前角色 JSON</button>
            <button class="ww-btn sm gold" id="btnImportSave">从下方导入角色</button>
            <button class="ww-btn sm danger" id="btnResetSave">重置当前角色</button>
          </div>
          <textarea class="save-io-area" id="saveIoArea" placeholder="可复制导出 JSON 备份，或粘贴后点击导入..."></textarea>
        </div>
      `;

      const bindCheck = (id, key) => { document.getElementById(id).addEventListener('change', ev => { a[key] = ev.target.checked; e.saveGame(true); }); };
      bindCheck('optAutoEnabled', 'enabled'); bindCheck('optUseSkills', 'useSkills'); bindCheck('optAutoPickup', 'autoPickup'); bindCheck('optDodgeBoss', 'dodgeBossSkill'); bindCheck('optAutoEquip', 'autoEquipBetter');
      document.getElementById('optSalvageBelow').addEventListener('change', ev => { a.autoSalvageBelow = Number(ev.target.value); e.saveGame(true); });
      document.getElementById('optHpThresh').addEventListener('input', ev => { const v = Number(ev.target.value); document.getElementById('lblHpThresh').textContent = v + '%'; a.autoPotionHp = v / 100; });

      const area = document.getElementById('saveIoArea');
      const btnHall = document.getElementById('btnAutoOpenCharSelect');
      if (btnHall) btnHall.addEventListener('click', () => this.openModal('char_select'));
      document.getElementById('btnExportSave').addEventListener('click', () => { area.value = JSON.stringify(e.exportSaveData()); area.select(); e.addLog('存档数据已导出！', '#5eead4'); });
      document.getElementById('btnImportSave').addEventListener('click', () => {
        try { const parsed = JSON.parse(area.value.trim()); const res = e.loadGame(parsed, true); if (res && res.loaded) { e.saveGame(true); this.buildSkillBar(); this.updateHUD(); this.closeModal(); } else alert('存档格式无效！'); }
        catch (err) { alert('JSON 解析失败：' + err.message); }
      });
      document.getElementById('btnResetSave').addEventListener('click', () => {
        if (confirm('确定重置当前角色进度，从 Lv.1 重新开始吗？（其他角色存档槽不受影响）')) { e.resetState(e.player.classId, e.player.name); e.saveGame(true); this.buildSkillBar(); this.updateHUD(); this.closeModal(); }
      });
    }

    renderOfflineModal(report) {
      if (!report) return;
      this.modalTitleEl.innerHTML = `<span>✦ 离线共鸣收益报告</span>`;
      const dropsHtml = report.gearDrops.map(it => {
        const rar = D.RARITIES[it.rarity] || D.RARITIES[0];
        return `<span style="display:inline-block;padding:3px 8px;margin:3px;border:1px solid ${rar.color};color:${rar.color};background:${rar.bg};font-size:12px;">${it.setId ? '★' : ''}${it.name}</span>`;
      }).join('');
      this.modalBodyEl.innerHTML = `
        <div style="text-align:center;margin-bottom:14px;"><div style="font-size:15px;color:var(--teal);font-weight:700;">离线挂机 ${fmtDurationCN(report.seconds)}（${report.mapName}）</div></div>
        <div class="stat-grid" style="margin-bottom:14px;font-size:13px;">
          <div class="stat-row"><span class="stat-k">清扫气氛组</span><span class="stat-v">${report.totalKills.toLocaleString()} 只</span></div>
          <div class="stat-row"><span class="stat-k">猎杀词缀精英</span><span class="stat-v" style="color:#fbbf24">${report.bossKills} 只</span></div>
          <div class="stat-row"><span class="stat-k">获得经验</span><span class="stat-v highlight">+${report.expGain.toLocaleString()}${report.lvUp > 0 ? ` (+${report.lvUp}级!)` : ''}</span></div>
          <div class="stat-row"><span class="stat-k">获得金币</span><span class="stat-v gold">+${report.goldGain.toLocaleString()}</span></div>
          <div class="stat-row"><span class="stat-k">获得黑铁矿</span><span class="stat-v highlight">+${report.oreGain.toLocaleString()}</span></div>
          <div class="stat-row"><span class="stat-k">满包自动折算</span><span class="stat-v">${report.autoSalvagedCount} 件</span></div>
        </div>
        <div style="margin-bottom:14px;"><div style="font-size:12px;color:var(--gold);margin-bottom:6px;">离线战利品（暗金仅由在线击杀红名 Boss 掉落）：</div><div>${dropsHtml || '<span style="color:#64748b">无新增</span>'}</div></div>
        <div style="text-align:center;"><button class="ww-btn gold" id="btnClaimOffline" style="padding:8px 28px;font-size:14px;">✦ 收入囊中</button></div>
      `;
      document.getElementById('btnClaimOffline').addEventListener('click', () => this.closeModal());
    }

    showTooltip(item, ev, compareCurrent = true) {
      const e = this.engine, rar = D.RARITIES[item.rarity] || D.RARITIES[0];
      const cur = compareCurrent ? e.equipped[item.slot] : null;
      const scoreDiff = cur ? item.score - cur.score : item.score;

      let aspectHtml = '';
      if (item.uniqueEffect && D.SIGNATURE_UNIQUE_MAP && D.SIGNATURE_UNIQUE_MAP[item.uniqueEffect.id]) {
        const sig = D.SIGNATURE_UNIQUE_MAP[item.uniqueEffect.id];
        aspectHtml = `<div class="tt-aspect" style="border-left-color:${sig.color};background:rgba(225,29,72,0.14);"><div style="font-weight:700;color:#fda4af;margin-bottom:2px;">♛ 传世暗金 · ${sig.name} <span style="color:#cbd5e1;font-weight:400;">[${sig.min}~${sig.max}${sig.unit}]</span></div><div>${sig.desc(item.uniqueEffect.val)}</div></div>`;
      } else if (item.aspect && D.ASPECT_MAP[item.aspect.id]) {
        const cfg = D.ASPECT_MAP[item.aspect.id];
        aspectHtml = `<div class="tt-aspect"><div style="font-weight:700;color:#fbbf24;margin-bottom:2px;">♛ ${cfg.name} ${item.aspect.imprinted ? '(已刻印)' : ''} <span style="color:#cbd5e1;font-weight:400;">[${cfg.min}~${cfg.max}${cfg.unit}]</span></div><div>${cfg.desc(item.aspect.val)}</div></div>`;
      }
      let specialHtml = '';
      if (item.specialEffect && D.SPECIAL_EFFECTS[item.specialEffect]) {
        const sp = D.SPECIAL_EFFECTS[item.specialEffect];
        specialHtml = `<div class="tt-special" style="border-left-color:${sp.color}"><b style="color:${sp.color}">◈ 传奇特技 · ${sp.name}</b><br/>${sp.desc}</div>`;
      }
      let setHtml = '';
      if (item.setId && D.SETS[item.setId]) {
        const s = D.SETS[item.setId];
        setHtml = `<div class="tt-set"><div style="color:${s.color};font-weight:700;">★ ${s.name}</div><div>[2件] ${s.bonuses[2].desc}</div><div>[4件] ${s.bonuses[4].desc}</div><div>[6件] ${s.bonuses[6].desc}</div></div>`;
      }
      const diffHtml = compareCurrent
        ? (scoreDiff >= 0 ? `<span class="tt-diff-up">▲ 战力评分 +${scoreDiff}</span>` : `<span class="tt-diff-dn">▼ 战力评分 ${scoreDiff}</span>`)
        : `<span style="color:#fbbf24">当前已穿戴 · 部位强化 +${e.slotEnhance[item.slot].lv}</span>`;

      this.tooltipEl.innerHTML = `
        <div class="tt-head"><span class="tt-name" style="color:${item.rarity === 6 ? '#fde68a' : rar.color}">${item.rarity === 6 ? '♛ ' : ''}${item.name}</span><span style="font-size:11px;color:${rar.color}">${rar.name} · T${item.tier}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;margin-bottom:6px;"><span>部位：${D.SLOT_MAP[item.slot].name}</span><span>需求 Lv.${item.reqLv}</span></div>
        <div style="margin-bottom:6px;">${diffHtml}</div>
        ${item.atk ? `<div>基础攻击：<b style="color:#fff">+${item.atk}</b></div>` : ''}
        ${item.def ? `<div>基础防御：<b style="color:#fff">+${item.def}</b></div>` : ''}
        ${item.hp  ? `<div>基础生命：<b style="color:#fff">+${item.hp}</b></div>` : ''}
        ${item.affixes && item.affixes.length > 0 ? `<div style="margin-top:6px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.1);">${item.affixes.map(af => `<div class="tt-affix">✦ ${fmtAffix(af)}</div>`).join('')}</div>` : ''}
        ${aspectHtml}${specialHtml}${setHtml}
        <div style="margin-top:7px;font-size:10px;color:#64748b;">${compareCurrent ? '左键点击穿戴（无损继承强化） · 右键上锁' : '点击直达该部位强化锻造'}</div>
      `;
      this.tooltipEl.style.borderColor = rar.color;
      this.tooltipEl.style.display = 'block';
      this.moveTooltip(ev);
    }

    moveTooltip(ev) {
      const pad = 16, w = 285, h = this.tooltipEl.offsetHeight || 260;
      let left = ev.clientX + pad, top = ev.clientY + pad;
      if (left + w > window.innerWidth - 10) left = ev.clientX - w - pad;
      if (top + h > window.innerHeight - 10) top = window.innerHeight - h - 10;
      this.tooltipEl.style.left = Math.max(8, left) + 'px';
      this.tooltipEl.style.top = Math.max(8, top) + 'px';
    }
    hideTooltip() { this.tooltipEl.style.display = 'none'; }
  }

  global.GameUI = GameUI;
})(window);
