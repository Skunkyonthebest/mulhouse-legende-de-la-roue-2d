// Pont entre le dock tactile SOUS l'écran de jeu (croix 8 directions + actions multi-touch) et InputManager

export const DIR_FLAGS = {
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
    this.attackBtn = this.root?.querySelector('.btn-attack') || null;
    this.superBtn = this.root?.querySelector('.btn-super') || null;
    this.catBtns = Array.from(this.root?.querySelectorAll('.tcat') || []);

    this.isTouchDevice =
      (typeof window !== 'undefined' &&
        ((typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
          'ontouchstart' in window)) ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);

    this.manualVisible = this.isTouchDevice;
    this.rotateDismissed = false;
    this.dpadPointerId = null;
    this.activeDir = null;
    this.activeActionPointers = new Map(); // pointerId -> { btn, action }

    this._bindEvents();
    this._syncVisibility();
    this._checkOrientation();
  }

  _resolveDirFromEvent(e, preferTarget = false) {
    if (preferTarget) {
      const directBtn = e.target?.closest?.('[data-dir]');
      if (directBtn && directBtn.dataset?.dir && DIR_FLAGS[directBtn.dataset.dir]) {
        return directBtn.dataset.dir;
      }
    }

    const hasCoords = Number.isFinite(e.clientX) && Number.isFinite(e.clientY);
    if (hasCoords && typeof document !== 'undefined' && typeof document.elementFromPoint === 'function') {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const btn = el?.closest?.('[data-dir]');
      if (btn && btn.dataset?.dir && DIR_FLAGS[btn.dataset.dir]) {
        return btn.dataset.dir;
      }
    }

    // Repli angulaire 8 directions autour du centre du D-pad (pouce qui glisse ou déborde légèrement)
    if (hasCoords && this.dpad && typeof this.dpad.getBoundingClientRect === 'function') {
      const rect = this.dpad.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        if (Math.hypot(dx, dy) < 8) {
          return null;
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
        return map[sector] || null;
      }
    }

    return null;
  }

  _bindEvents() {
    if (this.toggleBtn) {
      this.toggleBtn.addEventListener('click', () => {
        this.manualVisible = !this.manualVisible;
        if (!this.manualVisible) this._clearAllTouch();
        this._syncVisibility();
      });
    }

    if (this.fullscreenBtn) {
      const canFs = Boolean(
        document.documentElement?.requestFullscreen ||
          document.documentElement?.webkitRequestFullscreen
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

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => this._checkOrientation());
      window.addEventListener('blur', () => this._clearAllTouch());
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this._clearAllTouch();
      });
    }

    if (!this.root) return;

    // Empêcher le menu contextuel / sélection sur appui long (ex. maintien prolongé de « Bas » pour rester accroupi)
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('selectstart', (e) => e.preventDefault());

    // Croix directionnelle 8 directions : suivi robuste par pointerId sur window
    // (aucune annulation intempestive par lostpointercapture et aucune fuite de pointerId hors D-pad)
    if (this.dpad) {
      this.dpad.addEventListener('pointerdown', (e) => {
        if (e.cancelable) e.preventDefault();
        this.dpadPointerId = e.pointerId;
        this._setActiveDir(this._resolveDirFromEvent(e, true));
      });

      const onDpadMove = (e) => {
        if (this.dpadPointerId === null || e.pointerId !== this.dpadPointerId) return;
        if (e.cancelable) e.preventDefault();
        this._setActiveDir(this._resolveDirFromEvent(e, false));
      };

      const onDpadRelease = (e) => {
        if (this.dpadPointerId === null || e.pointerId !== this.dpadPointerId) return;
        this._clearDpad();
      };

      if (typeof window !== 'undefined') {
        window.addEventListener('pointermove', onDpadMove, { passive: false });
        window.addEventListener('pointerup', onDpadRelease);
        window.addEventListener('pointercancel', onDpadRelease);
      } else {
        this.dpad.addEventListener('pointermove', onDpadMove);
        this.dpad.addEventListener('pointerup', onDpadRelease);
        this.dpad.addEventListener('pointercancel', onDpadRelease);
      }
    }

    // Boutons d'action à droite (ATK, SAUT, SUPER) : multi-touch isolé par pointerId
    const actionBtns = this.root.querySelectorAll('[data-action]');
    actionBtns.forEach((btn) => {
      const action = btn.dataset.action;
      btn.addEventListener('pointerdown', (e) => {
        if (e.cancelable) e.preventDefault();
        this.activeActionPointers.set(e.pointerId, { btn, action });
        btn.classList.add('active');
        this.input.setTouchAction(action, true);
      });
    });

    const releaseActionPointer = (e) => {
      const entry = this.activeActionPointers.get(e.pointerId);
      if (!entry) return;
      this.activeActionPointers.delete(e.pointerId);
      let stillHeld = false;
      for (const other of this.activeActionPointers.values()) {
        if (other.action === entry.action) {
          stillHeld = true;
          break;
        }
      }
      if (!stillHeld) {
        entry.btn.classList.remove('active');
        this.input.setTouchAction(entry.action, false);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pointerup', releaseActionPointer);
      window.addEventListener('pointercancel', releaseActionPointer);
    }

    this.catBtns.forEach((btn) => {
      const idx = Number(btn.dataset.cat);
      btn.addEventListener('pointerdown', (e) => {
        if (e.cancelable) e.preventDefault();
        this.input.requestCatSwitch(idx);
      });
    });
  }

  _setActiveDir(dirKey) {
    const normalized = dirKey && DIR_FLAGS[dirKey] ? dirKey : null;
    if (this.activeDir !== normalized) {
      this.activeDir = normalized;
      for (const btn of this.dpadBtns) {
        btn.classList.toggle('active', btn.dataset.dir === normalized);
      }
    }
    if (!normalized) {
      this.input.setTouchDirections(false, false, false, false);
      return;
    }
    const [left, right, up, down] = DIR_FLAGS[normalized];
    this.input.setTouchDirections(left, right, up, down);
  }

  _clearDpad() {
    this.dpadPointerId = null;
    this._setActiveDir(null);
  }

  _clearAllTouch() {
    this._clearDpad();
    for (const entry of this.activeActionPointers.values()) {
      entry.btn.classList.remove('active');
    }
    this.activeActionPointers.clear();
    this.input.clearTouch();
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
    const isPortraitMobile =
      this.isTouchDevice &&
      typeof window !== 'undefined' &&
      window.innerHeight > window.innerWidth;
    if (isPortraitMobile) {
      this.rotateHint.classList.remove('hidden');
    } else {
      this.rotateHint.classList.add('hidden');
    }
  }

  updateVisualState(mode, player) {
    if (!this.root) return;
    // Sur l'écran de sélection ou en pause, cacher le dock et réinitialiser le tactile
    if (mode !== 'playing') {
      if (this.dpadPointerId !== null || this.activeDir !== null || this.activeActionPointers.size > 0) {
        this._clearAllTouch();
      }
      this.root.classList.add('hidden');
      return;
    }
    this._syncVisibility();

    if (this.attackBtn) {
      this.attackBtn.classList.toggle('crouch-locked', Boolean(player.crouching));
    }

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
