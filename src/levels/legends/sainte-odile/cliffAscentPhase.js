// Phase d'ascension verticale dédiée — « Grande Falaise vers l'Arche » (Mont Sainte-Odile)
// 3 écrans peints empilés 480x270 (480x810 px), 100 % pixel art sans mur rectangulaire dessiné par-dessus.
// Collisions calées au pixel près sur les corniches et parois naturelles en grès rose, débouchant directement sur l'Arche (Tab 08).

import { VIEW_W, VIEW_H } from '../../../core/camera2d.js';
import { Schnouki } from '../../../entities/schnouki.js';
import { Collectible } from '../../../entities/collectible.js';
import {
  SainteOdileFluidityRenderer,
  ZoneTransitionController,
} from './sceneFluidity.js';

export const CLIMB_W = 480;
export const CLIMB_H = 810; // 3 x 270 px
export const CLIMB_GROUND_Y = 774;
export const CLIMB_SUMMIT_Y = 112;

const CLIMB_SCREENS = [
  { id: 'climb-03-crete-arche', y: 0, file: 'climb-03-crete-arche.png' },
  { id: 'climb-02-paroi-gres', y: 270, file: 'climb-02-paroi-gres.png' },
  { id: 'climb-01-pied-falaise', y: 540, file: 'climb-01-pied-falaise.png' },
];

// Corniches praticables calées exactement sur les surfaces plates peintes des 3 décors 480x270
export const CLIMB_PLATFORMS = [
  // Écran 1 (bas, y=540..810) — Pied de la falaise
  { id: 'corniche-1-gauche', x: 0, y: 706, w: 226, h: 10 },
  { id: 'corniche-2-droite', x: 274, y: 652, w: 170, h: 10 },

  // Écran 2 (milieu, y=270..540) — Gorge cyclopéenne en grès rose
  { id: 'corniche-3-gorge-basse', x: 0, y: 468, w: 222, h: 10 },
  { id: 'corniche-4-gorge-milieu', x: 266, y: 398, w: 214, h: 10 },
  { id: 'corniche-5-gorge-haute', x: 100, y: 340, w: 112, h: 10 },

  // Écran 3 (sommet, y=0..270) — Crête sommitale ouvrant sur l'Arche
  { id: 'corniche-6-terrasse-sommet', x: 0, y: 204, w: 180, h: 10 },
  { id: 'corniche-7-eperon-sapins', x: 0, y: 124, w: 84, h: 10 },
  { id: 'plateau-arche-sommet', x: 190, y: CLIMB_SUMMIT_Y, w: 290, h: 12, isSummit: true },
];

// Parois naturelles verticales peintes (wall-slide & wall-jump de Coco), zéro boîte dessinée par-dessus
export const CLIMB_WALLS = [
  // Écran 1 (bas)
  { id: 'paroi-1-gauche', x: 0, y: 540, w: 94, h: 156, side: 'left', glintX: 94 },
  { id: 'paroi-1-droite', x: 382, y: 540, w: 98, h: 102, side: 'right', glintX: 382 },

  // Écran 2 (milieu — gorge face à face)
  { id: 'paroi-2-gauche-basse', x: 0, y: 480, w: 138, h: 60, side: 'left', glintX: 138 },
  { id: 'paroi-2-gauche-milieu', x: 0, y: 352, w: 138, h: 106, side: 'left', glintX: 138 },
  { id: 'paroi-2-gauche-haute', x: 0, y: 270, w: 138, h: 60, side: 'left', glintX: 138 },
  { id: 'paroi-2-droite-basse', x: 338, y: 410, w: 142, h: 130, side: 'right', glintX: 338 },
  { id: 'paroi-2-droite-haute', x: 338, y: 270, w: 142, h: 118, side: 'right', glintX: 338 },

  // Écran 3 (sommet — lèvre de falaise sous le plateau de l'Arche)
  { id: 'paroi-3-gauche', x: 0, y: 134, w: 82, h: 60, side: 'left', glintX: 82 },
  { id: 'paroi-3-droite-sommet', x: 224, y: 124, w: 256, h: 146, side: 'right', glintX: 224 },
];

export class CliffAscentPhase {
  constructor() {
    this.active = false;
    this.completed = false;
    this.animTime = 0;
    this.camY = CLIMB_H - VIEW_H; // Démarre en bas (540)
    this.camLookAheadY = 0;
    this.fadeTimer = 0;
    this.exitTransition = 0;
    this.summitReached = false;
    this.volantActivated = false;

    this.images = new Map();
    this._imagesRequested = false;
    this.fluidity = new SainteOdileFluidityRenderer();
    this.entryTransition = new ZoneTransitionController();

    this.enemies = [];
    this.collectibles = [];
    this.glintSeeds = this._buildGlintSeeds();
  }

  _buildGlintSeeds() {
    // Minuscules éclats scintillants (2-3 px) le long des faces rocheuses de wall-jump
    const seeds = [];
    for (const w of CLIMB_WALLS) {
      const gx = w.side === 'left' ? w.glintX - 2 : w.glintX;
      for (let gy = w.y + 18; gy < w.y + w.h - 14; gy += 34) {
        seeds.push({
          x: gx,
          y: gy,
          phase: ((gx * 0.07 + gy * 0.13) % (Math.PI * 2)),
        });
      }
    }
    return seeds;
  }

  _ensureImagesLoaded() {
    if (this._imagesRequested || typeof Image === 'undefined') return;
    this._imagesRequested = true;
    for (const sc of CLIMB_SCREENS) {
      const img = new Image();
      img.src = `./assets/sprites/sainte-odile/${sc.file}`;
      this.images.set(sc.id, img);
    }
  }

  buildLevel() {
    return {
      id: 'sainte-odile-falaise-arche',
      name: 'Grande Falaise vers l’Arche',
      width: CLIMB_W,
      height: CLIMB_H,
      groundY: CLIMB_GROUND_Y,
      platforms: CLIMB_PLATFORMS.map((p) => ({ ...p })),
      walls: CLIMB_WALLS.map((w) => ({ ...w })),
    };
  }

  enter(game, stage, { prevImage = null } = {}) {
    this._ensureImagesLoaded();
    this.active = true;
    this.completed = false;
    this.animTime = 0;
    this.fadeTimer = prevImage ? 0 : 0.45;
    this.exitTransition = 0;
    this.summitReached = false;
    this.volantActivated = false;
    this.camY = CLIMB_H - VIEW_H;
    this.camLookAheadY = 0;
    this.entryTransition.reset();
    if (prevImage) {
      this.entryTransition.startCrossfade('forest_mist', prevImage, 0.58);
    }

    game.level = this.buildLevel();
    game.enemies = [];
    game.destructibles = [];
    game.projectiles = [];
    game.enemyProjectiles = [];
    game.stormZones = [];

    // 1 seul Schnouki volant lent en haut à droite au-dessus des ruines (hors HUD, zéro tir au bas)
    const upperVolant = new Schnouki('volant', 355, 52);
    upperVolant.speed = 40;
    upperVolant.fireCooldown = 2.2;
    this.enemies = [upperVolant];

    // Bretzels & kougelhopfs placés exactement sur les courbes de saut et de wall-jump
    this.collectibles = [
      new Collectible(142, 678, 'bretzel'),
      new Collectible(326, 624, 'bretzel'),
      new Collectible(358, 566, 'bretzel'),
      new Collectible(178, 440, 'bretzel'),
      new Collectible(308, 370, 'bretzel'),
      new Collectible(166, 312, 'bretzel'),
      new Collectible(184, 246, 'bretzel'),
      new Collectible(38, 96, 'kougelhopf'),
      new Collectible(348, 84, 'kougelhopf'),
    ];
    game.collectibles = this.collectibles;

    // Bascule automatique sur Coco pour toute l'ascension
    if (game.player.activeIndex !== 2) {
      game.player.switchTo(2, game, true);
    }
    game.player.x = 46;
    game.player.y = CLIMB_GROUND_Y - game.player.h;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.facing = 1;
    game.player.onGround = true;

    if (typeof game.camera.reset === 'function') {
      game.camera.reset(CLIMB_W);
    }
    game.camera.x = 0;
    game.camera.y = this.camY;
    game.camera.zoom = game.isMobileView ? 1.15 : 1.0;
    game.camera.targetZoom = game.camera.zoom;

    stage?.showToast?.(
      'ESCALADE DE COCO ! SAUTS & WALL-JUMPS SUR LA FALAISE JUSQU’À L’ARCHE ▲',
      4.4
    );
  }

  getAltitudeRatio(player) {
    const feetY = player.y + player.h;
    return Math.max(0, Math.min(1, (CLIMB_GROUND_Y - feetY) / (CLIMB_GROUND_Y - CLIMB_SUMMIT_Y)));
  }

  update(dt, game, stage) {
    if (!this.active) return false;
    this.animTime += dt;
    if (this.fadeTimer > 0) this.fadeTimer = Math.max(0, this.fadeTimer - dt);
    if (this.entryTransition.active) this.entryTransition.update(dt);

    // Transition dorée finale vers Tab 08 (Arche du Mur païen)
    if (this.exitTransition > 0) {
      this.exitTransition += dt;
      game.particles?.update?.(dt);
      if (this.exitTransition >= 0.72) {
        this.active = false;
        this.completed = true;
        return true;
      }
      return false;
    }

    // Garde Coco disponible si elle venait à être sonnée (auto-relais fluide)
    const p = game.player;
    const prevY = p.y;

    // Contrôleur joueur complet (zéro modif de catController.js / physics.js)
    p.update(dt, game.input, game);

    // Maintien strict de Coco côté gorge (empêche tout passage derrière les parois peintes)
    for (const wall of CLIMB_WALLS) {
      if (p.y + p.h > wall.y + 4 && p.y < wall.y + wall.h - 2) {
        if (wall.side === 'left' && p.x < wall.x + wall.w) {
          p.x = wall.x + wall.w;
          p.vx = Math.max(0, p.vx);
          if (!p.onGround) p.touchingWall = -1;
        } else if (wall.side === 'right' && p.x + p.w > wall.x) {
          p.x = wall.x - p.w;
          p.vx = Math.min(0, p.vx);
          if (!p.onGround) p.touchingWall = 1;
        }
      }
    }

    // Empêche tout passage par le dessous dans le surplomb de la falaise sommitale (x >= 224, y: 124..270)
    if (
      p.vy < 0 &&
      prevY >= 266 &&
      p.y < 270 &&
      p.x + p.w > 226
    ) {
      p.y = 270;
      p.vy = 25;
      p.x = Math.min(p.x, 224 - p.w);
    }
    // Empêche de sortir au-dessus du ciel (y < 6)
    if (p.y < 6) {
      p.y = 6;
      if (p.vy < 0) p.vy = 0;
    }

    // Active le Schnouki volant lent uniquement quand Coco approche du tiers supérieur
    if (!this.volantActivated && p.y < 290) {
      this.volantActivated = true;
      game.enemies = this.enemies.filter((e) => e.alive);
    }

    for (const e of game.enemies) {
      if (e.alive) e.update(dt, game);
    }
    for (const col of game.collectibles) {
      if (col.alive) col.update(dt, game);
    }
    for (const proj of game.projectiles) {
      if (proj.alive) proj.update(dt, game);
    }
    for (const ep of game.enemyProjectiles) {
      if (ep.alive) ep.update(dt, game);
    }
    for (const sz of game.stormZones) {
      if (sz.alive) sz.update(dt, game);
    }

    game.enemies = game.enemies.filter((e) => e.alive);
    game.projectiles = game.projectiles.filter((pr) => pr.alive);
    game.enemyProjectiles = game.enemyProjectiles.filter((ep) => ep.alive);
    game.stormZones = game.stormZones.filter((sz) => sz.alive);
    game.collectibles = game.collectibles.filter((c) => c.alive);
    game.particles?.update?.(dt);
    game.superCutIn?.update?.(dt);

    // Détection arrivée sur le Plateau Sommital de l'Arche (y = 112)
    if (!this.summitReached && p.x + p.w >= 210 && p.y + p.h <= CLIMB_SUMMIT_Y + 8) {
      this.summitReached = true;
      game.score = (game.score || 0) + 500;
      p.staticEnergy = Math.min(100, (p.staticEnergy || 0) + 40);
      game.audio?.playGo?.();
      game.particles?.spawnShockwave?.(p.x + p.w / 2, CLIMB_SUMMIT_Y - 12, '#ffdf80', 76);
      game.particles?.emitFloatingText?.(320, 72, '★ SOMMET ! AVANCE VERS L’ARCHE -> ★', '#fff59d');
      stage?.showToast?.('★ SOMMET ATTEINT ! TRAVERSE L’ARCHE À DROITE -> ★', 3.8);
    }

    // Passage de l'arche peinte en haut à droite (x >= 444) -> débouche directement sur Tab 08 (L'Arche)
    if (p.y + p.h <= CLIMB_SUMMIT_Y + 14 && p.x + p.w >= 444) {
      this.exitTransition = 0.01;
      p.vx = 0;
      game.audio?.playGo?.();
      game.particles?.spawnShockwave?.(462, CLIMB_SUMMIT_Y - 22, '#fff59d', 64);
    }

    // Suivi caméra vertical amorti (exponentiel + léger look-ahead selon la montée/descente)
    const targetLookY = Math.max(-16, Math.min(14, p.vy * 0.055));
    this.camLookAheadY += (targetLookY - this.camLookAheadY) * (1 - Math.exp(-5.5 * dt));
    const desiredCamY = Math.max(0, Math.min(CLIMB_H - VIEW_H, p.y - 126 + this.camLookAheadY));
    this.camY += (desiredCamY - this.camY) * (1 - Math.exp(-7.2 * dt));
    game.camera.x = 0;
    game.camera.y = this.camY;

    game.touchUI?.updateVisualState?.('playing', p);
    return false;
  }

  render(ctx, game, stage) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Monde vertical 480x810
    ctx.save();
    ctx.translate(0, -Math.round(this.camY));

    // Fond de secours bleu Vosges
    ctx.fillStyle = '#a5cce0';
    ctx.fillRect(0, 0, CLIMB_W, CLIMB_H);

    // 3 tableaux peints empilés 1:1 (480x270 chacun)
    for (const sc of CLIMB_SCREENS) {
      if (sc.y + VIEW_H < this.camY - 8 || sc.y > this.camY + VIEW_H + 8) continue;
      const img = this.images.get(sc.id);
      if (img && img.naturalWidth > 0) {
        ctx.drawImage(img, 0, sc.y, CLIMB_W, VIEW_H);
      } else {
        ctx.fillStyle = '#5d6b57';
        ctx.fillRect(0, sc.y, CLIMB_W, VIEW_H);
      }
    }

    // Raccords verticaux tramés 16-bit (48 px) + brume alpine animée aux coutures y=270 & y=540
    this.fluidity.renderVerticalSeamBridges(ctx, this.images, this.camY, this.animTime);

    // Minuscules éclats scintillants discrets (2-3 px) le long des faces rocheuses de wall-jump
    for (const s of this.glintSeeds) {
      if (s.y < this.camY - 8 || s.y > this.camY + VIEW_H + 8) continue;
      const tw = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(this.animTime * 3.4 + s.phase), 2);
      ctx.fillStyle = `rgba(178, 245, 255, ${(tw * 0.82).toFixed(2)})`;
      ctx.fillRect(s.x, s.y, 2, 3);
      if (tw > 0.75) {
        ctx.fillStyle = `rgba(255, 255, 255, ${((tw - 0.5) * 1.4).toFixed(2)})`;
        ctx.fillRect(s.x, s.y + 1, 2, 1);
      }
    }

    // Halo doré discret sous l'arche peinte en haut à droite (invite vers Tab 08)
    const archPulse = 0.55 + 0.45 * Math.sin(this.animTime * 4);
    const archGrad = ctx.createRadialGradient(468, 86, 4, 468, 86, 36);
    archGrad.addColorStop(0, `rgba(255, 244, 170, ${(0.55 * archPulse).toFixed(2)})`);
    archGrad.addColorStop(1, 'rgba(255, 223, 128, 0)');
    ctx.fillStyle = archGrad;
    ctx.fillRect(432, 48, 48, 72);

    // Collectibles & Schnouki volant supérieur
    for (const col of game.collectibles) {
      col.render(ctx, game.assets);
    }
    for (const e of game.enemies) {
      e.render(ctx, game.assets, game);
    }

    // Auras Super derrière Coco
    for (const sz of game.stormZones) {
      if (sz.type === 'poppy_dash' || sz.type === 'super_overdrive') {
        sz.render(ctx, CLIMB_GROUND_Y, game.assets, game.camera);
      }
    }

    // Ombre locale douce sous les pattes si Coco est posée
    const p = game.player;
    if (p.onGround) {
      ctx.fillStyle = 'rgba(20, 14, 12, 0.36)';
      ctx.beginPath();
      ctx.ellipse(Math.round(p.x + p.w / 2), Math.round(p.y + p.h), 9, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    p.render(ctx, game.assets);

    // Projectiles & particules
    for (const sz of game.stormZones) {
      if (sz.type !== 'poppy_dash' && sz.type !== 'super_overdrive') {
        sz.render(ctx, CLIMB_GROUND_Y, game.assets, game.camera);
      }
    }
    for (const pr of game.projectiles) pr.render(ctx, game.assets, CLIMB_GROUND_Y, false);
    for (const ep of game.enemyProjectiles) ep.render(ctx);
    game.particles?.render?.(ctx);

    ctx.restore();

    // 2. HUD 480x270 (compact, sans coupure) + fondu d'entrée enchaîné depuis Tab 07
    game._renderUiScaled((c) => {
      this._renderHud(c, game, stage);
      if (this.entryTransition.active) {
        this.entryTransition.render(c);
      }
    });

    // Fondu d'entrée secours / sortie dorée vers l'Arche
    if (this.fadeTimer > 0) {
      const a = Math.min(1, this.fadeTimer / 0.45);
      ctx.fillStyle = `rgba(14, 18, 22, ${a.toFixed(2)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (this.exitTransition > 0) {
      const a = Math.min(1, this.exitTransition / 0.65);
      ctx.fillStyle = `rgba(255, 248, 214, ${a.toFixed(2)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    ctx.restore();
  }

  _renderHud(ctx, game, stage) {
    const p = game.player;
    const cfg = p.getActiveConfig();

    // Panneau haut-gauche
    ctx.fillStyle = 'rgba(14, 22, 18, 0.84)';
    ctx.fillRect(6, 6, 174, 32);
    ctx.strokeStyle = '#ffdf80';
    ctx.strokeRect(6.5, 6.5, 173, 31);

    ctx.fillStyle = '#fff59d';
    ctx.font = 'bold 6.5px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('FALAISE VERS L’ARCHE', 12, 15);

    const hpRatio = Math.max(0, Math.min(1, p.hp / (cfg.maxHp || 100)));
    ctx.fillStyle = '#2e1a1a';
    ctx.fillRect(12, 19, 80, 5);
    ctx.fillStyle = hpRatio > 0.35 ? '#66bb6a' : '#ef5350';
    ctx.fillRect(12, 19, Math.round(80 * hpRatio), 5);

    ctx.fillStyle = '#dcedc8';
    ctx.font = 'bold 5.5px monospace';
    ctx.fillText(`${cfg.name.toUpperCase()} [1/2/3]`, 12, 33);

    const stRatio = Math.max(0, Math.min(1, (p.staticEnergy || 0) / 100));
    ctx.fillStyle = '#122230';
    ctx.fillRect(98, 19, 76, 5);
    ctx.fillStyle = stRatio >= 1 ? '#ffca28' : '#4fc3f7';
    ctx.fillRect(98, 19, Math.round(76 * stRatio), 5);
    ctx.fillStyle = '#b3e5fc';
    ctx.fillText(stRatio >= 1 ? 'SUPER PRÊT [E]' : 'STATIQUE', 98, 33);

    // Jauge verticale d'altitude ALT (0% -> 100% vers l'Arche)
    const ratio = this.getAltitudeRatio(p);
    const pct = Math.round(ratio * 100);
    const ax = VIEW_W - 22;
    const ay = 52;
    const ah = 116;

    ctx.fillStyle = 'rgba(12, 20, 26, 0.84)';
    ctx.fillRect(ax - 8, ay - 14, 24, ah + 28);
    ctx.strokeStyle = this.summitReached ? '#ffdf80' : '#80deea';
    ctx.strokeRect(ax - 7.5, ay - 13.5, 23, ah + 27);

    ctx.fillStyle = this.summitReached ? '#ffdf80' : '#80deea';
    ctx.font = 'bold 5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ALT', ax + 4, ay - 5);

    ctx.fillStyle = '#1c2b33';
    ctx.fillRect(ax + 1, ay, 6, ah);
    const fillH = Math.round(ah * ratio);
    ctx.fillStyle = this.summitReached ? '#ffca28' : '#26c6da';
    ctx.fillRect(ax + 1, ay + ah - fillH, 6, fillH);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ax, ay + ah - fillH - 1, 8, 2);

    ctx.fillStyle = '#e0f7fa';
    ctx.fillText(`${pct}%`, ax + 4, ay + ah + 10);

    // Flèche GO! -> vers l'Arche une fois sur le plateau sommital
    if (this.summitReached && Math.floor(this.animTime * 4) % 2 === 0) {
      ctx.fillStyle = 'rgba(16, 26, 18, 0.86)';
      ctx.fillRect(386, 16, 86, 22);
      ctx.strokeStyle = '#ffdf80';
      ctx.strokeRect(386.5, 16.5, 85, 21);
      ctx.fillStyle = '#ffdf80';
      ctx.font = 'bold 8px monospace';
      ctx.fillText('ARCHE ->', 429, 30);
    }

    // Toast discret en bas
    if (stage?.toast && stage.toast.timer > 0 && stage.toast.text) {
      const alpha = Math.min(1, stage.toast.timer * 2);
      ctx.fillStyle = `rgba(12, 18, 16, ${(0.86 * alpha).toFixed(2)})`;
      ctx.fillRect(28, VIEW_H - 22, VIEW_W - 56, 16);
      ctx.strokeStyle = `rgba(255, 223, 128, ${(0.88 * alpha).toFixed(2)})`;
      ctx.strokeRect(28.5, VIEW_H - 21.5, VIEW_W - 57, 15);
      ctx.fillStyle = `rgba(255, 245, 190, ${alpha.toFixed(2)})`;
      ctx.font = 'bold 6.5px monospace';
      ctx.fillText(stage.toast.text, VIEW_W / 2, VIEW_H - 11.5);
    }
  }
}
