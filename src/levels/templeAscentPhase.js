// Séquence de fin de Mulhouse (Acte 1A) en 3 temps continus :
// 1. Ancrage Hôtel de Ville & Place de la Réunion (TAB-10, Temple exclu du cadrage)
// 2. Transition vers le Temple Saint-Étienne (TAB-11, fontaine & manège animés + pause panoramique skippable)
// 3. Envol & montée avec Bob vers la Scène du Temps (TAB-12, vagues aériennes pré-positionnées & Boss au-dessus du Temps)

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import { Schnouki } from '../entities/schnouki.js';
import { AmiralCiboulo } from '../entities/bosses.js';
import { BobMount } from '../player/bobMount.js';

/**
 * Anime les détails vivants du décor TAB-11 :
 * - Fontaine du Hallebardier (jets d'eau scintillants + ondulations dans le bassin)
 * - Manège / Carrousel (guirlande lumineuse tournante + reflets dorés des chevaux)
 */
export function renderTempleAnimatedBackdrop(ctx, seg, animTime) {
  const anim = seg.animatedBackdrop;
  if (!anim) return;

  ctx.save();
  // 1. Fontaine du Hallebardier : jets paraboliques scintillants & vaguelettes
  if (anim.fountain) {
    const fx = Math.floor(seg.worldX + anim.fountain.x);
    const fy = Math.floor(anim.fountain.y);
    const basinW = anim.fountain.basinW || 62;
    const t = animTime;

    // Clapotis dans le bassin (traits turquoise/crème qui glissent)
    for (let i = 0; i < 6; i++) {
      const phase = (t * 22 + i * 11) % (basinW - 10);
      const rx = fx - Math.floor(basinW / 2) + 4 + Math.floor(phase);
      const ry = fy + (i % 2 === 0 ? 0 : 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(224, 247, 250, 0.72)' : 'rgba(128, 222, 234, 0.58)';
      ctx.fillRect(rx, ry, 5 + (i % 3), 1);
    }

    // Gouttelettes animées le long des 3 jets (gauche, centre, droite)
    for (let i = 0; i < 4; i++) {
      const p = (t * 2.2 + i * 0.25) % 1;
      const dropY = Math.floor(fy - 14 + p * p * 14);
      const leftX = Math.floor(fx - 3 - p * 20);
      const rightX = Math.floor(fx + 3 + p * 20);
      const midX = fx + (i % 2 === 0 ? -1 : 1);

      ctx.fillStyle = 'rgba(224, 247, 250, 0.85)';
      ctx.fillRect(leftX, dropY, 2, 2);
      ctx.fillRect(rightX, dropY, 2, 2);
      ctx.fillRect(midX, Math.floor(fy - 11 + p * 11), 2, 2);

      // Petite écume d'impact au point de chute
      if (p > 0.8) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillRect(fx - 23, fy, 4, 1);
        ctx.fillRect(fx + 19, fy, 4, 1);
        ctx.fillRect(fx - 2, fy + 1, 4, 1);
      }
    }
  }

  // 2. Manège / Carrousel : guirlande tournante + lueur chaude animée sur les chevaux
  if (anim.carousel) {
    const cx = Math.floor(seg.worldX + anim.carousel.x);
    const cy = Math.floor(anim.carousel.y);
    const halfW = Math.floor((anim.carousel.width || 86) / 2);
    const deckY = Math.floor(anim.carousel.deckY || 216);
    const t = animTime;

    // Halo crépusculaire doux pulsant autour du chapiteau
    const glowAlpha = 0.08 + Math.sin(t * 4.2) * 0.03;
    ctx.fillStyle = `rgba(255, 214, 120, ${glowAlpha.toFixed(3)})`;
    ctx.fillRect(cx - halfW + 4, cy + 4, halfW * 2 - 8, 28);

    // Guirlande d'ampoules chaudes tournantes sur la frise du chapiteau
    const bulbCount = 11;
    for (let i = 0; i < bulbCount; i++) {
      const ratio = i / (bulbCount - 1);
      const bx = Math.floor(cx - halfW + 3 + ratio * (halfW * 2 - 6));
      const lit = Math.floor(t * 6 + i) % 3 !== 0;
      ctx.fillStyle = lit ? '#fff59d' : '#ffab40';
      ctx.fillRect(bx, cy + 2, 2, 2);
      if (lit) {
        ctx.fillStyle = 'rgba(255, 245, 157, 0.45)';
        ctx.fillRect(bx - 1, cy + 1, 4, 4);
      }
    }

    // Chevaux / nacelles en mouvement rotatif discret dans l'ouverture du manège
    for (let h = 0; h < 4; h++) {
      const angle = t * 1.45 + (h * Math.PI) / 2;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      if (cosA < -0.15) continue; // Passe derrière le mât central
      const hx = Math.floor(cx + sinA * (halfW - 14));
      const bob = Math.floor(Math.sin(t * 4.5 + h * 1.7) * 2);
      const hy = deckY + bob;

      // Barre verticale dorée + silhouette lumineuse
      ctx.fillStyle = 'rgba(255, 224, 130, 0.7)';
      ctx.fillRect(hx, cy + 5, 1, 18);
      ctx.fillStyle = h % 2 === 0 ? '#fff3e0' : '#ffd54f';
      ctx.fillRect(hx - 3, hy - 3, 6, 4);
      ctx.fillStyle = '#c62828';
      ctx.fillRect(hx - 1, hy - 2, 2, 2);
    }
  }
  ctx.restore();
}

/**
 * Décor procédural 16-bit de TAB-12 : « Scène du Temps — Au-dessus du Temple Saint-Étienne ».
 * Ciel crépusculaire astral, flèches gothiques lointaines en contrebas, nuages dorés et grande Horloge/Roue du Temps.
 */
export function renderTimeSceneBackdrop(ctx, seg, animTime, ascentProgress = 1) {
  const x0 = Math.floor(seg.worldX);
  const w = seg.width || VIEW_W;
  const h = seg.height || VIEW_H;
  const t = animTime;
  const climbShift = Math.floor((1 - ascentProgress) * 48);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, 0, w, h);
  ctx.clip();

  // Ciel crépusculaire d'altitude (raccord chromatique doux avec le ciel de TAB-11)
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#160f33');
  sky.addColorStop(0.32, '#3a225c');
  sky.addColorStop(0.65, '#864269');
  sky.addColorStop(0.88, '#da8157');
  sky.addColorStop(1, '#312339');
  ctx.fillStyle = sky;
  ctx.fillRect(x0, 0, w, h);

  // Étoiles crépusculaires scintillantes en haut du ciel
  for (let i = 0; i < 24; i++) {
    const sx = x0 + ((i * 73 + 19) % (w - 8)) + 4;
    const sy = ((i * 41 + 11) % 98) + 6;
    const blink = Math.sin(t * 3 + i * 1.3) > 0.2;
    ctx.fillStyle = blink ? '#fff59d' : 'rgba(255, 224, 178, 0.45)';
    ctx.fillRect(sx, sy, blink ? 2 : 1, blink ? 2 : 1);
  }

  // Grande Horloge / Roue du Temps céleste au centre-droit (symbole de Mulhouse au-dessus du Temps)
  const clockX = x0 + 272;
  const clockY = 104 + Math.floor(climbShift * 0.45);
  const clockR = 66;

  ctx.save();
  ctx.translate(clockX, clockY);
  // Halo astral doré
  ctx.fillStyle = 'rgba(255, 202, 40, 0.08)';
  ctx.beginPath();
  ctx.arc(0, 0, clockR + 14, 0, Math.PI * 2);
  ctx.fill();

  // Anneau extérieur & rouages lents
  ctx.strokeStyle = 'rgba(255, 213, 79, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, clockR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 171, 64, 0.26)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, clockR - 12, 0, Math.PI * 2);
  ctx.stroke();

  // 8 aubes de la Roue de Mulhouse tournant lentement
  ctx.save();
  ctx.rotate(t * 0.14);
  ctx.strokeStyle = 'rgba(255, 202, 40, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
    ctx.lineTo(Math.cos(a) * clockR, Math.sin(a) * clockR);
    ctx.stroke();
  }
  ctx.restore();

  // 12 repères horaires pixelisés
  ctx.fillStyle = 'rgba(255, 245, 157, 0.55)';
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.fillRect(Math.floor(Math.cos(a) * (clockR - 6)) - 1, Math.floor(Math.sin(a) * (clockR - 6)) - 1, 3, 3);
  }

  // Aiguilles du Temps (rotation lente + pulsation)
  ctx.strokeStyle = 'rgba(255, 245, 157, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(t * 0.35 - 1.2) * 44, Math.sin(t * 0.35 - 1.2) * 44);
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(-t * 0.12 - 2.3) * 28, Math.sin(-t * 0.12 - 2.3) * 28);
  ctx.stroke();
  ctx.restore();

  // Bancs de nuages crépusculaires dérivants (plan moyen)
  const cloudDrift1 = Math.floor(t * 14) % w;
  ctx.fillStyle = 'rgba(247, 168, 124, 0.24)';
  for (let rep = -1; rep <= 1; rep++) {
    const ox = x0 + rep * w - cloudDrift1;
    const cy1 = 166 + climbShift;
    ctx.fillRect(ox + 18, cy1, 124, 8);
    ctx.fillRect(ox + 42, cy1 - 5, 76, 6);
    ctx.fillRect(ox + 210, cy1 + 14, 146, 9);
    ctx.fillRect(ox + 245, cy1 + 8, 82, 6);
    ctx.fillRect(ox + 380, cy1 - 2, 92, 7);
  }

  // Silhouette gothique des flèches du Temple Saint-Étienne & toits de Mulhouse loin en contrebas
  const spireBaseY = 238 + climbShift;
  ctx.fillStyle = '#251934';
  ctx.fillRect(x0, spireBaseY, w, h - spireBaseY + 20);
  const spires = [
    { ox: 74, top: 194, half: 10 },
    { ox: 122, top: 172, half: 14 },
    { ox: 170, top: 198, half: 9 },
    { ox: 342, top: 184, half: 12 },
    { ox: 386, top: 164, half: 15 },
    { ox: 432, top: 196, half: 10 },
  ];
  for (const sp of spires) {
    ctx.beginPath();
    ctx.moveTo(x0 + sp.ox, sp.top + climbShift);
    ctx.lineTo(x0 + sp.ox - sp.half, spireBaseY + 2);
    ctx.lineTo(x0 + sp.ox + sp.half, spireBaseY + 2);
    ctx.closePath();
    ctx.fill();
    // Petit reflet doré crépusculaire sur le flanc droit de la flèche
    ctx.fillStyle = 'rgba(245, 165, 110, 0.35)';
    ctx.fillRect(x0 + sp.ox, sp.top + climbShift, 2, spireBaseY - (sp.top + climbShift));
    ctx.fillStyle = '#251934';
  }

  // Nappe de nuages bas & brume lumineuse (délimite visuellement le bas de l'arène aérienne)
  const cloudDrift2 = Math.floor(t * 28) % w;
  ctx.fillStyle = 'rgba(255, 206, 152, 0.28)';
  for (let rep = -1; rep <= 1; rep++) {
    const ox = x0 + rep * w - cloudDrift2;
    ctx.fillRect(ox, 236, 160, 10);
    ctx.fillRect(ox + 190, 240, 180, 12);
    ctx.fillRect(ox + 380, 234, 120, 10);
  }
  ctx.fillStyle = 'rgba(42, 27, 56, 0.72)';
  ctx.fillRect(x0, 248, w, 24);

  ctx.restore();
}

export class FinaleAct1AController {
  constructor(level) {
    this.level = level;
    this.cfg = level.finaleSequence || null;
    this.reset();
  }

  reset() {
    this.phase = 'street'; // 'street' | 'hdv_anchor' | 'temple_crossing' | 'temple_panorama' | 'bob_ascent' | 'time_boss'
    this.animTime = 0;
    this.hdvEntered = false;
    this.templeThresholdCrossed = false;
    this.panoramaTriggered = false;
    this.panoramaTimer = 0;
    this.panoramaGrace = 0;
    this.ascentTriggered = false;
    this.ascentTimer = 0;
    this.ascentProgress = 0;
    this.ascentStart = { x: 0, y: 0, camX: 0 };
    this.timeBossSpawned = false;
    this.debugToast = { text: '', timer: 0 };
  }

  /** Indique si la pause panoramique ou l'envol sur Bob est actif */
  isBlockingGameplay() {
    return this.phase === 'temple_panorama' || this.phase === 'bob_ascent';
  }

  showDebugToast(text) {
    this.debugToast.text = text;
    this.debugToast.timer = 2.8;
  }

  /**
   * Met à jour les 3 temps continus de la séquence de fin.
   * Retourne `true` si la mise à jour standard du joueur/ennemis doit être suspendue (pause panoramique ou montée Bob).
   */
  update(dt, game) {
    this.animTime += dt;
    if (this.debugToast.timer > 0) {
      this.debugToast.timer = Math.max(0, this.debugToast.timer - dt);
    }
    if (!this.cfg) return false;

    const hdv = this.cfg.anchorHotelDeVille;
    const temple = this.cfg.transitionTemple;
    const bobCfg = this.cfg.ascentBobTimeBoss;
    const focus = game.bob && game.bob.mounted ? game.bob : game.player;

    // --- TEMPS 2 (actif) : Pause panoramique skippable sur TAB-11 (Fontaine & Manège) ---
    if (this.phase === 'temple_panorama') {
      this.panoramaTimer -= dt;
      this.panoramaGrace = Math.max(0, this.panoramaGrace - dt);

      // Glissement doux de la caméra vers le cadrage complet de TAB-11 (4800..5280)
      game.camera.x += (temple.lockX - game.camera.x) * Math.min(1, dt * 5.5);
      game.camera.minX = Math.max(game.camera.minX, Math.floor(game.camera.x));

      const skipRequested =
        this.panoramaGrace <= 0 &&
        (game.input.wasConfirmPressed() ||
          game.input.wasAttackPressed() ||
          game.input.wasJumpPressed() ||
          game.input.wasSuperPressed());

      if (this.panoramaTimer <= 0 || skipRequested) {
        this._finishTemplePanorama(game);
      }
      return true;
    }

    // --- TEMPS 3 (actif) : Envol & montée continue sur Bob vers TAB-12 (Scène du Temps) ---
    if (this.phase === 'bob_ascent') {
      const dur = bobCfg.ascentDuration || 1.35;
      this.ascentTimer = Math.max(0, this.ascentTimer - dt);
      const raw = 1 - this.ascentTimer / dur;
      // Courbe ease-in-out fluide
      this.ascentProgress = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;

      if (game.bob) {
        const targetBobX = bobCfg.spawnX;
        const targetBobY = bobCfg.bobMountY || 134;
        const arcLift = Math.sin(this.ascentProgress * Math.PI) * 34;
        game.bob.age += dt;
        game.bob.x = this.ascentStart.x + (targetBobX - this.ascentStart.x) * this.ascentProgress;
        game.bob.y = this.ascentStart.y + (targetBobY - this.ascentStart.y) * this.ascentProgress - arcLift;
        game.bob.facing = 1;

        // Synchroniser le chat actif sur la selle de Bob (sans toucher catController.js)
        game.player.x = game.bob.x + game.bob.w / 2 - game.player.w / 2;
        game.player.y = game.bob.y + 4;
        game.player.facing = 1;
        game.player.vx = 0;
        game.player.vy = 0;
      }

      // Glissement fluide de la caméra vers TAB-12 (5280..5760) sans coupure + micro-shake d'envol
      game.camera.x = this.ascentStart.camX + (bobCfg.lockX - this.ascentStart.camX) * this.ascentProgress;
      game.camera.minX = Math.max(game.camera.minX, Math.floor(game.camera.x));
      if (game.camera.shakeTime > 0) {
        game.camera.shakeTime = Math.max(0, game.camera.shakeTime - dt);
        const mag = game.camera.shakeMag * Math.min(1, game.camera.shakeTime / 0.25);
        game.camera.shakeOffsetX = (Math.random() * 2 - 1) * mag;
        game.camera.shakeOffsetY = (Math.random() * 2 - 1) * mag;
      } else {
        game.camera.shakeOffsetX = 0;
        game.camera.shakeOffsetY = 0;
      }

      // Particules d'envol sous les ailes de Bob
      if (Math.random() < 0.45 && game.bob) {
        game.particles.spawnHitSparks(
          game.bob.x + 12,
          game.bob.y + game.bob.h - 6,
          Math.random() > 0.4 ? '#ffca28' : '#ff7043',
          2
        );
      }

      if (this.ascentTimer <= 0) {
        this._arriveAtTimeBoss(game);
      }
      return true;
    }

    // --- Détection TEMPS 1 : Ancrage Hôtel de Ville & Place de la Réunion (TAB-10, sans le Temple) ---
    if (!this.hdvEntered && focus.x >= hdv.triggerX) {
      this.hdvEntered = true;
      this.phase = 'hdv_anchor';
      this.level.title = 'PLACE DE LA RÉUNION — HÔTEL DE VILLE';
      game.unlockPatrimoine('hotel_de_ville');
      game.flashInfo.setUrgentMessage(
        "PLACE DE LA RÉUNION : PROTÉGEZ L'HÔTEL DE VILLE !"
      );
    }

    // --- Détection TEMPS 2a : Franchissement du seuil à droite de l'Hôtel de Ville vers TAB-11 ---
    if (
      !this.templeThresholdCrossed &&
      !game.activeArena &&
      focus.x >= temple.thresholdX
    ) {
      this.templeThresholdCrossed = true;
      this.phase = 'temple_crossing';
      this.level.title = 'PLACE DE LA RÉUNION — VERS LE TEMPLE';
      game.unlockPatrimoine('fontaine_hallebardier');
      game.flashInfo.setUrgentMessage(
        'TRAVERSÉE VERS LE TEMPLE SAINT-ÉTIENNE : FONTAINE DU HALLEBARDIER & MANÈGE !'
      );
    }

    // --- Détection TEMPS 2b : Courte pause panoramique / alerte sur TAB-11 ---
    if (
      this.templeThresholdCrossed &&
      !this.panoramaTriggered &&
      !game.activeArena &&
      focus.x >= temple.panoramicTriggerX
    ) {
      this._startTemplePanorama(game);
      return true;
    }

    // --- Détection TEMPS 3 : Envol & montée avec Bob vers la Scène du Temps (TAB-12) ---
    if (
      !this.ascentTriggered &&
      !game.activeArena &&
      (focus.x >= bobCfg.ascentTriggerX ||
        (game.bob && game.bob.mounted && game.bob.x >= bobCfg.ascentTriggerX - 35))
    ) {
      this.startBobAscent(game);
      return true;
    }

    return false;
  }

  _startTemplePanorama(game) {
    const temple = this.cfg.transitionTemple;
    this.panoramaTriggered = true;
    this.phase = 'temple_panorama';
    this.panoramaTimer = temple.pauseDuration || 2.8;
    this.panoramaGrace = 0.25;
    game.unlockPatrimoine('temple_saint_etienne');
    game.audio.playGo();
    game.flashInfo.setUrgentMessage(
      'TEMPLE SAINT-ÉTIENNE EN VUE ! REJOIGNEZ BOB POUR L’ENVOL VERS LA SCÈNE DU TEMPS !'
    );
  }

  _finishTemplePanorama(game) {
    this.phase = 'temple_crossing';
    this.panoramaTimer = 0;
    game.audio.playGo();
    game.hud.triggerGoArrow(3.2);
    game.flashInfo.setUrgentMessage(
      'EN AVANT ! MONTEZ SUR BOB AU PIED DU TEMPLE POUR L’ASCENSION !'
    );
  }

  /**
   * Enchaîne directement sur l'état aérien déjà monté sur Bob (chat actif conservé),
   * lance l'ascension vers TAB-12 et pré-positionne les vagues aériennes + le Boss du Temps.
   */
  startBobAscent(game) {
    const bobCfg = this.cfg.ascentBobTimeBoss;
    this.ascentTriggered = true;
    this.templeThresholdCrossed = true;
    this.panoramaTriggered = true;
    this.phase = 'bob_ascent';
    this.ascentTimer = bobCfg.ascentDuration || 1.35;
    this.ascentProgress = 0;

    // Assure que Bob existe et passe directement en état monté avec le chat actif (Skunk, Poppy ou Coco)
    if (!game.bob) {
      game.bob = new BobMount(bobCfg.ascentTriggerX - 10, this.level.groundY - 46);
    }
    if (!game.bob.mounted) {
      game.bob.x = Math.max(game.player.x - 10, bobCfg.ascentTriggerX - 24);
      game.bob.y = Math.min(game.player.y - 8, this.level.groundY - game.bob.h);
      game.bob.mount(game.player, game);
    }

    this.ascentStart = {
      x: game.bob.x,
      y: game.bob.y,
      camX: game.camera.x,
    };

    game.camera.unlock();
    game.camera.shake(2.6, 0.32);
    game.loop.triggerHitStop(0.04);
    game.particles.spawnShockwave(
      game.bob.x + game.bob.w / 2,
      game.bob.y + game.bob.h / 2,
      '#ffca28',
      68
    );
    game.flashInfo.setUrgentMessage(
      'ENVOL SUR BOB ! ASCENSION AU-DESSUS DU TEMPLE VERS LA SCÈNE DU TEMPS !'
    );

    // Pré-positionne les vagues d'ennemis aériens + le Boss dans TAB-12 AVANT la fin de la montée
    this._spawnTimeSceneEncounter(game);
  }

  _spawnTimeSceneEncounter(game) {
    if (this.timeBossSpawned) return;
    this.timeBossSpawned = true;
    const bobCfg = this.cfg.ascentBobTimeBoss;
    const lockX = bobCfg.lockX;

    // Nettoie d'éventuels ennemis de rue lointains pour garder l'arène aérienne propre
    game.enemies = game.enemies.filter((e) => e.alive && e.x >= lockX - 40);

    // Vagues d'ennemis volants déjà en position dans la Scène du Temps
    const waves = bobCfg.aerialWaves || [];
    if (waves[0]) {
      for (const sp of waves[0]) {
        const flyer = new Schnouki(sp.type || 'volant', lockX + sp.offsetX, sp.y);
        flyer.arenaId = 'arena_boss_temps';
        game.enemies.push(flyer);
      }
    }

    // Boss « au-dessus du Temps » déjà en vol dans TAB-12
    const boss = new AmiralCiboulo(lockX, lockX + VIEW_W, this.level.groundY);
    boss.name = bobCfg.bossName || 'AMIRAL CIBOULO — MAÎTRE DU TEMPS';
    boss.isTimeBoss = true;
    boss.y = 48; // Déjà en position aérienne au-dessus du Temps
    boss.targetY = 48;
    boss.entering = false;
    game.boss = boss;
  }

  _arriveAtTimeBoss(game) {
    const bobCfg = this.cfg.ascentBobTimeBoss;
    this.phase = 'time_boss';
    this.ascentProgress = 1;
    this.level.title = 'SCÈNE DU TEMPS — AU-DESSUS DU TEMPLE';

    // Verrouille la caméra sur TAB-12 (5280..5760) et active l'arène du Boss
    game.camera.lockAt(bobCfg.lockX);
    game.camera.x = bobCfg.lockX;

    const bossArena = this.level.arenas.find((a) => a.isBossArena);
    if (bossArena) {
      bossArena.started = true;
      game.activeArena = bossArena;
    }

    game.audio.playBossAlert();
    game.camera.shake(3.4, 0.28);
    game.loop.triggerHitStop(0.05);
    game.particles.spawnBigBanner(
      bobCfg.lockX + VIEW_W / 2,
      86,
      'BOSS : AU-DESSUS DU TEMPS !',
      '#ffca28'
    );
    game.flashInfo.setUrgentMessage(
      'COMBAT AÉRIEN SUR BOB : VISEZ DANS TOUTES LES DIRECTIONS [HAUT/DIAGONALES + FEU / MÉTÉORE] !'
    );
  }

  /**
   * Raccourci debug direct vers chacun des 3 temps :
   * - 'hdv'    : (a) Hôtel de Ville & Place de la Réunion (TAB-10, sans le Temple)
   * - 'temple' : (b) Traversée Fontaine du Hallebardier & Manège (TAB-11 + pause panoramique)
   * - 'bob'    : (c) Envol sur Bob vers la Scène du Temps & Boss (TAB-12)
   */
  warpToStage(stageId, game) {
    if (!this.cfg) return false;
    const hdv = this.cfg.anchorHotelDeVille;
    const temple = this.cfg.transitionTemple;
    const bobCfg = this.cfg.ascentBobTimeBoss;

    // Nettoyage commun des entités temporaires sans recharger la page
    game.enemies = [];
    game.projectiles = [];
    game.enemyProjectiles = [];
    if (game.stormZones) game.stormZones = [];
    game.boss = null;
    game.activeArena = null;
    game.carnet.open = false;
    this.reset();

    // Marque les arènes antérieures comme terminées selon l'étape ciblée
    for (const arena of this.level.arenas) {
      arena.started = false;
      arena.cleared = false;
      arena.waveIndex = 0;
    }

    if (stageId === 'hdv') {
      for (const arena of this.level.arenas) {
        if (arena.lockX < hdv.lockX) {
          arena.started = true;
          arena.cleared = true;
        }
      }
      // Replace Bob au pied du Temple (TAB-11) pour préserver le cheminement à pied sur TAB-10
      game.bob = new BobMount(bobCfg.ascentTriggerX - 15, this.level.groundY - 46);
      game.player.x = hdv.spawnX;
      game.player.y = this.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.facing = 1;

      game.camera.unlock();
      game.camera.minX = hdv.lockX;
      game.camera.x = hdv.lockX;
      game.camera.lockAt(hdv.lockX);

      this.hdvEntered = true;
      this.phase = 'hdv_anchor';
      this.level.title = 'PLACE DE LA RÉUNION — HÔTEL DE VILLE';

      // Active l'arène d'ancrage Hôtel de Ville (cadrage strict TAB-10 sans le Temple)
      const hdvArena = this.level.arenas.find((a) => a.id === 'arena_hotel_de_ville');
      if (hdvArena) {
        hdvArena.started = true;
        game.activeArena = hdvArena;
        game._spawnArenaWave(hdvArena);
      }
      game.flashInfo.setUrgentMessage(
        "DEBUG [7] : ANCRAGE HÔTEL DE VILLE (TEMPLE HORS CHAMP) — ÉLIMINEZ LA GARDE PUIS FILEZ À DROITE !"
      );
      this.showDebugToast('DEBUG [7] HÔTEL DE VILLE (TAB-10)');
      return true;
    }

    if (stageId === 'temple') {
      for (const arena of this.level.arenas) {
        if (arena.lockX <= hdv.lockX) {
          arena.started = true;
          arena.cleared = true;
        }
      }
      game.bob = new BobMount(bobCfg.ascentTriggerX - 15, this.level.groundY - 46);
      game.player.x = temple.spawnX;
      game.player.y = this.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.facing = 1;

      game.camera.unlock();
      game.camera.minX = temple.lockX;
      game.camera.x = temple.lockX;

      this.hdvEntered = true;
      this.templeThresholdCrossed = true;
      this.level.title = 'PLACE DE LA RÉUNION — VERS LE TEMPLE';
      this._startTemplePanorama(game);
      this.showDebugToast('DEBUG [8] FONTAINE & MANÈGE (TAB-11)');
      return true;
    }

    if (stageId === 'bob') {
      for (const arena of this.level.arenas) {
        if (!arena.isBossArena) {
          arena.started = true;
          arena.cleared = true;
        }
      }
      game.bob = new BobMount(bobCfg.ascentTriggerX - 15, this.level.groundY - 46);
      game.player.x = bobCfg.ascentTriggerX;
      game.player.y = this.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.facing = 1;

      game.camera.unlock();
      game.camera.minX = temple.lockX;
      game.camera.x = temple.lockX;

      this.hdvEntered = true;
      this.templeThresholdCrossed = true;
      this.panoramaTriggered = true;
      this.startBobAscent(game);
      this.showDebugToast('DEBUG [9] ENVOL BOB — BOSS DU TEMPS (TAB-12)');
      return true;
    }

    return false;
  }

  /**
   * Overlays légers (pause panoramique skippable, lignes de vitesse d'ascension Bob, badge debug).
   */
  renderOverlay(ctx, game) {
    const vw = game.viewW || VIEW_W;
    const vh = game.viewH || VIEW_H;

    // 1. Pause panoramique sur TAB-11 (Fontaine du Hallebardier & Manège)
    if (this.phase === 'temple_panorama' && this.cfg?.transitionTemple) {
      const temple = this.cfg.transitionTemple;
      ctx.save();
      // Barres cinéma légères (n'écrasent pas le HUD supérieur ni Flash Info)
      ctx.fillStyle = 'rgba(12, 8, 24, 0.78)';
      ctx.fillRect(0, 0, vw, 12);
      ctx.fillRect(0, vh - 26, vw, 12);

      // Cartouche panoramique centré en haut-milieu
      const boxW = Math.min(vw - 24, 340);
      const boxH = 44;
      const bx = Math.floor((vw - boxW) / 2);
      const by = Math.floor(vh * 0.22);

      ctx.fillStyle = 'rgba(18, 12, 34, 0.86)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

      ctx.textAlign = 'center';
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#ffca28';
      ctx.fillText(temple.headline, Math.floor(vw / 2), by + 13);

      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#fff3e0';
      ctx.fillText(temple.subtitle, Math.floor(vw / 2), by + 25);

      if (Math.floor(this.animTime * 4) % 2 === 0) {
        ctx.fillStyle = '#80deea';
        ctx.fillText('[ENTRÉE / ESPACE / TAP] PASSER', Math.floor(vw / 2), by + 37);
      }
      ctx.restore();
    }

    // 2. Effet d'ascension dynamique pendant l'envol sur Bob
    if (this.phase === 'bob_ascent') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.42)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 14; i++) {
        const lx = Math.floor(((i * 59 + this.animTime * 220) % (vw + 40)) - 20);
        const ly = Math.floor(((i * 37 + this.animTime * 340) % (vh + 40)) - 20);
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx - 14, ly + 22);
        ctx.stroke();
      }

      const bannerY = Math.floor(vh * 0.2);
      ctx.fillStyle = 'rgba(18, 10, 28, 0.78)';
      ctx.fillRect(0, bannerY, vw, 20);
      ctx.fillStyle = '#ff7043';
      ctx.fillRect(0, bannerY, vw, 1);
      ctx.fillRect(0, bannerY + 19, vw, 1);
      ctx.textAlign = 'center';
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#fff59d';
      ctx.fillText('ENVOL SUR BOB — VERS LA SCÈNE DU TEMPS !', Math.floor(vw / 2), bannerY + 13);
      ctx.restore();
    }

    // 3. Badge discret lors d'un saut debug (7 / 8 / 9 ou F7 / F8 / F9)
    if (this.debugToast.timer > 0 && this.debugToast.text) {
      ctx.save();
      const pad = 6;
      ctx.font = 'bold 7px monospace';
      const tw = Math.ceil(ctx.measureText(this.debugToast.text).width) + pad * 2;
      const ty = game.isMobileView ? 68 : vh - 30;
      ctx.fillStyle = 'rgba(14, 18, 34, 0.88)';
      ctx.fillRect(6, ty, tw, 13);
      ctx.strokeStyle = '#80deea';
      ctx.lineWidth = 1;
      ctx.strokeRect(6.5, ty + 0.5, tw - 1, 12);
      ctx.fillStyle = '#80deea';
      ctx.textAlign = 'left';
      ctx.fillText(this.debugToast.text, 6 + pad, ty + 9);
      ctx.restore();
    }
  }
}
