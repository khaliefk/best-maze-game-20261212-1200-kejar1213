// The run itself: player, beetles, flipping gates, key, stars, portals, clock and score.
// Pure simulation with no DOM, so screenshot scenes and headless tests can play it forward.
// Positions are in tile units; a tile (x, y) spans [x, x+1) by [y, y+1), centre at +0.5.

import {
  GATE_PERIOD, HURT_TIME_PENALTY, INVULN_SECONDS, LEVELS, PLAYER_RADIUS,
  PLAYER_SPEED, SCORE, START_HEARTS,
} from './config.js';
import {
  bfsDistances, bfsPath, farthestTile, floorNeighbours, generateMaze,
  isWall, pickSpreadTiles, tileIndex,
} from './maze.js';
import { makeRng, randInt, shuffled } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

// Event bits returned by update(), so main can play the right sound and announce changes.
export const EV_STAR = 1;
export const EV_KEY = 2;
export const EV_PORTAL = 4;
export const EV_HURT = 8;
export const EV_GATE_FLIP = 16;
export const EV_CLEAR = 32;
export const EV_OVER = 64;
export const EV_LOCKED = 128;

const centre = (tile) => ({ x: tile.x + 0.5, y: tile.y + 0.5 });
const tileOf = (pos) => ({ x: Math.floor(pos.x), y: Math.floor(pos.y) });

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.screen = SCREEN_TITLE;
    this.levelIndex = 0;
    this.score = 0;
    this.totalSteps = 0;
    this.totalStars = 0;
    this.totalTime = 0;
    this.hearts = START_HEARTS;
    this.message = '';
    this.messageUntil = 0;
    this.clock = 0; // seconds since boot, for animation only
    this.loadLevel(0, true);
  }

  /** Fresh run from level 1. */
  startRun() {
    this.levelIndex = 0;
    this.score = 0;
    this.totalSteps = 0;
    this.totalStars = 0;
    this.totalTime = 0;
    this.hearts = START_HEARTS;
    this.loadLevel(0, false);
    this.screen = SCREEN_PLAY;
  }

  /** Build level `index`. `preview` keeps it as the title backdrop without starting the clock. */
  loadLevel(index, preview = false) {
    const spec = LEVELS[index];
    this.spec = spec;
    this.levelIndex = index;
    const rng = makeRng(this.seed * 100003 + index * 7919 + 17);
    this.rng = rng;
    this.maze = generateMaze(spec.cols, spec.rows, rng);

    this.startTile = { x: 1, y: 1 };
    this.exitTile = farthestTile(this.maze, this.startTile);
    const avoid = new Set([tileIndex(this.maze, this.startTile.x, this.startTile.y),
      tileIndex(this.maze, this.exitTile.x, this.exitTile.y)]);

    // The key sits far from both start and exit, so the route bends.
    const keySpots = pickSpreadTiles(this.maze, rng, this.startTile, 6, { minDist: 10, spacing: 4, avoid });
    const exitDist = bfsDistances(this.maze, this.exitTile);
    keySpots.sort((a, b) => exitDist[tileIndex(this.maze, b.x, b.y)] - exitDist[tileIndex(this.maze, a.x, a.y)]);
    this.keyTile = keySpots[0] || { x: 1, y: this.maze.height - 2 };
    avoid.add(tileIndex(this.maze, this.keyTile.x, this.keyTile.y));

    this.stars = pickSpreadTiles(this.maze, rng, this.startTile, spec.stars, { minDist: 5, spacing: 5, avoid })
      .map((tile) => ({ ...tile, taken: false }));
    for (const star of this.stars) avoid.add(tileIndex(this.maze, star.x, star.y));

    // Gates stand on corridor tiles with a way around, alternating pink and violet.
    // Pink shut means violet open and the other way round; both flip together.
    const gateSpots = pickSpreadTiles(this.maze, rng, this.startTile, spec.gates * 3, { minDist: 7, spacing: 6, avoid })
      .filter((tile) => floorNeighbours(this.maze, tile.x, tile.y).length >= 2);
    this.gates = gateSpots.slice(0, spec.gates).map((tile, i) => ({
      x: tile.x, y: tile.y, pink: i % 2 === 0,
    }));
    for (const gate of this.gates) avoid.add(tileIndex(this.maze, gate.x, gate.y));
    this.pinkOpen = true;
    this.gateTimer = GATE_PERIOD;

    this.portals = [];
    if (spec.portals) {
      const spots = pickSpreadTiles(this.maze, rng, this.startTile, 2, { minDist: 9, spacing: 14, avoid });
      if (spots.length === 2) this.portals = spots;
      for (const portal of this.portals) avoid.add(tileIndex(this.maze, portal.x, portal.y));
    }

    for (const guard of [this.keyTile, this.exitTile]) {
      for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
        avoid.add(tileIndex(this.maze, guard.x + d.x, guard.y + d.y));
      }
    }
    const beetleSpots = pickSpreadTiles(this.maze, rng, this.startTile, spec.beetles, { minDist: 12, spacing: 7, avoid });
    this.beetles = beetleSpots.map((tile) => ({
      pos: centre(tile), tile: { ...tile }, next: null, dir: { x: 1, y: 0 }, wobble: rng() * 6.28,
    }));

    this.player = { pos: centre(this.startTile), dir: { x: 1, y: 0 }, moving: false, invuln: 0 };
    this.hasKey = false;
    this.starsGot = 0;
    this.steps = 0;
    this.timeLeft = spec.time;
    this.levelTime = 0;
    this.portalCooldown = 0;
    this.lockedCooldown = 0;
    this.autoPath = null; // click-to-walk route, list of tiles
    this.visited = new Set([tileIndex(this.maze, this.startTile.x, this.startTile.y)]);
    this.exploredCount = 1;
    this.floorCount = 0;
    for (const tile of this.maze.tiles) if (tile === 0) this.floorCount += 1;
    this.message = preview ? '' : `Level ${index + 1}: ${spec.name}. Get the gold key!`;
    this.messageUntil = this.clock + 3.2;
    this.overReason = '';
    this.lastClear = null;
    // Snapshot run totals at the maze door: retrying restores them, so a level
    // cannot be farmed for stars by dying on purpose.
    this.levelStartTotals = {
      score: this.score, totalSteps: this.totalSteps,
      totalStars: this.totalStars, totalTime: this.totalTime,
    };
  }

  get levelNumber() { return this.levelIndex + 1; }
  get exploredPct() { return Math.round((100 * this.exploredCount) / Math.max(1, this.floorCount)); }

  gateIsOpen(gate) { return gate.pink === this.pinkOpen; }

  /** Tile indexes of shut gates, for pathfinding. */
  shutGateSet() {
    const shut = new Set();
    for (const gate of this.gates) {
      if (!this.gateIsOpen(gate)) shut.add(tileIndex(this.maze, gate.x, gate.y));
    }
    return shut;
  }

  isSolidTile(x, y) {
    if (isWall(this.maze, x, y)) return true;
    for (const gate of this.gates) {
      if (gate.x === x && gate.y === y && !this.gateIsOpen(gate)) return true;
    }
    return false;
  }

  /** Click-to-walk: route to a tile, avoiding shut gates. Returns true when a route exists. */
  setAutoTarget(tile) {
    if (isWall(this.maze, tile.x, tile.y)) return false;
    const path = bfsPath(this.maze, tileOf(this.player.pos), tile, this.shutGateSet());
    if (!path || path.length < 2) return false;
    this.autoPath = path.slice(1);
    return true;
  }

  clearAuto() { this.autoPath = null; }

  /** Advance one fixed step. `input` is {x, y} in -1..1. Returns event bits. */
  update(dt, input) {
    this.clock += dt;
    if (this.screen !== SCREEN_PLAY) return 0;
    let events = 0;
    this.levelTime += dt;
    this.totalTime += dt;
    this.timeLeft -= dt;
    if (this.player.invuln > 0) this.player.invuln -= dt;
    if (this.portalCooldown > 0) this.portalCooldown -= dt;
    if (this.lockedCooldown > 0) this.lockedCooldown -= dt;

    events |= this.updateGates(dt);
    events |= this.movePlayer(dt, input);
    events |= this.updateBeetles(dt);
    events |= this.checkPickups();

    if (this.screen === SCREEN_PLAY && this.timeLeft <= 0) {
      this.timeLeft = 0;
      events |= this.gameOver('TIME UP!');
    }
    return events;
  }

  updateGates(dt) {
    this.gateTimer -= dt;
    if (this.gateTimer > 0) return 0;
    // A gate never shuts on the player or a beetle: hold the flip until the tile is clear.
    const occupied = this.gates.some((gate) => {
      const willShut = gate.pink === !this.pinkOpen ? false : true;
      if (!willShut) return false;
      const pt = tileOf(this.player.pos);
      if (pt.x === gate.x && pt.y === gate.y) return true;
      return this.beetles.some((b) => {
        const bt = tileOf(b.pos);
        return bt.x === gate.x && bt.y === gate.y;
      });
    });
    if (occupied) {
      this.gateTimer = 0.15;
      return 0;
    }
    this.pinkOpen = !this.pinkOpen;
    this.gateTimer = GATE_PERIOD;
    if (this.autoPath && this.autoPath.length > 0) {
      const goal = this.autoPath[this.autoPath.length - 1];
      const path = bfsPath(this.maze, tileOf(this.player.pos), goal, this.shutGateSet());
      this.autoPath = path && path.length > 1 ? path.slice(1) : null;
    }
    return EV_GATE_FLIP;
  }

  movePlayer(dt, input) {
    let want = { x: input.x, y: input.y };
    if (want.x !== 0 || want.y !== 0) {
      this.autoPath = null;
    } else if (this.autoPath && this.autoPath.length > 0) {
      const target = centre(this.autoPath[0]);
      const dx = target.x - this.player.pos.x;
      const dy = target.y - this.player.pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.07) {
        this.autoPath.shift();
      } else {
        want = { x: dx / dist, y: dy / dist };
      }
    }
    this.player.moving = want.x !== 0 || want.y !== 0;
    if (!this.player.moving) return 0;
    const wantLen = Math.hypot(want.x, want.y);
    if (wantLen > 1) want = { x: want.x / wantLen, y: want.y / wantLen };
    this.player.dir = { x: want.x, y: want.y };
    const before = tileOf(this.player.pos);
    this.moveWithCollision(want.x * PLAYER_SPEED * dt, want.y * PLAYER_SPEED * dt);
    const after = tileOf(this.player.pos);
    if (after.x !== before.x || after.y !== before.y) {
      this.steps += 1;
      this.totalSteps += 1;
      const idx = tileIndex(this.maze, after.x, after.y);
      if (!this.visited.has(idx)) {
        this.visited.add(idx);
        this.exploredCount += 1;
      }
    }
    return 0;
  }

  /**
   * Move, then push the player circle out of any hedge or shut gate it overlaps.
   * Radial push-out (not an axis clamp) lets corners slide instead of snagging:
   * brushing a hedge corner deflects you around it, which is how the maze should feel.
   */
  moveWithCollision(dx, dy) {
    const pos = this.player.pos;
    const r = PLAYER_RADIUS;
    pos.x += dx;
    pos.y += dy;
    for (let pass = 0; pass < 3; pass += 1) {
      let pushed = false;
      const minTx = Math.floor(pos.x - r);
      const maxTx = Math.floor(pos.x + r);
      const minTy = Math.floor(pos.y - r);
      const maxTy = Math.floor(pos.y + r);
      for (let ty = minTy; ty <= maxTy; ty += 1) {
        for (let tx = minTx; tx <= maxTx; tx += 1) {
          if (!this.isSolidTile(tx, ty)) continue;
          const nearX = Math.max(tx, Math.min(pos.x, tx + 1));
          const nearY = Math.max(ty, Math.min(pos.y, ty + 1));
          const ddx = pos.x - nearX;
          const ddy = pos.y - nearY;
          const distSq = ddx * ddx + ddy * ddy;
          if (distSq >= r * r) continue;
          if (distSq > 1e-9) {
            const dist = Math.sqrt(distSq);
            pos.x = nearX + (ddx / dist) * (r + 0.001);
            pos.y = nearY + (ddy / dist) * (r + 0.001);
          } else {
            // Centre inside the tile (a gate shut nearby): leave by the nearest face.
            const faces = [
              { d: pos.x - tx, x: tx - r - 0.001, y: pos.y },
              { d: tx + 1 - pos.x, x: tx + 1 + r + 0.001, y: pos.y },
              { d: pos.y - ty, x: pos.x, y: ty - r - 0.001 },
              { d: ty + 1 - pos.y, x: pos.x, y: ty + 1 + r + 0.001 },
            ].sort((a, b) => a.d - b.d);
            pos.x = faces[0].x;
            pos.y = faces[0].y;
          }
          pushed = true;
        }
      }
      if (!pushed) break;
    }
  }

  updateBeetles(dt) {
    let events = 0;
    const playerTile = tileOf(this.player.pos);
    const distToPlayer = bfsDistances(this.maze, playerTile, this.shutGateSet());
    for (const beetle of this.beetles) {
      beetle.wobble += dt * 9;
      if (!beetle.next) beetle.next = this.chooseBeetleStep(beetle, distToPlayer);
      if (beetle.next) {
        const target = centre(beetle.next);
        const dx = target.x - beetle.pos.x;
        const dy = target.y - beetle.pos.y;
        const dist = Math.hypot(dx, dy);
        const move = this.spec.beetleSpeed * dt;
        if (dist <= move) {
          beetle.pos = target;
          beetle.tile = { ...beetle.next };
          beetle.next = null;
        } else {
          beetle.pos.x += (dx / dist) * move;
          beetle.pos.y += (dy / dist) * move;
          beetle.dir = { x: dx / dist, y: dy / dist };
        }
      }
      const dx = beetle.pos.x - this.player.pos.x;
      const dy = beetle.pos.y - this.player.pos.y;
      if (dx * dx + dy * dy < 0.42 * 0.42 && this.player.invuln <= 0 && this.screen === SCREEN_PLAY) {
        events |= this.hurtPlayer(beetle);
      }
    }
    return events;
  }

  /** Beetles hunt when the player is within earshot, otherwise patrol without doubling back. */
  chooseBeetleStep(beetle, distToPlayer) {
    const options = floorNeighbours(this.maze, beetle.tile.x, beetle.tile.y)
      .filter((tile) => !this.isSolidTile(tile.x, tile.y));
    if (options.length === 0) return null;
    const here = distToPlayer[tileIndex(this.maze, beetle.tile.x, beetle.tile.y)];
    if (here !== -1 && here <= 7) {
      let best = null;
      let bestDist = Infinity;
      for (const option of shuffled(this.rng, options)) {
        const d = distToPlayer[tileIndex(this.maze, option.x, option.y)];
        if (d !== -1 && d < bestDist) {
          bestDist = d;
          best = option;
        }
      }
      if (best) return best;
    }
    const forward = options.filter((tile) => !(tile.x === beetle.tile.x - beetle.dir.x && tile.y === beetle.tile.y - beetle.dir.y));
    const pool = forward.length > 0 ? forward : options;
    return pool[randInt(this.rng, pool.length)];
  }

  hurtPlayer(beetle) {
    this.hearts -= 1;
    this.timeLeft = Math.max(0, this.timeLeft - HURT_TIME_PENALTY);
    this.player.invuln = INVULN_SECONDS;
    this.autoPath = null;
    // Knock the player away from the beetle, tile by tile until the spot is open.
    const dx = this.player.pos.x - beetle.pos.x;
    const dy = this.player.pos.y - beetle.pos.y;
    const len = Math.hypot(dx, dy) || 1;
    for (const push of [1.1, 0.8, 0.5, 0.25]) {
      const nx = this.player.pos.x + (dx / len) * push;
      const ny = this.player.pos.y + (dy / len) * push;
      if (!this.isSolidTile(Math.floor(nx), Math.floor(ny))) {
        this.player.pos = { x: nx, y: ny };
        break;
      }
    }
    this.say(this.hearts > 0 ? `Beetle bite! -1 heart, -${HURT_TIME_PENALTY}s` : 'Caught by a beetle!');
    if (this.hearts <= 0) return EV_HURT | this.gameOver('CAUGHT!');
    return EV_HURT;
  }

  checkPickups() {
    let events = 0;
    const tile = tileOf(this.player.pos);
    for (const star of this.stars) {
      if (!star.taken && star.x === tile.x && star.y === tile.y) {
        star.taken = true;
        this.starsGot += 1;
        this.totalStars += 1;
        this.score += SCORE.star;
        events |= EV_STAR;
        this.say(`Star! ${this.starsGot}/${this.stars.length}  +${SCORE.star}`);
      }
    }
    if (!this.hasKey && tile.x === this.keyTile.x && tile.y === this.keyTile.y) {
      this.hasKey = true;
      this.score += SCORE.key;
      events |= EV_KEY;
      this.say('Got the gold key! Now reach the EXIT flag.');
    }
    if (this.portalCooldown <= 0 && this.portals.length === 2) {
      const at = this.portals.findIndex((p) => p.x === tile.x && p.y === tile.y);
      if (at !== -1) {
        const other = this.portals[1 - at];
        this.player.pos = centre(other);
        this.portalCooldown = 1.2;
        this.autoPath = null;
        this.score += SCORE.portal;
        events |= EV_PORTAL;
        this.say('Portal! The hedge folds you across the maze.');
      }
    }
    if (tile.x === this.exitTile.x && tile.y === this.exitTile.y && this.screen === SCREEN_PLAY) {
      if (this.hasKey) {
        events |= this.clearLevel();
      } else if (this.lockedCooldown <= 0) {
        this.lockedCooldown = 2.5;
        events |= EV_LOCKED;
        this.say('LOCKED. The gold key opens this gate.');
      }
    }
    return events;
  }

  clearLevel() {
    const timeBonus = Math.ceil(this.timeLeft) * SCORE.secondLeft;
    const gained = SCORE.levelClear + timeBonus;
    this.score += gained;
    this.lastClear = {
      level: this.levelNumber,
      name: this.spec.name,
      time: this.levelTime,
      steps: this.steps,
      stars: this.starsGot,
      starsTotal: this.stars.length,
      timeBonus,
      gained,
    };
    if (this.levelIndex >= LEVELS.length - 1) {
      this.score += this.hearts * SCORE.heartLeft;
      this.screen = SCREEN_WIN;
    } else {
      this.screen = SCREEN_CLEAR;
    }
    return EV_CLEAR;
  }

  /** From the clear screen into the next maze, hearts restored. */
  nextLevel() {
    if (this.screen !== SCREEN_CLEAR) return;
    this.hearts = START_HEARTS;
    this.loadLevel(this.levelIndex + 1, false);
    this.screen = SCREEN_PLAY;
  }

  gameOver(reason) {
    this.overReason = reason;
    this.screen = SCREEN_OVER;
    return EV_OVER;
  }

  /** Retry the current maze after a loss, keeping only what earlier levels earned. */
  retryLevel() {
    const totals = this.levelStartTotals;
    if (totals) {
      this.score = totals.score;
      this.totalSteps = totals.totalSteps;
      this.totalStars = totals.totalStars;
      this.totalTime = totals.totalTime;
    }
    this.hearts = START_HEARTS;
    this.loadLevel(this.levelIndex, false);
    this.screen = SCREEN_PLAY;
  }

  say(text) {
    this.message = text;
    this.messageUntil = this.clock + 2.8;
  }

  /** Letter grade for a finished run, from score against a strong-run yardstick. */
  grade() {
    if (this.score >= 8500) return 'S';
    if (this.score >= 7200) return 'A';
    if (this.score >= 5800) return 'B';
    if (this.score >= 4200) return 'C';
    return 'D';
  }
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
