// Lumenfall Wardens — input: mouse (click + hover) and full keyboard play.
// Converts browser events into game-space coordinates (the canvas is a fixed
// 1280x720 stage scaled by CSS) and named actions the main loop interprets.

import { VIEW_W, VIEW_H } from './config.js';

export function attachInput(canvas, handlers) {
  const toGame = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * VIEW_W / rect.width,
      y: (event.clientY - rect.top) * VIEW_H / rect.height,
    };
  };

  canvas.addEventListener('mousemove', (event) => {
    const p = toGame(event);
    handlers.onHover(p.x, p.y);
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toGame(event);
    handlers.onClick(p.x, p.y, event.button);
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onCancel();
  });

  const KEY_ACTIONS = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Enter: 'confirm', Space: 'confirm',
    Escape: 'cancel',
    Tab: 'cycle',
    KeyE: 'endTurn',
    KeyQ: 'ability',
    KeyF: 'attack',
    KeyT: 'threat',
    KeyH: 'help',
    KeyM: 'mute',
    KeyU: 'undo',
  };

  window.addEventListener('keydown', (event) => {
    const action = KEY_ACTIONS[event.code];
    if (!action) return;
    event.preventDefault();
    handlers.onKey(action, event.shiftKey);
  });
}
