// Gestion unifiée clavier (AZERTY via event.code) + contrôles tactiles mobiles

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.justPressed = new Set();
    this.touchState = {
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      attack: false,
      super: false,
    };
    this.touchJustPressed = new Set();
    this.catSwitchRequest = null; // 0, 1, 2, ou 'next'
    this.aimUpLocked = false;
    this.anyInteractionCallbacks = [];

    window.addEventListener('keydown', (e) => {
      if (
        [
          'Space',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'ShiftLeft',
        ].includes(e.code)
      ) {
        e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        this.justPressed.add(e.code);
        if (e.code === 'Digit1') this.catSwitchRequest = 0;
        else if (e.code === 'Digit2') this.catSwitchRequest = 1;
        else if (e.code === 'Digit3') this.catSwitchRequest = 2;
        else if (e.code === 'KeyE') this.catSwitchRequest = 'next';
        else if (e.code === 'KeyC' || e.code === 'KeyU') {
          this.aimUpLocked = !this.aimUpLocked;
        }
      }
      this.keys.add(e.code);
      this._notifyInteraction();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.clearTouch();
    });
  }

  onFirstInteraction(cb) {
    this.anyInteractionCallbacks.push(cb);
  }

  _notifyInteraction() {
    while (this.anyInteractionCallbacks.length > 0) {
      const cb = this.anyInteractionCallbacks.shift();
      cb();
    }
  }

  setTouchAction(action, pressed) {
    if (pressed && !this.touchState[action]) {
      this.touchJustPressed.add(action);
    }
    this.touchState[action] = pressed;
    if (pressed) this._notifyInteraction();
  }

  requestCatSwitch(index) {
    this.catSwitchRequest = index;
    this._notifyInteraction();
  }

  clearTouch() {
    for (const k of Object.keys(this.touchState)) {
      this.touchState[k] = false;
    }
  }

  setAimUpLock(locked) {
    this.aimUpLocked = Boolean(locked);
  }

  isLeft() {
    return this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchState.left;
  }

  isRight() {
    return this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchState.right;
  }

  isUp() {
    return (
      this.keys.has('KeyW') ||
      this.keys.has('KeyZ') ||
      this.keys.has('ArrowUp') ||
      this.touchState.up
    );
  }

  isAimUp() {
    return this.isUp() || this.aimUpLocked;
  }

  isDown() {
    return this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchState.down;
  }

  isJumpHeld() {
    return (
      this.keys.has('Space') ||
      this.keys.has('KeyW') ||
      this.keys.has('ArrowUp') ||
      this.touchState.jump
    );
  }

  wasJumpPressed() {
    return (
      this.justPressed.has('Space') ||
      this.justPressed.has('KeyW') ||
      this.justPressed.has('ArrowUp') ||
      this.touchJustPressed.has('jump')
    );
  }

  isAttackHeld() {
    return this.keys.has('KeyF') || this.keys.has('KeyJ') || this.touchState.attack;
  }

  wasAttackPressed() {
    return (
      this.justPressed.has('KeyF') ||
      this.justPressed.has('KeyJ') ||
      this.touchJustPressed.has('attack')
    );
  }

  wasSuperPressed() {
    return (
      this.justPressed.has('ShiftLeft') ||
      this.justPressed.has('ShiftRight') ||
      this.justPressed.has('KeyK') ||
      this.touchJustPressed.has('super')
    );
  }

  wasConfirmPressed() {
    return (
      this.justPressed.has('Enter') ||
      this.justPressed.has('Space') ||
      this.justPressed.has('KeyF') ||
      this.justPressed.has('KeyJ')
    );
  }

  wasLeftPressed() {
    return (
      this.justPressed.has('KeyA') ||
      this.justPressed.has('ArrowLeft') ||
      this.touchJustPressed.has('left')
    );
  }

  wasRightPressed() {
    return (
      this.justPressed.has('KeyD') ||
      this.justPressed.has('ArrowRight') ||
      this.touchJustPressed.has('right')
    );
  }

  wasMutePressed() {
    return this.justPressed.has('KeyM');
  }

  wasCarnetPressed() {
    return this.justPressed.has('KeyP') || this.justPressed.has('Escape');
  }

  consumeCatSwitch() {
    const req = this.catSwitchRequest;
    this.catSwitchRequest = null;
    return req;
  }

  endFrame() {
    this.justPressed.clear();
    this.touchJustPressed.clear();
  }
}
