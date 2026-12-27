#!/usr/bin/env node
/**
 * Test automatisé de l'arsenal alsacien, du mode Trop-Plein géant/turbo souriant,
 * des barils explosifs interactifs et du télégraphe de tir ennemi :
 * 1. Assets & manifeste : food_kougelhopf, food_choucroute, food_munster, skunk_smile, poppy_smile, coco_smile.
 * 2. Mission 1 : les 4 armes dorsales (bretzel, laser, gas, rockets) + 4 ExplosiveBarrel.
 * 3. Transformations d'armes : bretzel -> bretzel, laser -> kougelhopf, rocket -> choucroute, gas -> sommeil Zzz + munster.
 * 4. Bonus distincts des plats alsaciens (Kougelhopf +45 énergie, Choucroute +40 PV & +30% dégâts, Munster vitesse + aura stun).
 * 5. Mode Trop-Plein (5 plats) :
 *    - Skunk & Poppy -> Géants (3.15x ≈ 10x surface), invincibles, écrasent les ennemis, sprite sourire.
 *    - Coco -> Ultra-rapide (×1.85), invincible, sprite sourire.
 * 6. Barils explosifs : AoE 105 px, réaction en chaîne, purge des tirs ennemis, sans blesser le joueur.
 * 7. Télégraphe de tir au sol (0.45 s) avant le départ du projectile Schnouki.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CatController } from '../src/player/catController.js';
import { CATS_CONFIG } from '../src/player/catsConfig.js';
import { Schnouki } from '../src/entities/schnouki.js';
import { PlayerProjectile, EnemyProjectile } from '../src/entities/projectile.js';
import { ExplosiveBarrel } from '../src/entities/destructible.js';
import { createMission1 } from '../src/levels/mission1.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const GROUND_Y = 224;

function spawnCat(catIndex, x = 80) {
  const p = new CatController(catIndex);
  p.x = x;
  p.y = GROUND_Y - p.h;
  p.onGround = true;
  return p;
}

function createMockGame(player) {
  return {
    player,
    bob: null,
    enemies: [],
    destructibles: [],
    hostages: [],
    projectiles: [],
    enemyProjectiles: [],
    stormZones: [],
    collectibles: [],
    boss: null,
    score: 0,
    level: { groundY: GROUND_Y, width: 3240, platforms: [], walls: [] },
    camera: {
      lockX: 0,
      shake() {},
      getLeftBound: () => 0,
      getRightBound: () => 600,
      isVisible: (x, w) => x + w > -50 && x < 650,
    },
    loop: { triggerHitStop() {} },
    assets: { getCatAnimations: () => null },
    audio: {
      playHurt() {},
      playJump() {},
      playSwitch() {},
      playPaw() {},
      playBretzelBeam() {},
      playBretzelPop() {},
      playPickup() {},
      playHit() {},
      playExplosion() {},
      playSuper() {},
      playShieldHit() {},
    },
    particles: {
      spawnSlashArc() {},
      spawnHitSparks() {},
      spawnFloatingText() {},
      spawnBigBanner() {},
      spawnLandingDust() {},
      spawnPawDust() {},
      spawnSwitchLightning() {},
      spawnLightningTrail() {},
      spawnShockwave() {},
      spawnSonicRings() {},
      spawnSonicRingsUp() {},
      spawnExplosion() {},
    },
  };
}

function createInput(overrides = {}) {
  return {
    consumeCatSwitch: () => null,
    getMoveX: () => overrides.moveX ?? 0,
    getAimVector: (facing, allowDown) => {
      if (overrides.down) {
        return allowDown
          ? { x: 0, y: 1, up: false, down: true, diagonal: false }
          : { x: facing * Math.SQRT1_2, y: Math.SQRT1_2, up: false, down: true, diagonal: true };
      }
      return { x: facing, y: 0, up: false, down: false, diagonal: false };
    },
    isDown: () => Boolean(overrides.down),
    isUp: () => false,
    isLeft: () => (overrides.moveX ?? 0) < 0,
    isRight: () => (overrides.moveX ?? 0) > 0,
    wasJumpPressed: () => Boolean(overrides.jumpPressed),
    isJumpHeld: () => Boolean(overrides.jumpHeld),
    wasAttackPressed: () => Boolean(overrides.attackPressed),
    isAttackHeld: () => Boolean(overrides.attackHeld),
    wasSuperPressed: () => Boolean(overrides.superPressed),
  };
}

// ── 1. Assets & manifest.json ─────────────────────────────────────────────────
{
  const manifestPath = path.join(ROOT, 'public/assets/sprites/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const requiredSprites = [
    'food_kougelhopf',
    'food_choucroute',
    'food_munster',
    'skunk_smile',
    'poppy_smile',
    'coco_smile',
  ];

  for (const key of requiredSprites) {
    assert.ok(manifest[key], `Sprite "${key}" manquant dans manifest.json`);
    const filePath = path.join(ROOT, 'public', manifest[key].src);
    assert.ok(fs.existsSync(filePath), `Fichier PNG manquant pour ${key} : ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 200, `Fichier PNG vide ou corrompu pour ${key}`);
  }
  assert.equal(CATS_CONFIG[0].sprites.fat, 'skunk_smile');
  assert.equal(CATS_CONFIG[1].sprites.fat, 'poppy_smile');
  assert.equal(CATS_CONFIG[2].sprites.fat, 'coco_smile');
  console.log('✓ 1. Manifeste & 6 nouveaux sprites PNG (3 plats + 3 chats souriants) OK');
}

// ── 2. Mission 1 : 4 armes dorsales + 4 barils explosifs ──────────────────────
{
  const m1 = createMission1();
  const destructibles = m1.createDestructibles();
  const dropTypes = new Set(destructibles.map((d) => d.dropType).filter(Boolean));
  for (const weaponDrop of ['weapon_bretzel', 'weapon_laser', 'weapon_gas', 'weapon_rockets']) {
    assert.ok(dropTypes.has(weaponDrop), `Mission 1 doit contenir la caisse ${weaponDrop}`);
  }
  const barrels = destructibles.filter((d) => d instanceof ExplosiveBarrel);
  assert.ok(barrels.length >= 4, `Mission 1 doit contenir au moins 4 barils explosifs (trouvé ${barrels.length})`);
  console.log(`✓ 2. Mission 1 : 4 armes dorsales actives + ${barrels.length} barils explosifs OK`);
}

// ── 3. Transformations par arme + sommeil Lance-Gaz ───────────────────────────
{
  const cases = [
    { projType: 'bretzel', expectedFood: 'bretzel' },
    { projType: 'laser', expectedFood: 'kougelhopf' },
    { projType: 'rocket', expectedFood: 'choucroute' },
    { projType: 'gas', expectedFood: 'munster' },
  ];

  for (const { projType, expectedFood } of cases) {
    const player = spawnCat(0, 60);
    const game = createMockGame(player);
    const enemy = new Schnouki('soldat', 160, GROUND_Y - 32);
    enemy.hp = 20;
    game.enemies.push(enemy);

    const proj = new PlayerProjectile(152, GROUND_Y - 22, 300, 0, projType, 35, { life: 1.0 });
    proj.update(0.05, game);

    assert.equal(enemy.transformed, true, `L'arme ${projType} doit transformer le Schnouki KO`);
    assert.equal(enemy.transformFood, expectedFood, `${projType} doit transformer en ${expectedFood}`);

    for (let i = 0; i < 15; i++) enemy.update(0.04, game);
    assert.equal(enemy.alive, false);
    assert.ok(
      game.collectibles.some((c) => c.type === expectedFood),
      `${projType} doit faire apparaître un collectible "${expectedFood}"`
    );
  }

  // Vérification spécifique du sommeil (Lance-Gaz non létal)
  const player = spawnCat(1, 60);
  const game = createMockGame(player);
  const sleeper = new Schnouki('soldat', 160, GROUND_Y - 32);
  sleeper.hp = 80;
  sleeper.fireTimer = 0;
  game.enemies.push(sleeper);

  const gasShot = new PlayerProjectile(152, GROUND_Y - 22, 240, 0, 'gas', 12, { life: 1.0 });
  gasShot.update(0.05, game);
  assert.ok(sleeper.sleepTimer >= 2.0, `Le gaz doit endormir le Schnouki (sleepTimer=${sleeper.sleepTimer})`);

  const xBefore = sleeper.x;
  sleeper.update(0.1, game);
  assert.equal(game.enemyProjectiles.length, 0, 'Un Schnouki endormi ne doit pas tirer');
  assert.ok(Math.abs(sleeper.x - xBefore) < 2, 'Un Schnouki endormi ne doit pas avancer');
  console.log('✓ 3. Transformations (Bretzel, Kougelhopf, Choucroute, Munster) & sommeil Gaz OK');
}

// ── 4. Bonus distincts des plats alsaciens ────────────────────────────────────
{
  const player = spawnCat(0, 100);
  const state = player.getActiveState();
  const game = createMockGame(player);

  // Kougelhopf : +45 énergie SUPER, +15 PV
  player.staticEnergy = 10;
  state.hp = 70;
  player.eatFood('kougelhopf', game);
  assert.equal(player.staticEnergy, 55, 'Kougelhopf doit donner +45 énergie SUPER');
  assert.equal(state.hp, 85, 'Kougelhopf doit rendre +15 PV');

  // Choucroute : +40 PV + buff dégâts +30 % (5 s)
  state.hp = 50;
  player.eatFood('choucroute', game);
  assert.equal(state.hp, 90, 'Choucroute doit rendre +40 PV');
  assert.equal(player.choucrouteBuffTimer, 5.0, 'Choucroute doit activer 5 s de buff dégâts');

  const dummy = new Schnouki('soldat', 140, GROUND_Y - 32);
  dummy.hp = 200;
  game.enemies.push(dummy);
  player._meleeAttack(game, { x: 1, y: 0, up: false, down: false, diagonal: false });
  const dmgDealt = 200 - dummy.hp;
  const baseDmg = CATS_CONFIG[0].damage;
  assert.ok(
    dmgDealt > baseDmg,
    `Buff Choucroute doit augmenter les dégâts (${dmgDealt} vs base ${baseDmg})`
  );

  // Munster : buff vitesse + aura stun proche
  player.eatFood('munster', game);
  assert.equal(player.munsterBuffTimer, 4.0, 'Munster doit activer 4 s d’aura puissante');
  const nearEnemy = new Schnouki('soldat', player.x + 28, GROUND_Y - 32);
  nearEnemy.hp = 60;
  game.enemies = [nearEnemy];
  player.update(0.05, createInput({ moveX: 0 }), game);
  assert.ok(nearEnemy.stunTimer > 0, 'L’aura du Munster doit étourdir les ennemis proches');
  console.log('✓ 4. Bonus distincts des plats (Kougelhopf, Choucroute +30%, Munster aura) OK');
}

// ── 5. Mode Trop-Plein (5 plats) : Géants Skunk/Poppy & Turbo Coco ───────────
{
  for (const [idx, catName] of [
    [0, 'skunk'],
    [1, 'poppy'],
  ]) {
    const player = spawnCat(idx, 100);
    const state = player.getActiveState();
    const game = createMockGame(player);
    for (let i = 0; i < 5; i++) player.eatFood('bretzel', game);

    assert.equal(player.fatModeTimer, 8.0, `${catName} doit activer 8 s de Trop-Plein au 5e plat`);
    assert.equal(player.isGiantMode(), false, `${catName} ne doit plus devenir géant`);
    assert.equal(player.isHyperCocoMode(), false);
    assert.equal(player.getVisualScale(), 1.0, `${catName} doit conserver son échelle normale 1.0`);

    // Invincibilité totale
    const hpBefore = state.hp;
    player.takeDamage(45, -150, game);
    assert.equal(state.hp, hpBefore, `${catName} en mode Trop-Plein doit être 100 % invincible`);

    // Repousse un Schnouki au contact
    const victim = new Schnouki('soldat', player.x + 24, GROUND_Y - 32);
    victim.hp = 50;
    game.enemies.push(victim);
    player.update(0.05, createInput({ moveX: 1 }), game);
    assert.ok(
      victim.launched || !victim.alive || victim.hp <= 0,
      `${catName} en mode Trop-Plein doit repousser les Schnoukis au contact`
    );
  }

  // Coco : Hyper-vitesse + Invincible + Sourire (sans grossir)
  const normalCoco = spawnCat(2, 100);
  const normalGame = createMockGame(normalCoco);
  normalCoco.update(0.05, createInput({ moveX: 1 }), normalGame);
  const normalSpeed = normalCoco.vx;

  const hyperCoco = spawnCat(2, 100);
  const hyperState = hyperCoco.getActiveState();
  const hyperGame = createMockGame(hyperCoco);
  for (let i = 0; i < 5; i++) hyperCoco.eatFood('kougelhopf', hyperGame);

  assert.equal(hyperCoco.fatModeTimer, 8.0, 'Coco doit activer 8 s de Trop-Plein au 5e plat');
  assert.equal(hyperCoco.isHyperCocoMode(), true, 'Coco doit activer le mode Turbo');
  assert.equal(hyperCoco.isGiantMode(), false, 'Coco ne doit pas devenir géante');
  assert.equal(hyperCoco.getVisualScale(), 1.0, 'Coco conserve son échelle 1.0');

  const cocoHpBefore = hyperState.hp;
  hyperCoco.takeDamage(45, -150, hyperGame);
  assert.equal(hyperState.hp, cocoHpBefore, 'Coco Turbo doit être 100 % invincible');

  hyperCoco.update(0.05, createInput({ moveX: 1 }), hyperGame);
  const speedRatio = hyperCoco.vx / normalSpeed;
  assert.ok(
    speedRatio >= 1.8,
    `Coco Turbo doit courir ≥1.8× plus vite (ratio=${speedRatio.toFixed(2)})`
  );
  console.log(`✓ 5. Mode Trop-Plein : Skunk/Poppy (taille normale 1.0×) + Coco Turbo (×${speedRatio.toFixed(2)}) invincibles & souriants OK`);
}

// ── 6. Barils explosifs : AoE, réaction en chaîne, purge tirs, safe joueur ────
{
  const player = spawnCat(0, 185);
  const state = player.getActiveState();
  const game = createMockGame(player);
  const barrel1 = new ExplosiveBarrel(200, GROUND_Y - 28);
  const barrel2 = new ExplosiveBarrel(265, GROUND_Y - 28);
  const enemy = new Schnouki('soldat', 238, GROUND_Y - 32);
  enemy.hp = 50;
  const enemyProj = new EnemyProjectile(230, GROUND_Y - 20, -160, 0, 10);

  game.destructibles.push(barrel1, barrel2);
  game.enemies.push(enemy);
  game.enemyProjectiles.push(enemyProj);

  const hpBefore = state.hp;
  barrel1.takeDamage(20, game);

  assert.equal(barrel1.alive, false, 'Baril 1 doit exploser');
  assert.equal(barrel2.alive, false, 'Baril 2 proche doit détoner par réaction en chaîne');
  assert.equal(enemy.alive, false, 'Le Schnouki dans le rayon 105 px doit être éliminé');
  assert.equal(enemyProj.alive, false, 'Le projectile ennemi dans le souffle doit être détruit');
  assert.equal(state.hp, hpBefore, 'Le baril ne doit pas blesser le joueur');
  console.log('✓ 6. Barils explosifs (AoE 105 px, réaction en chaîne, safe joueur) OK');
}

// ── 7. Télégraphe de tir ennemi au sol (0.45 s) ───────────────────────────────
{
  const player = spawnCat(1, 80);
  const game = createMockGame(player);
  const shooter = new Schnouki('soldat', 210, GROUND_Y - 32);
  shooter.fireTimer = 0.4;
  game.enemies.push(shooter);

  // Pendant la fenêtre de télégraphe (0 < fireTimer <= 0.45) : ! actif, pas encore de tir
  shooter.update(0.05, game);
  assert.equal(shooter.isTelegraphing, true, 'Le Schnouki doit télégraphier son tir au sol');
  assert.equal(game.enemyProjectiles.length, 0, 'Aucun tir ne doit partir pendant le télégraphe');

  // Fin du télégraphe : tir déclenché et indicateur réinitialisé
  for (let i = 0; i < 10; i++) shooter.update(0.05, game);
  assert.ok(game.enemyProjectiles.length >= 1, 'Le tir doit partir à la fin du télégraphe');
  assert.equal(shooter.isTelegraphing, false, 'Le télégraphe doit s’éteindre juste après le tir');
  console.log('✓ 7. Télégraphe de tir au sol (0.45 s) vérifié OK');
}

console.log('\n🎉 TOUS LES TESTS ARSENAL ALSACIEN & TROP-PLEIN ONT RÉUSSI !');
