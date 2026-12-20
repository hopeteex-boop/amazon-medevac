// Keyboard and mouse input: arrows or WASD to fly, Shift/Ctrl throttle,
// Space to drop, and a drag-to-steer mouse for pilots who prefer it.
// Axes are smoothed so the floatplane answers like a heavy aeroplane,
// not a cursor.
import { clamp, lerp } from './random.js';

export class PilotInput {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.bankAxis = 0;
    this.pitchAxis = 0;
    this.mouseSteer = null;
    this.mouseDown = false;
    this.onAnyGesture = null;

    window.addEventListener('keydown', (event) => {
      const code = event.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(code);
      this.keys.add(code);
      if (this.onAnyGesture) this.onAnyGesture();
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointerdown', (event) => {
      this.mouseDown = true;
      this.mouseSteer = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      if (this.onAnyGesture) this.onAnyGesture();
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!this.mouseDown || !this.mouseSteer) return;
      this.mouseSteer.dx = clamp((event.clientX - this.mouseSteer.x) / 130, -1, 1);
      this.mouseSteer.dy = clamp((this.mouseSteer.y - event.clientY) / 110, -1, 1);
    });
    const release = () => {
      this.mouseDown = false;
      this.mouseSteer = null;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
  }

  down(...codes) {
    return codes.some((code) => this.keys.has(code));
  }

  /** True once per physical press; consumed by the caller. */
  justPressed(...codes) {
    for (const code of codes) {
      if (this.pressed.has(code)) {
        this.pressed.delete(code);
        return true;
      }
    }
    return false;
  }

  /** Smoothed control axes for one simulation step. */
  poll(dt) {
    let bank = 0;
    let pitch = 0;
    if (this.down('ArrowLeft', 'KeyA')) bank -= 1;
    if (this.down('ArrowRight', 'KeyD')) bank += 1;
    if (this.down('ArrowUp', 'KeyW')) pitch += 1;
    if (this.down('ArrowDown', 'KeyS')) pitch -= 1;
    if (this.mouseSteer && this.mouseDown) {
      bank = clamp(bank + (this.mouseSteer.dx || 0), -1, 1);
      pitch = clamp(pitch + (this.mouseSteer.dy || 0), -1, 1);
    }
    const ease = 1 - Math.exp(-7.5 * dt);
    this.bankAxis = lerp(this.bankAxis, bank, ease);
    this.pitchAxis = lerp(this.pitchAxis, pitch, ease);

    let throttle = 0;
    if (this.down('ShiftLeft', 'ShiftRight', 'Equal')) throttle += 1;
    if (this.down('ControlLeft', 'ControlRight', 'Minus')) throttle -= 1;

    return {
      bank: this.bankAxis,
      pitch: this.pitchAxis,
      throttle,
      drop: this.justPressed('Space', 'KeyB'),
      confirm: this.justPressed('Enter', 'NumpadEnter'),
    };
  }

  /** One-shot keys the main loop handles outside the flight model. */
  pollCommands() {
    return {
      camera: this.justPressed('KeyC'),
      pause: this.justPressed('KeyP', 'Escape'),
      restart: this.justPressed('KeyR'),
      mute: this.justPressed('KeyM'),
    };
  }
}
