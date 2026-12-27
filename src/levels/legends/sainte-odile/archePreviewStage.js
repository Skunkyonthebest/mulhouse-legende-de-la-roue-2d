// Scène d'aperçu jouable du Tableau 08 (« Arche du Mur païen », ?debug=arche)
// Permet au chat actif d'explorer 08-arche-glyphes.png, d'ouvrir la tablette Mastermind
// (Sceau des 4 glyphes) et d'observer l'illumination des dalles + jauge Source 25 % -> 50 %.
// Ne modifie ni Mulhouse Acte 1A, ni physics.js / catController.js / animator.js.

import { VIEW_W, VIEW_H } from '../../../core/camera2d.js';
import manifest from './manifest.json' with { type: 'json' };
import { MastermindArcheModal, drawArchGlyphIcon } from './mastermindArche.js';

export const ARCH_SCENE_ID = '08-arche-glyphes';
export const ARCH_STAGE_MODE = 'SAINTE_ODILE_ARCH_PREVIEW';

function hitRect(x, y, r) {
  return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export class ArchePreviewStage {
  constructor() {
    this.sceneCfg = manifest.scenes.find((s) => s.id === ARCH_SCENE_ID) || manifest.scenes[7];
    const puzzleCfg = this.sceneCfg?.puzzle || {};
    this.modal = new MastermindArcheModal({
      slots: puzzleCfg.slots || 4,
      symbols: puzzleCfg.symbols,
      poeHintAfterTries: puzzleCfg.poeHintAfterTries ?? 3,
    });

    this.active = false;
    this.bgImage = null;
    this.bgLoaded = false;
    this.animTime = 0;

    // Jauge Source de Sainte-Odile (25 % après la vanne forestière -> 50 % après l'Arche)
    this.sourceGauge = 25;
    this.sourceGaugeTarget = 25;
    this.archUnlocked = false;
    this.unlockFlashTimer = 0;
    this.toast = null;

    // Zones interactives en espace 480x270
    this.archClickZone = { x: 184, y: 122, w: 112, h: 120 };
    this.promptZone = { x: 150, y: 102, w: 180, h: 20 };
    this.replayBtn = { x: 392, y: 26, w: 80, h: 16 };

    // Particules ambiantes légères (pollen doré des Vosges + étincelles victoire)
    this.ambientMotes = Array.from({ length: 12 }, (_, i) => ({
      x: (i * 41 + 19) % VIEW_W,
      y: 36 + ((i * 29) % 184),
      speedY: 4 + (i % 4) * 1.6,
      phase: i * 0.7,
    }));
    this.victorySparks = [];
  }

  _ensureBackdropLoaded() {
    if (this.bgImage || typeof Image === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      this.bgLoaded = img.naturalWidth > 0;
    };
    img.src = `./${manifest.basePath}/${this.sceneCfg.file}`;
    this.bgImage = img;
  }

  /**
   * Construit un objet niveau minimal compatible avec physics.js / catController.js (zéro modif core).
   */
  createPreviewLevel() {
    const platforms = (this.sceneCfg.platforms || []).map((p) => ({
      x: p.offsetX,
      y: p.y,
      w: p.w,
      h: p.h,
      style: p.style || 'stone',
    }));
    return {
      id: 'sainte-odile-arche-preview',
      name: 'Mont Sainte-Odile — Arche du Mur païen',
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

  enter(game, { autoOpen = false, secret = null } = {}) {
    this._ensureBackdropLoaded();
    this.active = true;
    this.animTime = 0;
    this.archUnlocked = false;
    this.sourceGauge = 25;
    this.sourceGaugeTarget = 25;
    this.unlockFlashTimer = 0;
    this.victorySparks = [];
    this.modal.resetPuzzle(secret ? { secret } : {});
    this.modal.close(false);

    // Installe le décor Tableau 08 comme niveau actif sans toucher à Acte 1A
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

    // Positionne le chat sur l'approche gauche devant l'Arche
    game.player.x = 122;
    game.player.y = game.level.groundY - game.player.h;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.facing = 1;
    game.player.onGround = true;

    // Verrouille la caméra exactement sur le cadre 480x270 du Tableau 08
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

    game.mode = ARCH_STAGE_MODE;
    this.showToast("APPROCHE DE L'ARCHE ET APPUIE SUR [ENTRÉE] OU CLIQUE", 4.5);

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

  isPlayerNearArch(player) {
    if (!player) return false;
    const cx = player.x + player.w / 2;
    return cx >= 145 && cx <= 335;
  }

  openPuzzle(game) {
    if (!this.active || this.archUnlocked || this.modal.isOpen()) return false;
    this.modal.open({
      onSolved: () => this._handlePuzzleSolved(game),
      onClose: () => {},
    });
    return true;
  }

  _handlePuzzleSolved(game) {
    this.archUnlocked = true;
    this.sourceGaugeTarget = 50;
    this.unlockFlashTimer = 1.4;
    this.showToast('★ ARCHE OUVERTE • SOURCE DE SAINTE-ODILE 50 % ★', 5.0);
    if (game?.carnet?.unlock) {
      game.carnet.unlock('source-sainte-odile');
    }
    this.victorySparks = Array.from({ length: 24 }, (_, i) => ({
      x: 204 + (i * 3.1) % 72,
      y: 230 - (i % 5) * 6,
      vx: ((i % 7) - 3) * 10,
      vy: -28 - (i % 6) * 9,
      life: 1.4 + (i % 4) * 0.3,
      color: i % 3 === 0 ? '#69f0ae' : i % 3 === 1 ? '#ffdf80' : '#80deea',
    }));
  }

  replay(game) {
    if (!this.active) return;
    this.archUnlocked = false;
    this.sourceGauge = 25;
    this.sourceGaugeTarget = 25;
    this.unlockFlashTimer = 0;
    this.victorySparks = [];
    this.modal.resetPuzzle();
    this.modal.close(false);
    if (game?.player) {
      game.player.x = 122;
      game.player.y = game.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.facing = 1;
    }
    this.showToast("NOUVELLE COMBINAISON TIRÉE — EXAMINE L'ARCHE !", 3.2);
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
    if (!this.archUnlocked && (hitRect(ux, uy, this.archClickZone) || hitRect(ux, uy, this.promptZone))) {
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

    if (this.unlockFlashTimer > 0) {
      this.unlockFlashTimer = Math.max(0, this.unlockFlashTimer - dt);
    }

    // Progression fluide de la jauge Source de Sainte-Odile
    if (this.sourceGauge < this.sourceGaugeTarget) {
      this.sourceGauge = Math.min(this.sourceGaugeTarget, this.sourceGauge + dt * 28);
    }

    // Mise à jour des particules ambiantes et étincelles
    for (const m of this.ambientMotes) {
      m.y -= m.speedY * dt;
      m.x += Math.sin(this.animTime * 1.4 + m.phase) * 4 * dt;
      if (m.y < 18) {
        m.y = 228;
        m.x = (m.x + 73) % VIEW_W;
      }
    }
    for (let i = this.victorySparks.length - 1; i >= 0; i--) {
      const sp = this.victorySparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 18 * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.victorySparks.splice(i, 1);
    }

    // Tablette Mastermind ouverte : met en pause le déplacement du chat et purge les switchs 1/2/3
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

    // Raccourci Rejouer [R]
    if (game.input.justPressed.has('KeyR')) {
      this.replay(game);
      return;
    }

    // Carnet de Mulhouse [P]
    if (game.input.wasCarnetPressed()) {
      game.carnet.toggle();
      return;
    }
    if (game.carnet.open) {
      game.carnet.update(game.input);
      game.touchUI.updateVisualState('paused', game.player);
      return;
    }

    // Ouverture de la tablette par Entrée / F devant l'Arche
    const nearArch = this.isPlayerNearArch(game.player);
    if (
      !this.archUnlocked &&
      nearArch &&
      (game.input.justPressed.has('Enter') || game.input.justPressed.has('KeyF'))
    ) {
      this.openPuzzle(game);
      return;
    }

    // Déplacement normal du trio sur le Tableau 08 (zéro modification du contrôleur joueur)
    game.player.update(dt, game.input, game);
    game.particles.update(dt);
    game.camera.x = 0;
    game.camera.y = 0;
    game.touchUI.updateVisualState('playing', game.player);
  }

  renderWorld(ctx, game) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Fond Tableau 08 (08-arche-glyphes.png)
    if (this.bgImage && this.bgLoaded) {
      ctx.drawImage(this.bgImage, 0, 0, VIEW_W, VIEW_H);
    } else {
      ctx.fillStyle = '#3a4a3a';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // 2. Effet sur l'Arche et les 4 dalles gravées au sol
    const pulse = 0.65 + Math.sin(this.animTime * 4.2) * 0.35;
    if (this.archUnlocked) {
      // Halo doré d'ouverture sous l'Arche
      const grad = ctx.createRadialGradient(240, 186, 6, 240, 186, 54);
      grad.addColorStop(0, `rgba(255, 245, 157, ${(0.52 * pulse).toFixed(2)})`);
      grad.addColorStop(0.55, `rgba(105, 240, 174, ${(0.28 * pulse).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(105, 240, 174, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(184, 128, 112, 112);

      // 4 dalles au sol illuminées avec les 4 glyphes de la solution
      const secret = this.modal.puzzle.secret;
      for (let i = 0; i < secret.length; i++) {
        const dx = 212 + i * 15;
        const dy = 233;
        ctx.fillStyle = `rgba(105, 240, 174, ${(0.45 + 0.3 * pulse).toFixed(2)})`;
        ctx.fillRect(dx - 6, dy - 4, 12, 8);
        ctx.strokeStyle = '#fff59d';
        ctx.strokeRect(dx - 5.5, dy - 3.5, 11, 7);
        drawArchGlyphIcon(ctx, secret[i], dx, dy, 0.42, 0.95);
      }

      // Flèche GO! -> vers la suite (Corniche / Aqueducs)
      if (Math.floor(this.animTime * 3) % 2 === 0) {
        ctx.fillStyle = 'rgba(16, 28, 18, 0.8)';
        ctx.fillRect(410, 148, 62, 22);
        ctx.strokeStyle = '#ffdf80';
        ctx.strokeRect(410.5, 148.5, 61, 21);
        ctx.fillStyle = '#ffdf80';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('GO! ->', 441, 162);
      }
    } else {
      // Sceau verrouillé : lueur discrète sur les 4 dalles au sol
      for (let i = 0; i < 4; i++) {
        const dx = 212 + i * 15;
        ctx.fillStyle = `rgba(255, 202, 40, ${(0.22 + 0.16 * pulse).toFixed(2)})`;
        ctx.fillRect(dx - 5, 231, 10, 6);
      }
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

    // 4. Pollen doré ambiant & étincelles de victoire
    for (const m of this.ambientMotes) {
      ctx.fillStyle = 'rgba(255, 241, 184, 0.55)';
      ctx.fillRect(Math.round(m.x), Math.round(m.y), 2, 2);
    }
    for (const sp of this.victorySparks) {
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
    }

    // 5. Invite contextuelle devant l'Arche
    if (!this.archUnlocked && !this.modal.isOpen() && this.isPlayerNearArch(p)) {
      const bobY = Math.round(Math.sin(this.animTime * 5) * 2);
      const pz = this.promptZone;
      ctx.fillStyle = 'rgba(24, 18, 14, 0.88)';
      ctx.fillRect(pz.x, pz.y + bobY, pz.w, pz.h);
      ctx.strokeStyle = '#ffdf80';
      ctx.strokeRect(pz.x + 0.5, pz.y + bobY + 0.5, pz.w - 1, pz.h - 1);
      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText("[ENTRÉE / CLIC] EXAMINER L'ARCHE", pz.x + pz.w / 2, pz.y + bobY + 12);
    }

    // Flash doré doux au déverrouillage
    if (this.unlockFlashTimer > 0) {
      const a = Math.min(0.45, this.unlockFlashTimer * 0.32);
      ctx.fillStyle = `rgba(255, 245, 180, ${a.toFixed(2)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    ctx.restore();
  }

  renderHud(ctx, game) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Bandeau titre discret haut-gauche + chat actif
    const cfg = game.player.getActiveConfig();
    ctx.fillStyle = 'rgba(18, 14, 12, 0.82)';
    ctx.fillRect(6, 6, 174, 24);
    ctx.strokeStyle = '#d4a359';
    ctx.strokeRect(6.5, 6.5, 173, 23);

    ctx.fillStyle = '#ffdf80';
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('MONT SAINTE-ODILE • TAB 08', 12, 16);
    ctx.fillStyle = '#d7ccc8';
    ctx.font = 'bold 6px monospace';
    ctx.fillText(
      `${cfg.name.toUpperCase()} • [1/2/3] SWITCH • ARCHE DU MUR PAÏEN`,
      12,
      25
    );

    // 2. Jauge SOURCE DE SAINTE-ODILE (fidèle au mockup)
    const gx = 188;
    const gy = 6;
    const gw = 148;
    const gh = 24;
    ctx.fillStyle = 'rgba(14, 22, 28, 0.86)';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = this.archUnlocked ? '#69f0ae' : '#4fc3f7';
    ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

    // Icône source / tuyau pixel art
    ctx.fillStyle = '#78909c';
    ctx.fillRect(gx + 5, gy + 6, 8, 5);
    ctx.fillStyle = '#4fc3f7';
    ctx.fillRect(gx + 11, gy + 11, 3, 7);
    ctx.fillStyle = '#b3e5fc';
    ctx.fillRect(gx + 8, gy + 17, 10, 3);

    ctx.fillStyle = '#e1f5fe';
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`SOURCE SAINTE-ODILE ${Math.round(this.sourceGauge)}%`, gx + 22, gy + 13);

    // Barre de remplissage
    const bx = gx + 22;
    const by = gy + 16;
    const bw = gw - 28;
    const bh = 5;
    ctx.fillStyle = '#0d1b24';
    ctx.fillRect(bx, by, bw, bh);
    const fillW = Math.round((bw * Math.max(0, Math.min(100, this.sourceGauge))) / 100);
    ctx.fillStyle = this.archUnlocked ? '#26c6da' : '#29b6f6';
    ctx.fillRect(bx, by, fillW, bh);
    ctx.fillStyle = '#b3e5fc';
    ctx.fillRect(bx, by, fillW, 2);

    // 3. Bouton discret REJOUER [R] (sous la barre d'outils haut-droite)
    const rb = this.replayBtn;
    ctx.fillStyle = 'rgba(30, 22, 18, 0.85)';
    ctx.fillRect(rb.x, rb.y, rb.w, rb.h);
    ctx.strokeStyle = '#bcaaa4';
    ctx.strokeRect(rb.x + 0.5, rb.y + 0.5, rb.w - 1, rb.h - 1);
    ctx.fillStyle = '#ffe0b2';
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('REJOUER [R]', rb.x + rb.w / 2, rb.y + 10);

    // 4. Toast bas d'écran
    if (this.toast && !this.modal.isOpen()) {
      const alpha = Math.min(1, this.toast.timer / 0.45);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(18, 14, 12, 0.88)';
      ctx.fillRect(46, VIEW_H - 22, VIEW_W - 92, 16);
      ctx.strokeStyle = this.archUnlocked ? '#69f0ae' : '#ffdf80';
      ctx.strokeRect(46.5, VIEW_H - 21.5, VIEW_W - 93, 15);
      ctx.fillStyle = this.archUnlocked ? '#b9f6ca' : '#fff59d';
      ctx.font = 'bold 6.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.toast.text, VIEW_W / 2, VIEW_H - 11);
      ctx.globalAlpha = 1;
    }

    // 5. Tablette Mastermind (si ouverte ou en fondu sortant)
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
      archUnlocked: this.archUnlocked,
      sourceGauge: Math.round(this.sourceGauge),
      sourceGaugeTarget: this.sourceGaugeTarget,
      modalOpen: this.modal.isOpen(),
      puzzle: this.modal.puzzle.getSnapshot(),
    };
  }
}
