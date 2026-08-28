// ============================================================
//  Utilitaires généraux
// ============================================================

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
export const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));

/** Générateur pseudo-aléatoire déterministe (mulberry32) */
export function makeRng(seed = Date.now() >>> 0) {
  let a = seed >>> 0;
  const fn = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  fn.seed = seed;
  fn.int = (n) => Math.floor(fn() * n);
  fn.range = (a2, b2) => a2 + fn() * (b2 - a2);
  fn.pick = (arr) => arr[Math.floor(fn() * arr.length)];
  fn.chance = (p) => fn() < p;
  return fn;
}

export const rng = makeRng(0x51F7A2 ^ (Date.now() & 0xffff));

const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

export function money(v) {
  const n = Math.round(v);
  const s = nf0.format(Math.abs(n));
  return (n < 0 ? '-' : '') + s + ' €';
}

export function shortMoney(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',') + ' M€';
  if (a >= 1e4) return Math.round(v / 1e3) + ' k€';
  return money(v);
}

export function number(v) { return nf0.format(Math.round(v)); }

/** Minutes depuis minuit -> "HH:MM" (gère >24h) */
export function clockText(minutes) {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

export function pct(v) { return Math.round(clamp(v, 0, 100)) + '%'; }

/** Mélange en place (Fisher-Yates) */
export function shuffle(arr, r = rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = r.int(i + 1);
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

/** Interpole une couleur hex vers une autre */
export function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ar = pa >> 16, ag = (pa >> 8) & 255, ab = pa & 255;
  const br = pb >> 16, bg = (pb >> 8) & 255, bb = pb & 255;
  const r = Math.round(lerp(ar, br, t)), g = Math.round(lerp(ag, bg, t)), bl = Math.round(lerp(ab, bb, t));
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

/** Éclaircit / assombrit une couleur hex (amount -1..1) */
export function shade(hex, amount) {
  return amount >= 0 ? mixHex(hex, '#ffffff', amount) : mixHex(hex, '#000000', -amount);
}

/** Note lettrée à partir d'un score 0-100 */
export function grade(score) {
  if (score >= 90) return 'S';
  if (score >= 80) return 'A';
  if (score >= 68) return 'B';
  if (score >= 54) return 'C';
  if (score >= 38) return 'D';
  return 'E';
}

export function uid(prefix = 'id') {
  uid._n = (uid._n || 0) + 1;
  return prefix + '_' + uid._n;
}
