// Lumenfall Wardens — shared constants: board geometry, terrain rules, palette.
// Terrain is data, not decoration: every tile type carries a movement cost,
// a defence bonus and a cover value that the engine and the forecast both read.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;
export const BOARD_X = 16;
export const BOARD_Y = 104;
export const PANEL_X = 800;
export const PANEL_W = 464;

// char -> terrain. cost Infinity = impassable. def adds to the defender's DEF,
// cover subtracts from an attacker's hit chance, atk adds to an attacker's ATK.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, cover: 0, atk: 0 },
  ',': { name: 'Sand', cost: 1, def: 0, cover: 0, atk: 0 },
  f: { name: 'Pinewood', cost: 2, def: 2, cover: 20, atk: 0 },
  h: { name: 'High ground', cost: 2, def: 1, cover: 10, atk: 2 },
  '~': { name: 'Deep water', cost: Infinity, def: 0, cover: 0, atk: 0 },
  s: { name: 'Reef shallows', cost: 3, def: 1, cover: 10, atk: 0 },
  r: { name: 'Stone road', cost: 1, def: 0, cover: 0, atk: 0 },
  b: { name: 'Plank bridge', cost: 1, def: 0, cover: 0, atk: 0 },
  '#': { name: 'Basalt rock', cost: Infinity, def: 0, cover: 0, atk: 0 },
  u: { name: 'Old ruins', cost: 1, def: 2, cover: 15, atk: 0 },
  B: { name: 'Beacon', cost: 1, def: 1, cover: 0, atk: 0 },
  X: { name: 'Harbour gate', cost: 1, def: 0, cover: 0, atk: 0 },
};

export const PALETTE = {
  ink: '#10222e',
  deep: '#0b1c2a',
  sea: '#14506b',
  seaLight: '#1d7a96',
  parchment: '#f3e5c3',
  parchmentDim: '#d9c69a',
  gold: '#e8b34b',
  goldBright: '#ffd97a',
  player: '#2ec4b6',
  playerDark: '#147d74',
  enemy: '#e4572e',
  enemyDark: '#9c3418',
  ally: '#f2c14e',
  moveBlue: 'rgba(64,156,255,0.45)',
  moveEdge: '#7cc0ff',
  attackRed: 'rgba(255,72,72,0.42)',
  attackEdge: '#ff8a7a',
  abilityViolet: 'rgba(176,102,255,0.45)',
  abilityEdge: '#cf9dff',
  healGreen: 'rgba(94,230,160,0.45)',
  panel: 'rgba(13,34,48,0.92)',
  panelEdge: '#2c5a73',
  text: '#f6ecd4',
  textDim: '#b8c9c4',
};

export const FONTS = {
  title: '700 64px Georgia, "Times New Roman", serif',
  heading: '700 22px Georgia, serif',
  headingSmall: '700 16px Georgia, serif',
  body: '15px "Segoe UI", system-ui, sans-serif',
  bodyBold: '700 15px "Segoe UI", system-ui, sans-serif',
  small: '13px "Segoe UI", system-ui, sans-serif',
  smallBold: '700 13px "Segoe UI", system-ui, sans-serif',
  tiny: '11px "Segoe UI", system-ui, sans-serif',
  tinyBold: '700 11px "Segoe UI", system-ui, sans-serif',
};

export function tileToPx(x, y) {
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}

export function pxToTile(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

export const key = (x, y) => `${x},${y}`;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Deterministic per-tile hash so terrain decoration is stable between frames
// and identical for a given seed — screenshots never shimmer.
export function tileHash(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
