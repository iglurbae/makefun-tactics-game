# Lumenfall Wardens

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/iglurbae/makefun-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/iglurbae/makefun-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An entry for the [make.fun best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

A complete, original turn-based tactics game for the desktop browser. Six
lighthouse wardens defend an archipelago against the Ashen Tide across a
five-mission campaign — rout, seize, defend, escort, and a boss finale against
Vesskar, the Drowned Bell. Static files, no build step, no network requests:
every sprite is canvas vector art and every sound is synthesized with WebAudio.

## Play

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server pointed at `game/` works too. Node 22+ for `serve.ts`
and `main.ts`; the game itself is plain ES modules.

- `?seed=<n>` — deterministic battles: every combat roll and AI tie-break
  comes from one seeded stream.
- `?shot=cover|battle|boss|victory` — the staged states the screenshots in
  `screenshots/` were captured from (see `shots.json`).

## How it plays

Units act **one at a time in initiative order** (fastest first) — the turn
order bar at the top is the queue, gold ring means acting now. On a warden's
activation: move over blue tiles (Dijkstra over terrain costs, cost printed on
each tile), then strike a foe inside the red weapon band, fire the signature
ability, or end the turn. Moves can be undone before acting.

- **Damage forecast** — hover any foe in range to see damage, hit %, crit and
  the counterattack before committing; killing blows are marked, and the
  target's HP bar shows the chunk the strike would take.
- **Flanking + Link Strike** — pin a foe with a friendly unit beside it and
  your strike gains +2 damage and +15% hit, then the pinner follows up with a
  guaranteed half-strength link strike before any counterattack. The forecast
  prices the whole combo. The Ashen link you back, and their planner knows it.
- **Momentum combo** — every warden hit fills the ⚡ meter (kills fill two);
  at 3+ pips warden strikes deal +1 damage, and a miss breaks the chain.
- **Status ailments** — Tempest Bloom and Hexer fire leave victims
  🔥 Scorched (burns 3 at the start of their own activations); Piercing
  Volley 📌 Pins (movement halved for one activation). Pills on the unit,
  ticks in the log.
- **Brace & riposte** — ending a turn without striking is a stance, not a
  wasted turn: 🛡 Braced units gain +3 DEF and their counterattack deals
  +2 until their own next activation. Ashen who advance without a target
  brace too, and the enemy planner prices a braced target's riposte into
  its choices — baiting one is a real plan, and the forecast shows it.
- **Enemy intent** — a red `!-N` pill, a dashed arrow and a dashed tile show
  exactly who each foe plans to hit on its next activation and for how much,
  computed with the same planner the AI uses. Threat overlay (T) shades every
  tile any foe could strike.
- **Terrain is rules, not wallpaper** — pinewood gives +2 DEF and cover
  (−20% enemy hit), high ground +2 ATK, ruins +2 DEF, reef shallows are slow,
  water and basalt block, bridges and roads are fast lanes. The bonus is
  printed on the tile itself, and the unit card names the ground underfoot.
- **Six classes, six abilities** — Kael the Tideblade (Riptide Slash + shove),
  Sera the Gullshot (Piercing Volley, range 2–3 bow), Bram the Bulwark (Aegis
  Wall shields), Iona the Stormcaller (Tempest Bloom cross AoE), Pell the
  Lanternmender (Radiant Mend), Nyx the Reefscout (Shadowstep teleport +
  crit). Cooldowns tick on each unit's own activations; kills grant XP and
  level-ups mid-battle.
- **Five missions, five objectives** — rout the landing party, seize the
  Beacon of Brine, defend the Lantern Ferry beacon for 7 rounds, escort
  Mira's lantern cart to the harbour gate, then face Vesskar, whose bell marks
  a telegraphed cross of doom every third round.
- **Campaign** — grades (S/A/B/C), stars, score and unlocks persist in
  `localStorage`; click any unlocked beacon on the campaign map to replay it.
- **Feel** — path preview, move/attack animation, projectiles, particles,
  damage numbers, weather per mission (dawn, day, rain, dusk, storm),
  procedural sound effects, battle log, minimap and a full help overlay.

## Controls

| Input | Action |
| --- | --- |
| Mouse hover / click | Inspect, move, strike, target abilities |
| Arrows / WASD | Move the cursor |
| Enter / Space | Confirm on the cursor tile |
| Tab | Cycle wardens |
| F / Q / E | Attack mode / ability / brace (end turn, +3 DEF, riposte +2) |
| U | Undo the move |
| T | Threat overlay |
| H / M / Esc | Help / mute / cancel |

## Layout

```
game/index.html        page shell (fixed 1280x720 canvas stage)
game/src/config.js     board geometry, terrain rules, palette
game/src/random.js     seeded RNG, ?seed= / ?shot= parsing
game/src/world.js      warden classes, Ashen roster, five missions, campaign save
game/src/engine.js     movement, ranges, forecast, counterattacks, AI, objectives
game/src/render.js     board, unit figures, overlays, HUD, menu, victory, help
game/src/input.js      mouse + keyboard
game/src/audio.js      procedural WebAudio SFX
game/src/shots.js      staged screenshot states
game/src/main.js       battle director: activations, actions, enemy phase
main.ts                hand-in: copies game/ + screenshots/, writes dossier.json
serve.ts               local static server
vendor/makefun-game.ts make.fun dossier library (kit copy, unchanged)
screenshots/           4 renders of the game (1280x720)
shots.json             how each screenshot was staged
```

## Hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

writes `out/game/`, `out/screenshots/` and `out/dossier.json` under the
scorer's caps (dossier text 160 KiB, at most 4 screenshots of 256 KiB).

## License

MIT — see `LICENSE`.
