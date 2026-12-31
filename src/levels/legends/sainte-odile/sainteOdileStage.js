// Chapitre jouable complet — « Mont Sainte-Odile » (15 tableaux, 7 200 px, 480x270)
// Enchaîne les 4 zones : Forêt (1-4) -> Mur païen & Arche (5-8) -> Aqueducs & Source (9-12) -> Terrasse & Couvent (13-15)
// Avec : auto-switch Coco en escalade, 3 haltes Poe RPG 16-bit, Vanne 25 %, Mastermind Arche 50 %,
// Pipe Dream Source 100 %, combats Schnoukis, Boss Foreuse Hydro-Schnouki, libération Sainte Odile & envol Bob.
// Zéro modification de physics.js, catController.js, animator.js ou Mulhouse Acte 1A.

import { VIEW_W, VIEW_H } from '../../../core/camera2d.js';
import { Schnouki } from '../../../entities/schnouki.js';
import { DestructibleCrate } from '../../../entities/destructible.js';
import { Collectible } from '../../../entities/collectible.js';
import { POE_PATRIMOINE_MODAL } from '../../../ui/poePatrimoineModal.js';
import manifest from './manifest.json' with { type: 'json' };
import { MastermindArcheModal, drawArchGlyphIcon } from './mastermindArche.js';
import { PipeDreamSourceModal } from './pipeDreamSource.js';
import { MachineExtractionSchnouki, preloadBossSprite } from './hydroDrillBoss.js';
import { CliffAscentPhase } from './cliffAscentPhase.js';
import { SainteOdileIntroSequence } from './sainteOdileIntro.js';
import {
  SainteOdileFluidityRenderer,
  ZoneTransitionController,
  getZoneForOrder,
  getZoneForX,
  clampCameraToZone,
} from './sceneFluidity.js';
import { drawPoeSprite, preloadPoeSprite, POE_STATES } from './poeSprite.js';

export const SAINTE_ODILE_STAGE = 'SAINTE_ODILE_STAGE';

function hitRect(x, y, r) {
  return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export class SainteOdileStage {
  constructor() {
    this.manifest = manifest;
    this.scenes = manifest.scenes || [];
    this.images = new Map();
    this.dryImages = new Map();
    this.loadedCount = 0;

    // 2 mini-jeux sans chrono intégrés directement au parcours
    const scene08 = this.scenes.find((s) => s.id === '08-arche-glyphes');
    const scene12 = this.scenes.find((s) => s.id === '11-grotte-source');
    this.mastermind = new MastermindArcheModal({
      slots: scene08?.puzzle?.slots || 4,
      symbols: scene08?.puzzle?.symbols,
      poeHintAfterTries: scene08?.puzzle?.poeHintAfterTries ?? 3,
    });
    this.pipeDream = new PipeDreamSourceModal({
      cols: scene12?.puzzle?.cols || 5,
      rows: scene12?.puzzle?.rows || 4,
    });

    // Cinématique d'introduction illustrée (6 écrans) + Phase d'ascension verticale 3 écrans
    this.intro = new SainteOdileIntroSequence();
    this.cliffAscent = new CliffAscentPhase();
    this.cliffAscentCompleted = false;
    this._savedWorldState = null;

    // Fluidité visuelle : bandes tramées 16-bit, parallaxe d'avant-plan, 7 zones bornées & fondus doux
    this.fluidity = new SainteOdileFluidityRenderer();
    this.zoneTransition = new ZoneTransitionController();
    this.currentZone = getZoneForOrder(1);
    this.camLookAhead = 0;

    this.active = false;
    this.animTime = 0;
    this.demoSeed = false;

    // Progression Source de Sainte-Odile : 0 % -> 25 % (Vanne) -> 50 % (Arche/Sas) -> 75 % (Source) -> 100 % (Pompe détruite)
    this.sourceGauge = 0;
    this.sourceGaugeTarget = 0;
    this.valveOpened = false;
    this.valveAnimTimer = 0;
    this.valveWaterProgress = 0;
    this.archUnlocked = false;
    this.sourceRestored = false;
    this.sourceWaterProgress = 0;
    this.sourceCelebrationActive = false;
    this.sourceCelebrationTimer = 0;
    this.sourceCelebrationDuration = 3.2;
    this.sourcePlugEjected = false;
    this.sourcePlugFly = null;
    this.sourceSoundPlayed = false;
    this.sasOpened = false;
    this.sasAnimTimer = 0;
    this.sourceWavePlayed = false;
    this.sourceWaveTimer = 0;
    this.pumpDestroyed = false;

    // État des 3 haltes Poe RPG 16-bit et des arènes
    this.triggeredPoeStops = new Set();
    this.arenas = [];
    this.activeArena = null;
    this.climbWalls = [];

    // Boss Tab 14 (Machine d'Extraction + Bob) & Épilogue Tabs 18-20 (Sanctuaire -> Délivrance d'Odile -> Envol Bob)
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.statueFreed = false;
    this.finalePhase = 'explore'; // 'explore' | 'boss' | 'statue_freed' | 'poe_finale' | 'bob_exit' | 'chapter_complete'
    this.finaleTimer = 0;
    this.bobExitX = 7076;
    this.bobExitY = 174;

    this.flashTimer = 0;
    this.flashColor = '255, 245, 180';
    this.goArrowTimer = 0;
    this.toast = null;
    this.cocoSwitchCooldown = 0;

    // Particules ambiantes & effets locaux
    this.ambientMotes = Array.from({ length: 14 }, (_, i) => ({
      x: (i * 37 + 15) % VIEW_W,
      y: 34 + ((i * 29) % 186),
      speedY: 4 + (i % 4) * 1.5,
      phase: i * 0.65,
    }));
    this.waterDrops = Array.from({ length: 14 }, (_, i) => ({
      x: i < 6 ? 200 + ((i * 4) % 16) : 444 + ((i * 3) % 16),
      y: i < 6 ? 182 + ((i * 5) % 24) : 176 + ((i * 8) % 52),
      vy: 38 + (i % 4) * 10,
      zone: i < 6 ? 'basin' : 'cascade',
    }));

    // Boutons d'interaction écran (480x270)
    this.promptZone = { x: 132, y: 98, w: 216, h: 20 };
    this.continueChapterBtn = { x: 126, y: 194, w: 228, h: 26 };
  }

  _preloadAllTableaux() {
    if (typeof Image === 'undefined') return;
    preloadBossSprite();
    preloadPoeSprite();
    for (const sc of this.scenes) {
      if (!this.images.has(sc.id)) {
        const img = new Image();
        img.onload = () => {
          if (img.naturalWidth > 0) this.loadedCount += 1;
        };
        img.src = `./${this.manifest.basePath}/${sc.file}`;
        this.images.set(sc.id, img);
      }
      if (sc.dryFile && !this.dryImages.has(sc.id)) {
        const dryImg = new Image();
        dryImg.src = `./${this.manifest.basePath}/${sc.dryFile}`;
        this.dryImages.set(sc.id, dryImg);
      }
    }
  }

  getSceneWaterProgress(sceneId) {
    if (sceneId === '03-clairiere-vanne') {
      return this.valveOpened ? Math.max(0, Math.min(1, this.valveWaterProgress)) : 0;
    }
    if (sceneId === '10-aqueduc-cascade' || sceneId === '11-grotte-source') {
      return this.sourceRestored ? Math.max(0, Math.min(1, this.sourceWaterProgress)) : 0;
    }
    return 1;
  }

  /**
   * Construit l'objet niveau AABB complet (7 200 px, plateformes + murs d'escalade Coco).
   */
  buildWorldLevel() {
    const platforms = [];
    const walls = [];
    this.climbWalls = [];

    for (const sc of this.scenes) {
      const wx = sc.worldX || 0;
      for (const p of sc.platforms || []) {
        platforms.push({
          x: wx + p.offsetX,
          y: p.y,
          w: p.w,
          h: p.h,
          style: p.style || 'stone',
          sceneId: sc.id,
        });
      }
      for (const cw of sc.climbWalls || []) {
        const wallObj = {
          id: cw.id,
          x: wx + cw.offsetX,
          y: cw.y,
          w: cw.w,
          h: cw.h,
          autoSwitchCat: cw.autoSwitchCat || 'coco',
          sceneId: sc.id,
        };
        walls.push(wallObj);
        this.climbWalls.push(wallObj);
      }
    }

    return {
      id: 'sainte-odile',
      name: this.manifest.title,
      width: this.manifest.worldWidth || 7200,
      height: VIEW_H,
      groundY: this.manifest.floorY || 236,
      platforms,
      walls,
      arenas: [],
      destructibles: [],
      hostages: [],
      collectibles: [],
      enemies: [],
    };
  }

  _buildInitialEntities(groundY) {
    // 4 arènes verrouillées rythmées + patrouilles légères entre les zones
    this.arenas = [
      {
        id: 'arena_clairiere',
        triggerX: 1030,
        lockX: 960,
        label: 'CLAIRIÈRE DE LA VANNE',
        started: false,
        cleared: false,
        spawns: [
          { type: 'soldat', x: 1180, y: groundY - 32 },
          { type: 'soldat', x: 1320, y: groundY - 32 },
          { type: 'volant', x: 1260, y: 92 },
        ],
      },
      {
        id: 'arena_steles',
        triggerX: 2945,
        lockX: 2880,
        label: 'ALLÉE DES STÈLES',
        started: false,
        cleared: false,
        spawns: [
          { type: 'soldat', x: 3040, y: groundY - 32 },
          { type: 'lourd', x: 3200, y: groundY - 40 },
          { type: 'volant', x: 3140, y: 88 },
        ],
      },
      {
        id: 'arena_aqueduc',
        triggerX: 4865,
        lockX: 4800,
        label: 'AQUEDUC EN TERRASSES',
        started: false,
        cleared: false,
        spawns: [
          { type: 'technicien', x: 5020, y: groundY - 32 },
          { type: 'lourd', x: 5160, y: groundY - 40 },
          { type: 'soldat', x: 4940, y: groundY - 32 },
        ],
      },
      {
        id: 'arena_remparts',
        triggerX: 7270,
        lockX: 7200,
        label: 'REMPARTS DU COUVENT',
        started: false,
        cleared: false,
        spawns: [
          { type: 'volant', x: 7380, y: 86 },
          { type: 'kamikaze', x: 7540, y: groundY - 32 },
          { type: 'soldat', x: 7480, y: groundY - 32 },
          { type: 'volant', x: 7580, y: 102 },
        ],
      },
    ];

    const enemies = [
      // Patrouilles forestières, crêtes & sentier escarpé (hors arènes)
      new Schnouki('soldat', 340, groundY - 32),
      new Schnouki('soldat', 760, groundY - 32),
      new Schnouki('volant', 2660, 74),
      new Schnouki('volant', 4510, 82),
      new Schnouki('soldat', 4620, groundY - 32),
    ];

    const destructibles = [
      new DestructibleCrate(246, groundY - 32, 'bretzel'),
      new DestructibleCrate(680, groundY - 32, 'weapon_bretzel'),
      new DestructibleCrate(1620, groundY - 32, 'kougelhopf'),
      new DestructibleCrate(2472, 144, 'bretzel'),
      new DestructibleCrate(3060, groundY - 32, 'weapon_laser'),
      new DestructibleCrate(4560, groundY - 32, 'choucroute'),
      new DestructibleCrate(5080, groundY - 32, 'weapon_rockets'),
      new DestructibleCrate(6040, groundY - 32, 'kougelhopf'),
      new DestructibleCrate(6900, groundY - 32, 'munster'),
      new DestructibleCrate(7460, groundY - 32, 'kougelhopf'),
    ];

    // Collectibles sur le belvédère de Tab 06, Salle de la Pompe & Cour du Couvent
    const collectibles = [
      new Collectible(2680, 56, 'bretzel'),
      new Collectible(6120, groundY - 26, 'bretzel'),
      new Collectible(7920, groundY - 26, 'bretzel'),
      new Collectible(8050, groundY - 26, 'kougelhopf'),
    ];

    return { enemies, destructibles, collectibles };
  }

  enter(game, { tab = 1, demoSeed = false, cliffAscent = false, skipIntro = false } = {}) {
    this._preloadAllTableaux();
    this.active = true;
    this.animTime = 0;
    this.demoSeed = Boolean(demoSeed);

    this.sourceGauge = 0;
    this.sourceGaugeTarget = 0;
    this.valveOpened = false;
    this.valveAnimTimer = 0;
    this.valveWaterProgress = 0;
    this.archUnlocked = false;
    this.sourceRestored = false;
    this.sourceWaterProgress = 0;
    this.sourceCelebrationActive = false;
    this.sourceCelebrationTimer = 0;
    this.sourcePlugEjected = false;
    this.sourcePlugFly = null;
    this.sourceSoundPlayed = false;
    this.sasOpened = false;
    this.sasAnimTimer = 0;
    this.sourceWavePlayed = false;
    this.sourceWaveTimer = 0;
    this.pumpDestroyed = false;
    this.triggeredPoeStops.clear();
    this.activeArena = null;

    this.bossSpawned = false;
    this.bossDefeated = false;
    this.statueFreed = false;
    this.finalePhase = 'explore';
    this.finaleTimer = 0;
    this.bobExitX = 9150;
    this.bobExitY = 124;
    this.flashTimer = 0;
    this.goArrowTimer = 2.4;
    this.cocoSwitchCooldown = 0;
    this.intro.active = false;
    this.intro.completed = false;
    this.cliffAscent.active = false;
    this.cliffAscent.completed = false;
    this.cliffAscentCompleted = false;
    this._savedWorldState = null;
    this.zoneTransition.reset();
    this.currentZone = getZoneForOrder(1);
    this.camLookAhead = 0;

    this.mastermind.resetPuzzle(
      this.demoSeed ? { secret: ['feuille', 'eau', 'pierre', 'soleil'] } : {}
    );
    this.mastermind.close(false);
    this.pipeDream.resetPuzzle(
      this.demoSeed ? { layoutIndex: 0, demoScramble: true } : {}
    );
    this.pipeDream.close(false);

    const level = this.buildWorldLevel();
    const { enemies, destructibles, collectibles } = this._buildInitialEntities(level.groundY);

    game.level = level;
    game.enemies = enemies;
    game.destructibles = destructibles;
    game.collectibles = collectibles;
    game.hostages = [];
    game.boss = null;
    game.bob = null;
    game.projectiles = [];
    game.enemyProjectiles = [];
    game.stormZones = [];
    game.activeArena = null;
    game.fleeingCrowd?.clear?.();
    game.carnet.open = false;
    game.poeModal?.close?.(false);
    game.poeModal?.resetSession?.();

    const startCat = game.player?.activeIndex ?? 0;
    game.player.reset(startCat);
    game.player.x = 58;
    game.player.y = level.groundY - game.player.h;
    game.player.facing = 1;

    if (typeof game.camera.reset === 'function') {
      game.camera.reset(level.width);
    }
    game.camera.zoom = game.isMobileView ? 1.2 : 1.0;
    game.camera.targetZoom = game.camera.zoom;

    game.mode = SAINTE_ODILE_STAGE;
    this.showToast('LÉGENDE I — MONT SAINTE-ODILE : REMETTRE LA SOURCE & DÉLIVRER SAINTE ODILE', 4.5);

    if (cliffAscent) {
      this.valveOpened = true;
      this.valveWaterProgress = 1;
      this.sourceGauge = 25;
      this.sourceGaugeTarget = 25;
      for (const ar of this.arenas) {
        if (ar.lockX <= 2880) {
          ar.started = true;
          ar.cleared = true;
        }
      }
      this.startCliffAscent(game);
      return;
    }

    const totalTabs = this.scenes.length || 20;
    const targetTab = Math.max(1, Math.min(totalTabs, Number(tab) || 1));
    if (targetTab > 1) {
      this.warpToTableau(targetTab, game);
    } else if (!skipIntro) {
      this.intro.start();
    }
  }

  startCliffAscent(game) {
    if (this.cliffAscent.active) return false;
    this._savedWorldState = {
      level: game.level,
      enemies: game.enemies,
      destructibles: game.destructibles,
      collectibles: game.collectibles,
    };
    this.activeArena = null;
    this.zoneTransition.reset();
    const prevImg = this.images.get('07-steles-gravees') || null;
    this.cliffAscent.enter(game, this, { prevImage: prevImg });
    return true;
  }

  _finishCliffAscentToArch(game) {
    this.cliffAscentCompleted = true;
    const saved = this._savedWorldState;
    this._savedWorldState = null;

    if (saved) {
      game.level = saved.level;
      game.enemies = saved.enemies;
      game.destructibles = saved.destructibles;
      game.collectibles = saved.collectibles;
    } else {
      game.level = this.buildWorldLevel();
    }

    for (const ar of this.arenas) {
      if (ar.lockX < 3360) {
        ar.started = true;
        ar.cleared = true;
      }
    }
    this.activeArena = null;
    this.currentZone = getZoneForOrder(8);
    this.camLookAhead = 0;

    const groundY = game.level.groundY;
    game.player.x = 3424;
    game.player.y = groundY - game.player.h;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.facing = 1;
    game.player.onGround = true;
    game.projectiles = [];
    game.enemyProjectiles = [];

    if (typeof game.camera.reset === 'function') {
      game.camera.reset(game.level.width);
    }
    game.camera.unlock();
    game.camera.minX = this.currentZone.minX;
    game.camera.x = this.currentZone.minX;
    game.camera.y = 0;
    game.camera.zoom = game.isMobileView ? 1.2 : 1.0;
    game.camera.targetZoom = game.camera.zoom;

    // Fondu doré prolongeant l'éclat sommital de la falaise jusque devant l'Arche
    this.zoneTransition.startCrossfade('golden_arch', null, 0.56);
    this.flashTimer = 0.65;
    this.flashColor = '255, 245, 180';
    this.goArrowTimer = 2.6;
    this.showToast('★ SOMMET ATTEINT ! VOICI L’ARCHE DU MUR PAÏEN ★', 4.2);
  }

  /**
   * Bascule proprement vers une nouvelle zone visuelle au point médian d'un fondu 2 temps
   * (empêche toute juxtaposition jour/crépuscule ou Arche/Sas).
   */
  _enterZonePortal(targetOrder, spawnX, game, onArrive = null) {
    const zone = getZoneForOrder(targetOrder);
    this.currentZone = zone;
    this.camLookAhead = 0;
    this.activeArena = null;

    const groundY = game.level?.groundY ?? this.manifest.floorY ?? 236;
    game.player.x = spawnX;
    game.player.y = groundY - game.player.h;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.facing = 1;
    game.player.onGround = true;
    game.projectiles = [];
    game.enemyProjectiles = [];

    const visW = game.camera.getVisibleWidth ? game.camera.getVisibleWidth() : VIEW_W;
    game.camera.unlock();
    game.camera.minX = zone.minX;
    game.camera.x = clampCameraToZone(zone.minX, zone, visW);
    game.camera.y = 0;

    if (typeof onArrive === 'function') onArrive();
  }

  exit() {
    this.active = false;
    this.intro.active = false;
    this.cliffAscent.active = false;
    this.zoneTransition.reset();
    this.mastermind.close(false);
    this.pipeDream.close(false);
  }

  isActive() {
    return this.active;
  }

  isAnyModalOpen() {
    return this.active && (this.intro.active || this.mastermind.isOpen() || this.pipeDream.isOpen());
  }

  showToast(text, duration = 3.5) {
    this.toast = { text, timer: duration, max: duration };
  }

  getCurrentScene(worldX) {
    const idx = Math.max(0, Math.min(this.scenes.length - 1, Math.floor((worldX || 0) / VIEW_W)));
    return this.scenes[idx] || this.scenes[0];
  }

  /**
   * Téléporte directement sur l'un des 20 tableaux (1..20) en cohérence avec la progression.
   */
  warpToTableau(tabOrder, game) {
    if (!this.active) return null;
    this.intro.active = false;
    this.zoneTransition.reset();
    if (this.cliffAscent.active) {
      this.cliffAscent.active = false;
      if (this._savedWorldState) {
        game.level = this._savedWorldState.level;
        game.enemies = this._savedWorldState.enemies;
        game.destructibles = this._savedWorldState.destructibles;
        game.collectibles = this._savedWorldState.collectibles;
        this._savedWorldState = null;
      }
    }
    const totalTabs = this.scenes.length || 20;
    const order = Math.max(1, Math.min(totalTabs, Math.floor(Number(tabOrder) || 1)));
    const sc = this.scenes[order - 1];
    if (!sc) return null;

    // Aligne proprement les jalons antérieurs au tableau ciblé
    if (order > 3 && !this.valveOpened) {
      this.valveOpened = true;
      this.valveWaterProgress = 1;
      this.valveAnimTimer = 0;
      this.sourceGauge = Math.max(this.sourceGauge, 25);
      this.sourceGaugeTarget = Math.max(this.sourceGaugeTarget, 25);
    } else if (this.valveOpened) {
      this.valveWaterProgress = 1;
    }
    if (order > 8) {
      this.triggeredPoeStops.add('poe_mur_paien');
      if (!this.archUnlocked) {
        this.archUnlocked = true;
        this.sourceGauge = Math.max(this.sourceGauge, 50);
        this.sourceGaugeTarget = Math.max(this.sourceGaugeTarget, 50);
      }
    }
    if (order > 9) this.sasOpened = true;
    if (order > 12) {
      this.triggeredPoeStops.add('poe_source_sainte_odile');
      if (!this.sourceRestored) {
        this.sourceRestored = true;
        this.sourceGauge = Math.max(this.sourceGauge, 75);
        this.sourceGaugeTarget = Math.max(this.sourceGaugeTarget, 75);
      }
      this.sourceWaterProgress = 1;
      this.sourceCelebrationActive = false;
      this.sourcePlugEjected = true;
      this.sourcePlugFly = null;
    } else if (this.sourceRestored && !this.sourceCelebrationActive) {
      this.sourceWaterProgress = 1;
      this.sourcePlugEjected = true;
    }
    if (order > 13) this.sourceWavePlayed = true;
    if (order > 14) {
      this.bossSpawned = true;
      this.bossDefeated = true;
      this.pumpDestroyed = true;
      this.sourceGauge = 100;
      this.sourceGaugeTarget = 100;
    }

    // Nettoie les arènes situées avant le tableau cible
    for (const ar of this.arenas) {
      if (ar.lockX < sc.worldX) {
        ar.started = true;
        ar.cleared = true;
      }
    }
    this.activeArena = null;

    const zone = getZoneForOrder(order);
    this.currentZone = zone;
    this.camLookAhead = 0;

    const spawnX = sc.worldX + 68;
    game.player.x = spawnX;
    game.player.y = game.level.groundY - game.player.h;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.facing = 1;
    game.projectiles = [];
    game.enemyProjectiles = [];
    game.boss = null;
    this.finalePhase = 'explore';

    const visW = game.camera.getVisibleWidth ? game.camera.getVisibleWidth() : VIEW_W;
    game.camera.unlock();
    game.camera.minX = zone.minX;
    game.camera.x = clampCameraToZone(sc.worldX, zone, visW);
    game.camera.y = 0;
    this.cliffAscentCompleted = order >= 8;

    if (order === 9 && !this.sasOpened) {
      this._triggerSasOpening(game);
    } else if (order === 13 && !this.sourceWavePlayed) {
      this._triggerSourceUnleashed(game);
    } else if (order === 14 && !this.bossDefeated) {
      this._startBossEncounter(game);
    } else if (order === 20) {
      this._startBobSunsetFlight(game);
    } else {
      this.showToast(`TAB ${String(order).padStart(2, '0')} — ${sc.label.toUpperCase()}`, 3.2);
    }
    return this.getSnapshot(game);
  }

  _triggerPoeStop(stopId, game, onClose = null) {
    if (this.triggeredPoeStops.has(stopId)) return false;
    this.triggeredPoeStops.add(stopId);
    if (!game?.poeModal?.getEntry?.(stopId)) {
      if (onClose) onClose();
      return false;
    }
    game.preModalMode = SAINTE_ODILE_STAGE;
    const opened = game.poeModal.open(stopId, {
      activeCatCfg: game.player?.getActiveConfig?.(),
      onClose: () => {
        game.mode = SAINTE_ODILE_STAGE;
        if (onClose) onClose();
      },
    });
    if (opened) {
      game.mode = POE_PATRIMOINE_MODAL;
      game.carnet?.unlock?.('source-sainte-odile');
      return true;
    }
    if (onClose) onClose();
    return false;
  }

  /**
   * Auto-switch sur Coco dès que le chat aborde la Grande Falaise (Tab 06) ou une paroi d'escalade (Tabs 04, 06, 12).
   * Le joueur reste sur Coco au sommet et peut reswitcher 1/2/3 librement ensuite.
   */
  _checkCocoClimbAutoSwitch(game) {
    if (this.cocoSwitchCooldown > 0) return false;
    const p = game.player;
    if (!p || p.activeIndex === 2) return false; // Déjà sur Coco

    const pLeft = p.x;
    const pRight = p.x + p.w;
    const pBottom = p.y + p.h;
    const pTop = p.y;
    const pcx = p.x + p.w / 2;

    const moveAxis = game.input?.getMoveAxis ? game.input.getMoveAxis() : 0;
    const tryingClimb = !p.onGround || Math.abs(moveAxis) > 0.1 || p.touchingWall !== 0;
    if (!tryingClimb) return false;

    for (const wall of this.climbWalls) {
      const nearX = pRight >= wall.x - 16 && pLeft <= wall.x + wall.w + 16;
      const overlapY = pBottom > wall.y + 8 && pTop < wall.y + wall.h;
      if (nearX && overlapY) {
        p.switchTo(2, game, true);
        this.cocoSwitchCooldown = 0.6;
        game.particles?.spawnHitSparks?.(pcx, p.y + p.h / 2, '#80deea', 8);
        game.particles?.emitFloatingText?.(pcx, p.y - 8, 'COCO ESCALADE !', '#80deea');
        return true;
      }
    }
    return false;
  }

  _updateArenas(game) {
    const p = game.player;
    const px = p.x + p.w / 2;

    if (!this.activeArena) {
      for (const ar of this.arenas) {
        if (!ar.started && px >= ar.triggerX) {
          ar.started = true;
          this.activeArena = ar;
          game.camera.lockAt(ar.lockX);
          for (const sp of ar.spawns) {
            const e = new Schnouki(sp.type, sp.x, sp.y);
            e.arenaId = ar.id;
            game.enemies.push(e);
          }
          this.showToast(`ARÈNE — ${ar.label}`, 2.6);
          break;
        }
      }
    } else {
      const remaining = game.enemies.filter((e) => e.alive && e.arenaId === this.activeArena.id);
      if (remaining.length === 0) {
        const clearedId = this.activeArena.id;
        this.activeArena.cleared = true;
        this.activeArena = null;
        game.camera.unlock();
        game.audio?.playGo?.();
        this.goArrowTimer = 2.6;
        if (clearedId === 'arena_clairiere' && !this.valveOpened) {
          this.showToast('CLAIRIÈRE LIBÉRÉE ! ACTIVE LA VANNE FORESTIÈRE [ENTRÉE]', 3.8);
        } else {
          this.showToast('VOIE LIBRE ! EN AVANT ->', 2.4);
        }
      }
    }
  }

  _openForestValve(game) {
    if (this.valveOpened) return false;
    this.valveOpened = true;
    this.valveAnimTimer = 1.25;
    this.valveWaterProgress = 0;
    this.sourceGaugeTarget = Math.max(this.sourceGaugeTarget, 25);
    this.flashTimer = 0.7;
    this.flashColor = '129, 212, 250';
    this.goArrowTimer = 3.0;
    game.audio?.playPickup?.();
    game.audio?._noise?.(0.28, 0.11);
    game.audio?._tone?.(260, 520, 0.22, 'triangle', 0.14);
    game.particles?.spawnHitSparks?.(1262, 184, '#ffca28', 10);
    game.particles?.spawnHitSparks?.(1332, 212, '#4fc3f7', 16);
    game.particles?.spawnShockwave?.(1262, 184, '#4fc3f7', 34);
    game.particles?.spawnFloatingText?.(1262, 166, 'VANNE OUVERTE !', '#fff59d');
    game.particles?.spawnFloatingText?.(1332, 192, 'SOURCE 25 % !', '#4fc3f7');
    this.showToast('★ VANNE OUVERTE ! L’EAU REPART DANS LA FORÊT (25 %) ★', 4.2);
    return true;
  }

  openArchPuzzle(game) {
    if (this.archUnlocked || this.mastermind.isOpen() || this.pipeDream.isOpen()) return false;
    this.mastermind.open({
      onSolved: () => {
        this.archUnlocked = true;
        this.sourceGaugeTarget = Math.max(this.sourceGaugeTarget, 50);
        this.flashTimer = 1.1;
        this.flashColor = '255, 245, 180';
        this.goArrowTimer = 3.0;
        game.carnet?.unlock?.('source-sainte-odile');
        this.showToast('★ ARCHE OUVERTE • SOURCE DE SAINTE-ODILE 50 % ★', 4.2);
      },
    });
    return true;
  }

  openSourcePuzzle(game) {
    if (this.sourceRestored || this.pipeDream.isOpen() || this.mastermind.isOpen()) return false;
    this.pipeDream.open({
      onSolved: () => {
        this.sourceRestored = true;
        this.sourceWaterProgress = 0;
        this.sourceCelebrationActive = true;
        this.sourceCelebrationTimer = 0;
        this.sourcePlugEjected = false;
        this.sourcePlugFly = null;
        this.sourceSoundPlayed = false;
        this.sourceGaugeTarget = Math.max(this.sourceGaugeTarget, 75);
        this.flashTimer = 0.85;
        this.flashColor = '179, 229, 252';
        game.carnet?.unlock?.('source-sainte-odile');
      },
    });
    return true;
  }

  _finishSourceCelebration(game) {
    this.sourceCelebrationActive = false;
    this.sourceCelebrationTimer = this.sourceCelebrationDuration;
    this.sourceWaterProgress = 1;
    this.sourcePlugEjected = true;
    this.sourcePlugFly = null;
    this.goArrowTimer = 3.6;
    if (game?.camera) {
      game.camera.locked = false;
    }
    this.showToast('★ GRÂCE À VOUS, LA SOURCE COULE À NOUVEAU (75 %) • SUIS LE TORRENT -> ★', 4.8);
  }

  _updateSourceCelebration(dt, game) {
    const sx = 5280;
    const prevT = this.sourceCelebrationTimer;
    const t = prevT + dt;
    this.sourceCelebrationTimer = t;

    // 1. Frame d'ouverture : cadre la Grotte + petit saut joyeux du héros face à la vasque
    if (prevT === 0 && game?.player) {
      const p = game.player;
      p.x = Math.max(sx + 92, Math.min(sx + 162, p.x));
      p.y = (game.level?.groundY || 236) - p.h;
      p.vx = 0;
      p.vy = -125;
      p.onGround = false;
      p.facing = 1;
      game.particles?.spawnFloatingText?.(p.x + p.w / 2, p.y - 12, 'ON A RÉUSSI !', '#fff59d');
      game.audio?.playJump?.();
    }

    // Gravité douce pour que le chat retombe proprement au sol en célébrant
    if (game?.player) {
      const p = game.player;
      const gy = game.level?.groundY || 236;
      if (!p.onGround) {
        p.vy += 580 * dt;
        p.y += p.vy * dt;
        if (p.y + p.h >= gy) {
          p.y = gy - p.h;
          p.vy = 0;
          p.onGround = true;
        }
      }
    }

    // Cadre doucement la caméra sur Tab 12 pour profiter de tout le jaillissement
    if (game?.camera) {
      const visW = game.camera.getVisibleWidth ? game.camera.getVisibleWidth() : VIEW_W;
      const targetCam = clampCameraToZone(sx, this.currentZone || getZoneForOrder(12), visW);
      game.camera.x += (targetCam - game.camera.x) * (1 - Math.exp(-8 * dt));
    }

    // 2. À t = 0,36 s : le bouchon Schnouki saute du bec en éclats !
    if (!this.sourcePlugEjected && t >= 0.36) {
      this.sourcePlugEjected = true;
      this.sourcePlugFly = {
        x: sx + 209,
        y: 178,
        vx: 78,
        vy: -158,
        rot: 0,
      };
      game.audio?._noise?.(0.14, 0.14);
      game.audio?._tone?.(240, 620, 0.14, 'square', 0.11);
      game.particles?.spawnHitSparks?.(sx + 209, 178, '#ff7043', 14);
      game.particles?.spawnHitSparks?.(sx + 209, 178, '#80deea', 10);
      game.particles?.spawnShockwave?.(sx + 209, 178, '#4fc3f7', 38);
      game.particles?.spawnFloatingText?.(sx + 214, 156, 'BOUCHON SAUTÉ !', '#ffcc80');
    }

    // Trajectoire parabolique du bouchon éjecté
    if (this.sourcePlugFly) {
      this.sourcePlugFly.x += this.sourcePlugFly.vx * dt;
      this.sourcePlugFly.y += this.sourcePlugFly.vy * dt;
      this.sourcePlugFly.vy += 420 * dt;
      this.sourcePlugFly.rot += 9.5 * dt;
      if (this.sourcePlugFly.y > 290) this.sourcePlugFly = null;
    }

    // 3. De t = 0,65 s à t = 2,25 s : jaillissement progressif (bec -> vasque -> rigole -> cascades)
    if (t >= 0.65) {
      const flowRatio = Math.min(1, (t - 0.65) / 1.6);
      this.sourceWaterProgress = 1 - Math.pow(1 - flowRatio, 2);
      if (!this.sourceSoundPlayed) {
        this.sourceSoundPlayed = true;
        game.audio?.playPickup?.();
        game.audio?._noise?.(0.55, 0.12);
        game.audio?._tone?.(330, 660, 0.25, 'triangle', 0.13);
        game.audio?._tone?.(523, 880, 0.32, 'sine', 0.11);
        game.particles?.spawnShockwave?.(sx + 204, 208, '#81d4fa', 62);
        game.particles?.spawnFloatingText?.(sx + 240, 146, 'LA SOURCE COULE !', '#80deea');
      }
      if (Math.random() < 0.65) {
        const waveX = sx + 204 + Math.min(246, flowRatio * 260);
        game.particles?.spawnHitSparks?.(waveX, 212 + (Math.random() - 0.5) * 10, '#e1f5fe', 2);
      }
    }

    // Avance gouttelettes & particules pendant la célébration
    for (const d of this.waterDrops) {
      d.y += d.vy * 2.0 * dt;
      if (d.zone === 'basin' && d.y > 212) d.y = 180;
      if (d.zone === 'cascade' && d.y > 234) d.y = 176;
    }
    game.particles?.update?.(dt);

    // 4. Skippable proprement après 0,5 s (Entrée / Espace / Échap) ou fin auto à 3,2 s
    const jp = game.input?.justPressed;
    const skipped =
      t >= 0.5 && jp && (jp.has('Enter') || jp.has('Space') || jp.has('Escape'));
    if (skipped || t >= this.sourceCelebrationDuration) {
      this._finishSourceCelebration(game);
    }
  }

  _triggerSasOpening(game) {
    if (this.sasOpened) return;
    this.sasOpened = true;
    this.sasAnimTimer = 2.4;
    this.flashTimer = 0.85;
    this.flashColor = '255, 244, 178';
    this.goArrowTimer = 3.2;
    game.audio?.playGo?.();
    game.particles?.spawnShockwave?.(4080, 176, '#ffdf80', 96);
    this.showToast('★ OUVERTURE DU SAS ! LE PASSAGE VERS LA SOURCE S’ILLUMINE -> ★', 4.0);
  }

  _triggerSourceUnleashed(game) {
    if (this.sourceWavePlayed) return;
    this.sourceWavePlayed = true;
    this.sourceWaveTimer = 2.5;
    this.flashTimer = 0.85;
    this.flashColor = '129, 212, 250';
    this.goArrowTimer = 3.2;
    game.audio?.playPickup?.();
    game.particles?.spawnShockwave?.(5900, 148, '#4fc3f7', 96);
    this.showToast('★ LA SOURCE LIBÉRÉE JAILLIT ! EN ROUTE VERS LA POMPE -> ★', 4.0);
  }

  _startBossEncounter(game) {
    if (this.bossSpawned) return;
    this.bossSpawned = true;
    this.finalePhase = 'boss';
    this.activeArena = null;
    game.camera.lockAt(6240);
    game.boss = new MachineExtractionSchnouki(6240, 6720, game.level.groundY);
    this.showToast('ALERTE ! LA MACHINE D’EXTRACTION SIPHONNE LA SOURCE — BOB ARRIVE EN SOUTIEN !', 4.6);
    game.audio?.playExplosion?.();
  }

  _onPumpBossDestroyed(game) {
    this.bossDefeated = true;
    this.pumpDestroyed = true;
    this.finalePhase = 'explore';
    this.sourceGaugeTarget = 100;
    this.flashTimer = 1.3;
    this.flashColor = '179, 229, 252';
    this.goArrowTimer = 4.0;
    game.enemies = [];
    game.enemyProjectiles = [];
    game.boss = null;
    game.camera.unlock();
    game.carnet?.unlock?.('source-sainte-odile');
    game.particles?.spawnShockwave?.(6580, 176, '#4fc3f7', 120);
    game.particles?.emitFloatingText?.(6580, 138, 'MACHINE DÉTRUITE • SOURCE 100 % !', '#b9f6ca');
    this.showToast('★ MACHINE D’EXTRACTION DÉTRUITE ! SOURCE 100 % — MONTE AU SANCTUAIRE -> ★', 4.8);
  }

  _beginStatueLiberation(game) {
    if (this.statueFreed) return;
    this.statueFreed = true;
    this.finalePhase = 'statue_freed';
    this.finaleTimer = 0;
    this.flashTimer = 1.4;
    this.flashColor = '255, 245, 180';
    game.enemies = [];
    game.enemyProjectiles = [];
    game.carnet?.unlock?.('source-sainte-odile');
    game.particles?.spawnShockwave?.(8880, 152, '#ffdf80', 120);
    game.particles?.emitFloatingText?.(8880, 118, '★ SAINTE ODILE DÉLIVRÉE ! ★', '#fff59d');
    this.showToast('★ SAINTE ODILE DÉLIVRÉE ! LE SANCTUAIRE RAYONNE ! ★', 4.2);
  }

  _startBobSunsetFlight(game) {
    this.statueFreed = true;
    this.finalePhase = 'bob_exit';
    this.finaleTimer = 0;
    this.currentZone = getZoneForOrder(20);
    this.camLookAhead = 0;
    this.bobExitX = 9152;
    this.bobExitY = 122;
    game.camera.lockAt(9120);
    game.camera.x = 9120;
    game.camera.y = 0;
    game.player.x = this.bobExitX + 18;
    game.player.y = this.bobExitY - 6;
    game.player.vx = 0;
    game.player.vy = 0;
    game.audio?.playGo?.();
    // Fondu coucher de soleil doré depuis Tab 19 (Délivrance d'Odile) vers Tab 20 (Envol Bob)
    const prevSanctuary = this.images.get('19-delivrance-odile') || null;
    this.zoneTransition.startCrossfade('sunset_flight', prevSanctuary, 0.78);
    this.showToast('★ L’ENVOL AVEC BOB AU-DESSUS DES VOSGES ! ★', 4.0);
  }

  _getNearbyPrompt(player) {
    if (
      !player ||
      this.isAnyModalOpen() ||
      this.sourceCelebrationActive ||
      this.finalePhase !== 'explore'
    ) {
      return null;
    }
    const cx = player.x + player.w / 2;

    // 1. Vanne forestière (Tab 03 : 960 + 302 = 1262)
    const clairiere = this.arenas.find((a) => a.id === 'arena_clairiere');
    if (!this.valveOpened && (!clairiere || clairiere.cleared) && cx >= 1185 && cx <= 1350) {
      return { id: 'valve', label: '[ATK / ENTRÉE] OUVRIR LA VANNE' };
    }
    // 2. Arche du Mur païen (Tab 08 : 3360 + 240 = 3600)
    if (!this.archUnlocked && cx >= 3495 && cx <= 3680) {
      return { id: 'arche', label: "[ENTRÉE / CLIC] EXAMINER L'ARCHE" };
    }
    // 3. Bassin Source de Sainte-Odile (Tab 12 : 5280 + 220 = 5500)
    if (!this.sourceRestored && cx >= 5400 && cx <= 5630) {
      return { id: 'source', label: '[ENTRÉE / CLIC] RÉTABLIR LA SOURCE' };
    }
    return null;
  }

  handleClick(ux, uy, game) {
    if (!this.active) return false;
    if (this.intro.active) return this.intro.handleClick(ux, uy, game.audio);
    if (this.mastermind.isOpen()) return this.mastermind.handleClick(ux, uy, game.audio);
    if (this.pipeDream.isOpen()) return this.pipeDream.handleClick(ux, uy, game.audio);

    if (this.sourceCelebrationActive) {
      if (this.sourceCelebrationTimer >= 0.5) {
        this._finishSourceCelebration(game);
      }
      return true;
    }

    if (this.finalePhase === 'chapter_complete') {
      if (hitRect(ux, uy, this.continueChapterBtn) || this.finaleTimer > 0.4) {
        this._finishChapterToNextLegend(game);
      }
      return true;
    }

    const prompt = this._getNearbyPrompt(game.player);
    if (prompt && (hitRect(ux, uy, this.promptZone) || uy >= 110)) {
      if (prompt.id === 'valve') return this._openForestValve(game);
      if (prompt.id === 'arche') return this.openArchPuzzle(game);
      if (prompt.id === 'source') return this.openSourcePuzzle(game);
    }
    return false;
  }

  _finishChapterToNextLegend(game) {
    this.exit();
    if (game?.finale?.meio?.warpToLoreStage) {
      // Enchaîne proprement vers la Légende suivante dans le grimoire
      game.startMission(game.player?.activeIndex || 0, false);
      game.fleeingCrowd.clear();
      game.finale.warpToStage('lore', game);
    } else if (game?.returnToSelect) {
      game.returnToSelect();
    }
  }

  update(dt, game) {
    if (!this.active) return;
    this.animTime += dt;

    // 0. Cinématique d'introduction illustrée (6 écrans) avant la prise en main sur Tab 01
    if (this.intro.active) {
      const done = this.intro.update(dt, game.input, game.audio);
      game.touchUI?.updateVisualState?.('paused', game.player);
      if (done) {
        this.goArrowTimer = 2.6;
        this.showToast('EN ROUTE ! OUVRE L’ARCHE, RÉTABLIS LA SOURCE & DÉTRUIS LA MACHINE ->', 4.2);
      }
      return;
    }

    if (this.cocoSwitchCooldown > 0) this.cocoSwitchCooldown = Math.max(0, this.cocoSwitchCooldown - dt);
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - dt);
    if (this.goArrowTimer > 0) this.goArrowTimer = Math.max(0, this.goArrowTimer - dt);
    if (this.sasAnimTimer > 0) this.sasAnimTimer = Math.max(0, this.sasAnimTimer - dt);
    if (this.sourceWaveTimer > 0) this.sourceWaveTimer = Math.max(0, this.sourceWaveTimer - dt);
    if (this.valveAnimTimer > 0) {
      this.valveAnimTimer = Math.max(0, this.valveAnimTimer - dt);
    }
    if (this.valveOpened && this.valveWaterProgress < 1) {
      this.valveWaterProgress = Math.min(1, this.valveWaterProgress + dt / 1.15);
    }
    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) this.toast = null;
    }
    if (this.sourceGauge < this.sourceGaugeTarget) {
      this.sourceGauge = Math.min(this.sourceGaugeTarget, this.sourceGauge + dt * 36);
    }

    // Ambiance pollen & gouttes d'eau
    for (const m of this.ambientMotes) {
      m.y -= m.speedY * dt;
      m.x += Math.sin(this.animTime * 1.3 + m.phase) * 4 * dt;
      if (m.y < 16) {
        m.y = 228;
        m.x = (m.x + 67) % VIEW_W;
      }
    }
    if (this.sourceRestored && this.sourceWaterProgress > 0.25) {
      for (const d of this.waterDrops) {
        d.y += d.vy * 1.7 * dt;
        if (d.zone === 'basin' && d.y > 212) d.y = 180;
        if (d.zone === 'cascade' && d.y > 234) d.y = 176;
      }
    }

    // Transition douce inter-zones en cours (fondu 2 temps ou fondu enchaîné)
    if (this.zoneTransition.active) {
      this.zoneTransition.update(dt);
      if (this.zoneTransition.isBlockingInput()) {
        game.particles.update(dt);
        return;
      }
    }

    // 1. Mini-jeux ouverts : mettent le monde en pause & purgent les switchs 1/2/3
    if (this.mastermind.isOpen()) {
      this.mastermind.update(dt, game.input, game.audio);
      game.input.consumeCatSwitch?.();
      game.touchUI?.updateVisualState?.('paused', game.player);
      return;
    }
    if (this.pipeDream.isOpen()) {
      this.pipeDream.update(dt, game.input, game.audio);
      game.input.consumeCatSwitch?.();
      game.touchUI?.updateVisualState?.('paused', game.player);
      return;
    }
    if (this.mastermind.isFadingOut()) this.mastermind.updateClosingFade(dt);
    if (this.pipeDream.isFadingOut()) this.pipeDream.updateClosingFade(dt);

    // 1b. Mini-séquence en direct (~3,2 s, skippable) : la Source de Sainte-Odile repart grâce à nous !
    if (this.sourceCelebrationActive) {
      this._updateSourceCelebration(dt, game);
      game.touchUI?.updateVisualState?.('paused', game.player);
      return;
    }

    // 2. Carnet de Mulhouse [P]
    if (game.input.wasCarnetPressed?.()) {
      game.carnet.toggle();
      return;
    }
    if (game.carnet.open) {
      game.carnet.update(game.input);
      game.touchUI?.updateVisualState?.('paused', game.player);
      return;
    }

    // 2b. Phase dédiée d'ascension verticale vers l'Arche (3 écrans peints 480x810 entre Tab 07 et Tab 08)
    if (this.cliffAscent.active) {
      const finished = this.cliffAscent.update(dt, game, this);
      if (finished) {
        this._finishCliffAscentToArch(game);
      }
      return;
    }

    // 3. Épilogue Sanctuaire (Tab 19 Délivrance d'Odile + Poe #3 -> Tab 20 Envol Bob -> Fin chapitre)
    if (this.finalePhase === 'statue_freed') {
      this.finaleTimer += dt;
      game.particles.update(dt);
      if (this.finaleTimer >= 1.4) {
        this.finalePhase = 'poe_finale';
        this._triggerPoeStop('poe_couvent_hohenbourg', game, () => {
          this._startBobSunsetFlight(game);
        });
      }
      return;
    }

    if (this.finalePhase === 'bob_exit') {
      this.finaleTimer += dt;
      game.particles.update(dt);
      // Tab 20 : Bob plane majestueusement vers la droite avec le trio sur son dos dans le ciel crépusculaire
      this.bobExitX += 108 * dt;
      this.bobExitY = 114 - this.finaleTimer * 12 + Math.sin(this.finaleTimer * 4.5) * 6;
      game.player.x = this.bobExitX + 18;
      game.player.y = this.bobExitY - 6;
      if (Math.random() < 0.55) {
        game.particles.spawnHitSparks(this.bobExitX + 4, this.bobExitY + 24, '#ffdf80', 2);
      }
      if (this.finaleTimer >= 3.2 || this.bobExitX >= 9560) {
        this.finalePhase = 'chapter_complete';
        this.finaleTimer = 0;
      }
      return;
    }

    if (this.finalePhase === 'chapter_complete') {
      this.finaleTimer += dt;
      const jp = game.input.justPressed;
      if (this.finaleTimer > 0.35 && (jp.has('Enter') || jp.has('Space'))) {
        this._finishChapterToNextLegend(game);
      } else if (jp.has('Escape')) {
        game.returnToSelect();
      }
      return;
    }

    // 4. Interaction contextuelle (Vanne / Arche / Source) sur Entrée, F ou coup de patte devant la vanne
    const prompt = this._getNearbyPrompt(game.player);
    if (prompt) {
      const pressedConfirm =
        game.input.justPressed.has('Enter') || game.input.justPressed.has('KeyF');
      const pressedPawOnValve =
        prompt.id === 'valve' && Boolean(game.input.wasAttackPressed?.());
      if (pressedConfirm || pressedPawOnValve) {
        if (prompt.id === 'valve') {
          this._openForestValve(game);
          if (pressedConfirm) return;
        } else if (prompt.id === 'arche') {
          this.openArchPuzzle(game);
          return;
        } else if (prompt.id === 'source') {
          this.openSourcePuzzle(game);
          return;
        }
      }
    }

    // 5. Auto-switch Coco sur parois d'escalade (Tabs 04, 15)
    this._checkCocoClimbAutoSwitch(game);

    // 6. Contrôleur joueur + combat complet (pause mouvement pendant le patounage initial 1,1 s de Poppy)
    const activePoppyPatoune = (game.stormZones || []).some(
      (z) => z.alive && z.type === 'poppy_patoune'
    );
    if (!activePoppyPatoune) {
      game.player.update(dt, game.input, game);
    }

    // Synchronisation de sécurité si le joueur a été téléporté directement dans une autre zone
    if (
      !this.currentZone ||
      game.player.x < this.currentZone.minX - 140 ||
      game.player.x > this.currentZone.maxX + 140
    ) {
      this.currentZone = getZoneForX(game.player.x + game.player.w / 2);
    }

    // Barrières douces tant que l'Arche (Tab 08) ou la Source (Tab 12) ne sont pas résolues
    if (!this.archUnlocked && game.player.x + game.player.w > 3668 && this.currentZone.id === 'zone_arche') {
      game.player.x = 3668 - game.player.w;
      game.player.vx = Math.min(0, game.player.vx);
    }
    if (!this.sourceRestored && game.player.x + game.player.w > 5726 && this.currentZone.id === 'zone_source') {
      game.player.x = 5726 - game.player.w;
      game.player.vx = Math.min(0, game.player.vx);
    }

    // Auto-secours vanne : si le joueur continue tout à droite après la clairière sans avoir frappé/validé
    const clairiere = this.arenas.find((a) => a.id === 'arena_clairiere');
    if (
      !this.valveOpened &&
      (!clairiere || clairiere.cleared) &&
      game.player.x + game.player.w / 2 >= 1388
    ) {
      this._openForestValve(game);
    }

    // 7. Haltes Poe RPG 16-bit #1 (Arche / Mur païen, Tab 08) & #2 (Source 678 m, Tab 12)
    const pcx = game.player.x + game.player.w / 2;
    if (pcx >= 3465 && pcx <= 3660 && !this.triggeredPoeStops.has('poe_mur_paien')) {
      this._triggerPoeStop('poe_mur_paien', game);
      return;
    }
    if (pcx >= 5395 && pcx <= 5620 && !this.triggeredPoeStops.has('poe_source_sainte_odile')) {
      this._triggerPoeStop('poe_source_sainte_odile', game);
      return;
    }

    // 7b. Sortie droite de Tab 07 (Allée des stèles libérée) -> ascension verticale vers l'Arche (Tab 08)
    const stelesArena = this.arenas.find((a) => a.id === 'arena_steles');
    if (
      !this.cliffAscentCompleted &&
      pcx >= 3336 &&
      pcx <= 3375 &&
      (!this.activeArena || this.activeArena.id !== 'arena_steles') &&
      (!stelesArena || stelesArena.cleared)
    ) {
      this.startCliffAscent(game);
      return;
    }

    // 7b-bis. Portails inter-zones avec fondus doux thématiques (zéro couture jour/crépuscule ni Arche/Sas)
    if (!this.zoneTransition.active && this.finalePhase === 'explore') {
      const pRight = game.player.x + game.player.w;
      const zId = this.currentZone?.id;

      if (zId === 'zone_arche' && this.archUnlocked && pRight >= 3824) {
        game.player.x = 3824 - game.player.w;
        game.player.vx = 0;
        this.zoneTransition.startTwoStage(
          'golden_arch',
          () => this._enterZonePortal(9, 3876, game, () => this._triggerSasOpening(game)),
          { outDuration: 0.24, inDuration: 0.30 }
        );
        return;
      }
      if (zId === 'zone_sas' && pRight >= 4304) {
        game.player.x = 4304 - game.player.w;
        game.player.vx = 0;
        this.zoneTransition.startTwoStage(
          'sunlit_exit',
          () => this._enterZonePortal(10, 4360, game),
          { outDuration: 0.22, inDuration: 0.28 }
        );
        return;
      }
      if (zId === 'zone_source' && this.sourceRestored && pRight >= 6224) {
        game.player.x = 6224 - game.player.w;
        game.player.vx = 0;
        this.zoneTransition.startTwoStage(
          'twilight_pump',
          () => this._enterZonePortal(14, 6282, game, () => this._startBossEncounter(game)),
          { outDuration: 0.28, inDuration: 0.32 }
        );
        return;
      }
      if (zId === 'zone_pompe' && this.bossDefeated && pRight >= 6704) {
        game.player.x = 6704 - game.player.w;
        game.player.vx = 0;
        this.zoneTransition.startTwoStage(
          'dawn_sanctuary',
          () => this._enterZonePortal(15, 6764, game),
          { outDuration: 0.26, inDuration: 0.32 }
        );
        return;
      }
    }

    // Maintien souple du joueur à l'intérieur de la zone active (empêche de traverser sans fondu)
    if (this.currentZone) {
      if (game.player.x < this.currentZone.minX) {
        game.player.x = this.currentZone.minX;
        game.player.vx = Math.max(0, game.player.vx);
      }
      if (
        this.currentZone.id !== 'zone_foret_mur' &&
        game.player.x + game.player.w > this.currentZone.maxX
      ) {
        game.player.x = this.currentZone.maxX - game.player.w;
        game.player.vx = Math.min(0, game.player.vx);
      }
    }

    // 7c. Battements visuels traversables : Tab 09 (Ouverture du Sas) & Tab 13 (La Source libérée)
    if (!this.sasOpened && pcx >= 3875 && pcx <= 4280) {
      this._triggerSasOpening(game);
    }
    if (!this.sourceWavePlayed && pcx >= 5795 && pcx <= 6200) {
      this._triggerSourceUnleashed(game);
    }

    // 7d. Épilogue Tab 19 (Délivrance d'Odile) -> Tab 20 (Envol Bob)
    if (!this.statueFreed && pcx >= 8785 && pcx <= 9120) {
      this._beginStatueLiberation(game);
      return;
    }

    // 8. Arènes Schnoukis & Boss Tableau 14 (La Machine d'Extraction + soutien aérien Bob)
    this._updateArenas(game);
    if (!this.bossSpawned && pcx >= 6322 && pcx <= 6720) {
      this._startBossEncounter(game);
    }

    // 9. Mise à jour ennemis, boss, projectiles, zones Super, caisses, collectibles
    for (const e of game.enemies) {
      if (e.alive) e.update(dt, game);
    }
    if (game.boss && game.boss.alive) {
      game.boss.update(dt, game);
    } else if (this.bossSpawned && !this.bossDefeated && (!game.boss || !game.boss.alive)) {
      this._onPumpBossDestroyed(game);
    }
    for (const c of game.destructibles) c.update(dt);
    for (const col of game.collectibles) {
      if (col.alive) col.update(dt, game);
    }
    for (const p of game.projectiles) {
      if (p.alive) p.update(dt, game);
    }
    for (const ep of game.enemyProjectiles) {
      if (ep.alive) ep.update(dt, game);
    }
    for (const sz of game.stormZones) {
      if (sz.alive) sz.update(dt, game);
    }

    game.enemies = game.enemies.filter((e) => e.alive);
    game.projectiles = game.projectiles.filter((p) => p.alive);
    game.enemyProjectiles = game.enemyProjectiles.filter((ep) => ep.alive);
    game.stormZones = game.stormZones.filter((sz) => sz.alive);
    game.collectibles = game.collectibles.filter((c) => c.alive);

    game.particles.update(dt);
    game.superCutIn?.update?.(dt);

    // 10. Suivi caméra fluide & borné par zone (amortissement exponentiel + léger look-ahead)
    const prevCamX = game.camera.x;
    game.camera.update(game.player.x, dt, {
      targetY: game.player.y + game.player.h / 2,
      facing: game.player.facing,
      isMobile: game.isMobileView,
      groundY: game.level.groundY,
    });

    const activeZone = this.currentZone || getZoneForX(game.player.x);
    const visW = game.camera.getVisibleWidth ? game.camera.getVisibleWidth() : VIEW_W;
    if (!game.camera.locked) {
      const anchorRatio = visW < 280 ? 0.38 : 0.34;
      const targetLook = game.player.facing * (game.isMobileView ? 18 : 14);
      this.camLookAhead += (targetLook - this.camLookAhead) * (1 - Math.exp(-5.5 * dt));
      const desiredX = clampCameraToZone(
        game.player.x + this.camLookAhead - visW * anchorRatio,
        activeZone,
        visW
      );
      const smoothFactor = 1 - Math.exp(-7.5 * dt);
      game.camera.x = clampCameraToZone(
        prevCamX + (desiredX - prevCamX) * smoothFactor,
        activeZone,
        visW
      );
      game.camera.minX = activeZone.minX;
    } else {
      game.camera.x = clampCameraToZone(game.camera.x, activeZone, visW);
    }

    game.touchUI?.updateVisualState?.('playing', game.player);
  }

  render(ctx, game) {
    // 0. Cinématique d'introduction illustrée (6 écrans) en 480x270 pixel-perfect
    if (this.intro.active) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      game._renderUiScaled((c) => {
        this.intro.render(c, game);
      });
      ctx.restore();
      return;
    }

    // Phase dédiée d'ascension verticale (3 écrans peints 480x810 vers l'Arche)
    if (this.cliffAscent.active) {
      this.cliffAscent.render(ctx, game, this);
      return;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    const activeZone = this.currentZone || getZoneForX(game.player?.x || 0);

    // 1. Monde 2D avec caméra bornée à la zone active (zéro fuite d'ambiance adjacente)
    ctx.save();
    game.camera.apply(ctx);

    const camX = game.camera.x;
    const visW = game.camera.getVisibleWidth ? game.camera.getVisibleWidth() : VIEW_W;
    const groundY = game.level.groundY;

    // Bandeaux ciel/sol de sécurité assortis à la palette de la zone active
    ctx.fillStyle = activeZone.skyFill || '#c9dfec';
    ctx.fillRect(Math.floor(camX - 64), -120, Math.ceil(visW + 128), 130);
    ctx.fillStyle = activeZone.groundFill || '#3b2b22';
    ctx.fillRect(Math.floor(camX - 64), VIEW_H - 4, Math.ceil(visW + 128), 160);

    // Dessine uniquement les tableaux appartenant à la zone active (avec fondu sec -> eau vive)
    for (const sc of this.scenes) {
      if (sc.order < activeZone.startOrder || sc.order > activeZone.endOrder) continue;
      if (sc.worldX + sc.width < camX - 64 || sc.worldX > camX + visW + 64) continue;
      const wetImg = this.images.get(sc.id);
      const dryImg = this.dryImages.get(sc.id);
      const waterProg = this.getSceneWaterProgress(sc.id);
      const dx = Math.floor(sc.worldX);
      if (dryImg && dryImg.naturalWidth > 0 && waterProg < 1) {
        ctx.drawImage(dryImg, dx, 0, sc.width, sc.height);
        if (waterProg > 0.01 && wetImg && wetImg.naturalWidth > 0) {
          ctx.save();
          ctx.globalAlpha = waterProg;
          ctx.drawImage(wetImg, dx, 0, sc.width, sc.height);
          ctx.restore();
        }
      } else if (wetImg && wetImg.naturalWidth > 0) {
        ctx.drawImage(wetImg, dx, 0, sc.width, sc.height);
      } else {
        ctx.fillStyle = '#4e6347';
        ctx.fillRect(dx, 0, sc.width, sc.height);
      }
    }

    // Raccords 16-bit tramés (Bayer 4x4) + éléments naturels de plan moyen aux coutures intra-zone
    this.fluidity.renderHorizontalSeamBridges(ctx, this.scenes, this.images, activeZone, camX, visW);
    this.fluidity.renderMidgroundSeamProps(ctx, activeZone, camX, visW, groundY, this.animTime);

    // Effets de décor dynamiques sur les lieux clés (Tabs 03, 04/12, 08, 11, 12, 13, 19)
    this._renderWorldLandmarks(ctx, game, camX, visW, groundY);

    // Entités destructibles, collectibles, ennemis, Boss
    for (const c of game.destructibles) {
      if (game.camera.isVisible(c.x, c.w)) c.render(ctx, game.assets);
    }
    for (const col of game.collectibles) {
      if (game.camera.isVisible(col.x, col.w)) col.render(ctx, game.assets);
    }
    for (const e of game.enemies) {
      if (game.camera.isVisible(e.x, e.w)) e.render(ctx, game.assets, game);
    }
    if (game.boss && game.boss.alive) {
      game.boss.render(ctx, game.assets);
    }

    // Auras Super derrière le chat
    for (const sz of game.stormZones) {
      if (sz.type === 'poppy_dash' || sz.type === 'super_overdrive') {
        sz.render(ctx, groundY, game.assets, game.camera);
      }
    }

    // Ombre + Chat actif (ou Envol crépusculaire Tab 20 avec le trio sur le dos de Bob)
    if (this.finalePhase === 'bob_exit' || this.finalePhase === 'chapter_complete') {
      this._renderBobWithTrio(ctx, game.assets, this.bobExitX, this.bobExitY);
    } else {
      const p = game.player;
      ctx.fillStyle = 'rgba(18, 14, 12, 0.42)';
      ctx.beginPath();
      ctx.ellipse(
        Math.round(p.x + p.w / 2),
        groundY + 1,
        Math.max(8, p.w * 0.36),
        3.5,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      p.render(ctx, game.assets);
    }

    // Projectiles & effets avant-plan
    for (const sz of game.stormZones) {
      if (sz.type !== 'poppy_dash' && sz.type !== 'super_overdrive') {
        sz.render(ctx, groundY, game.assets, game.camera);
      }
    }
    for (const p of game.projectiles) p.render(ctx, game.assets, groundY, false);
    for (const ep of game.enemyProjectiles) ep.render(ctx);
    game.particles.render(ctx);

    ctx.restore();

    // 2. Avant-plan parallaxe léger + HUD + Overlays + Fondu de zone en espace 480x270 pixel-perfect
    game._renderUiScaled((c) => {
      this.fluidity.renderForegroundParallax(c, activeZone, camX, this.animTime);
      this._renderStageHud(c, game);
      if (game.superCutIn?.isActive?.() && !this.isAnyModalOpen()) {
        game.superCutIn.syncDuringFreeze();
        game.superCutIn.render(c, game.assets);
      }
      if (this.mastermind.isOpen()) {
        this.mastermind.render(c, game.assets);
      } else if (this.mastermind.isFadingOut()) {
        this.mastermind.renderClosingFade(c, game.assets);
      }
      if (this.pipeDream.isOpen()) {
        this.pipeDream.render(c, game.assets);
      } else if (this.pipeDream.isFadingOut()) {
        this.pipeDream.renderClosingFade(c, game.assets);
      }
      if (this.finalePhase === 'chapter_complete') {
        this._renderChapterCompleteOverlay(c, game);
      }
      if (this.zoneTransition.active) {
        this.zoneTransition.render(c);
      }
    });

    ctx.restore();
  }

  _drawSchnoukiPlug(ctx, x, y, rot = 0, blinkOn = false) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (rot !== 0) ctx.rotate(rot);
    // Corps métallique violet-acier du scellé Schnouki
    ctx.fillStyle = '#2d1c3d';
    ctx.fillRect(-7, -5, 14, 10);
    ctx.fillStyle = '#6a3d8a';
    ctx.fillRect(-6, -4, 12, 8);
    // Bandeau de serrage cyan
    ctx.fillStyle = '#4dd0e1';
    ctx.fillRect(-5, -2, 10, 4);
    ctx.fillStyle = '#1b1124';
    ctx.fillRect(-3, -1, 6, 2);
    // Voyant rouge clignotant (sabotage actif)
    ctx.fillStyle = blinkOn ? '#ff5252' : '#880e4f';
    ctx.fillRect(-1, -4, 3, 2);
    ctx.restore();
  }

  _renderWorldLandmarks(ctx, game, camX, visW, groundY) {
    const pulse = 0.65 + Math.sin(this.animTime * 4.2) * 0.35;

    // 1. Repères discrets sur les parois d'escalade (Tabs 04, 15)
    for (const cw of this.climbWalls) {
      if (cw.x + cw.w < camX - 24 || cw.x > camX + visW + 24) continue;
      ctx.fillStyle = 'rgba(128, 222, 234, 0.22)';
      ctx.fillRect(Math.round(cw.x), Math.round(cw.y), cw.w, cw.h);
      ctx.fillStyle = '#80deea';
      for (let gy = cw.y + 10; gy < cw.y + cw.h - 10; gy += 16) {
        ctx.fillRect(Math.round(cw.x + 2), Math.round(gy), 4, 2);
      }
    }

    // Tab 03 — Vanne forestière (worldX 960 + 302 = 1262, rigole 960 + 328..392)
    if (960 + 480 >= camX - 40 && 960 <= camX + visW + 40) {
      const vx = 960 + 302;
      const vy = 182;
      if (this.valveOpened) {
        const wp = this.valveWaterProgress;
        // Rotation visuelle du volant pendant l'ouverture (1,25 s)
        if (this.valveAnimTimer > 0) {
          const spinAngle = (1.25 - this.valveAnimTimer) * 9.5;
          ctx.save();
          ctx.translate(vx, vy);
          ctx.strokeStyle = '#ffdf80';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, 0, 12, 4, 0, 0, Math.PI * 2);
          ctx.stroke();
          for (let s = 0; s < 4; s++) {
            const a = spinAngle + (s * Math.PI) / 2;
            ctx.fillStyle = '#fff59d';
            ctx.fillRect(Math.round(Math.cos(a) * 10) - 1, Math.round(Math.sin(a) * 3) - 1, 3, 2);
          }
          ctx.restore();
        }
        // Jet et écume animés descendant la rigole du tunnel (960 + 372, 206 -> 960 + 334, 266)
        const steps = Math.max(1, Math.round(8 * wp));
        for (let i = 0; i < steps; i++) {
          const frac = ((i / 8) + ((this.animTime * 1.45) % 1)) % 1;
          if (frac > wp) continue;
          const rx = Math.round(960 + 376 - frac * 42);
          const ry = Math.round(206 + frac * 58);
          ctx.fillStyle = i % 2 === 0 ? '#e1f5fe' : 'rgba(79, 195, 247, 0.85)';
          ctx.fillRect(rx, ry, 5, 2);
        }
        // Mousse vive en sortie de tunnel et rebord inférieur
        if (wp > 0.25) {
          ctx.fillStyle = `rgba(225, 245, 254, ${(0.55 * wp).toFixed(2)})`;
          ctx.fillRect(960 + 364, 212 + (Math.floor(this.animTime * 16) % 3), 10, 2);
        }
        if (wp > 0.72) {
          ctx.fillStyle = '#e1f5fe';
          ctx.fillRect(960 + 331, 248 + (Math.floor(this.animTime * 22) % 8), 8, 3);
        }
      } else {
        // Volant bloqué : léger halo ambre + voyant rouge de blocage
        ctx.strokeStyle = `rgba(255, 223, 128, ${(0.45 + 0.4 * pulse).toFixed(2)})`;
        ctx.strokeRect(vx - 15.5, vy - 12.5, 31, 34);
        ctx.fillStyle = Math.floor(this.animTime * 3.5) % 2 === 0 ? '#ff5252' : '#ffab91';
        ctx.fillRect(vx - 2, vy - 8, 4, 3);
      }
    }

    // Tab 05 — Micro-brume vosgienne légère sur le Mur païen (worldX 1920, ambiance image11)
    if (1920 + 480 >= camX - 40 && 1920 <= camX + visW + 40) {
      const mx0 = 1920;
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const drift = Math.round(((this.animTime * (7 + i * 3) + i * 145) % 440) - 40);
        const my = 128 + i * 28 + Math.round(Math.sin(this.animTime * 0.9 + i) * 4);
        const mw = 135 + i * 28;
        const mistGrad = ctx.createLinearGradient(mx0 + drift, 0, mx0 + drift + mw, 0);
        mistGrad.addColorStop(0, 'rgba(226, 238, 242, 0)');
        mistGrad.addColorStop(0.5, `rgba(226, 238, 242, ${(0.11 - i * 0.015).toFixed(3)})`);
        mistGrad.addColorStop(1, 'rgba(226, 238, 242, 0)');
        ctx.fillStyle = mistGrad;
        ctx.fillRect(mx0 + drift, my, mw, 16 + i * 4);
      }
      ctx.restore();
    }

    // Tab 08 — Le Seuil de grès : Arche du Mur païen + Poe perché sur la stèle droite (worldX 3360)
    if (3360 + 480 >= camX - 40 && 3360 <= camX + visW + 40) {
      const ax = 3360;
      this._renderPoeBird(ctx, ax + 334, 142, false, -1, game.assets);
      if (this.archUnlocked) {
        const grad = ctx.createRadialGradient(ax + 240, 186, 6, ax + 240, 186, 52);
        grad.addColorStop(0, `rgba(255, 245, 157, ${(0.52 * pulse).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(105, 240, 174, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(ax + 186, 130, 108, 108);
        const secret = this.mastermind.puzzle.secret;
        for (let i = 0; i < secret.length; i++) {
          const dx = ax + 212 + i * 15;
          ctx.fillStyle = 'rgba(105, 240, 174, 0.65)';
          ctx.fillRect(dx - 6, 229, 12, 8);
          drawArchGlyphIcon(ctx, secret[i], dx, 233, 0.4, 0.95);
        }
      } else {
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = `rgba(255, 202, 40, ${(0.24 + 0.18 * pulse).toFixed(2)})`;
          ctx.fillRect(ax + 207 + i * 15, 231, 10, 6);
        }
      }
    }

    // Tab 09 — Ouverture du Sas (worldX 3840) : faisceau doré rayonnant & poussières lumineuses sur le portail peint
    if (3840 + 480 >= camX - 40 && 3840 <= camX + visW + 40) {
      const sx = 3840;
      const openProgress = this.sasOpened
        ? Math.min(1, Math.max(0, 1 - this.sasAnimTimer / 2.4))
        : 0.35;
      const beamAlpha = (0.22 + 0.38 * openProgress * pulse).toFixed(2);
      const beamGrad = ctx.createRadialGradient(sx + 240, 168, 10, sx + 240, 174, 98);
      beamGrad.addColorStop(0, `rgba(255, 250, 206, ${beamAlpha})`);
      beamGrad.addColorStop(1, 'rgba(255, 223, 128, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(sx + 140, 74, 200, 170);

      // Poussières dorées s'échappant du seuil ouvert
      ctx.fillStyle = '#fff9c4';
      for (let i = 0; i < 7; i++) {
        const mx = sx + 206 + ((i * 11 + Math.floor(this.animTime * 10)) % 68);
        const my = 216 - ((Math.floor(this.animTime * 26 + i * 19)) % 112);
        ctx.fillRect(mx, my, 2, 2);
      }
    }

    // Tab 11 — Aqueduc en terrasses (worldX 4800) : à sec à l'aller, 4 cascades vives dès la Source rétablie
    if (4800 + 480 >= camX - 40 && 4800 <= camX + visW + 40) {
      const aqX = 4800;
      const aqProg = this.getSceneWaterProgress('10-aqueduc-cascade');
      if (aqProg > 0.2) {
        const falls = [
          { x: 158, y: 108, h: 24, w: 6 },
          { x: 215, y: 140, h: 31, w: 7 },
          { x: 179, y: 185, h: 22, w: 6 },
          { x: 290, y: 180, h: 38, w: 8 },
        ];
        ctx.save();
        ctx.globalAlpha = Math.min(1, aqProg * 0.9);
        for (let i = 0; i < falls.length; i++) {
          const f = falls[i];
          const off = Math.floor(this.animTime * 26 + i * 7) % 10;
          ctx.fillStyle = '#e1f5fe';
          ctx.fillRect(aqX + f.x, f.y + off, 2, Math.max(6, f.h - 10));
          ctx.fillStyle = 'rgba(225, 245, 254, 0.85)';
          ctx.fillRect(aqX + f.x - 3, f.y + f.h, f.w + 4, 2);
        }
        ctx.restore();
      }
    }

    // Tab 12 — La Source en contrebas 678 m (worldX 5280)
    if (5280 + 480 >= camX - 40 && 5280 <= camX + visW + 40) {
      const sx = 5280;
      const wp = this.getSceneWaterProgress('11-grotte-source');
      const blinkOn = Math.floor(this.animTime * 4) % 2 === 0;

      // 1. Scellé/bouchon Schnouki sur le bec sec avant l'éjection
      if (!this.sourceRestored || (this.sourceCelebrationActive && !this.sourcePlugEjected)) {
        const shakeX =
          this.sourceCelebrationActive && this.sourceCelebrationTimer < 0.36
            ? Math.round(Math.sin(this.sourceCelebrationTimer * 65) * 2.5)
            : 0;
        const shakeY =
          this.sourceCelebrationActive && this.sourceCelebrationTimer < 0.36
            ? Math.round(Math.cos(this.sourceCelebrationTimer * 52) * 1.5)
            : 0;
        this._drawSchnoukiPlug(ctx, sx + 209 + shakeX, 178 + shakeY, 0, blinkOn);

        // Goutte solitaire lente qui tombe dans la vasque sèche avant réparation
        if (!this.sourceRestored) {
          const dropCycle = (this.animTime % 1.55) / 1.55;
          if (dropCycle < 0.65) {
            const dy = Math.round(184 + (dropCycle / 0.65) * 24);
            ctx.fillStyle = '#80deea';
            ctx.fillRect(sx + 208, dy, 2, 3);
          } else if (dropCycle < 0.78) {
            ctx.fillStyle = 'rgba(128, 222, 234, 0.7)';
            ctx.fillRect(sx + 205, 209, 8, 1);
          }
          // Halo d'invite subtil autour du bassin octogonal sec
          ctx.strokeStyle = `rgba(129, 212, 250, ${(0.45 + 0.4 * pulse).toFixed(2)})`;
          ctx.strokeRect(sx + 178.5, 198.5, 52, 22);
        }
      }

      // 2. Bouchon Schnouki éjecté en vol parabolique
      if (this.sourcePlugFly) {
        this._drawSchnoukiPlug(
          ctx,
          this.sourcePlugFly.x,
          this.sourcePlugFly.y,
          this.sourcePlugFly.rot,
          true
        );
      }

      // 3. Jaillissement progressif puis scintillements subtils sur la Source rétablie
      if (this.sourceRestored && wp > 0.02) {
        const isSurging = this.sourceCelebrationActive || wp < 0.98;
        // Halo turquoise discret autour de la source retrouvée
        const glowR = Math.round(24 + 34 * wp);
        const grad = ctx.createRadialGradient(sx + 204, 204, 4, sx + 204, 204, glowR);
        grad.addColorStop(
          0,
          `rgba(129, 212, 250, ${((isSurging ? 0.44 : 0.22) * wp * pulse).toFixed(2)})`
        );
        grad.addColorStop(1, 'rgba(41, 182, 246, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(sx + 204 - glowR, 204 - glowR, glowR * 2, glowR * 2);

        // Jet du bec -> vasque : jet plein pendant le jaillissement, puis fins éclats d'écume sur le jet peint
        const jetFrac = Math.min(1, wp / 0.35);
        const jetH = Math.max(4, Math.round(28 * jetFrac));
        if (isSurging) {
          ctx.fillStyle = 'rgba(79, 195, 247, 0.85)';
          ctx.fillRect(sx + 203, 178, 5, jetH);
        }
        ctx.fillStyle = isSurging ? '#e1f5fe' : 'rgba(225, 245, 254, 0.62)';
        const glintY = 180 + (Math.floor(this.animTime * 28) % Math.max(3, Math.min(10, jetH)));
        ctx.fillRect(sx + 204, glintY, 2, isSurging ? Math.max(4, jetH - 8) : 7);

        // Écume et remous dans la vasque octogonale (wp >= 0.22)
        if (wp >= 0.22) {
          const bAlpha = Math.min(1, (wp - 0.22) / 0.25);
          ctx.fillStyle = `rgba(225, 245, 254, ${((isSurging ? 0.8 : 0.45) * bAlpha).toFixed(2)})`;
          const rippleW = isSurging ? 22 : 14;
          const rippleOff = Math.floor(this.animTime * 10) % 4;
          ctx.fillRect(sx + 203 - Math.floor(rippleW / 2) + (rippleOff % 2), 208, rippleW, 2);
        }

        // Vague lumineuse courant au creux de la rigole du sol vers la droite (y = 224 -> 238)
        if (wp >= 0.32) {
          const troughReach = Math.min(1, (wp - 0.32) / 0.55);
          const maxX = Math.round(230 + troughReach * 194);
          const waveShift = Math.floor(this.animTime * 46) % 28;
          ctx.fillStyle = isSurging ? 'rgba(225, 245, 254, 0.85)' : 'rgba(225, 245, 254, 0.5)';
          for (let rx = 230 + waveShift; rx < maxX; rx += 28) {
            const ry = Math.round(224 + ((rx - 230) / 194) * 14);
            ctx.fillRect(sx + rx, ry, isSurging ? 8 : 5, 1);
          }
          // Front de vague brillant uniquement pendant le remplissage en direct
          if (troughReach < 0.98) {
            const headY = Math.round(224 + troughReach * 14);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(sx + maxX - 4, headY - 1, 8, 3);
          }
        }

        // Cascades latérales gauche & droite : fins reflets animés sur l'eau peinte
        if (wp >= 0.55) {
          const sideAlpha = Math.min(1, (wp - 0.55) / 0.4);
          ctx.save();
          ctx.globalAlpha = sideAlpha * (isSurging ? 0.85 : 0.55);
          ctx.fillStyle = '#e1f5fe';
          ctx.fillRect(sx + 26, 171 + (Math.floor(this.animTime * 18) % 6), 2, 8);
          if (isSurging) {
            ctx.fillStyle = 'rgba(79, 195, 247, 0.65)';
            ctx.fillRect(sx + 448, 178, 8, 46);
          }
          ctx.fillStyle = '#e1f5fe';
          ctx.fillRect(sx + 450, 180 + (Math.floor(this.animTime * 26) % 12), 2, 16);
          ctx.restore();
        }

        ctx.fillStyle = 'rgba(225, 245, 254, 0.72)';
        for (const d of this.waterDrops) {
          if (d.zone === 'cascade' && wp < 0.6) continue;
          ctx.fillRect(Math.round(sx + d.x), Math.round(d.y), 1, 2);
        }
      }
    }

    // Tab 13 — La Source libérée (worldX 5760) : écume animée & gouttelettes scintillantes
    if (5760 + 480 >= camX - 40 && 5760 <= camX + visW + 40) {
      const wx = 5760;
      const surge = this.sourceWaveTimer > 0 ? 1.4 : 1.0;
      ctx.fillStyle = `rgba(225, 245, 254, ${(0.45 + 0.35 * pulse).toFixed(2)})`;
      for (let i = 0; i < 8; i++) {
        const rx = wx + 135 + ((i * 38 + Math.floor(this.animTime * 48 * surge)) % 270);
        const ry = 148 + (i % 3) * 22 + Math.round(Math.sin(this.animTime * 6 + i) * 3);
        ctx.fillRect(rx, ry, 10, 2);
      }
      // Écume vive au pied de la cascade gauche
      ctx.fillStyle = '#e1f5fe';
      ctx.fillRect(wx + 138, 146 + (Math.floor(this.animTime * 18) % 4), 22, 4);
    }

    // Tab 19 — Délivrance d'Odile (worldX 8640) : halo doré rayonnant autour de la niche peinte + Poe en vol
    if (8640 + 480 >= camX - 40 && 8640 <= camX + visW + 40) {
      const ox = 8640;
      const haloR = this.statueFreed ? 76 : 44;
      const haloGrad = ctx.createRadialGradient(ox + 240, 146, 8, ox + 240, 146, haloR);
      haloGrad.addColorStop(0, `rgba(255, 252, 210, ${(this.statueFreed ? 0.62 : 0.32) * pulse})`);
      haloGrad.addColorStop(1, 'rgba(255, 223, 128, 0)');
      ctx.fillStyle = haloGrad;
      ctx.fillRect(ox + 240 - haloR, 146 - haloR, haloR * 2, haloR * 2);

      // Particules dorées ascendantes autour de la statue peinte
      ctx.fillStyle = '#fff9c4';
      for (let i = 0; i < 6; i++) {
        const px = ox + 212 + ((i * 13) % 56);
        const py = 186 - ((Math.floor(this.animTime * 22 + i * 17)) % 88);
        ctx.fillRect(px, py, 2, 2);
      }

      // Poe volant paisiblement au-dessus de la balustrade à droite (tourné vers Sainte Odile)
      this._renderPoeBird(
        ctx,
        ox + 356,
        96 + Math.round(Math.sin(this.animTime * 3.5) * 6),
        true,
        -1,
        game.assets
      );
    }
  }

  _renderPoeBird(ctx, cx, cy, flying, facing = -1, assets = null) {
    drawPoeSprite(ctx, {
      x: cx,
      y: cy,
      state: flying ? POE_STATES.FLAP : POE_STATES.PERCH,
      facing,
      animTime: this.animTime,
      assets,
      shadow: !flying,
    });
  }

  _renderBobWithTrio(ctx, assets, x, y) {
    this._renderBobDragon(ctx, assets, x, y, true);
    // Les 3 chats (Skunk, Poppy, Coco) réunis sur le dos de Bob en vol crépusculaire !
    const riders = [
      { key: 'skunk_idle', dx: 12, dy: -8, color: '#263238' },
      { key: 'poppy_idle', dx: 24, dy: -6, color: '#d87a34' },
      { key: 'coco_idle', dx: 35, dy: -7, color: '#f5f5f5' },
    ];
    for (const r of riders) {
      const sprite = assets?.get?.(r.key);
      const rx = Math.round(x + r.dx);
      const ry = Math.round(y + r.dy);
      if (sprite && sprite.naturalWidth > 0) {
        ctx.drawImage(sprite, rx, ry, 18, 16);
      } else {
        ctx.fillStyle = r.color;
        ctx.fillRect(rx, ry + 4, 10, 8);
      }
    }
  }

  _renderBobDragon(ctx, assets, x, y, flyingRight) {
    const img = assets?.get?.('bob_fly') || assets?.get?.('bob_idle');
    ctx.save();
    if (img && img.naturalWidth > 0) {
      const drawW = 68;
      const drawH = 56;
      if (!flyingRight) {
        ctx.translate(Math.round(x + drawW), Math.round(y));
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, drawW, drawH);
      } else {
        ctx.drawImage(img, Math.round(x), Math.round(y), drawW, drawH);
      }
    } else {
      ctx.fillStyle = '#43a047';
      ctx.fillRect(Math.round(x), Math.round(y), 52, 40);
    }
    ctx.restore();
  }

  _renderStageHud(ctx, game) {
    const p = game.player;
    const cfg = p.getActiveConfig();
    const sc = this.getCurrentScene(p.x + p.w / 2);

    // 1. Bloc chat actif + PV + Jauge Statique (haut-gauche)
    ctx.fillStyle = 'rgba(16, 14, 16, 0.84)';
    ctx.fillRect(6, 6, 174, 32);
    ctx.strokeStyle = cfg.color || '#ffca28';
    ctx.strokeRect(6.5, 6.5, 173, 31);

    ctx.fillStyle = '#ffdf80';
    ctx.font = 'bold 5.8px monospace';
    ctx.textAlign = 'left';
    const totalTabs = String(this.scenes.length || 20).padStart(2, '0');
    ctx.fillText(
      `TAB ${String(sc.order).padStart(2, '0')}/${totalTabs} • ${sc.label.toUpperCase().slice(0, 19)}`,
      12,
      15
    );

    // PV
    const hpRatio = Math.max(0, Math.min(1, p.hp / (p.maxHp || 100)));
    ctx.fillStyle = '#2b1b1b';
    ctx.fillRect(12, 19, 80, 6);
    ctx.fillStyle = hpRatio > 0.35 ? '#66bb6a' : '#ef5350';
    ctx.fillRect(12, 19, Math.round(80 * hpRatio), 6);

    // Statique (Super)
    const stRatio = Math.max(0, Math.min(1, (p.staticEnergy || 0) / 100));
    ctx.fillStyle = '#141e2e';
    ctx.fillRect(98, 19, 76, 6);
    ctx.fillStyle = stRatio >= 1 ? '#ffca28' : '#4fc3f7';
    ctx.fillRect(98, 19, Math.round(76 * stRatio), 6);

    ctx.fillStyle = '#d7ccc8';
    ctx.font = 'bold 5.5px monospace';
    ctx.fillText(`${cfg.name.toUpperCase()} [1/2/3]`, 12, 33);
    ctx.fillStyle = '#b3e5fc';
    ctx.fillText(stRatio >= 1 ? 'SUPER PRÊT [ESPACE]' : 'STATIQUE', 98, 33);

    // 2. Jauge SOURCE DE SAINTE-ODILE (haut-centre)
    const gx = 186;
    const gy = 6;
    const gw = 152;
    const gh = 26;
    ctx.fillStyle = 'rgba(12, 22, 28, 0.88)';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = this.sourceRestored ? '#69f0ae' : '#4fc3f7';
    ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

    ctx.fillStyle = '#78909c';
    ctx.fillRect(gx + 5, gy + 6, 8, 5);
    ctx.fillStyle = this.sourceRestored ? '#69f0ae' : '#4fc3f7';
    ctx.fillRect(gx + 11, gy + 11, 3, 7);
    ctx.fillStyle = '#e1f5fe';
    ctx.fillRect(gx + 8, gy + 17, 10, 3);

    ctx.fillStyle = this.sourceRestored ? '#b9f6ca' : '#e1f5fe';
    ctx.font = 'bold 6px monospace';
    ctx.fillText(`SOURCE SAINTE-ODILE ${Math.round(this.sourceGauge)}%`, gx + 22, gy + 13);

    const bx = gx + 22;
    const by = gy + 17;
    const bw = gw - 28;
    ctx.fillStyle = '#0d1b24';
    ctx.fillRect(bx, by, bw, 5);
    const fillW = Math.round((bw * Math.max(0, Math.min(100, this.sourceGauge))) / 100);
    ctx.fillStyle = this.sourceRestored ? '#00e676' : '#29b6f6';
    ctx.fillRect(bx, by, fillW, 5);

    // 3. Invite contextuelle devant Vanne / Arche / Source
    const prompt = this._getNearbyPrompt(p);
    if (prompt) {
      const bob = Math.round(Math.sin(this.animTime * 5) * 2);
      const pz = this.promptZone;
      ctx.fillStyle = 'rgba(18, 16, 14, 0.9)';
      ctx.fillRect(pz.x, pz.y + bob, pz.w, pz.h);
      ctx.strokeStyle = '#ffdf80';
      ctx.strokeRect(pz.x + 0.5, pz.y + bob + 0.5, pz.w - 1, pz.h - 1);
      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(prompt.label, pz.x + pz.w / 2, pz.y + bob + 12);
    }

    // 4. Flèche GO! ->
    if (this.goArrowTimer > 0 && Math.floor(this.animTime * 4) % 2 === 0 && !this.activeArena) {
      ctx.fillStyle = 'rgba(16, 26, 18, 0.84)';
      ctx.fillRect(410, 126, 62, 22);
      ctx.strokeStyle = '#ffdf80';
      ctx.strokeRect(410.5, 126.5, 61, 21);
      ctx.fillStyle = '#ffdf80';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GO! ->', 441, 140);
    }

    // 5. Barre de vie segmentée + jauge PRESSION : XX% (⚠ DANGER ⚠) du Boss Machine d'Extraction
    if (game.boss && game.boss.alive) {
      const ratio = Math.max(0, Math.min(1, game.boss.hp / game.boss.maxHp));
      const press = Math.round(game.boss.pressure || 0);
      const danger = press >= 70;
      const dangerPulse = danger && Math.floor(this.animTime * 6) % 2 === 0;

      ctx.fillStyle = 'rgba(14, 14, 22, 0.92)';
      ctx.fillRect(46, VIEW_H - 30, 388, 26);
      ctx.strokeStyle = dangerPulse ? '#ff5252' : '#cfd8dc';
      ctx.strokeRect(46.5, VIEW_H - 29.5, 387, 25);

      // Titre Boss + statut bouclier
      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 6.2px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `BOSS : ${game.boss.name}${game.boss.shieldHp > 0 ? ' • BLINDAGE' : ''}`,
        52,
        VIEW_H - 21
      );
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffcc80';
      ctx.font = 'bold 5.5px monospace';
      ctx.fillText('TIRER SUR LES VANNES !', 428, VIEW_H - 21);

      // Barre de PV segmentée (rouge -> or)
      const hpX = 52;
      const hpY = VIEW_H - 18;
      const hpW = 376;
      ctx.fillStyle = '#261416';
      ctx.fillRect(hpX, hpY, hpW, 5);
      const hpGrad = ctx.createLinearGradient(hpX, 0, hpX + hpW, 0);
      hpGrad.addColorStop(0, '#ef5350');
      hpGrad.addColorStop(0.68, '#ff7043');
      hpGrad.addColorStop(1, '#ffca28');
      ctx.fillStyle = hpGrad;
      ctx.fillRect(hpX, hpY, Math.round(hpW * ratio), 5);
      // Séparateurs de segments (4 blocs)
      ctx.fillStyle = '#14141c';
      for (let s = 1; s < 4; s++) {
        ctx.fillRect(hpX + Math.round((hpW * s) / 4), hpY, 2, 5);
      }

      // Sous-jauge PRESSION : XX% + badges ⚠ DANGER ⚠
      const prX = 128;
      const prY = VIEW_H - 11;
      const prW = 224;
      ctx.fillStyle = '#1c1820';
      ctx.fillRect(prX, prY, prW, 5);
      ctx.fillStyle = danger ? '#ff5252' : '#ff9800';
      ctx.fillRect(prX, prY, Math.round((prW * Math.min(100, press)) / 100), 5);

      ctx.textAlign = 'center';
      ctx.font = 'bold 5.5px monospace';
      ctx.fillStyle = dangerPulse ? '#ff8a80' : '#ef9a9a';
      ctx.fillText(danger ? '▲ DANGER ▲' : 'PRESSION', 88, VIEW_H - 6.5);
      ctx.fillText(danger ? '▲ DANGER ▲' : 'BOB AUTO', 390, VIEW_H - 6.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`PRESSION : ${press}%`, prX + prW / 2, VIEW_H - 6.5);
    }

    // 6. Toast narratif bas d'écran
    if (this.toast && !this.isAnyModalOpen() && !(game.boss && game.boss.alive)) {
      const a = Math.min(1, this.toast.timer / 0.45);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(16, 18, 16, 0.88)';
      ctx.fillRect(28, VIEW_H - 20, VIEW_W - 56, 15);
      ctx.strokeStyle = '#ffdf80';
      ctx.strokeRect(28.5, VIEW_H - 19.5, VIEW_W - 57, 14);
      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 6px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.toast.text, VIEW_W / 2, VIEW_H - 10);
      ctx.globalAlpha = 1;
    }

    // 6b. Bandeau de célébration en direct : « GRÂCE À VOUS, LA SOURCE COULE À NOUVEAU ! »
    if (this.sourceCelebrationActive && this.sourceCelebrationTimer >= 0.85) {
      const fadeIn = Math.min(1, (this.sourceCelebrationTimer - 0.85) / 0.35);
      const bx2 = 44;
      const by2 = 42;
      const bw2 = VIEW_W - 88;
      const bh2 = 36;
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.fillStyle = 'rgba(10, 26, 36, 0.92)';
      ctx.fillRect(bx2, by2, bw2, bh2);
      ctx.strokeStyle = '#69f0ae';
      ctx.strokeRect(bx2 + 0.5, by2 + 0.5, bw2 - 1, bh2 - 1);
      ctx.strokeStyle = '#ffdf80';
      ctx.strokeRect(bx2 + 2.5, by2 + 2.5, bw2 - 5, bh2 - 5);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 8px monospace';
      ctx.fillText('★ GRÂCE À VOUS, LA SOURCE COULE À NOUVEAU ! ★', VIEW_W / 2, by2 + 15);

      ctx.fillStyle = '#80deea';
      ctx.font = 'bold 6px monospace';
      ctx.fillText('LA SOURCE DE SAINTE-ODILE REPREND VIE • 75 %', VIEW_W / 2, by2 + 25);

      if (this.sourceCelebrationTimer >= 0.95 && Math.floor(this.animTime * 3) % 2 === 0) {
        ctx.fillStyle = '#cfd8dc';
        ctx.font = '5.5px monospace';
        ctx.fillText('[ENTRÉE / CLIC] CONTINUER', VIEW_W / 2, by2 + 33);
      }
      ctx.restore();
    }

    // 7. Flash doux de jalon
    if (this.flashTimer > 0) {
      const a = Math.min(0.42, this.flashTimer * 0.32);
      ctx.fillStyle = `rgba(${this.flashColor}, ${a.toFixed(2)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  _renderChapterCompleteOverlay(ctx, game) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 18, 22, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#1b2420';
    ctx.fillRect(48, 42, 384, 192);
    ctx.strokeStyle = '#ffdf80';
    ctx.lineWidth = 2;
    ctx.strokeRect(49, 43, 382, 190);
    ctx.lineWidth = 1;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffdf80';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('★ MONT SAINTE-ODILE LIBÉRÉ ! ★', VIEW_W / 2, 74);

    ctx.fillStyle = '#b9f6ca';
    ctx.font = 'bold 8px monospace';
    ctx.fillText('Source rétablie à 100 % • Sainte Odile délivrée', VIEW_W / 2, 96);

    ctx.fillStyle = '#e1f5fe';
    ctx.font = 'bold 7.5px monospace';
    ctx.fillText(`SCORE TOTAL : ${String(game.score || 0).padStart(6, '0')}`, VIEW_W / 2, 114);

    // Frise de parcours géographique parcouru (altitudes réelles OSM)
    ctx.fillStyle = 'rgba(12, 24, 28, 0.85)';
    ctx.fillRect(68, 124, 344, 24);
    ctx.strokeStyle = '#4fc3f7';
    ctx.strokeRect(68.5, 124.5, 343, 23);
    ctx.fillStyle = '#80deea';
    ctx.font = 'bold 5.5px monospace';
    ctx.fillText(
      'GROSSMATT (711 M)  →  MUR PAÏEN  →  SOURCE (678 M)  →  COUVENT (764 M)',
      VIEW_W / 2,
      135
    );
    ctx.fillStyle = '#cfd8dc';
    ctx.font = '5px monospace';
    ctx.fillText(
      'Aile est (1687) • Chapelles Larmes & Anges (XIIe s.) • Tombes mérovingiennes',
      VIEW_W / 2,
      144
    );

    ctx.fillStyle = '#ede7f6';
    ctx.font = '6.5px monospace';
    ctx.fillText(
      "Bob déploie ses ailes : cap vers la prochaine page des « Légendes d'Alsace » !",
      VIEW_W / 2,
      164
    );

    const btn = this.continueChapterBtn;
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(btn.x, btn.y - 12, btn.w, btn.h);
    ctx.strokeStyle = '#ffdf80';
    ctx.strokeRect(btn.x + 0.5, btn.y - 11.5, btn.w - 1, btn.h - 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 7px monospace';
    ctx.fillText('CONTINUER VERS LA SUITE [ENTRÉE]', btn.x + btn.w / 2, btn.y + 4);

    ctx.fillStyle = '#90a4ae';
    ctx.font = '5px monospace';
    ctx.fillText(
      'Repères géographiques : © contributeurs OpenStreetMap (ODbL)',
      VIEW_W / 2,
      225
    );
    ctx.restore();
  }

  getSnapshot(game = null) {
    const p = game?.player;
    const sc = p ? this.getCurrentScene(p.x + p.w / 2) : this.scenes[0];
    return {
      active: this.active,
      tableauOrder: sc?.order || 1,
      sceneId: sc?.id || '01-oree-sapins',
      zoneId: this.currentZone?.id || 'zone_foret_mur',
      transitioning: this.zoneTransition.active,
      catId: p?.getActiveConfig?.()?.id || 'skunk',
      sourceGauge: Math.round(this.sourceGauge),
      sourceGaugeTarget: this.sourceGaugeTarget,
      valveOpened: this.valveOpened,
      archUnlocked: this.archUnlocked,
      sourceRestored: this.sourceRestored,
      poeStopsTriggered: Array.from(this.triggeredPoeStops),
      finalePhase: this.finalePhase,
      bossSpawned: this.bossSpawned,
      bossDefeated: this.bossDefeated,
      statueFreed: this.statueFreed,
      modalOpen: this.isAnyModalOpen(),
    };
  }
}
