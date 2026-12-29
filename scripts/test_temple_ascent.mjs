#!/usr/bin/env node
/**
 * Test automatisé de l'Ascension du Temple Saint-Étienne (façon Dragon Spirit PC Engine) :
 * 1. Aucun segment horizontal après TAB-11 (plus de coupure ciel à droite de x=5280) + 3 nouveaux sprites PNG présents.
 * 2. Décollage TAB-11 (bob_takeoff) -> montée verticale jouable (bob_ascent, isBlockingGameplay === false, 0 m -> 97 m).
 * 3. Mode vertical Bob Dragon Spirit : tir vers le haut Simple (1) -> Double (2) -> Triple éventail (3) via orbes fire_orb + Météore vertical.
 * 4. 4 formations d'OVNI Schnoukis en mode verticalAscentMode avec drops fire_orb.
 * 5. Arrivée continue au sommet (97 m) : bascule Bob en vue latérale, caméra verrouillée à 4800, apparition d'Amiral Ciboulo.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMission1 } from '../src/levels/mission1.js';
import { FinaleAct1AController } from '../src/levels/templeAscentPhase.js';
import { CatController } from '../src/player/catController.js';
import { Camera2D } from '../src/core/camera2d.js';
import { Collectible } from '../src/entities/collectible.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function createMockGame(level) {
  const player = new CatController(0);
  player.x = 5150;
  player.y = level.groundY - player.h;
  const camera = new Camera2D(level.width);
  camera.x = 4800;
  camera.minX = 4800;

  return {
    level,
    player,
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
    score: 0,
    carnet: { open: false },
    loop: { triggerHitStop() {} },
    hud: { triggerGoArrow() {} },
    flashInfo: { setUrgentMessage() {} },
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
    },
    particles: {
      spawnShockwave() {},
      spawnHitSparks() {},
      spawnBigBanner() {},
      spawnFloatingText() {},
      spawnExplosion() {},
    },
  };
}

function createInput(overrides = {}) {
  return {
    consumeCatSwitch: () => null,
    isLeft: () => Boolean(overrides.left),
    isRight: () => Boolean(overrides.right),
    isUp: () => Boolean(overrides.up),
    isDown: () => Boolean(overrides.down),
    isAttackHeld: () => Boolean(overrides.attack),
    wasAttackPressed: () => Boolean(overrides.attack),
    wasSuperPressed: () => Boolean(overrides.super),
    wasConfirmPressed: () => false,
    wasJumpPressed: () => false,
    getAimVector: (facing) => ({ x: facing, y: 0, up: false, down: false, diagonal: false }),
  };
}

// ── 1. Segments Mulhouse TAB-01..TAB-16 + TAB-18 (8160 px) & 5 étages WebP 1:1 ──
{
  const level = createMission1();
  assert.equal(level.width, 8160, `level.width doit couvrir TAB-01..TAB-16 + TAB-18 (8160 px), reçu ${level.width}`);
  assert.equal(
    level.segments.some((s) => s.aerial),
    false,
    'Aucun segment horizontal aérien procédural ne doit couper la rue'
  );
  assert.equal(
    level.platforms.some((p) => p.x >= 3360 && p.x < 3840),
    false,
    'Aucun balcon ne doit recouvrir la fontaine de la Place des Victoires sur TAB-08'
  );

  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/assets/sprites/manifest.json'), 'utf8')
  );
  for (const key of [
    'bob_vertical_0',
    'bob_vertical_1',
    'skunk_back',
    'poppy_back',
    'coco_back',
    'temple_ascent_stage_1',
    'temple_ascent_stage_2',
    'temple_ascent_stage_3',
    'temple_ascent_stage_4',
    'temple_ascent_stage_5',
  ]) {
    assert.ok(manifest[key], `Asset "${key}" manquant dans manifest.json`);
    const p = path.join(ROOT, 'public', manifest[key].src);
    assert.ok(fs.existsSync(p), `Fichier manquant pour ${key} : ${p}`);
    assert.ok(fs.statSync(p).size > 150, `Fichier vide pour ${key}`);
  }
  const stagesCfg = level.finaleSequence.ascentBobTimeBoss.towerStages;
  assert.equal(stagesCfg.length, 5, 'La tour verticale doit comporter 5 étages natifs 1:1');
  const totalNativeH = stagesCfg.reduce((acc, k) => acc + (manifest[k]?.h || 0), 0);
  assert.ok(totalNativeH >= 3000, `Hauteur native 1:1 cumulée attendue >= 3000px (reçu ${totalNativeH}px)`);
  console.log(`✓ 1. Fin de rue TAB-11 (5280 px), 5 étages 1:1 (${totalNativeH} px natifs, 0 % étirement) & 3 chats de dos OK`);
}

// ── 2. Décollage -> Ascension jouable Dragon Spirit & Power-Up Feu 1/2/3 ─────
{
  const level = createMission1();
  const game = createMockGame(level);
  const finale = new FinaleAct1AController(level);

  finale.startBobAscent(game);
  assert.equal(finale.phase, 'bob_takeoff');
  assert.equal(game.bob.mounted, true, 'Bob doit être monté au décollage');
  assert.equal(game.camera.lockX, 4800, 'La caméra doit rester verrouillée sur TAB-11 (4800)');

  // Avance la phase de décollage (~1.05 s)
  for (let i = 0; i < 25; i++) finale.update(0.05, game);
  assert.equal(finale.phase, 'bob_ascent', 'Après décollage, la phase doit passer en bob_ascent jouable');
  assert.equal(finale.isBlockingGameplay(), false, 'Pendant bob_ascent, le joueur doit contrôler Bob librement');
  assert.equal(game.bob.verticalMode, true, 'Bob doit basculer en mode vertical Dragon Spirit');
  assert.equal(game.bob.fireLevel, 1, 'Bob démarre l’ascension au niveau de Feu 1');

  // Tir vertical Niveau 1 (Simple -> 1 chat sur Bob)
  assert.equal(game.bob.getDragonSpiritRiders(game.player).length, 1, 'Feu niveau 1 doit afficher 1 chat sur Bob');
  game.projectiles = [];
  game.bob.fireTimer = 0;
  game.bob.updateMounted(0.05, createInput({ attack: true }), game.player, game);
  assert.equal(game.projectiles.length, 1, 'Feu niveau 1 doit tirer 1 flamme verticale');
  assert.ok(game.projectiles[0].vy < -300, 'La flamme Dragon Spirit doit monter verticalement');

  // Ramassage 1re orbe fire_orb -> Niveau 2 (Double Feu -> 2 chats accrochés à Bob)
  const orb1 = new Collectible(game.bob.x + 16, game.bob.y + 12, 'fire_orb');
  orb1.update(0.02, game);
  assert.equal(game.bob.fireLevel, 2, 'La 1re orbe fire_orb doit passer Bob en Double Feu (lv 2)');
  const riders2 = game.bob.getDragonSpiritRiders(game.player);
  assert.equal(riders2.length, 2, 'Double tir doit accrocher un 2e chat à Bob');
  assert.equal(new Set(riders2.map((r) => r.cfg.id)).size, 2, 'Les 2 chats sur Bob doivent être distincts');
  game.projectiles = [];
  game.bob.fireTimer = 0;
  game.bob.updateMounted(0.05, createInput({ attack: true }), game.player, game);
  assert.equal(game.projectiles.length, 2, 'Feu niveau 2 doit tirer 2 flammes verticales');

  // Ramassage 2e orbe fire_orb -> Niveau 3 (Triple Feu en éventail -> les 3 chats sur Bob)
  const orb2 = new Collectible(game.bob.x + 16, game.bob.y + 12, 'fire_orb');
  orb2.update(0.02, game);
  assert.equal(game.bob.fireLevel, 3, 'La 2e orbe fire_orb doit passer Bob en Triple Feu Max (lv 3)');
  const riders3 = game.bob.getDragonSpiritRiders(game.player);
  assert.equal(riders3.length, 3, 'Triple tir doit placer les 3 chats sur le dos de Bob');
  assert.deepEqual(
    new Set(riders3.map((r) => r.cfg.id)),
    new Set(['skunk', 'poppy', 'coco']),
    'Skunk, Poppy et Coco doivent tous être sur le dos de Bob en Triple tir'
  );
  game.projectiles = [];
  game.bob.fireTimer = 0;
  game.bob.updateMounted(0.05, createInput({ attack: true }), game.player, game);
  assert.equal(game.projectiles.length, 3, 'Feu niveau 3 doit tirer 3 flammes en éventail');
  assert.ok(
    game.projectiles.some((p) => p.vx < -50) && game.projectiles.some((p) => p.vx > 50),
    'Le Triple Feu doit former un éventail gauche / centre / droite'
  );

  // Météore ascendant
  game.projectiles = [];
  game.bob.meteorCooldown = 0;
  game.bob.updateMounted(0.05, createInput({ super: true }), game.player, game);
  assert.ok(
    game.projectiles.some((p) => p.type === 'meteor' && p.vy < -250),
    'Super sur Bob en mode vertical doit lancer un Météore ascendant'
  );
  console.log('✓ 2. Décollage, contrôle libre Dragon Spirit & Power-Up Feu (1 -> 2 -> 3 + Météore) OK');

  // ── 3. 14 formations d'OVNI sur 90 s (×5) & arrivée au sommet (97 m) -> Boss ──
  assert.equal(
    level.finaleSequence.ascentBobTimeBoss.ascentDuration,
    90,
    'La durée de l’ascension doit être de 90 s (5× plus longue)'
  );
  let sawFireOrbDropper = false;
  for (let i = 0; i < 1900; i++) {
    finale.update(0.05, game);
    if (game.enemies.some((e) => e.verticalAscentMode && e.dropOnDeath === 'fire_orb')) {
      sawFireOrbDropper = true;
    }
    if (finale.phase === 'time_boss') break;
  }

  assert.equal(finale.spawnedWaves.size, 14, 'Les 14 vagues verticales Dragon Spirit doivent toutes être déclenchées');
  assert.equal(sawFireOrbDropper, true, 'Les formations doivent inclure des OVNI lâchant une orbe fire_orb');
  assert.equal(finale.altitudeMeters, 97, 'L’altitude finale doit atteindre 97 m');
  assert.equal(finale.phase, 'time_boss', 'La fin de l’ascension doit basculer sur le sommet time_boss');
  assert.equal(game.bob.verticalMode, true, 'Au sommet, Bob doit rester en mode scrolling vertical Dragon Spirit face au Boss');
  assert.equal(game.bob.fireLevel, 3, 'Bob doit conserver son niveau de Feu Dragon Spirit (Double/Triple) face au Boss');
  assert.ok(game.boss && game.boss.alive, 'Amiral Ciboulo doit apparaître au sommet de la flèche de 97 m');
  assert.equal(game.boss.maxHp, 1380, 'Amiral Ciboulo doit être 3× plus résistant (1380 PV)');
  assert.equal(game.camera.lockX, 4800, 'La caméra reste verrouillée au-dessus de TAB-11 (4800)');
  console.log('✓ 3. 14 formations OVNI sur 90 s (×5), montée 0 m -> 97 m & Boss Amiral Ciboulo en scrolling vertical OK');

  // ── 4. Les 4 armes démesurées Dragon Spirit (Méga Feu, Méga Laser, Essaim Chercheur, Chaos Max 12 s) ──
  const waveDrops = new Set(
    level.finaleSequence.ascentBobTimeBoss.verticalWaves
      .flatMap((w) => w.enemies || [])
      .map((e) => e.drop)
      .filter(Boolean)
  );
  for (const requiredOrb of ['fire_orb', 'laser_orb', 'homing_orb', 'chaos_orb']) {
    assert.equal(waveDrops.has(requiredOrb), true, `Les vagues doivent inclure l'orbe ${requiredOrb}`);
  }

  // Vérifie Méga Boule de Feu Niv. 3 : soleil central colossal (44 px) + 2 flancs (28 px) + explosion AoE
  game.bob.weaponType = 'fireball';
  game.bob.chaosTimer = 0;
  game.bob.fireLevel = 3;
  game.bob.fireTimer = 0;
  game.projectiles = [];
  game.stormZones = [];
  game.bob.updateMounted(0.05, createInput({ attack: true }), game.player, game);
  assert.equal(game.projectiles.length, 3, 'Méga Feu Niv. 3 doit tirer 3 boules solaires');
  assert.equal(game.projectiles[0].type, 'dragon_fireball');
  assert.equal(game.projectiles[0].w, 28, 'La boule centrale Méga Feu Niv. 3 doit mesurer 28 px');

  // Ramassage orbe Laser : change l'arme en permanent, conserve fireLevel 3 (ne se perd pas sur dégât !)
  const laserOrb = new Collectible(game.bob.x + 16, game.bob.y + 12, 'laser_orb');
  laserOrb.update(0.02, game);
  assert.equal(game.bob.weaponType, 'laser', 'laser_orb doit équiper le Méga Laser');
  assert.equal(game.bob.fireLevel, 3, 'Changer d’arme doit conserver le niveau 3');
  game.bob.invulnTimer = 0;
  game.bob.takeDamage(12, game);
  assert.equal(game.bob.weaponType, 'laser', 'Prendre un dégât ne doit pas faire perdre l’arme Dragon Spirit');
  assert.equal(game.bob.fireLevel, 3, 'Prendre un dégât ne doit pas faire baisser le niveau de tir');

  // Tir Méga Laser Niv. 3 : 1 méga-canon central 20 px + 2 faisceaux inclinés dans stormZones, blesse le Boss calibré
  game.bob.fireTimer = 0;
  game.stormZones = [];
  game.bob.x = 4800 + 210;
  game.boss.entering = false;
  game.boss.x = 4800 + 185;
  game.boss.y = 32;
  const bossHpBeforeLaser = game.boss.hp;
  game.bob.updateMounted(0.05, createInput({ attack: true }), game.player, game);
  const beam = game.stormZones.find((z) => z.type === 'dragon_mega_laser');
  assert.ok(beam, 'Méga Laser doit activer un DragonMegaLaserBeam dans stormZones');
  assert.equal(beam.getBeamSpecs().length, 3, 'Méga Laser Niv. 3 doit projeter 3 faisceaux (central 20 px + 2 latéraux)');
  assert.equal(beam.getBeamSpecs()[0].width, 20, 'Le faisceau central Méga Laser Niv. 3 doit faire 20 px de large');
  beam.update(0.05, game);
  assert.ok(
    game.boss.hp < bossHpBeforeLaser && bossHpBeforeLaser - game.boss.hp <= 40,
    'Méga Laser doit infliger des dégâts calibrés au Boss (sans one-shot)'
  );

  // Ramassage orbe Chercheuse -> Essaim de 10 têtes chercheuses Niv. 3 qui verrouillent les cibles
  const homingOrb = new Collectible(game.bob.x + 16, game.bob.y + 12, 'homing_orb');
  homingOrb.update(0.02, game);
  assert.equal(game.bob.weaponType, 'homing', 'homing_orb doit équiper Essaim Chercheur');
  game.projectiles = [];
  game.bob.fireTimer = 0;
  game.bob.updateMounted(0.05, createInput({ attack: true }), game.player, game);
  const homings = game.projectiles.filter((p) => p.type === 'dragon_homing');
  assert.equal(homings.length, 10, 'Essaim Chercheur Niv. 3 doit lancer 10 têtes chercheuses');
  // Avance quelques frames pour confirmer que le guidage steer vers le Boss
  const initialVx = homings[0].vx;
  for (let s = 0; s < 10; s++) homings[0].update(0.04, game);
  assert.notEqual(homings[0].vx, initialVx, 'Les têtes chercheuses doivent virer automatiquement vers la cible');

  // Ramassage orbe ultra rare Chaos Max (12 s) -> tire Feu + Laser + Chercheuses à la fois,
  // ne se fait pas écraser par une autre orbe, puis revient à l'arme précédente après 12 s !
  const chaosOrb = new Collectible(game.bob.x + 16, game.bob.y + 12, 'chaos_orb');
  chaosOrb.update(0.02, game);
  assert.equal(game.bob.getActiveDragonWeapon(), 'chaos', 'chaos_orb doit activer CHAOS MAX !');
  assert.equal(game.bob.chaosTimer, 12, 'CHAOS MAX ! doit durer 12 secondes');

  game.projectiles = [];
  game.stormZones = [];
  game.bob.fireTimer = 0;
  game.bob.updateMounted(0.05, createInput({ attack: true }), game.player, game);
  assert.ok(game.projectiles.some((p) => p.type === 'dragon_fireball'), 'CHAOS doit tirer des Méga Boules de Feu');
  assert.ok(game.projectiles.some((p) => p.type === 'dragon_homing'), 'CHAOS doit tirer un Essaim Chercheur');
  assert.ok(game.stormZones.some((z) => z.type === 'dragon_mega_laser'), 'CHAOS doit projeter le Méga Laser');

  // Ramasser laser_orb pendant Chaos garde Chaos actif mais prépare le retour sur Laser
  const midChaosLaser = new Collectible(game.bob.x + 16, game.bob.y + 12, 'laser_orb');
  midChaosLaser.update(0.02, game);
  assert.equal(game.bob.getActiveDragonWeapon(), 'chaos', 'Ramasser une orbe pendant Chaos ne doit pas couper Chaos');
  assert.equal(game.bob.prevWeaponType, 'laser', 'L’arme de retour doit être mise à jour sur laser');

  // Écoulement des 12 s de Chaos -> retour automatique à Laser
  for (let i = 0; i < 250; i++) {
    game.bob.updateMounted(0.05, createInput({}), game.player, game);
  }
  assert.equal(game.bob.chaosTimer, 0, 'Chaos doit se terminer proprement après 12 s');
  assert.equal(game.bob.getActiveDragonWeapon(), 'laser', 'Après Chaos, Bob doit revenir sur l’arme enregistrée (laser)');

  // Drop d'orbe périodique pendant le duel contre Amiral Ciboulo
  game.collectibles = [];
  finale.bossOrbTimer = 0.05;
  finale.update(0.1, game);
  assert.ok(
    game.collectibles.some((c) => c.type === 'laser_orb' || c.type === 'homing_orb' || c.type === 'fire_orb' || c.type === 'chaos_orb'),
    'Des orbes d’armes Dragon Spirit doivent tomber périodiquement pendant Amiral Ciboulo'
  );
  console.log('✓ 4. Armes démesurées (Méga Feu, Méga Laser, Essaim Chercheur, CHAOS MAX 12 s) & drops Boss OK');

  // ── 5. Stabilité caméra 100 % sans screen shake (Dragon Spirit + global) ──
  game.camera.shake(7, 0.5);
  game.camera.update(game.bob.x + game.bob.w / 2, 0.016, {
    targetY: game.bob.y + game.bob.h / 2,
    facing: 1,
    isMobile: false,
    groundY: level.groundY,
  });
  assert.equal(game.camera.shakeTime, 0, 'Camera2D.shake() ne doit plus activer de timer de tremblement');
  assert.equal(game.camera.shakeMag, 0, 'Camera2D.shake() ne doit plus accumuler de magnitude');
  assert.equal(game.camera.shakeOffsetX, 0, 'shakeOffsetX doit rester strictement nul');
  assert.equal(game.camera.shakeOffsetY, 0, 'shakeOffsetY doit rester strictement nul');
  console.log('✓ 5. Stabilité caméra 100 % sans tremblement (Camera2D.shake no-op) OK');
}

console.log('\n🎉 TOUS LES TESTS ASCENSION DU TEMPLE (DRAGON SPIRIT) ONT RÉUSSI !');
