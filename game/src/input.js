// Keyboard and mouse, nothing else: the keys held now, the actions pressed since the last
// read, and where the mouse is. The game reads it every frame; a key held across frames still
// drives, and a press is spent once.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_HANDBRAKE = 8;

const KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'handbrake',
  Enter: 'confirm',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, handbrake: false };
  let actions = 0;
  let mouse = { x: 0, y: 0, clicked: false };

  function onKey(code, down) {
    const name = KEYS[code];
    if (name === undefined) return;
    if (name === 'confirm' && down) actions |= ACTION_CONFIRM;
    else if (name === 'pause' && down) actions |= ACTION_PAUSE;
    else if (name === 'restart' && down) actions |= ACTION_RESTART;
    else if (name === 'handbrake') held.handbrake = down;
    else held[name] = down;
  }

  window.addEventListener('keydown', (event) => {
    if (KEYS[event.code] !== undefined) event.preventDefault();
    onKey(event.code, true);
  });
  window.addEventListener('keyup', (event) => onKey(event.code, false));
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.handbrake = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, clicked: true };
    actions |= ACTION_CONFIRM;
  });

  /** The driving input right now: throttle and brake 0..1, steer -1..1, handbrake on/off. */
  function drive() {
    return {
      throttle: held.up ? 1 : 0,
      brake: held.down ? 1 : 0,
      steer: (held.left ? -1 : 0) + (held.right ? 1 : 0),
      handbrake: held.handbrake,
    };
  }

  /** The actions pressed since the last read; reading spends them. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    mouse.clicked = false;
    return taken;
  }

  return { drive, takeActions };
}
