// ============================================================
//  Grille du site : terrain, revêtements, câbles, barrières
// ============================================================

import { GRID_W, GRID_H, TERRAIN, PATH, FENCE, PATH_INFO, FENCE_INFO } from './config.js';
import { clamp } from './utils.js';

export class Grid {
  constructor(w = GRID_W, h = GRID_H) {
    this.w = w; this.h = h;
    const n = w * h;
    this.terrain  = new Uint8Array(n);      // TERRAIN.*
    this.path     = new Uint8Array(n);      // PATH.*
    this.fence    = new Uint8Array(n);      // FENCE.*
    this.cable    = new Uint8Array(n);      // 0/1
    this.build    = new Int32Array(n).fill(-1); // index du bâtiment occupant
    this.mud      = new Float32Array(n);    // 0..1
    this.litter   = new Float32Array(n);    // 0..1
    this.crowd    = new Float32Array(n);    // densité instantanée (pers/tuile)
    this.wear     = new Float32Array(n);    // piétinement cumulé
    this.tint     = new Float32Array(n);    // variation d'herbe (rendu)
    this.powered  = new Uint8Array(n);      // câble sous tension
    this.netId    = new Int32Array(n).fill(-1); // réseau électrique du câble
    this.version  = 0;                      // incrémenté à chaque modif topologique
  }

  idx(x, y) { return y * this.w + x; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  /** Une tuile est-elle franchissable par un piéton ? */
  walkable(x, y) {
    if (!this.inBounds(x, y)) return false;
    const i = y * this.w + x;
    if (this.build[i] >= 0) return false;
    const f = this.fence[i];
    if (f && FENCE_INFO[f] && FENCE_INFO[f].blocks) return false;
    return true;
  }

  /** Coût de déplacement (1 = herbe, moins = plus rapide) */
  speedAt(x, y) {
    const i = y * this.w + x;
    const p = this.path[i];
    let s = p ? PATH_INFO[p].speed : 1.0;
    s *= 1 - 0.45 * this.mud[i];               // la boue ralentit
    s *= 1 - 0.35 * clamp(this.crowd[i] / 9, 0, 1); // la foule ralentit
    return Math.max(0.25, s);
  }

  markDirty() { this.version++; }

  /** Génère un terrain de départ : prairie avec quelques zones boueuses */
  generate(rng) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = this.idx(x, y);
        const n = Math.sin(x * 0.13 + 1.7) * Math.cos(y * 0.11 - 0.4)
                + 0.5 * Math.sin((x + y) * 0.07) + rng() * 0.18;
        this.terrain[i] = n > 1.02 ? TERRAIN.DIRT : TERRAIN.GRASS;
        this.tint[i] = clamp((Math.sin(x * 0.7) * Math.cos(y * 0.9) + rng() * 0.5) * 0.42 + 0.5, 0, 1);
      }
    }
    // Route d'accès existante au sud (axe d'arrivée du public)
    const cx = Math.floor(this.w / 2);
    for (let y = this.h - 4; y < this.h; y++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        if (this.inBounds(x, y)) {
          const i = this.idx(x, y);
          this.path[i] = PATH.TRACKWAY;
          this.terrain[i] = TERRAIN.DIRT;
        }
      }
    }
    this.markDirty();
  }

  /** Tuiles voisines franchissables (4 directions) */
  *neighbors4(x, y) {
    if (x > 0) yield [x - 1, y];
    if (y > 0) yield [x, y - 1];
    if (x < this.w - 1) yield [x + 1, y];
    if (y < this.h - 1) yield [x, y + 1];
  }
}

// ------------------------------------------------------------
//  Champ de distance (BFS) vers un ensemble de tuiles cibles.
//  Bien plus efficace qu'un A* par agent : chaque destination
//  possède son propre champ, les agents descendent le gradient.
// ------------------------------------------------------------

const UNREACHABLE = 65535;

export function computeField(grid, targets) {
  const { w, h } = grid;
  const field = new Uint16Array(w * h).fill(UNREACHABLE);
  const queue = new Int32Array(w * h);
  let qh = 0, qt = 0;

  for (const [tx, ty] of targets) {
    if (!grid.inBounds(tx, ty)) continue;
    const i = ty * w + tx;
    if (field[i] !== UNREACHABLE) continue;
    field[i] = 0;          // la tuile cible peut être un bâtiment (le guichet)
    queue[qt++] = i;
  }

  while (qh < qt) {
    const i = queue[qh++];
    const nd = field[i] + 1;
    if (nd >= UNREACHABLE) continue;
    const x = i % w, y = (i / w) | 0;

    for (let k = 0; k < 4; k++) {
      let nx = x, ny = y;
      if (k === 0) { if (x === 0) continue; nx = x - 1; }
      else if (k === 1) { if (x === w - 1) continue; nx = x + 1; }
      else if (k === 2) { if (y === 0) continue; ny = y - 1; }
      else { if (y === h - 1) continue; ny = y + 1; }
      const j = ny * w + nx;
      if (field[j] !== UNREACHABLE) continue;
      if (!grid.walkable(nx, ny)) continue;
      field[j] = nd;
      queue[qt++] = j;
    }
  }
  return field;
}

export { UNREACHABLE };

/**
 * Cache de champs de distance, invalidé quand la topologie change.
 */
export class FieldCache {
  constructor(grid) { this.grid = grid; this.map = new Map(); this.version = -1; }

  get(key, targetsFn) {
    if (this.version !== this.grid.version) { this.map.clear(); this.version = this.grid.version; }
    let f = this.map.get(key);
    if (!f) {
      const targets = targetsFn();
      f = targets && targets.length ? computeField(this.grid, targets) : null;
      this.map.set(key, f);
    }
    return f;
  }

  clear() { this.map.clear(); }
}

/**
 * Choisit la meilleure tuile voisine pour descendre le gradient du champ.
 * Retourne [nx, ny] ou null si bloqué / arrivé.
 */
export function gradientStep(grid, field, x, y) {
  const w = grid.w;
  const cur = field[y * w + x];
  if (cur === 0) return null;
  let best = cur, bx = -1, by = -1, bestSpeed = 0;
  const cand = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1],
                [x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]];
  for (const [nx, ny] of cand) {
    if (!grid.inBounds(nx, ny)) continue;
    // pas de coupe en diagonale à travers un angle bloqué
    if (nx !== x && ny !== y) {
      if (!grid.walkable(nx, y) || !grid.walkable(x, ny)) continue;
    }
    if (!grid.walkable(nx, ny) && field[ny * w + nx] !== 0) continue;
    const d = field[ny * w + nx];
    if (d === UNREACHABLE) continue;
    const sp = grid.speedAt(nx, ny);
    if (d < best || (d === best && sp > bestSpeed)) { best = d; bx = nx; by = ny; bestSpeed = sp; }
  }
  if (bx < 0) return null;
  return [bx, by];
}
