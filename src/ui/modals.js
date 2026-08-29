// ============================================================
//  Modales : programmation, personnel, finances, bilans, aide
// ============================================================

import { ARTISTS, ARTIST_BY_ID, GENRES, SLOTS } from '../data/artists.js';
import { book, unbook, canBook, key, estimateAttendance, lineupPower, dayLineup } from '../sim/festival.js';
import { ROLES, hireStaff, fireRole, fireStaff, countRole, dailyWages, staffStatus } from '../sim/staff.js';
import { money, shortMoney, number } from '../core/utils.js';
import { notify, spend, ledgerIncome, ledgerExpense } from '../core/state.js';
import { FESTIVAL_DAYS } from '../core/config.js';

const $ = (s) => document.querySelector(s);

export function openModal(game, app, kind, arg) {
  const layer = $('#modal-layer');
  layer.classList.remove('hidden');
  if (game.speed > 0) { game._prevSpeed = game.speed; game._pauseOnModal = true; game.speed = 0; app.ui.syncSpeedButtons(); }

  switch (kind) {
    case 'lineup':  renderLineup(game, app); break;
    case 'staff':   renderStaff(game, app); break;
    case 'finance': renderFinance(game, app); break;
    case 'help':    renderHelp(game, app); break;
    case 'report':  renderReport(game, app, arg); break;
    case 'final':   renderFinal(game, app); break;
    case 'gameover':renderGameOver(game, app); break;
  }
}

function setModal(title, html) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = html;
}

// ============================================================
//  PROGRAMMATION
// ============================================================
function renderLineup(game, app, day = game.day) {
  const stages = game.buildings.filter(b => b.def.stage);
  const tabs = [];
  for (let d = 1; d <= FESTIVAL_DAYS; d++) {
    tabs.push(`<button class="btn ${d === day ? 'active' : ''}" data-day="${d}">Jour ${d}${d < game.day ? ' ✓' : ''}</button>`);
  }

  let table;
  if (!stages.length) {
    table = `<p style="color:var(--tx2)">Aucune scène construite. Posez d'abord une scène dans la catégorie 🎪 <b>Scènes</b>.</p>`;
  } else {
    const head = `<tr><th>Scène</th>${SLOTS.map(s => `<th>${s.name}</th>`).join('')}</tr>`;
    const rows = stages.map(st => {
      const cells = SLOTS.map(s => {
        const aid = game.lineup[key(day, s.id, st.id)];
        const a = aid ? ARTIST_BY_ID[aid] : null;
        if (a) {
          const g = GENRES[a.genre];
          return `<td class="slot-cell filled" data-stage="${st.id}" data-slot="${s.id}">
            <div class="an">${a.name}</div>
            <div class="ag" style="color:${g.color}">${g.name} · ${a.popularity} pop · ${shortMoney(a.fee)}</div></td>`;
        }
        return `<td class="slot-cell" data-stage="${st.id}" data-slot="${s.id}"><div class="empty">+ Programmer</div></td>`;
      }).join('');
      const q = st.quality ? st.quality.total : 0;
      return `<tr><th style="min-width:120px">${st.def.name}<br>
        <span style="color:var(--tx3);font-weight:400">T${st.def.stage.tier} · qualité ${q}</span></th>${cells}</tr>`;
    }).join('');
    table = `<div class="scrollx"><table class="lineup-grid">${head}${rows}</table></div>`;
  }

  const est = estimateAttendance(game, day);
  const power = lineupPower(game, day);
  const cost = dayLineup(game, day).reduce((s, e) => s + e.artist.fee, 0);

  setModal('Programmation', `
    <div class="day-tabs">${tabs.join('')}</div>
    <div class="report-grid">
      <div class="report-card"><div class="rl">Puissance d'affiche</div><div class="rv">${Math.round(power)}</div></div>
      <div class="report-card"><div class="rl">Fréquentation estimée</div><div class="rv">${number(est)}</div></div>
      <div class="report-card"><div class="rl">Recette billetterie</div><div class="rv">${shortMoney(est * game.ticketPrice)}</div></div>
      <div class="report-card"><div class="rl">Cachets du jour</div><div class="rv">${shortMoney(cost)}</div></div>
    </div>
    ${table}
    <p style="color:var(--tx3);font-size:11.5px;margin-top:12px">
      Cliquez sur un créneau pour programmer un artiste ou l'annuler (dédit de 40 % du cachet).
      Chaque artiste ne peut jouer qu'une fois par jour, et exige une scène d'un niveau minimum.</p>
  `);

  document.querySelectorAll('[data-day]').forEach(b =>
    b.onclick = () => renderLineup(game, app, +b.dataset.day));

  document.querySelectorAll('.slot-cell').forEach(c => {
    c.onclick = () => {
      const stageId = +c.dataset.stage, slot = +c.dataset.slot;
      const existing = game.lineup[key(day, slot, stageId)];
      if (existing) {
        unbook(game, stageId, day, slot);
        renderLineup(game, app, day);
      } else {
        renderArtistPicker(game, app, day, slot, stageId);
      }
    };
  });
}

function renderArtistPicker(game, app, day, slot, stageId) {
  const stage = game.buildingsById.get(stageId);
  const cards = ARTISTS.slice().sort((a, b) => b.popularity - a.popularity).map(a => {
    const c = canBook(game, a, stage, day, slot);
    const g = GENRES[a.genre];
    return `<div class="artist-card ${c.ok ? '' : 'disabled'}" data-artist="${a.id}" title="${c.ok ? 'Programmer' : c.reason}">
      <div class="n">${a.name}</div>
      <span class="g" style="background:${g.color}22;color:${g.color}">${g.name}</span>
      <div class="pop-bar"><i style="width:${a.popularity}%"></i></div>
      <div class="f">${money(a.fee)} · scène T${a.minTier}+ · son ${a.minSound}+</div>
      ${c.ok ? '' : `<div style="font-size:10.5px;color:var(--bad);margin-top:3px">${c.reason}</div>`}
    </div>`;
  }).join('');

  setModal(`Programmer — ${stage.def.name} · Jour ${day} · ${SLOTS[slot].name}`, `
    <p style="color:var(--tx2);margin-top:0">Scène de niveau <b>T${stage.def.stage.tier}</b>,
      qualité son actuelle <b>${stage.quality ? stage.quality.sound : 0}</b>.
      Un rider non respecté dégrade la prestation et la réputation.</p>
    <div class="artist-list">${cards}</div>
    <div style="margin-top:14px"><button class="btn" id="back-lineup">← Retour à la grille</button></div>
  `);

  $('#back-lineup').onclick = () => renderLineup(game, app, day);
  document.querySelectorAll('.artist-card:not(.disabled)').forEach(c => {
    c.onclick = () => {
      const r = book(game, c.dataset.artist, stageId, day, slot);
      if (r.error) notify(game, r.error, 'bad', '⛔');
      renderLineup(game, app, day);
    };
  });
}

// ============================================================
//  PERSONNEL
// ============================================================
function renderStaff(game, app, filter = 'all') {
  const rows = Object.entries(ROLES).map(([id, r]) => {
    const n = countRole(game, id);
    return `<div class="role-row">
      <div class="ric">${r.icon}</div>
      <div class="rinfo">
        <div class="rname">${r.name}</div>
        <div class="rdesc">${r.desc}</div>
        <div class="rdesc" style="color:var(--warn)">${money(r.wage)} / jour / personne</div>
      </div>
      <button class="btn" data-fire="${id}">−</button>
      <div class="rcount">${n}</div>
      <button class="btn" data-hire="${id}">+</button>
      <button class="btn ghost" data-hire5="${id}">+5</button>
    </div>`;
  }).join('');

  const guards = countRole(game, 'security'), medics = countRole(game, 'medic');
  const needGuards = Math.ceil((game.attendanceToday || estimateAttendance(game, game.day)) / 250);
  const needMedics = Math.ceil((game.attendanceToday || estimateAttendance(game, game.day)) / 1500);

  setModal('Personnel', `
    <div class="report-grid">
      <div class="report-card"><div class="rl">Effectif total</div><div class="rv">${game.staff.length}</div></div>
      <div class="report-card"><div class="rl">Masse salariale</div><div class="rv">${shortMoney(dailyWages(game))}/j</div></div>
      <div class="report-card"><div class="rl">Agents requis</div><div class="rv" style="color:${guards >= needGuards ? 'var(--good)' : 'var(--bad)'}">${guards}/${needGuards}</div></div>
      <div class="report-card"><div class="rl">Secouristes requis</div><div class="rv" style="color:${medics >= needMedics ? 'var(--good)' : 'var(--bad)'}">${medics}/${needMedics}</div></div>
    </div>
    ${rows}
    <p style="color:var(--tx3);font-size:11.5px">
      La jauge autorisée du site dépend directement du nombre d'agents de sécurité (1 pour 250 personnes)
      et de secouristes. Sans effectif suffisant, la préfecture limite la billetterie.</p>

    <h4 style="margin-bottom:2px">Équipe sur le terrain</h4>
    <div class="staff-filter">
      <button class="btn ${filter === 'all' ? 'active' : ''}" data-filt="all">Tous (${game.staff.length})</button>
      ${Object.entries(ROLES).map(([id, r]) =>
        `<button class="btn ${filter === id ? 'active' : ''}" data-filt="${id}">${r.icon} ${countRole(game, id)}</button>`).join('')}
    </div>
    <div class="staff-list">${roster(game, filter)}</div>
    ${game.staff.length === 0 ? '<p style="color:var(--tx3);font-size:11.5px">Personne n\'est encore embauché.</p>' : ''}
  `);

  document.querySelectorAll('[data-hire]').forEach(b => b.onclick = () => { hireStaff(game, b.dataset.hire, 1); renderStaff(game, app, filter); });
  document.querySelectorAll('[data-hire5]').forEach(b => b.onclick = () => { hireStaff(game, b.dataset.hire5, 5); renderStaff(game, app, filter); });
  document.querySelectorAll('[data-fire]').forEach(b => b.onclick = () => { fireRole(game, b.dataset.fire); renderStaff(game, app, filter); });
  document.querySelectorAll('[data-filt]').forEach(b => b.onclick = () => renderStaff(game, app, b.dataset.filt));
  document.querySelectorAll('[data-locate]').forEach(b => b.onclick = () => {
    const st = game.staff.find(x => x.id === +b.dataset.locate);
    if (!st) return;
    app.cam.centerOn(st.x, st.y);
    app.cam.zoom = Math.max(app.cam.zoom, 1.4);
    app.ui.closeModal();
    notify(game, `${st.name} — ${staffStatus(game, st).text}`, 'info', ROLES[st.role].icon);
  });
  document.querySelectorAll('[data-fire-one]').forEach(b => b.onclick = (e) => {
    e.stopPropagation();
    fireStaff(game, +b.dataset.fireOne);
    renderStaff(game, app, filter);
  });
}

const TONE = { bad: 'var(--bad)', warn: 'var(--warn)', ok: 'var(--good)', idle: 'var(--tx3)' };

function roster(game, filter) {
  const list = game.staff.filter(s => filter === 'all' || s.role === filter);
  return list.slice(0, 60).map(s => {
    const r = ROLES[s.role];
    const st = staffStatus(game, s);
    return `<div class="staff-card" data-locate="${s.id}" title="Centrer la vue sur ${s.name}">
      <div class="av" style="background:${r.color}22;color:${r.color}">${r.icon}</div>
      <div style="min-width:0">
        <div class="sn">${s.name}</div>
        <div class="ss" style="color:${TONE[st.tone]}">${st.text}</div>
      </div>
      <div class="sf">${money(s.wage)}/j<br>
        <span style="color:var(--tx3)">efficacité ${Math.round(s.skill * 100)} %</span></div>
      <button class="icon-btn" data-fire-one="${s.id}" title="Licencier">✕</button>
    </div>`;
  }).join('') + (list.length > 60 ? `<p style="color:var(--tx3);font-size:11px">…et ${list.length - 60} autres.</p>` : '');
}

// ============================================================
//  FINANCES
// ============================================================
function renderFinance(game, app) {
  const l = game.ledger;
  const inc = ledgerIncome(l), exp = ledgerExpense(l);
  const est = estimateAttendance(game, game.day);

  const hist = game.history.map(r => `<tr>
    <td>Jour ${r.day} ${r.weather.icon}</td>
    <td>${number(r.attendance)}</td>
    <td>${Math.round(r.satisfaction)} %</td>
    <td class="${r.profit >= 0 ? 'pos' : 'neg'}">${money(r.profit)}</td></tr>`).join('');

  setModal('Finances & billetterie', `
    <div class="cols">
      <div>
        <h4 style="margin-top:0">Journée en cours</h4>
        <table class="fin-table">
          <tr><td>🎟️ Billetterie</td><td class="pos">${money(l.tickets)}</td></tr>
          <tr><td>🍺 Bars</td><td class="pos">${money(l.bar)}</td></tr>
          <tr><td>🍔 Restauration</td><td class="pos">${money(l.food)}</td></tr>
          <tr><td>👕 Merchandising</td><td class="pos">${money(l.merch)}</td></tr>
          <tr><td>➕ Divers</td><td class="pos">${money(l.misc)}</td></tr>
          <tr><td>🎤 Cachets artistes</td><td class="neg">−${money(l.artists)}</td></tr>
          <tr><td>🧑‍🔧 Salaires</td><td class="neg">−${money(l.staffWages)}</td></tr>
          <tr><td>🔧 Exploitation</td><td class="neg">−${money(l.upkeep)}</td></tr>
          <tr><td>🏗️ Construction</td><td class="neg">−${money(l.build)}</td></tr>
          <tr><td>📣 Communication</td><td class="neg">−${money(l.marketing)}</td></tr>
          <tr><td>⚖️ Amendes</td><td class="neg">−${money(l.fines)}</td></tr>
          <tr class="total"><td>Résultat</td><td class="${inc - exp >= 0 ? 'pos' : 'neg'}">${money(inc - exp)}</td></tr>
        </table>
      </div>
      <div>
        <h4 style="margin-top:0">Politique tarifaire</h4>
        <div class="slider-row">
          <span>Prix du billet</span>
          <input type="range" id="tp" min="10" max="150" step="1" value="${game.ticketPrice}">
          <b id="tpv" style="min-width:64px;text-align:right">${money(game.ticketPrice)}</b>
        </div>
        <div class="kv"><span>Fréquentation estimée (J${game.day})</span><b id="tpest">${number(est)}</b></div>
        <div class="kv"><span>Recette estimée</span><b id="tprev">${money(est * game.ticketPrice)}</b></div>

        <h4>Communication</h4>
        <p style="color:var(--tx2);font-size:11.5px;margin:4px 0 8px">
          Investir en communication augmente la fréquentation des jours suivants (effet plafonné).
          Budget engagé : <b>${money(game.marketing)}</b>.</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn" data-mkt="5000">+ 5 000 €</button>
          <button class="btn" data-mkt="15000">+ 15 000 €</button>
          <button class="btn" data-mkt="40000">+ 40 000 €</button>
        </div>

        <h4>Trésorerie</h4>
        <div class="kv"><span>Disponible</span><b>${money(game.money)}</b></div>
        <div class="kv"><span>Emprunt en cours</span><b>${money(game.loan)}</b></div>
        <div style="display:flex;gap:6px;margin-top:8px">
          <button class="btn" data-loan="50000">Emprunter 50 000 €</button>
          <button class="btn" data-loan="-50000" ${game.loan < 50000 ? 'disabled' : ''}>Rembourser</button>
        </div>
        <p style="color:var(--tx3);font-size:11px">Intérêts de ${Math.round(game.loanRate * 100)} % prélevés à chaque fin de journée.</p>
      </div>
    </div>
    ${game.history.length ? `<h4>Historique</h4><table class="fin-table">
      <tr><td><b>Journée</b></td><td><b>Public</b></td><td><b>Satisfaction</b></td><td><b>Résultat</b></td></tr>${hist}</table>` : ''}
  `);

  const tp = $('#tp');
  tp.oninput = () => {
    game.ticketPrice = +tp.value;
    const e = estimateAttendance(game, game.day);
    $('#tpv').textContent = money(game.ticketPrice);
    $('#tpest').textContent = number(e);
    $('#tprev').textContent = money(e * game.ticketPrice);
  };
  document.querySelectorAll('[data-mkt]').forEach(b => b.onclick = () => {
    const v = +b.dataset.mkt;
    if (game.money < v) { notify(game, 'Fonds insuffisants.', 'bad', '💸'); return; }
    spend(game, v, 'marketing');
    game.marketing += v;
    notify(game, `Campagne de communication lancée (${money(v)}).`, 'good', '📣');
    renderFinance(game, app);
  });
  document.querySelectorAll('[data-loan]').forEach(b => b.onclick = () => {
    const v = +b.dataset.loan;
    if (v > 0) { game.money += v; game.loan += v; notify(game, `Emprunt de ${money(v)} accordé.`, 'info', '🏦'); }
    else {
      const amt = Math.min(game.loan, -v);
      if (game.money < amt) { notify(game, 'Trésorerie insuffisante.', 'bad', '💸'); return; }
      game.money -= amt; game.loan -= amt;
      notify(game, `Remboursement de ${money(amt)}.`, 'good', '🏦');
    }
    renderFinance(game, app);
  });
}

// ============================================================
//  BILAN DE JOURNÉE
// ============================================================
function renderReport(game, app, r) {
  if (!r) return;
  const cards = [
    ['Fréquentation', number(r.attendance), '👥'],
    ['Satisfaction', Math.round(r.satisfaction) + ' %', '😀'],
    ['Réputation', Math.round(r.reputation) + ' ★', (r.repDelta >= 0 ? '📈 +' : '📉 ') + r.repDelta.toFixed(1)],
    ['Recettes', money(r.income), '💰'],
    ['Dépenses', money(r.expense), '💸'],
    ['Résultat', money(r.profit), r.profit >= 0 ? '✅' : '⚠️'],
    ['Propreté', Math.round(r.cleanliness) + ' %', '🧹'],
    ['Incidents non traités', r.incidents, '🚨'],
  ].map(([l, v, i]) => `<div class="report-card"><div class="rl">${l}</div><div class="rv">${v}</div><div class="rl">${i}</div></div>`).join('');

  const line = r.lineup.map(e => `<tr><td>${e.slot}</td><td>${e.artist}</td><td>${e.stage}</td></tr>`).join('');

  setModal(`Bilan du jour ${r.day} — ${r.weather.icon} ${r.weather.name}`, `
    <div class="report-grid">${cards}</div>
    ${r.angry ? `<p style="color:var(--bad)">⚠️ ${number(r.angry)} festivaliers sont partis avant la fin, mécontents.</p>` : ''}
    ${line ? `<h4>Programmation jouée</h4><table class="fin-table">${line}</table>` : '<p style="color:var(--bad)">Aucun concert programmé ce jour-là !</p>'}
    <div style="margin-top:16px;text-align:right">
      <button class="btn primary big" id="rep-next">${r.day >= FESTIVAL_DAYS ? 'Voir le bilan final' : 'Préparer le jour suivant'}</button>
    </div>
  `);
  $('#rep-next').onclick = () => { app.ui.closeModal(); app.mainAction(); };
}

// ============================================================
//  BILAN FINAL
// ============================================================
function renderFinal(game, app) {
  const f = game.finalReport || {};
  const note = f.avgSat > 78 && f.profit > 0 ? 'Édition légendaire'
    : f.avgSat > 62 ? 'Belle réussite'
    : f.avgSat > 45 ? 'Édition correcte'
    : 'Édition difficile';

  setModal('Bilan du festival', `
    <h3 style="margin-top:0;font-size:22px;color:var(--acc)">${note}</h3>
    <div class="report-grid">
      <div class="report-card"><div class="rl">Festivaliers cumulés</div><div class="rv">${number(f.attendance || 0)}</div></div>
      <div class="report-card"><div class="rl">Satisfaction moyenne</div><div class="rv">${Math.round(f.avgSat || 0)} %</div></div>
      <div class="report-card"><div class="rl">Réputation finale</div><div class="rv">${Math.round(f.reputation || 0)} ★</div></div>
      <div class="report-card"><div class="rl">Résultat cumulé</div><div class="rv ${(f.profit || 0) >= 0 ? 'pos' : 'neg'}">${money(f.profit || 0)}</div></div>
      <div class="report-card"><div class="rl">Trésorerie finale</div><div class="rv">${money(f.money || 0)}</div></div>
      <div class="report-card"><div class="rl">Incidents non traités</div><div class="rv">${f.incidents || 0}</div></div>
    </div>
    <div style="margin-top:16px;text-align:right">
      <button class="btn primary big" id="restart">Organiser une nouvelle édition</button>
    </div>
  `);
  $('#restart').onclick = () => location.reload();
}

function renderGameOver(game, app) {
  const g = game.gameOver;
  setModal(g.title, `
    <p style="font-size:14px;color:var(--tx2)">${g.text}</p>
    <div class="report-grid">
      <div class="report-card"><div class="rl">Trésorerie</div><div class="rv">${money(game.money)}</div></div>
      <div class="report-card"><div class="rl">Réputation</div><div class="rv">${Math.round(game.reputation)} ★</div></div>
      <div class="report-card"><div class="rl">Jour atteint</div><div class="rv">${game.day}/${FESTIVAL_DAYS}</div></div>
    </div>
    <div style="margin-top:16px;text-align:right"><button class="btn primary big" id="restart">Recommencer</button></div>
  `);
  $('#restart').onclick = () => location.reload();
}

// ============================================================
//  AIDE
// ============================================================
function renderHelp(game, app) {
  setModal('Comment organiser son festival', `
    <div class="help">
      <h3>1 · Le montage</h3>
      <p>Avant d'ouvrir les portes, construisez le site. L'ordre logique :</p>
      <ul>
        <li><b>Entrée & billetterie</b> — sans elle, personne n'entre.</li>
        <li><b>Scènes</b> — chaque scène a un niveau (T1 à T4) qui conditionne les artistes bookables.</li>
        <li><b>Électricité</b> — posez un groupe électrogène, puis des <b>câbles</b> jusqu'aux équipements
          (ou un <b>coffret de distribution</b> qui alimente tout dans un rayon de 5 tuiles).</li>
        <li><b>Son, lumière, vidéo</b> — placés près d'une scène, ils font monter sa note technique.</li>
        <li><b>Chemins</b> — reliez tout : la circulation conditionne le débit et l'humeur.</li>
        <li><b>Bars, food, toilettes, points d'eau</b> — les besoins du public.</li>
        <li><b>Sécurité</b> — postes, contrôle, secours : ils déterminent la jauge autorisée.</li>
      </ul>

      <h3>2 · La programmation</h3>
      <p>Ouvrez la <b>Programmation</b> pour booker des artistes sur chaque scène et chaque créneau.
        La puissance de l'affiche détermine la fréquentation. Attention aux <b>riders</b> :
        un artiste exigeant un son de 70 sur une scène qui plafonne à 40 livrera une prestation ratée.</p>

      <h3>3 · L'exploitation</h3>
      <p>Pendant la journée, surveillez les <b>files d'attente</b>, la <b>densité de foule</b> (vue 👥),
        le <b>réseau électrique</b> (vue ⚡) et les <b>incidents</b>. Le personnel intervient automatiquement,
        mais seulement s'il est assez nombreux.</p>

      <h3>4 · Les pièges classiques</h3>
      <ul>
        <li><b>Surcharge électrique</b> : la demande dépasse la production → tout le réseau disjoncte.</li>
        <li><b>Pas assez de toilettes</b> : la satisfaction s'effondre et la réputation avec.</li>
        <li><b>Jauge dépassée</b> : mouvements de foule, amendes, voire arrêt du festival.</li>
        <li><b>Pluie sur pelouse nue</b> : la boue ralentit tout le monde. Posez des revêtements.</li>
      </ul>

      <h3>5 · Orienter les constructions</h3>
      <p>Tout ce qui a une façade peut être <b>pivoté dans les quatre directions</b> :
        <kbd>R</kbd>, le bouton <b>↻ Pivoter</b> de la barre du bas, ou le bandeau qui s'affiche
        pendant la pose. Le repère blanc du fantôme indique où sera la façade.</p>
      <ul>
        <li>Une <b>scène</b> tourne avec sa fosse : la zone rose indique où le public se massera.</li>
        <li>Un <b>bar</b>, un <b>food truck</b> ou des <b>toilettes</b> ouvrent leur comptoir du côté
          de la façade : c'est là que la file se forme. Orientez-les vers vos allées.</li>
        <li>Un bâtiment déjà construit se pivote depuis son inspecteur, sans rien payer.</li>
      </ul>

      <h3>Commandes</h3>
      <p><b>Au clavier et à la souris</b><br>
        <kbd>Espace</kbd> pause · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> vitesse ·
        <kbd>R</kbd> pivoter · <kbd>Échap</kbd> annuler l'outil · <kbd>Suppr</kbd> démolir ·
        <kbd>P</kbd> programmation · <kbd>E</kbd> personnel · <kbd>F</kbd> finances ·
        <kbd>clic droit / molette</kbd> déplacer et zoomer ·
        <kbd>glisser</kbd> pour tracer chemins et câbles.</p>
      <p><b>Au doigt</b><br>
        <b>Glisser</b> déplace la vue · <b>pincer</b> zoome ·
        <b>toucher</b> sélectionne, ou pose l'élément choisi ·
        le bouton 🏗️ ouvre la palette, 🗺️ les vues d'analyse.
        Une fois un élément choisi, un bandeau permet de le <b>pivoter</b> ou de l'annuler.</p>
    </div>
  `);
}
