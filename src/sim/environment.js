// ============================================================
//  Environnement du site : boue, déchets, propreté, météo
// ============================================================

import { WEATHER } from '../core/config.js';
import { clamp } from '../core/utils.js';
import { notify } from '../core/state.js';
import { ensureMaps } from './quality.js';

export function updateEnvironment(game, minutes) {
  const grid = game.grid;
  const maps = ensureMaps(game);
  const w = game.weather;
  const n = grid.w * grid.h;

  let litterSum = 0, mudSum = 0, cells = 0;

  for (let i = 0; i < n; i++) {
    const paved = grid.path[i];
    const crowd = grid.crowd[i];

    // --- Boue ---------------------------------------------
    //  La pluie seule ne suffit pas : c'est le piétinement qui
    //  transforme la prairie en bourbier. Paver protège le sol.
    if (!paved) {
      let d;
      if (w.mud > 0) {
        const trample = clamp(0.12 + crowd * 0.11 + grid.wear[i] * 0.25, 0, 1.6);
        d = w.mud * minutes * 0.022 * trample;
      } else {
        d = w.mud * minutes * 0.016;             // séchage
      }
      grid.mud[i] = clamp(grid.mud[i] + d, 0, 1);
    } else {
      grid.mud[i] = Math.max(0, grid.mud[i] - minutes * 0.012);
    }

    // --- Déchets ------------------------------------------
    if (crowd > 0) {
      const binEffect = 1 - clamp((maps.binClean[i] || 0) / 100, 0, 0.88);
      grid.litter[i] = clamp(grid.litter[i] + crowd * 0.00022 * minutes * binEffect, 0, 1);
    }

    if (crowd > 0.1 || grid.path[i]) {
      litterSum += grid.litter[i];
      mudSum += grid.mud[i];
      cells++;
    }
  }

  const avgLitter = cells ? litterSum / cells : 0;
  const avgMud = cells ? mudSum / cells : 0;
  const target = clamp(100 - avgLitter * 130 - avgMud * 35, 0, 100);
  game.cleanliness = game.cleanliness + (target - game.cleanliness) * clamp(minutes * 0.05, 0, 1);
  game.avgMud = avgMud;
}

/** Tirage météo pour la journée */
export function rollWeather(game) {
  const f = game.forecast[game.day - 1];
  game.weather = f || WEATHER.CLOUD;
  return game.weather;
}

/** Événement météo ponctuel en cours de journée */
export function weatherEvent(game, minutes) {
  game._wt = (game._wt || 0) + minutes;
  if (game._wt < 180) return;
  game._wt = 0;
  if (game.rng() < 0.22) {
    const pool = [WEATHER.SUN, WEATHER.CLOUD, WEATHER.RAIN, WEATHER.HEAT];
    const nw = game.rng.pick(pool);
    if (nw.id !== game.weather.id) {
      game.weather = nw;
      notify(game, `Changement de météo : ${nw.name} ${nw.icon}`, 'info', nw.icon);
    }
  }
}
