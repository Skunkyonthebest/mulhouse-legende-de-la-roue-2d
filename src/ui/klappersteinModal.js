// Modale isolée « La Pierre des Bavards — Duel de Mauvaises Langues » (Option A)
// Scène pixel-perfect 480x270 (Place de la Réunion sans humains, 3 chats, Poe, Schnouki Commère & Klapperstein)
// + overlay texte HD léger (#hd-klapperstein & #hd-flash-banner) pour une lisibilité maximale.
// Unique source de vérité : src/data/klapperstein.json (+ moteur pur src/systems/klappersteinDuel.js).

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import { CATS_CONFIG } from '../player/catsConfig.js';
import klappersteinData from '../data/klapperstein.json' with { type: 'json' };
import { KlappersteinDuelEngine } from '../systems/klappersteinDuel.js';

export const KLAPPERSTEIN_MODAL = 'KLAPPERSTEIN_MODAL';

const FADE_IN_DURATION = 0.45;
const FADE_OUT_DURATION = 0.35;
const FLASH_BANNER_DURATION = 4.2;

const STAGE = { x: 0, y: 20, w: VIEW_W, h: 142, floorY: 150 };

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeStorageGet(key) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Stockage indisponible (tests headless / navigation privée)
  }
}

function safeStorageRemove(key) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignorer hors navigateur
  }
}

export class KlappersteinModal {
  constructor(data = klappersteinData, options = {}) {
    this.data = data;
    this.storageKey = data.storageKey || 'elsass_attack_klapperstein_v1';
    this.active = false;
    this.elapsed = 0;
    this.fadeElapsed = 0;
    this.fadeAlpha = 0;
    this.closingFade = null;

    // Callbacks & audio courant (pour clics DOM)
    this.onCloseCallback = null;
    this.onCompleteCallback = null;
    this.lastAudio = null;
    this.lastActiveCatCfg = CATS_CONFIG[0];

    // Bandeau FLASH INFO éphémère (rendu en texte HD)
    this.flashBannerText = '';
    this.flashBannerTimer = 0;
    this.flashBannerDuration = FLASH_BANNER_DURATION;

    // Moteur pur du duel
    this.duel = new KlappersteinDuelEngine(this.data.duel, { rng: options.rng });
    this.showIntro = true;
    this.completed = false;
    this.rewardGranted = false;

    // Animations de scène (trio de chats, poids du Klapperstein au cou + départ humilié)
    this.weightImpactTimer = 0;
    this.catPoseTimer = 0;
    this.catPoseType = 'idle'; // 'idle' | 'attack' | 'hurt' | 'happy'
    this.schnoukiWalkOff = 0;

    // Éléments DOM HD (initialisés paresseusement dans le navigateur uniquement)
    this._domRoot = null;
    this._domFlash = null;
    this._domBound = false;
    this._lastDomKey = '';
    this._lastFlashKey = '';

    this._loadFromStorage();
  }

  _ensureDom() {
    if (typeof document === 'undefined') return false;
    if (!this._domRoot) {
      this._domRoot = document.getElementById('hd-klapperstein');
      this._domFlash = document.getElementById('hd-flash-banner');
    }
    if (this._domRoot && !this._domBound) {
      this._domBound = true;
      this._domRoot.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-klap-action]');
        if (!btn || !this.active) return;
        e.stopPropagation();
        const action = btn.dataset.klapAction;
        if (action === 'quit') {
          this.lastAudio?.playSwitch?.();
          this.close(true);
        } else if (action === 'restart') {
          this.restartDuel(this.lastAudio);
        } else if (action === 'primary') {
          this._handlePrimaryAction(this.lastAudio);
        } else if (action === 'choice') {
          const idx = Number(btn.dataset.choiceIndex);
          if (Number.isInteger(idx)) {
            this._pickChoice(idx, this.lastAudio);
          }
        }
      });
    }
    return Boolean(this._domRoot);
  }

  _hideDom() {
    if (!this._ensureDom()) return;
    if (!this._domRoot.classList.contains('hidden')) {
      this._domRoot.classList.add('hidden');
      this._domRoot.innerHTML = '';
      this._lastDomKey = '';
    }
  }

  _syncFlashDom(position = 'bottom') {
    if (typeof document === 'undefined') return;
    if (!this._domFlash) {
      this._domFlash = document.getElementById('hd-flash-banner');
    }
    if (!this._domFlash) return;

    if (this.flashBannerTimer <= 0 || !this.flashBannerText) {
      if (!this._domFlash.classList.contains('hidden')) {
        this._domFlash.classList.add('hidden');
        this._lastFlashKey = '';
      }
      return;
    }

    const alpha =
      this.flashBannerTimer < 0.45
        ? Math.max(0, this.flashBannerTimer / 0.45)
        : Math.min(1, (this.flashBannerDuration - this.flashBannerTimer) / 0.22);

    const key = `${this.flashBannerText}|${position}`;
    if (key !== this._lastFlashKey) {
      this._lastFlashKey = key;
      this._domFlash.textContent = this.flashBannerText;
      this._domFlash.classList.toggle('hd-flash-top', position === 'top');
    }
    this._domFlash.classList.remove('hidden');
    this._domFlash.style.opacity = alpha.toFixed(2);
  }

  _syncModalDom(activeCatCfg) {
    if (!this._ensureDom()) return;
    if (!this.active) {
      this._hideDom();
      return;
    }

    const cat = activeCatCfg || this.lastActiveCatCfg || CATS_CONFIG[0];
    const catName = (cat?.name || 'Skunk').toUpperCase();
    const catColor = cat?.accent || '#ffca28';
    const oppName = (this.data.duel.opponent || 'Schnouki Commère').toUpperCase();
    const pts = this.duel.pointsToWin;

    const choiceSig = this.duel.shuffledChoices.map((c) => c._origIdx).join(',');
    const domKey = [
      catName,
      this.showIntro ? 'intro' : this.duel.phase,
      this.duel.roundNumber,
      this.duel.currentRound?.id || '',
      choiceSig,
      this.duel.playerScore,
      this.duel.enemyScore,
      this.duel.lastResult?.choiceIndex ?? '',
      this.duel.lastResult?.isCorrect ?? '',
    ].join('|');

    if (domKey !== this._lastDomKey) {
      this._lastDomKey = domKey;

      const catPips = Array.from({ length: pts }, (_, i) =>
        `<span class="klap-pip ${i < this.duel.playerScore ? 'cat-on' : ''}"></span>`
      ).join('');
      const enemyPips = Array.from({ length: pts }, (_, i) =>
        `<span class="klap-pip ${i < this.duel.enemyScore ? 'enemy-on' : ''}"></span>`
      ).join('');

      // --- Bulles de scène HD ---
      let stageHtml = '';
      if (this.showIntro) {
        stageHtml += `
          <div class="klap-bubble klap-bubble-poe-intro">
            <div class="klap-bubble-speaker" style="color:#ffca28;">Poe (perché sur le lampadaire)</div>
            <div class="klap-bubble-text">${escapeHtml(this.data.duel.introPoe)}</div>
          </div>
        `;
      } else if (this.duel.phase === 'choose' && this.duel.currentRound) {
        stageHtml += `
          <div class="klap-bubble klap-bubble-enemy">
            <div class="klap-bubble-speaker" style="color:#ff8a80;">${escapeHtml(oppName)} — Manche ${this.duel.roundNumber}</div>
            <div class="klap-bubble-text">« ${escapeHtml(this.duel.currentRound.attack)} »</div>
          </div>
        `;
      } else if (this.duel.lastResult) {
        const res = this.duel.lastResult;
        const moodCls = res.isCorrect ? 'vexed' : 'mocking';
        const speakerLabel =
          this.duel.phase === 'won'
            ? `${oppName} — Humilié en public !`
            : res.isCorrect
            ? `${oppName} vexé ! (+1 pour ${catName})`
            : `${oppName} moqueur ! (+1 pour lui)`;
        const speakerColor = res.isCorrect ? '#69f0ae' : '#ff8a80';
        stageHtml += `
          <div class="klap-bubble klap-bubble-enemy ${moodCls}">
            <div class="klap-bubble-speaker" style="color:${speakerColor};">${escapeHtml(speakerLabel)}</div>
            <div class="klap-bubble-text">« ${escapeHtml(res.reaction)} »</div>
          </div>
        `;

        if (!res.isCorrect && res.poeComment) {
          stageHtml += `
            <div class="klap-bubble klap-bubble-poe-tip">
              <div class="klap-bubble-speaker" style="color:#ffca28;">Poe</div>
              <div class="klap-bubble-text">${escapeHtml(res.poeComment)}</div>
            </div>
          `;
        }

        if (res.isCorrect) {
          const cheer = this.duel.phase === 'won' ? 'BRAVO !!' : 'BIEN DIT !';
          stageHtml += `<div class="klap-bubble-trio">${cheer}</div>`;
        }
      } else if (this.duel.phase === 'won') {
        stageHtml += `
          <div class="klap-bubble klap-bubble-enemy vexed">
            <div class="klap-bubble-speaker" style="color:#69f0ae;">Place de la Réunion — Victoire !</div>
            <div class="klap-bubble-text">Le Schnouki Commère repart tête basse avec le Klapperstein autour du cou !</div>
          </div>
          <div class="klap-bubble-trio">BRAVO !!</div>
        `;
      }

      // --- Panneau inférieur HD ---
      let bottomHtml = '';
      if (this.showIntro) {
        bottomHtml = `
          <div class="klap-center-box">
            <div class="klap-headline">${escapeHtml(this.data.title || 'La Pierre des Bavards')}</div>
            <div class="klap-subline">
              Premier à ${pts} bonnes répliques • Aucun chrono • Souris, tactile ou touches 1 à 4
            </div>
            <button type="button" class="hd-btn hd-btn-primary" data-klap-action="primary">
              Lancer le duel !
            </button>
          </div>
        `;
      } else if (this.duel.phase === 'choose') {
        const cards = this.duel.shuffledChoices
          .map(
            (choice, idx) => `
              <button type="button" class="klap-choice-btn" data-klap-action="choice" data-choice-index="${idx}">
                <span class="klap-choice-num">${idx + 1}</span>
                <span>${escapeHtml(choice.text)}</span>
              </button>
            `
          )
          .join('');
        bottomHtml = `<div class="klap-choices-grid">${cards}</div>`;
      } else if (this.duel.phase === 'feedback' && this.duel.lastResult) {
        const res = this.duel.lastResult;
        bottomHtml = `
          <div class="klap-center-box">
            <div class="klap-reply-recap ${res.isCorrect ? '' : 'wrong'}">
              <div class="klap-reply-recap-label" style="color:${catColor};">${escapeHtml(catName)} a répliqué :</div>
              <div class="klap-reply-recap-text">« ${escapeHtml(res.choiceText)} »</div>
            </div>
            <button type="button" class="hd-btn hd-btn-primary" data-klap-action="primary">
              Manche suivante →
            </button>
          </div>
        `;
      } else if (this.duel.phase === 'lost') {
        bottomHtml = `
          <div class="klap-center-box">
            <div class="klap-headline" style="color:#ff8a80;">
              Le Schnouki Commère l'emporte (${this.duel.playerScore}–${this.duel.enemyScore}) !
            </div>
            <div class="klap-subline">
              Aucune pénalité ! Relève le défi et retourne ses piques contre lui.
            </div>
            <button type="button" class="hd-btn hd-btn-primary hd-btn-retry" data-klap-action="primary">
              Rejouer le duel
            </button>
          </div>
        `;
      } else if (this.duel.phase === 'won') {
        const reward = this.data.reward || {};
        bottomHtml = `
          <div class="klap-center-box">
            <div class="klap-headline" style="color:#69f0ae;">
              Victoire ${this.duel.playerScore}–${this.duel.enemyScore} ! Le Klapperstein au cou !
            </div>
            <div class="klap-reward-pill">
              Carnet débloqué : Le Klapperstein • Bonus +${reward.healAmount || 0} PV &amp; +${reward.superGaugeBonus || 0}% Statique
            </div>
            <button type="button" class="hd-btn hd-btn-primary hd-btn-win" data-klap-action="primary">
              Reprendre Mulhouse
            </button>
          </div>
        `;
      }

      this._domRoot.innerHTML = `
        <div class="klap-header">
          <div class="klap-title-group">
            <span class="klap-stone-badge" aria-hidden="true">👅</span>
            <span class="klap-title">La Pierre des Bavards</span>
          </div>
          <div class="klap-scorebar">
            <span style="color:${catColor};">${escapeHtml(catName)}</span>
            <span class="klap-pips">${catPips}</span>
            <span style="color:#90a4ae;">vs</span>
            <span class="klap-pips">${enemyPips}</span>
            <span style="color:#ff8a80;">SCHNOUKI</span>
          </div>
          <div class="klap-header-actions">
            <button type="button" class="hd-btn" data-klap-action="restart">Recommencer</button>
            <button type="button" class="hd-btn hd-btn-danger" data-klap-action="quit">Quitter</button>
          </div>
        </div>
        <div class="klap-stage-overlay">${stageHtml}</div>
        <div class="klap-bottom-panel">${bottomHtml}</div>
      `;
    }

    this._domRoot.classList.remove('hidden');
    this._domRoot.style.opacity = Math.max(0.05, this.fadeAlpha).toFixed(2);
  }

  _saveToStorage() {
    safeStorageSet(this.storageKey, {
      version: 2,
      id: this.data.id,
      showIntro: this.showIntro,
      completed: this.completed,
      rewardGranted: this.rewardGranted,
      duel: this.duel.serialize(),
    });
  }

  _loadFromStorage() {
    const saved = safeStorageGet(this.storageKey);
    if (!saved || saved.version !== 2 || saved.id !== this.data.id) return false;

    this.completed = Boolean(saved.completed);
    this.rewardGranted = Boolean(saved.rewardGranted);
    this.showIntro = saved.showIntro !== undefined ? Boolean(saved.showIntro) : false;
    if (saved.duel) {
      this.duel.restore(saved.duel);
      if (this.duel.status === 'won') {
        this.completed = true;
        this.showIntro = false;
      }
    }
    return true;
  }

  isOpen() {
    return this.active;
  }

  isFadingOut() {
    return Boolean(this.closingFade);
  }

  isCompleted() {
    return this.completed;
  }

  showFlashBanner(text, duration = FLASH_BANNER_DURATION) {
    if (!text) return;
    this.flashBannerText = String(text);
    this.flashBannerDuration = duration;
    this.flashBannerTimer = duration;
    this._syncFlashDom(this.active && !this.showIntro ? 'top' : 'bottom');
  }

  updateFlashBanner(dt) {
    if (this.flashBannerTimer > 0) {
      this.flashBannerTimer = Math.max(0, this.flashBannerTimer - dt);
    }
    this._syncFlashDom(this.active && !this.showIntro ? 'top' : 'bottom');
  }

  updateClosingFade(dt) {
    if (!this.closingFade) return false;
    this.closingFade.elapsed += dt;
    if (this.closingFade.elapsed >= this.closingFade.duration) {
      this.closingFade = null;
      return false;
    }
    return true;
  }

  renderClosingFade(ctx) {
    if (!this.closingFade) return;
    const t = Math.min(1, this.closingFade.elapsed / this.closingFade.duration);
    const alpha = (1 - t) * 0.65;
    ctx.save();
    ctx.fillStyle = `rgba(9, 7, 20, ${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }

  renderFlashBanner(_ctx) {
    // Rendu pris en charge en texte HD net via #hd-flash-banner
    this._syncFlashDom(this.active && !this.showIntro ? 'top' : 'bottom');
  }

  open({
    forceRestart = false,
    onClose = null,
    onComplete = null,
    flashInfo = null,
    audio = null,
  } = {}) {
    this.active = true;
    this.closingFade = null;
    this.elapsed = 0;
    this.fadeElapsed = 0;
    this.fadeAlpha = 0;
    this.weightImpactTimer = 0;
    this.catPoseTimer = 0;
    this.catPoseType = 'idle';
    this.onCloseCallback = onClose;
    this.onCompleteCallback = onComplete;
    this.lastAudio = audio || this.lastAudio;

    if (forceRestart) {
      this.restartDuel(null);
    } else if (this.duel.status === 'won') {
      this.showIntro = false;
      this.schnoukiWalkOff = 0;
    } else if (this.duel.playerScore === 0 && this.duel.enemyScore === 0 && this.duel.roundNumber <= 1) {
      this.showIntro = true;
    }

    const startMsg = this.data.ui?.flashInfoOnStart;
    if (startMsg) {
      flashInfo?.setUrgentMessage?.(startMsg);
      this.showFlashBanner(startMsg, 3.8);
    }
    this._lastDomKey = '';
    audio?.playGo?.();
    return true;
  }

  close(triggerCallback = true) {
    if (this.active) {
      this.closingFade = { elapsed: 0, duration: FADE_OUT_DURATION };
    }
    this.active = false;
    this._hideDom();
    this._saveToStorage();
    const cb = this.onCloseCallback;
    this.onCloseCallback = null;
    if (triggerCallback && typeof cb === 'function') {
      cb();
    }
  }

  restartDuel(audio = null) {
    const keepReward = this.rewardGranted;
    safeStorageRemove(this.storageKey);
    this.duel.reset();
    this.showIntro = true;
    this.completed = false;
    this.rewardGranted = keepReward;
    this.weightImpactTimer = 0;
    this.catPoseTimer = 0;
    this.catPoseType = 'idle';
    this.schnoukiWalkOff = 0;
    this._lastDomKey = '';
    this._saveToStorage();
    audio?.playSwitch?.();
  }

  _beginFromIntro(audio = null) {
    if (!this.showIntro) return;
    this.showIntro = false;
    this._saveToStorage();
    audio?.playGo?.();
  }

  _pickChoice(index, audio = null) {
    if (this.showIntro || this.duel.phase !== 'choose') return;
    const res = this.duel.submitChoice(index);
    if (!res.ok) return;

    if (res.isCorrect) {
      this.weightImpactTimer = 0.85;
      this.catPoseType = res.status === 'won' ? 'happy' : 'attack';
      this.catPoseTimer = 0.9;
      audio?.playCollect?.();
      if (res.status === 'won') {
        this.completed = true;
        this.schnoukiWalkOff = 0;
        audio?.playGo?.();
      }
    } else {
      this.catPoseType = 'hurt';
      this.catPoseTimer = 0.65;
      audio?.playHurt?.();
    }

    this._saveToStorage();
  }

  _handlePrimaryAction(audio = null) {
    if (this.showIntro) {
      this._beginFromIntro(audio);
      return;
    }

    if (this.duel.phase === 'feedback') {
      this.duel.advanceAfterFeedback();
      this.catPoseType = 'idle';
      this._saveToStorage();
      audio?.playSwitch?.();
    } else if (this.duel.phase === 'lost') {
      this.duel.reset();
      this.showIntro = false;
      this.weightImpactTimer = 0;
      this.catPoseType = 'idle';
      this._saveToStorage();
      audio?.playSwitch?.();
    } else if (this.duel.phase === 'won') {
      this._finishVictory(audio);
    }
  }

  _finishVictory(audio = null) {
    const applyBonus = !this.rewardGranted;
    this.rewardGranted = true;
    this.completed = true;
    this._saveToStorage();

    const winMsg = this.data.ui?.flashInfoOnWin;
    if (winMsg) {
      this.showFlashBanner(winMsg, 4.4);
    }

    const completeCb = this.onCompleteCallback;
    this.onCompleteCallback = null;
    this.close(true);

    if (typeof completeCb === 'function') {
      completeCb({
        reward: this.data.reward,
        applyBonus,
        flashInfoOnWin: winMsg,
      });
    }
    audio?.playGo?.();
  }

  // ---------------- ENTRÉES CLAVIER & POINTEUR ----------------

  update(dt, input, audio = null) {
    this.lastAudio = audio || this.lastAudio;
    this.updateFlashBanner(dt);
    if (!this.active) return false;

    this.elapsed += dt;
    this.fadeElapsed += dt;
    this.fadeAlpha = easeOutCubic(this.fadeElapsed / FADE_IN_DURATION);

    if (this.weightImpactTimer > 0) {
      this.weightImpactTimer = Math.max(0, this.weightImpactTimer - dt);
    }
    if (this.catPoseTimer > 0) {
      this.catPoseTimer = Math.max(0, this.catPoseTimer - dt);
      if (this.catPoseTimer === 0 && this.duel.status !== 'won') {
        this.catPoseType = 'idle';
      }
    }
    if (this.duel.phase === 'won' && !this.showIntro) {
      this.schnoukiWalkOff = Math.min(185, this.schnoukiWalkOff + dt * 34);
    }

    if (!input) return true;

    if (input.justPressed.has('Escape')) {
      audio?.playSwitch?.();
      this.close(true);
      return true;
    }

    if (this.showIntro) {
      if (input.justPressed.has('Enter') || input.justPressed.has('Space')) {
        this._beginFromIntro(audio);
      }
      return true;
    }

    if (this.duel.phase === 'choose') {
      if (input.justPressed.has('Digit1')) this._pickChoice(0, audio);
      else if (input.justPressed.has('Digit2')) this._pickChoice(1, audio);
      else if (input.justPressed.has('Digit3')) this._pickChoice(2, audio);
      else if (input.justPressed.has('Digit4')) this._pickChoice(3, audio);
    } else if (input.justPressed.has('Enter') || input.justPressed.has('Space')) {
      this._handlePrimaryAction(audio);
    }

    return true;
  }

  handlePointerDown(_ux, _uy) {
    // Interactions gérées directement par les boutons HD DOM (#hd-klapperstein)
    return this.active;
  }

  handlePointerMove(_ux, _uy) {
    return this.active;
  }

  handlePointerUp(_ux, _uy) {
    return this.active;
  }

  // ---------------- RENDU CANVAS 480x270 PIXEL-PERFECT (SCÈNE UNIQUEMENT) ----------------

  _drawKlappersteinStone(ctx, cx, cy, scale = 1, withChain = false) {
    const x = Math.floor(cx);
    const y = Math.floor(cy);
    const s = scale;

    if (withChain) {
      ctx.strokeStyle = '#cfd8dc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - Math.round(5 * s), y - Math.round(8 * s));
      ctx.lineTo(x, y - Math.round(4 * s));
      ctx.lineTo(x + Math.round(5 * s), y - Math.round(8 * s));
      ctx.stroke();
    }

    const w = Math.round(10 * s);
    const h = Math.round(11 * s);
    ctx.fillStyle = '#1d1624';
    ctx.fillRect(x - Math.floor(w / 2) - 1, y - Math.floor(h / 2) - 1, w + 2, h + 2);
    ctx.fillStyle = '#a8b3bc';
    ctx.fillRect(x - Math.floor(w / 2), y - Math.floor(h / 2), w, h);
    ctx.fillStyle = '#d7dee3';
    ctx.fillRect(
      x - Math.floor(w / 2) + 1,
      y - Math.floor(h / 2) + 1,
      w - 3,
      Math.max(2, Math.round(3 * s))
    );
    ctx.fillStyle = '#1b140d';
    const eye = Math.max(1, Math.round(2 * s));
    ctx.fillRect(x - Math.round(3 * s), y - Math.round(2 * s), eye, eye);
    ctx.fillRect(x + Math.round(1 * s), y - Math.round(2 * s), eye, eye);
    ctx.fillStyle = '#e53935';
    ctx.fillRect(
      x - Math.max(1, Math.round(1 * s)),
      y + Math.round(1 * s),
      Math.max(2, Math.round(2.5 * s)),
      Math.max(3, Math.round(4 * s))
    );
  }

  _drawCatOnStage(ctx, assets, catCfg, x, floorY, scale = 1, poseType = 'idle', phaseOffset = 0) {
    const bob =
      poseType === 'happy'
        ? Math.round(Math.abs(Math.sin(this.elapsed * 9 + phaseOffset)) * -4)
        : Math.round(Math.sin(this.elapsed * 4 + phaseOffset) * 1);

    // Ombre de contact sous le chat
    ctx.fillStyle = 'rgba(8, 6, 18, 0.48)';
    ctx.beginPath();
    ctx.ellipse(x, floorY + 1, Math.round(16 * scale), Math.round(3.5 * scale), 0, 0, Math.PI * 2);
    ctx.fill();

    const sp = catCfg?.sprites || {};
    const key =
      poseType === 'attack'
        ? sp.attack || sp.idle
        : poseType === 'hurt'
        ? sp.hurt || sp.idle
        : poseType === 'happy'
        ? sp.fat || sp.idle
        : sp.idle;
    const img = assets?.get?.(key) || assets?.get?.(sp.idle);
    if (!img || img.naturalWidth <= 0) return;

    const baseW = Math.min(50, Math.max(34, img.naturalWidth * 0.88));
    const drawW = Math.floor(baseW * scale);
    const drawH = Math.floor((img.naturalHeight / img.naturalWidth) * drawW);
    ctx.drawImage(
      img,
      Math.floor(x - drawW / 2),
      Math.floor(floorY - drawH + bob),
      drawW,
      drawH
    );
  }

  _renderStageScene(ctx, assets, activeCatCfg) {
    // 1. Décor Place de la Réunion contemporain SANS HUMAINS en plein écran complet (0, 0, 480, 270)
    const bg = assets?.get?.('klapperstein_duel_bg');
    if (bg && bg.naturalWidth > 0) {
      ctx.drawImage(bg, 0, 0, VIEW_W, VIEW_H);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      grad.addColorStop(0, '#231942');
      grad.addColorStop(1, '#121629');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // Léger dégradé crépusculaire en bas de l'écran pour que les choix flottants restent ultra-lisibles
    const bottomGrad = ctx.createLinearGradient(0, 178, 0, VIEW_H);
    bottomGrad.addColorStop(0, 'rgba(9, 11, 24, 0)');
    bottomGrad.addColorStop(0.35, 'rgba(9, 11, 24, 0.55)');
    bottomGrad.addColorStop(1, 'rgba(9, 11, 24, 0.88)');
    ctx.fillStyle = bottomGrad;
    ctx.fillRect(0, 178, VIEW_W, VIEW_H - 178);

    // 2. Le trio des 3 chats sur les vrais pavés (dégagés du parasol à gauche et au-dessus des choix bas)
    const floorY = 196;
    const activeId = activeCatCfg?.id || 'skunk';
    const companions = CATS_CONFIG.filter((c) => c.id !== activeId);
    const companionPose =
      this.duel.phase === 'won' ||
      (this.duel.phase === 'feedback' && this.duel.lastResult?.isCorrect)
        ? 'happy'
        : this.duel.phase === 'feedback' && this.duel.lastResult && !this.duel.lastResult.isCorrect
        ? 'hurt'
        : 'idle';

    if (companions[0]) {
      this._drawCatOnStage(ctx, assets, companions[0], 134, floorY - 5, 0.84, companionPose, 0.6);
    }
    if (companions[1]) {
      this._drawCatOnStage(ctx, assets, companions[1], 166, floorY - 2, 0.88, companionPose, 1.4);
    }

    // Chat actif au premier plan face au Schnouki Commère
    this._drawCatOnStage(
      ctx,
      assets,
      activeCatCfg || CATS_CONFIG[0],
      206,
      floorY + 2,
      1.04,
      this.catPoseType,
      0
    );

    // 3. Schnouki Commère à droite + Klapperstein qui pèse sur son cou
    const playerPts = this.duel.playerScore;
    const walkingOff = this.duel.phase === 'won' && !this.showIntro;
    const walkStep = walkingOff ? Math.round(Math.sin(this.elapsed * 10) * 1.5) : 0;
    const impactShakeX =
      this.weightImpactTimer > 0.35
        ? Math.round(Math.sin(this.elapsed * 55) * 2.5)
        : 0;
    const impactDropY =
      this.weightImpactTimer > 0
        ? Math.round(Math.sin(Math.min(1, this.weightImpactTimer / 0.85) * Math.PI) * 5)
        : 0;
    const neckSagY = playerPts * 2.6 + impactDropY + walkStep;
    const schnoukiX = Math.floor(338 + this.schnoukiWalkOff + impactShakeX);
    const schnoukiGroundY = floorY + 2;

    if (schnoukiX < VIEW_W + 44) {
      ctx.fillStyle = 'rgba(8, 6, 18, 0.56)';
      ctx.beginPath();
      ctx.ellipse(schnoukiX, schnoukiGroundY + 1, 18, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const enemyImg =
        assets?.get?.('schnouki_soldat') || assets?.get?.('schnouki_technicien');
      if (enemyImg && enemyImg.naturalWidth > 0) {
        const ew = 46;
        const eh = Math.max(33, Math.round(48 - playerPts * 2));
        ctx.save();
        ctx.translate(schnoukiX, Math.floor(schnoukiGroundY + Math.round(neckSagY * 0.4)));
        ctx.scale(walkingOff ? 1 : -1, 1);
        ctx.drawImage(enemyImg, -Math.floor(ew / 2), -eh, ew, eh);
        ctx.restore();
      }

      // Klapperstein qui tombe et tire sur le cou du Schnouki Commère dès le 1er point
      if (playerPts > 0) {
        const stoneScale = 0.92 + playerPts * 0.2;
        const stoneDropAnim =
          this.weightImpactTimer > 0.55
            ? -Math.round(((this.weightImpactTimer - 0.55) / 0.3) * 26)
            : 0;
        const stoneX = schnoukiX + (walkingOff ? 5 : -5);
        const stoneY = Math.floor(schnoukiGroundY - 21 + neckSagY + stoneDropAnim);

        this._drawKlappersteinStone(ctx, stoneX, stoneY, stoneScale, true);

        if (this.weightImpactTimer > 0.15) {
          ctx.fillStyle = '#ffab40';
          ctx.fillRect(stoneX - 11, stoneY - 2, 2, 8);
          ctx.fillRect(stoneX + 10, stoneY - 2, 2, 8);
        }

        if (playerPts >= 2) {
          const dropY = Math.floor((this.elapsed * 22) % 11);
          ctx.fillStyle = '#80deea';
          ctx.fillRect(schnoukiX + 13, schnoukiGroundY - 42 + dropY, 2, 3);
          ctx.fillRect(schnoukiX - 15, schnoukiGroundY - 38 + ((dropY + 5) % 11), 2, 3);
        }
      }
    }
  }

  render(ctx, assets = null, activeCatCfg = null, targetW = VIEW_W, targetH = VIEW_H) {
    if (!this.active) return;
    if (activeCatCfg) this.lastActiveCatCfg = activeCatCfg;

    const vw = targetW || VIEW_W;
    const vh = targetH || VIEW_H;
    // Remplissage plein écran (cover) sans bandes noires quel que soit le ratio écran (16:9, 20:9, portrait)
    const scale = Math.max(vw / VIEW_W, vh / VIEW_H);
    const ox = Math.floor((vw - VIEW_W * scale) / 2);
    const oy = Math.floor((vh - VIEW_H * scale) / 2);

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = `rgba(9, 11, 24, ${(this.fadeAlpha * 0.98).toFixed(3)})`;
    ctx.fillRect(0, 0, vw, vh);

    ctx.globalAlpha = Math.max(0.05, this.fadeAlpha);
    ctx.translate(ox, oy);
    if (scale !== 1) ctx.scale(scale, scale);
    this._renderStageScene(ctx, assets, activeCatCfg);
    ctx.restore();

    // Synchronise l'overlay texte HD plein écran + FLASH INFO
    this._syncModalDom(activeCatCfg);
    this._syncFlashDom(this.showIntro ? 'bottom' : 'top');
  }

  getSnapshot() {
    return {
      active: this.active,
      showIntro: this.showIntro,
      completed: this.completed,
      rewardGranted: this.rewardGranted,
      duel: this.duel.getSnapshot(),
    };
  }
}
