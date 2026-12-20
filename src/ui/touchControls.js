// Pont entre l'overlay HTML tactile mobile multi-touch et InputManager

export class TouchControlsUI {
  constructor(input, audio) {
    this.input = input;
    this.audio = audio;
    this.root = document.getElementById('touch-controls');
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

    this._bindEvents();
    this._syncVisibility();
    this._checkOrientation();
  }

  _bindEvents() {
    if (this.toggleBtn) {
      this.toggleBtn.addEventListener('click', () => {
        this.manualVisible = !this.manualVisible;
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
    // Sur l'écran de sélection, les cartes sont directement cliquables/tactiles
    if (mode !== 'playing') {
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
