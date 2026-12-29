#!/usr/bin/env node
/**
 * Test automatisé de la séquence finale de Mulhouse (Acte 1A) en 3 temps :
 * 1. Dépose du chat actif par Bob après la défaite d'Amiral Ciboulo (floorY, invincibilité courte, CITY_HORIZONTAL, départ propre de Bob).
 * 2. Traversée continue TAB-12 (Place Guillaume Tell) -> TAB-18 (Bibliothèque Grand'Rue) avec floorY aligné et rythme arcade.
 * 3. Scène finale Meio devant la Bibliothèque : DESCEND -> HOVER -> GRIMOIRE_OPEN -> SPELL_CAST -> CHAPTER_TRANSITION (nextChapter: 'legendes-alsace', zéro startTravel).
 * 4. Raccourcis debug directs ('dropoff', 'grandrue', 'meio').
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLevel1Reunion, FinaleAct1AController, MEIO_STATES } from '../src/levels/level1-reunion.js';
import { CatController } from '../src/player/catController.js';
import { Camera2D } from '../src/core/camera2d.js';
import { PoeGuide } from '../src/entities/poeGuide.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function createMockGame(level, startCatIndex = 1) {
  const player = new CatController(startCatIndex); // Teste avec Poppy (index 1) pour vérifier la préservation du chat actif !
  const camera = new Camera2D(level.width);
  const flashMessages = [];

  return {
    level,
    player,
    poe: new PoeGuide(),
    bob: level.createBob(),
    camera,
    enemies: [],
    destructibles: [],
    hostages: [],
    projectiles: [],
    enemyProjectiles: [],
    stormZones: [],
    collectibles: [],
    boss: null,
    activeArena: null,
    chapterTransition: null,
    mode: 'playing',
    score: 1200,
    carnet: { open: false, getUnlockedCount: () => 4, entries: new Array(6) },
    flashMessages,
    startTravelCalled: false,
    startTravel() {
      this.startTravelCalled = true;
    },
    loop: { triggerHitStop() {} },
    hud: { triggerGoArrow() {} },
    flashInfo: {
      setUrgentMessage(msg) {
        flashMessages.push(msg);
      },
    },
    unlockPatrimoine() {},
    audio: {
      playGo() {},
      playFatMode() {},
      playFlame() {},
      playMeteor() {},
      playPickup() {},
      playBossAlert() {},
      playHit() {},
      playExplosion() {},
      playHurt() {},
      playSwitch() {},
      playSuper() {},
    },
    particles: {
      spawnShockwave() {},
      spawnHitSparks() {},
      spawnBigBanner() {},
      spawnFloatingText() {},
      spawnExplosion() {},
      spawnLandingDust() {},
      spawnPawDust() {},
    },
  };
}

// ── 1. Manifeste segments TAB-12..TAB-16 -> TAB-18 (sans doublon TAB-17) & planches Meio ──
{
  const level = createLevel1Reunion();
  assert.equal(level.width, 8160, 'Largeur totale attendue 8160 px (TAB-01..TAB-16 + TAB-18 sans doublon TAB-17)');
  assert.equal(
    level.segments.some((s) => s.id === 'TAB-17'),
    false,
    'Le doublon TAB-17 (19 Grand’Rue) ne doit plus apparaître avant la Bibliothèque'
  );
  const newIds = ['TAB-12', 'TAB-13', 'TAB-14', 'TAB-15', 'TAB-16', 'TAB-18'];
  newIds.forEach((id, idx) => {
    const seg = level.segments.find((s) => s.id === id);
    assert.ok(seg, `Segment ${id} manquant dans mulhouse-segments.json`);
    assert.equal(seg.worldX, 5280 + idx * 480, `worldX consécutif incorrect sur ${id}`);
    assert.equal(seg.width, 480);
    assert.equal(seg.height, 270);
    assert.equal(seg.floorY, 236);
    const fullPath = path.join(ROOT, 'public/assets/sprites/mulhouse', seg.file);
    assert.ok(fs.existsSync(fullPath), `PNG manquant : ${fullPath}`);
  });

  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/assets/sprites/manifest.json'), 'utf8')
  );
  assert.ok(fs.existsSync(path.join(ROOT, 'docs/references/meio-animations.jpg')), 'Référence Meio manquante');
  assert.ok(manifest.meio_sheet, 'meio_sheet manquant dans manifest.json');
  assert.equal(manifest.meio_sheet.src, 'assets/sprites/meio-sheet.png');
  assert.deepEqual(Object.keys(manifest.meio_sheet.states), ['walk', 'grab_book', 'cast_spell', 'idle', 'hurt']);
  assert.ok(fs.existsSync(path.join(ROOT, 'public/assets/sprites/meio-sheet.png')), 'meio-sheet.png manquant');
  const cutscene = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'src/data/cutscene-meio.json'), 'utf8')
  );
  assert.ok(cutscene.steps.length >= 6, 'cutscene-meio.json doit contenir la scène longue');
  assert.ok(cutscene.loreStages.length >= 4, 'cutscene-meio.json doit définir une succession de niveaux-légendes');
  console.log('✓ 1. Segments TAB-12..TAB-16 -> TAB-18 (sans doublon), meio-sheet.png (5 états) & cutscene-meio.json vérifiés');
}

// ── 2. Boss vaincu -> Dépose par Bob -> CITY_HORIZONTAL & départ propre de Bob ─
{
  const level = createLevel1Reunion();
  const game = createMockGame(level, 1); // Poppy actif
  const finale = new FinaleAct1AController(level);
  game.finale = finale;

  // Lance le boss au sommet puis le vainc
  finale.warpToStage('boss', game);
  assert.ok(game.boss && game.boss.isTimeBoss);
  game.boss.takeDamage(5000, game);
  assert.equal(game.boss.dying, true);
  for (let i = 0; i < 60; i++) {
    if (game.boss && game.boss.alive) game.boss.update(0.05, game);
  }

  assert.equal(finale.phase, 'bob_dropoff', 'La victoire sur le Time Boss doit lancer bob_dropoff (et non victory)');
  assert.equal(game.mode, 'playing', 'Le jeu doit continuer en mode playing après le Boss');
  assert.equal(game.player.activeIndex, 1, 'Le chat actif (Poppy) doit être conservé sur Bob');
  assert.equal(game.bob.verticalMode, false, 'Bob repasse en vue horizontale pour la dépose');
  assert.ok(game.enemies.length >= 6 && game.destructibles.length >= 5, 'Le tronçon Place Guillaume Tell -> Grand’Rue doit être peuplé');
  assert.ok(
    game.enemies.every((e) => e.x < 7680) && game.destructibles.every((d) => d.x < 7680),
    'Les ennemis et caisses Grand’Rue doivent tous rester avant le parvis de la Bibliothèque (7680)'
  );

  // Déroule la redescente continue des 5 étages de la cathédrale -> TAB-11 -> TAB-12 -> dépose délicate (~9.0 s)
  assert.equal(finale.isVerticalBackdropActive(), true, 'La redescente doit démarrer en décor vertical cathédrale (zéro coupure)');
  assert.equal(game.camera.x, 4800, 'La caméra doit démarrer au sommet du Temple (x = 4800)');
  assert.equal(finale.ascentProgress, 1);

  for (let i = 0; i < 40; i++) finale.update(0.05, game); // 2.00 s : descente le long des 5 étages
  assert.equal(finale.phase, 'bob_dropoff');
  assert.equal(finale.dropoffSubPhase, 'tower_descent');
  assert.equal(finale.isVerticalBackdropActive(), true);
  assert.ok(finale.ascentProgress > 0.1 && finale.ascentProgress < 0.9, 'La tour doit redescendre progressivement');
  assert.equal(game.bob.mounted, true);

  for (let i = 0; i < 44; i++) finale.update(0.05, game); // 4.20 s : fondu vers le parvis TAB-11
  assert.equal(finale.dropoffSubPhase, 'parvis_blend');
  assert.ok(finale.dropoffParvisBlend > 0.2);

  for (let i = 0; i < 28; i++) finale.update(0.05, game); // 5.60 s : traversée latérale TAB-11 -> TAB-12 + brume
  assert.equal(finale.dropoffSubPhase, 'horizontal_glide');
  assert.equal(finale.isVerticalBackdropActive(), false);
  assert.ok(game.camera.x > 4820 && game.camera.x < 5260, 'La caméra doit glisser en douceur de 4800 vers 5280');
  assert.ok(finale.dropoffSeamMistAlpha > 0.3, 'La brume crépusculaire doit adoucir le raccord TAB-11 -> TAB-12');

  for (let i = 0; i < 42; i++) finale.update(0.05, game); // 7.70 s : Bob posé sur Place Guillaume Tell, chat en dépose délicate
  assert.equal(finale.phase, 'bob_dropoff');
  assert.equal(finale.dropoffSubPhase, 'step_off');
  assert.equal(game.camera.x, 5280);
  assert.equal(game.bob.mounted, false, 'Bob doit avoir commencé la dépose délicate du chat');
  assert.equal(game.bob.droppingOff, true, 'Bob doit rester calme au sol pendant que le chat descend');

  for (let i = 0; i < 18; i++) finale.update(0.05, game); // 8.60 s : chat posé, Bob entame son envol gracieux
  assert.equal(finale.phase, 'bob_dropoff');
  assert.equal(finale.dropoffSubPhase, 'takeoff');
  assert.equal(game.player.y + game.player.h, level.groundY, 'Le chat doit être posé sur floorY avant l’envol de Bob');
  assert.equal(game.bob.leaving, true, 'Bob doit amorcer son envol d’au revoir en douceur');

  for (let i = 0; i < 12; i++) finale.update(0.05, game); // 9.20 s : fin de séquence, reprise contrôle joueur
  assert.equal(finale.phase, 'grand_rue_crossing', 'Après la dépose, la phase doit passer en grand_rue_crossing jouable');
  assert.equal(finale.cityMode, 'CITY_HORIZONTAL', 'Le mode horizontal CITY_HORIZONTAL doit être actif');
  assert.equal(finale.isBlockingGameplay(), false, 'Le joueur doit reprendre immédiatement le contrôle normal');
  assert.equal(game.bob.mounted, false, 'Bob doit avoir déposé le chat');
  assert.equal(game.bob.leaving, true, 'Bob doit continuer son envol hors de l’écran après la dépose');
  assert.equal(game.player.y + game.player.h, level.groundY, 'Le chat doit être posé exactement sur floorY');
  assert.ok(game.player.invulnTimer >= 1.5, 'Le chat doit recevoir une courte invincibilité à la dépose');
  assert.equal(game.camera.locked, false, 'La caméra doit être déverrouillée sur 5280..8160');

  // Bob quitte proprement l'écran sans jamais ré-embarquer le chat
  for (let i = 0; i < 80; i++) game.bob.updateParked(0.05, game);
  assert.equal(game.bob.alive, false, 'Bob doit quitter l’écran proprement');
  console.log('✓ 2. Boss vaincu -> Redescente cathédrale 5 étages -> TAB-11 -> TAB-12 -> Dépose délicate (~9.0 s) OK');
}

// ── 3. Scène longue Meio (WALK -> INTRO_IDLE -> GRAB_BOOK -> CAST_SPELL -> BOOK_DIVE -> LORE_STAGE) ─
{
  const level = createLevel1Reunion();
  const game = createMockGame(level, 2); // Coco actif
  const finale = new FinaleAct1AController(level);
  game.finale = finale;

  finale.warpToStage('grandrue', game);
  assert.equal(finale.phase, 'grand_rue_crossing');

  // Avance jusqu'au seuil de la Bibliothèque Grand'Rue (TAB-18, worldX = 7680)
  game.player.x = 7780;
  const blocked = finale.update(0.05, game);
  assert.equal(blocked, true);
  assert.equal(finale.phase, 'meio_finale');
  assert.equal(finale.meio.state, MEIO_STATES.WALK);

  const visited = new Set([finale.meio.state]);
  const visitedStepIds = new Set([finale.meio.getCurrentStep()?.id]);
  assert.equal(game.poe.visible, false, 'Poe ne doit pas apparaître pendant la scène Meio');
  for (let i = 0; i < 400; i++) {
    finale.update(0.05, game);
    game.poe.update(0.05, null);
    visited.add(finale.meio.state);
    const st = finale.meio.getCurrentStep();
    if (st) visitedStepIds.add(st.id);
    assert.equal(
      game.poe.visible,
      false,
      'Poe doit rester masqué en dehors des 3 phases de texte (Hôtel de Ville, Cathédrale, Bibliothèque)'
    );
    if (finale.meio.state === MEIO_STATES.LORE_STAGE) break;
  }

  assert.equal(game.poe.visible, false, 'Poe doit rester masqué en LORE_STAGE');

  for (const st of [
    MEIO_STATES.WALK,
    MEIO_STATES.INTRO_IDLE,
    MEIO_STATES.GRAB_BOOK,
    MEIO_STATES.CAST_SPELL,
    MEIO_STATES.BOOK_DIVE,
    MEIO_STATES.LORE_STAGE,
  ]) {
    assert.ok(visited.has(st), `État Meio manquant : ${st}`);
  }
  for (const sid of ['walk_in', 'meio_intro', 'poe_card_quips', 'grab_book_steal', 'skunk_protest', 'cast_spell_ink']) {
    assert.ok(visitedStepIds.has(sid), `Étape de scène longue manquante : ${sid}`);
  }
  assert.equal(finale.meio.isBlockingGameplay(), false, 'LORE_STAGE doit redonner le contrôle complet au joueur');
  assert.equal(game.chapterTransition?.active, true, 'La transition de chapitre doit être active');
  assert.equal(game.chapterTransition?.mode, 'LORE_STAGE');
  assert.equal(game.chapterTransition?.nextChapter, 'legendes-alsace', "nextChapter doit valoir 'legendes-alsace'");
  assert.equal(game.startTravelCalled, false, 'Aucune logique de voyage inter-ville (startTravel) ne doit être appelée');

  // Enchaînement vers la légende suivante (Légende I -> Légende II)
  assert.equal(finale.meio.loreStageIndex, 0);
  finale.meio.advanceLoreStage(game);
  assert.equal(finale.meio.state, MEIO_STATES.BOOK_DIVE);
  for (let i = 0; i < 30; i++) finale.update(0.05, game);
  assert.equal(finale.meio.state, MEIO_STATES.LORE_STAGE);
  assert.equal(finale.meio.loreStageIndex, 1);
  console.log('✓ 3. Scène longue Meio (WALK->IDLE->GRAB_BOOK->CAST_SPELL->BOOK_DIVE->LORE_STAGE + succession légendes, zéro startTravel) OK');
}

// ── 4. Skip propre & raccourcis debug directs (dropoff / grandrue / meio / lore) ─
{
  const level = createLevel1Reunion();
  const game = createMockGame(level, 0);
  const finale = new FinaleAct1AController(level);
  game.finale = finale;

  assert.equal(finale.warpToStage('dropoff', game), true);
  assert.equal(finale.phase, 'bob_dropoff');
  assert.equal(finale.skipBobDropOff(game), false, 'Le délai de grâce doit bloquer un skip involontaire');
  for (let i = 0; i < 8; i++) finale.update(0.05, game); // 0.40 s
  assert.equal(finale.skipBobDropOff(game), true, 'Le skip de la redescente cathédrale doit fonctionner');
  assert.equal(finale.phase, 'grand_rue_crossing');
  assert.equal(finale.isVerticalBackdropActive(), false);
  assert.equal(game.camera.x, 5280);
  assert.equal(game.player.y + game.player.h, level.groundY);

  assert.equal(finale.warpToStage('grandrue', game), true);
  assert.equal(finale.phase, 'grand_rue_crossing');
  assert.equal(game.camera.minX, 5280);

  assert.equal(finale.warpToStage('meio', game), true);
  assert.equal(finale.phase, 'meio_finale');
  assert.equal(finale.meio.state, MEIO_STATES.WALK);
  assert.equal(finale.meio.skipCutscene(game), true, 'Le skip de la scène longue doit fonctionner');
  assert.equal(finale.meio.state, MEIO_STATES.BOOK_DIVE);

  assert.equal(finale.warpToStage('lore', game), true);
  assert.equal(finale.phase, 'meio_finale');
  assert.equal(finale.meio.state, MEIO_STATES.BOOK_DIVE);
  for (let i = 0; i < 30; i++) finale.update(0.05, game);
  assert.equal(finale.meio.state, MEIO_STATES.LORE_STAGE);
  console.log('✓ 4. Skip cinématique & raccourcis debug directs (dropoff / grandrue / meio / lore) OK');
}

console.log('\n🎉 TOUS LES TESTS FINALE MULHOUSE (BOB DROP-OFF + GRAND’RUE + MEIO + LORE_STAGE) ONT RÉUSSI !');
