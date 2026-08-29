// ============================================================
//  Interface : HUD, palette, inspecteur, notifications
// ============================================================

import { BUILDINGS } from '../data/buildings.js';
import { CAT_INFO, PHASE } from '../core/config.js';
import { money, shortMoney, number, clockText, clamp, grade } from '../core/utils.js';
import { removeBuilding, ROT_NAMES } from '../sim/build.js';
import { autoConnect } from '../sim/power.js';
import { ROLES } from '../sim/staff.js';
import { openModal } from './modals.js';
import { notify } from '../core/state.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};

export class UI {
  constructor(game, app) {
    this.game = game;
    this.app = app;
    this.cat = 'terrain';
    this.lastNotif = 0;
    this.tick = 0;
    this.mobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900;
    document.body.classList.toggle('is-mobile', this.mobile);
    window.addEventListener('resize', () => {
      this.mobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900;
      document.body.classList.toggle('is-mobile', this.mobile);
    });
    this.buildTabs();
    this.buildList();
    this.bind();
  }

  // ----------------------------------------------------------
  bind() {
    const game = this.game, app = this.app;

    $('#build-collapse').onclick = () => {
      const p = $('#build-panel');
      if (this.mobile) { p.classList.remove('open'); return; }
      p.classList.toggle('collapsed');
      $('#build-collapse').textContent = p.classList.contains('collapsed') ? '▶' : '◀';
    };

    const bb = $('#btn-build');
    if (bb) bb.onclick = () => {
      const p = $('#build-panel');
      p.classList.toggle('open');
      p.classList.remove('collapsed');
      bb.classList.toggle('active', p.classList.contains('open'));
    };

    const bo = $('#btn-ov');
    if (bo) bo.onclick = () => {
      const g = $('#overlay-group');
      g.classList.toggle('open');
      bo.classList.toggle('active', g.classList.contains('open'));
    };

    const rot = $('#btn-rotate');
    if (rot) rot.onclick = () => this.app.rotateTool(1);
    const rot2 = $('#build-rotate');
    if (rot2) rot2.onclick = () => this.app.rotateTool(1);

    $('#insp-close').onclick = () => { game.selected = null; this.showInspector(null); };

    document.querySelectorAll('.btn.speed').forEach(b => {
      b.onclick = () => {
        const s = +b.dataset.speed;
        game.speed = s;
        document.querySelectorAll('.btn.speed').forEach(o => o.classList.toggle('active', o === b));
      };
    });

    document.querySelectorAll('.btn.ov').forEach(b => {
      b.onclick = () => {
        game.overlay = b.dataset.ov;
        document.querySelectorAll('.btn.ov').forEach(o => o.classList.toggle('active', o === b));
        if (this.mobile) {
          $('#overlay-group').classList.remove('open');
          $('#btn-ov').classList.remove('active');
        }
      };
    });

    document.querySelectorAll('[data-modal]').forEach(b => {
      b.onclick = () => openModal(game, app, b.dataset.modal);
    });

    $('#open-day').onclick = () => app.mainAction();
    $('#modal-close').onclick = () => this.closeModal();
    $('#modal-layer').querySelector('.modal-backdrop').onclick = () => this.closeModal();
  }

  closeModal() {
    $('#modal-layer').classList.add('hidden');
    if (this.game._pauseOnModal) { this.game.speed = this.game._prevSpeed ?? 1; this.game._pauseOnModal = false; this.syncSpeedButtons(); }
  }

  syncSpeedButtons() {
    document.querySelectorAll('.btn.speed').forEach(o =>
      o.classList.toggle('active', +o.dataset.speed === this.game.speed));
  }

  // ----------------------------------------------------------
  buildTabs() {
    const wrap = $('#cat-tabs');
    wrap.innerHTML = '';
    for (const [id, info] of Object.entries(CAT_INFO)) {
      const t = el('div', 'cat-tab' + (id === this.cat ? ' active' : ''), info.icon);
      t.title = info.name;
      t.onclick = () => {
        this.cat = id;
        wrap.querySelectorAll('.cat-tab').forEach(o => o.classList.remove('active'));
        t.classList.add('active');
        this.buildList();
      };
      wrap.appendChild(t);
    }
  }

  buildList() {
    const list = $('#build-list');
    list.innerHTML = '';
    const items = BUILDINGS.filter(b => b.cat === this.cat);
    for (const def of items) {
      const item = el('div', 'build-item');
      const sw = el('div', 'swatch');
      sw.style.background = def.color || '#888';
      const info = el('div');
      const size = def.size ? `${def.size[0]}×${def.size[1]}` : '1×1';
      const meta = [];
      if (def.size) meta.push(size);
      if (def.power) meta.push(`${def.power} kW`);
      if (def.produce) meta.push(`+${def.produce} kW`);
      if (def.upkeep) meta.push(`${shortMoney(def.upkeep)}/j`);
      info.innerHTML = `<div class="bi-name">${def.name}</div><div class="bi-meta">${meta.map(m => `<span>${m}</span>`).join('')}</div>`;
      const cost = el('div', 'bi-cost', def.tool === 'bulldoze' ? '—' : shortMoney(def.cost || 0));
      item.append(sw, info, cost);

      item.onclick = () => {
        this.app.setTool(def);
        // Sur mobile, on referme la feuille pour dégager la carte
        if (this.mobile && this.game.tool) {
          const p = $('#build-panel');
          p.classList.remove('open');
          const bb = $('#btn-build');
          if (bb) bb.classList.remove('active');
        }
      };
      item.onmouseenter = () => this.showTip(def);
      item.onmouseleave = () => $('#build-tip').classList.add('hidden');
      item.dataset.id = def.id;
      list.appendChild(item);
    }
    this.syncToolSelection();
  }

  syncToolSelection() {
    const id = this.game.tool ? this.game.tool.id : null;
    document.querySelectorAll('.build-item').forEach(i =>
      i.classList.toggle('active', i.dataset.id === id));
    this.showRotation();
  }

  /** Bandeau flottant : outil actif + orientation, avec raccourcis tactiles */
  showRotation() {
    const chip = document.getElementById('rot-chip');
    if (!chip) return;
    const t = this.game.tool;
    if (!t) { chip.classList.add('hidden'); chip.innerHTML = ''; return; }
    const rotatable = !t.tool;
    chip.classList.remove('hidden');
    chip.innerHTML =
      `<span class="tc-name">${t.name}</span>` +
      (rotatable ? `<button class="tc-btn" id="tc-rot">↻ ${ROT_NAMES[this.game.toolRot || 0]}</button>` : '') +
      `<button class="tc-btn tc-x" id="tc-x">✕</button>`;
    const r = document.getElementById('tc-rot');
    if (r) r.onclick = (e) => { e.stopPropagation(); this.app.rotateTool(1); };
    document.getElementById('tc-x').onclick = (e) => {
      e.stopPropagation();
      this.game.tool = null;
      this.syncToolSelection();
      document.getElementById('view').classList.remove('placing');
    };
  }

  showTip(def) {
    const tip = $('#build-tip');
    const rows = [];
    if (def.size) rows.push(['Emprise', `${def.size[0]} × ${def.size[1]}`]);
    if (def.cost) rows.push(['Installation', money(def.cost)]);
    if (def.upkeep) rows.push(['Exploitation', money(def.upkeep) + '/jour']);
    if (def.power) rows.push(['Consommation', def.power + ' kW']);
    if (def.produce) rows.push(['Production', '+' + def.produce + ' kW']);
    if (def.buildTime) rows.push(['Montage', Math.round(def.buildTime) + ' min']);
    if (def.size && def.size[0] !== def.size[1]) {
      rows.push(['Orientation', ROT_NAMES[this.game.toolRot || 0]]);
    }
    if (def.stage) {
      rows.push(['Jauge fosse', number(def.stage.capacity)]);
      rows.push(['Qualité de base', def.stage.baseQuality]);
      rows.push(['Niveau scène', 'T' + def.stage.tier]);
    }
    if (def.service) {
      const s = def.service;
      rows.push(['Besoin couvert', { thirst: 'Soif', hunger: 'Faim', bladder: 'Vessie', energy: 'Énergie', shopping: 'Shopping' }[s.need]]);
      rows.push(['Postes', s.slots]);
      rows.push(['Durée service', s.duration.toFixed(1) + ' min']);
      if (s.price) rows.push(['Prix client', money(s.price)]);
    }
    if (def.emit) {
      if (def.emit.sound) rows.push(['Son', '+' + def.emit.sound]);
      if (def.emit.light) rows.push(['Lumière', '+' + def.emit.light]);
      if (def.emit.video) rows.push(['Vidéo', '+' + def.emit.video]);
      if (def.emit.beauty) rows.push(['Ambiance', '+' + def.emit.beauty]);
      rows.push(['Rayon', def.emit.radius + ' tuiles']);
    }
    if (def.security) rows.push(['Sécurité', `+${def.security.strength} · r${def.security.radius}`]);
    if (def.distrib) rows.push(['Rayon d\'alimentation', def.distrib.radius]);
    if (def.exitGate) rows.push(['Jauge autorisée', '+' + number(def.exitGate.capacity)]);
    if (def.camping) rows.push(['Places camping', number(def.camping.capacity)]);

    tip.innerHTML = `<h4>${def.name}</h4><p>${def.desc || ''}</p>
      <div class="tip-stats">${rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
    tip.classList.remove('hidden');
  }

  // ----------------------------------------------------------
  //  HUD
  // ----------------------------------------------------------
  refresh() {
    const g = this.game;
    const phaseTxt = {
      PREP: `Montage — J${g.day}`,
      OPEN: `Jour ${g.day} en cours`,
      TEARDOWN: 'Bilan de journée',
      ENDED: 'Festival terminé',
    }[g.phase];
    $('#hud-phase').textContent = phaseTxt;

    this.setStat('#stat-money', money(g.money), g.money < 0 ? 'bad' : g.money < 25000 ? 'warn' : '');
    this.setStat('#stat-clock', g.phase === PHASE.OPEN ? `J${g.day} · ${clockText(g.minutes)}` : `J${g.day}/${g.totalDays}`);
    this.setStat('#stat-crowd', number(g.onSite) + (g.queueOutside > 30 ? ` (+${number(g.queueOutside)}⏳)` : ''),
      g.safeCapacity && g.onSite > g.safeCapacity ? 'bad' : '');
    this.setStat('#stat-rep', Math.round(g.reputation) + ' ★');
    this.setStat('#stat-sat', Math.round(g.phase === PHASE.OPEN ? (g.avgMood || 0) : g.satisfaction) + ' %',
      (g.avgMood || 60) < 35 ? 'bad' : (g.avgMood || 60) < 50 ? 'warn' : '');
    this.setStat('#stat-power', `${Math.round(g.powerDemand)}/${Math.round(g.powerSupply)} kW`,
      g.blackout ? 'bad' : g.powerDemand > g.powerSupply * 0.9 ? 'warn' : '');
    this.setStat('#stat-risk', Math.round(g.risk || 0) + ' %',
      (g.risk || 0) > 60 ? 'bad' : (g.risk || 0) > 35 ? 'warn' : '');
    this.setStat('#stat-clean', Math.round(g.cleanliness) + ' %', g.cleanliness < 45 ? 'bad' : g.cleanliness < 65 ? 'warn' : '');
    this.setStat('#stat-weather', `${g.weather.icon} ${g.weather.name}`);

    // Bouton d'action principal
    const btn = $('#open-day');
    const short = this.mobile;
    if (g.phase === PHASE.PREP) {
      btn.textContent = short ? `Ouvrir J${g.day}` : `Ouvrir les portes — Jour ${g.day}`;
      btn.disabled = false;
      btn.className = 'btn primary big';
    } else if (g.phase === PHASE.OPEN) {
      btn.textContent = short ? 'En cours…' : 'Journée en cours…';
      btn.disabled = true;
      btn.className = 'btn big';
    } else if (g.phase === PHASE.TEARDOWN) {
      btn.textContent = g.day >= g.totalDays
        ? (short ? 'Clôturer' : 'Clôturer le festival')
        : (short ? 'Jour suivant' : 'Passer au jour suivant');
      btn.disabled = false;
      btn.className = 'btn primary big';
    } else {
      btn.textContent = 'Nouvelle édition';
      btn.disabled = false;
      btn.className = 'btn big';
    }

    // Notifications
    this.pumpToasts();

    // Rafraîchissement des valeurs de l'inspecteur (sans reconstruire les boutons)
    if ((this.tick++ % 24 === 0) && this.game.selected) this.refreshInspector();
  }

  setStat(sel, text, cls = '') {
    const e = $(sel);
    e.querySelector('.v').textContent = text;
    e.className = 'stat' + (cls ? ' ' + cls : '');
  }

  pumpToasts() {
    const g = this.game;
    const fresh = g.notifications.filter(n => n.id > this.lastNotif);
    if (!fresh.length) return;
    this.lastNotif = Math.max(...g.notifications.map(n => n.id));
    const box = $('#toasts');
    for (const n of fresh.slice(0, 4).reverse()) {
      const t = el('div', 'toast ' + n.kind, `<span class="ic">${n.icon}</span><span>${n.text}</span>`);
      box.appendChild(t);
      setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 5200);
    }
    while (box.children.length > 5) box.firstChild.remove();
  }

  // ----------------------------------------------------------
  //  Inspecteur
  // ----------------------------------------------------------
  showInspector(b) {
    const panel = $('#inspector');
    if (!b) { panel.classList.add('hidden'); this.inspId = null; return; }
    panel.classList.remove('hidden');
    $('#insp-title').textContent = b.def.name;
    $('#insp-body').innerHTML = '<div id="insp-content"></div><div id="insp-actions"></div>';
    this.inspId = b.id;
    this.renderInspContent(b);
    this.renderInspActions(b);
  }

  /** Met à jour les valeurs sans remplacer les boutons (évite les clics perdus) */
  refreshInspector() {
    const b = this.game.selected;
    if (!b || b.id !== this.inspId || !$('#insp-content')) return;
    this.renderInspContent(b);
    // Le raccordement disparaît une fois le bâtiment relié : on resynchronise
    const wired = b.net >= 0;
    if (wired !== this.inspWired) this.renderInspActions(b);
  }

  renderInspContent(b) {
    const host = $('#insp-content');
    if (!host) return;
    const g = this.game;
    const def = b.def;
    const parts = [];

    if (!b.built) {
      const p = b.progress / b.buildTime;
      parts.push(`<div class="insp-sec"><h5>Chantier</h5>
        <div class="bar"><i style="width:${(p * 100).toFixed(0)}%;background:var(--warn)"></i></div>
        <div class="kv"><span>Avancement</span><b>${Math.round(p * 100)} %</b></div>
        <div class="kv"><span>Reste</span><b>${Math.round(b.buildTime - b.progress)} min</b></div>
        <div class="kv"><span>Ouvriers</span><b>${g.staff.filter(s => s.role === 'builder').length}</b></div></div>`);
    }

    // État
    const state = [];
    if ((def.power || 0) > 0) state.push(b.powered
      ? '<span class="badge g">Alimenté</span>'
      : '<span class="badge b">Hors tension</span>');
    if (b.broken) state.push('<span class="badge b">En panne</span>');
    if (b.built && !b.broken && (!def.power || b.powered)) state.push('<span class="badge g">En service</span>');
    parts.push(`<div class="insp-sec">${state.join(' ')}</div>`);

    // Scène
    if (def.stage && b.quality) {
      const q = b.quality;
      parts.push(`<div class="insp-sec"><h5>Qualité technique</h5>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
          <div class="grade" style="color:${q.total > 70 ? 'var(--good)' : q.total > 45 ? 'var(--warn)' : 'var(--bad)'}">${q.grade}</div>
          <div style="flex:1"><div class="kv"><span>Note globale</span><b>${q.total}/100</b></div></div>
        </div>
        ${barRow('Son', q.sound, '#4ea8de')}
        ${barRow('Lumière', q.light, '#f4c95d')}
        ${barRow('Vidéo', q.video, '#9d7cf0')}
        ${q.mix ? `<div class="kv"><span>Bonus régie / loges</span><b>+${q.mix}</b></div>` : ''}
        <div class="kv"><span>Jauge fosse</span><b>${number(def.stage.capacity)}</b></div>
      </div>`);
      if (b.playing) {
        parts.push(`<div class="insp-sec"><h5>En direct</h5>
          <div class="kv"><span>Artiste</span><b>${b.playing.artist.name}</b></div>
          <div class="kv"><span>Public</span><b>${number(Math.round(b.playing.crowd))}</b></div>
          <div class="kv"><span>Créneau</span><b>${b.playing.slot.name}</b></div></div>`);
      }
      const upcoming = [];
      for (let d = g.day; d <= g.totalDays; d++) {
        for (let s = 0; s < 7; s++) {
          const a = g.lineup[`${d}:${s}:${b.id}`];
          if (a) upcoming.push(`J${d} · ${a}`);
        }
      }
    }

    // Service
    if (def.service) {
      const s = def.service;
      parts.push(`<div class="insp-sec"><h5>Exploitation</h5>
        <div class="kv"><span>File d'attente</span><b>${b.queue.length * (g.agentScale || 1)}</b></div>
        <div class="kv"><span>Attente moyenne</span><b>${b.waitAvg.toFixed(1)} min</b></div>
        <div class="kv"><span>Servis aujourd'hui</span><b>${number(b.servedToday)}</b></div>
        ${s.price ? `<div class="kv"><span>Recette du jour</span><b>${money(b.revenueToday)}</b></div>` : ''}
        <div class="kv"><span>Postes</span><b>${s.slots}</b></div></div>`);
    }

    // Énergie
    if (def.power || def.produce) {
      parts.push(`<div class="insp-sec"><h5>Électricité</h5>
        ${def.produce ? `<div class="kv"><span>Production</span><b>+${def.produce} kW</b></div>` : ''}
        ${def.power ? `<div class="kv"><span>Consommation</span><b>${def.power} kW</b></div>` : ''}
        <div class="kv"><span>Réseau</span><b>${b.net >= 0 ? '#' + (b.net + 1) : 'non raccordé'}</b></div>
        <div class="kv"><span>État matériel</span><b>${Math.round(b.condition)} %</b></div>
      </div>`);
    }

    // Personnel affecté
    if (def.staffSlots) {
      const rows = Object.entries(def.staffSlots).map(([role, max]) => {
        const n = g.staff.filter(s => s.postId === b.id && s.role === role).length;
        return `<div class="kv"><span>${ROLES[role].icon} ${ROLES[role].name}</span><b>${n}/${max}</b></div>`;
      });
      parts.push(`<div class="insp-sec"><h5>Affectation</h5>${rows.join('')}</div>`);
    }

    parts.push(`<div class="insp-sec"><h5>Coûts</h5>
      <div class="kv"><span>Installation</span><b>${money(def.cost || 0)}</b></div>
      <div class="kv"><span>Exploitation</span><b>${money(def.upkeep || 0)}/jour</b></div></div>`);

    parts.push(`<p style="color:var(--tx2);font-size:11.5px">${def.desc || ''}</p>`);
    host.innerHTML = parts.join('');
  }

  renderInspActions(b) {
    const host = $('#insp-actions');
    if (!host) return;
    const g = this.game;
    const def = b.def;
    const parts = [];
    this.inspWired = b.net >= 0;

    if (b.net < 0 && (def.power || def.produce)) {
      const est = autoConnect(g, b, { estimate: true });
      parts.push(est.error
        ? `<p style="color:var(--bad);font-size:11.5px;margin:6px 0">${est.error}</p>`
        : `<button class="btn" id="insp-wire" style="width:100%;margin-bottom:8px">⚡ Raccorder au réseau — ${money(est.cost)} (${est.tiles} câbles)</button>`);
    }
    if (def.size) {
      parts.push(`<div class="insp-sec"><h5>Orientation</h5>
        <div class="kv"><span>Façade</span><b>${ROT_NAMES[b.rot || 0]}</b></div>
        <button class="btn" id="insp-rotate" style="width:100%;margin-top:6px">↻ Pivoter (R)</button></div>`);
    }
    parts.push(`<button class="btn danger" id="insp-demolish" style="width:100%">🗑️ Démolir (récupère ${money(Math.round((def.cost || 0) * (b.built ? .35 : .6)))})</button>`);
    host.innerHTML = parts.join('');

    const wire = $('#insp-wire');
    if (wire) wire.onclick = () => {
      const r = autoConnect(this.game, b);
      if (r.error) notifyErr(this.game, r.error);
      this.showInspector(b);
    };
    const rotBtn = $('#insp-rotate');
    if (rotBtn) rotBtn.onclick = () => this.app.rotateTool(1);
    const dem = $('#insp-demolish');
    if (dem) dem.onclick = () => {
      removeBuilding(this.game, b);
      this.game.selected = null;
      this.showInspector(null);
    };
  }
}

function notifyErr(game, msg) { notify(game, msg, 'warn', '⚡'); }

function barRow(label, v, color) {
  return `<div class="kv"><span>${label}</span><b>${Math.round(v)}</b></div>
    <div class="bar"><i style="width:${clamp(v, 0, 100)}%;background:${color}"></i></div>`;
}
