// Moteur de logique pure de l'Acte 3 — La tournée de l'âne (Grille 6x5)
// Zéro dépendance Canvas/DOM : 100 % piloté par src/data/klapperstein.json (`acte3_tournee`).

export const GRID_REJECT_REASONS = {
  ALREADY_WON: 'already_won',
  OUT_OF_BOUNDS: 'out_of_bounds',
  NOT_ORTHOGONAL: 'not_orthogonal',
  BLOCKED: 'blocked',
  ALREADY_VISITED: 'already_visited',
  MAX_STEPS_REACHED: 'max_steps_reached',
  MISSING_WITNESSES: 'missing_witnesses',
};

export function cellKey(x, y) {
  return `${x},${y}`;
}

export class KlappersteinGridEngine {
  /**
   * @param {object} config - Section `acte3_tournee` issue de `src/data/klapperstein.json`
   */
  constructor(config) {
    if (!config || typeof config !== 'object') {
      throw new Error('KlappersteinGridEngine: configuration acte3_tournee requise.');
    }
    this.cols = Number(config.cols);
    this.rows = Number(config.rows);
    this.maxSteps = Number(config.maxSteps);
    this.start = [Number(config.start[0]), Number(config.start[1])];
    this.goal = [Number(config.goal[0]), Number(config.goal[1])];

    this.blockedList = (config.blocked || []).map(([x, y]) => [Number(x), Number(y)]);
    this.blockedSet = new Set(this.blockedList.map(([x, y]) => cellKey(x, y)));

    this.witnesses = (config.witnesses || []).map((w) => ({
      id: w.id,
      name: w.name,
      pos: [Number(w.pos[0]), Number(w.pos[1])],
    }));
    this.witnessByKey = new Map(
      this.witnesses.map((w) => [cellKey(w.pos[0], w.pos[1]), w])
    );

    this.reset();
  }

  reset() {
    this.path = [[this.start[0], this.start[1]]];
    this.won = false;
    this._rebuildSets();
  }

  _rebuildSets() {
    this.visitedSet = new Set();
    this.visitedWitnesses = new Set();
    for (const [x, y] of this.path) {
      const k = cellKey(x, y);
      this.visitedSet.add(k);
      const witness = this.witnessByKey.get(k);
      if (witness) {
        this.visitedWitnesses.add(witness.id);
      }
    }
    const [cx, cy] = this.getCurrentPos();
    this.won =
      this.isGoal(cx, cy) &&
      this.hasAllWitnesses() &&
      this.getSteps() <= this.maxSteps;
  }

  getCurrentPos() {
    return this.path[this.path.length - 1];
  }

  getSteps() {
    return Math.max(0, this.path.length - 1);
  }

  getRemainingSteps() {
    return Math.max(0, this.maxSteps - this.getSteps());
  }

  inBounds(x, y) {
    return (
      Number.isInteger(x) &&
      Number.isInteger(y) &&
      x >= 0 &&
      x < this.cols &&
      y >= 0 &&
      y < this.rows
    );
  }

  isBlocked(x, y) {
    return this.blockedSet.has(cellKey(x, y));
  }

  isVisited(x, y) {
    return this.visitedSet.has(cellKey(x, y));
  }

  isStart(x, y) {
    return x === this.start[0] && y === this.start[1];
  }

  isGoal(x, y) {
    return x === this.goal[0] && y === this.goal[1];
  }

  getWitnessAt(x, y) {
    return this.witnessByKey.get(cellKey(x, y)) || null;
  }

  isWitnessVisited(id) {
    return this.visitedWitnesses.has(id);
  }

  hasAllWitnesses() {
    return this.visitedWitnesses.size >= this.witnesses.length;
  }

  /**
   * Valide un déplacement vers (tx, ty) sans muter l'état.
   */
  canMoveTo(tx, ty) {
    if (this.won) {
      return { ok: false, reason: GRID_REJECT_REASONS.ALREADY_WON };
    }
    if (!this.inBounds(tx, ty)) {
      return { ok: false, reason: GRID_REJECT_REASONS.OUT_OF_BOUNDS };
    }

    const [cx, cy] = this.getCurrentPos();
    const manhattan = Math.abs(tx - cx) + Math.abs(ty - cy);
    if (manhattan !== 1) {
      return { ok: false, reason: GRID_REJECT_REASONS.NOT_ORTHOGONAL };
    }

    if (this.isBlocked(tx, ty)) {
      return { ok: false, reason: GRID_REJECT_REASONS.BLOCKED };
    }

    if (this.isVisited(tx, ty)) {
      return { ok: false, reason: GRID_REJECT_REASONS.ALREADY_VISITED };
    }

    if (this.getSteps() >= this.maxSteps) {
      return { ok: false, reason: GRID_REJECT_REASONS.MAX_STEPS_REACHED };
    }

    // L'arrivée à l'Hôtel de Ville exige d'avoir traversé tous les témoins
    const targetWitness = this.getWitnessAt(tx, ty);
    const nextWitnessCount =
      this.visitedWitnesses.size +
      (targetWitness && !this.visitedWitnesses.has(targetWitness.id) ? 1 : 0);
    if (this.isGoal(tx, ty) && nextWitnessCount < this.witnesses.length) {
      return { ok: false, reason: GRID_REJECT_REASONS.MISSING_WITNESSES };
    }

    return { ok: true, reason: null };
  }

  /**
   * Tente d'avancer l'âne sur la case (tx, ty).
   */
  tryMove(tx, ty) {
    const check = this.canMoveTo(tx, ty);
    if (!check.ok) {
      return {
        ok: false,
        reason: check.reason,
        won: this.won,
        steps: this.getSteps(),
        remainingSteps: this.getRemainingSteps(),
        witnessFound: null,
      };
    }

    this.path.push([tx, ty]);
    const witness = this.getWitnessAt(tx, ty);
    this._rebuildSets();

    return {
      ok: true,
      reason: null,
      won: this.won,
      steps: this.getSteps(),
      remainingSteps: this.getRemainingSteps(),
      witnessFound: witness ? witness.name : null,
    };
  }

  /**
   * Tente un déplacement relatif (dx, dy) (ex. clavier flèches).
   */
  tryStep(dx, dy) {
    const [cx, cy] = this.getCurrentPos();
    return this.tryMove(cx + dx, cy + dy);
  }

  /**
   * Annule le dernier déplacement effectué (jamais la case départ).
   */
  undoStep() {
    if (this.path.length <= 1) return false;
    this.path.pop();
    this._rebuildSets();
    return true;
  }

  /**
   * Liste des cases voisines orthogonales jouables depuis la position courante.
   */
  getValidNeighbors() {
    if (this.won) return [];
    const [cx, cy] = this.getCurrentPos();
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const valid = [];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (this.canMoveTo(nx, ny).ok) {
        valid.push([nx, ny]);
      }
    }
    return valid;
  }

  serialize() {
    return this.path.map(([x, y]) => [x, y]);
  }

  /**
   * Restaure un chemin sauvegardé s'il est 100 % légal ; sinon repart proprement du départ.
   */
  restore(savedPath) {
    this.reset();
    if (!Array.isArray(savedPath) || savedPath.length < 1) return false;
    const [sx, sy] = savedPath[0] || [];
    if (sx !== this.start[0] || sy !== this.start[1]) return false;
    for (let i = 1; i < savedPath.length; i++) {
      const step = savedPath[i];
      if (!Array.isArray(step) || step.length < 2) {
        this.reset();
        return false;
      }
      const res = this.tryMove(Number(step[0]), Number(step[1]));
      if (!res.ok) {
        this.reset();
        return false;
      }
    }
    return true;
  }
}

/**
 * Rejoue un chemin complet (ex. `acte3_tournee.controlSolution`) et renvoie le diagnostic complet.
 */
export function replayPath(config, coords) {
  const engine = new KlappersteinGridEngine(config);
  if (!Array.isArray(coords) || coords.length === 0) {
    return {
      ok: false,
      won: false,
      steps: 0,
      maxSteps: engine.maxSteps,
      visitedWitnesses: [],
      totalWitnesses: engine.witnesses.length,
      failedAt: 0,
      reason: 'empty_path',
      engine,
    };
  }

  const [sx, sy] = coords[0];
  if (sx !== engine.start[0] || sy !== engine.start[1]) {
    return {
      ok: false,
      won: false,
      steps: 0,
      maxSteps: engine.maxSteps,
      visitedWitnesses: [],
      totalWitnesses: engine.witnesses.length,
      failedAt: 0,
      reason: 'invalid_start',
      engine,
    };
  }

  for (let i = 1; i < coords.length; i++) {
    const [tx, ty] = coords[i];
    const res = engine.tryMove(tx, ty);
    if (!res.ok) {
      return {
        ok: false,
        won: engine.won,
        steps: engine.getSteps(),
        maxSteps: engine.maxSteps,
        visitedWitnesses: [...engine.visitedWitnesses],
        totalWitnesses: engine.witnesses.length,
        failedAt: i,
        reason: res.reason,
        engine,
      };
    }
  }

  return {
    ok: true,
    won: engine.won,
    steps: engine.getSteps(),
    maxSteps: engine.maxSteps,
    visitedWitnesses: [...engine.visitedWitnesses],
    totalWitnesses: engine.witnesses.length,
    failedAt: -1,
    reason: engine.won ? null : 'goal_not_reached',
    engine,
  };
}
