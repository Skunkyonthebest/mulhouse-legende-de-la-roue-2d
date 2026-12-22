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
    this.hitTargets = new Set(opts.ignoreTargets || []);
    this.pierce = Boolean(opts.pierce);
    this.clearsEnemyProjectiles = Boolean(opts.clearsEnemyProjectiles);
    this.chainCount = opts.chainCount || 0;
    this.chainRadius = opts.chainRadius || 115;
    this.stunDuration = opts.stunDuration || 0;
    this.alive = true;
    this.phase = Math.random() * Math.PI * 2;
  }

  _triggerChainLightning(primaryTarget, game) {
    if (this.chainCount <= 0 || !game.enemies) return;
    const hitSet = new Set([primaryTarget]);
    let current = primaryTarget;
    const secDmg = Math.max(4, Math.round(this.damage * 0.65));

    for (let bounce = 0; bounce < this.chainCount; bounce++) {
      const cx = current.x + current.w / 2;
      const cy = current.y + current.h / 2;
      let next = null;
      let bestDist = this.chainRadius;

      for (const candidate of game.enemies) {
        if (!candidate.alive || candidate.transformed || hitSet.has(candidate)) continue;
        const d = Math.hypot(candidate.x + candidate.w / 2 - cx, candidate.y + candidate.h / 2 - cy);
        if (d <= bestDist) {
          bestDist = d;
          next = candidate;
        }
      }
      if (!next) break;

      hitSet.add(next);
      if (game.particles?.spawnLightningTrail) {
        game.particles.spawnLightningTrail(cx, cy, next.x + next.w / 2, next.y + next.h / 2);
      }
      const dirX = Math.sign(next.x - cx) || 1;
      next.takeDamage(secDmg, dirX * 70, -45, game, {
        partialShieldPierce: true,
        stunDuration: Math.max(0.4, this.stunDuration * 0.8),
      });
      if (game.player?.addEnergy) game.player.addEnergy(5);
      current = next;
    }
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

    // Le Bretzelisateur, Météore et l'Onde sismique de Skunk détruisent les projectiles ennemis !
    if (
      this.type === 'bretzel' ||
      this.type === 'meteor' ||
      this.type === 'skunk_seismic' ||
      this.clearsEnemyProjectiles
    ) {
      for (const ep of game.enemyProjectiles || []) {
        if (ep.alive && aabbOverlap(this, ep)) {
          ep.alive = false;
          game.particles.spawnHitSparks(ep.x + 5, ep.y + 5, '#ffca28', 5);
          if (this.type === 'bretzel') {
            game.audio.playBretzelPop();
            game.score += 50;
          } else if (this.type === 'skunk_seismic') {
            game.score = (game.score || 0) + 25;
          }
        }
      }
    }

    // Impact sur Boss 1 (Amiral Ciboulo)
    if (
      game.boss &&
      game.boss.alive &&
      !this.hitTargets.has(game.boss) &&
      aabbOverlap(this, game.boss.getHitbox())
    ) {
      this.hitTargets.add(game.boss);
      game.boss.takeDamage(this.damage, game);
      if (
        this.type === 'paw_wave' ||
        this.type === 'skunk_seismic' ||
        this.type === 'poppy_chain' ||
        this.type === 'coco_claw'
      ) {
        game.player.addEnergy(this.type === 'coco_claw' ? 4 : 8);
      }
      if (this.type === 'meteor') {
        game.audio.playExplosion();
        game.camera.shake(6, 0.3);
        game.particles.spawnExplosion(this.x, this.y, 1.6);
      }
      if (this.type !== 'flame' && !this.pierce) {
        this.alive = false;
        return;
      }
    }

    // Impact sur Schnoukis (armes dorsales + attaques signatures Skunk / Poppy / Coco)
    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      if (this.hitTargets.has(enemy)) continue;
      if (aabbOverlap(this, enemy)) {
        if (this.type === 'bretzel') {
          enemy.hitByFoodWeapon(this.damage, 'bretzel', game);
          this.alive = false;
          return;
        } else if (this.type === 'meteor' || this.type === 'rocket') {
          this._explodeMeteor(game, { foodType: this.type === 'rocket' ? 'choucroute' : null });
          this.alive = false;
          return;
        } else if (this.type === 'laser') {
          this.hitTargets.add(enemy);
          enemy.hitByFoodWeapon(this.damage, 'kougelhopf', game, { ignoreShield: true });
          game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 4);
          // Le Rayon Laser perce les ennemis et transforme au KO en Kougelhopf !
        } else if (this.type === 'gas') {
          enemy.hitByFoodWeapon(this.damage, 'munster', game, { sleepDuration: 2.5 });
          game.particles.spawnFloatingText(enemy.x + enemy.w / 2, enemy.y - 6, 'Zzz', '#a5d6a7');
          this.alive = false;
          return;
        } else if (this.type === 'skunk_seismic') {
          // Skunk : onde sismique lourde perforante (traverse les ennemis + fort recul)
          this.hitTargets.add(enemy);
          const dirX = Math.sign(this.vx) || game.player.facing;
          enemy.takeDamage(this.damage, dirX * this.knockback, -110, game);
          game.player.addEnergy(8);
          game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#ffca28', 6);
        } else if (this.type === 'poppy_chain') {
          // Poppy : éclair en chaîne + micro-stun + perçage partiel de bouclier
          this.hitTargets.add(enemy);
          const dirX = Math.sign(this.vx) || game.player.facing;
          enemy.takeDamage(this.damage, dirX * this.knockback, -60, game, {
            partialShieldPierce: true,
            stunDuration: this.stunDuration || 0.55,
          });
          game.player.addEnergy(8);
          game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 6);
          this._triggerChainLightning(enemy, game);
          this.alive = false;
          return;
        } else if (this.type === 'coco_claw') {
          // Coco : lame d'air rapide issue de sa triple rafale
          this.hitTargets.add(enemy);
          const dirX = Math.sign(this.vx) || game.player.facing;
          enemy.takeDamage(this.damage, dirX * this.knockback, -55, game);
          game.player.addEnergy(4);
          game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#80deea', 4);
          this.alive = false;
          return;
        } else {
          this.hitTargets.add(enemy);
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
      if (this.hitTargets.has(crate)) continue;
      if (crate.alive && aabbOverlap(this, crate)) {
        this.hitTargets.add(crate);
        crate.takeDamage(this.damage, game);
        if (
          this.type === 'paw_wave' ||
          this.type === 'skunk_seismic' ||
          this.type === 'poppy_chain' ||
          this.type === 'coco_claw'
        ) {
          game.player.addEnergy(4);
        }
        if (this.type === 'meteor' || this.type === 'rocket') {
          this._explodeMeteor(game, { foodType: this.type === 'rocket' ? 'choucroute' : null });
        }
        if (this.type !== 'laser' && !this.pierce) {
          this.alive = false;
          return;
        }
      }
    }
  }

  _explodeMeteor(game, opts = {}) {
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    game.audio.playExplosion();
    game.camera.shake(6, 0.3);
    game.particles.spawnExplosion(cx, cy, 1.7);
    game.particles.spawnShockwave(cx, cy, '#ff7043', 90);
    for (const e of game.enemies) {
      if (e.alive && !e.transformed && Math.hypot(e.x - cx, e.y - cy) <= 95) {
        if (opts.foodType && e.hitByFoodWeapon) {
          e.hitByFoodWeapon(this.damage, opts.foodType, game, { ignoreShield: true });
        } else {
          e.takeDamage(this.damage, Math.sign(e.x - cx || 1) * 260, -180, game, { ignoreShield: true });
        }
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

    if (this.type === 'skunk_seismic') {
      const alpha = Math.min(1, (this.life / this.maxLife) * 2.2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Double onde sismique dorée épaisse (perforante + anti-projectiles)
      ctx.strokeStyle = '#ff9800';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(-4, 0, 14, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.strokeStyle = '#ffeb3b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-1, 0, 11, -Math.PI * 0.4, Math.PI * 0.4);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(2, 0, 8, -Math.PI * 0.34, Math.PI * 0.34);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (this.type === 'poppy_chain') {
      const alpha = Math.min(1, (this.life / this.maxLife) * 2.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Éclair électrique crépitant cyan/blanc
      ctx.strokeStyle = '#4fc3f7';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(-4, 4);
      ctx.lineTo(2, -4);
      ctx.lineTo(9, 1);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-9, -1);
      ctx.lineTo(-4, 3);
      ctx.lineTo(2, -3);
      ctx.lineTo(9, 0);
      ctx.stroke();
      ctx.fillStyle = '#e1f5fe';
      ctx.beginPath();
      ctx.arc(6, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (this.type === 'coco_claw') {
      const alpha = Math.min(1, (this.life / this.maxLife) * 2.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Lame d'air ninja effilée cyan/blanc
      ctx.strokeStyle = '#80deea';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-2, 0, 7, -Math.PI * 0.38, Math.PI * 0.38);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.restore();
      return;
    }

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
