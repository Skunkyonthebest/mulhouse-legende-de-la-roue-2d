#!/usr/bin/env node
/**
 * Test automatisé d'esquive accroupi (crouch dodge) :
 * - Vérifie la hurtbox debout vs accroupi des 3 chats (Skunk, Poppy, Coco) sans jamais passer sous le sol.
 * - Vérifie que pour chaque tir au sol (Schnouki Soldat & Schnouki Lourd),
 *   hurtbox.bottom - crouchHeight est strictement sous la zone d'impact du projectile (proj.y + proj.h < crouchTop).
 * - Simule le vol réel des projectiles :
 *   1) Accroupi vs tir bas => esquive (0 dégât, le tir passe au-dessus).
 *   2) Debout vs tir bas   => touche (dégâts reçus, projectile consommé).
 */

import assert from 'node:assert/strict';
import { CATS_CONFIG } from '../src/player/catsConfig.js';
import { CatController } from '../src/player/catController.js';
import { Schnouki } from '../src/entities/schnouki.js';
import { aabbOverlap } from '../src/core/physics.js';

const GROUND_Y = 232;

function createMockInput({ down = false } = {}) {
  return {
    consumeCatSwitch: () => null,
    getMoveX: () => 0,
    getAimVector: (facing, allowDown) => {
      if (down) {
        if (allowDown) return { x: 0, y: 1, up: false, down: true, diagonal: false };
        return { x: facing * Math.SQRT1_2, y: Math.SQRT1_2, up: false, down: true, diagonal: true };
      }
      return { x: facing, y: 0, up: false, down: false, diagonal: false };
    },
    isDown: () => down,
    isUp: () => false,
    isLeft: () => false,
    isRight: () => false,
    wasJumpPressed: () => false,
    isJumpHeld: () => false,
    wasAttackPressed: () => false,
    isAttackHeld: () => false,
    wasSuperPressed: () => false,
  };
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
    collectibles: [],
    boss: null,
    score: 0,
    level: { groundY: GROUND_Y, width: 3240, platforms: [], walls: [] },
    camera: {
      lockX: 0,
      shake() {},
      getLeftBound: () => 0,
      getRightBound: () => 480,
      isVisible: (x, w) => x + w > 0 && x < 480,
    },
    loop: { triggerHitStop() {} },
    assets: { getCatAnimations: () => null },
    audio: {
      playHurt() {},
      playJump() {},
      playSwitch() {},
      playPaw() {},
      playHit() {},
      playExplosion() {},
    },
    particles: {
      spawnHitSparks() {},
      spawnFloatingText() {},
      spawnLandingDust() {},
      spawnPawDust() {},
      spawnSwitchLightning() {},
    },
  };
}

function placePlayerOnGround(player, game, { crouching }) {
  player.x = 100;
  player.y = GROUND_Y - player.h;
  player.vx = 0;
  player.vy = 0;
  player.onGround = true;
  player.invulnTimer = 0;
  const input = createMockInput({ down: crouching });
  for (let i = 0; i < 6; i++) {
    player.update(1 / 60, input, game);
  }
}

function spawnEnemyGroundShots(enemyType, player, game) {
  const enemy = new Schnouki(enemyType, 240, 0);
  enemy.y = GROUND_Y - enemy.h;
  enemy.onGround = true;
  enemy.fireTimer = 0;
  game.enemyProjectiles = [];
  enemy.update(1 / 60, game);
  assert.ok(
    game.enemyProjectiles.length > 0,
    `Schnouki ${enemyType} devrait tirer au moins un projectile au sol`
  );
  return game.enemyProjectiles;
}

const summary = {
  cats: {},
  groundShots: {},
};

// 1. Vérification hurtbox debout / accroupi + non-enfoncement sous le sol + switch accroupi
for (let i = 0; i < CATS_CONFIG.length; i++) {
  const cfg = CATS_CONFIG[i];
  const player = new CatController(i);
  const game = createMockGame(player);

  placePlayerOnGround(player, game, { crouching: false });
  const standing = player.getHurtbox();
  assert.equal(standing.crouching, false, `${cfg.id} doit être debout`);
  assert.equal(standing.w, cfg.hitboxW);
  assert.equal(standing.h, cfg.hitboxH);
  assert.equal(standing.bottom, GROUND_Y, `${cfg.id} debout ne doit pas passer sous le sol`);

  placePlayerOnGround(player, game, { crouching: true });
  const crouched = player.getHurtbox();
  assert.equal(crouched.crouching, true, `${cfg.id} doit être accroupi`);
  assert.equal(crouched.w, cfg.hitboxW);
  assert.equal(crouched.h, cfg.crouchHitboxH);
  assert.equal(crouched.bottom, GROUND_Y, `${cfg.id} accroupi ne doit pas passer sous le sol`);
  assert.equal(
    crouched.y,
    crouched.bottom - cfg.crouchHitboxH,
    `${cfg.id} crouchTop doit valoir bottom - crouchHitboxH`
  );
  assert.ok(crouched.h < standing.h, `${cfg.id} doit être plus bas accroupi que debout`);

  // Vérifier le retour debout sans passer sous le sol
  placePlayerOnGround(player, game, { crouching: false });
  const stoodUp = player.getHurtbox();
  assert.equal(stoodUp.crouching, false);
  assert.equal(stoodUp.h, cfg.hitboxH);
  assert.equal(stoodUp.bottom, GROUND_Y, `${cfg.id} en se relevant ne doit pas passer sous le sol`);

  summary.cats[cfg.id] = {
    standing: { w: standing.w, h: standing.h, top: standing.y, bottom: standing.bottom },
    crouched: { w: crouched.w, h: crouched.h, top: crouched.y, bottom: crouched.bottom },
  };
}

// Vérifier aussi que le switch de chat en étant accroupi conserve bottom === GROUND_Y
{
  const player = new CatController(0);
  const game = createMockGame(player);
  placePlayerOnGround(player, game, { crouching: true });
  for (const nextIdx of [1, 2, 0]) {
    player.switchTo(nextIdx, game, true);
    const hb = player.getHurtbox();
    assert.equal(hb.crouching, true);
    assert.equal(hb.bottom, GROUND_Y, 'Le switch accroupi ne doit jamais enfoncer le chat sous le sol');
    assert.equal(hb.h, CATS_CONFIG[nextIdx].crouchHitboxH);
  }
}

// 2. Simulation réelle : accroupi vs tir bas (esquive) & debout vs tir bas (touche)
for (const enemyType of ['soldat', 'lourd']) {
  for (let i = 0; i < CATS_CONFIG.length; i++) {
    const cfg = CATS_CONFIG[i];

    // --- Cas A : ACCROUPI vs tir au sol -> doit ESQUIVER (0 dégât) ---
    {
      const player = new CatController(i);
      const game = createMockGame(player);
      placePlayerOnGround(player, game, { crouching: true });
      const initialHp = player.getActiveState().hp;
      const crouchedBox = player.getHurtbox();
      const shots = spawnEnemyGroundShots(enemyType, player, game);

      summary.groundShots[enemyType] = shots.map((s) => ({
        type: s.type,
        w: s.w,
        h: s.h,
        top: s.y,
        bottom: s.y + s.h,
      }));

      for (const shot of shots) {
        assert.equal(shot.vy, 0, `Tir au sol de ${enemyType} doit être horizontal`);
        assert.ok(
          shot.y + shot.h < crouchedBox.bottom - cfg.crouchHitboxH,
          `Tir ${enemyType} (${shot.type} bottom=${shot.y + shot.h}) n'est pas strictement au-dessus de ${cfg.id} accroupi (top=${crouchedBox.y})`
        );
        // Vérification géométrique directe au niveau X du joueur
        const alignedShot = { x: crouchedBox.x, y: shot.y, w: shot.w, h: shot.h };
        assert.equal(
          aabbOverlap(alignedShot, crouchedBox),
          false,
          `${cfg.id} accroupi ne doit pas être en collision avec le tir de ${enemyType}`
        );
      }

      // Avancer la simulation jusqu'à ce que les projectiles traversent complètement le joueur
      const inputDown = createMockInput({ down: true });
      for (let step = 0; step < 120; step++) {
        player.update(1 / 60, inputDown, game);
        for (const shot of game.enemyProjectiles) {
          if (shot.alive) shot.update(1 / 60, game);
        }
        assert.equal(
          player.getHurtbox().bottom,
          GROUND_Y,
          `${cfg.id} accroupi ne doit jamais passer sous le sol`
        );
      }

      assert.equal(
        player.getActiveState().hp,
        initialHp,
        `${cfg.id} accroupi aurait dû esquiver tous les tirs au sol de ${enemyType} (0 dégât attendu)`
      );
      assert.ok(
        game.enemyProjectiles.every((s) => s.x + s.w < player.x),
        `Les tirs de ${enemyType} doivent avoir dépassé ${cfg.id} accroupi par-dessus`
      );
    }

    // --- Cas B : DEBOUT vs tir au sol -> doit TOUCHER ---
    {
      const player = new CatController(i);
      const game = createMockGame(player);
      placePlayerOnGround(player, game, { crouching: false });
      const initialHp = player.getActiveState().hp;
      const standingBox = player.getHurtbox();
      const shots = spawnEnemyGroundShots(enemyType, player, game);

      // Chaque tir horizontal individuel doit bien croiser la hurtbox debout
      for (const shot of shots) {
        const alignedShot = { x: standingBox.x, y: shot.y, w: shot.w, h: shot.h };
        assert.equal(
          aabbOverlap(alignedShot, standingBox),
          true,
          `${cfg.id} debout doit être touchable par le tir ${enemyType} (${shot.type} y=${shot.y}..${shot.y + shot.h})`
        );
      }

      const inputStand = createMockInput({ down: false });
      for (let step = 0; step < 120; step++) {
        player.update(1 / 60, inputStand, game);
        for (const shot of game.enemyProjectiles) {
          if (shot.alive) shot.update(1 / 60, game);
        }
      }

      assert.ok(
        player.getActiveState().hp < initialHp,
        `${cfg.id} debout doit être touché par un tir au sol de ${enemyType}`
      );
      assert.ok(
        game.enemyProjectiles.some((s) => !s.alive),
        `Le tir de ${enemyType} doit être consommé à l'impact sur ${cfg.id} debout`
      );
    }
  }
}

console.log('OK: tous les tests esquive accroupi vs tirs au sol sont validés !');
console.log('  Sol groundY :', GROUND_Y);
console.log('  Hurtboxes   :', JSON.stringify(summary.cats));
console.log('  Tirs au sol :', JSON.stringify(summary.groundShots));
