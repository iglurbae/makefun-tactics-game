// Lumenfall Wardens — rules engine: movement (Dijkstra over terrain costs),
// weapon ranges, the damage forecast both sides read, counterattacks,
// initiative order, enemy AI planning and the boss's telegraphed bell toll.
// Pure functions over a battle state; rendering and input live elsewhere.

import { COLS, ROWS, TERRAIN, key, manhattan, clamp } from './config.js';

export function terrainAt(state, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return TERRAIN['#'];
  return TERRAIN[state.mission.map[y][x]] || TERRAIN['.'];
}

export function tileChar(state, x, y) {
  return state.mission.map[y][x];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export const living = (state, side) => state.units.filter((u) => u.alive && u.side === side);
export const foesOf = (unit) => (unit.side === 'player' ? ['enemy'] : ['player', 'ally']);

// --------------------------------------------------------------- movement
// Dijkstra from the unit's tile. Allies may be passed through but not stopped
// on; enemies block entirely. Returns Map key -> {x, y, cost, path:[{x,y}]}.
export function movementRange(state, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side && occupant.id !== unit.id) continue;
      const cost = cur.cost + step;
      if (cost > unit.mov - (unit.movPenalty || 0)) continue;
      const k = key(nx, ny);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(k, node);
      frontier.push(node);
    }
  }
  // Cannot end on another unit's tile.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Tiles a unit could attack from a given tile (its weapon band), as a Set.
export function attackTilesFrom(unit, x, y) {
  const tiles = new Set();
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= unit.rmin && d <= unit.rmax) tiles.add(key(tx, ty));
    }
  }
  return tiles;
}

// Threat union: every tile any living enemy could strike next activation
// (move, then weapon band). Shown as a toggleable overlay (key T).
export function threatTiles(state) {
  const tiles = new Set();
  for (const foe of living(state, 'enemy')) {
    for (const node of movementRange(state, foe).values()) {
      for (const t of attackTilesFrom(foe, node.x, node.y)) tiles.add(t);
    }
  }
  return tiles;
}

// ----------------------------------------------------------------- combat
// Flanking: a friendly unit (same side, wardens and objective allies count
// together) standing beside the defender pins it in place — the strike
// gains +2 damage and +15% hit. Positioning is a weapon.
export function isFlanking(state, attacker, defender) {
  const friendly = (u) => attacker.side === 'enemy' ? u.side === 'enemy' : u.side !== 'enemy';
  return state.units.some((u) => u.alive && u.id !== attacker.id && u.id !== defender.id &&
    friendly(u) && manhattan(u, defender) === 1);
}

// Link Strike: the ally pinning a flanked defender follows the main blow
// with a guaranteed half-strength hit of their own. Positioning two units
// around one foe is now a combo, not just a bonus — and the Ashen link too.
export function linkPartner(state, attacker, defender) {
  const friendly = (u) => attacker.side === 'enemy' ? u.side === 'enemy' : u.side !== 'enemy';
  const partners = state.units.filter((u) => u.alive && u.id !== attacker.id &&
    u.id !== defender.id && friendly(u) && u.atk > 0 && manhattan(u, defender) === 1);
  if (!partners.length) return null;
  const partner = partners.slice().sort((a, b) => b.atk - a.atk)[0];
  const defTile = terrainAt(state, defender.x, defender.y);
  const damage = Math.max(1, Math.round(partner.atk * 0.5) - Math.floor(defender.def / 2) - defTile.def);
  return { id: partner.id, name: partner.name.split(',')[0], damage };
}

// Status ailments: Scorched burns for 3 at the start of the victim's own
// activation (2 turns, from Tempest Bloom and Hexer fire); Pinned halves
// movement for one activation (from Piercing Volley). Ticked in main.js.
export const STATUS = {
  scorched: { label: '🔥 SCORCHED', turns: 2, tick: 3 },
  pinned: { label: '📌 PINNED', turns: 1, tick: 0 },
};

export function applyStatus(unit, kind) {
  if (!unit.status) unit.status = {};
  unit.status[kind] = Math.max(unit.status[kind] || 0, STATUS[kind].turns);
}

// Brace & Riposte: ending an activation without striking is a stance, not
// a wasted turn. A braced unit gains +3 DEF and its counterattack deals
// +2 damage until its own next activation. Both sides brace — wardens by
// ending the turn, Ashen who advance without a target — and the forecast
// prices the stance in, so baiting a riposte is a real decision.
export const BRACE = { def: 3, riposte: 2 };

// The forecast is the contract: the panel shows exactly these numbers, and
// resolveStrike rolls against them. Terrain defence, cover, high ground,
// flanking, shields and the scout's shadowstep crit all feed in here.
export function forecast(state, attacker, defender, opts = {}) {
  const atkTile = terrainAt(state, attacker.x, attacker.y);
  const defTile = terrainAt(state, defender.x, defender.y);
  const bonus = opts.atkBonus || 0;
  const flank = !opts.noFlank && isFlanking(state, attacker, defender);
  // Momentum: every warden hit builds the combo meter (state.momentum,
  // 0–5); each full 3 pips adds +1 damage to warden strikes. A miss
  // breaks the chain, so the meter rewards clean, linked play.
  const momentumBonus = attacker.side === 'player' && !opts.noMomentum
    ? Math.floor((state.momentum || 0) / 3) : 0;
  const braceDef = defender.braced ? BRACE.def : 0;
  const damage = Math.max(1, attacker.atk + bonus + atkTile.atk + (flank ? 2 : 0) +
    momentumBonus - defender.def - defTile.def - braceDef);
  const cover = opts.ignoreCover ? 0 : defTile.cover;
  const hit = clamp(88 - cover + (attacker.spd - defender.spd) + (flank ? 15 : 0), 35, 100);
  const crit = clamp(attacker.crit + (opts.critBonus || 0), 0, 80);
  const critDamage = Math.round(damage * 1.6);
  const link = flank && !opts.noLink ? linkPartner(state, attacker, defender) : null;
  const kills = damage + (link ? link.damage : 0) >= defender.hp + defender.shield;
  let counter = null;
  const dist = manhattan(attacker, defender);
  if (!opts.noCounter && defender.alive && defender.atk > 0 &&
      dist >= defender.rmin && dist <= defender.rmax && !kills) {
    // A braced defender ripostes: its counterattack carries +2 damage.
    counter = forecast(state, defender, attacker,
      { noCounter: true, atkBonus: defender.braced ? BRACE.riposte : 0 });
  }
  return { damage, hit, crit, critDamage, kills, counter, flank, link,
    momentumBonus, cover, defBonus: defTile.def, atkBonus: atkTile.atk,
    braceDef, riposte: counter && defender.braced ? BRACE.riposte : 0 };
}

// Apply one strike. Returns an event the caller turns into animation, log
// lines and sound: {hit, crit, damage, shieldAbsorbed, killed}.
export function resolveStrike(state, attacker, defender, rng, opts = {}) {
  const f = forecast(state, attacker, defender, opts);
  if (!rng.chance(f.hit)) {
    return { hit: false, crit: false, damage: 0, shieldAbsorbed: 0, killed: false, forecast: f };
  }
  const crit = rng.chance(f.crit);
  let damage = crit ? f.critDamage : f.damage;
  const shieldAbsorbed = Math.min(defender.shield, damage);
  defender.shield -= shieldAbsorbed;
  damage -= shieldAbsorbed;
  defender.hp = Math.max(0, defender.hp - damage);
  const killed = defender.hp <= 0;
  if (killed) defender.alive = false;
  return { hit: true, crit, damage: damage + shieldAbsorbed, shieldAbsorbed, killed, forecast: f };
}

export function healUnit(target, amount) {
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + amount);
  return target.hp - before;
}

// -------------------------------------------------------------- initiative
// One queue per round, fastest first; ties break player-first then by id so
// the order is stable and readable in the turn-order bar.
export function initiativeQueue(state) {
  return state.units
    .filter((u) => u.alive && (u.side === 'player' || u.side === 'enemy'))
    .sort((a, b) => b.spd - a.spd ||
      (a.side === b.side ? a.id.localeCompare(b.id) : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
}

// ---------------------------------------------------------------- enemy AI
// Plan one enemy activation: prefer a killing blow, then best expected
// damage (forecast damage x hit%), then the safest tile to strike from
// (terrain defence, distance from other wardens). Hexers and the boss value
// clustered targets. If nothing is reachable, advance on the nearest target
// (or the objective) and end on the best defensive tile in reach.
export function planEnemy(state, foe) {
  const targets = state.units.filter((u) => u.alive && (u.side === 'player' || u.side === 'ally'));
  if (!targets.length) return { moveTo: { x: foe.x, y: foe.y }, path: [{ x: foe.x, y: foe.y }], targetId: null };
  const reach = movementRange(state, foe);
  let best = null;
  for (const node of reach.values()) {
    const ghost = { ...foe, x: node.x, y: node.y };
    for (const target of targets) {
      const d = manhattan(node, target);
      if (d < foe.rmin || d > foe.rmax) continue;
      const f = forecast(state, ghost, target, {});
      const expected = (f.damage + (f.link ? f.link.damage : 0)) * f.hit / 100;
      // The planner reads the same forecast the player does: a braced
      // target's riposte is priced in, so the Ashen prefer softer prey.
      const counterRisk = f.counter ? f.counter.damage * f.counter.hit / 100 : 0;
      const tileDef = terrainAt(state, node.x, node.y).def;
      let score = expected * 10 - counterRisk * 4 + tileDef * 2 - node.cost * 0.3;
      if (f.kills) score += 120;
      if (target.side === 'ally') score += 26; // objectives matter to the Ashen too
      if (target.hp <= f.damage) score += 30;
      // Ranged units dislike ending adjacent to a healthy melee warden.
      if (foe.rmin >= 2) {
        const adjacentThreat = targets.some((t) => t.side === 'player' && t.rmax === 1 && manhattan(node, t) === 1);
        if (adjacentThreat) score -= 14;
      }
      if (!best || score > best.score) {
        best = { score, moveTo: { x: node.x, y: node.y }, path: node.path, targetId: target.id, forecast: f };
      }
    }
  }
  if (best) return best;
  // Nothing in range: close on the nearest target, favouring cover.
  const goal = targets.slice().sort((a, b) => manhattan(foe, a) - manhattan(foe, b))[0];
  let advance = null;
  for (const node of reach.values()) {
    const dist = manhattan(node, goal);
    const score = -dist * 10 + terrainAt(state, node.x, node.y).def * 3 +
      terrainAt(state, node.x, node.y).cover * 0.1 - node.cost * 0.2;
    if (!advance || score > advance.score) {
      advance = { score, moveTo: { x: node.x, y: node.y }, path: node.path, targetId: null };
    }
  }
  return advance;
}

// Telegraph: what each enemy intends to do on its next activation, computed
// with the same planner the AI will use. Only attack intents are marked.
export function computeIntents(state) {
  for (const foe of living(state, 'enemy')) {
    const plan = planEnemy(state, foe);
    if (plan.targetId) {
      const target = state.units.find((u) => u.id === plan.targetId);
      foe.intent = { x: target.x, y: target.y, targetId: target.id,
        damage: plan.forecast ? plan.forecast.damage : 0, kills: !!(plan.forecast && plan.forecast.kills) };
    } else {
      foe.intent = null;
    }
  }
}

// The Drowned Bell: every third round the boss marks a cross centred on the
// densest warden cluster. The marked tiles are shown all round; when the
// boss activates, everyone standing in the cross takes heavy damage.
export function bellMark(state) {
  const boss = state.units.find((u) => u.alive && u.boss);
  if (!boss || state.round % 3 !== 0) return null;
  const wardens = living(state, 'player');
  if (!wardens.length) return null;
  let best = null;
  for (const w of wardens) {
    const cross = crossTiles(w.x, w.y);
    const caught = wardens.filter((u) => cross.has(key(u.x, u.y))).length;
    if (!best || caught > best.caught) best = { cx: w.x, cy: w.y, caught, tiles: cross };
  }
  return best;
}

export function crossTiles(cx, cy) {
  const tiles = new Set();
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = cx + dx;
    const y = cy + dy;
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) tiles.add(key(x, y));
  }
  return tiles;
}

// -------------------------------------------------------------- objectives
export function checkObjective(state) {
  const m = state.mission;
  const wardensAlive = living(state, 'player').length;
  if (wardensAlive === 0) return { result: 'defeat', reason: 'Every warden has fallen.' };
  const foesAlive = living(state, 'enemy').length;
  if (m.objective === 'boss') {
    const boss = state.units.find((u) => u.boss);
    if (boss && !boss.alive) return { result: 'victory', reason: 'The bell is silent. The lights hold.' };
    return null;
  }
  if (m.objective === 'defend') {
    const beacon = state.units.find((u) => u.cls === 'beacon');
    if (beacon && !beacon.alive) return { result: 'defeat', reason: 'The beacon went dark.' };
    if (state.round > m.defendRounds) return { result: 'victory', reason: 'The ferry docked under a burning light.' };
  }
  if (m.objective === 'escort') {
    const cart = state.units.find((u) => u.cls === 'cart');
    if (cart && !cart.alive) return { result: 'defeat', reason: 'The lantern cart burned.' };
    if (cart && tileChar(state, cart.x, cart.y) === 'X') {
      return { result: 'victory', reason: 'The cart reached the harbour gate.' };
    }
  }
  if (m.objective === 'seize') {
    const seized = living(state, 'player').some((u) => tileChar(state, u.x, u.y) === 'B' && u.acted);
    if (seized) return { result: 'victory', reason: 'The beacon burns again.' };
  }
  if (foesAlive === 0) return { result: 'victory', reason: 'The Ashen force is routed.' };
  return null;
}

// Score and grade for the victory screen: speed against par, survivors,
// damage dealt and kills. S is earned, not given.
export function gradeBattle(state) {
  const survivors = living(state, 'player').length;
  const speedBonus = Math.max(0, (state.mission.par + 2 - state.round)) * 120;
  const score = state.kills * 150 + state.damageDealt * 4 + survivors * 200 + speedBonus +
    (state.objectiveBonus || 0);
  const grade = score >= 2600 ? 'S' : score >= 2100 ? 'A' : score >= 1600 ? 'B' : 'C';
  const stars = grade === 'S' ? 3 : grade === 'A' ? 3 : grade === 'B' ? 2 : 1;
  return { score, grade, stars, survivors };
}
