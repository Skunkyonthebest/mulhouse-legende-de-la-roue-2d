// Pont entre le dock tactile SOUS l'écran de jeu (croix 8 directions + actions multi-touch) et InputManager

const DIR_FLAGS = {
  up: [false, false, true, false],
  down: [false, false, false, true],
  left: [true, false, false, false],
  right: [false, true, false, false],
  'up-left': [true, false, true, false],
  'up-right': [false, true, true, false],
  'down-left': [true, false, false, true],
  'down-right': [false, true, false, true],
};

export class TouchControlsUI {
  constructor(input, audio) {
    this.input = input;
    this.audio = audio;
    this.root = document.getElementById('touch-controls');
    this.dpad = document.getElementById('dpad');
    this.dpadBtns = Array.from(this.dpad?.querySelectorAll('[data-dir]') || []);

    this.toggleBtn = document.getElementById('btn-touch-toggle');
    this.fullscreenBtn = document.getElementById('btn-fullscreen');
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
    this.dpadPointerId = null;
    this.activeDir = null;

    this._bindEvents();
    this._syncVisibility();
    this._checkOrientation();
  }

  _bindEvents() {
    if (this.toggleBtn) {
      this.toggleBtn.addEventListener('click', () => {
        this.manualVisible = !this.manualVisible;
        if (!this.manualVisible) this._clearDpad();
        this._syncVisibility();
      });
    }

    if (this.fullscreenBtn) {
      const canFs = Boolean(
        document.documentElement.requestFullscreen ||
        document.documentElement.webkitRequestFullscreen
      );
      if (!canFs) {
        this.fullscreenBtn.classList.add('hidden');
      } else {
        this.fullscreenBtn.addEventListener('click', async () => {
          if (!document.fullscreenElement && !document.webkitFullscreenElement) {
            await this.enterFullscreenLandscape();
          } else {
            try {
              if (document.exitFullscreen) await document.exitFullscreen();
              else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
            } catch {
              // Ignore
            }
          }
        });
      }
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

    // Croix directionnelle 8 directions : appui direct OU glissement du pouce entre les touches !
    if (this.dpad) {
      const updateFromPoint = (clientX, clientY) => {
        const el = document.elementFromPoint(clientX, clientY);
        const btn = el?.closest?.('[data-dir]');
        if (btn && btn.dataset.dir && DIR_FLAGS[btn.dataset.dir]) {
          this._setActiveDir(btn.dataset.dir);
          return;
        }
        // Si le pouce déborde légèrement hors du bloc, calculer la direction 8-way depuis le centre du D-pad
        const rect = this.dpad.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = clientX - cx;
        const dy = clientY - cy;
        if (Math.hypot(dx, dy) < 8) {
          this._setActiveDir(null);
          return;
        }
        const angle = Math.atan2(dy, dx); // -PI..PI
        const sector = Math.round(angle / (Math.PI / 4));
        const map = {
          0: 'right',
          1: 'down-right',
          2: 'down',
          3: 'down-left',
          4: 'left',
          '-4': 'left',
          '-3': 'up-left',
          '-2': 'up',
          '-1': 'up-right',
        };
        this._setActiveDir(map[sector] || null);
      };

      this.dpad.addEventListener('pointerdown', (e) => {
        if (this.dpadPointerId !== null) return;
        e.preventDefault();
        this.dpadPointerId = e.pointerId;
        try {
          this.dpad.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pour événements synthétiques
        }
        updateFromPoint(e.clientX, e.clientY);
      });

      this.dpad.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.dpadPointerId) return;
        e.preventDefault();
        updateFromPoint(e.clientX, e.clientY);
      });

      const releaseDpad = (e) => {
        if (e.pointerId !== this.dpadPointerId) return;
        e.preventDefault();
        this._clearDpad();
      };
      this.dpad.addEventListener('pointerup', releaseDpad);
      this.dpad.addEventListener('pointercancel', releaseDpad);
      this.dpad.addEventListener('lostpointercapture', releaseDpad);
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

  _setActiveDir(dirKey) {
    if (this.activeDir === dirKey) return;
    this.activeDir = dirKey;
    for (const btn of this.dpadBtns) {
      btn.classList.toggle('active', btn.dataset.dir === dirKey);
    }
    if (!dirKey || !DIR_FLAGS[dirKey]) {
      this.input.setTouchDirections(false, false, false, false);
      return;
    }
    const [left, right, up, down] = DIR_FLAGS[dirKey];
    this.input.setTouchDirections(left, right, up, down);
  }

  _clearDpad() {
    this.dpadPointerId = null;
    this._setActiveDir(null);
  }

  async enterFullscreenLandscape() {
    try {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        const el = document.documentElement;
        if (el.requestFullscreen) {
          await el.requestFullscreen({ navigationUI: 'hide' });
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      }
    } catch {
      // Ignore si refusé par le navigateur (ex. iOS Safari sans PWA)
    }
    try {
      if (this.isTouchDevice && screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
      }
    } catch {
      // Ignore si verrouillage d'orientation non supporté
    }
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
    // Sur l'écran de sélection ou en pause, cacher le dock et réinitialiser le D-pad
    if (mode !== 'playing') {
      if (this.dpadPointerId !== null || this.activeDir !== null) this._clearDpad();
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


