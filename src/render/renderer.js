// ============================================================
//  Rendu de la scène isométrique
// ============================================================

import { LEVEL_H, PATH_INFO, FENCE_INFO, PHASE } from '../core/config.js';
import { clamp } from '../core/utils.js';
import {
  tileDiamond, fillTile, isoBox, groundColor, shadeMix,
  drawBuilding, drawAgent, drawStaff, drawIncident,
} from './sprites.js';
import { INCIDENT_TYPES } from '../sim/security.js';
import { ensureMaps } from '../sim/quality.js';
import { canPlace, footprint, audienceRect } from '../sim/build.js';

const INCIDENT_ICONS = Object.fromEntries(
  Object.entries(INCIDENT_TYPES).map(([k, v]) => [k, v.icon]));

export class Renderer {
  constructor(canvas, cam) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cam = cam;
    this.time = 0;
    this.gSig = null;      // signature de chaque tuile (cache couleur)
    this.gCol = null;
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Obscurité 0 (plein jour) → 0.8 (nuit noire) */
  darkness(game) {
    if (game.phase === PHASE.PREP) return 0;
    const m = game.minutes;
    if (m < 19 * 60) return 0;
    if (m < 21 * 60) return ((m - 19 * 60) / 120) * 0.72;
    return 0.72;
  }

  render(game, dt) {
    this.time += dt;
    const ctx = this.ctx, cam = this.cam;
    const W = cam.cw, H = cam.ch;
    const dark = this.darkness(game);

    // --- Ciel ---------------------------------------------
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    if (dark > 0.4) { sky.addColorStop(0, '#0b0f1c'); sky.addColorStop(1, '#141a2b'); }
    else if (dark > 0.1) { sky.addColorStop(0, '#2c3350'); sky.addColorStop(1, '#7a5a6a'); }
    else { sky.addColorStop(0, '#8fc4e8'); sky.addColorStop(1, '#c9dcc0'); }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const env = {
      time: this.time,
      dark,
      icons: INCIDENT_ICONS,
      running: game.phase === PHASE.OPEN,
      anyShow: game.buildings.some(b => b.playing),
      showMood: game.overlay === 'mood',
    };

    this.drawGround(game);
    this.drawOverlay(game);
    this.drawCables(game);
    this.drawEntities(game, env);
    this.drawNight(game, dark, env);
    this.drawSelection(game);
    this.drawGhost(game);
    this.drawIncidents(game, env);
    this.drawWeatherFx(game, dark);
  }

  // ----------------------------------------------------------
  drawGround(game) {
    const ctx = this.ctx, cam = this.cam, grid = game.grid;
    const b = cam.visibleBounds();
    const n = grid.w * grid.h;
    if (!this.gSig || this.gSig.length !== n) {
      this.gSig = new Int32Array(n).fill(-1);
      this.gCol = new Array(n);
    }
    // Culling réel : on ignore les tuiles hors de la fenêtre
    const W = cam.cw, H = cam.ch, marginY = 40 * cam.zoom;
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const s = cam.worldToScreen(x, y);
        if (s[0] < -cam._hw * 2 || s[0] > W + cam._hw * 2 ||
            s[1] < -marginY || s[1] > H + marginY) continue;
        const i = y * grid.w + x;
        // La couleur n'est recalculée que si l'état de la tuile a changé
        const sig = grid.path[i] * 4096
          + ((grid.mud[i] * 24) | 0) * 128
          + ((grid.litter[i] * 24) | 0) * 2
          + grid.terrain[i];
        if (this.gSig[i] !== sig) {
          this.gSig[i] = sig;
          let color = groundColor(grid, i);
          const p = grid.path[i];
          if (p) color = shadeMix(PATH_INFO[p].color, color, grid.mud[i] * 0.35);
          const litter = grid.litter[i];
          if (litter > 0.08) color = shadeMix(color, '#6b6448', clamp(litter * 0.8, 0, 0.55));
          this.gCol[i] = color;
        }
        fillTile(ctx, cam, x, y, this.gCol[i]);
      }
    }
    // Quadrillage discret en mode construction
    if (game.tool) {
      ctx.strokeStyle = 'rgba(255,255,255,.07)';
      ctx.lineWidth = 1;
      for (let y = b.y0; y <= b.y1; y++)
        for (let x = b.x0; x <= b.x1; x++) { tileDiamond(ctx, cam, x, y); ctx.stroke(); }
    }
  }

  // ----------------------------------------------------------
  drawOverlay(game) {
    if (!game.overlay || game.overlay === 'none' || game.overlay === 'mood') return;
    const ctx = this.ctx, cam = this.cam, grid = game.grid;
    const maps = ensureMaps(game);
    const b = cam.visibleBounds();
    ctx.globalAlpha = 0.5;
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const i = y * grid.w + x;
        let v = 0, col = null;
        switch (game.overlay) {
          case 'power':
            if (grid.powered[i] === 1) col = '#ffe066';
            else if (grid.powered[i] === 2) col = '#e35d5d';
            else if (grid.cable[i]) col = '#7a7a7a';
            break;
          case 'crowd':
            v = clamp(grid.crowd[i] / 16, 0, 1);
            if (v > 0.02) col = `hsl(${(1 - v) * 120},80%,50%)`;
            break;
          case 'security':
            v = clamp(maps.security[i] / 40, 0, 1);
            col = v > 0.02 ? `hsl(${v * 130},70%,${30 + v * 25}%)` : null;
            break;
          case 'clean':
            v = clamp(grid.litter[i], 0, 1);
            if (v > 0.03) col = `hsl(${(1 - v) * 90},65%,45%)`;
            break;
          case 'mud':
            v = clamp(grid.mud[i], 0, 1);
            if (v > 0.03) col = `hsl(${30 - v * 20},${40 + v * 30}%,${45 - v * 20}%)`;
            break;
        }
        if (col) fillTile(ctx, cam, x, y, col);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ----------------------------------------------------------
  drawCables(game) {
    const ctx = this.ctx, cam = this.cam, grid = game.grid;
    const b = cam.visibleBounds();
    ctx.lineWidth = Math.max(1, 2.2 * cam.zoom);
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const i = y * grid.w + x;
        if (!grid.cable[i]) continue;
        const live = grid.powered[i];
        ctx.strokeStyle = live === 1 ? '#f0c93a' : live === 2 ? '#e35d5d' : '#6f6a55';
        const c = cam.worldToScreen(x + 0.5, y + 0.5);
        // relie aux voisins câblés
        let drew = false;
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (!grid.inBounds(nx, ny) || !grid.cable[ny * grid.w + nx]) continue;
          const n = cam.worldToScreen(nx + 0.5, ny + 0.5);
          ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo((c[0] + n[0]) / 2, (c[1] + n[1]) / 2); ctx.stroke();
          drew = true;
        }
        if (!drew) {
          ctx.beginPath(); ctx.arc(c[0], c[1], 2 * cam.zoom, 0, 6.3);
          ctx.fillStyle = ctx.strokeStyle; ctx.fill();
        }
      }
    }
  }

  // ----------------------------------------------------------
  drawEntities(game, env) {
    const ctx = this.ctx, cam = this.cam, grid = game.grid;
    const b = cam.visibleBounds();
    const items = [];

    for (const bd of game.buildings) {
      if (bd.x > b.x1 + 2 || bd.y > b.y1 + 2 || bd.x + bd.w < b.x0 - 2 || bd.y + bd.h < b.y0 - 2) continue;
      items.push({ d: bd.x + bd.y + (bd.w + bd.h) * 0.25, kind: 0, o: bd });
    }
    // barrières
    for (let y = b.y0; y <= b.y1; y++)
      for (let x = b.x0; x <= b.x1; x++) {
        const f = grid.fence[y * grid.w + x];
        if (f) items.push({ d: x + y + 0.5, kind: 3, o: { x, y, f } });
      }
    for (const a of game.agents) {
      if (a.x < b.x0 - 1 || a.x > b.x1 + 1 || a.y < b.y0 - 1 || a.y > b.y1 + 1) continue;
      items.push({ d: a.x + a.y, kind: 1, o: a });
    }
    for (const s of game.staff) items.push({ d: s.x + s.y, kind: 2, o: s });

    items.sort((p, q) => p.d - q.d);

    for (const it of items) {
      if (it.kind === 0) drawBuilding(ctx, cam, it.o, env);
      else if (it.kind === 1) drawAgent(ctx, cam, it.o, env);
      else if (it.kind === 2) drawStaff(ctx, cam, it.o, env);
      else this.drawFence(it.o);
    }
  }

  drawFence(f) {
    const ctx = this.ctx, cam = this.cam;
    const info = FENCE_INFO[f.f];
    if (!info) return;
    const z = info.height * LEVEL_H * cam.zoom;
    const A = cam.worldToScreen(f.x, f.y + 1);
    const B = cam.worldToScreen(f.x + 1, f.y + 1);
    ctx.strokeStyle = info.color;
    ctx.lineWidth = Math.max(1, 1.6 * cam.zoom);
    ctx.beginPath();
    ctx.moveTo(A[0], A[1]); ctx.lineTo(A[0], A[1] - z);
    ctx.lineTo(B[0], B[1] - z); ctx.lineTo(B[0], B[1]);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(A[0], A[1] - z * 0.5); ctx.lineTo(B[0], B[1] - z * 0.5);
    ctx.stroke();
  }

  // ----------------------------------------------------------
  drawNight(game, dark, env) {
    if (dark <= 0.01) return;
    const ctx = this.ctx, cam = this.cam;
    ctx.save();
    ctx.fillStyle = `rgba(8,12,32,${dark})`;
    ctx.fillRect(0, 0, cam.cw, cam.ch);

    // Halos lumineux
    ctx.globalCompositeOperation = 'lighter';
    for (const b of game.buildings) {
      if (!b.built || !b.active) continue;
      const def = b.def;
      if (!def.lamp && !def.stage && !def.entrance) continue;
      const p = cam.worldToScreen(b.cx, b.cy);
      const r = (def.stage ? 130 : def.lamp ? 40 + def.lamp * 60 : 45) * cam.zoom;
      const flick = def.stage && b.playing ? 0.65 + 0.35 * Math.sin(this.time * 7 + b.id) : 1;
      const g = ctx.createRadialGradient(p[0], p[1] - 10 * cam.zoom, 0, p[0], p[1] - 10 * cam.zoom, r);
      let col = '255,225,150';
      if (def.stage && b.playing) {
        const hue = (this.time * 50 + b.id * 60) % 360;
        col = hslToRgbStr(hue, 80, 60);
      } else if (def.id === 'laser') col = '120,255,210';
      g.addColorStop(0, `rgba(${col},${0.30 * dark * flick})`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p[0], p[1] - 10 * cam.zoom, r, 0, 6.3); ctx.fill();
    }

    // Faisceaux des projecteurs pendant les concerts
    for (const b of game.buildings) {
      if (!b.playing || !b.active) continue;
      const beams = game.buildings.filter(l =>
        l.active && l.def.cat === 'lumiere' && Math.hypot(l.cx - b.cx, l.cy - b.cy) < 16);
      for (const l of beams) {
        const p = cam.worldToScreen(l.cx, l.cy);
        const z = (l.def.height || 1) * LEVEL_H * cam.zoom;
        const ang = Math.sin(this.time * 1.7 + l.id) * 0.8;
        const len = 130 * cam.zoom;
        const hue = (this.time * 60 + l.id * 90) % 360;
        const g = ctx.createLinearGradient(p[0], p[1] - z, p[0] + Math.sin(ang) * len, p[1] - z - len * 0.8);
        g.addColorStop(0, `rgba(${hslToRgbStr(hue, 85, 62)},${0.30 * dark})`);
        g.addColorStop(1, `rgba(${hslToRgbStr(hue, 85, 62)},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(p[0], p[1] - z);
        ctx.lineTo(p[0] + Math.sin(ang) * len - 14 * cam.zoom, p[1] - z - len * 0.8);
        ctx.lineTo(p[0] + Math.sin(ang) * len + 14 * cam.zoom, p[1] - z - len * 0.8);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }

  // ----------------------------------------------------------
  drawSelection(game) {
    const b = game.selected;
    if (!b) return;
    const ctx = this.ctx, cam = this.cam;
    ctx.strokeStyle = '#7bf0c8';
    ctx.lineWidth = Math.max(1.5, 2.5 * cam.zoom);
    tileDiamond(ctx, cam, b.x, b.y, b.w, b.h);
    ctx.stroke();
    if (b.audience) {
      ctx.strokeStyle = 'rgba(224,86,122,.75)';
      ctx.setLineDash([7 * cam.zoom, 5 * cam.zoom]);
      tileDiamond(ctx, cam, b.audience.x, b.audience.y, b.audience.w, b.audience.h);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (b.def.security) this.drawRadius(b.cx, b.cy, b.def.security.radius, 'rgba(227,93,93,.5)');
    if (b.def.distrib) this.drawRadius(b.cx, b.cy, b.def.distrib.radius, 'rgba(240,201,74,.6)');
    if (b.def.emit) this.drawRadius(b.cx, b.cy, b.def.emit.radius, 'rgba(123,240,200,.45)');
  }

  drawRadius(cx, cy, r, color) {
    const ctx = this.ctx, cam = this.cam;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let a = 0; a <= 64; a++) {
      const t = (a / 64) * Math.PI * 2;
      const p = cam.worldToScreen(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
      a === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
  }

  // ----------------------------------------------------------
  drawGhost(game) {
    const def = game.tool, hov = game.hoverTile;
    if (!def || !hov) return;
    const ctx = this.ctx, cam = this.cam;
    const [x, y] = hov;
    const rot = game.toolRot || 0;
    const ok = canPlace(game, def, x, y, rot).ok && (def.tool === 'bulldoze' || game.money >= (def.cost || 0));

    if (def.tool === 'bulldoze') {
      ctx.strokeStyle = '#e35d5d'; ctx.lineWidth = 2;
      tileDiamond(ctx, cam, x, y); ctx.stroke();
      ctx.fillStyle = 'rgba(227,93,93,.25)'; ctx.fill();
      return;
    }

    ctx.globalAlpha = 0.65;
    if (def.tool === 'path' || def.tool === 'cable' || def.tool === 'fence') {
      const col = ok ? (def.color || '#7bf0c8') : '#e35d5d';
      fillTile(ctx, cam, x, y, col);
    } else {
      const { w, h } = footprint(def, x, y, rot);
      isoBox(ctx, cam, x, y, w, h, def.height || 1, ok ? (def.color || '#7bf0c8') : '#e35d5d',
        { outline: ok ? '#ffffff' : '#ff9d9d' });
      // repère de façade
      const dir = [[0, 1], [1, 0], [0, -1], [-1, 0]][rot % 4];
      const fx = x + w / 2 + dir[0] * (w / 2 + 0.35);
      const fy = y + h / 2 + dir[1] * (h / 2 + 0.35);
      ctx.globalAlpha = 0.9;
      fillTile(ctx, cam, fx - 0.3, fy - 0.3, '#ffffff', 0.6, 0.6);
      ctx.globalAlpha = 0.65;
      const aud = audienceRect(def, x, y, rot);
      if (aud) {
        ctx.globalAlpha = 0.28;
        fillTile(ctx, cam, aud.x, aud.y, '#e0567a', aud.w, aud.h);
        ctx.globalAlpha = 0.65;
      }
    }
    ctx.globalAlpha = 1;
  }

  // ----------------------------------------------------------
  drawIncidents(game, env) {
    for (const inc of game.incidents) drawIncident(this.ctx, this.cam, inc, env);
  }

  // ----------------------------------------------------------
  drawWeatherFx(game, dark) {
    const w = game.weather;
    if (!w || (w.id !== 'RAIN' && w.id !== 'STORM')) return;
    const ctx = this.ctx, cam = this.cam;
    const n = w.id === 'STORM' ? 260 : 140;
    ctx.strokeStyle = `rgba(180,205,235,${w.id === 'STORM' ? 0.45 : 0.3})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const s = (i * 9301 + 49297) % 233280 / 233280;
      const x = (s * cam.cw + this.time * 60) % cam.cw;
      const y = ((i * 7919) % cam.ch + this.time * (w.id === 'STORM' ? 900 : 600)) % cam.ch;
      ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 11);
    }
    ctx.stroke();
    if (w.id === 'STORM' && Math.sin(this.time * 0.7) > 0.985) {
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(0, 0, cam.cw, cam.ch);
    }
  }
}

function hslToRgbStr(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `${Math.round(f(0) * 255)},${Math.round(f(8) * 255)},${Math.round(f(4) * 255)}`;
}
