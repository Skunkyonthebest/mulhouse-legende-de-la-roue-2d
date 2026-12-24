// Foule paniquée d'ouverture du Niveau 1 (style Metal Slug) :
// 14 citoyens mulhousiens (+ 1 petit chien) fuient les Schnoukis de droite à gauche dès le début de la mission.
// Tant que la foule n'a pas intégralement quitté l'écran par la gauche, l'action des héros et des Schnoukis reste figée.

const CITIZEN_ROSTER = [
  // Vague 1 — déjà en train de détaler devant le Palais de la Bourse dès le lancement
  { sprite: 'citizen_2', x: 196, yOff: -6, speed: 118, fps: 12, shout: 'AU SECOURS !', shoutStart: 0.1, tripAt: 1.05 },
  { sprite: 'citizen_1', x: 234, yOff: -2, speed: 108, fps: 10.5, shout: null, tripAt: 1.6 },
  { sprite: 'citizen_5', x: 272, yOff: -8, speed: 126, fps: 12, runSeq: [0, 1, 2, 1], shout: 'LES SCHNOUKIS !', shoutStart: 0.35, tripAt: 1.45 },
  { sprite: 'citizen_3', x: 308, yOff: 1, speed: 114, fps: 11.5, shout: 'MON KOUGELHOPF !', shoutStart: 0.75, tripAt: 1.1 },
  { sprite: 'citizen_6', x: 344, yOff: -5, speed: 122, fps: 12, shout: null, tripAt: 1.9 },
  { sprite: 'citizen_4', x: 376, yOff: 3, speed: 134, fps: 13, shout: null, tripAt: 1.35 },
  { sprite: 'citizen_dog', x: 404, yOff: 4, speed: 136, fps: 13, isDog: true, shout: 'WOUAF !', shoutStart: 1.05 },

  // Vague 2 — afflue dans la foulée depuis le bord droit (~5,5 s au total jusqu'à sortie complète à gauche)
  { sprite: 'citizen_7', x: 432, yOff: -7, speed: 118, fps: 11.5, shout: 'SAUVE QUI PEUT !', shoutStart: 1.35, tripAt: 2.15 },
  { sprite: 'citizen_8', x: 462, yOff: -1, speed: 106, fps: 10.5, shout: null, tripAt: 2.6 },
  { sprite: 'citizen_2', x: 492, yOff: -9, speed: 128, fps: 12.5, shout: null, tripAt: 2.35 },
  { sprite: 'citizen_3', x: 522, yOff: 2, speed: 116, fps: 11.5, shout: 'ILS ARRIVENT !', shoutStart: 2.05, tripAt: 2.9 },
  { sprite: 'citizen_5', x: 552, yOff: -5, speed: 126, fps: 12, runSeq: [0, 1, 2, 1], shout: null, tripAt: 3.1 },
  { sprite: 'citizen_6', x: 580, yOff: 0, speed: 122, fps: 11.5, shout: 'VITE, FUYEZ !', shoutStart: 2.7, tripAt: 3.35 },
  { sprite: 'citizen_4', x: 608, yOff: -6, speed: 132, fps: 13, shout: null, tripAt: 3.2 },
  { sprite: 'citizen_1', x: 636, yOff: 3, speed: 120, fps: 11.5, shout: null, tripAt: 3.65 },
];

export class FleeingCrowdSystem {
  constructor() {
    this.citizens = [];
    this.elapsed = 0;
    this.introActive = false;
  }

  clear() {
    this.citizens.length = 0;
    this.elapsed = 0;
    this.introActive = false;
  }

  /**
   * Retourne true tant que la foule paniquée n'a pas entièrement quitté l'écran à gauche.
   */
  isIntroBlocking() {
    return this.introActive && this.citizens.length > 0;
  }

  /**
   * Lance la panique d'ouverture : 14 citoyens mulhousiens + 1 chien fuient de droite à gauche.
   */
  spawnOpeningPanic(groundY = 236) {
    this.clear();
    this.introActive = true;
    this.citizens = CITIZEN_ROSTER.map((spec, idx) => ({
      id: idx,
      sprite: spec.sprite,
      isDog: Boolean(spec.isDog),
      x: spec.x,
      y: groundY + spec.yOff,
      speed: spec.speed,
      fps: spec.fps,
      runSeq: spec.runSeq || (spec.isDog ? [0, 1] : [0, 1, 2, 3]),
      animTimer: (idx * 0.17) % 1,
      shout: spec.shout || null,
      shoutStart: spec.shoutStart || 0,
      shoutDuration: 1.65,
      tripAt: spec.tripAt || 999,
      tripped: false,
      tripTimer: 0,
      dustTimer: 0.14 + (idx % 4) * 0.07,
      alive: true,
    }));
    // Tri de profondeur (les plus hauts sur le trottoir dessinés d'abord)
    this.citizens.sort((a, b) => a.y - b.y);
  }

  /**
   * Met à jour la foule ; retourne true sur la frame exacte où le dernier citoyen quitte l'écran.
   */
  update(dt, game) {
    if (this.citizens.length === 0) return false;
    const wasBlocking = this.introActive;
    this.elapsed += dt;

    for (let i = this.citizens.length - 1; i >= 0; i--) {
      const c = this.citizens[i];
      c.animTimer += dt * c.fps;

      // Petit trébuchement paniqué ponctuel (frame 4 "TRIP / FLEE" + nuage de poussière)
      if (!c.isDog && !c.tripped && this.elapsed >= c.tripAt && c.x > 60 && c.x < 455) {
        c.tripped = true;
        c.tripTimer = 0.24;
        if (game.particles?.spawnPawDust) {
          game.particles.spawnPawDust(c.x, c.y, 1, 2);
        }
      }

      if (c.tripTimer > 0) {
        c.tripTimer -= dt;
        c.x -= c.speed * 0.68 * dt;
      } else {
        c.x -= c.speed * dt;
      }

      // Micro-poussières de course espacées (respecte le budget 60 FPS)
      c.dustTimer -= dt;
      if (c.dustTimer <= 0) {
        c.dustTimer = 0.28 + (c.id % 3) * 0.08;
        if (
          game.particles?.spawnPawDust &&
          game.camera?.isVisible(c.x - 16, 32) &&
          game.particles.particles.length < 75
        ) {
          game.particles.spawnPawDust(c.x + 8, c.y, 1, 1);
        }
      }

      // Sortie complète par le bord gauche de l'écran (bord droit du sprite à x + 24 < -10)
      if (c.x < -34) {
        this.citizens.splice(i, 1);
      }
    }

    if (wasBlocking && this.citizens.length === 0) {
      this.introActive = false;
      return true;
    }
    return false;
  }

  render(ctx, assets, camera, finale = null) {
    if (this.citizens.length === 0) return;
    if (finale && finale.isVerticalBackdropActive && finale.isVerticalBackdropActive()) {
      return;
    }

    ctx.save();
    for (const c of this.citizens) {
      if (camera && !camera.isVisible(c.x - 32, 64)) continue;
      const img = assets.get(c.sprite);
      if (!img) continue;

      const frameW = c.isDog ? 32 : 48;
      const frameH = c.isDog ? 24 : 46;
      const frameIdx =
        c.tripTimer > 0
          ? 4
          : c.runSeq[Math.floor(c.animTimer) % c.runSeq.length];

      const footX = Math.round(c.x);
      const footY = Math.round(c.y);
      const bob = c.tripTimer > 0 ? 1 : Math.round(Math.abs(Math.sin(c.animTimer * 1.1)) * -2);

      // 1. Ombre ovale au sol assortie au Palier 1
      ctx.fillStyle = 'rgba(14, 10, 22, 0.38)';
      ctx.beginPath();
      ctx.ellipse(footX, footY + 1, c.isDog ? 10 : 12, c.isDog ? 2.5 : 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Sprite citoyen (ancré bottom-center sur footX, footY)
      ctx.drawImage(
        img,
        frameIdx * frameW,
        0,
        frameW,
        frameH,
        footX - Math.floor(frameW / 2),
        footY - frameH + 2 + bob,
        frameW,
        frameH
      );

      // 3. Petites gouttes de sueur paniquées animées au-dessus de la tête
      if (!c.isDog && Math.floor(c.animTimer * 0.7 + c.id) % 3 === 0) {
        ctx.fillStyle = '#e0f7fa';
        ctx.fillRect(footX + 7, footY - frameH + 5 + bob, 2, 2);
        ctx.fillRect(footX + 10, footY - frameH + 8 + bob, 1, 2);
      }

      // 4. Bulle de cri de panique courte (style arcade Metal Slug)
      if (
        c.shout &&
        this.elapsed >= c.shoutStart &&
        this.elapsed <= c.shoutStart + c.shoutDuration &&
        footX > 36 &&
        footX < 444
      ) {
        const lifeT = (this.elapsed - c.shoutStart) / c.shoutDuration;
        const alpha = lifeT < 0.12 ? lifeT / 0.12 : lifeT > 0.82 ? (1 - lifeT) / 0.18 : 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.font = 'bold 6px monospace';
        const tw = Math.ceil(ctx.measureText(c.shout).width);
        const bw = tw + 8;
        const bh = 11;
        const bx = Math.round(footX - bw / 2);
        const by = Math.round(footY - frameH - 11 + bob);

        ctx.fillStyle = '#181022';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = '#fff9e6';
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = '#181022';
        ctx.fillRect(footX - 1, by + bh + 1, 3, 2);
        ctx.fillStyle = '#fff9e6';
        ctx.fillRect(footX, by + bh, 2, 2);

        ctx.fillStyle = '#c62828';
        ctx.textAlign = 'center';
        ctx.fillText(c.shout, footX, by + 8);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /**
   * Bandeau arcade discret affiché pendant que la foule traverse l'écran avant le début du combat.
   */
  renderIntroBanner(ctx, viewW = 480) {
    if (!this.isIntroBlocking()) return;
    const pulse = Math.floor(this.elapsed * 5) % 2 === 0;
    const text = 'ALERTE ! LES HABITANTS FUIENT LES SCHNOUKIS !';
    ctx.save();
    ctx.font = 'bold 8px monospace';
    const tw = Math.ceil(ctx.measureText(text).width);
    const bw = Math.min(viewW - 20, tw + 18);
    const bh = 18;
    const bx = Math.round((viewW - bw) / 2);
    const by = 60;

    ctx.fillStyle = 'rgba(16, 10, 26, 0.82)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = pulse ? '#ffca28' : '#ff7043';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    ctx.fillStyle = pulse ? '#fff59d' : '#ffca28';
    ctx.textAlign = 'center';
    ctx.fillText(text, Math.round(viewW / 2), by + 12);
    ctx.restore();
  }
}
