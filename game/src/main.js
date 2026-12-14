// Lumenfall Wardens — main loop and battle director: campaign flow, the
// initiative activation queue, player actions (move / strike / ability /
// wait / undo), sequential enemy AI activations with animation, objectives,
// levelling, scoring and the staged screenshot states (?shot=...).

import { VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, key, manhattan, pxToTile, clamp } from './config.js';
import { makeRng, seedFromUrl, shotFromUrl } from './random.js';
import { WARDENS, ASHEN, CART, BEACON, MISSIONS, loadCampaign, saveCampaign } from './world.js';
import { terrainAt, tileChar, unitAt, living, movementRange, attackTilesFrom, threatTiles,
  forecast, resolveStrike, healUnit, initiativeQueue, planEnemy, computeIntents,
  bellMark, crossTiles, checkObjective, gradeBattle, applyStatus, STATUS, BRACE } from './engine.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const statusEl = document.getElementById('status');

const seed = seedFromUrl();
const shot = shotFromUrl();

const state = {
  screen: 'menu',
  help: false,
  muted: false,
  seed,
  shot,
  rng: makeRng(seed),
  campaign: loadCampaign(),
  mission: MISSIONS[0],
  missionIndex: 0,
  units: [],
  queue: [],
  activeId: null,
  selectedId: null,
  round: 1,
  cursor: { x: 0, y: 0 },
  hoverPx: null,
  hoverPath: null,
  mode: 'move',
  moved: false,
  canUndo: false,
  preMove: null,
  moveTiles: null,
  attackTiles: null,
  abilityTiles: null,
  abilityPreview: null,
  abilityKind: null,
  forecastInfo: null,
  threatOn: false,
  threat: null,
  bell: null,
  busy: false,
  log: [],
  particles: [],
  floaters: [],
  projectiles: [],
  banner: null,
  result: null,
  kills: 0,
  damageDealt: 0,
  objectiveBonus: 0,
  time: 0,
  buttons: [],
  timers: [],
  anim: null,
};

const unitById = (id) => state.units.find((u) => u.id === id) || null;
const activeUnit = () => unitById(state.activeId);

function log(textLine, color) {
  state.log.push({ text: textLine, color });
  if (state.log.length > 30) state.log.shift();
}

function announce(textLine) {
  if (statusEl) statusEl.textContent = textLine;
}

function banner(title, sub, seconds = 1.6) {
  state.banner = { title, sub, t: seconds };
}

function after(delay, fn) {
  state.timers.push({ t: delay, fn });
}

// ------------------------------------------------------------------- effects
function tileCenter(x, y) {
  return { x: BOARD_X + x * TILE + TILE / 2, y: BOARD_Y + y * TILE + TILE / 2 };
}

function burst(x, y, color, count = 16, speed = 130) {
  const c = tileCenter(x, y);
  for (let i = 0; i < count; i++) {
    const angle = state.rng.range(0, Math.PI * 2);
    const v = state.rng.range(speed * 0.3, speed);
    state.particles.push({
      x: c.x, y: c.y - 8, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 50,
      r: state.rng.range(1.8, 4.2), color, life: 0, maxLife: state.rng.range(0.35, 0.8),
    });
  }
}

function floater(x, y, textLine, color, big = false) {
  const c = tileCenter(x, y);
  state.floaters.push({ x: c.x, y: c.y - 34, text: textLine, color, big, life: 0, maxLife: 1.25 });
}

function projectile(from, to, color, arc = 46) {
  const a = tileCenter(from.x, from.y);
  const b = tileCenter(to.x, to.y);
  state.projectiles.push({ x0: a.x, y0: a.y - 18, x1: b.x, y1: b.y - 14, t: 0, arc, color });
}

// ---------------------------------------------------------------- unit setup
function makeUnit(def, side, x, y, id, scaleIndex = 0) {
  const hpBonus = side === 'enemy' ? scaleIndex * 2 : side === 'player' ? scaleIndex * 2 : 0;
  const atkBonus = side === 'ally' ? 0 : Math.floor(scaleIndex / 2);
  return {
    ...def,
    id, side, x, y, px: x, py: y,
    maxHp: def.hp + hpBonus,
    hp: def.hp + hpBonus,
    atk: def.atk + atkBonus,
    shield: 0,
    status: {},
    braced: false,
    acted: false,
    alive: true,
    level: 1,
    exp: 0,
    cd: 0,
    face: side === 'enemy' ? -1 : 1,
    intent: null,
    shadowCrit: false,
    ability: def.ability || null,
    title: def.title || null,
    blurb: def.blurb || '',
    boss: !!def.boss,
  };
}

function startMission(index) {
  state.missionIndex = clamp(index, 0, MISSIONS.length - 1);
  state.mission = MISSIONS[state.missionIndex];
  state.rng = makeRng(seed + state.mission.seedSalt * 1000);
  state.screen = 'battle';
  state.help = false;
  state.round = 1;
  state.kills = 0;
  state.momentum = 0;
  state.damageDealt = 0;
  state.objectiveBonus = 0;
  state.result = null;
  state.log = [];
  state.particles = [];
  state.floaters = [];
  state.projectiles = [];
  state.timers = [];
  state.anim = null;
  state.busy = false;
  state.threatOn = false;
  state.threat = null;
  state.units = [];
  WARDENS.forEach((def, i) => {
    const [x, y] = state.mission.spawns[i];
    state.units.push(makeUnit(def, 'player', x, y, def.id, state.missionIndex));
  });
  state.mission.foes.forEach(([type, x, y], i) => {
    state.units.push(makeUnit(ASHEN[type], 'enemy', x, y, `${type}-${i}`, state.missionIndex));
  });
  if (state.mission.cartAt) {
    const [x, y] = state.mission.cartAt;
    state.units.push(makeUnit(CART, 'ally', x, y, 'cart'));
  }
  if (state.mission.beaconAt) {
    const [x, y] = state.mission.beaconAt;
    state.units.push(makeUnit(BEACON, 'ally', x, y, 'beacon'));
  }
  log(state.mission.intro, '#f3e5c3');
  log(`Objective: ${state.mission.objectiveText}`, '#ffd97a');
  banner(state.mission.name, state.mission.objectiveText, 2.0);
  announce(`${state.mission.name}. ${state.mission.objectiveText}`);
  beginRound();
}

function beginRound() {
  for (const u of state.units) {
    u.acted = false;
    u.intent = null;
  }
  state.queue = initiativeQueue(state);
  state.bell = bellMark(state);
  if (state.bell) {
    log('🔔 The bell marks a cross — move out of it before Vesskar acts!', '#cf9dff');
    sfx.bell();
  }
  computeIntents(state);
  if (state.threatOn) state.threat = threatTiles(state);
  if (state.round > 1) banner(`Round ${state.round}`, state.mission.objectiveText, 1.1);
  nextActivation();
}

function nextActivation() {
  const nextId = state.queue.find((id) => {
    const u = unitById(id);
    return u && u.alive && !u.acted;
  });
  if (!nextId) {
    endRound();
    return;
  }
  const unit = unitById(nextId);
  // Brace lasts until the unit's own next activation — which is now.
  unit.braced = false;
  // Status ailments tick on the victim's own activation: Scorched burns,
  // Pinned halves this activation's movement. Both count down here.
  unit.movPenalty = 0;
  if (unit.status && unit.status.scorched > 0) {
    unit.status.scorched -= 1;
    const burn = Math.min(unit.hp, STATUS.scorched.tick);
    unit.hp -= burn;
    floater(unit.x, unit.y, `🔥 -${burn}`, '#ff9a3a', true);
    log(`${unit.name} burns — Scorched deals ${burn}.`, '#ff9a3a');
    if (unit.hp <= 0) {
      unit.alive = false;
      log(`${unit.name} is felled by the flames!`, '#ffd97a');
      if (unit.side === 'enemy') state.kills += 1;
      nextActivation();
      return;
    }
  }
  if (unit.status && unit.status.pinned > 0) {
    unit.status.pinned -= 1;
    unit.movPenalty = Math.ceil(unit.mov / 2);
    floater(unit.x, unit.y, '📌 PINNED', '#ffd97a');
    log(`${unit.name} is Pinned — movement halved this activation.`, '#ffd97a');
  }
  state.activeId = unit.id;
  state.selectedId = unit.id;
  state.cursor = { x: unit.x, y: unit.y };
  state.moved = false;
  state.canUndo = false;
  state.preMove = null;
  state.forecastInfo = null;
  state.abilityPreview = null;
  if (unit.cd > 0) unit.cd -= 1;
  if (unit.side === 'player') {
    state.busy = false;
    state.mode = 'move';
    refreshOverlays();
    announce(`${unit.name} to act. ${unit.title}.`);
    sfx.turn();
  } else {
    state.busy = true;
    state.mode = 'enemy';
    state.moveTiles = null;
    state.attackTiles = null;
    state.abilityTiles = null;
    after(0.55, () => enemyActivation(unit));
  }
}

function endRound() {
  state.activeId = null;
  // The lantern cart trundles two tiles toward the harbour gate.
  const cart = state.units.find((u) => u.cls === 'cart' && u.alive);
  if (cart) moveCart(cart);
  const outcome = checkObjective(state);
  if (outcome) {
    endBattle(outcome);
    return;
  }
  state.round += 1;
  beginRound();
}

function moveCart(cart) {
  // BFS to the gate over passable tiles, avoiding enemy-occupied tiles.
  const prev = new Map();
  const seen = new Set([key(cart.x, cart.y)]);
  const frontier = [{ x: cart.x, y: cart.y }];
  let goal = null;
  while (frontier.length && !goal) {
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      if (!Number.isFinite(terrainAt(state, nx, ny).cost)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side === 'enemy') continue;
      seen.add(k);
      prev.set(k, cur);
      if (tileChar(state, nx, ny) === 'X') { goal = { x: nx, y: ny }; break; }
      frontier.push({ x: nx, y: ny });
    }
  }
  if (!goal) return;
  const path = [goal];
  let cur = goal;
  while (prev.has(key(cur.x, cur.y))) {
    cur = prev.get(key(cur.x, cur.y));
    path.unshift(cur);
  }
  // Advance up to two steps, stopping before any occupied tile.
  let steps = 0;
  for (let i = 1; i < path.length && steps < 2; i++) {
    const occupant = unitAt(state, path[i].x, path[i].y);
    if (occupant && occupant.id !== cart.id) break;
    cart.x = path[i].x;
    cart.y = path[i].y;
    cart.px = cart.x;
    cart.py = cart.y;
    steps++;
  }
  if (steps) {
    log('Mira\u2019s cart trundles toward the gate.', '#ffe9b8');
    burst(cart.x, cart.y, '#ffd97a', 8, 60);
  }
}

function endBattle(outcome) {
  state.busy = true;
  state.activeId = null;
  const graded = gradeBattle(state);
  state.result = { ...graded, reason: outcome.reason };
  state.screen = outcome.result;
  if (outcome.result === 'victory') {
    sfx.victory();
    const rank = { C: 0, B: 1, A: 2, S: 3 };
    const previous = state.campaign.grades[state.mission.id];
    if (!previous || rank[graded.grade] > rank[previous]) {
      state.campaign.grades[state.mission.id] = graded.grade;
    }
    state.campaign.unlocked = Math.max(state.campaign.unlocked,
      Math.min(state.missionIndex + 1, MISSIONS.length - 1));
    state.campaign.totalScore += graded.score;
    state.campaign.victories += 1;
    saveCampaign(state.campaign);
    for (const u of living(state, 'player')) burst(u.x, u.y, '#ffd97a', 22, 160);
  } else {
    sfx.defeat();
  }
  announce(`${outcome.result === 'victory' ? 'Victory' : 'Defeat'}. ${outcome.reason}`);
}

function finishActivation(unit) {
  unit.acted = true;
  unit.shadowCrit = false;
  state.forecastInfo = null;
  state.abilityPreview = null;
  const outcome = checkObjective(state);
  if (outcome) {
    endBattle(outcome);
    return;
  }
  computeIntents(state);
  if (state.threatOn) state.threat = threatTiles(state);
  after(0.35, () => nextActivation());
}

// ------------------------------------------------------------------ overlays
function abilityTilesFor(unit) {
  const tiles = new Set();
  const ability = unit.ability;
  if (!ability) return tiles;
  if (ability.id === 'riptide') {
    for (const foe of living(state, 'enemy')) {
      if (manhattan(unit, foe) === 1) tiles.add(key(foe.x, foe.y));
    }
  } else if (ability.id === 'volley') {
    for (const foe of living(state, 'enemy')) {
      const d = manhattan(unit, foe);
      if (d >= 1 && d <= 4) tiles.add(key(foe.x, foe.y));
    }
  } else if (ability.id === 'tempest') {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (manhattan(unit, { x, y }) <= 3) tiles.add(key(x, y));
      }
    }
  } else if (ability.id === 'mend') {
    for (const ally of state.units) {
      if (ally.alive && ally.side !== 'enemy' && manhattan(unit, ally) <= 2) {
        tiles.add(key(ally.x, ally.y));
      }
    }
  } else if (ability.id === 'shadowstep') {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (manhattan(unit, { x, y }) > 4) continue;
        if (!Number.isFinite(terrainAt(state, x, y).cost)) continue;
        const occupant = unitAt(state, x, y);
        if (occupant && occupant.id !== unit.id) continue;
        tiles.add(key(x, y));
      }
    }
  }
  return tiles;
}

function refreshOverlays() {
  const unit = activeUnit();
  state.moveTiles = null;
  state.attackTiles = null;
  state.abilityTiles = null;
  state.abilityKind = null;
  if (!unit || unit.side !== 'player') return;
  if (state.mode === 'move') {
    state.moveTiles = movementRange(state, unit);
    state.attackTiles = attackTilesFrom(unit, unit.x, unit.y);
  } else if (state.mode === 'attack') {
    state.attackTiles = attackTilesFrom(unit, unit.x, unit.y);
  } else if (state.mode === 'ability') {
    state.abilityTiles = abilityTilesFor(unit);
    state.abilityKind = unit.ability ? unit.ability.kind : null;
  }
}

function forecastOpts(unit) {
  return unit.shadowCrit ? { critBonus: 25 } : {};
}

function updateForecast(tile) {
  state.forecastInfo = null;
  const unit = activeUnit();
  if (!unit || unit.side !== 'player' || state.busy || !tile) return;
  const target = unitAt(state, tile.x, tile.y);
  if (!target || target.side !== 'enemy') return;
  if (state.mode === 'move' || state.mode === 'attack') {
    const d = manhattan(unit, target);
    if (d >= unit.rmin && d <= unit.rmax) {
      state.forecastInfo = { attacker: unit, defender: target, defenderId: target.id,
        forecast: forecast(state, unit, target, forecastOpts(unit)) };
    }
  } else if (state.mode === 'ability' && state.abilityTiles && state.abilityTiles.has(key(tile.x, tile.y))) {
    if (unit.ability.id === 'riptide') {
      state.forecastInfo = { attacker: unit, defender: target, defenderId: target.id,
        forecast: forecast(state, unit, target, { atkBonus: 4 }) };
    } else if (unit.ability.id === 'volley') {
      state.forecastInfo = { attacker: unit, defender: target, defenderId: target.id,
        forecast: forecast(state, unit, target, { atkBonus: 2, ignoreCover: true }) };
    }
  }
}

// ------------------------------------------------------------------- actions
function animateMove(unit, path, done) {
  if (!path || path.length <= 1) {
    unit.px = unit.x;
    unit.py = unit.y;
    done();
    return;
  }
  state.anim = { type: 'move', unit, path, seg: 0, t: 0, done };
  sfx.move();
}

function gainExp(unit, amount) {
  if (unit.side !== 'player') return;
  unit.exp += amount;
  if (unit.exp >= 100) {
    unit.exp -= 100;
    unit.level += 1;
    unit.atk += 1;
    unit.maxHp += 4;
    unit.hp = Math.min(unit.maxHp, unit.hp + 4);
    floater(unit.x, unit.y, 'LEVEL UP!', '#ffd97a', true);
    burst(unit.x, unit.y, '#ffd97a', 26, 170);
    log(`${unit.name} reaches level ${unit.level}! (+1 ATK, +4 HP)`, '#ffd97a');
    sfx.levelup();
  }
}

function applyStrikeResult(attacker, defender, result, label) {
  if (!result.hit) {
    floater(defender.x, defender.y, 'MISS', '#b8c9c4');
    log(`${attacker.name} ${label} ${defender.name} — missed (${result.forecast.hit}% to hit).`, '#b8c9c4');
    if (attacker.side === 'player' && state.momentum > 0) {
      state.momentum = 0;
      log('Momentum chain broken by the miss.', '#b8c9c4');
    }
    sfx.miss();
    return;
  }
  if (attacker.side === 'player') {
    state.momentum = Math.min(5, (state.momentum || 0) + (result.killed ? 2 : 1));
  }
  const color = result.crit ? '#ffd97a' : defender.side === 'player' ? '#ff8a7a' : '#ffffff';
  floater(defender.x, defender.y, result.crit ? `CRIT -${result.damage}` : `-${result.damage}`, color, result.crit);
  burst(defender.x, defender.y, result.crit ? '#ffd97a' : '#ff7a52', result.crit ? 26 : 16, 150);
  if (attacker.side === 'player') state.damageDealt += result.damage;
  log(`${attacker.name} ${label} ${defender.name} for ${result.damage}${result.crit ? ' (critical!)' : ''}` +
    `${result.shieldAbsorbed ? ` (${result.shieldAbsorbed} absorbed by shield)` : ''}.`,
    defender.side === 'player' ? '#ff9a7a' : '#d9f2e4');
  if (result.crit) sfx.crit(); else sfx.hit();
  if (result.killed) {
    floater(defender.x, defender.y, 'FELLED!', '#ff5a3a', true);
    burst(defender.x, defender.y, defender.color, 34, 210);
    log(`${defender.name} is felled!`, '#ffd97a');
    sfx.death();
    if (attacker.side === 'player' && defender.side === 'enemy') {
      state.kills += 1;
      gainExp(attacker, 45);
    }
  } else if (attacker.side === 'player') {
    gainExp(attacker, 14);
  }
}

// One full strike exchange: animation, the blow, then the counterattack if
// the defender lives and the attacker stands inside its weapon band.
function doStrike(attacker, defender, opts, label, done) {
  state.busy = true;
  attacker.face = defender.x >= attacker.x ? 1 : -1;
  const dist = manhattan(attacker, defender);
  if (dist > 1 || attacker.cls === 'gullshot' || attacker.cls === 'crossbow') {
    projectile(attacker, defender,
      attacker.cls === 'stormcaller' || attacker.cls === 'hexer' ? '#cf9dff' : '#ffe9b8',
      attacker.cls === 'gullshot' || attacker.cls === 'crossbow' ? 60 : 30);
    if (attacker.cls === 'stormcaller' || attacker.cls === 'hexer') sfx.magic(); else sfx.bow();
  } else {
    burst(defender.x, defender.y, '#ffffff', 8, 110);
    sfx.sword();
  }
  after(0.34, () => {
    const result = resolveStrike(state, attacker, defender, state.rng, opts);
    applyStrikeResult(attacker, defender, result, label);
    // Link Strike: the pinning ally follows up before any counterattack.
    const link = result.hit && defender.alive && result.forecast.link;
    if (link) {
      const partner = unitById(link.id);
      const absorbed = Math.min(defender.shield, link.damage);
      defender.shield -= absorbed;
      defender.hp = Math.max(0, defender.hp - (link.damage - absorbed));
      floater(defender.x, defender.y, `⚡ LINK -${link.damage}`, '#ffd97a', true);
      burst(defender.x, defender.y, '#ffd97a', 20, 170);
      log(`⚡ ${link.name} link-strikes ${defender.name} for ${link.damage}!`, '#ffd97a');
      if (attacker.side === 'player') state.damageDealt += link.damage;
      if (defender.hp <= 0) {
        defender.alive = false;
        floater(defender.x, defender.y, 'FELLED!', '#ff5a3a', true);
        log(`${defender.name} is felled by the link strike!`, '#ffd97a');
        sfx.death();
        if (attacker.side === 'player' && defender.side === 'enemy') {
          state.kills += 1;
          state.momentum = Math.min(5, (state.momentum || 0) + 1);
          if (partner) gainExp(partner, 30);
        }
      }
    }
    const canCounter = defender.alive && defender.atk > 0 && !opts.noCounter &&
      dist >= defender.rmin && dist <= defender.rmax;
    if (canCounter) {
      after(0.55, () => {
        defender.face = attacker.x >= defender.x ? 1 : -1;
        if (dist > 1) projectile(defender, attacker, '#ff9a7a', 40);
        after(0.3, () => {
          const counter = resolveStrike(state, defender, attacker, state.rng,
            { noCounter: true, noLink: true, atkBonus: defender.braced ? BRACE.riposte : 0 });
          applyStrikeResult(defender, attacker, counter,
            defender.braced ? 'ripostes' : 'counters');
          after(0.4, done);
        });
      });
    } else {
      after(0.45, done);
    }
  });
}

function playerStrike(target) {
  const unit = activeUnit();
  if (!unit) return;
  state.forecastInfo = null;
  doStrike(unit, target, forecastOpts(unit), 'strikes', () => finishActivation(unit));
}

function startAbility() {
  const unit = activeUnit();
  if (!unit || unit.side !== 'player' || state.busy || !unit.ability) return;
  if (unit.cd > 0) {
    log(`${unit.ability.name} is on cooldown (${unit.cd}).`, '#ff9a7a');
    return;
  }
  if (unit.ability.kind === 'instant') {
    // Aegis Wall: self and adjacent allies gain a shield.
    unit.cd = unit.ability.cd;
    let shielded = 0;
    for (const ally of state.units) {
      if (ally.alive && ally.side !== 'enemy' && manhattan(unit, ally) <= 1) {
        ally.shield = Math.max(ally.shield, 8);
        burst(ally.x, ally.y, '#7cc0ff', 14, 100);
        floater(ally.x, ally.y, 'SHIELD +8', '#7cc0ff');
        shielded++;
      }
    }
    log(`${unit.name} raises the Aegis Wall — ${shielded} shielded.`, '#7cc0ff');
    sfx.shield();
    finishActivation(unit);
    return;
  }
  state.mode = 'ability';
  state.abilityPreview = null;
  refreshOverlays();
  sfx.select();
}

function useAbilityOn(tile) {
  const unit = activeUnit();
  if (!unit || !unit.ability) return;
  const ability = unit.ability;
  const target = unitAt(state, tile.x, tile.y);
  if (ability.id === 'riptide' && target) {
    unit.cd = ability.cd;
    doStrike(unit, target, { atkBonus: 4 }, 'Riptide-slashes', () => {
      if (target.alive) {
        const dx = Math.sign(target.x - unit.x);
        const dy = Math.sign(target.y - unit.y);
        const nx = target.x + dx;
        const ny = target.y + dy;
        if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS &&
            Number.isFinite(terrainAt(state, nx, ny).cost) && !unitAt(state, nx, ny)) {
          target.x = nx; target.y = ny; target.px = nx; target.py = ny;
          floater(nx, ny, 'SHOVED!', '#7cc0ff');
          log(`${target.name} is shoved back by the riptide.`, '#7cc0ff');
        }
      }
      finishActivation(unit);
    });
  } else if (ability.id === 'volley' && target) {
    unit.cd = ability.cd;
    doStrike(unit, target, { atkBonus: 2, ignoreCover: true }, 'volleys into', () => {
      if (target.alive) {
        applyStatus(target, 'pinned');
        floater(target.x, target.y, '📌 PINNED', '#ffd97a');
        log(`${target.name} is Pinned by the volley — movement halved.`, '#ffd97a');
      }
      finishActivation(unit);
    });
  } else if (ability.id === 'tempest') {
    unit.cd = ability.cd;
    state.busy = true;
    state.abilityPreview = crossTiles(tile.x, tile.y);
    sfx.thunder();
    burst(tile.x, tile.y, '#cf9dff', 40, 260);
    log(`${unit.name} calls a Tempest Bloom!`, '#cf9dff');
    after(0.4, () => {
      const caught = living(state, 'enemy').filter((foe) => state.abilityPreview.has(key(foe.x, foe.y)));
      if (!caught.length) log('The lightning blooms on empty ground.', '#b8c9c4');
      for (const foe of caught) {
        const result = resolveStrike(state, unit, foe, state.rng, { atkBonus: 3, noCounter: true, noLink: true });
        applyStrikeResult(unit, foe, result, 'tempests');
        if (result.hit && foe.alive) {
          applyStatus(foe, 'scorched');
          floater(foe.x, foe.y, '🔥 SCORCHED', '#ff9a3a');
          log(`${foe.name} is Scorched — burns for 3 on its next activations.`, '#ff9a3a');
        }
      }
      state.abilityPreview = null;
      after(0.5, () => finishActivation(unit));
    });
  } else if (ability.id === 'mend' && target) {
    unit.cd = ability.cd;
    const healed = healUnit(target, 14);
    burst(target.x, target.y, '#5ee6a0', 24, 120);
    floater(target.x, target.y, `+${healed} HP`, '#5ee6a0', true);
    log(`${unit.name} mends ${target.name} for ${healed} HP.`, '#5ee6a0');
    sfx.heal();
    gainExp(unit, 18);
    finishActivation(unit);
  } else if (ability.id === 'shadowstep') {
    unit.cd = ability.cd;
    burst(unit.x, unit.y, '#e86a92', 22, 140);
    unit.x = tile.x;
    unit.y = tile.y;
    unit.px = tile.x;
    unit.py = tile.y;
    unit.shadowCrit = true;
    state.moved = true;
    state.canUndo = false;
    burst(unit.x, unit.y, '#e86a92', 22, 140);
    floater(unit.x, unit.y, 'SHADOWSTEP +CRIT', '#ff9db8');
    log(`${unit.name} shadowsteps — next strike +25% crit.`, '#ff9db8');
    sfx.magic();
    state.mode = 'attack';
    state.cursor = { x: unit.x, y: unit.y };
    refreshOverlays();
    computeIntents(state);
  }
}

function moveActiveTo(node) {
  const unit = activeUnit();
  if (!unit) return;
  state.preMove = { x: unit.x, y: unit.y };
  state.busy = true;
  const path = node.path;
  unit.x = node.x;
  unit.y = node.y;
  if (path.length > 1) unit.face = path[path.length - 1].x >= path[0].x ? 1 : -1;
  animateMove(unit, path, () => {
    state.busy = false;
    state.moved = true;
    state.canUndo = true;
    state.mode = 'attack';
    state.cursor = { x: unit.x, y: unit.y };
    refreshOverlays();
    computeIntents(state);
    const terr = terrainAt(state, unit.x, unit.y);
    if (terr.def || terr.cover) {
      floater(unit.x, unit.y, terr.name.toUpperCase(), '#bff3ec');
    }
  });
}

function undoMove() {
  const unit = activeUnit();
  if (!unit || !state.canUndo || !state.preMove || state.busy) return;
  unit.x = state.preMove.x;
  unit.y = state.preMove.y;
  unit.px = unit.x;
  unit.py = unit.y;
  state.moved = false;
  state.canUndo = false;
  state.mode = 'move';
  state.cursor = { x: unit.x, y: unit.y };
  refreshOverlays();
  sfx.select();
}

function endActiveTurn() {
  const unit = activeUnit();
  if (!unit || unit.side !== 'player' || state.busy) return;
  if (tileChar(state, unit.x, unit.y) === 'B') state.objectiveBonus += 300;
  // Ending the turn braces: +3 DEF and a +2 riposte until the next
  // activation. Holding a bridge or baiting a counter is now a plan.
  unit.braced = true;
  floater(unit.x, unit.y, '🛡 BRACED', '#7cc0ff', true);
  burst(unit.x, unit.y, '#7cc0ff', 14, 90);
  log(`${unit.name} braces — +${BRACE.def} DEF, riposte +${BRACE.riposte} until next activation.`, '#7cc0ff');
  sfx.shield();
  finishActivation(unit);
}

// ------------------------------------------------------------------ enemy AI
function enemyActivation(foe) {
  if (!foe.alive || state.screen !== 'battle') return;
  state.selectedId = foe.id;
  state.cursor = { x: foe.x, y: foe.y };
  // The Drowned Bell tolls first: marked cross takes flat damage.
  if (foe.boss && state.bell) {
    const marked = state.bell.tiles;
    state.bell = null;
    banner('🔔 THE BELL TOLLS', 'Everyone in the marked cross takes 12 damage', 1.2);
    sfx.bell();
    log('Vesskar tolls the Drowned Bell!', '#cf9dff');
    for (const warden of living(state, 'player')) {
      if (!marked.has(key(warden.x, warden.y))) continue;
      const absorbed = Math.min(warden.shield, 12);
      warden.shield -= absorbed;
      warden.hp = Math.max(0, warden.hp - (12 - absorbed));
      floater(warden.x, warden.y, '-12 BELL', '#cf9dff', true);
      burst(warden.x, warden.y, '#cf9dff', 24, 190);
      if (warden.hp <= 0) {
        warden.alive = false;
        log(`${warden.name} is felled by the bell!`, '#ff8a7a');
      }
    }
    const outcome = checkObjective(state);
    if (outcome) { after(0.8, () => endBattle(outcome)); return; }
    after(0.9, () => enemyMoveAndStrike(foe));
    return;
  }
  enemyMoveAndStrike(foe);
}

function enemyMoveAndStrike(foe) {
  if (!foe.alive || state.screen !== 'battle') return;
  const plan = planEnemy(state, foe);
  const path = plan.path;
  foe.x = plan.moveTo.x;
  foe.y = plan.moveTo.y;
  if (path && path.length > 1) foe.face = path[path.length - 1].x >= path[0].x ? 1 : -1;
  animateMove(foe, path, () => {
    const target = plan.targetId ? unitById(plan.targetId) : null;
    if (target && target.alive) {
      const d = manhattan(foe, target);
      if (d >= foe.rmin && d <= foe.rmax) {
        doStrike(foe, target, {}, 'strikes', () => {
          // Hexer fire leaves the victim Scorched, same as Tempest Bloom.
          if (foe.cls === 'hexer' && target.alive) {
            applyStatus(target, 'scorched');
            floater(target.x, target.y, '🔥 SCORCHED', '#ff9a3a');
            log(`${target.name} is Scorched by hexfire!`, '#ff9a3a');
          }
          finishActivation(foe);
        });
        return;
      }
    }
    // Ashen who advance without a target brace too — walking into them
    // costs more, and the forecast says so before you commit.
    foe.braced = true;
    floater(foe.x, foe.y, '🛡 BRACED', '#ffb59a');
    log(`${foe.name} advances and braces — +${BRACE.def} DEF, riposte +${BRACE.riposte}.`, '#ffb59a');
    finishActivation(foe);
  });
}

// --------------------------------------------------------------------- input
function handleButton(id) {
  sfx.select();
  if (id === 'help') { state.help = true; return; }
  if (id === 'closeHelp') { state.help = false; return; }
  if (id === 'mute') {
    state.muted = !state.muted;
    setMuted(state.muted);
    return;
  }
  if (id === 'menu') {
    state.screen = 'menu';
    state.help = false;
    state.busy = false;
    state.timers = [];
    return;
  }
  if (id === 'continue') {
    startMission(Math.min(state.campaign.unlocked, MISSIONS.length - 1));
    return;
  }
  if (id === 'newCampaign') {
    state.campaign = { unlocked: 0, grades: {}, totalScore: 0, victories: 0 };
    saveCampaign(state.campaign);
    startMission(0);
    return;
  }
  if (id.startsWith('mission:')) {
    startMission(Number(id.split(':')[1]));
    return;
  }
  if (id === 'nextMission') { startMission(state.missionIndex + 1); return; }
  if (id === 'replay') { startMission(state.missionIndex); return; }
  if (state.screen !== 'battle') return;
  if (id === 'attack') {
    const unit = activeUnit();
    if (unit && unit.side === 'player' && !state.busy) {
      state.mode = 'attack';
      refreshOverlays();
    }
  } else if (id === 'ability') startAbility();
  else if (id === 'undo') undoMove();
  else if (id === 'endTurn') endActiveTurn();
  else if (id === 'threat') {
    state.threatOn = !state.threatOn;
    state.threat = state.threatOn ? threatTiles(state) : null;
  }
}

function onClick(px, py) {
  if (state.shot) return;
  state.hoverPx = { x: px, y: py };
  // Buttons first (last drawn on top).
  for (let i = state.buttons.length - 1; i >= 0; i--) {
    const b = state.buttons[i];
    if (b.enabled && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      if (state.help && b.id !== 'closeHelp') return;
      handleButton(b.id);
      return;
    }
  }
  if (state.help || state.screen !== 'battle') return;
  const tile = pxToTile(px, py);
  if (!tile) return;
  clickTile(tile);
}

function clickTile(tile) {
  state.cursor = tile;
  const clicked = unitAt(state, tile.x, tile.y);
  const unit = activeUnit();
  if (clicked) state.selectedId = clicked.id;
  if (!unit || unit.side !== 'player' || state.busy) {
    if (clicked) sfx.select();
    return;
  }
  if (state.mode === 'ability') {
    if (state.abilityTiles && state.abilityTiles.has(key(tile.x, tile.y))) {
      useAbilityOn(tile);
    } else {
      state.mode = state.moved ? 'attack' : 'move';
      state.abilityPreview = null;
      refreshOverlays();
    }
    return;
  }
  // Strike a foe inside the weapon band (before or after moving).
  if (clicked && clicked.side === 'enemy') {
    const d = manhattan(unit, clicked);
    if (d >= unit.rmin && d <= unit.rmax) {
      playerStrike(clicked);
      return;
    }
    log(`${clicked.name} is out of ${unit.name}\u2019s range (${unit.rmin}–${unit.rmax}).`, '#ff9a7a');
    return;
  }
  if (state.mode === 'move' && state.moveTiles) {
    const node = state.moveTiles.get(key(tile.x, tile.y));
    if (node && node.cost > 0) {
      moveActiveTo(node);
      return;
    }
    if (tile.x === unit.x && tile.y === unit.y) {
      state.mode = 'attack';
      refreshOverlays();
      return;
    }
  }
  if (clicked) sfx.select();
}

function onHover(px, py) {
  state.hoverPx = { x: px, y: py };
  if (state.screen !== 'battle' || state.help) return;
  const tile = pxToTile(px, py);
  if (!tile) {
    state.hoverPath = null;
    return;
  }
  state.cursor = tile;
  const hovered = unitAt(state, tile.x, tile.y);
  if (hovered && !state.busy) state.selectedId = hovered.id;
  state.hoverPath = null;
  if (state.mode === 'move' && state.moveTiles) {
    const node = state.moveTiles.get(key(tile.x, tile.y));
    if (node && node.cost > 0) state.hoverPath = node.path;
  }
  state.abilityPreview = null;
  const unit = activeUnit();
  if (state.mode === 'ability' && unit && unit.ability && unit.ability.id === 'tempest' &&
      state.abilityTiles && state.abilityTiles.has(key(tile.x, tile.y))) {
    state.abilityPreview = crossTiles(tile.x, tile.y);
  }
  updateForecast(tile);
}

function onKey(action) {
  if (state.shot) return;
  if (action === 'help') { state.help = !state.help; return; }
  if (action === 'mute') { handleButton('mute'); return; }
  if (state.help) {
    if (action === 'cancel' || action === 'confirm') state.help = false;
    return;
  }
  if (state.screen === 'menu') {
    if (action === 'confirm') handleButton('continue');
    return;
  }
  if (state.screen === 'victory' || state.screen === 'defeat') {
    if (action === 'confirm') {
      handleButton(state.screen === 'victory' && state.missionIndex < MISSIONS.length - 1 ? 'nextMission' : 'replay');
    }
    return;
  }
  const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  if (dirs[action]) {
    const [dx, dy] = dirs[action];
    state.cursor = {
      x: clamp(state.cursor.x + dx, 0, COLS - 1),
      y: clamp(state.cursor.y + dy, 0, ROWS - 1),
    };
    const c = tileCenter(state.cursor.x, state.cursor.y);
    onHover(c.x, c.y);
    sfx.cursor();
    return;
  }
  if (action === 'confirm') {
    const c = tileCenter(state.cursor.x, state.cursor.y);
    // Bypass button hit-testing: Enter acts on the cursor tile.
    clickTile({ ...state.cursor });
    void c;
  } else if (action === 'cancel') {
    if (state.mode === 'ability' || state.mode === 'attack') {
      state.mode = state.moved ? 'attack' : 'move';
      if (state.mode === 'attack' && !state.moved) state.mode = 'move';
      state.abilityPreview = null;
      refreshOverlays();
    } else {
      const unit = activeUnit();
      if (unit) {
        state.selectedId = unit.id;
        state.cursor = { x: unit.x, y: unit.y };
      }
    }
  } else if (action === 'cycle') {
    const wardens = living(state, 'player');
    if (!wardens.length) return;
    const idx = wardens.findIndex((u) => u.id === state.selectedId);
    const next = wardens[(idx + 1) % wardens.length];
    state.selectedId = next.id;
    state.cursor = { x: next.x, y: next.y };
    updateForecast(state.cursor);
    sfx.select();
  } else if (action === 'endTurn') endActiveTurn();
  else if (action === 'ability') startAbility();
  else if (action === 'attack') handleButton('attack');
  else if (action === 'undo') undoMove();
  else if (action === 'threat') handleButton('threat');
}

// ---------------------------------------------------------------------- loop
function update(dt) {
  state.time += dt;
  if (state.banner) {
    state.banner.t -= dt;
    if (state.banner.t <= 0) state.banner = null;
  }
  for (const timer of state.timers) timer.t -= dt;
  const due = state.timers.filter((t) => t.t <= 0);
  state.timers = state.timers.filter((t) => t.t > 0);
  for (const timer of due) timer.fn();

  if (state.anim && state.anim.type === 'move') {
    const anim = state.anim;
    anim.t += dt * 6.5;
    while (anim.t >= 1 && anim.seg < anim.path.length - 1) {
      anim.t -= 1;
      anim.seg += 1;
    }
    const a = anim.path[anim.seg];
    const b = anim.path[Math.min(anim.seg + 1, anim.path.length - 1)];
    anim.unit.px = a.x + (b.x - a.x) * Math.min(anim.t, 1);
    anim.unit.py = a.y + (b.y - a.y) * Math.min(anim.t, 1);
    if (anim.seg >= anim.path.length - 1) {
      anim.unit.px = anim.unit.x;
      anim.unit.py = anim.unit.y;
      const done = anim.done;
      state.anim = null;
      done();
    }
  }
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);
  for (const f of state.floaters) {
    f.life += dt;
    f.y -= 34 * dt;
  }
  state.floaters = state.floaters.filter((f) => f.life < f.maxLife);
  for (const proj of state.projectiles) proj.t += dt * 3.2;
  state.projectiles = state.projectiles.filter((p) => p.t < 1);
}

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!state.shot) update(dt);
  draw(state, ctx);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------- boot
attachInput(canvas, {
  onHover,
  onClick,
  onCancel: () => onKey('cancel'),
  onKey,
});

if (shot) {
  stageShot({
    state,
    startMission,
    refreshOverlays,
    updateForecast,
    log,
    unitById,
  }, shot);
} else {
  state.mission = MISSIONS[Math.min(state.campaign.unlocked, MISSIONS.length - 1)];
}
announce('Lumenfall Wardens. A turn-based tactics campaign. Press Enter to begin.');
requestAnimationFrame(frame);
