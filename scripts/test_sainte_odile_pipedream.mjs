import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SOURCE_LAYOUTS,
  PipeDreamSourcePuzzle,
  PipeDreamSourceModal,
} from '../src/levels/legends/sainte-odile/pipeDreamSource.js';
import { SourcePreviewStage } from '../src/levels/legends/sainte-odile/sourcePreviewStage.js';
import { Camera2D } from '../src/core/camera2d.js';
import { CatController } from '../src/player/catController.js';
import { InputManager } from '../src/core/input.js';

// 1. Vérification manifeste & assets Tableau 11 (zéro MSO-xx)
const manifestRaw = fs.readFileSync('src/levels/legends/sainte-odile/manifest.json', 'utf8');
assert.equal(manifestRaw.includes('MSO'), false, 'Aucun identifiant MSO-xx ne doit exister');
const manifest = JSON.parse(manifestRaw);
const scene11 = manifest.scenes.find((s) => s.id === '11-grotte-source');
assert.ok(scene11, 'Scène 11-grotte-source manquante dans manifest.json');
assert.equal(scene11.puzzle?.type, 'pipedream');
assert.equal(scene11.puzzle?.noFailTimer, true);
assert.equal(
  fs.existsSync(`public/${manifest.basePath}/${scene11.file}`),
  true,
  'Image 11-grotte-source.png manquante'
);

// 2. Vérification mathématique des 4 tracés 5x4 : jamais pré-résolus, 2 rochers fixes, 100 % résolvables
assert.equal(SOURCE_LAYOUTS.length, 4);
for (let idx = 0; idx < SOURCE_LAYOUTS.length; idx++) {
  const puz = new PipeDreamSourcePuzzle({ layoutIndex: idx, demoScramble: true });
  assert.equal(puz.cols, 5);
  assert.equal(puz.rows, 4);
  assert.equal(puz.noFailTimer, true);
  assert.equal(puz.solved, false, `Le tracé ${idx} ne doit pas démarrer déjà résolu`);

  let rockCount = 0;
  for (let r = 0; r < puz.rows; r++) {
    for (let c = 0; c < puz.cols; c++) {
      if (puz.grid[r][c].type === 'rock') {
        rockCount++;
        const rr = puz.rotateCell(r, c, 1);
        assert.equal(rr.ok, false, 'Un rocher moussu ne doit jamais pivoter');
        assert.equal(rr.reason, 'rock');
      }
    }
  }
  assert.equal(rockCount, 2, `Le tracé ${idx} doit comporter 2 blocs de roche moussue fixes`);

  const solvedRes = puz.solveAllPath();
  assert.equal(solvedRes.solved, true, `Le tracé ${idx} doit être 100 % résolvable`);
  assert.ok(
    solvedRes.wateredCount >= SOURCE_LAYOUTS[idx].path.length,
    `Le tracé ${idx} doit alimenter au moins tout le chemin solution`
  );
}

// 3. Flux d'eau en direct + Indice de Poe à 8 rotations + verrouillage + persistance
const puz = new PipeDreamSourcePuzzle({ layoutIndex: 0, demoScramble: true });
assert.equal(puz.canRequestPoeHint(), false);
assert.equal(puz.requestPoeHint().ok, false);

// Effectue 8 rotations sur une dalle decoy (3,0) pour débloquer l'indice Poe sans résoudre
for (let i = 0; i < 8; i++) {
  const r = puz.rotateCell(3, 0, 1);
  assert.equal(r.ok, true);
}
assert.equal(puz.rotations, 8);
assert.equal(puz.canRequestPoeHint(), true, 'Indice de Poe doit être dispo à 8 rotations');

const hint1 = puz.requestPoeHint();
assert.equal(hint1.ok, true);
assert.equal(hint1.hintsUsed, 1);
assert.equal(puz.grid[hint1.r][hint1.c].locked, true, 'Dalle révélée par Poe doit être verrouillée');
assert.equal(
  puz.rotateCell(hint1.r, hint1.c, 1).reason,
  'locked',
  'Une dalle verrouillée par Poe ne doit plus pouvoir pivoter'
);
// Après l'indice 1, il faut +6 rotations pour le suivant
assert.equal(puz.canRequestPoeHint(), false);
assert.equal(puz.rotationsUntilHint(), 6);

// 4. Modal : persistance à la fermeture + célébration à la victoire
const modal = new PipeDreamSourceModal({ layoutIndex: 0, demoScramble: true });
let solvedCb = false;
modal.open({ onSolved: () => { solvedCb = true; } });
modal._triggerRotate(3, 0, 1, null);
modal.close(false);
assert.equal(modal.isOpen(), false);
assert.equal(modal.puzzle.rotations, 1, 'Les rotations doivent être conservées après fermeture');

modal.open({ onSolved: () => { solvedCb = true; } });
// Résout manuellement chaque dalle du chemin sauf la dernière, puis pivote la dernière via _triggerRotate
const path = modal.puzzle.layout.path;
for (let i = 0; i < path.length - 1; i++) {
  const step = path[i];
  modal.puzzle.grid[step.r][step.c].rot = step.rot;
}
const last = path[path.length - 1];
const lastCell = modal.puzzle.grid[last.r][last.c];
lastCell.rot = (last.rot + 3) % 4;
modal.puzzle.recomputeFlow();
assert.equal(modal.puzzle.solved, false);
modal._triggerRotate(last.r, last.c, 1, null);
assert.equal(modal.puzzle.solved, true);
assert.equal(modal.celebrating, true);
assert.equal(solvedCb, true);

// 5. SourcePreviewStage : simulation réelle CatController/Camera2D + jauge 50 % -> 100 % & Rejouer
const stage = new SourcePreviewStage();
const unlockedIds = [];
const mockGame = {
  level: null,
  player: new CatController(0),
  input: new InputManager(),
  camera: new Camera2D(480),
  assets: { get() { return null; }, getCatAnimations() { return null; } },
  audio: { playJump() {}, playPaw() {}, playSwitch() {}, playHit() {}, _tone() {} },
  particles: { update() {}, emit() {}, spawnDust() {}, spawnHit() {}, emitFloatingText() {} },
  touchUI: { updateVisualState() {} },
  fleeingCrowd: { clear() {} },
  carnet: { open: false, toggle() {}, update() {}, unlock(id) { unlockedIds.push(id); } },
  poeModal: { close() {} },
  enemies: [],
  destructibles: [],
  projectiles: [],
  enemyProjectiles: [],
  stormZones: [],
  collectibles: [],
  mode: 'playing',
};
stage.enter(mockGame, { layoutIndex: 0, demoScramble: true });
assert.equal(stage.sourceGauge, 50);
assert.equal(stage.sourceRestored, false);
for (let f = 0; f < 5; f++) {
  stage.update(0.016, mockGame);
  mockGame.input.endFrame();
}
assert.equal(stage.isPlayerNearBasin({ x: 200, w: 30 }), true);
assert.equal(stage.openPuzzle(mockGame), true);
stage.modal.puzzle.solveAllPath();
stage.modal._handleSolved(null);
assert.equal(stage.sourceRestored, true);
assert.equal(stage.sourceGaugeTarget, 100);
assert.ok(unlockedIds.includes('source-sainte-odile'));

stage.replay(mockGame);
assert.equal(stage.sourceRestored, false);
assert.equal(stage.sourceGauge, 50);
assert.equal(stage.modal.puzzle.rotations, 0);

console.log('✓ Mini-jeu #2 Pipe Dream Source de Sainte-Odile (4 tracés 5x4, flux BFS, indices Poe, ?debug=source) validé !');
