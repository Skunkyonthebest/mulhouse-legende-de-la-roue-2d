// Modale isolée « La Pierre des Bavards — Duel de Mauvaises Langues » (Option A)
// Résolution logique 480x270 pixel-perfect, ambiance crépusculaire contemporaine Place de la Réunion,
// 100 % français, aucun chrono d'échec, souris + tactile + clavier.
// Unique source de vérité : src/data/klapperstein.json (+ moteur pur src/systems/klappersteinDuel.js).

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import klappersteinData from '../data/klapperstein.json' with { type: 'json' };
import { KlappersteinDuelEngine } from '../systems/klappersteinDuel.js';

export const KLAPPERSTEIN_MODAL = 'KLAPPERSTEIN_MODAL';

const FADE_IN_DURATION = 0.25;
const FLASH_BANNER_DURATION = 4.2;

// Boutons barre supérieure (dégagés des 4 icônes outils en haut à droite)
const BTN_RESTART = { x: 294, y: 4, w: 66, h: 14 };
const BTN_QUIT = { x: 364, y: 4, w: 48, h: 14 };

// Zone de scène haute (Place de la Réunion) & panneau bas (répliques / actions)
const STAGE = { x: 0, y: 22, w: VIEW_W, h: 134, floorY: 148 };
const BOTTOM_PANEL = { x: 6, y: 158, w: VIEW_W - 12, h: 108 };

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function hitRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function wrapTextLines(ctx, text, maxW, maxLines = 6) {
  if (!text) return [];
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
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
    // Stockage indisponible (tests headless / mode privé)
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
    this.pointerX = -100;
    this.pointerY = -100;

    // Callbacks
    this.onCloseCallback = null;
    this.onCompleteCallback = null;

    // Bandeau FLASH INFO éphémère
    this.flashBannerText = '';
    this.flashBannerTimer = 0;
    this.flashBannerDuration = FLASH_BANNER_DURATION;

    // Moteur pur du duel
    this.duel = new KlappersteinDuelEngine(this.data.duel, { rng: options.rng });
    this.showIntro = true;
    this.completed = false;
    this.rewardGranted = false;

    // Animations de scène (poids du Klapperstein au cou + départ humilié)
    this.weightImpactTimer = 0;
    this.catPoseTimer = 0;
    this.catPoseType = 'idle'; // 'idle' | 'attack' | 'hurt' | 'happy'
    this.schnoukiWalkOff = 0;

    // Hitboxes interactives recalculées à chaque rendu
    this.choiceBtns = [];
    this.primaryActionBtn = null;

    this._loadFromStorage();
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

  isCompleted() {
    return this.completed;
  }

  showFlashBanner(text, duration = FLASH_BANNER_DURATION) {
    if (!text) return;
    this.flashBannerText = String(text);
    this.flashBannerDuration = duration;
    this.flashBannerTimer = duration;
  }

  updateFlashBanner(dt) {
    if (this.flashBannerTimer > 0) {
      this.flashBannerTimer = Math.max(0, this.flashBannerTimer - dt);
    }
  }

  renderFlashBanner(ctx, position = 'bottom') {
    if (this.flashBannerTimer <= 0 || !this.flashBannerText) return;
    const alpha =
      this.flashBannerTimer < 0.45
        ? Math.max(0, this.flashBannerTimer / 0.45)
        : Math.min(1, (this.flashBannerDuration - this.flashBannerTimer) / 0.2);

    ctx.save();
    ctx.globalAlpha = alpha;
    const bx = 8;
    const bw = VIEW_W - 16;
    const bh = 21;
    const by = position === 'top' ? 23 : VIEW_H - 26;

    ctx.fillStyle = 'rgba(10, 12, 26, 0.94)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(bx + 2, by + 2, 3, bh - 4);

    ctx.fillStyle = '#fff8e1';
    ctx.font = 'bold 6.3px monospace';
    ctx.textAlign = 'left';
    const lines = wrapTextLines(ctx, this.flashBannerText, bw - 16, 2);
    const startY = lines.length === 1 ? by + 13 : by + 8.5;
    lines.forEach((line, idx) => {
      ctx.fillText(line, bx + 9, startY + idx * 8.5);
    });
    ctx.restore();
  }

  open({
    forceRestart = false,
    onClose = null,
    onComplete = null,
    flashInfo = null,
    audio = null,
  } = {}) {
    this.active = true;
    this.elapsed = 0;
    this.fadeElapsed = 0;
    this.fadeAlpha = 0;
    this.weightImpactTimer = 0;
    this.catPoseTimer = 0;
    this.catPoseType = 'idle';
    this.onCloseCallback = onClose;
    this.onCompleteCallback = onComplete;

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
    audio?.playGo?.();
    return true;
  }

  close(triggerCallback = true) {
    this.active = false;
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
      // Rejouer immédiatement le duel (aucune pénalité définitive)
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
      // Le Schnouki repart lentement vers la droite avec le Klapperstein autour du cou
      this.schnoukiWalkOff = Math.min(185, this.schnoukiWalkOff + dt * 36);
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

  handlePointerDown(ux, uy, audio = null) {
    if (!this.active) return false;
    this.pointerX = ux;
    this.pointerY = uy;

    if (hitRect(ux, uy, BTN_QUIT)) {
      audio?.playSwitch?.();
      this.close(true);
      return true;
    }
    if (hitRect(ux, uy, BTN_RESTART)) {
      this.restartDuel(audio);
      return true;
    }

    if (this.showIntro) {
      if (hitRect(ux, uy, this.primaryActionBtn)) {
        this._beginFromIntro(audio);
      }
      return true;
    }

    if (this.duel.phase === 'choose') {
      for (const z of this.choiceBtns) {
        if (hitRect(ux, uy, z)) {
          this._pickChoice(z.index, audio);
          return true;
        }
      }
      return true;
    }

    if (hitRect(ux, uy, this.primaryActionBtn)) {
      this._handlePrimaryAction(audio);
      return true;
    }

    return true;
  }

  handlePointerMove(ux, uy) {
    if (!this.active) return false;
    this.pointerX = ux;
    this.pointerY = uy;
    return true;
  }

  handlePointerUp(ux, uy) {
    if (!this.active) return false;
    this.pointerX = ux;
    this.pointerY = uy;
    return true;
  }

  // ---------------- RENDU 480x270 PIXEL-PERFECT ----------------

  _drawButton(ctx, rect, label, opts = {}) {
    const hovered = !opts.disabled && hitRect(this.pointerX, this.pointerY, rect);
    const bg = opts.disabled
      ? '#1a1e2e'
      : hovered && opts.hoverBg
      ? opts.hoverBg
      : opts.bg || '#1c2842';
    const border = opts.disabled
      ? '#37474f'
      : hovered
      ? '#fff59d'
      : opts.border || '#80deea';
    const fg = opts.disabled ? '#607d8b' : opts.fg || '#ffffff';

    ctx.fillStyle = bg;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

    ctx.fillStyle = fg;
    ctx.font = opts.font || 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      label,
      Math.floor(rect.x + rect.w / 2),
      Math.floor(rect.y + rect.h / 2 + 2.5)
    );
  }

  _drawKlappersteinStone(ctx, cx, cy, scale = 1, withChain = false) {
    const x = Math.floor(cx);
    const y = Math.floor(cy);
    const s = scale;

    if (withChain) {
      // Chaîne en fer forgé passant autour du cou
      ctx.strokeStyle = '#cfd8dc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - Math.round(5 * s), y - Math.round(8 * s));
      ctx.lineTo(x, y - Math.round(4 * s));
      ctx.lineTo(x + Math.round(5 * s), y - Math.round(8 * s));
      ctx.stroke();
    }

    // Contour sombre pierre sculptée
    const w = Math.round(10 * s);
    const h = Math.round(11 * s);
    ctx.fillStyle = '#1d1624';
    ctx.fillRect(x - Math.floor(w / 2) - 1, y - Math.floor(h / 2) - 1, w + 2, h + 2);
    // Grès gris-beige
    ctx.fillStyle = '#a8b3bc';
    ctx.fillRect(x - Math.floor(w / 2), y - Math.floor(h / 2), w, h);
    ctx.fillStyle = '#d7dee3';
    ctx.fillRect(x - Math.floor(w / 2) + 1, y - Math.floor(h / 2) + 1, w - 3, Math.max(2, Math.round(3 * s)));
    // Yeux écarquillés
    ctx.fillStyle = '#1b140d';
    const eye = Math.max(1, Math.round(2 * s));
    ctx.fillRect(x - Math.round(3 * s), y - Math.round(2 * s), eye, eye);
    ctx.fillRect(x + Math.round(1 * s), y - Math.round(2 * s), eye, eye);
    // Langue rouge tirée
    ctx.fillStyle = '#e53935';
    ctx.fillRect(x - Math.max(1, Math.round(1 * s)), y + Math.round(1 * s), Math.max(2, Math.round(2.5 * s)), Math.max(3, Math.round(4 * s)));
  }

  _drawScoreDots(ctx, x, y, score, total, fillColor) {
    for (let i = 0; i < total; i++) {
      const dx = x + i * 9;
      ctx.fillStyle = i < score ? fillColor : '#1c243a';
      ctx.fillRect(dx, y, 7, 7);
      ctx.strokeStyle = i < score ? '#fff59d' : '#546e7a';
      ctx.lineWidth = 1;
      ctx.strokeRect(dx + 0.5, y + 0.5, 6, 6);
    }
  }

  _renderHeader(ctx, activeCatCfg) {
    ctx.fillStyle = 'rgba(10, 13, 28, 0.94)';
    ctx.fillRect(0, 0, VIEW_W, 22);
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(0, 21, VIEW_W, 1);

    this._drawKlappersteinStone(ctx, 13, 11, 0.9, false);

    ctx.textAlign = 'left';
    ctx.font = 'bold 7.5px monospace';
    ctx.fillStyle = '#ffca28';
    ctx.fillText('LA PIERRE DES BAVARDS', 24, 14);

    // Score compact (Chat vs Schnouki)
    const pts = this.duel.pointsToWin;
    const catName = (activeCatCfg?.name || 'Skunk').toUpperCase();
    const catColor = activeCatCfg?.accent || '#ffca28';

    ctx.font = 'bold 6.8px monospace';
    ctx.fillStyle = catColor;
    ctx.textAlign = 'right';
    ctx.fillText(catName, 174, 14);
    this._drawScoreDots(ctx, 178, 8, this.duel.playerScore, pts, '#69f0ae');

    ctx.fillStyle = '#90a4ae';
    ctx.textAlign = 'center';
    ctx.font = 'bold 6.5px monospace';
    ctx.fillText('VS', 214, 14);

    this._drawScoreDots(ctx, 224, 8, this.duel.enemyScore, pts, '#ff5252');
    ctx.fillStyle = '#ff8a80';
    ctx.textAlign = 'left';
    ctx.fillText('SCHNOUKI', 253, 14);

    // Boutons Recommencer & Quitter (bien dégagés des outils en haut à droite)
    this._drawButton(ctx, BTN_RESTART, 'RECOMMENCER', {
      bg: '#1c2b45',
      hoverBg: '#294066',
      border: '#80deea',
      font: 'bold 6.3px monospace',
    });
    this._drawButton(ctx, BTN_QUIT, 'QUITTER', {
      bg: '#6d1f2b',
      hoverBg: '#8e2737',
      border: '#ffab91',
      font: 'bold 6.3px monospace',
    });
  }

  _renderStageScene(ctx, assets, activeCatCfg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(STAGE.x, STAGE.y, STAGE.w, STAGE.h);
    ctx.clip();

    // 1. Décor contemporain crépusculaire Place de la Réunion (Hôtel de Ville, terrasses, Poe sur le lampadaire)
    const bg = assets?.get?.('klapperstein_duel_bg');
    if (bg && bg.naturalWidth > 0) {
      // Décalage vertical de -82 px pour cadrer la façade rose, le Klapperstein, Poe, les terrasses et les pavés
      ctx.drawImage(bg, 0, -82, VIEW_W, VIEW_H);
    } else {
      const grad = ctx.createLinearGradient(0, STAGE.y, 0, STAGE.y + STAGE.h);
      grad.addColorStop(0, '#231942');
      grad.addColorStop(1, '#121629');
      ctx.fillStyle = grad;
      ctx.fillRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h);
    }

    // Légère vignette bas de scène pour détacher les sprites sur les pavés
    const floorGrad = ctx.createLinearGradient(0, STAGE.floorY - 24, 0, STAGE.y + STAGE.h);
    floorGrad.addColorStop(0, 'rgba(10, 10, 22, 0)');
    floorGrad.addColorStop(1, 'rgba(10, 10, 22, 0.55)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, STAGE.floorY - 24, VIEW_W, 34);

    // 2. Chat actif sur les pavés à gauche-centre (vrai sprite animé)
    const catX = 186;
    const catBob =
      this.catPoseType === 'happy'
        ? Math.round(Math.abs(Math.sin(this.elapsed * 9)) * -4)
        : Math.round(Math.sin(this.elapsed * 4) * 1);
    const catGroundY = STAGE.floorY;

    // Ombre de contact sous le chat
    ctx.fillStyle = 'rgba(8, 6, 18, 0.52)';
    ctx.beginPath();
    ctx.ellipse(catX, catGroundY + 1, 18, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    const spriteMap = activeCatCfg?.sprites || {};
    const catSpriteKey =
      this.catPoseType === 'attack'
        ? spriteMap.attack || spriteMap.idle || 'skunk_idle'
        : this.catPoseType === 'hurt'
        ? spriteMap.hurt || spriteMap.idle || 'skunk_idle'
        : this.catPoseType === 'happy'
        ? spriteMap.fat || spriteMap.idle || 'skunk_idle'
        : spriteMap.idle || 'skunk_idle';
    const catImg = assets?.get?.(catSpriteKey) || assets?.get?.('skunk_idle');
    if (catImg && catImg.naturalWidth > 0) {
      const drawW = Math.min(54, Math.max(36, catImg.naturalWidth * 0.92));
      const drawH = (catImg.naturalHeight / catImg.naturalWidth) * drawW;
      ctx.drawImage(
        catImg,
        Math.floor(catX - drawW / 2),
        Math.floor(catGroundY - drawH + catBob),
        Math.floor(drawW),
        Math.floor(drawH)
      );
    }

    // 3. Schnouki Commère sur les pavés à droite + effet visuel de poids du Klapperstein au cou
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
    // Plus le chat marque de points, plus la pierre pèse lourd et tire le Schnouki vers le bas
    const neckSagY = playerPts * 2.5 + impactDropY + walkStep;
    const schnoukiX = Math.floor(332 + this.schnoukiWalkOff + impactShakeX);
    const schnoukiGroundY = STAGE.floorY;

    if (schnoukiX < VIEW_W + 40) {
      // Ombre sous le Schnouki
      ctx.fillStyle = 'rgba(8, 6, 18, 0.54)';
      ctx.beginPath();
      ctx.ellipse(schnoukiX, schnoukiGroundY + 1, 17, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      const enemyImg =
        assets?.get?.('schnouki_soldat') || assets?.get?.('schnouki_technicien');
      if (enemyImg && enemyImg.naturalWidth > 0) {
        const ew = 42;
        const eh = Math.max(30, Math.round(44 - playerPts * 1.8));
        ctx.save();
        ctx.translate(schnoukiX, Math.floor(schnoukiGroundY + Math.round(neckSagY * 0.4)));
        // Face au chat pendant le duel, puis tourne le dos pour repartir humilié à la victoire
        ctx.scale(walkingOff ? 1 : -1, 1);
        ctx.drawImage(enemyImg, -Math.floor(ew / 2), -eh, ew, eh);
        ctx.restore();
      }

      // Effet visuel du Klapperstein qui lui tire sur le cou dès le 1er point marqué !
      if (playerPts > 0) {
        const stoneScale = 0.85 + playerPts * 0.18;
        const stoneDropAnim =
          this.weightImpactTimer > 0.55
            ? -Math.round(((this.weightImpactTimer - 0.55) / 0.3) * 24)
            : 0;
        const stoneX = schnoukiX + (walkingOff ? 4 : -4);
        const stoneY = Math.floor(schnoukiGroundY - 19 + neckSagY + stoneDropAnim);

        this._drawKlappersteinStone(ctx, stoneX, stoneY, stoneScale, true);

        // Traits de lourdeur / gouttes de sueur + impact « CLANG ! »
        if (this.weightImpactTimer > 0.15) {
          ctx.fillStyle = '#ffca28';
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            playerPts >= this.duel.pointsToWin ? 'KLAPPERSTEIN !' : '+POIDS !',
            schnoukiX,
            schnoukiGroundY - 46
          );
          // Flèches vers le bas montrant le poids qui tire sur le cou
          ctx.fillStyle = '#ffab40';
          ctx.fillRect(stoneX - 10, stoneY - 2, 2, 7);
          ctx.fillRect(stoneX + 9, stoneY - 2, 2, 7);
        }

        // Gouttes de sueur bleues quand le Schnouki souffre sous la pierre (2-3 pts)
        if (playerPts >= 2) {
          const dropY = Math.floor((this.elapsed * 22) % 10);
          ctx.fillStyle = '#80deea';
          ctx.fillRect(schnoukiX + 12, schnoukiGroundY - 38 + dropY, 2, 3);
          ctx.fillRect(schnoukiX - 14, schnoukiGroundY - 34 + ((dropY + 5) % 10), 2, 3);
        }
      }
    }

    // Petites bulles amusées venant des terrasses à gauche quand le chat réussit une vanne ou gagne
    if (
      (this.duel.phase === 'feedback' && this.duel.lastResult?.isCorrect) ||
      this.duel.phase === 'won'
    ) {
      const laughY = 104 + Math.round(Math.sin(this.elapsed * 6) * 2);
      ctx.fillStyle = 'rgba(14, 18, 36, 0.88)';
      ctx.fillRect(58, laughY, 54, 13);
      ctx.strokeStyle = '#ffca28';
      ctx.strokeRect(58.5, laughY + 0.5, 53, 12);
      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 6.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.duel.phase === 'won' ? 'BRAVO !!' : 'HAHAHA !', 85, laughY + 9);
    }

    // 4. Bulles de dialogue dans la scène haute
    this._renderStageBubbles(ctx, assets);

    ctx.restore();
  }

  _drawSpeechBubble(ctx, rect, { border = '#ffca28', speaker = '', speakerColor = '#ffca28', text = '', tailX = null, textColor = '#ffffff' }) {
    ctx.fillStyle = 'rgba(10, 13, 28, 0.93)';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

    if (tailX !== null) {
      const tx = Math.max(rect.x + 10, Math.min(rect.x + rect.w - 10, Math.floor(tailX)));
      ctx.fillStyle = 'rgba(10, 13, 28, 0.93)';
      ctx.fillRect(tx - 4, rect.y + rect.h - 1, 8, 5);
      ctx.fillStyle = border;
      ctx.fillRect(tx - 4, rect.y + rect.h, 1, 4);
      ctx.fillRect(tx + 3, rect.y + rect.h, 1, 4);
      ctx.fillRect(tx - 3, rect.y + rect.h + 4, 6, 1);
    }

    ctx.textAlign = 'left';
    let textY = rect.y + 12;
    if (speaker) {
      ctx.font = 'bold 6.5px monospace';
      ctx.fillStyle = speakerColor;
      ctx.fillText(speaker, rect.x + 8, rect.y + 10);
      textY = rect.y + 20;
    }

    ctx.font = 'bold 7px monospace';
    ctx.fillStyle = textColor;
    const maxLines = speaker ? Math.max(1, Math.floor((rect.h - 16) / 9.5)) : 3;
    const lines = wrapTextLines(ctx, text, rect.w - 16, maxLines);
    lines.forEach((line, idx) => {
      ctx.fillText(line, rect.x + 8, textY + idx * 9.5);
    });
  }

  _renderStageBubbles(ctx, assets) {
    const oppName = (this.data.duel.opponent || 'Schnouki Commère').toUpperCase();

    if (this.showIntro) {
      // Bulle de Poe venant du lampadaire à gauche
      const bub = { x: 42, y: 28, w: 382, h: 48 };
      this._drawSpeechBubble(ctx, bub, {
        border: '#ffca28',
        speaker: 'POE (PERCHÉ SUR LE LAMPADAIRE) :',
        speakerColor: '#ffca28',
        text: this.data.duel.introPoe,
        tailX: 54,
        textColor: '#fffde7',
      });
      return;
    }

    if (this.duel.phase === 'choose' && this.duel.currentRound) {
      const bub = { x: 112, y: 28, w: 356, h: 48 };
      this._drawSpeechBubble(ctx, bub, {
        border: '#ff7043',
        speaker: `${oppName} — MANCHE ${this.duel.roundNumber}`,
        speakerColor: '#ff8a80',
        text: `« ${this.duel.currentRound.attack} »`,
        tailX: 332,
        textColor: '#ffffff',
      });
      return;
    }

    if (this.duel.lastResult) {
      const res = this.duel.lastResult;
      const bub = { x: 136, y: 26, w: 334, h: 46 };
      this._drawSpeechBubble(ctx, bub, {
        border: res.isCorrect ? '#69f0ae' : '#ff5252',
        speaker:
          this.duel.phase === 'won'
            ? `${oppName} — HUMILIÉ EN PUBLIC !`
            : res.isCorrect
            ? `${oppName} VEXÉ ! (+1 POUR TOI)`
            : `${oppName} MOQUEUR ! (+1 POUR LUI)`,
        speakerColor: res.isCorrect ? '#69f0ae' : '#ff8a80',
        text: `« ${res.reaction} »`,
        tailX: Math.min(440, 332 + this.schnoukiWalkOff),
        textColor: '#ffffff',
      });

      // Commentaire de Poe en cas de mauvaise réponse (bulle depuis le lampadaire gauche)
      if (!res.isCorrect && res.poeComment) {
        const poeBub = { x: 10, y: 76, w: 238, h: 36 };
        this._drawSpeechBubble(ctx, poeBub, {
          border: '#ffca28',
          speaker: 'POE :',
          speakerColor: '#ffca28',
          text: res.poeComment,
          tailX: 34,
          textColor: '#e8f5e9',
        });
      }
      return;
    }

    if (this.duel.phase === 'won') {
      const bub = { x: 86, y: 28, w: 308, h: 34 };
      this._drawSpeechBubble(ctx, bub, {
        border: '#69f0ae',
        speaker: 'PLACE DE LA RÉUNION — VICTOIRE !',
        speakerColor: '#69f0ae',
        text: 'Le Schnouki Commère file tête basse avec le Klapperstein au cou !',
        textColor: '#fffde7',
      });
    }
  }

  _renderBottomPanel(ctx, assets, activeCatCfg) {
    const p = BOTTOM_PANEL;
    ctx.fillStyle = '#0b0e1d';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
    ctx.strokeStyle = '#26a69a';
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x + 3.5, p.y + 3.5, p.w - 7, p.h - 7);

    this.choiceBtns = [];
    this.primaryActionBtn = null;

    const catName = (activeCatCfg?.name || 'Skunk').toUpperCase();
    const catColor = activeCatCfg?.accent || '#ffca28';

    // --- INTRO ---
    if (this.showIntro) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 8.5px monospace';
      ctx.fillStyle = '#ffca28';
      ctx.fillText(
        (this.data.title || 'La Pierre des Bavards').toUpperCase(),
        VIEW_W / 2,
        p.y + 20
      );
      ctx.font = '6.8px monospace';
      ctx.fillStyle = '#cfd8dc';
      ctx.fillText(
        `Premier à ${this.duel.pointsToWin} bonnes répliques • Aucun chrono • Souris, tactile ou touches 1–4`,
        VIEW_W / 2,
        p.y + 35
      );
      ctx.fillStyle = '#80deea';
      ctx.fillText(
        this.data.location || "Parvis de l'Hôtel de Ville — Place de la Réunion",
        VIEW_W / 2,
        p.y + 47
      );

      this.primaryActionBtn = { x: 146, y: p.y + 56, w: 188, h: 25 };
      this._drawButton(ctx, this.primaryActionBtn, 'LANCER LE DUEL !', {
        bg: '#00695c',
        hoverBg: '#00897b',
        border: '#ffca28',
        font: 'bold 8.5px monospace',
      });
      return;
    }

    // --- CHOIX DES 4 RÉPLIQUES ---
    if (this.duel.phase === 'choose') {
      const startY = p.y + 6;
      const btnH = 23;
      const gap = 2;
      this.duel.shuffledChoices.forEach((choice, idx) => {
        const rect = { x: p.x + 6, y: startY + idx * (btnH + gap), w: p.w - 12, h: btnH };
        this.choiceBtns.push({ ...rect, index: idx });
        const hovered = hitRect(this.pointerX, this.pointerY, rect);

        ctx.fillStyle = hovered ? '#213554' : '#131a31';
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.strokeStyle = hovered ? '#ffca28' : '#364a6e';
        ctx.lineWidth = 1;
        ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

        // Badge numéro 1..4
        ctx.fillStyle = hovered ? '#ffca28' : '#1e2c45';
        ctx.fillRect(rect.x + 4, rect.y + 4, 15, 15);
        ctx.fillStyle = hovered ? '#140d00' : '#80deea';
        ctx.font = 'bold 7.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${idx + 1}`, rect.x + 11.5, rect.y + 14);

        ctx.textAlign = 'left';
        ctx.font = '6.6px monospace';
        ctx.fillStyle = hovered ? '#fff8e1' : '#eceff1';
        const lines = wrapTextLines(ctx, choice.text, rect.w - 28, 2);
        const ty = lines.length === 1 ? rect.y + 14 : rect.y + 9.5;
        lines.forEach((line, lIdx) => {
          ctx.fillText(line, rect.x + 24, ty + lIdx * 9);
        });
      });
      return;
    }

    // --- RÉACTION APRÈS RÉPLIQUE ---
    if (this.duel.phase === 'feedback' && this.duel.lastResult) {
      const res = this.duel.lastResult;
      const box = { x: p.x + 8, y: p.y + 9, w: p.w - 16, h: 48 };
      ctx.fillStyle = res.isCorrect ? '#102b20' : '#2d151b';
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = res.isCorrect ? '#69f0ae' : '#ff7043';
      ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);

      ctx.textAlign = 'left';
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = catColor;
      ctx.fillText(`${catName} A RÉPLIQUÉ :`, box.x + 8, box.y + 13);

      ctx.font = '7px monospace';
      ctx.fillStyle = res.isCorrect ? '#b9f6ca' : '#ffccbc';
      const lines = wrapTextLines(ctx, `« ${res.choiceText} »`, box.w - 16, 2);
      lines.forEach((line, idx) => {
        ctx.fillText(line, box.x + 8, box.y + 26 + idx * 10);
      });

      this.primaryActionBtn = { x: 146, y: p.y + 68, w: 188, h: 28 };
      this._drawButton(ctx, this.primaryActionBtn, 'MANCHE SUIVANTE →', {
        bg: '#00695c',
        hoverBg: '#00897b',
        border: '#ffca28',
        font: 'bold 8px monospace',
      });
      return;
    }

    // --- DÉFAITE (REJOUER IMMÉDIATEMENT) ---
    if (this.duel.phase === 'lost') {
      ctx.textAlign = 'center';
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#ff8a80';
      ctx.fillText(
        `LE SCHNOUKI COMMÈRE L’EMPORTE (${this.duel.playerScore}–${this.duel.enemyScore}) !`,
        VIEW_W / 2,
        p.y + 25
      );
      ctx.font = '7px monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(
        'Aucune pénalité ! Relève le défi et retourne ses piques contre lui.',
        VIEW_W / 2,
        p.y + 45
      );

      this.primaryActionBtn = { x: 146, y: p.y + 64, w: 188, h: 28 };
      this._drawButton(ctx, this.primaryActionBtn, 'REJOUER LE DUEL', {
        bg: '#ad1457',
        hoverBg: '#c2185b',
        border: '#ffca28',
        font: 'bold 8.5px monospace',
      });
      return;
    }

    // --- VICTOIRE & CONCLUSION ---
    if (this.duel.phase === 'won') {
      const reward = this.data.reward || {};
      ctx.textAlign = 'center';
      ctx.font = 'bold 9.5px monospace';
      ctx.fillStyle = '#69f0ae';
      ctx.fillText(
        `VICTOIRE ${this.duel.playerScore}–${this.duel.enemyScore} ! LE KLAPPERSTEIN AU COU !`,
        VIEW_W / 2,
        p.y + 22
      );
      ctx.font = '7px monospace';
      ctx.fillStyle = '#fff59d';
      ctx.fillText(
        'Le Schnouki Commère repart humilié devant toute la Place de la Réunion !',
        VIEW_W / 2,
        p.y + 37
      );

      // Bandeau récompense
      ctx.fillStyle = '#142c22';
      ctx.fillRect(62, p.y + 45, 356, 18);
      ctx.strokeStyle = '#69f0ae';
      ctx.strokeRect(62.5, p.y + 45.5, 355, 17);
      ctx.font = 'bold 6.8px monospace';
      ctx.fillStyle = '#b9f6ca';
      ctx.fillText(
        `CARNET DÉBLOQUÉ : LE KLAPPERSTEIN  •  BONUS : +${reward.healAmount || 0} PV & +${reward.superGaugeBonus || 0}% STATIQUE`,
        VIEW_W / 2,
        p.y + 56.5
      );

      this.primaryActionBtn = { x: 146, y: p.y + 70, w: 188, h: 28 };
      this._drawButton(ctx, this.primaryActionBtn, 'REPRENDRE MULHOUSE', {
        bg: '#2e7d32',
        hoverBg: '#388e3c',
        border: '#ffca28',
        font: 'bold 8.5px monospace',
      });
    }
  }

  render(ctx, assets = null, activeCatCfg = null) {
    if (!this.active) return;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = Math.max(0.15, this.fadeAlpha);

    // Fond global sombre sous la modale
    ctx.fillStyle = '#090b18';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // 1. Scène vivante Place de la Réunion (Hôtel de Ville, terrasses, Chat vs Schnouki Commère)
    this._renderStageScene(ctx, assets, activeCatCfg);

    // 2. Barre supérieure (titre, score, Recommencer, Quitter)
    this._renderHeader(ctx, activeCatCfg);

    // 3. Panneau inférieur RPG 16-bit (intro, 4 répliques mélangées, réactions ou conclusion)
    this._renderBottomPanel(ctx, assets, activeCatCfg);

    ctx.restore();

    // 4. Bandeau FLASH INFO éphémère (placé en bas sur l'intro, ou juste sous le header en jeu pour ne jamais masquer les 4 choix)
    this.renderFlashBanner(ctx, this.showIntro ? 'bottom' : 'top');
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
