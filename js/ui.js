// ============================================================
// 鸣潮·传奇：苍雷霸业 — UI 交互、装备对比、无损强化、Boss追踪与内挂设置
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
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function fmtDurationCN(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}小时${m}分`;
    if (m > 0) return `${m}分${s}秒`;
    return `${s}秒`;
  }

  class GameUI {
    constructor(engine) {
      this.engine = engine;
      this.activeModal = null; // 'char' | 'enhance' | 'maps' | 'auto' | 'offline' | null
      this.selectedEnhanceSlot = 'weapon';
      this.bagSalvageFilter = 1; // 手动一键回收默认 <= 精良
      this.tooltipEl = document.getElementById('itemTooltip');
      this.backdropEl = document.getElementById('modalBackdrop');
      this.modalTitleEl = document.getElementById('modalTitle');
      this.modalBodyEl = document.getElementById('modalBody');

      this.buildSkillBar();
      this.bindStaticEvents();

      this.engine.onEvent = (type, payload) => {
        if (type === 'logAdded') this.renderLogs();
        else if (type === 'inventoryChanged' && this.activeModal === 'char') this.renderCharModal();
        else if (type === 'enhanceResult' && this.activeModal === 'enhance') this.renderEnhanceModal();
        else if ((type === 'mapChanged' || type === 'mapUnlocked') && this.activeModal === 'maps') this.renderMapsModal();
      };

      this.renderLogs();
      this.updateHUD();
    }

    buildSkillBar() {
      const bar = document.getElementById('skillBar');
      bar.innerHTML = '';

      D.SKILLS.forEach(sk => {
        const div = document.createElement('div');
        div.className = 'skill-slot' + (sk.id === 'dragon' ? ' dragon-slot' : '');
        div.dataset.skill = sk.id;
        div.title = `${sk.name} [${sk.key}] (${sk.mp}内力 / CD ${sk.cd}秒)\n${sk.desc}`;
        div.innerHTML = `
          ${sk.id === 'dragon' ? '<img class="sk-bg-img" src="assets/dragon_emblem.jpg" alt="青龙" />' : ''}
          <span class="sk-key">${sk.key}</span>
          <span class="sk-icon" style="color:${sk.color}">${sk.id === 'dragon' ? '' : sk.icon}</span>
          <span class="sk-name">${sk.name.slice(0, 4)}</span>
          <div class="sk-cd-mask" id="cd_${sk.id}"></div>
        `;
        div.addEventListener('click', () => this.engine.castSkill(sk.id));
        bar.appendChild(div);
      });

      // Q 瞬回声痕药剂
      const pot = document.createElement('div');
      pot.className = 'skill-slot';
      pot.id = 'btnPotionSlot';
      pot.title = '瞬回药剂 [Q]：立即回复 42% 生命与 55% 内力（完全免费无限使用）';
      pot.innerHTML = `
        <span class="sk-key">Q</span>
        <span class="sk-icon" style="color:#4ade80">✚</span>
        <span class="sk-name">声痕药</span>
        <div class="sk-cd-mask" id="cd_potion"></div>
      `;
      pot.addEventListener('click', () => this.engine.usePotion(true));
      bar.appendChild(pot);

      // F 良心内挂一键开关
      const autoBtn = document.createElement('button');
      autoBtn.className = 'ww-btn active';
      autoBtn.id = 'btnToggleAuto';
      autoBtn.style.height = '56px';
      autoBtn.style.flexDirection = 'column';
      autoBtn.style.justifyContent = 'center';
      autoBtn.style.minWidth = '72px';
      autoBtn.title = '一键切换免费全功能内挂 [F]';
      autoBtn.innerHTML = `<span style="font-size:15px;">✦</span><span id="autoBtnLabel">挂机中</span>`;
      autoBtn.addEventListener('click', () => this.toggleAuto());
      bar.appendChild(autoBtn);
    }

    bindStaticEvents() {
      document.getElementById('btnOpenCharAvatar').addEventListener('click', () => this.openModal('char'));
      document.getElementById('btnNavChar').addEventListener('click', () => this.openModal('char'));
      document.getElementById('btnNavEnhance').addEventListener('click', () => this.openModal('enhance'));
      document.getElementById('btnNavMaps').addEventListener('click', () => this.openModal('maps'));
      document.getElementById('btnQuickMaps').addEventListener('click', () => this.openModal('maps'));
      document.getElementById('btnNavAuto').addEventListener('click', () => this.openModal('auto'));

      document.getElementById('btnBackCity').addEventListener('click', () => {
        this.engine.enterMap('biqi_city');
      });

      document.getElementById('btnMute').addEventListener('click', () => {
        SFX.setMuted(!SFX.muted);
        this.updateMuteBtn();
        this.engine.saveGame(true);
      });

      document.getElementById('btnSaveNow').addEventListener('click', () => {
        this.engine.saveGame(false);
      });

      document.getElementById('btnTrackBoss').addEventListener('click', () => {
        const boss = this.engine.mobs.find(m => m.isBoss);
        if (boss) {
          this.engine.player.targetId = boss.id;
          this.engine.player.moveTarget = { x: boss.x, y: boss.y };
          this.engine.addLog(`正在寻路追踪红名领主【${boss.name}】...`, '#fda4af');
        }
      });

      document.getElementById('modalClose').addEventListener('click', () => this.closeModal());
      this.backdropEl.addEventListener('click', e => {
        if (e.target === this.backdropEl) this.closeModal();
      });

      this.updateMuteBtn();
    }

    updateMuteBtn() {
      const btn = document.getElementById('btnMute');
      btn.textContent = SFX.muted ? '🔇 已静音' : '🔊 音效开';
    }

    toggleAuto() {
      this.engine.auto.enabled = !this.engine.auto.enabled;
      this.engine.addLog(
        this.engine.auto.enabled ? '✦ 已开启免费智能内挂：自动打怪、放技能、喝药、拾取回收。' : '已切换为手动操作模式（WASD/右键移动，1-5放技能）。',
        this.engine.auto.enabled ? '#5eead4' : '#fbbf24'
      );
      this.updateHUD();
    }

    // ========================================================
    // HUD 实时刷新
    // ========================================================
    updateHUD() {
      const e = this.engine;
      const p = e.player;
      const st = e.stats;
      const map = D.MAP_BY_ID[e.currentMapId];

      document.getElementById('hudLv').textContent = 'Lv.' + p.lv;
      document.getElementById('hudName').textContent = p.name;
      document.getElementById('hudPower').textContent = '战力 ' + st.power.toLocaleString();

      const hpPct = Math.max(0, Math.min(100, (p.hp / st.maxHp) * 100));
      const mpPct = Math.max(0, Math.min(100, (p.mp / st.maxMp) * 100));
      const needExp = D.expForLevel(p.lv);
      const expPct = Math.max(0, Math.min(100, (p.exp / needExp) * 100));

      document.getElementById('hudHpBar').style.width = hpPct.toFixed(1) + '%';
      document.getElementById('hudHpText').textContent = `${Math.ceil(p.hp).toLocaleString()} / ${st.maxHp.toLocaleString()}`;
      document.getElementById('hudMpBar').style.width = mpPct.toFixed(1) + '%';
      document.getElementById('hudMpText').textContent = `${Math.ceil(p.mp)} / ${st.maxMp}`;
      document.getElementById('hudExpBar').style.width = expPct.toFixed(1) + '%';

      document.getElementById('hudGold').textContent = p.gold.toLocaleString();
      document.getElementById('hudOre').textContent = p.ore.toLocaleString();

      document.getElementById('hudMapName').textContent = map.name;
      document.getElementById('hudMapSub').textContent = map.sub;
      document.getElementById('hudCoords').textContent = `${Math.round(p.x / 10)}, ${Math.round(p.y / 10)}`;
      document.getElementById('bagCountBadge').textContent = `${e.bag.length}/${e.bagCap}`;

      // Boss 雷达状态
      const bossStatusEl = document.getElementById('hudBossStatus');
      const trackBtn = document.getElementById('btnTrackBoss');
      if (map.safe) {
        bossStatusEl.innerHTML = '<span style="color:#4ade80;">安全区 · 自动回满状态</span>';
        trackBtn.style.display = 'none';
      } else {
        const liveBoss = e.mobs.find(m => m.isBoss);
        if (liveBoss) {
          bossStatusEl.innerHTML = `<span class="boss-alive">♛ ${liveBoss.name} 存活!</span>`;
          trackBtn.style.display = 'inline-flex';
        } else {
          const left = e.bossTimers[map.id] || 0;
          bossStatusEl.innerHTML = `<span style="color:#94a3b8;">${map.boss.name} 刷新: <b style="color:#fbbf24">${fmtTime(left)}</b></span>`;
          trackBtn.style.display = 'none';
        }
      }

      // 技能冷却遮罩
      D.SKILLS.forEach(sk => {
        const cd = p.skillCds[sk.id] || 0;
        const slotEl = document.querySelector(`.skill-slot[data-skill="${sk.id}"]`);
        const maskEl = document.getElementById('cd_' + sk.id);
        if (slotEl && maskEl) {
          if (cd > 0.05) {
            slotEl.classList.add('on-cd');
            maskEl.textContent = cd >= 1 ? Math.ceil(cd) : cd.toFixed(1);
          } else {
            slotEl.classList.remove('on-cd');
          }
        }
      });

      const potEl = document.getElementById('btnPotionSlot');
      const potMask = document.getElementById('cd_potion');
      if (p.potionCd > 0.05) {
        potEl.classList.add('on-cd');
        potMask.textContent = p.potionCd.toFixed(1);
      } else {
        potEl.classList.remove('on-cd');
      }

      const autoBtn = document.getElementById('btnToggleAuto');
      const autoLabel = document.getElementById('autoBtnLabel');
      if (e.auto.enabled) {
        autoBtn.classList.add('active');
        autoLabel.textContent = '挂机中';
      } else {
        autoBtn.classList.remove('active');
        autoLabel.textContent = '手动中';
      }

      // 如果正在查看地图面板，实时更新倒计时文字
      if (this.activeModal === 'maps') {
        D.MAPS.forEach(m => {
          if (m.safe) return;
          const el = document.getElementById('map_boss_cd_' + m.id);
          if (!el) return;
          if (m.index > e.unlockedMapIdx) {
            el.innerHTML = '<span style="color:#64748b">未解锁</span>';
          } else if ((m.id === e.currentMapId && e.mobs.some(x => x.isBoss)) || (e.bossTimers[m.id] || 0) <= 0) {
            el.innerHTML = `<span class="boss-alive">♛ ${m.boss.name} 已刷新!</span>`;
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

    // ========================================================
    // 模态窗口调度
    // ========================================================
    openModal(name, extra = null) {
      if (this.activeModal === name && name !== 'offline') {
        this.closeModal();
        return;
      }
      this.activeModal = name;
      this.hideTooltip();
      this.backdropEl.classList.add('open');

      if (name === 'char') this.renderCharModal();
      else if (name === 'enhance') this.renderEnhanceModal();
      else if (name === 'maps') this.renderMapsModal();
      else if (name === 'auto') this.renderAutoModal();
      else if (name === 'offline') this.renderOfflineModal(extra);
    }

    closeModal() {
      this.activeModal = null;
      this.hideTooltip();
      this.backdropEl.classList.remove('open');
    }

    // ========================================================
    // 1. 角色属性、套装羁绊与背包面板
    // ========================================================
    renderCharModal() {
      const e = this.engine;
      const st = e.stats;
      this.modalTitleEl.innerHTML = `<span>⚔ 漂泊战神 · 装备套装与背包</span><span style="font-size:12px;color:var(--teal);font-weight:500;">点击穿戴 · 右键上锁防回收</span>`;

      // 8个装备位
      const slotsHtml = D.SLOTS.map(s => {
        const item = e.equipped[s.key];
        const enh = e.slotEnhance[s.key].lv;
        const rarColor = item ? D.RARITIES[item.rarity].color : '#64748b';
        return `
          <div class="slot-card" data-eqslot="${s.key}" style="border-color:${item ? rarColor + '88' : 'rgba(255,255,255,0.1)'}">
            <div class="slot-card-top">
              <span>${s.icon} ${s.name}</span>
              <span class="slot-enh-tag">${enh > 0 ? '+' + enh : ''}</span>
            </div>
            <div class="slot-item-name" style="color:${rarColor}">
              ${item ? item.name : '未穿戴'}
            </div>
          </div>
        `;
      }).join('');

      // 套装羁绊展示
      const setsHtml = st.activeSets.length > 0
        ? st.activeSets.map(s => `
            <div class="set-chip" style="border-left-color:${s.color}">
              <div style="color:${s.color};font-weight:700;">${s.name} (${s.count}/6)</div>
              ${s.unlocked.length > 0
                ? s.unlocked.map(u => `<div style="color:#4ade80;">✓ [${u.pieces}件] ${u.desc}</div>`).join('')
                : `<div style="color:#64748b;">再穿戴 ${2 - s.count} 件激活 2 件套羁绊</div>`
              }
            </div>
          `).join('')
        : `<div style="font-size:11px;color:#64748b;padding:4px 0;">穿戴同名经典套装（沃玛/祖玛/赤月/雷霆/战神/屠龙）2/4/6件即可激活强力羁绊！</div>`;

      // 背包按评分排序展示
      const sortedBag = e.bag.slice().sort((a, b) => b.rarity - a.rarity || b.score - a.score);
      const bagHtml = sortedBag.length === 0
        ? `<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:48px 0;">背包空空如也，去野外砍怪爆光柱吧！</div>`
        : sortedBag.map(item => {
            const rar = D.RARITIES[item.rarity];
            const cur = e.equipped[item.slot];
            const isUp = (!cur || item.score > cur.score) && item.reqLv <= e.player.lv;
            const cantWear = item.reqLv > e.player.lv;
            return `
              <div class="item-cell" data-bagid="${item.id}" style="border-color:${rar.color};background:${rar.bg}">
                <div class="ic-slot">
                  <span>${D.SLOT_MAP[item.slot].name} · T${item.tier}</span>
                  <span>${item.locked ? '<span class="item-lock">🔒</span>' : ''}${isUp ? '<span class="item-up">▲</span>' : ''}</span>
                </div>
                <div class="ic-name" style="color:${rar.color}">${item.setId ? '★' : ''}${item.name}</div>
                <div class="ic-meta">
                  <span>评分 ${item.score}</span>
                  <span style="color:${cantWear ? '#f87171' : '#94a3b8'}">Lv.${item.reqLv}</span>
                </div>
              </div>
            `;
          }).join('');

      this.modalBodyEl.innerHTML = `
        <div class="char-grid">
          <div class="equip-panel">
            <div class="equip-hero-showcase">
              <img src="assets/hero_portrait.jpg" alt="主角" />
              <div style="flex:1;">
                <div style="font-size:15px;font-weight:700;color:var(--gold-bright);">${e.player.name} <span style="font-size:12px;color:var(--teal)">Lv.${e.player.lv}</span></div>
                <div style="font-size:12px;color:#fbbf24;margin-top:3px;">综合战力：<b>${st.power.toLocaleString()}</b></div>
                <div style="font-size:11px;color:var(--text-sub);margin-top:3px;">累计斩怪 ${e.player.kills} · 领主 ${e.player.bossKills}</div>
                <div style="font-size:11px;color:var(--teal);margin-top:2px;">全身最低强化 +${st.minEnh}（共鸣 ${st.activeResonances.length}/5）</div>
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
              <div class="stat-row"><span class="stat-k">攻击速度</span><span class="stat-v">+${Math.round(st.atkSpd * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">技能增伤</span><span class="stat-v">+${Math.round(st.skillDmg * 100)}%</span></div>
              <div class="stat-row"><span class="stat-k">极品爆率</span><span class="stat-v gold">+${Math.round(st.dropRate * 100)}%</span></div>
            </div>

            <div class="set-summary">${setsHtml}</div>
          </div>

          <div>
            <div class="bag-toolbar">
              <div style="font-size:13px;font-weight:700;color:var(--gold);">背包空间 (${e.bag.length} / ${e.bagCap})</div>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <button class="ww-btn sm active" id="btnAutoEquipAll">▲ 一键穿戴最强</button>
                <select id="selBatchSalvage">
                  <option value="0" ${this.bagSalvageFilter === 0 ? 'selected' : ''}>回收普通(白)</option>
                  <option value="1" ${this.bagSalvageFilter === 1 ? 'selected' : ''}>回收精良(绿)及以下</option>
                  <option value="2" ${this.bagSalvageFilter === 2 ? 'selected' : ''}>回收稀有(蓝)及以下</option>
                  <option value="3" ${this.bagSalvageFilter === 3 ? 'selected' : ''}>回收史诗(紫)及以下</option>
                </select>
                <button class="ww-btn sm gold" id="btnBatchSalvage">♻ 一键回收</button>
              </div>
            </div>
            <div class="bag-grid">${bagHtml}</div>
          </div>
        </div>
      `;

      // 绑定交互事件
      document.getElementById('btnAutoEquipAll').addEventListener('click', () => e.autoEquipAllBest());
      const sel = document.getElementById('selBatchSalvage');
      sel.addEventListener('change', () => { this.bagSalvageFilter = Number(sel.value); });
      document.getElementById('btnBatchSalvage').addEventListener('click', () => e.salvageBatch(this.bagSalvageFilter));

      this.modalBodyEl.querySelectorAll('.slot-card').forEach(el => {
        const key = el.dataset.eqslot;
        el.addEventListener('mouseenter', ev => {
          const item = e.equipped[key];
          if (item) this.showTooltip(item, ev, false);
        });
        el.addEventListener('mousemove', ev => this.moveTooltip(ev));
        el.addEventListener('mouseleave', () => this.hideTooltip());
        el.addEventListener('click', () => {
          this.selectedEnhanceSlot = key;
          this.openModal('enhance');
        });
      });

      this.modalBodyEl.querySelectorAll('.item-cell').forEach(el => {
        const id = el.dataset.bagid;
        const item = e.bag.find(i => i.id === id);
        if (!item) return;
        el.addEventListener('mouseenter', ev => this.showTooltip(item, ev, true));
        el.addEventListener('mousemove', ev => this.moveTooltip(ev));
        el.addEventListener('mouseleave', () => this.hideTooltip());
        el.addEventListener('click', () => {
          this.hideTooltip();
          e.equipItem(id);
        });
        el.addEventListener('contextmenu', ev => {
          ev.preventDefault();
          e.toggleLockItem(id);
        });
      });
    }

    // ========================================================
    // 2. 部位强化与无损继承面板 (+1 ~ +15)
    // ========================================================
    renderEnhanceModal() {
      const e = this.engine;
      const key = this.selectedEnhanceSlot;
      const slot = D.SLOT_MAP[key];
      const st = e.slotEnhance[key];
      const curCfg = st.lv > 0 ? D.ENHANCE_TABLE[st.lv] : { bonusPct: 0, flatAtk: 0, flatDef: 0, flatHp: 0 };
      const nextCfg = st.lv < 15 ? D.ENHANCE_TABLE[st.lv + 1] : null;
      const eqItem = e.equipped[key];

      this.modalTitleEl.innerHTML = `<span>✦ 声痕锻造 · 部位强化（换装 100% 无损继承）</span>`;

      const listHtml = D.SLOTS.map(s => {
        const sEnh = e.slotEnhance[s.key];
        const eq = e.equipped[s.key];
        return `
          <button class="enhance-slot-btn ${s.key === key ? 'selected' : ''}" data-eslot="${s.key}">
            <span>${s.icon} ${s.name} <span style="font-size:11px;color:${eq ? D.RARITIES[eq.rarity].color : '#64748b'}">${eq ? eq.name : '(空)'}</span></span>
            <span style="color:#fbbf24;font-weight:700;">+${sEnh.lv}</span>
          </button>
        `;
      }).join('');

      const resonanceHtml = D.ENHANCE_RESONANCE.map(r => {
        const active = e.stats.minEnh >= r.minLv;
        return `
          <div style="font-size:11px;padding:5px 8px;background:rgba(16,22,34,0.8);border-left:3px solid ${active ? '#5eead4' : '#334155'};color:${active ? '#e2e8f0' : '#64748b'}">
            <b style="color:${active ? '#5eead4' : '#94a3b8'}">${active ? '✓ ' : ''}${r.name}</b> — ${r.desc}
          </div>
        `;
      }).join('');

      const anvilHtml = nextCfg ? `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:18px;font-weight:700;color:var(--gold-bright);">${slot.icon} ${slot.name}部位 <span style="color:var(--teal)">+${st.lv} → +${nextCfg.lv}</span></div>
            <div style="font-size:12px;color:var(--text-sub);margin-top:3px;">当前穿戴：${eqItem ? `<b style="color:${D.RARITIES[eqItem.rarity].color}">${eqItem.name}</b>` : '未穿戴（强化后穿戴立即生效）'}</div>
          </div>
          <div style="text-align:right;font-size:12px;">
            <div>金币：<b style="color:#facc15">${e.player.gold.toLocaleString()}</b></div>
            <div>黑铁矿：<b style="color:#5eead4">${e.player.ore.toLocaleString()}</b></div>
          </div>
        </div>

        <div class="stat-grid" style="margin:6px 0;">
          <div class="stat-row"><span class="stat-k">装备属性倍率</span><span class="stat-v">+${Math.round(curCfg.bonusPct * 100)}% → <b style="color:#4ade80">+${Math.round(nextCfg.bonusPct * 100)}%</b></span></div>
          <div class="stat-row"><span class="stat-k">部位附加攻击</span><span class="stat-v">+${curCfg.flatAtk} → <b style="color:#4ade80">+${nextCfg.flatAtk}</b></span></div>
          <div class="stat-row"><span class="stat-k">部位附加防御</span><span class="stat-v">+${curCfg.flatDef} → <b style="color:#4ade80">+${nextCfg.flatDef}</b></span></div>
          <div class="stat-row"><span class="stat-k">部位附加生命</span><span class="stat-v">+${curCfg.flatHp} → <b style="color:#4ade80">+${nextCfg.flatHp}</b></span></div>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
            <span>基础成功率：<b style="color:${st.blessing >= 100 ? '#4ade80' : '#fbbf24'}">${st.blessing >= 100 ? '100%（祝福保底必成!）' : Math.round(nextCfg.rate * 100) + '%'}</b></span>
            <span style="color:var(--teal);">保底祝福值：${st.blessing}% / 100%（不掉级不碎装）</span>
          </div>
          <div class="blessing-bar">
            <div class="blessing-fill" style="width:${st.blessing}%"></div>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:rgba(16,22,34,0.8);border:1px solid var(--border-subtle);">
          <div style="font-size:13px;">
            消耗：<span style="color:${e.player.gold >= nextCfg.gold ? '#facc15' : '#f87171'};font-weight:700;">◈ ${nextCfg.gold.toLocaleString()} 金币</span>
            &nbsp;&nbsp;
            <span style="color:${e.player.ore >= nextCfg.ore ? '#5eead4' : '#f87171'};font-weight:700;">◆ ${nextCfg.ore} 黑铁矿</span>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="ww-btn gold" id="btnDoEnhance">✦ 共鸣强化</button>
            <button class="ww-btn active" id="btnDoEnhanceUntilUp">⚡ 强化至升级</button>
          </div>
        </div>
      ` : `
        <div style="text-align:center;padding:28px 0;">
          <div style="font-size:22px;font-weight:800;color:#fbbf24;">✦ ${slot.name}部位已达至尊满级 +15 ✦</div>
          <div style="color:var(--teal);margin-top:8px;">永久继承 +320% 装备基础属性与至尊光效！</div>
        </div>
      `;

      this.modalBodyEl.innerHTML = `
        <div class="enhance-layout">
          <div class="enhance-slot-list">${listHtml}</div>
          <div class="enhance-anvil">
            ${anvilHtml}
            <div style="margin-top:6px;">
              <div style="font-size:12px;font-weight:700;color:var(--gold);margin-bottom:6px;">全身强化共鸣里程碑（当前全身最低 +${e.stats.minEnh}）</div>
              <div style="display:flex;flex-direction:column;gap:5px;">${resonanceHtml}</div>
            </div>
          </div>
        </div>
      `;

      this.modalBodyEl.querySelectorAll('.enhance-slot-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.selectedEnhanceSlot = btn.dataset.eslot;
          this.renderEnhanceModal();
        });
      });

      const doBtn = document.getElementById('btnDoEnhance');
      if (doBtn) {
        doBtn.addEventListener('click', () => {
          e.enhanceSlot(key);
          this.renderEnhanceModal();
        });
      }
      const upBtn = document.getElementById('btnDoEnhanceUntilUp');
      if (upBtn) {
        upBtn.addEventListener('click', () => {
          const startLv = e.slotEnhance[key].lv;
          for (let tries = 0; tries < 15; tries++) {
            const res = e.enhanceSlot(key);
            if (!res.ok || e.slotEnhance[key].lv > startLv) break;
          }
          this.renderEnhanceModal();
        });
      }
    }

    // ========================================================
    // 3. 玛法开放世界地图 & Boss 实时刷新面板
    // ========================================================
    renderMapsModal() {
      const e = this.engine;
      this.modalTitleEl.innerHTML = `<span>◈ 玛法世界传送阵 · 红名领主实时追踪</span>`;

      const cards = D.MAPS.map(m => {
        const locked = !m.safe && m.index > e.unlockedMapIdx;
        const isCurrent = e.currentMapId === m.id;
        const setCfg = D.TIER_ITEMS[m.tier] && D.TIER_ITEMS[m.tier].setId ? D.SETS[D.TIER_ITEMS[m.tier].setId] : null;
        return `
          <div class="map-card ${isCurrent ? 'current' : ''} ${locked ? 'locked' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:14px;font-weight:700;color:${m.theme.accent}">${m.name}</span>
              <span style="font-size:11px;color:#94a3b8;">${m.safe ? '安全区' : `T${m.tier} 装`}</span>
            </div>
            <div style="font-size:11px;color:var(--text-sub);">${m.sub}</div>
            ${!m.safe ? `
              <div style="font-size:11px;color:#cbd5e1;">核心掉落：${setCfg ? `<span style="color:${setCfg.color};font-weight:700">${setCfg.name}</span>` : '新手过渡装'} · 黑铁矿</div>
              <div style="font-size:11px;" id="map_boss_cd_${m.id}">检测中...</div>
            ` : `<div style="font-size:11px;color:#4ade80;">主城自动回满生命内力，安全休整。</div>`}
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
      this.modalBodyEl.querySelectorAll('[data-gomap]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (e.enterMap(btn.dataset.gomap)) this.closeModal();
        });
      });
      this.updateHUD();
    }

    // ========================================================
    // 4. 免费全功能良心内挂 & 存档导入导出面板
    // ========================================================
    renderAutoModal() {
      const e = this.engine;
      const a = e.auto;
      this.modalTitleEl.innerHTML = `<span>⚙ 免费全功能良心内挂 & 本地存档管理</span>`;

      this.modalBodyEl.innerHTML = `
        <div class="setting-row">
          <div>
            <label>开启自动挂机战斗 [快捷键 F]</label>
            <div class="setting-desc">自动寻怪、普攻、追击红名 Boss，完全免费零门槛</div>
          </div>
          <input type="checkbox" id="optAutoEnabled" ${a.enabled ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <div>
            <label>自动释放全套战神技能与青龙召唤</label>
            <div class="setting-desc">智能施放半月、烈火、十步一杀、开天斩与苍雷青龙</div>
          </div>
          <input type="checkbox" id="optUseSkills" ${a.useSkills ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <div>
            <label>自动磁吸拾取掉落物与极品光柱</label>
            <div class="setting-desc">优先走向紫/橙/红冲天光柱，绝不漏掉一件神装</div>
          </div>
          <input type="checkbox" id="optAutoPickup" ${a.autoPickup ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <div>
            <label>自动躲避 Boss 红色预警技能圈</label>
            <div class="setting-desc">检测到 Boss 蓄力高伤大招时自动走位或瞬步规避</div>
          </div>
          <input type="checkbox" id="optDodgeBoss" ${a.dodgeBossSkill ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <div>
            <label>拾取到更高评分装备时自动穿戴（并继承强化）</label>
            <div class="setting-desc">若你喜欢自己配套装词条，建议保持关闭手动挑选</div>
          </div>
          <input type="checkbox" id="optAutoEquip" ${a.autoEquipBetter ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <div>
            <label>拾取自动回收阈值（仅回收非升级且未锁定装）</label>
            <div class="setting-desc">实时将低阶废装化为金币与黑铁矿，彻底告别背包爆满</div>
          </div>
          <select id="optSalvageBelow">
            <option value="-1" ${a.autoSalvageBelow === -1 ? 'selected' : ''}>关闭自动回收</option>
            <option value="0"  ${a.autoSalvageBelow === 0 ? 'selected' : ''}>自动回收 普通(白)</option>
            <option value="1"  ${a.autoSalvageBelow === 1 ? 'selected' : ''}>自动回收 精良(绿) 及以下</option>
            <option value="2"  ${a.autoSalvageBelow === 2 ? 'selected' : ''}>自动回收 稀有(蓝) 及以下</option>
            <option value="3"  ${a.autoSalvageBelow === 3 ? 'selected' : ''}>自动回收 史诗(紫) 及以下</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <label>自动喝药血量阈值：<b id="lblHpThresh" style="color:var(--teal)">${Math.round(a.autoPotionHp * 100)}%</b></label>
            <div class="setting-desc">低于此比例自动饮用免费声痕治疗剂</div>
          </div>
          <input type="range" id="optHpThresh" min="25" max="90" value="${Math.round(a.autoPotionHp * 100)}" />
        </div>

        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-gold);">
          <div style="font-size:14px;font-weight:700;color:var(--gold-bright);margin-bottom:8px;">◈ 本地存档与备份（每15秒自动保存，关闭页面支持离线收益）</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="ww-btn sm active" id="btnExportSave">导出存档文本</button>
            <button class="ww-btn sm gold" id="btnImportSave">从下方导入存档</button>
            <button class="ww-btn sm danger" id="btnResetSave">重置新存档</button>
          </div>
          <textarea class="save-io-area" id="saveIoArea" placeholder="点击「导出存档文本」可复制备份；或粘贴备份 JSON 后点击「从下方导入存档」..."></textarea>
        </div>
      `;

      const bindCheck = (id, key) => {
        document.getElementById(id).addEventListener('change', ev => {
          a[key] = ev.target.checked;
          e.saveGame(true);
        });
      };
      bindCheck('optAutoEnabled', 'enabled');
      bindCheck('optUseSkills', 'useSkills');
      bindCheck('optAutoPickup', 'autoPickup');
      bindCheck('optDodgeBoss', 'dodgeBossSkill');
      bindCheck('optAutoEquip', 'autoEquipBetter');

      document.getElementById('optSalvageBelow').addEventListener('change', ev => {
        a.autoSalvageBelow = Number(ev.target.value);
        e.saveGame(true);
      });
      document.getElementById('optHpThresh').addEventListener('input', ev => {
        const v = Number(ev.target.value);
        document.getElementById('lblHpThresh').textContent = v + '%';
        a.autoPotionHp = v / 100;
      });

      const area = document.getElementById('saveIoArea');
      document.getElementById('btnExportSave').addEventListener('click', () => {
        area.value = JSON.stringify(e.exportSaveData());
        area.select();
        e.addLog('存档数据已导出到文本框，可复制备份！', '#5eead4');
      });
      document.getElementById('btnImportSave').addEventListener('click', () => {
        try {
          const parsed = JSON.parse(area.value.trim());
          const res = e.loadGame(parsed);
          if (res && res.loaded) {
            e.saveGame(true);
            e.addLog('✦ 存档导入成功！', '#4ade80');
            this.closeModal();
          } else {
            alert('存档格式无效，请检查内容！');
          }
        } catch (err) {
          alert('JSON 解析失败：' + err.message);
        }
      });
      document.getElementById('btnResetSave').addEventListener('click', () => {
        if (confirm('确定要清空当前进度，重新从 Lv.1 开始吗？')) {
          localStorage.removeItem('ww_mir_legend_save_v1');
          e.resetState();
          e.saveGame(true);
          this.closeModal();
        }
      });
    }

    // ========================================================
    // 5. 离线共鸣挂机收益结算弹窗
    // ========================================================
    renderOfflineModal(report) {
      if (!report) return;
      this.modalTitleEl.innerHTML = `<span>✦ 离线共鸣收益报告</span>`;
      const dropsHtml = report.gearDrops.map(it => {
        const rar = D.RARITIES[it.rarity];
        return `<span style="display:inline-block;padding:3px 8px;margin:3px;border:1px solid ${rar.color};color:${rar.color};background:${rar.bg};font-size:12px;">${it.setId ? '★' : ''}${it.name}</span>`;
      }).join('');

      this.modalBodyEl.innerHTML = `
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:15px;color:var(--teal);font-weight:700;">你离线挂机了 ${fmtDurationCN(report.seconds)}（挂机区域：${report.mapName}）</div>
          <div style="font-size:12px;color:var(--text-sub);margin-top:4px;">苍雷青龙为你持续镇守玛法，以下是全部免费结算战利品：</div>
        </div>
        <div class="stat-grid" style="margin-bottom:14px;font-size:13px;">
          <div class="stat-row"><span class="stat-k">离线斩杀怪物</span><span class="stat-v">${report.totalKills.toLocaleString()} 只</span></div>
          <div class="stat-row"><span class="stat-k">击杀红名领主</span><span class="stat-v" style="color:#fda4af">${report.bossKills} 只</span></div>
          <div class="stat-row"><span class="stat-k">获得经验值</span><span class="stat-v highlight">+${report.expGain.toLocaleString()}${report.lvUp > 0 ? ` (连升${report.lvUp}级!)` : ''}</span></div>
          <div class="stat-row"><span class="stat-k">获得金币</span><span class="stat-v gold">+${report.goldGain.toLocaleString()}</span></div>
          <div class="stat-row"><span class="stat-k">获得黑铁矿</span><span class="stat-v highlight">+${report.oreGain.toLocaleString()}</span></div>
          <div class="stat-row"><span class="stat-k">满包自动回收</span><span class="stat-v">${report.autoSalvagedCount} 件已折算</span></div>
        </div>
        <div style="margin-bottom:14px;">
          <div style="font-size:12px;color:var(--gold);margin-bottom:6px;">离线爆出极品装备（已自动存入背包）：</div>
          <div>${dropsHtml || '<span style="color:#64748b">无新增背包装备</span>'}</div>
        </div>
        <div style="text-align:center;">
          <button class="ww-btn gold" id="btnClaimOffline" style="padding:8px 28px;font-size:14px;">✦ 收入囊中，继续征战</button>
        </div>
      `;
      document.getElementById('btnClaimOffline').addEventListener('click', () => this.closeModal());
    }

    // ========================================================
    // 装备悬浮对比弹窗
    // ========================================================
    showTooltip(item, ev, compareCurrent = true) {
      const e = this.engine;
      const rar = D.RARITIES[item.rarity];
      const slotName = D.SLOT_MAP[item.slot].name;
      const cur = compareCurrent ? e.equipped[item.slot] : null;
      const scoreDiff = cur ? item.score - cur.score : item.score;
      const enhLv = e.slotEnhance[item.slot].lv;

      let setHtml = '';
      if (item.setId && D.SETS[item.setId]) {
        const s = D.SETS[item.setId];
        setHtml = `
          <div class="tt-set">
            <div style="color:${s.color};font-weight:700;">★ ${s.name}</div>
            <div>[2件] ${s.bonuses[2].desc}</div>
            <div>[4件] ${s.bonuses[4].desc}</div>
            <div>[6件] ${s.bonuses[6].desc}</div>
          </div>
        `;
      }

      const diffHtml = compareCurrent
        ? (scoreDiff >= 0
            ? `<span class="tt-diff-up">▲ 战力评分 +${scoreDiff}</span>`
            : `<span class="tt-diff-dn">▼ 战力评分 ${scoreDiff}</span>`)
        : `<span style="color:#fbbf24">当前已穿戴 · 部位强化 +${enhLv}</span>`;

      this.tooltipEl.innerHTML = `
        <div class="tt-head">
          <span class="tt-name" style="color:${rar.color}">${item.name}</span>
          <span style="font-size:11px;color:${rar.color}">${rar.name} · T${item.tier}</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;margin-bottom:6px;">
          <span>部位：${slotName}</span>
          <span>需求 Lv.${item.reqLv}</span>
        </div>
        <div style="margin-bottom:6px;">${diffHtml}</div>
        ${item.atk ? `<div>基础攻击：<b style="color:#fff">+${item.atk}</b></div>` : ''}
        ${item.def ? `<div>基础防御：<b style="color:#fff">+${item.def}</b></div>` : ''}
        ${item.hp  ? `<div>基础生命：<b style="color:#fff">+${item.hp}</b></div>` : ''}
        ${item.affixes && item.affixes.length > 0
          ? `<div style="margin-top:6px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.1);">${item.affixes.map(af => `<div class="tt-affix">✦ ${fmtAffix(af)}</div>`).join('')}</div>`
          : ''
        }
        ${setHtml}
        <div style="margin-top:7px;font-size:10px;color:#64748b;">
          ${compareCurrent ? '左键点击穿戴（自动继承强化） · 右键锁定/解锁' : '点击可直达该部位强化锻造'}
        </div>
      `;
      this.tooltipEl.style.borderColor = rar.color;
      this.tooltipEl.style.display = 'block';
      this.moveTooltip(ev);
    }

    moveTooltip(ev) {
      const pad = 16;
      const w = 275, h = this.tooltipEl.offsetHeight || 220;
      let left = ev.clientX + pad;
      let top = ev.clientY + pad;
      if (left + w > window.innerWidth - 10) left = ev.clientX - w - pad;
      if (top + h > window.innerHeight - 10) top = window.innerHeight - h - 10;
      this.tooltipEl.style.left = Math.max(8, left) + 'px';
      this.tooltipEl.style.top = Math.max(8, top) + 'px';
    }

    hideTooltip() {
      this.tooltipEl.style.display = 'none';
    }
  }

  global.GameUI = GameUI;
})(window);
