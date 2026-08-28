// ============================================================
//  EVENT PLANET — point d'entrée
// ============================================================

import { createGame, notify } from './core/state.js';
import { SIM_DT, SPEEDS, MINUTES_PER_SECOND, PHASE, DAY_END_MIN, GRID_W, GRID_H } from './core/config.js';
import { Camera } from './render/camera.js';
import { Renderer } from './render/renderer.js';
import { UI } from './ui/ui.js';
import { openModal } from './ui/modals.js';
import { defOf } from './data/buildings.js';
import { placeBuilding, bulldozeAt, updateConstruction } from './sim/build.js';
import { updatePower, updateBreakdowns } from './sim/power.js';
import { recomputeMaps } from './sim/quality.js';
import {
  updateAgents, updateArrivals, updateServices, updateCrowdMap, refreshServiceIndex,
} from './sim/visitors.js';
import { updateStaff, autoAssign } from './sim/staff.js';
import { updateSecurity } from './sim/security.js';
import { updateEnvironment, weatherEvent } from './sim/environment.js';
import { openDay, closeDay, nextDay, updateShows } from './sim/festival.js';

const canvas = document.getElementById('view');

const app = {
  game: null, cam: null, renderer: null, ui: null,
  setTool, mainAction,
};

// ------------------------------------------------------------
//  Initialisation
// ------------------------------------------------------------
function init() {
  const game = createGame();
  app.game = game;
  game.agentScale = 1;
  game.risk = 0;
  game.queueOutside = 0;

  const cam = new Camera(canvas);
  const renderer = new Renderer(canvas, cam);
  app.cam = cam; app.renderer = renderer;
  renderer.resize();
  cam.centerOn(GRID_W / 2, GRID_H / 2 + 6);
  cam.zoom = 1.05;

  // Entrée offerte, posée sur la route d'accès
  const ent = defOf('entrance');
  placeBuilding(game, ent, Math.floor(GRID_W / 2) - 2, GRID_H - 8, { free: true, instant: true });

  updatePower(game);
  recomputeMaps(game);
  refreshServiceIndex(game);

  app.ui = new UI(game, app);
  bindInput();
  window.addEventListener('resize', () => renderer.resize());

  notify(game, "Bienvenue ! Construisez votre site, programmez des artistes, puis ouvrez les portes.", 'info', '🎪');
  notify(game, "Astuce : commencez par une scène, un groupe électrogène et des câbles.", 'info', '💡');

  openModal(game, app, 'help');

  window.EP = app;   // accès console : EP.game, EP.cam…
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------
//  Outils
// ------------------------------------------------------------
function setTool(def) {
  const game = app.game;
  game.tool = (game.tool && game.tool.id === def.id) ? null : def;
  game.selected = null;
  app.ui.showInspector(null);
  app.ui.syncToolSelection();
  canvas.classList.toggle('placing', !!game.tool);
}

function mainAction() {
  const game = app.game;
  if (game.phase === PHASE.PREP) {
    const stages = game.buildings.filter(b => b.def.stage && b.built);
    if (!stages.length) {
      const wip = game.buildings.some(b => b.def.stage && !b.built);
      notify(game, wip
        ? "La scène est encore en montage : laissez le temps s'écouler ou embauchez des monteurs."
        : "Construisez au moins une scène avant d'ouvrir.", 'bad', '🎪');
      return;
    }
    const hasShow = Object.keys(game.lineup).some(k => k.startsWith(game.day + ':'));
    if (!hasShow) { notify(game, "Aucun artiste programmé aujourd'hui : ouvrez la Programmation.", 'bad', '🎤'); return; }
    openDay(game);
    game.speed = 1;
    app.ui.syncSpeedButtons();
  } else if (game.phase === PHASE.TEARDOWN) {
    nextDay(game);
    if (game.phase === PHASE.ENDED) openModal(game, app, 'final');
  } else if (game.phase === PHASE.ENDED) {
    openModal(game, app, 'final');
  }
}

// ------------------------------------------------------------
//  Entrées clavier / souris
// ------------------------------------------------------------
let dragging = false, panning = false, lastPx = 0, lastPy = 0, movedPx = 0;
let painted = new Set();

function bindInput() {
  const game = app.game, cam = app.cam;

  canvas.addEventListener('contextmenu', e => e.preventDefault());

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    lastPx = e.clientX; lastPy = e.clientY; movedPx = 0;
    if (e.button === 2 || e.button === 1) { panning = true; canvas.classList.add('panning'); return; }
    dragging = true;
    painted.clear();
    if (game.tool) applyTool(e);
  });

  canvas.addEventListener('pointermove', e => {
    const dx = e.clientX - lastPx, dy = e.clientY - lastPy;
    lastPx = e.clientX; lastPy = e.clientY;
    movedPx += Math.abs(dx) + Math.abs(dy);

    if (panning) { cam.pan(dx, dy); return; }

    const r = canvas.getBoundingClientRect();
    const t = cam.screenToTile(e.clientX - r.left, e.clientY - r.top);
    game.hoverTile = (t[0] >= 0 && t[1] >= 0 && t[0] < GRID_W && t[1] < GRID_H) ? t : null;

    if (dragging) {
      if (game.tool && isPaintTool(game.tool)) applyTool(e);
      else if (!game.tool && movedPx > 6) { cam.pan(dx, dy); canvas.classList.add('panning'); }
    }
  });

  canvas.addEventListener('pointerup', e => {
    if (dragging && !panning && movedPx < 7 && !game.tool) selectAt(e);
    dragging = false; panning = false;
    canvas.classList.remove('panning');
  });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    cam.zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });

  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    switch (e.key) {
      case 'Escape':
        if (!document.getElementById('modal-layer').classList.contains('hidden')) app.ui.closeModal();
        else { game.tool = null; game.selected = null; app.ui.showInspector(null); app.ui.syncToolSelection(); canvas.classList.remove('placing'); }
        break;
      case ' ':
        e.preventDefault();
        game.speed = game.speed === 0 ? 1 : 0;
        app.ui.syncSpeedButtons();
        break;
      case '1': game.speed = 1; app.ui.syncSpeedButtons(); break;
      case '2': game.speed = 2; app.ui.syncSpeedButtons(); break;
      case '3': game.speed = 3; app.ui.syncSpeedButtons(); break;
      case 'p': case 'P': openModal(game, app, 'lineup'); break;
      case 'e': case 'E': openModal(game, app, 'staff'); break;
      case 'f': case 'F': openModal(game, app, 'finance'); break;
      case 'h': case 'H': openModal(game, app, 'help'); break;
      case 'Delete': case 'Backspace': setTool(defOf('bulldoze')); break;
    }
  });
}

function isPaintTool(def) {
  return def.tool === 'path' || def.tool === 'cable' || def.tool === 'fence' || def.tool === 'bulldoze';
}

function applyTool(e) {
  const game = app.game, cam = app.cam;
  const r = canvas.getBoundingClientRect();
  const [x, y] = cam.screenToTile(e.clientX - r.left, e.clientY - r.top);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return;
  const k = y * GRID_W + x;
  if (painted.has(k)) return;
  painted.add(k);

  const def = game.tool;
  if (def.tool === 'bulldoze') { bulldozeAt(game, x, y); return; }

  const res = placeBuilding(game, def, x, y);
  if (res && res.error) {
    if (!game._lastErr || Date.now() - game._lastErr > 900) {
      game._lastErr = Date.now();
      notify(game, res.error, 'warn', '⛔');
    }
  } else if (res && res.building && !isPaintTool(def)) {
    // Un seul bâtiment par clic
    if (!e.shiftKey) { game.tool = def; }
  }
}

function selectAt(e) {
  const game = app.game, cam = app.cam;
  const r = canvas.getBoundingClientRect();
  const [x, y] = cam.screenToTile(e.clientX - r.left, e.clientY - r.top);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return;
  const id = game.grid.build[y * GRID_W + x];
  const b = id >= 0 ? game.buildingsById.get(id) : null;
  game.selected = b || null;
  app.ui.showInspector(b || null);
}

// ------------------------------------------------------------
//  Boucle
// ------------------------------------------------------------
let last = performance.now();
let acc = 0;
let simTick = 0;

function frame(now) {
  const game = app.game;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;

  const mult = SPEEDS[game.speed] || 0;
  acc += dt * mult;
  let steps = 0;
  const budget = performance.now() + 12;   // ms max consacrées à la simulation
  try {
    while (acc >= SIM_DT && steps < 16) {
      step(game, SIM_DT); acc -= SIM_DT; steps++;
      if (steps % 4 === 0 && performance.now() > budget) break;
    }
    if (acc > SIM_DT * 16) acc = SIM_DT * 16;
  } catch (err) {
    console.error('Erreur de simulation :', err);
    game.speed = 0;
    if (!game._simErr) {
      game._simErr = true;
      notify(game, 'Une erreur interne a interrompu la simulation (voir la console).', 'bad', '💥');
    }
  }

  try {
    app.renderer.render(game, dt);
    app.ui.refresh();
  } catch (err) {
    console.error('Erreur de rendu :', err);
  }

  requestAnimationFrame(frame);
}

function step(game, dt) {
  simTick++;
  const minutes = dt * MINUTES_PER_SECOND;

  if (game.powerDirty) updatePower(game);
  if (game.qualityDirty) recomputeMaps(game);

  updateConstruction(game, minutes);
  updateStaff(game, dt, minutes);

  if (game.phase === PHASE.OPEN) {
    game.minutes += minutes;

    if (simTick % 10 === 0) updateShows(game);
    updateArrivals(game, minutes);
    updateAgents(game, dt, minutes);
    updateServices(game, minutes);
    if (simTick % 5 === 0) updateCrowdMap(game);
    if (simTick % 3 === 0) updateSecurity(game, minutes * 3);
    if (simTick % 6 === 0) updateEnvironment(game, minutes * 6);
    updateBreakdowns(game, minutes);
    weatherEvent(game, minutes);
    if (simTick % 90 === 0) { recomputeMaps(game); autoAssign(game); }

    if (game.minutes >= DAY_END_MIN) {
      const report = closeDay(game);
      applyLoanInterest(game);
      game.speed = 0;
      app.ui.syncSpeedButtons();
      openModal(game, app, 'report', report);
    }
  } else if (game.phase === PHASE.PREP) {
    game.minutes += minutes;
    if (simTick % 60 === 0 && game.qualityDirty === false) recomputeMaps(game);
  }

  if (game.gameOver && !game.gameOverShown) {
    game.gameOverShown = true;
    game.speed = 0;
    app.ui.syncSpeedButtons();
    openModal(game, app, 'gameover');
  }
}

function applyLoanInterest(game) {
  if (game.loan > 0) {
    const interest = Math.round(game.loan * game.loanRate);
    game.money -= interest;
    game.ledger.misc -= interest;
    notify(game, `Intérêts d'emprunt : ${interest} €`, 'info', '🏦');
  }
}

init();
