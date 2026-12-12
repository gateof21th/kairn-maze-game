// Helm input for PAPERWAKE: held keys sail continuously, a click either
// pings the lantern or sets a course to a charted cell, and the buttons
// mirror the keys so the whole game is playable mouse-only too.
const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

export function attachInput(canvas, handlers) {
  const held = [];
  let sprint = false;

  window.addEventListener('keydown', (event) => {
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') sprint = true;
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.includes(dir)) held.push(dir);
      handlers.onDirection(dir);
    } else if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) handlers.onPing();
    } else if (event.code === 'KeyR' && !event.repeat) handlers.onRestart();
    else if (event.code === 'KeyP' && !event.repeat) handlers.onPause();
    else if (event.code === 'KeyM' && !event.repeat) handlers.onMute();
    else if (event.code === 'Enter' && !event.repeat) handlers.onConfirm();
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') sprint = false;
    const dir = KEY_DIRS[event.code];
    if (dir) {
      const i = held.indexOf(dir);
      if (i >= 0) held.splice(i, 1);
    }
  });
  window.addEventListener('blur', () => { held.length = 0; sprint = false; });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    handlers.onCanvasClick(x, y);
  });

  return {
    heldDirection() { return held.length ? held[held.length - 1] : null; },
    isSprinting() { return sprint; },
  };
}
