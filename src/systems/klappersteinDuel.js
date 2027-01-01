// Moteur de logique pure — « La Pierre des Bavards — Duel de Mauvaises Langues »
// Zéro dépendance Canvas/DOM : 100 % piloté par src/data/klapperstein.json (`duel`).

export function shuffleWithRng(list, rng = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export class KlappersteinDuelEngine {
  /**
   * @param {object} duelConfig - Section `duel` issue de `src/data/klapperstein.json`
   * @param {object} [options]
   * @param {function} [options.rng]
   */
  constructor(duelConfig, { rng = Math.random } = {}) {
    if (!duelConfig || !Array.isArray(duelConfig.rounds) || duelConfig.rounds.length === 0) {
      throw new Error('KlappersteinDuelEngine: duel.rounds requis.');
    }
    this.config = duelConfig;
    this.rng = typeof rng === 'function' ? rng : Math.random;
    this.pointsToWin = Number(duelConfig.pointsToWin) || 3;
    this.rounds = duelConfig.rounds;
    this.roundById = new Map(this.rounds.map((r) => [r.id, r]));
    this.poeBadChoiceComments = Array.isArray(duelConfig.poeBadChoiceComments)
      ? duelConfig.poeBadChoiceComments
      : [];

    this.reset();
  }

  reset() {
    this.playerScore = 0;
    this.enemyScore = 0;
    this.status = 'playing'; // 'playing' | 'won' | 'lost'
    this.phase = 'choose'; // 'choose' | 'feedback' | 'won' | 'lost'
    this.usedRoundIds = [];
    this.remainingRoundIds = shuffleWithRng(
      this.rounds.map((r) => r.id),
      this.rng
    );
    this.currentRound = null;
    this.shuffledChoices = [];
    this.roundNumber = 0;
    this.lastResult = null;
    this.poeCommentCursor = 0;

    this.nextRound();
  }

  /**
   * Tire la manche suivante sans répétition et mélange aléatoirement ses 4 choix.
   */
  nextRound() {
    if (this.status !== 'playing') return null;

    if (this.remainingRoundIds.length === 0) {
      // Garde-fou uniquement si un JSON personnalisé manquait de manches
      const usedSet = new Set(this.usedRoundIds);
      const unused = this.rounds.map((r) => r.id).filter((id) => !usedSet.has(id));
      this.remainingRoundIds = shuffleWithRng(
        unused.length > 0 ? unused : this.rounds.map((r) => r.id),
        this.rng
      );
    }

    const nextId = this.remainingRoundIds.shift();
    const round = this.roundById.get(nextId) || this.rounds[0];
    this.currentRound = round;
    if (!this.usedRoundIds.includes(round.id)) {
      this.usedRoundIds.push(round.id);
    }

    this.shuffledChoices = shuffleWithRng(
      round.choices.map((c, idx) => ({ ...c, _origIdx: idx })),
      this.rng
    );
    this.roundNumber += 1;
    this.phase = 'choose';
    this.lastResult = null;

    return {
      round: this.currentRound,
      choices: this.shuffledChoices,
      roundNumber: this.roundNumber,
    };
  }

  /**
   * Soumet la réplique sélectionnée (index 0..3 dans `shuffledChoices`).
   */
  submitChoice(choiceIndex) {
    if (this.status !== 'playing' || this.phase !== 'choose') {
      return { ok: false, reason: 'not_in_choose_phase' };
    }
    const choice = this.shuffledChoices[choiceIndex];
    if (!choice) {
      return { ok: false, reason: 'invalid_choice_index' };
    }

    const isCorrect = Boolean(choice.isCorrect);
    let poeComment = '';

    if (isCorrect) {
      this.playerScore += 1;
    } else {
      this.enemyScore += 1;
      if (this.poeBadChoiceComments.length > 0) {
        poeComment =
          this.poeBadChoiceComments[this.poeCommentCursor % this.poeBadChoiceComments.length];
        this.poeCommentCursor += 1;
      }
    }

    if (this.playerScore >= this.pointsToWin) {
      this.status = 'won';
      this.phase = 'won';
    } else if (this.enemyScore >= this.pointsToWin) {
      this.status = 'lost';
      this.phase = 'lost';
    } else {
      this.phase = 'feedback';
    }

    this.lastResult = {
      ok: true,
      roundId: this.currentRound?.id || null,
      choiceIndex,
      choiceText: choice.text,
      isCorrect,
      reaction: choice.reaction,
      poeComment,
      playerScore: this.playerScore,
      enemyScore: this.enemyScore,
      status: this.status,
      phase: this.phase,
    };
    return this.lastResult;
  }

  /**
   * Passe à la manche suivante après l'affichage de la réaction.
   */
  advanceAfterFeedback() {
    if (this.phase === 'feedback' && this.status === 'playing') {
      return this.nextRound();
    }
    return null;
  }

  serialize() {
    return {
      playerScore: this.playerScore,
      enemyScore: this.enemyScore,
      status: this.status,
      usedRoundIds: this.usedRoundIds.slice(),
      remainingRoundIds: this.remainingRoundIds.slice(),
      currentRoundId: this.currentRound?.id || null,
      roundNumber: this.roundNumber,
      poeCommentCursor: this.poeCommentCursor,
    };
  }

  /**
   * Restaure l'état sauvegardé depuis localStorage (valide chaque champ).
   */
  restore(saved) {
    if (!saved || typeof saved !== 'object') return false;

    const pScore = Math.max(0, Math.min(this.pointsToWin, Number(saved.playerScore) || 0));
    const eScore = Math.max(0, Math.min(this.pointsToWin, Number(saved.enemyScore) || 0));
    const validIds = new Set(this.rounds.map((r) => r.id));

    if (pScore >= this.pointsToWin) {
      this.playerScore = this.pointsToWin;
      this.enemyScore = Math.min(this.pointsToWin - 1, eScore);
      this.status = 'won';
      this.phase = 'won';
      this.usedRoundIds = Array.isArray(saved.usedRoundIds)
        ? saved.usedRoundIds.filter((id) => validIds.has(id))
        : [];
      this.remainingRoundIds = [];
      return true;
    }

    if (eScore >= this.pointsToWin) {
      // Défaite précédente : on repart proprement pour permettre un replay immédiat
      this.reset();
      return true;
    }

    const used = Array.isArray(saved.usedRoundIds)
      ? [...new Set(saved.usedRoundIds.filter((id) => validIds.has(id)))]
      : [];
    const currentRound = validIds.has(saved.currentRoundId)
      ? this.roundById.get(saved.currentRoundId)
      : null;

    const remaining = Array.isArray(saved.remainingRoundIds)
      ? saved.remainingRoundIds.filter((id) => validIds.has(id) && id !== currentRound?.id)
      : this.rounds.map((r) => r.id).filter((id) => !used.includes(id));

    this.playerScore = pScore;
    this.enemyScore = eScore;
    this.status = 'playing';
    this.phase = 'choose';
    this.usedRoundIds = used;
    this.remainingRoundIds = remaining;
    this.poeCommentCursor = Math.max(0, Number(saved.poeCommentCursor) || 0);
    this.lastResult = null;

    if (currentRound) {
      this.currentRound = currentRound;
      if (!this.usedRoundIds.includes(currentRound.id)) {
        this.usedRoundIds.push(currentRound.id);
      }
      this.shuffledChoices = shuffleWithRng(
        currentRound.choices.map((c, idx) => ({ ...c, _origIdx: idx })),
        this.rng
      );
      this.roundNumber = Math.max(1, Number(saved.roundNumber) || this.usedRoundIds.length);
    } else {
      this.roundNumber = Math.max(0, Number(saved.roundNumber) || this.usedRoundIds.length);
      this.nextRound();
    }

    return true;
  }

  getSnapshot() {
    return {
      playerScore: this.playerScore,
      enemyScore: this.enemyScore,
      pointsToWin: this.pointsToWin,
      status: this.status,
      phase: this.phase,
      roundNumber: this.roundNumber,
      currentRoundId: this.currentRound?.id || null,
      usedRoundIds: this.usedRoundIds.slice(),
      remainingCount: this.remainingRoundIds.length,
    };
  }
}
