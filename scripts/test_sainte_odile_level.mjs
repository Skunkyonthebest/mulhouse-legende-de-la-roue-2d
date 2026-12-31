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
  'src/levels/legends/sainte-odile/cliffAscentPhase.js',
  'src/levels/legends/sainte-odile/sainteOdileIntro.js',
  'src/levels/legends/sainte-odile/sceneFluidity.js',
  'src/levels/legends/sainte-odile/poeSprite.js',
]) {
  assert.equal(fs.readFileSync(file, 'utf8').includes('MSO'), false, `MSO interdit dans ${file}`);
}
const fluiditySrc = fs.readFileSync('src/levels/legends/sainte-odile/sceneFluidity.js', 'utf8');
assert.equal(fluiditySrc.includes('buildHorizontalSeamBridge'), false, 'Aucun pont miroir horizontal autorisé');
assert.equal(fluiditySrc.includes('buildVerticalSeamBridge'), false, 'Aucun pont miroir vertical autorisé');
assert.equal(fluiditySrc.includes('half - 1 -'), false, 'Aucun échantillonnage miroir autorisé');
for (const png of [
  'public/assets/sprites/poe-sheet.png',
  'public/assets/sprites/sainte-odile/intro-01-panorama-mont.png',
  'public/assets/sprites/sainte-odile/intro-02-schnoukis-sabotage.png',
  'public/assets/sprites/sainte-odile/boss-machine-extraction.png',
  'public/assets/sprites/sainte-odile/climb-01-pied-falaise.png',
  'public/assets/sprites/sainte-odile/climb-02-paroi-gres.png',
  'public/assets/sprites/sainte-odile/climb-03-crete-arche.png',
  'public/assets/sprites/sainte-odile/03-clairiere-vanne-sec.png',
  'public/assets/sprites/sainte-odile/09-ouverture-sas.png',
  'public/assets/sprites/sainte-odile/10-aqueduc-cascade-sec.png',
  'public/assets/sprites/sainte-odile/11-grotte-source-sec.png',
  'public/assets/sprites/sainte-odile/13-source-liberee.png',
  'public/assets/sprites/sainte-odile/14-salle-pompe.png',
  'public/assets/sprites/sainte-odile/19-delivrance-odile.png',
  'public/assets/sprites/sainte-odile/20-envol-bob.png',
]) {
  assert.equal(fs.existsSync(png), true, `Décor peint manquant : ${png}`);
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

// 2. Entrée Tableau 01 + cinématique d'intro 6 écrans + 20 tableaux 9 600 px
const game = createMockGame();
const stage = new SainteOdileStage();
stage.enter(game, { tab: 1, demoSeed: true });
assert.equal(game.mode, SAINTE_ODILE_STAGE);
assert.equal(game.level.width, 9600);
assert.equal(stage.scenes.length, 20);
assert.ok(stage.climbWalls.length >= 2, 'Doit contenir les parois d’escalade Coco (Tabs 04, 15)');
assert.equal(stage.sourceGauge, 0);
assert.equal(stage.intro.active, true, 'La cinématique d’intro 6 écrans doit se lancer sur Tab 01');
assert.equal(stage.intro.slideIndex, 0);

// Parcours les 6 écrans d'intro jusqu'à la prise en main sur Tab 01
for (let s = 0; s < 6; s++) {
  assert.equal(stage.intro.slideIndex, s);
  stage.intro.revealedChars = 999; // Texte affiché complet
  game.input.justPressed.add('Enter');
  stage.update(0.016, game);
  game.input.endFrame();
}
for (let f = 0; f < 30 && stage.intro.active; f++) {
  stage.update(0.02, game);
  game.input.endFrame();
}
assert.equal(stage.intro.active, false, 'La fin du 6e écran doit rendre la main sur Tab 01');
assert.equal(stage.intro.completed, true);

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

// 4. Tab 06 nettoyé (0 mur procédural) + Falaise verticale peinte entre Tab 07 et Tab 08 (L'Arche)
const tab06Walls = stage.climbWalls.filter((w) => w.sceneId === '06-cretes-escalade');
assert.equal(tab06Walls.length, 0, 'Tab 06 ne doit plus avoir de murs rectangulaires collés par-dessus');

stage.warpToTableau(7, game);
const stelesArena = stage.arenas.find((a) => a.id === 'arena_steles');
stelesArena.started = true;
stelesArena.cleared = true;
game.player.x = 3340;
stage.update(0.016, game);
assert.equal(stage.cliffAscent.active, true, 'Sortir à droite de Tab 07 doit lancer la Falaise vers l’Arche');
assert.equal(game.player.activeIndex, 2, 'Coco doit prendre automatiquement le relais pour l’ascension');
assert.equal(game.level.height, 810, 'La falaise peinte doit couvrir 3 écrans verticaux (810 px)');

// Vérifie un vrai wall-jump de Coco contre la paroi peinte droite de la gorge (x = 338, y = 450)
game.player.x = 338 - game.player.w + 2;
game.player.y = 450;
game.player.vx = 180;
game.player.vy = 20;
game.player.onGround = false;
game.player.coyoteTimer = 0;
stage.update(0.016, game);
assert.equal(game.player.touchingWall, 1, 'Coco doit détecter le contact avec la paroi peinte droite');
game.input.justPressed.add('ArrowUp');
game.input.keys.add('ArrowUp');
stage.update(0.016, game);
game.input.keys.delete('ArrowUp');
assert.ok(game.player.vy < -250, 'Coco doit déclencher un vrai wall-jump ascendant');
assert.ok(game.player.vx < -100, 'Le wall-jump doit projeter Coco vers la paroi opposée');

// Vérifie suivi caméra vertical, validation du plateau sommital (y = 112) & débouché direct sur Tab 08 (L'Arche)
game.player.x = 260;
game.player.y = 112 - game.player.h;
game.player.vx = 0;
game.player.vy = 0;
game.player.onGround = true;
for (let f = 0; f < 25; f++) {
  stage.update(0.05, game);
  game.input.endFrame();
}
assert.equal(stage.cliffAscent.summitReached, true, 'Atteindre le plateau (y=112) doit valider le Sommet');
assert.ok(game.camera.y < 100, 'La caméra doit suivre Coco tout en haut de la falaise');

// Traversée de l'arche peinte en haut à droite -> arrivée directe sur Tab 08 (08-arche-glyphes)
game.player.x = 452 - game.player.w;
game.player.y = 112 - game.player.h;
for (let f = 0; f < 25; f++) {
  stage.update(0.05, game);
  game.input.endFrame();
}
assert.equal(stage.cliffAscent.active, false, 'Franchir l’arche sommitale doit clore la phase d’escalade');
assert.equal(stage.cliffAscentCompleted, true, 'L’ascension vers l’Arche doit être marquée accomplie');
assert.equal(stage.getCurrentScene(game.player.x + game.player.w / 2).id, '08-arche-glyphes', 'Coco doit déboucher directement devant l’Arche (Tab 08)');

// 4b. Halte Poe #1 sur le Seuil de grès (Tab 08, Frame 03) -> Ouverture du Sas (Tab 09, Frame 05)
game.player.x = 3480;
stage.update(0.016, game);
assert.equal(game.mode, POE_PATRIMOINE_MODAL, 'Halte Poe #1 devant l’Arche doit ouvrir la fenêtre RPG 16-bit');
assert.equal(game.poeModal.monumentId, 'poe_mur_paien');
game.poeModal.close(true);
assert.equal(game.mode, SAINTE_ODILE_STAGE);

// 5. Progression jauge Source : 25 % (Vanne) -> 50 % (Mastermind Arche) -> 75 % (Pipe Dream Source) -> 100 % (Pompe détruite)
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

stage.warpToTableau(9, game);
assert.equal(stage.sasOpened, true, 'Tab 09 doit déclencher l’Ouverture du Sas');

stage.sourceRestored = false;
assert.equal(stage.openSourcePuzzle(game), true);
stage.pipeDream.puzzle.solveAllPath();
stage.pipeDream._handleSolved(null);
assert.equal(stage.sourceRestored, true);
assert.equal(stage.sourceGaugeTarget, 75);
stage.pipeDream.close(false);

stage.warpToTableau(13, game);
assert.equal(stage.sourceWavePlayed, true, 'Tab 13 doit déclencher le déferlement de La Source libérée');

// 6. Boss Tableau 14 : Machine d'Extraction + soutien aérien automatique de Bob -> Destruction -> 100 %
stage.warpToTableau(14, game);
assert.ok(game.boss instanceof ForeuseHydroSchnouki, 'La Machine d’Extraction doit apparaître sur Tab 14');
assert.equal(stage.finalePhase, 'boss');

// Passage Phase 2 (bouclier hydraulique) + souffle de feu automatique de Bob qui brise le blindage
for (let i = 0; i < 25; i++) game.boss.update(0.05, game);
assert.equal(game.boss.entering, false);
game.boss.takeDamage(game.boss.maxHp * 0.55, game);
assert.equal(game.boss.phase, 2, 'La Machine doit passer en Phase 2 sous 52 % PV');
assert.ok(game.boss.shieldHp > 0, 'Bouclier hydraulique actif en Phase 2');

// Fait avancer le chrono jusqu'au passage aérien de Bob (crache le feu et brise le bouclier)
for (let i = 0; i < 120 && game.boss.shieldHp > 0; i++) {
  game.boss.update(0.05, game);
}
assert.ok(game.boss.bobStrikeCount >= 1, 'Bob doit effectuer un passage aérien automatique');
assert.equal(game.boss.shieldHp, 0, 'Le souffle de feu de Bob doit briser le blindage hydraulique');

// Destruction de la Machine -> Source 100 % -> retour exploration vers le Couvent
game.boss.takeDamage(game.boss.maxHp + 500, game);
assert.equal(game.boss.dying, true);
for (let i = 0; i < 60; i++) stage.update(0.05, game);
assert.equal(stage.bossDefeated, true);
assert.equal(stage.pumpDestroyed, true);
assert.equal(stage.sourceGaugeTarget, 100, 'Détruire la Machine d’Extraction doit porter la Source à 100 %');
assert.equal(stage.finalePhase, 'explore', 'La voie doit s’ouvrir vers le Sanctuaire de Hohenbourg');

// 7. Épilogue Tabs 19-20 : Délivrance d'Odile + Halte Poe #3 -> Envol crépusculaire avec Bob -> Fin chapitre
stage.warpToTableau(19, game);
game.player.x = 8800;
stage.update(0.016, game);
assert.equal(stage.statueFreed, true, 'Arriver sur Tab 19 doit déclencher la Délivrance d’Odile');
for (let i = 0; i < 40 && game.mode !== POE_PATRIMOINE_MODAL; i++) {
  stage.update(0.05, game);
}
assert.equal(game.mode, POE_PATRIMOINE_MODAL);
assert.equal(game.poeModal.monumentId, 'poe_couvent_hohenbourg');
game.poeModal.close(true);
assert.equal(stage.finalePhase, 'bob_exit', 'Bob doit décoller sur Tab 20 après la Halte Poe #3');

for (let i = 0; i < 90 && stage.finalePhase !== 'chapter_complete'; i++) {
  stage.update(0.05, game);
}
assert.equal(stage.finalePhase, 'chapter_complete');
assert.ok(game.unlocked.includes('source-sainte-odile'));

// 8. Fluidité & zones bornées : zéro débordement entre ambiances opposées + fondus inter-zones
stage.warpToTableau(8, game);
stage.archUnlocked = true;
stage.triggeredPoeStops.add('poe_mur_paien');
assert.equal(stage.currentZone.id, 'zone_arche');
game.player.x = 3810;
stage.update(0.016, game);
assert.equal(stage.zoneTransition.active, true, 'Sortir de l’Arche déverrouillée doit déclencher un fondu doux vers le Sas');
assert.equal(game.camera.x, 3360, 'La caméra sur Tab 08 ne doit jamais déborder sur le Sas avant le fondu');
for (let i = 0; i < 40 && stage.zoneTransition.active; i++) stage.update(0.02, game);
assert.equal(stage.currentZone.id, 'zone_sas', 'Le fondu de l’Arche doit basculer proprement dans la zone du Sas (Tab 09)');
assert.equal(stage.sasOpened, true);

// Passage Tab 09 (Sas) -> Tab 10 (Sentier escarpé) par fondu doux
game.player.x = 4290;
stage.update(0.016, game);
assert.equal(stage.zoneTransition.active, true, 'Sortir du Sas doit déclencher un fondu doux vers le Sentier (Tab 10)');
for (let i = 0; i < 40 && stage.zoneTransition.active; i++) stage.update(0.02, game);
assert.equal(stage.currentZone.id, 'zone_source');

// Passage Tab 13 (Source libérée, jour) -> Tab 14 (Salle de la Pompe, crépuscule) : zéro débordement avant fondu
stage.warpToTableau(13, game);
stage.sourceRestored = true;
assert.equal(stage.currentZone.id, 'zone_source');
game.player.x = 6100;
for (let i = 0; i < 10; i++) stage.update(0.02, game);
assert.ok(game.camera.x <= 5760, 'La caméra sur Tab 13 ne doit jamais laisser apparaître la Salle de la Pompe crépusculaire');
game.player.x = 6212;
stage.update(0.016, game);
assert.equal(stage.zoneTransition.active, true, 'Sortir de Tab 13 doit déclencher le fondu crépusculaire vers la Pompe');
for (let i = 0; i < 45 && stage.zoneTransition.active; i++) stage.update(0.02, game);
assert.equal(stage.currentZone.id, 'zone_pompe');
assert.equal(stage.bossSpawned, true);

// 9. Mise en scène « Grâce à nous, la Source coule à nouveau » : décors à sec -> ouverture vanne -> célébration Grotte
{
  const g2 = createMockGame();
  const s2 = new SainteOdileStage();
  s2.enter(g2, { tab: 3, demoSeed: true, skipIntro: true });

  // 9a. Tous les tableaux d'eau (Tabs 03, 11, 12) démarrent bien à sec (0)
  assert.equal(s2.getSceneWaterProgress('03-clairiere-vanne'), 0, 'Tab 03 doit démarrer à sec');
  assert.equal(s2.getSceneWaterProgress('10-aqueduc-cascade'), 0, 'Tab 11 Aqueduc doit démarrer à sec');
  assert.equal(s2.getSceneWaterProgress('11-grotte-source'), 0, 'Tab 12 Grotte doit démarrer à sec');

  // 9b. Ouverture volontaire de la vanne Tab 03 par coup de patte (ControlLeft)
  const clairiere = s2.arenas.find((a) => a.id === 'arena_clairiere');
  if (clairiere) {
    clairiere.started = true;
    clairiere.cleared = true;
  }
  g2.player.x = 1250;
  g2.player.y = g2.level.groundY - g2.player.h;
  const valvePrompt = s2._getNearbyPrompt(g2.player);
  assert.ok(valvePrompt && valvePrompt.id === 'valve' && valvePrompt.label.includes('ATK'), 'Invite [ATK / ENTRÉE] attendue devant la vanne');
  g2.input.justPressed.add('ControlLeft');
  s2.update(0.016, g2);
  g2.input.endFrame();
  assert.equal(s2.valveOpened, true, 'Un coup de patte devant la vanne doit l’ouvrir');
  assert.ok(s2.valveAnimTimer > 0, 'Le volant doit tourner visuellement à l’ouverture');
  for (let i = 0; i < 30; i++) s2.update(0.05, g2);
  assert.equal(s2.getSceneWaterProgress('03-clairiere-vanne'), 1, 'L’eau de la vanne doit atteindre 100 %');

  // 9c. Tab 11 reste à sec avant la Grotte, puis Tab 12 lance la célébration en direct (~3,2 s) avec éjection du bouchon Schnouki
  s2.warpToTableau(12, g2);
  s2.triggeredPoeStops.add('poe_source_sainte_odile');
  assert.equal(s2.getSceneWaterProgress('10-aqueduc-cascade'), 0, 'Aqueduc toujours à sec avant Pipe Dream');
  assert.equal(s2.getSceneWaterProgress('11-grotte-source'), 0, 'Grotte toujours à sec avant Pipe Dream');
  assert.equal(s2.sourcePlugEjected, false, 'Le bouchon Schnouki doit bloquer le bec avant Pipe Dream');

  assert.equal(s2.openSourcePuzzle(g2), true);
  s2.pipeDream.puzzle.solveAllPath();
  s2.pipeDream._handleSolved(g2.audio);
  s2.pipeDream.close(false);
  assert.equal(s2.sourceRestored, true);
  assert.equal(s2.sourceCelebrationActive, true, 'La mini-séquence de célébration doit démarrer dès la sortie du Pipe Dream');
  assert.equal(s2.sourceWaterProgress, 0, 'Le jaillissement doit progresser depuis 0');

  // Avance à t = 0,45 s : bouchon Schnouki éjecté !
  for (let i = 0; i < 9; i++) s2.update(0.05, g2);
  assert.equal(s2.sourcePlugEjected, true, 'Le bouchon Schnouki doit sauter à t >= 0,36 s');

  // Avance à t = 1,45 s : l'eau jaillit progressivement (0 < progress < 1)
  for (let i = 0; i < 20; i++) s2.update(0.05, g2);
  assert.ok(s2.sourceWaterProgress > 0.4 && s2.sourceWaterProgress < 1, 'L’eau doit monter progressivement pendant la célébration');

  // Avance jusqu'à la fin auto (~3,2 s) : Aqueduc + Grotte à 100 % et retour au contrôle joueur
  for (let i = 0; i < 45 && s2.sourceCelebrationActive; i++) s2.update(0.05, g2);
  assert.equal(s2.sourceCelebrationActive, false, 'La célébration doit se conclure proprement après ~3,2 s');
  assert.equal(s2.getSceneWaterProgress('11-grotte-source'), 1, 'Grotte de la Source 100 % en eau');
  assert.equal(s2.getSceneWaterProgress('10-aqueduc-cascade'), 1, 'Aqueduc en terrasses 100 % remis en eau');
}

// 10. Fidélité historique, géographique & architecturale (Word + JSON OpenStreetMap)
{
  for (const file of [
    'src/levels/legends/sainte-odile/manifest.json',
    'src/levels/legends/sainte-odile/sainteOdileIntro.js',
    'src/levels/legends/sainte-odile/pipeDreamSource.js',
    'src/levels/legends/sainte-odile/sourcePreviewStage.js',
    'src/levels/legends/sainte-odile/sainteOdileStage.js',
    'src/data/poe-patrimoine-dialogues.json',
  ]) {
    assert.equal(fs.readFileSync(file, 'utf8').includes('683'), false, `Ancienne altitude 683 m interdite dans ${file}`);
  }
  const murPages = dialogues.poe_mur_paien.pages.join(' ');
  assert.ok(murPages.includes('675') && murPages.includes('681'), 'Poe #1 doit citer la datation 675-681 des tenons en chêne');
  const srcPages = dialogues.poe_source_sainte_odile.pages.join(' ');
  assert.ok(srcPages.includes('678'), 'Poe #2 doit indiquer 678 m');
  const couventPages = dialogues.poe_couvent_hohenbourg.pages.join(' ');
  assert.ok(
    couventPages.includes('1687') && couventPages.includes('1924') && couventPages.includes('1935'),
    'Poe #3 doit distinguer 1687, 1924 et 1935 sans anachronisme'
  );
  const patrimoineText = fs.readFileSync('src/data/patrimoine.json', 'utf8');
  assert.ok(patrimoineText.includes('OpenStreetMap'), 'Le crédit OpenStreetMap ODbL doit figurer dans patrimoine.json');
}

console.log('✓ Niveau complet Mont Sainte-Odile (20 tableaux + falaise 3 écrans, fidélité historique/OSM, décors à sec -> source rétablie, Boss + Bob & épilogue) validé !');
