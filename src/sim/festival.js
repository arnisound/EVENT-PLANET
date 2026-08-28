// ============================================================
//  Déroulé du festival : programmation, jauge, journées, bilan
// ============================================================

import { PHASE, DAY_START_MIN, FESTIVAL_DAYS, MAX_AGENTS } from '../core/config.js';
import { ARTIST_BY_ID, SLOTS } from '../data/artists.js';
import { clamp, money, number } from '../core/utils.js';
import { notify, spend, earn, dayLedger, ledgerIncome, ledgerExpense } from '../core/state.js';
import { computeSafeCapacity } from './security.js';
import { siteScore, recomputeMaps } from './quality.js';
import { rollWeather } from './environment.js';
import { dailyWages, autoAssign } from './staff.js';
import { refreshServiceIndex } from './visitors.js';

export const key = (day, slot, stageId) => `${day}:${slot}:${stageId}`;

// ------------------------------------------------------------
//  Booking
// ------------------------------------------------------------
export function canBook(game, artist, stage, day, slot) {
  if (!stage.built && game.phase !== PHASE.PREP) return { ok: false, reason: 'Scène non terminée' };
  if (game.lineup[key(day, slot, stage.id)]) return { ok: false, reason: 'Créneau déjà occupé' };
  if (game.booked.has(artist.id + ':' + day)) return { ok: false, reason: 'Artiste déjà programmé ce jour' };
  if (stage.def.stage.tier < artist.minTier) return { ok: false, reason: `Exige une scène de niveau ${artist.minTier}` };
  if (game.money < artist.fee) return { ok: false, reason: 'Cachet trop élevé' };
  return { ok: true };
}

export function book(game, artistId, stageId, day, slot) {
  const artist = ARTIST_BY_ID[artistId];
  const stage = game.buildingsById.get(stageId);
  if (!artist || !stage) return { error: 'Introuvable' };
  const c = canBook(game, artist, stage, day, slot);
  if (!c.ok) return { error: c.reason };

  game.lineup[key(day, slot, stageId)] = artistId;
  game.booked.add(artistId + ':' + day);
  spend(game, artist.fee, 'artists');
  game.hype = clamp(game.hype + artist.popularity * 0.09, 0, 100);
  notify(game, `${artist.name} programmé le J${day} — ${SLOTS[slot].name} sur ${stage.def.name}.`, 'good', '🎤');
  return { ok: true };
}

export function unbook(game, stageId, day, slot) {
  const k = key(day, slot, stageId);
  const artistId = game.lineup[k];
  if (!artistId) return;
  const artist = ARTIST_BY_ID[artistId];
  delete game.lineup[k];
  game.booked.delete(artistId + ':' + day);
  // Dédit : on ne récupère que 60 % du cachet
  earn(game, artist.fee * 0.6, 'misc');
  game.hype = clamp(game.hype - artist.popularity * 0.09, 0, 100);
}

/** Programmation d'une journée, triée par créneau */
export function dayLineup(game, day) {
  const out = [];
  for (const b of game.buildings) {
    if (!b.def.stage) continue;
    for (const s of SLOTS) {
      const a = game.lineup[key(day, s.id, b.id)];
      if (a) out.push({ stage: b, slot: s, artist: ARTIST_BY_ID[a] });
    }
  }
  return out.sort((p, q) => p.slot.start - q.slot.start);
}

/** Popularité cumulée de l'affiche d'un jour */
export function lineupPower(game, day) {
  const l = dayLineup(game, day);
  if (!l.length) return 0;
  // Les têtes d'affiche comptent davantage (racine de la somme des carrés)
  const sum = l.reduce((s, e) => s + Math.pow(e.artist.popularity, 1.6) * e.slot.prime, 0);
  return Math.pow(sum, 1 / 1.6);
}

// ------------------------------------------------------------
//  Billetterie
// ------------------------------------------------------------
export function estimateAttendance(game, day) {
  const power = lineupPower(game, day);
  if (power <= 0) return 0;

  const site = siteScore(game);
  const rep = game.reputation;

  // Demande de base issue de l'affiche
  let demand = Math.pow(power, 1.75) * 2.4;

  // Réputation & buzz
  demand *= 0.55 + rep / 100 * 0.85 + game.hype / 100 * 0.35;
  // Qualité perçue du site (bouche-à-oreille des jours précédents)
  demand *= 0.7 + site / 100 * 0.5;
  // Élasticité au prix : référence 45 €
  const p = Math.max(5, game.ticketPrice);
  demand *= Math.pow(45 / p, 1.25);
  // Communication
  demand *= 1 + clamp(game.marketing / 60000, 0, 0.8);
  // Météo
  demand *= game.weather ? game.weather.attend : 1;
  // Camping : fidélise sur plusieurs jours
  const camping = game.buildings.filter(b => b.built && b.def.camping)
    .reduce((s, b) => s + b.def.camping.capacity, 0);
  if (day > 1) demand *= 1 + clamp(camping / 8000, 0, 0.35);

  // Plafond réglementaire
  const cap = computeSafeCapacity(game);
  const sold = Math.round(clamp(demand, 0, cap > 0 ? cap : demand));
  return sold;
}

// ------------------------------------------------------------
//  Ouverture / fermeture des journées
// ------------------------------------------------------------
export function openDay(game) {
  rollWeather(game);
  recomputeMaps(game);
  refreshServiceIndex(game);
  autoAssign(game);

  const cap = computeSafeCapacity(game);
  const wanted = estimateAttendance(game, game.day);
  game.attendanceToday = wanted;
  game.overCapacity = cap > 0 && wanted >= cap;

  game.agentScale = Math.max(1, Math.ceil(wanted / (MAX_AGENTS * 0.78)));
  game.arrived = 0;
  game.left = 0;
  game.onSite = 0;
  game.ghosts = 0;
  game.queueOutside = 0;
  game.angryLeavers = 0;
  game.wildPee = 0;
  game.moodExit = [];
  game.minutes = DAY_START_MIN;
  game.phase = PHASE.OPEN;
  game.ledger = dayLedger();
  game.incidents = [];
  game.agents = [];

  for (const b of game.buildings) { b.servedToday = 0; b.revenueToday = 0; b.waitAvg = 0; }

  // Recette billetterie
  const revenue = wanted * game.ticketPrice;
  earn(game, revenue, 'tickets');

  notify(game, `Jour ${game.day} — ${game.weather.icon} ${game.weather.name}. ${number(wanted)} billets vendus (${money(revenue)}).`, 'good', '🎟️');
  if (!game.buildings.some(b => b.built && b.def.entrance)) {
    notify(game, "Aucune entrée construite : le public reste dehors !", 'bad', '🚧');
  }
  if (game.overCapacity) {
    notify(game, "Jauge maximale atteinte : ajoutez des sorties de secours et des agents.", 'warn', '⚠️');
  }
}

export function closeDay(game) {
  game.phase = PHASE.TEARDOWN;

  // Salaires & exploitation
  const wages = dailyWages(game);
  if (wages) spend(game, wages, 'staffWages');
  let upkeep = 0;
  for (const b of game.buildings) if (b.built) upkeep += b.def.upkeep || 0;
  if (upkeep) spend(game, upkeep, 'upkeep');

  // Satisfaction moyenne des sortants
  const moods = game.moodExit && game.moodExit.length ? game.moodExit : [game.avgMood || 55];
  const satisfaction = clamp(moods.reduce((s, m) => s + m, 0) / moods.length, 0, 100);
  game.satisfaction = satisfaction;

  // Évolution de la réputation
  const site = siteScore(game);
  const target = satisfaction * 0.55 + site * 0.30 + game.safety * 0.15;
  const delta = clamp((target - game.reputation) * 0.45, -18, 14);
  game.reputation = clamp(game.reputation + delta, 0, 100);
  game.hype = clamp(game.hype * 0.8 + satisfaction * 0.12, 0, 100);

  const report = {
    day: game.day,
    weather: game.weather,
    attendance: game.attendanceToday,
    satisfaction,
    reputation: game.reputation,
    repDelta: delta,
    ledger: { ...game.ledger },
    income: ledgerIncome(game.ledger),
    expense: ledgerExpense(game.ledger),
    incidents: game.stats.incidentsFailed,
    handled: game.stats.incidentsHandled,
    cleanliness: game.cleanliness,
    angry: game.angryLeavers || 0,
    lineup: dayLineup(game, game.day).map(e => ({ artist: e.artist.name, stage: e.stage.def.name, slot: e.slot.name })),
  };
  report.profit = report.income - report.expense;
  game.history.push(report);
  game.lastReport = report;

  notify(game, `Fin du jour ${game.day} — satisfaction ${Math.round(satisfaction)} %, résultat ${money(report.profit)}.`,
    report.profit >= 0 ? 'good' : 'warn', '📊');

  if (game.money < -80000) {
    game.gameOver = { title: 'Faillite', text: "Les banques coupent les vivres : le festival est annulé." };
  }
  return report;
}

export function nextDay(game) {
  if (game.day >= FESTIVAL_DAYS) {
    game.phase = PHASE.ENDED;
    finalReport(game);
    return;
  }
  game.day++;
  game.phase = PHASE.PREP;
  game.minutes = DAY_START_MIN;
  game.agents = [];
  game.incidents = [];
  // Nuit de remise en état
  const grid = game.grid;
  const cleaners = game.staff.filter(s => s.role === 'cleaner').length;
  const clean = clamp(0.25 + cleaners * 0.12, 0, 0.95);
  for (let i = 0; i < grid.litter.length; i++) grid.litter[i] *= 1 - clean;
  notify(game, `Nuit de remise en état — préparez le jour ${game.day}.`, 'info', '🌙');
}

function finalReport(game) {
  const totalAtt = game.history.reduce((s, r) => s + r.attendance, 0);
  const profit = game.history.reduce((s, r) => s + r.profit, 0);
  const avgSat = game.history.reduce((s, r) => s + r.satisfaction, 0) / Math.max(1, game.history.length);
  game.finalReport = {
    attendance: totalAtt, profit, avgSat,
    reputation: game.reputation,
    money: game.money,
    incidents: game.stats.incidentsFailed,
  };
  notify(game, `Festival terminé ! ${number(totalAtt)} festivaliers, résultat cumulé ${money(profit)}.`, 'good', '🏁');
}

// ------------------------------------------------------------
//  Concerts en direct
// ------------------------------------------------------------
export function updateShows(game) {
  const m = game.minutes;
  for (const b of game.buildings) {
    if (!b.def.stage) continue;
    const slot = SLOTS.find(s => m >= s.start && m < s.end);
    const artistId = slot ? game.lineup[key(game.day, slot.id, b.id)] : null;

    if (!artistId) {
      if (b.playing) {
        endShow(game, b);
      }
      b.playing = null;
      continue;
    }
    if (b.playing && b.playing.artist.id === artistId) continue;
    // Nouveau concert
    const artist = ARTIST_BY_ID[artistId];
    const q = b.quality ? b.quality.total : 0;
    b.playing = { artist, slot, crowd: 0, peak: 0, start: m, quality: q, failed: false };

    if (!b.active) {
      b.playing.failed = true;
      game.reputation = clamp(game.reputation - 3.5, 0, 100);
      notify(game, `${artist.name} ne peut pas jouer : ${b.def.name} est hors service !`, 'bad', '🔌');
    } else if (b.quality && b.quality.sound < artist.minSound) {
      b.playing.riderFail = true;
      game.reputation = clamp(game.reputation - 1.6, 0, 100);
      notify(game, `${artist.name} : rider son non respecté (${b.quality.sound}/${artist.minSound}). Prestation dégradée.`, 'warn', '🔊');
    } else {
      notify(game, `${artist.name} entre en scène sur ${b.def.name} !`, 'good', '🎶');
    }
  }
}

function endShow(game, b) {
  const p = b.playing;
  if (!p || p.ended) return;
  p.ended = true;
  const q = b.quality ? b.quality.total : 0;
  const drawn = p.peak;
  const expected = Math.min(b.def.stage.capacity, p.artist.popularity * 45);
  const fill = expected > 0 ? clamp(drawn / expected, 0, 1.4) : 0;
  let rep = 0;
  if (p.failed) rep = -2;
  else rep = (q / 100) * 1.4 * fill + (p.artist.popularity / 100) * 0.9 * fill - 0.4;
  game.reputation = clamp(game.reputation + rep, 0, 100);
}
