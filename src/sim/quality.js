// ============================================================
//  Cartes d'influence & qualité technique des scènes
// ------------------------------------------------------------
//  Recalculées uniquement lorsque le site change (pose, montage
//  terminé, panne, coupure de courant).
// ============================================================

import { clamp, grade } from '../core/utils.js';

export function ensureMaps(game) {
  if (game.maps) return game.maps;
  const n = game.grid.w * game.grid.h;
  game.maps = {
    beauty:   new Float32Array(n),
    security: new Float32Array(n),
    light:    new Float32Array(n),
    medical:  new Float32Array(n),
    fire:     new Float32Array(n),
    binClean: new Float32Array(n),
    sound:    new Float32Array(n),
  };
  return game.maps;
}

function stamp(map, grid, cx, cy, radius, value) {
  const x0 = Math.max(0, Math.floor(cx - radius)), x1 = Math.min(grid.w - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius)), y1 = Math.min(grid.h - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > radius) continue;
      map[y * grid.w + x] += value * (1 - d / radius);
    }
  }
}

/** Un bâtiment produit-il son effet ? (monté, alimenté, non cassé) */
export function isActive(b) {
  if (!b.built || b.broken) return false;
  if ((b.def.power || 0) > 0 && !b.powered) return false;
  return true;
}

export function recomputeMaps(game) {
  const maps = ensureMaps(game);
  const grid = game.grid;
  for (const k in maps) maps[k].fill(0);

  for (const b of game.buildings) {
    const def = b.def;
    const active = isActive(b);
    b.active = active;

    if (def.emit) {
      const r = def.emit.radius || 5;
      if (def.emit.beauty) stamp(maps.beauty, grid, b.cx, b.cy, r, def.emit.beauty * (active ? 1 : 0.3));
      if (active && def.emit.sound) stamp(maps.sound, grid, b.cx, b.cy, r, def.emit.sound);
    }
    if (active && def.lamp) stamp(maps.light, grid, b.cx, b.cy, (def.emit?.radius || 6), def.lamp * 100);
    if (active && def.security) stamp(maps.security, grid, b.cx, b.cy, def.security.radius, def.security.strength);
    if (active && def.medical) stamp(maps.medical, grid, b.cx, b.cy, def.medical.radius, 40);
    if (def.fire) stamp(maps.fire, grid, b.cx, b.cy, def.fire.radius, 40);
    if (def.clean) stamp(maps.binClean, grid, b.cx, b.cy, def.clean.radius, def.clean.strength * 100);
  }

  // Le personnel de sécurité renforce la couverture autour de son poste
  for (const s of game.staff) {
    if (s.role === 'security') stamp(maps.security, grid, s.x, s.y, 7, 10);
  }

  computeStageQuality(game);
  game.qualityDirty = false;
}

/** Qualité technique de chaque scène : son / lumière / vidéo */
export function computeStageQuality(game) {
  const stages = game.buildings.filter(b => b.def.stage);
  for (const st of stages) {
    const a = st.audience;
    // On échantillonne le centre de la fosse et le devant de scène
    const px = a ? a.x + a.w / 2 : st.cx;
    const py = a ? a.y + a.h * 0.45 : st.cy + st.h;

    let sound = 0, light = 0, video = 0, beauty = 0, mix = 0;
    for (const b of game.buildings) {
      if (b === st || !isActive(b)) continue;
      const def = b.def;
      const dCentre = Math.hypot(b.cx - px, b.cy - py);
      const dStage = Math.hypot(b.cx - st.cx, b.cy - st.cy);
      const d = Math.min(dCentre, dStage);

      if (def.emit) {
        const r = def.emit.radius || 5;
        if (d <= r) {
          const f = 1 - d / r * 0.55;
          if (def.emit.sound) sound += def.emit.sound * f;
          if (def.emit.video) video += def.emit.video * f;
          if (def.emit.beauty) beauty += def.emit.beauty * f * 0.5;
        }
        if (def.lamp && d <= r * 1.2) light += (def.emit.light || 0) * (1 - d / (r * 1.2) * 0.5);
      }
      if (def.boost && dStage <= def.boost.radius) mix += def.boost.mix;
      if (def.backstage && dStage <= 25) mix += def.backstage.bonus;
    }

    sound = clamp(sound, 0, 100);
    light = clamp(light, 0, 100);
    video = clamp(video, 0, 100);
    const base = st.def.stage.baseQuality;
    const powered = isActive(st);

    // Pondération : le son prime, la lumière et la vidéo subliment
    const tech = sound * 0.46 + light * 0.30 + video * 0.24;
    let total = base * 0.42 + tech * 0.58 + mix;
    if (!powered) total = 0;

    st.quality = {
      sound: Math.round(sound), light: Math.round(light), video: Math.round(video),
      beauty: Math.round(beauty), mix: Math.round(mix),
      total: Math.round(clamp(total, 0, 100)),
      grade: grade(clamp(total, 0, 100)),
      powered,
    };
  }
}

export function sampleMap(game, map, x, y) {
  const g = game.grid;
  const xi = clamp(Math.floor(x), 0, g.w - 1), yi = clamp(Math.floor(y), 0, g.h - 1);
  return map[yi * g.w + xi];
}

/** Note globale du site (0-100) utilisée pour la réputation */
export function siteScore(game) {
  const stages = game.buildings.filter(b => b.def.stage && b.built);
  const stageAvg = stages.length
    ? stages.reduce((s, b) => s + (b.quality ? b.quality.total : 0), 0) / stages.length : 0;

  const maps = ensureMaps(game);
  const g = game.grid;
  let beauty = 0, cells = 0;
  for (let i = 0; i < maps.beauty.length; i++) {
    if (g.path[i] || g.crowd[i] > 0.2) { beauty += maps.beauty[i]; cells++; }
  }
  const beautyAvg = cells ? clamp(beauty / cells * 3, 0, 100) : 0;

  return clamp(stageAvg * 0.62 + beautyAvg * 0.18 + game.cleanliness * 0.20, 0, 100);
}
