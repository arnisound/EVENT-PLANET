// ============================================================
//  Construction : placement, montage, démolition
// ============================================================

import { PATH, FENCE } from '../core/config.js';
import { notify, spend, earn } from '../core/state.js';

// Orientations : 0 = façade au sud-ouest, 1 = sud-est, 2 = nord-est, 3 = nord-ouest
export const ROT_NAMES = ['Sud-ouest', 'Sud-est', 'Nord-est', 'Nord-ouest'];

/** Emprise au sol d'une définition posée en (x,y) avec la rotation `rot` */
export function footprint(def, x, y, rot = 0) {
  const [w, h] = def.size || [1, 1];
  return (rot % 2 === 0) ? { x, y, w, h } : { x, y, w: h, h: w };
}

/** Vecteur unitaire pointant vers la façade */
export function frontDir(rot = 0) {
  return [[0, 1], [1, 0], [0, -1], [-1, 0]][rot % 4];
}

/** Zone de fosse d'une scène selon son orientation */
export function audienceRect(def, x, y, rot = 0) {
  if (!def.stage) return null;
  const [aw, ah] = def.stage.audience;
  const { w, h } = footprint(def, x, y, rot);
  switch (rot % 4) {
    case 0: return { x: Math.round(x + w / 2 - aw / 2), y: y + h, w: aw, h: ah };
    case 1: return { x: x + w, y: Math.round(y + h / 2 - aw / 2), w: ah, h: aw };
    case 2: return { x: Math.round(x + w / 2 - aw / 2), y: y - ah, w: aw, h: ah };
    default: return { x: x - ah, y: Math.round(y + h / 2 - aw / 2), w: ah, h: aw };
  }
}

/**
 * Emplacement visuel du i-ème client dans la file d'un stand :
 * la file se forme devant la façade et déborde en profondeur.
 */
export function queueSpot(b, i) {
  const rot = b.rot || 0;
  const alongX = rot % 2 === 0;
  const span = Math.max(2, Math.round(alongX ? b.w : b.h));
  const col = i % span;
  const row = Math.floor(i / span);
  const out = 0.45 + row * 0.55;
  if (alongX) {
    const y = rot === 0 ? b.y + b.h + out : b.y - out;
    return [b.x + col + 0.5, y];
  }
  const x = rot === 1 ? b.x + b.w + out : b.x - out;
  return [x, b.y + col + 0.5];
}

/** Vérifie qu'on peut poser `def` en (x,y). Retourne {ok, reason} */
export function canPlace(game, def, x, y, rot = 0) {
  const grid = game.grid;

  if (def.tool === 'bulldoze') {
    return { ok: grid.inBounds(x, y), reason: 'Hors du site' };
  }

  if (def.tool === 'path' || def.tool === 'cable' || def.tool === 'fence') {
    if (!grid.inBounds(x, y)) return { ok: false, reason: 'Hors du site' };
    const i = grid.idx(x, y);
    if (grid.build[i] >= 0) return { ok: false, reason: 'Occupé par une construction' };
    if (def.tool === 'path' && grid.path[i] === def.layer) return { ok: false, reason: 'Déjà posé' };
    if (def.tool === 'cable' && grid.cable[i]) return { ok: false, reason: 'Câble déjà présent' };
    if (def.tool === 'fence' && grid.fence[i] === def.layer) return { ok: false, reason: 'Déjà posé' };
    return { ok: true };
  }

  const { w, h } = footprint(def, x, y, rot);
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tx = x + dx, ty = y + dy;
      if (!grid.inBounds(tx, ty)) return { ok: false, reason: 'Hors du site' };
      const i = grid.idx(tx, ty);
      if (grid.build[i] >= 0) return { ok: false, reason: 'Emplacement occupé' };
      if (grid.fence[i]) return { ok: false, reason: 'Retirez la barrière d\'abord' };
    }
  }
  return { ok: true };
}

let _bid = 1;

/** Pose une construction. Retourne l'instance ou null. */
export function placeBuilding(game, def, x, y, opts = {}) {
  const rot = (opts.rot || 0) % 4;
  const check = canPlace(game, def, x, y, rot);
  if (!check.ok) return { error: check.reason };

  const cost = def.cost || 0;
  if (!opts.free && game.money < cost) return { error: 'Fonds insuffisants' };

  const grid = game.grid;

  // --- Couches simples ------------------------------------
  if (def.tool === 'path') {
    const i = grid.idx(x, y);
    grid.path[i] = def.layer;
    if (def.layer !== PATH.NONE) grid.mud[i] = 0;
    if (!opts.free) spend(game, cost, 'build');
    grid.markDirty();
    return { tile: true };
  }
  if (def.tool === 'cable') {
    const i = grid.idx(x, y);
    grid.cable[i] = 1;
    if (!opts.free) spend(game, cost, 'build');
    game.powerDirty = true;
    return { tile: true };
  }
  if (def.tool === 'fence') {
    const i = grid.idx(x, y);
    grid.fence[i] = def.layer;
    if (!opts.free) spend(game, cost, 'build');
    grid.markDirty();
    return { tile: true };
  }

  // --- Bâtiment ------------------------------------------
  const { w, h } = footprint(def, x, y, rot);
  const b = {
    id: _bid++,
    defId: def.id,
    def,
    x, y, w, h, rot,
    cx: x + w / 2, cy: y + h / 2,
    tiles: [],
    progress: opts.instant ? (def.buildTime || 1) : 0,
    buildTime: def.buildTime || 1,
    built: !!opts.instant,
    powered: false,
    net: -1,
    condition: 100,
    broken: false,
    active: false,
    // Service
    queue: [],
    slotTimers: [],
    servedToday: 0,
    revenueToday: 0,
    waitAvg: 0,
    // Scène
    quality: null,
    audience: null,
    playing: null,
    // Divers
    dirtiness: 0,
  };

  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      const i = grid.idx(x + dx, y + dy);
      grid.build[i] = b.id;
      b.tiles.push(i);
    }

  if (def.service) b.slotTimers = new Array(def.service.slots).fill(0);

  if (def.stage) b.audience = audienceRect(def, x, y, rot);

  game.buildings.push(b);
  game.buildingsById.set(b.id, b);
  if (!opts.free) spend(game, cost, 'build');
  grid.markDirty();
  game.powerDirty = true;
  game.qualityDirty = true;
  return { building: b };
}

/** Retire ce qui se trouve sur la tuile (bâtiment > câble > barrière > revêtement) */
export function bulldozeAt(game, x, y) {
  const grid = game.grid;
  if (!grid.inBounds(x, y)) return null;
  const i = grid.idx(x, y);

  const bid = grid.build[i];
  if (bid >= 0) {
    const b = game.buildingsById.get(bid);
    if (b) { removeBuilding(game, b); return 'building'; }
  }
  if (grid.cable[i]) { grid.cable[i] = 0; game.powerDirty = true; earn(game, 15, 'misc'); return 'cable'; }
  if (grid.fence[i]) { grid.fence[i] = FENCE.NONE; grid.markDirty(); earn(game, 20, 'misc'); return 'fence'; }
  if (grid.path[i]) { grid.path[i] = PATH.NONE; grid.markDirty(); return 'path'; }
  return null;
}

export function removeBuilding(game, b, opts = {}) {
  const grid = game.grid;
  for (const i of b.tiles) grid.build[i] = -1;
  const k = game.buildings.indexOf(b);
  if (k >= 0) game.buildings.splice(k, 1);
  game.buildingsById.delete(b.id);

  // Remboursement partiel
  const refund = opts.refund !== undefined
    ? opts.refund
    : Math.round((b.def.cost || 0) * (b.built ? 0.35 : 0.6));
  if (refund > 0) earn(game, refund, 'misc');

  // Les agents qui visaient ce bâtiment sont réorientés
  for (const a of game.agents) if (a.targetId === b.id) { a.targetId = null; a.state = 'idle'; }
  // Le personnel affecté est libéré
  for (const s of game.staff) if (s.postId === b.id) s.postId = null;

  if (game.selected === b) game.selected = null;
  grid.markDirty();
  game.powerDirty = true;
  game.qualityDirty = true;
  return refund;
}

/**
 * Avance les chantiers. `minutes` = minutes de jeu écoulées.
 * La vitesse dépend du nombre d'ouvriers et du local technique.
 */
export function updateConstruction(game, minutes) {
  const sites = game.buildings.filter(b => !b.built);
  if (!sites.length) return;

  const builders = game.staff.filter(s => s.role === 'builder').length;
  const hasWorkshop = game.buildings.some(b => b.built && b.def.workshop);
  // Une équipe de base travaille toujours, les ouvriers accélèrent
  let crew = 6 + builders * 2.6;
  if (hasWorkshop) crew *= 1.35;
  // Le montage va bon train tant que le site est fermé au public
  if (game.phase === 'PREP') crew *= 3;
  else if (game.phase === 'OPEN') crew *= 0.3;   // travaux bridés en exploitation

  const perSite = crew / Math.max(1, Math.sqrt(sites.length));

  for (const b of sites) {
    b.progress += perSite * minutes;
    if (b.progress >= b.buildTime) {
      b.progress = b.buildTime;
      b.built = true;
      game.powerDirty = true;
      game.qualityDirty = true;
      game.grid.markDirty();
      notify(game, `${b.def.name} : montage terminé.`, 'good', '🔧');
    }
  }
}

/** Tuiles-cibles d'un bâtiment pour le pathfinding (le bâtiment lui-même) */
export function buildingTargets(b) {
  const t = [];
  const w = b.w;
  for (let dy = 0; dy < b.h; dy++)
    for (let dx = 0; dx < w; dx++) t.push([b.x + dx, b.y + dy]);
  return t;
}

/** Tuiles-cibles de la fosse d'une scène */
export function audienceTargets(game, b) {
  if (!b.audience) return [];
  const grid = game.grid, t = [];
  const a = b.audience;
  for (let dy = 0; dy < a.h; dy++)
    for (let dx = 0; dx < a.w; dx++) {
      const x = a.x + dx, y = a.y + dy;
      if (grid.inBounds(x, y) && grid.walkable(x, y)) t.push([x, y]);
    }
  return t;
}
