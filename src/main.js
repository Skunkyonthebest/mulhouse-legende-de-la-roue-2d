// Point d'entrée principal — Mulhouse : La Légende de la Roue (Goal 2 : Mission 1 complète)

import { AssetLoader } from './core/assets.js';
import { InputManager } from './core/input.js';
import { Camera2D, VIEW_W, VIEW_H } from './core/camera2d.js';
import { ArcadeAudio } from './core/audio.js';
import { GameLoop } from './core/loop.js';
import { CatController } from './player/catController.js';
import { createMission1 } from './levels/mission1.js';
import {
  renderParallaxBackground,
  renderPlayableStreet,
  renderForegroundParallax,
} from './levels/parallax.js';
import { Schnouki } from './entities/schnouki.js';
import { AmiralCiboulo } from './entities/bosses.js';
import { ParticleSystem } from './entities/particles.js';
import { ArcadeHUD } from './ui/hud.js';
import { FlashInfoTicker } from './ui/flashInfo.js';
import { MenuUI } from './ui/menus.js';
import { CarnetUI } from './ui/carnet.js';
import { TouchControlsUI } from './ui/touchControls.js';

class MulhouseGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    this.assets = new AssetLoader();
    this.input = new InputManager();
    this.audio = new ArcadeAudio();
    this.particles = new ParticleSystem();
    this.hud = new ArcadeHUD();
    this.flashInfo = new FlashInfoTicker();
    this.menu = new MenuUI();
    this.carnet = new CarnetUI();
    this.touchUI = new TouchControlsUI(this.input, this.audio);

    this.mode = 'loading'; // 'loading' | 'select' | 'playing' | 'victory'
    this.score = 0;

    this.level = createMission1();
    this.camera = new Camera2D(this.level.width);
    this.player = new CatController(0);

    this.enemies = [];
    this.destructibles = [];
    this.hostages = [];
    this.bob = null;
    this.boss = null;
    this.projectiles = [];
    this.enemyProjectiles = [];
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
  }

  _bindToolButtons() {
    const carnetBtn = document.getElementById('btn-carnet');
    if (carnetBtn) {
      carnetBtn.addEventListener('click', () => {
        if (this.mode === 'playing') {
          this.carnet.toggle();
        }
      });
    }
  }

  _bindCanvasPointer() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      this.audio.startBgm();
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
      const y = ((e.clientY - rect.top) / rect.height) * VIEW_H;

      // Si le Carnet de Mulhouse est ouvert, il gère le clic
      if (this.carnet.open) {
        this.carnet.handleClick(x, y);
        return;
      }

      if (this.mode === 'select' || this.mode === 'victory') {
        this.menu.handleCanvasClick(
          x,
          y,
          this.mode,
          (catIdx) => this.startMission(catIdx),
          () => this.returnToSelect()
        );
        return;
      }

      // En jeu : tap/clic direct sur un portrait du HUD pour switcher de chat
      if (this.mode === 'playing') {
        for (const z of this.hud.portraitZones) {
          if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
            this.player.switchTo(z.index, this);
            return;
          }
        }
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

  async init() {
    this.render();
    await this.assets.loadAll();
    this.mode = 'select';
    this.loop.start();
  }

  returnToSelect() {
    this.carnet.open = false;
    this.mode = 'select';
  }

  startMission(startCatIndex) {
    this.level = createMission1();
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
    this.collectibles = [];
    this.particles.clear();
    this.activeArena = null;
    this.carnet.open = false;
    this.score = 0;

    this.mode = 'playing';
    this.audio.playGo();
    this.hud.triggerGoArrow(2.4);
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
        this.flashInfo.setUrgentMessage("VOIE LIBRE ! EN AVANT VERS L'HÔTEL DE VILLE !");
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

  update(dt) {
    if (this.input.wasMutePressed()) {
      const muted = this.audio.toggleMute();
      const btn = document.getElementById('btn-mute');
      if (btn) btn.textContent = muted ? '🔇' : '🔊';
    }

    if (this.mode === 'select') {
      this.menu.updateSelect(this.input, this.audio, (idx) => this.startMission(idx));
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

    if (this.mode !== 'playing') {
      this.input.endFrame();
      return;
    }

    // Toggle Carnet de Mulhouse (met le jeu en pause)
    if (this.input.wasCarnetPressed()) {
      this.carnet.toggle();
      this.input.endFrame();
      return;
    }

    if (this.carnet.open) {
      this.carnet.update(this.input);
      this.touchUI.updateVisualState('paused', this.player);
      this.input.endFrame();
      return;
    }

    // Mise à jour du chat ou de Bob si monté
    if (this.bob && this.bob.mounted) {
      this.bob.updateMounted(dt, this.input, this.player, this);
    } else {
      this.player.update(dt, this.input, this);
      if (this.bob) this.bob.updateParked(dt, this);
    }

    this._updateArenas();
    this.camera.update(this.player.x, dt);

    if (this.boss && this.boss.alive) {
      this.boss.update(dt, this);
    }

    for (const e of this.enemies) e.update(dt, this);
    for (const c of this.destructibles) c.update(dt);
    for (const h of this.hostages) h.update(dt, this);
    for (const p of this.projectiles) p.update(dt, this);
    for (const ep of this.enemyProjectiles) ep.update(dt, this);
    for (const col of this.collectibles) col.update(dt, this);

    this.enemies = this.enemies.filter((e) => e.alive);
    this.destructibles = this.destructibles.filter((d) => d.alive || d.explodeTimer > 0);
    this.hostages = this.hostages.filter((h) => h.alive);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.enemyProjectiles = this.enemyProjectiles.filter((p) => p.alive);
    this.collectibles = this.collectibles.filter((c) => c.alive);

    this.particles.update(dt);
    this.hud.update(dt);
    this.flashInfo.update(dt);
    this.touchUI.updateVisualState(this.mode, this.player);

    this.input.endFrame();
  }

  render() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    if (this.mode === 'loading') {
      ctx.fillStyle = '#140f24';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#ffca28';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CHARGEMENT DE MULHOUSE...', VIEW_W / 2, VIEW_H / 2);
      ctx.textAlign = 'left';
      return;
    }

    if (this.mode === 'select') {
      this.menu.renderSelectScreen(ctx, this.assets);
      return;
    }

    // 1. Parallaxe Plans 0 et 1 (espace écran)
    renderParallaxBackground(ctx, this.camera, this.level, this.assets);

    // 2. Monde jouable Plan 2 (espace monde avec translation entière)
    ctx.save();
    this.camera.apply(ctx);

    renderPlayableStreet(ctx, this.camera, this.level, this.assets);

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

    // Bob (garé ou monté) et chat actif
    if (this.bob && this.bob.mounted) {
      this.bob.render(ctx, this.assets, this.player);
    } else {
      if (this.bob && this.bob.alive && this.camera.isVisible(this.bob.x, this.bob.w)) {
        this.bob.render(ctx, this.assets, null);
      }
      this.player.render(ctx, this.assets);
    }

    for (const p of this.projectiles) p.render(ctx, this.assets);
    for (const ep of this.enemyProjectiles) ep.render(ctx);

    this.particles.render(ctx);

    ctx.restore();

    // 3. Parallaxe Plan 3 (premier plan 1.15x)
    renderForegroundParallax(ctx, this.camera, this.level, this.assets);

    // 4. HUD Arcade & Bandeau FLASH INFO
    this.hud.render(ctx, this);
    this.flashInfo.render(ctx);

    // 5. Carnet de Mulhouse (si ouvert)
    this.carnet.render(ctx);

    if (this.mode === 'victory') {
      this.menu.renderVictoryOverlay(ctx, this);
    }
  }
}

const game = new MulhouseGame();
game.init().catch((err) => {
  console.error('Erreur fatale initialisation jeu:', err);
});
