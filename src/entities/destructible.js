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

