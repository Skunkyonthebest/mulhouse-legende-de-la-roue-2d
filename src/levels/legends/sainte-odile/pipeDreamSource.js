// Mini-jeu #2 — Pipe Dream : Les Rigoles de la Source de Sainte-Odile
// Grille 5x4 garantie résolvable (4 tracés variés, droites, coudes, tés + 2 rochers moussus),
// écoulement instantané en direct (zéro chrono, zéro échec), aide optionnelle de Poe (dès 8 rotations).
// Rendu pixel-perfect 480x270 (imageSmoothingEnabled = false), PC + tactile, 100 % français.

import { VIEW_W, VIEW_H } from '../../../core/camera2d.js';

export const DIR_N = 1;
export const DIR_E = 2;
export const DIR_S = 4;
export const DIR_W = 8;

const DIRS = [
  { bit: DIR_N, opp: DIR_S, dr: -1, dc: 0 },
  { bit: DIR_E, opp: DIR_W, dr: 0, dc: 1 },
  { bit: DIR_S, opp: DIR_N, dr: 1, dc: 0 },
  { bit: DIR_W, opp: DIR_E, dr: 0, dc: -1 },
];

const BASE_MASKS = {
  straight: [DIR_W | DIR_E, DIR_N | DIR_S, DIR_W | DIR_E, DIR_N | DIR_S],
  elbow: [DIR_N | DIR_E, DIR_E | DIR_S, DIR_S | DIR_W, DIR_W | DIR_N],
  tee: [
    DIR_N | DIR_E | DIR_W,
    DIR_N | DIR_E | DIR_S,
    DIR_E | DIR_S | DIR_W,
    DIR_S | DIR_W | DIR_N,
  ],
  rock: [0, 0, 0, 0],
};

export function getPipeMask(type, rot = 0) {
  const table = BASE_MASKS[type] || BASE_MASKS.rock;
  return table[((rot % 4) + 4) % 4];
}

/**
 * 4 tracés 5x4 garantis résolvables (2 rochers moussus fixes chacun + droites, coudes et tés).
 * Chaque entrée `path` liste les cases du chemin solution de gauche (col 0) à droite (col 4)
 * avec la rotation solution (`rot`) garantissant la liaison Source (W) -> Bassin (E).
 */
export const SOURCE_LAYOUTS = [
  {
    id: 'sentier-bassin',
    name: 'Sentier du Bassin',
    entryRow: 1,
    exitRow: 2,
    rocks: [
      [2, 1],
      [1, 3],
    ],
    path: [
      { r: 1, c: 0, type: 'elbow', rot: 3, req: DIR_W | DIR_N },
      { r: 0, c: 0, type: 'elbow', rot: 1, req: DIR_S | DIR_E },
      { r: 0, c: 1, type: 'tee', rot: 2, req: DIR_W | DIR_E },
      { r: 0, c: 2, type: 'elbow', rot: 2, req: DIR_W | DIR_S },
      { r: 1, c: 2, type: 'tee', rot: 1, req: DIR_N | DIR_S },
      { r: 2, c: 2, type: 'elbow', rot: 0, req: DIR_N | DIR_E },
      { r: 2, c: 3, type: 'straight', rot: 0, req: DIR_W | DIR_E },
      { r: 2, c: 4, type: 'straight', rot: 0, req: DIR_W | DIR_E },
    ],
  },
  {
    id: 'cascade-basse',
    name: 'Cascade Basse',
    entryRow: 0,
    exitRow: 3,
    rocks: [
      [1, 2],
      [2, 0],
    ],
    path: [
      { r: 0, c: 0, type: 'straight', rot: 0, req: DIR_W | DIR_E },
      { r: 0, c: 1, type: 'elbow', rot: 2, req: DIR_W | DIR_S },
      { r: 1, c: 1, type: 'tee', rot: 3, req: DIR_N | DIR_S },
      { r: 2, c: 1, type: 'elbow', rot: 0, req: DIR_N | DIR_E },
      { r: 2, c: 2, type: 'tee', rot: 2, req: DIR_W | DIR_E },
      { r: 2, c: 3, type: 'elbow', rot: 2, req: DIR_W | DIR_S },
      { r: 3, c: 3, type: 'elbow', rot: 0, req: DIR_N | DIR_E },
      { r: 3, c: 4, type: 'straight', rot: 0, req: DIR_W | DIR_E },
    ],
  },
  {
    id: 'zigzag-gres',
    name: 'Zigzag du Grès',
    entryRow: 2,
    exitRow: 1,
    rocks: [
      [1, 1],
      [2, 3],
    ],
    path: [
      { r: 2, c: 0, type: 'elbow', rot: 2, req: DIR_W | DIR_S },
      { r: 3, c: 0, type: 'elbow', rot: 0, req: DIR_N | DIR_E },
      { r: 3, c: 1, type: 'straight', rot: 0, req: DIR_W | DIR_E },
      { r: 3, c: 2, type: 'elbow', rot: 3, req: DIR_W | DIR_N },
      { r: 2, c: 2, type: 'tee', rot: 1, req: DIR_N | DIR_S },
      { r: 1, c: 2, type: 'elbow', rot: 1, req: DIR_S | DIR_E },
      { r: 1, c: 3, type: 'tee', rot: 0, req: DIR_W | DIR_E },
      { r: 1, c: 4, type: 'straight', rot: 0, req: DIR_W | DIR_E },
    ],
  },
  {
    id: 'detour-vosges',
    name: 'Détour des Vosges',
    entryRow: 0,
    exitRow: 0,
    rocks: [
      [0, 2],
      [2, 3],
    ],
    path: [
      { r: 0, c: 0, type: 'straight', rot: 0, req: DIR_W | DIR_E },
      { r: 0, c: 1, type: 'elbow', rot: 2, req: DIR_W | DIR_S },
      { r: 1, c: 1, type: 'tee', rot: 3, req: DIR_N | DIR_S },
      { r: 2, c: 1, type: 'elbow', rot: 0, req: DIR_N | DIR_E },
      { r: 2, c: 2, type: 'elbow', rot: 3, req: DIR_W | DIR_N },
      { r: 1, c: 2, type: 'elbow', rot: 1, req: DIR_S | DIR_E },
      { r: 1, c: 3, type: 'elbow', rot: 3, req: DIR_W | DIR_N },
      { r: 0, c: 3, type: 'elbow', rot: 1, req: DIR_S | DIR_E },
      { r: 0, c: 4, type: 'straight', rot: 0, req: DIR_W | DIR_E },
    ],
  },
];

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
 * Moteur de logique pure du Pipe Dream de la Source (100 % testable hors navigateur).
 */
export class PipeDreamSourcePuzzle {
  constructor(options = {}) {
    this.cols = options.cols || 5;
    this.rows = options.rows || 4;
    this.hintFirstThreshold = options.hintFirstThreshold ?? 8;
    this.hintStepThreshold = options.hintStepThreshold ?? 6;
    this.noFailTimer = true;
    this.reset(options);
  }

  reset(options = {}) {
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;
    const layoutIndex =
      Number.isInteger(options.layoutIndex) &&
      options.layoutIndex >= 0 &&
      options.layoutIndex < SOURCE_LAYOUTS.length
        ? options.layoutIndex
        : Math.floor(rng() * SOURCE_LAYOUTS.length);

    this.layout = SOURCE_LAYOUTS[layoutIndex];
    this.layoutIndex = layoutIndex;
    this.entryRow = this.layout.entryRow;
    this.exitRow = this.layout.exitRow;

    const rockSet = new Set(this.layout.rocks.map(([r, c]) => `${r},${c}`));
    const pathMap = new Map(this.layout.path.map((p, idx) => [`${p.r},${p.c}`, { ...p, order: idx }]));
    const decoyTypes = ['straight', 'elbow', 'elbow', 'tee'];

    this.grid = [];
    for (let r = 0; r < this.rows; r++) {
      const rowArr = [];
      for (let c = 0; c < this.cols; c++) {
        const key = `${r},${c}`;
        if (rockSet.has(key)) {
          rowArr.push({
            r,
            c,
            type: 'rock',
            rot: 0,
            solutionRot: 0,
            reqMask: 0,
            onPath: false,
            pathOrder: -1,
            locked: true,
            watered: false,
          });
        } else if (pathMap.has(key)) {
          const p = pathMap.get(key);
          // Mélange garanti différent de la rotation solution sur le chemin
          let scrambled;
          if (options.demoScramble) {
            // Scramble déterministe propre pour QA (?debug=source&seed=demo)
            scrambled = p.type === 'straight' ? (p.rot + 1) % 4 : (p.rot + 2 + (p.order % 2)) % 4;
          } else {
            const offset = p.type === 'straight' ? 1 : 1 + Math.floor(rng() * 3);
            scrambled = (p.rot + offset) % 4;
          }
          rowArr.push({
            r,
            c,
            type: p.type,
            rot: scrambled,
            solutionRot: p.rot,
            reqMask: p.req,
            onPath: true,
            pathOrder: p.order,
            locked: false,
            watered: false,
          });
        } else {
          const dIdx = options.demoScramble
            ? (r * 5 + c) % decoyTypes.length
            : Math.floor(rng() * decoyTypes.length);
          const dRot = options.demoScramble ? (r + c) % 4 : Math.floor(rng() * 4);
          rowArr.push({
            r,
            c,
            type: decoyTypes[dIdx],
            rot: dRot,
            solutionRot: dRot,
            reqMask: 0,
            onPath: false,
            pathOrder: -1,
            locked: false,
            watered: false,
          });
        }
      }
      this.grid.push(rowArr);
    }

    this.cursor = { r: this.entryRow, c: 0 };
    this.rotations = 0;
    this.hintsUsed = 0;
    this.nextHintAt = this.hintFirstThreshold;
    this.solved = false;
    this.wateredCount = 0;
    this.poeMessage =
      'Croa ! À 678 m sous le couvent, la source est liée aux soins des yeux. Pivote les rigoles jusqu’au bassin !';
    this.lastStatusNote = '';

    this.recomputeFlow();
    // Sécurité absolue : ne démarre jamais déjà résolu
    if (this.solved) {
      const first = this.layout.path[0];
      const cell = this.grid[first.r][first.c];
      cell.rot = (cell.rot + 1) % 4;
      this.recomputeFlow();
    }
  }

  getCell(r, c) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return null;
    return this.grid[r][c];
  }

  isCellAlignedForSolution(cell) {
    if (!cell || !cell.onPath) return true;
    const mask = getPipeMask(cell.type, cell.rot);
    return (mask & cell.reqMask) === cell.reqMask;
  }

  moveCursor(dr, dc) {
    this.cursor.r = (this.cursor.r + dr + this.rows) % this.rows;
    this.cursor.c = (this.cursor.c + dc + this.cols) % this.cols;
    return { ...this.cursor };
  }

  selectCell(r, c) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return false;
    this.cursor.r = r;
    this.cursor.c = c;
    return true;
  }

  recomputeFlow() {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.grid[r][c].watered = false;
      }
    }

    const startCell = this.grid[this.entryRow][0];
    const startMask = getPipeMask(startCell.type, startCell.rot);
    let wateredCount = 0;
    let reachedExit = false;

    if (startCell.type !== 'rock' && (startMask & DIR_W) !== 0) {
      const queue = [startCell];
      startCell.watered = true;
      wateredCount = 1;

      while (queue.length > 0) {
        const cur = queue.shift();
        const curMask = getPipeMask(cur.type, cur.rot);

        if (cur.r === this.exitRow && cur.c === this.cols - 1 && (curMask & DIR_E) !== 0) {
          reachedExit = true;
        }

        for (const d of DIRS) {
          if ((curMask & d.bit) === 0) continue;
          const nr = cur.r + d.dr;
          const nc = cur.c + d.dc;
          const next = this.getCell(nr, nc);
          if (!next || next.watered || next.type === 'rock') continue;
          const nextMask = getPipeMask(next.type, next.rot);
          if ((nextMask & d.opp) !== 0) {
            next.watered = true;
            wateredCount += 1;
            queue.push(next);
          }
        }
      }
    }

    this.wateredCount = wateredCount;
    this.solved = reachedExit;
    return { wateredCount, solved: this.solved };
  }

  rotateCell(r = this.cursor.r, c = this.cursor.c, delta = 1) {
    if (this.solved) return { ok: false, reason: 'solved' };
    const cell = this.getCell(r, c);
    if (!cell) return { ok: false, reason: 'out_of_bounds' };
    this.cursor.r = r;
    this.cursor.c = c;

    if (cell.type === 'rock') {
      this.lastStatusNote = 'Bloc de roche moussue fixe.';
      return { ok: false, reason: 'rock' };
    }
    if (cell.locked) {
      this.lastStatusNote = 'Dalle orientée et verrouillée par Poe.';
      return { ok: false, reason: 'locked' };
    }

    cell.rot = (cell.rot + (delta >= 0 ? 1 : 3)) % 4;
    this.rotations += 1;
    this.lastStatusNote = '';

    const flow = this.recomputeFlow();
    if (flow.solved) {
      this.poeMessage =
        "Croa ! L'eau claire de Hohenbourg coule à nouveau jusqu'au bassin octogonal !";
      this.lastStatusNote = 'Source rétablie !';
    } else if (this.canRequestPoeHint() && this.rotations === this.nextHintAt) {
      this.poeMessage =
        'Croa ! Besoin d’un coup d’aile ? Appuie sur INDICE DE POE pour verrouiller une dalle clé !';
    } else if (flow.wateredCount >= 4) {
      this.poeMessage = `Croa ! Le filet progresse déjà sur ${flow.wateredCount} dalles, continue vers le bassin !`;
    } else if (flow.wateredCount === 0) {
      this.poeMessage =
        'Croa ! Commence par raccorder la dalle juste devant le tuyau de la source à gauche !';
    }

    return { ok: true, r, c, rot: cell.rot, wateredCount: flow.wateredCount, solved: flow.solved };
  }

  canRequestPoeHint() {
    if (this.solved) return false;
    if (this.rotations < this.nextHintAt) return false;
    return this.layout.path.some((p) => {
      const cell = this.grid[p.r][p.c];
      return !cell.locked;
    });
  }

  rotationsUntilHint() {
    if (this.solved) return 0;
    return Math.max(0, this.nextHintAt - this.rotations);
  }

  requestPoeHint() {
    if (!this.canRequestPoeHint()) return { ok: false, reason: 'unavailable' };

    // Choisit en priorité la 1re dalle du chemin solution non encore alignée (ou sinon la 1re non verrouillée)
    let target = null;
    for (const p of this.layout.path) {
      const cell = this.grid[p.r][p.c];
      if (!cell.locked && !this.isCellAlignedForSolution(cell)) {
        target = cell;
        break;
      }
    }
    if (!target) {
      for (const p of this.layout.path) {
        const cell = this.grid[p.r][p.c];
        if (!cell.locked) {
          target = cell;
          break;
        }
      }
    }
    if (!target) return { ok: false, reason: 'none_left' };

    target.rot = target.solutionRot;
    target.locked = true;
    this.cursor = { r: target.r, c: target.c };
    this.hintsUsed += 1;
    this.nextHintAt = this.rotations + this.hintStepThreshold;

    const flow = this.recomputeFlow();
    if (flow.solved) {
      this.poeMessage =
        "Croa ! Et voilà la dernière rigole en place — la Source de Sainte-Odile jaillit à nouveau !";
      this.lastStatusNote = 'Source rétablie !';
    } else {
      this.poeMessage = `Croa ! J'ai aligné et verrouillé la dalle (${target.r + 1}, ${target.c + 1}) pour guider l'eau !`;
      this.lastStatusNote = `Indice Poe : dalle (${target.r + 1},${target.c + 1}) verrouillée`;
    }

    return {
      ok: true,
      r: target.r,
      c: target.c,
      rot: target.rot,
      hintsUsed: this.hintsUsed,
      solved: flow.solved,
    };
  }

  /** Résout proprement tout le chemin (utile pour tests & QA). */
  solveAllPath() {
    for (const p of this.layout.path) {
      const cell = this.grid[p.r][p.c];
      cell.rot = cell.solutionRot;
    }
    return this.recomputeFlow();
  }

  getSnapshot() {
    return {
      cols: this.cols,
      rows: this.rows,
      layoutId: this.layout.id,
      entryRow: this.entryRow,
      exitRow: this.exitRow,
      rotations: this.rotations,
      hintsUsed: this.hintsUsed,
      canHint: this.canRequestPoeHint(),
      wateredCount: this.wateredCount,
      solved: this.solved,
      noFailTimer: this.noFailTimer,
      cursor: { ...this.cursor },
      poeMessage: this.poeMessage,
    };
  }
}

/**
 * Dessine une dalle 44x44 en grès rose sculpté (rigole creusée, eau animée ou rocher moussu).
 */
function drawPipeTile(ctx, cell, x, y, size, animTime, selected) {
  ctx.save();
  const cx = x + size / 2;
  const cy = y + size / 2;

  if (cell.type === 'rock') {
    // Bloc de roche moussue fixe
    ctx.fillStyle = '#3b322e';
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = '#5a4a42';
    ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
    ctx.fillStyle = '#796256';
    ctx.fillRect(x + 4, y + 4, size - 10, size - 12);
    // Mousse verte sur les bords
    ctx.fillStyle = '#558b2f';
    ctx.fillRect(x + 4, y + 3, 18, 6);
    ctx.fillRect(x + 24, y + 5, 12, 5);
    ctx.fillStyle = '#8bc34a';
    ctx.fillRect(x + 6, y + 4, 12, 3);
    ctx.fillRect(x + 26, y + 6, 7, 2);
    // Petite fissure
    ctx.fillStyle = '#2d2420';
    ctx.fillRect(x + 14, y + 18, 12, 2);
    ctx.fillRect(x + 22, y + 20, 2, 8);
  } else {
    // Dalle en grès rose des Vosges
    ctx.fillStyle = cell.locked ? '#2d4732' : '#5d4037';
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = cell.locked ? '#3e6244' : '#8d624c';
    ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
    ctx.fillStyle = cell.locked ? '#507d57' : '#a8785e';
    ctx.fillRect(x + 3, y + 3, size - 6, 3);
    ctx.fillRect(x + 3, y + 3, 3, size - 6);

    const mask = getPipeMask(cell.type, cell.rot);
    const chOuter = 14;
    const chInner = 8;

    // Lit creusé dans le grès
    const drawChannelRect = (rx, ry, rw, rh, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(rx), Math.round(ry), Math.round(rw), Math.round(rh));
    };

    const drawArm = (width, col) => {
      const half = width / 2;
      drawChannelRect(cx - half, cy - half, width, width, col);
      if (mask & DIR_N) drawChannelRect(cx - half, y, width, size / 2, col);
      if (mask & DIR_S) drawChannelRect(cx - half, cy, width, size / 2, col);
      if (mask & DIR_W) drawChannelRect(x, cy - half, size / 2, width, col);
      if (mask & DIR_E) drawChannelRect(cx, cy - half, size / 2, width, col);
    };

    // Rebords sombres + fond de rigole
    drawArm(chOuter, '#3b261e');
    drawArm(chOuter - 2, cell.watered ? '#0277bd' : '#543b30');

    // Eau bleue cristalline animée si la dalle est alimentée
    if (cell.watered) {
      drawArm(chInner, '#29b6f6');
      drawArm(4, '#81d4fa');

      // Reflets d'écoulement animés
      const wave = Math.floor(animTime * 14) % 8;
      ctx.fillStyle = '#e1f5fe';
      if (mask & DIR_E) ctx.fillRect(Math.round(cx + ((wave) % 14)), Math.round(cy - 1), 4, 2);
      if (mask & DIR_W) ctx.fillRect(Math.round(x + 2 + ((wave) % 14)), Math.round(cy - 1), 4, 2);
      if (mask & DIR_S) ctx.fillRect(Math.round(cx - 1), Math.round(cy + ((wave) % 14)), 2, 4);
      if (mask & DIR_N) ctx.fillRect(Math.round(cx - 1), Math.round(y + 2 + ((wave) % 14)), 2, 4);
    } else {
      drawArm(chInner - 2, '#432e25');
    }

    // Badge POE sur les dalles verrouillées
    if (cell.locked) {
      ctx.fillStyle = '#69f0ae';
      ctx.font = 'bold 5px monospace';
      ctx.textAlign = 'right';
      ctx.fillText('POE', x + size - 3, y + 7);
    }
  }

  // Bordure de case + surbrillance curseur actif
  ctx.strokeStyle = selected
    ? '#ffdf80'
    : cell.locked && cell.type !== 'rock'
      ? '#69f0ae'
      : cell.watered
        ? '#4fc3f7'
        : '#3e2723';
  ctx.lineWidth = selected ? 2 : 1;
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  ctx.restore();
}

/**
 * Overlay tablette 16-bit Pipe Dream (480x270) pilotant PipeDreamSourcePuzzle.
 */
export class PipeDreamSourceModal {
  constructor(options = {}) {
    this.puzzle = new PipeDreamSourcePuzzle(options);
    this.active = false;
    this.elapsed = 0;
    this.fadeElapsed = 0;
    this.closingFade = null;
    this.celebrating = false;
    this.celebrationTimer = 0;
    this.shakeTimer = 0;
    this.onSolvedCallback = null;
    this.onCloseCallback = null;

    // Géométrie de la grille 5x4 en espace 480x270
    this.gridX = 52;
    this.gridY = 48;
    this.tileSize = 44;
    this.tileGap = 2;

    this.closeBtn = { x: 378, y: 14, w: 74, h: 16 };
    this.hintBtn = { x: 316, y: 174, w: 136, h: 28 };
    this.rotateBtn = { x: 316, y: 208, w: 136, h: 24 };
    this.continueBtn = { x: 166, y: 196, w: 148, h: 24 };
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
    this.onSolvedCallback = onSolved;
    this.onCloseCallback = onClose;
  }

  close(withFade = true) {
    if (!this.active) return;
    this.active = false;
    this.celebrating = false;
    this.closingFade = withFade ? { elapsed: 0, duration: FADE_OUT_DURATION } : null;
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
    if (kind === 'rotate') {
      audio._tone(340, 480, 0.06, 'triangle', 0.08);
    } else if (kind === 'water') {
      audio._tone(480, 660, 0.07, 'sine', 0.08);
    } else if (kind === 'denied') {
      audio._tone(160, 120, 0.08, 'square', 0.07);
    } else if (kind === 'hint') {
      audio._tone(523, 659, 0.08, 'sine', 0.1);
      audio._tone(659, 784, 0.11, 'triangle', 0.09, 0.07);
    } else if (kind === 'win') {
      const notes = [440, 554, 659, 880, 1108];
      notes.forEach((n, i) => audio._tone(n, n * 1.03, 0.14, 'sine', 0.11, i * 0.07));
    }
  }

  _handleSolved(audio) {
    this.celebrating = true;
    this.celebrationTimer = 0;
    this._playSfx(audio, 'win');
    if (this.onSolvedCallback) {
      this.onSolvedCallback(this.puzzle.getSnapshot());
    }
  }

  _triggerRotate(r, c, delta, audio) {
    const prevWater = this.puzzle.wateredCount;
    const res = this.puzzle.rotateCell(r, c, delta);
    if (!res.ok) {
      this.shakeTimer = 0.16;
      this._playSfx(audio, 'denied');
      return false;
    }
    if (res.solved) {
      this._handleSolved(audio);
    } else {
      this._playSfx(audio, res.wateredCount > prevWater ? 'water' : 'rotate');
    }
    return true;
  }

  _triggerHint(audio) {
    const res = this.puzzle.requestPoeHint();
    if (!res.ok) {
      this._playSfx(audio, 'denied');
      return false;
    }
    if (res.solved) {
      this._handleSolved(audio);
    } else {
      this._playSfx(audio, 'hint');
    }
    return true;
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
      this._playSfx(audio, 'rotate');
      this.close(true);
      return;
    }

    if (jp.has('ArrowLeft') || jp.has('KeyA') || jp.has('KeyQ')) {
      this.puzzle.moveCursor(0, -1);
    } else if (jp.has('ArrowRight') || jp.has('KeyD')) {
      this.puzzle.moveCursor(0, 1);
    } else if (jp.has('ArrowUp') || jp.has('KeyW') || jp.has('KeyZ')) {
      this.puzzle.moveCursor(-1, 0);
    } else if (jp.has('ArrowDown') || jp.has('KeyS')) {
      this.puzzle.moveCursor(1, 0);
    } else if (jp.has('KeyH')) {
      this._triggerHint(audio);
    } else if (jp.has('Enter') || jp.has('Space')) {
      this._triggerRotate(this.puzzle.cursor.r, this.puzzle.cursor.c, 1, audio);
    }
  }

  updateClosingFade(dt) {
    if (!this.closingFade) return;
    this.closingFade.elapsed += dt;
    if (this.closingFade.elapsed >= this.closingFade.duration) {
      this.closingFade = null;
    }
  }

  getTileRect(r, c) {
    const step = this.tileSize + this.tileGap;
    return {
      x: this.gridX + c * step,
      y: this.gridY + r * step,
      w: this.tileSize,
      h: this.tileSize,
    };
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
      this._playSfx(audio, 'rotate');
      this.close(true);
      return true;
    }

    if (hitRect(ux, uy, this.hintBtn)) {
      this._triggerHint(audio);
      return true;
    }

    if (hitRect(ux, uy, this.rotateBtn)) {
      this._triggerRotate(this.puzzle.cursor.r, this.puzzle.cursor.c, 1, audio);
      return true;
    }

    // Clic / tap direct sur une dalle 5x4 -> pivote +90° horaire
    for (let r = 0; r < this.puzzle.rows; r++) {
      for (let c = 0; c < this.puzzle.cols; c++) {
        if (hitRect(ux, uy, this.getTileRect(r, c))) {
          this._triggerRotate(r, c, 1, audio);
          return true;
        }
      }
    }

    return true;
  }

  renderClosingFade(ctx, assets = null) {
    if (!this.closingFade) return;
    const t = Math.min(1, this.closingFade.elapsed / this.closingFade.duration);
    this._renderTablet(ctx, assets, 1 - easeOutCubic(t), Math.round(t * 6));
  }

  render(ctx, assets = null) {
    if (!this.active) return;
    const t = easeOutCubic(this.fadeElapsed / FADE_IN_DURATION);
    this._renderTablet(ctx, assets, t, Math.round((1 - t) * -8));
  }

  _renderTablet(ctx, assets, alpha, offsetY) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    // Voile sombre doux laissant entrevoir 11-grotte-source.png derrière
    ctx.fillStyle = 'rgba(10, 18, 22, 0.64)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const shakeX = this.shakeTimer > 0 ? Math.round(Math.sin(this.elapsed * 75) * 2) : 0;
    ctx.translate(shakeX, offsetY);

    // Tablette en grès humide & mousse
    const tx = 16;
    const ty = 8;
    const tw = 448;
    const th = 254;
    ctx.fillStyle = '#36231d';
    ctx.fillRect(tx - 2, ty - 2, tw + 4, th + 4);
    ctx.fillStyle = '#5c3b2e';
    ctx.fillRect(tx, ty, tw, th);
    ctx.fillStyle = '#1e1918';
    ctx.fillRect(tx + 5, ty + 5, tw - 10, th - 10);

    // Liseré bleu-source & mousse aux coins
    ctx.strokeStyle = '#4fc3f7';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 4.5, ty + 4.5, tw - 9, th - 9);
    ctx.fillStyle = '#689f38';
    ctx.fillRect(tx + 2, ty + 2, 12, 3);
    ctx.fillRect(tx + 2, ty + 2, 3, 10);
    ctx.fillRect(tx + tw - 14, ty + th - 5, 12, 3);

    // En-tête
    ctx.fillStyle = '#81d4fa';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('RIGOLES DE LA SOURCE DE SAINTE-ODILE', 28, 25);

    ctx.fillStyle = '#b0bec5';
    ctx.font = 'bold 6px monospace';
    ctx.fillText(
      `ROTATIONS : ${this.puzzle.rotations} • ${this.puzzle.layout.name.toUpperCase()} • SANS CHRONO`,
      28,
      35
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

    ctx.fillStyle = '#4e3c34';
    ctx.fillRect(26, 40, 428, 1);

    // --- ENTRÉE SOURCE À GAUCHE (tuyau métallique + jet d'eau) ---
    const entryRect = this.getTileRect(this.puzzle.entryRow, 0);
    const ey = entryRect.y + entryRect.h / 2;
    ctx.fillStyle = '#546e7a';
    ctx.fillRect(24, ey - 8, 28, 16);
    ctx.fillStyle = '#90a4ae';
    ctx.fillRect(24, ey - 6, 26, 4);
    ctx.fillStyle = '#29b6f6';
    ctx.fillRect(44, ey - 4, 8, 8);
    ctx.fillStyle = '#e1f5fe';
    const pulseW = Math.floor(this.elapsed * 12) % 4;
    ctx.fillRect(45 + pulseW, ey - 1, 3, 2);
    ctx.fillStyle = '#b3e5fc';
    ctx.font = 'bold 5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EAU', 36, ey - 11);

    // --- SORTIE BASSIN OCTOGONAL À DROITE ---
    const exitRect = this.getTileRect(this.puzzle.exitRow, this.puzzle.cols - 1);
    const xy = exitRect.y + exitRect.h / 2;
    const bx = exitRect.x + exitRect.w + 2;
    ctx.fillStyle = '#4e342e';
    ctx.fillRect(bx, xy - 12, 26, 24);
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(bx + 2, xy - 10, 22, 20);
    ctx.fillStyle = this.puzzle.solved ? '#29b6f6' : '#263238';
    ctx.fillRect(bx + 5, xy - 7, 16, 14);
    if (this.puzzle.solved) {
      ctx.fillStyle = '#e1f5fe';
      ctx.fillRect(bx + 7, xy - 5, 10, 3);
      ctx.fillStyle = '#81d4fa';
      ctx.fillRect(bx - 2, xy - 4, 7, 8);
    } else {
      ctx.fillStyle = '#546e7a';
      ctx.fillRect(bx - 2, xy - 4, 5, 8);
    }
    ctx.fillStyle = this.puzzle.solved ? '#69f0ae' : '#ffe0b2';
    ctx.font = 'bold 5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BASSIN', bx + 13, xy - 15);

    // --- GRILLE 5x4 DE DALLES SCULPTÉES ---
    for (let r = 0; r < this.puzzle.rows; r++) {
      for (let c = 0; c < this.puzzle.cols; c++) {
        const cell = this.puzzle.grid[r][c];
        const rect = this.getTileRect(r, c);
        const sel = !this.puzzle.solved && this.puzzle.cursor.r === r && this.puzzle.cursor.c === c;
        drawPipeTile(ctx, cell, rect.x, rect.y, this.tileSize, this.elapsed, sel);
      }
    }

    // Aide bas de grille
    ctx.fillStyle = this.puzzle.lastStatusNote ? '#ffd54f' : '#a1887f';
    ctx.font = 'bold 5.8px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      this.puzzle.lastStatusNote ||
        'CLIC / TAP OU [ENTRÉE] : PIVOTER +90° • FLÈCHES : CURSEUR',
      28,
      248
    );

    // --- PANNEAU DROIT : État de l'eau + Poe + Indice + Bouton Pivoter ---
    ctx.fillStyle = '#142228';
    ctx.fillRect(316, 48, 136, 36);
    ctx.strokeStyle = this.puzzle.solved ? '#69f0ae' : '#4fc3f7';
    ctx.strokeRect(316.5, 48.5, 135, 35);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#81d4fa';
    ctx.font = 'bold 6.5px monospace';
    ctx.fillText(`DALLES ALIMENTÉES : ${this.puzzle.wateredCount}`, 323, 61);
    ctx.fillStyle = this.puzzle.solved ? '#69f0ae' : '#cfd8dc';
    ctx.font = 'bold 6px monospace';
    ctx.fillText(
      this.puzzle.solved ? '★ BASSIN ALIMENTÉ !' : 'OBJECTIF : RELIER LE BASSIN',
      323,
      74
    );

    // Panneau Poe (portrait + note sobre sur la Source à 678 m)
    ctx.fillStyle = '#1b1728';
    ctx.fillRect(316, 90, 136, 78);
    ctx.strokeStyle = '#7e57c2';
    ctx.strokeRect(316.5, 90.5, 135, 77);
    const poeImg = assets?.get?.('poe_modal_portrait') || assets?.get?.('poe_portrait');
    if (poeImg && poeImg.naturalWidth > 0) {
      ctx.drawImage(poeImg, 319, 94, 34, 40);
    }
    const textX = poeImg ? 357 : 322;
    const textMaxW = poeImg ? 91 : 124;
    ctx.fillStyle = '#b39ddb';
    ctx.font = 'bold 6px monospace';
    ctx.fillText('POE (678 M) :', textX, 100);
    ctx.fillStyle = '#ede7f6';
    ctx.font = '5.5px monospace';
    const poeLines = wrapText(ctx, this.puzzle.poeMessage, textMaxW).slice(0, 8);
    poeLines.forEach((line, idx) => {
      // Les lignes sous le portrait exploitent toute la largeur du panneau
      const lx = idx < 4 ? textX : 322;
      ctx.fillText(line, lx, 109 + idx * 7);
    });

    // Bouton Indice de Poe [H]
    const hb = this.hintBtn;
    const canHint = this.puzzle.canRequestPoeHint();
    const rem = this.puzzle.rotationsUntilHint();
    ctx.fillStyle = canHint ? '#4527a0' : '#262030';
    ctx.fillRect(hb.x, hb.y, hb.w, hb.h);
    ctx.strokeStyle = canHint ? '#ffdf80' : '#5e5074';
    ctx.strokeRect(hb.x + 0.5, hb.y + 0.5, hb.w - 1, hb.h - 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = canHint ? '#fff59d' : '#9e97ad';
    ctx.font = 'bold 6.5px monospace';
    if (canHint) {
      ctx.fillText('INDICE DE POE [H]', hb.x + hb.w / 2, hb.y + 11);
      ctx.font = '5.5px monospace';
      ctx.fillStyle = '#b3e5fc';
      ctx.fillText('Aligne & verrouille 1 dalle', hb.x + hb.w / 2, hb.y + 21);
    } else if (!this.puzzle.solved && rem > 0) {
      ctx.fillText('INDICE DE POE', hb.x + hb.w / 2, hb.y + 11);
      ctx.font = '5.5px monospace';
      ctx.fillText(`Dispo dans ${rem} rotation${rem > 1 ? 's' : ''}`, hb.x + hb.w / 2, hb.y + 21);
    } else {
      ctx.fillText('SOURCE RÉTABLIE', hb.x + hb.w / 2, hb.y + 16);
    }

    // Bouton tactile PIVOTER +90°
    const rb = this.rotateBtn;
    ctx.fillStyle = '#0277bd';
    ctx.fillRect(rb.x, rb.y, rb.w, rb.h);
    ctx.strokeStyle = '#81d4fa';
    ctx.strokeRect(rb.x + 0.5, rb.y + 0.5, rb.w - 1, rb.h - 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 7px monospace';
    ctx.fillText('PIVOTER +90° [ENTRÉE]', rb.x + rb.w / 2, rb.y + 15);

    // --- CÉLÉBRATION AQUATIQUE À LA VICTOIRE ---
    if (this.celebrating) {
      const pulse = 0.85 + Math.sin(this.elapsed * 10) * 0.15;
      ctx.fillStyle = 'rgba(10, 26, 36, 0.88)';
      ctx.fillRect(36, 62, 408, 168);
      ctx.strokeStyle = '#4fc3f7';
      ctx.lineWidth = 2;
      ctx.strokeRect(37, 63, 406, 166);
      ctx.lineWidth = 1;

      ctx.fillStyle = `rgba(129, 212, 250, ${pulse.toFixed(2)})`;
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('★ SOURCE DE SAINTE-ODILE RÉTABLIE ! ★', VIEW_W / 2, 92);

      ctx.fillStyle = '#b9f6ca';
      ctx.font = 'bold 7.5px monospace';
      ctx.fillText(
        `Connectée en ${this.puzzle.rotations} rotation${this.puzzle.rotations > 1 ? 's' : ''} • Jauge Source → 100 %`,
        VIEW_W / 2,
        112
      );

      // Petite illustration pixel-art cascade + bassin scintillant
      ctx.fillStyle = '#29b6f6';
      ctx.fillRect(216, 122, 48, 8);
      ctx.fillStyle = '#e1f5fe';
      ctx.fillRect(222, 124, 36, 3);
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(206, 130, 68, 12);
      ctx.fillStyle = '#4fc3f7';
      ctx.fillRect(212, 132, 56, 7);

      ctx.fillStyle = '#ede7f6';
      ctx.font = 'bold 7px monospace';
      ctx.fillText(
        "Poe : « Croa ! L'eau de Hohenbourg coule clair jusqu'au bassin ! »",
        VIEW_W / 2,
        170
      );

      const cnt = this.continueBtn;
      ctx.fillStyle = '#0288d1';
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
