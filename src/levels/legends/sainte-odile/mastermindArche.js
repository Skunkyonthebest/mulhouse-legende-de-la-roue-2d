// Mini-jeu #1 — Le Sceau des 4 glyphes de l'Arche du Mur païen (Mastermind)
// 4 emplacements × 5 glyphes sobres tous distincts, retour Wordle par case,
// zéro chrono d'échec, essais illimités, aide optionnelle de Poe (3 et 6 essais).
// Rendu pixel-perfect 480x270 (imageSmoothingEnabled = false), PC + tactile, 100 % français.

import { VIEW_W, VIEW_H } from '../../../core/camera2d.js';

export const ARCH_GLYPHS = [
  {
    id: 'feuille',
    label: 'FEUILLE',
    keyHint: '1',
    color: '#43a047',
    light: '#a5d6a7',
    dark: '#1b5e20',
  },
  {
    id: 'eau',
    label: 'EAU',
    keyHint: '2',
    color: '#29b6f6',
    light: '#b3e5fc',
    dark: '#01579b',
  },
  {
    id: 'pierre',
    label: 'PIERRE',
    keyHint: '3',
    color: '#d87a4a',
    light: '#ffd0a8',
    dark: '#6d361d',
  },
  {
    id: 'soleil',
    label: 'SOLEIL',
    keyHint: '4',
    color: '#ffca28',
    light: '#fff59d',
    dark: '#b26a00',
  },
  {
    id: 'etoile',
    label: 'ÉTOILE',
    keyHint: '5',
    color: '#80deea',
    light: '#e0f7fa',
    dark: '#006064',
  },
];

export const ARCH_GLYPH_MAP = Object.fromEntries(ARCH_GLYPHS.map((g) => [g.id, g]));

const FADE_IN_DURATION = 0.28;
const FADE_OUT_DURATION = 0.22;
const CELEBRATION_DURATION = 2.6;

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function hitRect(x, y, r) {
  return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/**
 * Moteur de logique pure du Sceau des 4 glyphes (100 % testable hors navigateur).
 */
export class MastermindArchePuzzle {
  constructor(options = {}) {
    this.slots = options.slots || 4;
    this.symbols = (options.symbols || ARCH_GLYPHS.map((g) => g.id)).slice();
    this.poeHintAfterTries = options.poeHintAfterTries ?? 3;
    this.poeSecondHintAfterTries = options.poeSecondHintAfterTries ?? 6;
    this.noFailTimer = true;
    this.reset(options);
  }

  reset(options = {}) {
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;
    if (Array.isArray(options.secret) && options.secret.length === this.slots) {
      const unique = new Set(options.secret);
      if (unique.size !== this.slots || !options.secret.every((s) => this.symbols.includes(s))) {
        throw new Error('Combinaison secrète invalide : 4 glyphes distincts requis.');
      }
      this.secret = options.secret.slice();
    } else {
      const pool = this.symbols.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      this.secret = pool.slice(0, this.slots);
    }

    this.attempts = [];
    this.lockedSlots = new Map(); // slotIndex -> symbolId (révélé par Poe)
    this.currentGuess = Array(this.slots).fill(null);
    this.selectedSlot = 0;
    this.solved = false;
    this.hintsUsed = 0;
    this.poeMessage =
      'Croa ! Aligne 4 glyphes distincts sur la dalle. Pas de chrono : observe bien les couleurs !';
    this.lastStatusNote = '';
  }

  isSlotLocked(slotIndex) {
    return this.lockedSlots.has(slotIndex);
  }

  isSymbolUsedInCurrent(symbolId, ignoreSlot = -1) {
    for (let i = 0; i < this.slots; i++) {
      if (i === ignoreSlot) continue;
      if (this.currentGuess[i] === symbolId) return true;
    }
    return false;
  }

  _firstEditableSlot(preferEmpty = true) {
    if (preferEmpty) {
      for (let i = 0; i < this.slots; i++) {
        if (!this.isSlotLocked(i) && this.currentGuess[i] === null) return i;
      }
    }
    for (let i = 0; i < this.slots; i++) {
      if (!this.isSlotLocked(i)) return i;
    }
    return 0;
  }

  _nextEditableEmptyAfter(startIndex) {
    for (let step = 1; step <= this.slots; step++) {
      const idx = (startIndex + step) % this.slots;
      if (!this.isSlotLocked(idx) && this.currentGuess[idx] === null) return idx;
    }
    return startIndex;
  }

  selectSlot(slotIndex) {
    if (slotIndex < 0 || slotIndex >= this.slots) return false;
    if (this.isSlotLocked(slotIndex)) {
      this.lastStatusNote = 'Case verrouillée par Poe.';
      return false;
    }
    this.selectedSlot = slotIndex;
    return true;
  }

  moveCursor(delta) {
    if (this.solved) return this.selectedSlot;
    const dir = delta >= 0 ? 1 : -1;
    for (let step = 1; step <= this.slots; step++) {
      const idx = (this.selectedSlot + dir * step + this.slots) % this.slots;
      if (!this.isSlotLocked(idx)) {
        this.selectedSlot = idx;
        return idx;
      }
    }
    return this.selectedSlot;
  }

  placeSymbol(symbolId, slotIndex = this.selectedSlot) {
    if (this.solved) return { ok: false, reason: 'solved' };
    if (!this.symbols.includes(symbolId)) return { ok: false, reason: 'invalid_symbol' };

    let target = slotIndex;
    if (this.isSlotLocked(target)) {
      target = this._firstEditableSlot(true);
      if (this.isSlotLocked(target)) return { ok: false, reason: 'locked' };
    }

    // Anti-doublon strict sur la ligne courante
    if (this.isSymbolUsedInCurrent(symbolId, target)) {
      this.lastStatusNote = 'Déjà posé sur cette ligne (4 symboles distincts).';
      return { ok: false, reason: 'duplicate' };
    }

    this.currentGuess[target] = symbolId;
    this.selectedSlot = this._nextEditableEmptyAfter(target);
    this.lastStatusNote = '';
    return { ok: true, slot: target };
  }

  clearSlot(slotIndex = this.selectedSlot) {
    if (this.solved) return false;
    if (slotIndex < 0 || slotIndex >= this.slots) return false;
    if (this.isSlotLocked(slotIndex)) {
      this.lastStatusNote = 'Case verrouillée par Poe.';
      return false;
    }
    if (this.currentGuess[slotIndex] !== null) {
      this.currentGuess[slotIndex] = null;
      this.selectedSlot = slotIndex;
      this.lastStatusNote = '';
      return true;
    }
    // Si la case courante est déjà vide, effacer la dernière case libre remplie (ergonomie Backspace)
    for (let i = this.slots - 1; i >= 0; i--) {
      if (!this.isSlotLocked(i) && this.currentGuess[i] !== null) {
        this.currentGuess[i] = null;
        this.selectedSlot = i;
        this.lastStatusNote = '';
        return true;
      }
    }
    return false;
  }

  cycleSlot(delta = 1) {
    if (this.solved) return { ok: false, reason: 'solved' };
    if (this.isSlotLocked(this.selectedSlot)) {
      this.selectedSlot = this._firstEditableSlot(false);
    }
    const slot = this.selectedSlot;
    if (this.isSlotLocked(slot)) return { ok: false, reason: 'locked' };

    const cur = this.currentGuess[slot];
    const startIdx = cur ? this.symbols.indexOf(cur) : delta > 0 ? -1 : 0;
    const step = delta >= 0 ? 1 : -1;

    for (let tries = 0; tries < this.symbols.length; tries++) {
      const idx = (startIdx + step * (tries + 1) + this.symbols.length * 4) % this.symbols.length;
      const cand = this.symbols[idx];
      if (!this.isSymbolUsedInCurrent(cand, slot)) {
        this.currentGuess[slot] = cand;
        this.lastStatusNote = '';
        return { ok: true, slot, symbol: cand };
      }
    }
    return { ok: false, reason: 'none_available' };
  }

  canSubmit() {
    if (this.solved) return false;
    if (this.currentGuess.some((s) => !s)) return false;
    return new Set(this.currentGuess).size === this.slots;
  }

  /**
   * Évaluation Wordle par case :
   * - 'exact' (vert) : bon glyphe à la bonne place
   * - 'misplaced' (or) : bon glyphe présent ailleurs
   * - 'absent' (gris) : glyphe absent de la combinaison
   */
  evaluateGuess(guess) {
    return guess.map((sym, i) => {
      if (sym === this.secret[i]) return 'exact';
      if (this.secret.includes(sym)) return 'misplaced';
      return 'absent';
    });
  }

  submit() {
    if (!this.canSubmit()) return { ok: false, reason: 'incomplete' };
    const guess = this.currentGuess.slice();
    const feedback = this.evaluateGuess(guess);
    const exactCount = feedback.filter((f) => f === 'exact').length;
    const misplacedCount = feedback.filter((f) => f === 'misplaced').length;
    const isWin = exactCount === this.slots;

    const record = {
      index: this.attempts.length + 1,
      guess,
      feedback,
      exactCount,
      misplacedCount,
      isWin,
    };
    this.attempts.push(record);

    if (isWin) {
      this.solved = true;
      this.poeMessage =
        "Croa ! Bravo, les quatre glyphes répondent — l'Arche du Mur païen s'ouvre !";
      this.lastStatusNote = 'Sceau déverrouillé !';
      return { ok: true, record, solved: true };
    }

    // Prépare la ligne suivante en conservant uniquement les cases verrouillées par Poe
    this.currentGuess = Array(this.slots).fill(null);
    for (const [slotIdx, sym] of this.lockedSlots.entries()) {
      this.currentGuess[slotIdx] = sym;
    }
    this.selectedSlot = this._firstEditableSlot(true);

    if (this.canRequestPoeHint() && this.attempts.length === this.poeHintAfterTries) {
      this.poeMessage =
        'Croa ! Besoin de mes yeux de corbeau ? Appuie sur INDICE DE POE pour verrouiller un glyphe !';
    } else if (exactCount >= 2) {
      this.poeMessage = `Croa ! ${exactCount} glyphes sont déjà au bon endroit, tu chauffes !`;
    } else if (exactCount + misplacedCount >= 3) {
      this.poeMessage = 'Croa ! Presque tous les bons symboles sont là — échange leur ordre !';
    } else {
      this.poeMessage =
        'Croa ! Vert = bonne place, Or = ailleurs, Gris = absent. Prends ton temps !';
    }
    this.lastStatusNote = '';
    return { ok: true, record, solved: false };
  }

  canRequestPoeHint() {
    if (this.solved) return false;
    if (this.lockedSlots.size >= this.slots - 1) return false;
    if (this.hintsUsed === 0 && this.attempts.length >= this.poeHintAfterTries) return true;
    if (this.hintsUsed === 1 && this.attempts.length >= this.poeSecondHintAfterTries) return true;
    return false;
  }

  nextHintThreshold() {
    if (this.hintsUsed === 0) return this.poeHintAfterTries;
    if (this.hintsUsed === 1) return this.poeSecondHintAfterTries;
    return null;
  }

  requestPoeHint() {
    if (!this.canRequestPoeHint()) return { ok: false, reason: 'unavailable' };

    const lastAttempt = this.attempts[this.attempts.length - 1] || null;
    const unlockedIndices = [];
    for (let i = 0; i < this.slots; i++) {
      if (!this.isSlotLocked(i)) unlockedIndices.push(i);
    }
    if (unlockedIndices.length === 0) return { ok: false, reason: 'none_left' };

    // Préfère révéler une case que le joueur n'avait PAS encore trouvée exacte au dernier essai
    let chosen = unlockedIndices.find((i) => !lastAttempt || lastAttempt.feedback[i] !== 'exact');
    if (chosen === undefined) chosen = unlockedIndices[0];

    const secretSym = this.secret[chosen];
    // Si le joueur avait placé ce glyphe dans une autre case libre, on la libère proprement
    for (let i = 0; i < this.slots; i++) {
      if (i !== chosen && !this.isSlotLocked(i) && this.currentGuess[i] === secretSym) {
        this.currentGuess[i] = null;
      }
    }

    this.lockedSlots.set(chosen, secretSym);
    this.currentGuess[chosen] = secretSym;
    this.hintsUsed += 1;
    if (this.selectedSlot === chosen) {
      this.selectedSlot = this._firstEditableSlot(true);
    }

    const glyphLabel = ARCH_GLYPH_MAP[secretSym]?.label || secretSym.toUpperCase();
    this.poeMessage = `Croa ! Case ${chosen + 1} : ${glyphLabel} ! Je l'ai gravée et verrouillée pour toi.`;
    this.lastStatusNote = `Indice Poe : case ${chosen + 1} = ${glyphLabel}`;
    return { ok: true, slot: chosen, symbol: secretSym, hintsUsed: this.hintsUsed };
  }

  getSnapshot() {
    return {
      slots: this.slots,
      secret: this.secret.slice(),
      attemptsCount: this.attempts.length,
      attempts: this.attempts.map((a) => ({
        index: a.index,
        guess: a.guess.slice(),
        feedback: a.feedback.slice(),
        isWin: a.isWin,
      })),
      currentGuess: this.currentGuess.slice(),
      selectedSlot: this.selectedSlot,
      lockedSlots: Object.fromEntries(this.lockedSlots.entries()),
      solved: this.solved,
      hintsUsed: this.hintsUsed,
      canHint: this.canRequestPoeHint(),
      canSubmit: this.canSubmit(),
      noFailTimer: this.noFailTimer,
      poeMessage: this.poeMessage,
    };
  }
}

/**
 * Dessin pixel-art 16-bit des 5 glyphes sobres (forme + couleur distinctes, zéro symbole ésotérique).
 */
export function drawArchGlyphIcon(ctx, symbolId, cx, cy, scale = 1, alpha = 1) {
  const def = ARCH_GLYPH_MAP[symbolId];
  if (!def) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(Math.round(cx), Math.round(cy));
  if (scale !== 1) ctx.scale(scale, scale);

  const px = (x, y, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };

  if (symbolId === 'feuille') {
    // Branche / fougère des Vosges
    px(-1, 5, 2, 3, def.dark);
    px(-2, 1, 4, 5, def.dark);
    px(-5, -1, 10, 4, def.dark);
    px(-4, -5, 8, 4, def.dark);
    px(-2, -7, 4, 3, def.dark);
    px(-4, 0, 8, 2, def.color);
    px(-3, -4, 6, 4, def.color);
    px(-1, -6, 2, 2, def.light);
    px(0, -5, 1, 9, def.light);
    px(-3, -1, 2, 1, def.light);
    px(1, -3, 2, 1, def.light);
  } else if (symbolId === 'eau') {
    // Goutte de source & onde
    px(-1, -7, 2, 2, def.dark);
    px(-3, -5, 6, 3, def.dark);
    px(-5, -2, 10, 5, def.dark);
    px(-4, 3, 8, 3, def.dark);
    px(-2, 5, 4, 2, def.dark);
    px(-2, -4, 4, 3, def.color);
    px(-4, -1, 8, 4, def.color);
    px(-3, 3, 6, 2, def.color);
    px(-2, -2, 2, 4, def.light);
    px(-1, -5, 2, 2, def.light);
    px(-4, 6, 8, 1, def.light);
  } else if (symbolId === 'pierre') {
    // Bloc cyclopéen du Mur païen
    px(-7, -5, 14, 11, def.dark);
    px(-6, -4, 12, 9, def.color);
    px(-6, -4, 12, 2, def.light);
    px(-6, -4, 2, 7, def.light);
    px(-6, 3, 12, 2, def.dark);
    px(4, -2, 2, 6, def.dark);
    // Rainure ciselée
    px(-3, -1, 6, 1, def.dark);
    px(-2, 0, 5, 1, def.light);
  } else if (symbolId === 'soleil') {
    // Disque solaire rayonnant
    px(-1, -8, 2, 2, def.color);
    px(-1, 6, 2, 2, def.color);
    px(-8, -1, 2, 2, def.color);
    px(6, -1, 2, 2, def.color);
    px(-6, -6, 2, 2, def.light);
    px(4, -6, 2, 2, def.light);
    px(-6, 4, 2, 2, def.light);
    px(4, 4, 2, 2, def.light);
    px(-4, -4, 8, 8, def.dark);
    px(-3, -3, 6, 6, def.color);
    px(-2, -2, 3, 3, def.light);
  } else if (symbolId === 'etoile') {
    // Étoile à 4 branches scintillante
    px(-1, -7, 2, 14, def.dark);
    px(-7, -1, 14, 2, def.dark);
    px(-3, -3, 6, 6, def.dark);
    px(-1, -6, 2, 12, def.color);
    px(-6, -1, 12, 2, def.color);
    px(-2, -2, 4, 4, def.light);
    px(0, -5, 1, 10, def.light);
    px(-5, 0, 10, 1, def.light);
  }
  ctx.restore();
}

function wrapText(ctx, text, maxW) {
  if (!text) return [];
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Overlay tablette en grès 16-bit (480x270) pilotant MastermindArchePuzzle.
 */
export class MastermindArcheModal {
  constructor(options = {}) {
    this.puzzle = new MastermindArchePuzzle(options);
    this.active = false;
    this.elapsed = 0;
    this.fadeElapsed = 0;
    this.closingFade = null;
    this.celebrating = false;
    this.celebrationTimer = 0;
    this.shakeTimer = 0;
    this.onSolvedCallback = null;
    this.onCloseCallback = null;

    // Zones cliquables en espace 480x270
    this.closeBtn = { x: 376, y: 16, w: 72, h: 16 };
    this.slotRects = [];
    this.paletteRects = [];
    this.validateBtn = { x: 292, y: 168, w: 150, h: 26 };
    this.hintBtn = { x: 292, y: 136, w: 150, h: 24 };
    this.continueBtn = { x: 166, y: 196, w: 148, h: 24 };
    this._buildLayoutRects();
  }

  _buildLayoutRects() {
    this.slotRects = [];
    for (let i = 0; i < this.puzzle.slots; i++) {
      this.slotRects.push({
        index: i,
        x: 42 + i * 58,
        y: 164,
        w: 50,
        h: 32,
      });
    }
    this.paletteRects = [];
    for (let i = 0; i < ARCH_GLYPHS.length; i++) {
      this.paletteRects.push({
        symbolId: ARCH_GLYPHS[i].id,
        index: i,
        x: 34 + i * 83,
        y: 206,
        w: 77,
        h: 42,
      });
    }
  }

  isOpen() {
    return this.active;
  }

  isFadingOut() {
    return Boolean(this.closingFade);
  }

  open({ onSolved = null, onClose = null } = {}) {
    this.active = true;
    this.fadeElapsed = 0;
    this.closingFade = null;
    this.celebrating = false;
    this.celebrationTimer = 0;
    this.puzzle.selectedSlot = this.puzzle._firstEditableSlot(true);
    this.onSolvedCallback = onSolved;
    this.onCloseCallback = onClose;
  }

  close(withFade = true) {
    if (!this.active) return;
    this.active = false;
    this.celebrating = false;
    if (withFade) {
      this.closingFade = { elapsed: 0, duration: FADE_OUT_DURATION };
    } else {
      this.closingFade = null;
    }
    const cb = this.onCloseCallback;
    this.onCloseCallback = null;
    if (cb) cb(this.puzzle.solved);
  }

  resetPuzzle(options = {}) {
    this.puzzle.reset(options);
    this.celebrating = false;
    this.celebrationTimer = 0;
    this.shakeTimer = 0;
  }

  _playSfx(audio, kind) {
    if (!audio || typeof audio._tone !== 'function') return;
    if (kind === 'place') {
      audio._tone(420, 560, 0.06, 'triangle', 0.08);
    } else if (kind === 'clear') {
      audio._tone(320, 210, 0.06, 'triangle', 0.07);
    } else if (kind === 'denied') {
      audio._tone(160, 120, 0.09, 'square', 0.08);
    } else if (kind === 'submit') {
      audio._tone(392, 494, 0.08, 'square', 0.08);
      audio._tone(494, 587, 0.09, 'triangle', 0.07, 0.05);
    } else if (kind === 'hint') {
      audio._tone(523, 659, 0.08, 'sine', 0.1);
      audio._tone(659, 784, 0.11, 'triangle', 0.09, 0.07);
    } else if (kind === 'win') {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, i) => audio._tone(n, n * 1.02, 0.14, 'triangle', 0.12, i * 0.075));
    }
  }

  _triggerSubmit(audio) {
    if (!this.puzzle.canSubmit()) {
      this.shakeTimer = 0.22;
      this.puzzle.lastStatusNote = 'Pose 4 glyphes distincts avant de valider.';
      this._playSfx(audio, 'denied');
      return false;
    }
    const res = this.puzzle.submit();
    if (!res.ok) return false;
    if (res.solved) {
      this.celebrating = true;
      this.celebrationTimer = 0;
      this._playSfx(audio, 'win');
      if (this.onSolvedCallback) {
        this.onSolvedCallback(this.puzzle.getSnapshot());
      }
    } else {
      this._playSfx(audio, 'submit');
    }
    return true;
  }

  _triggerHint(audio) {
    const res = this.puzzle.requestPoeHint();
    if (res.ok) {
      this._playSfx(audio, 'hint');
      return true;
    }
    this._playSfx(audio, 'denied');
    return false;
  }

  update(dt, input, audio = null) {
    if (!this.active) return;
    this.elapsed += dt;
    this.fadeElapsed = Math.min(FADE_IN_DURATION, this.fadeElapsed + dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    if (this.celebrating) {
      this.celebrationTimer += dt;
      const jp = input?.justPressed;
      const skip =
        this.celebrationTimer > 0.35 &&
        (jp?.has('Enter') || jp?.has('Space') || jp?.has('Escape'));
      if (skip || this.celebrationTimer >= CELEBRATION_DURATION) {
        this.close(true);
      }
      return;
    }

    const jp = input?.justPressed;
    if (!jp) return;

    if (jp.has('Escape')) {
      this._playSfx(audio, 'clear');
      this.close(true);
      return;
    }

    if (jp.has('ArrowLeft') || jp.has('KeyA') || jp.has('KeyQ')) {
      this.puzzle.moveCursor(-1);
      this._playSfx(audio, 'place');
    } else if (jp.has('ArrowRight') || jp.has('KeyD')) {
      this.puzzle.moveCursor(1);
      this._playSfx(audio, 'place');
    } else if (jp.has('ArrowUp') || jp.has('KeyW') || jp.has('KeyZ')) {
      const r = this.puzzle.cycleSlot(-1);
      this._playSfx(audio, r.ok ? 'place' : 'denied');
    } else if (jp.has('ArrowDown') || jp.has('KeyS')) {
      const r = this.puzzle.cycleSlot(1);
      this._playSfx(audio, r.ok ? 'place' : 'denied');
    } else if (jp.has('Backspace') || jp.has('Delete')) {
      const ok = this.puzzle.clearSlot();
      this._playSfx(audio, ok ? 'clear' : 'denied');
    } else if (jp.has('KeyH')) {
      this._triggerHint(audio);
    } else if (jp.has('Enter') || jp.has('Space')) {
      this._triggerSubmit(audio);
    } else {
      for (let i = 0; i < ARCH_GLYPHS.length; i++) {
        if (jp.has(`Digit${i + 1}`) || jp.has(`Numpad${i + 1}`)) {
          const r = this.puzzle.placeSymbol(ARCH_GLYPHS[i].id);
          if (!r.ok) this.shakeTimer = 0.16;
          this._playSfx(audio, r.ok ? 'place' : 'denied');
          break;
        }
      }
    }
  }

  updateClosingFade(dt) {
    if (!this.closingFade) return;
    this.closingFade.elapsed += dt;
    if (this.closingFade.elapsed >= this.closingFade.duration) {
      this.closingFade = null;
    }
  }

  handleClick(ux, uy, audio = null) {
    if (!this.active) return false;
    if (this.celebrating) {
      if (this.celebrationTimer > 0.25 || hitRect(ux, uy, this.continueBtn)) {
        this.close(true);
      }
      return true;
    }

    if (hitRect(ux, uy, this.closeBtn)) {
      this._playSfx(audio, 'clear');
      this.close(true);
      return true;
    }

    if (hitRect(ux, uy, this.validateBtn)) {
      this._triggerSubmit(audio);
      return true;
    }

    if (hitRect(ux, uy, this.hintBtn)) {
      this._triggerHint(audio);
      return true;
    }

    // Clic sur une des 4 cases actives : efface si déjà remplie, sinon la sélectionne
    for (const sr of this.slotRects) {
      if (hitRect(ux, uy, sr)) {
        if (this.puzzle.isSlotLocked(sr.index)) {
          this.puzzle.lastStatusNote = 'Case verrouillée par Poe.';
          this._playSfx(audio, 'denied');
        } else if (this.puzzle.currentGuess[sr.index] !== null) {
          this.puzzle.clearSlot(sr.index);
          this._playSfx(audio, 'clear');
        } else {
          this.puzzle.selectSlot(sr.index);
          this._playSfx(audio, 'place');
        }
        return true;
      }
    }

    // Clic sur un glyphe de la palette en bas
    for (const pr of this.paletteRects) {
      if (hitRect(ux, uy, pr)) {
        const res = this.puzzle.placeSymbol(pr.symbolId);
        if (!res.ok) this.shakeTimer = 0.16;
        this._playSfx(audio, res.ok ? 'place' : 'denied');
        return true;
      }
    }

    return true;
  }

  renderClosingFade(ctx, assets = null) {
    if (!this.closingFade) return;
    const t = Math.min(1, this.closingFade.elapsed / this.closingFade.duration);
    const alpha = 1 - easeOutCubic(t);
    this._renderTablet(ctx, assets, alpha, Math.round(t * 6));
  }

  render(ctx, assets = null) {
    if (!this.active) return;
    const t = easeOutCubic(this.fadeElapsed / FADE_IN_DURATION);
    const offsetY = Math.round((1 - t) * -8);
    this._renderTablet(ctx, assets, t, offsetY);
  }

  _renderTablet(ctx, assets, alpha, offsetY) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    // Voile sombre doux laissant deviner l'Arche (08-arche-glyphes.png) derrière
    ctx.fillStyle = 'rgba(12, 16, 14, 0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const shakeX = this.shakeTimer > 0 ? Math.round(Math.sin(this.elapsed * 75) * 2) : 0;
    ctx.translate(shakeX, offsetY);

    // Tablette sculptée en grès rose des Vosges
    const tx = 20;
    const ty = 8;
    const tw = 440;
    const th = 254;
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(tx - 2, ty - 2, tw + 4, th + 4);
    ctx.fillStyle = '#5c3b2e';
    ctx.fillRect(tx, ty, tw, th);
    ctx.fillStyle = '#241a16';
    ctx.fillRect(tx + 5, ty + 5, tw - 10, th - 10);

    // Liseré doré & touches de mousse aux coins
    ctx.strokeStyle = '#d4a359';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 4.5, ty + 4.5, tw - 9, th - 9);
    ctx.fillStyle = '#689f38';
    ctx.fillRect(tx + 2, ty + 2, 10, 3);
    ctx.fillRect(tx + 2, ty + 2, 3, 9);
    ctx.fillRect(tx + tw - 12, ty + th - 5, 10, 3);

    // En-tête
    ctx.fillStyle = '#ffdf80';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'left';
    ctx.fillText("SCEAU DE L'ARCHE DU MUR PAÏEN", 32, 26);

    ctx.fillStyle = '#b0bec5';
    ctx.font = 'bold 6px monospace';
    ctx.fillText(
      `ESSAI #${this.puzzle.attempts.length + (this.puzzle.solved ? 0 : 1)} • 4 GLYPHES DISTINCTS • SANS CHRONO`,
      32,
      36
    );

    // Bouton Fermer
    const cb = this.closeBtn;
    ctx.fillStyle = '#5d2b2b';
    ctx.fillRect(cb.x, cb.y, cb.w, cb.h);
    ctx.strokeStyle = '#ef9a9a';
    ctx.strokeRect(cb.x + 0.5, cb.y + 0.5, cb.w - 1, cb.h - 1);
    ctx.fillStyle = '#fff5f5';
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FERMER [ÉCHAP]', cb.x + cb.w / 2, cb.y + 10);

    // Séparateur en-tête
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(30, 41, 420, 1);

    // --- COLONNE GAUCHE : Historique des 5 derniers essais + ligne active ---
    ctx.fillStyle = '#1b1411';
    ctx.fillRect(32, 46, 250, 112);
    ctx.strokeStyle = '#5d4037';
    ctx.strokeRect(32.5, 46.5, 249, 111);

    const visibleAttempts = this.puzzle.attempts.slice(-5);
    if (visibleAttempts.length === 0) {
      ctx.fillStyle = '#a1887f';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Choisis 4 glyphes distincts ci-dessous', 157, 94);
      ctx.font = '6px monospace';
      ctx.fillStyle = '#8d6e63';
      ctx.fillText('puis appuie sur VALIDER pour tester la dalle.', 157, 108);
    } else {
      for (let row = 0; row < visibleAttempts.length; row++) {
        const att = visibleAttempts[row];
        const ry = 51 + row * 21;
        ctx.fillStyle = '#8d6e63';
        ctx.font = 'bold 6px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`#${att.index}`, 49, ry + 12);

        for (let i = 0; i < this.puzzle.slots; i++) {
          const sx = 55 + i * 56;
          const fb = att.feedback[i];
          let bg = '#37353a';
          let border = '#757575';
          let mark = '×';
          let markCol = '#bdbdbd';
          if (fb === 'exact') {
            bg = '#1b5e20';
            border = '#69f0ae';
            mark = '✓';
            markCol = '#b9f6ca';
          } else if (fb === 'misplaced') {
            bg = '#7c4d00';
            border = '#ffd54f';
            mark = '↔';
            markCol = '#fff59d';
          }

          ctx.fillStyle = bg;
          ctx.fillRect(sx, ry, 50, 18);
          ctx.strokeStyle = border;
          ctx.strokeRect(sx + 0.5, ry + 0.5, 49, 17);

          drawArchGlyphIcon(ctx, att.guess[i], sx + 14, ry + 9, 0.82, 1);

          ctx.fillStyle = markCol;
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'right';
          ctx.fillText(mark, sx + 46, ry + 12);
        }
      }
    }

    // Ligne active (4 cases de saisie)
    for (const sr of this.slotRects) {
      const sym = this.puzzle.currentGuess[sr.index];
      const locked = this.puzzle.isSlotLocked(sr.index);
      const selected = !this.puzzle.solved && sr.index === this.puzzle.selectedSlot;

      ctx.fillStyle = locked ? '#1c3b24' : selected ? '#3b2c20' : '#261d19';
      ctx.fillRect(sr.x, sr.y, sr.w, sr.h);
      ctx.strokeStyle = locked
        ? '#69f0ae'
        : selected
          ? '#ffdf80'
          : sym
            ? '#bcaaa4'
            : '#6d4c41';
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeRect(sr.x + 0.5, sr.y + 0.5, sr.w - 1, sr.h - 1);
      ctx.lineWidth = 1;

      if (sym) {
        drawArchGlyphIcon(ctx, sym, sr.x + sr.w / 2, sr.y + 13, 0.95, 1);
        ctx.fillStyle = locked ? '#b9f6ca' : '#ffe0b2';
        ctx.font = 'bold 5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(ARCH_GLYPH_MAP[sym].label, sr.x + sr.w / 2, sr.y + 29);
      } else {
        ctx.fillStyle = selected ? '#ffca28' : '#6d4c41';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${sr.index + 1}`, sr.x + sr.w / 2, sr.y + 19);
      }

      if (locked) {
        ctx.fillStyle = '#69f0ae';
        ctx.font = 'bold 5px monospace';
        ctx.textAlign = 'right';
        ctx.fillText('POE', sr.x + sr.w - 3, sr.y + 7);
      }
    }

    // Note de statut discrète sous les cases
    if (this.puzzle.lastStatusNote) {
      ctx.fillStyle = '#ffd54f';
      ctx.font = 'bold 6px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(this.puzzle.lastStatusNote, 36, 203);
    }

    // --- COLONNE DROITE : Légende + Poe + Boutons Indice & Valider ---
    // Légende Wordle compacte
    ctx.fillStyle = '#1d1613';
    ctx.fillRect(290, 46, 154, 34);
    ctx.strokeStyle = '#5d4037';
    ctx.strokeRect(290.5, 46.5, 153, 33);
    const legend = [
      { col: '#69f0ae', txt: '✓ VERT : bonne place', y: 56 },
      { col: '#ffd54f', txt: '↔ OR : présent ailleurs', y: 66 },
      { col: '#9e9e9e', txt: '× GRIS : absent', y: 76 },
    ];
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'left';
    for (const l of legend) {
      ctx.fillStyle = l.col;
      ctx.fillText(l.txt, 297, l.y);
    }

    // Bloc Poe (portrait + conseil court)
    ctx.fillStyle = '#1b1728';
    ctx.fillRect(290, 84, 154, 48);
    ctx.strokeStyle = '#7e57c2';
    ctx.strokeRect(290.5, 84.5, 153, 47);
    const poeImg = assets?.get?.('poe_modal_portrait') || assets?.get?.('poe_portrait');
    if (poeImg && poeImg.naturalWidth > 0) {
      ctx.drawImage(poeImg, 293, 88, 34, 40);
    }
    const textX = poeImg ? 331 : 296;
    const textMaxW = poeImg ? 109 : 142;
    ctx.fillStyle = '#b39ddb';
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('POE :', textX, 94);
    ctx.fillStyle = '#ede7f6';
    ctx.font = '5.5px monospace';
    const poeLines = wrapText(ctx, this.puzzle.poeMessage, textMaxW).slice(0, 4);
    poeLines.forEach((line, idx) => {
      ctx.fillText(line, textX, 102 + idx * 7);
    });

    // Bouton Indice de Poe
    const hb = this.hintBtn;
    const canHint = this.puzzle.canRequestPoeHint();
    const nextThr = this.puzzle.nextHintThreshold();
    ctx.fillStyle = canHint ? '#4527a0' : '#262030';
    ctx.fillRect(hb.x, hb.y, hb.w, hb.h);
    ctx.strokeStyle = canHint ? '#ffdf80' : '#5e5074';
    ctx.strokeRect(hb.x + 0.5, hb.y + 0.5, hb.w - 1, hb.h - 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = canHint ? '#fff59d' : '#9e97ad';
    ctx.font = 'bold 6.5px monospace';
    if (canHint) {
      ctx.fillText('INDICE DE POE [H]', hb.x + hb.w / 2, hb.y + 10);
      ctx.font = '5.5px monospace';
      ctx.fillStyle = '#b3e5fc';
      ctx.fillText('Révèle & verrouille 1 case', hb.x + hb.w / 2, hb.y + 19);
    } else if (nextThr !== null && !this.puzzle.solved) {
      const rem = Math.max(0, nextThr - this.puzzle.attempts.length);
      ctx.fillText('INDICE DE POE', hb.x + hb.w / 2, hb.y + 10);
      ctx.font = '5.5px monospace';
      ctx.fillText(
        rem > 0 ? `Dispo dans ${rem} essai${rem > 1 ? 's' : ''}` : 'Indisponible',
        hb.x + hb.w / 2,
        hb.y + 19
      );
    } else {
      ctx.fillText('INDICES UTILISÉS', hb.x + hb.w / 2, hb.y + 14);
    }

    // Bouton VALIDER
    const vb = this.validateBtn;
    const ready = this.puzzle.canSubmit();
    ctx.fillStyle = ready ? '#2e7d32' : '#2c2926';
    ctx.fillRect(vb.x, vb.y, vb.w, vb.h);
    ctx.strokeStyle = ready ? '#a5d6a7' : '#5d4037';
    ctx.strokeRect(vb.x + 0.5, vb.y + 0.5, vb.w - 1, vb.h - 1);
    ctx.fillStyle = ready ? '#ffffff' : '#8d6e63';
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('VALIDER [ENTRÉE]', vb.x + vb.w / 2, vb.y + 16);

    // --- PALETTE DU BAS : 5 glyphes cliquables / tactiles ---
    for (const pr of this.paletteRects) {
      const def = ARCH_GLYPH_MAP[pr.symbolId];
      const used = this.puzzle.isSymbolUsedInCurrent(pr.symbolId);
      ctx.fillStyle = used ? '#1e1917' : '#33241d';
      ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
      ctx.strokeStyle = used ? '#4e3c34' : def.color;
      ctx.strokeRect(pr.x + 0.5, pr.y + 0.5, pr.w - 1, pr.h - 1);

      drawArchGlyphIcon(ctx, pr.symbolId, pr.x + pr.w / 2, pr.y + 16, 1.0, used ? 0.3 : 1);

      ctx.textAlign = 'left';
      ctx.fillStyle = used ? '#6d5c54' : '#d7ccc8';
      ctx.font = 'bold 5.5px monospace';
      ctx.fillText(`[${def.keyHint}]`, pr.x + 4, pr.y + 9);

      ctx.textAlign = 'center';
      ctx.fillStyle = used ? '#75665e' : def.light;
      ctx.font = 'bold 6px monospace';
      ctx.fillText(used ? 'POSÉ' : def.label, pr.x + pr.w / 2, pr.y + 37);
    }

    // --- BANDEAU DE CÉLÉBRATION DORÉE À LA VICTOIRE ---
    if (this.celebrating) {
      const pulse = 0.85 + Math.sin(this.elapsed * 10) * 0.15;
      ctx.fillStyle = 'rgba(14, 24, 16, 0.86)';
      ctx.fillRect(36, 58, 408, 174);
      ctx.strokeStyle = '#ffdf80';
      ctx.lineWidth = 2;
      ctx.strokeRect(37, 59, 406, 172);
      ctx.lineWidth = 1;

      ctx.fillStyle = `rgba(255, 223, 128, ${pulse.toFixed(2)})`;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('★ SCEAU DÉVERROUILLÉ ! ★', VIEW_W / 2, 86);

      ctx.fillStyle = '#b9f6ca';
      ctx.font = 'bold 7.5px monospace';
      ctx.fillText(
        `Résolu en ${this.puzzle.attempts.length} essai${this.puzzle.attempts.length > 1 ? 's' : ''} • Source de Sainte-Odile → 50 %`,
        VIEW_W / 2,
        103
      );

      // Affiche les 4 glyphes illuminés de la solution
      for (let i = 0; i < this.puzzle.slots; i++) {
        const gx = 122 + i * 64;
        ctx.fillStyle = '#1b5e20';
        ctx.fillRect(gx, 114, 48, 36);
        ctx.strokeStyle = '#ffdf80';
        ctx.strokeRect(gx + 0.5, 114.5, 47, 35);
        drawArchGlyphIcon(ctx, this.puzzle.secret[i], gx + 24, 129, 1.05, 1);
        ctx.fillStyle = '#fff59d';
        ctx.font = 'bold 5.5px monospace';
        ctx.fillText(ARCH_GLYPH_MAP[this.puzzle.secret[i]].label, gx + 24, 146);
      }

      ctx.fillStyle = '#ede7f6';
      ctx.font = 'bold 7px monospace';
      ctx.fillText(
        "Poe : « Croa ! Les quatre dalles s'illuminent — l'Arche s'ouvre ! »",
        VIEW_W / 2,
        175
      );

      const cnt = this.continueBtn;
      ctx.fillStyle = '#2e7d32';
      ctx.fillRect(cnt.x, cnt.y, cnt.w, cnt.h);
      ctx.strokeStyle = '#ffdf80';
      ctx.strokeRect(cnt.x + 0.5, cnt.y + 0.5, cnt.w - 1, cnt.h - 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7.5px monospace';
      ctx.fillText('CONTINUER [ENTRÉE]', cnt.x + cnt.w / 2, cnt.y + 15);
    }

    ctx.restore();
  }
}
