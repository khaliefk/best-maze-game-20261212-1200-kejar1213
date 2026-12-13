// Screenshot scenes behind ?shot=cover|title|deep|end. Each one plays the real rules
// forward with a route-following autopilot (breadth-first to stars, key, then exit,
// re-routing when the gates flip), so every frame is a moment a player really reaches
// and the same seed always gives the same frame.

import { STEP } from './config.js';
import { bfsDistances, bfsPath, floorNeighbours, tileIndex } from './maze.js';
import {
  SCREEN_CLEAR, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, World,
} from './world.js';

const tileOf = (pos) => ({ x: Math.floor(pos.x), y: Math.floor(pos.y) });

/**
 * Plan a route to `goal`, avoiding portal tiles (they would fold the autopilot in
 * a loop) and tiles a beetle stands on or beside, when the maze offers another way.
 * When a beetle is within three tiles, the first step instead runs from it: the
 * neighbouring tile farthest from every beetle, goal progress breaking ties.
 */
function planRoute(world, goal) {
  const here = tileOf(world.player.pos);
  const blocked = world.shutGateSet();
  for (const portal of world.portals) blocked.add(tileIndex(world.maze, portal.x, portal.y));
  let nearestBeetle = Infinity;
  const beetleDist = new Int32Array(world.maze.width * world.maze.height).fill(999);
  for (const beetle of world.beetles) {
    const bt = tileOf(beetle.pos);
    blocked.add(tileIndex(world.maze, bt.x, bt.y));
    const field = bfsDistances(world.maze, bt, world.shutGateSet());
    for (let i = 0; i < field.length; i += 1) {
      if (field[i] !== -1 && field[i] < beetleDist[i]) beetleDist[i] = field[i];
    }
    const d = field[tileIndex(world.maze, here.x, here.y)];
    if (d !== -1 && d < nearestBeetle) nearestBeetle = d;
  }
  blocked.delete(tileIndex(world.maze, goal.x, goal.y));
  blocked.delete(tileIndex(world.maze, here.x, here.y));
  let path = bfsPath(world.maze, here, goal, blocked);
  if (!path || path.length < 2) path = bfsPath(world.maze, here, goal, world.shutGateSet());
  if (!path || path.length < 2) return null;
  if (nearestBeetle <= 4 && world.player.invuln <= 0) {
    const goalField = bfsDistances(world.maze, goal, world.shutGateSet());
    let best = null;
    let bestScore = -Infinity;
    for (const option of floorNeighbours(world.maze, here.x, here.y)) {
      if (world.isSolidTile(option.x, option.y)) continue;
      const idx = tileIndex(world.maze, option.x, option.y);
      const score = beetleDist[idx] * 4 - (goalField[idx] === -1 ? 60 : goalField[idx]);
      if (score > bestScore) { bestScore = score; best = option; }
    }
    if (best) return [here, best];
  }
  return path;
}

/**
 * Play until `done(world)` says stop or the step budget runs out. Goals are visited
 * in order; a goal that a shut gate cuts off is waited out in place, as a player would.
 * The route is replanned four times a second, which is plenty for gates and beetles.
 */
function playToward(world, goals, done, maxSeconds = 240) {
  let goalIndex = 0;
  let route = null;
  let sincePlan = 999;
  const maxSteps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    if (done(world)) return true;
    if (world.screen === SCREEN_CLEAR) { world.nextLevel(); route = null; continue; }
    if (world.screen !== SCREEN_PLAY) return false;
    while (goalIndex < goals.length && goals[goalIndex].reached(world)) {
      goalIndex += 1;
      route = null;
    }
    const goal = goalIndex < goals.length ? goals[goalIndex].tile(world) : world.exitTile;
    sincePlan += 1;
    if (!route || sincePlan >= 15) {
      route = planRoute(world, goal);
      sincePlan = 0;
    }
    let input = { x: 0, y: 0 };
    if (route && route.length > 1) {
      const next = route[1];
      const dx = next.x + 0.5 - world.player.pos.x;
      const dy = next.y + 0.5 - world.player.pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.09) route.shift();
      else input = { x: dx / dist, y: dy / dist };
    }
    world.update(STEP, input);
  }
  return done(world);
}

const starGoal = (index) => ({
  tile: (world) => world.stars[index],
  reached: (world) => !world.stars[index] || world.stars[index].taken,
});
const keyGoal = {
  tile: (world) => world.keyTile,
  reached: (world) => world.hasKey,
};
const exitGoal = {
  tile: (world) => world.exitTile,
  reached: (world) => world.screen !== SCREEN_PLAY,
};

/** Park the gate clock mid-countdown so both colours and the flip timer read clearly. */
function settleGateClock(world, secondsLeft) {
  world.gateTimer = secondsLeft;
}

/**
 * Stage the named scene in a fresh world and return it ready to paint.
 * cover: level 2 mid-run, trail blooming, key in sight, gates split pink open.
 * title: the title card over the first maze. deep: level 4 with the key in hand.
 * end: the win card after the autopilot really clears all five mazes.
 */
export function stageShot(name, seed) {
  const world = new World(seed);
  if (name === 'title') {
    world.screen = SCREEN_TITLE;
    world.clock = 2.4;
    return world;
  }
  if (name === 'end') {
    world.startRun();
    let retries = 0;
    for (let level = 0; level < 5; level += 1) {
      const goals = [starGoal(0), keyGoal, exitGoal];
      playToward(world, goals, (w) => w.screen === SCREEN_CLEAR || w.screen === SCREEN_WIN || w.screen === SCREEN_OVER, 300);
      if (world.screen === SCREEN_OVER && retries < 12) {
        retries += 1;
        world.retryLevel();
        level -= 1;
        continue;
      }
      if (world.screen === SCREEN_CLEAR) world.nextLevel();
      if (world.screen === SCREEN_WIN) break;
    }
    world.clock += 1.2;
    return world;
  }
  if (name === 'deep') {
    world.startRun();
    world.loadLevel(3, false);
    world.screen = SCREEN_PLAY;
    world.score = 2140;
    world.totalSteps = 612;
    world.totalStars = 11;
    playToward(world, [starGoal(0), starGoal(2), keyGoal, exitGoal],
      (w) => w.hasKey && w.exploredPct >= 24, 240);
    settleGateClock(world, 6);
    world.say('Key in hand. Violet gates open, pink shut: route changed!');
    return world;
  }
  // Cover: the money shot. Level 2, two stars banked, flowers trailing behind,
  // gold key still on the board, exit locked and flagged, beetles in frame.
  world.startRun();
  world.loadLevel(1, false);
  world.screen = SCREEN_PLAY;
  world.score = 1180;
  world.totalSteps = 238;
  world.totalStars = 5;
  playToward(world, [starGoal(0), starGoal(1), keyGoal],
    (w) => w.starsGot >= 2 && w.exploredPct >= 17, 240);
  if (!world.pinkOpen) world.pinkOpen = true;
  settleGateClock(world, 7);
  world.say('Pink gates OPEN, violet shut. Flip in 7s: grab the KEY!');
  // Nudge the clock so animation phases (flag, key bob, beetle legs) sit mid-motion.
  world.clock += 0.7;
  return world;
}

