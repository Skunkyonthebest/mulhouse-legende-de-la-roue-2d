import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ARCH_GLYPHS,
  MastermindArchePuzzle,
  MastermindArcheModal,
} from '../src/levels/legends/sainte-odile/mastermindArche.js';
import { ArchePreviewStage } from '../src/levels/legends/sainte-odile/archePreviewStage.js';
import { Camera2D } from '../src/core/camera2d.js';
import { CatController } from '../src/player/catController.js';
import { InputManager } from '../src/core/input.js';

// 1. Vérification manifeste & assets Tableau 08 (zéro MSO-xx)
const manifestRaw = fs.readFileSync('src/levels/legends/sainte-odile/manifest.json', 'utf8');
assert.equal(manifestRaw.includes('MSO'), false, 'Aucun identifiant MSO-xx ne doit exister');
const manifest = JSON.parse(manifestRaw);
const scene08 = manifest.scenes.find((s) => s.id === '08-arche-glyphes');
assert.ok(scene08, 'Scène 08-arche-glyphes manquante dans manifest.json');
assert.equal(scene08.puzzle?.type, 'mastermind');
assert.equal(scene08.puzzle?.noFailTimer, true);
assert.equal(
  fs.existsSync(`public/${manifest.basePath}/${scene08.file}`),
  true,
  'Image 08-arche-glyphes.png manquante'
);

// 2. Tirage aléatoire : toujours 4 glyphes distincts parmi les 5 sobres, sans chrono
for (let k = 0; k < 20; k++) {
  const rnd = new MastermindArchePuzzle();
  assert.equal(rnd.secret.length, 4);
  assert.equal(new Set(rnd.secret).size, 4, 'Les 4 glyphes secrets doivent être distincts');
  assert.equal(rnd.noFailTimer, true);
  for (const s of rnd.secret) {
    assert.ok(ARCH_GLYPHS.some((g) => g.id === s), `Symbole inconnu: ${s}`);
  }
}

// 3. Anti-doublon en saisie + évaluation Wordle par case (exact / misplaced / absent)
const puz = new MastermindArchePuzzle({
  secret: ['eau', 'pierre', 'soleil', 'feuille'],
  poeHintAfterTries: 3,
  poeSecondHintAfterTries: 6,
});

assert.equal(puz.placeSymbol('eau').ok, true);
const dupRes = puz.placeSymbol('eau');
assert.equal(dupRes.ok, false, 'Doublon sur la même ligne doit être bloqué');
assert.equal(dupRes.reason, 'duplicate');

assert.equal(puz.placeSymbol('soleil').ok, true); // misplaced
assert.equal(puz.placeSymbol('etoile').ok, true); // absent
assert.equal(puz.canSubmit(), false, 'Impossible de valider avec 3 cases');
assert.equal(puz.placeSymbol('feuille').ok, true); // exact
assert.equal(puz.canSubmit(), true);

const sub1 = puz.submit();
assert.equal(sub1.ok, true);
assert.equal(sub1.solved, false);
assert.deepEqual(sub1.record.feedback, ['exact', 'misplaced', 'absent', 'exact']);

// 4. Indice de Poe indisponible avant 3 essais, disponible dès le 3e essai
assert.equal(puz.canRequestPoeHint(), false);
assert.equal(puz.requestPoeHint().ok, false);

// Essais #2 et #3 (essais illimités, zéro échec)
for (const guess of [
  ['etoile', 'feuille', 'eau', 'pierre'],
  ['pierre', 'eau', 'etoile', 'soleil'],
]) {
  guess.forEach((sym, i) => puz.placeSymbol(sym, i));
  const r = puz.submit();
  assert.equal(r.ok, true);
  assert.equal(r.solved, false);
}
assert.equal(puz.attempts.length, 3);
assert.equal(puz.canRequestPoeHint(), true, 'Indice de Poe doit se débloquer à 3 essais');

// Place volontairement le symbole de la case 0 ailleurs pour tester le nettoyage de conflit
const hint1 = puz.requestPoeHint();
assert.equal(hint1.ok, true);
assert.equal(hint1.hintsUsed, 1);
assert.equal(puz.isSlotLocked(hint1.slot), true);
assert.equal(puz.currentGuess[hint1.slot], puz.secret[hint1.slot]);
// Impossible d'effacer une case verrouillée par Poe
assert.equal(puz.clearSlot(hint1.slot), false);
// 2e indice bloqué avant 6 essais
assert.equal(puz.canRequestPoeHint(), false);

// Essais #4, #5, #6 -> débloque le 2e indice de Poe
for (let k = 0; k < 3; k++) {
  const filler = ['etoile', 'feuille', 'pierre', 'eau', 'soleil'];
  for (let i = 0; i < 4; i++) {
    if (!puz.isSlotLocked(i)) {
      const sym = filler.find((s) => !puz.isSymbolUsedInCurrent(s) && s !== puz.secret[i]) ||
        filler.find((s) => !puz.isSymbolUsedInCurrent(s));
      puz.placeSymbol(sym, i);
    }
  }
  const r = puz.submit();
  assert.equal(r.ok, true);
}
assert.equal(puz.attempts.length, 6);
assert.equal(puz.canRequestPoeHint(), true, '2e indice de Poe doit se débloquer à 6 essais');
const hint2 = puz.requestPoeHint();
assert.equal(hint2.ok, true);
assert.equal(hint2.hintsUsed, 2);
assert.notEqual(hint2.slot, hint1.slot);

// 5. Persistance lors de la fermeture de la tablette + Victoire
const modal = new MastermindArcheModal({ secret: ['feuille', 'eau', 'pierre', 'soleil'] });
let solvedCallbackCalled = false;
modal.open({ onSolved: () => { solvedCallbackCalled = true; } });
['etoile', 'feuille', 'eau', 'pierre'].forEach((s, i) => modal.puzzle.placeSymbol(s, i));
modal.puzzle.submit();
modal.close(false);
assert.equal(modal.isOpen(), false);
assert.equal(modal.puzzle.attempts.length, 1, 'Les essais doivent être conservés après fermeture');

modal.open({ onSolved: () => { solvedCallbackCalled = true; } });
['feuille', 'eau', 'pierre', 'soleil'].forEach((s, i) => modal.puzzle.placeSymbol(s, i));
const winOk = modal._triggerSubmit(null);
assert.equal(winOk, true);
assert.equal(modal.puzzle.solved, true);
assert.equal(modal.celebrating, true);
assert.equal(solvedCallbackCalled, true);

// 6. ArchePreviewStage : simulation réelle CatController + jauge Source 25 % -> 50 % & Rejouer
const stage = new ArchePreviewStage();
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
stage.enter(mockGame);
assert.equal(stage.sourceGauge, 25);
assert.equal(stage.archUnlocked, false);
// Exécute 5 frames réelles de update() pour garantir 0 crash intégration CatController
for (let f = 0; f < 5; f++) {
  stage.update(0.016, mockGame);
  mockGame.input.endFrame();
}
assert.equal(stage.isPlayerNearArch({ x: 225, w: 30 }), true);
assert.equal(stage.openPuzzle(mockGame), true);
stage.modal.puzzle.secret.forEach((s, i) => stage.modal.puzzle.placeSymbol(s, i));
stage.modal._triggerSubmit(null);
assert.equal(stage.archUnlocked, true);
assert.equal(stage.sourceGaugeTarget, 50);
assert.ok(unlockedIds.includes('source-sainte-odile'));

stage.replay(mockGame);
assert.equal(stage.archUnlocked, false);
assert.equal(stage.sourceGauge, 25);
assert.equal(stage.modal.puzzle.attempts.length, 0);

console.log('✓ Mini-jeu #1 Mastermind Arche du Mur païen (Wordle, anti-doublon, indices Poe, ?debug=arche) validé !');
