// ============================================================
//  Primitives de dessin isométrique & rendu des constructions
// ============================================================

import { LEVEL_H, TERRAIN } from '../core/config.js';
import { shade, clamp } from '../core/utils.js';

// ------------------------------------------------------------
//  Primitives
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
}

/**
 * Boîte extrudée occupant [x,x+w) x [y,y+h) et de hauteur `lv` étages.
 * Retourne les points du dessus pour y greffer des détails.
 */
export function isoBox(ctx, cam, x, y, w, h, lv, color, opts = {}) {
  const zb = (opts.base || 0) * LEVEL_H * cam.zoom;
  const z = lv * LEVEL_H * cam.zoom + zb;
  const A0 = cam.worldToScreen(x, y);
  const B0 = cam.worldToScreen(x + w, y);
  const C0 = cam.worldToScreen(x + w, y + h);
  const D0 = cam.worldToScreen(x, y + h);
  const A = [A0[0], A0[1] - zb], B = [B0[0], B0[1] - zb];
  const C = [C0[0], C0[1] - zb], D = [D0[0], D0[1] - zb];
  const At = [A0[0], A0[1] - z], Bt = [B0[0], B0[1] - z], Ct = [C0[0], C0[1] - z], Dt = [D0[0], D0[1] - z];

  const dark = opts.dark || 0;
  const top   = shade(color, 0.16 - dark);
  const left  = shade(color, -0.24 - dark);
  const right = shade(color, -0.05 - dark);

  // face gauche (côté y+h)
  ctx.beginPath();
  ctx.moveTo(D[0], D[1]); ctx.lineTo(C[0], C[1]); ctx.lineTo(Ct[0], Ct[1]); ctx.lineTo(Dt[0], Dt[1]);
  ctx.closePath(); ctx.fillStyle = left; ctx.fill();

  // face droite (côté x+w)
  ctx.beginPath();
  ctx.moveTo(B[0], B[1]); ctx.lineTo(C[0], C[1]); ctx.lineTo(Ct[0], Ct[1]); ctx.lineTo(Bt[0], Bt[1]);
  ctx.closePath(); ctx.fillStyle = right; ctx.fill();

  // dessus
  ctx.beginPath();
  ctx.moveTo(At[0], At[1]); ctx.lineTo(Bt[0], Bt[1]); ctx.lineTo(Ct[0], Ct[1]); ctx.lineTo(Dt[0], Dt[1]);
  ctx.closePath(); ctx.fillStyle = top; ctx.fill();

  if (opts.outline) {
    ctx.strokeStyle = opts.outline;
    ctx.lineWidth = opts.outlineWidth || 1.5;
    ctx.stroke();
  }
  return { A, B, C, D, At, Bt, Ct, Dt, z };
}

function centerTop(box) {
  return [(box.At[0] + box.Ct[0]) / 2, (box.At[1] + box.Ct[1]) / 2];
}

// ------------------------------------------------------------
//  Sol
// ------------------------------------------------------------
const GRASS_A = '#5b7f3f', GRASS_B = '#6a8f47';
const DIRT_C = '#8a7551', MUD_C = '#5a4630';

export function groundColor(grid, i, tint) {
  const t = grid.terrain[i];
  let base = t === TERRAIN.GRASS
    ? shadeMix(GRASS_A, GRASS_B, grid.tint ? grid.tint[i] : 0.5)
    : shadeMix(DIRT_C, '#7a6746', grid.tint ? grid.tint[i] : 0.5);
  const mud = grid.mud[i];
  if (mud > 0.04) base = shadeMix(base, MUD_C, clamp(mud * 0.82, 0, 0.8));
  return tint ? shadeMix(base, tint.color, tint.amount) : base;
}

function shadeMix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}
export { shadeMix };

// ------------------------------------------------------------
//  Bâtiments
// ------------------------------------------------------------
export function drawBuilding(ctx, cam, b, env) {
  const def = b.def;
  const zoom = cam.zoom;

  // --- Chantier ------------------------------------------
  if (!b.built) {
    const p = b.progress / b.buildTime;
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.06, '#6b5f4a', { dark: 0.05 });
    const box = isoBox(ctx, cam, b.x + 0.15, b.y + 0.15, b.w - 0.3, b.h - 0.3,
      Math.max(0.08, (def.height || 1) * p), shadeMix(def.color || '#999', '#8a8577', 0.55), { dark: 0.08 });
    // Rubalise
    ctx.strokeStyle = '#f4c95d';
    ctx.lineWidth = Math.max(1, 2 * zoom);
    ctx.setLineDash([6 * zoom, 5 * zoom]);
    tileDiamond(ctx, cam, b.x, b.y, b.w, b.h); ctx.stroke();
    ctx.setLineDash([]);
    if (zoom > 0.55) {
      const c = centerTop(box);
      drawProgressBar(ctx, c[0], c[1] - 12 * zoom, 34 * zoom, 5 * zoom, p, '#f4c95d');
    }
    return;
  }

  const dark = b.broken ? 0.12 : 0;
  const off = (def.power || 0) > 0 && !b.powered;
  const color = off ? shadeMix(def.color || '#888', '#4a4f57', 0.55) : (def.color || '#888');
  const height = def.height || 1;

  switch (def.cat) {
    case 'scene':      drawStage(ctx, cam, b, env, color, dark); break;
    case 'son':        drawSound(ctx, cam, b, env, color, dark); break;
    case 'lumiere':    drawLight(ctx, cam, b, env, color, dark); break;
    case 'video':      drawVideo(ctx, cam, b, env, color, dark); break;
    case 'stand':      drawStand(ctx, cam, b, env, color, dark); break;
    case 'sanitaire':  drawSanitary(ctx, cam, b, env, color, dark); break;
    case 'electricite':drawPower(ctx, cam, b, env, color, dark); break;
    case 'securite':   drawSecurity(ctx, cam, b, env, color, dark); break;
    case 'service':    drawService(ctx, cam, b, env, color, dark); break;
    case 'deco':       drawDeco(ctx, cam, b, env, color, dark); break;
    default:           isoBox(ctx, cam, b.x, b.y, b.w, b.h, height, color, { dark });
  }

  // --- Indicateurs ---------------------------------------
  if (off || b.broken) {
    const p = cam.worldToScreen(b.cx, b.cy);
    const yy = p[1] - (height * LEVEL_H + 14) * zoom;
    ctx.font = `${Math.round(14 * clamp(zoom, 0.6, 1.4))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText(b.broken ? '🛠️' : '⚡', p[0], yy);
    ctx.textAlign = 'left';
  }
}

function drawProgressBar(ctx, x, y, w, h, p, color) {
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(x - w / 2, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2 + 1, y + 1, (w - 2) * clamp(p, 0, 1), h - 2);
}

// --- Scènes ---------------------------------------------------
function drawStage(ctx, cam, b, env, color, dark) {
  const zoom = cam.zoom;
  const H = b.def.height || 2;                 // hauteur du portique
  const deck = 0.45;                           // hauteur du plateau
  const backD = Math.max(0.8, b.h * 0.22);     // profondeur du fond de scène
  const towerW = Math.min(1.4, b.w * 0.13);
  const playing = b.playing && !b.playing.failed && b.active;
  const t = env.time;

  // --- plateau ------------------------------------------
  isoBox(ctx, cam, b.x, b.y, b.w, b.h, deck, '#3b3129', { dark });
  isoBox(ctx, cam, b.x + 0.1, b.y + 0.1, b.w - 0.2, b.h - 0.2, deck + 0.06, '#4b4038', { dark });

  // --- fond de scène (bâche / mur LED) ------------------
  const L = cam.worldToScreen(b.x, b.y + backD);
  const R = cam.worldToScreen(b.x + b.w, b.y + backD);
  const zTop = H * LEVEL_H * zoom;
  const zBot = deck * LEVEL_H * zoom;
  ctx.beginPath();
  ctx.moveTo(L[0], L[1] - zTop); ctx.lineTo(R[0], R[1] - zTop);
  ctx.lineTo(R[0], R[1] - zBot); ctx.lineTo(L[0], L[1] - zBot);
  ctx.closePath();
  if (playing) {
    const g = ctx.createLinearGradient(L[0], L[1] - zTop, R[0], R[1] - zBot);
    g.addColorStop(0, `hsl(${(t * 45) % 360},68%,${34 + Math.sin(t * 3) * 12}%)`);
    g.addColorStop(0.55, `hsl(${(t * 45 + 70) % 360},72%,24%)`);
    g.addColorStop(1, `hsl(${(t * 45 + 160) % 360},68%,32%)`);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = b.active ? '#1a1d25' : '#141720';
  }
  ctx.fill();

  // --- tours de structure (gauche / droite) -------------
  isoBox(ctx, cam, b.x, b.y, towerW, backD, H, shade(color, -0.18), { dark });
  isoBox(ctx, cam, b.x + b.w - towerW, b.y, towerW, backD, H, shade(color, -0.18), { dark });

  // --- portique avant + toiture -------------------------
  const FA = cam.worldToScreen(b.x, b.y + b.h);
  const FB = cam.worldToScreen(b.x + b.w, b.y + b.h);
  ctx.strokeStyle = shade('#2f353d', dark ? -0.1 : 0.06);
  ctx.lineWidth = Math.max(1.5, 3.5 * zoom);
  ctx.beginPath();
  ctx.moveTo(FA[0], FA[1] - zBot); ctx.lineTo(FA[0], FA[1] - zTop);
  ctx.moveTo(FB[0], FB[1] - zBot); ctx.lineTo(FB[0], FB[1] - zTop);
  ctx.stroke();
  // croisillons
  ctx.lineWidth = Math.max(1, 1.4 * zoom);
  ctx.strokeStyle = 'rgba(255,255,255,.13)';
  for (let k = 1; k < 4; k++) {
    const zz = zBot + (zTop - zBot) * k / 4;
    ctx.beginPath(); ctx.moveTo(FA[0], FA[1] - zz); ctx.lineTo(FB[0], FB[1] - zz); ctx.stroke();
  }
  // toiture débordante
  ctx.save();
  ctx.globalAlpha = 0.92;
  isoBox(ctx, cam, b.x - 0.35, b.y - 0.35, b.w + 0.7, b.h * 0.62 + 0.35, 0.22, '#2b313a', { dark, base: H });
  ctx.restore();
  // liseré coloré sur le bord de la toiture
  const RA = cam.worldToScreen(b.x - 0.35, b.y + b.h * 0.62);
  const RB = cam.worldToScreen(b.x + b.w + 0.35, b.y + b.h * 0.62);
  const zr = H * LEVEL_H * zoom;
  ctx.strokeStyle = playing ? `hsl(${(t * 45) % 360},80%,58%)` : shade(color, -0.1);
  ctx.lineWidth = Math.max(1.5, 3 * zoom);
  ctx.beginPath(); ctx.moveTo(RA[0], RA[1] - zr); ctx.lineTo(RB[0], RB[1] - zr); ctx.stroke();

  // --- barrière de fosse --------------------------------
  ctx.strokeStyle = 'rgba(210,220,235,.55)';
  ctx.lineWidth = Math.max(1, 1.6 * zoom);
  const BA = cam.worldToScreen(b.x - 0.1, b.y + b.h + 0.35);
  const BB = cam.worldToScreen(b.x + b.w + 0.1, b.y + b.h + 0.35);
  ctx.beginPath();
  ctx.moveTo(BA[0], BA[1] - 6 * zoom); ctx.lineTo(BB[0], BB[1] - 6 * zoom);
  ctx.moveTo(BA[0], BA[1]); ctx.lineTo(BA[0], BA[1] - 6 * zoom);
  ctx.moveTo(BB[0], BB[1]); ctx.lineTo(BB[0], BB[1] - 6 * zoom);
  ctx.stroke();

  // --- enseigne -----------------------------------------
  if (zoom > 0.45) {
    const c = cam.worldToScreen(b.cx, b.y + backD * 0.5);
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(11 * clamp(zoom, 0.7, 1.4))}px system-ui`;
    ctx.fillStyle = playing ? 'rgba(255,255,255,.96)' : 'rgba(210,215,225,.7)';
    const label = b.playing ? b.playing.artist.name : b.def.name;
    ctx.fillText(label, c[0], c[1] - zTop - 6 * zoom);
    ctx.textAlign = 'left';
  }
}

// --- Son ------------------------------------------------------
function drawSound(ctx, cam, b, env, color, dark) {
  const def = b.def;
  if (def.id === 'linearray') {
    // grappe suspendue
    for (let i = 0; i < 5; i++) {
      isoBox(ctx, cam, b.x + 0.15, b.y + 0.15, b.w - 0.3, b.h - 0.3, 0.42 + i * 0.42, color,
        { dark: dark + i * 0.015 });
    }
  } else if (def.id === 'mixdesk') {
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.25, '#2b3038', { dark });
    isoBox(ctx, cam, b.x + 0.2, b.y + 0.2, b.w - 0.4, b.h - 0.4, 0.75, color, { dark });
    const c = cam.worldToScreen(b.cx, b.cy);
    ctx.fillStyle = 'rgba(120,220,255,.85)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(c[0] - 10 * cam.zoom + i * 5 * cam.zoom, c[1] - 22 * cam.zoom, 2.5 * cam.zoom, 4 * cam.zoom);
    }
  } else {
    isoBox(ctx, cam, b.x + 0.1, b.y + 0.1, b.w - 0.2, b.h - 0.2, def.height || 1, color, { dark });
    // membranes
    const c = cam.worldToScreen(b.cx, b.cy);
    const z = (def.height || 1) * LEVEL_H * cam.zoom;
    ctx.fillStyle = '#15181d';
    ctx.beginPath();
    ctx.ellipse(c[0], c[1] - z * 0.55, 6 * cam.zoom, 4 * cam.zoom, 0, 0, 6.3);
    ctx.fill();
    if (b.active && env.anyShow) {
      ctx.strokeStyle = `rgba(120,200,255,${0.25 + 0.25 * Math.sin(env.time * 9 + b.id)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(c[0], c[1] - z * 0.55, (9 + Math.sin(env.time * 9 + b.id) * 3) * cam.zoom, 6 * cam.zoom, 0, 0, 6.3);
      ctx.stroke();
    }
  }
}

// --- Lumière --------------------------------------------------
function drawLight(ctx, cam, b, env, color, dark) {
  const def = b.def;
  const h = def.height || 1;
  // mât
  const base = cam.worldToScreen(b.cx, b.cy);
  const z = h * LEVEL_H * cam.zoom;
  ctx.strokeStyle = '#3a3f47';
  ctx.lineWidth = Math.max(1.5, 3 * cam.zoom);
  ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(base[0], base[1] - z); ctx.stroke();
  // tête
  ctx.fillStyle = b.active ? color : '#565c66';
  ctx.beginPath();
  ctx.ellipse(base[0], base[1] - z, 5 * cam.zoom, 3.5 * cam.zoom, 0, 0, 6.3);
  ctx.fill();
  if (def.id === 'lighttower') {
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.25, '#4a4f57', { dark });
  }
}

// --- Vidéo ----------------------------------------------------
function drawVideo(ctx, cam, b, env, color, dark) {
  const h = b.def.height || 2;
  const A = cam.worldToScreen(b.x, b.y + b.h);
  const B = cam.worldToScreen(b.x + b.w, b.y + b.h);
  const z = h * LEVEL_H * cam.zoom;
  // pieds
  ctx.strokeStyle = '#33383f';
  ctx.lineWidth = Math.max(1.5, 3 * cam.zoom);
  ctx.beginPath();
  ctx.moveTo(A[0], A[1]); ctx.lineTo(A[0], A[1] - z);
  ctx.moveTo(B[0], B[1]); ctx.lineTo(B[0], B[1] - z);
  ctx.stroke();
  // dalle
  ctx.beginPath();
  ctx.moveTo(A[0], A[1] - z); ctx.lineTo(B[0], B[1] - z);
  ctx.lineTo(B[0], B[1] - z * 0.32); ctx.lineTo(A[0], A[1] - z * 0.32);
  ctx.closePath();
  if (b.active) {
    const t = env.time;
    const g = ctx.createLinearGradient(A[0], A[1] - z, B[0], B[1] - z * 0.32);
    g.addColorStop(0, `hsl(${(t * 60) % 360},72%,45%)`);
    g.addColorStop(0.5, `hsl(${(t * 60 + 60) % 360},72%,30%)`);
    g.addColorStop(1, `hsl(${(t * 60 + 140) % 360},72%,42%)`);
    ctx.fillStyle = g;
  } else ctx.fillStyle = '#191c22';
  ctx.fill();
  ctx.strokeStyle = '#12141a'; ctx.lineWidth = 1; ctx.stroke();
}

// --- Stands ---------------------------------------------------
function drawStand(ctx, cam, b, env, color, dark) {
  isoBox(ctx, cam, b.x, b.y, b.w, b.h, b.def.height || 1, color, { dark });
  // auvent rayé
  const z = (b.def.height || 1) * LEVEL_H * cam.zoom;
  const A = cam.worldToScreen(b.x, b.y + b.h);
  const B = cam.worldToScreen(b.x + b.w, b.y + b.h);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(A[0], A[1] - z); ctx.lineTo(B[0], B[1] - z);
  ctx.lineTo(B[0], B[1] - z - 8 * cam.zoom); ctx.lineTo(A[0], A[1] - z - 8 * cam.zoom);
  ctx.closePath();
  ctx.fillStyle = shade(color, 0.35); ctx.fill();
  ctx.restore();
  // comptoir
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.fillRect(A[0], A[1] - z * 0.45, B[0] - A[0], 2.5 * cam.zoom);
}

// --- Sanitaires -----------------------------------------------
function drawSanitary(ctx, cam, b, env, color, dark) {
  const cols = Math.max(1, Math.round(b.w));
  const rows = Math.max(1, Math.round(b.h));
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      isoBox(ctx, cam, b.x + i + 0.08, b.y + j + 0.08, 0.84, 0.84, b.def.height || 1,
        (i + j) % 2 ? shade(color, -0.08) : color, { dark });
    }
}

// --- Électricité ----------------------------------------------
function drawPower(ctx, cam, b, env, color, dark) {
  const def = b.def;
  if (def.distrib) {
    isoBox(ctx, cam, b.x + 0.2, b.y + 0.2, 0.6, 0.6, def.height || 0.8, color, { dark });
    const c = cam.worldToScreen(b.cx, b.cy);
    ctx.fillStyle = b.net >= 0 ? '#ffe57a' : '#77797d';
    ctx.font = `${Math.round(9 * clamp(cam.zoom, 0.7, 1.4))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('⚡', c[0], c[1] - (def.height || 0.8) * LEVEL_H * cam.zoom - 2);
    ctx.textAlign = 'left';
    return;
  }
  isoBox(ctx, cam, b.x, b.y, b.w, b.h, def.height || 1, color, { dark });
  // cheminée / ventilateur
  const c = cam.worldToScreen(b.x + 0.6, b.y + 0.6);
  const z = (def.height || 1) * LEVEL_H * cam.zoom;
  ctx.fillStyle = '#2e3239';
  ctx.fillRect(c[0] - 2 * cam.zoom, c[1] - z - 7 * cam.zoom, 4 * cam.zoom, 7 * cam.zoom);
  if (b.built && !b.broken && env.running) {
    ctx.fillStyle = `rgba(200,200,200,${0.10 + 0.06 * Math.sin(env.time * 4 + b.id)})`;
    ctx.beginPath();
    ctx.arc(c[0], c[1] - z - 11 * cam.zoom, (3 + Math.sin(env.time * 3 + b.id)) * cam.zoom, 0, 6.3);
    ctx.fill();
  }
}

// --- Sécurité -------------------------------------------------
function drawSecurity(ctx, cam, b, env, color, dark) {
  isoBox(ctx, cam, b.x, b.y, b.w, b.h, b.def.height || 1, color, { dark });
  const c = cam.worldToScreen(b.cx, b.cy);
  const z = (b.def.height || 1) * LEVEL_H * cam.zoom;
  if (cam.zoom > 0.5) {
    ctx.font = `${Math.round(12 * clamp(cam.zoom, 0.6, 1.3))}px system-ui`;
    ctx.textAlign = 'center';
    const icon = b.def.medical ? '✚' : b.def.filter ? '🔍' : '🛡️';
    ctx.fillStyle = b.def.medical ? '#e35d5d' : 'rgba(255,255,255,.9)';
    ctx.fillText(icon, c[0], c[1] - z - 3);
    ctx.textAlign = 'left';
  }
}

// --- Services -------------------------------------------------
function drawService(ctx, cam, b, env, color, dark) {
  const def = b.def;
  if (def.camping) {
    isoBox(ctx, cam, b.x, b.y, b.w, b.h, 0.08, shade(color, -0.25), { dark });
    // petites tentes
    for (let i = 0; i < b.w; i += 1.5)
      for (let j = 0; j < b.h; j += 1.5) {
        const hue = ((b.id * 37 + i * 7 + j * 13) % 360);
        drawTent(ctx, cam, b.x + i + 0.3, b.y + j + 0.3, `hsl(${hue},45%,52%)`);
      }
    return;
  }
  isoBox(ctx, cam, b.x, b.y, b.w, b.h, def.height || 1, color, { dark });
  if (def.entrance) {
    // arche d'entrée
    const A = cam.worldToScreen(b.x, b.y + b.h);
    const B = cam.worldToScreen(b.x + b.w, b.y + b.h);
    const z = (def.height || 1.6) * LEVEL_H * cam.zoom;
    ctx.strokeStyle = '#2f6f7a'; ctx.lineWidth = Math.max(2, 5 * cam.zoom);
    ctx.beginPath();
    ctx.moveTo(A[0], A[1]); ctx.lineTo(A[0], A[1] - z - 8 * cam.zoom);
    ctx.lineTo(B[0], B[1] - z - 8 * cam.zoom); ctx.lineTo(B[0], B[1]);
    ctx.stroke();
    if (cam.zoom > 0.55) {
      ctx.fillStyle = '#ffe9a8';
      ctx.font = `700 ${Math.round(9 * clamp(cam.zoom, 0.7, 1.2))}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('ENTRÉE', (A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - z - 10 * cam.zoom);
      ctx.textAlign = 'left';
    }
  }
}

function drawTent(ctx, cam, x, y, color) {
  const A = cam.worldToScreen(x, y + 1);
  const B = cam.worldToScreen(x + 1, y + 1);
  const T = cam.worldToScreen(x + 0.5, y + 0.5);
  const z = 12 * cam.zoom;
  ctx.beginPath();
  ctx.moveTo(A[0], A[1]); ctx.lineTo(T[0], T[1] - z); ctx.lineTo(B[0], B[1]);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.stroke();
}

// --- Décoration -----------------------------------------------
function drawDeco(ctx, cam, b, env, color, dark) {
  const def = b.def;
  const c = cam.worldToScreen(b.cx, b.cy);
  const z = cam.zoom;
  if (def.id === 'tree') {
    ctx.strokeStyle = '#5a3f28'; ctx.lineWidth = Math.max(1.5, 3 * z);
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0], c[1] - 14 * z); ctx.stroke();
    ctx.fillStyle = '#3f7a34';
    ctx.beginPath(); ctx.ellipse(c[0], c[1] - 20 * z, 10 * z, 9 * z, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#4f9440';
    ctx.beginPath(); ctx.ellipse(c[0] - 3 * z, c[1] - 23 * z, 6 * z, 5.5 * z, 0, 0, 6.3); ctx.fill();
    return;
  }
  if (def.id === 'artpiece') {
    isoBox(ctx, cam, b.x + 0.6, b.y + 0.6, b.w - 1.2, b.h - 1.2, 0.25, '#4a4550', { dark });
    const t = env.time;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = `hsl(${(t * 30 + i * 90) % 360},65%,60%)`;
      ctx.beginPath();
      ctx.ellipse(c[0], c[1] - (16 + i * 13) * z, (11 - i * 3) * z, (5 - i) * z, 0, 0, 6.3);
      ctx.fill();
    }
    return;
  }
  if (def.id === 'firepit') {
    isoBox(ctx, cam, b.x + 0.25, b.y + 0.25, 0.5, 0.5, 0.3, '#3a3128', { dark });
    const f = 0.6 + 0.4 * Math.sin(env.time * 8 + b.id);
    ctx.fillStyle = `rgba(255,140,60,${0.75 * f})`;
    ctx.beginPath(); ctx.ellipse(c[0], c[1] - 9 * z, 4 * z * f, 6 * z * f, 0, 0, 6.3); ctx.fill();
    return;
  }
  if (def.id === 'garland') {
    ctx.strokeStyle = '#4a4238'; ctx.lineWidth = Math.max(1, 2 * z);
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0], c[1] - 22 * z); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = b.active ? `hsl(${45 + i * 30},90%,${60 + Math.sin(env.time * 3 + i) * 12}%)` : '#666';
      ctx.beginPath(); ctx.arc(c[0] - 8 * z + i * 5.5 * z, c[1] - 20 * z + Math.abs(i - 1.5) * 2 * z, 1.8 * z, 0, 6.3); ctx.fill();
    }
    return;
  }
  isoBox(ctx, cam, b.x + 0.15, b.y + 0.15, b.w - 0.3, b.h - 0.3, def.height || 0.4, color, { dark });
}

// ------------------------------------------------------------
//  Personnages
// ------------------------------------------------------------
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
  // ombre (rectangle : beaucoup moins coûteux qu'une ellipse)
  if (z > 0.75) {
    ctx.fillStyle = 'rgba(0,0,0,.20)';
    ctx.fillRect(p[0] - 3 * z, p[1] - 1.2 * z, 6 * z, 2.4 * z);
  }
  // corps
  ctx.fillStyle = a.shirt;
  ctx.fillRect(p[0] - 2 * z, hy, 4 * z, 7 * z);
  // tête
  ctx.fillStyle = '#e8c39a';
  if (z > 1.0) { ctx.beginPath(); ctx.arc(p[0], hy - 2.1 * z, 2.1 * z, 0, 6.3); ctx.fill(); }
  else ctx.fillRect(p[0] - 2 * z, hy - 4.2 * z, 4 * z, 4 * z);
  // bras levés en concert
  if (a.state === 'watch' && z > 0.7) {
    ctx.strokeStyle = '#e8c39a'; ctx.lineWidth = 1.2 * z;
    const s = Math.sin(a.phase) * 2 * z;
    ctx.beginPath();
    ctx.moveTo(p[0] - 2 * z, hy + 1 * z); ctx.lineTo(p[0] - 4 * z, hy - 3 * z + s);
    ctx.moveTo(p[0] + 2 * z, hy + 1 * z); ctx.lineTo(p[0] + 4 * z, hy - 3 * z - s);
    ctx.stroke();
  }
  // bulle d'humeur
  if (env.showMood && z > 0.8 && a.mood < 35) {
    ctx.fillStyle = a.mood < 20 ? '#e35d5d' : '#f4c95d';
    ctx.beginPath(); ctx.arc(p[0] + 4 * z, hy - 6 * z, 2 * z, 0, 6.3); ctx.fill();
  }
}

export function drawStaff(ctx, cam, s, env, roleColor) {
  const p = cam.worldToScreen(s.x, s.y);
  const z = cam.zoom;
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(p[0], p[1], 3.6 * z, 1.8 * z, 0, 0, 6.3); ctx.fill();
  const hy = p[1] - 11 * z;
  ctx.fillStyle = roleColor;
  ctx.fillRect(p[0] - 2.4 * z, hy, 4.8 * z, 8 * z);
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(p[0], hy - 2.2 * z, 2.3 * z, 0, 6.3); ctx.fill();
  // gilet réfléchissant
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.fillRect(p[0] - 2.4 * z, hy + 2.5 * z, 4.8 * z, 1.2 * z);
  if (s.task && z > 0.7) {
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.font = `${Math.round(8 * z)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('!', p[0], hy - 6 * z);
    ctx.textAlign = 'left';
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
