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
import { ForeuseHydroSchnouki } from './hydroDrillBoss.js';

export const SAINTE_ODILE_STAGE = 'SAINTE_ODILE_STAGE';

function hitRect(x, y, r) {
  return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export class SainteOdileStage {
  constructor() {
    this.manifest = manifest;
    this.scenes = manifest.scenes || [];
    this.images = new Map();
    this.loadedCount = 0;

    // 2 mini-jeux sans chrono intégrés directement au parcours
    const scene08 = this.scenes.find((s) => s.id === '08-arche-glyphes');
    const scene11 = this.scenes.find((s) => s.id === '11-grotte-source');
    this.mastermind = new MastermindArcheModal({
      slots: scene08?.puzzle?.slots || 4,
      symbols: scene08?.puzzle?.symbols,
      poeHintAfterTries: scene08?.puzzle?.poeHintAfterTries ?? 3,
    });
    this.pipeDream = new PipeDreamSourceModal({
      cols: scene11?.puzzle?.cols || 5,
      rows: scene11?.puzzle?.rows || 4,
    });

    this.active = false;
    this.animTime = 0;
    this.demoSeed = false;

    // Progression Source de Sainte-Odile : 0 % -> 25 % (Vanne) -> 50 % (Arche) -> 100 % (Source)
    this.sourceGauge = 0;
    this.sourceGaugeTarget = 0;
    this.valveOpened = false;
    this.archUnlocked = false;
    this.sourceRestored = false;

    // État des 3 haltes Poe RPG 16-bit et des arènes
    this.triggeredPoeStops = new Set();
    this.arenas = [];
    this.activeArena = null;
    this.climbWalls = [];

    // Climax Tableau 15 : Boss -> Libération Statue -> Halte Poe #3 -> Envol Bob -> Fin chapitre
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
    this.promptZone = { x: 144, y: 98, w: 192, h: 20 };
    this.continueChapterBtn = { x: 126, y: 194, w: 228, h: 26 };
  }

  _preloadAllTableaux() {
    if (typeof Image === 'undefined') return;
    for (const sc of this.scenes) {
      if (this.images.has(sc.id)) continue;
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) this.loadedCount += 1;
      };
      img.src = `./${this.manifest.basePath}/${sc.file}`;
      this.images.set(sc.id, img);
    }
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
        triggerX: 4385,
        lockX: 4320,
        label: 'AQUEDUC EN TERRASSES',
        started: false,
        cleared: false,
        spawns: [
          { type: 'technicien', x: 4540, y: groundY - 32 },
          { type: 'lourd', x: 4680, y: groundY - 40 },
          { type: 'soldat', x: 4460, y: groundY - 32 },
        ],
      },
      {
        id: 'arena_remparts',
        triggerX: 5830,
        lockX: 5760,
        label: 'REMPARTS DU COUVENT',
        started: false,
        cleared: false,
        spawns: [
          { type: 'volant', x: 5940, y: 86 },
          { type: 'kamikaze', x: 6100, y: groundY - 32 },
          { type: 'soldat', x: 6040, y: groundY - 32 },
          { type: 'volant', x: 6140, y: 102 },
        ],
      },
    ];

    const enemies = [
      // Patrouilles forestières & crêtes (hors arènes)
      new Schnouki('soldat', 340, groundY - 32),
      new Schnouki('soldat', 760, groundY - 32),
      new Schnouki('volant', 2660, 94),
      new Schnouki('soldat', 4060, groundY - 32),
    ];

    const destructibles = [
      new DestructibleCrate(246, groundY - 32, 'bretzel'),
      new DestructibleCrate(680, groundY - 32, 'weapon_bretzel'),
      new DestructibleCrate(1620, groundY - 32, 'kougelhopf'),
      new DestructibleCrate(2580, groundY - 32, 'bretzel'),
      new DestructibleCrate(3060, groundY - 32, 'weapon_laser'),
      new DestructibleCrate(4140, groundY - 32, 'choucroute'),
      new DestructibleCrate(4600, groundY - 32, 'weapon_rockets'),
      new DestructibleCrate(5460, groundY - 32, 'munster'),
      new DestructibleCrate(6020, groundY - 32, 'kougelhopf'),
    ];

    const collectibles = [
      new Collectible(6480, groundY - 26, 'bretzel'),
      new Collectible(6610, groundY - 26, 'kougelhopf'),
    ];

    return { enemies, destructibles, collectibles };
  }

  enter(game, { tab = 1, demoSeed = false } = {}) {
    this._preloadAllTableaux();
    this.active = true;
    this.animTime = 0;
    this.demoSeed = Boolean(demoSeed);

    this.sourceGauge = 0;
    this.sourceGaugeTarget = 0;
    this.valveOpened = false;
    this.archUnlocked = false;
    this.sourceRestored = false;
    this.triggeredPoeStops.clear();
    this.activeArena = null;

    this.bossSpawned = false;
    this.bossDefeated = false;
    this.statueFreed = false;
    this.finalePhase = 'explore';
    this.finaleTimer = 0;
    this.bobExitX = 7076;
    this.bobExitY = 174;
    this.flashTimer = 0;
    this.goArrowTimer = 2.4;
    this.cocoSwitchCooldown = 0;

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

    const targetTab = Math.max(1, Math.min(15, Number(tab) || 1));
    if (targetTab > 1) {
      this.warpToTableau(targetTab, game);
    }
  }

  exit() {
    this.active = false;
    this.mastermind.close(false);
    this.pipeDream.close(false);
  }

  isActive() {
    return this.active;
  }

  isAnyModalOpen() {
    return this.active && (this.mastermind.isOpen() || this.pipeDream.isOpen());
  }

  showToast(text, duration = 3.5) {
    this.toast = { text, timer: duration, max: duration };
  }

  getCurrentScene(worldX) {
    const idx = Math.max(0, Math.min(this.scenes.length - 1, Math.floor((worldX || 0) / VIEW_W)));
    return this.scenes[idx] || this.scenes[0];
  }

  /**
   * Téléporte directement sur l'un des 15 tableaux (1..15) en cohérence avec la progression.
   */
  warpToTableau(tabOrder, game) {
    if (!this.active) return null;
    const order = Math.max(1, Math.min(15, Math.floor(Number(tabOrder) || 1)));
    const sc = this.scenes[order - 1];
    if (!sc) return null;

    // Aligne proprement les jalons antérieurs au tableau ciblé
    if (order > 3 && !this.valveOpened) {
      this.valveOpened = true;
      this.sourceGauge = Math.max(this.sourceGauge, 25);
      this.sourceGaugeTarget = Math.max(this.sourceGaugeTarget, 25);
    }
    if (order > 5) this.triggeredPoeStops.add('poe_mur_paien');
    if (order > 8 && !this.archUnlocked) {
      this.archUnlocked = true;
      this.sourceGauge = Math.max(this.sourceGauge, 50);
      this.sourceGaugeTarget = Math.max(this.sourceGaugeTarget, 50);
    }
    if (order > 11) {
      this.triggeredPoeStops.add('poe_source_sainte_odile');
      if (!this.sourceRestored) {
        this.sourceRestored = true;
        this.sourceGauge = 100;
        this.sourceGaugeTarget = 100;
      }
    }

    // Nettoie les arènes situées avant le tableau cible
    for (const ar of this.arenas) {
      if (ar.lockX < sc.worldX) {
        ar.started = true;
        ar.cleared = true;
      }
    }
    this.activeArena = null;

    const spawnX = sc.worldX + 68;
    game.player.x = spawnX;
    game.player.y = game.level.groundY - game.player.h;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.facing = 1;
    game.projectiles = [];
    game.enemyProjectiles = [];

    game.camera.unlock();
    game.camera.minX = Math.max(0, sc.worldX);
    game.camera.x = Math.max(0, Math.min(game.level.width - VIEW_W, sc.worldX));
    game.camera.y = 0;

    if (order === 15) {
      this._startBossEncounter(game);
    }
    this.showToast(`TAB ${String(order).padStart(2, '0')} — ${sc.label.toUpperCase()}`, 3.2);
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
   * Auto-switch sur Coco dès que le chat aborde une paroi d'escalade (Tabs 04, 06, 12).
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
    const moveAxis = game.input?.getMoveAxis ? game.input.getMoveAxis() : 0;
    const tryingClimb = !p.onGround || Math.abs(moveAxis) > 0.1 || p.touchingWall !== 0;
    if (!tryingClimb) return false;

    for (const wall of this.climbWalls) {
      const nearX = pRight >= wall.x - 16 && pLeft <= wall.x + wall.w + 16;
      const overlapY = pBottom > wall.y + 8 && pTop < wall.y + wall.h;
      if (nearX && overlapY) {
        p.switchTo(2, game, true);
        this.cocoSwitchCooldown = 0.6;
        game.particles?.spawnHitSparks?.(p.x + p.w / 2, p.y + p.h / 2, '#80deea', 8);
        game.particles?.emitFloatingText?.(
          p.x + p.w / 2,
          p.y - 8,
          'COCO ESCALADE !',
          '#80deea'
        );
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
    this.sourceGaugeTarget = Math.max(this.sourceGaugeTarget, 25);
    this.flashTimer = 0.7;
    this.flashColor = '129, 212, 250';
    this.goArrowTimer = 2.8;
    game.audio?.playPickup?.();
    game.particles?.spawnHitSparks?.(1262, 198, '#4fc3f7', 14);
    game.particles?.emitFloatingText?.(1262, 178, 'SOURCE 25 % !', '#4fc3f7');
    this.showToast('★ VANNE FORESTIÈRE OUVERTE • SOURCE 25 % ★', 3.8);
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
        this.sourceGaugeTarget = 100;
        this.flashTimer = 1.2;
        this.flashColor = '179, 229, 252';
        this.goArrowTimer = 3.2;
        game.carnet?.unlock?.('source-sainte-odile');
        this.showToast('★ SOURCE DE SAINTE-ODILE RÉTABLIE • 100 % ★', 4.5);
      },
    });
    return true;
  }

  _startBossEncounter(game) {
    if (this.bossSpawned) return;
    this.bossSpawned = true;
    this.finalePhase = 'boss';
    this.activeArena = null;
    game.camera.lockAt(6720);
    game.boss = new ForeuseHydroSchnouki(6720, 7200, game.level.groundY);
    this.showToast('ALERTE ! FOREUSE HYDRO-SCHNOUKI SUR LA TERRASSE !', 4.0);
    game.audio?.playExplosion?.();
  }

  _beginStatueLiberation(game) {
    this.bossDefeated = true;
    this.statueFreed = true;
    this.finalePhase = 'statue_freed';
    this.finaleTimer = 0;
    this.flashTimer = 1.4;
    this.flashColor = '255, 245, 180';
    game.enemies = [];
    game.enemyProjectiles = [];
    game.boss = null;
    game.carnet?.unlock?.('source-sainte-odile');
    game.particles?.spawnShockwave?.(7144, 186, '#ffdf80', 120);
    game.particles?.emitFloatingText?.(7144, 152, 'SAINTE ODILE DÉLIVRÉE !', '#fff59d');
    this.showToast('★ SAINTE ODILE DÉLIVRÉE ! LA TERRASSE RAYONNE ! ★', 4.2);
  }

  _getNearbyPrompt(player) {
    if (!player || this.isAnyModalOpen() || this.finalePhase !== 'explore') return null;
    const cx = player.x + player.w / 2;

    // 1. Vanne forestière (Tab 03 : 960 + 302 = 1262)
    const clairiere = this.arenas.find((a) => a.id === 'arena_clairiere');
    if (!this.valveOpened && (!clairiere || clairiere.cleared) && cx >= 1190 && cx <= 1335) {
      return { id: 'valve', label: '[ENTRÉE / CLIC] OUVRIR LA VANNE' };
    }
    // 2. Arche du Mur païen (Tab 08 : 3360 + 240 = 3600)
    if (!this.archUnlocked && cx >= 3495 && cx <= 3680) {
      return { id: 'arche', label: "[ENTRÉE / CLIC] EXAMINER L'ARCHE" };
    }
    // 3. Bassin Source de Sainte-Odile (Tab 11 : 4800 + 220 = 5020)
    if (!this.sourceRestored && cx >= 4920 && cx <= 5150) {
      return { id: 'source', label: '[ENTRÉE / CLIC] RÉTABLIR LA SOURCE' };
    }
    return null;
  }

  handleClick(ux, uy, game) {
    if (!this.active) return false;
    if (this.mastermind.isOpen()) return this.mastermind.handleClick(ux, uy, game.audio);
    if (this.pipeDream.isOpen()) return this.pipeDream.handleClick(ux, uy, game.audio);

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

    if (this.cocoSwitchCooldown > 0) this.cocoSwitchCooldown = Math.max(0, this.cocoSwitchCooldown - dt);
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - dt);
    if (this.goArrowTimer > 0) this.goArrowTimer = Math.max(0, this.goArrowTimer - dt);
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
    if (this.sourceRestored) {
      for (const d of this.waterDrops) {
        d.y += d.vy * 1.7 * dt;
        if (d.zone === 'basin' && d.y > 212) d.y = 180;
        if (d.zone === 'cascade' && d.y > 234) d.y = 176;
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

    // 3. Séquences de fin après Boss (Libération -> Halte Poe #3 -> Envol Bob -> Fin chapitre)
    if (this.finalePhase === 'statue_freed') {
      this.finaleTimer += dt;
      game.particles.update(dt);
      if (this.finaleTimer >= 1.5) {
        this.finalePhase = 'poe_finale';
        this._triggerPoeStop('poe_couvent_hohenbourg', game, () => {
          this.finalePhase = 'bob_exit';
          this.finaleTimer = 0;
          this.bobExitX = 7076;
          this.bobExitY = 174;
          game.audio?.playGo?.();
        });
      }
      return;
    }

    if (this.finalePhase === 'bob_exit') {
      this.finaleTimer += dt;
      game.particles.update(dt);
      // Bob plane jusqu'au chat puis s'envole majestueusement vers le haut-droite
      if (this.finaleTimer < 0.85) {
        const t = this.finaleTimer / 0.85;
        this.bobExitX = 7076 + (game.player.x - 7076) * t;
        this.bobExitY = 174 + (game.player.y - 12 - 174) * t;
      } else {
        const ft = this.finaleTimer - 0.85;
        this.bobExitX += 115 * dt;
        this.bobExitY -= 72 * dt;
        game.player.x = this.bobExitX + 12;
        game.player.y = this.bobExitY - 12;
        if (Math.random() < 0.5) {
          game.particles.spawnHitSparks(this.bobExitX, this.bobExitY + 14, '#ffdf80', 2);
        }
        if (ft >= 2.2) {
          this.finalePhase = 'chapter_complete';
          this.finaleTimer = 0;
        }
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

    // 4. Interaction contextuelle (Vanne / Arche / Source) sur Entrée ou F
    const prompt = this._getNearbyPrompt(game.player);
    if (prompt && (game.input.justPressed.has('Enter') || game.input.justPressed.has('KeyF'))) {
      if (prompt.id === 'valve') {
        this._openForestValve(game);
        return;
      }
      if (prompt.id === 'arche') {
        this.openArchPuzzle(game);
        return;
      }
      if (prompt.id === 'source') {
        this.openSourcePuzzle(game);
        return;
      }
    }

    // 5. Auto-switch Coco sur parois d'escalade (Tabs 04, 06, 12)
    this._checkCocoClimbAutoSwitch(game);

    // 6. Contrôleur joueur + combat complet (zéro modif de catController.js / physics.js)
    game.player.update(dt, game.input, game);

    // Barrières douces tant que l'Arche (Tab 08) ou la Source (Tab 11) ne sont pas résolues
    if (!this.archUnlocked && game.player.x + game.player.w > 3668) {
      game.player.x = 3668 - game.player.w;
      game.player.vx = Math.min(0, game.player.vx);
    }
    if (!this.sourceRestored && game.player.x + game.player.w > 5246) {
      game.player.x = 5246 - game.player.w;
      game.player.vx = Math.min(0, game.player.vx);
    }

    // Activation automatique de la vanne si le joueur marche dessus une fois la clairière libérée
    const clairiere = this.arenas.find((a) => a.id === 'arena_clairiere');
    if (
      !this.valveOpened &&
      (!clairiere || clairiere.cleared) &&
      Math.abs(game.player.x + game.player.w / 2 - 1262) < 22
    ) {
      this._openForestValve(game);
    }

    // 7. Déclenchement des haltes Poe RPG 16-bit #1 (Mur païen, Tab 05) & #2 (Source, Tab 11)
    const pcx = game.player.x + game.player.w / 2;
    if (pcx >= 2110 && pcx <= 2400 && !this.triggeredPoeStops.has('poe_mur_paien')) {
      this._triggerPoeStop('poe_mur_paien', game);
      return;
    }
    if (pcx >= 4930 && pcx <= 5280 && !this.triggeredPoeStops.has('poe_source_sainte_odile')) {
      this._triggerPoeStop('poe_source_sainte_odile', game);
      return;
    }

    // 8. Arènes Schnoukis & Boss Tableau 15
    this._updateArenas(game);
    if (!this.bossSpawned && pcx >= 6805) {
      this._startBossEncounter(game);
    }

    // 9. Mise à jour ennemis, boss, projectiles, zones Super, caisses, collectibles
    for (const e of game.enemies) {
      if (e.alive) e.update(dt, game);
    }
    if (game.boss && game.boss.alive) {
      game.boss.update(dt, game);
    } else if (this.bossSpawned && !this.bossDefeated && (!game.boss || !game.boss.alive)) {
      this._beginStatueLiberation(game);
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

    // 10. Suivi caméra fluide sur les 7 200 px
    game.camera.update(game.player.x, dt, {
      targetY: game.player.y + game.player.h / 2,
      facing: game.player.facing,
      isMobile: game.isMobileView,
      groundY: game.level.groundY,
    });
    game.touchUI?.updateVisualState?.('playing', game.player);
  }

  render(ctx, game) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Monde 2D avec caméra & culling strict sur les 15 tableaux 480x270
    ctx.save();
    game.camera.apply(ctx);

    const camX = game.camera.x;
    const visW = game.camera.getVisibleWidth ? game.camera.getVisibleWidth() : VIEW_W;
    const groundY = game.level.groundY;

    // Ciel d'extension si écran très haut/portrait
    ctx.fillStyle = '#c8dff0';
    ctx.fillRect(Math.floor(camX - 64), -120, Math.ceil(visW + 128), 130);
    ctx.fillStyle = '#3b2b22';
    ctx.fillRect(Math.floor(camX - 64), VIEW_H - 4, Math.ceil(visW + 128), 160);

    for (const sc of this.scenes) {
      if (sc.worldX + sc.width < camX - 64 || sc.worldX > camX + visW + 64) continue;
      const img = this.images.get(sc.id);
      if (img && img.naturalWidth > 0) {
        ctx.drawImage(img, Math.floor(sc.worldX), 0, sc.width, sc.height);
      } else {
        ctx.fillStyle = '#4e6347';
        ctx.fillRect(Math.floor(sc.worldX), 0, sc.width, sc.height);
      }
    }

    // Effets de décor dynamiques sur les lieux clés (Tabs 03, 04/06/12, 08, 11, 14, 15)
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

    // Ombre + Chat actif (ou Bob en vol de sortie)
    if (this.finalePhase === 'bob_exit' || this.finalePhase === 'chapter_complete') {
      this._renderBobDragon(ctx, game.assets, this.bobExitX, this.bobExitY, true);
      game.player.render(ctx, game.assets);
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

    // 2. HUD & Overlays en espace 480x270 pixel-perfect
    game._renderUiScaled((c) => {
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
    });

    ctx.restore();
  }

  _renderWorldLandmarks(ctx, game, camX, visW, groundY) {
    const pulse = 0.65 + Math.sin(this.animTime * 4.2) * 0.35;

    // Repères discrets sur les parois d'escalade Coco (Tabs 04, 06, 12)
    for (const cw of this.climbWalls) {
      if (cw.x + cw.w < camX - 24 || cw.x > camX + visW + 24) continue;
      ctx.fillStyle = 'rgba(128, 222, 234, 0.22)';
      ctx.fillRect(Math.round(cw.x), Math.round(cw.y), cw.w, cw.h);
      ctx.fillStyle = '#80deea';
      for (let gy = cw.y + 10; gy < cw.y + cw.h - 10; gy += 16) {
        ctx.fillRect(Math.round(cw.x + 2), Math.round(gy), 4, 2);
      }
    }

    // Tab 03 — Vanne forestière (worldX 960 + 302 = 1262)
    if (1262 >= camX - 40 && 1262 <= camX + visW + 40) {
      if (this.valveOpened) {
        ctx.fillStyle = 'rgba(79, 195, 247, 0.72)';
        ctx.fillRect(1286, 212, 16, 40);
        ctx.fillStyle = '#e1f5fe';
        ctx.fillRect(1290, 214 + (Math.floor(this.animTime * 24) % 8), 5, 28);
      } else {
        ctx.strokeStyle = `rgba(255, 223, 128, ${(0.5 + 0.4 * pulse).toFixed(2)})`;
        ctx.strokeRect(1248.5, 182.5, 28, 28);
      }
    }

    // Tab 08 — Arche du Mur païen (worldX 3360)
    if (3360 + 480 >= camX - 40 && 3360 <= camX + visW + 40) {
      const ax = 3360;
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

    // Tab 11 — Source de Sainte-Odile (worldX 4800)
    if (4800 + 480 >= camX - 40 && 4800 <= camX + visW + 40) {
      const sx = 4800;
      if (this.sourceRestored) {
        ctx.fillStyle = '#4fc3f7';
        ctx.fillRect(sx + 204, 178, 5, 28);
        ctx.fillStyle = '#e1f5fe';
        ctx.fillRect(sx + 206, 179 + (Math.floor(this.animTime * 22) % 6), 2, 20);
        ctx.fillStyle = 'rgba(79, 195, 247, 0.78)';
        ctx.fillRect(sx + 446, 174, 12, 54);
        ctx.fillStyle = '#e1f5fe';
        ctx.fillRect(sx + 448, 174 + (Math.floor(this.animTime * 28) % 10), 4, 42);
        for (const d of this.waterDrops) {
          ctx.fillRect(Math.round(sx + d.x), Math.round(d.y), 2, 3);
        }
      } else {
        ctx.strokeStyle = `rgba(129, 212, 250, ${(0.5 + 0.4 * pulse).toFixed(2)})`;
        ctx.strokeRect(sx + 184.5, 196.5, 42, 18);
      }
    }

    // Tab 15 — Piédestal de la Statue lumineuse de Sainte Odile & Bob qui attend
    if (6720 + 480 >= camX - 40 && 6720 <= camX + visW + 40) {
      const pedX = 6720 + 424;
      const pedTopY = groundY - 42;
      this._renderSainteOdileStatue(ctx, pedX, pedTopY, pulse);
      if (this.finalePhase !== 'bob_exit' && this.finalePhase !== 'chapter_complete') {
        this._renderBobDragon(ctx, game.assets, 6720 + 358, groundY - 112 + Math.sin(this.animTime * 3) * 4, false);
      }
    }
  }

  _renderSainteOdileStatue(ctx, cx, topY, pulse) {
    ctx.save();
    // Halo lumineux doré
    const radius = this.statueFreed ? 48 : 26;
    const grad = ctx.createRadialGradient(cx, topY - 20, 4, cx, topY - 20, radius);
    grad.addColorStop(0, `rgba(255, 250, 205, ${(this.statueFreed ? 0.85 : 0.45) * pulse})`);
    grad.addColorStop(1, 'rgba(255, 223, 128, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - radius, topY - 20 - radius, radius * 2, radius * 2);

    // Silhouette pixel-art lumineuse de Sainte Odile sur le piédestal
    ctx.fillStyle = this.statueFreed ? '#fffde7' : '#ffe082';
    ctx.fillRect(cx - 7, topY - 24, 14, 24);
    ctx.fillRect(cx - 5, topY - 34, 10, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 4, topY - 33, 8, 8);
    ctx.fillRect(cx - 3, topY - 22, 6, 20);
    // Auréole discrète
    ctx.strokeStyle = '#ffdf80';
    ctx.strokeRect(cx - 6.5, topY - 37.5, 13, 4);

    // Cage d'énergie siphon tant que le Boss n'est pas vaincu
    if (!this.statueFreed) {
      ctx.strokeStyle = `rgba(79, 195, 247, ${(0.65 + 0.3 * pulse).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 15, topY - 42, 30, 44);
      ctx.fillStyle = 'rgba(2, 119, 189, 0.22)';
      ctx.fillRect(cx - 14, topY - 41, 28, 42);
      ctx.lineWidth = 1;
    }
    ctx.restore();
  }

  _renderBobDragon(ctx, assets, x, y, flyingRight) {
    const img = assets?.get?.('bob_fly') || assets?.get?.('bob_idle');
    ctx.save();
    if (img && img.naturalWidth > 0) {
      const drawW = 58;
      const drawH = 48;
      if (!flyingRight) {
        ctx.translate(Math.round(x + drawW), Math.round(y));
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, drawW, drawH);
      } else {
        ctx.drawImage(img, Math.round(x), Math.round(y), drawW, drawH);
      }
    } else {
      ctx.fillStyle = '#43a047';
      ctx.fillRect(Math.round(x), Math.round(y), 44, 34);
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
    ctx.fillText(
      `TAB ${String(sc.order).padStart(2, '0')}/15 • ${sc.label.toUpperCase().slice(0, 24)}`,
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

    // 5. Barre de vie du Boss Foreuse Hydro-Schnouki (bas d'écran)
    if (game.boss && game.boss.alive) {
      const ratio = Math.max(0, Math.min(1, game.boss.hp / game.boss.maxHp));
      ctx.fillStyle = 'rgba(16, 12, 20, 0.9)';
      ctx.fillRect(58, VIEW_H - 22, 364, 18);
      ctx.strokeStyle = '#ff7043';
      ctx.strokeRect(58.5, VIEW_H - 21.5, 363, 17);
      ctx.fillStyle = '#ffcc80';
      ctx.font = 'bold 6.5px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `${game.boss.name} ${game.boss.shieldHp > 0 ? '• BOUCLIER ACTIF' : ''}`,
        64,
        VIEW_H - 13
      );
      ctx.fillStyle = '#2b1414';
      ctx.fillRect(64, VIEW_H - 10, 352, 4);
      ctx.fillStyle = '#ff5252';
      ctx.fillRect(64, VIEW_H - 10, Math.round(352 * ratio), 4);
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
    ctx.fillText(`SCORE TOTAL : ${String(game.score || 0).padStart(6, '0')}`, VIEW_W / 2, 120);

    ctx.fillStyle = '#ede7f6';
    ctx.font = '7px monospace';
    ctx.fillText(
      "Bob déploie ses ailes au-dessus des Vosges :",
      VIEW_W / 2,
      146
    );
    ctx.fillText(
      "en route vers la prochaine page des « Légendes d'Alsace » !",
      VIEW_W / 2,
      160
    );

    const btn = this.continueChapterBtn;
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    ctx.strokeStyle = '#ffdf80';
    ctx.strokeRect(btn.x + 0.5, btn.y + 0.5, btn.w - 1, btn.h - 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 7px monospace';
    ctx.fillText('CONTINUER VERS LA SUITE [ENTRÉE]', btn.x + btn.w / 2, btn.y + 16);
    ctx.restore();
  }

  getSnapshot(game = null) {
    const p = game?.player;
    const sc = p ? this.getCurrentScene(p.x + p.w / 2) : this.scenes[0];
    return {
      active: this.active,
      tableauOrder: sc?.order || 1,
      sceneId: sc?.id || '01-oree-sapins',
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
