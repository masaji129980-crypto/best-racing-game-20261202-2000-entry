// Input: keyboard and mouse, read every frame. The player drives with arrows or WASD,
// Space is the handbrake, P pauses, R restarts a finished race, Enter confirms, 1/2/3
// pick a car on the title screen, M mutes. A click also confirms, and on the title screen
// a click on a car card picks that car. Actions are consumed once per press.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'handbrake',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, handbrake: false };
  let actions = 0;
  let clicked = null;
  let pickedCar = -1;

  function press(action) {
    actions |= action;
  }

  window.addEventListener('keydown', (event) => {
    const name = KEYMAP[event.code];
    if (name) {
      held[name] = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'NumpadEnter') press(ACTION_CONFIRM);
    else if (event.code === 'KeyP' || event.code === 'Escape') press(ACTION_PAUSE);
    else if (event.code === 'KeyR') press(ACTION_RESTART);
    else if (event.code === 'KeyM') press(ACTION_MUTE);
    else if (event.code === 'Digit1') pickedCar = 0;
    else if (event.code === 'Digit2') pickedCar = 1;
    else if (event.code === 'Digit3') pickedCar = 2;
  });
  window.addEventListener('keyup', (event) => {
    const name = KEYMAP[event.code];
    if (name) held[name] = false;
  });
  // Losing the window releases every key, so a held key never sticks.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.handbrake = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clicked = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  });

  return {
    /** The driving input for this frame: throttle, brake, steer and handbrake. */
    drive() {
      return {
        throttle: held.up ? 1 : 0,
        brake: held.down ? 1 : 0,
        steer: (held.left ? -1 : 0) + (held.right ? 1 : 0),
        handbrake: held.handbrake,
      };
    },
    /** One-shot actions since the last call; each is reported once. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click in logical canvas pixels, or null; reported once. */
    takeClick() {
      const taken = clicked;
      clicked = null;
      return taken;
    },
    /** A car picked by number key on the title screen, or -1; reported once. */
    takePick() {
      const taken = pickedCar;
      pickedCar = -1;
      return taken;
    },
  };
}
