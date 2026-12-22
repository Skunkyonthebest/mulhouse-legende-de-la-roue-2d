// Caisses destructibles style Metal Slug lâchant bretzels, énergie ou Bretzelisateur

import { Collectible } from './collectible.js';

export class DestructibleCrate {
  constructor(x, y, dropType = 'bretzel') {
    this.x = x;
    this.y = y;
    this.w = 34;
    this.h = 32;
    this.hp = 30;
    this.dropType = dropType;
    this.alive = true;
    this.hitFlash = 0;
    this.explodeTimer = 0;
  }

  takeDamage(amount, game) {
    if (!this.alive) return;
    this.hp -= amount;
    this.hitFlash = 0.1;
    game.audio.playHit();
    game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#d7ccc8', 5);

    if (this.hp <= 0) {
      this.alive = false;
      this.explodeTimer = 0.25;
      game.score += 100;
      game.audio.playExplosion();
      game.camera.shake(3, 0.15);
      game.particles.spawnExplosion(this.x + this.w / 2, this.y + this.h / 2, 0.9);
      game.collectibles.push(new Collectible(this.x + 6, this.y + 4, this.dropType));
    }
  }

  update(dt) {
    if (this.hitFlash > 0) this.hitFlash -= dt;
    if (this.explodeTimer > 0) this.explodeTimer -= dt;
  }

  render(ctx, assets) {
    if (!this.alive) {
      if (this.explodeTimer > 0) {
        const expImg = assets.get('crate_explode');
        if (expImg) {
          ctx.drawImage(
            expImg,
            Math.floor(this.x + this.w / 2 - expImg.width / 2),
            Math.floor(this.y + this.h - expImg.height)
          );
        }
      }
      return;
    }

    const img = assets.get('crate_intact');
    if (!img) return;
    const dx = Math.floor(this.x + this.w / 2 - img.width / 2);
    const dy = Math.floor(this.y + this.h - img.height);
    ctx.drawImage(img, dx, dy);

    if (this.hitFlash > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(dx + 4, dy + 4, img.width - 8, img.height - 8);
      ctx.restore();
    }
  }
}

// Pylône-bouclier hexagonal déployé par le Schnouki Technicien
export class ShieldPylon {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.w = 18;
    this.h = 30;
    this.hp = 48;
    this.maxHp = 48;
    this.radius = 96;
    this.alive = true;
    this.hitFlash = 0;
    this.phase = Math.random() * Math.PI * 2;
  }

  takeDamage(amount, game) {
    if (!this.alive) return;
    this.hp -= amount;
    this.hitFlash = 0.12;
    game.audio.playShieldHit();
    game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 6);

    if (this.hp <= 0) {
      this.alive = false;
      game.score += 180;
      game.player.addEnergy(16);
      game.audio.playExplosion();
      game.camera.shake(3, 0.16);
      game.particles.spawnExplosion(this.x + this.w / 2, this.y + this.h / 2, 0.85);
      game.particles.spawnFloatingText(this.x + 8, this.y - 8, 'BOUCLIER BRISÉ !', '#80deea');
    }
  }

  update(dt) {
    this.phase += dt * 4.5;
    if (this.hitFlash > 0) this.hitFlash -= dt;
  }

  protects(enemy) {
    if (!this.alive) return false;
    const dx = enemy.x + enemy.w / 2 - (this.x + this.w / 2);
    const dy = enemy.y + enemy.h / 2 - (this.y + this.h / 2);
    return Math.hypot(dx, dy) <= this.radius;
  }

  render(ctx) {
    if (!this.alive) return;
    const cx = Math.floor(this.x + this.w / 2);
    const by = Math.floor(this.y + this.h);

    ctx.save();
    // Dôme hexagonal pulsant autour du pylône
    const pulse = 0.18 + Math.sin(this.phase) * 0.06;
    ctx.strokeStyle = `rgba(79, 195, 247, ${0.45 + pulse})`;
    ctx.fillStyle = `rgba(79, 195, 247, ${pulse * 0.45})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 6;
      const hx = cx + Math.cos(ang) * 28;
      const hy = by - 16 + Math.sin(ang) * 22;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Base métallique
    ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : '#546e7a';
    ctx.fillRect(cx - 7, by - 6, 14, 6);
    ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : '#90a4ae';
    ctx.fillRect(cx - 4, by - 22, 8, 16);

    // Orbe énergétique sommital
    ctx.fillStyle = '#e0f7fa';
    ctx.beginPath();
    ctx.arc(cx, by - 24, 5 + Math.sin(this.phase * 2) * 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#29b6f6';
    ctx.stroke();

    // Mini barre de vie
    const bw = 20;
    ctx.fillStyle = '#000';
    ctx.fillRect(cx - bw / 2, by - 36, bw, 3);
    ctx.fillStyle = '#4fc3f7';
    ctx.fillRect(cx - bw / 2, by - 36, Math.max(1, Math.floor((this.hp / this.maxHp) * bw)), 3);

    ctx.restore();
  }
}

// Baril explosif interactif : 1 à 2 coups déclenchent une détonation de zone (105 px) + réaction en chaîne
export class ExplosiveBarrel {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.w = 24;
    this.h = 28;
    this.hp = 18;
    this.maxHp = 18;
    this.blastRadius = 105;
    this.blastDamage = 55;
    this.alive = true;
    this.isExplosive = true;
    this.hitFlash = 0;
    this.explodeTimer = 0;
    this.phase = Math.random() * Math.PI * 2;
  }

  takeDamage(amount, game) {
    if (!this.alive) return;
    this.hp -= amount;
    this.hitFlash = 0.12;
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    game.audio?.playHit?.();
    game.particles?.spawnHitSparks?.(cx, cy, '#ffab40', 6);

    if (this.hp <= 0) {
      this.detonate(game);
    }
  }

  detonate(game) {
    if (!this.alive) return;
    this.alive = false;
    this.explodeTimer = 0.28;
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;

    game.score = (game.score || 0) + 120;
    game.audio?.playExplosion?.();
    game.camera?.shake?.(6, 0.28);
    game.particles?.spawnExplosion?.(cx, cy, 1.85);
    game.particles?.spawnShockwave?.(cx, cy, '#ff7043', this.blastRadius);
    game.particles?.spawnFloatingText?.(cx, this.y - 10, 'KABOOM !', '#ff7043');

    // Dégâts de zone sur les Schnoukis proches (sans blesser le joueur)
    for (const enemy of game.enemies || []) {
      if (!enemy.alive || enemy.transformed) continue;
      const ex = enemy.x + enemy.w / 2;
      const ey = enemy.y + enemy.h / 2;
      if (Math.hypot(ex - cx, ey - cy) <= this.blastRadius) {
        const pushDir = ex >= cx ? 1 : -1;
        enemy.takeDamage(this.blastDamage, pushDir * 240, -140, game, { ignoreShield: true });
      }
    }

    // Dégâts au Boss s'il est dans le rayon
    if (game.boss && game.boss.alive) {
      const bx = game.boss.x + game.boss.w / 2;
      const by = game.boss.y + game.boss.h / 2;
      if (Math.hypot(bx - cx, by - cy) <= this.blastRadius + 30) {
        game.boss.takeDamage(this.blastDamage, game);
      }
    }

    // Nettoie les projectiles ennemis dans le souffle
    for (const p of game.enemyProjectiles || []) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - cx, p.y - cy) <= this.blastRadius) {
        p.alive = false;
      }
    }

    // Réaction en chaîne sur les barils et caisses adjacents
    for (const other of game.destructibles || []) {
      if (other === this || !other.alive) continue;
      const ox = other.x + other.w / 2;
      const oy = other.y + other.h / 2;
      if (Math.hypot(ox - cx, oy - cy) <= this.blastRadius) {
        other.takeDamage(45, game);
      }
    }
  }

  update(dt) {
    this.phase += dt * (this.hp < this.maxHp ? 11 : 4.5);
    if (this.hitFlash > 0) this.hitFlash -= dt;
    if (this.explodeTimer > 0) this.explodeTimer -= dt;
  }

  render(ctx, assets) {
    const cx = Math.floor(this.x + this.w / 2);
    const by = Math.floor(this.y + this.h);

    if (!this.alive) {
      if (this.explodeTimer > 0) {
        const ratio = this.explodeTimer / 0.28;
        ctx.save();
        ctx.globalAlpha = Math.min(1, ratio * 1.15);
        const r = Math.floor((1 - ratio) * 46 + 14);
        ctx.fillStyle = '#ff7043';
        ctx.beginPath();
        ctx.arc(cx, by - 14, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff59d';
        ctx.beginPath();
        ctx.arc(cx, by - 14, Math.max(4, Math.floor(r * 0.55)), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    const x = Math.floor(this.x);
    const y = Math.floor(this.y);
    const damaged = this.hp < this.maxHp;

    ctx.save();
    // Ombre au sol
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(x + 2, by - 2, this.w - 4, 3);

    // Corps rouge danger du baril
    ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : '#c62828';
    ctx.fillRect(x + 2, y + 3, this.w - 4, this.h - 5);
    ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : '#ef5350';
    ctx.fillRect(x + 4, y + 4, 6, this.h - 7);
    ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : '#8e0000';
    ctx.fillRect(x + this.w - 6, y + 4, 4, this.h - 7);

    // Cerclages métalliques haut / bas
    ctx.fillStyle = '#455a64';
    ctx.fillRect(x + 1, y + 2, this.w - 2, 3);
    ctx.fillRect(x + 1, by - 5, this.w - 2, 3);
    ctx.fillStyle = '#b0bec5';
    ctx.fillRect(x + 3, y + 2, 8, 1);

    // Bandeau jaune hazard + point d'exclamation pulsant
    const pulse = Math.sin(this.phase) > 0;
    ctx.fillStyle = damaged && pulse ? '#fff59d' : '#ffca28';
    ctx.fillRect(x + 2, y + 10, this.w - 4, 9);

    ctx.fillStyle = '#111111';
    ctx.fillRect(cx - 1, y + 11, 2, 4);
    ctx.fillRect(cx - 1, y + 16, 2, 2);

    // Étincelle si le baril est entamé (prêt à exploser au prochain coup)
    if (damaged) {
      ctx.fillStyle = pulse ? '#fff59d' : '#ff6d00';
      ctx.fillRect(cx - 2, y - 2, 4, 4);
    }

    // Contour pixel art
    ctx.strokeStyle = '#1b1b1b';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 2.5, y + 2.5, this.w - 5, this.h - 4);
    ctx.restore();
  }
}


