// Painting BLOOMPATH: a bright hedge garden read at a glance. The whole maze is always
// on screen, the exit wears a flag, the side map fills in as you walk, and the top bar
// counts time, steps, stars and score in type big enough to survive a thumbnail.

import { COLORS, FONT, GATE_WARN, LEVELS, MAZE_BOX, PANEL_BOX, VIEW } from './config.js';
import { tileHash } from './random.js';
import {
  SCREEN_CLEAR, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, formatTime,
} from './world.js';

/** Where the maze sits on screen for this level: tile size and top-left corner. */
export function mazeLayout(world) {
  const tile = Math.min(MAZE_BOX.width / world.maze.width, MAZE_BOX.height / world.maze.height);
  const width = tile * world.maze.width;
  const height = tile * world.maze.height;
  return {
    tile,
    ox: MAZE_BOX.x + (MAZE_BOX.width - width) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.height - height) / 2,
    width,
    height,
  };
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function text(ctx, value, x, y, size, color, align = 'left', weight = 900) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function pill(ctx, x, y, w, h, fill) {
  ctx.save();
  ctx.shadowColor = 'rgba(23,53,43,0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

export function drawGame(ctx, world, best) {
  drawGrass(ctx);
  drawHud(ctx, world);
  const layout = mazeLayout(world);
  drawMaze(ctx, world, layout);
  drawPanel(ctx, world);
  if (world.screen === SCREEN_PLAY || world.screen === SCREEN_PAUSED) drawMessage(ctx, world, layout);
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world, best);
  else if (world.screen === SCREEN_CLEAR) drawClear(ctx, world);
  else if (world.screen === SCREEN_OVER) drawOver(ctx, world);
  else if (world.screen === SCREEN_WIN) drawWin(ctx, world, best);
  else if (world.screen === SCREEN_PAUSED) drawPaused(ctx);
}

function drawGrass(ctx) {
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = COLORS.grassDark;
  for (let x = 0; x < VIEW.width; x += 128) ctx.fillRect(x, 0, 64, VIEW.height);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = 0; i < 90; i += 1) {
    const x = tileHash(i, 7, 3) * VIEW.width;
    const y = tileHash(i, 13, 5) * VIEW.height;
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHud(ctx, world) {
  pill(ctx, 14, 12, VIEW.width - 28, 66, COLORS.panel);
  text(ctx, 'BLOOMPATH', 34, 45, 30, COLORS.hedge);
  text(ctx, `LEVEL ${world.levelNumber}/${LEVELS.length}`, 252, 32, 17, COLORS.ink, 'left', 800);
  text(ctx, world.spec.name, 252, 56, 16, '#5b7a6c', 'left', 700);

  // Clock with a draining bar; red and pulsing under fifteen seconds.
  const urgent = world.timeLeft <= 15 && world.screen === SCREEN_PLAY;
  const clockColor = urgent && Math.floor(world.clock * 2) % 2 === 0 ? '#e11d48' : COLORS.ink;
  text(ctx, 'TIME', 438, 30, 15, '#5b7a6c', 'center', 800);
  text(ctx, formatTime(world.timeLeft), 438, 56, 30, clockColor, 'center');
  rr(ctx, 382, 70, 112, 6, 3);
  ctx.fillStyle = '#e5ddc4';
  ctx.fill();
  rr(ctx, 382, 70, 112 * Math.max(0, Math.min(1, world.timeLeft / world.spec.time)), 6, 3);
  ctx.fillStyle = urgent ? '#e11d48' : COLORS.exit;
  ctx.fill();

  hudStat(ctx, 548, 'STEPS', String(world.steps));
  hudStat(ctx, 648, 'STARS', `${world.starsGot}/${world.stars.length}`, COLORS.goldDark);
  hudStat(ctx, 756, 'SCORE', String(world.score));

  // Hearts.
  for (let i = 0; i < 3; i += 1) {
    drawHeart(ctx, 852 + i * 34, 45, 15, i < world.hearts ? COLORS.heart : '#d8d2bd');
  }

  // Which gates stand open, and the countdown to the flip.
  const gx = 950;
  pill(ctx, gx, 20, 304, 50, COLORS.ink);
  const pinkOpen = world.pinkOpen;
  rr(ctx, gx + 7, 27, 104, 36, 18);
  ctx.fillStyle = pinkOpen ? COLORS.gatePink : 'rgba(255,61,138,0.28)';
  ctx.fill();
  text(ctx, pinkOpen ? 'PINK OPEN' : 'PINK SHUT', gx + 59, 46, 15, '#ffffff', 'center');
  rr(ctx, gx + 117, 27, 112, 36, 18);
  ctx.fillStyle = pinkOpen ? 'rgba(124,58,237,0.32)' : COLORS.gateViolet;
  ctx.fill();
  text(ctx, pinkOpen ? 'VIOLET SHUT' : 'VIOLET OPEN', gx + 173, 46, 14, '#ffffff', 'center');
  text(ctx, `FLIP ${Math.ceil(world.gateTimer)}s`, gx + 266, 46, 16, '#ffd166', 'center');
}

function hudStat(ctx, x, label, value, color = COLORS.ink) {
  text(ctx, label, x, 30, 15, '#5b7a6c', 'center', 800);
  text(ctx, value, x, 56, 30, color, 'center');
}

function drawHeart(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 16, size / 16);
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.bezierCurveTo(-16, 0, -11, -13, 0, -6);
  ctx.bezierCurveTo(11, -13, 16, 0, 0, 12);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawMaze(ctx, world, layout) {
  const { tile, ox, oy } = layout;
  ctx.save();
  ctx.shadowColor = 'rgba(23,53,43,0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  rr(ctx, ox - 10, oy - 10, layout.width + 20, layout.height + 20, 22);
  ctx.fillStyle = '#f7e8bd';
  ctx.fill();
  ctx.restore();

  const maze = world.maze;
  for (let y = 0; y < maze.height; y += 1) {
    for (let x = 0; x < maze.width; x += 1) {
      const px = ox + x * tile;
      const py = oy + y * tile;
      if (maze.tiles[y * maze.width + x] === 1) drawHedge(ctx, x, y, px, py, tile);
      else {
        ctx.fillStyle = (x + y) % 2 === 0 ? COLORS.floorA : COLORS.floorB;
        ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
        if (world.visited.has(y * maze.width + x)) drawTrailFlower(ctx, x, y, px, py, tile);
      }
    }
  }

  drawStart(ctx, world, layout);
  for (const portal of world.portals) drawPortal(ctx, world, layout, portal);
  for (const gate of world.gates) drawGate(ctx, world, layout, gate);
  for (const star of world.stars) if (!star.taken) drawStar(ctx, world, layout, star);
  if (!world.hasKey) drawKey(ctx, world, layout, world.keyTile);
  drawExit(ctx, world, layout);
  drawAutoPath(ctx, world, layout);
  for (const beetle of world.beetles) drawBeetle(ctx, world, layout, beetle);
  drawPlayer(ctx, world, layout);
}

function drawHedge(ctx, x, y, px, py, tile) {
  ctx.fillStyle = COLORS.hedge;
  ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
  rr(ctx, px + tile * 0.06, py + tile * 0.06, tile * 0.88, tile * 0.8, tile * 0.24);
  ctx.fillStyle = COLORS.hedgeTop;
  ctx.fill();
  ctx.fillStyle = COLORS.hedgeLeaf;
  for (let i = 0; i < 3; i += 1) {
    const lx = px + tile * (0.22 + tileHash(x, y, i) * 0.56);
    const ly = py + tile * (0.2 + tileHash(y, x, i + 9) * 0.5);
    ctx.beginPath();
    ctx.arc(lx, ly, Math.max(1.6, tile * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrailFlower(ctx, x, y, px, py, tile) {
  const cx = px + tile / 2;
  const cy = py + tile / 2;
  const r = Math.max(2.4, tile * 0.13);
  ctx.fillStyle = COLORS.trail;
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + tileHash(x, y, 21) * 1.2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

function tileCentre(layout, tilePos) {
  return { x: layout.ox + (tilePos.x + 0.5) * layout.tile, y: layout.oy + (tilePos.y + 0.5) * layout.tile };
}

function posToScreen(layout, pos) {
  return { x: layout.ox + pos.x * layout.tile, y: layout.oy + pos.y * layout.tile };
}

function drawStart(ctx, world, layout) {
  const c = tileCentre(layout, world.startTile);
  ctx.fillStyle = 'rgba(20,122,94,0.18)';
  ctx.beginPath();
  ctx.arc(c.x, c.y, layout.tile * 0.42, 0, Math.PI * 2);
  ctx.fill();
  pill(ctx, c.x - layout.tile * 0.72, c.y - layout.tile * 0.3, layout.tile * 1.44, layout.tile * 0.6, 'rgba(255,253,244,0.92)');
  text(ctx, 'START', c.x, c.y + 1, Math.max(10, layout.tile * 0.38), COLORS.hedge, 'center');
}

function drawPortal(ctx, world, layout, portal) {
  const c = tileCentre(layout, portal);
  const r = layout.tile * 0.42;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(world.clock * 1.6);
  for (const [radius, width, color] of [[r, 4, COLORS.portal], [r * 0.66, 3.4, '#7dd3fc'], [r * 0.34, 3, '#e0f2fe']]) {
    ctx.beginPath();
    ctx.setLineDash([radius * 1.5, radius * 0.8]);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGate(ctx, world, layout, gate) {
  const { tile } = layout;
  const px = layout.ox + gate.x * tile;
  const py = layout.oy + gate.y * tile;
  const open = world.gateIsOpen(gate);
  const color = gate.pink ? COLORS.gatePink : COLORS.gateViolet;
  const warning = world.gateTimer <= GATE_WARN && world.screen === SCREEN_PLAY;
  const blink = warning && Math.floor(world.clock * 6) % 2 === 0;

  // Posts stay put either way, so the gate reads as a gate even while open.
  ctx.fillStyle = COLORS.ink;
  rr(ctx, px + 1, py + tile * 0.08, tile * 0.16, tile * 0.84, 3);
  ctx.fill();
  rr(ctx, px + tile * 0.84 - 1, py + tile * 0.08, tile * 0.16, tile * 0.84, 3);
  ctx.fill();

  if (open) {
    ctx.fillStyle = color;
    ctx.globalAlpha = blink ? 0.95 : 0.55;
    rr(ctx, px + tile * 0.17, py + tile * 0.12, tile * 0.13, tile * 0.76, 4);
    ctx.fill();
    rr(ctx, px + tile * 0.7, py + tile * 0.12, tile * 0.13, tile * 0.76, 4);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Open chevrons point the way through.
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, tile * 0.09);
    ctx.beginPath();
    const cx = px + tile / 2;
    const cy = py + tile / 2;
    const s = tile * 0.16;
    ctx.moveTo(cx - s, cy - s);
    ctx.lineTo(cx + s * 0.4, cy);
    ctx.lineTo(cx - s, cy + s);
    ctx.stroke();
  } else {
    ctx.fillStyle = blink ? '#ffffff' : color;
    rr(ctx, px + tile * 0.14, py + tile * 0.1, tile * 0.72, tile * 0.8, tile * 0.14);
    ctx.fill();
    ctx.strokeStyle = blink ? color : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(2, tile * 0.1);
    ctx.beginPath();
    ctx.moveTo(px + tile * 0.3, py + tile * 0.28);
    ctx.lineTo(px + tile * 0.7, py + tile * 0.72);
    ctx.moveTo(px + tile * 0.7, py + tile * 0.28);
    ctx.lineTo(px + tile * 0.3, py + tile * 0.72);
    ctx.stroke();
  }
}

function starPath(ctx, cx, cy, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? r : r * 0.48;
    const a = rot + (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawStar(ctx, world, layout, star) {
  const c = tileCentre(layout, star);
  const bob = Math.sin(world.clock * 3 + star.x) * layout.tile * 0.05;
  ctx.save();
  ctx.shadowColor = 'rgba(255,180,0,0.65)';
  ctx.shadowBlur = 12;
  starPath(ctx, c.x, c.y + bob, layout.tile * 0.4, world.clock * 0.9);
  ctx.fillStyle = COLORS.gold;
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.goldDark;
  starPath(ctx, c.x, c.y + bob, layout.tile * 0.4, world.clock * 0.9);
  ctx.stroke();
}

function drawKey(ctx, world, layout, keyTile) {
  const c = tileCentre(layout, keyTile);
  const tile = layout.tile;
  const pulse = 1 + Math.sin(world.clock * 4) * 0.08;
  ctx.save();
  ctx.translate(c.x, c.y + Math.sin(world.clock * 3.2) * tile * 0.06);
  ctx.rotate(-0.6);
  ctx.scale(pulse, pulse);
  ctx.shadowColor = 'rgba(255,180,0,0.8)';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = tile * 0.17;
  ctx.beginPath();
  ctx.arc(-tile * 0.2, 0, tile * 0.24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.gold;
  rr(ctx, -tile * 0.02, -tile * 0.085, tile * 0.52, tile * 0.17, tile * 0.08);
  ctx.fill();
  rr(ctx, tile * 0.3, tile * 0.05, tile * 0.14, tile * 0.24, 3);
  ctx.fill();
  rr(ctx, tile * 0.48, tile * 0.05, tile * 0.14, tile * 0.32, 3);
  ctx.fill();
  ctx.restore();
  pill(ctx, c.x - tile * 0.62, c.y - tile * 0.95, tile * 1.24, tile * 0.52, COLORS.gold);
  text(ctx, 'KEY', c.x, c.y - tile * 0.69, Math.max(11, tile * 0.36), '#5c3d00', 'center');
}

function drawExit(ctx, world, layout) {
  const { tile } = layout;
  const px = layout.ox + world.exitTile.x * tile;
  const py = layout.oy + world.exitTile.y * tile;
  const c = tileCentre(layout, world.exitTile);
  const open = world.hasKey;
  const pulse = 0.5 + Math.sin(world.clock * 4) * 0.5;

  ctx.save();
  ctx.shadowColor = open ? 'rgba(22,179,100,0.9)' : 'rgba(22,179,100,0.45)';
  ctx.shadowBlur = open ? 22 + pulse * 14 : 12;
  rr(ctx, px - tile * 0.08, py - tile * 0.08, tile * 1.16, tile * 1.16, tile * 0.24);
  ctx.fillStyle = COLORS.exit;
  ctx.fill();
  ctx.restore();
  rr(ctx, px + tile * 0.14, py + tile * 0.2, tile * 0.72, tile * 0.8, tile * 0.3);
  ctx.fillStyle = open ? '#d9ffe9' : '#bfe9d2';
  ctx.fill();

  // Flag on a pole, waving harder once the gate is unlocked.
  const wave = Math.sin(world.clock * (open ? 9 : 4)) * tile * 0.07;
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = Math.max(2.4, tile * 0.09);
  ctx.beginPath();
  ctx.moveTo(c.x, py + tile * 0.95);
  ctx.lineTo(c.x, py - tile * 0.72);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(c.x, py - tile * 0.72);
  ctx.lineTo(c.x + tile * 0.78, py - tile * 0.52 + wave);
  ctx.lineTo(c.x, py - tile * 0.3);
  ctx.closePath();
  ctx.fillStyle = open ? COLORS.gold : COLORS.exitDark;
  ctx.fill();

  pill(ctx, c.x - tile * 0.78, py - tile * 1.28, tile * 1.56, tile * 0.56, COLORS.exitDark);
  text(ctx, 'EXIT', c.x, py - tile * 0.99, Math.max(12, tile * 0.4), '#ffffff', 'center');

  if (!open) {
    // Padlock on the arch until the key arrives.
    ctx.strokeStyle = COLORS.goldDark;
    ctx.lineWidth = Math.max(2.6, tile * 0.11);
    ctx.beginPath();
    ctx.arc(c.x, c.y + tile * 0.02, tile * 0.2, Math.PI, 0);
    ctx.stroke();
    rr(ctx, c.x - tile * 0.27, c.y, tile * 0.54, tile * 0.44, tile * 0.1);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    ctx.fillStyle = '#5c3d00';
    ctx.beginPath();
    ctx.arc(c.x, c.y + tile * 0.22, tile * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const bounce = Math.abs(Math.sin(world.clock * 5)) * tile * 0.14;
    ctx.fillStyle = COLORS.exitDark;
    ctx.beginPath();
    ctx.moveTo(c.x - tile * 0.26, c.y - tile * 0.34 - bounce);
    ctx.lineTo(c.x + tile * 0.26, c.y - tile * 0.34 - bounce);
    ctx.lineTo(c.x, c.y - bounce);
    ctx.closePath();
    ctx.fill();
  }
}

function drawAutoPath(ctx, world, layout) {
  if (!world.autoPath || world.autoPath.length === 0) return;
  ctx.fillStyle = 'rgba(23,53,43,0.55)';
  for (const step of world.autoPath) {
    const c = tileCentre(layout, step);
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2.4, layout.tile * 0.1), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBeetle(ctx, world, layout, beetle) {
  const c = posToScreen(layout, beetle.pos);
  const r = layout.tile * 0.45;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.fillStyle = 'rgba(23,53,43,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.72, r * 0.9, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs scuttle either side.
  ctx.strokeStyle = COLORS.beetleDark;
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i += 1) {
    const swing = Math.sin(beetle.wobble + i * 2.1) * r * 0.24;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, i * r * 0.42);
    ctx.lineTo(-r * 1.05, i * r * 0.42 + swing);
    ctx.moveTo(r * 0.55, i * r * 0.42);
    ctx.lineTo(r * 1.05, i * r * 0.42 - swing);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.78, r * 0.95, 0, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.beetle;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = COLORS.beetleDark;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.9);
  ctx.lineTo(0, r * 0.9);
  ctx.stroke();
  ctx.fillStyle = COLORS.beetleDark;
  for (const [sx, sy] of [[-0.38, -0.3], [0.38, -0.3], [-0.42, 0.34], [0.42, 0.34]]) {
    ctx.beginPath();
    ctx.arc(sx * r, sy * r, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
  }
  // Angry eyes look toward travel.
  const ex = beetle.dir.x * r * 0.16;
  const ey = beetle.dir.y * r * 0.16;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(side * r * 0.34 + ex, -r * 0.62 + ey, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.ink;
    ctx.beginPath();
    ctx.arc(side * r * 0.34 + ex * 1.7, -r * 0.62 + ey * 1.7, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(ctx, world, layout) {
  const player = world.player;
  if (player.invuln > 0 && Math.floor(world.clock * 10) % 2 === 0 && world.screen === SCREEN_PLAY) {
    ctx.globalAlpha = 0.45;
  }
  const c = posToScreen(layout, player.pos);
  const r = layout.tile * 0.5;
  const bob = player.moving ? Math.abs(Math.sin(world.clock * 13)) * r * 0.14 : Math.sin(world.clock * 3) * r * 0.05;
  ctx.save();
  ctx.translate(c.x, c.y - bob);
  // White halo ring: the player must pop at thumbnail size.
  ctx.beginPath();
  ctx.arc(0, bob, r * 1.18, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  ctx.fillStyle = 'rgba(23,53,43,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, r * 1.02 + bob, r * 0.95, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.fillStyle = COLORS.playerDark;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.82, -r * 0.42);
    ctx.lineTo(side * r * 0.98, -r * 1.18);
    ctx.lineTo(side * r * 0.22, -r * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd9b8';
    ctx.beginPath();
    ctx.moveTo(side * r * 0.72, -r * 0.58);
    ctx.lineTo(side * r * 0.84, -r * 0.98);
    ctx.lineTo(side * r * 0.4, -r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.playerDark;
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.player;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.playerDark;
  ctx.stroke();
  // Cream muzzle and cheeks.
  ctx.fillStyle = '#fff3e0';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.42, r * 0.58, r * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  const lookX = player.dir.x * r * 0.18;
  const lookY = player.dir.y * r * 0.14;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(side * r * 0.36 + lookX, -r * 0.22 + lookY, r * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.ink;
    ctx.beginPath();
    ctx.arc(side * r * 0.36 + lookX * 1.8, -r * 0.22 + lookY * 1.8, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  ctx.ellipse(lookX, r * 0.3 + lookY, r * 0.16, r * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  // Direction arrow so movement reads in a still frame.
  if (player.moving || world.screen !== SCREEN_PLAY) {
    const ax = c.x + player.dir.x * r * 1.65;
    const ay = c.y + player.dir.y * r * 1.65;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.atan2(player.dir.y, player.dir.x));
    ctx.beginPath();
    ctx.moveTo(r * 0.42, 0);
    ctx.lineTo(-r * 0.3, -r * 0.34);
    ctx.lineTo(-r * 0.3, r * 0.34);
    ctx.closePath();
    ctx.fillStyle = COLORS.ink;
    ctx.fill();
    ctx.restore();
  }
}

function drawPanel(ctx, world) {
  const { x, y, width, height } = PANEL_BOX;
  ctx.save();
  ctx.shadowColor = 'rgba(23,53,43,0.3)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 7;
  rr(ctx, x, y, width, height, 22);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.restore();

  text(ctx, 'MAP', x + 24, y + 34, 26, COLORS.ink);
  text(ctx, `${world.exploredPct}% explored`, x + width - 24, y + 34, 19, COLORS.hedge, 'right', 800);
  drawMinimap(ctx, world, x + 24, y + 56, width - 48, 252);

  let cy = y + 340;
  text(ctx, 'OBJECTIVE', x + 24, cy, 21, COLORS.ink);
  cy += 34;
  objectiveRow(ctx, x + 24, cy, world.hasKey, 'Grab the gold KEY');
  cy += 34;
  objectiveRow(ctx, x + 24, cy, false, 'Reach the EXIT flag');
  cy += 34;
  objectiveRow(ctx, x + 24, cy, world.starsGot === world.stars.length,
    `Stars ${world.starsGot}/${world.stars.length} for score`);
  cy += 46;

  text(ctx, 'LEGEND', x + 24, cy, 21, COLORS.ink);
  cy += 32;
  legendRow(ctx, x + 24, cy, (lx, ly) => drawGateIcon(ctx, lx, ly, COLORS.gatePink, world.pinkOpen),
    world.pinkOpen ? 'Pink gates OPEN now' : 'Pink gates shut now');
  cy += 32;
  legendRow(ctx, x + 24, cy, (lx, ly) => drawGateIcon(ctx, lx, ly, COLORS.gateViolet, !world.pinkOpen),
    world.pinkOpen ? 'Violet gates shut now' : 'Violet gates OPEN now');
  cy += 32;
  legendRow(ctx, x + 24, cy, (lx, ly) => {
    ctx.fillStyle = COLORS.beetle;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(lx - 4, ly - 6, 3, 0, Math.PI * 2);
    ctx.arc(lx + 4, ly - 6, 3, 0, Math.PI * 2);
    ctx.fill();
  }, 'Beetle bite: -1 heart, -5s');
  cy += 32;
  legendRow(ctx, x + 24, cy, (lx, ly) => {
    ctx.strokeStyle = COLORS.portal;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(lx, ly, 10, 0, Math.PI * 2);
    ctx.stroke();
  }, 'Portal pair: jump the hedge');
  cy += 44;
  text(ctx, 'WASD / arrows move · click to walk', x + width / 2, cy, 16, '#5b7a6c', 'center', 700);
  cy += 24;
  text(ctx, 'P pause · R restart · M sound', x + width / 2, cy, 16, '#5b7a6c', 'center', 700);
}

function drawMinimap(ctx, world, x, y, w, h) {
  const maze = world.maze;
  const cell = Math.min(w / maze.width, h / maze.height);
  const ox = x + (w - cell * maze.width) / 2;
  const oy = y + (h - cell * maze.height) / 2;
  rr(ctx, ox - 6, oy - 6, cell * maze.width + 12, cell * maze.height + 12, 14);
  ctx.fillStyle = '#e8f3d8';
  ctx.fill();
  for (let ty = 0; ty < maze.height; ty += 1) {
    for (let tx = 0; tx < maze.width; tx += 1) {
      const idx = ty * maze.width + tx;
      if (maze.tiles[idx] === 1) ctx.fillStyle = COLORS.hedge;
      else if (world.visited.has(idx)) ctx.fillStyle = '#ffe9a8';
      else ctx.fillStyle = '#cfe3bd';
      ctx.fillRect(ox + tx * cell, oy + ty * cell, cell + 0.4, cell + 0.4);
    }
  }
  // Gates, key and exit stay marked on the map; the player is the orange dot.
  for (const gate of world.gates) {
    ctx.fillStyle = gate.pink ? COLORS.gatePink : COLORS.gateViolet;
    ctx.fillRect(ox + gate.x * cell - 1, oy + gate.y * cell - 1, cell + 2, cell + 2);
  }
  if (!world.hasKey) {
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(ox + (world.keyTile.x + 0.5) * cell, oy + (world.keyTile.y + 0.5) * cell, Math.max(4, cell * 0.55), 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.goldDark;
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.exit;
  rr(ctx, ox + world.exitTile.x * cell - 2, oy + world.exitTile.y * cell - 2, cell + 4, cell + 4, 3);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.font = `900 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.strokeText('EXIT', ox + (world.exitTile.x + 0.5) * cell, oy + world.exitTile.y * cell - 8);
  text(ctx, 'EXIT', ox + (world.exitTile.x + 0.5) * cell, oy + world.exitTile.y * cell - 8, 12, COLORS.exitDark, 'center');
  const px = ox + world.player.pos.x * cell;
  const py = oy + world.player.pos.y * cell;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(5, cell * 0.62), 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3.6, cell * 0.44), 0, Math.PI * 2);
  ctx.fillStyle = COLORS.player;
  ctx.fill();
}

function objectiveRow(ctx, x, y, done, label) {
  ctx.beginPath();
  ctx.arc(x + 13, y, 13, 0, Math.PI * 2);
  ctx.fillStyle = done ? COLORS.exit : '#e5ddc4';
  ctx.fill();
  if (done) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 6, y);
    ctx.lineTo(x + 11, y + 6);
    ctx.lineTo(x + 20, y - 7);
    ctx.stroke();
  }
  text(ctx, label, x + 38, y, 20, done ? '#5b7a6c' : COLORS.ink, 'left', 800);
}

function legendRow(ctx, x, y, drawIcon, label) {
  drawIcon(x + 14, y);
  text(ctx, label, x + 38, y, 18, COLORS.ink, 'left', 700);
}

function drawGateIcon(ctx, cx, cy, color, open) {
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(cx - 13, cy - 12, 4, 24);
  ctx.fillRect(cx + 9, cy - 12, 4, 24);
  ctx.fillStyle = color;
  if (open) {
    ctx.globalAlpha = 0.6;
    ctx.fillRect(cx - 9, cy - 10, 5, 20);
    ctx.fillRect(cx + 4, cy - 10, 5, 20);
    ctx.globalAlpha = 1;
  } else {
    rr(ctx, cx - 9, cy - 11, 18, 22, 4);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 6);
    ctx.lineTo(cx + 5, cy + 6);
    ctx.moveTo(cx + 5, cy - 6);
    ctx.lineTo(cx - 5, cy + 6);
    ctx.stroke();
  }
}

function drawMessage(ctx, world, layout) {
  if (world.clock > world.messageUntil || !world.message) return;
  const w = Math.min(680, 34 + world.message.length * 12.5);
  const x = layout.ox + (layout.width - w) / 2;
  const y = 740;
  pill(ctx, x, y, w, 44, 'rgba(23,53,43,0.92)');
  text(ctx, world.message, x + w / 2, y + 23, 21, '#ffffff', 'center', 800);
}

function overlayPanel(ctx, w, h) {
  ctx.fillStyle = 'rgba(23,53,43,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  rr(ctx, x, y, w, h, 30);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.restore();
  return { x, y, w, h };
}

function bigButton(ctx, cx, cy, label, fill = COLORS.exit) {
  const w = 340;
  pill(ctx, cx - w / 2, cy - 32, w, 64, fill);
  text(ctx, label, cx, cy + 1, 27, '#ffffff', 'center');
}

function drawTitle(ctx, world, best) {
  const p = overlayPanel(ctx, 820, 620);
  const cx = VIEW.width / 2;
  // Flower crown over the name.
  for (let i = 0; i < 7; i += 1) {
    drawTrailFlower(ctx, i, 3, cx - 190 + i * 58, p.y + 34, 42);
  }
  text(ctx, 'BLOOMPATH', cx, p.y + 118, 92, COLORS.hedge, 'center');
  text(ctx, 'The flipping-gate hedge maze', cx, p.y + 172, 30, COLORS.gatePink, 'center', 800);
  const rows = [
    ['1', 'Grab the gold KEY, then reach the EXIT flag'],
    ['2', 'Pink and violet gates flip every 10 seconds'],
    ['3', 'Beetles bite: lose a heart and 5 seconds'],
    ['4', 'Stars, portals and speed build your score'],
  ];
  let ry = p.y + 232;
  for (const [num, label] of rows) {
    ctx.beginPath();
    ctx.arc(cx - 300, ry, 19, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    text(ctx, num, cx - 300, ry + 1, 22, '#5c3d00', 'center');
    text(ctx, label, cx - 262, ry, 25, COLORS.ink, 'left', 800);
    ry += 52;
  }
  text(ctx, '5 mazes · timed and counted · WASD or click to walk', cx, ry + 8, 21, '#5b7a6c', 'center', 700);
  bigButton(ctx, cx, p.y + 528, 'START  (Enter)');
  if (best > 0) text(ctx, `Best score: ${best}`, cx, p.y + 584, 20, COLORS.goldDark, 'center', 800);
}

function statGrid(ctx, cx, cy, stats) {
  const colW = 190;
  stats.forEach(([label, value], i) => {
    const x = cx + (i - (stats.length - 1) / 2) * colW;
    text(ctx, label, x, cy, 17, '#5b7a6c', 'center', 800);
    text(ctx, value, x, cy + 38, 38, COLORS.ink, 'center');
  });
}

function drawClear(ctx, world) {
  const p = overlayPanel(ctx, 760, 470);
  const cx = VIEW.width / 2;
  const clear = world.lastClear;
  text(ctx, `LEVEL ${clear.level} CLEAR!`, cx, p.y + 82, 58, COLORS.exitDark, 'center');
  text(ctx, clear.name, cx, p.y + 132, 26, '#5b7a6c', 'center', 800);
  statGrid(ctx, cx, p.y + 196, [
    ['TIME', formatTime(clear.time)],
    ['STEPS', String(clear.steps)],
    ['STARS', `${clear.stars}/${clear.starsTotal}`],
    ['BONUS', `+${clear.gained}`],
  ]);
  text(ctx, `Score ${world.score} · hearts restored`, cx, p.y + 306, 23, COLORS.ink, 'center', 800);
  bigButton(ctx, cx, p.y + 382, `LEVEL ${clear.level + 1}  (Enter)`);
}

function drawOver(ctx, world) {
  const p = overlayPanel(ctx, 760, 500);
  const cx = VIEW.width / 2;
  text(ctx, world.overReason || 'GAME OVER', cx, p.y + 86, 64, '#e11d48', 'center');
  text(ctx, `The hedge wins level ${world.levelNumber}: ${world.spec.name}`, cx, p.y + 140, 25, '#5b7a6c', 'center', 800);
  statGrid(ctx, cx, p.y + 206, [
    ['SCORE', String(world.score)],
    ['STEPS', String(world.totalSteps)],
    ['STARS', String(world.totalStars)],
    ['MAP', `${world.exploredPct}%`],
  ]);
  text(ctx, world.hasKey ? 'So close: the key was already yours.' : 'The gold key is still out there.', cx, p.y + 322, 23, COLORS.ink, 'center', 800);
  bigButton(ctx, cx, p.y + 402, 'RETRY LEVEL  (R)', COLORS.gatePink);
}

function drawWin(ctx, world, best) {
  const p = overlayPanel(ctx, 860, 560);
  const cx = VIEW.width / 2;
  for (let i = 0; i < 7; i += 1) {
    drawTrailFlower(ctx, i, 9, cx - 190 + i * 58, p.y + 30, 42);
  }
  text(ctx, 'YOU BLOOMED OUT!', cx, p.y + 104, 62, COLORS.exitDark, 'center');
  text(ctx, 'All five hedges cleared', cx, p.y + 152, 27, COLORS.gatePink, 'center', 800);
  // Grade badge.
  ctx.beginPath();
  ctx.arc(cx, p.y + 248, 58, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.gold;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = COLORS.goldDark;
  ctx.stroke();
  text(ctx, world.grade(), cx, p.y + 252, 68, '#5c3d00', 'center');
  statGrid(ctx, cx, p.y + 348, [
    ['SCORE', String(world.score)],
    ['TIME', formatTime(world.totalTime)],
    ['STEPS', String(world.totalSteps)],
    ['STARS', String(world.totalStars)],
  ]);
  if (best > 0) text(ctx, `Best score: ${Math.max(best, world.score)}`, cx, p.y + 442, 21, COLORS.goldDark, 'center', 800);
  bigButton(ctx, cx, p.y + 500, 'PLAY AGAIN  (Enter)');
}

function drawPaused(ctx) {
  const p = overlayPanel(ctx, 520, 300);
  const cx = VIEW.width / 2;
  text(ctx, 'PAUSED', cx, p.y + 92, 56, COLORS.ink, 'center');
  text(ctx, 'The beetles wait. The gates wait.', cx, p.y + 146, 23, '#5b7a6c', 'center', 700);
  bigButton(ctx, cx, p.y + 222, 'RESUME  (P)');
}

