// Boot and the one loop: fixed 1/60 s simulation steps, paint every animation frame.
// Screens: title, play, paused, level clear, game over, win. ?seed=N fixes the mazes;
// ?shot=cover|title|deep|end stages a screenshot scene and sets window.__shotReady.

import { SoundBank } from './audio.js';
import { BEST_KEY, STEP, VIEW } from './config.js';
import { Input } from './input.js';
import { drawGame, mazeLayout } from './render.js';
import { stageShot } from './shots.js';
import {
  EV_CLEAR, EV_GATE_FLIP, EV_HURT, EV_KEY, EV_LOCKED, EV_OVER, EV_PORTAL, EV_STAR,
  SCREEN_CLEAR, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, World,
} from './world.js';

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

let best = 0;
try {
  best = Number.parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0;
} catch {
  best = 0;
}

const sound = new SoundBank();
let world = shot ? stageShot(shot, seed) : new World(seed);

function announce(text) {
  status.textContent = text;
}

function saveBest() {
  if (world.score <= best) return;
  best = world.score;
  try {
    window.localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // Private mode: the score simply does not persist.
  }
}

function playEvents(events) {
  if (!events) return;
  if (events & EV_STAR) sound.star();
  if (events & EV_KEY) sound.key();
  if (events & EV_PORTAL) sound.portal();
  if (events & EV_HURT) sound.hurt();
  if (events & EV_GATE_FLIP) sound.gateFlip();
  if (events & EV_LOCKED) sound.locked();
  if (events & EV_CLEAR) {
    sound.clear();
    saveBest();
    announce(world.screen === SCREEN_WIN
      ? `You bloomed out! Final score ${world.score}, grade ${world.grade()}.`
      : `Level clear. Score ${world.score}. Press Enter for the next maze.`);
  }
  if (events & EV_OVER) {
    sound.over();
    saveBest();
    announce(`${world.overReason} Score ${world.score}. Press R to retry the level.`);
  }
}

function confirm() {
  sound.ensureStarted();
  if (world.screen === SCREEN_TITLE || world.screen === SCREEN_WIN) {
    world.startRun();
    sound.start();
    announce('Level 1. Grab the gold key, then reach the exit flag.');
  } else if (world.screen === SCREEN_CLEAR) {
    world.nextLevel();
    sound.start();
    announce(`Level ${world.levelNumber}: ${world.spec.name}.`);
  } else if (world.screen === SCREEN_OVER) {
    world.retryLevel();
    sound.start();
  } else if (world.screen === SCREEN_PAUSED) {
    world.screen = SCREEN_PLAY;
  }
}

function onAction(action) {
  if (action === 'confirm') confirm();
  else if (action === 'pause') {
    if (world.screen === SCREEN_PLAY) world.screen = SCREEN_PAUSED;
    else if (world.screen === SCREEN_PAUSED) world.screen = SCREEN_PLAY;
  } else if (action === 'restart') {
    sound.ensureStarted();
    if (world.screen === SCREEN_OVER) world.retryLevel();
    else if (world.screen === SCREEN_PLAY || world.screen === SCREEN_PAUSED) world.retryLevel();
  } else if (action === 'mute') {
    sound.ensureStarted();
    announce(sound.toggleMute() ? 'Sound off.' : 'Sound on.');
  }
}

function onClick(x, y) {
  sound.ensureStarted();
  if (world.screen !== SCREEN_PLAY) {
    confirm();
    return;
  }
  const layout = mazeLayout(world);
  const tileX = Math.floor((x - layout.ox) / layout.tile);
  const tileY = Math.floor((y - layout.oy) / layout.tile);
  if (tileX >= 0 && tileY >= 0 && tileX < world.maze.width && tileY < world.maze.height) {
    if (world.setAutoTarget({ x: tileX, y: tileY })) {
      announce('Walking there. Any arrow key takes over.');
    }
  }
}

const input = new Input(canvas, VIEW, onAction, onClick);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = Math.round(VIEW.width * scale * (window.devicePixelRatio || 1));
  canvas.height = Math.round(VIEW.height * scale * (window.devicePixelRatio || 1));
  canvas.style.width = `${Math.round(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.round(VIEW.height * scale)}px`;
  canvas.style.left = `${Math.round((window.innerWidth - VIEW.width * scale) / 2)}px`;
  canvas.style.top = `${Math.round((window.innerHeight - VIEW.height * scale) / 2)}px`;
  canvas.style.position = 'fixed';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function paint() {
  ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
  drawGame(ctx, world, best);
}

if (shot) {
  // One still frame, painted twice so fonts and shadows settle before the capture.
  paint();
  requestAnimationFrame(() => {
    paint();
    window.__shotReady = true;
  });
} else {
  let last = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    accumulator += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (accumulator >= STEP) {
      playEvents(world.update(STEP, input.vector()));
      accumulator -= STEP;
    }
    paint();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
