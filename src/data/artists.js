// ============================================================
//  Artistes bookables — noms fictifs
//  popularity : 1-100 (pouvoir d'attraction)
//  fee        : cachet par prestation (€)
//  minTier    : niveau de scène minimal exigé au contrat
//  minSound   : score son minimal exigé (rider technique)
//  energy     : intensité de la prestation (impact fun & densité)
// ============================================================

export const GENRES = {
  electro: { name: 'Électro',   color: '#7bf0c8' },
  rock:    { name: 'Rock',      color: '#e35d5d' },
  rap:     { name: 'Rap',       color: '#f4c95d' },
  pop:     { name: 'Pop',       color: '#e86ab0' },
  world:   { name: 'World',     color: '#6bbf59' },
  metal:   { name: 'Metal',     color: '#9d7cf0' },
};

export const ARTISTS = [
  // --- Têtes d'affiche ---
  { id: 'a_nova',    name: 'NOVA KØLLECTIV',   genre: 'electro', popularity: 96, fee: 145000, minTier: 4, minSound: 78, energy: 1.35 },
  { id: 'a_vortex',  name: 'Vortex Machine',   genre: 'metal',   popularity: 90, fee: 118000, minTier: 4, minSound: 74, energy: 1.40 },
  { id: 'a_lune',    name: 'Lune Écarlate',    genre: 'pop',     popularity: 93, fee: 132000, minTier: 4, minSound: 70, energy: 1.05 },
  { id: 'a_kobra',   name: 'KOBRA 7',          genre: 'rap',     popularity: 88, fee: 104000, minTier: 3, minSound: 72, energy: 1.25 },

  // --- Grosses affiches ---
  { id: 'a_paloma',  name: 'Paloma Sauvage',   genre: 'world',   popularity: 78, fee: 62000,  minTier: 3, minSound: 60, energy: 1.00 },
  { id: 'a_static',  name: 'Static Bloom',     genre: 'rock',    popularity: 74, fee: 55000,  minTier: 3, minSound: 62, energy: 1.20 },
  { id: 'a_hex',     name: 'HEX//RUN',         genre: 'electro', popularity: 71, fee: 48000,  minTier: 3, minSound: 64, energy: 1.30 },
  { id: 'a_mireille',name: 'Mireille & les Cygnes', genre: 'pop', popularity: 68, fee: 41000, minTier: 2, minSound: 52, energy: 0.90 },

  // --- Milieu d'affiche ---
  { id: 'a_gravier', name: 'Gravier Sonore',   genre: 'rock',    popularity: 58, fee: 24000,  minTier: 2, minSound: 48, energy: 1.10 },
  { id: 'a_bamako',  name: 'Bamako Express',   genre: 'world',   popularity: 55, fee: 21000,  minTier: 2, minSound: 44, energy: 1.05 },
  { id: 'a_zephyr',  name: 'Zephyr Dub System',genre: 'electro', popularity: 52, fee: 18500,  minTier: 2, minSound: 50, energy: 1.15 },
  { id: 'a_cortex',  name: 'Cortex Baleine',   genre: 'metal',   popularity: 49, fee: 16000,  minTier: 2, minSound: 46, energy: 1.35 },
  { id: 'a_neige',   name: 'NEIGE.exe',        genre: 'rap',     popularity: 47, fee: 14500,  minTier: 2, minSound: 44, energy: 1.20 },

  // --- Découvertes ---
  { id: 'a_petitor', name: 'Le Petit Orage',   genre: 'pop',     popularity: 34, fee: 6200,   minTier: 1, minSound: 28, energy: 0.85 },
  { id: 'a_mousse',  name: 'Mousse Hydraulique',genre: 'electro',popularity: 31, fee: 5400,   minTier: 1, minSound: 30, energy: 1.10 },
  { id: 'a_kiosque', name: 'Kiosque Perdu',    genre: 'rock',    popularity: 28, fee: 4600,   minTier: 1, minSound: 26, energy: 1.00 },
  { id: 'a_safran',  name: 'Safran Collectif', genre: 'world',   popularity: 25, fee: 3800,   minTier: 1, minSound: 22, energy: 0.95 },
  { id: 'a_verso',   name: 'VERSO',            genre: 'rap',     popularity: 22, fee: 3200,   minTier: 1, minSound: 24, energy: 1.05 },
  { id: 'a_brume',   name: 'Brume Basse',      genre: 'metal',   popularity: 19, fee: 2600,   minTier: 1, minSound: 25, energy: 1.25 },
  { id: 'a_local',   name: 'Fanfare du Coin',  genre: 'world',   popularity: 12, fee: 1200,   minTier: 1, minSound: 15, energy: 0.80 },
];

export const ARTIST_BY_ID = Object.fromEntries(ARTISTS.map(a => [a.id, a]));

// Créneaux horaires d'une journée de festival (minutes depuis minuit)
export const SLOTS = [
  { id: 0, start: 13 * 60, end: 14 * 60 + 30, name: '13:00 – 14:30', prime: 0.45 },
  { id: 1, start: 15 * 60, end: 16 * 60 + 30, name: '15:00 – 16:30', prime: 0.60 },
  { id: 2, start: 17 * 60, end: 18 * 60 + 30, name: '17:00 – 18:30', prime: 0.78 },
  { id: 3, start: 19 * 60, end: 20 * 60 + 30, name: '19:00 – 20:30', prime: 0.92 },
  { id: 4, start: 21 * 60, end: 22 * 60 + 45, name: '21:00 – 22:45', prime: 1.00 },
  { id: 5, start: 23 * 60, end: 24 * 60 + 30, name: '23:00 – 00:30', prime: 0.88 },
  { id: 6, start: 25 * 60, end: 26 * 60,      name: '01:00 – 02:00', prime: 0.55 },
];

export function slotAt(minutes) {
  return SLOTS.find(s => minutes >= s.start && minutes < s.end) || null;
}
