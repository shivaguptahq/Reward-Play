// Input controller combining multi-touch virtual joystick + jump button and desktop keyboard.

export function createZombieInputState() {
  return {
    moveX: 0, // -1..1
    crouch: false,
    jumpHeld: false,
    jumpPressedBuffer: false,
    keysDown: new Set(),
    joyPointerId: null,
    joyOriginX: 0,
    joyOriginY: 0,
    joyDx: 0, // normalized -1..1 for UI knob feedback
    joyDy: 0, // normalized -1..1 for UI knob feedback
    jumpPointerIds: new Set(),
  };
}

export function recomputeInputAxes(state) {
  const kd = state.keysDown;
  let kx = 0;
  if (kd.has('ArrowLeft') || kd.has('KeyA')) kx -= 1;
  if (kd.has('ArrowRight') || kd.has('KeyD')) kx += 1;
  const kcrouch = kd.has('ArrowDown') || kd.has('KeyS');
  const kjump = kd.has('Space') || kd.has('ArrowUp') || kd.has('KeyW');

  const joyActive = state.joyPointerId !== null;
  if (joyActive) {
    state.moveX = Math.abs(state.joyDx) > 0.14 ? state.joyDx : 0;
    state.crouch = state.joyDy > 0.45 || kcrouch;
  } else {
    state.moveX = kx;
    state.crouch = kcrouch;
  }

  state.jumpHeld = state.jumpPointerIds.size > 0 || kjump;
}

export function triggerKeyboardDown(state, code, onPauseToggle) {
  if (code === 'Escape') {
    if (onPauseToggle) onPauseToggle();
    return true;
  }
  const relevant = [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyS',
    'Space',
  ];
  if (!relevant.includes(code)) return false;

  const wasDown = state.keysDown.has(code);
  state.keysDown.add(code);
  if (!wasDown && (code === 'Space' || code === 'ArrowUp' || code === 'KeyW')) {
    state.jumpPressedBuffer = true;
  }
  recomputeInputAxes(state);
  return true;
}

export function triggerKeyboardUp(state, code) {
  if (!state.keysDown.has(code)) return;
  state.keysDown.delete(code);
  recomputeInputAxes(state);
}

export function clearAllInputs(state) {
  state.keysDown.clear();
  state.joyPointerId = null;
  state.joyDx = 0;
  state.joyDy = 0;
  state.jumpPointerIds.clear();
  state.moveX = 0;
  state.crouch = false;
  state.jumpHeld = false;
  state.jumpPressedBuffer = false;
}
