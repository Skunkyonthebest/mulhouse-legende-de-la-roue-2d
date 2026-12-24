// Foule paniquée d'ouverture du Niveau 1 (style Metal Slug) :
// 14 citoyens mulhousiens (+ 1 petit chien) fuient les Schnoukis de droite à gauche dès le début de la mission.
// Pure couche d'ambiance vivante derrière les héros et ennemis (zéro collision, zéro coût CPU une fois sortis à gauche).

const CITIZEN_ROSTER = [
  // Vague 1 — déjà en train de détaler devant le Palais de la Bourse dès l'apparition du joueur
  { sprite: 'citizen_2', x: 196, yOff: -6, speed: 88, fps: 11, shout: 'AU SECOURS !', shoutStart: 0.15, tripAt: 1.4 },
  { sprite: 'citizen_1', x: 242, yOff: -2, speed: 74, fps: 9.5, shout: null, tripAt: 2.2 },
  { sprite: 'citizen_5', x: 288, yOff: -8, speed: 94, fps: 11, runSeq: [0, 1, 2, 1], shout: 'LES SCHNOUKIS !', shoutStart: 0.4, tripAt: 1.9 },
  { sprite: 'citizen_3', x: 336, yOff: 1, speed: 82, fps: 10.5, shout: 'MON KOUGELHOPF !', shoutStart: 0.75, tripAt: 1.3 },
  { sprite: 'citizen_6', x: 382, yOff: -5, speed: 90, fps: 11, shout: null, tripAt: 2.6 },
  { sprite: 'citizen_4', x: 422, yOff: 3, speed: 102, fps: 12, shout: null, tripAt: 1.7 },
  { sprite: 'citizen_dog', x: 454, yOff: 4, speed: 104, fps: 12, isDog: true, shout: 'WOUAF !', shoutStart: 1.2 },

  // Vague 2 — afflue immédiatement depuis la droite de l'écran en panique
  { sprite: 'citizen_7', x: 486, yOff: -7, speed: 86, fps: 10.5, shout: 'SAUVE QUI PEUT !', shoutStart: 1.5, tripAt: 2.9 },
  { sprite: 'citizen_8', x: 526, yOff: -1, speed: 72, fps: 9.5, shout: null, tripAt: 3.4 },
  { sprite: 'citizen_2', x: 564, yOff: -9, speed: 96, fps: 11.5, shout: null, tripAt: 3.1 },
  { sprite: 'citizen_3', x: 604, yOff: 2, speed: 84, fps: 10.5, shout: 'ILS ARRIVENT !', shoutStart: 2.3, tripAt: 3.8 },
  { sprite: 'citizen_5', x: 646, yOff: -5, speed: 92, fps: 11, runSeq: [0, 1, 2, 1], shout: null, tripAt: 4.1 },
  { sprite: 'citizen_6', x: 692, yOff: 0, speed: 88, fps: 10.5, shout: 'VITE, FUYEZ !', shoutStart: 3.1, tripAt: 4.5 },
  { sprite: 'citizen_4', x: 734, yOff: -6, speed: 98, fps: 12, shout: null, tripAt: 4.2 },
  { sprite: 'citizen_1', x: 778, yOff: 3, speed: 76, fps: 9.5, shout: null, tripAt: 5.0 },
];

export class FleeingCrowdSystem {
  constructor() {
    this.citizens = [];
    this.elapsed = 0;
  }

  clear() {
    this.citizens.length = 0;
    this.elapsed = 0;
  }

  /**
   * Lance la panique d'ouverture : 14 citoyens mulhousiens + 1 chien fuient de droite à gauche.
   */
  spawnOpeningPanic(groundY = 236) {
    this.clear();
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
      shoutDuration: 1.85,
      tripAt: spec.tripAt || 999,
      tripped: false,
      tripTimer: 0,
      dustTimer: 0.15 + (idx % 4) * 0.08,
      alive: true,
    }));
    // Tri de profondeur (les plus hauts sur le trottoir dessinés d'abord)
    this.citizens.sort((a, b) => a.y - b.y);
  }

  update(dt, game) {
    if (this.citizens.length === 0) return;
    this.elapsed += dt;

    for (let i = this.citizens.length - 1; i >= 0; i--) {
      const c = this.citizens[i];
      c.animTimer += dt * c.fps;

      // Petit trébuchement paniqué ponctuel (frame 4 "TRIP / FLEE" + nuage de poussière)
      if (!c.isDog && !c.tripped && this.elapsed >= c.tripAt && c.x > 60 && c.x < 460) {
        c.tripped = true;
        c.tripTimer = 0.28;
        if (game.particles?.spawnPawDust) {
          game.particles.spawnPawDust(c.x, c.y, 1, 2);
        }
      }

      if (c.tripTimer > 0) {
        c.tripTimer -= dt;
        // Ralentit légèrement pendant le trébuchement puis repart en sprint
        c.x -= c.speed * 0.65 * dt;
      } else {
        c.x -= c.speed * dt;
      }

      // Micro-poussières de course espacées (très léger, respecte le budget 60 FPS)
      c.dustTimer -= dt;
      if (c.dustTimer <= 0) {
        c.dustTimer = 0.34 + (c.id % 3) * 0.1;
        if (
          game.particles?.spawnPawDust &&
          game.camera?.isVisible(c.x - 16, 32) &&
          game.particles.particles.length < 75
        ) {
          game.particles.spawnPawDust(c.x + 8, c.y, 1, 1);
        }
      }

      // Suppression propre une fois sorti hors-champ à gauche
      if (c.x < -72) {
        this.citizens.splice(i, 1);
      }
    }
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

        // Petite bulle BD blanche bordée noir
        ctx.fillStyle = '#181022';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = '#fff9e6';
        ctx.fillRect(bx, by, bw, bh);
        // Petite pointe vers le citoyen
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
}
