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

  if (cat.id === 'skunk') {
    // 1. SKUNK — BAWAWWW ! : éjection géante + efface TOUS les tirs ennemis + 3 s d'Armure Dorée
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
    // 2. POPPY — DASH ! : dash fulgurant traversant tout l'écran qui élimine tous les ennemis visibles !
    game.camera?.shake?.(6, 0.3);

    if (!game.stormZones) game.stormZones = [];
    game.stormZones = game.stormZones.filter((z) => z.type !== 'poppy_dash');
    const dash = new PoppyLightningDash(player, game, { mult });
    game.stormZones.push(dash);
    game.particles?.spawnShockwave?.(player.x + player.w / 2, player.y + player.h / 2, '#4fc3f7', 96);
    return;
  }

  // 3. COCO — ZOOMIE ! : 4 s de vitesse extrême + 2 clones ninja qui répliquent ses attaques
  game.camera?.shake?.(4, 0.22);
  game.particles?.spawnShockwave?.(player.x + player.w / 2, player.y + player.h / 2, '#80deea', 85);
  player.ninjaModeTimer = 4.0;
  player.airJumpsLeft = Math.max(player.airJumpsLeft || 0, 1);
  if (aimUp) {
    player.vy = -250;
    player.onGround = false;
  }
}
