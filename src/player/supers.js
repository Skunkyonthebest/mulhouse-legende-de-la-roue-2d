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

export class PoppyLightningDash {
  constructor(player, game, { mult = 1 } = {}) {
    this.type = 'poppy_dash';
    this.ownerId = 'poppy';
    this.player = player;
    this.mult = mult;

    this.duration = 0.56;
    this.startupTime = 0.06;
    this.sprintDuration = 0.42;
    this.life = this.duration;
    this.elapsed = 0;
    this.alive = true;

    this.dir = player.facing >= 0 ? 1 : -1;
    this.originX = player.x;
    this.originY = player.y;

    const levelW = game.level?.width || 3240;
    const visW = game.camera?.getVisibleWidth ? Math.ceil(game.camera.getVisibleWidth()) : 480;
    const camLeft =
      typeof game.camera?.x === 'number'
        ? Math.floor(game.camera.x)
        : game.camera?.getLeftBound
        ? game.camera.getLeftBound()
        : Math.max(0, player.x - 180);
    const camRight = camLeft + visW;
    const boundLeft = game.camera?.getLeftBound ? game.camera.getLeftBound() : 0;
    const boundRight = game.camera?.getRightBound ? game.camera.getRightBound() : levelW;
    this.leftBound = Math.max(0, boundLeft, camLeft);
    this.rightBound = Math.min(levelW, boundRight, camRight);
    this.groundY = game.level?.groundY ?? player.y + player.h;
    this.dashY = this.groundY - player.h;

    // Départ près du bord arrière -> traversée fulgurante jusqu'au bord devant elle (strictement dans l'écran visible)
    const minX = Math.max(8, this.leftBound + 12);
    const maxX = Math.min(levelW - player.w - 8, this.rightBound - player.w - 28);
    if (this.dir > 0) {
      this.startX = minX;
      this.endX = Math.max(minX + 40, maxX);
    } else {
      this.startX = Math.max(minX + 40, this.rightBound - player.w - 12);
      this.endX = Math.max(8, this.leftBound + 28);
    }

    this.afterimages = [];
    this.afterimageTimer = 0;
    this.bolts = [];
    this.struckEnemies = new Set();
    this.struckDestructibles = new Set();
    this.bossStruck = false;
    this.skidDone = false;
    this.flashAlpha = 0.52;

    // Invincibilité totale pendant tout le dash + 0,45 s après l'arrêt
    player.invulnTimer = Math.max(player.invulnTimer || 0, this.duration + 0.45);
    player.crouching = false;
    player.guarding = false;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.facing = this.dir;

    // Éclair de téléportation vers le bord d'élan si besoin
    if (Math.abs(this.originX - this.startX) > 16) {
      game.particles?.spawnLightningTrail?.(
        this.originX + player.w / 2,
        this.originY + player.h / 2,
        this.startX + player.w / 2,
        this.dashY + player.h / 2
      );
    }
    player.x = this.startX;
    player.y = this.dashY;

    // Efface immédiatement tous les projectiles ennemis visibles à l'écran
    this._clearVisibleProjectiles(game);
  }

  _isInVisibleScreen(entityX, entityW = 24, margin = 28) {
    const cx = entityX + entityW / 2;
    return cx >= this.leftBound - margin && cx <= this.rightBound + margin;
  }

  _clearVisibleProjectiles(game) {
    for (const ep of game.enemyProjectiles || []) {
      if (!ep.alive) continue;
      if (this._isInVisibleScreen(ep.x, ep.w || 10, 24)) {
        ep.alive = false;
        game.particles?.spawnHitSparks?.(ep.x + 5, ep.y + 5, '#4fc3f7', 5);
      }
    }
  }

  _strikeEnemy(enemy, px, py, game) {
    if (!enemy || !enemy.alive || enemy.transformed || this.struckEnemies.has(enemy)) return;
    this.struckEnemies.add(enemy);
    const tx = enemy.x + enemy.w / 2;
    const ty = enemy.y + enemy.h * 0.42;

    // KO instantané garanti sur tout Schnouki visible (sol + volants, boucliers ignorés, explosion électrique immédiate)
    const lethal = Math.max(999, (enemy.maxHp || enemy.hp || 100) * 10) * this.mult;
    enemy.takeDamage(lethal, this.dir * 340, -230, game, {
      ignoreShield: true,
      stunDuration: 0.85,
    });

    this.bolts.push({
      x1: tx + (Math.random() * 14 - 7),
      y1: 0,
      x2: tx,
      y2: ty,
      life: 0.24,
      maxLife: 0.24,
    });
    this.bolts.push({
      x1: px,
      y1: py,
      x2: tx,
      y2: ty,
      life: 0.18,
      maxLife: 0.18,
    });
    game.particles?.spawnLightningTrail?.(px, py, tx, ty);
    game.particles?.spawnHitSparks?.(tx, ty, '#80deea', 8);
    game.audio?.playHit?.();
  }

  _strikeDestructible(d, px, py, game) {
    if (!d || !d.alive || this.struckDestructibles.has(d)) return;
    this.struckDestructibles.add(d);
    const tx = d.x + d.w / 2;
    const ty = d.y + d.h / 2;
    d.takeDamage(999, game);
    this.bolts.push({
      x1: px,
      y1: py,
      x2: tx,
      y2: ty,
      life: 0.16,
      maxLife: 0.16,
    });
    game.particles?.spawnHitSparks?.(tx, ty, '#4fc3f7', 5);
  }

  _strikeBoss(boss, px, py, game) {
    if (!boss || !boss.alive || boss.dying || this.bossStruck) return;
    this.bossStruck = true;
    const bx = boss.x + boss.w / 2;
    const by = boss.y + boss.h / 2;
    boss.takeDamage(95 * this.mult, game);
    this.bolts.push({ x1: bx - 10, y1: 0, x2: bx, y2: by, life: 0.30, maxLife: 0.30 });
    this.bolts.push({ x1: px, y1: py, x2: bx, y2: by, life: 0.24, maxLife: 0.24 });
    game.particles?.spawnLightningTrail?.(px, py, bx, by);
    game.particles?.spawnHitSparks?.(bx, by, '#ffffff', 10);
    game.camera?.shake?.(6.5, 0.28);
    game.audio?.playHit?.();
  }

  _sweepTargets(prevX, nextX, game, sweepAll = false) {
    const p = this.player;
    const px = p.x + p.w / 2;
    const py = p.y + p.h * 0.45;
    const lo = Math.min(prevX, nextX) - 24;
    const hi = Math.max(prevX, nextX) + p.w + 24;

    for (const enemy of game.enemies || []) {
      if (!enemy.alive || enemy.transformed || this.struckEnemies.has(enemy)) continue;
      if (!this._isInVisibleScreen(enemy.x, enemy.w, 28)) continue;
      const ex = enemy.x + enemy.w / 2;
      if (sweepAll || (ex >= lo && ex <= hi)) {
        this._strikeEnemy(enemy, px, py, game);
      }
    }

    for (const d of game.destructibles || []) {
      if (!d.alive || this.struckDestructibles.has(d)) continue;
      if (!this._isInVisibleScreen(d.x, d.w, 24)) continue;
      const dx = d.x + d.w / 2;
      if (sweepAll || (dx >= lo && dx <= hi)) {
        this._strikeDestructible(d, px, py, game);
      }
    }

    if (game.boss && game.boss.alive && !game.boss.dying && !this.bossStruck) {
      const bx = game.boss.x + game.boss.w / 2;
      if (this._isInVisibleScreen(game.boss.x, game.boss.w, 48) && (sweepAll || (bx >= lo && bx <= hi))) {
        this._strikeBoss(game.boss, px, py, game);
      }
    }
  }

  update(dt, game) {
    if (!this.alive) return;
    const player = this.player;
    this.elapsed += dt;
    this.life = Math.max(0, this.duration - this.elapsed);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);

    // Mise à jour des silhouettes rémanentes et éclairs
    for (const ai of this.afterimages) {
      ai.alpha = Math.max(0, ai.alpha - dt * 2.4);
    }
    this.afterimages = this.afterimages.filter((ai) => ai.alpha > 0.04);
    for (const b of this.bolts) {
      b.life -= dt;
    }
    this.bolts = this.bolts.filter((b) => b.life > 0);

    // Efface en continu les tirs ennemis visibles pendant tout le dash
    this._clearVisibleProjectiles(game);

    // Maintient l'invincibilité absolue de Poppy pendant toute la course
    player.invulnTimer = Math.max(player.invulnTimer || 0, this.life + 0.45);
    player.crouching = false;
    player.guarding = false;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.facing = this.dir;

    const prevX = player.x;
    const sprintEnd = this.startupTime + this.sprintDuration;

    if (this.elapsed < this.startupTime) {
      // Phase d'élan électrique
      player.x = this.startX;
      player.y = this.dashY;
    } else if (this.elapsed < sprintEnd) {
      // Traversée éclair plein écran (courbe rapide puis freinage net)
      const rawP = Math.min(1, (this.elapsed - this.startupTime) / this.sprintDuration);
      const eased = 1 - Math.pow(1 - rawP, 2.2);
      const nextX = this.startX + (this.endX - this.startX) * eased;
      player.x = nextX;
      player.y = this.dashY;

      this.afterimageTimer += dt;
      if (this.afterimageTimer >= 0.032) {
        this.afterimageTimer = 0;
        this.afterimages.push({
          x: nextX,
          y: this.dashY,
          dir: this.dir,
          frameIdx: Math.floor(this.elapsed * 26) % 4,
          alpha: 0.78,
        });
        if (this.afterimages.length > 7) this.afterimages.shift();
        game.particles?.spawnHitSparks?.(
          nextX + (this.dir > 0 ? 4 : player.w - 4),
          this.dashY + player.h - 6,
          '#4fc3f7',
          2
        );
      }

      this._sweepTargets(prevX, nextX, game, rawP >= 0.92);
    } else {
      // Arrêt net en dérapage stylé près du bord devant Poppy
      player.x = this.endX;
      player.y = this.dashY;
      if (!this.skidDone) {
        this.skidDone = true;
        this._sweepTargets(prevX, this.endX, game, true);
        game.particles?.spawnLandingDust?.(player.x + player.w / 2, this.groundY, 10);
        game.particles?.spawnShockwave?.(
          player.x + player.w / 2,
          this.dashY + player.h / 2,
          '#4fc3f7',
          76
        );
        game.camera?.shake?.(5.5, 0.24);
        player.animator?.triggerSquash?.(1.24, 0.80);
      }
    }

    // Anime rapidement les pattes de Poppy pendant la course
    if (player.animator?.update) {
      player.animator.update(
        dt * 1.8,
        {
          catId: 'poppy',
          onGround: true,
          vx: this.elapsed < sprintEnd ? this.dir * 380 : 0,
          vy: 0,
          superAnimTimer: 0,
        },
        game.assets
      );
    }

    if (this.elapsed >= this.duration) {
      this.alive = false;
      player.x = this.endX;
      player.y = this.dashY;
      player.vx = 0;
      player.vy = 0;
      player.onGround = true;
      player.invulnTimer = Math.max(player.invulnTimer || 0, 0.45);
    }
  }

  render(ctx, groundY = 236, assets = null, camera = null) {
    if (!this.alive) return;
    const camX = camera ? Math.floor(camera.x) : Math.floor(this.leftBound);
    const visW = camera?.getVisibleWidth ? Math.ceil(camera.getVisibleWidth()) : 480;
    const visH = camera?.getVisibleHeight ? Math.ceil(camera.getVisibleHeight()) : 270;
    const fadeOut = Math.min(1, this.life / 0.14);

    ctx.save();

    // 1. Léger assombrissement dynamique de l'écran pour faire éclater les éclairs 16-bit
    const darkAlpha = 0.34 * fadeOut;
    if (darkAlpha > 0.01) {
      ctx.fillStyle = `rgba(8, 12, 28, ${darkAlpha.toFixed(3)})`;
      ctx.fillRect(camX - 16, -24, visW + 32, visH + 64);
    }

    // 2. Flash électrique de départ
    if (this.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(179, 229, 252, ${this.flashAlpha.toFixed(3)})`;
      ctx.fillRect(camX - 16, -24, visW + 32, visH + 64);
    }

    // 3. Ruban d'éclair horizontal & lignes de vitesse derrière Poppy
    const px = Math.floor(this.player.x + this.player.w / 2);
    const py = Math.floor(this.dashY + this.player.h * 0.55);
    const sx = Math.floor(this.startX + this.player.w / 2);
    if (Math.abs(px - sx) > 4) {
      ctx.save();
      ctx.globalAlpha = 0.85 * fadeOut;
      const minX = Math.min(sx, px);
      const span = Math.abs(px - sx);

      // Halo cyan large
      ctx.fillStyle = 'rgba(2, 136, 209, 0.42)';
      ctx.fillRect(minX, py - 9, span, 18);
      // Cœur bleu électrique
      ctx.fillStyle = 'rgba(79, 195, 247, 0.72)';
      ctx.fillRect(minX, py - 4, span, 8);
      // Éclair blanc crépitant au centre
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const segs = Math.max(4, Math.floor(span / 26));
      for (let i = 0; i <= segs; i++) {
        const rx = sx + ((px - sx) * i) / segs;
        const ry = i === 0 || i === segs ? py : py + ((i % 2 === 0 ? -1 : 1) * (3 + (i % 3)));
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.stroke();

      // Fines lignes de vitesse horizontales
      ctx.fillStyle = 'rgba(224, 247, 250, 0.65)';
      for (let i = 0; i < 6; i++) {
        const ly = Math.floor(this.dashY - 12 + i * 9);
        const lx = minX + ((i * 67 + Math.floor(this.elapsed * 320)) % Math.max(12, span));
        ctx.fillRect(lx, ly, Math.min(34, span), 1);
      }
      ctx.restore();
    }

    // 4. Silhouettes rémanentes bleues/blanches de Poppy en course rapide
    for (const ai of this.afterimages) {
      const spriteKey = `poppy_run_${ai.frameIdx % 4}`;
      const img = assets?.get?.(spriteKey);
      const ax = Math.floor(ai.x + this.player.w / 2);
      const ay = Math.floor(ai.y + this.player.h);
      ctx.save();
      ctx.globalAlpha = ai.alpha * fadeOut;
      ctx.translate(ax, ay);
      if (ai.dir < 0) ctx.scale(-1, 1);
      if (img && img.naturalWidth > 0) {
        ctx.filter = 'brightness(1.8) saturate(0.25) drop-shadow(0 0 2px #4fc3f7)';
        ctx.drawImage(img, -Math.floor(img.width / 2), -img.height);
        ctx.filter = 'none';
      } else {
        ctx.fillStyle = '#4fc3f7';
        ctx.fillRect(-14, -26, 28, 26);
      }
      ctx.restore();
    }

    // 5. Éclairs verticaux & diagonaux foudroyant chaque cible (sol, volants, pylônes, boss)
    for (const b of this.bolts) {
      const ba = Math.min(1, b.life / Math.max(0.01, b.maxLife));
      const mx1 = b.x1 + (b.x2 - b.x1) * 0.35 + (Math.random() * 14 - 7);
      const my1 = b.y1 + (b.y2 - b.y1) * 0.35;
      const mx2 = b.x1 + (b.x2 - b.x1) * 0.70 + (Math.random() * 14 - 7);
      const my2 = b.y1 + (b.y2 - b.y1) * 0.70;
      ctx.save();
      ctx.globalAlpha = ba;
      ctx.strokeStyle = '#4fc3f7';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(mx1, my1);
      ctx.lineTo(mx2, my2);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(mx1, my1);
      ctx.lineTo(mx2, my2);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }
}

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
    label: 'DASH !',
    primary: '#4fc3f7',
    secondary: '#0288d1',
    glow: '#e1f5fe',
    vignetteRgb: '79, 195, 247',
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
 * - Aura géante pulsante + effets actifs puissants propres à Skunk, Poppy et Coco + vignette lumineuse d'écran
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

    // Si le dash éclair initial de Poppy est encore en train de sprinter (0,56 s), on attend sa fin pour éviter tout doublon
    const dashingNow = (game.stormZones || []).some((z) => z.alive && z.type === 'poppy_dash');
    if (dashingNow) return;

    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    const theme = this.getTheme();

    // 1. Destruction automatique des projectiles ennemis au contact de l'aura Overdrive
    const auraClearRadius = this.activeCatId === 'skunk' ? 86 : this.activeCatId === 'poppy' ? 78 : 64;
    for (const ep of game.enemyProjectiles || []) {
      if (!ep.alive) continue;
      const d = Math.hypot(ep.x + (ep.w || 10) / 2 - cx, ep.y + (ep.h || 8) / 2 - cy);
      if (d <= auraClearRadius) {
        ep.alive = false;
        game.particles?.spawnHitSparks?.(ep.x + 5, ep.y + 5, theme.primary, 5);
      }
    }

    // 2. Bonus de vitesse électrique pour Poppy en Mode Foudre (sans modifier catController.js)
    if (this.activeCatId === 'poppy' && Math.abs(player.vx) > 20) {
      const leftB = game.camera?.getLeftBound ? game.camera.getLeftBound() : 0;
      const rightB = game.camera?.getRightBound
        ? game.camera.getRightBound()
        : game.level?.width || 8640;
      player.x = Math.max(
        leftB,
        Math.min(rightB - player.w, player.x + Math.sign(player.vx) * 52 * dt)
      );
    }

    // 3. Traînées de silhouettes fantômes néon (Coco supersonique + Poppy en sprint)
    for (const g of this.afterimages) g.alpha -= dt * 3.8;
    this.afterimages = this.afterimages.filter((g) => g.alpha > 0.04);

    if (this.activeCatId === 'coco' || (this.activeCatId === 'poppy' && Math.abs(player.vx) > 40)) {
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0 && (Math.abs(player.vx) > 25 || !player.onGround)) {
        this.afterimageTimer = this.activeCatId === 'coco' ? 0.048 : 0.075;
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
          tint: this.activeCatId === 'coco' ? (this.afterimages.length % 2 === 0 ? '#80deea' : '#e040fb') : '#4fc3f7',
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
          if (!e.alive || e.transformed) continue;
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
        // POPPY : Éclairs automatiques toutes les 0,55 s sur jusqu'à 2 ennemis proches + étourdissement !
        this.pulseTimer = 0.55;
        this.lastBolts = [];
        const targets = [];
        for (const e of game.enemies || []) {
          if (!e.alive || e.transformed) continue;
          const dist = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy);
          if (dist <= 190 && (!game.camera || game.camera.isVisible(e.x, e.w))) {
            targets.push({ e, dist });
          }
        }
        targets.sort((a, b) => a.dist - b.dist);
        const struck = targets.slice(0, 2);
        for (const item of struck) {
          const e = item.e;
          const tx = e.x + e.w / 2;
          const ty = e.y + e.h * 0.45;
          this.lastBolts.push({ x1: cx, y1: cy - 6, x2: tx, y2: ty });
          e.takeDamage(26 * this.mult, Math.sign(tx - cx || 1) * 110, -90, game, {
            ignoreShield: true,
            stunDuration: 0.65,
          });
          game.particles?.spawnLightningTrail?.(cx, cy - 4, tx, ty);
          game.particles?.spawnHitSparks?.(tx, ty, '#4fc3f7', 6);
        }
        if (game.boss && game.boss.alive && !game.boss.dying) {
          const hb = game.boss.getHitbox();
          const bx = hb.x + hb.w / 2;
          const by = hb.y + hb.h / 2;
          if (Math.hypot(bx - cx, by - cy) <= 215) {
            this.lastBolts.push({ x1: cx, y1: cy - 6, x2: bx, y2: by });
            game.boss.takeDamage(Math.round(22 * this.mult), game);
            game.particles?.spawnLightningTrail?.(cx, cy - 4, bx, by);
          }
        }
        if (this.lastBolts.length > 0) {
          this.boltFlash = 0.2;
          game.audio?.playHit?.();
          game.camera?.shake?.(2.4, 0.09);
        }
      } else {
        // COCO : Éclats supersoniques toutes les 0,62 s qui tailladent les ennemis traversés
        this.pulseTimer = 0.62;
        const r = 84;
        let hitAny = false;
        for (const e of game.enemies || []) {
          if (!e.alive || e.transformed) continue;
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
   * Rendu monde : aura géante Super Saiyan + traînées fantômes + arcs électriques derrière le chat actif.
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

    // 1. Traînées fantômes néon (Coco / Poppy)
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

    // 2. Aura géante Super Saiyan autour du chat actif
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * 0.44;
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, Math.round(28 * pulse), Math.round(32 * pulse), 0, 0, Math.PI * 2);
    ctx.fill();

    // Flammes / pointes d'énergie montantes (style Super Saiyan 16-bit)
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

    // Anneau lumineux au sol sous les pattes
    ctx.globalAlpha = fade * 0.78;
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, Math.min(groundY + 1, feetY + 1), Math.round(26 * pulse), 6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Éclairs crépitants permanents autour de Poppy en Mode Foudre
    if (this.activeCatId === 'poppy') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 3; k++) {
        const ang = this.elapsed * 9 + k * 2.1;
        const sx = cx + Math.cos(ang) * 16;
        const sy = cy + Math.sin(ang) * 14;
        const ex = cx + Math.cos(ang + 1.1) * 28;
        const ey = cy + Math.sin(ang + 1.1) * 22;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo((sx + ex) / 2 + Math.sin(this.elapsed * 45 + k) * 5, (sy + ey) / 2 - 4);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
    }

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

    // 3. Éclairs automatiques actifs de Poppy vers les ennemis
    if (this.boltFlash > 0 && this.lastBolts.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of this.lastBolts) {
        const mx = (b.x1 + b.x2) / 2 + Math.sin(this.elapsed * 60) * 10;
        const my = (b.y1 + b.y2) / 2 - 6;
        ctx.strokeStyle = '#00b0ff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(mx, my);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(mx, my);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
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

  // Bandeau Cut-In géant plein écran (BAWAWWW ! / DASH ! / ZOOMIE !) + micro freeze-frame d'impact (0,14 s)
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
    // 2. POPPY — DASH ! : dash éclair plein écran + 30 s Mode Foudre (aura + éclairs auto + vitesse boostée)
    game.camera?.shake?.(6, 0.3);

    game.stormZones = game.stormZones.filter((z) => z.type !== 'poppy_dash');
    const dash = new PoppyLightningDash(player, game, { mult });
    game.stormZones.push(dash);
    game.particles?.spawnShockwave?.(player.x + player.w / 2, player.y + player.h / 2, '#4fc3f7', 96);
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
