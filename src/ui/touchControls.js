// Pont entre l'overlay HTML tactile mobile multi-touch (glisser du doigt à gauche + actions à droite) et InputManager

const STICK_MAX_RADIUS = 44;
const STICK_DEADZONE = 7;

export class TouchControlsUI {
  constructor(input, audio) {
    this.input = input;
    this.audio = audio;
    this.root = document.getElementById('touch-controls');
    this.moveZone = document.getElementById('touch-move-zone');
    this.fingerHint = document.getElementById('finger-hint');
    this.fingerRing = document.getElementById('finger-ring');
    this.fingerKnob = document.getElementById('finger-knob');

    this.toggleBtn = document.getElementById('btn-touch-toggle');
    this.muteBtn = document.getElementById('btn-mute');
    this.rotateHint = document.getElementById('rotate-hint');
    this.dismissRotate = document.getElementById('btn-dismiss-rotate');
    this.superBtn = this.root?.querySelector('.btn-super');
    this.catBtns = Array.from(this.root?.querySelectorAll('.tcat') || []);

    this.isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;

    this.manualVisible = this.isTouchDevice;
    this.rotateDismissed = false;

    // État du doigt actif sur la zone de déplacement/visée
    this.dragPointerId = null;
    this.originX = 0;
    this.originY = 0;

    this._bindEvents();
    this._syncVisibility();
    this._checkOrientation();
  }

  _bindEvents() {
    if (this.toggleBtn) {
      this.toggleBtn.addEventListener('click', () => {
        this.manualVisible = !this.manualVisible;
        if (!this.manualVisible) this._endDrag();
        this._syncVisibility();
      });
    }

    if (this.muteBtn) {
      this.muteBtn.addEventListener('click', () => {
        this.audio.unlock();
        const muted = this.audio.toggleMute();
        this.muteBtn.textContent = muted ? '🔇' : '🔊';
      });
    }

    if (this.dismissRotate) {
      this.dismissRotate.addEventListener('click', () => {
        this.rotateDismissed = true;
        this.rotateHint?.classList.add('hidden');
      });
    }

    window.addEventListener('resize', () => this._checkOrientation());

    if (!this.root) return;

    // Zone de glisser du doigt (déplacement + visée 8 directions / diagonales)
    if (this.moveZone) {
      this.moveZone.addEventListener('pointerdown', (e) => {
        if (this.dragPointerId !== null) return;
        e.preventDefault();
        this.dragPointerId = e.pointerId;
        this.originX = e.clientX;
        this.originY = e.clientY;
        try {
          this.moveZone.setPointerCapture(e.pointerId);
        } catch {
          // Ignore si capture non disponible (ex. événements synthétiques)
        }
        this.fingerHint?.classList.add('faded');
        this._showRing(this.originX, this.originY, 0, 0);
        this.input.setTouchVector(0, 0, true);
      });

      this.moveZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.dragPointerId) return;
        e.preventDefault();
        let dx = e.clientX - this.originX;
        let dy = e.clientY - this.originY;
        let dist = Math.hypot(dx, dy);

        // Suivi dynamique de l'ancre si le doigt glisse loin : demi-tour instantané !
        if (dist > STICK_MAX_RADIUS * 1.35) {
          const pull = dist - STICK_MAX_RADIUS * 1.15;
          this.originX += (dx / dist) * pull;
          this.originY += (dy / dist) * pull;
          dx = e.clientX - this.originX;
          dy = e.clientY - this.originY;
          dist = Math.hypot(dx, dy);
        }

        const clampedDist = Math.min(dist, STICK_MAX_RADIUS);
        const kx = dist > 0.001 ? (dx / dist) * clampedDist : 0;
        const ky = dist > 0.001 ? (dy / dist) * clampedDist : 0;
        this._showRing(this.originX, this.originY, kx, ky);

        if (dist < STICK_DEADZONE) {
          this.input.setTouchVector(0, 0, true);
        } else {
          this.input.setTouchVector(kx / STICK_MAX_RADIUS, ky / STICK_MAX_RADIUS, true);
        }
      });

      const releaseDrag = (e) => {
        if (e.pointerId !== this.dragPointerId) return;
        e.preventDefault();
        this._endDrag();
      };
      this.moveZone.addEventListener('pointerup', releaseDrag);
      this.moveZone.addEventListener('pointercancel', releaseDrag);
      this.moveZone.addEventListener('lostpointercapture', releaseDrag);
    }

    // Boutons d'action à droite (ATK, SAUT, SUPER)
    const actionBtns = this.root.querySelectorAll('[data-action]');
    actionBtns.forEach((btn) => {
      const action = btn.dataset.action;
      const press = (e) => {
        e.preventDefault();
        btn.classList.add('active');
        this.input.setTouchAction(action, true);
      };
      const release = (e) => {
        e.preventDefault();
        btn.classList.remove('active');
        this.input.setTouchAction(action, false);
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });

    this.catBtns.forEach((btn) => {
      const idx = Number(btn.dataset.cat);
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.input.requestCatSwitch(idx);
      });
    });
  }

  _showRing(cx, cy, kx, ky) {
    if (!this.fingerRing || !this.fingerKnob) return;
    this.fingerRing.classList.remove('hidden');
    this.fingerRing.style.left = `${cx}px`;
    this.fingerRing.style.top = `${cy}px`;
    this.fingerKnob.style.transform = `translate3d(${kx}px, ${ky}px, 0)`;
  }

  _endDrag() {
    this.dragPointerId = null;
    this.fingerRing?.classList.add('hidden');
    if (this.fingerKnob) {
      this.fingerKnob.style.transform = 'translate3d(0, 0, 0)';
    }
    this.input.setTouchVector(0, 0, false);
  }

  _syncVisibility() {
    if (!this.root) return;
    if (this.manualVisible) {
      this.root.classList.remove('hidden');
    } else {
      this.root.classList.add('hidden');
    }
  }

  _checkOrientation() {
    if (!this.rotateHint || this.rotateDismissed) return;
    const isPortraitMobile = this.isTouchDevice && window.innerHeight > window.innerWidth;
    if (isPortraitMobile) {
      this.rotateHint.classList.remove('hidden');
    } else {
      this.rotateHint.classList.add('hidden');
    }
  }

  updateVisualState(mode, player) {
    if (!this.root) return;
    // Sur l'écran de sélection ou en pause, cacher l'overlay et réinitialiser le glisser
    if (mode !== 'playing') {
      if (this.dragPointerId !== null) this._endDrag();
      this.root.classList.add('hidden');
      return;
    }
    this._syncVisibility();

    if (this.superBtn) {
      if (player.staticEnergy >= 100) {
        this.superBtn.classList.add('ready');
      } else {
        this.superBtn.classList.remove('ready');
      }
    }

    this.catBtns.forEach((btn, i) => {
      btn.classList.toggle('active', i === player.activeIndex);
    });
  }
}

