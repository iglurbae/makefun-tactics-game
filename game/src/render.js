// Lumenfall Wardens — rendering: the board and its terrain, hand-drawn unit
// figures (one silhouette per class), move/attack/ability overlays, enemy
// intent telegraphs, the initiative turn-order bar, unit card, damage
// forecast, battle log, main menu, campaign map, victory and help screens.
// Everything is canvas vector art; the game ships no image files.

import { VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, PANEL_W,
  PALETTE as P, FONTS as F, key, tileHash, clamp } from './config.js';
import { MISSIONS, WARDENS, ASHEN } from './world.js';
import { terrainAt, tileChar } from './engine.js';

// ------------------------------------------------------------------ helpers
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = P.panel) {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, font, color, maxLines = 3) {
  ctx.font = font;
  const words = String(str).split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, y + lines * lineHeight, font, color);
      lines++;
      if (lines >= maxLines) return lines;
      line = word;
    } else line = trial;
  }
  if (line && lines < maxLines) {
    text(ctx, line, x, y + lines * lineHeight, font, color);
    lines++;
  }
  return lines;
}

// A clickable button: draws itself and registers its rect for input.
function button(state, ctx, x, y, w, h, id, label, opts = {}) {
  const enabled = opts.enabled !== false;
  const hover = state.hoverPx && state.hoverPx.x >= x && state.hoverPx.x <= x + w &&
    state.hoverPx.y >= y && state.hoverPx.y <= y + h;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = !enabled ? 'rgba(40,60,72,0.7)'
    : opts.primary ? (hover ? '#f5c65c' : P.gold)
    : hover ? '#1d4a63' : '#14344a';
  ctx.fill();
  ctx.strokeStyle = opts.primary ? P.goldBright : P.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 5, opts.font || F.bodyBold,
    !enabled ? '#7d929c' : opts.primary ? '#2a1e08' : P.text, 'center');
  state.buttons.push({ id, x, y, w, h, enabled });
}

function hpBar(ctx, x, y, w, unit, h = 6) {
  roundRect(ctx, x, y, w, h, 3);
  ctx.fillStyle = 'rgba(6,18,26,0.85)';
  ctx.fill();
  const frac = clamp(unit.hp / unit.maxHp, 0, 1);
  if (frac > 0) {
    roundRect(ctx, x + 1, y + 1, Math.max(3, (w - 2) * frac), h - 2, 2);
    ctx.fillStyle = unit.side === 'enemy' ? '#ff7a52' : frac > 0.35 ? '#5ee6a0' : '#ffb84d';
    ctx.fill();
  }
  if (unit.shield > 0) {
    const sw = clamp(unit.shield / unit.maxHp, 0, 1) * (w - 2);
    ctx.fillStyle = '#7cc0ff';
    ctx.fillRect(x + 1, y - 3, sw, 2.5);
  }
}

// ------------------------------------------------------------- unit figures
// One silhouette per class, drawn from shapes: cloak, head, hair or hood and
// a signature weapon. scale 1 = board size (~46px tall), larger for cards.
export function drawFigure(ctx, unit, cx, cy, scale = 1, opts = {}) {
  const s = scale * (unit.boss ? 1.45 : unit.cls === 'brute' ? 1.18 : unit.cls === 'skitter' ? 0.82 : 1);
  const face = unit.face || 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(face * s, s);
  if (opts.grey) ctx.globalAlpha = 0.55;
  const bob = opts.bob || 0;
  ctx.translate(0, bob);

  if (unit.cls === 'cart') { drawCart(ctx, unit); ctx.restore(); return; }
  if (unit.cls === 'beacon') { drawBeacon(ctx, unit, opts.time || 0); ctx.restore(); return; }

  const wide = unit.cls === 'brute' || unit.cls === 'bulwark' ? 15 : unit.cls === 'bellkeeper' ? 14 : 11;
  // flowing cape behind the body, in the class accent
  ctx.beginPath();
  ctx.moveTo(-6, -11);
  ctx.quadraticCurveTo(-wide - 7, 2, -wide - 4, 21);
  ctx.quadraticCurveTo(-wide + 3, 17, -wide + 2, 20);
  ctx.lineTo(-4, 20);
  ctx.closePath();
  ctx.fillStyle = unit.accent;
  ctx.globalAlpha *= 0.75;
  ctx.fill();
  ctx.globalAlpha = opts.grey ? 0.55 : 1;
  // boots
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(-9.5, 18.5, 7.5, 4.4);
  ctx.fillRect(2.5, 18.5, 7.5, 4.4);
  // cloak / body
  ctx.beginPath();
  ctx.moveTo(-wide, 20);
  ctx.quadraticCurveTo(-wide - 2, -2, -7, -12);
  ctx.lineTo(7, -12);
  ctx.quadraticCurveTo(wide + 2, -2, wide, 20);
  ctx.closePath();
  ctx.fillStyle = unit.color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(6,18,26,0.8)';
  ctx.lineWidth = 2.1;
  ctx.stroke();
  // shoulder pauldrons + scarf
  for (const sx of [-8.6, 8.6]) {
    ctx.beginPath();
    ctx.arc(sx, -9.5, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = unit.accent;
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,18,26,0.6)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.fillStyle = unit.accent;
  ctx.fillRect(-6.4, -13.4, 12.8, 3.6);
  // cloak shading + trim
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(wide, 20);
  ctx.lineTo(2, 20);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fill();
  ctx.fillStyle = unit.accent;
  ctx.fillRect(-wide + 2, 16.5, wide * 2 - 4, 2.6);
  // belt
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(-8, 4, 16, 3.4);
  ctx.fillStyle = P.gold;
  ctx.fillRect(-2.4, 4.4, 4.8, 2.6);
  // chest emblem
  ctx.beginPath();
  ctx.arc(0, -4, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = unit.accent;
  ctx.fill();

  // head
  ctx.beginPath();
  ctx.arc(0, -19, 7.6, 0, Math.PI * 2);
  ctx.fillStyle = unit.skin;
  ctx.fill();
  ctx.strokeStyle = 'rgba(6,18,26,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // eyes
  ctx.fillStyle = '#16222c';
  ctx.fillRect(1.6, -20.4, 2, 2.4);
  ctx.fillRect(-4.4, -20.4, 2, 2.4);

  const hooded = ['gullshot', 'stormcaller', 'hexer', 'skitter', 'reefscout'].includes(unit.cls);
  if (hooded) {
    ctx.beginPath();
    ctx.arc(0, -20, 9.4, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(10, -10, 6.5, -9);
    ctx.lineTo(-6.5, -9);
    ctx.quadraticCurveTo(-10, -10, -9.4, -20);
    ctx.closePath();
    ctx.fillStyle = unit.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,18,26,0.5)';
    ctx.stroke();
    // hair fringe
    ctx.beginPath();
    ctx.arc(0, -22.5, 6.4, Math.PI, Math.PI * 2);
    ctx.fillStyle = unit.hair;
    ctx.fill();
  } else if (unit.cls === 'bellkeeper') {
    // horned cowl
    ctx.beginPath();
    ctx.moveTo(-11, -14); ctx.lineTo(-15, -30); ctx.lineTo(-5, -24);
    ctx.moveTo(11, -14); ctx.lineTo(15, -30); ctx.lineTo(5, -24);
    ctx.strokeStyle = '#d9c69a';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -21, 9.6, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(8, -11); ctx.lineTo(-8, -11);
    ctx.closePath();
    ctx.fillStyle = '#241a33';
    ctx.fill();
  } else {
    // hair cap + bun or crest
    ctx.beginPath();
    ctx.arc(0, -21, 7.9, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(0, -16.5, -7.9, -21);
    ctx.closePath();
    ctx.fillStyle = unit.hair;
    ctx.fill();
    if (unit.cls === 'tideblade' || unit.cls === 'raider') {
      ctx.beginPath();
      ctx.arc(-6, -27, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = unit.hair;
      ctx.fill();
    }
    if (unit.cls === 'bulwark' || unit.cls === 'brute') {
      ctx.fillStyle = '#8a97a3';
      ctx.fillRect(-8.4, -25.5, 16.8, 3.6);
      ctx.fillStyle = unit.accent;
      ctx.fillRect(-1.6, -29.5, 3.2, 4.4);
    }
  }

  drawWeapon(ctx, unit);
  ctx.restore();
}

function drawWeapon(ctx, unit) {
  ctx.lineCap = 'round';
  const steel = '#d7e3ea';
  const wood = '#7a5230';
  switch (unit.cls) {
    case 'tideblade': case 'raider': {
      // curved sword / boarding axe
      ctx.strokeStyle = wood; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(14, -4); ctx.stroke();
      if (unit.cls === 'tideblade') {
        ctx.strokeStyle = steel; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(14, -4); ctx.quadraticCurveTo(22, -12, 20, -22); ctx.stroke();
        ctx.strokeStyle = P.player; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(15, -6); ctx.quadraticCurveTo(21, -13, 19.4, -20); ctx.stroke();
      } else {
        ctx.fillStyle = steel;
        ctx.beginPath();
        ctx.moveTo(13, -12); ctx.quadraticCurveTo(24, -10, 23, 0); ctx.quadraticCurveTo(17, -2, 13, -2);
        ctx.closePath(); ctx.fill();
      }
      // off-hand buckler
      ctx.beginPath(); ctx.arc(-12, 2, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#5a6b76'; ctx.fill();
      ctx.strokeStyle = unit.accent; ctx.lineWidth = 1.6; ctx.stroke();
      break;
    }
    case 'gullshot': {
      ctx.strokeStyle = wood; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(13, -6, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.1;
      const bx = 13 + 15 * Math.cos(1.25), by = 15 * Math.sin(1.25);
      ctx.beginPath(); ctx.moveTo(bx, -6 - by); ctx.lineTo(6, -6); ctx.lineTo(bx, -6 + by); ctx.stroke();
      ctx.strokeStyle = steel; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(24, -6); ctx.stroke();
      ctx.fillStyle = unit.accent;
      ctx.beginPath(); ctx.moveTo(24, -6); ctx.lineTo(19, -8.6); ctx.lineTo(19, -3.4); ctx.closePath(); ctx.fill();
      // quiver
      ctx.fillStyle = wood; ctx.fillRect(-14, -8, 5, 13);
      ctx.strokeStyle = steel; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-12, -8); ctx.lineTo(-13, -14); ctx.moveTo(-10, -8); ctx.lineTo(-9, -14); ctx.stroke();
      break;
    }
    case 'bulwark': case 'brute': {
      // tower shield / hull plate
      roundRect(ctx, 4, -14, 17, 32, 5);
      ctx.fillStyle = unit.cls === 'bulwark' ? '#b8862e' : '#4e3a2e';
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,18,26,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.strokeStyle = unit.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(12.5, -10); ctx.lineTo(12.5, 14); ctx.stroke();
      ctx.beginPath(); ctx.arc(12.5, 2, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = unit.accent; ctx.fill();
      // mace
      ctx.strokeStyle = wood; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-10, 4); ctx.lineTo(-16, -6); ctx.stroke();
      ctx.beginPath(); ctx.arc(-17, -9, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#8a97a3'; ctx.fill();
      break;
    }
    case 'stormcaller': case 'hexer': {
      ctx.strokeStyle = wood; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(11, 18); ctx.lineTo(15, -20); ctx.stroke();
      const glow = ctx.createRadialGradient(15.6, -24, 1, 15.6, -24, 10);
      glow.addColorStop(0, unit.accent);
      glow.addColorStop(1, 'rgba(160,110,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(15.6, -24, 10, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(15.6, -24, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = unit.accent; ctx.fill();
      ctx.strokeStyle = unit.color; ctx.lineWidth = 1.6; ctx.stroke();
      break;
    }
    case 'mender': {
      // lantern on a crook
      ctx.strokeStyle = wood; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(-11, 18); ctx.lineTo(-13, -16);
      ctx.quadraticCurveTo(-13, -22, -7, -22); ctx.stroke();
      const glow = ctx.createRadialGradient(-6, -13, 1, -6, -13, 13);
      glow.addColorStop(0, 'rgba(255,217,122,0.95)');
      glow.addColorStop(1, 'rgba(255,183,77,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(-6, -13, 13, 0, Math.PI * 2); ctx.fill();
      roundRect(ctx, -10.5, -19, 9, 12, 2);
      ctx.fillStyle = '#3a2f1a'; ctx.fill();
      ctx.fillStyle = P.goldBright; ctx.fillRect(-8.6, -17, 5.2, 8);
      break;
    }
    case 'reefscout': case 'skitter': {
      for (const side of [1, -1]) {
        ctx.strokeStyle = steel; ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(side * 10, 4);
        ctx.quadraticCurveTo(side * 18, 0, side * 19, -8);
        ctx.stroke();
        ctx.strokeStyle = wood; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(side * 8, 7); ctx.lineTo(side * 10, 4); ctx.stroke();
      }
      break;
    }
    case 'crossbow': {
      ctx.strokeStyle = wood; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(22, -2); ctx.stroke();
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(20, -2, 9, -1.35, 1.35); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(22, -10.6); ctx.lineTo(22, 6.6); ctx.stroke();
      ctx.strokeStyle = steel; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(12, -1.4); ctx.lineTo(25, -2); ctx.stroke();
      break;
    }
    case 'bellkeeper': {
      // the drowned bell, carried on a chain
      ctx.strokeStyle = '#8a97a3'; ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(10, -8); ctx.lineTo(17, -2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(17, -2);
      ctx.quadraticCurveTo(24, 2, 24.5, 12);
      ctx.lineTo(26, 15); ctx.lineTo(9, 15); ctx.lineTo(10.5, 12);
      ctx.quadraticCurveTo(11, 2, 17, -2);
      ctx.closePath();
      const bellGrad = ctx.createLinearGradient(9, 0, 26, 0);
      bellGrad.addColorStop(0, '#8a6a2a'); bellGrad.addColorStop(0.5, '#e8b34b'); bellGrad.addColorStop(1, '#7a5a22');
      ctx.fillStyle = bellGrad; ctx.fill();
      ctx.strokeStyle = 'rgba(6,18,26,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(17.5, 17.5, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#5a4218'; ctx.fill();
      break;
    }
    default: break;
  }
}

function drawCart(ctx, unit) {
  ctx.fillStyle = '#7a5230';
  roundRect(ctx, -20, -6, 40, 16, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(6,18,26,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#96683c';
  ctx.fillRect(-20, -6, 40, 4);
  // oil jars
  for (const dx of [-12, -2, 8]) {
    ctx.beginPath(); ctx.arc(dx, -10, 5.4, 0, Math.PI * 2);
    ctx.fillStyle = '#b8c9c4'; ctx.fill();
    ctx.fillStyle = P.gold; ctx.fillRect(dx - 2, -17, 4, 3);
  }
  // lantern post
  ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(16, -6); ctx.lineTo(16, -24); ctx.stroke();
  const glow = ctx.createRadialGradient(16, -27, 1, 16, -27, 12);
  glow.addColorStop(0, 'rgba(255,217,122,0.95)');
  glow.addColorStop(1, 'rgba(255,183,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(16, -27, 12, 0, Math.PI * 2); ctx.fill();
  roundRect(ctx, 12.4, -32, 7.2, 9.6, 2);
  ctx.fillStyle = '#3a2f1a'; ctx.fill();
  ctx.fillStyle = P.goldBright; ctx.fillRect(14, -30.4, 4, 6.4);
  // wheels
  for (const dx of [-13, 13]) {
    ctx.beginPath(); ctx.arc(dx, 14, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#4a3320'; ctx.fill();
    ctx.strokeStyle = '#c98a3a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(dx, 14, 2, 0, Math.PI * 2);
    ctx.fillStyle = P.gold; ctx.fill();
  }
  void unit;
}

function drawBeacon(ctx, unit, time) {
  // stone tower with a burning lamp
  ctx.beginPath();
  ctx.moveTo(-11, 22); ctx.lineTo(-7, -14); ctx.lineTo(7, -14); ctx.lineTo(11, 22);
  ctx.closePath();
  ctx.fillStyle = '#c9b896'; ctx.fill();
  ctx.strokeStyle = 'rgba(6,18,26,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(90,74,42,0.5)'; ctx.lineWidth = 1.2;
  for (const y of [-4, 6, 15]) { ctx.beginPath(); ctx.moveTo(-9 + (y + 14) * 0.1, y); ctx.lineTo(9 - (y + 14) * 0.1, y); ctx.stroke(); }
  ctx.fillStyle = '#8a2e2e';
  ctx.fillRect(-8.5, -16, 17, 4);
  const flicker = 0.85 + 0.15 * Math.sin(time * 7);
  const glow = ctx.createRadialGradient(0, -24, 1, 0, -24, 20 * flicker);
  glow.addColorStop(0, 'rgba(255,231,160,0.98)');
  glow.addColorStop(0.4, 'rgba(255,183,77,0.55)');
  glow.addColorStop(1, 'rgba(255,183,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, -24, 20 * flicker, 0, Math.PI * 2); ctx.fill();
  roundRect(ctx, -6, -31, 12, 14, 2);
  ctx.fillStyle = '#2e2a22'; ctx.fill();
  ctx.fillStyle = P.goldBright; ctx.fillRect(-4, -29, 8, 10);
  ctx.beginPath();
  ctx.moveTo(-8, -31); ctx.lineTo(0, -39); ctx.lineTo(8, -31);
  ctx.closePath();
  ctx.fillStyle = '#8a2e2e'; ctx.fill();
  void unit;
}

// ------------------------------------------------------------------ terrain
const WEATHER_TINT = {
  dawn: 'rgba(255,183,120,0.10)', day: 'rgba(255,255,230,0.04)',
  rain: 'rgba(70,110,150,0.16)', dusk: 'rgba(150,80,120,0.14)',
  storm: 'rgba(40,50,90,0.22)',
};

function drawTile(ctx, state, x, y) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const ch = tileChar(state, x, y);
  const h = tileHash(x, y, state.mission.seedSalt);
  const h2 = tileHash(y, x, state.mission.seedSalt + 7);
  const t = state.time;
  let base;
  switch (ch) {
    case '~': base = h > 0.5 ? '#14607f' : '#0f4f6e'; break;
    case 's': base = '#3593ad'; break;
    case ',': base = h > 0.5 ? '#ecd7a4' : '#e2c98f'; break;
    case 'f': base = h > 0.5 ? '#2f6b3c' : '#2a6136'; break;
    case 'h': base = h > 0.5 ? '#93a55e' : '#859653'; break;
    case 'r': base = '#c2b08c'; break;
    case 'b': base = '#14607f'; break;
    case '#': base = '#525e68'; break;
    case 'u': base = h > 0.5 ? '#a39b87' : '#968e78'; break;
    case 'B': base = '#d3bf98'; break;
    case 'X': base = '#c2b08c'; break;
    default: base = (x + y) % 2 ? '#5da24e' : '#549647';
  }
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  // bevel: lit top edge, shaded bottom — tiles read as raised ground
  ctx.fillStyle = 'rgba(255,255,240,0.13)';
  ctx.fillRect(px, py, TILE, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(px, py + TILE - 4, TILE, 4);

  if (ch === '~' || ch === 's' || ch === 'b') {
    // animated wavelets
    ctx.strokeStyle = 'rgba(220,245,255,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 16 + i * 28 + Math.sin(t * 1.6 + h * 9 + i * 2) * 3;
      const wx = px + 8 + h2 * 18;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 9, wy - 4, wx + 18, wy);
      ctx.quadraticCurveTo(wx + 27, wy + 4, wx + 36, wy);
      ctx.stroke();
    }
    if (ch === 's') {
      ctx.fillStyle = 'rgba(240,220,190,0.75)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(px + 14 + tileHash(x + i, y) * 36, py + 14 + tileHash(x, y + i) * 36, 6, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (ch === 'b') {
    // plank bridge deck
    ctx.fillStyle = '#9a6b3d';
    ctx.fillRect(px + 3, py + 12, TILE - 6, TILE - 24);
    ctx.strokeStyle = 'rgba(60,38,18,0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 8 + i * 16, py + 12);
      ctx.lineTo(px + 8 + i * 16, py + TILE - 12);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(px + 3, py + 9, TILE - 6, 4);
    ctx.fillRect(px + 3, py + TILE - 13, TILE - 6, 4);
  }
  if (ch === 'f') {
    for (let i = 0; i < 4; i++) {
      const tx = px + 12 + tileHash(x * 3 + i, y) * 40;
      const ty = py + 24 + tileHash(x, y * 3 + i) * 32;
      ctx.beginPath();
      ctx.ellipse(tx + 3, ty + 10, 11, 3.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fill();
      ctx.fillStyle = '#5a3d22';
      ctx.fillRect(tx - 2, ty, 4, 9);
      for (let layer = 0; layer < 3; layer++) {
        const w = 15 - layer * 3.6;
        const ly = ty - layer * 8;
        ctx.beginPath();
        ctx.moveTo(tx - w, ly);
        ctx.lineTo(tx, ly - 14);
        ctx.lineTo(tx + w, ly);
        ctx.closePath();
        ctx.fillStyle = layer % 2 ? '#1f4d2a' : '#2a6338';
        ctx.fill();
      }
    }
  }
  if (ch === 'h') {
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 50);
    ctx.lineTo(px + 32, py + 14);
    ctx.lineTo(px + 58, py + 50);
    ctx.closePath();
    ctx.fillStyle = 'rgba(120,128,84,0.9)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 14);
    ctx.lineTo(px + 58, py + 50);
    ctx.lineTo(px + 32, py + 50);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px + 25, py + 24);
    ctx.lineTo(px + 32, py + 14);
    ctx.lineTo(px + 39, py + 24);
    ctx.quadraticCurveTo(px + 32, py + 28, px + 25, py + 24);
    ctx.fillStyle = '#eef2e4';
    ctx.fill();
  }
  if (ch === '#') {
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 54);
    ctx.lineTo(px + 18, py + 22);
    ctx.lineTo(px + 34, py + 10);
    ctx.lineTo(px + 50, py + 24);
    ctx.lineTo(px + 57, py + 54);
    ctx.closePath();
    ctx.fillStyle = '#6b7680';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px + 34, py + 10);
    ctx.lineTo(px + 50, py + 24);
    ctx.lineTo(px + 57, py + 54);
    ctx.lineTo(px + 34, py + 54);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230,240,245,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 18, py + 22); ctx.lineTo(px + 34, py + 10); ctx.lineTo(px + 50, py + 24);
    ctx.stroke();
  }
  if (ch === 'r' || ch === 'X') {
    ctx.strokeStyle = 'rgba(110,96,70,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      roundRect(ctx, px + 6 + (i % 2) * 26 + h * 6, py + 8 + i * 18, 24, 13, 4);
      ctx.stroke();
    }
    if (ch === 'X') {
      // harbour gate arch
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(px + 8, py + 12, 7, 44);
      ctx.fillRect(px + 49, py + 12, 7, 44);
      ctx.fillRect(px + 5, py + 6, 54, 9);
      ctx.fillStyle = P.gold;
      ctx.beginPath(); ctx.arc(px + 32, py + 10.5, 4, 0, Math.PI * 2); ctx.fill();
      text(ctx, 'GATE', px + 32, py + 62, F.tinyBold, '#5a4218', 'center');
    }
  }
  if (ch === 'u') {
    ctx.strokeStyle = 'rgba(80,74,60,0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 7, py + 7, TILE - 14, TILE - 14);
    ctx.beginPath();
    ctx.moveTo(px + 7, py + 32); ctx.lineTo(px + TILE - 7, py + 32);
    ctx.moveTo(px + 32, py + 7); ctx.lineTo(px + 32, py + TILE - 7);
    ctx.stroke();
    if (h > 0.55) {
      ctx.fillStyle = '#7d7663';
      ctx.fillRect(px + 10 + h2 * 30, py + 12, 8, 20);
      ctx.fillStyle = '#98917c';
      ctx.fillRect(px + 8 + h2 * 30, py + 9, 12, 5);
    }
  }
  if (ch === 'B') {
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
    ctx.beginPath();
    ctx.arc(px + 32, py + 32, 24 + pulse * 4, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,217,122,${0.45 + pulse * 0.4})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + 32, py + 32, 15, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,217,122,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, 'SEIZE', px + 32, py + 60, F.tinyBold, '#6b4e12', 'center');
  }
  if (ch === '.' || ch === ',') {
    // grass tufts / sand speckles
    ctx.strokeStyle = ch === '.' ? 'rgba(46,110,52,0.8)' : 'rgba(170,140,90,0.8)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + tileHash(x + i * 5, y + 2) * 44;
      const gy = py + 16 + tileHash(x + 2, y + i * 5) * 38;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4, gy - 8);
      ctx.stroke();
    }
    if (ch === '.' && h > 0.78) {
      ctx.fillStyle = h2 > 0.5 ? '#ffd97a' : '#ff9db0';
      ctx.beginPath(); ctx.arc(px + 14 + h2 * 36, py + 14 + h * 30, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // terrain rule badge: the bonus is printed on the tile itself
  const badge = ch === 'f' ? '+2DEF·cover' : ch === 'h' ? '+2 ATK'
    : ch === 'u' ? '+2 DEF' : ch === 's' ? 'slow+1DEF' : ch === 'B' ? '+1 DEF' : null;
  if (badge) {
    ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
    const bw = ctx.measureText(badge).width + 10;
    roundRect(ctx, px + 3, py + TILE - 17, bw, 14, 7);
    ctx.fillStyle = 'rgba(8,26,20,0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,233,184,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, badge, px + 3 + bw / 2, py + TILE - 6.5,
      '700 9.5px "Segoe UI", system-ui, sans-serif', '#ffe9b8', 'center');
  }
  // grid line
  ctx.strokeStyle = 'rgba(10,30,42,0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function tileOverlay(ctx, x, y, fill, edge, inset = 2, pattern = null) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  roundRect(ctx, px + inset, py + inset, TILE - inset * 2, TILE - inset * 2, 7);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // inner white keyline so overlays survive any terrain colour
  roundRect(ctx, px + inset + 3, py + inset + 3, TILE - (inset + 3) * 2, TILE - (inset + 3) * 2, 5);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  if (pattern === 'move') {
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
  } else if (pattern === 'attack') {
    ctx.strokeStyle = 'rgba(255,235,225,0.75)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 17, cy + dy * 9);
      ctx.lineTo(cx + dx * 17, cy + dy * 17);
      ctx.lineTo(cx + dx * 9, cy + dy * 17);
      ctx.stroke();
    }
  } else if (pattern === 'ability') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 7, cy);
    ctx.lineTo(cx, cy + 9);
    ctx.lineTo(cx - 7, cy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fill();
  }
}

const CLASS_LETTER = {
  tideblade: 'T', gullshot: 'G', bulwark: 'B', stormcaller: 'S', mender: 'L',
  reefscout: 'R', raider: 'A', crossbow: 'C', hexer: 'H', brute: 'U',
  skitter: 'K', bellkeeper: 'V', cart: 'M', beacon: '!',
};

function drawBoardUnit(ctx, state, unit) {
  const cx = BOARD_X + unit.px * TILE + TILE / 2;
  const cy = BOARD_Y + unit.py * TILE + TILE / 2 + 6;
  const active = state.activeId === unit.id;
  const selected = state.selectedId === unit.id;
  // ground shadow
  ctx.beginPath();
  ctx.ellipse(cx, cy + 22, unit.boss ? 27 : 19, 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6,20,28,0.35)';
  ctx.fill();
  // side ring
  ctx.beginPath();
  ctx.ellipse(cx, cy + 22, unit.boss ? 28 : 20, 7.5, 0, 0, Math.PI * 2);
  ctx.strokeStyle = unit.side === 'player' ? P.player : unit.side === 'enemy' ? P.enemy : P.ally;
  ctx.lineWidth = active ? 3.4 : 2.2;
  ctx.stroke();
  if (active) {
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 5);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 22, 24 + pulse * 4, 9 + pulse * 1.6, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,217,122,${0.5 + pulse * 0.5})`;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // chevron
    const bobY = Math.sin(state.time * 5) * 3;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 64 + bobY);
    ctx.lineTo(cx + 9, cy - 64 + bobY);
    ctx.lineTo(cx, cy - 54 + bobY);
    ctx.closePath();
    ctx.fillStyle = P.goldBright;
    ctx.fill();
    ctx.strokeStyle = '#6b4e12';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  if (selected && !active) {
    ctx.beginPath();
    ctx.ellipse(cx, cy + 22, 23, 8.6, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const idleBob = unit.alive && !unit.acted ? Math.sin(state.time * 2.6 + unit.x * 1.7 + unit.y) * 1.4 : 0;
  // boss aura: a slow violet ring of tolling sound
  if (unit.boss) {
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.2);
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 40 + pulse * 7, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(176,102,255,${0.35 + pulse * 0.3})`;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 30 + pulse * 5, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,217,122,${0.25 + pulse * 0.25})`;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  drawFigure(ctx, unit, cx, cy, unit.boss ? 1.08 : 1.18,
    { grey: unit.acted && unit.side !== 'ally', bob: idleBob, time: state.time });
  // name plate over every unit — who is who at a glance
  const plate = unit.boss ? 'VESSKAR' : unit.side === 'player' ? unit.name.toUpperCase()
    : unit.side === 'ally' ? unit.name.split(' ')[0].toUpperCase()
    : unit.name.replace('Ash ', '').replace('Cinder ', '').replace('Ember ', '').replace('Hull ', '').replace('Soot ', '').toUpperCase();
  ctx.font = unit.boss ? '700 13px "Segoe UI", system-ui, sans-serif' : '700 10px "Segoe UI", system-ui, sans-serif';
  const plateW = ctx.measureText(plate).width + 12;
  const plateY = cy - (unit.boss ? 66 : 50);
  roundRect(ctx, cx - plateW / 2, plateY, plateW, unit.boss ? 19 : 15, 7);
  ctx.fillStyle = unit.side === 'player' ? 'rgba(10,60,56,0.88)'
    : unit.side === 'enemy' ? 'rgba(74,26,14,0.88)' : 'rgba(74,56,10,0.88)';
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? P.player : unit.side === 'enemy' ? P.enemy : P.ally;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  text(ctx, plate, cx, plateY + (unit.boss ? 14 : 11.5),
    unit.boss ? '700 13px "Segoe UI", system-ui, sans-serif' : '700 10px "Segoe UI", system-ui, sans-serif',
    '#ffffff', 'center');
  // HP bar with the number printed on it
  const barW = unit.boss ? 66 : 52;
  hpBar(ctx, cx - barW / 2, cy + 26, barW, unit, unit.boss ? 10 : 9);
  ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(6,18,26,0.9)';
  const hpLabel = `${unit.hp}/${unit.maxHp}`;
  ctx.strokeText(hpLabel, cx, cy + (unit.boss ? 34.5 : 33.5));
  ctx.fillStyle = '#ffffff';
  ctx.fillText(hpLabel, cx, cy + (unit.boss ? 34.5 : 33.5));
  // shield pill
  if (unit.shield > 0) {
    roundRect(ctx, cx - barW / 2 - 4, cy + 12, 30, 14, 7);
    ctx.fillStyle = 'rgba(20,70,120,0.92)';
    ctx.fill();
    ctx.strokeStyle = '#7cc0ff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, `⛨${unit.shield}`, cx - barW / 2 + 11, cy + 22.5, F.tinyBold, '#cfe9ff', 'center');
  }
  // status ailment pill: Scorched burns, Pinned halves movement
  const ailment = unit.status && unit.status.scorched > 0 ? '🔥 SCORCHED'
    : unit.status && unit.status.pinned > 0 ? '📌 PINNED' : null;
  if (ailment) {
    ctx.font = F.tinyBold;
    const aw = ctx.measureText(ailment).width + 14;
    roundRect(ctx, cx - aw / 2, cy - 58, aw, 16, 8);
    ctx.fillStyle = ailment.includes('SCORCHED') ? 'rgba(140,52,10,0.95)' : 'rgba(90,66,24,0.95)';
    ctx.fill();
    ctx.strokeStyle = '#ffb37a';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, ailment, cx, cy - 46.5, F.tinyBold, '#ffe2c4', 'center');
  }
  // brace pill: +3 DEF and a +2 riposte until the unit's next activation
  if (unit.braced) {
    const label = '🛡 BRACED +3DEF';
    ctx.font = F.tinyBold;
    const bw2 = ctx.measureText(label).width + 14;
    const by2 = ailment ? cy - 76 : cy - 58;
    roundRect(ctx, cx - bw2 / 2, by2, bw2, 16, 8);
    ctx.fillStyle = 'rgba(16,58,92,0.95)';
    ctx.fill();
    ctx.strokeStyle = '#7cc0ff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, label, cx, by2 + 11.5, F.tinyBold, '#cfe9ff', 'center');
  }
  // ability state pip for wardens: gold star = ready, CDn = cooling down
  if (unit.side === 'player' && unit.ability && !unit.acted) {
    const ready = unit.cd <= 0;
    ctx.beginPath();
    ctx.arc(cx - 21, cy - 30, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = ready ? 'rgba(90,66,24,0.95)' : 'rgba(20,44,58,0.92)';
    ctx.fill();
    ctx.strokeStyle = ready ? P.goldBright : P.textDim;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, ready ? '★' : String(unit.cd), cx - 21, cy - 26.2,
      ready ? '700 12px "Segoe UI", sans-serif' : F.tinyBold,
      ready ? P.goldBright : '#ff9a7a', 'center');
  }
  // class badge
  ctx.beginPath();
  ctx.arc(cx + 23, cy + 16, 9.6, 0, Math.PI * 2);
  ctx.fillStyle = unit.side === 'player' ? P.playerDark : unit.side === 'enemy' ? P.enemyDark : '#8a6a1e';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, CLASS_LETTER[unit.cls] || '?', cx + 23, cy + 20, '700 12px "Segoe UI", sans-serif', '#ffffff', 'center');
  if (unit.level > 1) {
    roundRect(ctx, cx - 34, cy + 8, 30, 15, 7);
    ctx.fillStyle = 'rgba(90,66,24,0.95)';
    ctx.fill();
    ctx.strokeStyle = P.goldBright;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, `Lv${unit.level}`, cx - 19, cy + 19, F.tinyBold, P.goldBright, 'center');
  }
  if (unit.acted && (unit.side === 'player' || unit.side === 'enemy')) {
    ctx.beginPath();
    ctx.arc(cx - 19, cy - 24, 8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,44,58,0.9)';
    ctx.fill();
    ctx.strokeStyle = P.textDim;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.strokeStyle = '#9fd8c9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 23, cy - 24);
    ctx.lineTo(cx - 20, cy - 21);
    ctx.lineTo(cx - 15.4, cy - 27.4);
    ctx.stroke();
  }
  // enemy intent marker: who it will hit, and for how much
  if (unit.side === 'enemy' && unit.intent && !unit.acted) {
    const pulse = 0.75 + 0.25 * Math.sin(state.time * 6);
    const label = unit.intent.kills ? `! -${unit.intent.damage} KILL` : `! -${unit.intent.damage}`;
    ctx.font = '700 11.5px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(label).width + 14;
    roundRect(ctx, cx + 13, cy - 34, w, 19, 9);
    ctx.fillStyle = `rgba(196,36,26,${pulse})`;
    ctx.fill();
    ctx.strokeStyle = '#ffd9d0';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    text(ctx, label, cx + 13 + w / 2, cy - 20.5, '700 11.5px "Segoe UI", system-ui, sans-serif', '#ffffff', 'center');
  }
  // forecast bubble over the targeted defender
  if (state.forecastInfo && state.forecastInfo.defenderId === unit.id) {
    const f = state.forecastInfo.forecast;
    const label = `-${f.damage} HP · ${f.hit}%${f.flank ? ' · FLANK' : ''}${f.link ? ` · ⚡LINK -${f.link.damage}` : ''}${f.kills ? ' · KILL' : ''}`;
    ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(label).width + 22;
    const by = cy - 92;
    roundRect(ctx, cx - w / 2, by, w, 29, 8);
    ctx.fillStyle = f.kills ? 'rgba(170,28,20,0.97)' : 'rgba(10,30,46,0.97)';
    ctx.fill();
    ctx.strokeStyle = P.goldBright;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 7, by + 29);
    ctx.lineTo(cx + 7, by + 29);
    ctx.lineTo(cx, by + 38);
    ctx.closePath();
    ctx.fillStyle = f.kills ? 'rgba(170,28,20,0.97)' : 'rgba(10,30,46,0.97)';
    ctx.fill();
    text(ctx, label, cx, by + 20, '700 14px "Segoe UI", system-ui, sans-serif', '#ffffff', 'center');
  }
}

// ---------------------------------------------------------------- battle HUD
function drawTopBar(state, ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, 54);
  grad.addColorStop(0, '#12344a');
  grad.addColorStop(1, '#0c2536');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, 54);
  ctx.fillStyle = P.gold;
  ctx.fillRect(0, 54, VIEW_W, 2);
  // lantern mark
  const glow = ctx.createRadialGradient(30, 27, 1, 30, 27, 20);
  glow.addColorStop(0, 'rgba(255,217,122,0.95)');
  glow.addColorStop(1, 'rgba(255,183,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(30, 27, 20, 0, Math.PI * 2); ctx.fill();
  roundRect(ctx, 23, 16, 14, 20, 3);
  ctx.fillStyle = '#2e2a22'; ctx.fill();
  ctx.fillStyle = P.goldBright; ctx.fillRect(26.5, 19.5, 7, 13);
  text(ctx, 'LUMENFALL WARDENS', 52, 35, '700 21px Georgia, serif', P.parchment);
  text(ctx, state.mission.name, 330, 24, F.bodyBold, P.goldBright);
  text(ctx, state.mission.objectiveText, 330, 44, F.small, P.textDim);
  const foes = state.units.filter((u) => u.alive && u.side === 'enemy').length;
  const wardens = state.units.filter((u) => u.alive && u.side === 'player').length;
  text(ctx, `Round ${state.round}`, 880, 24, F.bodyBold, P.text, 'center');
  text(ctx, `Wardens ${wardens}  ·  Ashen ${foes}  ·  Par ${state.mission.par}`, 880, 44, F.small, P.textDim, 'center');
  // momentum combo meter: pips fill on warden hits, +1 dmg at 3+, miss resets
  const momentum = state.momentum || 0;
  text(ctx, '⚡ MOMENTUM', 700, 24, F.tinyBold, momentum >= 3 ? P.goldBright : P.textDim, 'center');
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(668 + i * 16, 40, 6, 0, Math.PI * 2);
    ctx.fillStyle = i < momentum ? P.goldBright : 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = i < momentum ? '#fff2cf' : P.panelEdge;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  if (momentum >= 3) text(ctx, '+1', 752, 44, F.tinyBold, P.goldBright, 'center');
  button(state, ctx, 1036, 10, 70, 34, 'help', 'Help H', { font: F.smallBold });
  button(state, ctx, 1114, 10, 70, 34, 'mute', state.muted ? 'Muted' : 'Sound M', { font: F.smallBold });
  button(state, ctx, 1192, 10, 72, 34, 'menu', 'Menu', { font: F.smallBold });
}

function drawTurnOrder(state, ctx) {
  panel(ctx, 16, 60, 768, 40);
  text(ctx, 'TURN', 28, 77, F.tinyBold, P.goldBright);
  text(ctx, 'ORDER', 28, 91, F.tinyBold, P.goldBright);
  const ids = state.queue.filter((id) => {
    const u = state.units.find((x) => x.id === id);
    return u && u.alive;
  });
  const areaX = 72;
  const areaW = 768 - 72 - 6;
  // the acting unit's chip stretches wide — NOW is unmissable
  const weights = ids.map((id) => (state.activeId === id ? 1.85 : 1));
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const SHORT = { raider: 'Raider', crossbow: 'Cross', hexer: 'Hexer', brute: 'Brute', skitter: 'Skit', bellkeeper: 'Vesskar' };
  let cursorX = areaX;
  ids.forEach((id, i) => {
    const unit = state.units.find((u) => u.id === id);
    const chipW = areaW * weights[i] / totalW;
    const x = cursorX;
    cursorX += chipW;
    const active = state.activeId === id;
    roundRect(ctx, x + 1.5, 63, chipW - 3, 34, 8);
    ctx.fillStyle = active ? '#6b4e12' : unit.acted ? 'rgba(30,48,60,0.85)' : '#17394f';
    ctx.fill();
    ctx.strokeStyle = active ? P.goldBright : unit.side === 'player' ? P.player : P.enemy;
    ctx.lineWidth = active ? 2.8 : 1.5;
    ctx.stroke();
    // mini figure portrait, clipped into the chip
    ctx.save();
    roundRect(ctx, x + 1.5, 63, chipW - 3, 34, 8);
    ctx.clip();
    drawFigure(ctx, unit, x + 15, 86, 0.52, { grey: unit.acted, time: state.time });
    ctx.restore();
    const name = SHORT[unit.cls] || unit.name;
    let label = active ? `${name} · NOW` : name;
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    while (label.length > 2 && ctx.measureText(label).width > chipW - 32) label = label.slice(0, -1);
    text(ctx, label, x + 28, 77, '700 11px "Segoe UI", system-ui, sans-serif',
      active ? '#ffe9b8' : unit.acted ? P.textDim : P.text);
    text(ctx, active ? `SPD ${unit.spd} · ${unit.hp}HP` : `S${unit.spd}·${unit.hp}`, x + 28, 89.5,
      '10px "Segoe UI", system-ui, sans-serif', active ? '#ffd97a' : P.textDim);
    hpBar(ctx, x + 28, 92.5, Math.max(14, chipW - 34), unit, 3.4);
    if (unit.acted) {
      text(ctx, '✓', x + chipW - 9, 76, '700 12px "Segoe UI", sans-serif', '#9fd8c9', 'center');
    } else if (i < ids.length - 1) {
      text(ctx, '›', x + chipW - 2, 86, F.bodyBold, P.textDim, 'center');
    }
  });
}

function drawUnitCard(state, ctx, unit) {
  const x = PANEL_X;
  const y = 176;
  panel(ctx, x, y, PANEL_W, 198);
  if (!unit) {
    text(ctx, 'Select a unit', x + 18, y + 36, F.headingSmall, P.parchment);
    wrapText(ctx, 'Click any warden or foe to inspect it. The gold-ringed warden is the one acting now.',
      x + 18, y + 62, PANEL_W - 36, 20, F.body, P.textDim, 3);
    return;
  }
  // portrait
  const grad = ctx.createLinearGradient(x + 12, y + 12, x + 12, y + 150);
  grad.addColorStop(0, unit.side === 'enemy' ? '#4a2430' : '#17455c');
  grad.addColorStop(1, '#0d2233');
  roundRect(ctx, x + 12, y + 12, 104, 138, 9);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? P.player : unit.side === 'enemy' ? P.enemy : P.ally;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  roundRect(ctx, x + 12, y + 12, 104, 138, 9);
  ctx.clip();
  // sunburst rays behind the portrait
  ctx.save();
  ctx.translate(x + 64, y + 84);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(90, -13);
    ctx.lineTo(90, 13);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? 'rgba(255,233,184,0.07)' : 'rgba(255,233,184,0.02)';
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(x + 64, y + 136, 42, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fill();
  drawFigure(ctx, unit, x + 64, y + 94, 1.95, { time: state.time });
  ctx.restore();
  text(ctx, unit.side === 'player' ? 'WARDEN' : unit.side === 'enemy' ? 'ASHEN TIDE' : 'OBJECTIVE',
    x + 64, y + 166, F.tinyBold,
    unit.side === 'player' ? P.player : unit.side === 'enemy' ? '#ff9a7a' : P.ally, 'center');
  if (unit.level > 1) text(ctx, `Level ${unit.level}`, x + 64, y + 182, F.tiny, P.goldBright, 'center');

  const tx = x + 130;
  text(ctx, unit.name, tx, y + 32, F.heading, P.parchment);
  // action pips: MOVE then ACT, lit while still available this activation
  if (unit.side === 'player') {
    const isActive = state.activeId === unit.id;
    const pips = [['MOVE', isActive && !state.moved && !unit.acted],
      ['ACT', isActive && !unit.acted]];
    pips.forEach(([label, lit], i) => {
      const px2 = x + PANEL_W - 128 + i * 62;
      roundRect(ctx, px2, y + 14, 56, 20, 10);
      ctx.fillStyle = lit ? 'rgba(20,125,116,0.95)' : 'rgba(30,48,60,0.85)';
      ctx.fill();
      ctx.strokeStyle = lit ? P.player : '#4a5a66';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      text(ctx, `${lit ? '●' : '○'} ${label}`, px2 + 28, y + 28, F.tinyBold,
        lit ? '#d9fff8' : P.textDim, 'center');
    });
  }
  text(ctx, unit.title ? `${unit.title}  ·  ${unit.acted ? 'acted' : 'ready'}` : (unit.boss ? 'Boss of the Drowned Bell' : 'Ashen Tide'),
    tx, y + 50, F.small, P.textDim);
  // standing terrain and what it grants, right on the card
  const terr = terrainAt(state, unit.x, unit.y);
  const terrBits = [terr.name];
  if (terr.def) terrBits.push(`+${terr.def} DEF`);
  if (terr.cover) terrBits.push(`cover −${terr.cover}%`);
  if (terr.atk) terrBits.push(`+${terr.atk} ATK`);
  text(ctx, `⌂ ${terrBits.join(' · ')}`, tx, y + 67, F.smallBold, '#ffe9b8');
  // HP
  text(ctx, `HP ${unit.hp}/${unit.maxHp}${unit.shield ? `  +${unit.shield} shield` : ''}`,
    x + PANEL_W - 16, y + 67, F.bodyBold, unit.hp / unit.maxHp > 0.35 ? '#5ee6a0' : '#ffb84d', 'right');
  hpBar(ctx, tx, y + 73, PANEL_W - 150, unit, 9);
  // XP progress for wardens
  if (unit.side === 'player') {
    roundRect(ctx, tx, y + 85, PANEL_W - 150, 4.5, 2);
    ctx.fillStyle = 'rgba(6,18,26,0.85)';
    ctx.fill();
    roundRect(ctx, tx + 0.5, y + 85.5, Math.max(3, (PANEL_W - 151) * clamp((unit.exp || 0) / 100, 0, 1)), 3.5, 2);
    ctx.fillStyle = P.goldBright;
    ctx.fill();
  }
  // stat grid
  const stats = [
    ['ATK', unit.atk], ['DEF', unit.def], ['SPD', unit.spd],
    ['MOV', unit.mov], ['RANGE', unit.rmax ? `${unit.rmin}–${unit.rmax}` : '—'], ['CRIT', `${unit.crit}%`],
  ];
  const statColors = ['#ff9a7a', '#7cc0ff', '#5ee6a0', '#ffd97a', '#cf9dff', '#ff9db0'];
  stats.forEach(([label, value], i) => {
    const sx = tx + (i % 3) * 108;
    const sy = y + 106 + Math.floor(i / 3) * 32;
    roundRect(ctx, sx, sy - 15, 100, 29, 6);
    ctx.fillStyle = 'rgba(23,57,79,0.85)';
    ctx.fill();
    ctx.fillStyle = statColors[i];
    ctx.fillRect(sx, sy - 15, 4, 29);
    text(ctx, label, sx + 11, sy + 4, F.tinyBold, P.textDim);
    text(ctx, String(value), sx + 92, sy + 5, '700 17px "Segoe UI", system-ui, sans-serif', P.text, 'right');
  });
  // ability / blurb, with cooldown pips
  if (unit.ability) {
    const ready = unit.cd <= 0;
    text(ctx, `★ ${unit.ability.name}`, tx, y + 166, F.bodyBold, ready ? P.goldBright : P.textDim);
    const total = unit.ability.cd || 3;
    for (let i = 0; i < total; i++) {
      ctx.beginPath();
      ctx.arc(x + PANEL_W - 176 + i * 17, y + 161, 6.4, 0, Math.PI * 2);
      ctx.fillStyle = i < total - unit.cd ? P.goldBright : 'rgba(30,48,60,0.9)';
      ctx.fill();
      ctx.strokeStyle = P.gold;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    text(ctx, ready ? 'READY (Q)' : `CD ${unit.cd}`, x + PANEL_W - 16, y + 166, F.smallBold,
      ready ? '#5ee6a0' : '#ff9a7a', 'right');
    wrapText(ctx, unit.ability.desc, tx, y + 186, PANEL_W - 150, 16, F.small, P.textDim, 1);
  } else {
    wrapText(ctx, unit.blurb || '', tx, y + 168, PANEL_W - 150, 17, F.small, P.textDim, 2);
  }
}

function drawActions(state, ctx) {
  const x = PANEL_X;
  const y = 382;
  panel(ctx, x, y, PANEL_W, 100);
  const active = state.units.find((u) => u.id === state.activeId);
  const mine = active && active.side === 'player' && !state.busy;
  const bw = (PANEL_W - 36) / 4;
  button(state, ctx, x + 12, y + 12, bw, 40, 'attack', '⚔ Attack F',
    { enabled: !!mine && state.mode !== 'attack', font: F.smallBold });
  button(state, ctx, x + 16 + bw, y + 12, bw, 40, 'ability',
    active && active.ability ? `★ ${active.ability.name.split(' ')[0]} Q` : '★ Ability Q',
    { enabled: !!mine && active.cd <= 0, font: F.smallBold });
  button(state, ctx, x + 20 + bw * 2, y + 12, bw, 40, 'undo', '↩ Undo U',
    { enabled: !!mine && state.canUndo, font: F.smallBold });
  button(state, ctx, x + 24 + bw * 3, y + 12, bw, 40, 'endTurn', '🛡 Brace E',
    { enabled: !!mine, primary: true, font: F.smallBold });
  const hint = state.busy
    ? 'The Ashen Tide is moving… watch the red intent marks.'
    : !active ? ''
    : active.side === 'enemy' ? `${active.name} is acting.`
    : state.mode === 'move' ? `${active.name}: blue tiles = move (cost shown). Strike a foe in red range, move first, or Brace (+3 DEF, riposte +2).`
    : state.mode === 'attack' ? 'Red tiles = weapon range. Hover a foe for the damage forecast, click to strike.'
    : state.mode === 'ability' ? `${active.ability.name}: violet tiles = valid targets. Esc cancels.`
    : `${active.name} has moved. Attack, use the ability, undo, or Brace.`;
  wrapText(ctx, hint, x + 14, y + 72, PANEL_W - 176, 16, F.small, P.textDim, 2);
  // threat toggle chip
  button(state, ctx, x + PANEL_W - 150, y + 60, 138, 26, 'threat',
    state.threatOn ? 'Threat: ON (T)' : 'Threat: off (T)', { font: F.tinyBold });
}

function drawForecast(state, ctx) {
  const x = PANEL_X;
  const y = 490;
  panel(ctx, x, y, PANEL_W, 104);
  const info = state.forecastInfo;
  if (info) {
    const { attacker, defender, forecast: f } = info;
    text(ctx, 'DAMAGE FORECAST', x + 14, y + 22, F.tinyBold, P.goldBright);
    const notes = [];
    if (f.flank) notes.push('FLANK');
    if (f.link) notes.push(`⚡LINK ${f.link.name} -${f.link.damage}`);
    if (f.momentumBonus) notes.push(`⚡+${f.momentumBonus}`);
    if (f.cover) notes.push(`cover −${f.cover}%`);
    if (f.braceDef) notes.push(`🛡braced +${f.braceDef}DEF`);
    if (f.defBonus) notes.push(`terrain +${f.defBonus}DEF`);
    if (f.atkBonus) notes.push(`high +${f.atkBonus}ATK`);
    if (f.counter) notes.push(`${f.riposte ? 'riposte' : 'counter'} ${f.counter.damage}@${f.counter.hit}%`);
    else if (defender.atk > 0 && !f.link) notes.push('no counterattack');
    text(ctx, notes.join('  ·  '), x + PANEL_W - 14, y + 22, F.smallBold,
      f.flank ? '#ffd97a' : P.textDim, 'right');
    // versus portraits
    drawFigure(ctx, attacker, x + 40, y + 62, 0.85, { time: state.time });
    drawFigure(ctx, defender, x + PANEL_W - 40, y + 62, 0.85, { time: state.time });
    text(ctx, attacker.name.split(',')[0], x + 40, y + 96, F.tinyBold, P.player, 'center');
    text(ctx, defender.name.split(',')[0], x + PANEL_W - 40, y + 96, F.tinyBold, '#ff9a7a', 'center');
    // centre numbers
    const midX = x + PANEL_W / 2;
    text(ctx, `-${f.damage}`, midX - 76, y + 58, '700 30px "Segoe UI", system-ui, sans-serif',
      f.kills ? '#ff5a3a' : '#ff9a7a', 'center');
    text(ctx, 'DMG', midX - 76, y + 74, F.tinyBold, P.textDim, 'center');
    text(ctx, `${f.hit}%`, midX, y + 58, '700 30px "Segoe UI", system-ui, sans-serif', '#7cc0ff', 'center');
    text(ctx, 'HIT', midX, y + 74, F.tinyBold, P.textDim, 'center');
    text(ctx, `${f.crit}%`, midX + 76, y + 58, '700 30px "Segoe UI", system-ui, sans-serif', P.goldBright, 'center');
    text(ctx, `CRIT · ${f.critDamage}`, midX + 76, y + 74, F.tinyBold, P.textDim, 'center');
    if (f.kills) {
      roundRect(ctx, midX - 44, y + 30, 88, 20, 10);
      ctx.fillStyle = 'rgba(170,28,20,0.97)';
      ctx.fill();
      ctx.strokeStyle = '#ffd9d0';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      text(ctx, '☠ KILLING BLOW', midX, y + 44.5, F.tinyBold, '#ffffff', 'center');
    }
    // defender HP after: green kept, red chunk lost
    const barX = x + 96;
    const barW = PANEL_W - 192;
    const before = clamp(defender.hp / defender.maxHp, 0, 1);
    const totalDamage = f.damage + (f.link ? f.link.damage : 0);
    const after = clamp((defender.hp + defender.shield - totalDamage) / defender.maxHp, 0, 1);
    roundRect(ctx, barX, y + 84, barW, 11, 5);
    ctx.fillStyle = 'rgba(6,18,26,0.9)';
    ctx.fill();
    if (before > 0) {
      roundRect(ctx, barX + 1, y + 85, Math.max(3, (barW - 2) * before), 9, 4);
      ctx.fillStyle = '#ff5a3a';
      ctx.fill();
    }
    if (after > 0) {
      roundRect(ctx, barX + 1, y + 85, Math.max(3, (barW - 2) * after), 9, 4);
      ctx.fillStyle = '#5ee6a0';
      ctx.fill();
    }
    text(ctx, `${defender.hp}${defender.shield ? `+${defender.shield}` : ''} → ${Math.max(0, defender.hp + defender.shield - totalDamage)} HP`,
      midX, y + 93, '700 10px "Segoe UI", sans-serif', '#ffffff', 'center');
  } else {
    const cursor = state.cursor;
    const terr = terrainAt(state, cursor.x, cursor.y);
    text(ctx, 'TERRAIN', x + 14, y + 24, F.tinyBold, P.goldBright);
    text(ctx, terr.name, x + 14, y + 48, F.headingSmall, P.parchment);
    const bits = [];
    bits.push(Number.isFinite(terr.cost) ? `Move cost ${terr.cost}` : 'Impassable');
    if (terr.def) bits.push(`+${terr.def} DEF`);
    if (terr.cover) bits.push(`cover −${terr.cover}% hit`);
    if (terr.atk) bits.push(`+${terr.atk} ATK from here`);
    text(ctx, bits.join('  ·  '), x + 14, y + 72, F.body, P.text);
    text(ctx, 'Hover a foe in range to preview damage, hit chance and the counter.',
      x + 14, y + 94, F.small, P.textDim);
  }
}

function drawLog(state, ctx) {
  const x = PANEL_X;
  const y = 602;
  panel(ctx, x, y, PANEL_W, 102);
  text(ctx, 'BATTLE LOG', x + 14, y + 22, F.tinyBold, P.goldBright);
  const lines = state.log.slice(-4);
  lines.forEach((line, i) => {
    text(ctx, line.text, x + 14, y + 44 + i * 17, F.small, line.color || P.textDim);
  });
}

function drawObjective(state, ctx) {
  const x = PANEL_X;
  panel(ctx, x, 104, PANEL_W, 64);
  text(ctx, state.mission.name.toUpperCase(), x + 14, 126, F.smallBold, P.goldBright);
  wrapText(ctx, `Objective: ${state.mission.objectiveText}`, x + 14, 146, PANEL_W - 150, 16, F.body, P.text, 2);
  // progress: foe pips felled vs standing, weather, par clock
  const foesAlive = state.units.filter((u) => u.alive && u.side === 'enemy').length;
  const foesTotal = foesAlive + state.kills;
  const pipGap = foesTotal > 8 ? 14.5 : 17;
  for (let i = 0; i < foesTotal; i++) {
    ctx.beginPath();
    ctx.arc(x + 20 + i * pipGap, 160, 5.6, 0, Math.PI * 2);
    ctx.fillStyle = i < state.kills ? '#5ee6a0' : '#ff5a3a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,18,26,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (i < state.kills) text(ctx, '✓', x + 20 + i * pipGap, 163.5, '700 9px "Segoe UI", sans-serif', '#0b2a1a', 'center');
  }
  text(ctx, `${state.kills}/${foesTotal} felled · ${state.mission.weather} · R${state.round}/par ${state.mission.par}`,
    x + 28 + foesTotal * pipGap, 164, F.tinyBold, P.textDim);
  // minimap: terrain dots + unit dots
  const mx = x + PANEL_W - 112;
  const my = 112;
  const cell = 8;
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const ch = tileChar(state, tx, ty);
      ctx.fillStyle = ch === '~' ? '#175d7d' : ch === 'f' ? '#2c5f38' : ch === '#' ? '#5b6670'
        : ch === 'B' ? P.gold : ch === 'X' ? '#ffe9b8' : '#4a7a52';
      ctx.fillRect(mx + tx * cell, my + ty * cell, cell - 1, cell - 1);
    }
  }
  for (const u of state.units) {
    if (!u.alive) continue;
    ctx.beginPath();
    ctx.arc(mx + u.x * cell + 3.5, my + u.y * cell + 3.5, 3, 0, Math.PI * 2);
    ctx.fillStyle = u.side === 'player' ? '#2ec4b6' : u.side === 'enemy' ? '#ff5a3a' : '#ffd97a';
    ctx.fill();
    ctx.strokeStyle = '#0b1c2a';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.strokeStyle = P.panelEdge;
  ctx.strokeRect(mx - 2, my - 2, COLS * cell + 3, ROWS * cell + 3);
}

function drawWeather(state, ctx) {
  const weather = state.mission.weather;
  const t = state.time;
  if (weather === 'rain' || weather === 'storm') {
    ctx.strokeStyle = 'rgba(190,220,245,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const rx = ((i * 173 + t * 420) % (BOARD_X + COLS * TILE));
      const ry = BOARD_Y + ((i * 97 + t * 640) % (ROWS * TILE));
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 13);
    }
    ctx.stroke();
  }
  if (weather === 'storm' && Math.sin(t * 0.7) > 0.985) {
    ctx.fillStyle = 'rgba(230,240,255,0.18)';
    ctx.fillRect(BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE);
  }
  if (weather === 'dawn' || weather === 'day') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const gx = BOARD_X + ((i * 260 + t * 34) % (COLS * TILE + 80)) - 40;
      const gy = BOARD_Y + 40 + i * 46 + Math.sin(t * 2 + i * 2) * 6;
      const flap = Math.sin(t * 7 + i * 1.8) * 5;
      ctx.beginPath();
      ctx.moveTo(gx - 11, gy + flap);
      ctx.quadraticCurveTo(gx - 4, gy - 5, gx, gy);
      ctx.quadraticCurveTo(gx + 4, gy - 5, gx + 11, gy + flap);
      ctx.stroke();
    }
  }
  if (weather === 'dusk' || weather === 'rain') {
    for (let i = 0; i < 3; i++) {
      const fy = BOARD_Y + 90 + i * 190 + Math.sin(t * 0.4 + i * 2) * 12;
      const grad = ctx.createLinearGradient(BOARD_X, fy - 26, BOARD_X, fy + 26);
      grad.addColorStop(0, 'rgba(230,235,240,0)');
      grad.addColorStop(0.5, 'rgba(230,235,240,0.13)');
      grad.addColorStop(1, 'rgba(230,235,240,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(BOARD_X, fy - 26, COLS * TILE, 52);
    }
  }
}

function drawBattle(state, ctx) {
  // backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0e2a3f');
  grad.addColorStop(1, '#081826');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawTopBar(state, ctx);
  drawTurnOrder(state, ctx);

  // board frame
  roundRect(ctx, BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12, 12);
  ctx.fillStyle = '#0a1f30';
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y);
  }
  ctx.fillStyle = WEATHER_TINT[state.mission.weather] || 'transparent';
  ctx.fillRect(BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE);

  // threat overlay under the action overlays
  if (state.threatOn && state.threat) {
    for (const k of state.threat) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(255,140,40,0.20)';
      ctx.fillRect(BOARD_X + x * TILE + 3, BOARD_Y + y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  // boss bell mark
  if (state.bell) {
    for (const k of state.bell.tiles) {
      const [x, y] = k.split(',').map(Number);
      tileOverlay(ctx, x, y, 'rgba(255,110,40,0.42)', '#ffb84d', 3);
      text(ctx, '🔔', BOARD_X + x * TILE + TILE / 2, BOARD_Y + y * TILE + 24,
        '17px "Segoe UI", sans-serif', '#ffe9c8', 'center');
      ctx.strokeStyle = 'rgba(255,220,170,0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      const px = BOARD_X + x * TILE;
      const py = BOARD_Y + y * TILE;
      ctx.moveTo(px + 9, py + TILE - 9);
      ctx.lineTo(px + TILE - 9, py + 9);
      ctx.moveTo(px + 9, py + 9);
      ctx.lineTo(px + TILE - 9, py + TILE - 9);
      ctx.stroke();
    }
  }
  // enemy intent target tiles
  for (const foe of state.units) {
    if (foe.side !== 'enemy' || !foe.alive || !foe.intent || foe.acted) continue;
    const { x, y } = foe.intent;
    const px = BOARD_X + x * TILE;
    const py = BOARD_Y + y * TILE;
    ctx.fillStyle = foe.intent.kills ? 'rgba(255,40,30,0.30)' : 'rgba(255,70,50,0.20)';
    roundRect(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8);
    ctx.fill();
    ctx.strokeStyle = foe.intent.kills ? '#ff3a2a' : 'rgba(255,110,80,0.95)';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([8, 5]);
    roundRect(ctx, px + 4, py + 4, TILE - 8, TILE - 8, 8);
    ctx.stroke();
    ctx.setLineDash([]);
    // dashed intent arrow with a head, foe -> victim
    const fx = BOARD_X + foe.x * TILE + TILE / 2;
    const fy = BOARD_Y + foe.y * TILE + TILE / 2;
    const tx2 = px + TILE / 2;
    const ty2 = py + TILE / 2;
    const ang = Math.atan2(ty2 - fy, tx2 - fx);
    const hx = tx2 - Math.cos(ang) * 26;
    const hy = ty2 - Math.sin(ang) * 26;
    ctx.strokeStyle = 'rgba(255,120,85,0.8)';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(tx2 - Math.cos(ang) * 14, ty2 - Math.sin(ang) * 14);
    ctx.lineTo(hx - Math.cos(ang - 0.45) * 13, hy - Math.sin(ang - 0.45) * 13);
    ctx.lineTo(hx - Math.cos(ang + 0.45) * 13, hy - Math.sin(ang + 0.45) * 13);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,90,60,0.95)';
    ctx.fill();
  }
  // action overlays
  if (state.mode === 'move' && state.moveTiles) {
    for (const node of state.moveTiles.values()) {
      if (node.cost === 0) continue;
      tileOverlay(ctx, node.x, node.y, P.moveBlue, P.moveEdge, 3, 'move');
      // movement-cost pill, top-right of the tile
      const pillX = BOARD_X + node.x * TILE + TILE - 13;
      const pillY = BOARD_Y + node.y * TILE + 13;
      ctx.beginPath();
      ctx.arc(pillX, pillY, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8,40,80,0.92)';
      ctx.fill();
      ctx.strokeStyle = '#a8d8ff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text(ctx, String(node.cost), pillX, pillY + 4.2, '700 12px "Segoe UI", sans-serif', '#ffffff', 'center');
    }
  }
  if ((state.mode === 'move' || state.mode === 'attack') && state.attackTiles) {
    for (const k of state.attackTiles) {
      const [x, y] = k.split(',').map(Number);
      const occupied = state.units.some((u) => u.alive && u.side === 'enemy' && u.x === x && u.y === y);
      tileOverlay(ctx, x, y, occupied ? 'rgba(255,45,35,0.62)' : P.attackRed, P.attackEdge,
        occupied ? 2 : 5, 'attack');
    }
  }
  if (state.mode === 'ability' && state.abilityTiles) {
    const heal = state.abilityKind === 'heal';
    for (const k of state.abilityTiles) {
      const [x, y] = k.split(',').map(Number);
      tileOverlay(ctx, x, y, heal ? P.healGreen : P.abilityViolet, heal ? '#5ee6a0' : P.abilityEdge, 3, 'ability');
    }
    if (state.abilityPreview) {
      for (const k of state.abilityPreview) {
        const [x, y] = k.split(',').map(Number);
        tileOverlay(ctx, x, y, 'rgba(255,217,122,0.55)', P.goldBright, 1);
        text(ctx, '⚡', BOARD_X + x * TILE + TILE / 2, BOARD_Y + y * TILE + 26,
          '20px "Segoe UI", sans-serif', '#fff3c8', 'center');
      }
    }
  }
  // path preview to hovered move tile: fat dotted route + destination ring
  if (state.mode === 'move' && state.hoverPath && state.hoverPath.length > 1) {
    ctx.strokeStyle = 'rgba(10,40,70,0.65)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    state.hoverPath.forEach((p, i) => {
      const cx = BOARD_X + p.x * TILE + TILE / 2;
      const cy = BOARD_Y + p.y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.6;
    ctx.setLineDash([0.1, 11]);
    ctx.beginPath();
    state.hoverPath.forEach((p, i) => {
      const cx = BOARD_X + p.x * TILE + TILE / 2;
      const cy = BOARD_Y + p.y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const dest = state.hoverPath[state.hoverPath.length - 1];
    ctx.beginPath();
    ctx.arc(BOARD_X + dest.x * TILE + TILE / 2, BOARD_Y + dest.y * TILE + TILE / 2, 17, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.4;
    ctx.stroke();
  }
  // cursor
  {
    const px = BOARD_X + state.cursor.x * TILE;
    const py = BOARD_Y + state.cursor.y * TILE;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    const c = 15;
    for (const [cx, cy, dx, dy] of [[px + 3, py + 3, 1, 1], [px + TILE - 3, py + 3, -1, 1],
      [px + 3, py + TILE - 3, 1, -1], [px + TILE - 3, py + TILE - 3, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * c, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * c);
      ctx.stroke();
    }
  }

  // units, painter-sorted by row
  const sorted = state.units.filter((u) => u.alive).slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawBoardUnit(ctx, state, unit);

  // Bell-toll label floats above the marked cross, over the units.
  if (state.bell) {
    const bx = BOARD_X + state.bell.cx * TILE + TILE / 2;
    const by = BOARD_Y + (state.bell.cy - 1) * TILE - 6;
    roundRect(ctx, bx - 128, by - 26, 256, 26, 7);
    ctx.fillStyle = 'rgba(86,40,10,0.96)';
    ctx.fill();
    ctx.strokeStyle = '#ffb84d';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(ctx, '🔔 BELL TOLL — move out of the orange cross!', bx, by - 8.5, F.smallBold, '#ffe9c8', 'center');
  }

  drawWeather(state, ctx);
  drawEffects(state, ctx);

  // right column
  drawObjective(state, ctx);
  drawUnitCard(state, ctx, state.units.find((u) => u.id === state.selectedId) || null);
  drawActions(state, ctx);
  drawForecast(state, ctx);
  drawLog(state, ctx);

  // legend strip under the board, with colour chips
  const legend = [['#1e82ff', 'move (cost pill)'], ['#ff372d', 'weapon range'],
    ['#a050ff', 'ability'], ['#ff5a3a', '!-N = enemy intent'], ['#ffd97a', '★ ability ready']];
  let legendX = BOARD_X;
  for (const [color, label] of legend) {
    roundRect(ctx, legendX, VIEW_H - 24, 15, 15, 4);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, label, legendX + 20, VIEW_H - 12, F.smallBold, P.text);
    ctx.font = F.smallBold;
    legendX += 28 + ctx.measureText(label).width + 22;
  }

  if (state.banner && state.banner.t > 0) drawBanner(state, ctx);
}

function drawEffects(state, ctx) {
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const proj of state.projectiles) {
    const x = proj.x0 + (proj.x1 - proj.x0) * proj.t;
    const y = proj.y0 + (proj.y1 - proj.y0) * proj.t - Math.sin(proj.t * Math.PI) * proj.arc;
    ctx.strokeStyle = proj.color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - (proj.x1 - proj.x0) * 0.06, y - (proj.y1 - proj.y0) * 0.06 + 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = proj.color;
    ctx.fill();
  }
  for (const f of state.floaters) {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    ctx.font = f.big ? '700 26px "Segoe UI", system-ui, sans-serif' : '700 19px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(6,18,26,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawBanner(state, ctx) {
  const b = state.banner;
  const alpha = clamp(Math.min(b.t, 0.4) / 0.4, 0, 1);
  ctx.globalAlpha = alpha;
  const w = 620;
  const x = (BOARD_X + COLS * TILE / 2) - w / 2;
  const y = 300;
  roundRect(ctx, x, y, w, 104, 14);
  ctx.fillStyle = 'rgba(10,28,42,0.92)';
  ctx.fill();
  ctx.strokeStyle = P.gold;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, b.title, x + w / 2, y + 48, '700 34px Georgia, serif', P.parchment, 'center');
  if (b.sub) text(ctx, b.sub, x + w / 2, y + 80, F.body, P.textDim, 'center');
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------- menu
function drawSeaBackdrop(state, ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#1a4a66');
  grad.addColorStop(0.55, '#123a56');
  grad.addColorStop(1, '#0a2438');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // distant islands
  const islands = [[140, 470, 300, 54], [520, 520, 380, 62], [980, 460, 340, 58], [330, 590, 420, 60], [900, 600, 460, 66]];
  for (const [x, y, w, h] of islands) {
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2c5f4a';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y - 8, w / 2.6, h / 2.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3a7a54';
    ctx.fill();
    // pines
    for (let i = 0; i < 7; i++) {
      const tx = x - w / 3 + tileHash(i, x) * (w / 1.5);
      const ty = y - 14 - tileHash(y, i) * 16;
      ctx.beginPath();
      ctx.moveTo(tx - 8, ty); ctx.lineTo(tx, ty - 22); ctx.lineTo(tx + 8, ty);
      ctx.closePath();
      ctx.fillStyle = '#24513a';
      ctx.fill();
    }
  }
  // wave sparkles
  ctx.strokeStyle = 'rgba(200,235,250,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 46; i++) {
    const wx = tileHash(i, 3) * VIEW_W;
    const wy = 330 + tileHash(5, i) * 370;
    const drift = Math.sin(state.time * 1.3 + i) * 6;
    ctx.beginPath();
    ctx.moveTo(wx + drift, wy);
    ctx.quadraticCurveTo(wx + 10 + drift, wy - 3.4, wx + 22 + drift, wy);
    ctx.stroke();
  }
  // stars / dawn sky
  for (let i = 0; i < 60; i++) {
    const sx = tileHash(i, 11) * VIEW_W;
    const sy = tileHash(13, i) * 240;
    ctx.globalAlpha = 0.25 + tileHash(i, 17) * 0.6;
    ctx.fillStyle = '#fff6dd';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // moon
  ctx.beginPath(); ctx.arc(1150, 92, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#f6ecd4'; ctx.fill();
  ctx.beginPath(); ctx.arc(1136, 82, 30, 0, Math.PI * 2);
  ctx.fillStyle = '#1a4a66'; ctx.fill();
}

function drawLighthouse(state, ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // rotating beam
  const angle = Math.sin(state.time * 0.55) * 0.5 - 0.25;
  ctx.save();
  ctx.translate(0, -118);
  ctx.rotate(angle);
  const beam = ctx.createLinearGradient(0, 0, 430, 0);
  beam.addColorStop(0, 'rgba(255,231,160,0.5)');
  beam.addColorStop(1, 'rgba(255,231,160,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(430, -52);
  ctx.lineTo(430, 52);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // rock
  ctx.beginPath();
  ctx.moveTo(-52, 26); ctx.lineTo(-30, -6); ctx.lineTo(30, -6); ctx.lineTo(54, 26);
  ctx.closePath();
  ctx.fillStyle = '#43525e';
  ctx.fill();
  // tower stripes
  for (let i = 0; i < 4; i++) {
    const ty = -6 - i * 26;
    const wTop = 17 - i * 1.6;
    const wBot = 19 - i * 1.6;
    ctx.beginPath();
    ctx.moveTo(-wBot, ty); ctx.lineTo(-wTop, ty - 26); ctx.lineTo(wTop, ty - 26); ctx.lineTo(wBot, ty);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#e8e0cc' : '#b8402e';
    ctx.fill();
  }
  // lamp room
  const glow = ctx.createRadialGradient(0, -118, 2, 0, -118, 34);
  glow.addColorStop(0, 'rgba(255,240,190,1)');
  glow.addColorStop(1, 'rgba(255,183,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, -118, 34, 0, Math.PI * 2); ctx.fill();
  roundRect(ctx, -13, -132, 26, 26, 3);
  ctx.fillStyle = '#2e2a22'; ctx.fill();
  ctx.fillStyle = P.goldBright; ctx.fillRect(-8, -128, 16, 18);
  ctx.beginPath();
  ctx.moveTo(-17, -132); ctx.lineTo(0, -150); ctx.lineTo(17, -132);
  ctx.closePath();
  ctx.fillStyle = '#7a2e22'; ctx.fill();
  ctx.restore();
}

function drawCampaignNodes(state, ctx, cx, y, clickable) {
  const spacing = 196;
  const startX = cx - spacing * 2;
  ctx.strokeStyle = 'rgba(217,198,154,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(startX, y);
  ctx.lineTo(startX + spacing * 4, y);
  ctx.stroke();
  ctx.setLineDash([]);
  MISSIONS.forEach((mission, i) => {
    const x = startX + i * spacing;
    const unlocked = i <= state.campaign.unlocked;
    const grade = state.campaign.grades[mission.id];
    const current = i === Math.min(state.campaign.unlocked, MISSIONS.length - 1);
    ctx.beginPath();
    ctx.arc(x, y, 27, 0, Math.PI * 2);
    ctx.fillStyle = grade ? '#5a4218' : unlocked ? '#17455c' : '#22333f';
    ctx.fill();
    ctx.strokeStyle = current ? P.goldBright : grade ? P.gold : unlocked ? P.player : '#4a5a66';
    ctx.lineWidth = current ? 3.4 : 2.2;
    ctx.stroke();
    if (grade) {
      text(ctx, grade, x, y + 10, '700 26px Georgia, serif', P.goldBright, 'center');
    } else if (unlocked) {
      text(ctx, String(i + 1), x, y + 9, '700 24px Georgia, serif', P.parchment, 'center');
    } else {
      text(ctx, '🔒', x, y + 8, F.body, P.textDim, 'center');
    }
    if (current && !grade) {
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 3.4);
      ctx.beginPath();
      ctx.arc(x, y, 33 + pulse * 4, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,217,122,${0.4 + pulse * 0.5})`;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      roundRect(ctx, x - 24, y - 46, 48, 16, 8);
      ctx.fillStyle = P.gold;
      ctx.fill();
      text(ctx, '▶ NEXT', x, y - 34.5, F.tinyBold, '#2a1e08', 'center');
    }
    const short = mission.name.replace(/^[IV]+\.\s*/, '');
    text(ctx, short, x, y + 44, F.smallBold, unlocked ? P.text : P.textDim, 'center');
    const objIcon = { rout: '⚔ ROUT', seize: '⚑ SEIZE', defend: '⛨ DEFEND', escort: '🏮 ESCORT', boss: '🔔 BOSS' }[mission.objective];
    text(ctx, objIcon || mission.objective.toUpperCase(), x, y + 60, F.tinyBold,
      unlocked ? P.goldBright : '#6d828c', 'center');
    if (grade) {
      const stars = grade === 'S' || grade === 'A' ? 3 : grade === 'B' ? 2 : 1;
      text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), x, y - 36, '14px Georgia, serif', P.goldBright, 'center');
    }
    if (clickable && unlocked) {
      state.buttons.push({ id: `mission:${i}`, x: x - 44, y: y - 34, w: 88, h: 76, enabled: true });
    }
  });
}

function drawMenu(state, ctx) {
  drawSeaBackdrop(state, ctx);
  drawLighthouse(state, ctx, 150, 408, 1.25);
  // Vesskar looms on the far shore, bell in hand, under a violet aura
  const bossUnit = { ...ASHEN.bellkeeper, side: 'enemy', face: -1, level: 1, boss: true };
  const aura = ctx.createRadialGradient(1136, 366, 8, 1136, 366, 126);
  aura.addColorStop(0, 'rgba(140,80,220,0.42)');
  aura.addColorStop(1, 'rgba(140,80,220,0)');
  ctx.fillStyle = aura;
  ctx.beginPath(); ctx.arc(1136, 366, 126, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.ellipse(1136, 452, 82, 14, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fill();
  drawFigure(ctx, bossUnit, 1136, 378, 2.4, { time: state.time });
  text(ctx, 'VESSKAR, THE DROWNED BELL', 1136, 476, F.tinyBold, '#cf9dff', 'center');
  // wardens standing watch on the headland
  WARDENS.forEach((w, i) => {
    const unit = { ...w, side: 'player', face: 1, level: 1, boss: false };
    ctx.beginPath();
    ctx.ellipse(66 + i * 54, 472 + (i % 2) * 10, 22, 5.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    drawFigure(ctx, unit, 66 + i * 54, 440 + (i % 2) * 10, 1.3, { time: state.time });
  });
  // title block, gilt with a soft drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(255,183,77,0.45)';
  ctx.shadowBlur = 26;
  text(ctx, 'LUMENFALL', 640, 118, '700 88px Georgia, serif', P.parchment, 'center');
  ctx.restore();
  text(ctx, 'W A R D E N S', 640, 172, '700 44px Georgia, serif', P.goldBright, 'center');
  ctx.fillStyle = P.gold;
  ctx.fillRect(430, 190, 420, 2.4);
  text(ctx, 'Turn-based tactics on a lighthouse archipelago. Six wardens, five missions,',
    640, 222, F.body, P.text, 'center');
  text(ctx, 'one drowned bell. Initiative order, link strikes, momentum combos, status —',
    640, 244, F.body, P.text, 'center');
  text(ctx, 'every move previewed, every counter forecast before you commit.',
    640, 266, F.body, P.text, 'center');
  // feature pills
  const pills = ['⚔ Initiative turns', '🌲 Terrain cover', '★ 6 abilities', '🎯 Damage forecast', '⚡ Link strikes', '🛡 Brace & riposte'];
  let pillX = 640 - pills.reduce((sum, p) => sum + p.length * 7.6 + 34, 0) / 2;
  for (const pill of pills) {
    const w = pill.length * 7.6 + 26;
    roundRect(ctx, pillX, 284, w, 30, 15);
    ctx.fillStyle = 'rgba(13,34,48,0.82)';
    ctx.fill();
    ctx.strokeStyle = P.panelEdge;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, pill, pillX + w / 2, 304, F.smallBold, P.text, 'center');
    pillX += w + 10;
  }
  // buttons
  const nextMission = MISSIONS[Math.min(state.campaign.unlocked, MISSIONS.length - 1)];
  const started = state.campaign.victories > 0 || state.campaign.unlocked > 0;
  button(state, ctx, 470, 336, 340, 52, 'continue',
    started ? `▶  Continue — ${nextMission.name}` : '▶  Begin the Campaign',
    { primary: true, font: '700 18px "Segoe UI", system-ui, sans-serif' });
  button(state, ctx, 470, 398, 164, 42, 'newCampaign', 'New Campaign', { font: F.bodyBold });
  button(state, ctx, 646, 398, 164, 42, 'help', 'How to Play (H)', { font: F.bodyBold });
  if (state.campaign.totalScore > 0) {
    text(ctx, `Campaign score ${state.campaign.totalScore}  ·  Victories ${state.campaign.victories}`,
      640, 466, F.small, P.textDim, 'center');
  }
  // campaign map
  panel(ctx, 150, 486, 980, 118, 'rgba(10,28,42,0.78)');
  text(ctx, 'CAMPAIGN — click a beacon to sail there', 168, 508, F.tinyBold, P.goldBright);
  drawCampaignNodes(state, ctx, 640, 546, true);
  // roster strip
  WARDENS.forEach((w, i) => {
    const x = 76 + i * 192;
    const y = 620;
    panel(ctx, x, y, 180, 84, 'rgba(10,28,42,0.85)');
    const unit = { ...w, side: 'player', face: 1, level: 1, boss: false };
    ctx.save();
    roundRect(ctx, x, y, 180, 84, 10);
    ctx.clip();
    drawFigure(ctx, unit, x + 30, y + 50, 1.15, { time: state.time });
    ctx.restore();
    text(ctx, w.name, x + 62, y + 24, F.bodyBold, P.parchment);
    text(ctx, w.title, x + 62, y + 41, F.small, P.textDim);
    text(ctx, `★ ${w.ability.name}`, x + 62, y + 58, F.tinyBold, P.goldBright);
    text(ctx, `HP${w.hp} ATK${w.atk} MOV${w.mov} R${w.rmin}–${w.rmax}`, x + 62, y + 74, F.tinyBold, '#9fd8c9');
  });
}

function drawResult(state, ctx) {
  drawSeaBackdrop(state, ctx);
  drawLighthouse(state, ctx, 150, 430, 1.15);
  const victory = state.screen === 'victory';
  const result = state.result || { grade: 'C', stars: 1, score: 0, survivors: 0, reason: '' };
  panel(ctx, 330, 84, 620, 500, 'rgba(10,28,42,0.94)');
  if (victory) {
    // deterministic confetti + sparkles inside the panel
    ctx.save();
    roundRect(ctx, 330, 84, 620, 500, 10);
    ctx.clip();
    const confettiColors = ['#ffd97a', '#2ec4b6', '#ff9db0', '#7cc0ff', '#cf9dff'];
    const frac = (n) => n - Math.floor(n);
    for (let i = 0; i < 90; i++) {
      const cx2 = 345 + frac(Math.sin(i * 127.1 + 311.7) * 43758.5453) * 590;
      const cy2 = 95 + frac(Math.sin(i * 269.5 + 183.3) * 28001.8384) * 470;
      ctx.save();
      ctx.translate(cx2, cy2);
      ctx.rotate(tileHash(i, 41) * Math.PI);
      ctx.globalAlpha = 0.35 + tileHash(i, 43) * 0.55;
      ctx.fillStyle = confettiColors[i % confettiColors.length];
      if (i % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-4, -1.8, 8, 3.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  text(ctx, victory ? '✦ VICTORY ✦' : 'THE LIGHT FALLS', 640, 152,
    '700 48px Georgia, serif', victory ? P.goldBright : '#ff8a7a', 'center');
  text(ctx, state.mission.name, 640, 184, F.bodyBold, P.text, 'center');
  wrapText(ctx, result.reason || '', 640 - 250, 212, 500, 20, F.body, P.textDim, 2);
  if (victory) {
    // grade medallion on a sunburst, + stars
    ctx.save();
    ctx.translate(640, 292);
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(96, -11);
      ctx.lineTo(96, 11);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? 'rgba(255,217,122,0.10)' : 'rgba(255,217,122,0.05)';
      ctx.fill();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(640, 292, 46, 0, Math.PI * 2);
    ctx.fillStyle = '#5a4218'; ctx.fill();
    ctx.strokeStyle = P.goldBright; ctx.lineWidth = 3.4; ctx.stroke();
    text(ctx, result.grade, 640, 312, '700 56px Georgia, serif', P.goldBright, 'center');
    for (let i = 0; i < 3; i++) {
      text(ctx, i < result.stars ? '★' : '☆', 588 + i * 52, 372, '34px Georgia, serif',
        i < result.stars ? P.goldBright : '#5a6b76', 'center');
    }
    const rows = [
      ['Score', String(result.score), clamp(result.score / 3200, 0, 1)],
      ['Rounds (par ' + state.mission.par + ')', String(state.round), clamp(state.mission.par / Math.max(1, state.round), 0, 1)],
      ['Foes felled', String(state.kills), clamp(state.kills / 8, 0, 1)],
      ['Damage dealt', String(state.damageDealt), clamp(state.damageDealt / 180, 0, 1)],
      ['Wardens standing', `${result.survivors} / 6`, result.survivors / 6],
    ];
    rows.forEach(([label, value, frac], i) => {
      const y = 408 + i * 26;
      text(ctx, label, 460, y, F.body, P.textDim);
      roundRect(ctx, 612, y - 11, 128, 9, 4);
      ctx.fillStyle = 'rgba(6,18,26,0.85)';
      ctx.fill();
      if (frac > 0) {
        roundRect(ctx, 613, y - 10, Math.max(4, 126 * frac), 7, 3);
        ctx.fillStyle = i === 0 ? P.goldBright : '#2ec4b6';
        ctx.fill();
      }
      text(ctx, value, 820, y, F.bodyBold, P.text, 'right');
    });
  } else {
    wrapText(ctx, 'The Ashen Tide takes this shore — this time. Reposition, use the treeline, and mind the intent marks.',
      390, 260, 500, 22, F.body, P.textDim, 3);
    const rows = [
      ['Rounds held', String(state.round)],
      ['Foes felled', String(state.kills)],
      ['Damage dealt', String(state.damageDealt)],
    ];
    rows.forEach(([label, value], i) => {
      const y = 360 + i * 28;
      text(ctx, label, 460, y, F.body, P.textDim);
      text(ctx, value, 820, y, F.bodyBold, P.text, 'right');
    });
  }
  // survivors / fallen
  const wardens = state.units.filter((u) => u.side === 'player');
  wardens.forEach((u, i) => {
    const x = 440 + i * 80;
    drawFigure(ctx, u, x, 538, 0.95, { grey: !u.alive, time: state.time });
    text(ctx, u.alive ? `${u.name}${u.level > 1 ? ` Lv${u.level}` : ''}` : `${u.name} ✝`,
      x, 568, F.tinyBold, u.alive ? P.text : '#ff8a7a', 'center');
    hpBar(ctx, x - 26, 572, 52, u, 5.5);
  });
  const isLast = state.missionIndex >= MISSIONS.length - 1;
  if (victory && !isLast) {
    button(state, ctx, 420, 606, 210, 48, 'nextMission', 'Next Mission ▶', { primary: true, font: F.bodyBold });
    button(state, ctx, 642, 606, 150, 48, 'replay', 'Replay', { font: F.bodyBold });
    button(state, ctx, 804, 606, 150, 48, 'menu', 'Campaign Map', { font: F.bodyBold });
  } else if (victory && isLast) {
    text(ctx, 'The archipelago burns bright again. Campaign complete!', 640, 622, F.bodyBold, P.goldBright, 'center');
    button(state, ctx, 470, 636, 170, 48, 'replay', 'Replay Finale', { font: F.bodyBold });
    button(state, ctx, 652, 636, 170, 48, 'menu', 'Campaign Map', { primary: true, font: F.bodyBold });
  } else {
    button(state, ctx, 470, 606, 170, 48, 'replay', 'Try Again', { primary: true, font: F.bodyBold });
    button(state, ctx, 652, 606, 170, 48, 'menu', 'Campaign Map', { font: F.bodyBold });
  }
}

function drawHelp(state, ctx) {
  ctx.fillStyle = 'rgba(4,14,22,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 240, 56, 800, 608, 'rgba(10,28,42,0.97)');
  text(ctx, 'HOW TO PLAY', 640, 104, '700 32px Georgia, serif', P.parchment, 'center');
  const left = [
    ['The turn order', 'Units act one at a time, fastest first — the bar at the top is the queue. Gold ring = acting now.'],
    ['Move, then act', 'Blue tiles are reachable moves (number = terrain cost). Then strike a foe in red range, use the ★ ability, or end the turn. Undo (U) takes a move back.'],
    ['Forecast first', 'Hover any foe in range: damage, hit %, crit and the counterattack are shown before you commit. Kills are marked.'],
    ['Enemy intent', 'A red !-N pill and dashed arrow show who each foe plans to hit next, and for how much. Move the target, block the path, or kill the foe first.'],
    ['Flanking + Link', 'Pin a foe with a friendly unit beside it: +2 damage, +15% hit, and the pinner link-strikes for half damage after your blow. The Ashen link you back.'],
    ['Momentum + status', 'Warden hits fill the ⚡ meter; at 3+ pips strikes deal +1 damage, a miss breaks the chain. Tempest Scorches (burns 3/turn), Volley Pins (movement halved).'],
    ['The bell', 'Vesskar marks an orange cross every third round. Anyone still inside when he acts takes 12 damage.'],
  ];
  const right = [
    ['Brace & riposte', 'Ending a turn without striking Braces: +3 DEF and counterattacks deal +2 until that unit acts again. Ashen who advance without a target brace too — the forecast prices it in.'],
    ['Terrain matters', 'Pinewood: +2 DEF, cover −20% hit. High ground: +2 ATK. Ruins: +2 DEF. Reef: slow, +1 DEF. Water and rock block.'],
    ['Abilities combine', 'Shadowstep Nyx behind a brute, Aegis Bram\u2019s line, Tempest Bloom a cluster, Mend the cart. Cooldowns tick on that unit\u2019s turns.'],
    ['Objectives', 'Rout, seize the beacon, defend it, escort the cart, or fell the boss. Grades reward speed, survivors and damage.'],
    ['Controls', 'Mouse click / hover. Arrows or WASD: cursor. Enter: confirm. Tab: cycle wardens. F attack · Q ability · E end turn · U undo · T threat overlay · H help · M mute · Esc cancel.'],
  ];
  let y = 140;
  for (const [title, body] of left) {
    text(ctx, title, 280, y, F.bodyBold, P.goldBright);
    const lines = wrapText(ctx, body, 280, y + 21, 350, 18, F.small, P.text, 4);
    y += 34 + lines * 18;
  }
  y = 140;
  for (const [title, body] of right) {
    text(ctx, title, 660, y, F.bodyBold, P.goldBright);
    const lines = wrapText(ctx, body, 660, y + 21, 340, 18, F.small, P.text, 5);
    y += 34 + lines * 18;
  }
  button(state, ctx, 550, 604, 180, 44, 'closeHelp', 'Back to Battle', { primary: true, font: F.bodyBold });
}

// --------------------------------------------------------------------- entry
export function draw(state, ctx) {
  state.buttons = [];
  if (state.screen === 'menu') drawMenu(state, ctx);
  else if (state.screen === 'victory' || state.screen === 'defeat') drawResult(state, ctx);
  else drawBattle(state, ctx);
  if (state.help) drawHelp(state, ctx);
}
