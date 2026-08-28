// ============================================================
//  Réseau électrique
// ------------------------------------------------------------
//  Les câbles forment des composantes connexes. Chaque groupe
//  électrogène alimente la composante qu'il touche. Un bâtiment
//  est alimenté s'il touche un câble sous tension, ou s'il est
//  dans le rayon d'un coffret de distribution raccordé.
// ============================================================

import { notify } from '../core/state.js';

export function updatePower(game) {
  const grid = game.grid;
  const w = grid.w, h = grid.h;
  const n = w * h;
  const comp = grid.netId;
  comp.fill(-1);

  // --- 1. Composantes connexes de câbles -------------------
  const nets = [];
  const stack = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (!grid.cable[i] || comp[i] !== -1) continue;
    const id = nets.length;
    const net = { id, supply: 0, demand: 0, ok: true, tiles: [], buildings: [] };
    nets.push(net);
    let sp = 0;
    stack[sp++] = i; comp[i] = id;
    while (sp > 0) {
      const j = stack[--sp];
      net.tiles.push(j);
      const x = j % w, y = (j / w) | 0;
      if (x > 0)     tryVisit(j - 1);
      if (x < w - 1) tryVisit(j + 1);
      if (y > 0)     tryVisit(j - w);
      if (y < h - 1) tryVisit(j + w);
    }
    function tryVisit(k) {
      if (comp[k] === -1 && grid.cable[k]) { comp[k] = id; stack[sp++] = k; }
    }
  }

  // --- 2. Fusion des composantes reliées par un bâtiment ----
  //  Un groupe, un coffret ou un équipement posé à cheval sur deux
  //  tronçons de câble les met électriquement en commun.
  const parent = new Int32Array(nets.length);
  for (let i = 0; i < nets.length; i++) parent[i] = i;
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const union = (a, b2) => { a = find(a); b2 = find(b2); if (a !== b2) parent[b2] = a; };

  const touched = new Map();   // bâtiment -> liste de composantes touchées
  for (const b of game.buildings) {
    b.net = -1;
    const list = touchedNets(grid, b, comp, w, h);
    if (!list.length) continue;
    touched.set(b, list);
    for (let i = 1; i < list.length; i++) union(list[0], list[i]);
  }

  // --- 3. Regroupement en réseaux définitifs ----------------
  const roots = new Map();     // racine -> index dans game.networks
  const merged = [];
  const rootOf = (c) => {
    const r = find(c);
    if (!roots.has(r)) {
      roots.set(r, merged.length);
      merged.push({ id: merged.length, supply: 0, demand: 0, ok: true, tiles: [], buildings: [] });
    }
    return roots.get(r);
  };
  for (let c = 0; c < nets.length; c++) {
    const k = rootOf(c);
    for (const t of nets[c].tiles) merged[k].tiles.push(t);
  }
  for (const [b, list] of touched) {
    const k = rootOf(list[0]);
    b.net = k;
    merged[k].buildings.push(b);
  }

  // Les coffrets étendent leur réseau aux bâtiments proches sans câble
  for (const d of game.buildings) {
    if (!d.def.distrib || d.net < 0) continue;
    const r = d.def.distrib.radius;
    for (const b of game.buildings) {
      if (b.net >= 0 || b === d) continue;
      const dx = Math.max(b.x - d.cx, 0, d.cx - (b.x + b.w));
      const dy = Math.max(b.y - d.cy, 0, d.cy - (b.y + b.h));
      if (Math.hypot(dx, dy) <= r) {
        b.net = d.net;
        merged[d.net].buildings.push(b);
      }
    }
  }

  // --- 4. Bilan production / consommation ------------------
  let totalSupply = 0, totalDemand = 0;
  for (const net of merged) {
    for (const b of net.buildings) {
      if (!b.built) continue;                    // un chantier ne consomme rien
      if (b.def.produce) net.supply += b.broken ? 0 : b.def.produce;
      else if (b.def.power) net.demand += b.def.power * (b.broken ? 0.2 : 1);
    }
    net.ok = net.supply >= net.demand;
    net.overloaded = net.supply > 0 && net.demand > net.supply;
    net.orphan = net.supply === 0 && net.demand > 0;
    totalSupply += net.supply;
    totalDemand += net.demand;
  }

  let anyOverload = false;
  for (const b of game.buildings) {
    const needs = (b.def.power || 0) > 0;
    if (!needs) { b.powered = true; continue; }
    if (b.net < 0) { b.powered = false; continue; }
    const net = merged[b.net];
    b.powered = net.ok;
    if (net.overloaded) anyOverload = true;
  }

  const nets2 = merged;

  // --- 5. Tuiles sous tension (pour l'affichage) -----------
  grid.powered.fill(0);
  comp.fill(-1);
  for (const net of nets2) {
    const live = net.supply > 0 && net.ok ? 1 : (net.supply > 0 ? 2 : 0);
    for (const t of net.tiles) {
      comp[t] = net.id;
      if (live) grid.powered[t] = live;
    }
  }

  game.networks = nets2;
  game.powerSupply = totalSupply;
  game.powerDemand = totalDemand;
  game.unpowered = game.buildings.filter(b => b.built && (b.def.power || 0) > 0 && !b.powered).length;

  const orphan = nets2.some(n => n.orphan);
  const wasOrphan = game.orphanNet;
  game.orphanNet = orphan;
  if (orphan && !wasOrphan) {
    notify(game, "Des équipements sont câblés mais aucun groupe électrogène ne les alimente.", 'warn', '🔌');
  }

  const wasBlackout = game.blackout;
  game.blackout = anyOverload;
  if (anyOverload && !wasBlackout) {
    notify(game, 'Surcharge électrique ! Un réseau disjoncte : ajoutez un groupe ou délestez.', 'bad', '⚡');
  } else if (!anyOverload && wasBlackout) {
    notify(game, 'Réseau électrique rétabli.', 'good', '⚡');
  }
  game.powerDirty = false;
}

/** Toutes les composantes de câble touchées par un bâtiment */
function touchedNets(grid, b, comp, w, h) {
  const out = [];
  const add = (i) => { const c = comp[i]; if (c >= 0 && !out.includes(c)) out.push(c); };
  for (const i of b.tiles) if (grid.cable[i]) add(i);
  for (let dx = -1; dx <= b.w; dx++) {
    for (let dy = -1; dy <= b.h; dy++) {
      const onBorder = dx === -1 || dy === -1 || dx === b.w || dy === b.h;
      if (!onBorder) continue;
      const x = b.x + dx, y = b.y + dy;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = y * w + x;
      if (grid.cable[i]) add(i);
    }
  }
  return out;
}

/** Pannes aléatoires sur le matériel alimenté */
export function updateBreakdowns(game, minutes) {
  if (game.phase !== 'OPEN') return;
  for (const b of game.buildings) {
    if (!b.built || b.broken) continue;
    const power = b.def.power || b.def.produce || 0;
    if (power <= 0) continue;
    b.condition -= 0.006 * minutes * (1 + power / 200);
    if (b.condition < 0) b.condition = 0;
    const risk = (1 - b.condition / 100) * 0.00035 * minutes;
    if (game.rng() < risk) {
      b.broken = true;
      game.powerDirty = true;
      notify(game, `Panne : ${b.def.name} est hors service. Envoyez un technicien !`, 'bad', '🛠️');
    }
  }
}

/**
 * Raccorde automatiquement un bâtiment au réseau le plus proche :
 * recherche en largeur d'un chemin libre jusqu'à un câble existant
 * ou jusqu'à un groupe électrogène, puis pose les câbles.
 * Retourne { tiles, cost } ou { error }.
 */
export function autoConnect(game, b, opts = {}) {
  const grid = game.grid;
  // Un groupe électrogène vise en priorité un réseau saturé ou sans source
  let preferred = null;
  if (b.def.produce && game.networks && !opts.noPreference) {
    const needy = game.networks.filter(n => n.overloaded || n.orphan).map(n => n.id);
    if (needy.length) preferred = new Set(needy);
  }
  const w = grid.w, h = grid.h;
  const n = w * h;
  const prev = new Int32Array(n).fill(-2);
  const queue = new Int32Array(n);
  let qh = 0, qt = 0;

  const isSource = (i) => {
    if (grid.cable[i]) return !preferred || preferred.has(grid.netId[i]);
    const id = grid.build[i];
    if (id >= 0 && !preferred) {
      const o = game.buildingsById.get(id);
      if (o && o !== b && (o.def.produce || o.def.distrib)) return true;
    }
    return false;
  };

  // Départ : toutes les tuiles bordant le bâtiment
  for (let dx = -1; dx <= b.w; dx++) {
    for (let dy = -1; dy <= b.h; dy++) {
      const onBorder = dx === -1 || dy === -1 || dx === b.w || dy === b.h;
      if (!onBorder) continue;
      const x = b.x + dx, y = b.y + dy;
      if (!grid.inBounds(x, y)) continue;
      const i = y * w + x;
      if (grid.build[i] >= 0 && !isSource(i)) continue;
      if (prev[i] !== -2) continue;
      prev[i] = -1;
      queue[qt++] = i;
    }
  }

  let found = -1;
  for (let k = 0; k < qt && found < 0; k++) if (isSource(queue[k])) found = queue[k];

  while (qh < qt && found < 0) {
    const i = queue[qh++];
    const x = i % w, y = (i / w) | 0;
    for (let k = 0; k < 4; k++) {
      const nx = x + (k === 0 ? -1 : k === 1 ? 1 : 0);
      const ny = y + (k === 2 ? -1 : k === 3 ? 1 : 0);
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (prev[j] !== -2) continue;
      if (grid.build[j] >= 0 && !isSource(j)) continue;   // on contourne les bâtiments
      prev[j] = i;
      if (isSource(j)) { found = j; break; }
      queue[qt++] = j;
    }
  }

  if (found < 0) {
    if (preferred) return autoConnect(game, b, { ...opts, noPreference: true });  // repli
    return { error: "Aucun réseau ni groupe électrogène atteignable." };
  }

  // Remonte le chemin
  const route = [];
  let cur = found;
  while (cur >= 0) {
    if (!grid.cable[cur] && grid.build[cur] < 0) route.push(cur);
    cur = prev[cur];
    if (cur === -1) break;
  }

  const unit = 55;
  const cost = route.length * unit;
  if (opts.estimate) return { tiles: route.length, cost };
  if (game.money < cost) return { error: `Il faut ${cost} € pour ce raccordement.` };

  for (const i of route) grid.cable[i] = 1;
  game.money -= cost;
  game.ledger.build += cost;
  game.powerDirty = true;
  return { tiles: route.length, cost };
}
