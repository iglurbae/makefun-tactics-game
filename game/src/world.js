// Lumenfall Wardens — the world: six warden classes, the Ashen Tide enemy
// roster, and a five-mission campaign across a lighthouse archipelago.
// Every name, class and map here is original to this game.

// ------------------------------------------------------------------ classes
// hp/atk/def/spd/mov, weapon range band [rmin, rmax], one signature ability
// with a cooldown measured in that unit's own activations.
export const WARDENS = [
  {
    id: 'kael', name: 'Kael', title: 'Tideblade', cls: 'tideblade',
    hp: 30, atk: 11, def: 5, spd: 8, mov: 5, rmin: 1, rmax: 1, crit: 10,
    color: '#2ec4b6', accent: '#bff3ec', skin: '#e8b08a', hair: '#243b4a',
    blurb: 'Duelist of the Gullwatch. Fast feet, faster riposte.',
    ability: { id: 'riptide', name: 'Riptide Slash', cd: 3, kind: 'strike',
      desc: 'Strike an adjacent foe for ATK+4 and shove it one tile.' },
  },
  {
    id: 'sera', name: 'Sera', title: 'Gullshot', cls: 'gullshot',
    hp: 24, atk: 10, def: 3, spd: 9, mov: 5, rmin: 2, rmax: 3, crit: 15,
    color: '#7cc24a', accent: '#e6f5c8', skin: '#c98a5e', hair: '#5a3418',
    blurb: 'Longbow of the high roost. Deadly from the treeline.',
    ability: { id: 'volley', name: 'Piercing Volley', cd: 3, kind: 'strike',
      desc: 'Shoot one foe up to 4 tiles away, ignoring cover.' },
  },
  {
    id: 'bram', name: 'Bram', title: 'Bulwark', cls: 'bulwark',
    hp: 42, atk: 9, def: 9, spd: 4, mov: 4, rmin: 1, rmax: 1, crit: 5,
    color: '#e8b34b', accent: '#fff0c8', skin: '#a96b42', hair: '#1c1c22',
    blurb: 'A walking harbour wall. The line holds where Bram stands.',
    ability: { id: 'aegis', name: 'Aegis Wall', cd: 4, kind: 'instant',
      desc: 'Bram and adjacent allies gain an 8-point shield.' },
  },
  {
    id: 'iona', name: 'Iona', title: 'Stormcaller', cls: 'stormcaller',
    hp: 22, atk: 12, def: 2, spd: 6, mov: 4, rmin: 1, rmax: 2, crit: 10,
    color: '#8e6fe8', accent: '#e4dbff', skin: '#f0c8a8', hair: '#e8e4da',
    blurb: 'Reads the weather like a letter. Answers with lightning.',
    ability: { id: 'tempest', name: 'Tempest Bloom', cd: 4, kind: 'area',
      desc: 'Lightning blooms in a cross up to 3 tiles away: ATK+3 to every foe caught.' },
  },
  {
    id: 'pell', name: 'Pell', title: 'Lanternmender', cls: 'mender',
    hp: 25, atk: 6, def: 4, spd: 7, mov: 5, rmin: 1, rmax: 2, crit: 0,
    color: '#f2e3a1', accent: '#fffbe8', skin: '#8a5a3a', hair: '#101014',
    blurb: 'Carries the spare flame. Nobody goes dark on Pell\u2019s watch.',
    ability: { id: 'mend', name: 'Radiant Mend', cd: 2, kind: 'heal',
      desc: 'Restore 14 HP to an ally within 2 tiles.' },
  },
  {
    id: 'nyx', name: 'Nyx', title: 'Reefscout', cls: 'reefscout',
    hp: 26, atk: 9, def: 4, spd: 11, mov: 7, rmin: 1, rmax: 1, crit: 30,
    color: '#e86a92', accent: '#ffd9e4', skin: '#d99a72', hair: '#40203a',
    blurb: 'First across every reef, last seen leaving. Crits often.',
    ability: { id: 'shadowstep', name: 'Shadowstep', cd: 3, kind: 'teleport',
      desc: 'Slip to any open tile within 4. Still act afterwards, +25% crit.' },
  },
];

// ------------------------------------------------------------- enemy roster
export const ASHEN = {
  raider: { name: 'Ash Raider', cls: 'raider', hp: 24, atk: 9, def: 4, spd: 6, mov: 5, rmin: 1, rmax: 1, crit: 5,
    color: '#b8502e', accent: '#ffb59a', skin: '#9a7a62', hair: '#2a1a12',
    blurb: 'Boarding axe, ash-grey cloak, no patience.' },
  crossbow: { name: 'Cinder Crossbow', cls: 'crossbow', hp: 20, atk: 9, def: 3, spd: 5, mov: 4, rmin: 2, rmax: 3, crit: 10,
    color: '#8a5a2e', accent: '#ffd9a8', skin: '#b08a68', hair: '#1a120c',
    blurb: 'Shoots from the smoke and steps back into it.' },
  hexer: { name: 'Ember Hexer', cls: 'hexer', hp: 19, atk: 11, def: 2, spd: 6, mov: 4, rmin: 1, rmax: 2, crit: 5,
    color: '#7a3a8a', accent: '#e8b8ff', skin: '#c9a888', hair: '#30102e',
    blurb: 'Burns a little of the sky and throws it at you.' },
  brute: { name: 'Hull Brute', cls: 'brute', hp: 40, atk: 11, def: 8, spd: 3, mov: 4, rmin: 1, rmax: 1, crit: 0,
    color: '#6e4a3a', accent: '#d8b49a', skin: '#7a5a48', hair: '#120c08',
    blurb: 'Wears a ship\u2019s hull as a breastplate.' },
  skitter: { name: 'Soot Skitter', cls: 'skitter', hp: 18, atk: 8, def: 2, spd: 10, mov: 7, rmin: 1, rmax: 1, crit: 20,
    color: '#4a4a55', accent: '#c8c8d8', skin: '#8a8a96', hair: '#0c0c10',
    blurb: 'Small, quick, and always behind you.' },
  bellkeeper: { name: 'Vesskar, the Drowned Bell', cls: 'bellkeeper', hp: 68, atk: 14, def: 7, spd: 5, mov: 4, rmin: 1, rmax: 2, crit: 10,
    color: '#3a2a4a', accent: '#e8b34b', skin: '#a8b8b0', hair: '#0e1a22', boss: true,
    blurb: 'He tolls for every light that ever went out. Every third round the bell marks a cross of doom.' },
};

export const CART = { name: 'Mira\u2019s Lantern Cart', cls: 'cart', hp: 30, atk: 0, def: 3, spd: 0, mov: 0, rmin: 0, rmax: 0, crit: 0,
  color: '#c98a3a', accent: '#ffe9b8', skin: '#c98a3a', hair: '#5a3418',
  blurb: 'A cart of spare lantern oil. Get it to the harbour gate.' };

export const BEACON = { name: 'The Beacon', cls: 'beacon', hp: 36, atk: 0, def: 4, spd: 0, mov: 0, rmin: 0, rmax: 0, crit: 0,
  color: '#d9c69a', accent: '#ffd97a', skin: '#d9c69a', hair: '#5a4a2a',
  blurb: 'If the light dies, the fleet dies with it.' };

// ------------------------------------------------------------------ missions
// Maps are 12x9. Legend in config.js TERRAIN. spawns: warden start tiles in
// roster order. foes: [type, x, y]. objective kinds: rout, seize, defend,
// escort, boss.
export const MISSIONS = [
  {
    id: 'gullwatch', name: 'I. Gullwatch Shoals', objective: 'rout', par: 6,
    objectiveText: 'Rout the Ashen landing party',
    intro: 'Ashen boats on the shoals at dawn. Six wardens, one beach, no retreat.',
    weather: 'dawn', seedSalt: 11,
    map: [
      '~~~,,..ff.hh',
      '~~,,..ff..h.',
      '~,,.rr....f.',
      ',,.rr..##...',
      ',.rr...##.f.',
      ',rr....f....',
      'rr...ff...h.',
      'r...ff..ss~~',
      'r....ss~~~~~',
    ],
    spawns: [[1, 3], [0, 5], [2, 4], [1, 6], [0, 3], [2, 6]],
    foes: [['raider', 9, 3], ['raider', 9, 5], ['crossbow', 10, 2], ['skitter', 8, 6], ['hexer', 10, 6], ['raider', 9, 4]],
  },
  {
    id: 'brine', name: 'II. Beacon of Brine', objective: 'seize', par: 7,
    objectiveText: 'Seize the beacon (end a turn on it) — or rout them',
    intro: 'The Brine beacon is dark and held. Take the light back, tile by tile.',
    weather: 'day', seedSalt: 23,
    map: [
      '..ff..~~..ff',
      '.f...~~...f.',
      '....bb....h.',
      '.h..bb..f...',
      '....rr..f.B.',
      '..f.rr....u.',
      '....rr..uu..',
      '.f..rr......',
      '..ff....ff..',
    ],
    spawns: [[0, 4], [1, 3], [1, 5], [0, 6], [0, 2], [2, 4]],
    foes: [['raider', 8, 4], ['crossbow', 10, 3], ['hexer', 9, 6], ['brute', 9, 4], ['skitter', 7, 7], ['raider', 10, 6], ['crossbow', 11, 1]],
  },
  {
    id: 'ferry', name: 'III. Lantern Ferry', objective: 'defend', par: 7,
    objectiveText: 'Defend the beacon for 7 rounds — or rout them',
    intro: 'The ferry is coming through the fog. Keep the light burning until it docks.',
    weather: 'rain', seedSalt: 37,
    map: [
      'ff....~~..ff',
      'f..h..~~....',
      '....rrbb....',
      '.f..rr......',
      '....rBrr..f.',
      '.h..rr......',
      '....rrbb....',
      'f...h.~~....',
      'ff....~~..ff',
    ],
    spawns: [[3, 3], [3, 5], [4, 3], [3, 4], [2, 4], [4, 5]],
    foes: [['raider', 9, 3], ['raider', 9, 5], ['skitter', 10, 4], ['crossbow', 11, 2], ['hexer', 11, 6], ['brute', 9, 4], ['skitter', 9, 1], ['raider', 10, 7]],
    beaconAt: [5, 4], defendRounds: 7,
  },
  {
    id: 'cart', name: 'IV. The Oil Road', objective: 'escort', par: 8,
    objectiveText: 'Escort Mira\u2019s cart to the harbour gate (east)',
    intro: 'No oil, no light. Walk the cart down the old road and keep it whole.',
    weather: 'dusk', seedSalt: 41,
    map: [
      '..ff..##..ff',
      '.f....##....',
      '....rrrrrr..',
      '.h..r....f..',
      'rrrrr..f..rX',
      '..f.r....r..',
      '....rrrrrr..',
      '.f....##..h.',
      '..ff..##..ff',
    ],
    spawns: [[1, 3], [0, 5], [2, 4], [1, 6], [0, 3], [2, 5]],
    foes: [['raider', 7, 3], ['crossbow', 9, 2], ['skitter', 8, 5], ['hexer', 10, 6], ['brute', 9, 4], ['raider', 6, 6], ['skitter', 10, 1], ['crossbow', 11, 7]],
    cartAt: [0, 4],
  },
  {
    id: 'bell', name: 'V. The Drowned Bell', objective: 'boss', par: 9,
    objectiveText: 'Defeat Vesskar, the Drowned Bell',
    intro: 'Under the storm, something tolls. End the tolling. Mind the marked cross.',
    weather: 'storm', seedSalt: 53,
    map: [
      'uu..~~..~~uu',
      'u...~~..~~.u',
      '..f.bbbb.f..',
      '.h....uu....',
      '....u.uu..h.',
      '.f....uu....',
      '..f.bbbb.f..',
      'u...~~..~~.u',
      'uu..~~..~~uu',
    ],
    spawns: [[0, 4], [1, 3], [1, 5], [0, 6], [0, 2], [2, 4]],
    foes: [['bellkeeper', 9, 4], ['hexer', 10, 2], ['hexer', 10, 6], ['brute', 8, 3], ['brute', 8, 5], ['skitter', 7, 1], ['skitter', 7, 7], ['crossbow', 11, 4]],
  },
];

export const CAMPAIGN_KEY = 'lumenfall-wardens-campaign-v1';

export function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.unlocked === 'number') return parsed;
    }
  } catch { /* storage unavailable: play session-only */ }
  return { unlocked: 0, grades: {}, totalScore: 0, victories: 0 };
}

export function saveCampaign(campaign) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(campaign)); } catch { /* session-only */ }
}
