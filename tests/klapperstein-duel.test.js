// Tests automatisés — Mini-jeu Klapperstein (« La Pierre des Bavards — Duel de Mauvaises Langues »)
// 1. Validité complète de src/data/klapperstein.json (6 manches, 4 choix/manche, exactement 1 isCorrect: true)
// 2. Tirage sans répétition des attaques et mélange aléatoire des choix
// 3. Victoire à 3 bonnes réponses, défaite à 3 mauvaises réponses, persistance serialize/restore et reset propre

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { KlappersteinDuelEngine } from '../src/systems/klappersteinDuel.js';
import { KlappersteinModal } from '../src/ui/klappersteinModal.js';

const klapData = JSON.parse(fs.readFileSync('src/data/klapperstein.json', 'utf8'));
const patrimoine = JSON.parse(fs.readFileSync('src/data/patrimoine.json', 'utf8'));
const manifest = JSON.parse(fs.readFileSync('public/assets/sprites/manifest.json', 'utf8'));

// Générateur pseudo-aléatoire déterministe (LCG) pour tester le mélange de manière reproductible
function makeSeededRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

// ---------------------------------------------------------------------------
// 1. Validité de src/data/klapperstein.json, manifest.json & patrimoine.json
// ---------------------------------------------------------------------------
{
  assert.equal(klapData.id, 'klapperstein-duel-schnoukis');
  assert.equal(klapData.era, 'present-day');
  assert.equal(klapData.storageKey, 'elsass_attack_klapperstein_v1');
  assert.equal(klapData.ui?.noTimer, true, 'Aucun chrono d’échec autorisé');
  assert.equal(klapData.ui?.allowRestart, true);
  assert.ok(klapData.ui?.flashInfoOnStart?.length > 10);
  assert.ok(klapData.ui?.flashInfoOnWin?.length > 10);

  const duel = klapData.duel;
  assert.equal(duel.pointsToWin, 3);
  assert.equal(duel.noRepeatAttacks, true);
  assert.equal(duel.instantRetryOnLoss, true);
  assert.deepEqual(duel.protagonists, ['skunk', 'coco', 'poppy']);
  assert.ok(duel.introPoe && duel.introPoe.length > 10);
  assert.equal(duel.rounds.length, 6, 'Le duel doit contenir exactement 6 manches');

  const seenRoundIds = new Set();
  for (const round of duel.rounds) {
    assert.ok(!seenRoundIds.has(round.id), `Doublon de manche ${round.id}`);
    seenRoundIds.add(round.id);
    assert.ok(round.attack && round.attack.length > 5, `Attaque manquante sur ${round.id}`);
    assert.equal(round.choices.length, 4, `La manche ${round.id} doit avoir exactement 4 choix`);
    const correct = round.choices.filter((c) => c.isCorrect === true);
    assert.equal(
      correct.length,
      1,
      `La manche ${round.id} doit avoir exactement 1 bonne réponse (trouvé : ${correct.length})`
    );
    for (const c of round.choices) {
      assert.ok(c.text && c.text.length > 2, `Texte de choix vide sur ${round.id}`);
      assert.ok(c.reaction && c.reaction.length > 2, `Réaction vide sur ${round.id}`);
    }
  }

  assert.ok(
    Array.isArray(duel.poeBadChoiceComments) && duel.poeBadChoiceComments.length >= 3,
    'poeBadChoiceComments doit contenir au moins 3 répliques'
  );

  // Récompense & fiche Carnet
  assert.equal(klapData.reward?.patrimoineId, 'klapperstein');
  assert.equal(klapData.reward?.healAmount, 25);
  assert.equal(klapData.reward?.superGaugeBonus, 20);
  const entry = patrimoine.find((e) => e.id === 'klapperstein');
  assert.ok(entry, 'Fiche klapperstein manquante dans patrimoine.json');
  assert.equal(entry.narrator, 'poe');

  // Décor Place de la Réunion enregistré dans manifest.json
  assert.equal(
    manifest.klapperstein_duel_bg?.src,
    'assets/sprites/mulhouse/klapperstein_duel_bg.png'
  );
  assert.ok(
    fs.existsSync('public/assets/sprites/mulhouse/klapperstein_duel_bg.png'),
    'Image décor klapperstein_duel_bg.png manquante'
  );
}

// ---------------------------------------------------------------------------
// 2. Tirage sans répétition des attaques & mélange des choix
// ---------------------------------------------------------------------------
{
  const engine = new KlappersteinDuelEngine(klapData.duel, { rng: makeSeededRng(1337) });
  const drawnIds = new Set();
  const observedOrderSignatures = new Set();

  // Simule 5 manches (alternance 2 victoires / 2 défaites puis 5e manche) : jamais 2× la même attaque
  for (let i = 0; i < 5; i++) {
    const r = engine.currentRound;
    assert.ok(r, `Manche ${i + 1} absente`);
    assert.ok(!drawnIds.has(r.id), `Répétition d’attaque détectée : ${r.id}`);
    drawnIds.add(r.id);

    // Enregistre la permutation des choix
    observedOrderSignatures.add(engine.shuffledChoices.map((c) => c._origIdx).join(','));

    if (i < 4) {
      const wantCorrect = i % 2 === 0;
      const idx = engine.shuffledChoices.findIndex((c) => c.isCorrect === wantCorrect);
      assert.ok(idx >= 0);
      const res = engine.submitChoice(idx);
      assert.equal(res.ok, true);
      assert.equal(res.phase, 'feedback');
      engine.advanceAfterFeedback();
    }
  }
  assert.equal(drawnIds.size, 5, '5 attaques distinctes tirées sans répétition');

  // Vérifie que le mélange des choix produit bien des ordres variés (pas toujours index 0 en premier)
  const correctPositions = new Set();
  for (let seed = 1; seed <= 25; seed++) {
    const e = new KlappersteinDuelEngine(klapData.duel, { rng: makeSeededRng(seed * 97) });
    correctPositions.add(e.shuffledChoices.findIndex((c) => c.isCorrect));
  }
  assert.ok(
    correctPositions.size >= 3,
    `Le mélange des choix doit varier la position de la bonne réponse (positions vues: ${[...correctPositions]})`
  );
}

// ---------------------------------------------------------------------------
// 3. Victoire à 3 bonnes réponses, défaite à 3 mauvaises réponses & reset propre
// ---------------------------------------------------------------------------
{
  // 3a. Victoire à 3 points chat
  const winEngine = new KlappersteinDuelEngine(klapData.duel, { rng: makeSeededRng(7) });
  for (let i = 0; i < 3; i++) {
    const rightIdx = winEngine.shuffledChoices.findIndex((c) => c.isCorrect);
    const res = winEngine.submitChoice(rightIdx);
    assert.equal(res.ok, true);
    assert.equal(res.isCorrect, true);
    assert.equal(res.poeComment, '', 'Pas de commentaire d’échec de Poe sur bonne réponse');
    if (i < 2) {
      assert.equal(winEngine.status, 'playing');
      winEngine.advanceAfterFeedback();
    }
  }
  assert.equal(winEngine.playerScore, 3);
  assert.equal(winEngine.enemyScore, 0);
  assert.equal(winEngine.status, 'won');
  assert.equal(winEngine.phase, 'won');

  // 3b. Défaite à 3 points Schnouki + commentaires Poe
  const lossEngine = new KlappersteinDuelEngine(klapData.duel, { rng: makeSeededRng(19) });
  const poeNotes = [];
  for (let i = 0; i < 3; i++) {
    const wrongIdx = lossEngine.shuffledChoices.findIndex((c) => !c.isCorrect);
    const res = lossEngine.submitChoice(wrongIdx);
    assert.equal(res.ok, true);
    assert.equal(res.isCorrect, false);
    assert.ok(
      klapData.duel.poeBadChoiceComments.includes(res.poeComment),
      'Un commentaire de poeBadChoiceComments doit être retourné sur mauvaise réponse'
    );
    poeNotes.push(res.poeComment);
    if (i < 2) {
      assert.equal(lossEngine.status, 'playing');
      lossEngine.advanceAfterFeedback();
    }
  }
  assert.equal(lossEngine.enemyScore, 3);
  assert.equal(lossEngine.playerScore, 0);
  assert.equal(lossEngine.status, 'lost');
  assert.equal(lossEngine.phase, 'lost');
  assert.equal(new Set(poeNotes).size, 3, 'Les 3 commentaires de Poe tournent proprement');

  // 3c. Réinitialisation propre (reset) + sérialisation/restauration
  lossEngine.reset();
  assert.equal(lossEngine.playerScore, 0);
  assert.equal(lossEngine.enemyScore, 0);
  assert.equal(lossEngine.status, 'playing');
  assert.equal(lossEngine.phase, 'choose');
  assert.equal(lossEngine.usedRoundIds.length, 1);

  const rightIdx = lossEngine.shuffledChoices.findIndex((c) => c.isCorrect);
  lossEngine.submitChoice(rightIdx);
  lossEngine.advanceAfterFeedback();
  const snap = lossEngine.serialize();

  const restored = new KlappersteinDuelEngine(klapData.duel, { rng: makeSeededRng(19) });
  assert.equal(restored.restore(snap), true);
  assert.equal(restored.playerScore, 1);
  assert.equal(restored.enemyScore, 0);
  assert.equal(restored.status, 'playing');
  assert.equal(restored.usedRoundIds.length, 2);

  // 3d. Flux complet KlappersteinModal headless (intro -> 3 bonnes réponses -> victoire & récompense)
  let rewardPayload = null;
  const modal = new KlappersteinModal(klapData, { rng: makeSeededRng(55) });
  modal.open({
    onComplete: (payload) => {
      rewardPayload = payload;
    },
  });
  assert.equal(modal.showIntro, true);
  modal._handlePrimaryAction(); // Lancer le duel
  assert.equal(modal.showIntro, false);

  for (let i = 0; i < 3; i++) {
    const idx = modal.duel.shuffledChoices.findIndex((c) => c.isCorrect);
    modal._pickChoice(idx);
    if (i < 2) modal._handlePrimaryAction();
  }
  assert.equal(modal.duel.status, 'won');
  assert.equal(modal.completed, true);
  modal._handlePrimaryAction(); // Reprendre Mulhouse -> déclenche récompense
  assert.equal(modal.isOpen(), false);
  assert.ok(rewardPayload && rewardPayload.applyBonus === true);
  assert.equal(rewardPayload.reward.patrimoineId, 'klapperstein');
  assert.equal(rewardPayload.flashInfoOnWin, klapData.ui.flashInfoOnWin);
}

console.log('✓ Klapperstein Duel : JSON (6 manches / 4 choix / 1 bonne réponse), tirage sans répétition, mélange, victoire/défaite/reset validés !');
