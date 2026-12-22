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
    this.touchVec = { x: 0, y: 0, active: false };
    this.touchJustPressed = new Set();
    this.catSwitchRequest = null; // 0, 1, 2, ou 'next'
    this.aimUpLocked = false;
    this.anyInteractionCallbacks = [];

    if (typeof window !== 'undefined') {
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

  setTouchVector(nx, ny, active) {
    this.touchVec.x = active ? Math.max(-1, Math.min(1, nx)) : 0;
    this.touchVec.y = active ? Math.max(-1, Math.min(1, ny)) : 0;
    this.touchVec.active = Boolean(active);

    // Synchronise aussi les drapeaux booléens (pour Bob, menus et descente de plateforme)
    this.touchState.left = active && this.touchVec.x < -0.24;
    this.touchState.right = active && this.touchVec.x > 0.24;
    this.touchState.up = active && this.touchVec.y < -0.32;
    this.touchState.down = active && this.touchVec.y > 0.36;
    if (active) this._notifyInteraction();
  }

  setTouchDirections(left, right, up, down) {
    this.touchState.left = Boolean(left);
    this.touchState.right = Boolean(right);
    this.touchState.up = Boolean(up);
    this.touchState.down = Boolean(down);
    this.touchVec.active = false;
    this.touchVec.x = 0;
    this.touchVec.y = 0;
    if (left || right || up || down) this._notifyInteraction();
  }

  requestCatSwitch(index) {
    this.catSwitchRequest = index;
    this._notifyInteraction();
  }

  clearTouch() {
    for (const k of Object.keys(this.touchState)) {
      this.touchState[k] = false;
    }
    this.touchVec.x = 0;
    this.touchVec.y = 0;
    this.touchVec.active = false;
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

  /** Déplacement horizontal (-1..1) combinant clavier et touches directionnelles tactiles */
  getMoveX() {
    const dir = (this.isRight() ? 1 : 0) - (this.isLeft() ? 1 : 0);
    if (dir !== 0) return dir;
    if (this.touchVec.active && Math.abs(this.touchVec.x) > 0.2) {
      return this.touchVec.x;
    }
    return 0;
  }

  /**
   * Vecteur de visée 8 directions (horizontal, diagonales haut/bas ±45°, haut -90°, bas +90°).
   * Supporte à la fois le clavier (flèches / ZQSD / WASD / verrouillage C-U) et le glisser au doigt.
   */
  getAimVector(facing, allowStraightDown = false) {
    const DIAG = Math.SQRT1_2;

    // 1. Glisser au doigt (stick flottant) prioritaire si actif avec une inclinaison franche
    if (this.touchVec.active) {
      const tx = this.touchVec.x;
      const ty = this.touchVec.y;
      const mag = Math.hypot(tx, ty);
      if (mag > 0.22) {
        const ax = Math.abs(tx);
        const ay = Math.abs(ty);
        const dirX = tx >= 0 ? 1 : -1;

        if (ty < -0.3) {
          if (ax > 0.28) return { x: dirX * DIAG, y: -DIAG, up: true, down: false, diagonal: true };
          return { x: 0, y: -1, up: true, down: false, diagonal: false };
        }
        if (ty > 0.34) {
          if (ax > 0.28) return { x: dirX * DIAG, y: DIAG, up: false, down: true, diagonal: true };
          if (allowStraightDown) return { x: 0, y: 1, up: false, down: true, diagonal: false };
          return { x: dirX * DIAG, y: DIAG, up: false, down: true, diagonal: true };
        }
        if (ay < 0.34 && ax > 0.2) {
          return { x: dirX, y: 0, up: false, down: false, diagonal: false };
        }
      }
    }

    // 2. Clavier (ou verrouillage visée haut)
    const moveDir = (this.isRight() ? 1 : 0) - (this.isLeft() ? 1 : 0);
    const up = this.isAimUp();
    const down = this.isDown();

    if (up && !down) {
      if (moveDir !== 0) {
        return { x: moveDir * DIAG, y: -DIAG, up: true, down: false, diagonal: true };
      }
      return { x: 0, y: -1, up: true, down: false, diagonal: false };
    }
    if (down && !up) {
      if (moveDir !== 0) {
        return { x: moveDir * DIAG, y: DIAG, up: false, down: true, diagonal: true };
      }
      if (allowStraightDown) {
        return { x: 0, y: 1, up: false, down: true, diagonal: false };
      }
      return { x: facing * DIAG, y: DIAG, up: false, down: true, diagonal: true };
    }

    return { x: facing, y: 0, up: false, down: false, diagonal: false };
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
