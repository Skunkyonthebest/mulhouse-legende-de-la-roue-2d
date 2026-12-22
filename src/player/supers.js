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

export function triggerCatSuper(player, game) {
  const cat = player.getActiveConfig();
  const mult = player.fatModeTimer > 0 ? 2 : 1;
  const aimUp = Boolean(player.aimUp);
  game.audio?.playSuper?.(cat.id);
  player.superAnimTimer = 0.55;
  player.superAimUp = aimUp;
  player.invulnTimer = Math.max(player.invulnTimer, 0.55);
  player.animator?.triggerSquash(aimUp ? 0.86 : 1.18, aimUp ? 1.18 : 0.86);

  if (cat.id === 'skunk') {
    // 1. SKUNK — BAWAAAWWW ! : éjection géante + efface TOUS les tirs ennemis + 3 s d'Armure Dorée
    game.camera?.shake?.(7, 0.4);
    game.loop?.triggerHitStop?.(0.08);
    game.particles?.spawnBigBanner?.(
      player.x + player.w / 2,
      player.y - 16,
      'BAWAAAWWW ! ARMURE OR !',
      '#ffca28'
    );
    if (aimUp) {
      game.particles?.spawnSonicRingsUp?.(player.x + player.w / 2, player.y - 6);
    } else {
      game.particles?.spawnSonicRings?.(
        player.x + (player.facing > 0 ? player.w : 0),
        player.y + player.h * 0.45,
        player.facing
      );
    }

    // Active 3 s d'armure dorée incassable
    player.goldenArmorTimer = 3.0;
    player.invulnTimer = Math.max(player.invulnTimer, 3.0);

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
      if (!enemy.alive || enemy.transformed) continue;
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
    // 2. POPPY — ORAGE DE MULHOUSE : dôme/nuage d'orage persistant 4 s (reste actif même après switch !)
    game.camera?.shake?.(5.5, 0.3);
    game.loop?.triggerHitStop?.(0.05);
    const cx = player.x + player.w / 2 + (aimUp ? 0 : player.facing * 52);
    const clampedX = game.camera
      ? Math.max(game.camera.getLeftBound() + 55, Math.min(game.camera.getRightBound() - 55, cx))
      : cx;
    const stormY = Math.max(36, Math.min(72, player.y - 110));

    game.particles?.spawnBigBanner?.(
      player.x + player.w / 2,
      player.y - 16,
      'ORAGE DE MULHOUSE !',
      '#4fc3f7'
    );
    game.particles?.spawnShockwave?.(clampedX, player.y, '#4fc3f7', 120);

    if (!game.stormZones) game.stormZones = [];
    const zone = new StormZone(clampedX, stormY, {
      duration: 4.0,
      radius: 135,
      damage: 24 * mult,
      ownerId: 'poppy',
    });
    game.stormZones.push(zone);
    // Premier éclair instantané au déclenchement
    zone.update(0.06, game);
    return;
  }

  // 3. COCO — QUART D'HEURE DE FOLIE : 4 s de vitesse extrême + 2 clones ninja qui répliquent ses attaques
  game.camera?.shake?.(4, 0.22);
  game.particles?.spawnBigBanner?.(
    player.x + player.w / 2,
    player.y - 16,
    "QUART D'HEURE DE FOLIE !",
    '#80deea'
  );
  game.particles?.spawnShockwave?.(player.x + player.w / 2, player.y + player.h / 2, '#80deea', 85);
  player.ninjaModeTimer = 4.0;
  player.airJumpsLeft = Math.max(player.airJumpsLeft || 0, 1);
  if (aimUp) {
    player.vy = -250;
    player.onGround = false;
  }
}
