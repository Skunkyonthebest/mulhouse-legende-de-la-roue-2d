// Les 3 Super Attaques radicalement distinctes du trio :
// 1. SKUNK : BAWAAAWWW ! — déflagration sonore qui éjecte, efface TOUS les tirs ennemis et active 3 s d'armure dorée
// 2. POPPY : ORAGE DE MULHOUSE — dôme / nuage d'orage persistant 4 s qui foudroie et paralyse (même si on switche de chat !)
// 3. COCO  : QUART D'HEURE DE FOLIE — 4 s de vitesse ninja + 2 clones ombres qui répliquent toutes ses attaques

export class StormZone {
  constructor(x, y, { duration = 4.0, radius = 135, damage = 24, ownerId = 'poppy' } = {}) {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.duration = duration;
    this.life = duration;
    this.damage = damage;
    this.ownerId = ownerId;
    this.tickTimer = 0.05; // Frappe quasi immédiate à l'invocation
    this.boltFlash = 0;
    this.lastBolts = [];
    this.alive = true;
  }

  update(dt, game) {
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
      return;
    }
    if (this.boltFlash > 0) this.boltFlash -= dt;

    // Détruire les projectiles ennemis qui traversent le dôme d'orage
    for (const ep of game.enemyProjectiles || []) {
      if (!ep.alive) continue;
      if (Math.abs(ep.x + ep.w / 2 - this.x) <= this.radius) {
        ep.alive = false;
        game.particles?.spawnHitSparks(ep.x + 4, ep.y + 4, '#4fc3f7', 4);
      }
    }

    this.tickTimer -= dt;
    if (this.tickTimer > 0) return;
    this.tickTimer = 0.42;
    this.boltFlash = 0.16;
    this.lastBolts = [];

    const targets = [];
    for (const e of game.enemies || []) {
      if (!e.alive || e.transformed) continue;
      const ex = e.x + e.w / 2;
      if (Math.abs(ex - this.x) <= this.radius) {
        targets.push(e);
      }
    }
    // Frapper jusqu'à 3 ennemis par éclair
    targets.sort((a, b) => Math.abs(a.x - this.x) - Math.abs(b.x - this.x));
    const struck = targets.slice(0, 3);

    for (const enemy of struck) {
      const tx = enemy.x + enemy.w / 2;
      const ty = enemy.y + enemy.h * 0.4;
      this.lastBolts.push({ x1: this.x + (Math.random() * 44 - 22), y1: this.y + 10, x2: tx, y2: ty });
      enemy.takeDamage(this.damage, Math.sign(tx - this.x || 1) * 90, -85, game, {
        ignoreShield: true,
        stunDuration: 0.65,
      });
      game.particles?.spawnLightningTrail(this.x, this.y + 12, tx, ty);
      game.particles?.spawnHitSparks(tx, ty, '#80deea', 5);
    }

    // Frapper aussi le Boss s'il survole la zone d'orage
    if (game.boss && game.boss.alive && !game.boss.dying) {
      const bx = game.boss.x + game.boss.w / 2;
      const by = game.boss.y + game.boss.h / 2;
      if (Math.abs(bx - this.x) <= this.radius + 35) {
        this.lastBolts.push({ x1: this.x, y1: this.y + 8, x2: bx, y2: by });
        game.boss.takeDamage(Math.round(this.damage * 0.85), game);
        game.particles?.spawnLightningTrail(this.x, this.y + 10, bx, by);
      }
    }

    // Casser les pylônes-boucliers dans le dôme
    for (const d of game.destructibles || []) {
      if (d.alive && Math.abs(d.x + d.w / 2 - this.x) <= this.radius) {
        d.takeDamage(this.damage, game);
      }
    }

    if (struck.length > 0) {
      game.audio?.playHit?.();
    }
  }

  render(ctx, groundY = 232) {
    if (!this.alive) return;
    const alpha = Math.min(1, this.life * 2.2);
    const cx = Math.floor(this.x);
    const cy = Math.floor(this.y);
    const now = typeof performance !== 'undefined' ? performance.now() : 0;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Dôme électrique translucide couvrant la zone au sol
    const grad = ctx.createLinearGradient(0, cy, 0, groundY);
    grad.addColorStop(0, 'rgba(79, 195, 247, 0.28)');
    grad.addColorStop(1, 'rgba(79, 195, 247, 0.05)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - this.radius, cy + 8, this.radius * 2, Math.max(20, groundY - cy - 8));

    // Bordures crépitantes du dôme
    ctx.strokeStyle = this.boltFlash > 0 ? '#ffffff' : 'rgba(128, 222, 234, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - this.radius, cy + 12);
    ctx.lineTo(cx - this.radius, groundY);
    ctx.moveTo(cx + this.radius, cy + 12);
    ctx.lineTo(cx + this.radius, groundY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Nuage d'orage pixel-art en haut de la zone
    const bob = Math.sin(now * 0.01) * 2;
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.arc(cx - 26, cy + bob, 14, 0, Math.PI * 2);
    ctx.arc(cx, cy - 5 + bob, 18, 0, Math.PI * 2);
    ctx.arc(cx + 26, cy + bob, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#80deea';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Éclairs actifs
    if (this.boltFlash > 0) {
      for (const b of this.lastBolts) {
        const mx = (b.x1 + b.x2) / 2 + (Math.random() * 14 - 7);
        const my = (b.y1 + b.y2) / 2;
        ctx.strokeStyle = '#4fc3f7';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(mx, my);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(mx, my);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

export class PoppyPatounage {
  constructor(player, game, { mult = 1 } = {}) {
    this.type = 'poppy_patoune';
    this.ownerId = 'poppy';
    this.player = player;
    this.mult = mult;

    this.duration = 1.1;
    this.life = this.duration;
    this.elapsed = 0;
    this.alive = true;

    this.kneadTick = 0;
    this.kneadCount = 0;
    this.waveRadius = 24;
    this.maxWaveRadius = 460;
    this.charmedEnemies = new Set();
    this.struckDestructibles = new Set();
    this.bossCharmed = false;
    this.floatingHearts = [];
    this.pawPrints = [];

    // Invincibilité totale pendant le patounage + 0,5 s après
    player.invulnTimer = Math.max(player.invulnTimer || 0, this.duration + 0.5);
    player.crouching = false;
    player.guarding = false;
    player.vx = 0;
    player.vy = 0;

    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    game.particles?.spawnShockwave?.(cx, cy, '#ff80ab', 92);
    game.particles?.spawnFloatingText?.(cx, Math.max(26, player.y - 14), 'RONRON PATOUNE ♥', '#ff80ab');
  }

  update(dt, game) {
    if (!this.alive) return;
    const player = this.player || game.player;
    if (!player) {
      this.alive = false;
      return;
    }

    this.elapsed += dt;
    this.life = Math.max(0, this.duration - this.elapsed);
    player.invulnTimer = Math.max(player.invulnTimer || 0, 0.35);
    player.vx = 0;
    player.vy = 0;

    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    const feetY = player.y + player.h;
    const progress = Math.min(1, this.elapsed / this.duration);
    this.waveRadius = 24 + progress * (this.maxWaveRadius - 24);

    // Rythme « patoune-patoune » gauche-droite (~6 fois sur 1,1 s)
    this.kneadTick -= dt;
    if (this.kneadTick <= 0) {
      this.kneadTick = 0.17;
      this.kneadCount += 1;
      const side = this.kneadCount % 2 === 0 ? 1 : -1;
      player.animator?.triggerSquash?.(side > 0 ? 1.12 : 0.94, side > 0 ? 0.9 : 1.08);
      game.audio?._tone?.(side > 0 ? 148 : 176, 105, 0.07, 'sine', 0.09);
      if (this.kneadCount % 2 === 1) {
        game.audio?._tone?.(580 + this.kneadCount * 45, 780 + this.kneadCount * 45, 0.09, 'triangle', 0.06);
      }

      this.floatingHearts.push({
        x: cx + side * (10 + Math.random() * 14),
        y: feetY - 12,
        vx: side * (14 + Math.random() * 18),
        vy: -(34 + Math.random() * 22),
        life: 0.72,
        maxLife: 0.72,
        color: this.kneadCount % 2 === 0 ? '#ff80ab' : '#80deea',
      });

      this.pawPrints.push({
        x: cx + side * 26 + (Math.random() * 44 - 22),
        y: cy + (Math.random() * 28 - 14),
        life: 0.55,
        maxLife: 0.55,
        color: this.kneadCount % 2 === 0 ? '#ff80ab' : '#4fc3f7',
      });
    }

    for (let i = this.floatingHearts.length - 1; i >= 0; i--) {
      const h = this.floatingHearts[i];
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.life -= dt;
      if (h.life <= 0) this.floatingHearts.splice(i, 1);
    }
    for (let i = this.pawPrints.length - 1; i >= 0; i--) {
      this.pawPrints[i].life -= dt;
      if (this.pawPrints[i].life <= 0) this.pawPrints.splice(i, 1);
    }

    // 1. Efface TOUS les tirs ennemis balayés par l'onde de patounage
    for (const ep of game.enemyProjectiles || []) {
      if (!ep.alive) continue;
      const d = Math.hypot(ep.x + (ep.w || 8) / 2 - cx, ep.y + (ep.h || 8) / 2 - cy);
      if (d <= this.waveRadius + 18) {
        ep.alive = false;
        game.particles?.spawnHitSparks?.(ep.x + 4, ep.y + 4, '#ff80ab', 5);
      }
    }

    // 2. Attendrit tous les Schnoukis visibles atteints par l'onde rose-cyan
    for (const enemy of game.enemies || []) {
      if (!enemy.alive || enemy.transformed || enemy.charmed || this.charmedEnemies.has(enemy)) {
        continue;
      }
      const ex = enemy.x + enemy.w / 2;
      const ey = enemy.y + enemy.h / 2;
      const visible = !game.camera || game.camera.isVisible(enemy.x - 12, enemy.w + 24);
      if (visible && Math.hypot(ex - cx, ey - cy) <= this.waveRadius) {
        this.charmedEnemies.add(enemy);
        if (typeof enemy.applyCharm === 'function') {
          enemy.applyCharm(2.2, game);
        } else {
          enemy.takeDamage(42 * this.mult, Math.sign(ex - cx || 1) * 80, -80, game, {
            ignoreShield: true,
            stunDuration: 1.5,
          });
        }
      }
    }

    // 3. Casse les pylônes-boucliers / caisses proches
    for (const d of game.destructibles || []) {
      if (!d.alive || this.struckDestructibles.has(d)) continue;
      const dx = d.x + d.w / 2 - cx;
      const dy = d.y + d.h / 2 - cy;
      if (Math.hypot(dx, dy) <= Math.min(155, this.waveRadius)) {
        this.struckDestructibles.add(d);
        d.takeDamage(60 * this.mult, game);
      }
    }

    // 4. Attendrit le pilote du Boss (étourdi ~1,5 s + dégâts d'émotion + 2 bretzels lâchés)
    if (!this.bossCharmed && game.boss && game.boss.alive && !game.boss.dying) {
      const hb = game.boss.getHitbox ? game.boss.getHitbox() : game.boss;
      const bx = hb.x + hb.w / 2;
      const by = hb.y + hb.h / 2;
      if (Math.hypot(bx - cx, by - cy) <= this.waveRadius + 30) {
        this.bossCharmed = true;
        if (typeof game.boss.applyCharm === 'function') {
          game.boss.applyCharm(1.5, Math.round(58 * this.mult), game);
        } else {
          game.boss.takeDamage(Math.round(58 * this.mult), game);
        }
      }
    }

    if (this.elapsed >= this.duration) {
      this.alive = false;
      game.particles?.spawnShockwave?.(cx, cy, '#4fc3f7', 68);
    }
  }

  render(ctx, groundY = 232) {
    if (!this.alive || !this.player) return;
    const player = this.player;
    const cx = Math.round(player.x + player.w / 2);
    const cy = Math.round(player.y + player.h / 2);
    const feetY = Math.round(player.y + player.h);
    const dir = player.facing >= 0 ? 1 : -1;
    const fade = Math.min(1, this.life / 0.22);

    ctx.save();

    // 1. Grandes ondes concentriques rose tendre + cyan qui balayent l'écran
    ctx.save();
    ctx.globalAlpha = fade * 0.65;
    ctx.strokeStyle = '#ff80ab';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.round(this.waveRadius), 0, Math.PI * 2);
    ctx.stroke();

    if (this.waveRadius > 45) {
      ctx.strokeStyle = '#80deea';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.round(this.waveRadius * 0.68), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Petits cœurs disposés le long du front d'onde
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + this.elapsed * 2.2;
      const hx = Math.round(cx + Math.cos(ang) * this.waveRadius);
      const hy = Math.round(cy + Math.sin(ang) * this.waveRadius * 0.62);
      ctx.fillStyle = i % 2 === 0 ? '#ff80ab' : '#80deea';
      ctx.fillText('♥', hx, hy);
    }
    ctx.restore();

    // 2. Coussin / nuage douillet sous les pattes avant de Poppy (pixel-art 16-bit)
    const cushionX = Math.round(cx + dir * 11);
    const cushionY = Math.min(groundY, feetY);
    const squish = Math.sin(this.elapsed * 34) * 1.5;

    ctx.save();
    ctx.globalAlpha = fade;
    // Ombre du coussin
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(cushionX - 15, cushionY - 1, 30, 3);
    // Corps rose pastel du coussin moelleux
    ctx.fillStyle = '#f48fb1';
    ctx.fillRect(cushionX - 14, Math.round(cushionY - 7 + squish * 0.4), 28, Math.round(7 - squish * 0.4));
    ctx.fillStyle = '#fce4ec';
    ctx.fillRect(cushionX - 12, Math.round(cushionY - 9 + squish * 0.5), 24, 4);
    ctx.fillStyle = '#80deea';
    ctx.fillRect(cushionX - 13, cushionY - 3, 26, 2);

    // 2 petites patounes animées alternant gauche-droite sur le coussin !
    const leftPress = Math.max(0, Math.sin(this.elapsed * 26)) * 4;
    const rightPress = Math.max(0, -Math.sin(this.elapsed * 26)) * 4;
    const drawPaw = (px, py) => {
      ctx.fillStyle = '#263238';
      ctx.fillRect(px - 3, py - 3, 6, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px - 2, py - 2, 4, 3);
      ctx.fillStyle = '#ff80ab';
      ctx.fillRect(px - 1, py, 2, 1);
    };
    drawPaw(Math.round(cushionX - 6), Math.round(cushionY - 10 + leftPress));
    drawPaw(Math.round(cushionX + 5), Math.round(cushionY - 10 + rightPress));
    ctx.restore();

    // 3. Empreintes de pattes lumineuses et cœurs flottants autour de Poppy
    for (const p of this.pawPrints) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = p.color;
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      // Coussinet central + 3 petits doigts
      ctx.fillRect(px - 2, py, 5, 4);
      ctx.fillRect(px - 3, py - 3, 2, 2);
      ctx.fillRect(px, py - 4, 2, 2);
      ctx.fillRect(px + 3, py - 3, 2, 2);
      ctx.restore();
    }

    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    for (const h of this.floatingHearts) {
      const a = Math.max(0, h.life / h.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#000';
      ctx.fillText('♥', Math.round(h.x) + 1, Math.round(h.y) + 1);
      ctx.fillStyle = h.color;
      ctx.fillText('♥', Math.round(h.x), Math.round(h.y));
      ctx.restore();
    }

    ctx.restore();
  }
}

// Alias rétro-compatible
export const PoppyLightningDash = PoppyPatounage;

export const SUPER_OVERDRIVE_DURATION = 30.0;

export const SUPER_OVERDRIVE_THEMES = {
  skunk: {
    id: 'skunk',
    label: 'BAWAWWW !',
    primary: '#ffca28',
    secondary: '#ff6f00',
    glow: '#fff59d',
    vignetteRgb: '255, 193, 7',
  },
  poppy: {
    id: 'poppy',
    label: 'PATOUNE !',
    primary: '#ff80ab',
    secondary: '#4fc3f7',
    glow: '#fce4ec',
    vignetteRgb: '255, 128, 171',
  },
  coco: {
    id: 'coco',
    label: 'ZOOMIE !',
    primary: '#80deea',
    secondary: '#e040fb',
    glow: '#ffffff',
    vignetteRgb: '224, 64, 251',
  },
};

/**
 * Mode Overdrive Super (30 s) partagé par le trio :
 * - Invincibilité totale pendant 30 s pour les 3 chats (mode Super Saiyan / Étoile arcade)
 * - Jauge Statique figée à 0 pendant les 30 s (reprend à la fin du chrono)
 * - Transfert instantané au switch 1/2/3 avec onde colorée et pouvoir propre au chat actif
 * - Aura géante pulsante + effets actifs puissants propres à Skunk, Poppy (Mode Patoune) et Coco + vignette lumineuse d'écran
 */
export class SuperOverdriveZone {
  constructor(player, { duration = SUPER_OVERDRIVE_DURATION, mult = 1 } = {}) {
    this.type = 'super_overdrive';
    this.player = player;
    this.duration = duration;
    this.life = duration;
    this.elapsed = 0;
    this.mult = mult;
    this.alive = true;
    this.activeCatId = player.getActiveConfig().id;

    this.pulseTimer = 0.45;
    this.sparkTimer = 0;
    this.afterimageTimer = 0;
    this.afterimages = [];
    this.lastBolts = [];
    this.boltFlash = 0;
    this.transferFlash = 0;
    this.endingWarned = false;

    this._syncNativeTimers(player, this.activeCatId);
    player.invulnTimer = Math.max(player.invulnTimer || 0, 0.5);
  }

  getTheme() {
    return SUPER_OVERDRIVE_THEMES[this.activeCatId] || SUPER_OVERDRIVE_THEMES.skunk;
  }

  isWarningPhase() {
    return this.life <= 5.0;
  }

  _syncNativeTimers(player, catId) {
    if (catId === 'skunk') {
      player.goldenArmorTimer = this.life;
      player.ninjaModeTimer = 0;
    } else if (catId === 'coco') {
      player.ninjaModeTimer = this.life;
      player.goldenArmorTimer = 0;
    } else {
      player.goldenArmorTimer = 0;
      player.ninjaModeTimer = 0;
    }
  }

  update(dt, game) {
    const player = this.player || game.player;
    if (!player) {
      this.alive = false;
      return;
    }

    this.elapsed += dt;
    this.life -= dt;
    if (this.boltFlash > 0) this.boltFlash = Math.max(0, this.boltFlash - dt);
    if (this.transferFlash > 0) this.transferFlash = Math.max(0, this.transferFlash - dt);

    // Fin propre des 30 secondes
    if (this.life <= 0) {
      this.life = 0;
      this.alive = false;
      player.goldenArmorTimer = 0;
      player.ninjaModeTimer = 0;
      player.invulnTimer = Math.max(player.invulnTimer || 0, 0.55);
      const theme = this.getTheme();
      game.particles?.spawnHitSparks?.(player.x + player.w / 2, player.y + player.h / 2, theme.primary, 10);
      return;
    }

    // Alerte douce à l'entrée dans les 5 dernières secondes
    if (this.life <= 5.0 && !this.endingWarned) {
      this.endingWarned = true;
      game.audio?.playPickup?.();
    }

    // Jauge statique figée pendant les 30 s + invincibilité totale garantie
    player.staticEnergy = 0;
    player.invulnTimer = Math.max(player.invulnTimer || 0, 0.35);

    // Transfert instantané au switch 1/2/3 sur le temps restant !
    const curCat = player.getActiveConfig();
    if (curCat.id !== this.activeCatId) {
      this.activeCatId = curCat.id;
      this.transferFlash = 0.35;
      this.afterimages = [];
      this.lastBolts = [];
      this.pulseTimer = 0.28;
      const newTheme = this.getTheme();
      const cx = player.x + player.w / 2;
      const cy = player.y + player.h / 2;
      game.particles?.spawnShockwave?.(cx, cy, newTheme.primary, 78);
      game.particles?.spawnHitSparks?.(cx, cy, newTheme.glow, 12);
      game.camera?.shake?.(2.6, 0.12);
    }

    // Synchronise les timers natifs du chat (Armure d'or Skunk / Mode Ninja 2 clones Coco)
    this._syncNativeTimers(player, this.activeCatId);

    // Si monté sur Bob (ascension verticale), on maintient juste le timer sans perturber Bob
    if (game.bob && game.bob.mounted) {
      return;
    }

    // Amplifie les attaques lancées par le joueur pendant l'Overdrive (dégâts +45 %, fort recul, brise-tirs)
    for (const p of game.projectiles || []) {
      if (!p.alive || p._overdriveBoosted) continue;
      p._overdriveBoosted = true;
      p.damage = Math.round(p.damage * 1.45);
      p.knockback = Math.round((p.knockback || 110) * 1.45);
      p.clearsEnemyProjectiles = true;
    }

    // Si la séquence de patounage initiale de Poppy (1,1 s) est encore active, on attend sa fin
    const patouningNow = (game.stormZones || []).some(
      (z) => z.alive && (z.type === 'poppy_patoune' || z.type === 'poppy_dash')
    );
    if (patouningNow) return;

    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    const theme = this.getTheme();

    // 1. Destruction automatique des projectiles ennemis au contact de l'aura Overdrive
    const auraClearRadius = this.activeCatId === 'skunk' ? 86 : this.activeCatId === 'poppy' ? 88 : 64;
    for (const ep of game.enemyProjectiles || []) {
      if (!ep.alive) continue;
      const d = Math.hypot(ep.x + (ep.w || 10) / 2 - cx, ep.y + (ep.h || 8) / 2 - cy);
      if (d <= auraClearRadius) {
        ep.alive = false;
        game.particles?.spawnHitSparks?.(ep.x + 5, ep.y + 5, theme.primary, 5);
      }
    }

    // 2. Légère aisance de déplacement pour Poppy en Mode Patoune
    if (this.activeCatId === 'poppy' && Math.abs(player.vx) > 20) {
      const leftB = game.camera?.getLeftBound ? game.camera.getLeftBound() : 0;
      const rightB = game.camera?.getRightBound
        ? game.camera.getRightBound()
        : game.level?.width || 9600;
      player.x = Math.max(
        leftB,
        Math.min(rightB - player.w, player.x + Math.sign(player.vx) * 26 * dt)
      );
    }

    // 3. Traînées de silhouettes fantômes néon (Coco supersonique)
    for (const g of this.afterimages) g.alpha -= dt * 3.8;
    this.afterimages = this.afterimages.filter((g) => g.alpha > 0.04);

    if (this.activeCatId === 'coco') {
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0 && (Math.abs(player.vx) > 25 || !player.onGround)) {
        this.afterimageTimer = 0.048;
        const runFrames = curCat.sprites?.run;
        const runSprite =
          Array.isArray(runFrames) && runFrames.length > 0
            ? runFrames[Math.floor(this.elapsed * 14) % runFrames.length]
            : curCat.sprites.idle;
        this.afterimages.push({
          x: player.x,
          y: player.y,
          w: player.w,
          h: player.h,
          facing: player.facing,
          spriteKey: Math.abs(player.vx) > 20 ? runSprite : curCat.sprites.idle,
          alpha: 0.76,
          tint: this.afterimages.length % 2 === 0 ? '#80deea' : '#e040fb',
        });
        if (this.afterimages.length > 6) this.afterimages.shift();
      }
    }

    // 4. Particules d'aura ambiantes autour du chat
    this.sparkTimer -= dt;
    if (this.sparkTimer <= 0) {
      this.sparkTimer = 0.11;
      game.particles?.spawnHitSparks?.(
        cx + (Math.random() * 28 - 14),
        cy + (Math.random() * 20 - 10),
        Math.random() < 0.5 ? theme.primary : theme.glow,
        2
      );
    }

    // 5. Effet actif périodique propre à chaque chat (impression de puissance très marquée !)
    this.pulseTimer -= dt;
    if (this.pulseTimer <= 0) {
      if (this.activeCatId === 'skunk') {
        // SKUNK : Pulsation sismique dorée toutes les 1,05 s qui repousse & écrase les ennemis proches
        this.pulseTimer = 1.05;
        const r = 112;
        let hitAny = false;
        for (const e of game.enemies || []) {
          if (!e.alive || e.transformed || e.charmed) continue;
          const dist = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy);
          if (dist <= r) {
            hitAny = true;
            const dir = Math.sign(e.x + e.w / 2 - cx) || player.facing || 1;
            e.takeDamage(28 * this.mult, dir * 240, -150, game, { ignoreShield: true });
          }
        }
        for (const d of game.destructibles || []) {
          if (d.alive && Math.hypot(d.x + d.w / 2 - cx, d.y + d.h / 2 - cy) <= r) {
            d.takeDamage(45 * this.mult, game);
            hitAny = true;
          }
        }
        game.particles?.spawnShockwave?.(cx, cy, '#ffca28', hitAny ? 96 : 56);
        if (hitAny) {
          game.audio?.playHit?.();
          game.camera?.shake?.(3.2, 0.12);
          game.loop?.triggerHitStop?.(0.025);
        }
      } else if (this.activeCatId === 'poppy') {
        // POPPY (MODE PATOUNE) : Onde douce de cœurs toutes les 0,72 s qui attendrit les Schnoukis proches !
        this.pulseTimer = 0.72;
        this.lastBolts = [];
        const targets = [];
        for (const e of game.enemies || []) {
          if (!e.alive || e.transformed || e.charmed) continue;
          const dist = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy);
          if (dist <= 185 && (!game.camera || game.camera.isVisible(e.x, e.w))) {
            targets.push({ e, dist });
          }
        }
        targets.sort((a, b) => a.dist - b.dist);
        const charmedNow = targets.slice(0, 2);
        for (const item of charmedNow) {
          const e = item.e;
          const tx = e.x + e.w / 2;
          const ty = e.y + e.h * 0.45;
          this.lastBolts.push({ x1: cx, y1: cy - 6, x2: tx, y2: ty });
          if (typeof e.applyCharm === 'function') {
            e.applyCharm(2.2, game);
          } else {
            e.takeDamage(26 * this.mult, Math.sign(tx - cx || 1) * 80, -80, game, {
              ignoreShield: true,
              stunDuration: 0.85,
            });
          }
          game.particles?.spawnHitSparks?.(tx, ty, '#ff80ab', 6);
        }
        if (game.boss && game.boss.alive && !game.boss.dying) {
          const hb = game.boss.getHitbox ? game.boss.getHitbox() : game.boss;
          const bx = hb.x + hb.w / 2;
          const by = hb.y + hb.h / 2;
          if (Math.hypot(bx - cx, by - cy) <= 215) {
            this.lastBolts.push({ x1: cx, y1: cy - 6, x2: bx, y2: by });
            game.boss.takeDamage(Math.round(18 * this.mult), game);
            game.particles?.spawnHitSparks?.(bx, by, '#ff80ab', 5);
          }
        }
        if (this.lastBolts.length > 0) {
          this.boltFlash = 0.24;
          game.particles?.spawnShockwave?.(cx, cy, '#ff80ab', 78);
          game.audio?._tone?.(540, 820, 0.09, 'triangle', 0.07);
        }
      } else {
        // COCO : Éclats supersoniques toutes les 0,62 s qui tailladent les ennemis traversés
        this.pulseTimer = 0.62;
        const r = 84;
        let hitAny = false;
        for (const e of game.enemies || []) {
          if (!e.alive || e.transformed || e.charmed) continue;
          const dist = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy);
          if (dist <= r) {
            hitAny = true;
            const dir = Math.sign(e.x + e.w / 2 - cx) || player.facing || 1;
            e.takeDamage(24 * this.mult, dir * 135, -105, game, { ignoreShield: true });
            game.particles?.spawnHitSparks?.(e.x + e.w / 2, e.y + e.h / 2, '#e040fb', 6);
          }
        }
        if (hitAny) {
          game.particles?.spawnShockwave?.(cx, cy, '#80deea', 64);
          game.audio?.playHit?.();
          game.camera?.shake?.(2.2, 0.08);
        }
      }
    }
  }

  /**
   * Rendu monde : aura géante Super Saiyan / Mode Patoune + traînées fantômes + cœurs derrière le chat actif.
   */
  render(ctx, groundY = 232, assets = null) {
    if (!this.alive || !this.player) return;
    const player = this.player;
    const cx = Math.round(player.x + player.w / 2);
    const cy = Math.round(player.y + player.h / 2);
    const feetY = Math.round(player.y + player.h);
    const theme = this.getTheme();

    // Clignotement rapide dans les 5 dernières secondes
    const warnBlink = this.life <= 5.0 ? (Math.floor(this.elapsed * 16) % 2 === 0 ? 1.0 : 0.42) : 1.0;
    const fade = Math.min(1, this.life / 0.5) * warnBlink;
    const pulse = 1 + Math.sin(this.elapsed * 18) * 0.14;

    ctx.save();

    // 1. Traînées fantômes néon (Coco)
    for (const g of this.afterimages) {
      const img = assets?.get?.(g.spriteKey);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = g.alpha * fade * 0.72;
      if (img) {
        const gcx = Math.round(g.x + g.w / 2);
        const gby = Math.round(g.y + g.h);
        ctx.translate(gcx, gby);
        if (g.facing < 0) ctx.scale(-1, 1);
        ctx.drawImage(img, Math.floor(-img.width / 2), Math.floor(-img.height));
      } else {
        ctx.fillStyle = g.tint;
        ctx.fillRect(Math.round(g.x), Math.round(g.y), g.w, g.h);
      }
      // Halo néon de silhouette
      ctx.fillStyle = g.tint;
      ctx.globalAlpha = g.alpha * fade * 0.35;
      ctx.beginPath();
      ctx.ellipse(Math.round(g.x + g.w / 2), Math.round(g.y + g.h / 2), 18, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Aura géante autour du chat actif
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * 0.42;
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, Math.round(28 * pulse), Math.round(32 * pulse), 0, 0, Math.PI * 2);
    ctx.fill();

    // Flammes / pointes d'énergie montantes (Skunk/Coco) ou bulles de cœurs (Poppy Mode Patoune)
    if (this.activeCatId === 'poppy') {
      ctx.globalAlpha = fade * 0.9;
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < 5; i++) {
        const ang = this.elapsed * 3.4 + (i * Math.PI * 2) / 5;
        const hx = Math.round(cx + Math.cos(ang) * (20 + (i % 2) * 5));
        const hy = Math.round(cy + Math.sin(ang) * 14 - 4);
        ctx.fillStyle = i % 2 === 0 ? '#ff80ab' : '#80deea';
        ctx.fillText('♥', hx, hy);
      }
    } else {
      ctx.globalAlpha = fade * 0.72;
      ctx.fillStyle = theme.primary;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + this.elapsed * (this.activeCatId === 'coco' ? 7 : 4.2);
        const fx = cx + Math.cos(a) * (15 + (i % 2) * 5);
        const fy = feetY - 8 - ((this.elapsed * 75 + i * 11) % 34);
        const fh = 10 + (i % 3) * 4;
        ctx.beginPath();
        ctx.moveTo(fx, fy - fh);
        ctx.lineTo(fx + 5, fy);
        ctx.lineTo(fx - 5, fy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Anneau lumineux au sol sous les pattes
    ctx.globalAlpha = fade * 0.78;
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, Math.min(groundY + 1, feetY + 1), Math.round(26 * pulse), 6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Onde d'éclat lors du transfert 1/2/3
    if (this.transferFlash > 0) {
      const p = 1 - this.transferFlash / 0.35;
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = (1 - p) * 0.9;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.round(14 + p * 44), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Traînées de cœurs douces de Poppy vers les Schnoukis attendris
    if (this.boltFlash > 0 && this.lastBolts.length > 0) {
      ctx.save();
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      for (const b of this.lastBolts) {
        ctx.strokeStyle = 'rgba(255, 128, 171, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        const mx = Math.round((b.x1 + b.x2) / 2);
        const my = Math.round((b.y1 + b.y2) / 2 - 4);
        ctx.fillStyle = '#ff80ab';
        ctx.fillText('♥', mx, my);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Rendu écran : vignette lumineuse dynamique sur les 4 bords (discrète, ne gêne jamais l'action).
   */
  renderScreenVignette(ctx, viewW, viewH) {
    if (!this.alive) return;
    const theme = this.getTheme();
    const warnPulse = this.life <= 5.0 ? 0.55 + 0.45 * Math.abs(Math.sin(this.elapsed * 10)) : 0.78 + 0.22 * Math.sin(this.elapsed * 5);
    const alpha = Math.min(0.32, 0.24 * warnPulse * Math.min(1, this.life / 0.5));
    const edge = 24;

    ctx.save();
    // Bord haut
    const topG = ctx.createLinearGradient(0, 0, 0, edge);
    topG.addColorStop(0, `rgba(${theme.vignetteRgb}, ${alpha.toFixed(3)})`);
    topG.addColorStop(1, `rgba(${theme.vignetteRgb}, 0)`);
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, viewW, edge);

    // Bord bas
    const botG = ctx.createLinearGradient(0, viewH, 0, viewH - edge);
    botG.addColorStop(0, `rgba(${theme.vignetteRgb}, ${alpha.toFixed(3)})`);
    botG.addColorStop(1, `rgba(${theme.vignetteRgb}, 0)`);
    ctx.fillStyle = botG;
    ctx.fillRect(0, viewH - edge, viewW, edge);

    // Bord gauche
    const leftG = ctx.createLinearGradient(0, 0, edge, 0);
    leftG.addColorStop(0, `rgba(${theme.vignetteRgb}, ${(alpha * 0.9).toFixed(3)})`);
    leftG.addColorStop(1, `rgba(${theme.vignetteRgb}, 0)`);
    ctx.fillStyle = leftG;
    ctx.fillRect(0, 0, edge, viewH);

    // Bord droit
    const rightG = ctx.createLinearGradient(viewW, 0, viewW - edge, 0);
    rightG.addColorStop(0, `rgba(${theme.vignetteRgb}, ${(alpha * 0.9).toFixed(3)})`);
    rightG.addColorStop(1, `rgba(${theme.vignetteRgb}, 0)`);
    ctx.fillStyle = rightG;
    ctx.fillRect(viewW - edge, 0, edge, viewH);

    // Fin liseré lumineux intérieur
    ctx.strokeStyle = `rgba(${theme.vignetteRgb}, ${(alpha * 1.4).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, viewW - 2, viewH - 2);
    ctx.restore();
  }
}

export function triggerCatSuper(player, game) {
  const cat = player.getActiveConfig();
  const mult = player.fatModeTimer > 0 ? 2 : 1;
  const aimUp = Boolean(player.aimUp);
  game.audio?.playSuper?.(cat.id);
  player.superAnimTimer = 0.55;
  player.superAimUp = aimUp;
  player.invulnTimer = Math.max(player.invulnTimer, 0.55);
  player.animator?.triggerSquash(aimUp ? 0.86 : 1.18, aimUp ? 1.18 : 0.86);

  // Bandeau Cut-In géant plein écran (BAWAWWW ! / PATOUNE ! / ZOOMIE !) + micro freeze-frame d'impact (0,14 s)
  game.superCutIn?.trigger?.(cat.id);
  game.loop?.triggerHitStop?.(0.14);

  // Active l'Overdrive partagé de 30 s (invincibilité totale + aura géante + transfert au switch 1/2/3)
  if (!game.stormZones) game.stormZones = [];
  game.stormZones = game.stormZones.filter((z) => z.type !== 'super_overdrive');
  const overdrive = new SuperOverdriveZone(player, { duration: SUPER_OVERDRIVE_DURATION, mult });
  game.stormZones.push(overdrive);

  if (cat.id === 'skunk') {
    // 1. SKUNK — BAWAWWW ! : déflagration sonore + efface TOUS les tirs ennemis + 30 s Titan Doré
    game.camera?.shake?.(7, 0.4);
    if (aimUp) {
      game.particles?.spawnSonicRingsUp?.(player.x + player.w / 2, player.y - 6);
    } else {
      game.particles?.spawnSonicRings?.(
        player.x + (player.facing > 0 ? player.w : 0),
        player.y + player.h * 0.45,
        player.facing
      );
    }

    // Active 30 s d'armure dorée incassable
    player.goldenArmorTimer = SUPER_OVERDRIVE_DURATION;
    player.invulnTimer = Math.max(player.invulnTimer, 1.0);

    // Efface TOUS les projectiles ennemis à l'écran
    for (const ep of game.enemyProjectiles || []) {
      if (ep.alive) {
        ep.alive = false;
        game.particles?.spawnHitSparks?.(ep.x + 5, ep.y + 5, '#ffca28', 5);
      }
    }

    const range = 230;
    const cx = player.x + player.w / 2;
    for (const enemy of game.enemies || []) {
      if (!enemy.alive || enemy.transformed || enemy.charmed) continue;
      const ex = enemy.x + enemy.w / 2;
      const dx = ex - cx;
      const dy = aimUp ? player.y - enemy.y : Math.abs(enemy.y - player.y);
      const inZone = aimUp
        ? Math.abs(dx) <= 145 && dy >= -24 && dy <= 220
        : Math.abs(dx) <= range && dy <= 115;
      if (inZone) {
        const dir = dx >= 0 ? 1 : -1;
        enemy.takeDamage(65 * mult, dir * (aimUp ? 220 : 520), aimUp ? -360 : -240, game, {
          launchOffscreen: true,
        });
      }
    }
    for (const crate of game.destructibles || []) {
      if (crate.alive && Math.abs(crate.x - cx) <= range) {
        crate.takeDamage(999, game);
      }
    }
    if (game.boss && game.boss.alive && Math.abs(game.boss.x + game.boss.w / 2 - cx) <= range + 40) {
      game.boss.takeDamage(70 * mult, game);
    }
    return;
  }

  if (cat.id === 'poppy') {
    // 2. POPPY — PATOUNE ! : patounage 1,1 s sur coussin + onde de cœurs qui attendrit les Schnoukis + 30 s Mode Patoune
    game.stormZones = game.stormZones.filter(
      (z) => z.type !== 'poppy_patoune' && z.type !== 'poppy_dash'
    );
    const patoune = new PoppyPatounage(player, game, { mult });
    game.stormZones.push(patoune);
    return;
  }

  // 3. COCO — ZOOMIE ! : 30 s de vitesse supersonique + 2 clones ninja + traînée fantôme néon
  game.camera?.shake?.(4, 0.22);
  game.particles?.spawnShockwave?.(player.x + player.w / 2, player.y + player.h / 2, '#80deea', 85);
  player.ninjaModeTimer = SUPER_OVERDRIVE_DURATION;
  player.airJumpsLeft = Math.max(
    player.airJumpsLeft || 0,
    player.getActiveConfig?.().maxAirJumps || 2
  );
  if (aimUp) {
    player.vy = -250;
    player.onGround = false;
  }
}
