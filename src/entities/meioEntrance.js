// Contrôleur de la scène finale — Bibliothèque Grand'Rue (Descente de Meio & Sort d'encre)
// Machine à états stricte : DESCEND -> HOVER -> GRIMOIRE_OPEN -> SPELL_CAST -> CHAPTER_TRANSITION
// Enchaîne directement vers le chapitre « Les Légendes d'Alsace » (`nextChapter: 'legendes-alsace'`)
// sans aucune logique de voyage inter-ville (`startTravel`).

import { VIEW_W, VIEW_H } from '../core/camera2d.js';

export const MEIO_STATES = {
  IDLE: 'IDLE',
  DESCEND: 'DESCEND',
  HOVER: 'HOVER',
  GRIMOIRE_OPEN: 'GRIMOIRE_OPEN',
  SPELL_CAST: 'SPELL_CAST',
  CHAPTER_TRANSITION: 'CHAPTER_TRANSITION',
};

const STATE_DURATIONS = {
  DESCEND: 1.65,
  HOVER: 2.55,
  GRIMOIRE_OPEN: 1.65,
  SPELL_CAST: 2.15,
};

// Zones vitrées éclairées sur TAB-18 (Bibliothèque Grand'Rue, worldX = 8160) qui s'assombrissent lors du sort d'encre
const LIBRARY_WINDOWS = [
  { ox: 125, y: 158, w: 56, h: 66 }, // Baie d'entrée principale éclairée
  { ox: 300, y: 162, w: 39, h: 54 }, // Grande vitrine latérale droite
  { ox: 360, y: 171, w: 64, h: 35 }, // Verrière de la cour intérieure
];

export class MeioEntranceController {
  constructor(cfg = {}) {
    this.cfg = {
      triggerX: 8248,
      lockX: 8160,
      catStandX: 8274,
      meioX: 8506,
      meioHoverY: 134,
      nextChapter: 'legendes-alsace',
      nextChapterTitle: "LES LÉGENDES D'ALSACE",
      ...cfg,
    };
    this.reset();
  }

  reset() {
    this.state = MEIO_STATES.IDLE;
    this.stateTimer = 0;
    this.totalElapsed = 0;
    this.x = this.cfg.meioX;
    this.y = -68;
    this.hoverY = this.cfg.meioHoverY;
    this.waveRadius = 0;
    this.windowDarken = 0;
    this.inkCoverAlpha = 0;
    this.inkParticles = [];
    this.transitionTriggered = false;
    this.nextChapter = this.cfg.nextChapter;
    this.nextChapterTitle = this.cfg.nextChapterTitle;
  }

  isActive() {
    return this.state !== MEIO_STATES.IDLE;
  }

  isBlockingGameplay() {
    return this.state !== MEIO_STATES.IDLE;
  }

  isChapterTransition() {
    return this.state === MEIO_STATES.CHAPTER_TRANSITION;
  }

  /**
   * Déclenche la descente de Meio devant la Bibliothèque Grand'Rue (TAB-18).
   */
  start(game) {
    if (this.state !== MEIO_STATES.IDLE) return;
    this.reset();
    this.state = MEIO_STATES.DESCEND;
    this.stateTimer = 0;
    this.x = this.cfg.meioX;
    this.y = -68;

    // Nettoyage propre des ennemis / projectiles de rue pour une scène cinématique lisible
    if (game) {
      game.enemies = [];
      game.enemyProjectiles = [];
      game.projectiles = [];
      if (game.stormZones) game.stormZones = [];
      game.activeArena = null;

      if (game.camera) {
        game.camera.lockAt(this.cfg.lockX);
        game.camera.x = this.cfg.lockX;
      }
      if (game.player) {
        game.player.x = Math.max(this.cfg.lockX + 48, Math.min(this.cfg.catStandX, game.player.x));
        game.player.y = (game.level?.groundY || 236) - game.player.h;
        game.player.vx = 0;
        game.player.vy = 0;
        game.player.facing = 1;
        game.player.crouching = false;
      }
      if (game.level) {
        game.level.title = "BIBLIOTHÈQUE GRAND'RUE — MEIO";
      }
      game.audio?.playBossAlert?.();
      game.camera?.shake?.(2.2, 0.28);
    }
  }

  _spawnInkParticle(x, y, vx, vy, color, size = 2.5, life = 0.7) {
    if (this.inkParticles.length >= 90) {
      this.inkParticles.shift();
    }
    this.inkParticles.push({
      x,
      y,
      vx,
      vy,
      color,
      size,
      life,
      maxLife: life,
    });
  }

  _enterState(nextState, game) {
    this.state = nextState;
    this.stateTimer = 0;

    if (nextState === MEIO_STATES.HOVER) {
      game?.flashInfo?.setUrgentMessage?.(
        "FLASH INFO : UN SORCIER ENCAPUCHONNÉ SURPLOMBE LA BIBLIOTHÈQUE GRAND'RUE AVEC LE GRIMOIRE DES LÉGENDES D'ALSACE !"
      );
      game?.audio?.playGo?.();
    } else if (nextState === MEIO_STATES.GRIMOIRE_OPEN) {
      game?.audio?.playSuper?.('poppy');
      game?.camera?.shake?.(2.4, 0.3);
      game?.particles?.spawnShockwave?.(this.x - 10, this.y - 26, '#ffca28', 62);
    } else if (nextState === MEIO_STATES.SPELL_CAST) {
      this.waveRadius = 8;
      game?.audio?.playExplosion?.();
      game?.loop?.triggerHitStop?.(0.055);
      game?.camera?.shake?.(4.8, 0.55);
      game?.particles?.spawnShockwave?.(this.x - 16, this.y - 28, '#d81b60', 135);
      game?.flashInfo?.setUrgentMessage?.(
        "SORT D'ENCRE DE MEIO ! LES PAGES DES LÉGENDES D'ALSACE S'OUVRENT !"
      );
    } else if (nextState === MEIO_STATES.CHAPTER_TRANSITION) {
      this.transitionTriggered = true;
      this.inkCoverAlpha = 1;
      if (game) {
        game.chapterTransition = {
          active: true,
          fromAct: 'acte-1a-mulhouse',
          nextChapter: this.nextChapter,
          title: this.nextChapterTitle,
        };
      }
      game?.audio?.playGo?.();
    }
  }

  update(dt, game) {
    if (this.state === MEIO_STATES.IDLE) return false;
    this.totalElapsed += dt;
    this.stateTimer += dt;

    // Maintien du chat actif en posture d'alerte face à Meio (sans toucher catController.js)
    if (game?.player?.animator?.update) {
      const cfg = game.player.getActiveConfig?.();
      game.player.animator.update(
        dt,
        { catId: cfg?.id || 'skunk', onGround: true, vx: 0, vy: 0 },
        game.assets
      );
    }

    // Mise à jour des particules d'encre & éclats dorés
    for (let i = this.inkParticles.length - 1; i >= 0; i--) {
      const p = this.inkParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.inkParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy *= 0.97;
    }

    if (this.state === MEIO_STATES.DESCEND) {
      const dur = STATE_DURATIONS.DESCEND;
      const p = Math.min(1, this.stateTimer / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      this.y = -68 + (this.hoverY - -68) * eased;

      // Traînée de particules d'encre violette/dorée pendant la descente
      if (Math.random() < 0.72) {
        this._spawnInkParticle(
          this.x + (Math.random() * 28 - 14),
          this.y - 24 + (Math.random() * 18 - 9),
          (Math.random() - 0.5) * 24,
          -26 - Math.random() * 34,
          Math.random() < 0.35 ? '#ffca28' : Math.random() < 0.7 ? '#7b1fa2' : '#1b082b',
          2 + Math.random() * 2.5,
          0.55 + Math.random() * 0.35
        );
      }

      if (this.stateTimer >= dur) {
        this.y = this.hoverY;
        this._enterState(MEIO_STATES.HOVER, game);
      }
    } else if (this.state === MEIO_STATES.HOVER) {
      this.y = this.hoverY + Math.sin(this.totalElapsed * 3.4) * 3.5;

      // Particules arcaniques lentes en orbite
      if (Math.random() < 0.35) {
        const ang = Math.random() * Math.PI * 2;
        this._spawnInkParticle(
          this.x + Math.cos(ang) * 22,
          this.y - 28 + Math.sin(ang) * 18,
          Math.cos(ang + 1.5) * 16,
          -14 - Math.random() * 14,
          Math.random() < 0.45 ? '#ffd54f' : '#8e24aa',
          2,
          0.65
        );
      }

      if (this.stateTimer >= STATE_DURATIONS.HOVER) {
        this._enterState(MEIO_STATES.GRIMOIRE_OPEN, game);
      }
    } else if (this.state === MEIO_STATES.GRIMOIRE_OPEN) {
      this.y = this.hoverY - 4 + Math.sin(this.totalElapsed * 5.2) * 2.5;
      this.windowDarken = Math.min(0.45, (this.stateTimer / STATE_DURATIONS.GRIMOIRE_OPEN) * 0.45);

      // Jaillissement de pages lumineuses et flammèches magenta-or depuis le grimoire ouvert
      for (let k = 0; k < 2; k++) {
        const ang = -Math.PI * 0.8 + Math.random() * Math.PI * 0.6;
        const spd = 28 + Math.random() * 48;
        this._spawnInkParticle(
          this.x - 14,
          this.y - 30,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd - 14,
          k === 0 ? '#ffca28' : '#e91e63',
          2.2 + Math.random() * 2,
          0.65
        );
      }

      if (this.stateTimer >= STATE_DURATIONS.GRIMOIRE_OPEN) {
        this._enterState(MEIO_STATES.SPELL_CAST, game);
      }
    } else if (this.state === MEIO_STATES.SPELL_CAST) {
      const dur = STATE_DURATIONS.SPELL_CAST;
      const p = Math.min(1, this.stateTimer / dur);
      this.y = this.hoverY - 6 + Math.sin(this.totalElapsed * 7.5) * 2;

      // Onde radiale d'encre qui balaie tout le 480x270 + assombrissement total des vitrines
      this.waveRadius = 10 + Math.pow(p, 1.35) * 560;
      this.windowDarken = Math.min(0.92, 0.45 + p * 0.65);
      if (p > 0.62) {
        this.inkCoverAlpha = Math.min(1, (p - 0.62) / 0.36);
      }

      // Tourbillon dense de gouttes d'encre projetées vers les chats
      for (let k = 0; k < 3; k++) {
        const ang = Math.PI + (Math.random() - 0.5) * 1.6;
        const spd = 85 + Math.random() * 140;
        this._spawnInkParticle(
          this.x - 20,
          this.y - 26,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd,
          k === 0 ? '#160624' : k === 1 ? '#ad1457' : '#ffca28',
          2.5 + Math.random() * 3,
          0.72
        );
      }

      if (this.stateTimer >= dur) {
        this._enterState(MEIO_STATES.CHAPTER_TRANSITION, game);
      }
    } else if (this.state === MEIO_STATES.CHAPTER_TRANSITION) {
      // Attente d'Entrée / Espace pour rejouer proprement (aucun chrono d'échec, aucun voyage inter-ville)
      if (this.stateTimer > 0.45 && game?.input?.wasConfirmPressed?.()) {
        game.returnToSelect?.();
      }
    }

    return true;
  }

  /**
   * Rendu dans l'espace monde (sur TAB-18, caméra appliquée) :
   * assombrissement des vitrines, halo doré/violet, sprite Meio, particules d'encre & onde radiale.
   */
  renderWorld(ctx, assets, groundY = 236) {
    if (this.state === MEIO_STATES.IDLE) return;

    const lockX = this.cfg.lockX;
    const mx = Math.floor(this.x);
    const my = Math.floor(this.y);

    ctx.save();

    // 1. Assombrissement progressif des vitrines éclairées de la Bibliothèque pendant GRIMOIRE_OPEN & SPELL_CAST
    if (this.windowDarken > 0.01) {
      ctx.fillStyle = `rgba(10, 4, 22, ${this.windowDarken.toFixed(3)})`;
      for (const win of LIBRARY_WINDOWS) {
        ctx.fillRect(Math.floor(lockX + win.ox), win.y, win.w, win.h);
      }
    }

    // 2. Ombre arcanique flottante au sol sous Meio (sur le parvis pavé)
    const heightAbove = Math.max(0, groundY - my);
    const shScale = Math.max(0.35, 1 - heightAbove / 190);
    ctx.fillStyle = `rgba(22, 6, 38, ${(0.42 * shScale).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(mx, Math.floor(groundY + 1), Math.round(22 * shScale), Math.round(5 * shScale), 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Halo doré / violet autour de Meio et du grimoire
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const haloPulse = 0.85 + 0.15 * Math.sin(this.totalElapsed * 6.2);
    const haloR = this.state === MEIO_STATES.GRIMOIRE_OPEN || this.state === MEIO_STATES.SPELL_CAST ? 44 : 32;
    const rg = ctx.createRadialGradient(mx, my - 28, 4, mx, my - 28, haloR);
    rg.addColorStop(0, `rgba(255, 213, 79, ${(0.45 * haloPulse).toFixed(3)})`);
    rg.addColorStop(0.5, `rgba(156, 39, 176, ${(0.32 * haloPulse).toFixed(3)})`);
    rg.addColorStop(1, 'rgba(74, 20, 140, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(mx, my - 28, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Pilier lumineux à l'ouverture des pages du grimoire
    if (this.state === MEIO_STATES.GRIMOIRE_OPEN) {
      const openRatio = Math.min(1, this.stateTimer / STATE_DURATIONS.GRIMOIRE_OPEN);
      ctx.fillStyle = `rgba(255, 224, 130, ${(0.28 * Math.sin(openRatio * Math.PI)).toFixed(3)})`;
      ctx.fillRect(mx - 22, 0, 16, groundY);
      ctx.fillStyle = `rgba(233, 30, 99, ${(0.24 * openRatio).toFixed(3)})`;
      ctx.fillRect(mx - 19, 0, 10, groundY);
    }
    ctx.restore();

    // 4. Sprite Meio (miroir horizontal pour faire face aux chats venant de la gauche)
    let key = 'meio_hover';
    let frameW = 64;
    let frameH = 64;
    let frameIdx = 0;

    if (this.state === MEIO_STATES.DESCEND) {
      key = 'meio_hover';
      frameIdx = 0; // Tient déjà le grimoire fermé « Légendes d'Alsace » en main !
    } else if (this.state === MEIO_STATES.HOVER) {
      key = 'meio_hover';
      frameIdx = this.stateTimer > 1.1 ? 1 : 0; // Lève le grimoire
    } else if (this.state === MEIO_STATES.GRIMOIRE_OPEN) {
      key = 'meio_grimoire_open';
      frameIdx = Math.min(2, Math.floor((this.stateTimer / STATE_DURATIONS.GRIMOIRE_OPEN) * 3));
    } else if (this.state === MEIO_STATES.SPELL_CAST || this.state === MEIO_STATES.CHAPTER_TRANSITION) {
      key = 'meio_cast_spell';
      frameW = 72;
      frameIdx = Math.min(4, Math.floor((this.stateTimer / (STATE_DURATIONS.SPELL_CAST * 0.72)) * 5));
    }

    const img = assets?.get?.(key);
    if (img) {
      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(-1, 1); // Meio regarde vers la gauche (les chats)
      ctx.drawImage(
        img,
        frameIdx * frameW,
        0,
        frameW,
        frameH,
        -Math.floor(frameW / 2),
        -frameH + 4,
        frameW,
        frameH
      );
      ctx.restore();
    }

    // 5. Particules d'encre & éclats dorés
    for (const p of this.inkParticles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const s = Math.max(1, Math.ceil(p.size));
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), s, s);
    }
    ctx.globalAlpha = 1;

    // 6. Onde radiale d'encre qui balaie le 480x270 lors de SPELL_CAST
    if (this.state === MEIO_STATES.SPELL_CAST && this.waveRadius > 4) {
      const ox = mx - 18;
      const oy = my - 26;
      const r = this.waveRadius;

      // Voile d'encre sombre à l'intérieur de l'onde
      ctx.fillStyle = 'rgba(18, 6, 34, 0.42)';
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();

      // Anneaux d'encre violet / magenta / or sur le front d'onde
      ctx.strokeStyle = '#1b062e';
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
   * Rendu en espace écran (dialogues Poe / Meio + transition de chapitre « Les Légendes d'Alsace »).
   */
  renderOverlay(ctx, game) {
    if (this.state === MEIO_STATES.IDLE) return;
    const vw = game.viewW || VIEW_W;
    const vh = game.viewH || VIEW_H;

    // 1. Réplique sèche de Poe pendant HOVER
    if (this.state === MEIO_STATES.HOVER) {
      this._renderDialogueBox(
        ctx,
        vw,
        vh,
        'POE',
        '#80deea',
        "Meio… Ce grimoire ne t'appartient pas.",
        "Lâche les « Légendes d'Alsace », tout de suite !"
      );
    }

    // 2. Réplique de Meio à l'ouverture du grimoire
    if (this.state === MEIO_STATES.GRIMOIRE_OPEN) {
      this._renderDialogueBox(
        ctx,
        vw,
        vh,
        'MEIO',
        '#ff80ab',
        "Trop tard, Poe ! Les pages s'éveillent…",
        "Que l'encre des Légendes d'Alsace vous engloutisse !"
      );
    }

    // 3. Assombrissement progressif d'encre en fin de SPELL_CAST
    if (this.state === MEIO_STATES.SPELL_CAST && this.inkCoverAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(12, 4, 24, ${this.inkCoverAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, vw, vh);
      ctx.restore();
    }

    // 4. Écran direct de transition vers le chapitre « Les Légendes d'Alsace » (zéro startTravel)
    if (this.state === MEIO_STATES.CHAPTER_TRANSITION) {
      ctx.save();
      const grad = ctx.createLinearGradient(0, 0, 0, vh);
      grad.addColorStop(0, '#0d041a');
      grad.addColorStop(0.55, '#1f0b36');
      grad.addColorStop(1, '#12051f');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, vw, vh);

      // Particules d'encre dorées et violettes en suspension
      for (let i = 0; i < 24; i++) {
        const px = Math.floor(((i * 73 + this.totalElapsed * (12 + (i % 5) * 4)) % (vw + 20)) - 10);
        const py = Math.floor(((i * 41 + Math.sin(this.totalElapsed * 1.4 + i) * 18) % vh + vh) % vh);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 202, 40, 0.55)' : 'rgba(186, 104, 200, 0.45)';
        ctx.fillRect(px, py, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }

      const cx = Math.floor(vw / 2);
      const cy = Math.floor(vh / 2);
      const boxW = Math.min(vw - 24, 344);
      const boxH = 148;
      const bx = Math.floor(cx - boxW / 2);
      const by = Math.floor(cy - boxH / 2);

      ctx.fillStyle = 'rgba(18, 8, 32, 0.92)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);
      ctx.strokeStyle = '#ab47bc';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 4.5, by + 4.5, boxW - 9, boxH - 9);

      ctx.textAlign = 'center';
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#ce93d8';
      ctx.fillText("FIN DE L'ACTE 1A — MULHOUSE", cx, by + 24);

      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#b0bec5';
      ctx.fillText("LE SORT D'ENCRE DE MEIO VOUS ASPIRE VERS…", cx, by + 42);

      ctx.font = 'bold 13px monospace';
      ctx.fillStyle = '#000000';
      ctx.fillText(`« ${this.nextChapterTitle} »`, cx + 1, by + 66);
      ctx.fillStyle = '#ffca28';
      ctx.fillText(`« ${this.nextChapterTitle} »`, cx, by + 65);

      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#80deea';
      ctx.fillText(`CHAPITRE SUIVANT : ${this.nextChapter.toUpperCase()}`, cx, by + 84);

      const scoreStr = `SCORE : ${String(game.score || 0).padStart(6, '0')}`;
      const carnetCount = game.carnet ? game.carnet.getUnlockedCount() : 0;
      const carnetTotal = game.carnet ? game.carnet.entries.length : 6;
      ctx.fillStyle = '#fff3e0';
      ctx.fillText(`${scoreStr}   •   CARNET : ${carnetCount}/${carnetTotal}`, cx, by + 104);

      if (Math.floor(this.totalElapsed * 3.5) % 2 === 0) {
        ctx.font = 'bold 8px monospace';
        ctx.fillStyle = '#fff59d';
        ctx.fillText("[ENTRÉE / ESPACE / TAP] RETOUR À LA SÉLECTION", cx, by + 130);
      }

      ctx.restore();
    }
  }

  _renderDialogueBox(ctx, vw, vh, speaker, accent, line1, line2) {
    const boxW = Math.min(vw - 24, 336);
    const boxH = 44;
    const bx = Math.floor((vw - boxW) / 2);
    const by = Math.floor(vh * 0.21);

    ctx.save();
    ctx.fillStyle = 'rgba(14, 8, 28, 0.90)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

    // Étiquette locuteur
    ctx.fillStyle = accent;
    ctx.fillRect(bx + 8, by - 7, 42, 11);
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#120820';
    ctx.fillText(speaker, bx + 29, by + 1);

    // Texte français net
    ctx.textAlign = 'left';
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(line1, bx + 10, by + 19);
    ctx.fillStyle = '#ffe082';
    ctx.fillText(line2, bx + 10, by + 33);
    ctx.restore();
  }
}
