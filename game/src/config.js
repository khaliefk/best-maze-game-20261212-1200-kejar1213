// BLOOMPATH tuning: view size, the five mazes, speeds, scoring and the bright garden palette.
// Everything the other files need to agree on lives here, so a level is one row to retune.

export const VIEW = { width: 1280, height: 800 };
export const HUD_HEIGHT = 74;
export const MAZE_BOX = { x: 18, y: 92, width: 892, height: 636 };
export const PANEL_BOX = { x: 926, y: 92, width: 336, height: 690 };

export const STEP = 1 / 60;
export const GATE_PERIOD = 10; // seconds between pink/violet gate flips
export const GATE_WARN = 1.2; // seconds of blinking before a flip
export const PLAYER_SPEED = 5.4; // tiles per second
export const PLAYER_RADIUS = 0.32; // tiles, for wall collision
export const START_HEARTS = 3;
export const HURT_TIME_PENALTY = 5; // seconds a beetle bite costs, on top of a heart
export const INVULN_SECONDS = 2.5;

export const SCORE = { star: 100, key: 250, portal: 25, levelClear: 500, secondLeft: 10, heartLeft: 150 };

// Five mazes, each harder for a stated reason: bigger grid, more and faster beetles,
// more flipping gates, less slack on the clock.
export const LEVELS = [
  { name: 'First Hedge', cols: 13, rows: 10, beetles: 1, beetleSpeed: 1.9, gates: 2, stars: 5, portals: false, time: 80 },
  { name: 'Pink Gates', cols: 15, rows: 11, beetles: 2, beetleSpeed: 2.1, gates: 4, stars: 6, portals: true, time: 95 },
  { name: 'Beetle Rows', cols: 16, rows: 12, beetles: 3, beetleSpeed: 2.4, gates: 5, stars: 7, portals: true, time: 105 },
  { name: 'Violet Hour', cols: 18, rows: 13, beetles: 4, beetleSpeed: 2.6, gates: 7, stars: 8, portals: true, time: 115 },
  { name: 'The Grand Hedge', cols: 19, rows: 14, beetles: 5, beetleSpeed: 2.8, gates: 8, stars: 9, portals: true, time: 125 },
];

export const COLORS = {
  grass: '#7ec850',
  grassDark: '#63ad3c',
  floorA: '#fff6dd',
  floorB: '#fdeed0',
  hedge: '#147a5e',
  hedgeTop: '#1d9e78',
  hedgeLeaf: '#35c48d',
  ink: '#17352b',
  panel: '#fffdf4',
  player: '#ff7a1a',
  playerDark: '#d65400',
  exit: '#16b364',
  exitDark: '#0b7a43',
  gold: '#ffb400',
  goldDark: '#c47f00',
  gatePink: '#ff3d8a',
  gateViolet: '#7c3aed',
  beetle: '#b91c4d',
  beetleDark: '#7f1233',
  portal: '#00a8cc',
  heart: '#ff3355',
  trail: '#ff8fb8',
};

export const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';
export const BEST_KEY = 'bloompath-best-score';
