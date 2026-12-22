// Projectiles joueur (rayon Bretzelisateur spiralé) et ennemis (bulles / plasma Schnoukis)

import { aabbOverlap } from '../core/physics.js';

export class PlayerProjectile {
  constructor(x, y, vx, vy, type = 'bretzel', damage = 24, opts = {}) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.w = opts.w || 16;
    this.h = opts.h || 12;
    this.type = type;
    this.damage = damage;
    this.life = opts.life || 1.1;
    this.maxLife = this.life;
    this.color = opts.color || '#80deea';
    this.knockback = opts.knockback || 110;
    this.ignoreTargets = opts.ignoreTargets || null;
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
    if (
      game.boss &&
      game.boss.alive &&
      !(this.ignoreTargets && this.ignoreTargets.has(game.boss)) &&
      aabbOverlap(this, game.boss.getHitbox())
    ) {
      game.boss.takeDamage(this.damage, game);
      if (this.type === 'paw_wave') game.player.addEnergy(8);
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

    // Impact sur Schnoukis (transformation bretzel, laser perçant, gaz, roquette ou onde de patte)
    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      if (this.ignoreTargets && this.ignoreTargets.has(enemy)) continue;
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
          const dirX = Math.sign(this.vx) || game.player.facing;
          enemy.takeDamage(this.damage, dirX * this.knockback, -75, game);
          if (this.type === 'paw_wave') {
            game.player.addEnergy(8);
            game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, this.color, 5);
          }
          this.alive = false;
          return;
        }
      }
    }

    // Impact sur caisses destructibles & pylônes-boucliers
    for (const crate of game.destructibles) {
      if (this.ignoreTargets && this.ignoreTargets.has(crate)) continue;
      if (crate.alive && aabbOverlap(this, crate)) {
        crate.takeDamage(this.damage, game);
        if (this.type === 'paw_wave') game.player.addEnergy(5);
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

    if (this.type === 'paw_wave') {
      const ang = Math.atan2(this.vy, this.vx);
      const radius = Math.max(8, this.h * 0.55);
      const alpha = Math.min(1, (this.life / this.maxLife) * 2.2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(ang);

      // Onde statique en croissant (lueur externe + cœur lumineux + 3 griffures)
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(-3, 0, radius, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-1, 0, radius * 0.82, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.stroke();

      // Petits traits d'énergie traînants
      ctx.fillStyle = this.color;
      ctx.fillRect(-10, -4, 5, 1.5);
      ctx.fillRect(-12, 0, 6, 1.5);
      ctx.fillRect(-10, 3, 5, 1.5);
      ctx.restore();
      return;
    }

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

export const ENEMY_PROJECTILE_SPECS = {
  bubble: { w: 10, h: 8 },
  laser: { w: 10, h: 6 },
};

export class EnemyProjectile {
  constructor(x, y, vx, vy, type = 'bubble', damage = 14) {
    const spec = ENEMY_PROJECTILE_SPECS[type] || ENEMY_PROJECTILE_SPECS.bubble;
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.w = spec.w;
    this.h = spec.h;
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

    const targetBox =
      game.bob && game.bob.mounted
        ? game.bob
        : game.player.getHurtbox
        ? game.player.getHurtbox()
        : game.player;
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
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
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
