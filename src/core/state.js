// ============================================================
//  État global de la partie
// ============================================================

import { Grid, FieldCache } from './grid.js';
import {
  START_MONEY, START_REPUTATION, FESTIVAL_DAYS, PHASE,
  DAY_START_MIN, WEATHER,
} from './config.js';
import { makeRng } from './utils.js';
import { FESTIVAL_DAYS as DAYS } from './config.js';

export function createGame(seed = (Math.random() * 1e9) | 0) {
  const rng = makeRng(seed);
  const grid = new Grid();
  grid.generate(rng);

  const game = {
    seed,
    rng,
    grid,
    fields: new FieldCache(grid),

    // --- Temps ---------------------------------------------
    phase: PHASE.PREP,
    day: 1,                     // 1..FESTIVAL_DAYS
    totalDays: FESTIVAL_DAYS,
    minutes: DAY_START_MIN,     // horloge interne du jour courant
    prepDaysLeft: 4,            // jours de montage restants avant le J1
    speed: 1,
    elapsed: 0,                 // secondes réelles simulées

    // --- Argent & image ------------------------------------
    money: START_MONEY,
    reputation: START_REPUTATION,
    hype: 30,                   // buzz généré par la programmation
    green: 40,                  // image écologique
    safety: 50,                 // note de sécurité

    ticketPrice: 49,
    marketing: 0,               // € investis en communication
    loan: 0,
    loanRate: 0.06,

    // --- Contenu -------------------------------------------
    buildings: [],              // instances construites
    buildingsById: new Map(),
    agents: [],                 // festivaliers simulés
    staff: [],                  // personnel
    incidents: [],              // incidents en cours
    lineup: {},                 // "day:slot:stageId" -> artistId
    booked: new Set(),          // artistes déjà engagés

    // --- Électricité ---------------------------------------
    networks: [],               // { id, supply, demand, ok, buildings[] }
    powerSupply: 0,
    powerDemand: 0,
    blackout: false,

    // --- Public --------------------------------------------
    attendanceToday: 0,         // billets vendus pour la journée
    onSite: 0,                  // personnes présentes
    arrived: 0,
    left: 0,
    satisfaction: 60,
    safeCapacity: 0,
    cleanliness: 100,

    // --- Météo ---------------------------------------------
    weather: WEATHER.CLOUD,
    forecast: [],

    // --- Comptabilité --------------------------------------
    ledger: dayLedger(),
    history: [],                // bilan par journée

    // --- Interface -----------------------------------------
    notifications: [],
    selected: null,             // bâtiment sélectionné
    tool: null,                 // définition en cours de placement
    toolRot: 0,                 // orientation de pose (0-3)
    hoverTile: null,
    overlay: 'none',            // none | power | crowd | security | clean
    gameOver: null,

    // --- Divers --------------------------------------------
    nextBuildingId: 1,
    nextStaffId: 1,
    stats: {
      totalRevenue: 0, totalCost: 0, visitorsServed: 0,
      incidentsHandled: 0, incidentsFailed: 0, peakCrowd: 0,
    },
  };

  game.forecast = rollForecast(game);
  return game;
}

export function dayLedger() {
  return {
    tickets: 0, bar: 0, food: 0, merch: 0, misc: 0,
    artists: 0, staffWages: 0, upkeep: 0, build: 0, fines: 0, marketing: 0,
  };
}

export function ledgerIncome(l) { return l.tickets + l.bar + l.food + l.merch + l.misc; }
export function ledgerExpense(l) { return l.artists + l.staffWages + l.upkeep + l.build + l.fines + l.marketing; }

/** Prévisions météo pour toutes les journées */
function rollForecast(game) {
  const pool = [WEATHER.SUN, WEATHER.SUN, WEATHER.CLOUD, WEATHER.CLOUD, WEATHER.RAIN, WEATHER.HEAT, WEATHER.STORM];
  const f = [];
  for (let d = 0; d < DAYS; d++) f.push(game.rng.pick(pool));
  return f;
}

// ------------------------------------------------------------
//  Notifications
// ------------------------------------------------------------
export function notify(game, text, kind = 'info', icon = 'ℹ️') {
  const n = { id: game.notifications.length + 1, text, kind, icon, t: Date.now(), day: game.day };
  game.notifications.unshift(n);
  if (game.notifications.length > 120) game.notifications.length = 120;
  game.uiDirty = true;
  return n;
}

// ------------------------------------------------------------
//  Argent
// ------------------------------------------------------------
export function spend(game, amount, category = 'misc') {
  game.money -= amount;
  game.stats.totalCost += amount;
  if (game.ledger[category] !== undefined) game.ledger[category] += amount;
  return true;
}

export function earn(game, amount, category = 'misc') {
  game.money += amount;
  game.stats.totalRevenue += amount;
  if (game.ledger[category] !== undefined) game.ledger[category] += amount;
}

export function canAfford(game, amount) { return game.money >= amount; }
