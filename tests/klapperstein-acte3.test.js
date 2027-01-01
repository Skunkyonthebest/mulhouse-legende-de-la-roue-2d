// Tests automatisés — Mini-jeu Klapperstein (« La Pierre des Bavards »)
// 1. Rejeu de acte3_tournee.controlSolution (17 déplacements) -> victoire validée
// 2. Rejet strict : diagonales, cases bloquées, retours sur case visitée, arrivée sans les 4 témoins, dépassement 19 pas
// 3. Intégrité complète de src/data/klapperstein.json et fiche patrimoine klapperstein

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  KlappersteinGridEngine,
  GRID_REJECT_REASONS,
  replayPath,
} from '../src/systems/klappersteinGrid.js';
import { KlappersteinModal } from '../src/ui/klappersteinModal.js';

const klapData = JSON.parse(fs.readFileSync('src/data/klapperstein.json', 'utf8'));
const patrimoine = JSON.parse(fs.readFileSync('src/data/patrimoine.json', 'utf8'));

// ---------------------------------------------------------------------------
// 1. Rejeu de acte3_tournee.controlSolution (17 déplacements) -> Victoire
// ---------------------------------------------------------------------------
{
  const sol = klapData.acte3_tournee.controlSolution;
  assert.equal(sol.length, 18, 'controlSolution doit contenir 18 cases (17 déplacements)');

  const result = replayPath(klapData.acte3_tournee, sol);
  assert.equal(result.ok, true, `controlSolution doit être 100 % valide (échec: ${result.reason} à ${result.failedAt})`);
  assert.equal(result.steps, 17, 'controlSolution doit prendre exactement 17 déplacements');
  assert.ok(result.steps <= klapData.acte3_tournee.maxSteps, '17 déplacements <= 19 max');
  assert.equal(result.visitedWitnesses.length, 4, 'Les 4 témoins doivent être traversés');
  assert.equal(result.won, true, 'La victoire doit être validée à (5,4) après les 4 témoins');
}

// ---------------------------------------------------------------------------
// 2. Rejets stricts du moteur pur Acte 3 (diagonales, bloquées, revisites, <4 témoins, >19 pas)
// ---------------------------------------------------------------------------
{
  const cfg = klapData.acte3_tournee;

  // 2a. Rejet diagonale
  const gDiag = new KlappersteinGridEngine(cfg);
  let res = gDiag.tryMove(0, 1);
  assert.equal(res.ok, true);
  // Diagonale vers (1,0) : libre mais non orthogonale depuis (0,1)
  res = gDiag.tryMove(1, 0);
  assert.equal(res.ok, false, 'Une diagonale doit être rejetée');
  assert.equal(res.reason, GRID_REJECT_REASONS.NOT_ORTHOGONAL);

  // 2b. Rejet de toutes les cases bloquées (accessibles orthogonalement)
  const gBlocked = new KlappersteinGridEngine(cfg);
  assert.equal(gBlocked.tryMove(1, 0).ok, true);
  res = gBlocked.tryMove(1, 1);
  assert.equal(res.ok, false, 'La case bloquée (1,1) doit être rejetée');
  assert.equal(res.reason, GRID_REJECT_REASONS.BLOCKED);

  // Vérifie aussi (3,1) et (4,1)
  assert.equal(gBlocked.tryMove(2, 0).ok, true);
  assert.equal(gBlocked.tryMove(3, 0).ok, true);
  res = gBlocked.tryMove(3, 1);
  assert.equal(res.ok, false, 'La case bloquée (3,1) doit être rejetée');
  assert.equal(res.reason, GRID_REJECT_REASONS.BLOCKED);

  // 2c. Rejet retour sur case déjà visitée
  const gRevisit = new KlappersteinGridEngine(cfg);
  assert.equal(gRevisit.tryMove(0, 1).ok, true);
  res = gRevisit.tryMove(0, 0);
  assert.equal(res.ok, false, 'Le retour sur une case déjà visitée doit être rejeté');
  assert.equal(res.reason, GRID_REJECT_REASONS.ALREADY_VISITED);

  // 2d. Annuler un pas & Recommencer
  assert.equal(gRevisit.undoStep(), true, 'undoStep doit annuler le dernier pas');
  assert.deepEqual(gRevisit.getCurrentPos(), [0, 0]);
  assert.equal(gRevisit.getSteps(), 0);
  assert.equal(gRevisit.undoStep(), false, 'undoStep ne peut pas annuler le point de départ');

  // 2e. Rejet arrivée à (5,4) sans avoir traversé les 4 témoins
  // Chemin légal rapide jusqu'à (4,4) qui ne visite que Barbel (0,2), Claus (2,2) et Hans (3,4) — sans Ursel (3,0)
  const pathMissingWitness = [
    [0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [3, 2], [3, 3], [3, 4], [4, 4],
  ];
  const prepMissing = replayPath(cfg, pathMissingWitness);
  assert.equal(prepMissing.ok, true, 'Approche vers (4,4) sans Ursel doit réussir jusqu’à (4,4)');
  assert.equal(prepMissing.visitedWitnesses.length, 3, 'Seulement 3/4 témoins visités');
  res = prepMissing.engine.tryMove(5, 4);
  assert.equal(res.ok, false, 'Entrer sur (5,4) sans les 4 témoins doit être rejeté');
  assert.equal(res.reason, GRID_REJECT_REASONS.MISSING_WITNESSES);
  assert.equal(prepMissing.engine.won, false);

  // 2f. Rejet dépassement des 19 pas (chemin de 19 pas valide sans victoire, le 20e pas est refusé)
  const path19NoGoal = [
    [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0],
    [5, 1], [5, 2], [4, 2], [3, 2], [2, 2], [1, 2],
    [0, 2], [0, 3], [0, 4], [1, 4], [2, 4], [2, 3],
    [3, 3], [3, 4],
  ];
  assert.equal(path19NoGoal.length, 20, '20 coordonnées = exactement 19 pas');
  const prep19 = replayPath(cfg, path19NoGoal);
  assert.equal(prep19.ok, true, `Le chemin de 19 pas doit être légal (rejet: ${prep19.reason} à ${prep19.failedAt})`);
  assert.equal(prep19.steps, 19);
  assert.equal(prep19.won, false);
  res = prep19.engine.tryMove(4, 4);
  assert.equal(res.ok, false, 'Le 20e déplacement doit être rejeté (> 19 pas)');
  assert.equal(res.reason, GRID_REJECT_REASONS.MAX_STEPS_REACHED);
}

// ---------------------------------------------------------------------------
// 3. Validation intégrale de src/data/klapperstein.json & patrimoine.json
// ---------------------------------------------------------------------------
{
  assert.equal(klapData.storageKey, 'elsass_attack_klapperstein_v1');
  assert.equal(klapData.ui?.noTimer, true, 'Aucun chrono d’échec autorisé');
  assert.ok(klapData.ui?.flashInfoOnStart?.length > 10);
  assert.ok(klapData.ui?.flashInfoOnWin?.length > 10);

  // Acte 1 : 4 témoignages + ordre chronologique + coupable cohérent
  const a1 = klapData.acte1_rumeurs;
  assert.equal(a1.testimonies.length, 4, 'Acte 1 doit contenir exactement 4 témoignages');
  const tIds = a1.testimonies.map((t) => t.id);
  assert.equal(new Set(tIds).size, 4, 'Les 4 IDs de témoignages doivent être distincts');
  assert.deepEqual(
    a1.chronologicalOrder,
    ['matthis', 'ursel', 'claus', 'barbel'],
    'Ordre chronologique attendu : matthis, ursel, claus, barbel'
  );
  for (const id of a1.chronologicalOrder) {
    assert.ok(tIds.includes(id), `ID chronologique inconnu : ${id}`);
  }
  assert.equal(a1.culpritId, 'matthis');
  assert.equal(a1.highlightDaysAfterErrors, 2);
  assert.ok(a1.errorHint && a1.errorHint.length > 10);
  for (const t of a1.testimonies) {
    assert.ok(t.witness && t.place && t.source && t.day && t.quote, `Champs manquants sur témoignage ${t.id}`);
  }

  // Acte 2 : 6 tours de duel, 4 choix chacun, exactement 1 bonne réponse par tour
  const a2 = klapData.acte2_duel;
  assert.equal(a2.pointsToWin, 3);
  assert.equal(a2.rounds.length, 6, 'Acte 2 doit contenir 6 tours de duel');
  const roundIds = new Set();
  for (const r of a2.rounds) {
    assert.ok(!roundIds.has(r.id), `Doublon de round ${r.id}`);
    roundIds.add(r.id);
    assert.ok(r.attack && r.attack.length > 5);
    assert.equal(r.choices.length, 4, `Le tour ${r.id} doit proposer 4 choix`);
    const correctChoices = r.choices.filter((c) => c.isCorrect === true);
    assert.equal(
      correctChoices.length,
      1,
      `Le tour ${r.id} doit avoir exactement 1 bonne réponse (trouvé: ${correctChoices.length})`
    );
    for (const c of r.choices) {
      assert.ok(c.text && c.reaction, `Texte ou réaction manquant dans le tour ${r.id}`);
    }
  }
  assert.ok(Array.isArray(a2.poeBadChoiceComments) && a2.poeBadChoiceComments.length >= 2);

  // Acte 3 : dimensions et coordonnées
  const a3 = klapData.acte3_tournee;
  assert.equal(a3.cols, 6);
  assert.equal(a3.rows, 5);
  assert.equal(a3.maxSteps, 19);
  assert.deepEqual(a3.start, [0, 0]);
  assert.deepEqual(a3.goal, [5, 4]);
  assert.equal(a3.blocked.length, 5);
  assert.equal(a3.witnesses.length, 4);

  // Fiche patrimoine klapperstein présente dans patrimoine.json
  const klapEntry = patrimoine.find((e) => e.id === klapData.reward.patrimoineId);
  assert.ok(klapEntry, 'Entrée klapperstein manquante dans src/data/patrimoine.json');
  assert.equal(klapEntry.narrator, 'poe');
  assert.ok(klapEntry.poeLine.length > 10 && klapEntry.history.length > 20);
}

// ---------------------------------------------------------------------------
// 4. Vérification headless du flux 3 actes de KlappersteinModal
// ---------------------------------------------------------------------------
{
  const modal = new KlappersteinModal(klapData);
  modal.open({ debug: true });
  assert.equal(modal.currentAct, 1);

  // 2 erreurs -> errorHint + compteur >= 2
  modal._selectAct1Culprit('barbel');
  modal._validateAct1();
  assert.equal(modal.act1Errors, 1);
  assert.equal(modal.act1Feedback, klapData.acte1_rumeurs.errorHint);
  modal._validateAct1();
  assert.equal(modal.act1Errors, 2);

  // Résolution Acte 1 -> passage Acte 2
  modal.act1Order = klapData.acte1_rumeurs.chronologicalOrder.slice();
  modal._selectAct1Culprit(klapData.acte1_rumeurs.culpritId);
  modal._validateAct1();
  assert.equal(modal.act1Solved, true);
  modal._validateAct1(); // clic "ACTE 2 ->"
  assert.equal(modal.currentAct, 2);

  // Acte 2 : 3 bonnes réponses sans répétition d'attaque -> passage Acte 3
  const seenAttacks = new Set();
  for (let i = 0; i < 3; i++) {
    assert.ok(!seenAttacks.has(modal.act2Round.id), 'Aucune attaque ne doit se répéter');
    seenAttacks.add(modal.act2Round.id);
    const rightIdx = modal.act2ShuffledChoices.findIndex((c) => c.isCorrect);
    assert.ok(rightIdx >= 0);
    modal._pickAct2Choice(rightIdx);
    modal._advanceAct2();
  }
  assert.equal(modal.currentAct, 3);

  // Acte 3 via controlSolution -> Conclusion (Acte 4)
  for (let i = 1; i < klapData.acte3_tournee.controlSolution.length; i++) {
    const [tx, ty] = klapData.acte3_tournee.controlSolution[i];
    modal._handleAct3Move(tx, ty);
  }
  assert.equal(modal.currentAct, 4);
  assert.equal(modal.completed, true);
}

console.log('✓ Klapperstein : controlSolution (17 pas), rejets grille Acte 3, intégrité JSON et flux 3 actes validés !');
