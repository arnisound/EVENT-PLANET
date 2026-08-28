// ============================================================
//  EVENT PLANET — Configuration globale & constantes
// ============================================================

export const TILE_W = 64;          // largeur d'une tuile isométrique (px)
export const TILE_H = 32;          // hauteur d'une tuile isométrique (px)
export const LEVEL_H = 20;         // hauteur d'un "étage" pour l'extrusion 3D

export const GRID_W = 56;
export const GRID_H = 56;

export const SIM_HZ = 30;                 // pas de simulation fixe
export const SIM_DT = 1 / SIM_HZ;
export const MINUTES_PER_SECOND = 3;      // 1s réelle = 3 min de jeu (vitesse x1)

export const SPEEDS = [0, 1, 2, 4];       // pause, x1, x2, x4

// --- Terrain -------------------------------------------------
export const TERRAIN = { GRASS: 0, DIRT: 1, MUD: 2 };

// --- Revêtements (couche « sol ») ----------------------------
export const PATH = { NONE: 0, GRAVEL: 1, BETON: 2, TRACKWAY: 3 };

export const PATH_INFO = {
  [PATH.GRAVEL]:   { name: 'Chemin gravier', speed: 1.25, mudProof: 0.5, color: '#9b9385' },
  [PATH.BETON]:    { name: 'Allée béton',    speed: 1.45, mudProof: 1.0, color: '#a8adb4' },
  [PATH.TRACKWAY]: { name: 'Plaque roulage', speed: 1.15, mudProof: 1.0, color: '#5d6470' },
};

// --- Obstacles (couche « barrières ») ------------------------
export const FENCE = { NONE: 0, BARRIER: 1, HERAS: 2, GATE: 3 };

export const FENCE_INFO = {
  [FENCE.BARRIER]: { name: 'Barrière foule', blocks: true,  height: 0.35, color: '#cfd4dc' },
  [FENCE.HERAS]:   { name: 'Clôture Heras',  blocks: true,  height: 0.9,  color: '#8f9aa6' },
  [FENCE.GATE]:    { name: 'Passage',        blocks: false, height: 0.35, color: '#d8b45a' },
};

// --- Économie de départ --------------------------------------
export const START_MONEY = 320000;
export const FESTIVAL_DAYS = 3;

export const DAY_START_MIN = 11 * 60;      // 11h00 ouverture des portes
export const DAY_END_MIN   = 26 * 60;      // 02h00 (le lendemain) fermeture

// --- Besoins des visiteurs -----------------------------------
// Valeurs 0..100 (100 = pleinement satisfait). Décroissance / minute de jeu.
export const NEED_DECAY = {
  thirst:  0.55,
  hunger:  0.26,
  bladder: 0.30,
  energy:  0.16,
  fun:     0.15,
};

export const NEED_LABELS = {
  thirst:  'Soif',
  hunger:  'Faim',
  bladder: 'Vessie',
  energy:  'Énergie',
  fun:     'Fun',
};

// Seuil sous lequel un visiteur part chercher une solution
export const NEED_URGENT = 42;
export const NEED_CRITICAL = 15;

export const MAX_AGENTS = 900;     // agents simulés simultanément
export const PEOPLE_PER_AGENT = 4; // 1 agent affiché = 4 festivaliers

// --- Réputation ----------------------------------------------
export const START_REPUTATION = 45;

// --- Météo ---------------------------------------------------
export const WEATHER = {
  SUN:    { id: 'SUN',    name: 'Soleil',    icon: '☀️', attend: 1.10, thirst: 1.35, mud: -0.02 },
  CLOUD:  { id: 'CLOUD',  name: 'Nuageux',   icon: '⛅', attend: 1.00, thirst: 1.00, mud: -0.01 },
  RAIN:   { id: 'RAIN',   name: 'Pluie',     icon: '🌧️', attend: 0.78, thirst: 0.80, mud:  0.06 },
  STORM:  { id: 'STORM',  name: 'Orage',     icon: '⛈️', attend: 0.55, thirst: 0.75, mud:  0.14 },
  HEAT:   { id: 'HEAT',   name: 'Canicule',  icon: '🔥', attend: 0.95, thirst: 1.90, mud: -0.03 },
};

// --- Phases de jeu -------------------------------------------
export const PHASE = {
  PREP:     'PREP',      // montage : construction libre, pas de public
  OPEN:     'OPEN',      // journée de festival en cours
  TEARDOWN: 'TEARDOWN',  // bilan de fin de journée
  ENDED:    'ENDED',     // festival terminé
};

export const CAT_INFO = {
  terrain:     { name: 'Sol & voirie',  icon: '🛣️', color: '#8d8577' },
  scene:       { name: 'Scènes',        icon: '🎪', color: '#e0567a' },
  son:         { name: 'Son',           icon: '🔊', color: '#4ea8de' },
  lumiere:     { name: 'Lumière',       icon: '💡', color: '#f4c95d' },
  video:       { name: 'Vidéo',         icon: '📺', color: '#9d7cf0' },
  stand:       { name: 'Stands',        icon: '🍺', color: '#e08b3c' },
  sanitaire:   { name: 'Sanitaires',    icon: '🚻', color: '#57bd8a' },
  electricite: { name: 'Électricité',   icon: '⚡', color: '#f0d24a' },
  securite:    { name: 'Sécurité',      icon: '🛡️', color: '#e35d5d' },
  service:     { name: 'Services',      icon: '🎟️', color: '#57c4c4' },
  deco:        { name: 'Décoration',    icon: '🌳', color: '#6bbf59' },
};
