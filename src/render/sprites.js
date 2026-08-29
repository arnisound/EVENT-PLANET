// ============================================================
//  Primitives de dessin isométrique & rendu des constructions
// ------------------------------------------------------------
//  Tout est dessiné en vectoriel : volumes extrudés, toitures à
//  deux pentes, cylindres, bâches, mâts en treillis… Chaque
//  construction connaît son orientation (b.rot, 0-3) et présente
//  sa façade du bon côté.
// ============================================================

import { TILE_W, TILE_H, LEVEL_H, TERRAIN } from '../core/config.js';
import { shade, clamp } from '../core/utils.js';

const K = (cam) => LEVEL_H * cam.zoom;      // hauteur d'un « étage » à l'écran

/** HSL -> hexadécimal (shade/shadeMix ne savent lire que de l'hexa) */
export function hslHex(h, sat, l) {
  sat /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = sat * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return '#' + ((1 << 24) | (f(0) << 16) | (f(8) << 8) | f(4)).toString(16).slice(1);
}

// ------------------------------------------------------------
//  Primitives de base
// ------------------------------------------------------------
export function tileDiamond(ctx, cam, x, y, w = 1, h = 1) {
  const p1 = cam.worldToScreen(x, y);
  const p2 = cam.worldToScreen(x + w, y);
  const p3 = cam.worldToScreen(x + w, y + h);
  const p4 = cam.worldToScreen(x, y + h);
  ctx.beginPath();
  ctx.moveTo(p1[0], p1[1]);
  ctx.lineTo(p2[0], p2[1]);
  ctx.lineTo(p3[0], p3[1]);
  ctx.lineTo(p4[0], p4[1]);
  ctx.closePath();
  return [p1, p2, p3, p4];
}

export function fillTile(ctx, cam, x, y, color, w = 1, h = 1) {
  tileDiamond(ctx, cam, x, y, w, h);
  ctx.fillStyle = color;
  ctx.fill();
  // le contour de la même teinte comble les coutures d'anticrénelage
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Polygone 3D quelconque : chaque point est [x, y, z(niveaux)] */
export function poly3(ctx, cam, pts, fill, stroke, lw) {
  const k = K(cam);
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const s = cam.worldToScreen(pts[i][0], pts[i][1]);
    const yy = s[1] - pts[i][2] * k;
    i ? ctx.lineTo(s[0], yy) : ctx.moveTo(s[0], yy);
  }
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}

/** Panneau vertical entre deux points du sol */
export function vQuad(ctx, cam, p0, p1, z0, z1, fill, stroke, lw) {
  poly3(ctx, cam, [
    [p0[0], p0[1], z0], [p1[0], p1[1], z0],
    [p1[0], p1[1], z1], [p0[0], p0[1], z1],
  ], fill, stroke, lw);
}

/** Segment 3D */
export function line3(ctx, cam, a, b, color, lw) {
  const k = K(cam);
  const sa = cam.worldToScreen(a[0], a[1]);
  const sb = cam.worldToScreen(b[0], b[1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(sa[0], sa[1] - a[2] * k);
  ctx.lineTo(sb[0], sb[1] - b[2] * k);
  ctx.stroke();
}

/**
 * Boîte extrudée occupant [x,x+w) x [y,y+h).
 * opts.base : altitude de départ (structures suspendues, toitures).
 */
export function isoBox(ctx, cam, x, y, w, h, lv, color, opts = {}) {
  const base = opts.base || 0;
  const top = base + lv;
  const dark = opts.dark || 0;
  const cTop = shade(color, 0.16 - dark);
  const cL = shade(color, -0.24 - dark);
  const cR = shade(color, -0.05 - dark);

  // face avant-gauche (y+h)
  poly3(ctx, cam, [[x, y + h, base], [x + w, y + h, base], [x + w, y + h, top], [x, y + h, top]], cL);
  // face avant-droite (x+w)
  poly3(ctx, cam, [[x + w, y, base], [x + w, y + h, base], [x + w, y + h, top], [x + w, y, top]], cR);
  // dessus
  poly3(ctx, cam, [[x, y, top], [x + w, y, top], [x + w, y + h, top], [x, y + h, top]], cTop,
    opts.outline, opts.outlineWidth || 1.5);
  return { top, base };
}

/** Toiture à deux pentes. ridgeX : le faîtage suit l'axe des x. */
export function gableRoof(ctx, cam, x, y, w, h, z0, z1, color, ridgeX, dark = 0) {
  const cA = shade(color, 0.10 - dark), cB = shade(color, -0.16 - dark);
  const cE = shade(color, -0.05 - dark);
  if (ridgeX) {
    const ym = y + h / 2;
    poly3(ctx, cam, [[x, y, z0], [x + w, y, z0], [x + w, ym, z1], [x, ym, z1]], cA);
    poly3(ctx, cam, [[x, y + h, z0], [x + w, y + h, z0], [x + w, ym, z1], [x, ym, z1]], cB);
    poly3(ctx, cam, [[x, y, z0], [x, y + h, z0], [x, ym, z1]], cE);
    poly3(ctx, cam, [[x + w, y, z0], [x + w, y + h, z0], [x + w, ym, z1]], cE);
  } else {
    const xm = x + w / 2;
    poly3(ctx, cam, [[x, y, z0], [x, y + h, z0], [xm, y + h, z1], [xm, y, z1]], cA);
    poly3(ctx, cam, [[x + w, y, z0], [x + w, y + h, z0], [xm, y + h, z1], [xm, y, z1]], cB);
    poly3(ctx, cam, [[x, y, z0], [x + w, y, z0], [xm, y, z1]], cE);
    poly3(ctx, cam, [[x, y + h, z0], [x + w, y + h, z0], [xm, y + h, z1]], cE);
  }
}

/** Cylindre vertical (mât, fût, tronc, poubelle…) */
export function isoCyl(ctx, cam, cx, cy, r, z0, z1, color, dark = 0) {
  const k = K(cam);
  const c = cam.worldToScreen(cx, cy);
  const rx = r * (TILE_W / 2) * cam.zoom;
  const ry = r * (TILE_H / 2) * cam.zoom;
  const yT = c[1] - z1 * k, yB = c[1] - z0 * k;
  ctx.fillStyle = shade(color, -0.16 - dark);
  ctx.beginPath();
  ctx.moveTo(c[0] - rx, yT);
  ctx.lineTo(c[0] - rx, yB);
  ctx.ellipse(c[0], yB, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(c[0] + rx, yT);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shade(color, 0.14 - dark);
  ctx.beginPath();
  ctx.ellipse(c[0], yT, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Masse arrondie (feuillage, ballon, coussin) */
export function blob(ctx, cam, cx, cy, r, z, color, squash = 0.78) {
  const k = K(cam);
  const c = cam.worldToScreen(cx, cy);
  const rx = r * (TILE_W / 2) * cam.zoom;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(c[0], c[1] - z * k, rx, rx * squash, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Mât en treillis (tour d'éclairage, tour de surveillance) */
export function lattice(ctx, cam, cx, cy, r, z0, z1, color, cam_zoom) {
  const k = K(cam);
  const c = cam.worldToScreen(cx, cy);
  const rx = r * (TILE_W / 2) * cam.zoom;
  const yT = c[1] - z1 * k, yB = c[1] - z0 * k;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, 1.6 * cam.zoom);
  ctx.beginPath();
  ctx.moveTo(c[0] - rx, yB); ctx.lineTo(c[0] - rx, yT);
  ctx.moveTo(c[0] + rx, yB); ctx.lineTo(c[0] + rx, yT);
  ctx.stroke();
  ctx.lineWidth = Math.max(0.6, 1 * cam.zoom);
  ctx.beginPath();
  const n = Math.max(3, Math.round((yB - yT) / (9 * cam.zoom)));
  for (let i = 0; i < n; i++) {
    const ya = yB + (yT - yB) * (i / n);
    const yb = yB + (yT - yB) * ((i + 1) / n);
    ctx.moveTo(c[0] - rx, ya); ctx.lineTo(c[0] + rx, yb);
    ctx.moveTo(c[0] + rx, ya); ctx.lineTo(c[0] - rx, yb);
  }
  ctx.stroke();
}

// ------------------------------------------------------------
//  Orientation
// ------------------------------------------------------------
/** alongX : la façade suit l'axe x. flip : la façade est du côté des petits indices. */
export function orient(b) {
  const rot = b.rot || 0;
  return { rot, alongX: rot % 2 === 0, flip: rot >= 2 };
}

/** Segment parallèle à la façade, à la profondeur relative t (0 = fond, 1 = façade) */
export function faceLine(b, t) {
  const { alongX, flip } = orient(b);
  if (alongX) {
    const y = flip ? b.y + b.h * (1 - t) : b.y + b.h * t;
    return [[b.x, y], [b.x + b.w, y]];
  }
  const x = flip ? b.x + b.w * (1 - t) : b.x + b.w * t;
  return [[x, b.y], [x, b.y + b.h]];
}

/** Rectangle du fond, de profondeur d */
export function backRect(b, d) {
  const { alongX, flip } = orient(b);
  if (alongX) return flip ? [b.x, b.y + b.h - d, b.w, d] : [b.x, b.y, b.w, d];
  return flip ? [b.x + b.w - d, b.y, d, b.h] : [b.x, b.y, d, b.h];
}

/** Rectangle de la façade, de profondeur d */
export function frontRect(b, d) {
  const { alongX, flip } = orient(b);
  if (alongX) return flip ? [b.x, b.y, b.w, d] : [b.x, b.y + b.h - d, b.w, d];
  return flip ? [b.x, b.y, d, b.h] : [b.x + b.w - d, b.y, d, b.h];
}

export function faceWidth(b) { return orient(b).alongX ? b.w : b.h; }
export function faceDepth(b) { return orient(b).alongX ? b.h : b.w; }

/** Point sur la façade : u = position latérale 0..1, v = décalage vers l'extérieur */
export function facePoint(b, u, v = 0) {
  const { alongX, flip } = orient(b);
  if (alongX) {
    const y = flip ? b.y - v : b.y + b.h + v;
    return [b.x + u * b.w, y];
  }
  const x = flip ? b.x - v : b.x + b.w + v;
  return [x, b.y + u * b.h];
}

// ------------------------------------------------------------
//  Sol
// ------------------------------------------------------------
const GRASS_A = '#54783a', GRASS_B = '#6d9349';
const DIRT_C = '#8a7551', MUD_C = '#5a4630';

export function shadeMix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

export function groundColor(grid, i) {
  const t = grid.terrain[i];
  const v = grid.tint ? grid.tint[i] : 0.5;
  let base = t === TERRAIN.GRASS ? shadeMix(GRASS_A, GRASS_B, v) : shadeMix(DIRT_C, '#7a6746', v);
  const mud = grid.mud[i];
  if (mud > 0.04) base = shadeMix(base, MUD_C, clamp(mud * 0.82, 0, 0.8));
  return base;
}

// ------------------------------------------------------------
//  Aiguillage
// ------------------------------------------------------------
export function drawBuilding(ctx, cam, b, env) {
  const def = b.def;
  const zoom = cam.zoom;

  // --- Chantier -------------------------------------------
  if (!b.built) { drawSite(ctx, cam, b, env); return; }

  const dark = b.broken ? 0.12 : 0;
  const off = (def.power || 0) > 0 && !b.powered;
  const color = off ? shadeMix(def.color || '#888', '#4a4f57', 0.5) : (def.color || '#888');

  const fn = DRAW[def.id] || DRAW_CAT[def.cat] || drawGenericBox;
  fn(ctx, cam, b, env, color, dark);

  // --- Indicateurs ---------------------------------------
  if ((off || b.broken) && zoom > 0.4) {
    const p = cam.worldToScreen(b.cx, b.cy);
    const yy = p[1] - ((def.height || 1) * LEVEL_H + 14) * zoom;
    ctx.font = `${Math.round(14 * clamp(zoom, 0.6, 1.4))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText(b.broken ? '🛠️' : '⚡', p[0], yy);
    ctx.textAlign = 'left';
  }
}

function drawSite(ctx, cam, b, env) {
  const zoom = cam.zoom;
  const def = b.def;
  const p = b.progress / b.buildTime;
  isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.05, '#6b5f4a', { dark: 0.05 });

  // structure en cours de montage
  const hh = Math.max(0.1, (def.height || 1) * p);
  isoBox(ctx, cam, b.x + 0.2, b.y + 0.2, b.w - 0.4, b.h - 0.4, hh,
    shadeMix(def.color || '#999', '#8a8577', 0.55), { dark: 0.08 });

  // échafaudage
  ctx.strokeStyle = 'rgba(210,190,140,.55)';
  ctx.lineWidth = Math.max(0.8, 1.2 * zoom);
  for (const [ux, uy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    line3(ctx, cam, [b.x + ux * b.w, b.y + uy * b.h, 0], [b.x + ux * b.w, b.y + uy * b.h, hh + 0.25],
      'rgba(220,200,150,.6)', Math.max(0.8, 1.3 * zoom));
  }
  // rubalise
  ctx.strokeStyle = '#f4c95d';
  ctx.lineWidth = Math.max(1, 2 * zoom);
  ctx.setLineDash([6 * zoom, 5 * zoom]);
  tileDiamond(ctx, cam, b.x, b.y, b.w, b.h);
  ctx.stroke();
  ctx.setLineDash([]);

  if (zoom > 0.5) {
    const c = cam.worldToScreen(b.cx, b.cy);
    drawProgressBar(ctx, c[0], c[1] - (hh * LEVEL_H + 16) * zoom, 34 * zoom, 5 * zoom, p, '#f4c95d');
  }
}

function drawProgressBar(ctx, x, y, w, h, p, color) {
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(x - w / 2, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2 + 1, y + 1, (w - 2) * clamp(p, 0, 1), h - 2);
}

function drawGenericBox(ctx, cam, b, env, color, dark) {
  isoBox(ctx, cam, b.x + 0.08, b.y + 0.08, b.w - 0.16, b.h - 0.16, b.def.height || 1, color, { dark });
}

// ============================================================
//  SCÈNES
// ============================================================
function drawStage(ctx, cam, b, env, color, dark) {
  const zoom = cam.zoom;
  const H = b.def.height || 2;
  const deck = 0.45;
  const depth = faceDepth(b);
  const backD = Math.max(0.9, depth * 0.24);
  const towerW = Math.min(1.5, faceWidth(b) * 0.12);
  const playing = b.playing && !b.playing.failed && b.active;
  const t = env.time;
  const { alongX } = orient(b);

  // plateau
  isoBox(ctx, cam, b.x, b.y, b.w, b.h, deck * 0.7, '#2f2823', { dark });
  isoBox(ctx, cam, b.x + 0.12, b.y + 0.12, b.w - 0.24, b.h - 0.24, deck, '#4d4238', { dark });

  // fond de scène (bâche / mur LED)
  const wall = faceLine(b, backD / depth);
  if (playing) {
    const a = cam.worldToScreen(wall[0][0], wall[0][1]);
    const c = cam.worldToScreen(wall[1][0], wall[1][1]);
    const g = ctx.createLinearGradient(a[0], a[1] - H * LEVEL_H * zoom, c[0], c[1]);
    g.addColorStop(0, `hsl(${(t * 45) % 360},70%,${36 + Math.sin(t * 3) * 12}%)`);
    g.addColorStop(0.55, `hsl(${(t * 45 + 70) % 360},74%,24%)`);
    g.addColorStop(1, `hsl(${(t * 45 + 160) % 360},70%,32%)`);
    vQuad(ctx, cam, wall[0], wall[1], deck, H * 0.99, g);
  } else {
    vQuad(ctx, cam, wall[0], wall[1], deck, H * 0.97, b.active ? '#1a1d25' : '#141720');
  }

  // tours de structure aux deux extrémités
  const [bx, by, bw, bh] = backRect(b, backD);
  if (alongX) {
    isoBox(ctx, cam, bx, by, towerW, bh, H, shade(color, -0.16), { dark });
    isoBox(ctx, cam, bx + bw - towerW, by, towerW, bh, H, shade(color, -0.16), { dark });
  } else {
    isoBox(ctx, cam, bx, by, bw, towerW, H, shade(color, -0.16), { dark });
    isoBox(ctx, cam, bx, by + bh - towerW, bw, towerW, H, shade(color, -0.16), { dark });
  }

  // portique avant en treillis
  const front = faceLine(b, 1);
  const struct = shade('#39404a', dark ? -0.1 : 0.05);
  line3(ctx, cam, [front[0][0], front[0][1], deck], [front[0][0], front[0][1], H], struct, Math.max(1.5, 3.5 * zoom));
  line3(ctx, cam, [front[1][0], front[1][1], deck], [front[1][0], front[1][1], H], struct, Math.max(1.5, 3.5 * zoom));
  for (let k = 1; k <= 4; k++) {
    const z = deck + (H - deck) * k / 4;
    line3(ctx, cam, [front[0][0], front[0][1], z], [front[1][0], front[1][1], z],
      'rgba(255,255,255,.10)', Math.max(0.7, 1.2 * zoom));
  }

  // --- charpente : poutres longitudinales + fermes transversales ---
  const beam = shade('#3d444e', dark ? -0.12 : 0);
  const lw = Math.max(1, 2.4 * zoom);
  const eL = faceLine(b, 0), eR = faceLine(b, 1);
  line3(ctx, cam, [eL[0][0], eL[0][1], H], [eR[0][0], eR[0][1], H], beam, lw);
  line3(ctx, cam, [eL[1][0], eL[1][1], H], [eR[1][0], eR[1][1], H], beam, lw);
  const nBeams = Math.max(2, Math.round(faceWidth(b) / 2));
  for (let i = 1; i < nBeams; i++) {
    const u = i / nBeams;
    const a0 = alongX ? [b.x + u * b.w, eL[0][1]] : [eL[0][0], b.y + u * b.h];
    const a1 = alongX ? [b.x + u * b.w, eR[0][1]] : [eR[0][0], b.y + u * b.h];
    line3(ctx, cam, [a0[0], a0[1], H], [a1[0], a1[1], H], 'rgba(120,132,148,.55)', Math.max(0.7, 1.2 * zoom));
  }
  const nRibs = Math.max(2, Math.round(faceDepth(b) / 1.6));
  for (let i = 1; i < nRibs; i++) {
    const tt = i / nRibs;
    const l = faceLine(b, tt);
    line3(ctx, cam, [l[0][0], l[0][1], H], [l[1][0], l[1][1], H], 'rgba(120,132,148,.45)', Math.max(0.7, 1.1 * zoom));
  }

  // --- bâche translucide : on garde le fond de scène lisible ---
  const roofT = Math.min(0.48, (backD + 0.6) / depth);
  const rr = alongX
    ? (orient(b).flip ? [b.x - 0.3, b.y + b.h * (1 - roofT), b.w + 0.6, b.h * roofT + 0.3]
                      : [b.x - 0.3, b.y - 0.3, b.w + 0.6, b.h * roofT + 0.3])
    : (orient(b).flip ? [b.x + b.w * (1 - roofT), b.y - 0.3, b.w * roofT + 0.3, b.h + 0.6]
                      : [b.x - 0.3, b.y - 0.3, b.w * roofT + 0.3, b.h + 0.6]);
  ctx.save();
  ctx.globalAlpha = 0.55;
  gableRoof(ctx, cam, rr[0], rr[1], rr[2], rr[3], H, H + 0.4, '#333a44', alongX, dark);
  ctx.restore();

  // liseré lumineux le long de la poutre de façade
  line3(ctx, cam, [eR[0][0], eR[0][1], H], [eR[1][0], eR[1][1], H],
    playing ? hslHex((t * 45) % 360, 85, 60) : shade(color, -0.02), Math.max(1.5, 2.8 * zoom));

  // projecteurs accrochés au pont
  if (zoom > 0.5) {
    const nl = Math.max(3, Math.round(faceWidth(b) / 1.6));
    for (let i = 0; i < nl; i++) {
      const u = (i + 0.5) / nl;
      const pt = alongX ? [b.x + u * b.w, eR[0][1]] : [eR[0][0], b.y + u * b.h];
      const sc = cam.worldToScreen(pt[0], pt[1]);
      ctx.fillStyle = playing ? hslHex((t * 70 + i * 45) % 360, 88, 62) : '#565d68';
      ctx.beginPath();
      ctx.ellipse(sc[0], sc[1] - H * LEVEL_H * zoom + 3 * zoom, 2.4 * zoom, 1.9 * zoom, 0, 0, 6.3);
      ctx.fill();
    }
  }

  // barrière de fosse
  const bar0 = facePoint(b, 0, 0.4), bar1 = facePoint(b, 1, 0.4);
  vQuad(ctx, cam, bar0, bar1, 0, 0.32, 'rgba(200,212,228,.30)', 'rgba(220,230,245,.65)', Math.max(1, 1.3 * zoom));

  // enseigne
  if (zoom > 0.45) {
    const mid = faceLine(b, backD / depth);
    const c = cam.worldToScreen((mid[0][0] + mid[1][0]) / 2, (mid[0][1] + mid[1][1]) / 2);
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(11 * clamp(zoom, 0.7, 1.4))}px system-ui`;
    ctx.fillStyle = playing ? 'rgba(255,255,255,.96)' : 'rgba(206,213,224,.72)';
    ctx.fillText(b.playing ? b.playing.artist.name : b.def.name, c[0], c[1] - (H + 0.62) * LEVEL_H * zoom);
    ctx.textAlign = 'left';
  }
}

// ============================================================
//  SON
// ============================================================
function speakerCab(ctx, cam, x, y, w, h, z0, z1, color, dark, grille = true) {
  isoBox(ctx, cam, x, y, w, h, z1 - z0, color, { dark, base: z0 });
  if (!grille) return;
  const p0 = [x, y + h], p1 = [x + w, y + h];
  vQuad(ctx, cam, [p0[0] + w * 0.12, p0[1]], [p1[0] - w * 0.12, p1[1]],
    z0 + (z1 - z0) * 0.15, z1 - (z1 - z0) * 0.15, 'rgba(12,14,18,.75)');
}

function drawSound(ctx, cam, b, env, color, dark) {
  const def = b.def;
  const zoom = cam.zoom;
  const pulse = b.active && env.anyShow ? 0.5 + 0.5 * Math.sin(env.time * 9 + b.id) : 0;

  if (def.id === 'linearray') {
    // grappe suspendue à un pont
    const { alongX } = orient(b);
    const cw = alongX ? b.w * 0.8 : b.w * 0.55;
    const ch = alongX ? b.h * 0.55 : b.h * 0.8;
    const ox = b.x + (b.w - cw) / 2, oy = b.y + (b.h - ch) / 2;
    lattice(ctx, cam, b.cx, b.cy, 0.32, 0, 2.9, '#4a515c');
    for (let i = 0; i < 6; i++) {
      const z = 0.35 + i * 0.4;
      const t = i / 5;
      const inset = 0.06 * t;
      speakerCab(ctx, cam, ox + inset, oy + inset, cw - inset * 2, ch - inset * 2, z, z + 0.36,
        shade(color, i % 2 ? 0.03 : -0.03), dark + i * 0.012);
    }
    if (pulse > 0.1) {
      const c = cam.worldToScreen(b.cx, facePoint(b, 0.5, 0.1)[1]);
      ctx.strokeStyle = `rgba(120,200,255,${0.18 * pulse})`;
      ctx.lineWidth = 2 * zoom;
      ctx.beginPath();
      ctx.ellipse(c[0], c[1] - 34 * zoom, (14 + pulse * 8) * zoom, (8 + pulse * 4) * zoom, 0, 0, 6.3);
      ctx.stroke();
    }
    return;
  }

  if (def.id === 'mixdesk' || def.id === 'videodesk') {
    // régie sous chapiteau
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.12, '#3a3f47', { dark });
    isoBox(ctx, cam, b.x + 0.25, b.y + 0.25, b.w - 0.5, b.h - 0.5, 0.62, shade(color, -0.15), { dark });
    for (const [ux, uy] of [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]]) {
      line3(ctx, cam, [b.x + ux * b.w, b.y + uy * b.h, 0], [b.x + ux * b.w, b.y + uy * b.h, 1.25],
        '#525963', Math.max(1, 1.8 * cam.zoom));
    }
    gableRoof(ctx, cam, b.x - 0.15, b.y - 0.15, b.w + 0.3, b.h + 0.3, 1.25, 1.62,
      def.id === 'mixdesk' ? '#2d3742' : '#3a2f4d', orient(b).alongX, dark);
    // écrans
    if (cam.zoom > 0.6) {
      const c = cam.worldToScreen(b.cx, b.cy);
      ctx.fillStyle = b.active ? 'rgba(110,220,255,.85)' : 'rgba(90,95,105,.7)';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(c[0] - 9 * cam.zoom + i * 7 * cam.zoom, c[1] - 22 * cam.zoom, 4.5 * cam.zoom, 5 * cam.zoom);
      }
    }
    return;
  }

  if (def.id === 'subwoofer') {
    speakerCab(ctx, cam, b.x + 0.06, b.y + 0.06, b.w - 0.12, b.h - 0.12, 0, 0.78, color, dark, false);
    const f = faceLine(b, 1);
    vQuad(ctx, cam, f[0], f[1], 0.08, 0.7, '#15181d');
    const c = cam.worldToScreen((f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2);
    ctx.fillStyle = '#23272e';
    for (const dx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(c[0] + dx * 9 * zoom, c[1] - 12 * zoom - pulse * zoom, 7 * zoom, 7 * zoom * 0.55, 0, 0, 6.3);
      ctx.fill();
    }
    return;
  }

  // enceinte de façade : deux caissons empilés
  speakerCab(ctx, cam, b.x + 0.14, b.y + 0.14, b.w - 0.28, b.h - 0.28, 0, 0.62, color, dark);
  speakerCab(ctx, cam, b.x + 0.2, b.y + 0.2, b.w - 0.4, b.h - 0.4, 0.62, 1.08, shade(color, 0.05), dark);
}

// ============================================================
//  LUMIÈRE
// ============================================================
function drawLight(ctx, cam, b, env, color, dark) {
  const def = b.def;
  const zoom = cam.zoom;
  const on = b.active && (env.dark > 0.12 || def.id === 'laser');
  const k = K(cam);

  if (def.id === 'lighttower') {
    isoBox(ctx, cam, b.x + 0.15, b.y + 0.15, b.w - 0.3, b.h - 0.3, 0.22, '#3d434c', { dark });
    lattice(ctx, cam, b.cx, b.cy, 0.34, 0.22, 3.0, '#5b636e');
    const c = cam.worldToScreen(b.cx, b.cy);
    // rampe de projecteurs
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const px = c[0] + Math.cos(ang) * 9 * zoom;
      const py = c[1] - 3.0 * k + Math.sin(ang) * 4 * zoom;
      ctx.fillStyle = on ? '#ffe9a8' : '#6b7280';
      ctx.beginPath(); ctx.ellipse(px, py, 3.4 * zoom, 2.4 * zoom, 0, 0, 6.3); ctx.fill();
    }
    return;
  }

  if (def.id === 'laser') {
    isoBox(ctx, cam, b.x + 0.28, b.y + 0.28, 0.44, 0.44, 0.28, '#2a2f36', { dark });
    isoCyl(ctx, cam, b.cx, b.cy, 0.26, 0.28, 0.86, shade(color, -0.25), dark);
    const c = cam.worldToScreen(b.cx, b.cy);
    ctx.fillStyle = b.active ? '#9dffe0' : '#5a6068';
    ctx.beginPath(); ctx.ellipse(c[0], c[1] - 0.94 * k, 4 * zoom, 3 * zoom, 0, 0, 6.3); ctx.fill();
    if (b.active && env.anyShow) {
      ctx.strokeStyle = `rgba(140,255,220,${0.25 + 0.25 * Math.sin(env.time * 12 + b.id)})`;
      ctx.lineWidth = 1.2 * zoom;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(c[0], c[1] - 0.94 * k);
        ctx.lineTo(c[0] + i * 16 * zoom, c[1] - 0.94 * k - 30 * zoom);
        ctx.stroke();
      }
    }
    return;
  }

  if (def.id === 'spotlight') {
    // trépied + lyre
    const c = cam.worldToScreen(b.cx, b.cy);
    ctx.strokeStyle = '#3f454e';
    ctx.lineWidth = Math.max(1, 1.5 * zoom);
    ctx.beginPath();
    for (const a of [0, 2.1, 4.2]) {
      ctx.moveTo(c[0] + Math.cos(a) * 7 * zoom, c[1] + Math.sin(a) * 3.5 * zoom);
      ctx.lineTo(c[0], c[1] - 1.05 * k);
    }
    ctx.stroke();
    const swing = Math.sin(env.time * 1.6 + b.id) * 3.5 * zoom;
    ctx.fillStyle = shade(color, -0.2);
    ctx.beginPath();
    ctx.ellipse(c[0], c[1] - 1.15 * k, 5.5 * zoom, 4 * zoom, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = on ? '#ffeaa0' : '#6b7280';
    ctx.beginPath();
    ctx.ellipse(c[0] + swing, c[1] - 1.05 * k, 3.2 * zoom, 2.4 * zoom, 0, 0, 6.3);
    ctx.fill();
    return;
  }

  // barre à LED
  const c = cam.worldToScreen(b.cx, b.cy);
  isoCyl(ctx, cam, b.cx, b.cy, 0.1, 0, 0.85, '#41474f', dark);
  const f = faceLine(b, 1);
  vQuad(ctx, cam, [f[0][0] + 0.1, f[0][1]], [f[1][0] - 0.1, f[1][1]], 0.85, 1.05, shade(color, -0.3));
  if (zoom > 0.55) {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = on ? `hsl(${(env.time * 60 + i * 40 + b.id * 20) % 360},85%,62%)` : '#5b6068';
      ctx.fillRect(c[0] - 9 * zoom + i * 4 * zoom, c[1] - 0.99 * k, 2.4 * zoom, 3 * zoom);
    }
  }
}

// ============================================================
//  VIDÉO
// ============================================================
function drawVideo(ctx, cam, b, env, color, dark) {
  const def = b.def;
  if (def.id === 'videodesk') return drawSound(ctx, cam, b, env, color, dark);

  const zoom = cam.zoom;
  const H = def.height || 2;
  const f = faceLine(b, 0.5);
  // pieds
  line3(ctx, cam, [f[0][0], f[0][1], 0], [f[0][0], f[0][1], H], '#2f343c', Math.max(1.5, 3 * zoom));
  line3(ctx, cam, [f[1][0], f[1][1], 0], [f[1][0], f[1][1], H], '#2f343c', Math.max(1.5, 3 * zoom));
  // cadre
  vQuad(ctx, cam, f[0], f[1], H * 0.28, H, '#1b1e24');
  // dalle
  const inset = 0.08;
  const p0 = [f[0][0] + (f[1][0] - f[0][0]) * inset, f[0][1] + (f[1][1] - f[0][1]) * inset];
  const p1 = [f[1][0] - (f[1][0] - f[0][0]) * inset, f[1][1] - (f[1][1] - f[0][1]) * inset];
  if (b.active) {
    const t = env.time;
    const a = cam.worldToScreen(p0[0], p0[1]);
    const c = cam.worldToScreen(p1[0], p1[1]);
    const g = ctx.createLinearGradient(a[0], a[1] - H * LEVEL_H * zoom, c[0], c[1]);
    g.addColorStop(0, `hsl(${(t * 60) % 360},74%,48%)`);
    g.addColorStop(0.5, `hsl(${(t * 60 + 60) % 360},74%,30%)`);
    g.addColorStop(1, `hsl(${(t * 60 + 140) % 360},74%,44%)`);
    vQuad(ctx, cam, p0, p1, H * 0.33, H * 0.95, g);
  } else {
    vQuad(ctx, cam, p0, p1, H * 0.33, H * 0.95, '#191c22');
  }
}

// ============================================================
//  STANDS
// ============================================================
function stripedAwning(ctx, cam, b, z, out, colA, colB, dark) {
  const n = Math.max(3, Math.round(faceWidth(b) * 2));
  for (let i = 0; i < n; i++) {
    const u0 = i / n, u1 = (i + 1) / n;
    const a = facePoint(b, u0, 0), c = facePoint(b, u1, 0);
    const a2 = facePoint(b, u0, out), c2 = facePoint(b, u1, out);
    poly3(ctx, cam, [
      [a[0], a[1], z], [c[0], c[1], z],
      [c2[0], c2[1], z - 0.18], [a2[0], a2[1], z - 0.18],
    ], shade(i % 2 ? colA : colB, -0.04 - dark));
  }
}

function drawStand(ctx, cam, b, env, color, dark) {
  const def = b.def;
  const zoom = cam.zoom;
  const busy = b.queue && b.queue.length > 0;

  if (def.id === 'foodtruck') return drawTruck(ctx, cam, b, env, color, dark);
  if (def.id === 'chillzone') return drawChill(ctx, cam, b, env, color, dark);
  if (def.id === 'waterpoint') return drawWaterPoint(ctx, cam, b, env, color, dark);

  const bodyH = 0.9;
  const [bx, by, bw, bh] = backRect(b, faceDepth(b) * 0.72);
  // corps du stand
  isoBox(ctx, cam, bx, by, bw, bh, bodyH, shade(color, -0.12), { dark });
  // comptoir en façade
  const [fx, fy, fw, fh] = frontRect(b, faceDepth(b) * 0.34);
  isoBox(ctx, cam, fx, fy, fw, fh, 0.52, shade('#6b4a33', 0.06 - dark), { dark });

  // poteaux + toiture
  for (const u of [0.02, 0.98]) {
    const p = facePoint(b, u, 0.05);
    line3(ctx, cam, [p[0], p[1], 0], [p[0], p[1], 1.35], '#4c4136', Math.max(1, 1.8 * zoom));
  }
  gableRoof(ctx, cam, b.x - 0.2, b.y - 0.2, b.w + 0.4, b.h + 0.4, 1.32, 1.72,
    shade(color, 0.1), orient(b).alongX, dark);
  stripedAwning(ctx, cam, b, 1.34, 0.42, shade(color, 0.28), '#f2efe4', dark);

  // détails
  if (zoom > 0.6) {
    const c = cam.worldToScreen(b.cx, b.cy);
    if (def.service && def.service.need === 'thirst') {
      // tireuses
      ctx.fillStyle = '#c9ccd2';
      const n = Math.min(5, Math.round(faceWidth(b)));
      for (let i = 0; i < n; i++) {
        const p = facePoint(b, (i + 0.5) / n, -0.15);
        const s = cam.worldToScreen(p[0], p[1]);
        ctx.fillRect(s[0] - 1.2 * zoom, s[1] - 15 * zoom, 2.4 * zoom, 6 * zoom);
      }
    } else if (def.id === 'merch') {
      ctx.fillStyle = '#e6e1f5';
      for (let i = 0; i < 3; i++) {
        const p = facePoint(b, 0.2 + i * 0.3, -0.3);
        const s = cam.worldToScreen(p[0], p[1]);
        ctx.fillRect(s[0] - 3 * zoom, s[1] - 22 * zoom, 6 * zoom, 8 * zoom);
      }
    }
    if (busy) {
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.font = `${Math.round(9 * zoom)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('•'.repeat(Math.min(5, b.queue.length)), c[0], c[1] - 34 * zoom);
      ctx.textAlign = 'left';
    }
  }
}

function drawTruck(ctx, cam, b, env, color, dark) {
  const zoom = cam.zoom;
  const { alongX } = orient(b);
  // caisse
  const cabF = 0.32;
  let cab, box;
  if (alongX) {
    cab = [b.x, b.y + b.h * 0.15, b.w * cabF, b.h * 0.7];
    box = [b.x + b.w * cabF, b.y + b.h * 0.1, b.w * (1 - cabF), b.h * 0.8];
  } else {
    cab = [b.x + b.w * 0.15, b.y, b.w * 0.7, b.h * cabF];
    box = [b.x + b.w * 0.1, b.y + b.h * cabF, b.w * 0.8, b.h * (1 - cabF)];
  }
  isoBox(ctx, cam, cab[0], cab[1], cab[2], cab[3], 0.78, shade(color, -0.22), { dark, base: 0.16 });
  isoBox(ctx, cam, box[0], box[1], box[2], box[3], 1.15, color, { dark, base: 0.16 });
  // roues
  ctx.fillStyle = '#1c1f24';
  for (const u of [0.22, 0.78]) {
    for (const s of [-0.03, 1.03]) {
      const p = alongX ? [b.x + u * b.w, b.y + s * b.h] : [b.x + s * b.w, b.y + u * b.h];
      const q = cam.worldToScreen(p[0], p[1]);
      ctx.beginPath(); ctx.ellipse(q[0], q[1] - 3 * zoom, 3.4 * zoom, 2.6 * zoom, 0, 0, 6.3); ctx.fill();
    }
  }
  // guichet + auvent relevé
  const f = faceLine(b, 1);
  vQuad(ctx, cam, [f[0][0] + 0.25, f[0][1]], [f[1][0] - 0.25, f[1][1]], 0.55, 1.05, '#2a2e35');
  stripedAwning(ctx, cam, b, 1.3, 0.55, '#f0d7a8', shade(color, 0.25), dark);
  if (zoom > 0.65) {
    const c = cam.worldToScreen(b.cx, b.cy);
    ctx.font = `${Math.round(11 * zoom)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('🍔', c[0], c[1] - 30 * zoom);
    ctx.textAlign = 'left';
  }
}

function drawChill(ctx, cam, b, env, color, dark) {
  isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.08, shade('#8a7a53', -0.05 - dark), { dark });
  // lattes de terrasse
  const zoom = cam.zoom;
  ctx.strokeStyle = 'rgba(0,0,0,.12)';
  ctx.lineWidth = Math.max(0.5, 0.8 * zoom);
  for (let i = 1; i < b.w; i++) line3(ctx, cam, [b.x + i, b.y, 0.09], [b.x + i, b.y + b.h, 0.09], 'rgba(0,0,0,.14)', 1);
  // parasols
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const px = b.x + b.w * (0.3 + i * 0.42), py = b.y + b.h * (0.3 + j * 0.42);
      isoCyl(ctx, cam, px, py, 0.05, 0.08, 1.15, '#8b7355', dark);
      const col = (i + j) % 2 ? '#e0a24a' : '#7fb069';
      // toile conique en quartiers
      const sc = cam.worldToScreen(px, py);
      const rx = 0.78 * (TILE_W / 2) * zoom, ry = 0.78 * (TILE_H / 2) * zoom;
      const yTop = sc[1] - 1.42 * K(cam), yRim = sc[1] - 1.05 * K(cam);
      for (let q = 0; q < 6; q++) {
        const a0 = (q / 6) * Math.PI * 2, a1 = ((q + 1) / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(sc[0], yTop);
        ctx.lineTo(sc[0] + Math.cos(a0) * rx, yRim + Math.sin(a0) * ry);
        ctx.lineTo(sc[0] + Math.cos(a1) * rx, yRim + Math.sin(a1) * ry);
        ctx.closePath();
        ctx.fillStyle = shade(col, (q % 2 ? 0.14 : -0.04) - dark);
        ctx.fill();
      }
    }
  }
  // coussins
  for (let i = 0; i < 5; i++) {
    const px = b.x + 0.5 + (i * 1.37) % (b.w - 1);
    const py = b.y + 0.6 + ((i * 2.1) % (b.h - 1));
    blob(ctx, cam, px, py, 0.42, 0.16, ['#e35d5d', '#4ea8de', '#f4c95d', '#9d7cf0', '#57bd8a'][i], 0.62);
  }
}

function drawWaterPoint(ctx, cam, b, env, color, dark) {
  const zoom = cam.zoom;
  // vasque
  isoBox(ctx, cam, b.x + 0.1, b.y + 0.1, b.w - 0.2, b.h - 0.2, 0.42, shade('#7d8792', -0.05 - dark), { dark });
  const c = cam.worldToScreen(b.cx, b.cy);
  ctx.fillStyle = 'rgba(91,192,235,.85)';
  ctx.beginPath();
  ctx.ellipse(c[0], c[1] - 0.44 * K(cam), (b.w * 0.34) * TILE_W / 2 * zoom, (b.h * 0.34) * TILE_H / 2 * zoom, 0, 0, 6.3);
  ctx.fill();
  // colonne + robinets
  isoCyl(ctx, cam, b.cx, b.cy, 0.14, 0.42, 1.15, '#5bc0eb', dark);
  ctx.strokeStyle = '#cfd6de';
  ctx.lineWidth = Math.max(1, 1.4 * zoom);
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    ctx.beginPath();
    ctx.moveTo(c[0], c[1] - 1.0 * K(cam));
    ctx.lineTo(c[0] + Math.cos(a) * 5 * zoom, c[1] - 0.9 * K(cam) + Math.sin(a) * 2.5 * zoom);
    ctx.stroke();
  }
}

// ============================================================
//  SANITAIRES
// ============================================================
function drawSanitary(ctx, cam, b, env, color, dark) {
  const def = b.def;
  if (def.id === 'bin') {
    isoCyl(ctx, cam, b.cx, b.cy, 0.3, 0, 0.55, color, dark);
    isoCyl(ctx, cam, b.cx, b.cy, 0.33, 0.55, 0.63, shade(color, -0.25), dark);
    return;
  }
  if (def.id === 'foodcourt') return drawFoodCourt(ctx, cam, b, env, color, dark);

  const { alongX } = orient(b);
  const cols = Math.max(1, Math.round(alongX ? b.w : b.h));
  const rows = Math.max(1, Math.round(alongX ? b.h : b.w));
  const zoom = cam.zoom;

  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x = b.x + (alongX ? i : j);
      const y = b.y + (alongX ? j : i);
      const tone = (i + j) % 2 ? shade(color, -0.07) : color;
      // cabine
      isoBox(ctx, cam, x + 0.06, y + 0.06, 0.88, 0.88, 1.0, tone, { dark });
      // toit légèrement pentu
      gableRoof(ctx, cam, x + 0.0, y + 0.0, 1.0, 1.0, 1.0, 1.16, shade(color, -0.28), alongX, dark);
      // porte
      if (zoom > 0.5) {
        const dl = orient(b).flip
          ? [[x + 0.18, y + 0.06], [x + 0.82, y + 0.06]]
          : [[x + 0.18, y + 0.94], [x + 0.82, y + 0.94]];
        vQuad(ctx, cam, dl[0], dl[1], 0.08, 0.82, shade(color, -0.34));
        const s = cam.worldToScreen((dl[0][0] + dl[1][0]) / 2, (dl[0][1] + dl[1][1]) / 2);
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        ctx.beginPath(); ctx.arc(s[0] + 4 * zoom, s[1] - 12 * zoom, 1.1 * zoom, 0, 6.3); ctx.fill();
      }
    }
  }
}

function drawFoodCourt(ctx, cam, b, env, color, dark) {
  // chapiteau ouvert avec plusieurs comptoirs
  isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.1, '#6f5f45', { dark });
  for (const [ux, uy] of [[0.03, 0.03], [0.97, 0.03], [0.03, 0.97], [0.97, 0.97], [0.5, 0.03], [0.5, 0.97]]) {
    line3(ctx, cam, [b.x + ux * b.w, b.y + uy * b.h, 0], [b.x + ux * b.w, b.y + uy * b.h, 1.5],
      '#5a4d3d', Math.max(1, 2 * cam.zoom));
  }
  const [bx, by, bw, bh] = backRect(b, faceDepth(b) * 0.45);
  isoBox(ctx, cam, bx, by, bw, bh, 1.0, shade(color, -0.1), { dark });
  const [fx, fy, fw, fh] = frontRect(b, faceDepth(b) * 0.2);
  isoBox(ctx, cam, fx, fy, fw, fh, 0.55, '#6b4a33', { dark });
  gableRoof(ctx, cam, b.x - 0.3, b.y - 0.3, b.w + 0.6, b.h + 0.6, 1.5, 2.05, shade(color, 0.14),
    orient(b).alongX, dark);
  stripedAwning(ctx, cam, b, 1.52, 0.5, '#f2efe4', shade(color, 0.3), dark);
}

// ============================================================
//  ÉLECTRICITÉ
// ============================================================
function drawPower(ctx, cam, b, env, color, dark) {
  const def = b.def;
  const zoom = cam.zoom;

  if (def.distrib) {
    // coffret sur pieds
    isoCyl(ctx, cam, b.cx - 0.16, b.cy, 0.05, 0, 0.28, '#4a4f57', dark);
    isoCyl(ctx, cam, b.cx + 0.16, b.cy, 0.05, 0, 0.28, '#4a4f57', dark);
    isoBox(ctx, cam, b.x + 0.22, b.y + 0.28, 0.56, 0.44, 0.62, color, { dark, base: 0.28 });
    const c = cam.worldToScreen(b.cx, b.cy);
    ctx.fillStyle = b.net >= 0 ? '#fff3b0' : '#6f747c';
    ctx.font = `${Math.round(9 * clamp(zoom, 0.7, 1.4))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('⚡', c[0], c[1] - 0.72 * K(cam));
    ctx.textAlign = 'left';
    return;
  }

  // groupe électrogène : conteneur + réservoir + échappement
  const running = b.built && !b.broken;
  isoBox(ctx, cam, b.x + 0.05, b.y + 0.05, b.w - 0.1, b.h - 0.1, 0.14, '#33373d', { dark });
  isoBox(ctx, cam, b.x + 0.12, b.y + 0.12, b.w - 0.24, b.h - 0.24, (def.height || 1) - 0.14, color,
    { dark, base: 0.14 });
  const top = (def.height || 1);

  // grille de ventilation encastrée dans la façade
  const f = faceLine(b, 1);
  const px = (u) => [f[0][0] + (f[1][0] - f[0][0]) * u, f[0][1] + (f[1][1] - f[0][1]) * u];
  vQuad(ctx, cam, px(0.1), px(0.9), 0.34, top - 0.22, 'rgba(0,0,0,.34)');
  const slats = Math.max(4, Math.round(faceWidth(b) * 3));
  for (let i = 0; i < slats; i++) {
    const u0 = 0.12 + (i / slats) * 0.76;
    vQuad(ctx, cam, px(u0), px(u0 + 0.36 / slats), 0.38, top - 0.26, 'rgba(180,190,200,.16)');
  }
  // porte d'accès
  vQuad(ctx, cam, px(0.62), px(0.88), 0.16, top - 0.3, shade(color, -0.3));
  // réservoir
  isoCyl(ctx, cam, b.x + 0.45, b.y + 0.45, 0.3, top, top + 0.3, shade(color, -0.3), dark);
  // cheminée + fumée
  const c = cam.worldToScreen(b.x + b.w - 0.5, b.y + 0.5);
  ctx.fillStyle = '#22262c';
  ctx.fillRect(c[0] - 2 * zoom, c[1] - (top + 0.55) * K(cam), 4 * zoom, 0.55 * K(cam));
  if (running && env.running) {
    for (let i = 0; i < 3; i++) {
      const t = (env.time * 0.55 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(190,195,200,${0.16 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(c[0] + Math.sin(env.time + i) * 3 * zoom, c[1] - (top + 0.6) * K(cam) - t * 26 * zoom,
        (2.5 + t * 6) * zoom, 0, 6.3);
      ctx.fill();
    }
  }
  if (def.greenBonus && zoom > 0.55) {
    const q = cam.worldToScreen(b.cx, b.cy);
    ctx.font = `${Math.round(11 * zoom)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('🌱', q[0], q[1] - (top + 0.5) * K(cam));
    ctx.textAlign = 'left';
  }
}

// ============================================================
//  SÉCURITÉ
// ============================================================
function drawSecurity(ctx, cam, b, env, color, dark) {
  const def = b.def;
  const zoom = cam.zoom;

  if (def.id === 'watchtower') {
    lattice(ctx, cam, b.cx, b.cy, 0.3, 0, 2.2, '#8a5050');
    isoBox(ctx, cam, b.x - 0.25, b.y - 0.25, 1.5, 1.5, 0.12, '#59606b', { dark, base: 2.2 });
    isoBox(ctx, cam, b.x - 0.1, b.y - 0.1, 1.2, 1.2, 0.5, shade(color, -0.1), { dark, base: 2.32 });
    gableRoof(ctx, cam, b.x - 0.35, b.y - 0.35, 1.7, 1.7, 2.82, 3.05, '#4a3030', true, dark);
    return;
  }

  if (def.id === 'firepoint') {
    isoBox(ctx, cam, b.x + 0.28, b.y + 0.28, 0.44, 0.44, 0.68, color, { dark });
    const c = cam.worldToScreen(b.cx, b.cy);
    ctx.fillStyle = '#ffffff';
    ctx.font = `${Math.round(9 * clamp(zoom, 0.6, 1.3))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('🧯', c[0], c[1] - 0.78 * K(cam));
    ctx.textAlign = 'left';
    return;
  }

  if (def.id === 'checkpoint') {
    // portique de contrôle + barriérage
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.06, '#4a4f57', { dark });
    const f = faceLine(b, 1), bk = faceLine(b, 0);
    for (const p of [f[0], f[1], bk[0], bk[1]]) {
      line3(ctx, cam, [p[0], p[1], 0], [p[0], p[1], 1.45], '#7d3b3b', Math.max(1.2, 2.2 * zoom));
    }
    vQuad(ctx, cam, f[0], f[1], 1.45, 1.72, shade(color, -0.1));
    if (zoom > 0.55) {
      const c = cam.worldToScreen(b.cx, b.cy);
      ctx.fillStyle = '#ffe6e6';
      ctx.font = `700 ${Math.round(8 * zoom)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('CONTRÔLE', c[0], c[1] - 1.62 * K(cam));
      ctx.textAlign = 'left';
    }
    // barriérage latéral
    for (const u of [-0.06, 1.06]) {
      const p = facePoint(b, u, -faceDepth(b) / 2);
      isoCyl(ctx, cam, p[0], p[1], 0.08, 0, 0.5, '#c8ccd4', dark);
    }
    return;
  }

  // poste de sécurité / poste de secours : cabine + auvent
  const medic = !!def.medical;
  isoBox(ctx, cam, b.x + 0.08, b.y + 0.08, b.w - 0.16, b.h - 0.16, 0.95,
    medic ? '#f2f4f7' : shade(color, -0.05), { dark });
  gableRoof(ctx, cam, b.x - 0.18, b.y - 0.18, b.w + 0.36, b.h + 0.36, 0.95, 1.32,
    medic ? '#d9dee6' : shade(color, -0.28), orient(b).alongX, dark);
  // bandeau
  const f = faceLine(b, 1);
  vQuad(ctx, cam, [f[0][0] + 0.12, f[0][1]], [f[1][0] - 0.12, f[1][1]], 0.62, 0.86,
    medic ? '#e35d5d' : '#2b2f36');
  if (zoom > 0.5) {
    const c = cam.worldToScreen(b.cx, b.cy);
    ctx.font = `${Math.round(13 * clamp(zoom, 0.6, 1.3))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = medic ? '#e35d5d' : 'rgba(255,255,255,.92)';
    ctx.fillText(medic ? '✚' : '🛡️', c[0], c[1] - 1.42 * K(cam));
    ctx.textAlign = 'left';
  }
}

// ============================================================
//  SERVICES
// ============================================================
function drawService(ctx, cam, b, env, color, dark) {
  const def = b.def;
  const zoom = cam.zoom;

  if (def.camping) {
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.05, shade('#7d8f52', -0.1 - dark), { dark });
    for (let i = 0.4; i < b.w - 0.4; i += 1.6) {
      for (let j = 0.4; j < b.h - 0.4; j += 1.6) {
        const hue = ((b.id * 47 + i * 31 + j * 17) % 360);
        domeTent(ctx, cam, b.x + i, b.y + j, hslHex(hue, 44, 46 + ((i + j) % 3) * 5), dark,
          ((i + j * 3) | 0) % 2 === 0);
      }
    }
    return;
  }

  if (def.entrance) {
    // arche + tourniquets
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.06, '#4c5a5e', { dark });
    const f = faceLine(b, 1), bk = faceLine(b, 0);
    for (const p of [f[0], f[1], bk[0], bk[1]]) {
      isoCyl(ctx, cam, p[0], p[1], 0.14, 0, 2.0, shade(color, -0.25), dark);
    }
    // bandeau d'accueil (arche ouverte : on garde la vue sur les tourniquets)
    vQuad(ctx, cam, f[0], f[1], 2.0, 2.55, shade(color, 0.02 - dark));
    vQuad(ctx, cam, bk[0], bk[1], 2.0, 2.55, shade(color, -0.22 - dark));
    // fine casquette reliant les deux bandeaux
    poly3(ctx, cam, [
      [f[0][0], f[0][1], 2.55], [f[1][0], f[1][1], 2.55],
      [bk[1][0], bk[1][1], 2.55], [bk[0][0], bk[0][1], 2.55],
    ], shade(color, 0.2 - dark));
    // fanions
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.lineWidth = Math.max(0.6, 1 * zoom);
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      const pt = [f[0][0] + (f[1][0] - f[0][0]) * u, f[0][1] + (f[1][1] - f[0][1]) * u];
      const sc = cam.worldToScreen(pt[0], pt[1]);
      ctx.fillStyle = ['#e35d5d', '#f4c95d', '#7bf0c8', '#9d7cf0'][i % 4];
      ctx.beginPath();
      ctx.moveTo(sc[0] - 3 * zoom, sc[1] - 2.62 * K(cam));
      ctx.lineTo(sc[0] + 3 * zoom, sc[1] - 2.62 * K(cam));
      ctx.lineTo(sc[0], sc[1] - 2.4 * K(cam));
      ctx.closePath(); ctx.fill();
    }
    if (zoom > 0.5) {
      const c = cam.worldToScreen((f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2);
      ctx.fillStyle = '#0d2b2e';
      ctx.font = `800 ${Math.round(10 * clamp(zoom, 0.7, 1.3))}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('ENTRÉE', c[0], c[1] - 2.14 * K(cam));
      ctx.textAlign = 'left';
    }
    // tourniquets
    const n = Math.max(2, Math.round(faceWidth(b)));
    for (let i = 0; i < n; i++) {
      const p = facePoint(b, (i + 0.5) / n, -faceDepth(b) * 0.5);
      isoCyl(ctx, cam, p[0], p[1], 0.1, 0, 0.7, '#cfd6de', dark);
    }
    return;
  }

  if (def.exitGate) {
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.06, '#4a5a4e', { dark });
    const f = faceLine(b, 1);
    for (const p of [f[0], f[1]]) isoCyl(ctx, cam, p[0], p[1], 0.12, 0, 1.5, shade(color, -0.2), dark);
    vQuad(ctx, cam, f[0], f[1], 1.5, 1.85, '#2f7a52');
    if (zoom > 0.5) {
      const c = cam.worldToScreen((f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2);
      ctx.fillStyle = '#d9ffe9';
      ctx.font = `700 ${Math.round(8.5 * zoom)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('SORTIE', c[0], c[1] - 1.6 * K(cam));
      ctx.textAlign = 'left';
    }
    return;
  }

  if (def.backstage || def.workshop) {
    // algeco / atelier
    isoBox(ctx, cam, b.x + 0.05, b.y + 0.05, b.w - 0.1, b.h - 0.1, 0.16, '#3b4149', { dark });
    isoBox(ctx, cam, b.x + 0.1, b.y + 0.1, b.w - 0.2, b.h - 0.2, 1.05, color, { dark, base: 0.16 });
    // bardage
    const f = faceLine(b, 1);
    for (let i = 1; i < 5; i++) {
      const z = 0.16 + i * 0.2;
      vQuad(ctx, cam, f[0], f[1], z, z + 0.03, 'rgba(0,0,0,.14)');
    }
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.12, shade(color, -0.3), { dark, base: 1.21 });
    // porte + marches
    const d0 = facePoint(b, 0.32, 0), d1 = facePoint(b, 0.62, 0);
    vQuad(ctx, cam, d0, d1, 0.16, 0.95, shade(color, -0.38));
    if (zoom > 0.55) {
      const c = cam.worldToScreen(b.cx, b.cy);
      ctx.font = `${Math.round(11 * zoom)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText(def.workshop ? '🛠️' : '⭐', c[0], c[1] - 1.5 * K(cam));
      ctx.textAlign = 'left';
    }
    return;
  }

  // point info : kiosque hexagonal simplifié
  isoCyl(ctx, cam, b.cx, b.cy, Math.min(b.w, b.h) * 0.42, 0, 1.0, color, dark);
  blob(ctx, cam, b.cx, b.cy, Math.min(b.w, b.h) * 0.58, 1.18, shade(color, -0.26), 0.48);
  if (zoom > 0.5) {
    const c = cam.worldToScreen(b.cx, b.cy);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(11 * zoom)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('i', c[0], c[1] - 1.3 * K(cam));
    ctx.textAlign = 'left';
  }
}

function domeTent(ctx, cam, x, y, color, dark, ridgeX = true) {
  const X0 = x + 0.06, Y0 = y + 0.06, W = 0.88, H = 0.88, top = 0.52;
  // toile
  gableRoof(ctx, cam, X0, Y0, W, H, 0, top, color, ridgeX, dark);
  // ouverture
  if (ridgeX) {
    poly3(ctx, cam, [[X0 + W, Y0 + H * 0.28, 0], [X0 + W, Y0 + H * 0.72, 0], [X0 + W, Y0 + H * 0.5, top * 0.78]],
      shade(color, -0.44 - dark));
  } else {
    poly3(ctx, cam, [[X0 + W * 0.28, Y0 + H, 0], [X0 + W * 0.72, Y0 + H, 0], [X0 + W * 0.5, Y0 + H, top * 0.78]],
      shade(color, -0.44 - dark));
  }
  // haubans
  ctx.strokeStyle = 'rgba(255,255,255,.22)';
  ctx.lineWidth = Math.max(0.5, 0.8 * cam.zoom);
  const a = cam.worldToScreen(X0 + W / 2, Y0 + H / 2);
  const k = LEVEL_H * cam.zoom;
  ctx.beginPath();
  for (const [dx, dy] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
    const p = cam.worldToScreen(X0 + W / 2 + dx, Y0 + H / 2 + dy);
    ctx.moveTo(a[0], a[1] - top * k); ctx.lineTo(p[0], p[1]);
  }
  ctx.stroke();
}

// ============================================================
//  DÉCORATION
// ============================================================
function drawDeco(ctx, cam, b, env, color, dark) {
  const def = b.def;
  const zoom = cam.zoom;
  const c = cam.worldToScreen(b.cx, b.cy);
  const k = K(cam);

  if (def.id === 'tree') {
    isoCyl(ctx, cam, b.cx, b.cy, 0.11, 0, 0.85, '#5b4029', dark);
    blob(ctx, cam, b.cx, b.cy, 0.72, 1.15, shade('#356b2c', -0.04 - dark), 0.82);
    blob(ctx, cam, b.cx - 0.14, b.cy - 0.1, 0.58, 1.42, shade('#468a36', -dark), 0.8);
    blob(ctx, cam, b.cx + 0.16, b.cy + 0.06, 0.44, 1.32, shade('#54a03f', -dark), 0.78);
    return;
  }

  if (def.id === 'planter') {
    isoBox(ctx, cam, b.x + 0.14, b.y + 0.14, 0.72, 0.72, 0.3, '#7d6a4f', { dark });
    blob(ctx, cam, b.cx, b.cy, 0.36, 0.42, shade(color, 0.05 - dark), 0.7);
    blob(ctx, cam, b.cx + 0.12, b.cy - 0.08, 0.24, 0.5, shade(color, 0.2 - dark), 0.7);
    return;
  }

  if (def.id === 'artpiece') {
    isoBox(ctx, cam, b.x + 0.7, b.y + 0.7, b.w - 1.4, b.h - 1.4, 0.22, '#464150', { dark });
    const t = env.time;
    // anneaux flottants
    for (let i = 0; i < 4; i++) {
      const z = 0.4 + i * 0.62;
      const r = (1.15 - i * 0.22) * (0.9 + 0.1 * Math.sin(t * 1.4 + i));
      ctx.strokeStyle = `hsl(${(t * 26 + i * 78) % 360},68%,${58 - i * 4}%)`;
      ctx.lineWidth = Math.max(1.5, 3.4 * zoom);
      ctx.beginPath();
      ctx.ellipse(c[0], c[1] - z * k, r * TILE_W / 2 * zoom, r * TILE_H / 2 * zoom,
        Math.sin(t * 0.5 + i) * 0.25, 0, 6.3);
      ctx.stroke();
    }
    isoCyl(ctx, cam, b.cx, b.cy, 0.1, 0.22, 2.4, '#5c5768', dark);
    return;
  }

  if (def.id === 'firepit') {
    isoCyl(ctx, cam, b.cx, b.cy, 0.3, 0, 0.22, '#3d342a', dark);
    // bûches
    ctx.strokeStyle = '#5a4530';
    ctx.lineWidth = Math.max(1, 1.6 * zoom);
    for (const a of [0.4, 1.8, 3.1]) {
      ctx.beginPath();
      ctx.moveTo(c[0] - Math.cos(a) * 6 * zoom, c[1] - 0.28 * k - Math.sin(a) * 3 * zoom);
      ctx.lineTo(c[0] + Math.cos(a) * 6 * zoom, c[1] - 0.28 * k + Math.sin(a) * 3 * zoom);
      ctx.stroke();
    }
    const f = 0.6 + 0.4 * Math.sin(env.time * 8 + b.id);
    const g = ctx.createRadialGradient(c[0], c[1] - 0.5 * k, 0, c[0], c[1] - 0.5 * k, 12 * zoom * f);
    g.addColorStop(0, `rgba(255,220,140,${0.9 * f})`);
    g.addColorStop(0.5, `rgba(255,140,60,${0.7 * f})`);
    g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(c[0], c[1] - 0.5 * k, 8 * zoom * f, 11 * zoom * f, 0, 0, 6.3);
    ctx.fill();
    return;
  }

  if (def.id === 'garland') {
    isoCyl(ctx, cam, b.cx, b.cy, 0.06, 0, 1.5, '#4a4238', dark);
    // guirlande en chaînette
    ctx.strokeStyle = '#3a342c';
    ctx.lineWidth = Math.max(0.7, 1.1 * zoom);
    ctx.beginPath();
    ctx.moveTo(c[0] - 16 * zoom, c[1] - 1.35 * k);
    ctx.quadraticCurveTo(c[0], c[1] - 1.05 * k, c[0] + 16 * zoom, c[1] - 1.35 * k);
    ctx.stroke();
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const x = c[0] - 16 * zoom + t * 32 * zoom;
      const y = c[1] - 1.35 * k + Math.sin(t * Math.PI) * 0.3 * k;
      ctx.fillStyle = b.active
        ? `hsl(${(42 + i * 26) % 360},92%,${58 + Math.sin(env.time * 3 + i) * 14}%)`
        : '#6b6f76';
      ctx.beginPath(); ctx.arc(x, y + 3 * zoom, 1.7 * zoom, 0, 6.3); ctx.fill();
    }
    return;
  }

  if (def.id === 'bench') {
    const { alongX } = orient(b);
    // pieds + assise + dossier
    isoBox(ctx, cam, b.x + 0.15, b.y + 0.3, 0.7, 0.4, 0.28, '#6b5030', { dark });
    isoBox(ctx, cam, b.x + 0.1, b.y + 0.28, 0.8, 0.44, 0.1, shade(color, 0.12), { dark, base: 0.28 });
    const back = alongX ? [[b.x + 0.1, b.y + 0.3], [b.x + 0.9, b.y + 0.3]]
                        : [[b.x + 0.3, b.y + 0.1], [b.x + 0.3, b.y + 0.9]];
    vQuad(ctx, cam, back[0], back[1], 0.38, 0.66, shade(color, -0.08));
    return;
  }

  isoBox(ctx, cam, b.x + 0.15, b.y + 0.15, b.w - 0.3, b.h - 0.3, def.height || 0.4, color, { dark });
}

// ============================================================
//  Table d'aiguillage
// ============================================================
const DRAW_CAT = {
  scene: drawStage,
  son: drawSound,
  lumiere: drawLight,
  video: drawVideo,
  stand: drawStand,
  sanitaire: drawSanitary,
  electricite: drawPower,
  securite: drawSecurity,
  service: drawService,
  deco: drawDeco,
};
const DRAW = {};

// ============================================================
//  Personnages
// ============================================================
export function drawAgent(ctx, cam, a, env) {
  const p = cam.worldToScreen(a.x, a.y);
  const z = cam.zoom;
  if (z < 0.42) {
    ctx.fillStyle = a.shirt;
    ctx.fillRect(p[0] - 1.2, p[1] - 3, 2.4, 3.6);
    return;
  }
  const bob = a.state === 'watch' ? Math.abs(Math.sin(a.phase)) * 3 * z : 0;
  const hy = p[1] - 10 * z - bob;

  if (z > 0.75) {
    ctx.fillStyle = 'rgba(0,0,0,.20)';
    ctx.fillRect(p[0] - 3 * z, p[1] - 1.2 * z, 6 * z, 2.4 * z);
  }
  // jambes
  ctx.fillStyle = a.pants || '#2f3540';
  ctx.fillRect(p[0] - 1.8 * z, hy + 6.4 * z, 1.5 * z, 3.6 * z);
  ctx.fillRect(p[0] + 0.3 * z, hy + 6.4 * z, 1.5 * z, 3.6 * z);
  // torse
  ctx.fillStyle = a.shirt;
  ctx.fillRect(p[0] - 2 * z, hy, 4 * z, 7 * z);
  // tête
  ctx.fillStyle = '#e8c39a';
  if (z > 1.0) { ctx.beginPath(); ctx.arc(p[0], hy - 2.1 * z, 2.1 * z, 0, 6.3); ctx.fill(); }
  else ctx.fillRect(p[0] - 2 * z, hy - 4.2 * z, 4 * z, 4 * z);

  if (a.state === 'watch' && z > 0.7) {
    ctx.strokeStyle = '#e8c39a';
    ctx.lineWidth = 1.2 * z;
    const s = Math.sin(a.phase) * 2 * z;
    ctx.beginPath();
    ctx.moveTo(p[0] - 2 * z, hy + 1 * z); ctx.lineTo(p[0] - 4 * z, hy - 3 * z + s);
    ctx.moveTo(p[0] + 2 * z, hy + 1 * z); ctx.lineTo(p[0] + 4 * z, hy - 3 * z - s);
    ctx.stroke();
  }
  if (env.showMood && z > 0.8 && a.mood < 35) {
    ctx.fillStyle = a.mood < 20 ? '#e35d5d' : '#f4c95d';
    ctx.beginPath(); ctx.arc(p[0] + 4 * z, hy - 6 * z, 2 * z, 0, 6.3); ctx.fill();
  }
}

const STAFF_LOOK = {
  security: { shirt: '#22262e', vest: '#e35d5d', hat: '#15181d', badge: 'SEC' },
  medic:    { shirt: '#f2f5f8', vest: '#e35d5d', hat: null, badge: '✚' },
  tech:     { shirt: '#2c313a', vest: '#f4c95d', hat: '#f4c95d', badge: null },
  builder:  { shirt: '#5a4632', vest: '#f08c34', hat: '#ffffff', badge: null },
  cleaner:  { shirt: '#2f4a3a', vest: '#57bd8a', hat: null, badge: null },
};

export function drawStaff(ctx, cam, s, env) {
  const p = cam.worldToScreen(s.x, s.y);
  const z = cam.zoom;
  const look = STAFF_LOOK[s.role] || STAFF_LOOK.security;
  if (z < 0.42) {
    ctx.fillStyle = look.vest;
    ctx.fillRect(p[0] - 1.4, p[1] - 3.4, 2.8, 4);
    return;
  }
  const hy = p[1] - 11.5 * z;
  ctx.fillStyle = 'rgba(0,0,0,.24)';
  ctx.fillRect(p[0] - 3.4 * z, p[1] - 1.4 * z, 6.8 * z, 2.8 * z);
  // jambes
  ctx.fillStyle = '#242830';
  ctx.fillRect(p[0] - 2 * z, hy + 7.2 * z, 1.7 * z, 4 * z);
  ctx.fillRect(p[0] + 0.3 * z, hy + 7.2 * z, 1.7 * z, 4 * z);
  // torse + gilet haute visibilité
  ctx.fillStyle = look.shirt;
  ctx.fillRect(p[0] - 2.4 * z, hy, 4.8 * z, 7.6 * z);
  ctx.fillStyle = look.vest;
  ctx.fillRect(p[0] - 2.4 * z, hy + 1.4 * z, 4.8 * z, 4.4 * z);
  ctx.fillStyle = 'rgba(255,255,255,.72)';
  ctx.fillRect(p[0] - 2.4 * z, hy + 3.1 * z, 4.8 * z, 1 * z);
  // tête
  ctx.fillStyle = '#e8c39a';
  if (z > 1) { ctx.beginPath(); ctx.arc(p[0], hy - 2.2 * z, 2.3 * z, 0, 6.3); ctx.fill(); }
  else ctx.fillRect(p[0] - 2.3 * z, hy - 4.5 * z, 4.6 * z, 4.4 * z);
  // casque / casquette
  if (look.hat) {
    ctx.fillStyle = look.hat;
    ctx.fillRect(p[0] - 2.6 * z, hy - 5.2 * z, 5.2 * z, 1.9 * z);
  }
  // accessoire de métier
  if (z > 0.7) {
    ctx.strokeStyle = '#c9ccd2';
    ctx.lineWidth = Math.max(0.8, 1.2 * z);
    if (s.role === 'cleaner') {
      ctx.beginPath();
      ctx.moveTo(p[0] + 3 * z, hy + 1 * z); ctx.lineTo(p[0] + 5 * z, hy + 9 * z);
      ctx.stroke();
      ctx.fillStyle = '#c8a15a';
      ctx.fillRect(p[0] + 3.6 * z, hy + 8.6 * z, 3 * z, 1.6 * z);
    } else if (s.role === 'builder') {
      ctx.fillStyle = '#8d949e';
      ctx.fillRect(p[0] + 2.8 * z, hy + 5 * z, 3.4 * z, 2.2 * z);
    } else if (s.role === 'medic') {
      ctx.fillStyle = '#e35d5d';
      ctx.fillRect(p[0] + 2.8 * z, hy + 4.4 * z, 3.2 * z, 2.6 * z);
      ctx.fillStyle = '#fff';
      ctx.fillRect(p[0] + 4.1 * z, hy + 4.8 * z, 0.7 * z, 1.8 * z);
      ctx.fillRect(p[0] + 3.3 * z, hy + 5.5 * z, 2.4 * z, 0.7 * z);
    }
  }
  // signal d'intervention
  if (s.task && z > 0.6) {
    const blink = 0.55 + 0.45 * Math.sin(env.time * 7 + s.id);
    ctx.fillStyle = `rgba(255,220,120,${blink})`;
    ctx.beginPath();
    ctx.moveTo(p[0], hy - 9 * z);
    ctx.lineTo(p[0] + 2.4 * z, hy - 6.4 * z);
    ctx.lineTo(p[0] - 2.4 * z, hy - 6.4 * z);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawIncident(ctx, cam, inc, env) {
  const p = cam.worldToScreen(inc.x, inc.y);
  const z = cam.zoom;
  const pulse = 0.6 + 0.4 * Math.sin(env.time * 6);
  ctx.strokeStyle = `rgba(255,70,70,${inc.done ? 0.25 : pulse})`;
  ctx.lineWidth = 2 * z;
  ctx.beginPath();
  ctx.ellipse(p[0], p[1], (12 + pulse * 5) * z, (6 + pulse * 2.5) * z, 0, 0, 6.3);
  ctx.stroke();
  ctx.font = `${Math.round(15 * clamp(z, 0.6, 1.4))}px system-ui`;
  ctx.textAlign = 'center';
  ctx.fillText(env.icons[inc.type] || '⚠️', p[0], p[1] - 8 * z);
  ctx.textAlign = 'left';
}
