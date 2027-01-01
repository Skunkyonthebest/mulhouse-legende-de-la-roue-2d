#!/usr/bin/env node
/**
 * Test automatisé des pouvoirs radicalement distincts des 3 héros (Skunk, Poppy, Coco) :
 * - Skunk : onde sismique perforante + anti-tirs, peau épaisse (-25 %), plongeon sismique, BAWAAAWWW + armure dorée 3 s, Tag-In onde.
 * - Poppy : éclair en chaîne + micro-stun qui fige l'ennemi, Charge Super ×2, Orage de Mulhouse persistant même après switch, Tag-In EMP.
 * - Coco  : triple rafale 3 griffes en éventail, double-saut aérien exclusif, Quart d'heure de folie (4 s + 2 clones), Tag-In dash.
 */

import assert from 'node:assert/strict';
import { CatController } from '../src/player/catController.js';
import { Schnouki } from '../src/entities/schnouki.js';
import { EnemyProjectile } from '../src/entities/projectile.js';
import { triggerCatSuper } from '../src/player/supers.js';
import { SuperCutInBanner } from '../src/ui/superCutIn.js';

const GROUND_Y = 232;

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
    superCutIn: new SuperCutInBanner(),
    lastHitStop: 0,
    level: { groundY: GROUND_Y, width: 3240, platforms: [], walls: [] },
    camera: {
      lockX: 0,
      shake() {},
      getLeftBound: () => 0,
      getRightBound: () => 480,
      isVisible: (x, w) => x + w > 0 && x < 480,
    },
    loop: {
      triggerHitStop(d) {
        this._last = d;
      },
    },
    assets: { getCatAnimations: () => null },
    audio: {
      playHurt() {},
      playJump() {},
      playSwitch() {},
      playPaw() {},
      playBretzelBeam() {},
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
    getMoveX: () => (typeof overrides.moveX === 'number' ? overrides.moveX : 0),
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
    isLeft: () => (overrides.moveX || 0) < 0,
    isRight: () => (overrides.moveX || 0) > 0,
    wasJumpPressed: () => Boolean(overrides.jumpPressed),
    isJumpHeld: () => Boolean(overrides.jumpHeld),
    wasAttackPressed: () => Boolean(overrides.attackPressed),
    isAttackHeld: () => Boolean(overrides.attackHeld),
    wasSuperPressed: () => Boolean(overrides.superPressed),
  };
}

// =========================================================================
// 1. SKUNK : Onde sismique perforante anti-tirs, peau épaisse, plongeon, Armure Or & Tag-In
// =========================================================================
{
  const skunk = new CatController(0);
  const game = createMockGame(skunk);
  skunk.x = 60;
  skunk.y = GROUND_Y - skunk.h;
  skunk.onGround = true;
  skunk.facing = 1;
  skunk.aimX = 1;
  skunk.aimY = 0;

  // 1a. Onde sismique perforante qui traverse 2 ennemis ET détruit un tir ennemi
  const e1 = new Schnouki('soldat', 230, GROUND_Y - 32);
  const e2 = new Schnouki('soldat', 270, GROUND_Y - 32);
  const ep = new EnemyProjectile(210, GROUND_Y - 24, -140, 0, 'bubble', 12);
  game.enemies = [e1, e2];
  game.enemyProjectiles = [ep];

  skunk._meleeAttack(game);
  assert.equal(game.projectiles.length, 1);
  assert.equal(game.projectiles[0].type, 'skunk_seismic');
  assert.equal(game.projectiles[0].pierce, true);

  for (let i = 0; i < 60; i++) {
    for (const p of game.projectiles) if (p.alive) p.update(1 / 60, game);
  }
  assert.equal(ep.alive, false, "L'onde sismique de Skunk doit détruire les tirs ennemis");
  assert.ok(e1.hp < e1.maxHp && e2.hp < e2.maxHp, "L'onde sismique doit perforer plusieurs ennemis");

  // 1b. Passif Peau épaisse (-25 % dégâts ancré au sol)
  const hpBefore = skunk.getActiveState().hp;
  skunk.vx = 0;
  skunk.invulnTimer = 0;
  skunk.takeDamage(20, -100, game);
  assert.equal(hpBefore - skunk.getActiveState().hp, 15, 'Peau épaisse de Skunk doit réduire 20 -> 15');

  // 1c. Plongeon sismique aérien (en l'air + Bas + ATK sans cible immédiate -> onde à l'atterrissage)
  skunk.x = 120;
  skunk.y = 80;
  skunk.onGround = false;
  skunk.vy = 0;
  skunk.attackCooldown = 0;
  const groundEnemy = new Schnouki('soldat', 175, GROUND_Y - 32);
  game.enemies = [groundEnemy];
  skunk.update(1 / 60, createInput({ down: true, attackPressed: true }), game);
  assert.equal(skunk.seismicSlam, true, 'Skunk doit entrer en Plongeon sismique en l’air + Bas + ATK');

  for (let i = 0; i < 45; i++) {
    skunk.update(1 / 60, createInput({ down: false }), game);
    if (skunk.onGround) break;
  }
  assert.equal(skunk.onGround, true);
  assert.equal(skunk.seismicSlam, false);
  assert.ok(groundEnemy.hp < groundEnemy.maxHp, "L'atterrissage du Plongeon sismique doit frapper autour de Skunk");

  // 1d. Super BAWAWWW ! : efface tous les tirs ennemis + 30 s d'armure dorée invulnérable (Overdrive)
  const ep2 = new EnemyProjectile(300, GROUND_Y - 24, -140, 0, 'bubble', 12);
  game.enemyProjectiles = [ep2];
  triggerCatSuper(skunk, game);
  assert.equal(ep2.alive, false, 'BAWAWWW ! doit effacer les projectiles ennemis');
  assert.equal(skunk.goldenArmorTimer, 30.0, 'BAWAWWW ! doit activer 30 s d’armure dorée');
  const hpArmor = skunk.getActiveState().hp;
  skunk.invulnTimer = 0;
  skunk.takeDamage(40, -150, game);
  assert.equal(skunk.getActiveState().hp, hpArmor, 'Armure dorée doit bloquer 100 % des dégâts');
}

// =========================================================================
// 2. POPPY : Éclair en chaîne + stun, Super ×2, Dash Éclair + 30 s Mode Foudre & Tag-In EMP
// =========================================================================
{
  const poppy = new CatController(1);
  const game = createMockGame(poppy);
  poppy.x = 60;
  poppy.y = GROUND_Y - poppy.h;
  poppy.onGround = true;
  poppy.facing = 1;
  poppy.aimX = 1;
  poppy.aimY = 0;

  // 2a. Passif Charge statique ×2
  poppy.staticEnergy = 0;
  poppy.addEnergy(10);
  assert.equal(poppy.staticEnergy, 20, 'Poppy doit charger le Super 2× plus vite');

  // 2b. Éclair en chaîne qui rebondit sur 2 ennemis proches + applique micro-stun
  const p1 = new Schnouki('soldat', 220, GROUND_Y - 32);
  const p2 = new Schnouki('soldat', 260, GROUND_Y - 32);
  const p3 = new Schnouki('soldat', 300, GROUND_Y - 32);
  p1.fireTimer = 0;
  game.enemies = [p1, p2, p3];

  poppy._meleeAttack(game);
  assert.equal(game.projectiles.length, 1);
  assert.equal(game.projectiles[0].type, 'poppy_chain');

  for (let i = 0; i < 45; i++) {
    for (const p of game.projectiles) if (p.alive) p.update(1 / 60, game);
  }
  assert.ok(p1.hp < p1.maxHp && p2.hp < p2.maxHp && p3.hp < p3.maxHp, 'Éclair en chaîne doit toucher 3 ennemis');
  assert.ok(p1.stunTimer > 0 && p2.stunTimer > 0, 'Éclair en chaîne doit étourdir les ennemis');

  // Un ennemi étourdi ne doit PAS tirer
  game.enemyProjectiles = [];
  p1.fireTimer = 0;
  p1.update(1 / 60, game);
  assert.equal(game.enemyProjectiles.length, 0, 'Un ennemi étourdi ne doit pas tirer');

  // 2c. Super PATOUNE ! : patounage 1,1 s sur coussin + onde de cœurs qui attendrit les Schnoukis & Boss + 30 s Mode Patoune !
  poppy.x = 220;
  poppy.y = GROUND_Y - poppy.h;
  poppy.facing = 1;
  poppy.invulnTimer = 0;

  const behindEnemy = new Schnouki('soldat', 70, GROUND_Y - 32);
  const heavyEnemy = new Schnouki('lourd', 320, GROUND_Y - 40);
  const flyingEnemy = new Schnouki('volant', 390, 92);
  const offscreenEnemy = new Schnouki('soldat', 760, GROUND_Y - 32);
  const visibleShot = new EnemyProjectile(290, GROUND_Y - 24, -140, 0, 'bubble', 12);
  const visibleCrate = {
    x: 180,
    y: GROUND_Y - 32,
    w: 28,
    h: 32,
    alive: true,
    hp: 20,
    takeDamage(dmg) {
      this.hp -= dmg;
      if (this.hp <= 0) this.alive = false;
    },
  };
  let bossCharmCalled = false;
  const mockBoss = {
    x: 350,
    y: 110,
    w: 64,
    h: 64,
    alive: true,
    dying: false,
    hp: 500,
    getHitbox() {
      return { x: this.x, y: this.y, w: this.w, h: this.h };
    },
    takeDamage(dmg) {
      this.hp -= dmg;
    },
    applyCharm(_dur, dmg, gRef) {
      bossCharmCalled = true;
      this.takeDamage(dmg);
      gRef.collectibles.push({ type: 'bretzel' }, { type: 'bretzel' });
    },
  };

  game.enemies = [behindEnemy, heavyEnemy, flyingEnemy, offscreenEnemy];
  game.enemyProjectiles = [visibleShot];
  game.destructibles = [visibleCrate];
  game.collectibles = [];
  game.boss = mockBoss;
  game.stormZones = [];
  game.score = 0;

  triggerCatSuper(poppy, game);
  const poppyPatoune = game.stormZones.find((z) => z.type === 'poppy_patoune');
  const poppyOverdrive = game.stormZones.find((z) => z.type === 'super_overdrive');
  assert.ok(poppyPatoune, 'Poppy doit lancer son Super PATOUNE !');
  assert.ok(poppyOverdrive && poppyOverdrive.life === 30, 'Poppy doit activer 30 s de Mode Patoune Overdrive !');

  // Simuler 1,15 s de patounage (~70 frames)
  for (let i = 0; i < 70; i++) {
    for (const sz of game.stormZones) if (sz.alive) sz.update(1 / 60, game);
  }
  assert.equal(poppyPatoune.alive, false, 'La pose de patounage doit se terminer après ~1,1 s');
  assert.equal(poppyOverdrive.alive, true, 'Le Mode Patoune 30 s doit rester actif ensuite');
  assert.equal(visibleShot.alive, false, 'L’onde de patounage doit effacer les tirs ennemis');
  assert.equal(behindEnemy.charmed, true, 'Schnouki derrière Poppy doit être attendri');
  assert.equal(heavyEnemy.charmed, true, 'Schnouki lourd visible doit être attendri');
  assert.equal(flyingEnemy.charmed, true, 'Schnouki volant visible doit être attendri');
  assert.equal(offscreenEnemy.charmed, false, 'Ennemi hors écran ne doit pas être touché');
  assert.equal(visibleCrate.alive, false, 'Caisse / pylône proche doit être brisé');
  assert.equal(bossCharmCalled, true, 'Le Boss doit être attendri par le Patounage');
  assert.ok(mockBoss.hp < 500 && mockBoss.hp > 0, 'Le Boss doit subir des dégâts d’émotion sans one-shot');
  assert.ok(game.collectibles.filter((c) => c.type === 'bretzel').length >= 2, 'Le Boss attendri doit lâcher 2 bretzels');
  assert.ok(poppy.invulnTimer >= 0.3, 'Poppy doit rester invincible pendant le Mode Patoune');

  // Les cœurs d'un Schnouki attendri effacent les tirs ennemis proches !
  const nearHeartShot = new EnemyProjectile(heavyEnemy.x + 12, heavyEnemy.y + 12, -120, 0, 'bubble', 12);
  game.enemyProjectiles = [nearHeartShot];
  heavyEnemy.update(1 / 60, game);
  assert.equal(nearHeartShot.alive, false, 'Les cœurs autour d’un Schnouki attendri doivent effacer les tirs ennemis');

  // Après la danse joyeuse (~2,2 s + 0,55 s de départ), les Schnoukis attendris s'en vont en souriant en laissant un bretzel
  const pretzelsBefore = game.collectibles.length;
  for (let i = 0; i < 190; i++) {
    for (const e of [behindEnemy, heavyEnemy, flyingEnemy]) {
      if (e.alive) e.update(1 / 60, game);
    }
  }
  assert.equal(behindEnemy.alive, false, 'Schnouki attendri doit repartir proprement (débloque les arènes)');
  assert.equal(heavyEnemy.alive, false, 'Schnouki lourd attendri doit repartir proprement');
  assert.equal(flyingEnemy.alive, false, 'Schnouki volant attendri doit repartir proprement');
  assert.equal(
    game.collectibles.length - pretzelsBefore,
    3,
    'Les 3 Schnoukis attendris doivent chacun laisser un bretzel en partant'
  );
  assert.ok(game.score > 0, 'Les Schnoukis attendris qui repartent doivent attribuer leur score');

  poppy.x = 220;
  game.boss = null;
  game.destructibles = [];

  // 2d. Tag-In EMP Poppy : détruit les tirs ennemis proches au switch sur Poppy
  const nearShot = new EnemyProjectile(poppy.x - 50, GROUND_Y - 24, 140, 0, 'bubble', 12);
  game.enemyProjectiles = [nearShot];
  poppy.tagInCooldown = 0;
  poppy.switchTo(0, game, true);
  poppy.switchTo(1, game, false);
  assert.equal(nearShot.alive, false, 'Tag-In EMP Poppy doit détruire les tirs ennemis proches');
}

// =========================================================================
// 3. COCO NINJA : Triple rafale, Triple-Saut Salto 360°, Grimpe murale, Ledge-Mantle, ZOOMIE & Tag-In
// =========================================================================
{
  const coco = new CatController(2);
  const game = createMockGame(coco);
  const floatingTexts = [];
  game.particles.spawnFloatingText = (_x, _y, text) => floatingTexts.push(text);
  coco.x = 100;
  coco.y = GROUND_Y - coco.h;
  coco.onGround = true;
  coco.facing = 1;
  coco.aimX = 1;
  coco.aimY = 0;

  // 3a. Triple rafale de 3 griffes d'air en éventail
  coco._meleeAttack(game);
  assert.equal(game.projectiles.length, 3, 'Coco doit lancer 3 griffes d’air en éventail');
  assert.ok(game.projectiles.every((p) => p.type === 'coco_claw' && p.damage === 5));
  const angles = game.projectiles.map((p) => Math.atan2(p.vy, p.vx));
  assert.ok(angles[0] < angles[1] && angles[1] < angles[2], 'Les 3 griffes doivent former un éventail');

  // 3b. Triple-saut ninja exclusif à Coco (1er au sol + 2e aérien + 3e Salto 360°, 4e refusé)
  assert.equal(coco.getActiveConfig().maxAirJumps, 2, 'Coco doit disposer de 2 sauts aériens (triple-saut)');
  coco.onGround = true;
  coco.airJumpsLeft = 2;
  coco.usedAirJump = false;
  coco.saltoTimer = 0;

  // Saut #1 (depuis le sol)
  coco.update(1 / 60, createInput({ jumpPressed: true, jumpHeld: true }), game);
  assert.equal(coco.onGround, false, 'Saut #1 doit faire décoller Coco');
  assert.equal(coco.airJumpsLeft, 2, 'Saut #1 ne consomme pas les sauts aériens');
  assert.equal(coco.saltoTimer, 0, 'Pas encore de salto au 1er saut');

  // Saut #2 (1er saut aérien, même sur tap rapide)
  coco.vy = 20;
  coco.update(1 / 60, createInput({ jumpPressed: true, jumpHeld: false }), game);
  assert.ok(coco.vy < -320, 'Saut #2 doit offrir une vraie impulsion verticale');
  assert.equal(coco.airJumpsLeft, 1, 'Il reste 1 saut aérien (le Salto 360°)');
  assert.equal(coco.saltoTimer, 0, 'Le salto 360° est réservé au 3e saut');
  coco.update(1 / 60, createInput({ jumpPressed: false, jumpHeld: false }), game);
  assert.ok(coco.vy < -300, 'La fenêtre de grâce protège la hauteur du 2e saut');

  // Saut #3 (Salto Ninja 360°)
  coco.vy = 40;
  floatingTexts.length = 0;
  coco.update(1 / 60, createInput({ jumpPressed: true, jumpHeld: false }), game);
  assert.ok(coco.vy < -320, 'Saut #3 (Salto) doit propulser Coco vers le haut');
  assert.equal(coco.airJumpsLeft, 0, 'Les 2 sauts aériens sont consommés après le triple-saut');
  assert.ok(coco.saltoTimer > 0.25, 'Le 3e saut doit activer le Salto Ninja 360°');
  assert.ok(floatingTexts.includes('SALTO !'), 'Le 3e saut doit afficher le texte flottant SALTO !');
  assert.ok(coco.ninjaTrail.length >= 1, 'Le Salto 360° doit générer des traînées fantômes cyan');

  // 4e tentative en l'air refusée
  coco.vy = 90;
  coco.update(1 / 60, createInput({ jumpPressed: true, jumpHeld: true }), game);
  assert.ok(coco.vy > 0, 'Un 4e saut en l’air doit être refusé avant de toucher sol ou mur');

  // Switch en l'air depuis Skunk vers Coco -> Coco reçoit ses 2 sauts aériens
  const tagAir = new CatController(0);
  const gAir = createMockGame(tagAir);
  tagAir.y = 130;
  tagAir.onGround = false;
  tagAir.usedAirJump = false;
  tagAir.switchTo(2, gAir, true);
  assert.equal(tagAir.airJumpsLeft, 2, 'Switcher vers Coco en l’air doit lui donner ses 2 sauts aériens');

  const skunkNoDouble = new CatController(0);
  const g2 = createMockGame(skunkNoDouble);
  skunkNoDouble.y = 140;
  skunkNoDouble.onGround = false;
  skunkNoDouble.coyoteTimer = 0;
  skunkNoDouble.vy = 50;
  skunkNoDouble.update(1 / 60, createInput({ jumpPressed: true, jumpHeld: true }), g2);
  assert.ok(skunkNoDouble.vy > 0, 'Skunk ne doit pas avoir de saut aérien');

  // 3b-bis. Grimpe murale ninja + recharge des sauts + rétablissement automatique en haut du mur
  const climbCoco = new CatController(2);
  const gClimb = createMockGame(climbCoco);
  gClimb.level.walls = [{ x: 200, y: 120, w: 20, h: 112 }];
  climbCoco.x = 200 - climbCoco.w;
  climbCoco.y = 185;
  climbCoco.onGround = false;
  climbCoco.touchingWall = 1;
  climbCoco.airJumpsLeft = 0;
  climbCoco.vy = 40;
  const startClimbY = climbCoco.y;
  for (let i = 0; i < 15; i++) {
    climbCoco.update(1 / 60, createInput({ moveX: 1 }), gClimb);
  }
  assert.equal(climbCoco.wallClimbing, true, 'Pousser contre un vrai mur doit activer la grimpe murale ninja');
  assert.ok(climbCoco.y < startClimbY - 25, `Coco doit monter le long du mur (y=${climbCoco.y}, début=${startClimbY})`);
  assert.equal(climbCoco.airJumpsLeft, 2, 'La grimpe murale doit recharger le triple-saut');

  // Continuer jusqu'au sommet du mur -> déclenche le rétablissement automatique (ledge-mantle hop)
  let mantled = false;
  for (let i = 0; i < 60; i++) {
    climbCoco.update(1 / 60, createInput({ moveX: 1 }), gClimb);
    if (!climbCoco.wallClimbing && climbCoco.vy <= -180 && climbCoco.y + climbCoco.h <= 122) {
      mantled = true;
      break;
    }
  }
  assert.equal(mantled, true, 'Arriver en haut d’un mur doit déclencher le rétablissement ninja automatique');

  // Wall-jump direct depuis la grimpe murale -> éjection franche côté opposé + recharge triple-saut
  climbCoco.x = 200 - climbCoco.w;
  climbCoco.y = 170;
  climbCoco.vy = 20;
  climbCoco.onGround = false;
  climbCoco.touchingWall = 1;
  climbCoco.wallClimbCooldown = 0;
  climbCoco.airJumpsLeft = 0;
  climbCoco.update(1 / 60, createInput({ moveX: 1 }), gClimb);
  assert.equal(climbCoco.wallClimbing, true);
  climbCoco.update(1 / 60, createInput({ moveX: 1, jumpPressed: true, jumpHeld: true }), gClimb);
  assert.equal(climbCoco.wallClimbing, false, 'Wall-jump depuis la grimpe doit libérer Coco du mur');
  assert.ok(climbCoco.vx < -100 && climbCoco.vy < -250, 'Wall-jump depuis la grimpe doit éjecter Coco côté opposé');
  assert.equal(climbCoco.airJumpsLeft, 2, 'Wall-jump doit recharger les 2 sauts aériens');

  // 3c. Super ZOOMIE ! : 30 s + 2 clones qui répliquent patte (3 + 2 = 5) & arme dorsale (1 + 2 = 3)
  coco.y = GROUND_Y - coco.h;
  coco.onGround = true;
  coco.attackCooldown = 0;
  triggerCatSuper(coco, game);
  assert.equal(coco.ninjaModeTimer, 30.0);

  game.projectiles = [];
  coco._meleeAttack(game);
  assert.equal(game.projectiles.length, 5, 'En mode Ninja, Coco + 2 clones doivent lancer 5 griffes');

  game.projectiles = [];
  coco.equipWeapon('laser', 10);
  coco._fireWeapon(game);
  assert.equal(game.projectiles.length, 3, 'En mode Ninja, les 2 clones doivent répliquer l’arme dorsale');
  assert.equal(coco.weapon.ammo, 9, 'Les tirs des clones ne consomment pas de munitions');

  // 3d. Tag-In Dash Coco
  coco.switchTo(0, game, true);
  coco.tagInCooldown = 0;
  coco.vx = 0;
  coco.switchTo(2, game, false);
  assert.ok(coco.vx >= 200 && coco.vy < 0, 'Tag-In Dash Coco doit propulser Coco vers l’avant');
}

// =========================================================================
// 4. Bandeaux Cut-In géants Super : BAWAWWW ! (Skunk), PATOUNE ! (Poppy), ZOOMIE ! (Coco)
// =========================================================================
{
  const expected = [
    { idx: 0, id: 'skunk', word: 'BAWAWWW !' },
    { idx: 1, id: 'poppy', word: 'PATOUNE !' },
    { idx: 2, id: 'coco', word: 'ZOOMIE !' },
  ];
  for (const item of expected) {
    const hero = new CatController(item.idx);
    const g = createMockGame(hero);
    hero.x = 160;
    hero.y = GROUND_Y - hero.h;
    hero.onGround = true;
    hero.facing = 1;

    triggerCatSuper(hero, g);
    const snap = g.superCutIn.getSnapshot();
    assert.equal(snap.active, true, `Le cut-in Super doit s'activer pour ${item.id}`);
    assert.equal(snap.catId, item.id);
    assert.equal(snap.word, item.word, `Le mot géant attendu pour ${item.id} est ${item.word}`);
    assert.equal(g.loop._last, 0.14, `Le micro freeze-frame d'impact doit valoir 0.14 s pour ${item.id}`);

    // Toujours actif en milieu d'animation (0.45 s), puis terminé proprement après 1.22 s
    g.superCutIn.update(0.45);
    assert.equal(g.superCutIn.isActive(), true);
    g.superCutIn.update(0.85);
    assert.equal(g.superCutIn.isActive(), false);
  }
}

// =========================================================================
// 5. Overdrive Super 30 s : invincibilité totale, transfert au switch 1/2/3,
//    pouvoirs actifs propres (Skunk / Poppy Patoune / Coco Clones), jauge figée & fin propre
// =========================================================================
{
  const trio = new CatController(0); // Démarre sur Skunk
  const g = createMockGame(trio);
  trio.x = 180;
  trio.y = GROUND_Y - trio.h;
  trio.onGround = true;
  trio.facing = 1;
  trio.staticEnergy = 100;

  triggerCatSuper(trio, g);
  const ov = g.stormZones.find((z) => z.type === 'super_overdrive');
  assert.ok(ov && ov.duration === 30 && ov.life === 30, 'Overdrive Super doit durer 30 secondes');
  assert.equal(ov.activeCatId, 'skunk');

  // Jauge Statique figée à 0 pendant l'Overdrive + projectiles ennemis détruits par l'aura
  trio.staticEnergy = 50;
  const incomingShot = new EnemyProjectile(210, GROUND_Y - 18, -120, 0, 'bubble', 12);
  g.enemyProjectiles = [incomingShot];
  ov.update(0.1, g);
  assert.equal(trio.staticEnergy, 0, 'La jauge Statique doit rester figée à 0 pendant les 30 s');
  assert.equal(incomingShot.alive, false, 'L’aura Overdrive doit pulvériser les projectiles ennemis');
  assert.ok(trio.invulnTimer > 0, 'Invincibilité totale garantie pendant les 30 s');

  // Transfert instantané au switch 1 -> 2 (Poppy Mode Patoune) sur le temps restant !
  trio.switchTo(1, g, true);
  const patouneTarget = new Schnouki('soldat', 290, GROUND_Y - 32);
  g.enemies = [patouneTarget];
  ov.update(0.05, g);
  assert.equal(ov.activeCatId, 'poppy', 'Switcher sur Poppy doit transférer l’Overdrive en Mode Patoune');
  assert.ok(ov.transferFlash > 0, 'Le transfert au switch doit déclencher une onde de transfert');
  // Avance 0.4 s pour déclencher l'onde d'attendrissement automatique de Poppy
  for (let i = 0; i < 8; i++) ov.update(0.05, g);
  assert.equal(
    patouneTarget.charmed,
    true,
    'Poppy en Mode Patoune 30 s doit attendrir automatiquement les Schnoukis proches'
  );

  // Transfert instantané au switch 2 -> 3 (Coco 2 clones sur le temps restant !)
  trio.switchTo(2, g, true);
  ov.update(0.05, g);
  assert.equal(ov.activeCatId, 'coco', 'Switcher sur Coco doit transférer l’Overdrive en ZOOMIE !');
  assert.ok(trio.ninjaModeTimer > 28, 'Coco doit hériter des secondes restantes en Mode Ninja 2 clones');

  // Fin propre après écoulement des 30 s -> timers remis à 0 et jauge Statique débloquée
  ov.update(30.0, g);
  assert.equal(ov.alive, false, 'L’Overdrive doit se terminer proprement à 0 s');
  assert.equal(trio.ninjaModeTimer, 0);
  assert.equal(trio.goldenArmorTimer, 0);
  trio.addEnergy(25);
  assert.ok(trio.staticEnergy > 0, 'Après les 30 s, la jauge Statique doit à nouveau se recharger');
}

// =========================================================================
// 6. Combo 3 coups style Streets of Rage de Skunk (GAUCHE ! -> DROITE ! -> UPPERCUT !)
// =========================================================================
{
  const labels = [];
  const skunk = new CatController(0);
  const g = createMockGame(skunk);
  g.particles.spawnFloatingText = (_x, _y, text) => labels.push(text);
  skunk.x = 80;
  skunk.y = GROUND_Y - skunk.h;
  skunk.onGround = true;
  skunk.facing = 1;
  skunk.aimX = 1;
  skunk.aimY = 0;

  // Arme dorsale équipée : au corps-à-corps, le combo 3 coups DOIT prendre le dessus sans consommer de munitions !
  skunk.weapon = { id: 'bretzelisateur', ammo: 10, maxAmmo: 10, fireRate: 0.25 };

  // Ennemi lourd (96 PV) devant Skunk (à ~26 px)
  const heavy = new Schnouki('lourd', skunk.x + skunk.w + 26, GROUND_Y - 40);
  g.enemies = [heavy];

  // Coup 1 : GAUCHE ! (12 dmg + hitstun 0,55 s, aucun projectile, munitions intactes)
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  assert.equal(heavy.maxHp - heavy.hp, 12, 'GAUCHE ! doit infliger 12 dégâts');
  assert.ok(heavy.stunTimer >= 0.5, 'GAUCHE ! doit appliquer un hit-stun de 0,55 s sur la cible');
  assert.equal(g.projectiles.length, 0, 'Le combo au corps-à-corps ne doit tirer aucun projectile');
  assert.equal(skunk.weapon.ammo, 10, 'Le combo au corps-à-corps ne doit pas consommer les munitions dorsales');
  assert.equal(skunk.skunkComboStep, 1);
  assert.equal(labels.at(-1), 'GAUCHE !');

  // Super-armure pendant l'animation du coup : un contact ennemi ne casse PAS le combo !
  const hpBeforeSuperArmor = skunk.getActiveState().hp;
  skunk.invulnTimer = 0;
  skunk.takeDamage(14, -100, g);
  assert.equal(skunk.getActiveState().hp, hpBeforeSuperArmor, 'Super-armure doit protéger pendant le coup');
  assert.equal(skunk.skunkComboStep, 1, 'Super-armure ne doit pas casser le combo en cours');

  // Test du buffer + Coup 2 : DROITE ! (16 dmg)
  skunk.attackCooldown = 0.08;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g); // mise en buffer
  assert.ok(skunk.skunkComboBufferTimer > 0, 'Le tap rapide doit être mis en buffer');
  for (let i = 0; i < 6; i++) {
    skunk.update(1 / 60, createInput({}), g);
  }
  assert.equal(heavy.maxHp - heavy.hp, 28, 'GAUCHE ! (12) + DROITE ! (16) = 28 dégâts');
  assert.equal(skunk.skunkComboStep, 2);
  assert.equal(labels.at(-1), 'DROITE !');

  // Coup 3 : UPPERCUT ! (36 dmg + projection aérienne vy === -310 + reset combo)
  skunk.attackCooldown = 0;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  assert.equal(heavy.maxHp - heavy.hp, 64, 'GAUCHE ! (12) + DROITE ! (16) + UPPERCUT ! (36) = 64 dégâts');
  assert.equal(heavy.vy, -310, 'UPPERCUT ! doit projeter la cible en l’air');
  assert.equal(labels.at(-1), 'UPPERCUT !');
  assert.equal(skunk.skunkComboStep, 0, 'Le combo doit revenir à 0 après UPPERCUT !');
  assert.equal(g.projectiles.length, 0, 'Aucun projectile tiré pendant tout le combo');
  assert.equal(skunk.weapon.ammo, 10, 'Munitions toujours intactes après tout le combo');

  // Test portée lointaine : ennemi loin devant -> l'onde sismique reste active !
  skunk.weapon = null;
  heavy.x = skunk.x + skunk.w + 165;
  skunk.attackCooldown = 0;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  assert.equal(g.projectiles.length, 1, 'À distance avec ennemi devant, Skunk doit tirer son onde d’énergie');
  assert.equal(g.projectiles[0].type, 'skunk_seismic');

  // Test dans le vide : taper 3 fois vite exécute GAUCHE ! -> DROITE ! -> UPPERCUT ! sur place !
  g.enemies = [];
  g.projectiles = [];
  labels.length = 0;
  skunk.attackCooldown = 0;
  skunk.skunkComboStep = 0;
  skunk.skunkComboWindow = 0;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  skunk.attackCooldown = 0;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  skunk.attackCooldown = 0;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  assert.deepEqual(
    labels,
    ['GAUCHE !', 'DROITE !', 'UPPERCUT !'],
    'Dans le vide, 3 taps rapides doivent exécuter GAUCHE ! -> DROITE ! -> UPPERCUT !'
  );
  assert.equal(g.projectiles.length, 0, 'Aucun projectile pendant les 3 taps rapides dans le vide');

  // Maintien dans le vide (sans ennemi proche) -> tire la vague d'énergie
  skunk.attackCooldown = 0;
  skunk.update(1 / 60, createInput({ attackHeld: true }), g);
  assert.equal(g.projectiles.length, 1, 'Maintenir ATK dans le vide doit tirer la vague d’énergie');

  // Test enchaînement naturel 1-2-3 en rue ouverte sur un Soldat 42 PV (encaisse 12+16=28 puis KO sur UPPERCUT 36!)
  g.projectiles = [];
  labels.length = 0;
  const soldat = new Schnouki('soldat', skunk.x + skunk.w + 56, GROUND_Y - 32);
  g.enemies = [soldat];
  skunk.attackCooldown = 0;
  skunk.skunkComboStep = 0;
  skunk.skunkComboWindow = 0;
  // Maintien continu devant un ennemi proche -> auto-enchaîne 1 -> 2 -> 3 !
  for (let i = 0; i < 42; i++) {
    skunk.update(1 / 60, createInput({ attackHeld: true }), g);
    if (soldat.alive) soldat.update(1 / 60, g);
    if (labels.length >= 3) break;
  }
  assert.deepEqual(
    labels,
    ['GAUCHE !', 'DROITE !', 'UPPERCUT !'],
    'En rue ouverte sur un Soldat 42 PV, maintenir ATK doit enchaîner GAUCHE ! -> DROITE ! -> UPPERCUT !'
  );
  assert.equal(soldat.alive, false, 'Le Soldat 42 PV doit tomber pile sur l’UPPERCUT !');
  assert.equal(g.projectiles.length, 0, 'Aucun projectile ne doit casser la chaîne 1-2-3');
  g.enemies = [heavy];

  // Test reset après expiration de fenêtre (0.85 s)
  g.projectiles = [];
  heavy.hp = heavy.maxHp;
  heavy.alive = true;
  heavy.transformed = false;
  heavy.y = GROUND_Y - heavy.h;
  heavy.x = skunk.x + skunk.w + 20;
  skunk.attackCooldown = 0;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  assert.equal(skunk.skunkComboStep, 1);
  skunk.update(0.9, createInput({}), g);
  assert.equal(skunk.skunkComboStep, 0, 'Le combo doit se réinitialiser après 0.85 s d’inactivité');

  // Test reset au switch de chat
  heavy.hp = heavy.maxHp;
  heavy.alive = true;
  heavy.x = skunk.x + skunk.w + 20;
  skunk.attackCooldown = 0;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  assert.equal(skunk.skunkComboStep, 1);
  skunk.switchTo(1, g, true);
  assert.equal(skunk.skunkComboStep, 0, 'Le combo doit se réinitialiser au switch de chat');
  skunk.switchTo(0, g, true);

  // Test reset quand Skunk subit un coup HORS animation de frappe + multiplicateur Choucroute (×1.3 -> 16 dmg)
  heavy.hp = heavy.maxHp;
  heavy.alive = true;
  heavy.x = skunk.x + skunk.w + 20;
  skunk.attackCooldown = 0;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  assert.equal(skunk.skunkComboStep, 1);
  skunk.skunkComboAnimTimer = 0;
  skunk.invulnTimer = 0;
  skunk.takeDamage(10, -80, g);
  assert.equal(skunk.skunkComboStep, 0, 'Le combo doit se réinitialiser quand Skunk prend un coup entre 2 frappes');
  const hpBeforeBuff = heavy.hp;
  skunk.onGround = true;
  skunk.y = GROUND_Y - skunk.h;
  skunk.vy = 0;
  skunk.choucrouteBuffTimer = 4.0;
  skunk.attackCooldown = 0;
  skunk.update(1 / 60, createInput({ attackPressed: true }), g);
  assert.equal(hpBeforeBuff - heavy.hp, 16, 'Le buff Choucroute ×1.3 doit porter GAUCHE ! de 12 à 16');
}

console.log('OK: tous les pouvoirs distinctifs de Skunk, Poppy et Coco sont validés !');
