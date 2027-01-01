// Point d'entrée principal — Mulhouse : La Légende de la Roue (Goal 2 : Mission 1 complète)

import { AssetLoader } from './core/assets.js';
import { InputManager } from './core/input.js';
import { Camera2D, VIEW_W, VIEW_H } from './core/camera2d.js';
import { ArcadeAudio } from './core/audio.js';
import { GameLoop } from './core/loop.js';
import { CatController } from './player/catController.js';
import { triggerCatSuper } from './player/supers.js';
import {
  createLevel1Reunion,
  FinaleAct1AController,
  isPlayerInKlappersteinZone,
  isPointInKlappersteinWorldTrigger,
  renderKlappersteinParvisMarker,
  renderKlappersteinIntroCutscene,
} from './levels/level1-reunion.js';
import {
  renderParallaxBackground,
  renderPlayableStreet,
  renderForegroundParallax,
} from './levels/parallax.js';
import { renderDynamicEntityShadows } from './levels/streetAtmosphere.js';
import { Schnouki } from './entities/schnouki.js';
import { AmiralCiboulo } from './entities/bosses.js';
import { Collectible } from './entities/collectible.js';
import { ParticleSystem } from './entities/particles.js';
import { FleeingCrowdSystem } from './entities/fleeingCitizens.js';
import { PoeGuide, POE_STATES } from './entities/poeGuide.js';
import { ArcadeHUD } from './ui/hud.js';
import { FlashInfoTicker } from './ui/flashInfo.js';
import { MenuUI } from './ui/menus.js';
import { CarnetUI } from './ui/carnet.js';
import { PoePatrimoineModal, POE_PATRIMOINE_MODAL } from './ui/poePatrimoineModal.js';
import { KlappersteinModal, KLAPPERSTEIN_MODAL } from './ui/klappersteinModal.js';
import { SuperCutInBanner } from './ui/superCutIn.js';
import { TouchControlsUI } from './ui/touchControls.js';
import { ArchePreviewStage, ARCH_STAGE_MODE } from './levels/legends/sainte-odile/archePreviewStage.js';
import { SourcePreviewStage, SOURCE_STAGE_MODE } from './levels/legends/sainte-odile/sourcePreviewStage.js';
import { SainteOdileStage, SAINTE_ODILE_STAGE } from './levels/legends/sainte-odile/sainteOdileStage.js';

class MulhouseGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.stage = document.getElementById('canvas-stage');
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    this.viewW = VIEW_W;
    this.viewH = VIEW_H;
    this.isMobileView = false;

    this.assets = new AssetLoader();
    this.input = new InputManager();
    this.audio = new ArcadeAudio();
    this.particles = new ParticleSystem();
    this.fleeingCrowd = new FleeingCrowdSystem();
    this.poe = new PoeGuide();
    this.poeDebugIdx = 0;
    this.hud = new ArcadeHUD();
    this.flashInfo = new FlashInfoTicker();
    this.menu = new MenuUI();
    this.carnet = new CarnetUI();
    this.poeModal = new PoePatrimoineModal();
    this.klappersteinModal = new KlappersteinModal();
    this.klappersteinAutoTriggered = false;
    this.klappersteinAutoDelay = 0;
    this.klappersteinTransition = null;
    this.superCutIn = new SuperCutInBanner();
    this.archePreview = new ArchePreviewStage();
    this.sourcePreview = new SourcePreviewStage();
    this.sainteOdile = new SainteOdileStage();
    this.preferSainteOdileAfterBookDive = true;
    this.preModalMode = 'playing';
    this.touchUI = new TouchControlsUI(this.input, this.audio);

    this.mode = 'loading'; // 'loading' | 'select' | 'playing' | 'victory' | 'POE_PATRIMOINE_MODAL' | 'KLAPPERSTEIN_MODAL' | 'SAINTE_ODILE_*'
    this.score = 0;

    this.level = createLevel1Reunion();
    this.finale = new FinaleAct1AController(this.level);
    this.camera = new Camera2D(this.level.width);
    this.player = new CatController(0);

    this.enemies = [];
    this.destructibles = [];
    this.hostages = [];
    this.bob = null;
    this.boss = null;
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.stormZones = [];
    this.collectibles = [];
    this.activeArena = null;

    this.loop = new GameLoop(
      (dt) => this.update(dt),
      () => this.render()
    );

    this.input.onFirstInteraction(() => {
      this.audio.unlock();
      this.audio.startBgm();
    });

    this._bindCanvasPointer();
    this._bindToolButtons();

    this.syncCanvasViewport();
    const onResize = () => this.syncCanvasViewport();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    document.addEventListener('fullscreenchange', onResize);

    // Raccourcis debug console / automatisation
    window.__debugWarpFinale = (stageId) => {
      if (this.mode !== 'playing') this.startMission(this.player.activeIndex || 0, false);
      this.fleeingCrowd.clear();
      if (stageId === 'poe') {
        return this._enterPoeDebugDemo();
      }
      return this.finale.warpToStage(stageId, this);
    };
    window.__debugPoe = (action = 'cycle') => this._debugPoeAction(action);
    window.__debugPoeModal = (monumentId = 'hotel_de_ville') =>
      this._enterPoeModalDebug(monumentId);
    window.__debugKlapperstein = (act = null) => this._enterKlappersteinDebug(act);
    window.__debugSetBobFire = (lv) => {
      if (this.bob) this.bob.fireLevel = Math.max(1, Math.min(3, Number(lv) || 1));
      return this.bob ? this.bob.fireLevel : 0;
    };
    window.__debugPoppyDash = (autoFire = false) => {
      if (this.mode !== 'playing') this.startMission(1, false);
      this.fleeingCrowd.clear();
      this.player.switchTo(1, this, true);
      this.player.staticEnergy = 100;
      if (autoFire) {
        this.player.staticEnergy = 0;
        triggerCatSuper(this.player, this);
      }
      return {
        cat: this.player.getActiveConfig().id,
        staticEnergy: this.player.staticEnergy,
        enemies: this.enemies.filter((e) => e.alive && this.camera.isVisible(e.x, e.w)).length,
      };
    };
    window.__debugArche = (action = 'snapshot') => {
      if (action === 'enter') {
        this.archePreview.enter(this);
        return this.archePreview.getSnapshot();
      }
      if (action === 'open') {
        if (!this.archePreview.isActive()) this.archePreview.enter(this);
        this.archePreview.openPuzzle(this);
        return this.archePreview.getSnapshot();
      }
      if (action === 'replay') {
        this.archePreview.replay(this);
        return this.archePreview.getSnapshot();
      }
      if (action === 'hint') {
        this.archePreview.modal._triggerHint(this.audio);
        return this.archePreview.getSnapshot();
      }
      if (action === 'solve') {
        if (!this.archePreview.isActive()) this.archePreview.enter(this);
        if (!this.archePreview.isModalOpen()) this.archePreview.openPuzzle(this);
        const puz = this.archePreview.modal.puzzle;
        puz.secret.forEach((sym, idx) => {
          if (!puz.isSlotLocked(idx)) puz.currentGuess[idx] = sym;
        });
        this.archePreview.modal._triggerSubmit(this.audio);
        return this.archePreview.getSnapshot();
      }
      return this.archePreview.getSnapshot();
    };
    window.__debugSource = (action = 'snapshot') => {
      if (action === 'enter') {
        this.sourcePreview.enter(this);
        return this.sourcePreview.getSnapshot();
      }
      if (action === 'open') {
        if (!this.sourcePreview.isActive()) this.sourcePreview.enter(this);
        this.sourcePreview.openPuzzle(this);
        return this.sourcePreview.getSnapshot();
      }
      if (action === 'replay') {
        this.sourcePreview.replay(this);
        return this.sourcePreview.getSnapshot();
      }
      if (action === 'hint') {
        this.sourcePreview.modal._triggerHint(this.audio);
        return this.sourcePreview.getSnapshot();
      }
      if (action === 'solve') {
        if (!this.sourcePreview.isActive()) this.sourcePreview.enter(this);
        if (!this.sourcePreview.isModalOpen()) this.sourcePreview.openPuzzle(this);
        this.sourcePreview.modal.puzzle.solveAllPath();
        this.sourcePreview.modal._handleSolved(this.audio);
        return this.sourcePreview.getSnapshot();
      }
      return this.sourcePreview.getSnapshot();
    };
    window.__debugSainteOdile = (action = 'snapshot', arg = 1) => {
      if (action === 'enter') {
        this.sainteOdile.enter(this, { tab: arg || 1 });
        return this.sainteOdile.getSnapshot(this);
      }
      if (action === 'warp') {
        if (!this.sainteOdile.isActive()) this.sainteOdile.enter(this, { tab: arg || 1 });
        else this.sainteOdile.warpToTableau(arg || 1, this);
        return this.sainteOdile.getSnapshot(this);
      }
      if (action === 'defeat-boss' && this.boss) {
        this.boss.takeDamage(this.boss.maxHp + 500, this);
        return this.sainteOdile.getSnapshot(this);
      }
      return this.sainteOdile.getSnapshot(this);
    };
  }

  /**
   * Adapte dynamiquement la résolution interne du canvas au ratio réel de l'écran mobile
   * pour garantir des pixels carrés nets (zéro déformation, zéro bande noire) avec zoom caméra.
   */
  syncCanvasViewport() {
    const rect = (this.stage || this.canvas).getBoundingClientRect();
    const cw = Math.max(1, rect.width || window.innerWidth);
    const ch = Math.max(1, rect.height || window.innerHeight);
    const aspect = cw / ch;

    const isMobile =
      this.touchUI.isTouchDevice ||
      this.touchUI.manualVisible ||
      window.innerWidth <= 920 ||
      window.innerHeight <= 520;
    this.isMobileView = isMobile;

    let vw = VIEW_W;
    let vh = VIEW_H;

    if (isMobile) {
      if (aspect >= 1) {
        // Mobile Paysage : hauteur fixe 270px, largeur adaptée au ratio réel (ex. 584x270 sur 19.5:9)
        vh = VIEW_H;
        vw = Math.max(380, Math.min(640, Math.round(vh * aspect)));
      } else {
        // Mobile Portrait : largeur confortable 300px, hauteur adaptée au ratio réel (~300x465)
        vw = 300;
        vh = Math.max(270, Math.min(540, Math.round(vw / aspect)));
      }
    }

    if (this.canvas.width !== vw || this.canvas.height !== vh) {
      this.canvas.width = vw;
      this.canvas.height = vh;
      this.ctx.imageSmoothingEnabled = false;
    }
    this.viewW = vw;
    this.viewH = vh;
    this.camera.setViewport(vw, vh);
  }

  /** Transformation d'adaptation des écrans UI 480x270 (Menu / Carnet) dans le viewport dynamique */
  getUiTransform() {
    const scale = Math.min(this.viewW / VIEW_W, this.viewH / VIEW_H);
    const offsetX = Math.floor((this.viewW - VIEW_W * scale) / 2);
    const offsetY = Math.floor((this.viewH - VIEW_H * scale) / 2);
    return { scale, offsetX, offsetY };
  }

  _bindToolButtons() {
    const carnetBtn = document.getElementById('btn-carnet');
    if (carnetBtn) {
      carnetBtn.addEventListener('click', () => {
        if (
          this.mode === 'playing' ||
          (this.mode === ARCH_STAGE_MODE && !this.archePreview.isModalOpen()) ||
          (this.mode === SOURCE_STAGE_MODE && !this.sourcePreview.isModalOpen()) ||
          (this.mode === SAINTE_ODILE_STAGE && !this.sainteOdile.isAnyModalOpen())
        ) {
          this.carnet.toggle();
        }
      });
    }
    const touchToggleBtn = document.getElementById('btn-touch-toggle');
    if (touchToggleBtn) {
      touchToggleBtn.addEventListener('click', () => {
        requestAnimationFrame(() => this.syncCanvasViewport());
      });
    }
  }

  _bindCanvasPointer() {
    const toCoords = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const cx = ((e.clientX - rect.left) / rect.width) * this.viewW;
      const cy = ((e.clientY - rect.top) / rect.height) * this.viewH;
      const ui = this.getUiTransform();
      const ux = (cx - ui.offsetX) / ui.scale;
      const uy = (cy - ui.offsetY) / ui.scale;
      return { cx, cy, ux, uy };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      this.audio.startBgm();
      const { cx, cy, ux, uy } = toCoords(e);

      // Modale isolée Klapperstein (« La Pierre des Bavards »)
      if (this.mode === KLAPPERSTEIN_MODAL && this.klappersteinModal.isOpen()) {
        this.klappersteinModal.handlePointerDown(ux, uy, this.audio);
        return;
      }

      // Si la fenêtre RPG 16-bit patrimoniale de Poe est ouverte (pause complète), elle gère le clic
      if (this.mode === POE_PATRIMOINE_MODAL && this.poeModal.isOpen()) {
        this.poeModal.handleClick(ux, uy, this.audio);
        return;
      }

      // Si le Carnet de Mulhouse est ouvert, il gère le clic
      if (this.carnet.open) {
        this.carnet.handleClick(ux, uy);
        return;
      }

      // Aperçu jouable Tableau 08 — Arche du Mur païen (?debug=arche)
      if (this.mode === ARCH_STAGE_MODE && this.archePreview.isActive()) {
        this.archePreview.handleClick(ux, uy, this);
        return;
      }

      // Aperçu jouable Tableau 11 — Source de Sainte-Odile (?debug=source)
      if (this.mode === SOURCE_STAGE_MODE && this.sourcePreview.isActive()) {
        this.sourcePreview.handleClick(ux, uy, this);
        return;
      }

      // Chapitre complet Mont Sainte-Odile (15 tableaux)
      if (this.mode === SAINTE_ODILE_STAGE && this.sainteOdile.isActive()) {
        this.sainteOdile.handleClick(ux, uy, this);
        return;
      }

      if (this.mode === 'select' || this.mode === 'victory') {
        this.menu.handleCanvasClick(
          ux,
          uy,
          this.mode,
          (catIdx) => this.startMission(catIdx, true),
          () => this.returnToSelect()
        );
        return;
      }

      // Scène longue de Meio : un tap/clic passe la cinématique vers BOOK_DIVE -> LORE_STAGE
      if (this.mode === 'playing' && this.finale?.meio?.isCutsceneActive?.() && this.finale.meio.totalElapsed > 0.35) {
        this.finale.meio.skipCutscene(this);
        return;
      }

      // Redescente de la cathédrale & dépose par Bob : un tap/clic passe directement à la fin de la dépose
      if (this.mode === 'playing' && this.finale?.phase === 'bob_dropoff') {
        this.finale.skipBobDropOff(this);
        return;
      }

      // Pause panoramique Temple : un tap/clic passe immédiatement la pause
      if (this.mode === 'playing' && this.finale?.phase === 'temple_panorama') {
        this.finale.panoramaTimer = 0;
        return;
      }

      // En jeu : tap/clic direct sur un portrait du HUD pour switcher de chat (bloqué pendant la fuite d'intro)
      if (this.mode === 'playing' && !this.fleeingCrowd.isIntroBlocking()) {
        for (const z of this.hud.portraitZones) {
          if (cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h) {
            this.player.switchTo(z.index, this);
            return;
          }
        }

        // Clic/tap sur le Klapperstein devant l'Hôtel de Ville (Place de la Réunion, TAB-10)
        if (!(this.bob && this.bob.mounted) && !this.klappersteinTransition) {
          const zoom = this.camera.zoom || 1;
          const worldX = cx / zoom + this.camera.x;
          const worldY = cy / zoom + this.camera.y;
          if (isPointInKlappersteinWorldTrigger(worldX, worldY)) {
            this.startKlappersteinTransition({ withTaunt: false });
            return;
          }
        }
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode === KLAPPERSTEIN_MODAL && this.klappersteinModal.isOpen()) {
        const { ux, uy } = toCoords(e);
        this.klappersteinModal.handlePointerMove(ux, uy);
      }
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (this.mode === KLAPPERSTEIN_MODAL && this.klappersteinModal.isOpen()) {
        const { ux, uy } = toCoords(e);
        this.klappersteinModal.handlePointerUp(ux, uy, this.audio);
      }
    });
  }

  unlockPatrimoine(id) {
    const added = this.carnet.unlock(id);
    if (added) {
      const entry = this.carnet.getEntry(id);
      if (entry) {
        this.flashInfo.setUrgentMessage(
          `NOUVELLE FICHE CARNET : ${entry.title.toUpperCase()} ! [P POUR LIRE]`
        );
      }
    }
  }

  _enterPoeDebugDemo() {
    this.carnet.open = false;
    this.chapterTransition = null;
    this.finale.reset();
    this.finale.hdvEntered = true;
    this.finale.templeTriggered = true;
    this.finale.ascentTriggered = true;
    this.finale.bossDropOffDone = true;
    this.finale.meioTriggered = true;
    this.finale.phase = 'poe_debug';

    this.bob = null;
    this.boss = null;
    this.enemies = [];
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.activeArena = null;

    for (const arena of this.level.arenas) {
      arena.started = true;
      arena.cleared = true;
    }

    // Place le joueur libre sur le parvis de la Bibliothèque Grand'Rue (TAB-18) avec Poe perché sur sa corniche
    const libLockX = this.finale?.cfg?.meioLibraryFinale?.lockX ?? 7680;
    this.camera.levelWidth = this.level.width;
    this.camera.unlock();
    this.camera.minX = libLockX;
    this.camera.x = libLockX;
    this.camera.lockAt(libLockX);
    this.player.x = libLockX + 88;
    this.player.y = this.level.groundY - this.player.h;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facing = 1;
    this.level.title = "TEST POE — BIBLIOTHÈQUE GRAND'RUE";

    // Débloque la fiche patrimoine Bibliothèque / Légendes d'Alsace et place Poe sur sa corniche
    this.carnet.unlock('bibliotheque_legendes');
    this.poe.reset();
    this.poeDebugIdx = 2; // Commence sur CROAK, puis K cycle vers ALERT -> PERCH -> FLAP
    this.poe.perchAt(libLockX + 282, 162, {
      mode: 'world',
      facing: -1,
      drawCornice: true,
      state: POE_STATES.CROAK,
    });
    const entry = this.poe.commentPatrimoine('bibliotheque_legendes', {
      mode: 'world',
      state: POE_STATES.CROAK,
      duration: 99,
    });
    this.finale.debugToast = {
      text: 'DEBUG [J] POE : PERCH/FLAP/CROAK/ALERT [K] • FICHE CARNET [P]',
      timer: 5.0,
    };
    return { poe: this.poe.getSnapshot(), entry };
  }

  _debugPoeAction(action = 'cycle') {
    if (this.mode !== 'playing') {
      this.startMission(this.player.activeIndex || 0, false);
      this.fleeingCrowd.clear();
      this._enterPoeDebugDemo();
    }
    const order = [POE_STATES.PERCH, POE_STATES.FLAP, POE_STATES.CROAK, POE_STATES.ALERT];
    if (action === 'carnet') {
      this.carnet.unlock('bibliotheque_legendes');
      const idx = this.carnet.entries.findIndex((e) => e.id === 'bibliotheque_legendes');
      if (idx >= 0) this.carnet.selectedIdx = idx;
      this.carnet.open = true;
      return { carnetOpen: true, entry: this.carnet.entries[this.carnet.selectedIdx] };
    }
    let nextState = action;
    if (action === 'cycle') {
      this.poeDebugIdx = (this.poeDebugIdx + 1) % order.length;
      nextState = order[this.poeDebugIdx];
    }
    this.carnet.open = false;
    this.poe.setState(nextState, { lock: true });
    const lines = {
      perch: "Croa... En observation depuis ma corniche sur la Grand'Rue.",
      flap: "Un coup d'aile pour surveiller le parvis de la Bibliothèque !",
      croak:
        "Croa ! Sans carte de lecteur ni marque-page, personne n'emprunte « Les Légendes d'Alsace » !",
      alert: "Alerte ! Un sorcier encapuchonné rôde près du grimoire des Légendes d'Alsace !",
    };
    this.poe.say(lines[nextState] || lines.perch, {
      duration: 99,
      state: nextState,
      speaker: `POE • ${nextState.toUpperCase()}`,
      entryId: 'bibliotheque_legendes',
      preserveLock: true,
    });
    this.finale.debugToast = {
      text: `DEBUG POE : ÉTAT ${nextState.toUpperCase()} [K: SUIVANT • P: CARNET]`,
      timer: 3.5,
    };
    return this.poe.getSnapshot();
  }

  openPoePatrimoineModal(monumentId, { force = false, onClose = null } = {}) {
    const entry = this.poeModal.getEntry(monumentId);
    if (!entry) return false;
    const prevMode = this.mode === POE_PATRIMOINE_MODAL ? this.preModalMode || 'playing' : this.mode;
    const opened = this.poeModal.open(monumentId, {
      force,
      onClose: () => {
        this.mode = this.preModalMode || 'playing';
        if (typeof onClose === 'function') onClose();
      },
    });
    if (!opened) return false;

    this.preModalMode = prevMode;
    this.mode = POE_PATRIMOINE_MODAL;
    this.carnet.open = false;
    if (entry.carnetId) {
      this.carnet.unlock(entry.carnetId);
    }
    this.poe.hide();
    this.audio.playGo();
    return true;
  }

  _enterPoeModalDebug(monumentId = 'hotel_de_ville') {
    if (this.mode !== 'playing' && this.mode !== POE_PATRIMOINE_MODAL) {
      this.startMission(this.player.activeIndex || 0, false);
    }
    this.fleeingCrowd.clear();
    this.poeModal.close(false);
    this.mode = 'playing';

    if (monumentId === 'hotel_de_ville') {
      this.finale.warpToStage('hdv', this);
      this.enemies = [];
    } else if (monumentId === 'cathedrale') {
      this.finale.warpToStage('temple', this);
      this.enemies = [];
    } else {
      // Bibliothèque Grand'Rue (TAB-18) bien visible en arrière-plan
      this._enterPoeDebugDemo();
      this.poe.hide();
      this.level.title = "BIBLIOTHÈQUE GRAND'RUE";
    }
    this.openPoePatrimoineModal(monumentId, { force: true });
    return this.poeModal.getSnapshot();
  }

  startKlappersteinTransition({ withTaunt = true } = {}) {
    if (
      this.klappersteinTransition ||
      (this.mode === KLAPPERSTEIN_MODAL && this.klappersteinModal.isOpen())
    ) {
      return false;
    }
    this.klappersteinAutoTriggered = true;
    this.klappersteinAutoDelay = 0;
    this.carnet.open = false;
    this.input.clearTouch();
    this.player.vx = 0;
    if (withTaunt) {
      this.player.facing = 1;
      this.audio.playSwitch();
    }
    this.klappersteinTransition = {
      elapsed: 0,
      tauntDuration: withTaunt ? 1.45 : 0,
      fadeDuration: withTaunt ? 0.65 : 0.4,
      startX: 4680,
      targetX: 4548,
    };
    return true;
  }

  openKlappersteinModal({ forceRestart = false } = {}) {
    this.klappersteinTransition = null;
    if (this.mode === KLAPPERSTEIN_MODAL && this.klappersteinModal.isOpen()) {
      if (forceRestart) {
        this.klappersteinModal.restartDuel(this.audio);
      }
      return true;
    }

    const prevMode =
      this.mode === KLAPPERSTEIN_MODAL || this.mode === POE_PATRIMOINE_MODAL
        ? this.preModalMode || 'playing'
        : this.mode;

    this.preModalMode = prevMode;
    this.mode = KLAPPERSTEIN_MODAL;
    this.klappersteinAutoTriggered = true;
    this.klappersteinAutoDelay = 0;
    this.carnet.open = false;
    this.input.clearTouch();

    this.klappersteinModal.open({
      forceRestart,
      flashInfo: this.flashInfo,
      audio: this.audio,
      onClose: () => {
        this.mode = this.preModalMode || 'playing';
      },
      onComplete: ({ reward, applyBonus, flashInfoOnWin }) => {
        if (reward?.patrimoineId) {
          this.carnet.unlock(reward.patrimoineId);
        }
        if (flashInfoOnWin) {
          this.flashInfo.setUrgentMessage(flashInfoOnWin);
        }
        if (applyBonus && reward) {
          const heal = Number(reward.healAmount) || 0;
          const superBonus = Number(reward.superGaugeBonus) || 0;
          if (heal > 0) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
          }
          if (superBonus > 0) {
            this.player.staticEnergy = Math.min(
              100,
              (this.player.staticEnergy || 0) + superBonus
            );
          }
          this.particles.spawnFloatingText(
            this.player.x + this.player.w / 2,
            this.player.y - 10,
            `+${heal} PV • +${superBonus}% STATIQUE !`,
            '#69f0ae'
          );
        }
      },
    });
    return true;
  }

  _enterKlappersteinDebug(forceRestart = false) {
    if (this.mode !== 'playing' && this.mode !== KLAPPERSTEIN_MODAL) {
      this.startMission(this.player.activeIndex || 0, false);
    }
    this.fleeingCrowd.clear();
    this.poeModal.close(false);
    this.mode = 'playing';
    this.finale.warpToStage('hdv', this);
    this.enemies = [];
    this.activeArena = null;
    this.player.x = 4496;
    this.player.y = this.level.groundY - this.player.h;
    this.openKlappersteinModal({ forceRestart: Boolean(forceRestart) });
    return this.klappersteinModal.getSnapshot();
  }

  async init() {
    this.render();
    await this.assets.loadAll();
    this.mode = 'select';
    this.syncCanvasViewport();
    this.loop.start();

    // Raccourcis debug URL : ?debug=poe | hdv | temple | bob | boss | dropoff | grandrue | meio | lore | modal-hdv | modal-cathedrale | modal-bibliotheque | klapperstein
    const params = new URLSearchParams(window.location.search);
    const dbg = params.get('debug');
    if (dbg === 'klapperstein') {
      this.startMission(0, false);
      this.fleeingCrowd.clear();
      this._enterKlappersteinDebug(params.get('reset') === '1');
    } else if (
      dbg === 'modal-hdv' ||
      dbg === 'modal-cathedrale' ||
      dbg === 'modal-bibliotheque'
    ) {
      const map = {
        'modal-hdv': 'hotel_de_ville',
        'modal-cathedrale': 'cathedrale',
        'modal-bibliotheque': 'bibliotheque',
      };
      this.startMission(0, false);
      this.fleeingCrowd.clear();
      this._enterPoeModalDebug(map[dbg]);
    } else if (
      dbg === 'poppydash' ||
      dbg === 'super-skunk' ||
      dbg === 'super-poppy' ||
      dbg === 'super-coco'
    ) {
      const catIndexMap = {
        'super-skunk': 0,
        'super-poppy': 1,
        poppydash: 1,
        'super-coco': 2,
      };
      const labelMap = {
        'super-skunk': 'SKUNK : APPUIE SUR [ESPACE] POUR BAWAWWW !',
        'super-poppy': 'POPPY : APPUIE SUR [ESPACE] POUR PATOUNE !',
        poppydash: 'POPPY : APPUIE SUR [ESPACE] POUR PATOUNE !',
        'super-coco': 'COCO : APPUIE SUR [ESPACE] POUR ZOOMIE !',
      };
      const catIdx = catIndexMap[dbg];
      this.startMission(catIdx, false);
      this.fleeingCrowd.clear();
      this.finale.warpToStage('grandrue', this);
      this.player.switchTo(catIdx, this, true);
      this.player.x = 5430;
      this.player.y = this.level.groundY - this.player.h;
      this.player.facing = 1;
      this.player.staticEnergy = 100;
      this.enemies.push(
        new Schnouki('soldat', 5340, this.level.groundY - 32),
        new Schnouki('lourd', 5580, this.level.groundY - 40),
        new Schnouki('volant', 5665, 92)
      );
      this.finale.showDebugToast(`DEBUG ${labelMap[dbg]}`);
    } else if (
      dbg === 'poe' ||
      dbg === 'hdv' ||
      dbg === 'temple' ||
      dbg === 'bob' ||
      dbg === 'boss' ||
      dbg === 'dropoff' ||
      dbg === 'grandrue' ||
      dbg === 'meio' ||
      dbg === 'lore'
    ) {
      this.startMission(0, false);
      this.fleeingCrowd.clear();
      if (dbg === 'poe') {
        this._enterPoeDebugDemo();
      } else {
        if (dbg === 'lore') {
          this.preferSainteOdileAfterBookDive = false;
        }
        this.finale.warpToStage(dbg, this);
        if (this.bob) {
          const weaponParam = params.get('weapon');
          const wantsOrbs = params.get('orbs') === '1';
          if (dbg === 'bob' && (weaponParam || wantsOrbs) && this.finale?._beginPlayableAscent) {
            this.finale._beginPlayableAscent(this);
          }
          const fireParam = Number(params.get('fire'));
          if (fireParam >= 1 && fireParam <= 3) {
            this.bob.fireLevel = fireParam;
          }
          if (
            weaponParam === 'fireball' ||
            weaponParam === 'laser' ||
            weaponParam === 'homing' ||
            weaponParam === 'chaos'
          ) {
            if (weaponParam === 'chaos') {
              this.bob.prevWeaponType = 'fireball';
              this.bob.chaosTimer = this.bob.chaosDuration;
            } else {
              this.bob.weaponType = weaponParam;
              this.bob.prevWeaponType = weaponParam;
              this.bob.chaosTimer = 0;
            }
          }
          if (wantsOrbs && this.finale?.cfg?.ascentBobTimeBoss) {
            const lockX = this.finale.cfg.ascentBobTimeBoss.lockX || 4800;
            this.collectibles.push(
              new Collectible(lockX + 86, 62, 'fire_orb'),
              new Collectible(lockX + 186, 62, 'laser_orb'),
              new Collectible(lockX + 286, 62, 'homing_orb'),
              new Collectible(lockX + 386, 62, 'chaos_orb')
            );
          }
        }
      }
    } else if (dbg === 'arche') {
      this.startMission(0, false);
      const demoSecret =
        params.get('seed') === 'demo' ? ['feuille', 'eau', 'pierre', 'soleil'] : null;
      this.archePreview.enter(this, {
        autoOpen: params.get('open') === '1',
        secret: demoSecret,
      });
    } else if (dbg === 'source') {
      this.startMission(0, false);
      const isDemo = params.get('seed') === 'demo';
      this.sourcePreview.enter(this, {
        autoOpen: params.get('open') === '1',
        demoScramble: isDemo,
        layoutIndex: isDemo ? 0 : undefined,
      });
    } else if (
      dbg === 'sainte-odile' ||
      dbg === 'intro-odile' ||
      dbg === 'escalade' ||
      dbg === 'pompe' ||
      dbg === 'sanctuaire'
    ) {
      this.startMission(0, false);
      this.preferSainteOdileAfterBookDive = false;
      const defaultTab =
        dbg === 'pompe' ? 14 : dbg === 'sanctuaire' ? 19 : Number(params.get('tab')) || 1;
      this.sainteOdile.enter(this, {
        tab: defaultTab,
        demoSeed: params.get('seed') === 'demo',
        cliffAscent: dbg === 'escalade',
        skipIntro: params.get('skipIntro') === '1',
      });
    }
  }

  returnToSelect() {
    this.carnet.open = false;
    this.poeModal.close(false);
    this.archePreview.exit();
    this.sourcePreview.exit();
    this.sainteOdile.exit();
    this.superCutIn.reset();
    this.chapterTransition = null;
    this.poe.reset();
    this.mode = 'select';
    requestAnimationFrame(() => this.syncCanvasViewport());
  }

  startMission(startCatIndex, fromPointerGesture = false) {
    // Passage auto en vrai plein écran + paysage sur mobile au tap sur « JOUER »
    if (fromPointerGesture && this.touchUI.isTouchDevice) {
      this.touchUI.enterFullscreenLandscape();
    }

    this.archePreview.exit();
    this.sourcePreview.exit();
    this.sainteOdile.exit();
    this.preferSainteOdileAfterBookDive = true;
    this.level = createLevel1Reunion();
    this.finale = new FinaleAct1AController(this.level);
    this.chapterTransition = null;
    this.camera.reset(this.level.width);
    this.player.reset(startCatIndex);
    this.player.y = this.level.groundY - this.player.h;

    this.enemies = this.level.createInitialEnemies();
    this.destructibles = this.level.createDestructibles();
    this.hostages = this.level.createHostages();
    this.bob = this.level.createBob();
    this.boss = null;
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.stormZones = [];
    this.collectibles = [];
    this.particles.clear();
    this.poe.reset();
    this.poeModal.resetSession();
    this.klappersteinAutoTriggered = false;
    this.klappersteinAutoDelay = 0;
    this.klappersteinTransition = null;
    this.superCutIn.reset();
    this.fleeingCrowd.spawnOpeningPanic(this.level.groundY);
    this.activeArena = null;
    this.carnet.open = false;
    this.score = 0;

    this.mode = 'playing';
    this.touchUI.updateVisualState(this.mode, this.player);
    this.syncCanvasViewport();
    // Initialiser la caméra immédiatement au bon zoom/position verticale (zéro saut au frame 1)
    this.camera.zoom = this.isMobileView ? 1.35 : 1.0;
    this.camera.targetZoom = this.camera.zoom;
    this.camera.update(this.player.x, 0.5, {
      targetY: this.player.y + this.player.h / 2,
      facing: this.player.facing,
      isMobile: this.isMobileView,
      groundY: this.level.groundY,
    });

    this.flashInfo.setUrgentMessage(
      "ALERTE MULHOUSE : LES HABITANTS FUIENT L'INVASION DES SCHNOUKIS !"
    );
  }

  _updateArenas() {
    // Vérifier le déclenchement d'une arène verrouillée
    if (!this.activeArena) {
      for (const arena of this.level.arenas) {
        if (!arena.started && this.player.x >= arena.triggerX) {
          arena.started = true;
          this.activeArena = arena;
          this.camera.lockAt(arena.lockX);

          if (arena.isBossArena) {
            if (!this.boss) {
              this.audio.playBossAlert();
              this.boss = new AmiralCiboulo(
                arena.lockX,
                arena.lockX + VIEW_W,
                this.level.groundY
              );
              this.flashInfo.setUrgentMessage(
                "ALERTE MAXIMALE : L'AMIRAL CIBOULO VEUT VOLER LA ROUE DE MULHOUSE !"
              );
              this.particles.spawnBigBanner(
                arena.lockX + VIEW_W / 2,
                96,
                'BOSS : AMIRAL CIBOULO !',
                '#ff5252'
              );
            }
          } else {
            this.flashInfo.setUrgentMessage('ALERTE ARÈNE : VAGUE DE SCHNOUKIS EN APPROCHE !');
            this._spawnArenaWave(arena);
          }
          break;
        }
      }
      return;
    }

    // Arène du boss : la victoire est gérée par boss.update()
    if (this.activeArena.isBossArena) {
      return;
    }

    // Compter UNIQUEMENT les ennemis appartenant à l'arène verrouillée en cours
    const remaining = this.enemies.filter(
      (e) => e.alive && e.arenaId === this.activeArena.id
    ).length;
    if (remaining === 0) {
      this.activeArena.waveIndex += 1;
      if (this.activeArena.waveIndex < this.activeArena.waves.length) {
        this._spawnArenaWave(this.activeArena);
      } else {
        const finished = this.activeArena;
        finished.cleared = true;
        this.activeArena = null;
        this.camera.unlock();
        this.audio.playGo();
        this.hud.triggerGoArrow(3.5);
        this.flashInfo.setUrgentMessage(
          finished.clearMessage || "VOIE LIBRE ! EN AVANT VERS L'HÔTEL DE VILLE !"
        );
        // Transition douce vers le duel une fois le parvis de l'Hôtel de Ville sécurisé
        if (
          finished.id === 'arena_hotel_de_ville' &&
          !this.klappersteinAutoTriggered &&
          !this.klappersteinModal.isCompleted()
        ) {
          this.klappersteinAutoDelay = 0.55;
        }
      }
    }
  }

  _spawnArenaWave(arena) {
    const wave = arena.waves[arena.waveIndex];
    if (!wave) return;
    for (const sp of wave) {
      const enemy = new Schnouki(sp.type, sp.x, sp.y);
      enemy.arenaId = arena.id;
      this.enemies.push(enemy);
    }
  }

  _handleDebugWarpShortcuts() {
    const jp = this.input.justPressed;
    const shiftHeld =
      this.input.keys.has('ShiftLeft') || this.input.keys.has('ShiftRight');
    if (jp.has('F6') || (shiftHeld && jp.has('KeyK'))) {
      this._enterKlappersteinDebug(false);
      return true;
    }
    if (jp.has('KeyJ') || jp.has('F4')) {
      if (this.mode !== 'playing') {
        this.startMission(this.player.activeIndex || 0, false);
      }
      this.fleeingCrowd.clear();
      this._enterPoeDebugDemo();
      return true;
    }
    if (jp.has('KeyK') && this.mode === 'playing' && this.poe.visible) {
      this._debugPoeAction('cycle');
      return true;
    }

    let stageId = null;
    if (jp.has('Digit7') || jp.has('F7')) stageId = 'hdv';
    else if (jp.has('Digit8') || jp.has('F8')) stageId = 'temple';
    else if (jp.has('Digit9') || jp.has('F9')) stageId = 'bob';
    else if (jp.has('Digit0') || jp.has('F10')) stageId = 'boss';
    else if (jp.has('KeyU') || jp.has('F1')) stageId = 'dropoff';
    else if (jp.has('KeyI') || jp.has('F2')) stageId = 'grandrue';
    else if (jp.has('KeyO') || jp.has('F3')) stageId = 'meio';
    else if (jp.has('KeyL') || jp.has('F5')) stageId = 'lore';
    if (!stageId) return false;

    if (this.mode !== 'playing') {
      this.startMission(this.player.activeIndex || 0, false);
    }
    this.fleeingCrowd.clear();
    this.finale.warpToStage(stageId, this);
    return true;
  }

  update(dt) {
    // Synchronise le viewport si le CSS a changé (ex. orientation ou apparition du dock portrait)
    const stageRect = (this.stage || this.canvas).getBoundingClientRect();
    if (stageRect.width > 0 && stageRect.height > 0) {
      const curAspect = this.viewW / this.viewH;
      const domAspect = stageRect.width / stageRect.height;
      if (Math.abs(curAspect - domAspect) > 0.06 && this.isMobileView) {
        this.syncCanvasViewport();
      }
    }

    if (this.input.wasMutePressed()) {
      const muted = this.audio.toggleMute();
      const btn = document.getElementById('btn-mute');
      if (btn) btn.textContent = muted ? '🔇' : '🔊';
    }

    // Raccourcis debug directs (7/F7: Hôtel de Ville, 8/F8: Fontaine/Manège, 9/F9: Envol Bob, F6/Shift+K: Klapperstein)
    if (this.mode === 'select' || this.mode === 'playing') {
      if (this._handleDebugWarpShortcuts()) {
        this.input.endFrame();
        return;
      }
    }

    if (this.mode === 'select') {
      this.menu.updateSelect(this.input, this.audio, (idx) => this.startMission(idx, false));
      this.touchUI.updateVisualState(this.mode, this.player);
      this.input.endFrame();
      return;
    }

    if (this.mode === 'victory') {
      if (this.input.wasConfirmPressed()) {
        this.returnToSelect();
      }
      this.touchUI.updateVisualState(this.mode, this.player);
      this.input.endFrame();
      return;
    }

    // Pause complète pendant la modale isolée du mini-jeu Klapperstein (Option A)
    if (this.mode === KLAPPERSTEIN_MODAL && this.klappersteinModal.isOpen()) {
      this.klappersteinModal.update(dt, this.input, this.audio);
      this.touchUI.updateVisualState('paused', this.player);
      if (this.input.consumeCatSwitch) this.input.consumeCatSwitch();
      this.input.endFrame();
      return;
    }

    // Bandeau FLASH INFO éphémère & fondu sortant doux du Klapperstein
    this.klappersteinModal.updateFlashBanner(dt);
    if (this.klappersteinModal.isFadingOut()) {
      this.klappersteinModal.updateClosingFade(dt);
    }

    // Pause complète pendant la fenêtre RPG 16-bit patrimoniale de Poe (décor visible derrière)
    if (this.mode === POE_PATRIMOINE_MODAL && this.poeModal.isOpen()) {
      this.poeModal.update(dt, this.input, this.audio);
      this.touchUI.updateVisualState('paused', this.player);
      this.input.endFrame();
      return;
    }

    // Aperçu jouable Tableau 08 — Arche du Mur païen (?debug=arche)
    if (this.mode === ARCH_STAGE_MODE && this.archePreview.isActive()) {
      this.archePreview.update(dt, this);
      this.input.endFrame();
      return;
    }

    // Aperçu jouable Tableau 11 — Source de Sainte-Odile (?debug=source)
    if (this.mode === SOURCE_STAGE_MODE && this.sourcePreview.isActive()) {
      this.sourcePreview.update(dt, this);
      this.input.endFrame();
      return;
    }

    // Chapitre jouable complet Mont Sainte-Odile (15 tableaux)
    if (this.mode === SAINTE_ODILE_STAGE && this.sainteOdile.isActive()) {
      if (this.poeModal.isFadingOut()) {
        this.poeModal.updateClosingFade(dt);
      }
      this.sainteOdile.update(dt, this);
      this.input.endFrame();
      return;
    }

    // Fondu sortant doux de la fenêtre Poe après reprise immédiate du jeu
    if (this.poeModal.isFadingOut()) {
      this.poeModal.updateClosingFade(dt);
    }

    if (this.mode !== 'playing') {
      this.input.endFrame();
      return;
    }

    // Mini-scène de transition douce vers le duel Klapperstein (provocation Schnouki Commère + fondu crépusculaire)
    if (this.klappersteinTransition) {
      const tr = this.klappersteinTransition;
      tr.elapsed += dt;
      if (this.finale) this.finale.animTime += dt;
      this.particles.update(dt);
      this.touchUI.updateVisualState('paused', this.player);
      if (this.input.consumeCatSwitch) this.input.consumeCatSwitch();
      if (tr.elapsed >= tr.tauntDuration + tr.fadeDuration) {
        this.openKlappersteinModal();
      }
      this.input.endFrame();
      return;
    }

    // Toggle Carnet de Mulhouse (met le jeu en pause)
    if (this.input.wasCarnetPressed()) {
      this.carnet.toggle();
      this.input.endFrame();
      return;
    }

    // Déclencheur Klapperstein sur le parvis de l'Hôtel de Ville (mini-scène douce après arène, zone parvis ou Entrée/F)
    if (
      !this.carnet.open &&
      !(this.bob && this.bob.mounted) &&
      !this.fleeingCrowd.isIntroBlocking()
    ) {
      if (this.klappersteinAutoDelay > 0) {
        this.klappersteinAutoDelay = Math.max(0, this.klappersteinAutoDelay - dt);
        if (this.klappersteinAutoDelay === 0 && !this.klappersteinAutoTriggered) {
          this.startKlappersteinTransition({ withTaunt: true });
          this.input.endFrame();
          return;
        }
      }

      const inParvis = isPlayerInKlappersteinZone(this.player);
      const manualTrigger =
        inParvis &&
        (this.input.justPressed.has('Enter') || this.input.justPressed.has('KeyF'));
      const autoParvisTrigger =
        inParvis &&
        !this.activeArena &&
        !this.klappersteinAutoTriggered &&
        !this.klappersteinModal.isCompleted();

      if (manualTrigger) {
        this.startKlappersteinTransition({ withTaunt: false });
        this.input.endFrame();
        return;
      }
      if (autoParvisTrigger) {
        this.startKlappersteinTransition({ withTaunt: true });
        this.input.endFrame();
        return;
      }
    }

    if (this.carnet.open) {
      this.carnet.update(this.input);
      this.touchUI.updateVisualState('paused', this.player);
      this.input.endFrame();
      return;
    }

    // Séquence d'ouverture : tant que la foule paniquée n'a pas quitté l'écran à gauche,
    // ni les héros ni les Schnoukis ne démarrent leur action.
    if (this.fleeingCrowd.isIntroBlocking()) {
      const crowdDone = this.fleeingCrowd.update(dt, this);
      if (this.finale) this.finale.animTime += dt;
      if (this.player.animator?.update) {
        const cfg = this.player.getActiveConfig?.();
        this.player.animator.update(
          dt,
          { catId: cfg?.id || 'skunk', onGround: true, vx: 0, vy: 0 },
          this.assets
        );
      }
      this.particles.update(dt);
      this.hud.update(dt);
      this.flashInfo.update(dt);
      this.touchUI.updateVisualState(this.mode, this.player);

      if (crowdDone) {
        this.audio.playGo();
        this.hud.triggerGoArrow(2.4);
        this.particles.spawnBigBanner(
          this.camera.x + VIEW_W / 2,
          106,
          "À L'ATTAQUE !",
          '#ffca28'
        );
        this.flashInfo.setUrgentMessage(
          "LES HABITANTS SONT À L'ABRI : REPOUSSEZ LES SCHNOUKIS !"
        );
      }

      if (this.input.consumeCatSwitch) this.input.consumeCatSwitch();
      this.input.endFrame();
      return;
    }

    // Séquence de fin Acte 1A (3 temps continus : Ancrage HDV -> Panorama Temple -> Envol Bob -> Meio)
    const finalePaused = this.finale ? this.finale.update(dt, this) : false;
    // Raccordement automatique : juste après la plongée dans le grimoire (BOOK_DIVE), lancer Mont Sainte-Odile !
    if (this.preferSainteOdileAfterBookDive && this.finale?.meio?.isLoreStageActive?.()) {
      this.preferSainteOdileAfterBookDive = false;
      this.sainteOdile.enter(this, { tab: 1 });
      this.input.endFrame();
      return;
    }
    if (finalePaused) {
      this.poe.update(dt, null);
      this.particles.update(dt);
      this.hud.update(dt);
      this.flashInfo.update(dt);
      this.touchUI.updateVisualState(this.mode, this.player);
      this.input.endFrame();
      return;
    }

    // Mise à jour du chat ou de Bob si monté (pendant Patounage initial de Poppy, elle pétrit sur son coussin)
    const activePoppyPose = this.stormZones.find(
      (z) => z.alive && (z.type === 'poppy_patoune' || z.type === 'poppy_dash')
    );
    const focusEntity = this.bob && this.bob.mounted ? this.bob : this.player;
    if (this.bob && this.bob.mounted) {
      this.bob.updateMounted(dt, this.input, this.player, this);
    } else if (!activePoppyPose) {
      this.player.update(dt, this.input, this);
      if (this.bob) this.bob.updateParked(dt, this);
    } else if (this.bob) {
      this.bob.updateParked(dt, this);
    }

    this._updateArenas();
    if (!activePoppyPose) {
      this.camera.update(focusEntity.x + focusEntity.w / 2, dt, {
        targetY: focusEntity.y + focusEntity.h / 2,
        facing: focusEntity.facing,
        isMobile: this.isMobileView,
        groundY: this.level.groundY,
      });
    }

    if (this.boss && this.boss.alive) {
      this.boss.update(dt, this);
    }

    for (const e of this.enemies) e.update(dt, this);
    for (const c of this.destructibles) c.update(dt);
    for (const h of this.hostages) h.update(dt, this);
    for (const p of this.projectiles) p.update(dt, this);
    for (const ep of this.enemyProjectiles) ep.update(dt, this);
    for (const sz of this.stormZones) sz.update(dt, this);
    for (const col of this.collectibles) col.update(dt, this);

    this.enemies = this.enemies.filter((e) => e.alive);
    this.destructibles = this.destructibles.filter((d) => d.alive || d.explodeTimer > 0);
    this.hostages = this.hostages.filter((h) => h.alive);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.enemyProjectiles = this.enemyProjectiles.filter((p) => p.alive);
    this.stormZones = this.stormZones.filter((sz) => sz.alive);
    this.collectibles = this.collectibles.filter((c) => c.alive);

    this.fleeingCrowd.update(dt, this);
    this.poe.update(dt, this);
    this.particles.update(dt);
    this.hud.update(dt);
    this.flashInfo.update(dt);
    this.touchUI.updateVisualState(this.mode, this.player);

    this.input.endFrame();
  }

  _renderUiScaled(drawFn) {
    const ctx = this.ctx;
    const ui = this.getUiTransform();
    ctx.save();
    ctx.translate(ui.offsetX, ui.offsetY);
    if (ui.scale !== 1) ctx.scale(ui.scale, ui.scale);
    drawFn(ctx);
    ctx.restore();
  }

  render() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    if (this.mode === 'loading') {
      ctx.fillStyle = '#140f24';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.fillStyle = '#ffca28';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CHARGEMENT DE MULHOUSE...', this.viewW / 2, this.viewH / 2);
      ctx.textAlign = 'left';
      return;
    }

    if (this.mode === 'select') {
      // Fond crépusculaire plein cadre même sur écrans larges ou portrait
      const grad = ctx.createLinearGradient(0, 0, 0, this.viewH);
      grad.addColorStop(0, '#1c1233');
      grad.addColorStop(0.55, '#592e5e');
      grad.addColorStop(1, '#c96b45');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      this._renderUiScaled((c) => this.menu.renderSelectScreen(c, this.assets));
      return;
    }

    if (this.mode === ARCH_STAGE_MODE && this.archePreview.isActive()) {
      ctx.fillStyle = '#182018';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      this._renderUiScaled((c) => {
        this.archePreview.renderWorld(c, this);
        this.archePreview.renderHud(c, this);
      });
      if (this.carnet.open) {
        ctx.fillStyle = 'rgba(8, 6, 18, 0.72)';
        ctx.fillRect(0, 0, this.viewW, this.viewH);
        this._renderUiScaled((c) => this.carnet.render(c, this.assets));
      }
      return;
    }

    if (this.mode === SOURCE_STAGE_MODE && this.sourcePreview.isActive()) {
      ctx.fillStyle = '#122024';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      this._renderUiScaled((c) => {
        this.sourcePreview.renderWorld(c, this);
        this.sourcePreview.renderHud(c, this);
      });
      if (this.carnet.open) {
        ctx.fillStyle = 'rgba(8, 6, 18, 0.72)';
        ctx.fillRect(0, 0, this.viewW, this.viewH);
        this._renderUiScaled((c) => this.carnet.render(c, this.assets));
      }
      return;
    }

    const inSainteOdilePoeModal =
      this.mode === POE_PATRIMOINE_MODAL &&
      this.preModalMode === SAINTE_ODILE_STAGE &&
      this.sainteOdile.isActive();

    if ((this.mode === SAINTE_ODILE_STAGE || inSainteOdilePoeModal) && this.sainteOdile.isActive()) {
      this.sainteOdile.render(ctx, this);
      if (inSainteOdilePoeModal && this.poeModal.isOpen()) {
        this._renderUiScaled((c) =>
          this.poeModal.render(c, this.assets, this.player.getActiveConfig())
        );
      } else if (this.poeModal.isFadingOut()) {
        this._renderUiScaled((c) => this.poeModal.renderClosingFade(c, this.assets));
      }
      if (this.carnet.open) {
        ctx.fillStyle = 'rgba(8, 6, 18, 0.72)';
        ctx.fillRect(0, 0, this.viewW, this.viewH);
        this._renderUiScaled((c) => this.carnet.render(c, this.assets));
      }
      return;
    }

    // 1. Parallaxe Plans 0 et 1 (adapté au zoom et au ratio)
    renderParallaxBackground(ctx, this.camera, this.level, this.assets);

    // 2. Monde jouable Plan 2 (espace monde avec zoom caméra & translation entière)
    ctx.save();
    this.camera.apply(ctx);

    renderPlayableStreet(ctx, this.camera, this.level, this.assets, this.finale);
    this.fleeingCrowd.render(ctx, this.assets, this.camera, this.finale);
    renderDynamicEntityShadows(ctx, this);

    for (const crate of this.destructibles) {
      if (this.camera.isVisible(crate.x, crate.w)) {
        crate.render(ctx, this.assets);
      }
    }

    for (const h of this.hostages) {
      if (this.camera.isVisible(h.x, h.w)) {
        h.render(ctx, this.assets);
      }
    }

    for (const col of this.collectibles) {
      if (this.camera.isVisible(col.x, col.w)) {
        col.render(ctx, this.assets);
      }
    }

    for (const enemy of this.enemies) {
      if (this.camera.isVisible(enemy.x, enemy.w)) {
        enemy.render(ctx, this.assets, this);
      }
    }

    // Boss 1 : Amiral Ciboulo
    if (this.boss && this.boss.alive) {
      this.boss.render(ctx, this.assets);
    }

    // Couche Rush Éclair & Aura Overdrive 30 s juste derrière le chat actif
    for (const sz of this.stormZones) {
      if (sz.type === 'poppy_dash' || (sz.type === 'super_overdrive' && !(this.bob && this.bob.mounted))) {
        sz.render(ctx, this.level.groundY, this.assets, this.camera);
      }
    }

    // Bob (garé ou monté) et chat actif
    if (this.bob && this.bob.mounted) {
      this.bob.render(ctx, this.assets, this.player);
    } else {
      if (this.bob && this.bob.alive && this.camera.isVisible(this.bob.x, this.bob.w)) {
        this.bob.render(ctx, this.assets, null);
      }
      this.player.render(ctx, this.assets);
    }

    const isVertical = Boolean(
      this.finale && this.finale.isVerticalBackdropActive && this.finale.isVerticalBackdropActive()
    );
    this.particles.groundY = this.level.groundY;
    for (const sz of this.stormZones) {
      if (sz.type !== 'poppy_dash' && sz.type !== 'super_overdrive') {
        sz.render(ctx, this.level.groundY, this.assets, this.camera);
      }
    }
    for (const p of this.projectiles) p.render(ctx, this.assets, this.level.groundY, isVertical);
    for (const ep of this.enemyProjectiles) ep.render(ctx);

    const inPoeModal = this.mode === POE_PATRIMOINE_MODAL && this.poeModal.isOpen();
    const inKlappersteinModal =
      this.mode === KLAPPERSTEIN_MODAL && this.klappersteinModal.isOpen();
    const inAnyModal = inPoeModal || inKlappersteinModal;
    const isPoeDebug = this.finale?.phase === 'poe_debug';

    if (!inAnyModal && !isVertical && !(this.bob && this.bob.mounted)) {
      if (!this.klappersteinTransition) {
        renderKlappersteinParvisMarker(ctx, this.camera, this.player, {
          completed: this.klappersteinModal.isCompleted(),
          animTime: this.finale?.animTime || 0,
        });
      } else {
        renderKlappersteinIntroCutscene(
          ctx,
          this.assets,
          this.klappersteinTransition,
          this.level.groundY
        );
      }
    }

    this.particles.render(ctx);
    if (this.finale?.renderWorldOverlay) {
      this.finale.renderWorldOverlay(ctx, this);
    }
    if (!inAnyModal && isPoeDebug) {
      this.poe.renderWorld(ctx, this.assets, this.camera);
    }

    ctx.restore();

    // 3. Parallaxe Plan 3 (premier plan 1.15x, masqué pendant l'ascension verticale, sommet 97 m & LORE_STAGE)
    if (
      (!this.finale || !this.finale.isVerticalBackdropActive || !this.finale.isVerticalBackdropActive()) &&
      !this.finale?.meio?.isLoreStageActive?.()
    ) {
      renderForegroundParallax(ctx, this.camera, this.level, this.assets);
    }

    const inChapterTransition = Boolean(this.finale?.meio?.isChapterTransition?.());

    // 3a. Vignette lumineuse dynamique sur les 4 bords pendant l'Overdrive Super (30 s)
    if (!inChapterTransition && !inAnyModal && !(this.bob && this.bob.mounted)) {
      const activeOverdrive = this.stormZones.find((z) => z.alive && z.type === 'super_overdrive');
      if (activeOverdrive?.renderScreenVignette) {
        activeOverdrive.renderScreenVignette(ctx, this.viewW, this.viewH);
      }
    }

    // 3b. Overlays de la séquence de fin Acte 1A (masqués quand une modale est ouverte)
    if (this.finale && !inAnyModal) {
      this.finale.renderOverlay(ctx, this);
    }
    if (!inAnyModal) {
      this.fleeingCrowd.renderIntroBanner(ctx, this.viewW);
    }

    // 4. HUD Arcade (masqué sur transition chapitre et pendant les modales)
    if (!inChapterTransition && !inAnyModal) {
      this.hud.render(ctx, this);
      if (isPoeDebug) {
        this.poe.renderHud(ctx, this.assets, this.viewW, this.viewH);
      }
    }

    // 4a. Cut-in géant BD/Arcade au déclenchement d'un Super (BAWAWWW ! / PATOUNE ! / ZOOMIE !)
    if (this.superCutIn.isActive() && !inAnyModal && !this.carnet.open) {
      this.superCutIn.syncDuringFreeze();
      this._renderUiScaled((c) => this.superCutIn.render(c, this.assets));
    }

    // 4b. Fenêtre patrimoniale RPG 16-bit de Poe (pause complète, décor visible derrière + fondu entrant/sortant)
    if (inPoeModal) {
      this._renderUiScaled((c) =>
        this.poeModal.render(c, this.assets, this.player.getActiveConfig())
      );
    } else if (this.poeModal.isFadingOut()) {
      this._renderUiScaled((c) => this.poeModal.renderClosingFade(c, this.assets));
    }

    // 4c. Transition douce (fondu crépusculaire) & Modale isolée Klapperstein + bandeau FLASH INFO HD
    if (this.klappersteinTransition) {
      const tr = this.klappersteinTransition;
      if (tr.elapsed > tr.tauntDuration && tr.fadeDuration > 0) {
        const p = Math.min(1, (tr.elapsed - tr.tauntDuration) / tr.fadeDuration);
        ctx.fillStyle = `rgba(9, 11, 24, ${(p * 0.96).toFixed(3)})`;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }
    }
    if (inKlappersteinModal) {
      this.klappersteinModal.render(
        ctx,
        this.assets,
        this.player.getActiveConfig(),
        this.viewW,
        this.viewH
      );
    } else {
      if (this.klappersteinModal.isFadingOut()) {
        this._renderUiScaled((c) => this.klappersteinModal.renderClosingFade(c));
      }
      if (this.klappersteinModal.flashBannerTimer > 0) {
        this._renderUiScaled((c) => this.klappersteinModal.renderFlashBanner(c));
      }
    }

    // 5. Carnet de Mulhouse (si ouvert)
    if (this.carnet.open) {
      ctx.fillStyle = 'rgba(8, 6, 18, 0.72)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      this._renderUiScaled((c) => this.carnet.render(c, this.assets));
    }

    if (this.mode === 'victory') {
      ctx.fillStyle = 'rgba(10, 8, 22, 0.65)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      this._renderUiScaled((c) => this.menu.renderVictoryOverlay(c, this));
    }
  }
}

const game = new MulhouseGame();
game.init().catch((err) => {
  console.error('Erreur fatale initialisation jeu:', err);
});
