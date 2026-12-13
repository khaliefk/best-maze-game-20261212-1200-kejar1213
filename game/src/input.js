// Keyboard and mouse: held keys steer, a click sets a click-to-walk target,
// single presses drive the screens (start, pause, restart, mute, next level).

const KEY_DIRS = {
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
};

export class Input {
  constructor(canvas, view, onAction, onClickTile) {
    this.held = new Set();
    this.canvas = canvas;
    this.view = view;
    this.onAction = onAction;
    this.onClickTile = onClickTile;
    window.addEventListener('keydown', (event) => this.keyDown(event));
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());
    canvas.addEventListener('pointerdown', (event) => this.pointerDown(event));
  }

  keyDown(event) {
    if (KEY_DIRS[event.code]) {
      this.held.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'Space') { this.onAction('confirm'); event.preventDefault(); }
    else if (event.code === 'KeyP' || event.code === 'Escape') this.onAction('pause');
    else if (event.code === 'KeyR') this.onAction('restart');
    else if (event.code === 'KeyM') this.onAction('mute');
  }

  pointerDown(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * this.view.width;
    const y = ((event.clientY - rect.top) / rect.height) * this.view.height;
    this.onClickTile(x, y);
  }

  /** Current steering vector from held keys, each axis -1, 0 or 1. */
  vector() {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const dir = KEY_DIRS[code];
      if (dir) { x += dir.x; y += dir.y; }
    }
    return { x: Math.sign(x), y: Math.sign(y) };
  }
}
