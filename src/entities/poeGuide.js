// Poe — Corbeau narrateur & guide patrimonial de Mulhouse (PNJ strictement non jouable, jamais monture)
// Sprite sheet : public/assets/sprites/poe-sheet.png (ancrage bottom-center, 4 états : perch, flap, croak, alert)
// Modes d'ancrage : 'world' (corniche / toit / rebord en coordonnées monde) ou 'hud' (corniche discrète en espace écran)

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import patrimoineData from '../data/patrimoine.json' with { type: 'json' };

export const POE_STATES = {
  PERCH: 'perch',
  FLAP: 'flap',
  CROAK: 'croak',
  ALERT: 'alert',
};

export const POE_SHEET_SPEC = {
  key: 'poe_sheet',
  src: 'assets/sprites/poe-sheet.png',
  frameW: 48,
  frameH: 44,
  anchor: 'bottom-center',
  anchorX: 24,
  anchorY: 44,
  rows: {
    perch: { row: 0, frames: 3, fps: 3.2 },
    flap: { row: 1, frames: 4, fps: 10.5 },
    croak: { row: 2, frames: 3, fps: 7.2 },
    alert: { row: 3, frames: 2, fps: 5.0 },
  },
};

function wrapBubbleLines(ctx, text, maxW) {
  if (!text) return [];
  const words = String(text).split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxW && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

export class PoeGuide {
  constructor(opts = {}) {
    // Garde-fous d'identité stricts : PNJ narrateur uniquement
    this.id = 'poe';
    this.name = 'Poe';
    this.playable = false;
    this.isMount = false;
    this.isNpcNarrator = true;

    this.visible = opts.visible ?? false;
    this.mode = opts.mode || 'world'; // 'world' | 'hud'
    this.x = opts.x ?? 180;
    this.y = opts.y ?? 148;
    this.facing = opts.facing ?? -1; // 1 = droite (natif feuille), -1 = gauche
    this.drawCornice = opts.drawCornice ?? true;

    this.state = POE_STATES.PERCH;
    this.lockedState = null; // Utilisé uniquement en mode debug pour inspecter un état figé
    this.animTime = 0;
    this.frameIndex = 0;

    // Trajet de vol fluide entre deux perchoirs (non bloquant)
    this.flight = null;

    // Bulle BD courte non bloquante
    this.bubbleText = '';
    this.bubbleSpeaker = 'POE';
    this.bubbleTimer = 0;
    this.bubbleMaxDuration = 0;
    this.activeEntryId = null;

    // Perchoirs scénarisés de Mulhouse (Acte 1A)
    this.perchesTriggered = new Set();
  }

  reset() {
    this.visible = false;
    this.mode = 'world';
    this.state = POE_STATES.PERCH;
    this.lockedState = null;
    this.animTime = 0;
    this.frameIndex = 0;
    this.flight = null;
    this.bubbleText = '';
    this.bubbleSpeaker = 'POE';
    this.bubbleTimer = 0;
    this.bubbleMaxDuration = 0;
    this.activeEntryId = null;
    this.perchesTriggered.clear();
  }

  hasActiveText() {
    return this.bubbleTimer > 0 && Boolean(this.bubbleText && this.bubbleText.trim());
  }

  hide() {
    this.visible = false;
    this.flight = null;
    this.lockedState = null;
    this.bubbleText = '';
    this.bubbleTimer = 0;
    this.bubbleMaxDuration = 0;
    this.activeEntryId = null;
    this.setState(POE_STATES.PERCH);
  }

  setState(nextState, { lock = false } = {}) {
    const valid = POE_SHEET_SPEC.rows[nextState] ? nextState : POE_STATES.PERCH;
    if (this.state !== valid) {
      this.state = valid;
      this.animTime = 0;
      this.frameIndex = 0;
    }
    this.lockedState = lock ? valid : null;
  }

  perchAt(x, y, { mode = 'world', facing = -1, drawCornice = true, state = POE_STATES.PERCH } = {}) {
    this.mode = mode;
    this.x = x;
    this.y = y;
    this.facing = facing >= 0 ? 1 : -1;
    this.drawCornice = drawCornice;
    this.flight = null;
    this.setState(state);
    // Poe n'apparaît visuellement que lorsqu'un texte est actif
    this.visible = this.hasActiveText();
  }

  flyTo(targetX, targetY, { duration = 0.85, facing = null, onArriveState = POE_STATES.PERCH } = {}) {
    const dx = targetX - this.x;
    this.facing = facing !== null ? (facing >= 0 ? 1 : -1) : dx >= 0 ? 1 : -1;
    this.flight = {
      startX: this.x,
      startY: this.y,
      targetX,
      targetY,
      elapsed: 0,
      duration: Math.max(0.15, duration),
      onArriveState,
    };
    this.setState(POE_STATES.FLAP);
    this.visible = this.hasActiveText();
  }

  /**
   * Affiche une bulle BD courte sans jamais bloquer la boucle de jeu.
   * Poe devient visible uniquement pendant la durée de ce texte.
   */
  say(
    text,
    {
      duration = 4.6,
      state = POE_STATES.CROAK,
      speaker = 'POE',
      entryId = null,
      preserveLock = false,
    } = {}
  ) {
    const clean = text ? String(text).trim() : '';
    if (!clean || duration <= 0) return;
    this.bubbleText = clean;
    this.bubbleSpeaker = speaker;
    this.bubbleTimer = duration;
    this.bubbleMaxDuration = duration;
    this.activeEntryId = entryId;
    this.visible = true;
    if (!preserveLock) {
      this.lockedState = null;
      if (!this.flight) {
        this.setState(state);
      }
    }
  }

  clearBubble() {
    this.bubbleText = '';
    this.bubbleTimer = 0;
    this.bubbleMaxDuration = 0;
    this.activeEntryId = null;
    this.visible = false;
    if (!this.lockedState && !this.flight) {
      this.setState(POE_STATES.PERCH);
    }
  }

  /**
   * Déclenche une réplique patrimoniale de Poe à partir de `src/data/patrimoine.json`.
   */
  commentPatrimoine(entryId, { mode = 'hud', state = POE_STATES.CROAK, duration = 5.0 } = {}) {
    const entry = patrimoineData.find((e) => e.id === entryId);
    if (!entry) return null;
    if (mode === 'hud') {
      this.perchAt(VIEW_W - 34, 96, {
        mode: 'hud',
        facing: -1,
        drawCornice: true,
        state,
      });
    }
    const line =
      entry.poeLine ||
      `Croa ! Nouvelle fiche « ${entry.title} » ajoutée au Carnet de Mulhouse !`;
    this.say(line, {
      duration,
      state,
      speaker: 'POE • CARNET',
      entryId: entry.id,
    });
    return entry;
  }

  /**
   * Les 3 présentations patrimoniales du Monde 1 (Hôtel de Ville, Temple/Cathédrale, Bibliothèque)
   * sont désormais gérées par la fenêtre RPG 16-bit POE_PATRIMOINE_MODAL.
   */
  updateStoryPerches(_game) {
    // Aucun chevauchement avec la fenêtre modale patrimoniale
  }

  update(dt, game = null) {
    if (game) {
      this.updateStoryPerches(game);
    }
    if (!this.visible && !this.flight) return;

    // 1. Vol fluide entre deux perchoirs
    if (this.flight) {
      this.flight.elapsed += dt;
      const p = Math.min(1, this.flight.elapsed / this.flight.duration);
      const eased = 1 - Math.pow(1 - p, 2);
      const arcY = -Math.sin(p * Math.PI) * 26;
      this.x = this.flight.startX + (this.flight.targetX - this.flight.startX) * eased;
      this.y = this.flight.startY + (this.flight.targetY - this.flight.startY) * eased + arcY;
      if (p >= 1) {
        this.x = this.flight.targetX;
        this.y = this.flight.targetY;
        const arriveState = this.flight.onArriveState;
        this.flight = null;
        if (!this.lockedState) {
          this.setState(this.hasActiveText() ? POE_STATES.CROAK : arriveState);
        }
        this.visible = this.hasActiveText();
      }
    }

    // 2. Expiration douce de la bulle BD : Poe disparaît dès la fin du texte
    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
      if (this.bubbleTimer === 0) {
        this.bubbleText = '';
        this.bubbleMaxDuration = 0;
        this.activeEntryId = null;
        this.visible = false;
        if (!this.lockedState && !this.flight) {
          this.setState(POE_STATES.PERCH);
        }
      }
    } else if (!this.hasActiveText()) {
      this.visible = false;
    }

    // 3. Animation de frame selon l'état courant
    const spec = POE_SHEET_SPEC.rows[this.state] || POE_SHEET_SPEC.rows.perch;
    this.animTime += dt;
    this.frameIndex = Math.floor(this.animTime * spec.fps) % spec.frames;
  }

  _drawStoneCornice(ctx, cx, cy) {
    // Petite corniche en grès mulhousien exactement sous les serres (ancrage bottom-center)
    ctx.save();
    ctx.fillStyle = '#241b26';
    ctx.fillRect(cx - 19, cy - 1, 38, 12);
    ctx.fillStyle = '#a89a86';
    ctx.fillRect(cx - 18, cy, 36, 3);
    ctx.fillStyle = '#d4c8b2';
    ctx.fillRect(cx - 18, cy, 36, 1);
    ctx.fillStyle = '#7e7162';
    ctx.fillRect(cx - 16, cy + 3, 32, 4);
    ctx.fillStyle = '#5c5147';
    ctx.fillRect(cx - 13, cy + 7, 26, 3);
    // Petite volute gravée façon corniche
    ctx.fillStyle = '#a89a86';
    ctx.fillRect(cx + 3, cy + 5, 5, 3);
    ctx.fillStyle = '#3d3430';
    ctx.fillRect(cx + 5, cy + 6, 2, 1);
    ctx.restore();
  }

  _drawSprite(ctx, assets, x, y) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);

    if (this.drawCornice && this.state !== POE_STATES.FLAP) {
      this._drawStoneCornice(ctx, cx, cy);
    }

    const sheet = assets?.get?.(POE_SHEET_SPEC.key);
    const spec = POE_SHEET_SPEC.rows[this.state] || POE_SHEET_SPEC.rows.perch;
    const fw = POE_SHEET_SPEC.frameW;
    const fh = POE_SHEET_SPEC.frameH;

    // Légère respiration / battement en alerte ou vol
    const bobY =
      this.state === POE_STATES.FLAP
        ? Math.round(Math.sin(this.animTime * 14) * 2)
        : this.state === POE_STATES.ALERT
        ? Math.round(Math.sin(this.animTime * 12) * 1)
        : 0;

    // Ombre discrète sous les serres
    if (this.state !== POE_STATES.FLAP) {
      ctx.fillStyle = 'rgba(14, 10, 22, 0.45)';
      ctx.fillRect(cx - 10, cy - 1, 20, 2);
    }

    if (sheet && sheet.naturalWidth > 0) {
      const sx = (this.frameIndex % spec.frames) * fw;
      const sy = spec.row * fh;
      ctx.save();
      ctx.translate(cx, cy + bobY);
      if (this.facing < 0) ctx.scale(-1, 1);
      // Ancrage strict bottom-center (anchorX = fw/2, anchorY = fh)
      ctx.drawImage(sheet, sx, sy, fw, fh, -Math.floor(fw / 2), -fh, fw, fh);
      ctx.restore();
    } else {
      // Fallback pixel-art lisible si la feuille n'est pas encore chargée
      ctx.save();
      ctx.fillStyle = '#1d2238';
      ctx.fillRect(cx - 8, cy - 22 + bobY, 16, 18);
      ctx.fillStyle = '#ffd54f';
      ctx.fillRect(cx + (this.facing >= 0 ? 6 : -10), cy - 18 + bobY, 4, 3);
      ctx.restore();
    }

    // Petit signe d'exclamation doré en état ALERT
    if (this.state === POE_STATES.ALERT) {
      const pulse = Math.floor(this.animTime * 8) % 2 === 0;
      ctx.save();
      ctx.fillStyle = '#120a1e';
      ctx.fillRect(cx - 4, cy - fh - 11, 8, 11);
      ctx.fillStyle = pulse ? '#ffca28' : '#ff7043';
      ctx.fillRect(cx - 1, cy - fh - 9, 2, 5);
      ctx.fillRect(cx - 1, cy - fh - 3, 2, 2);
      ctx.restore();
    }
  }

  _drawComicBubble(ctx, anchorX, anchorY, minX, maxX, minY) {
    if (!this.bubbleText || this.bubbleTimer <= 0) return;

    ctx.save();
    ctx.font = 'bold 7px monospace';
    const maxTextW = Math.min(200, Math.max(124, maxX - minX - 24));
    const lines = wrapBubbleLines(ctx, this.bubbleText, maxTextW);
    let contentW = 72;
    for (const ln of lines) {
      contentW = Math.max(contentW, Math.ceil(ctx.measureText(ln).width));
    }

    const padX = 8;
    const padY = 6;
    const lineH = 10;
    const boxW = contentW + padX * 2;
    const boxH = lines.length * lineH + padY * 2 + 4;

    // Place la bulle au-dessus de Poe, clampée proprement dans l'écran visible
    let bx = Math.floor(anchorX - boxW / 2);
    bx = Math.max(minX + 6, Math.min(maxX - boxW - 6, bx));
    let by = Math.floor(anchorY - POE_SHEET_SPEC.frameH - boxH - 8);
    if (by < minY + 6) {
      by = Math.floor(anchorY - POE_SHEET_SPEC.frameH + 2);
      // Décale sur le côté du bec si le haut est trop proche du plafond
      bx = this.facing < 0 ? Math.max(minX + 6, Math.floor(anchorX - boxW - 22)) : Math.min(maxX - boxW - 6, Math.floor(anchorX + 22));
    }

    const fade = this.bubbleTimer < 0.4 ? Math.max(0.15, this.bubbleTimer / 0.4) : 1;
    ctx.globalAlpha = fade;

    // Ombre portée BD
    ctx.fillStyle = 'rgba(10, 6, 20, 0.55)';
    ctx.fillRect(bx + 2, by + 2, boxW, boxH);

    // Corps bulle parchemin clair très lisible sur ciel crépusculaire
    ctx.fillStyle = '#fff9eb';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = '#1b132b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

    // Pointe BD vers le bec de Poe
    const tailX = Math.max(bx + 10, Math.min(bx + boxW - 12, Math.floor(anchorX)));
    ctx.fillStyle = '#fff9eb';
    ctx.beginPath();
    ctx.moveTo(tailX - 4, by + boxH - 1);
    ctx.lineTo(tailX + 4, by + boxH - 1);
    ctx.lineTo(tailX + (this.facing < 0 ? -3 : 3), by + boxH + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1b132b';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Cartouche locuteur (POE)
    const tagW = Math.max(30, Math.ceil(ctx.measureText(this.bubbleSpeaker).width) + 10);
    ctx.fillStyle = '#283593';
    ctx.fillRect(bx + 6, by - 6, tagW, 10);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 6.5, by - 5.5, tagW - 1, 9);
    ctx.fillStyle = '#fff59d';
    ctx.textAlign = 'left';
    ctx.font = 'bold 6px monospace';
    ctx.fillText(this.bubbleSpeaker, bx + 10, by + 1);

    // Texte français net
    ctx.fillStyle = '#1a1228';
    ctx.font = 'bold 7px monospace';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], bx + padX, by + padY + 8 + i * lineH);
    }

    ctx.restore();
  }

  /**
   * Rendu en espace monde (corniches, toits, rebords de Mulhouse) — uniquement pendant un texte actif.
   */
  renderWorld(ctx, assets, camera) {
    if (!this.visible || !this.hasActiveText() || this.mode !== 'world') return;
    const visW = camera?.getVisibleWidth ? camera.getVisibleWidth() : VIEW_W;
    const camX = camera ? camera.x : 0;
    if (this.x + 80 < camX || this.x - 80 > camX + visW) return;

    this._drawSprite(ctx, assets, this.x, this.y);
    this._drawComicBubble(ctx, this.x, this.y, camX, camX + visW, camera ? camera.y : 0);
  }

  /**
   * Rendu en espace écran (perché sur une corniche HUD) — uniquement pendant un texte actif.
   */
  renderHud(ctx, assets, viewW = VIEW_W, viewH = VIEW_H) {
    if (!this.visible || !this.hasActiveText() || this.mode !== 'hud') return;
    const hx = Math.min(viewW - 26, Math.max(26, this.x));
    const hy = Math.min(viewH - 14, Math.max(54, this.y));
    this._drawSprite(ctx, assets, hx, hy);
    this._drawComicBubble(ctx, hx, hy, 0, viewW, 0);
  }

  getSnapshot() {
    const bubbleActive = this.hasActiveText();
    return {
      id: this.id,
      playable: this.playable,
      isMount: this.isMount,
      isNpcNarrator: this.isNpcNarrator,
      visible: this.visible && bubbleActive,
      mode: this.mode,
      state: this.state,
      frameIndex: this.frameIndex,
      x: this.x,
      y: this.y,
      facing: this.facing,
      bubbleActive,
      bubbleText: this.bubbleText,
      activeEntryId: this.activeEntryId,
    };
  }
}
