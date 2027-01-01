// Modale isolée « La Pierre des Bavards » (Klapperstein) — Option A
// Résolution logique 480x270 pixel-perfect, 100 % français, aucun chrono d'échec.
// Unique source de vérité : src/data/klapperstein.json (+ moteur pur src/systems/klappersteinGrid.js).

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import klappersteinData from '../data/klapperstein.json' with { type: 'json' };
import {
  KlappersteinGridEngine,
  GRID_REJECT_REASONS,
} from '../systems/klappersteinGrid.js';

export const KLAPPERSTEIN_MODAL = 'KLAPPERSTEIN_MODAL';

const FADE_IN_DURATION = 0.28;
const FLASH_BANNER_DURATION = 4.2;

const PANEL = { x: 8, y: 6, w: 464, h: 258 };
const BTN_RESTART = { x: 344, y: 10, w: 68, h: 15 };
const BTN_QUIT = { x: 416, y: 10, w: 50, h: 15 };

// Grille Acte 3 (6x5)
const GRID_ORIGIN = { x: 18, y: 42, cellW: 40, cellH: 38 };

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function hitRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function shuffleArray(list, rng = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function wrapTextLines(ctx, text, maxW, maxLines = 10) {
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
    // Stockage indisponible (navigation privée / tests hors navigateur)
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
  constructor(data = klappersteinData) {
    this.data = data;
    this.storageKey = data.storageKey || 'elsass_attack_klapperstein_v1';
    this.active = false;
    this.debugMode = false;
    this.elapsed = 0;
    this.fadeElapsed = 0;
    this.fadeAlpha = 0;
    this.pointerX = -100;
    this.pointerY = -100;

    // Callback de fermeture / victoire
    this.onCloseCallback = null;
    this.onCompleteCallback = null;

    // Bandeau FLASH INFO éphémère (visible au démarrage et à la victoire)
    this.flashBannerText = '';
    this.flashBannerTimer = 0;
    this.flashBannerDuration = FLASH_BANNER_DURATION;

    // Progression persistée
    this.currentAct = 1; // 1 | 2 | 3 | 4 (4 = écran conclusion)
    this.completed = false;
    this.rewardGranted = false;

    // --- Acte 1 : Remonter la rumeur ---
    this.testimonyById = new Map(
      (this.data.acte1_rumeurs.testimonies || []).map((t) => [t.id, t])
    );
    this.act1Order = [];
    this.act1SelectedCulprit = null;
    this.act1Errors = 0;
    this.act1Feedback = '';
    this.act1Solved = false;
    this.act1Drag = null; // { index, startY, currentY, targetIndex, moved }
    this.act1Zones = { cards: [], upBtns: [], downBtns: [], culpritBtns: [], validateBtn: null };

    // --- Acte 2 : Duel de mauvaises langues ---
    this.act2PlayerScore = 0;
    this.act2EnemyScore = 0;
    this.act2Deck = [];
    this.act2Round = null;
    this.act2ShuffledChoices = [];
    this.act2Phase = 'choose'; // 'choose' | 'feedback' | 'won' | 'lost'
    this.act2LastChoice = null;
    this.act2LastPoeComment = '';
    this.act2PoeCommentCursor = 0;
    this.act2RoundNumber = 1;
    this.act2Zones = { choiceBtns: [], nextBtn: null };

    // --- Acte 3 : La tournée de l'âne ---
    this.grid = new KlappersteinGridEngine(this.data.acte3_tournee);
    this.act3Message = '';
    this.act3MessageTone = 'info'; // 'info' | 'warn' | 'ok'
    this.act3Zones = { undoBtn: null, restartActBtn: null };

    // --- Conclusion ---
    this.conclusionBtn = { x: 152, y: 214, w: 176, h: 26 };
    this.debugActBtns = [
      { act: 1, label: 'A1', x: 276, y: 10, w: 19, h: 15 },
      { act: 2, label: 'A2', x: 298, y: 10, w: 19, h: 15 },
      { act: 3, label: 'A3', x: 320, y: 10, w: 19, h: 15 },
    ];

    this._initFreshState(false);
    this._loadFromStorage();
  }

  _initFreshState(keepRewardFlag = true) {
    const prevReward = keepRewardFlag ? this.rewardGranted : false;
    this.currentAct = 1;
    this.completed = false;
    this.rewardGranted = prevReward;
    this._resetAct1State();
    this._resetAct2State();
    this._resetAct3State();
  }

  _resetAct1State() {
    this.act1Order = (this.data.acte1_rumeurs.testimonies || []).map((t) => t.id);
    this.act1SelectedCulprit = null;
    this.act1Errors = 0;
    this.act1Feedback = '';
    this.act1Solved = false;
    this.act1Drag = null;
  }

  _resetAct2State() {
    this.act2PlayerScore = 0;
    this.act2EnemyScore = 0;
    this.act2Deck = shuffleArray(
      (this.data.acte2_duel.rounds || []).map((r) => r.id)
    );
    this.act2Round = null;
    this.act2ShuffledChoices = [];
    this.act2Phase = 'choose';
    this.act2LastChoice = null;
    this.act2LastPoeComment = '';
    this.act2RoundNumber = 0;
    this._drawNextAct2Round();
  }

  _resetAct3State() {
    this.grid.reset();
    this.act3Message = '';
    this.act3MessageTone = 'info';
  }

  _drawNextAct2Round() {
    const rounds = this.data.acte2_duel.rounds || [];
    if (this.act2Deck.length === 0) {
      // Sécurité uniquement si un futur JSON avait moins de tours que nécessaire
      this.act2Deck = shuffleArray(rounds.map((r) => r.id));
    }
    const nextId = this.act2Deck.shift();
    const round = rounds.find((r) => r.id === nextId) || rounds[0];
    this.act2Round = round;
    this.act2ShuffledChoices = shuffleArray(
      (round.choices || []).map((c, idx) => ({ ...c, _origIdx: idx }))
    );
    this.act2Phase = 'choose';
    this.act2LastChoice = null;
    this.act2LastPoeComment = '';
    this.act2RoundNumber += 1;
  }

  _saveToStorage() {
    safeStorageSet(this.storageKey, {
      version: 1,
      currentAct: this.currentAct,
      completed: this.completed,
      rewardGranted: this.rewardGranted,
      act1: {
        order: this.act1Order,
        selectedCulprit: this.act1SelectedCulprit,
        errors: this.act1Errors,
        solved: this.act1Solved,
      },
      act2: {
        playerScore: this.act2PlayerScore,
        enemyScore: this.act2EnemyScore,
        deck: this.act2Deck,
        roundId: this.act2Round?.id || null,
        roundNumber: this.act2RoundNumber,
      },
      act3: {
        path: this.grid.serialize(),
      },
    });
  }

  _loadFromStorage() {
    const saved = safeStorageGet(this.storageKey);
    if (!saved || saved.version !== 1) return false;

    this.completed = Boolean(saved.completed);
    this.rewardGranted = Boolean(saved.rewardGranted);
    const savedAct = Number(saved.currentAct);
    this.currentAct = [1, 2, 3, 4].includes(savedAct) ? savedAct : 1;

    // Acte 1
    if (saved.act1 && Array.isArray(saved.act1.order)) {
      const validIds = new Set(this.testimonyById.keys());
      const okOrder =
        saved.act1.order.length === validIds.size &&
        saved.act1.order.every((id) => validIds.has(id)) &&
        new Set(saved.act1.order).size === validIds.size;
      if (okOrder) {
        this.act1Order = saved.act1.order.slice();
      }
      this.act1SelectedCulprit = validIds.has(saved.act1.selectedCulprit)
        ? saved.act1.selectedCulprit
        : null;
      this.act1Errors = Math.max(0, Number(saved.act1.errors) || 0);
      this.act1Solved = Boolean(saved.act1.solved);
    }

    // Acte 2
    if (saved.act2 && typeof saved.act2 === 'object') {
      const pScore = Math.max(0, Number(saved.act2.playerScore) || 0);
      const eScore = Math.max(0, Number(saved.act2.enemyScore) || 0);
      const pts = this.data.acte2_duel.pointsToWin || 3;
      if (pScore < pts && eScore < pts) {
        this.act2PlayerScore = pScore;
        this.act2EnemyScore = eScore;
        const allIds = new Set((this.data.acte2_duel.rounds || []).map((r) => r.id));
        if (Array.isArray(saved.act2.deck)) {
          this.act2Deck = saved.act2.deck.filter((id) => allIds.has(id));
        }
        const savedRound = (this.data.acte2_duel.rounds || []).find(
          (r) => r.id === saved.act2.roundId
        );
        if (savedRound) {
          this.act2Round = savedRound;
          this.act2ShuffledChoices = shuffleArray(
            savedRound.choices.map((c, idx) => ({ ...c, _origIdx: idx }))
          );
          this.act2Phase = 'choose';
          this.act2RoundNumber = Math.max(1, Number(saved.act2.roundNumber) || 1);
        }
      }
    }

    // Acte 3
    if (saved.act3 && Array.isArray(saved.act3.path)) {
      this.grid.restore(saved.act3.path);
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

  renderFlashBanner(ctx) {
    if (this.flashBannerTimer <= 0 || !this.flashBannerText) return;
    const alpha =
      this.flashBannerTimer < 0.45
        ? Math.max(0, this.flashBannerTimer / 0.45)
        : Math.min(1, (this.flashBannerDuration - this.flashBannerTimer) / 0.22);

    ctx.save();
    ctx.globalAlpha = alpha;
    const bx = 10;
    const by = VIEW_H - 28;
    const bw = VIEW_W - 20;
    const bh = 22;

    ctx.fillStyle = 'rgba(11, 13, 28, 0.94)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    ctx.fillStyle = '#ffca28';
    ctx.fillRect(bx + 2, by + 2, 3, bh - 4);

    ctx.fillStyle = '#fff8e1';
    ctx.font = 'bold 6.5px monospace';
    ctx.textAlign = 'left';
    const lines = wrapTextLines(ctx, this.flashBannerText, bw - 16, 2);
    const startY = lines.length === 1 ? by + 13 : by + 9;
    lines.forEach((line, idx) => {
      ctx.fillText(line, bx + 9, startY + idx * 9);
    });
    ctx.restore();
  }

  /**
   * Ouvre la modale isolée du Klapperstein.
   */
  open({
    act = null,
    debug = false,
    onClose = null,
    onComplete = null,
    flashInfo = null,
    audio = null,
  } = {}) {
    this.active = true;
    this.debugMode = Boolean(debug);
    this.elapsed = 0;
    this.fadeElapsed = 0;
    this.fadeAlpha = 0;
    this.onCloseCallback = onClose;
    this.onCompleteCallback = onComplete;

    // Si déjà terminé (écran conclusion ou complété) et rouvert normalement sans saut d'acte :
    // on propose directement l'écran de reprise/récap ou on repart si explicitement demandé.
    if (act === 1 || act === 2 || act === 3) {
      this.jumpToAct(act, false);
    } else if (this.currentAct === 4 && this.completed) {
      // Déjà résolu : on réaffiche l'écran de conclusion avec bouton Recommencer en haut
      this.currentAct = 4;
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
    this.act1Drag = null;
    this._saveToStorage();
    const cb = this.onCloseCallback;
    this.onCloseCallback = null;
    if (triggerCallback && typeof cb === 'function') {
      cb();
    }
  }

  restartAll(audio = null) {
    safeStorageRemove(this.storageKey);
    this._initFreshState(true);
    this._saveToStorage();
    audio?.playSwitch?.();
  }

  jumpToAct(actNumber, save = true) {
    const a = Number(actNumber);
    if (a === 1) {
      this.currentAct = 1;
      this._resetAct1State();
    } else if (a === 2) {
      this.currentAct = 2;
      this.act1Solved = true;
      this._resetAct2State();
    } else if (a === 3) {
      this.currentAct = 3;
      this.act1Solved = true;
      this._resetAct3State();
    }
    if (save) this._saveToStorage();
  }

  // ---------------- ACTE 1 : LOGIQUE ----------------

  _moveAct1Item(fromIdx, toIdx, audio = null) {
    if (this.act1Solved) return;
    if (
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= this.act1Order.length ||
      toIdx >= this.act1Order.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    const next = this.act1Order.slice();
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    this.act1Order = next;
    this.act1Feedback = '';
    this._saveToStorage();
    audio?.playSwitch?.();
  }

  _selectAct1Culprit(id, audio = null) {
    if (this.act1Solved || !this.testimonyById.has(id)) return;
    this.act1SelectedCulprit = id;
    this.act1Feedback = '';
    this._saveToStorage();
    audio?.playSwitch?.();
  }

  _validateAct1(audio = null) {
    if (this.act1Solved) {
      this.currentAct = 2;
      this._resetAct2State();
      this._saveToStorage();
      audio?.playGo?.();
      return;
    }

    if (!this.act1SelectedCulprit) {
      this.act1Feedback = 'Désigne aussi qui est le menteur avant de valider !';
      audio?.playHurt?.();
      return;
    }

    const expectedOrder = this.data.acte1_rumeurs.chronologicalOrder || [];
    const expectedCulprit = this.data.acte1_rumeurs.culpritId;
    const orderOk =
      this.act1Order.length === expectedOrder.length &&
      this.act1Order.every((id, i) => id === expectedOrder[i]);
    const culpritOk = this.act1SelectedCulprit === expectedCulprit;

    if (orderOk && culpritOk) {
      this.act1Solved = true;
      const culpritObj = this.testimonyById.get(expectedCulprit);
      this.act1Feedback = `Exact ! ${culpritObj ? culpritObj.witness : expectedCulprit} s'est trahi sur les dates.`;
      this._saveToStorage();
      audio?.playCollect?.();
    } else {
      this.act1Errors += 1;
      this.act1Feedback = this.data.acte1_rumeurs.errorHint || '';
      this._saveToStorage();
      audio?.playHurt?.();
    }
  }

  // ---------------- ACTE 2 : LOGIQUE ----------------

  _pickAct2Choice(choiceIdx, audio = null) {
    if (this.act2Phase !== 'choose') return;
    const choice = this.act2ShuffledChoices[choiceIdx];
    if (!choice) return;

    const ptsToWin = this.data.acte2_duel.pointsToWin || 3;
    this.act2LastChoice = choice;
    if (choice.isCorrect) {
      this.act2PlayerScore += 1;
      this.act2LastPoeComment = '';
      audio?.playCollect?.();
    } else {
      this.act2EnemyScore += 1;
      const poeComments = this.data.acte2_duel.poeBadChoiceComments || [];
      if (poeComments.length > 0) {
        this.act2LastPoeComment =
          poeComments[this.act2PoeCommentCursor % poeComments.length];
        this.act2PoeCommentCursor += 1;
      }
      audio?.playHurt?.();
    }

    if (this.act2PlayerScore >= ptsToWin) {
      this.act2Phase = 'won';
      audio?.playGo?.();
    } else if (this.act2EnemyScore >= ptsToWin) {
      this.act2Phase = 'lost';
    } else {
      this.act2Phase = 'feedback';
    }
    this._saveToStorage();
  }

  _advanceAct2(audio = null) {
    if (this.act2Phase === 'feedback') {
      this._drawNextAct2Round();
      this._saveToStorage();
      audio?.playSwitch?.();
    } else if (this.act2Phase === 'lost') {
      this._resetAct2State();
      this._saveToStorage();
      audio?.playSwitch?.();
    } else if (this.act2Phase === 'won') {
      this.currentAct = 3;
      this._resetAct3State();
      this._saveToStorage();
      audio?.playGo?.();
    }
  }

  // ---------------- ACTE 3 : LOGIQUE ----------------

  _handleAct3Move(tx, ty, audio = null) {
    const res = this.grid.tryMove(tx, ty);
    if (!res.ok) {
      this.act3MessageTone = 'warn';
      switch (res.reason) {
        case GRID_REJECT_REASONS.BLOCKED:
          this.act3Message = 'Passage bloqué ! L’âne ne passe pas ici.';
          break;
        case GRID_REJECT_REASONS.ALREADY_VISITED:
          this.act3Message = 'Case déjà visitée ! Utilise « Annuler un pas ».';
          break;
        case GRID_REJECT_REASONS.NOT_ORTHOGONAL:
          this.act3Message = 'Déplacement orthogonal uniquement (pas de diagonale).';
          break;
        case GRID_REJECT_REASONS.MAX_STEPS_REACHED:
          this.act3Message = `Limite de ${this.grid.maxSteps} pas atteinte ! Annule un pas ou recommence.`;
          break;
        case GRID_REJECT_REASONS.MISSING_WITNESSES:
          this.act3Message = `Traverse d’abord les ${this.grid.witnesses.length} témoins avant l’Hôtel de Ville !`;
          break;
        default:
          this.act3Message = 'Déplacement impossible.';
      }
      audio?.playHurt?.();
      return;
    }

    if (res.won) {
      this.act3MessageTone = 'ok';
      this.act3Message = 'Tournée réussie devant l’Hôtel de Ville !';
      this.completed = true;
      this.currentAct = 4;
      this._saveToStorage();
      audio?.playGo?.();
      return;
    }

    if (res.witnessFound) {
      this.act3MessageTone = 'ok';
      this.act3Message = `Témoin salué : ${res.witnessFound} (${this.grid.visitedWitnesses.size}/${this.grid.witnesses.length}) !`;
      audio?.playCollect?.();
    } else if (this.grid.getRemainingSteps() === 0) {
      this.act3MessageTone = 'warn';
      this.act3Message = 'L’âne s’arrête : 0 pas restant ! Annule un pas ou recommence.';
      audio?.playHurt?.();
    } else {
      this.act3MessageTone = 'info';
      this.act3Message = '';
      audio?.playSwitch?.();
    }
    this._saveToStorage();
  }

  _undoAct3Step(audio = null) {
    if (this.grid.undoStep()) {
      this.act3Message = '';
      this.act3MessageTone = 'info';
      this._saveToStorage();
      audio?.playSwitch?.();
    }
  }

  _restartAct3(audio = null) {
    this._resetAct3State();
    this._saveToStorage();
    audio?.playSwitch?.();
  }

  _finishConclusion(audio = null) {
    const shouldGrantReward = !this.rewardGranted;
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
        applyBonus: shouldGrantReward,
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

    if (!input) return true;

    // Échap ferme proprement sans perte
    if (input.justPressed.has('Escape')) {
      audio?.playSwitch?.();
      this.close(true);
      return true;
    }

    // Raccourcis debug discrets Alt+1 / Alt+2 / Alt+3
    if (input.keys.has('AltLeft') || input.keys.has('AltRight')) {
      if (input.justPressed.has('Digit1')) this.jumpToAct(1);
      if (input.justPressed.has('Digit2')) this.jumpToAct(2);
      if (input.justPressed.has('Digit3')) this.jumpToAct(3);
    }

    if (this.currentAct === 1) {
      if (input.justPressed.has('Enter') || input.justPressed.has('Space')) {
        this._validateAct1(audio);
      }
    } else if (this.currentAct === 2) {
      if (this.act2Phase === 'choose') {
        if (input.justPressed.has('Digit1')) this._pickAct2Choice(0, audio);
        else if (input.justPressed.has('Digit2')) this._pickAct2Choice(1, audio);
        else if (input.justPressed.has('Digit3')) this._pickAct2Choice(2, audio);
        else if (input.justPressed.has('Digit4')) this._pickAct2Choice(3, audio);
      } else if (
        input.justPressed.has('Enter') ||
        input.justPressed.has('Space')
      ) {
        this._advanceAct2(audio);
      }
    } else if (this.currentAct === 3) {
      const [cx, cy] = this.grid.getCurrentPos();
      if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW') || input.justPressed.has('KeyZ')) {
        this._handleAct3Move(cx, cy - 1, audio);
      } else if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) {
        this._handleAct3Move(cx, cy + 1, audio);
      } else if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA') || input.justPressed.has('KeyQ')) {
        this._handleAct3Move(cx - 1, cy, audio);
      } else if (input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD')) {
        this._handleAct3Move(cx + 1, cy, audio);
      } else if (input.justPressed.has('Backspace') || input.justPressed.has('KeyU')) {
        this._undoAct3Step(audio);
      } else if (input.justPressed.has('KeyR')) {
        this._restartAct3(audio);
      }
    } else if (this.currentAct === 4) {
      if (input.justPressed.has('Enter') || input.justPressed.has('Space')) {
        this._finishConclusion(audio);
      }
    }

    return true;
  }

  handlePointerDown(ux, uy, audio = null) {
    if (!this.active) return false;
    this.pointerX = ux;
    this.pointerY = uy;

    // Boutons barre supérieure
    if (hitRect(ux, uy, BTN_QUIT)) {
      audio?.playSwitch?.();
      this.close(true);
      return true;
    }
    if (hitRect(ux, uy, BTN_RESTART)) {
      this.restartAll(audio);
      return true;
    }
    if (this.debugMode) {
      for (const b of this.debugActBtns) {
        if (hitRect(ux, uy, b)) {
          this.jumpToAct(b.act);
          audio?.playSwitch?.();
          return true;
        }
      }
    }

    if (this.currentAct === 1) {
      // Bouton Valider / Acte 2
      if (hitRect(ux, uy, this.act1Zones.validateBtn)) {
        this._validateAct1(audio);
        return true;
      }
      // Boutons Monter / Descendre / Menteur
      for (const z of this.act1Zones.upBtns) {
        if (hitRect(ux, uy, z)) {
          this._moveAct1Item(z.index, z.index - 1, audio);
          return true;
        }
      }
      for (const z of this.act1Zones.downBtns) {
        if (hitRect(ux, uy, z)) {
          this._moveAct1Item(z.index, z.index + 1, audio);
          return true;
        }
      }
      for (const z of this.act1Zones.culpritBtns) {
        if (hitRect(ux, uy, z)) {
          this._selectAct1Culprit(z.id, audio);
          return true;
        }
      }
      // Début de glisser-déposer sur le corps d'une carte
      if (!this.act1Solved) {
        for (const z of this.act1Zones.cards) {
          if (hitRect(ux, uy, z)) {
            this.act1Drag = {
              index: z.index,
              startY: uy,
              currentY: uy,
              targetIndex: z.index,
              moved: false,
            };
            return true;
          }
        }
      }
      return true;
    }

    if (this.currentAct === 2) {
      if (this.act2Phase === 'choose') {
        for (const z of this.act2Zones.choiceBtns) {
          if (hitRect(ux, uy, z)) {
            this._pickAct2Choice(z.index, audio);
            return true;
          }
        }
      } else if (hitRect(ux, uy, this.act2Zones.nextBtn)) {
        this._advanceAct2(audio);
        return true;
      }
      return true;
    }

    if (this.currentAct === 3) {
      if (hitRect(ux, uy, this.act3Zones.undoBtn)) {
        this._undoAct3Step(audio);
        return true;
      }
      if (hitRect(ux, uy, this.act3Zones.restartActBtn)) {
        this._restartAct3(audio);
        return true;
      }
      // Clic/tap direct sur la grille 6x5
      const gx = Math.floor((ux - GRID_ORIGIN.x) / GRID_ORIGIN.cellW);
      const gy = Math.floor((uy - GRID_ORIGIN.y) / GRID_ORIGIN.cellH);
      if (
        ux >= GRID_ORIGIN.x &&
        uy >= GRID_ORIGIN.y &&
        gx >= 0 &&
        gx < this.grid.cols &&
        gy >= 0 &&
        gy < this.grid.rows
      ) {
        const [cx, cy] = this.grid.getCurrentPos();
        if (gx === cx && gy === cy) return true;
        this._handleAct3Move(gx, gy, audio);
        return true;
      }
      return true;
    }

    if (this.currentAct === 4) {
      if (hitRect(ux, uy, this.conclusionBtn)) {
        this._finishConclusion(audio);
        return true;
      }
      return true;
    }

    return true;
  }

  handlePointerMove(ux, uy) {
    if (!this.active) return false;
    this.pointerX = ux;
    this.pointerY = uy;
    if (this.currentAct === 1 && this.act1Drag) {
      this.act1Drag.currentY = uy;
      if (Math.abs(uy - this.act1Drag.startY) > 5) {
        this.act1Drag.moved = true;
      }
      const listTop = 60;
      const rowStride = 39;
      const rawIdx = Math.floor((uy - listTop + rowStride * 0.5) / rowStride);
      this.act1Drag.targetIndex = Math.max(
        0,
        Math.min(this.act1Order.length - 1, rawIdx)
      );
    }
    return true;
  }

  handlePointerUp(ux, uy, audio = null) {
    if (!this.active) return false;
    this.pointerX = ux;
    this.pointerY = uy;
    if (this.currentAct === 1 && this.act1Drag) {
      const drag = this.act1Drag;
      this.act1Drag = null;
      if (drag.moved && drag.targetIndex !== drag.index) {
        this._moveAct1Item(drag.index, drag.targetIndex, audio);
      }
    }
    return true;
  }

  // ---------------- RENDU 480x270 PIXEL-PERFECT ----------------

  render(ctx, assets = null, activeCatCfg = null) {
    if (!this.active) return;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = Math.max(0.15, this.fadeAlpha);

    // Voile crépusculaire sur le parvis de l'Hôtel de Ville
    ctx.fillStyle = 'rgba(7, 6, 16, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Cadre principal sombre inspiré de la fenêtre RPG 16-bit de Poe
    ctx.fillStyle = '#0c0f1e';
    ctx.fillRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 2;
    ctx.strokeRect(PANEL.x + 1, PANEL.y + 1, PANEL.w - 2, PANEL.h - 2);
    ctx.strokeStyle = '#26a69a';
    ctx.lineWidth = 1;
    ctx.strokeRect(PANEL.x + 3.5, PANEL.y + 3.5, PANEL.w - 7, PANEL.h - 7);

    // En-tête
    this._renderHeader(ctx);

    // Contenu par acte
    if (this.currentAct === 1) {
      this._renderAct1(ctx, assets);
    } else if (this.currentAct === 2) {
      this._renderAct2(ctx, assets, activeCatCfg);
    } else if (this.currentAct === 3) {
      this._renderAct3(ctx);
    } else {
      this._renderConclusion(ctx, assets);
    }

    ctx.restore();

    // Bandeau FLASH INFO éphémère au-dessus de la modale
    this.renderFlashBanner(ctx);
  }

  _drawMiniKlapperstein(ctx, x, y, size = 12) {
    const cx = Math.floor(x + size / 2);
    const cy = Math.floor(y + size / 2);
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(cx - 5, cy - 5, 10, 10);
    ctx.fillStyle = '#bcaaa4';
    ctx.fillRect(cx - 4, cy - 4, 8, 8);
    // Yeux
    ctx.fillStyle = '#1b140d';
    ctx.fillRect(cx - 3, cy - 2, 2, 2);
    ctx.fillRect(cx + 1, cy - 2, 2, 2);
    // Langue tirée rouge
    ctx.fillStyle = '#e53935';
    ctx.fillRect(cx - 1, cy + 1, 2, 4);
  }

  _drawButton(ctx, rect, label, opts = {}) {
    const hovered = !opts.disabled && hitRect(this.pointerX, this.pointerY, rect);
    const bg = opts.disabled
      ? '#1a1e2e'
      : hovered && opts.hoverBg
      ? opts.hoverBg
      : opts.bg || '#1e2942';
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
    ctx.fillText(label, Math.floor(rect.x + rect.w / 2), Math.floor(rect.y + rect.h / 2 + 2.5));
  }

  _renderHeader(ctx) {
    // Bandeau titre
    ctx.fillStyle = '#141931';
    ctx.fillRect(PANEL.x + 4, PANEL.y + 4, PANEL.w - 8, 19);
    ctx.fillStyle = '#26324d';
    ctx.fillRect(PANEL.x + 4, PANEL.y + 23, PANEL.w - 8, 1);

    this._drawMiniKlapperstein(ctx, 14, 11, 12);

    ctx.textAlign = 'left';
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#ffca28';
    ctx.fillText((this.data.title || 'La Pierre des Bavards').toUpperCase(), 30, 20);

    // Pastille d'acte
    const actLabels = {
      1: 'ACTE 1/3 • CARNET',
      2: 'ACTE 2/3 • DUEL',
      3: 'ACTE 3/3 • TOURNÉE',
      4: 'AFFAIRE CLASSÉE !',
    };
    const pillX = 166;
    ctx.fillStyle = this.currentAct === 4 ? '#1b5e20' : '#1b263b';
    ctx.fillRect(pillX, 11, 102, 13);
    ctx.strokeStyle = this.currentAct === 4 ? '#69f0ae' : '#4db6ac';
    ctx.lineWidth = 1;
    ctx.strokeRect(pillX + 0.5, 11.5, 101, 12);
    ctx.fillStyle = this.currentAct === 4 ? '#b9f6ca' : '#80deea';
    ctx.font = 'bold 6.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(actLabels[this.currentAct] || 'ACTE', pillX + 51, 20);

    // Boutons debug discrets (uniquement en mode debug)
    if (this.debugMode) {
      for (const b of this.debugActBtns) {
        this._drawButton(ctx, b, b.label, {
          bg: this.currentAct === b.act ? '#2e7d32' : '#263238',
          border: this.currentAct === b.act ? '#ffca28' : '#78909c',
          font: 'bold 6.5px monospace',
        });
      }
    }

    // Boutons Recommencer & Quitter
    this._drawButton(ctx, BTN_RESTART, 'RECOMMENCER', {
      bg: '#1e2c45',
      hoverBg: '#2b3f63',
      border: '#80deea',
      font: 'bold 6.5px monospace',
    });
    this._drawButton(ctx, BTN_QUIT, 'QUITTER', {
      bg: '#6d1f2b',
      hoverBg: '#8e2737',
      border: '#ffab91',
      font: 'bold 6.5px monospace',
    });
  }

  _drawPoeAvatar(ctx, assets, x, y, size) {
    ctx.fillStyle = '#141a2b';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);

    const img = assets?.get?.('poe_modal_portrait') || assets?.get?.('poe_portrait');
    if (img && img.naturalWidth > 0) {
      ctx.drawImage(img, x + 1, y + 1, size - 2, size - 2);
    } else {
      // Fallback pixel corbeau sobre
      ctx.fillStyle = '#1c1d2b';
      ctx.fillRect(x + 4, y + 4, size - 8, size - 8);
      ctx.fillStyle = '#ffca28';
      ctx.fillRect(x + size - 7, y + Math.floor(size / 2) - 1, 4, 2);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x + Math.floor(size / 2) + 1, y + Math.floor(size / 2) - 3, 2, 2);
    }
  }

  // ---------------- RENDU ACTE 1 ----------------

  _renderAct1(ctx, assets) {
    const cfg = this.data.acte1_rumeurs;
    const highlightDays = this.act1Errors >= (cfg.highlightDaysAfterErrors ?? 2);

    // Encart intro de Poe
    this._drawPoeAvatar(ctx, assets, 15, 33, 22);
    ctx.textAlign = 'left';
    ctx.font = 'bold 6.5px monospace';
    ctx.fillStyle = '#a5d6a7';
    const introLines = wrapTextLines(ctx, cfg.introPoe, 420, 2);
    introLines.forEach((line, idx) => {
      ctx.fillText(line, 42, 42 + idx * 9);
    });

    // Zones cliquables Acte 1
    this.act1Zones = {
      cards: [],
      upBtns: [],
      downBtns: [],
      culpritBtns: [],
      validateBtn: { x: 356, y: 223, w: 108, h: 28 },
    };

    const listTop = 60;
    const cardH = 36;
    const rowStride = 39;

    const drawCard = (id, index, drawY, isGhost = false) => {
      const t = this.testimonyById.get(id);
      if (!t) return;
      const isCulprit = this.act1SelectedCulprit === id;

      ctx.save();
      if (isGhost) {
        ctx.globalAlpha = 0.94;
      }

      // Fond carte
      ctx.fillStyle = isCulprit ? '#2b1628' : '#141a30';
      ctx.fillRect(15, drawY, 449, cardH);
      ctx.strokeStyle = isGhost
        ? '#ffca28'
        : isCulprit
        ? '#ff7043'
        : '#37475e';
      ctx.lineWidth = isGhost ? 1.5 : 1;
      ctx.strokeRect(15.5, drawY + 0.5, 448, cardH - 1);

      // Badge rang (#1..#4)
      ctx.fillStyle = '#1e2942';
      ctx.fillRect(17, drawY + 2, 16, cardH - 4);
      ctx.fillStyle = '#ffca28';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${index + 1}`, 25, drawY + 21);

      // Boutons ▲ et ▼ (compatibilité tactile)
      const upRect = { x: 35, y: drawY + 3, w: 16, h: 13 };
      const downRect = { x: 35, y: drawY + 20, w: 16, h: 13 };
      if (!isGhost) {
        this.act1Zones.upBtns.push({ ...upRect, index });
        this.act1Zones.downBtns.push({ ...downRect, index });
        this.act1Zones.cards.push({ x: 53, y: drawY, w: 342, h: cardH, index, id });
      }
      this._drawButton(ctx, upRect, '▲', {
        disabled: this.act1Solved || index === 0,
        bg: '#1c2b45',
        border: '#4db6ac',
        font: 'bold 7px monospace',
      });
      this._drawButton(ctx, downRect, '▼', {
        disabled: this.act1Solved || index === this.act1Order.length - 1,
        bg: '#1c2b45',
        border: '#4db6ac',
        font: 'bold 7px monospace',
      });

      // En-tête témoin : Nom (Lieu) • Source
      ctx.textAlign = 'left';
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#fff59d';
      ctx.fillText(`${t.witness}`, 56, drawY + 11);
      const nameW = ctx.measureText(`${t.witness}`).width;

      ctx.font = '6.5px monospace';
      ctx.fillStyle = '#90a4ae';
      ctx.fillText(`(${t.place})`, 56 + nameW + 4, drawY + 11);
      const placeW = ctx.measureText(`(${t.place})`).width;

      ctx.fillStyle = '#80deea';
      ctx.fillText(`• Source: ${t.source}`, 56 + nameW + placeW + 8, drawY + 11);

      // Pastille Jour (surlignée dès 2 erreurs)
      ctx.font = 'bold 6.5px monospace';
      const dayText = t.day || '';
      const dayW = Math.min(92, Math.max(46, Math.ceil(ctx.measureText(dayText).width) + 10));
      const dayX = 394 - dayW;
      const dayY = drawY + 3;
      if (highlightDays) {
        const pulse = 0.78 + 0.22 * Math.sin(this.elapsed * 6);
        ctx.fillStyle = `rgba(255, 202, 40, ${pulse.toFixed(2)})`;
        ctx.fillRect(dayX, dayY, dayW, 11);
        ctx.strokeStyle = '#ffffff';
        ctx.strokeRect(dayX + 0.5, dayY + 0.5, dayW - 1, 10);
        ctx.fillStyle = '#140d00';
      } else {
        ctx.fillStyle = '#1f2a40';
        ctx.fillRect(dayX, dayY, dayW, 11);
        ctx.strokeStyle = '#455a64';
        ctx.strokeRect(dayX + 0.5, dayY + 0.5, dayW - 1, 10);
        ctx.fillStyle = '#cfd8dc';
      }
      ctx.textAlign = 'center';
      ctx.fillText(dayText, Math.floor(dayX + dayW / 2), dayY + 8);

      // Citation (2 lignes max)
      ctx.textAlign = 'left';
      ctx.font = '6.5px monospace';
      ctx.fillStyle = '#eceff1';
      const quoteLines = wrapTextLines(ctx, `« ${t.quote} »`, 336, 2);
      quoteLines.forEach((line, lIdx) => {
        ctx.fillText(line, 56, drawY + 21 + lIdx * 9);
      });

      // Bouton désigner le menteur
      const culpritRect = { x: 398, y: drawY + 5, w: 62, h: 26 };
      if (!isGhost) {
        this.act1Zones.culpritBtns.push({ ...culpritRect, id });
      }
      this._drawButton(
        ctx,
        culpritRect,
        isCulprit ? '★ MENTEUR' : 'MENTEUR ?',
        {
          disabled: this.act1Solved && !isCulprit,
          bg: isCulprit ? '#b71c1c' : '#1b1d33',
          hoverBg: isCulprit ? '#c62828' : '#31234a',
          border: isCulprit ? '#ffca28' : '#607d8b',
          fg: isCulprit ? '#fff59d' : '#cfd8dc',
          font: 'bold 6.5px monospace',
        }
      );

      ctx.restore();
    };

    // Rendu des 4 cartes
    this.act1Order.forEach((id, idx) => {
      const y = listTop + idx * rowStride;
      const isDragged = this.act1Drag && this.act1Drag.moved && this.act1Drag.index === idx;
      if (isDragged) {
        ctx.fillStyle = 'rgba(255, 202, 40, 0.08)';
        ctx.fillRect(15, y, 449, cardH);
        ctx.strokeStyle = '#ffca28';
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(15.5, y + 0.5, 448, cardH - 1);
        ctx.setLineDash([]);
      } else {
        drawCard(id, idx, y, false);
      }
    });

    // Indicateur de dépôt & carte fantôme pendant le glisser-déposer
    if (this.act1Drag && this.act1Drag.moved) {
      const dropY = listTop + this.act1Drag.targetIndex * rowStride - 2;
      ctx.fillStyle = '#ffca28';
      ctx.fillRect(15, dropY, 449, 2);
      const ghostY = Math.max(
        listTop - 4,
        Math.min(listTop + 3 * rowStride + 4, Math.floor(this.act1Drag.currentY - cardH / 2))
      );
      drawCard(this.act1Order[this.act1Drag.index], this.act1Drag.targetIndex, ghostY, true);
    }

    // Zone feedback / indice en bas à gauche
    const fbX = 15;
    const fbY = 219;
    const fbW = 335;
    const fbH = 36;
    ctx.fillStyle = this.act1Solved
      ? '#123022'
      : this.act1Feedback
      ? '#2b1b14'
      : '#13172b';
    ctx.fillRect(fbX, fbY, fbW, fbH);
    ctx.strokeStyle = this.act1Solved
      ? '#69f0ae'
      : this.act1Feedback
      ? '#ffab40'
      : '#2c3852';
    ctx.lineWidth = 1;
    ctx.strokeRect(fbX + 0.5, fbY + 0.5, fbW - 1, fbH - 1);

    ctx.textAlign = 'left';
    ctx.font = '6.5px monospace';
    ctx.fillStyle = this.act1Solved
      ? '#b9f6ca'
      : this.act1Feedback
      ? '#ffe082'
      : '#90a4ae';
    const fbMsg =
      this.act1Feedback ||
      'Classe du 1er au dernier (glisser ou ▲/▼), puis désigne le menteur.';
    const fbLines = wrapTextLines(ctx, fbMsg, fbW - 12, 3);
    fbLines.forEach((line, idx) => {
      ctx.fillText(line, fbX + 6, fbY + 11 + idx * 9);
    });

    // Bouton Valider / Passer à l'Acte 2
    this._drawButton(
      ctx,
      this.act1Zones.validateBtn,
      this.act1Solved ? 'ACTE 2 →' : 'VALIDER',
      {
        bg: this.act1Solved ? '#2e7d32' : '#00695c',
        hoverBg: this.act1Solved ? '#388e3c' : '#00897b',
        border: '#ffca28',
        fg: '#ffffff',
        font: 'bold 8px monospace',
      }
    );
  }

  // ---------------- RENDU ACTE 2 ----------------

  _drawScorePips(ctx, x, y, score, total, color) {
    for (let i = 0; i < total; i++) {
      const px = x + i * 11;
      ctx.fillStyle = i < score ? color : '#1e263d';
      ctx.fillRect(px, y, 8, 8);
      ctx.strokeStyle = i < score ? '#fff59d' : '#455a64';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, y + 0.5, 7, 7);
    }
  }

  _drawSchnoukiCommere(ctx, assets, x, y, size) {
    ctx.fillStyle = '#24142b';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = '#ff8a80';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);

    const sprite = assets?.get?.('schnouki_soldat') || assets?.get?.('schnouki_technicien');
    if (sprite && sprite.naturalWidth > 0) {
      ctx.save();
      ctx.translate(x + size, y);
      ctx.scale(-1, 1);
      ctx.drawImage(sprite, 4, 4, size - 8, size - 8);
      ctx.restore();
    } else {
      ctx.fillStyle = '#80cbc4';
      ctx.fillRect(x + 10, y + 8, size - 20, size - 16);
      ctx.fillStyle = '#e53935';
      ctx.fillRect(x + 14, y + 16, 4, 4);
      ctx.fillRect(x + 24, y + 16, 4, 4);
    }
    // Bulle commère miniature
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(x + 2, y + 2, 10, 7);
    ctx.fillStyle = '#1b140d';
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('?!', x + 7, y + 7.5);
  }

  _renderAct2(ctx, assets, activeCatCfg) {
    const cfg = this.data.acte2_duel;
    const ptsToWin = cfg.pointsToWin || 3;
    const catName = (activeCatCfg?.name || 'Skunk').toUpperCase();
    const catColor = activeCatCfg?.accent || '#ffca28';
    const portraitKey = activeCatCfg?.sprites?.portrait || 'portrait_skunk';

    // Bandeau scores
    ctx.fillStyle = '#12182d';
    ctx.fillRect(15, 32, 449, 22);
    ctx.strokeStyle = '#303f5e';
    ctx.strokeRect(15.5, 32.5, 448, 21);

    ctx.textAlign = 'left';
    ctx.font = 'bold 7.5px monospace';
    ctx.fillStyle = catColor;
    ctx.fillText(catName, 22, 46);
    this._drawScorePips(ctx, 72, 39, this.act2PlayerScore, ptsToWin, '#69f0ae');

    ctx.textAlign = 'center';
    ctx.font = 'bold 7px monospace';
    ctx.fillStyle = '#fff59d';
    ctx.fillText(`DUEL • 1ER À ${ptsToWin} PTS`, VIEW_W / 2, 46);

    ctx.textAlign = 'right';
    ctx.font = 'bold 7px monospace';
    ctx.fillStyle = '#ff8a80';
    ctx.fillText((cfg.opponent || 'Schnouki Commère').toUpperCase(), 412, 46);
    this._drawScorePips(ctx, 420, 39, this.act2EnemyScore, ptsToWin, '#ff5252');

    // Arène de joute verbale
    ctx.fillStyle = '#151228';
    ctx.fillRect(15, 58, 449, 76);
    ctx.strokeStyle = '#455a64';
    ctx.strokeRect(15.5, 58.5, 448, 75);

    // Portrait chat actif à gauche
    ctx.fillStyle = '#101b2e';
    ctx.fillRect(21, 66, 44, 44);
    ctx.strokeStyle = catColor;
    ctx.strokeRect(21.5, 66.5, 43, 43);
    const catImg = assets?.get?.(portraitKey) || assets?.get?.(activeCatCfg?.sprites?.idle);
    if (catImg && catImg.naturalWidth > 0) {
      ctx.drawImage(catImg, 23, 68, 40, 40);
    }

    // Portrait Schnouki Commère à droite
    this._drawSchnoukiCommere(ctx, assets, 415, 66, 44);

    // Bulle centrale
    const bub = { x: 71, y: 61, w: 338, h: 70 };
    ctx.fillStyle = '#0e1324';
    ctx.fillRect(bub.x, bub.y, bub.w, bub.h);
    ctx.strokeStyle =
      this.act2Phase === 'won'
        ? '#69f0ae'
        : this.act2Phase === 'lost'
        ? '#ff5252'
        : '#ffca28';
    ctx.strokeRect(bub.x + 0.5, bub.y + 0.5, bub.w - 1, bub.h - 1);

    this.act2Zones = { choiceBtns: [], nextBtn: null };

    if (this.act2Phase === 'choose') {
      ctx.textAlign = 'left';
      ctx.font = 'bold 6.5px monospace';
      ctx.fillStyle = '#ff8a80';
      ctx.fillText(
        `${(cfg.opponent || 'Schnouki Commère').toUpperCase()} — TOUR ${this.act2RoundNumber}`,
        bub.x + 8,
        bub.y + 11
      );

      ctx.font = 'bold 7.2px monospace';
      ctx.fillStyle = '#ffffff';
      const atkLines = wrapTextLines(
        ctx,
        `« ${this.act2Round?.attack || ''} »`,
        bub.w - 16,
        3
      );
      atkLines.forEach((line, idx) => {
        ctx.fillText(line, bub.x + 8, bub.y + 22 + idx * 9.5);
      });

      // Consigne Poe complète sur 2 lignes propres en pied de bulle
      ctx.font = '5.8px monospace';
      ctx.fillStyle = '#80deea';
      const tipLines = wrapTextLines(ctx, cfg.introPoe, bub.w - 16, 2);
      const tipStartY = tipLines.length > 1 ? bub.y + bub.h - 12 : bub.y + bub.h - 5;
      tipLines.forEach((line, idx) => {
        ctx.fillText(line, bub.x + 8, tipStartY + idx * 7.5);
      });

      // 4 choix mélangés
      const startY = 139;
      const btnH = 27;
      const gap = 3;
      this.act2ShuffledChoices.forEach((choice, idx) => {
        const rect = { x: 15, y: startY + idx * (btnH + gap), w: 449, h: btnH };
        this.act2Zones.choiceBtns.push({ ...rect, index: idx });
        const hovered = hitRect(this.pointerX, this.pointerY, rect);

        ctx.fillStyle = hovered ? '#243554' : '#141c33';
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.strokeStyle = hovered ? '#ffca28' : '#3a4e70';
        ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

        // Badge [1..4]
        ctx.fillStyle = hovered ? '#ffca28' : '#1e2c45';
        ctx.fillRect(rect.x + 4, rect.y + 5, 16, 17);
        ctx.fillStyle = hovered ? '#140d00' : '#80deea';
        ctx.font = 'bold 7.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${idx + 1}`, rect.x + 12, rect.y + 16);

        ctx.textAlign = 'left';
        ctx.font = '6.8px monospace';
        ctx.fillStyle = hovered ? '#fff8e1' : '#e2e8f0';
        const lines = wrapTextLines(ctx, choice.text, rect.w - 30, 2);
        const ty = lines.length === 1 ? rect.y + 16 : rect.y + 11;
        lines.forEach((line, lIdx) => {
          ctx.fillText(line, rect.x + 25, ty + lIdx * 9.5);
        });
      });
    } else {
      // Phase 'feedback' | 'won' | 'lost'
      const isRight = Boolean(this.act2LastChoice?.isCorrect);
      ctx.textAlign = 'left';
      ctx.font = 'bold 7.5px monospace';
      if (this.act2Phase === 'won') {
        ctx.fillStyle = '#69f0ae';
        ctx.fillText(`VICTOIRE ${this.act2PlayerScore}–${this.act2EnemyScore} ! SCHNOUKI CLOUÉ SUR PLACE !`, bub.x + 8, bub.y + 13);
      } else if (this.act2Phase === 'lost') {
        ctx.fillStyle = '#ff5252';
        ctx.fillText(`DÉFAITE ${this.act2PlayerScore}–${this.act2EnemyScore} ! LE SCHNOUKI FANFARONNE !`, bub.x + 8, bub.y + 13);
      } else {
        ctx.fillStyle = isRight ? '#69f0ae' : '#ffab40';
        ctx.fillText(
          isRight ? 'BIEN ENVOYÉ ! (+1 POINT)' : 'OUPS ! LE SCHNOUKI MARQUE (+1)',
          bub.x + 8,
          bub.y + 13
        );
      }

      // Réaction du Schnouki Commère
      ctx.font = '7px monospace';
      ctx.fillStyle = '#ffffff';
      const reactLines = wrapTextLines(
        ctx,
        `${cfg.opponent} : « ${this.act2LastChoice?.reaction || ''} »`,
        bub.w - 16,
        3
      );
      reactLines.forEach((line, idx) => {
        ctx.fillText(line, bub.x + 8, bub.y + 27 + idx * 10);
      });

      // Réplique jouée rappelée en bas
      ctx.fillStyle = isRight ? '#112c20' : '#2e161b';
      ctx.fillRect(15, 140, 449, 32);
      ctx.strokeStyle = isRight ? '#69f0ae' : '#ff7043';
      ctx.strokeRect(15.5, 140.5, 448, 31);
      ctx.textAlign = 'left';
      ctx.font = '6.8px monospace';
      ctx.fillStyle = isRight ? '#b9f6ca' : '#ffccbc';
      const chosenLines = wrapTextLines(
        ctx,
        `${catName} : « ${this.act2LastChoice?.text || ''} »`,
        436,
        2
      );
      chosenLines.forEach((line, idx) => {
        ctx.fillText(line, 22, 153 + idx * 10);
      });

      // Commentaire de Poe en cas de mauvaise réponse
      if (!isRight && this.act2LastPoeComment) {
        ctx.fillStyle = '#141c2e';
        ctx.fillRect(15, 178, 449, 34);
        ctx.strokeStyle = '#ffca28';
        ctx.strokeRect(15.5, 178.5, 448, 33);
        this._drawPoeAvatar(ctx, assets, 20, 183, 24);
        ctx.textAlign = 'left';
        ctx.font = 'bold 6.5px monospace';
        ctx.fillStyle = '#ffca28';
        ctx.fillText('POE :', 50, 191);
        ctx.font = '6.8px monospace';
        ctx.fillStyle = '#e8f5e9';
        const poeLines = wrapTextLines(ctx, this.act2LastPoeComment, 405, 2);
        poeLines.forEach((line, idx) => {
          ctx.fillText(line, 50, 201 + idx * 9);
        });
      }

      // Bouton d'action
      const nextRect = { x: 148, y: 222, w: 184, h: 28 };
      this.act2Zones.nextBtn = nextRect;
      const btnLabel =
        this.act2Phase === 'won'
          ? 'VERS L’ACTE 3 →'
          : this.act2Phase === 'lost'
          ? 'REJOUER L’ACTE 2'
          : 'TOUR SUIVANT →';
      this._drawButton(ctx, nextRect, btnLabel, {
        bg:
          this.act2Phase === 'won'
            ? '#2e7d32'
            : this.act2Phase === 'lost'
            ? '#ad1457'
            : '#00695c',
        hoverBg:
          this.act2Phase === 'won'
            ? '#388e3c'
            : this.act2Phase === 'lost'
            ? '#c2185b'
            : '#00897b',
        border: '#ffca28',
        font: 'bold 8px monospace',
      });
    }
  }

  // ---------------- RENDU ACTE 3 ----------------

  _drawDonkeyOnTile(ctx, cx, cy) {
    const bob = Math.round(Math.sin(this.elapsed * 5) * 1);
    const x = Math.floor(cx);
    const y = Math.floor(cy + bob);
    // Corps de l'âne
    ctx.fillStyle = '#78909c';
    ctx.fillRect(x - 9, y - 3, 15, 8);
    // Pattes
    ctx.fillStyle = '#455a64';
    ctx.fillRect(x - 8, y + 5, 3, 5);
    ctx.fillRect(x + 2, y + 5, 3, 5);
    // Tête + grandes oreilles
    ctx.fillStyle = '#90a4ae';
    ctx.fillRect(x + 4, y - 8, 7, 7);
    ctx.fillRect(x + 4, y - 13, 2, 5);
    ctx.fillRect(x + 7, y - 13, 2, 5);
    // Œil
    ctx.fillStyle = '#111';
    ctx.fillRect(x + 8, y - 6, 1, 2);
    // Mini Klapperstein attaché au cou/dos
    ctx.fillStyle = '#d7ccc8';
    ctx.fillRect(x - 4, y - 8, 6, 6);
    ctx.fillStyle = '#e53935';
    ctx.fillRect(x - 2, y - 4, 2, 2);
  }

  _drawGoalHdvIcon(ctx, cx, cy, unlocked) {
    const x = Math.floor(cx);
    const y = Math.floor(cy);
    ctx.fillStyle = unlocked ? '#f48fb1' : '#7b5563';
    ctx.fillRect(x - 11, y - 6, 22, 13);
    // Toit Renaissance
    ctx.fillStyle = unlocked ? '#c62828' : '#5d3238';
    ctx.fillRect(x - 13, y - 10, 26, 4);
    ctx.fillRect(x - 8, y - 13, 16, 3);
    // Fenêtres / escalier
    ctx.fillStyle = unlocked ? '#fff59d' : '#cfd8dc';
    ctx.fillRect(x - 7, y - 3, 3, 4);
    ctx.fillRect(x - 1, y - 3, 3, 4);
    ctx.fillRect(x + 5, y - 3, 3, 4);
  }

  _renderAct3(ctx) {
    const { x: gx0, y: gy0, cellW, cellH } = GRID_ORIGIN;
    const validNeighbors = new Set(
      this.grid.getValidNeighbors().map(([nx, ny]) => `${nx},${ny}`)
    );
    const [curX, curY] = this.grid.getCurrentPos();
    const allWitnesses = this.grid.hasAllWitnesses();

    // Sous-titre consigne grille
    ctx.textAlign = 'left';
    ctx.font = 'bold 6.5px monospace';
    ctx.fillStyle = '#b0bec5';
    ctx.fillText(
      'Clique une case adjacente (ou flèches) • Traverse les 4 témoins puis l’Hôtel de Ville',
      gx0,
      37
    );

    // Rendu de la grille 6x5
    for (let y = 0; y < this.grid.rows; y++) {
      for (let x = 0; x < this.grid.cols; x++) {
        const px = gx0 + x * cellW;
        const py = gy0 + y * cellH;
        const blocked = this.grid.isBlocked(x, y);
        const visited = this.grid.isVisited(x, y);
        const isCurrent = x === curX && y === curY;
        const isGoal = this.grid.isGoal(x, y);
        const isStart = this.grid.isStart(x, y);
        const witness = this.grid.getWitnessAt(x, y);
        const isValidNext = validNeighbors.has(`${x},${y}`);
        const isHover = hitRect(this.pointerX, this.pointerY, {
          x: px,
          y: py,
          w: cellW,
          h: cellH,
        });

        // Fond de case
        if (blocked) {
          ctx.fillStyle = '#241620';
        } else if (isCurrent) {
          ctx.fillStyle = '#332b16';
        } else if (visited) {
          ctx.fillStyle = '#222833';
        } else if (isValidNext && isHover) {
          ctx.fillStyle = '#204542';
        } else if (isValidNext) {
          ctx.fillStyle = '#182f3a';
        } else {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#161c30' : '#192138';
        }
        ctx.fillRect(px, py, cellW - 1, cellH - 1);

        // Bordure
        ctx.strokeStyle = isCurrent
          ? '#ffca28'
          : isValidNext
          ? '#4db6ac'
          : blocked
          ? '#5d3744'
          : '#2b3650';
        ctx.lineWidth = isCurrent || (isValidNext && isHover) ? 1.5 : 1;
        ctx.strokeRect(px + 0.5, py + 0.5, cellW - 2, cellH - 2);

        if (blocked) {
          // Barricade pixel art
          ctx.fillStyle = '#6d4c41';
          ctx.fillRect(px + 6, py + 11, cellW - 13, 5);
          ctx.fillRect(px + 6, py + 22, cellW - 13, 5);
          ctx.fillStyle = '#a1887f';
          ctx.fillRect(px + 10, py + 7, 4, cellH - 15);
          ctx.fillRect(px + cellW - 15, py + 7, 4, cellH - 15);
          continue;
        }

        // Marque case jouable
        if (isValidNext) {
          const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 5);
          ctx.fillStyle = `rgba(128, 222, 234, ${(0.35 + pulse * 0.45).toFixed(2)})`;
          ctx.fillRect(px + cellW / 2 - 2, py + cellH / 2 - 2, 4, 4);
        }

        if (isStart) {
          ctx.fillStyle = '#80deea';
          ctx.font = 'bold 5.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('DÉPART', px + cellW / 2, py + 9);
        }

        if (isGoal) {
          this._drawGoalHdvIcon(ctx, px + cellW / 2, py + cellH / 2 - 1, allWitnesses);
          ctx.fillStyle = allWitnesses ? '#ffca28' : '#b0bec5';
          ctx.font = 'bold 5.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('H. DE VILLE', px + cellW / 2, py + cellH - 4);
        }

        if (witness) {
          const wDone = this.grid.isWitnessVisited(witness.id);
          ctx.fillStyle = wDone ? '#1b5e20' : '#31234a';
          ctx.fillRect(px + 3, py + 3, cellW - 7, 13);
          ctx.strokeStyle = wDone ? '#69f0ae' : '#ffca28';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 3.5, py + 3.5, cellW - 8, 12);
          ctx.fillStyle = wDone ? '#b9f6ca' : '#fff59d';
          ctx.font = 'bold 6px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            wDone ? `✓${witness.name}` : witness.name,
            px + cellW / 2,
            py + 12
          );
        }
      }
    }

    // Tracé continu du chemin parcouru
    if (this.grid.path.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      this.grid.path.forEach(([x, y], idx) => {
        const cx = gx0 + x * cellW + cellW / 2;
        const cy = gy0 + y * cellH + cellH / 2 + 2;
        if (idx === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Âne + Klapperstein sur la case courante
    this._drawDonkeyOnTile(
      ctx,
      gx0 + curX * cellW + cellW / 2,
      gy0 + curY * cellH + cellH / 2 + 4
    );

    // --- Panneau droit : Jauge de patience, Témoins & Boutons ---
    const rx = 268;
    const rw = 196;

    // 1. Jauge de patience de l'âne
    const steps = this.grid.getSteps();
    const maxSteps = this.grid.maxSteps;
    const remaining = this.grid.getRemainingSteps();
    const ratio = remaining / Math.max(1, maxSteps);
    const barColor =
      ratio > 0.45 ? '#69f0ae' : ratio > 0.2 ? '#ffca28' : '#ff5252';
    const mood =
      remaining === 0 ? 'À bout !' : ratio > 0.45 ? 'Calme' : 'Impatient';

    ctx.fillStyle = '#13192e';
    ctx.fillRect(rx, 42, rw, 46);
    ctx.strokeStyle = '#37475e';
    ctx.lineWidth = 1;
    ctx.strokeRect(rx + 0.5, 42.5, rw - 1, 45);

    ctx.textAlign = 'left';
    ctx.font = 'bold 7px monospace';
    ctx.fillStyle = '#ffca28';
    ctx.fillText('PATIENCE DE L’ÂNE', rx + 7, 54);
    ctx.textAlign = 'right';
    ctx.fillStyle = barColor;
    ctx.fillText(`${mood}`, rx + rw - 7, 54);

    // Barre de jauge
    ctx.fillStyle = '#0a0e1a';
    ctx.fillRect(rx + 7, 60, rw - 14, 11);
    ctx.fillStyle = barColor;
    ctx.fillRect(rx + 8, 61, Math.round((rw - 16) * ratio), 9);
    ctx.strokeStyle = '#455a64';
    ctx.strokeRect(rx + 7.5, 60.5, rw - 15, 10);

    ctx.textAlign = 'left';
    ctx.font = '6.5px monospace';
    ctx.fillStyle = '#cfd8dc';
    ctx.fillText(`Pas : ${steps} / ${maxSteps}`, rx + 7, 82);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff59d';
    ctx.fillText(`Reste : ${remaining}`, rx + rw - 7, 82);

    // 2. Liste des 4 témoins
    ctx.fillStyle = '#13192e';
    ctx.fillRect(rx, 94, rw, 74);
    ctx.strokeStyle = '#37475e';
    ctx.strokeRect(rx + 0.5, 94.5, rw - 1, 73);

    ctx.textAlign = 'left';
    ctx.font = 'bold 7px monospace';
    ctx.fillStyle = allWitnesses ? '#69f0ae' : '#80deea';
    ctx.fillText(
      `TÉMOINS TRAVERSÉS (${this.grid.visitedWitnesses.size}/${this.grid.witnesses.length})`,
      rx + 7,
      106
    );

    this.grid.witnesses.forEach((w, idx) => {
      const done = this.grid.isWitnessVisited(w.id);
      const wy = 120 + idx * 12;
      ctx.font = 'bold 6.8px monospace';
      ctx.fillStyle = done ? '#69f0ae' : '#cfd8dc';
      ctx.fillText(
        `${done ? '[✓]' : '[ ]'} ${w.name}`,
        rx + 9,
        wy
      );
      ctx.textAlign = 'right';
      ctx.font = '6px monospace';
      ctx.fillStyle = '#78909c';
      ctx.fillText(`(${w.pos[0]},${w.pos[1]})`, rx + rw - 8, wy);
      ctx.textAlign = 'left';
    });

    // 3. Boutons Annuler un pas & Recommencer (toujours accessibles)
    const undoRect = { x: rx, y: 174, w: rw, h: 25 };
    const restartRect = { x: rx, y: 204, w: rw, h: 25 };
    this.act3Zones = { undoBtn: undoRect, restartActBtn: restartRect };

    this._drawButton(ctx, undoRect, '↶ ANNULER UN PAS', {
      disabled: steps === 0,
      bg: '#1c2b45',
      hoverBg: '#273c61',
      border: '#80deea',
      font: 'bold 7.5px monospace',
    });
    this._drawButton(ctx, restartRect, '↺ RECOMMENCER LA GRILLE', {
      bg: '#2b1e38',
      hoverBg: '#3e2b52',
      border: '#ffab91',
      font: 'bold 7px monospace',
    });

    // Barre de message bas (rejets ou progression)
    ctx.fillStyle =
      this.act3MessageTone === 'warn'
        ? '#2e161b'
        : this.act3MessageTone === 'ok'
        ? '#123022'
        : '#12182d';
    ctx.fillRect(15, 236, 449, 20);
    ctx.strokeStyle =
      this.act3MessageTone === 'warn'
        ? '#ff7043'
        : this.act3MessageTone === 'ok'
        ? '#69f0ae'
        : '#2c3852';
    ctx.strokeRect(15.5, 236.5, 448, 19);

    ctx.textAlign = 'left';
    ctx.font = 'bold 6.5px monospace';
    ctx.fillStyle =
      this.act3MessageTone === 'warn'
        ? '#ffccbc'
        : this.act3MessageTone === 'ok'
        ? '#b9f6ca'
        : '#90a4ae';
    const bottomMsg =
      this.act3Message ||
      (allWitnesses
        ? 'Tous les témoins sont prévenus ! File vers l’Hôtel de Ville (5,4) !'
        : `Départ (${this.grid.start[0]},${this.grid.start[1]}) → 4 témoins → Hôtel de Ville (${this.grid.goal[0]},${this.grid.goal[1]}) en ${maxSteps} pas max.`);
    ctx.fillText(bottomMsg, 22, 249);
  }

  // ---------------- RENDU CONCLUSION ----------------

  _renderConclusion(ctx, assets) {
    const reward = this.data.reward || {};

    ctx.fillStyle = '#121b2d';
    ctx.fillRect(24, 42, 432, 160);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24.5, 42.5, 431, 159);

    this._drawPoeAvatar(ctx, assets, 42, 60, 48);
    this._drawMiniKlapperstein(ctx, 412, 66, 28);

    ctx.textAlign = 'center';
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = '#69f0ae';
    ctx.fillText('AFFAIRE CLASSÉE !', VIEW_W / 2, 68);

    ctx.font = 'bold 7.5px monospace';
    ctx.fillStyle = '#fff59d';
    ctx.fillText('Le Klapperstein a fait son œuvre sur la Place de la Réunion !', VIEW_W / 2, 86);

    ctx.font = '7px monospace';
    ctx.fillStyle = '#e2e8f0';
    const summary =
      'Rumeur démontée, Schnouki Commère cloué sur place et tournée de l’âne bouclée devant l’Hôtel de Ville. Les bretzels mulhousiens sont saufs !';
    const lines = wrapTextLines(ctx, summary, 290, 4);
    lines.forEach((line, idx) => {
      ctx.fillText(line, VIEW_W / 2, 108 + idx * 11);
    });

    // Encart récompenses
    ctx.fillStyle = '#192a22';
    ctx.fillRect(88, 156, 304, 34);
    ctx.strokeStyle = '#69f0ae';
    ctx.lineWidth = 1;
    ctx.strokeRect(88.5, 156.5, 303, 33);

    ctx.font = 'bold 7px monospace';
    ctx.fillStyle = '#b9f6ca';
    ctx.fillText('FICHE CARNET DÉBLOQUÉE : LE KLAPPERSTEIN', VIEW_W / 2, 170);
    ctx.fillStyle = '#ffca28';
    ctx.fillText(
      `BONUS : +${reward.healAmount || 0} PV • +${reward.superGaugeBonus || 0}% STATIQUE`,
      VIEW_W / 2,
      183
    );

    this._drawButton(ctx, this.conclusionBtn, 'REPRENDRE MULHOUSE', {
      bg: '#2e7d32',
      hoverBg: '#388e3c',
      border: '#ffca28',
      font: 'bold 8.5px monospace',
    });
  }

  getSnapshot() {
    return {
      active: this.active,
      currentAct: this.currentAct,
      completed: this.completed,
      rewardGranted: this.rewardGranted,
      act1Order: this.act1Order.slice(),
      act1SelectedCulprit: this.act1SelectedCulprit,
      act1Errors: this.act1Errors,
      act1Solved: this.act1Solved,
      act2PlayerScore: this.act2PlayerScore,
      act2EnemyScore: this.act2EnemyScore,
      act2Phase: this.act2Phase,
      act3Steps: this.grid.getSteps(),
      act3Remaining: this.grid.getRemainingSteps(),
      act3Witnesses: [...this.grid.visitedWitnesses],
      act3Won: this.grid.won,
    };
  }
}
