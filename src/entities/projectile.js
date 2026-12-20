// Projectiles joueur (rayon Bretzelisateur spiralé) et ennemis (bulles / plasma Schnoukis)

import { aabbOverlap } from '../core/physics.js';

export class PlayerProjectile {
  constructor(x, y, vx, vy, type = 'bretzel', damage = 24) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.w = 16;
    this.h = 12;
    this.type = type;
    this.damage = damage;
    this.life = 1.1;
    this.alive = true;
    this.phase = Math.random() * Math.PI * 2;
  }

  update(dt, game) {
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.phase += dt * 24;

    if (!game.camera.isVisible(this.x, this.w)) {
      this.alive = false;
      return;
    }

    // Le Bretzelisateur transforme même les projectiles ennemis / de boss en bretzels !
    if (this.type === 'bretzel' || this.type === 'meteor') {
      for (const ep of game.enemyProjectiles) {
        if (ep.alive && aabbOverlap(this, ep)) {
          ep.alive = false;
          game.particles.spawnHitSparks(ep.x + 5, ep.y + 5, '#ffca28', 5);
          if (this.type === 'bretzel') {
            game.audio.playBretzelPop();
            game.score += 50;
          }
        }
      }
    }

    // Impact sur Boss 1 (Amiral Ciboulo)
    if (game.boss && game.boss.alive && aabbOverlap(this, game.boss.getHitbox())) {
      game.boss.takeDamage(this.damage, game);
      if (this.type === 'meteor') {
        game.audio.playExplosion();
        game.camera.shake(6, 0.3);
        game.particles.spawnExplosion(this.x, this.y, 1.6);
      }
      if (this.type !== 'flame') {
        this.alive = false;
        return;
      }
    }

    // Impact sur Schnoukis
    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      if (aabbOverlap(this, enemy)) {
        if (this.type === 'bretzel') {
          enemy.hitByBretzelBeam(this.damage, game);
          this.alive = false;
          return;
        } else if (this.type === 'meteor' || this.type === 'rocket') {
          this._explodeMeteor(game);
          this.alive = false;
          return;
        } else if (this.type === 'laser') {
          enemy.takeDamage(this.damage, Math.sign(this.vx || 1) * 90, -40, game, { ignoreShield: true });
          game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 4);
          // Le Rayon Laser perce les ennemis !
        } else if (this.type === 'gas') {
          enemy.takeDamage(this.damage, Math.sign(this.vx || 1) * 40, -30, game);
          game.particles.spawnFloatingText(enemy.x + enemy.w / 2, enemy.y - 6, 'Zzz', '#a5d6a7');
          this.alive = false;
          return;
        } else {
          enemy.takeDamage(this.damage, Math.sign(this.vx) * 110, -60, game);
          this.alive = false;
          return;
        }
      }
    }

    // Impact sur caisses destructibles & pylônes-boucliers
    for (const crate of game.destructibles) {
      if (crate.alive && aabbOverlap(this, crate)) {
        crate.takeDamage(this.damage, game);
        if (this.type === 'meteor' || this.type === 'rocket') this._explodeMeteor(game);
        if (this.type !== 'laser') {
          this.alive = false;
          return;
        }
      }
    }
  }

  _explodeMeteor(game) {
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    game.audio.playExplosion();
    game.camera.shake(6, 0.3);
    game.particles.spawnExplosion(cx, cy, 1.7);
    game.particles.spawnShockwave(cx, cy, '#ff7043', 90);
    for (const e of game.enemies) {
      if (e.alive && !e.transformed && Math.hypot(e.x - cx, e.y - cy) <= 95) {
        e.takeDamage(this.damage, Math.sign(e.x - cx || 1) * 260, -180, game, { ignoreShield: true });
      }
    }
    for (const d of game.destructibles) {
      if (d.alive && Math.hypot(d.x - cx, d.y - cy) <= 95) {
        d.takeDamage(this.damage, game);
      }
    }
    if (game.boss && game.boss.alive && Math.hypot(game.boss.x - cx, game.boss.y - cy) <= 115) {
      game.boss.takeDamage(this.damage * 0.85, game);
    }
  }

  render(ctx, assets) {
    const cx = Math.floor(this.x + this.w / 2);
    const cy = Math.floor(this.y + this.h / 2);
    const angle = Math.atan2(this.vy, this.vx);

    if (this.type === 'bretzel') {
      // Rayon doré spiralé + mini bretzel (orienté selon la direction du tir)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-12, Math.sin(this.phase) * 4);
      ctx.lineTo(0, 0);
      ctx.stroke();

      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-10, -Math.sin(this.phase) * 4);
      ctx.lineTo(4, 0);
      ctx.stroke();
      ctx.restore();

      const bImg = assets.get('bretzel_small');
      if (bImg) {
        ctx.drawImage(bImg, cx - 7, cy - 6, 14, 12);
      }
    } else if (this.type === 'laser') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = '#29b6f6';
      ctx.fillRect(-14, -3, 28, 6);
      ctx.fillStyle = '#e1f5fe';
      ctx.fillRect(-12, -1, 24, 2);
      ctx.restore();
    } else if (this.type === 'gas') {
      ctx.save();
      ctx.fillStyle = 'rgba(129, 199, 132, 0.75)';
      ctx.beginPath();
      ctx.arc(cx, cy, 7 + Math.sin(this.phase * 0.5) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c8e6c9';
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.type === 'rocket') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = '#ef5350';
      ctx.fillRect(-7, -3, 14, 6);
      ctx.fillStyle = '#ffca28';
      ctx.fillRect(-11, -2, 4, 4);
      ctx.fillStyle = '#eceff1';
      ctx.fillRect(4, -2, 4, 4);
      ctx.restore();
    } else if (this.type === 'flame') {
      ctx.save();
      ctx.fillStyle = '#ff7043';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(cx + Math.sign(this.vx) * 2, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.type === 'meteor') {
      ctx.save();
      ctx.fillStyle = '#d84315';
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffca28';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + 2, cy - 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

export class EnemyProjectile {
  constructor(x, y, vx, vy, type = 'bubble', damage = 14) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.w = 10;
    this.h = 10;
    this.type = type;
    this.damage = damage;
    this.life = 2.4;
    this.alive = true;
  }

  update(dt, game) {
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (!game.camera.isVisible(this.x, this.w)) {
      this.alive = false;
      return;
    }

    const targetBox = game.bob && game.bob.mounted ? game.bob : game.player;
    if (aabbOverlap(this, targetBox)) {
      if (game.bob && game.bob.mounted) {
        game.bob.takeDamage(this.damage, game);
      } else {
        game.player.takeDamage(this.damage, Math.sign(this.vx || 1) * 130, game);
      }
      this.alive = false;
    }
  }

  render(ctx) {
    const cx = Math.floor(this.x + this.w / 2);
    const cy = Math.floor(this.y + this.h / 2);
    ctx.save();
    if (this.type === 'bubble') {
      ctx.fillStyle = 'rgba(128, 222, 234, 0.55)';
      ctx.strokeStyle = '#e0f7fa';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ff5252';
      ctx.fillRect(cx - 4, cy - 2, 8, 4);
      ctx.fillStyle = '#fff59d';
      ctx.fillRect(cx - 2, cy - 1, 4, 2);
    }
    ctx.restore();
  }
}
