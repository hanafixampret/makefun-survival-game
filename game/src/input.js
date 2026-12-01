// Emberfall — input. One job: remember what the player is pressing and where
// the mouse is, in both screen and world coordinates. The game reads this
// object; nothing here moves the player or changes game state.
export function createInput(canvas) {
  const input = {
    keys: Object.create(null),
    pressed: Object.create(null), // edge-triggered: set on keydown, cleared each frame
    mouseX: 0,
    mouseY: 0,
    worldX: 0,
    worldY: 0,
    mouseDown: false,
    clicked: false, // edge-triggered left click, cleared each frame
    rightClicked: false,
    wheel: 0,
  };

  const tracked = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyB', 'KeyC',
    'KeyP', 'KeyM', 'KeyR', 'KeyF', 'Digit1', 'Digit2', 'Digit3',
    'Digit4', 'Escape', 'ShiftLeft', 'ShiftRight',
  ]);

  window.addEventListener('keydown', (event) => {
    if (!tracked.has(event.code)) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.code)) {
      event.preventDefault();
    }
    if (!input.keys[event.code]) input.pressed[event.code] = true;
    input.keys[event.code] = true;
  });
  window.addEventListener('keyup', (event) => {
    input.keys[event.code] = false;
  });
  window.addEventListener('blur', () => {
    input.keys = Object.create(null);
    input.mouseDown = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      input.mouseDown = true;
      input.clicked = true;
    } else if (event.button === 2) {
      input.rightClicked = true;
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    input.wheel += event.deltaY > 0 ? 1 : -1;
    event.preventDefault();
  }, { passive: false });

  return input;
}

/** True while the named key is held down. */
export function keyDown(input, code) {
  return !!input.keys[code];
}

/** True only on the frame the named key went down. */
export function keyPressed(input, code) {
  return !!input.pressed[code];
}

/** Movement vector from WASD/arrows, normalised, plus sprint flag. */
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (input.keys.KeyA || input.keys.ArrowLeft) x -= 1;
  if (input.keys.KeyD || input.keys.ArrowRight) x += 1;
  if (input.keys.KeyW || input.keys.ArrowUp) y -= 1;
  if (input.keys.KeyS || input.keys.ArrowDown) y += 1;
  const length = Math.hypot(x, y);
  if (length > 0) {
    x /= length;
    y /= length;
  }
  return { x, y, sprint: !!(input.keys.ShiftLeft || input.keys.ShiftRight) };
}

/** Clear every edge-triggered flag after the frame consumed it. */
export function endFrame(input) {
  input.pressed = Object.create(null);
  input.clicked = false;
  input.rightClicked = false;
  input.wheel = 0;
}
