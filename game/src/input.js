// input.js — keyboard (arrows / WASD / Space handbrake) and mouse clicks.

export function makeInput() {
  const keys = new Set();
  const input = {
    up: false, down: false, left: false, right: false, drift: false,
    enter: false, restart: false,
    clicked: null, // {x, y} of the last click, consumed by the game
  };

  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    keys.add(e.key.toLowerCase());
    sync();
    if (e.key === 'Enter') input.enter = true;
    if (e.key.toLowerCase() === 'r') input.restart = true;
  };
  const up = (e) => {
    keys.delete(e.key.toLowerCase());
    sync();
  };
  const sync = () => {
    input.up = keys.has('arrowup') || keys.has('w');
    input.down = keys.has('arrowdown') || keys.has('s');
    input.left = keys.has('arrowleft') || keys.has('a');
    input.right = keys.has('arrowright') || keys.has('d');
    input.drift = keys.has(' ');
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('mousedown', (e) => {
    input.clicked = { x: e.clientX, y: e.clientY };
  });
  return input;
}

// Driving input for the physics step, from the raw key state.
export function driveInput(input) {
  return {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
    drift: input.drift,
  };
}
