// ============================================================
//  Caméra isométrique : panoramique, zoom, conversions
// ============================================================

import { TILE_W, TILE_H, GRID_W, GRID_H } from '../core/config.js';
import { clamp } from '../core/utils.js';

export class Camera {
  constructor(canvas) {
    this.canvas = canvas;
    this.x = GRID_W / 2;      // tuile visée au centre de l'écran
    this.y = GRID_H / 2;
    this.zoom = 1;
    this.minZoom = 0.35;
    this.maxZoom = 2.6;
  }

  get cw() { return this.canvas.width / (window.devicePixelRatio || 1); }
  get ch() { return this.canvas.height / (window.devicePixelRatio || 1); }

  /** Origine écran correspondant à la tuile visée (mémorisée par image) */
  offset() {
    const cw = this.cw, ch = this.ch;
    if (this._ox === undefined || this._kx !== this.x || this._ky !== this.y ||
        this._kz !== this.zoom || this._kw !== cw || this._kh !== ch) {
      this._kx = this.x; this._ky = this.y; this._kz = this.zoom; this._kw = cw; this._kh = ch;
      this._ox = cw / 2 - (this.x - this.y) * (TILE_W / 2) * this.zoom;
      this._oy = ch / 2 - (this.x + this.y) * (TILE_H / 2) * this.zoom;
      this._hw = (TILE_W / 2) * this.zoom;
      this._hh = (TILE_H / 2) * this.zoom;
    }
    return [this._ox, this._oy];
  }

  worldToScreen(wx, wy) {
    this.offset();
    return [this._ox + (wx - wy) * this._hw, this._oy + (wx + wy) * this._hh];
  }

  screenToWorld(sx, sy) {
    const [ox, oy] = this.offset();
    const px = (sx - ox) / this.zoom;
    const py = (sy - oy) / this.zoom;
    const a = px / (TILE_W / 2);
    const b = py / (TILE_H / 2);
    return [(a + b) / 2, (b - a) / 2];
  }

  screenToTile(sx, sy) {
    const [wx, wy] = this.screenToWorld(sx, sy);
    return [Math.floor(wx), Math.floor(wy)];
  }

  pan(dxPx, dyPx) {
    // Déplacement écran -> déplacement monde
    const a = dxPx / this.zoom / (TILE_W / 2);
    const b = dyPx / this.zoom / (TILE_H / 2);
    this.x -= (a + b) / 2;
    this.y -= (b - a) / 2;
    this.clampPos();
  }

  zoomAt(sx, sy, factor) {
    const before = this.screenToWorld(sx, sy);
    this.zoom = clamp(this.zoom * factor, this.minZoom, this.maxZoom);
    const after = this.screenToWorld(sx, sy);
    this.x += before[0] - after[0];
    this.y += before[1] - after[1];
    this.clampPos();
  }

  clampPos() {
    this.x = clamp(this.x, -8, GRID_W + 8);
    this.y = clamp(this.y, -8, GRID_H + 8);
  }

  centerOn(wx, wy) { this.x = wx; this.y = wy; this.clampPos(); }

  /** Rectangle de tuiles potentiellement visibles */
  visibleBounds(margin = 4) {
    const c = [
      this.screenToWorld(0, 0),
      this.screenToWorld(this.cw, 0),
      this.screenToWorld(0, this.ch),
      this.screenToWorld(this.cw, this.ch),
    ];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of c) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return {
      x0: Math.max(0, Math.floor(x0) - margin),
      x1: Math.min(GRID_W - 1, Math.ceil(x1) + margin),
      y0: Math.max(0, Math.floor(y0) - margin),
      y1: Math.min(GRID_H - 1, Math.ceil(y1) + margin + 6),
    };
  }
}
