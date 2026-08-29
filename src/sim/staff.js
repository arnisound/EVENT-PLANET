// ============================================================
//  Personnel : sécurité, secours, techniciens, ouvriers, propreté
// ============================================================

import { clamp } from '../core/utils.js';
import { notify } from '../core/state.js';

export const ROLES = {
  security: { name: 'Agent de sécurité', wage: 240, icon: '🛡️', color: '#e35d5d',
    desc: "Intervient sur les incidents, filtre les entrées, sécurise les fosses." },
  medic:    { name: 'Secouriste',        wage: 280, icon: '🚑', color: '#ffffff',
    desc: "Prend en charge les malaises. Indispensable dès 3 000 personnes." },
  tech:     { name: 'Technicien',        wage: 300, icon: '🛠️', color: '#f4c95d',
    desc: "Répare le matériel en panne et entretient les installations." },
  builder:  { name: 'Ouvrier monteur',   wage: 210, icon: '👷', color: '#e0a24a',
    desc: "Accélère fortement le montage des structures." },
  cleaner:  { name: 'Agent de propreté', wage: 180, icon: '🧹', color: '#57bd8a',
    desc: "Ramasse les déchets et entretient les sanitaires." },
};

let _sid = 1;
const FIRST = ['Léa', 'Sam', 'Nour', 'Théo', 'Iris', 'Malo', 'Aya', 'Enzo', 'Zoé', 'Ilan', 'Maya', 'Tom', 'Lila', 'Nils', 'Anna', 'Yanis'];
const LAST  = ['Roux', 'Merle', 'Doucet', 'Vasseur', 'Kadri', 'Lemoine', 'Bosco', 'Nguyen', 'Faure', 'Amsel', 'Rocher', 'Pires'];

export function hireStaff(game, role, n = 1) {
  const info = ROLES[role];
  if (!info) return 0;
  let hired = 0;
  for (let i = 0; i < n; i++) {
    const spawn = spawnPoint(game);
    game.staff.push({
      id: _sid++,
      role,
      name: game.rng.pick(FIRST) + ' ' + game.rng.pick(LAST),
      x: spawn[0], y: spawn[1],
      nx: spawn[0], ny: spawn[1],
      state: 'idle',
      task: null,
      postId: null,
      wage: info.wage,
      skill: game.rng.range(0.75, 1.25),
      fatigue: 0,
      handled: 0,
    });
    hired++;
  }
  if (hired) game.qualityDirty = true;
  return hired;
}

export function fireStaff(game, id) {
  const k = game.staff.findIndex(s => s.id === id);
  if (k >= 0) { game.staff.splice(k, 1); game.qualityDirty = true; return true; }
  return false;
}

export function fireRole(game, role) {
  const k = game.staff.map((s, i) => [s, i]).reverse().find(([s]) => s.role === role);
  if (!k) return false;
  game.staff.splice(k[1], 1);
  game.qualityDirty = true;
  return true;
}

export function countRole(game, role) { return game.staff.filter(s => s.role === role).length; }

/** Libellé d'activité affiché dans la fiche employé */
export function staffStatus(game, s) {
  if (s.task) {
    if (s.task.kind === 'incident') {
      const inc = game.incidents.find(i => i.id === s.task.id);
      if (inc && !inc.done) {
        const near = Math.hypot(inc.x - s.x, inc.y - s.y) < 1.2;
        return { text: near ? 'Sur incident' : 'En route vers un incident', tone: 'bad' };
      }
    }
    if (s.task.kind === 'repair') {
      const b = game.buildingsById.get(s.task.id);
      return { text: b ? `Répare ${b.def.name}` : 'Réparation', tone: 'warn' };
    }
    if (s.task.kind === 'clean') return { text: 'Ramassage des déchets', tone: 'ok' };
  }
  if (s.role === 'builder') {
    const site = game.buildings.find(b => !b.built);
    if (site) return { text: `Monte ${site.def.name}`, tone: 'warn' };
  }
  if (s.role === 'tech') {
    const worn = game.buildings.find(b => b.built && b.condition < 80 && (b.def.power || b.def.produce));
    if (worn) return { text: `Entretient ${worn.def.name}`, tone: 'ok' };
  }
  const post = s.postId ? game.buildingsById.get(s.postId) : null;
  if (post) return { text: `Poste : ${post.def.name}`, tone: 'ok' };
  return { text: 'En patrouille', tone: 'idle' };
}

export function dailyWages(game) {
  return game.staff.reduce((s, st) => s + st.wage, 0);
}

function spawnPoint(game) {
  const e = game.buildings.find(b => b.def.entrance) || game.buildings[0];
  if (e) return [e.x + e.w / 2, e.y + e.h + 1];
  return [game.grid.w / 2, game.grid.h - 2];
}

// ------------------------------------------------------------
//  Affectation aux postes (sécurité / secours / technique)
// ------------------------------------------------------------
export function autoAssign(game) {
  const posts = game.buildings.filter(b => b.built && b.def.staffSlots);
  for (const s of game.staff) {
    if (s.postId && game.buildingsById.has(s.postId)) continue;
    const candidates = posts.filter(p => (p.def.staffSlots[s.role] || 0) >
      game.staff.filter(o => o.postId === p.id && o.role === s.role).length);
    if (candidates.length) s.postId = candidates[0].id;
    else s.postId = null;
  }
}

// ------------------------------------------------------------
//  Mise à jour
// ------------------------------------------------------------
const STAFF_SPEED = 6.0;

export function updateStaff(game, dt, minutes) {
  for (const s of game.staff) {
    switch (s.role) {
      case 'security': updateSecurityAgent(game, s, dt, minutes); break;
      case 'medic':    updateMedic(game, s, dt, minutes); break;
      case 'tech':     updateTech(game, s, dt, minutes); break;
      case 'cleaner':  updateCleaner(game, s, dt, minutes); break;
      case 'builder':  updateBuilder(game, s, dt, minutes); break;
    }
  }
}

function moveTo(game, s, tx, ty, dt, mult = 1) {
  const dx = tx - s.x, dy = ty - s.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.05) return true;
  const step = STAFF_SPEED * mult * dt;
  const k = Math.min(1, step / d);
  s.x += dx * k; s.y += dy * k;
  return d < 0.3;
}

function updateSecurityAgent(game, s, dt, minutes) {
  // Priorité : incident non traité le plus proche
  if (!s.task) {
    const inc = nearestIncident(game, s, ['fight', 'crush', 'theft', 'intrusion']);
    if (inc) { s.task = { kind: 'incident', id: inc.id }; inc.assigned = s.id; }
  }
  if (s.task && s.task.kind === 'incident') {
    const inc = game.incidents.find(i => i.id === s.task.id);
    if (!inc || inc.done) { s.task = null; return; }
    if (moveTo(game, s, inc.x, inc.y, dt)) {
      inc.progress += minutes * s.skill * 1.4;
      if (inc.progress >= inc.work) {
        resolveIncident(game, inc, s);
        s.task = null;
      }
    }
    return;
  }
  patrol(game, s, dt, minutes);
}

function updateMedic(game, s, dt, minutes) {
  if (!s.task) {
    const inc = nearestIncident(game, s, ['medical', 'crush']);
    if (inc) { s.task = { kind: 'incident', id: inc.id }; inc.assigned = s.id; }
  }
  if (s.task) {
    const inc = game.incidents.find(i => i.id === s.task.id);
    if (!inc || inc.done) { s.task = null; return; }
    if (moveTo(game, s, inc.x, inc.y, dt, 1.15)) {
      inc.progress += minutes * s.skill * 1.8;
      if (inc.progress >= inc.work) { resolveIncident(game, inc, s); s.task = null; }
    }
    return;
  }
  patrol(game, s, dt, minutes);
}

function updateTech(game, s, dt, minutes) {
  if (!s.task) {
    const broken = game.buildings.filter(b => b.broken);
    if (broken.length) {
      broken.sort((a, b) => Math.hypot(a.cx - s.x, a.cy - s.y) - Math.hypot(b.cx - s.x, b.cy - s.y));
      s.task = { kind: 'repair', id: broken[0].id, progress: 0 };
    }
  }
  if (s.task && s.task.kind === 'repair') {
    const b = game.buildingsById.get(s.task.id);
    if (!b || !b.broken) { s.task = null; return; }
    if (moveTo(game, s, b.cx, b.cy, dt)) {
      s.task.progress += minutes * s.skill * 2.2;
      if (s.task.progress > 25) {
        b.broken = false;
        b.condition = clamp(b.condition + 45, 0, 100);
        game.powerDirty = true;
        game.qualityDirty = true;
        notify(game, `${b.def.name} réparé par ${s.name}.`, 'good', '🛠️');
        s.task = null;
      }
    }
    return;
  }
  // Maintenance préventive : remonte l'état du matériel usé
  const worn = game.buildings.filter(b => b.built && b.condition < 80 && (b.def.power || b.def.produce));
  if (worn.length) {
    const t = worn[0];
    if (moveTo(game, s, t.cx, t.cy, dt)) t.condition = clamp(t.condition + minutes * 0.6 * s.skill, 0, 100);
  } else patrol(game, s, dt, minutes);
}

function updateCleaner(game, s, dt, minutes) {
  const grid = game.grid;
  if (!s.task || s.retarget === undefined || (s.retarget -= minutes) <= 0) {
    let best = -1, bx = 0, by = 0;
    for (let k = 0; k < 90; k++) {
      const x = game.rng.int(grid.w), y = game.rng.int(grid.h);
      const i = y * grid.w + x;
      const v = grid.litter[i] - Math.hypot(x - s.x, y - s.y) * 0.006;
      if (grid.litter[i] > 0.06 && v > best) { best = v; bx = x; by = y; }
    }
    s.task = best > 0 ? { kind: 'clean', x: bx + 0.5, y: by + 0.5 } : null;
    s.retarget = 12;
  }
  if (s.task) {
    if (moveTo(game, s, s.task.x, s.task.y, dt)) {
      // Nettoie la zone alentour
      const cx = Math.floor(s.task.x), cy = Math.floor(s.task.y);
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const x = cx + dx, y = cy + dy;
          if (!grid.inBounds(x, y)) continue;
          const i = y * grid.w + x;
          grid.litter[i] = Math.max(0, grid.litter[i] - minutes * 0.09 * s.skill);
        }
      if (game.rng() < 0.2) s.task = null;
    }
  } else patrol(game, s, dt, minutes);
}

function updateBuilder(game, s, dt, minutes) {
  const site = game.buildings.find(b => !b.built);
  if (site) { moveTo(game, s, site.cx, site.cy, dt); return; }
  patrol(game, s, dt, minutes);
}

function patrol(game, s, dt, minutes) {
  const post = s.postId ? game.buildingsById.get(s.postId) : null;
  if (!s.patrolT || (s.patrolT -= minutes) <= 0) {
    const cx = post ? post.cx : game.grid.w / 2;
    const cy = post ? post.cy : game.grid.h / 2;
    const r = post ? (post.def.security ? post.def.security.radius * 0.8 : 6) : 12;
    const ang = game.rng() * Math.PI * 2, dd = game.rng() * r;
    let nx = clamp(cx + Math.cos(ang) * dd, 1, game.grid.w - 2);
    let ny = clamp(cy + Math.sin(ang) * dd, 1, game.grid.h - 2);
    if (!game.grid.walkable(Math.floor(nx), Math.floor(ny))) { nx = cx; ny = cy + 1; }
    s.px = nx; s.py = ny;
    s.patrolT = game.rng.range(4, 14);
  }
  moveTo(game, s, s.px ?? s.x, s.py ?? s.y, dt, 0.55);
}

function nearestIncident(game, s, kinds) {
  let best = null, bestD = Infinity;
  for (const inc of game.incidents) {
    if (inc.done || (inc.assigned && inc.assigned !== s.id)) continue;
    if (!kinds.includes(inc.type)) continue;
    const d = Math.hypot(inc.x - s.x, inc.y - s.y);
    if (d < bestD) { bestD = d; best = inc; }
  }
  return best;
}

function resolveIncident(game, inc, s) {
  inc.done = true;
  inc.resolvedBy = s.id;
  s.handled++;
  game.stats.incidentsHandled++;
  game.safety = clamp(game.safety + 0.4, 0, 100);
}
