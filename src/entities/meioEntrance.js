// Contrôleur de la scène longue de Meio devant la Bibliothèque Grand'Rue
// + Transition propre BOOK_DIVE -> LORE_STAGE (« Les Légendes d'Alsace »)
// Piloté par src/data/cutscene-meio.json et public/assets/sprites/meio-sheet.png (bottom-center)
// Zéro logique startTravel, zéro modification de physics.js / catController.js / animator.js.

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import cutsceneData from '../data/cutscene-meio.json' with { type: 'json' };
import { POE_STATES } from './poeGuide.js';

export const MEIO_STATES = {
  IDLE: 'IDLE',
  WALK: 'WALK',
  INTRO_IDLE: 'INTRO_IDLE',
  GRAB_BOOK: 'GRAB_BOOK',
  CAST_SPELL: 'CAST_SPELL',
  BOOK_DIVE: 'BOOK_DIVE',
  LORE_STAGE: 'LORE_STAGE',
  // Alias rétrocompatibles
  DESCEND: 'WALK',
  HOVER: 'INTRO_IDLE',
  GRIMOIRE_OPEN: 'GRAB_BOOK',
  SPELL_CAST: 'CAST_SPELL',
  CHAPTER_TRANSITION: 'LORE_STAGE',
};

export const MEIO_SHEET_SPEC = {
  key: 'meio_sheet',
  src: 'assets/sprites/meio-sheet.png',
  frameW: 72,
  frameH: 68,
  anchor: 'bottom-center',
  anchorX: 36,
  anchorY: 68,
  rows: {
    walk: { row: 0, frames: 6, fps: 8.5 },
    grab_book: { row: 1, frames: 6, fps: 5.5 },
    cast_spell: { row: 2, frames: 8, fps: 7.5 },
    idle: { row: 3, frames: 4, fps: 4.5 },
    hurt: { row: 4, frames: 3, fps: 6.0 },
  },
};

// Zones vitrées éclairées sur TAB-18 (Bibliothèque Grand'Rue, worldX = 8160) qui s'assombrissent lors du sort d'encre
const LIBRARY_WINDOWS = [
  { ox: 125, y: 158, w: 56, h: 66 },
  { ox: 300, y: 162, w: 39, h: 54 },
  { ox: 360, y: 171, w: 64, h: 35 },
];

export class MeioEntranceController {
  constructor(cfg = {}) {
    const staging = cutsceneData.staging || {};
    this.cfg = {
      triggerX: staging.triggerX ?? 8248,
      lockX: staging.lockX ?? 8160,
      catStandX: staging.catStandX ?? 8262,
      meioStartX: staging.meioStartX ?? 8612,
      meioStandX: staging.meioStandX ?? 8468,
      poePerchX: staging.poePerchX ?? 8382,
      poePerchY: staging.poePerchY ?? 148,
      nextChapter: 'legendes-alsace',
      nextChapterTitle: "LES LÉGENDES D'ALSACE",
      ...cfg,
    };
    this.steps = cutsceneData.steps || [];
    this.loreStages = cutsceneData.loreStages || [];
    this.bookDiveCfg = cutsceneData.bookDive || {
      duration: 1.45,
      title: 'PLONGÉE DANS LE GRIMOIRE',
      subtitle: "SKUNK, COCO ET POPPY ASPIRÉS DANS « LES LÉGENDES D'ALSACE »",
    };
    this.reset();
  }

  reset() {
    this.state = MEIO_STATES.IDLE;
    this.stepIndex = -1;
    this.stepTimer = 0;
    this.stateTimer = 0;
    this.totalElapsed = 0;

    this.x = this.cfg.meioStartX;
    this.y = 236;
    this.facing = -1; // Regarde vers la gauche (les chats)
    this.meioAnim = 'idle';
    this.animTime = 0;
    this.frameIndex = 0;

    this.waveRadius = 0;
    this.windowDarken = 0;
    this.inkCoverAlpha = 0;
    this.inkParticles = [];
    this.flashInfoText = '';
    this.flashInfoScroll = 0;

    this.bookDiveTimer = 0;
    this.bookDiveDuration = this.bookDiveCfg.duration || 1.45;
    this.pendingLoreIndex = 0;

    this.loreStageIndex = 0;
    this.lorePortalCooldown = 0;
    this.transitionTriggered = false;
    this.nextChapter = this.cfg.nextChapter;
    this.nextChapterTitle = this.cfg.nextChapterTitle;
  }

  isActive() {
    return this.state !== MEIO_STATES.IDLE;
  }

  isCutsceneActive() {
    return (
      this.state === MEIO_STATES.WALK ||
      this.state === MEIO_STATES.INTRO_IDLE ||
      this.state === MEIO_STATES.GRAB_BOOK ||
      this.state === MEIO_STATES.CAST_SPELL ||
      this.state === MEIO_STATES.BOOK_DIVE
    );
  }

  isBlockingGameplay() {
    // La cinématique + plongée dans le livre bloquent les commandes ; LORE_STAGE redonne le contrôle complet !
    return this.isCutsceneActive();
  }

  isLoreStageActive() {
    return this.state === MEIO_STATES.LORE_STAGE;
  }

  isChapterTransition() {
    return this.state === MEIO_STATES.BOOK_DIVE;
  }

  getCurrentStep() {
    if (this.stepIndex < 0 || this.stepIndex >= this.steps.length) return null;
    return this.steps[this.stepIndex];
  }

  getCurrentLoreStage() {
    if (!this.loreStages.length) return null;
    return this.loreStages[this.loreStageIndex % this.loreStages.length];
  }

  /**
   * Démarre la scène longue de Meio devant la Bibliothèque Grand'Rue (TAB-18).
   */
  start(game) {
    if (this.state !== MEIO_STATES.IDLE) return;
    this.reset();
    this.y = game?.level?.groundY || 236;
    this.x = this.cfg.meioStartX;
    this.facing = -1;

    if (game) {
      game.enemies = [];
      game.enemyProjectiles = [];
      game.projectiles = [];
      if (game.stormZones) game.stormZones = [];
      game.activeArena = null;
      game.carnet?.unlock?.('bibliotheque_legendes');

      if (game.camera) {
        game.camera.levelWidth = game.level?.width || 8640;
        game.camera.lockAt(this.cfg.lockX);
        game.camera.x = this.cfg.lockX;
      }
      if (game.player) {
        game.player.x = Math.max(this.cfg.lockX + 42, Math.min(this.cfg.catStandX, game.player.x));
        game.player.y = (game.level?.groundY || 236) - game.player.h;
        game.player.vx = 0;
        game.player.vy = 0;
        game.player.facing = 1;
        game.player.crouching = false;
      }
      if (game.level) {
        game.level.title = "BIBLIOTHÈQUE GRAND'RUE — MEIO";
      }
      // Poe reste masqué tant qu'il n'a pas de réplique à afficher
      game.poe?.hide?.();
      game.audio?.playBossAlert?.();
    }

    this._enterStep(0, game);
  }

  /**
   * Permet au joueur de passer la scène longue proprement -> bascule directe BOOK_DIVE -> LORE_STAGE.
   */
  skipCutscene(game) {
    if (!this.isCutsceneActive() || this.state === MEIO_STATES.BOOK_DIVE) return false;
    this._startBookDive(game, 0, 0.75);
    return true;
  }

  /**
   * Déclenche la plongée dans le grimoire (BOOK_DIVE) puis charge la légende cible (LORE_STAGE).
   */
  enterLoreStage(game, stageIndex = 0, { skipDive = false } = {}) {
    if (skipDive) {
      this._activateLoreStage(game, stageIndex);
    } else {
      this._startBookDive(game, stageIndex, 0.85);
    }
  }

  _phaseToState(phase) {
    switch (phase) {
      case 'WALK':
        return MEIO_STATES.WALK;
      case 'IDLE':
        return MEIO_STATES.INTRO_IDLE;
      case 'GRAB_BOOK':
        return MEIO_STATES.GRAB_BOOK;
      case 'CAST_SPELL':
        return MEIO_STATES.CAST_SPELL;
      default:
        return MEIO_STATES.INTRO_IDLE;
    }
  }

  _enterStep(index, game) {
    if (index >= this.steps.length) {
      this._startBookDive(game, 0, this.bookDiveCfg.duration || 1.45);
      return;
    }

    this.stepIndex = index;
    this.stepTimer = 0;
    this.stateTimer = 0;
    const step = this.steps[index];
    this.state = this._phaseToState(step.phase);
    this.meioAnim = step.meioAnim || 'idle';
    this.animTime = 0;
    this.frameIndex = 0;

    // Poe n'apparaît sur sa corniche que pendant ses moments de texte
    if (game?.poe) {
      if (step.poeBubble) {
        game.poe.perchAt(this.cfg.poePerchX, this.cfg.poePerchY, {
          mode: 'world',
          facing: 1,
          drawCornice: true,
          state: step.poeState || POE_STATES.CROAK,
        });
        game.poe.say(step.poeBubble, {
          duration: step.duration + 0.15,
          state: step.poeState || POE_STATES.CROAK,
          speaker: 'POE',
          entryId: 'bibliotheque_legendes',
        });
      } else {
        game.poe.hide();
      }
    }

    if (step.phase === 'GRAB_BOOK' && step.id === 'grab_book_steal') {
      game?.audio?.playSuper?.('poppy');
      game?.camera?.shake?.(2.2, 0.25);
      game?.particles?.spawnShockwave?.(this.x - 16, this.y - 34, '#ffca28', 56);
    }

    if (step.phase === 'CAST_SPELL') {
      this.waveRadius = 8;
      this.flashInfoText =
        step.flashInfo ||
        "FLASH INFO : MEIO LANCE UN SORT D'ENCRE ! SKUNK, COCO ET POPPY PLONGENT DANS LES LÉGENDES D'ALSACE !";
      this.flashInfoScroll = 0;
      game?.flashInfo?.setUrgentMessage?.(this.flashInfoText);
      game?.audio?.playExplosion?.();
      game?.loop?.triggerHitStop?.(0.055);
      game?.camera?.shake?.(4.5, 0.55);
      game?.particles?.spawnShockwave?.(this.x - 20, this.y - 32, '#d81b60', 135);
    }
  }

  _startBookDive(game, targetStageIndex = 0, duration = 1.45) {
    this.state = MEIO_STATES.BOOK_DIVE;
    this.stepIndex = this.steps.length;
    this.stateTimer = 0;
    this.bookDiveTimer = 0;
    this.bookDiveDuration = Math.max(0.35, duration);
    this.pendingLoreIndex = targetStageIndex % Math.max(1, this.loreStages.length);
    this.inkCoverAlpha = 1;
    this.transitionTriggered = true;
    game?.poe?.hide?.();
    game?.audio?.playGo?.();
  }

  _activateLoreStage(game, stageIndex = 0) {
    this.state = MEIO_STATES.LORE_STAGE;
    this.stateTimer = 0;
    this.loreStageIndex = ((stageIndex % this.loreStages.length) + this.loreStages.length) % this.loreStages.length;
    this.lorePortalCooldown = 0.6;
    this.inkCoverAlpha = 0;
    this.transitionTriggered = true;

    const stage = this.getCurrentLoreStage();
    if (game) {
      game.enemies = [];
      game.projectiles = [];
      game.enemyProjectiles = [];
      if (game.stormZones) game.stormZones = [];
      game.destructibles = [];
      game.collectibles = [];
      game.boss = null;
      game.bob = null;
      game.activeArena = null;

      // Maintien du moteur 480x270 intact dans un cadre LORE_STAGE jouable
      if (game.camera) {
        game.camera.levelWidth = game.level?.width || 8640;
        game.camera.unlock();
        game.camera.minX = this.cfg.lockX;
        game.camera.x = this.cfg.lockX;
        game.camera.lockAt(this.cfg.lockX);
      }
      if (game.player) {
        game.player.x = this.cfg.lockX + 52;
        game.player.y = (game.level?.groundY || 236) - game.player.h;
        game.player.vx = 0;
        game.player.vy = 0;
        game.player.facing = 1;
        game.player.crouching = false;
      }
      if (game.level && stage) {
        game.level.title = stage.title;
      }
      // Poe n'apparaît dans le grimoire que le temps de présenter la légende (puis disparaît)
      if (game.poe && stage?.poeIntro) {
        game.poe.perchAt(this.cfg.lockX + 382, 136, {
          mode: 'world',
          facing: -1,
          drawCornice: true,
          state: POE_STATES.CROAK,
        });
        game.poe.say(stage.poeIntro, {
          duration: 5.5,
          state: POE_STATES.CROAK,
          speaker: `POE • LÉGENDE ${stage.order}/${this.loreStages.length}`,
          entryId: 'bibliotheque_legendes',
        });
      } else {
        game.poe?.hide?.();
      }
      game.chapterTransition = {
        active: true,
        mode: MEIO_STATES.LORE_STAGE,
        fromAct: 'acte-1a-mulhouse',
        nextChapter: this.nextChapter,
        title: this.nextChapterTitle,
        loreStageIndex: this.loreStageIndex,
        loreStageId: stage?.id || null,
        loreStageTitle: stage?.title || this.nextChapterTitle,
        totalLoreStages: this.loreStages.length,
      };
      game.audio?.playGo?.();
    }
  }

  advanceLoreStage(game) {
    if (this.state !== MEIO_STATES.LORE_STAGE) return false;
    const nextIdx = (this.loreStageIndex + 1) % this.loreStages.length;
    this._startBookDive(game, nextIdx, 0.75);
    return true;
  }

  _spawnInkParticle(x, y, vx, vy, color, size = 2.5, life = 0.7) {
    if (this.inkParticles.length >= 96) {
      this.inkParticles.shift();
    }
    this.inkParticles.push({ x, y, vx, vy, color, size, life, maxLife: life });
  }

  update(dt, game) {
    if (this.state === MEIO_STATES.IDLE) return false;
    this.totalElapsed += dt;
    this.stateTimer += dt;

    // Mise à jour particules d'encre
    for (let i = this.inkParticles.length - 1; i >= 0; i--) {
      const p = this.inkParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.inkParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }

    // --- MODE LORE_STAGE : contrôle joueur totalement libre + portail page suivante ---
    if (this.state === MEIO_STATES.LORE_STAGE) {
      if (this.lorePortalCooldown > 0) {
        this.lorePortalCooldown = Math.max(0, this.lorePortalCooldown - dt);
      }
      // Progression vers la légende suivante : portail droit ou touche N / Entrée
      const portalX = this.cfg.lockX + VIEW_W - 56;
      const reachedPortal = game?.player && game.player.x + game.player.w >= portalX;
      const pressedNext =
        game?.input?.justPressed?.has?.('KeyN') || game?.input?.justPressed?.has?.('Enter');
      if (this.lorePortalCooldown <= 0 && (reachedPortal || pressedNext)) {
        this.advanceLoreStage(game);
        return true;
      }
      return false; // Laisse main.js mettre à jour normalement joueur, physique, switch 1/2/3, tirs & Poe !
    }

    // --- MODE BOOK_DIVE : tourbillon d'aspiration dans les pages du grimoire ---
    if (this.state === MEIO_STATES.BOOK_DIVE) {
      this.bookDiveTimer += dt;
      if (this.bookDiveTimer >= this.bookDiveDuration) {
        this._activateLoreStage(game, this.pendingLoreIndex);
      }
      return true;
    }

    // --- SCÈNE LONGUE CINÉMATIQUE (WALK -> IDLE -> GRAB_BOOK -> CAST_SPELL) ---
    // Skip propre par [ENTRÉE / ESPACE] après 0.35 s
    if (this.totalElapsed > 0.35 && game?.input?.wasConfirmPressed?.()) {
      this.skipCutscene(game);
      return true;
    }

    // Maintien du chat actif en posture d'alerte face à Meio
    if (game?.player?.animator?.update) {
      const cfg = game.player.getActiveConfig?.();
      game.player.animator.update(
        dt,
        { catId: cfg?.id || 'skunk', onGround: true, vx: 0, vy: 0 },
        game.assets
      );
    }

    // Animation de Meio depuis meio-sheet.png
    const spec = MEIO_SHEET_SPEC.rows[this.meioAnim] || MEIO_SHEET_SPEC.rows.idle;
    this.animTime += dt;
    if (this.meioAnim === 'grab_book') {
      // S'arrête sur la dernière frame (livre brandi bien haut avec titre lisible)
      this.frameIndex = Math.min(spec.frames - 1, Math.floor(this.animTime * spec.fps));
    } else if (this.meioAnim === 'cast_spell') {
      // Monte jusqu'aux frames de projection d'encre (4..7) puis boucle sur 5..7
      const raw = Math.floor(this.animTime * spec.fps);
      this.frameIndex = raw < spec.frames ? raw : 5 + ((raw - spec.frames) % 3);
    } else {
      this.frameIndex = Math.floor(this.animTime * spec.fps) % spec.frames;
    }

    const step = this.getCurrentStep();
    if (!step) {
      this._startBookDive(game, 0, this.bookDiveCfg.duration || 1.45);
      return true;
    }

    this.stepTimer += dt;
    const stepProgress = Math.min(1, this.stepTimer / Math.max(0.1, step.duration));

    if (this.state === MEIO_STATES.WALK) {
      const eased = 1 - Math.pow(1 - stepProgress, 2);
      this.x = this.cfg.meioStartX + (this.cfg.meioStandX - this.cfg.meioStartX) * eased;
      this.y = game?.level?.groundY || 236;
      if (Math.random() < 0.35) {
        this._spawnInkParticle(
          this.x + 10,
          this.y - 4,
          12 + Math.random() * 14,
          -10 - Math.random() * 14,
          '#7b1fa2',
          2,
          0.45
        );
      }
    } else if (this.state === MEIO_STATES.INTRO_IDLE) {
      this.x = this.cfg.meioStandX;
      this.y = game?.level?.groundY || 236;
    } else if (this.state === MEIO_STATES.GRAB_BOOK) {
      this.x = this.cfg.meioStandX;
      this.y = game?.level?.groundY || 236;
      this.windowDarken = Math.min(0.4, stepProgress * 0.4);
      if (Math.random() < 0.45) {
        const ang = Math.random() * Math.PI * 2;
        this._spawnInkParticle(
          this.x - 14,
          this.y - 46,
          Math.cos(ang) * 24,
          Math.sin(ang) * 24 - 10,
          Math.random() < 0.5 ? '#ffca28' : '#e91e63',
          2.2,
          0.55
        );
      }
    } else if (this.state === MEIO_STATES.CAST_SPELL) {
      this.x = this.cfg.meioStandX;
      this.y = game?.level?.groundY || 236;
      this.flashInfoScroll += dt * 46;
      this.waveRadius = 10 + Math.pow(stepProgress, 1.35) * 560;
      this.windowDarken = Math.min(0.92, 0.4 + stepProgress * 0.6);
      if (stepProgress > 0.68) {
        this.inkCoverAlpha = Math.min(1, (stepProgress - 0.68) / 0.3);
      }
      for (let k = 0; k < 3; k++) {
        const ang = Math.PI + (Math.random() - 0.5) * 1.5;
        const spd = 85 + Math.random() * 135;
        this._spawnInkParticle(
          this.x - 22,
          this.y - 34,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd,
          k === 0 ? '#160624' : k === 1 ? '#ad1457' : '#ffca28',
          2.5 + Math.random() * 2.5,
          0.7
        );
      }
    }

    if (this.stepTimer >= step.duration) {
      this._enterStep(this.stepIndex + 1, game);
    }

    return true;
  }

  /**
   * Décor dédié du mode LORE_STAGE (« Les Légendes d'Alsace ») aligné sur floorY = 236.
   */
  renderLoreBackdrop(ctx, camera, level) {
    if (!this.isLoreStageActive()) return false;
    const stage = this.getCurrentLoreStage();
    if (!stage) return false;

    const lockX = this.cfg.lockX;
    const gy = level?.groundY || 236;
    const t = this.totalElapsed;

    ctx.save();
    // 1. Ciel enluminé du grimoire
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, stage.skyTop);
    grad.addColorStop(0.55, stage.skyMid);
    grad.addColorStop(0.86, stage.skyHorizon);
    grad.addColorStop(1, '#1a1126');
    ctx.fillStyle = grad;
    ctx.fillRect(lockX - 32, -40, VIEW_W + 64, VIEW_H + 80);

    // 2. Grande lune / médaillon doré du grimoire
    const moonX = lockX + 240;
    const moonY = 82;
    ctx.fillStyle = 'rgba(255, 224, 130, 0.16)';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 241, 178, 0.82)';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
    ctx.fill();

    // 3. Silhouette des Vosges, sapins & château légendaire
    ctx.fillStyle = 'rgba(22, 12, 38, 0.55)';
    ctx.beginPath();
    ctx.moveTo(lockX - 20, gy);
    ctx.lineTo(lockX + 60, 148);
    ctx.lineTo(lockX + 150, 174);
    ctx.lineTo(lockX + 245, 132);
    ctx.lineTo(lockX + 340, 168);
    ctx.lineTo(lockX + 435, 140);
    ctx.lineTo(lockX + VIEW_W + 20, gy);
    ctx.closePath();
    ctx.fill();

    // Château / donjon stylisé au centre
    const cx = lockX + 224;
    ctx.fillStyle = 'rgba(18, 10, 32, 0.78)';
    ctx.fillRect(cx, 118, 36, gy - 118);
    ctx.fillRect(cx - 18, 142, 18, gy - 142);
    ctx.fillRect(cx + 36, 136, 22, gy - 136);
    ctx.fillStyle = stage.accent;
    ctx.fillRect(cx + 14, 134, 6, 10);
    ctx.fillRect(cx + 44, 150, 5, 8);

    // Runes / pages flottantes en suspension
    for (let i = 0; i < 16; i++) {
      const rx = Math.floor(lockX + ((i * 59 + t * (10 + (i % 4) * 4)) % (VIEW_W - 20)) + 10);
      const ry = Math.floor(38 + ((i * 37) % 140) + Math.sin(t * 2 + i) * 6);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 130, 0.45)' : 'rgba(206, 147, 216, 0.4)';
      ctx.fillRect(rx, ry, i % 3 === 0 ? 4 : 2, 2);
    }

    // 4. Sol pavé enluminé aligné exactement sur floorY (236)
    ctx.fillStyle = stage.groundColor;
    ctx.fillRect(lockX - 32, gy, VIEW_W + 64, 64);
    ctx.fillStyle = stage.paveHighlight;
    ctx.fillRect(lockX - 32, gy, VIEW_W + 64, 3);
    ctx.fillStyle = 'rgba(14, 8, 22, 0.32)';
    for (let px = lockX; px < lockX + VIEW_W; px += 24) {
      ctx.fillRect(px, gy + 4, 1, 28);
      ctx.fillRect(px + 12, gy + 16, 1, 20);
    }

    // 5. Portail lumineux « PAGE SUIVANTE » à droite pour enchaîner les légendes
    const portalX = lockX + VIEW_W - 44;
    const pulse = 0.78 + 0.22 * Math.sin(t * 5.2);
    ctx.fillStyle = `rgba(255, 202, 40, ${(0.22 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(portalX, gy - 32, 22, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = stage.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(portalX, gy - 32, 15, 26, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = 'bold 6px monospace';
    ctx.fillStyle = '#fff59d';
    ctx.fillText('LÉGENDE', portalX, gy - 72);
    ctx.fillText('SUIV. ➔', portalX, gy - 64);

    ctx.restore();
    return true;
  }

  /**
   * Rendu en espace monde sur TAB-18 : vitrines assombries, halo, Meio (`meio-sheet.png` bottom-center),
   * particules d'encre et onde radiale.
   */
  renderWorld(ctx, assets, groundY = 236) {
    if (this.state === MEIO_STATES.IDLE || this.state === MEIO_STATES.LORE_STAGE) return;

    const lockX = this.cfg.lockX;
    const mx = Math.floor(this.x);
    const my = Math.floor(this.y || groundY);

    ctx.save();

    // 1. Assombrissement progressif des vitrines de la Bibliothèque pendant GRAB_BOOK & CAST_SPELL
    if (this.windowDarken > 0.01) {
      ctx.fillStyle = `rgba(10, 4, 22, ${this.windowDarken.toFixed(3)})`;
      for (const win of LIBRARY_WINDOWS) {
        ctx.fillRect(Math.floor(lockX + win.ox), win.y, win.w, win.h);
      }
    }

    // 2. Ombre au sol sous Meio
    ctx.fillStyle = 'rgba(18, 6, 34, 0.45)';
    ctx.beginPath();
    ctx.ellipse(mx, Math.floor(groundY + 1), 18, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Halo arcanique violet / or lors du vol du grimoire et du sort
    if (this.state === MEIO_STATES.GRAB_BOOK || this.state === MEIO_STATES.CAST_SPELL) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.85 + 0.15 * Math.sin(this.totalElapsed * 7);
      const r = this.state === MEIO_STATES.CAST_SPELL ? 46 : 34;
      const rg = ctx.createRadialGradient(mx, my - 34, 4, mx, my - 34, r);
      rg.addColorStop(0, `rgba(255, 213, 79, ${(0.42 * pulse).toFixed(3)})`);
      rg.addColorStop(0.55, `rgba(171, 71, 188, ${(0.34 * pulse).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(74, 20, 140, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(mx, my - 34, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Sprite de Meio depuis public/assets/sprites/meio-sheet.png (ancrage strict bottom-center)
    const sheet = assets?.get?.(MEIO_SHEET_SPEC.key);
    const spec = MEIO_SHEET_SPEC.rows[this.meioAnim] || MEIO_SHEET_SPEC.rows.idle;
    const fw = MEIO_SHEET_SPEC.frameW;
    const fh = MEIO_SHEET_SPEC.frameH;

    if (sheet && sheet.naturalWidth > 0) {
      const sx = (this.frameIndex % spec.frames) * fw;
      const sy = spec.row * fh;
      ctx.save();
      ctx.translate(mx, my);
      if (this.facing < 0) ctx.scale(-1, 1);
      ctx.drawImage(sheet, sx, sy, fw, fh, -Math.floor(fw / 2), -fh, fw, fh);
      ctx.restore();
    } else {
      ctx.fillStyle = '#2d1c3a';
      ctx.fillRect(mx - 14, my - 58, 28, 56);
      ctx.fillStyle = '#ff1744';
      ctx.fillRect(mx - 8, my - 46, 4, 3);
      ctx.fillRect(mx - 2, my - 46, 4, 3);
    }

    // 5. Particules d'encre & étincelles dorées
    for (const p of this.inkParticles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      const sz = Math.max(1, Math.round(p.size));
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), sz, sz);
    }
    ctx.globalAlpha = 1;

    // 6. Onde radiale d'encre balayant le 480x270 pendant CAST_SPELL
    if (this.state === MEIO_STATES.CAST_SPELL && this.waveRadius > 2) {
      const ox = mx - 18;
      const oy = my - 34;
      const r = this.waveRadius;

      ctx.fillStyle = 'rgba(26, 6, 46, 0.22)';
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#180528';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ab47bc';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(2, r - 3), 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(2, r - 6), 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Overlays écran : dialogues scène longue + bandeau FLASH INFO pendant CAST_SPELL + BOOK_DIVE + HUD LORE_STAGE.
   */
  renderOverlay(ctx, game) {
    if (this.state === MEIO_STATES.IDLE) return;
    const vw = game.viewW || VIEW_W;
    const vh = game.viewH || VIEW_H;

    // 1. Cinématique longue (WALK / INTRO_IDLE / GRAB_BOOK / CAST_SPELL)
    if (
      this.state === MEIO_STATES.WALK ||
      this.state === MEIO_STATES.INTRO_IDLE ||
      this.state === MEIO_STATES.GRAB_BOOK ||
      this.state === MEIO_STATES.CAST_SPELL
    ) {
      const step = this.getCurrentStep();
      if (step) {
        this._renderDialogueBox(
          ctx,
          vw,
          vh,
          step.speaker,
          step.speakerColor || '#ffca28',
          step.lines?.[0] || '',
          step.lines?.[1] || '',
          cutsceneData.skipLabel || '[ENTRÉE / ESPACE / TAP] PASSER'
        );
      }

      // Assombrissement d'encre en fin de CAST_SPELL
      if (this.state === MEIO_STATES.CAST_SPELL && this.inkCoverAlpha > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(12, 4, 24, ${this.inkCoverAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }

      // Bandeau FLASH INFO dédié en bas d'écran pendant CAST_SPELL (tel que demandé)
      if (this.state === MEIO_STATES.CAST_SPELL && this.flashInfoText) {
        this._renderCutsceneFlashInfo(ctx, vw, vh, this.flashInfoText);
      }
      return;
    }

    // 2. BOOK_DIVE : vortex d'aspiration dans « Les Légendes d'Alsace »
    if (this.state === MEIO_STATES.BOOK_DIVE) {
      const stage = this.loreStages[this.pendingLoreIndex] || this.loreStages[0];
      const p = Math.min(1, this.bookDiveTimer / Math.max(0.1, this.bookDiveDuration));
      ctx.save();
      const grad = ctx.createLinearGradient(0, 0, 0, vh);
      grad.addColorStop(0, '#0d041a');
      grad.addColorStop(0.55, '#250c42');
      grad.addColorStop(1, '#12051f');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, vw, vh);

      // Spirale d'encre & pages tourbillonnantes au centre
      const cx = Math.floor(vw / 2);
      const cy = Math.floor(vh / 2);
      for (let ring = 0; ring < 5; ring++) {
        const rr = ((ring * 34 + this.totalElapsed * 90) % 190) + 12;
        ctx.strokeStyle = ring % 2 === 0 ? 'rgba(255, 202, 40, 0.45)' : 'rgba(186, 104, 200, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
      }

      const boxW = Math.min(vw - 24, 344);
      const boxH = 112;
      const bx = Math.floor(cx - boxW / 2);
      const by = Math.floor(cy - boxH / 2);
      ctx.fillStyle = 'rgba(18, 8, 32, 0.92)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);

      ctx.textAlign = 'center';
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#ce93d8';
      ctx.fillText(this.bookDiveCfg.title || 'PLONGÉE DANS LE GRIMOIRE', cx, by + 24);

      ctx.font = 'bold 12px monospace';
      ctx.fillStyle = '#ffca28';
      ctx.fillText(`« ${this.nextChapterTitle} »`, cx, by + 48);

      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#fff3e0';
      ctx.fillText(stage ? stage.title : '', cx, by + 70);
      ctx.fillStyle = '#80deea';
      ctx.fillText(
        `CHARGEMENT DES PAGES… ${Math.floor(p * 100)}%`,
        cx,
        by + 92
      );
      ctx.restore();
      return;
    }

    // 3. LORE_STAGE : bandeau discret de chapitre en bas-centre (zéro chevauchement avec le HUD)
    if (this.state === MEIO_STATES.LORE_STAGE) {
      const stage = this.getCurrentLoreStage();
      if (!stage) return;
      ctx.save();
      const pillW = Math.min(vw - 24, 276);
      const px = Math.floor((vw - pillW) / 2);
      const py = vh - 19;
      ctx.fillStyle = 'rgba(16, 8, 30, 0.84)';
      ctx.fillRect(px, py, pillW, 14);
      ctx.strokeStyle = stage.accent || '#ffca28';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, pillW - 1, 13);
      ctx.textAlign = 'center';
      ctx.font = 'bold 6px monospace';
      ctx.fillStyle = '#fff59d';
      ctx.fillText(
        `${stage.zone}  •  [N / PORTAIL ➔] LÉGENDE ${stage.order}/${this.loreStages.length}`,
        Math.floor(vw / 2),
        py + 9
      );
      ctx.restore();
    }
  }

  _renderCutsceneFlashInfo(ctx, vw, vh, text) {
    const barH = 14;
    const y = vh - barH;
    ctx.save();
    ctx.fillStyle = '#0e1120';
    ctx.fillRect(0, y, vw, barH);
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(0, y, vw, 1);

    ctx.fillStyle = '#d32f2f';
    ctx.fillRect(0, y + 1, 66, barH - 1);
    ctx.fillStyle = '#fff59d';
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('FLASH INFO', 6, y + 10);

    ctx.beginPath();
    ctx.rect(68, y + 1, vw - 70, barH - 1);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px monospace';
    const loopLen = text.length * 5.6 + vw;
    const xPos = Math.floor(vw - (this.flashInfoScroll % loopLen));
    ctx.fillText(text, xPos, y + 10);
    ctx.restore();
  }

  _renderDialogueBox(ctx, vw, vh, speaker, accent, line1, line2, skipHint) {
    const boxW = Math.min(vw - 20, 360);
    const boxH = 50;
    const bx = Math.floor((vw - boxW) / 2);
    const by = Math.floor(vh * 0.17);

    ctx.save();
    ctx.fillStyle = 'rgba(14, 8, 28, 0.92)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

    // Cartouche locuteur
    const tagW = Math.max(46, speaker.length * 6 + 14);
    ctx.fillStyle = accent;
    ctx.fillRect(bx + 8, by - 7, tagW, 11);
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#120820';
    ctx.fillText(speaker, bx + 8 + tagW / 2, by + 1);

    // Lignes françaises
    ctx.textAlign = 'left';
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(line1, bx + 10, by + 18);
    ctx.fillStyle = '#ffe082';
    ctx.fillText(line2, bx + 10, by + 31);

    // Indication skip discrète en bas à droite
    ctx.textAlign = 'right';
    ctx.font = 'bold 6px monospace';
    ctx.fillStyle = '#80deea';
    ctx.fillText(skipHint, bx + boxW - 8, by + boxH - 5);
    ctx.restore();
  }
}
