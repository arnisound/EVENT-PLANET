// ============================================================
//  Sécurité : risques, incidents, jauge du site
// ============================================================

import { clamp } from '../core/utils.js';
import { notify, spend } from '../core/state.js';
import { ensureMaps } from './quality.js';
import { PHASE } from '../core/config.js';

let _iid = 1;

export const INCIDENT_TYPES = {
  fight:     { name: 'Altercation',        icon: '🥊', work: 8,  color: '#e35d5d', rep: 1.2, roles: ['security'] },
  medical:   { name: 'Malaise',            icon: '🚑', work: 10, color: '#ffffff', rep: 1.8, roles: ['medic'] },
  crush:     { name: 'Mouvement de foule', icon: '⚠️', work: 16, color: '#ff8c42', rep: 4.5, roles: ['security', 'medic'] },
  theft:     { name: 'Vol',                icon: '🕵️', work: 6,  color: '#9d7cf0', rep: 0.7, roles: ['security'] },
  intrusion: { name: 'Intrusion',          icon: '🚧', work: 7,  color: '#f4c95d', rep: 1.0, roles: ['security'] },
  fire:      { name: 'Départ de feu',      icon: '🔥', work: 14, color: '#ff5a3c', rep: 6.0, roles: ['security'] },
};

/** Jauge maximale autorisée par la préfecture */
export function computeSafeCapacity(game) {
  let cap = 0;
  for (const b of game.buildings) {
    if (!b.built) continue;
    if (b.def.exitGate) cap += b.def.exitGate.capacity;
    if (b.def.entrance) cap += 1800;
    if (b.def.stage) cap += b.def.stage.capacity * 0.55;
  }
  const guards = game.staff.filter(s => s.role === 'security').length;
  const medics = game.staff.filter(s => s.role === 'medic').length;
  // Ratio réglementaire : 1 agent pour ~250 personnes
  const staffCap = guards * 250 + medics * 400;
  game.safeCapacity = Math.round(Math.min(cap, staffCap || 0) || 0);
  return game.safeCapacity;
}

/** Niveau de risque global 0-100 */
export function riskLevel(game) {
  const maps = ensureMaps(game);
  const grid = game.grid;
  let dense = 0, covered = 0, samples = 0;
  for (let i = 0; i < grid.crowd.length; i++) {
    const c = grid.crowd[i];
    if (c < 4) continue;
    samples++;
    dense += Math.min(c / 14, 2);
    covered += clamp(maps.security[i] / 30, 0, 1);
  }
  if (!samples) return game.onSite > 0 ? 8 : 0;
  const density = dense / samples;
  const cover = covered / samples;
  const overload = game.safeCapacity > 0 ? clamp(game.onSite / game.safeCapacity, 0, 2.5) : 2.0;
  let risk = density * 26 + (1 - cover) * 42 + Math.max(0, overload - 1) * 60;
  const checkpoints = game.buildings.filter(b => b.built && b.def.filter && b.active);
  risk *= 1 - Math.min(0.45, checkpoints.length * 0.18);
  if (game.blackout) risk += 18;
  if (game.weather.id === 'STORM') risk += 12;
  return clamp(risk, 0, 100);
}

export function updateSecurity(game, minutes) {
  if (game.phase !== PHASE.OPEN) { game.risk = 0; return; }

  computeSafeCapacity(game);
  game._riskT = (game._riskT || 0) + minutes;
  if (game.risk === undefined || game._riskT > 4) { game._riskT = 0; game.risk = riskLevel(game); }
  const risk = game.risk;

  // Apparition d'incidents
  const rate = (risk / 100) * (game.onSite / 2500) * minutes * 0.06;
  if (game.rng() < rate) spawnIncident(game, risk);

  // Progression / échéance des incidents
  const maps = ensureMaps(game);
  for (let i = game.incidents.length - 1; i >= 0; i--) {
    const inc = game.incidents[i];
    if (inc.done) {
      inc.fade = (inc.fade || 0) + minutes;
      if (inc.fade > 6) game.incidents.splice(i, 1);
      continue;
    }
    inc.age += minutes;

    // Sans personnel, les postes de secours/sécurité traitent lentement
    const ti = Math.floor(inc.y) * game.grid.w + Math.floor(inc.x);
    const passive = clamp((maps.security[ti] || 0) / 60, 0, 0.6);
    inc.progress += minutes * passive;
    if (inc.progress >= inc.work) { inc.done = true; game.stats.incidentsHandled++; continue; }

    if (inc.age > inc.deadline) escalate(game, inc);
  }
}

function spawnIncident(game, risk) {
  const grid = game.grid;
  // Choisit une tuile dense au hasard
  let bx = -1, by = -1, bestC = 0;
  for (let k = 0; k < 60; k++) {
    const x = game.rng.int(grid.w);
    const y = game.rng.int(grid.h);
    const c = grid.crowd[y * grid.w + x];
    if (c > bestC) { bestC = c; bx = x; by = y; }
  }
  if (bx < 0 || bestC < 2) return;

  const maps = ensureMaps(game);
  const i = by * grid.w + bx;
  const alcohol = nearbyBars(game, bx, by);
  const roll = game.rng();
  let type;
  if (bestC > 12 && roll < 0.30) type = 'crush';
  else if (roll < 0.30 + alcohol * 0.25) type = 'fight';
  else if (roll < 0.62) type = 'medical';
  else if (roll < 0.80) type = 'theft';
  else if (roll < 0.94) type = 'intrusion';
  else type = 'fire';

  if (type === 'fire' && (maps.fire[i] || 0) > 20 && game.rng() < 0.7) return; // extincteurs

  const def = INCIDENT_TYPES[type];
  const inc = {
    id: _iid++, type, x: bx + 0.5, y: by + 0.5,
    work: def.work, progress: 0, age: 0,
    deadline: type === 'crush' || type === 'fire' ? 26 : 48,
    severity: clamp(bestC / 10, 0.5, 3),
    done: false, assigned: null, escalated: false,
  };
  game.incidents.push(inc);

  if (type === 'crush' || type === 'fire') {
    notify(game, `${def.name} signalé ! Intervention urgente requise.`, 'bad', def.icon);
  }
}

function nearbyBars(game, x, y) {
  let n = 0;
  for (const b of game.buildings) {
    if (!b.built || !b.def.service || b.def.service.need !== 'thirst' || !b.def.service.price) continue;
    if (Math.hypot(b.cx - x, b.cy - y) < 10) n++;
  }
  return clamp(n / 4, 0, 1);
}

function escalate(game, inc) {
  if (inc.escalated) return;
  inc.escalated = true;
  inc.done = true;
  const def = INCIDENT_TYPES[inc.type];
  const loss = def.rep * inc.severity;
  game.reputation = clamp(game.reputation - loss, 0, 100);
  game.safety = clamp(game.safety - loss * 2, 0, 100);
  game.stats.incidentsFailed++;

  let fine = 0;
  if (inc.type === 'crush') fine = 5000 * inc.severity;
  else if (inc.type === 'fire') fine = 8000 * inc.severity;
  else if (inc.type === 'medical') fine = 1800 * inc.severity;
  if (fine > 0) spend(game, fine, 'fines');

  notify(game,
    `${def.name} non traité : −${loss.toFixed(1)} de réputation` + (fine ? `, ${Math.round(fine)} € de frais.` : '.'),
    'bad', def.icon);

  // Le public alentour est marqué
  for (const a of game.agents) {
    if (Math.hypot(a.x - inc.x, a.y - inc.y) < 8) { a.mood -= 18; a.complaints++; }
  }

  if (inc.type === 'crush' && game.safety < 25) {
    game.gameOver = {
      title: 'Festival arrêté par la préfecture',
      text: "Un mouvement de foule de trop : les autorités ordonnent l'évacuation immédiate du site.",
    };
  }
}
