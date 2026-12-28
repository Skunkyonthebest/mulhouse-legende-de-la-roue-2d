import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SainteOdileStage, SAINTE_ODILE_STAGE } from '../src/levels/legends/sainte-odile/sainteOdileStage.js';
import { ForeuseHydroSchnouki } from '../src/levels/legends/sainte-odile/hydroDrillBoss.js';
import { PoePatrimoineModal, POE_PATRIMOINE_MODAL } from '../src/ui/poePatrimoineModal.js';
import { Camera2D } from '../src/core/camera2d.js';
import { CatController } from '../src/player/catController.js';
import { InputManager } from '../src/core/input.js';
import { ParticleSystem } from '../src/entities/particles.js';

// 1. Vérification dialogues Poe Mont Sainte-Odile & absence totale de MSO-xx
const dialogues = JSON.parse(fs.readFileSync('src/data/poe-patrimoine-dialogues.json', 'utf8'));
for (const key of ['poe_mur_paien', 'poe_source_sainte_odile', 'poe_couvent_hohenbourg']) {
  assert.ok(dialogues[key], `Dialogue Poe manquant : ${key}`);
  assert.ok(Array.isArray(dialogues[key].pages) && dialogues[key].pages.length >= 3);
}
for (const file of [
  'src/levels/legends/sainte-odile/manifest.json',
  'src/levels/legends/sainte-odile/sainteOdileStage.js',
  'src/levels/legends/sainte-odile/hydroDrillBoss.js',
]) {
  assert.equal(fs.readFileSync(file, 'utf8').includes('MSO'), false, `MSO interdit dans ${file}`);
}

function createMockGame() {
  const unlocked = [];
  return {
    unlocked,
    score: 0,
    level: null,
    mode: 'playing',
    preModalMode: 'playing',
    isMobileView: false,
    player: new CatController(0),
    input: new InputManager(),
    camera: new Camera2D(7200),
    poeModal: new PoePatrimoineModal(),
    superCutIn: { update() {}, isActive() { return false; } },
    assets: { get() { return null; }, getCatAnimations() { return null; } },
    audio: {
      playJump() {},
      playPaw() {},
      playSwitch() {},
      playHit() {},
      playHurt() {},
      playExplosion() {},
      playPickup() {},
      playGo() {},
      playBretzelBeam() {},
      _tone() {},
    },
    loop: { triggerHitStop() {} },
    particles: new ParticleSystem(),
    touchUI: { updateVisualState() {} },
    fleeingCrowd: { clear() {} },
    carnet: { open: false, toggle() {}, update() {}, unlock(id) { unlocked.push(id); } },
    enemies: [],
    destructibles: [],
    hostages: [],
    collectibles: [],
    projectiles: [],
    enemyProjectiles: [],
    stormZones: [],
    boss: null,
    bob: null,
  };
}

// 2. Entrée Tableau 01 + 15 tableaux 7 200 px + 3 parois d'escalade Coco
const game = createMockGame();
const stage = new SainteOdileStage();
stage.enter(game, { tab: 1, demoSeed: true });
assert.equal(game.mode, SAINTE_ODILE_STAGE);
assert.equal(game.level.width, 7200);
assert.equal(stage.scenes.length, 15);
assert.ok(stage.climbWalls.length >= 3, 'Doit contenir les parois d’escalade Coco (Tabs 04, 06, 12)');
assert.equal(stage.sourceGauge, 0);

// Exécute quelques frames réelles sur Tab 01
for (let f = 0; f < 5; f++) {
  stage.update(0.016, game);
  game.input.endFrame();
}

// 3. Auto-switch Coco devant la paroi d'escalade du Tableau 04
stage.warpToTableau(4, game);
game.player.switchTo(0, game, true); // Force Skunk
assert.equal(game.player.activeIndex, 0);
const wallTab04 = stage.climbWalls.find((w) => w.sceneId === '04-montee-murets');
assert.ok(wallTab04);
game.player.x = wallTab04.x - game.player.w - 4;
game.player.y = wallTab04.y + 40;
game.player.onGround = false; // En train d'aborder la paroi
stage.update(0.016, game);
assert.equal(game.player.activeIndex, 2, 'Coco doit prendre automatiquement le relais à l’escalade');

// 4. Halte Poe #1 (Mur païen, Tab 05) ouvre POE_PATRIMOINE_MODAL
stage.warpToTableau(5, game);
game.player.x = 2120;
stage.update(0.016, game);
assert.equal(game.mode, POE_PATRIMOINE_MODAL, 'Halte Poe #1 doit ouvrir la fenêtre RPG 16-bit');
assert.equal(game.poeModal.monumentId, 'poe_mur_paien');
game.poeModal.close(true);
assert.equal(game.mode, SAINTE_ODILE_STAGE, 'La fermeture de Poe doit rendre la main à Mont Sainte-Odile');

// 4b. Grande Falaise verticale (Tab 06) : chemin bas bloqué, wall-jump Coco, suivi caméra vertical & Sommet (-240)
stage.warpToTableau(6, game);
assert.equal(game.player.activeIndex, 2, 'Tab 06 doit basculer automatiquement sur Coco');
const tab06Walls = stage.climbWalls.filter((w) => w.sceneId === '06-cretes-escalade');
assert.equal(tab06Walls.length, 4, 'Tab 06 doit comporter 4 parois (2 cheminées + falaise bloquante)');
const blockingCliff = tab06Walls.find((w) => w.id === 'paroi-falaise-bloquante');
assert.ok(blockingCliff && blockingCliff.h >= 400, 'La falaise bloquante doit monter sur plus de 400 px');

// Vérifie que marcher au sol ne permet PAS de traverser la falaise (arrêt contre mur droit bas x=2666)
game.input.keys.add('ArrowRight');
for (let f = 0; f < 120; f++) {
  stage.update(0.016, game);
  game.input.endFrame();
}
game.input.keys.delete('ArrowRight');
assert.ok(game.player.x + game.player.w <= 2668, 'Le chemin bas doit être bloqué par les parois de la falaise');

// Vérifie un vrai wall-jump de Coco dans la cheminée basse (contre Mur Droit x=2666) + suivi caméra vertical
game.enemyProjectiles.length = 0;
game.player.activeIndex = 2;
game.player.hurtTimer = 0;
game.player.x = 2666 - game.player.w + 2;
game.player.y = 40;
game.player.vx = 180;
game.player.vy = 20;
game.player.onGround = false;
game.player.coyoteTimer = 0;
stage.update(0.016, game);
assert.equal(game.player.touchingWall, 1, 'Coco doit détecter le contact avec la paroi droite');
game.input.justPressed.add('ArrowUp');
game.input.keys.add('ArrowUp');
stage.update(0.016, game);
game.input.keys.delete('ArrowUp');
assert.ok(game.player.vy < -250, 'Coco doit déclencher un vrai wall-jump ascendant');
assert.ok(game.player.vx < -100, 'Le wall-jump doit projeter Coco vers la paroi opposée');

// Vérifie suivi caméra vertical en hauteur & validation du Belvédère Sommet (y = -240)
game.player.x = 2770;
game.player.y = -240 - game.player.h;
game.player.vy = 0;
game.player.onGround = true;
for (let f = 0; f < 25; f++) {
  stage.update(0.05, game);
  game.input.endFrame();
}
assert.equal(stage.cliffSummitReached, true, 'Atteindre le belvédère (-240) doit valider le Sommet du Mur païen');
assert.ok(game.camera.y < -200, 'La caméra doit suivre Coco en hauteur jusqu’au sommet');

// 5. Progression jauge Source : 25 % (Vanne) -> 50 % (Mastermind Arche) -> 100 % (Pipe Dream Source)
stage.valveOpened = false;
stage.sourceGauge = 0;
stage.sourceGaugeTarget = 0;
stage._openForestValve(game);
assert.equal(stage.sourceGaugeTarget, 25);

stage.archUnlocked = false;
assert.equal(stage.openArchPuzzle(game), true);
stage.mastermind.puzzle.secret.forEach((s, i) => stage.mastermind.puzzle.placeSymbol(s, i));
stage.mastermind._triggerSubmit(null);
assert.equal(stage.archUnlocked, true);
assert.equal(stage.sourceGaugeTarget, 50);
stage.mastermind.close(false);

stage.sourceRestored = false;
assert.equal(stage.openSourcePuzzle(game), true);
stage.pipeDream.puzzle.solveAllPath();
stage.pipeDream._handleSolved(null);
assert.equal(stage.sourceRestored, true);
assert.equal(stage.sourceGaugeTarget, 100);
stage.pipeDream.close(false);

// 6. Climax Tableau 15 : Boss Foreuse Hydro-Schnouki -> Phase 2 -> Victoire -> Halte Poe #3 -> Envol Bob -> Fin
stage.warpToTableau(15, game);
assert.ok(game.boss instanceof ForeuseHydroSchnouki, 'Le Boss Foreuse Hydro-Schnouki doit apparaître sur Tab 15');
assert.equal(stage.finalePhase, 'boss');

// Fait atterrir le Boss puis déclenche Phase 2 (bouclier) puis destruction
for (let i = 0; i < 60; i++) game.boss.update(0.05, game);
assert.equal(game.boss.entering, false);
game.boss.takeDamage(game.boss.maxHp * 0.55, game);
assert.equal(game.boss.phase, 2, 'Le Boss doit passer en Phase 2 sous 50 % PV');
assert.ok(game.boss.shieldHp > 0, 'Bouclier hydraulique actif en Phase 2');

game.boss.takeDamage(game.boss.maxHp + 500, game);
assert.equal(game.boss.dying, true);
for (let i = 0; i < 50; i++) stage.update(0.05, game);
assert.equal(stage.bossDefeated, true);
assert.equal(stage.statueFreed, true);

// Avance jusqu'à la Halte Poe #3 (Couvent du Hohenbourg)
for (let i = 0; i < 40 && game.mode !== POE_PATRIMOINE_MODAL; i++) {
  stage.update(0.05, game);
}
assert.equal(game.mode, POE_PATRIMOINE_MODAL);
assert.equal(game.poeModal.monumentId, 'poe_couvent_hohenbourg');
game.poeModal.close(true);
assert.equal(stage.finalePhase, 'bob_exit', 'Bob doit décoller après la Halte Poe #3');

// Termine l'envol Bob jusqu'à l'écran de fin de chapitre
for (let i = 0; i < 80 && stage.finalePhase !== 'chapter_complete'; i++) {
  stage.update(0.05, game);
}
assert.equal(stage.finalePhase, 'chapter_complete');
assert.ok(game.unlocked.includes('source-sainte-odile'));

console.log('✓ Niveau complet Mont Sainte-Odile (15 tableaux, auto-switch Coco, 3 haltes Poe, 2 mini-jeux, Boss Foreuse Hydro & envol Bob) validé !');
