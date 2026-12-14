// Lumenfall Wardens — staged screenshot states (?shot=cover|battle|boss|victory).
// Each shot arranges a real battle state through the same startMission path
// the player uses, then poses units, overlays and the forecast so the render
// shows the game's systems at a glance. Time is frozen by the main loop in
// shot mode, so every capture is deterministic for a given seed.

import { key } from './config.js';
import { computeIntents, bellMark, crossTiles, forecast, initiativeQueue, threatTiles } from './engine.js';

function place(state, id, x, y, hp) {
  const unit = state.units.find((u) => u.id === id);
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  unit.px = x;
  unit.py = y;
  if (hp !== undefined) unit.hp = Math.min(hp, unit.maxHp);
  return unit;
}

function poseQueue(state, activeId, actedIds) {
  state.queue = initiativeQueue(state);
  for (const u of state.units) u.acted = actedIds.includes(u.id);
  state.activeId = activeId;
  state.selectedId = activeId;
  const active = state.units.find((u) => u.id === activeId);
  if (active) state.cursor = { x: active.x, y: active.y };
  state.busy = false;
  state.banner = null;
  state.timers = [];
}

export function stageShot(api, shot) {
  const { state, startMission, refreshOverlays, updateForecast, log } = api;

  if (shot === 'cover') {
    // The cover is a real battle, not a menu: Mission III defend-the-beacon
    // in the rain, threat overlay on, Bram braced on the bridge, and Kael
    // pricing a strike into a braced raider's riposte. Grid, move tiles,
    // weapon band, turn order, intent marks and forecast all read at once.
    startMission(2);
    state.round = 3;
    state.kills = 2;
    place(state, 'kael', 6, 3, 27);
    place(state, 'sera', 4, 3, 21);
    place(state, 'bram', 6, 4, 38);
    place(state, 'iona', 4, 5, 20);
    place(state, 'pell', 5, 5, 23);
    place(state, 'nyx', 7, 5, 19);
    const foes = state.units.filter((u) => u.side === 'enemy');
    const byCls = (cls, n = 0) => foes.filter((u) => u.cls === cls)[n];
    place(state, byCls('raider', 0).id, 7, 3, 17);
    place(state, byCls('brute').id, 8, 4, 34);
    place(state, byCls('raider', 1).id, 8, 2, 24);
    place(state, byCls('skitter', 0).id, 7, 6, 13);
    place(state, byCls('crossbow').id, 10, 2, 20);
    place(state, byCls('hexer').id, 10, 6, 19);
    place(state, byCls('skitter', 1).id, 9, 1, 18);
    place(state, byCls('raider', 2).id, 10, 7, 24);
    const bram = state.units.find((u) => u.id === 'bram');
    bram.shield = 8;
    bram.braced = true;
    byCls('raider', 0).braced = true;
    byCls('brute').status = { scorched: 2 };
    state.momentum = 3;
    const kael = state.units.find((u) => u.id === 'kael');
    kael.level = 2;
    kael.exp = 40;
    poseQueue(state, 'kael', ['nyx', 'bram', byCls('raider', 0).id, byCls('skitter', 0).id]);
    state.mode = 'move';
    refreshOverlays();
    computeIntents(state);
    state.threatOn = true;
    state.threat = threatTiles(state);
    const raider = byCls('raider', 0);
    state.cursor = { x: raider.x, y: raider.y };
    state.selectedId = 'kael';
    state.forecastInfo = { attacker: kael, defender: raider, defenderId: raider.id,
      forecast: forecast(state, kael, raider, {}) };
    state.log = [];
    log('Bram braces on the bridge — +3 DEF, riposte +2. The beacon holds.', '#7cc0ff');
    log('Iona tempests the Hull Brute — 🔥 Scorched, burns 3 a turn.', '#ff9a3a');
    log('The raider braces too: forecast prices its riposte before Kael commits.', '#ffd97a');
    log('Threat overlay on: every tile the Ashen can strike is shaded.', '#b8c9c4');
    state.time = 6.2;
    return;
  }

  if (shot === 'battle') {
    // Mission I mid-fight: Sera the Gullshot is acting, blue move tiles and
    // the red weapon band are up, the forecast bubble prices her shot, and
    // two Ashen intent marks warn who gets hit next.
    startMission(0);
    state.round = 2;
    state.kills = 1;
    place(state, 'kael', 3, 3, 24);
    place(state, 'sera', 4, 4, 21);
    // Bram pins the raider at 6,4 from the west: Sera's shot is a FLANK.
    place(state, 'bram', 5, 4, 38);
    place(state, 'iona', 3, 5, 22);
    place(state, 'pell', 2, 4, 25);
    place(state, 'nyx', 5, 6, 19);
    const foes = state.units.filter((u) => u.side === 'enemy');
    const byCls = (cls, n = 0) => foes.filter((u) => u.cls === cls)[n];
    place(state, byCls('raider', 0).id, 6, 4, 17);
    place(state, byCls('raider', 1).id, 8, 5, 24);
    place(state, byCls('raider', 2).id, 9, 3, 20);
    place(state, byCls('crossbow').id, 8, 2, 20);
    place(state, byCls('skitter').id, 7, 6, 13);
    place(state, byCls('hexer').id, 7, 5, 19);
    const bram = state.units.find((u) => u.id === 'bram');
    bram.shield = 8;
    bram.braced = true;
    // v3+v4 systems on show: momentum combo live, raider Scorched, hexer
    // Pinned, Bram braced on the pin, and his pin turns Sera's shot into a
    // forecast Link Strike.
    state.momentum = 4;
    byCls('raider', 0).status = { scorched: 2 };
    byCls('hexer').status = { pinned: 1 };
    const kael = state.units.find((u) => u.id === 'kael');
    kael.level = 2;
    kael.exp = 35;
    const seraUnit = state.units.find((u) => u.id === 'sera');
    seraUnit.exp = 60;
    state.units.find((u) => u.id === 'nyx').cd = 2;
    state.units.find((u) => u.id === 'iona').cd = 1;
    poseQueue(state, 'sera', ['nyx', 'bram', byCls('skitter').id]);
    state.mode = 'move';
    refreshOverlays();
    computeIntents(state);
    // dotted path preview toward the high ground east of Bram
    const pathNode = state.moveTiles && (state.moveTiles.get('6,3') || state.moveTiles.get('5,3'));
    if (pathNode) state.hoverPath = pathNode.path;
    const sera = state.units.find((u) => u.id === 'sera');
    const raider = byCls('raider', 0);
    state.cursor = { x: raider.x, y: raider.y };
    state.selectedId = 'sera';
    state.forecastInfo = { attacker: sera, defender: raider, defenderId: raider.id,
      forecast: forecast(state, sera, raider, {}) };
    state.log = [];
    log('Kael strikes Ash Raider for 7. Level up! ⚡ Momentum x4.', '#d9f2e4');
    log('Iona tempests the raider — 🔥 Scorched, burns 3 a turn.', '#ff9a3a');
    log('Bram braces and pins the raider — Sera FLANKS, Bram will ⚡ LINK.', '#7cc0ff');
    log('Sera to act: forecast shows damage + link before committing.', '#ffd97a');
    state.time = 5.4;
    return;
  }

  if (shot === 'boss') {
    // Mission V, round 3: the bell has marked its cross, Iona is aiming a
    // Tempest Bloom at Vesskar and his brutes, intent marks everywhere.
    startMission(4);
    state.round = 3;
    place(state, 'kael', 6, 3, 27);
    place(state, 'sera', 5, 5, 18);
    place(state, 'bram', 7, 4, 34);
    place(state, 'iona', 6, 4, 20);
    place(state, 'pell', 6, 5, 23);
    place(state, 'nyx', 7, 6, 21);
    const boss = state.units.find((u) => u.boss);
    place(state, boss.id, 9, 4, 41);
    const foes = state.units.filter((u) => u.side === 'enemy' && !u.boss);
    const byCls = (cls, n = 0) => foes.filter((u) => u.cls === cls)[n];
    place(state, byCls('brute', 0).id, 8, 3, 31);
    place(state, byCls('brute', 1).id, 8, 5, 36);
    place(state, byCls('hexer', 0).id, 10, 2, 19);
    place(state, byCls('hexer', 1).id, 10, 6, 15);
    place(state, byCls('skitter', 0).id, 7, 1, 18);
    place(state, byCls('skitter', 1).id, 7, 7, 11);
    place(state, byCls('crossbow').id, 11, 4, 20);
    const bram = state.units.find((u) => u.id === 'bram');
    bram.shield = 6;
    bram.braced = true;
    state.momentum = 5;
    boss.status = { scorched: 2 };
    state.kills = 2;
    const ionaUnit = state.units.find((u) => u.id === 'iona');
    ionaUnit.level = 2;
    ionaUnit.exp = 45;
    state.units.find((u) => u.id === 'kael').shield = 8;
    state.units.find((u) => u.id === 'nyx').cd = 1;
    poseQueue(state, 'iona', ['nyx', 'sera', 'bram', byCls('skitter', 0).id]);
    state.bell = bellMark(state);
    state.mode = 'ability';
    refreshOverlays();
    state.abilityPreview = crossTiles(boss.x, boss.y);
    state.cursor = { x: boss.x, y: boss.y };
    state.selectedId = 'iona';
    const iona = state.units.find((u) => u.id === 'iona');
    state.forecastInfo = { attacker: iona, defender: boss, defenderId: boss.id,
      forecast: forecast(state, iona, boss, { atkBonus: 3, noCounter: true }) };
    computeIntents(state);
    // frozen mid-action dressing: storm sparks round the boss, Sera's arrow
    // in flight, Nyx's crit number still hanging over the brute
    const bossCx = 16 + boss.x * 64 + 32;
    const bossCy = 104 + boss.y * 64 + 26;
    state.particles = [];
    for (let i = 0; i < 26; i++) {
      const angle = (i / 26) * Math.PI * 2;
      const radius = 34 + (i % 5) * 9;
      state.particles.push({
        x: bossCx + Math.cos(angle) * radius, y: bossCy + Math.sin(angle) * radius * 0.8,
        vx: 0, vy: 0, r: 2 + (i % 3), color: i % 2 ? '#cf9dff' : '#ffd97a',
        life: 0.1, maxLife: 1,
      });
    }
    const seraPos = state.units.find((u) => u.id === 'sera');
    state.projectiles = [{
      x0: 16 + seraPos.x * 64 + 32, y0: 104 + seraPos.y * 64 + 14,
      x1: bossCx, y1: bossCy - 12, t: 0.55, arc: 52, color: '#ffd97a',
    }];
    const brute = byCls('brute', 0);
    state.floaters = [{
      x: 16 + brute.x * 64 + 32, y: 104 + brute.y * 64 - 52,
      text: 'CRIT -14', color: '#ffd97a', big: true, life: 0.15, maxLife: 1.25,
    }];
    state.log = [];
    log('🔔 The bell marks a cross — move out before Vesskar acts!', '#cf9dff');
    log('Nyx shadowsteps behind the Hull Brute. CRIT -14!', '#ffd97a');
    log('Iona aims Tempest Bloom: violet = cast range, gold = blast.', '#ffd97a');
    state.time = 8.1;
    return;
  }

  if (shot === 'victory') {
    // Mission II seized: grade medallion, stars, campaign stats, survivors.
    startMission(1);
    state.round = 6;
    state.kills = 7;
    state.damageDealt = 148;
    const hp = { kael: 22, sera: 24, bram: 31, iona: 0, pell: 19, nyx: 17 };
    for (const u of state.units) {
      if (u.side === 'player') {
        u.hp = hp[u.id];
        u.alive = u.hp > 0;
        if (u.id === 'nyx' || u.id === 'kael') u.level = 2;
        if (u.id === 'sera') u.exp = 70;
      } else {
        u.alive = false;
        u.hp = 0;
      }
    }
    state.campaign = { unlocked: 2, grades: { gullwatch: 'S', brine: 'S' }, totalScore: 5680, victories: 2 };
    state.result = { grade: 'S', stars: 3, score: 2840, survivors: 5,
      reason: 'The beacon burns again. The Brine light sweeps the harbour clean.' };
    state.screen = 'victory';
    state.banner = null;
    state.timers = [];
    state.busy = false;
    state.time = 4.6;
    return;
  }

  // Unknown shot name: fall back to the cover so a capture is never blank.
  stageShot(api, 'cover');
  void key;
  void updateForecast;
}
