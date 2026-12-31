// Scène d'aperçu jouable du Tableau 11 (« Source de Sainte-Odile », ?debug=source)
// Permet au chat actif d'explorer 11-grotte-source.png, d'ouvrir la tablette Pipe Dream
// (Rigoles de la Source) et de réactiver la cascade + éclaboussures + jauge Source 50 % -> 100 %.
// Ne modifie ni Mulhouse Acte 1A, ni physics.js / catController.js / animator.js.

import { VIEW_W, VIEW_H } from '../../../core/camera2d.js';
import manifest from './manifest.json' with { type: 'json' };
import { PipeDreamSourceModal } from './pipeDreamSource.js';

export const SOURCE_SCENE_ID = '11-grotte-source';
export const SOURCE_STAGE_MODE = 'SAINTE_ODILE_SOURCE_PREVIEW';

function hitRect(x, y, r) {
  return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export class SourcePreviewStage {
  constructor() {
    this.sceneCfg = manifest.scenes.find((s) => s.id === SOURCE_SCENE_ID) || manifest.scenes[10];
    const puzzleCfg = this.sceneCfg?.puzzle || {};
    this.modal = new PipeDreamSourceModal({
      cols: puzzleCfg.cols || 5,
      rows: puzzleCfg.rows || 4,
    });

    this.active = false;
    this.bgImage = null;
    this.bgLoaded = false;
    this.animTime = 0;

    // Jauge Source de Sainte-Odile (50 % après l'Arche -> 100 % une fois les rigoles reliées)
    this.sourceGauge = 50;
    this.sourceGaugeTarget = 50;
    this.sourceRestored = false;
    this.restoreFlashTimer = 0;
    this.toast = null;

    // Zones interactives en espace 480x270 (centrées sur le bassin octogonal & la grille bleue)
    this.basinClickZone = { x: 158, y: 120, w: 184, h: 118 };
    this.promptZone = { x: 146, y: 94, w: 196, h: 20 };
    this.replayBtn = { x: 392, y: 26, w: 80, h: 16 };

    // Gouttelettes d'écume & particules de cascade
    this.waterDrops = Array.from({ length: 18 }, (_, i) => ({
      x: i < 8 ? 196 + ((i * 5) % 24) : 440 + ((i * 3) % 22),
      y: i < 8 ? 182 + ((i * 4) % 24) : 176 + ((i * 9) % 52),
      vy: 36 + (i % 5) * 10,
      zone: i < 8 ? 'basin' : 'cascade',
    }));
    this.splashSparks = [];
  }

  _ensureBackdropLoaded() {
    if (this.bgImage || typeof Image === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      this.bgLoaded = img.naturalWidth > 0;
    };
    img.src = `./${manifest.basePath}/${this.sceneCfg.file}`;
    this.bgImage = img;

    if (this.sceneCfg.dryFile) {
      const dryImg = new Image();
      dryImg.onload = () => {
        this.dryBgLoaded = dryImg.naturalWidth > 0;
      };
      dryImg.src = `./${manifest.basePath}/${this.sceneCfg.dryFile}`;
      this.dryBgImage = dryImg;
    }
  }

  createPreviewLevel() {
    const platforms = (this.sceneCfg.platforms || []).map((p) => ({
      x: p.offsetX,
      y: p.y,
      w: p.w,
      h: p.h,
      style: p.style || 'stone',
    }));
    return {
      id: 'sainte-odile-source-preview',
      name: 'Mont Sainte-Odile — Source de Sainte-Odile',
      width: VIEW_W,
      height: VIEW_H,
      groundY: this.sceneCfg.floorY || 236,
      platforms,
      walls: [],
      arenas: [],
      destructibles: [],
      hostages: [],
      collectibles: [],
      enemies: [],
    };
  }

  enter(game, { autoOpen = false, demoScramble = false, layoutIndex = undefined } = {}) {
    this._ensureBackdropLoaded();
    this.active = true;
    this.animTime = 0;
    this.sourceRestored = false;
    this.sourceGauge = 50;
    this.sourceGaugeTarget = 50;
    this.restoreFlashTimer = 0;
    this.splashSparks = [];
    this.modal.resetPuzzle({
      layoutIndex,
      demoScramble,
    });
    this.modal.close(false);

    game.level = this.createPreviewLevel();
    game.enemies = [];
    game.boss = null;
    game.destructibles = [];
    game.hostages = [];
    game.collectibles = [];
    game.projectiles = [];
    game.enemyProjectiles = [];
    game.stormZones = [];
    game.bob = null;
    game.fleeingCrowd.clear();
    game.carnet.open = false;
    game.poeModal.close(false);

    game.player.x = 112;
    game.player.y = game.level.groundY - game.player.h;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.facing = 1;
    game.player.onGround = true;

    if (typeof game.camera.reset === 'function') {
      game.camera.reset(VIEW_W);
    }
    game.camera.x = 0;
    game.camera.y = 0;
    game.camera.zoom = 1;
    game.camera.targetZoom = 1;
    if (typeof game.camera.lockAt === 'function') {
      game.camera.lockAt(0);
    }

    game.mode = SOURCE_STAGE_MODE;
    this.showToast('APPROCHE DU BASSIN ET APPUIE SUR [ENTRÉE] OU CLIQUE', 4.5);

    if (autoOpen) {
      this.openPuzzle(game);
    }
  }

  exit() {
    this.active = false;
    this.modal.close(false);
  }

  isActive() {
    return this.active;
  }

  isModalOpen() {
    return this.active && this.modal.isOpen();
  }

  showToast(text, duration = 3.5) {
    this.toast = { text, timer: duration, max: duration };
  }

  isPlayerNearBasin(player) {
    if (!player) return false;
    const cx = player.x + player.w / 2;
    return cx >= 135 && cx <= 345;
  }

  openPuzzle(game) {
    if (!this.active || this.sourceRestored || this.modal.isOpen()) return false;
    this.modal.open({
      onSolved: () => this._handlePuzzleSolved(game),
      onClose: () => {},
    });
    return true;
  }

  _handlePuzzleSolved(game) {
    this.sourceRestored = true;
    this.sourceGaugeTarget = 100;
    this.restoreFlashTimer = 1.4;
    this.showToast('★ SOURCE DE SAINTE-ODILE RÉTABLIE • 100 % ★', 5.2);
    if (game?.carnet?.unlock) {
      game.carnet.unlock('source-sainte-odile');
    }
    this.splashSparks = Array.from({ length: 28 }, (_, i) => ({
      x: i < 14 ? 196 + ((i * 4.2) % 34) : 436 + ((i * 2.7) % 28),
      y: i < 14 ? 204 - (i % 4) * 4 : 216 - (i % 5) * 6,
      vx: ((i % 7) - 3) * 12,
      vy: -30 - (i % 5) * 9,
      life: 1.5 + (i % 4) * 0.25,
      color: i % 3 === 0 ? '#e1f5fe' : i % 3 === 1 ? '#4fc3f7' : '#69f0ae',
    }));
  }

  replay(game) {
    if (!this.active) return;
    this.sourceRestored = false;
    this.sourceGauge = 50;
    this.sourceGaugeTarget = 50;
    this.restoreFlashTimer = 0;
    this.splashSparks = [];
    this.modal.resetPuzzle();
    this.modal.close(false);
    if (game?.player) {
      game.player.x = 112;
      game.player.y = game.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.facing = 1;
    }
    this.showToast('NOUVEAU TRACÉ DE RIGOLES — RÉTABLIS LA SOURCE !', 3.4);
  }

  handleClick(ux, uy, game) {
    if (!this.active) return false;
    if (this.modal.isOpen()) {
      return this.modal.handleClick(ux, uy, game.audio);
    }
    if (hitRect(ux, uy, this.replayBtn)) {
      this.replay(game);
      return true;
    }
    if (
      !this.sourceRestored &&
      (hitRect(ux, uy, this.basinClickZone) || hitRect(ux, uy, this.promptZone))
    ) {
      this.openPuzzle(game);
      return true;
    }
    return false;
  }

  update(dt, game) {
    if (!this.active) return;
    this.animTime += dt;

    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) this.toast = null;
    }

    if (this.restoreFlashTimer > 0) {
      this.restoreFlashTimer = Math.max(0, this.restoreFlashTimer - dt);
    }

    if (this.sourceGauge < this.sourceGaugeTarget) {
      this.sourceGauge = Math.min(this.sourceGaugeTarget, this.sourceGauge + dt * 42);
    }

    // Animation des gouttelettes d'eau et éclaboussures
    const speedMult = this.sourceRestored ? 1.8 : 0.4;
    for (const d of this.waterDrops) {
      d.y += d.vy * speedMult * dt;
      if (d.zone === 'basin' && d.y > 212) {
        d.y = 180;
        d.x = 200 + ((d.x * 7 + 13) % 16);
      } else if (d.zone === 'cascade' && d.y > 234) {
        d.y = 176;
        d.x = 442 + ((d.x * 5 + 11) % 18);
      }
    }

    for (let i = this.splashSparks.length - 1; i >= 0; i--) {
      const sp = this.splashSparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 24 * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.splashSparks.splice(i, 1);
    }

    // Tablette Pipe Dream ouverte : pause le déplacement et purge les switchs 1/2/3
    if (this.modal.isOpen()) {
      this.modal.update(dt, game.input, game.audio);
      if (typeof game.input.consumeCatSwitch === 'function') {
        game.input.consumeCatSwitch();
      }
      game.touchUI.updateVisualState('paused', game.player);
      return;
    }

    if (this.modal.isFadingOut()) {
      this.modal.updateClosingFade(dt);
    }

    if (game.input.justPressed.has('KeyR')) {
      this.replay(game);
      return;
    }

    if (game.input.wasCarnetPressed()) {
      game.carnet.toggle();
      return;
    }
    if (game.carnet.open) {
      game.carnet.update(game.input);
      game.touchUI.updateVisualState('paused', game.player);
      return;
    }

    const nearBasin = this.isPlayerNearBasin(game.player);
    if (
      !this.sourceRestored &&
      nearBasin &&
      (game.input.justPressed.has('Enter') || game.input.justPressed.has('KeyF'))
    ) {
      this.openPuzzle(game);
      return;
    }

    game.player.update(dt, game.input, game);
    game.particles.update(dt);
    game.camera.x = 0;
    game.camera.y = 0;
    game.touchUI.updateVisualState('playing', game.player);
  }

  renderWorld(ctx, game) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Fond Tableau 12 (11-grotte-source-sec.png avant réparation -> 11-grotte-source.png après)
    if (!this.sourceRestored && this.dryBgImage && this.dryBgLoaded) {
      ctx.drawImage(this.dryBgImage, 0, 0, VIEW_W, VIEW_H);
    } else if (this.bgImage && this.bgLoaded) {
      ctx.drawImage(this.bgImage, 0, 0, VIEW_W, VIEW_H);
    } else {
      ctx.fillStyle = '#2d3b32';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // 2. Effet eau sur le bassin octogonal, rigoles & cascade droite
    const pulse = 0.65 + Math.sin(this.animTime * 4.5) * 0.35;
    if (this.sourceRestored) {
      // Halo aquatique brillant autour du bassin octogonal
      const grad = ctx.createRadialGradient(204, 206, 4, 204, 206, 42);
      grad.addColorStop(0, `rgba(129, 212, 250, ${(0.55 * pulse).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(41, 182, 246, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(160, 162, 88, 86);

      // Jet vif du tuyau + écume du bassin
      ctx.fillStyle = '#4fc3f7';
      ctx.fillRect(204, 178, 5, 28);
      ctx.fillStyle = '#e1f5fe';
      ctx.fillRect(206, 179 + (Math.floor(this.animTime * 22) % 6), 2, 20);
      ctx.fillRect(194, 204, 24, 3);

      // Courant lumineux dans les rigoles du sol vers la droite
      const wave = Math.floor(this.animTime * 36) % 28;
      ctx.fillStyle = 'rgba(129, 212, 250, 0.72)';
      for (let rx = 226 + wave; rx < 410; rx += 28) {
        ctx.fillRect(rx, 224, 10, 2);
      }

      // Cascade droite jaillissante + écume
      ctx.fillStyle = 'rgba(79, 195, 247, 0.75)';
      ctx.fillRect(446, 174, 12, 54);
      ctx.fillStyle = '#e1f5fe';
      ctx.fillRect(448, 174 + (Math.floor(this.animTime * 30) % 10), 4, 42);
      ctx.fillRect(442, 224, 22, 4);

      for (const d of this.waterDrops) {
        ctx.fillStyle = '#e1f5fe';
        ctx.fillRect(Math.round(d.x), Math.round(d.y), 2, 3);
      }

      // Flèche GO! -> vers l'escalier de la falaise (Tableau 12)
      if (Math.floor(this.animTime * 3) % 2 === 0) {
        ctx.fillStyle = 'rgba(12, 28, 34, 0.84)';
        ctx.fillRect(410, 134, 62, 22);
        ctx.strokeStyle = '#69f0ae';
        ctx.strokeRect(410.5, 134.5, 61, 21);
        ctx.fillStyle = '#69f0ae';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('GO! ->', 441, 148);
      }
    } else {
      // Avant résolution : petit repère cyan/doré pulsant sur le bassin octogonal
      ctx.strokeStyle = `rgba(129, 212, 250, ${(0.5 + 0.4 * pulse).toFixed(2)})`;
      ctx.strokeRect(184.5, 196.5, 42, 18);
    }

    // 3. Ombre de contact sous le chat + rendu du chat actif
    const p = game.player;
    const shadowW = Math.max(12, Math.round(p.w * 0.72));
    ctx.fillStyle = 'rgba(18, 14, 12, 0.42)';
    ctx.beginPath();
    ctx.ellipse(
      Math.round(p.x + p.w / 2),
      game.level.groundY + 1,
      shadowW / 2,
      3.5,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    p.render(ctx, game.assets);
    game.particles.render(ctx);

    for (const sp of this.splashSparks) {
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
    }

    // 4. Invite contextuelle devant le bassin
    if (!this.sourceRestored && !this.modal.isOpen() && this.isPlayerNearBasin(p)) {
      const bobY = Math.round(Math.sin(this.animTime * 5) * 2);
      const pz = this.promptZone;
      ctx.fillStyle = 'rgba(14, 24, 30, 0.9)';
      ctx.fillRect(pz.x, pz.y + bobY, pz.w, pz.h);
      ctx.strokeStyle = '#4fc3f7';
      ctx.strokeRect(pz.x + 0.5, pz.y + bobY + 0.5, pz.w - 1, pz.h - 1);
      ctx.fillStyle = '#e1f5fe';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('[ENTRÉE / CLIC] RÉTABLIR LA SOURCE', pz.x + pz.w / 2, pz.y + bobY + 12);
    }

    if (this.restoreFlashTimer > 0) {
      const a = Math.min(0.42, this.restoreFlashTimer * 0.3);
      ctx.fillStyle = `rgba(179, 229, 252, ${a.toFixed(2)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    ctx.restore();
  }

  renderHud(ctx, game) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Bandeau titre discret haut-gauche + chat actif
    const cfg = game.player.getActiveConfig();
    ctx.fillStyle = 'rgba(16, 20, 22, 0.84)';
    ctx.fillRect(6, 6, 174, 24);
    ctx.strokeStyle = '#4fc3f7';
    ctx.strokeRect(6.5, 6.5, 173, 23);

    ctx.fillStyle = '#81d4fa';
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('MONT SAINTE-ODILE • TAB 11', 12, 16);
    ctx.fillStyle = '#d7ccc8';
    ctx.font = 'bold 6px monospace';
    ctx.fillText(
      `${cfg.name.toUpperCase()} • [1/2/3] SWITCH • SOURCE 683 M`,
      12,
      25
    );

    // 2. Jauge SOURCE DE SAINTE-ODILE (50 % -> 100 %)
    const gx = 188;
    const gy = 6;
    const gw = 152;
    const gh = 24;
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
    ctx.textAlign = 'left';
    ctx.fillText(`SOURCE SAINTE-ODILE ${Math.round(this.sourceGauge)}%`, gx + 22, gy + 13);

    const bx = gx + 22;
    const by = gy + 16;
    const bw = gw - 28;
    const bh = 5;
    ctx.fillStyle = '#0d1b24';
    ctx.fillRect(bx, by, bw, bh);
    const fillW = Math.round((bw * Math.max(0, Math.min(100, this.sourceGauge))) / 100);
    ctx.fillStyle = this.sourceRestored ? '#00e676' : '#29b6f6';
    ctx.fillRect(bx, by, fillW, bh);
    ctx.fillStyle = '#e1f5fe';
    ctx.fillRect(bx, by, fillW, 2);

    // 3. Bouton discret REJOUER [R]
    const rb = this.replayBtn;
    ctx.fillStyle = 'rgba(20, 26, 30, 0.85)';
    ctx.fillRect(rb.x, rb.y, rb.w, rb.h);
    ctx.strokeStyle = '#90a4ae';
    ctx.strokeRect(rb.x + 0.5, rb.y + 0.5, rb.w - 1, rb.h - 1);
    ctx.fillStyle = '#e1f5fe';
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('REJOUER [R]', rb.x + rb.w / 2, rb.y + 10);

    // 4. Toast bas d'écran
    if (this.toast && !this.modal.isOpen()) {
      const alpha = Math.min(1, this.toast.timer / 0.45);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(12, 22, 28, 0.88)';
      ctx.fillRect(42, VIEW_H - 22, VIEW_W - 84, 16);
      ctx.strokeStyle = this.sourceRestored ? '#69f0ae' : '#4fc3f7';
      ctx.strokeRect(42.5, VIEW_H - 21.5, VIEW_W - 85, 15);
      ctx.fillStyle = this.sourceRestored ? '#b9f6ca' : '#e1f5fe';
      ctx.font = 'bold 6.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.toast.text, VIEW_W / 2, VIEW_H - 11);
      ctx.globalAlpha = 1;
    }

    // 5. Tablette Pipe Dream (si ouverte ou en fondu sortant)
    if (this.modal.isOpen()) {
      this.modal.render(ctx, game.assets);
    } else if (this.modal.isFadingOut()) {
      this.modal.renderClosingFade(ctx, game.assets);
    }

    ctx.restore();
  }

  getSnapshot() {
    return {
      active: this.active,
      sceneId: this.sceneCfg.id,
      sourceRestored: this.sourceRestored,
      sourceGauge: Math.round(this.sourceGauge),
      sourceGaugeTarget: this.sourceGaugeTarget,
      modalOpen: this.modal.isOpen(),
      puzzle: this.modal.puzzle.getSnapshot(),
    };
  }
}
