// ============================================================
//  Simulation du public
// ------------------------------------------------------------
//  Chaque agent représente `game.agentScale` festivaliers.
//  Déplacement par descente de gradient sur des champs BFS,
//  décisions guidées par les besoins (soif, faim, vessie,
//  énergie, fun) et par la programmation en cours.
// ============================================================

import { NEED_DECAY, NEED_URGENT, NEED_CRITICAL, MAX_AGENTS, PHASE, DAY_END_MIN } from '../core/config.js';
import { gradientStep, UNREACHABLE } from '../core/grid.js';
import { clamp } from '../core/utils.js';
import { buildingTargets, audienceTargets } from './build.js';
import { ensureMaps } from './quality.js';
import { earn } from '../core/state.js';

const NEEDS = ['thirst', 'hunger', 'bladder', 'energy', 'fun'];
const SHIRTS = ['#e35d5d', '#4ea8de', '#f4c95d', '#7bf0c8', '#e86ab0', '#9d7cf0', '#6bbf59', '#ffffff', '#ff8c42'];
const GENRES = ['electro', 'rock', 'rap', 'pop', 'world', 'metal'];

let _aid = 1;

export function refreshServiceIndex(game) {
  const idx = { thirst: [], hunger: [], bladder: [], energy: [], shopping: [] };
  for (const b of game.buildings) {
    if (!b.built || !b.def.service) continue;
    const need = b.def.service.need;
    if (idx[need]) idx[need].push(b);
  }
  game.serviceIndex = idx;
  game.stages = game.buildings.filter(b => b.def.stage && b.built);
  game.entrances = game.buildings.filter(b => b.def.entrance && b.built);
  game.exits = game.buildings.filter(b => (b.def.exitGate || b.def.entrance) && b.built);
  game.indexVersion = game.grid.version;
}

function makeAgent(game, x, y) {
  const r = game.rng;
  return {
    id: _aid++,
    x, y,
    nx: x, ny: y,
    state: 'idle',
    targetId: null,
    targetKind: null,
    needs: {
      thirst: r.range(70, 100), hunger: r.range(70, 100), bladder: r.range(80, 100),
      energy: r.range(75, 100), fun: r.range(35, 60),
    },
    mood: 70,
    money: r.range(35, 130),
    spent: 0,
    genre: r.pick(GENRES),
    shirt: r.pick(SHIRTS),
    jx: r.range(-0.32, 0.32), jy: r.range(-0.32, 0.32),
    timer: 0,
    wait: 0,
    think: r.range(0, 2),
    speed: r.range(0.85, 1.15),
    phase: r.range(0, 6.28),
    served: 0,
    complaints: 0,
    inQueue: null,
  };
}

// ------------------------------------------------------------
//  Arrivées
// ------------------------------------------------------------
export function updateArrivals(game, minutes) {
  if (game.phase !== PHASE.OPEN) return;
  if (!game.entrances || game.indexVersion !== game.grid.version) refreshServiceIndex(game);

  const remaining = game.attendanceToday - game.arrived;
  if (remaining <= 0) return;

  if (!game.entrances.length) {
    game.queueOutside = remaining;
    return;
  }

  // Courbe d'arrivée : pic en début de soirée
  const t = (game.minutes - 11 * 60) / (DAY_END_MIN - 11 * 60);
  const curve = Math.exp(-Math.pow((t - 0.42) / 0.30, 2)) + 0.18;
  const wanted = game.attendanceToday * curve * minutes / 260;

  // Débit maximal des entrées (filtrage, palpation…)
  let flow = 0;
  for (const e of game.entrances) {
    if (!e.built) continue;
    const staffed = game.staff.filter(s => s.postId === e.id).length;
    flow += (e.def.entrance.flow || 6) * (e.powered ? 1 : 0.6) * (1 + staffed * 0.28);
  }
  flow *= minutes * 12;

  const admitted = Math.min(remaining, wanted, flow);
  game.queueOutside = clamp(game.queueOutside + (wanted - admitted), 0, remaining);

  let toSpawn = Math.floor(admitted / game.agentScale + (game._spawnCarry || 0));
  game._spawnCarry = admitted / game.agentScale + (game._spawnCarry || 0) - toSpawn;

  while (toSpawn > 0 && game.agents.length < MAX_AGENTS) {
    const e = game.rng.pick(game.entrances);
    const spot = freeTileNear(game, e);
    if (!spot) break;
    const a = makeAgent(game, spot[0] + 0.5, spot[1] + 0.5);
    game.agents.push(a);
    game.arrived += game.agentScale;
    game.onSite += game.agentScale;
    toSpawn--;
  }
  // Au-delà du plafond d'agents, on comptabilise quand même le public
  if (toSpawn > 0) {
    const extra = toSpawn * game.agentScale;
    game.arrived += extra;
    game.onSite += extra;
    game.ghosts = (game.ghosts || 0) + extra;
  }
}

function freeTileNear(game, b) {
  const grid = game.grid;
  for (let r = 1; r <= 4; r++) {
    for (let dx = -r; dx <= b.w + r; dx++) {
      for (let dy = -r; dy <= b.h + r; dy++) {
        const x = b.x + dx, y = b.y + dy;
        if (!grid.inBounds(x, y) || !grid.walkable(x, y)) continue;
        return [x, y];
      }
    }
  }
  return null;
}

// ------------------------------------------------------------
//  Champs de navigation
// ------------------------------------------------------------
function fieldFor(game, kind, b) {
  if (kind === 'stage') return game.fields.get('aud:' + b.id, () => audienceTargets(game, b));
  return game.fields.get('b:' + b.id, () => buildingTargets(b));
}

// ------------------------------------------------------------
//  Décision
// ------------------------------------------------------------
function decide(game, a) {
  const grid = game.grid;
  const tx = Math.floor(a.x), ty = Math.floor(a.y);
  if (!grid.inBounds(tx, ty)) return;
  const ti = ty * grid.w + tx;

  // Fin de journée : tout le monde rentre
  if (game.minutes >= DAY_END_MIN - 25 || game.phase !== PHASE.OPEN) { setLeave(game, a); return; }

  // Humeur trop basse : départ anticipé
  if (a.mood < 16 && a.complaints > 2) {
    setLeave(game, a, true);
    return;
  }

  // Besoin le plus urgent
  let worst = null, worstV = 101;
  for (const k of NEEDS) {
    if (k === 'fun') continue;
    if (a.needs[k] < worstV) { worstV = a.needs[k]; worst = k; }
  }

  if (worstV < NEED_URGENT) {
    const b = pickService(game, a, worst, tx, ty);
    if (b) { a.targetId = b.id; a.targetKind = 'service'; a.state = 'goto'; a.wait = 0; return; }
    // Aucun service accessible : frustration
    if (worstV < NEED_CRITICAL) {
      a.complaints++;
      a.mood -= 6;
      if (worst === 'bladder') game.wildPee = (game.wildPee || 0) + 1;
    }
  }

  // Envie de shopping de temps en temps
  if (a.money > 45 && a.needs.fun > 55 && game.rng() < 0.05) {
    const b = pickService(game, a, 'shopping', tx, ty);
    if (b) { a.targetId = b.id; a.targetKind = 'service'; a.state = 'goto'; return; }
  }

  // Sinon : aller voir un concert
  const st = pickStage(game, a, ti);
  if (st) { a.targetId = st.id; a.targetKind = 'stage'; a.state = 'goto'; return; }

  // Flânerie
  a.state = 'wander';
  a.wanderTimer = game.rng.range(2, 8);
}

function pickService(game, a, need, tx, ty) {
  const list = (game.serviceIndex && game.serviceIndex[need]) || [];
  if (!list.length) return null;
  const ti = ty * game.grid.w + tx;
  const maps = ensureMaps(game);
  const infoBonus = maps.beauty ? 0 : 0;
  let best = null, bestScore = -Infinity;

  for (const b of list) {
    if (!b.built || b.broken) continue;
    const svc = b.def.service;
    if (svc.price > a.money) continue;
    const f = fieldFor(game, 'service', b);
    if (!f) continue;
    const d = f[ti];
    if (d === UNREACHABLE) continue;

    const queueLen = b.queue.length;
    const waitEstimate = (queueLen / Math.max(1, svc.slots)) * svc.duration;
    let score = 100 - d * 1.15 - waitEstimate * 7 - (svc.price || 0) * 0.7;
    score += (svc.restore || 40) * 0.22;
    // Un stand privé de courant tourne au ralenti : moins attractif
    if ((b.def.power || 0) > 0 && !b.powered) score -= 25;
    // Les visiteurs bien informés choisissent mieux
    const noise = game.infoQuality ? 6 : 18;
    score += (game.rng() - 0.5) * noise;
    if (score > bestScore) { bestScore = score; best = b; }
  }
  return best;
}

function pickStage(game, a, ti) {
  const stages = game.stages || [];
  let best = null, bestScore = -Infinity;
  for (const st of stages) {
    if (!st.playing) continue;
    const f = fieldFor(game, 'stage', st);
    if (!f) continue;
    const d = f[ti];
    if (d === UNREACHABLE) continue;
    const art = st.playing.artist;
    const q = st.quality ? st.quality.total : 0;
    // Saturation de la fosse
    const load = st.playing.crowd / Math.max(1, st.def.stage.capacity);
    let score = art.popularity * 0.9 + q * 0.5 - d * 1.4 - load * 45;
    if (art.genre === a.genre) score += 38;
    score += (game.rng() - 0.5) * 22;
    if (score > bestScore) { bestScore = score; best = st; }
  }
  return bestScore > 8 ? best : null;
}

function setLeave(game, a, angry = false) {
  a.state = 'leaving';
  a.targetKind = 'exit';
  const exits = game.exits && game.exits.length ? game.exits : game.entrances;
  if (!exits || !exits.length) { a.state = 'wander'; return; }
  const tx = Math.floor(a.x), ty = Math.floor(a.y);
  const ti = ty * game.grid.w + tx;
  let best = null, bestD = Infinity;
  for (const e of exits) {
    const f = fieldFor(game, 'service', e);
    if (!f) continue;
    const d = f[ti];
    if (d < bestD) { bestD = d; best = e; }
  }
  a.targetId = best ? best.id : null;
  a.angry = angry;
}

// ------------------------------------------------------------
//  Boucle principale des agents
// ------------------------------------------------------------
export function updateAgents(game, dt, minutes) {
  const grid = game.grid;
  if (game.indexVersion !== game.grid.version) refreshServiceIndex(game);

  const maps = ensureMaps(game);
  const weather = game.weather;
  const agents = game.agents;
  game.anyShow = game.buildings.some(b => b.playing && b.active);

  let moodSum = 0, moodCount = 0;

  for (let ai = agents.length - 1; ai >= 0; ai--) {
    const a = agents[ai];

    // --- Décroissance des besoins ------------------------
    const dancing = a.state === 'watch';
    a.needs.thirst  -= NEED_DECAY.thirst  * minutes * weather.thirst * (dancing ? 1.5 : 1);
    a.needs.hunger  -= NEED_DECAY.hunger  * minutes;
    a.needs.bladder -= NEED_DECAY.bladder * minutes;
    a.needs.energy  -= NEED_DECAY.energy  * minutes * (dancing ? 1.7 : 1);
    if (!dancing) {
      a.needs.fun -= NEED_DECAY.fun * minutes;
      // On profite un peu de la musique même sans être dans la fosse
      if (game.anyShow) {
        const heard = maps.sound[Math.floor(a.y) * grid.w + Math.floor(a.x)] || 0;
        if (heard > 12) a.needs.fun += Math.min(0.9, heard / 55) * minutes;
      }
    }
    for (const k of NEEDS) a.needs[k] = clamp(a.needs[k], 0, 100);

    // --- Humeur -------------------------------------------
    const ti = Math.floor(a.y) * grid.w + Math.floor(a.x);
    const crowd = grid.crowd[ti] || 0;
    const litter = grid.litter[ti] || 0;
    const sec = maps.security[ti] || 0;
    let mood = a.needs.thirst * 0.19 + a.needs.hunger * 0.13 + a.needs.bladder * 0.16
             + a.needs.energy * 0.10 + a.needs.fun * 0.34
             + clamp((maps.beauty[ti] || 0) * 1.4, 0, 12)
             - clamp((crowd - 6) * 2.2, 0, 26)
             - litter * 16
             - clamp((1 - sec / 30) * 6, 0, 6)
             - grid.mud[ti] * 8
             - a.complaints * 2.5;
    if (game.blackout) mood -= 15;
    a.mood = clamp(a.mood + (mood - a.mood) * clamp(minutes * 0.25, 0, 1), 0, 100);
    moodSum += a.mood; moodCount++;

    // --- Réflexion ----------------------------------------
    a.think -= minutes;
    if (a.think <= 0 && a.state !== 'queue' && a.state !== 'served') {
      a.think = game.rng.range(2.5, 6);
      const restless = a.state === 'watch' &&
        (a.needs.thirst < NEED_URGENT || a.needs.bladder < NEED_URGENT ||
         a.needs.hunger < NEED_URGENT || game.rng() < 0.08);
      if (a.state === 'idle' || a.state === 'wander' || restless) decide(game, a);
    }

    switch (a.state) {
      case 'idle':
        decide(game, a);
        break;

      case 'wander':
        a.wanderTimer -= minutes;
        wanderStep(game, a, dt);
        if (a.wanderTimer <= 0) a.state = 'idle';
        break;

      case 'goto': {
        const b = game.buildingsById.get(a.targetId);
        if (!b || !b.built) { a.state = 'idle'; break; }
        const f = fieldFor(game, a.targetKind === 'stage' ? 'stage' : 'service', b);
        if (!f) { a.state = 'idle'; break; }
        const arrived = followField(game, a, f, dt);
        if (arrived) {
          if (a.targetKind === 'stage') {
            a.state = 'watch';
            a.watchTimer = game.rng.range(45, 125);
            a.danceX = undefined;
          } else {
            joinQueue(game, a, b);
          }
        }
        break;
      }

      case 'queue':
        a.wait += minutes;
        if (a.wait > 22) {          // file interminable : abandon
          leaveQueue(game, a);
          a.complaints++;
          a.mood -= 12;
          a.state = 'idle';
        }
        break;

      case 'served':
        // géré par updateServices()
        break;

      case 'watch': {
        const b = game.buildingsById.get(a.targetId);
        if (!b || !b.playing) { a.state = 'idle'; break; }
        a.watchTimer -= minutes;
        danceStep(game, a, b, dt, minutes);
        if (a.watchTimer <= 0) a.state = 'idle';
        break;
      }

      case 'leaving': {
        const b = game.buildingsById.get(a.targetId);
        if (!b) { removeAgent(game, agents, ai); break; }
        const f = fieldFor(game, 'service', b);
        if (!f) { removeAgent(game, agents, ai); break; }
        if (followField(game, a, f, dt)) {
          if (a.angry) game.angryLeavers = (game.angryLeavers || 0) + game.agentScale;
          removeAgent(game, agents, ai);
        }
        break;
      }
    }
  }

  game.avgMood = moodCount ? moodSum / moodCount : 60;
}

function removeAgent(game, agents, i) {
  const a = agents[i];
  if (a.inQueue) leaveQueue(game, a);
  game.onSite = Math.max(0, game.onSite - game.agentScale);
  game.left += game.agentScale;
  game.moodExit = game.moodExit || [];
  game.moodExit.push(a.mood);
  if (game.moodExit.length > 400) game.moodExit.shift();
  agents.splice(i, 1);
}

// ------------------------------------------------------------
//  Déplacement
// ------------------------------------------------------------
const BASE_SPEED = 3.4;   // tuiles / seconde réelle

function followField(game, a, field, dt) {
  const grid = game.grid;
  let tx = Math.floor(a.x), ty = Math.floor(a.y);
  if (!grid.inBounds(tx, ty)) return true;
  if (field[ty * grid.w + tx] === 0) return true;

  // (re)choisir la tuile suivante quand on a atteint la précédente
  const dxs = a.nx - a.x, dys = a.ny - a.y;
  if (dxs * dxs + dys * dys < 0.02 || a.stepTile !== ty * grid.w + tx) {
    const step = gradientStep(grid, field, tx, ty);
    if (!step) {
      // Coincé : petite marche aléatoire pour se dégager
      wanderStep(game, a, dt);
      return field[ty * grid.w + tx] === 0;
    }
    a.nx = step[0] + 0.5 + a.jx;
    a.ny = step[1] + 0.5 + a.jy;
    a.stepTile = ty * grid.w + tx;
  }

  moveToward(game, a, a.nx, a.ny, dt);
  tx = Math.floor(a.x); ty = Math.floor(a.y);
  return grid.inBounds(tx, ty) && field[ty * grid.w + tx] === 0;
}

function moveToward(game, a, tx, ty, dt) {
  const grid = game.grid;
  const dx = tx - a.x, dy = ty - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-4) return;
  const sp = BASE_SPEED * a.speed * grid.speedAt(Math.floor(a.x), Math.floor(a.y)) * dt;
  const k = Math.min(1, sp / d);
  a.x += dx * k; a.y += dy * k;
  a.dir = Math.atan2(dy, dx);
  // Usure du sol
  const i = Math.floor(a.y) * grid.w + Math.floor(a.x);
  if (i >= 0 && i < grid.wear.length && !grid.path[i]) grid.wear[i] += 0.0008 * game.agentScale;
}

function wanderStep(game, a, dt) {
  const grid = game.grid;
  if (a.wanderNx === undefined || Math.hypot(a.wanderNx - a.x, a.wanderNy - a.y) < 0.25) {
    const ang = game.rng() * Math.PI * 2;
    const nx = a.x + Math.cos(ang) * 3, ny = a.y + Math.sin(ang) * 3;
    if (grid.walkable(Math.floor(nx), Math.floor(ny))) { a.wanderNx = nx; a.wanderNy = ny; }
    else { a.wanderNx = a.x; a.wanderNy = a.y; }
  }
  moveToward(game, a, a.wanderNx, a.wanderNy, dt * 0.55);
}

function danceStep(game, a, stage, dt, minutes) {
  const zone = stage.audience;
  if (!zone) return;
  // Se rapprocher du centre de la fosse selon l'affinité
  if (a.danceX === undefined) {
    const r = game.rng;
    // Densité décroissante depuis la barrière : la fosse forme un éventail
    const back = Math.pow(r(), 2.6);
    const spread = 0.30 + back * 0.72;
    a.danceY = zone.y + 0.4 + back * (zone.h - 0.8);
    a.danceX = zone.x + zone.w / 2 + (r() - 0.5) * zone.w * spread;
  }
  moveToward(game, a, a.danceX, a.danceY, dt * 0.9);
  a.phase += dt * 6;

  const p = stage.playing;
  if (!p) return;
  const q = stage.quality ? stage.quality.total : 0;
  const match = p.artist.genre === a.genre ? 1.35 : 1;
  const gain = (0.55 + q / 100 * 2.4) * p.artist.energy * match * minutes;
  a.needs.fun = clamp(a.needs.fun + gain, 0, 100);
}

// ------------------------------------------------------------
//  Files d'attente & service
// ------------------------------------------------------------
function joinQueue(game, a, b) {
  if (!b.def.service) { a.state = 'idle'; return; }
  if (b.queue.length > b.def.service.slots * 14) {  // file démesurée
    a.complaints++; a.mood -= 8; a.state = 'idle'; return;
  }
  b.queue.push(a);
  a.inQueue = b.id;
  a.state = 'queue';
  a.wait = 0;
  // Placement visuel dans la file
  const n = b.queue.length;
  a.qx = b.x + (n % Math.max(2, b.w)) + 0.5;
  a.qy = b.y + b.h + 0.4 + Math.floor(n / Math.max(2, b.w)) * 0.55;
}

function leaveQueue(game, a) {
  const b = game.buildingsById.get(a.inQueue);
  if (b) {
    const k = b.queue.indexOf(a);
    if (k >= 0) b.queue.splice(k, 1);
  }
  a.inQueue = null;
}

export function updateServices(game, minutes) {
  const scale = game.agentScale;
  for (const b of game.buildings) {
    const svc = b.def.service;
    if (!svc || !b.built) continue;
    const usable = !b.broken;
    // Sans électricité, le stand tourne à 45 % de sa cadence
    const rate = ((b.def.power || 0) > 0 && !b.powered) ? 0.45 : 1;

    // Avancement des postes occupés
    for (let s = 0; s < b.slotTimers.length; s++) {
      if (b.slotTimers[s] > 0) {
        b.slotTimers[s] -= minutes * (usable ? rate : 0);
        if (b.slotTimers[s] <= 0) {
          b.slotTimers[s] = 0;
          const a = b.slotAgents && b.slotAgents[s];
          if (a) {
            finishService(game, a, b, svc, scale);
            b.slotAgents[s] = null;
          }
        }
      }
    }

    if (!usable) continue;
    if (!b.slotAgents) b.slotAgents = new Array(b.slotTimers.length).fill(null);

    // Affectation des clients aux postes libres
    for (let s = 0; s < b.slotTimers.length && b.queue.length; s++) {
      if (b.slotTimers[s] > 0) continue;
      const a = b.queue.shift();
      if (!a || a.state !== 'queue') { if (a) a.inQueue = null; s--; continue; }
      a.inQueue = null;
      a.state = 'served';
      b.slotAgents[s] = a;
      b.slotTimers[s] = svc.duration;
      b.waitAvg = b.waitAvg * 0.9 + a.wait * 0.1;
    }
    // Repositionner la file visuellement
    for (let i = 0; i < b.queue.length; i++) {
      const a = b.queue[i];
      const col = i % Math.max(2, b.w);
      const row = Math.floor(i / Math.max(2, b.w));
      a.qx = b.x + col + 0.5;
      a.qy = b.y + b.h + 0.45 + row * 0.5;
      a.x += (a.qx - a.x) * 0.25;
      a.y += (a.qy - a.y) * 0.25;
    }
  }
}

function finishService(game, a, b, svc, scale) {
  if (svc.need && svc.need !== 'shopping') {
    a.needs[svc.need] = clamp(a.needs[svc.need] + svc.restore, 0, 100);
  }
  if (svc.side) {
    for (const k in svc.side) a.needs[k] = clamp((a.needs[k] || 0) + svc.side[k], 0, 100);
  }
  a.state = 'idle';
  a.served++;
  a.think = 0.5;

  if (svc.price > 0) {
    let price = svc.price;
    // Le merch dépend de la réputation
    if (svc.need === 'shopping') price *= 0.7 + game.reputation / 100;
    const paid = Math.min(a.money, price);
    a.money -= paid;
    a.spent += paid;
    const cat = svc.need === 'hunger' ? 'food' : svc.need === 'shopping' ? 'merch' : 'bar';
    earn(game, paid * scale, cat);
    b.revenueToday += paid * scale;
  }
  b.servedToday += scale;
  game.stats.visitorsServed += scale;
  // Déchets générés
  const i = Math.floor(a.y) * game.grid.w + Math.floor(a.x);
  if (i >= 0 && i < game.grid.litter.length) {
    const binEffect = 1 - clamp((game.maps.binClean[i] || 0) / 100, 0, 0.9);
    game.grid.litter[i] = clamp(game.grid.litter[i] + 0.05 * binEffect, 0, 1);
  }
}

// ------------------------------------------------------------
//  Carte de densité de foule
// ------------------------------------------------------------
export function updateCrowdMap(game) {
  const grid = game.grid;
  grid.crowd.fill(0);
  const scale = game.agentScale;
  let peak = 0;
  for (const b of game.buildings) if (b.playing) b.playing.crowd = 0;

  for (const a of game.agents) {
    const x = Math.floor(a.x), y = Math.floor(a.y);
    if (!grid.inBounds(x, y)) continue;
    const i = y * grid.w + x;
    grid.crowd[i] += scale;
    if (grid.crowd[i] > peak) peak = grid.crowd[i];
    if (a.state === 'watch') {
      const st = game.buildingsById.get(a.targetId);
      if (st && st.playing) st.playing.crowd += scale;
    }
  }
  for (const b of game.buildings) {
    if (!b.playing) continue;
    b.playing.peak = Math.max(b.playing.peak || 0, b.playing.crowd);
  }
  game.peakDensity = peak;
  if (peak > game.stats.peakCrowd) game.stats.peakCrowd = peak;
}
