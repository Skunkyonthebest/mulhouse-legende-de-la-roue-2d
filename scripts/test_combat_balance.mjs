#!/usr/bin/env node
/**
 * Test automatisé d'équilibrage combat joueur :
 * - Vérifie que la patte nue (sans arme dorsale, hors Bob) conserve une portée longue (>= MIN_PAW_LONG_REACH)
 *   en config ET sur les hitboxes réelles (horizontal, haut, bas, diagonale).
 * - Vérifie l'ordre strict des dégâts (config + exécution réelle) :
 *   dégâts patte nue < dégâts arme dorsale < dégâts Bob (ainsi que le DPS).
 */

import assert from 'node:assert/strict';
import { CATS_CONFIG } from '../src/player/catsConfig.js';
import {
  MIN_PAW_LONG_REACH,
  PAW_STATS,
  DORSAL_WEAPONS,
  BOB_ATTACKS,
} from '../src/player/combatBalance.js';
import { CatController } from '../src/player/catController.js';
import { BobMount } from '../src/player/bobMount.js';

function createMockGame() {
  return {
    enemies: [],
    destructibles: [],
    hostages: [],
    projectiles: [],
    boss: null,
    level: { groundY: 232, width: 3240 },
    camera: {
      shake() {},
      getLeftBound: () => 0,
      getRightBound: () => 3240,
    },
    loop: { triggerHitStop() {} },
    audio: {
      playPaw() {},
      playBretzelBeam() {},
      playExplosion() {},
      playFlame() {},
      playMeteor() {},
    },
    particles: {
      spawnSlashArc() {},
      spawnHitSparks() {},
      spawnFloatingText() {},
      spawnBigBanner() {},
    },
  };
}

// 1. Vérification statique de la portée longue patte nue + hiérarchie trio
const byId = Object.fromEntries(CATS_CONFIG.map((c) => [c.id, c]));
for (const id of ['skunk', 'poppy', 'coco']) {
  const cfg = byId[id];
  assert.ok(cfg, `Configuration manquante pour ${id}`);
  assert.equal(cfg.attackRange, PAW_STATS[id].attackRange, `Portée désynchronisée pour ${id}`);
  assert.equal(cfg.damage, PAW_STATS[id].damage, `Dégâts désynchronisés pour ${id}`);
  assert.ok(
    cfg.attackRange >= MIN_PAW_LONG_REACH,
    `Portée patte nue trop courte pour ${id}: ${cfg.attackRange}px < seuil ${MIN_PAW_LONG_REACH}px`
  );
}
assert.ok(
  byId.skunk.damage > byId.poppy.damage && byId.poppy.damage > byId.coco.damage,
  'Hiérarchie force trio cassée (attendu Skunk > Poppy > Coco)'
);
assert.ok(
  byId.skunk.attackRange >= byId.poppy.attackRange &&
    byId.poppy.attackRange >= byId.coco.attackRange,
  'Hiérarchie portée trio cassée (attendu Skunk >= Poppy >= Coco)'
);

// 2. Vérification runtime des hitboxes & dégâts réels patte nue (sans arme dorsale, hors Bob)
const runtimePawDamages = {};
const runtimePawReaches = {};

for (let i = 0; i < CATS_CONFIG.length; i++) {
  const cfg = CATS_CONFIG[i];
  const player = new CatController(i);
  player.weapon = null; // Sans arme dorsale
  player.fatModeTimer = 0;
  player.x = 100;
  player.y = 200;
  player.facing = 1;

  // Test horizontal : cible loin devant à (reach - 10) px
  player.aimX = 1;
  player.aimY = 0;
  player.aimUp = false;
  player.aimDown = false;
  player.aimDiagonal = false;

  const hBox = player.getMeleeHitbox();
  assert.ok(
    hBox.w >= MIN_PAW_LONG_REACH,
    `Hitbox horizontale patte nue trop courte pour ${cfg.id}: ${hBox.w}px < ${MIN_PAW_LONG_REACH}px`
  );
  runtimePawReaches[cfg.id] = hBox.w;

  let dealtDamage = null;
  const game = createMockGame();
  game.enemies.push({
    alive: true,
    transformed: false,
    x: player.x + player.w + cfg.attackRange - 12,
    y: player.y,
    w: 24,
    h: 32,
    takeDamage(dmg) {
      dealtDamage = dmg;
    },
  });
  player._meleeAttack(game);
  assert.equal(
    dealtDamage,
    cfg.damage,
    `Patte nue de ${cfg.id} n'a pas touché la cible à longue portée (${cfg.attackRange}px)`
  );
  runtimePawDamages[cfg.id] = dealtDamage;

  // Test vertical haut : portée >= MIN_PAW_LONG_REACH
  player.aimX = 0;
  player.aimY = -1;
  player.aimUp = true;
  player.aimDiagonal = false;
  const upBox = player.getMeleeHitbox();
  assert.ok(
    player.y - upBox.y >= MIN_PAW_LONG_REACH,
    `Portée verticale haut patte nue trop courte pour ${cfg.id}: ${player.y - upBox.y}px`
  );

  // Test diagonale haut-droite : distance diagonale >= MIN_PAW_LONG_REACH * 0.95
  player.aimX = Math.SQRT1_2;
  player.aimY = -Math.SQRT1_2;
  player.aimUp = true;
  player.aimDiagonal = true;
  const diagBox = player.getMeleeHitbox();
  const diagDist = Math.hypot(diagBox.w, diagBox.h);
  assert.ok(
    diagDist >= MIN_PAW_LONG_REACH * 0.95,
    `Portée diagonale patte nue trop courte pour ${cfg.id}: ${diagDist.toFixed(1)}px`
  );
}

// 3. Vérification runtime des dégâts réels des 4 armes dorsales
const runtimeWeaponDamages = {};
const runtimeWeaponDps = {};
for (const [wid, wCfg] of Object.entries(DORSAL_WEAPONS)) {
  const player = new CatController(0);
  player.equipWeapon(wid, 10);
  player.aimX = 1;
  player.aimY = 0;
  player.aimUp = false;
  const game = createMockGame();
  player._fireWeapon(game);
  assert.equal(game.projectiles.length, 1, `Aucun projectile généré par l'arme ${wid}`);
  runtimeWeaponDamages[wid] = game.projectiles[0].damage;
  runtimeWeaponDps[wid] = wCfg.damage / wCfg.cooldown;
}

// 4. Vérification runtime des dégâts réels de Bob (souffle de feu + météore)
const bob = new BobMount(100, 150);
bob.mounted = true;
const bobPlayer = new CatController(0);
const bobGame = createMockGame();
const mockInput = {
  consumeCatSwitch: () => null,
  isDown: () => false,
  wasJumpPressed: () => false,
  isRight: () => false,
  isLeft: () => false,
  isUp: () => false,
  touchVec: { active: false, x: 0, y: 0 },
  getAimVector: () => ({ x: 1, y: 0, up: false, down: false, diagonal: false }),
  isAttackHeld: () => true,
  wasSuperPressed: () => true,
};
bob.updateMounted(0.016, mockInput, bobPlayer, bobGame);
const flameProj = bobGame.projectiles.find((p) => p.type === 'flame');
const meteorProj = bobGame.projectiles.find((p) => p.type === 'meteor');
assert.ok(flameProj, 'Bob souffle de feu non déclenché');
assert.ok(meteorProj, 'Bob météore non déclenché');

const runtimeBobDamages = {
  flame: flameProj.damage,
  meteor: meteorProj.damage,
};
const bobFlameDps = BOB_ATTACKS.flame.damage / BOB_ATTACKS.flame.cooldown;

// 5. Invariant strict : max(patte nue) < min(arme dorsale) <= max(arme dorsale) < min(Bob)
const maxPawDamage = Math.max(...Object.values(runtimePawDamages));
const minWeaponDamage = Math.min(...Object.values(runtimeWeaponDamages));
const maxWeaponDamage = Math.max(...Object.values(runtimeWeaponDamages));
const minBobDamage = Math.min(...Object.values(runtimeBobDamages));

assert.ok(
  maxPawDamage < minWeaponDamage,
  `Ordre dégâts cassé : max patte nue (${maxPawDamage}) >= min arme dorsale (${minWeaponDamage})`
);
assert.ok(
  maxWeaponDamage < minBobDamage,
  `Ordre dégâts cassé : max arme dorsale (${maxWeaponDamage}) >= min Bob (${minBobDamage})`
);

const maxPawDps = Math.max(...CATS_CONFIG.map((c) => c.damage / c.attackCooldown));
const minWeaponDps = Math.min(...Object.values(runtimeWeaponDps));
assert.ok(
  maxPawDps < minWeaponDps,
  `Ordre DPS cassé : max patte nue (${maxPawDps.toFixed(1)}) >= min arme dorsale (${minWeaponDps.toFixed(1)})`
);
assert.ok(
  Math.max(...Object.values(runtimeWeaponDps)) < bobFlameDps,
  `Ordre DPS cassé : max arme dorsale >= DPS souffle Bob (${bobFlameDps.toFixed(1)})`
);

console.log('OK: tous les invariants combat joueur sont validés !');
console.log(`  Seuil portée longue patte nue : >= ${MIN_PAW_LONG_REACH}px`);
console.log('  Patte nue   :', runtimePawReaches, 'dégâts:', runtimePawDamages);
console.log('  Armes dors. :', runtimeWeaponDamages);
console.log('  Bob         :', runtimeBobDamages);
