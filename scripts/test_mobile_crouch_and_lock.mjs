#!/usr/bin/env node
/**
 * Test reproductible de bout en bout (mobile Bas -> accroupi -> esquive & tir interdit accroupi) :
 * 1. Trace le chemin tactile réel TouchControlsUI (pointerdown/move/up/cancel + blur) -> InputManager -> CatController.
 * 2. Vérifie l'absence d'écrasement par le clavier (keyup) ou la boucle de frame (endFrame) et l'isolation multi-touch.
 * 3. Vérifie que mobile Bas actif -> accroupi + esquive des tirs au sol (Soldat & Lourd).
 * 4. Vérifie que accroupi + tir (patte nue et arme dorsale) est strictement bloqué (0 dégât, 0 projectile, munitions intactes).
 * 5. Vérifie que l'attaque plongeante / pogo en l'air avec Bas maintenu reste fonctionnelle.
 * 6. Vérifie que touch-action: none est présent sur tous les conteneurs tactiles dans src/styles.css.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATS_CONFIG } from '../src/player/catsConfig.js';
import { CatController } from '../src/player/catController.js';
import { Schnouki } from '../src/entities/schnouki.js';
import { InputManager } from '../src/core/input.js';
import { TouchControlsUI } from '../src/ui/touchControls.js';

const GROUND_Y = 232;

// --- Mini DOM + Window déterministe pour instancier les VRAIS TouchControlsUI & InputManager ---
class FakeClassList {
  constructor(initial = []) {
    this.set = new Set(initial);
  }
  add(...names) {
    for (const n of names) this.set.add(n);
  }
  remove(...names) {
    for (const n of names) this.set.delete(n);
  }
  toggle(name, force) {
    if (force === undefined) {
      if (this.set.has(name)) {
        this.set.delete(name);
        return false;
      }
      this.set.add(name);
      return true;
    }
    if (force) this.set.add(name);
    else this.set.delete(name);
    return Boolean(force);
  }
  contains(name) {
    return this.set.has(name);
  }
}

class FakeElement {
  constructor({ id = '', dataset = {}, classes = [], rect = null } = {}) {
    this.id = id;
    this.dataset = dataset;
    this.classList = new FakeClassList(classes);
    this.listeners = new Map();
    this.children = [];
    this.parent = null;
    this._rect = rect || { left: 0, top: 0, width: 120, height: 114 };
  }
  appendChild(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  dispatch(type, event = {}) {
    const evt = {
      type,
      target: this,
      cancelable: true,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      ...event,
    };
    let cur = this;
    while (cur) {
      const fns = cur.listeners.get(type) || [];
      for (const fn of fns) fn(evt);
      cur = cur.parent;
    }
    return evt;
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (selector === '[data-dir]' && cur.dataset && cur.dataset.dir) return cur;
      if (selector === '[data-action]' && cur.dataset && cur.dataset.action) return cur;
      cur = cur.parent;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.children) {
        if (selector === '[data-dir]' && ch.dataset?.dir) out.push(ch);
        else if (selector === '[data-action]' && ch.dataset?.action) out.push(ch);
        else if (selector === '.tcat' && ch.classList.contains('tcat')) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    const matches = [];
    const walk = (node) => {
      for (const ch of node.children) {
        if (selector === '.btn-attack' && ch.classList.contains('btn-attack')) matches.push(ch);
        if (selector === '.btn-super' && ch.classList.contains('btn-super')) matches.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return matches[0] || null;
  }
  getBoundingClientRect() {
    return this._rect;
  }
}

function setupFakeBrowserEnv() {
  const windowListeners = new Map();
  const docListeners = new Map();

  const root = new FakeElement({ id: 'touch-controls', classes: ['hidden'] });
  const dpad = new FakeElement({
    id: 'dpad',
    rect: { left: 10, top: 200, width: 120, height: 114 },
  });
  const dirBtns = {};
  const dirGrid = [
    ['up-left', 10, 200],
    ['up', 50, 200],
    ['up-right', 90, 200],
    ['left', 10, 238],
    ['right', 90, 238],
    ['down-left', 10, 276],
    ['down', 50, 276],
    ['down-right', 90, 276],
  ];
  for (const [dir, left, top] of dirGrid) {
    const btn = new FakeElement({
      dataset: { dir },
      classes: ['tbtn', 'dpad-btn'],
      rect: { left, top, width: 38, height: 36 },
    });
    dirBtns[dir] = btn;
    dpad.appendChild(btn);
  }
  root.appendChild(dpad);

  const attackBtn = new FakeElement({
    dataset: { action: 'attack' },
    classes: ['tbtn', 'btn-attack'],
  });
  const jumpBtn = new FakeElement({
    dataset: { action: 'jump' },
    classes: ['tbtn', 'btn-jump'],
  });
  const superBtn = new FakeElement({
    dataset: { action: 'super' },
    classes: ['tbtn', 'btn-super'],
  });
  root.appendChild(attackBtn);
  root.appendChild(jumpBtn);
  root.appendChild(superBtn);

  const byId = {
    'touch-controls': root,
    dpad,
  };

  globalThis.window = {
    innerWidth: 844,
    innerHeight: 390,
    ontouchstart: null,
    matchMedia: () => ({ matches: true }),
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    dispatch(type, evt = {}) {
      const e = {
        type,
        cancelable: true,
        preventDefault() {},
        ...evt,
      };
      for (const fn of windowListeners.get(type) || []) fn(e);
    },
  };

  globalThis.document = {
    hidden: false,
    documentElement: {},
    getElementById: (id) => byId[id] || null,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    elementFromPoint(x, y) {
      for (const btn of Object.values(dirBtns)) {
        const r = btn.getBoundingClientRect();
        if (x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height) {
          return btn;
        }
      }
      return null;
    },
  };

  return { root, dpad, dirBtns, attackBtn, jumpBtn, superBtn };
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
      unlock() {},
      toggleMute: () => false,
      playHurt() {},
      playJump() {},
      playSwitch() {},
      playPaw() {},
      playBretzelBeam() {},
      playHit() {},
      playExplosion() {},
    },
    particles: {
      spawnSlashArc() {},
      spawnHitSparks() {},
      spawnFloatingText() {},
      spawnLandingDust() {},
      spawnPawDust() {},
      spawnSwitchLightning() {},
    },
  };
}

// --- Exécution des tests ---
const dom = setupFakeBrowserEnv();
const input = new InputManager();
const touchUI = new TouchControlsUI(input, { unlock() {}, toggleMute: () => false });

// 1. Chemin mobile Bas -> accroupi + isolation clavier/frame + esquive tir bas
for (let i = 0; i < CATS_CONFIG.length; i++) {
  const cfg = CATS_CONFIG[i];
  const player = new CatController(i);
  const game = createMockGame(player);
  player.x = 100;
  player.y = GROUND_Y - player.h;
  player.onGround = true;

  // Appui tactile sur le bouton « Bas » (pointerId = 1)
  dom.dirBtns.down.dispatch('pointerdown', { pointerId: 1, clientX: 69, clientY: 294 });
  assert.equal(input.touchState.down, true, 'touchState.down doit être true après pointerdown sur Bas');
  assert.equal(input.isDown(), true, 'input.isDown() doit être true');
  assert.equal(dom.dirBtns.down.classList.contains('active'), true);

  // Simuler un relâchement clavier parasite + plusieurs frames avec endFrame()
  window.dispatch('keyup', { code: 'ArrowDown' });
  window.dispatch('keyup', { code: 'KeyS' });
  for (let f = 0; f < 10; f++) {
    player.update(1 / 60, input, game);
    touchUI.updateVisualState('playing', player);
    input.endFrame();
  }
  assert.equal(input.touchState.down, true, 'Clavier/endFrame ne doivent jamais écraser touchState.down');
  assert.equal(player.crouching, true, `${cfg.id} doit être accroupi avec mobile Bas actif`);
  assert.equal(player.getHurtbox().h, cfg.crouchHitboxH);
  assert.equal(player.getHurtbox().bottom, GROUND_Y);
  assert.equal(
    dom.attackBtn.classList.contains('crouch-locked'),
    true,
    'Le bouton ATK doit refléter le verrouillage en position accroupie'
  );

  // Micro-mouvement du pouce sur « Bas » + appui/relâchement d'un 2e doigt sur SAUT/ATK (multi-touch)
  window.dispatch('pointermove', { pointerId: 1, clientX: 70, clientY: 295 });
  dom.attackBtn.dispatch('pointerdown', { pointerId: 2, clientX: 700, clientY: 320 });
  window.dispatch('pointerup', { pointerId: 2, clientX: 700, clientY: 320 });
  assert.equal(input.touchState.down, true, 'Un autre pointerId ne doit pas annuler Bas');
  assert.equal(touchUI.dpadPointerId, 1);

  // Esquive réelle d'un tir au sol de Schnouki Soldat pendant maintien tactile Bas
  const enemy = new Schnouki('soldat', 230, 0);
  enemy.y = GROUND_Y - enemy.h;
  enemy.onGround = true;
  enemy.fireTimer = 0;
  enemy.update(1 / 60, game);
  assert.equal(game.enemyProjectiles.length, 1);

  const hpBefore = player.getActiveState().hp;
  for (let step = 0; step < 110; step++) {
    player.update(1 / 60, input, game);
    for (const ep of game.enemyProjectiles) {
      if (ep.alive) ep.update(1 / 60, game);
    }
    input.endFrame();
  }
  assert.equal(
    player.getActiveState().hp,
    hpBefore,
    `${cfg.id} accroupi via mobile Bas doit esquiver le tir au sol (0 dégât)`
  );
  assert.ok(game.enemyProjectiles[0].x + game.enemyProjectiles[0].w < player.x);

  // 2. Tir interdit accroupi : patte nue + arme dorsale strictement bloqués
  const closeEnemy = new Schnouki('soldat', player.x + 40, 0);
  closeEnemy.y = GROUND_Y - closeEnemy.h;
  game.enemies = [closeEnemy];
  game.projectiles = [];
  const enemyHpBefore = closeEnemy.hp;

  // 2a. Patte nue bloquée accroupi
  dom.attackBtn.dispatch('pointerdown', { pointerId: 3, clientX: 700, clientY: 320 });
  for (let step = 0; step < 8; step++) {
    player.update(1 / 60, input, game);
    input.endFrame();
  }
  assert.equal(closeEnemy.hp, enemyHpBefore, `${cfg.id} accroupi ne doit pas frapper à la patte`);
  assert.equal(game.projectiles.length, 0, `${cfg.id} accroupi ne doit pas projeter d'onde de patte`);
  assert.equal(player.attackAnimTimer, 0, `${cfg.id} accroupi ne doit pas lancer l'animation d'attaque`);

  // 2b. Arme dorsale bloquée accroupi (munitions préservées)
  player.equipWeapon('bretzelisateur', 18);
  for (let step = 0; step < 8; step++) {
    player.update(1 / 60, input, game);
    input.endFrame();
  }
  assert.equal(game.projectiles.length, 0, `${cfg.id} accroupi ne doit pas tirer d'arme dorsale`);
  assert.equal(player.weapon.ammo, 18, `Les munitions de ${cfg.id} ne doivent pas diminuer accroupi`);
  window.dispatch('pointerup', { pointerId: 3, clientX: 700, clientY: 320 });

  // Relâchement de Bas (pointerup sur window hors D-pad) -> le chat se relève et peut à nouveau tirer
  window.dispatch('pointerup', { pointerId: 1, clientX: 400, clientY: 50 });
  assert.equal(touchUI.dpadPointerId, null, 'pointerup sur window doit libérer dpadPointerId');
  assert.equal(input.touchState.down, false);
  player.update(1 / 60, input, game);
  input.endFrame();
  assert.equal(player.crouching, false, `${cfg.id} doit se relever après relâchement de Bas`);
  assert.equal(player.getHurtbox().h, cfg.hitboxH);
  assert.equal(player.getHurtbox().bottom, GROUND_Y);

  // Pour tester le tir à distance d'arme dorsale, éloigner l'ennemi hors de portée du combo corps-à-corps de Skunk (56 px)
  closeEnemy.x = player.x + 140;
  dom.attackBtn.dispatch('pointerdown', { pointerId: 4, clientX: 700, clientY: 320 });
  player.update(1 / 60, input, game);
  window.dispatch('pointerup', { pointerId: 4, clientX: 700, clientY: 320 });
  input.endFrame();
  assert.equal(game.projectiles.length, 1, `${cfg.id} debout doit pouvoir tirer normalement`);
  assert.equal(player.weapon.ammo, 17);
}

// 3. Test pointercancel + blur -> réappui immédiat sur Bas ne doit jamais rester bloqué
{
  const player = new CatController(0);
  const game = createMockGame(player);
  player.x = 100;
  player.y = GROUND_Y - player.h;
  player.onGround = true;

  dom.dirBtns.down.dispatch('pointerdown', { pointerId: 10, clientX: 69, clientY: 294 });
  assert.equal(input.touchState.down, true);
  window.dispatch('pointercancel', { pointerId: 10 });
  assert.equal(input.touchState.down, false);
  assert.equal(touchUI.dpadPointerId, null);

  dom.dirBtns.down.dispatch('pointerdown', { pointerId: 11, clientX: 69, clientY: 294 });
  assert.equal(input.touchState.down, true);
  window.dispatch('blur');
  assert.equal(input.touchState.down, false);
  assert.equal(touchUI.activeDir, null);
  assert.equal(touchUI.dpadPointerId, null);

  // Réappui sur Bas après blur : doit immédiatement réactiver accroupi
  dom.dirBtns.down.dispatch('pointerdown', { pointerId: 12, clientX: 69, clientY: 294 });
  player.update(1 / 60, input, game);
  assert.equal(input.touchState.down, true);
  assert.equal(player.crouching, true);
  window.dispatch('pointerup', { pointerId: 12 });
}

// 4. Vérifier que l'attaque aérienne plongeante (pogo) avec Bas maintenu en l'air reste fonctionnelle
{
  const player = new CatController(0);
  const game = createMockGame(player);
  player.x = 100;
  player.y = 130;
  player.onGround = false;
  player.vy = 20;

  const belowEnemy = new Schnouki('soldat', 100, 170);
  belowEnemy.onGround = false;
  game.enemies = [belowEnemy];
  const hpBefore = belowEnemy.hp;

  dom.dirBtns.down.dispatch('pointerdown', { pointerId: 20, clientX: 69, clientY: 294 });
  dom.attackBtn.dispatch('pointerdown', { pointerId: 21, clientX: 700, clientY: 320 });
  player.update(1 / 60, input, game);
  window.dispatch('pointerup', { pointerId: 20 });
  window.dispatch('pointerup', { pointerId: 21 });
  input.endFrame();

  assert.equal(player.crouching, false, "En l'air avec Bas, le joueur ne doit pas être accroupi");
  assert.ok(belowEnemy.hp < hpBefore, "L'attaque aérienne vers le bas doit toucher l'ennemi dessous");
  assert.equal(player.vy, -190, 'Le rebond pogo aérien vers le bas doit rester actif');
}

// 5. Vérifier l'animation CROUCH en 2 frames (*_crouch_0 -> *_crouch_1) et les sprites/manifeste
{
  const manifest = JSON.parse(
    fs.readFileSync(new URL('../public/assets/sprites/manifest.json', import.meta.url), 'utf8')
  );
  for (let i = 0; i < CATS_CONFIG.length; i++) {
    const cfg = CATS_CONFIG[i];
    const frames = manifest.animations?.[cfg.id]?.CROUCH;
    assert.deepEqual(
      frames,
      [`${cfg.id}_crouch_0`, `${cfg.id}_crouch_1`],
      `Manifeste CROUCH manquant pour ${cfg.id}`
    );
    for (const key of frames) {
      assert.ok(manifest[key]?.src, `Entrée manifeste manquante pour ${key}`);
      const fileUrl = new URL(`../public/${manifest[key].src}`, import.meta.url);
      assert.ok(fs.existsSync(fileUrl), `Fichier sprite manquant : ${manifest[key].src}`);
    }

    const player = new CatController(i);
    const game = createMockGame(player);
    player.x = 100;
    player.y = GROUND_Y - player.h;
    player.onGround = true;

    dom.dirBtns.down.dispatch('pointerdown', { pointerId: 30 + i, clientX: 69, clientY: 294 });
    // Frame 1 d'accroupissement -> transition (crouch_0)
    player.update(1 / 60, input, game);
    assert.equal(player.animator.state, 'CROUCH');
    assert.equal(player.animator.getCurrentSpriteKey(game.assets), `${cfg.id}_crouch_0`);

    // Après ~150ms -> stabilisé sur la pose basse (crouch_1), sans boucle ni écrasement artificiel
    for (let f = 0; f < 12; f++) {
      player.update(1 / 60, input, game);
    }
    assert.equal(player.animator.state, 'CROUCH');
    assert.equal(player.animator.getCurrentSpriteKey(game.assets), `${cfg.id}_crouch_1`);
    assert.ok(player.animator.scaleY > 0.95, `Pas de déformation scaleY artificielle sur ${cfg.id}`);
    window.dispatch('pointerup', { pointerId: 30 + i });
  }
}

// 6. Vérifier touch-action: none dans src/styles.css sur le dock tactile et le D-pad
{
  const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  for (const selector of ['#touch-controls', '.touch-left,\n.touch-right', '.dpad', '.tbtn', '.touch-actions']) {
    const idx = css.indexOf(selector);
    assert.ok(idx !== -1, `Sélecteur manquant dans styles.css: ${selector}`);
    const blockEnd = css.indexOf('}', idx);
    const block = css.slice(idx, blockEnd);
    assert.ok(
      block.includes('touch-action: none;'),
      `touch-action: none manquant dans ${selector}`
    );
  }
}

// 7. Protection active quand Bas est maintenu SANS bouger (et désactivée dès qu'on bouge)
{
  for (let i = 0; i < CATS_CONFIG.length; i++) {
    const cfg = CATS_CONFIG[i];
    const player = new CatController(i);
    const game = createMockGame(player);
    player.x = 100;
    player.y = GROUND_Y - player.h;
    player.onGround = true;
    player.bretzelStreak = 3;

    // 7a. Bas maintenu sans bouger -> en protection (0 dégât, streak préservé)
    dom.dirBtns.down.dispatch('pointerdown', { pointerId: 40 + i, clientX: 69, clientY: 294 });
    player.update(1 / 60, input, game);
    assert.equal(player.isProtecting(), true, `${cfg.id} doit être en protection (Bas + immobile)`);

    const hpProtected = player.getActiveState().hp;
    player.takeDamage(25, -140, game);
    assert.equal(
      player.getActiveState().hp,
      hpProtected,
      `${cfg.id} en protection ne doit subir aucun dégât`
    );
    assert.equal(player.bretzelStreak, 3, 'La protection doit préserver la série de plats');
    window.dispatch('pointerup', { pointerId: 40 + i });

    // 7b. Bas + mouvement latéral (down-right) -> plus en protection (subit des dégâts)
    dom.dirBtns['down-right'].dispatch('pointerdown', { pointerId: 50 + i, clientX: 109, clientY: 294 });
    player.update(1 / 60, input, game);
    assert.equal(player.crouching, true);
    assert.equal(
      player.isProtecting(),
      false,
      `${cfg.id} ne doit PAS être en protection lorsqu'il se déplace`
    );
    const hpMoving = player.getActiveState().hp;
    player.invulnTimer = 0;
    player.takeDamage(20, -120, game);
    assert.ok(
      player.getActiveState().hp < hpMoving,
      `${cfg.id} en déplacement (Bas + Droite) doit subir des dégâts`
    );
    window.dispatch('pointerup', { pointerId: 50 + i });
  }
}

console.log('OK: tous les tests mobile Bas, accroupi 2 frames + protection immobile, tir interdit accroupi et pogo aérien sont validés !');
