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
    this.aoeRadius = opts.aoeRadius || 0;
    this.bossDamageMult = opts.bossDamageMult ?? 1;
    this.homingDelay = opts.homingDelay || 0;
    this.homingTurnRate = opts.homingTurnRate || 12;
    this.homingMaxSpeed = opts.homingMaxSpeed || 420;
    this.age = 0;
    this.alive = true;
    this.phase = Math.random() * Math.PI * 2;
    this._muzzleSpawned = false;
    this.trail = [];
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

  _getGlowColor() {
    switch (this.type) {
      case 'laser':
      case 'poppy_chain':
        return '#4fc3f7';
      case 'coco_claw':
        return '#80deea';
      case 'flame':
      case 'meteor':
      case 'rocket':
      case 'dragon_fireball':
        return '#ff7043';
      case 'dragon_homing':
        return this.color || '#e040fb';
      case 'gas':
        return '#a5d6a7';
      case 'bretzel':
      case 'skunk_seismic':
        return '#ffca28';
      default:
        return this.color || '#fff59d';
    }
  }

  update(dt, game) {
    if (!this._muzzleSpawned) {
      this._muzzleSpawned = true;
      if (game.particles?.spawnMuzzleFlash) {
        const ang = Math.atan2(this.vy, this.vx);
        const sc = this.type === 'meteor' || this.type === 'skunk_seismic' ? 1.35 : 1.0;
        game.particles.spawnMuzzleFlash(
          this.x + this.w * 0.5,
          this.y + this.h * 0.5,
          ang,
          this._getGlowColor(),
          sc
        );
      }
    }

    this.age += dt;
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
      return;
    }

    if (this.type === 'dragon_homing') {
      this._steerDragonHoming(dt, game);
    }

    const maxTrail = this.type === 'dragon_homing' ? 10 : this.type === 'dragon_fireball' ? 6 : 4;
    this.trail.push({ x: this.x + this.w * 0.5, y: this.y + this.h * 0.5 });
    while (this.trail.length > maxTrail) this.trail.shift();

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.phase += dt * 24;

    if (!game.camera.isVisible(this.x, this.w) || this.y < -80 || this.y > 320) {
      this.alive = false;
      return;
    }

    // Le Bretzelisateur, Météore, Méga Boule de Feu et l'Onde sismique de Skunk détruisent les projectiles ennemis !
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
      const bossDmg = Math.max(4, Math.round(this.damage * (this.bossDamageMult ?? 1)));
      game.boss.takeDamage(bossDmg, game);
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
      } else if (this.type === 'dragon_fireball') {
        game.audio?.playExplosion?.();
        game.camera?.shake?.(4.2, 0.18);
        game.particles?.spawnExplosion?.(this.x + this.w / 2, this.y + this.h / 2, 1.35);
        game.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + this.h / 2, '#ffca28', 48);
      } else if (this.type === 'dragon_homing') {
        game.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h / 2, this.color, 7);
        game.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + this.h / 2, this.color, 26);
      }
      if (this.type !== 'flame' && !this.pierce) {
        this.alive = false;
        return;
      }
    }

    // Impact sur Schnoukis (armes dorsales + attaques signatures Skunk / Poppy / Coco + Dragon Spirit)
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
        } else if (this.type === 'dragon_fireball') {
          this._explodeDragonFireball(game, enemy);
          this.alive = false;
          return;
        } else if (this.type === 'dragon_homing') {
          this.hitTargets.add(enemy);
          enemy.takeDamage(this.damage, 0, -80, game, { ignoreShield: true });
          game.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h / 2, this.color, 7);
          game.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + this.h / 2, this.color, 24);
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

  _steerDragonHoming(dt, game) {
    if (this.age < this.homingDelay) return;
    const cx = this.x + this.w * 0.5;
    const cy = this.y + this.h * 0.5;

    // Cherche la cible la plus proche (OVNI prioritaire s'il est proche, sinon Boss Amiral Ciboulo)
    let bestTarget = null;
    let bestDist = Infinity;
    for (const e of game.enemies || []) {
      if (!e.alive || e.transformed) continue;
      if (game.camera && !game.camera.isVisible(e.x, e.w)) continue;
      const d = Math.hypot(e.x + e.w * 0.5 - cx, e.y + e.h * 0.5 - cy);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = { x: e.x + e.w * 0.5, y: e.y + e.h * 0.5 };
      }
    }
    if (!bestTarget && game.boss && game.boss.alive && !game.boss.dying) {
      const hb = game.boss.getHitbox();
      bestTarget = { x: hb.x + hb.w * 0.5, y: hb.y + hb.h * 0.5 };
    }

    const curSpeed = Math.hypot(this.vx, this.vy) || 260;
    const nextSpeed = Math.min(this.homingMaxSpeed, curSpeed + 280 * dt);
    const curAngle = Math.atan2(this.vy, this.vx);
    const desiredAngle = bestTarget
      ? Math.atan2(bestTarget.y - cy, bestTarget.x - cx)
      : -Math.PI / 2;

    let diff = desiredAngle - curAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const maxStep = this.homingTurnRate * dt;
    const newAngle = curAngle + Math.max(-maxStep, Math.min(maxStep, diff));

    this.vx = Math.cos(newAngle) * nextSpeed;
    this.vy = Math.sin(newAngle) * nextSpeed;
  }

  _explodeDragonFireball(game, directEnemy = null) {
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    const radius = this.aoeRadius || 64;
    const isColossal = this.w >= 40;
    game.audio?.playExplosion?.();
    game.camera?.shake?.(isColossal ? 5.2 : 3.2, isColossal ? 0.22 : 0.14);
    game.particles?.spawnExplosion?.(cx, cy, isColossal ? 1.85 : 1.35);
    game.particles?.spawnShockwave?.(cx, cy, '#ffca28', radius);
    game.particles?.spawnHitSparks?.(cx, cy, '#fff59d', isColossal ? 12 : 7);

    if (directEnemy && directEnemy.alive && !directEnemy.transformed) {
      directEnemy.takeDamage(this.damage, 0, -110, game, { ignoreShield: true });
    }
    for (const e of game.enemies || []) {
      if (!e.alive || e.transformed || e === directEnemy) continue;
      const dist = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy);
      if (dist <= radius) {
        e.takeDamage(Math.round(this.damage * 0.85), Math.sign(e.x - cx || 1) * 140, -110, game, {
          ignoreShield: true,
        });
      }
    }
    if (game.boss && game.boss.alive && !game.boss.dying && !this.hitTargets.has(game.boss)) {
      const hb = game.boss.getHitbox();
      const dist = Math.hypot(hb.x + hb.w / 2 - cx, hb.y + hb.h / 2 - cy);
      if (dist <= radius + 24) {
        this.hitTargets.add(game.boss);
        const splashBoss = Math.max(4, Math.round(this.damage * (this.bossDamageMult || 0.45) * 0.65));
        game.boss.takeDamage(splashBoss, game);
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

  _renderPavementBounce(ctx, cx, cy, groundY, isVertical) {
    if (isVertical || cy < groundY - 96 || cy > groundY + 12) return;
    if (this.type === 'gas') return;
    const distRatio = Math.max(0, 1 - Math.abs(groundY - cy) / 96);
    if (distRatio <= 0.05) return;

    const isBig = this.type === 'meteor' || this.type === 'skunk_seismic' || this.type === 'flame';
    const rx = Math.round((isBig ? 22 : 14) * (0.7 + distRatio * 0.4));
    const ry = Math.round((isBig ? 5 : 3.5) * (0.7 + distRatio * 0.3));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (isBig ? 0.28 : 0.2) * distRatio;
    ctx.fillStyle = this._getGlowColor();
    ctx.beginPath();
    ctx.ellipse(cx, Math.round(groundY + 2), rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderLuminousTrail(ctx, color, width = 3) {
    if (!this.trail || this.trail.length < 2) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 1; i < this.trail.length; i++) {
      const ratio = i / this.trail.length;
      ctx.globalAlpha = ratio * 0.42;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, width * ratio);
      ctx.beginPath();
      ctx.moveTo(Math.round(this.trail[i - 1].x), Math.round(this.trail[i - 1].y));
      ctx.lineTo(Math.round(this.trail[i].x), Math.round(this.trail[i].y));
      ctx.stroke();
    }
    ctx.restore();
  }

  render(ctx, assets, groundY = 236, isVertical = false) {
    const cx = Math.floor(this.x + this.w / 2);
    const cy = Math.floor(this.y + this.h / 2);
    const angle = Math.atan2(this.vy, this.vx);

    // Reflet lumineux dynamique sur les pavés sous les projectiles puissants
    this._renderPavementBounce(ctx, cx, cy, groundY, isVertical);

    if (this.type === 'skunk_seismic') {
      const alpha = Math.min(1, (this.life / this.maxLife) * 2.2);
      this._renderLuminousTrail(ctx, '#ffca28', 6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Halo additif doré autour de l'onde sismique
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.4;
      ctx.strokeStyle = '#ff9800';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(-4, 0, 14, -Math.PI * 0.46, Math.PI * 0.46);
      ctx.stroke();
      ctx.restore();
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
      this._renderLuminousTrail(ctx, '#4fc3f7', 4.5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Aura + éclair électrique crépitant cyan/blanc
      ctx.strokeStyle = 'rgba(79, 195, 247, 0.45)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(-4, 4);
      ctx.lineTo(2, -4);
      ctx.lineTo(9, 1);
      ctx.stroke();
      ctx.strokeStyle = '#4fc3f7';
      ctx.lineWidth = 3;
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
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(7, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (this.type === 'coco_claw') {
      const alpha = Math.min(1, (this.life / this.maxLife) * 2.5);
      this._renderLuminousTrail(ctx, '#80deea', 3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Lame d'air ninja effilée cyan/blanc
      ctx.strokeStyle = '#80deea';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-2, 0, 7, -Math.PI * 0.4, Math.PI * 0.4);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(7, 0);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (this.type === 'paw_wave') {
      const ang = Math.atan2(this.vy, this.vx);
      const radius = Math.max(8, this.h * 0.55);
      const alpha = Math.min(1, (this.life / this.maxLife) * 2.2);
      this._renderLuminousTrail(ctx, this.color, 4);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(ang);

      // Onde statique en croissant (lueur externe + cœur lumineux + 3 griffures)
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 4;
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
      // Rayon doré spiralé + halo chaud + mini bretzel
      this._renderLuminousTrail(ctx, '#ffca28', 3.5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-13, Math.sin(this.phase) * 4);
      ctx.lineTo(0, 0);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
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
      this._renderLuminousTrail(ctx, '#29b6f6', 5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Gaine lumineuse externe + cœur laser blanc
      ctx.fillStyle = 'rgba(41, 182, 246, 0.38)';
      ctx.fillRect(-18, -5, 34, 10);
      ctx.fillStyle = '#29b6f6';
      ctx.fillRect(-15, -3, 30, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-12, -1, 25, 2);
      ctx.restore();
    } else if (this.type === 'gas') {
      ctx.save();
      const rad = 7 + Math.sin(this.phase * 0.5) * 1.5;
      ctx.fillStyle = 'rgba(129, 199, 132, 0.32)';
      ctx.beginPath();
      ctx.arc(cx, cy, rad + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(129, 199, 132, 0.78)';
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8f5e9';
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.type === 'rocket') {
      this._renderLuminousTrail(ctx, '#ffab40', 4);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Flamme de tuyère vive
      const flameLen = 6 + Math.sin(this.phase * 1.8) * 3;
      ctx.fillStyle = '#ff7043';
      ctx.fillRect(-9 - flameLen, -3, flameLen + 2, 6);
      ctx.fillStyle = '#fff59d';
      ctx.fillRect(-8 - flameLen * 0.6, -1, flameLen * 0.6 + 2, 2);
      // Corps métallique roquette + ogive
      ctx.fillStyle = '#211824';
      ctx.fillRect(-8, -4, 16, 8);
      ctx.fillStyle = '#ef5350';
      ctx.fillRect(-7, -3, 12, 6);
      ctx.fillStyle = '#eceff1';
      ctx.fillRect(4, -2, 4, 4);
      ctx.fillStyle = '#ffca28';
      ctx.fillRect(-7, -1, 4, 2);
      ctx.restore();
    } else if (this.type === 'flame') {
      this._renderLuminousTrail(ctx, '#ff7043', 6);
      const pulse = Math.sin(this.phase * 1.4) * 1.3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255, 87, 34, 0.42)';
      ctx.beginPath();
      ctx.arc(cx, cy, 11 + pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff7043';
      ctx.beginPath();
      ctx.arc(cx, cy, 8 + pulse * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(angle) * 2, cy + Math.sin(angle) * 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(angle) * 3, cy + Math.sin(angle) * 3, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.type === 'meteor') {
      this._renderLuminousTrail(ctx, '#ff9800', 11);
      const pulse = Math.sin(this.phase * 1.6) * 1.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255, 87, 34, 0.42)';
      ctx.beginPath();
      ctx.arc(cx, cy, 17 + pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e64a19';
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffca28';
      ctx.beginPath();
      ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + 2, cy - 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.type === 'dragon_fireball') {
      // Méga Boule de Feu solaire démesurée (30 -> 44 px de diamètre !)
      const r = Math.max(13, Math.round(this.w * 0.5));
      this._renderLuminousTrail(ctx, '#ff7043', Math.round(r * 1.15));
      const pulse = Math.sin(this.phase * 1.7) * 2.2;
      ctx.save();
      // Couronne externe sombre/rouge pour un contraste explosif sur les vitraux
      ctx.fillStyle = 'rgba(183, 28, 28, 0.55)';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 5 + pulse * 0.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      // Sillage de flammes crépitantes vers l'arrière
      ctx.fillStyle = 'rgba(255, 87, 34, 0.72)';
      ctx.beginPath();
      ctx.ellipse(
        cx - Math.cos(angle) * (r * 0.55),
        cy - Math.sin(angle) * (r * 0.55),
        r * 0.85,
        r * 1.28 + pulse,
        angle + Math.PI / 2,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Sphère solaire orange flamboyante
      ctx.fillStyle = '#ff5722';
      ctx.beginPath();
      ctx.arc(cx, cy, r + pulse * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Langues solaires tournantes autour de la boule
      ctx.fillStyle = '#ffab00';
      for (let k = 0; k < 4; k++) {
        const a = this.phase * 0.55 + (k * Math.PI) / 2;
        const fx = cx + Math.cos(a) * (r * 0.62);
        const fy = cy + Math.sin(a) * (r * 0.62);
        ctx.beginPath();
        ctx.arc(fx, fy, Math.max(4, Math.round(r * 0.36)), 0, Math.PI * 2);
        ctx.fill();
      }

      // Anneau doré incandescent
      ctx.fillStyle = '#ffea00';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.round(r * 0.68), 0, Math.PI * 2);
      ctx.fill();

      // Noyau blanc brûlant
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(angle) * 2, cy + Math.sin(angle) * 2, Math.round(r * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.type === 'dragon_homing') {
      // Essaim Tête Chercheuse plasma façon Macross (longue traînée courbe néon + ogive brillante)
      const col = this.color || '#e040fb';
      const altCol = col === '#76ff03' ? '#e040fb' : '#76ff03';
      if (this.trail.length >= 2) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (let i = 1; i < this.trail.length; i++) {
          const ratio = i / this.trail.length;
          ctx.globalAlpha = ratio * 0.72;
          ctx.strokeStyle = i % 2 === 0 ? col : altCol;
          ctx.lineWidth = Math.max(1.5, 6.5 * ratio);
          ctx.beginPath();
          ctx.moveTo(Math.round(this.trail[i - 1].x), Math.round(this.trail[i - 1].y));
          ctx.lineTo(Math.round(this.trail[i].x), Math.round(this.trail[i].y));
          ctx.stroke();
          // Fil blanc central de la traînée
          ctx.globalAlpha = ratio * 0.85;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1, 2.2 * ratio);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.globalCompositeOperation = 'lighter';
      // Halo néon de verrouillage
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      // Ogive flèche plasma démesurée
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-5, -5.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-2, -2.8);
      ctx.lineTo(-1, 0);
      ctx.lineTo(-2, 2.8);
      ctx.closePath();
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
    this.phase = Math.random() * Math.PI * 2;
    this.trail = [];
  }

  update(dt, game) {
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
      return;
    }

    this.trail.push({ x: this.x + this.w * 0.5, y: this.y + this.h * 0.5 });
    if (this.trail.length > 3) this.trail.shift();

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.phase += dt * 18;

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
    const pulse = 0.78 + 0.22 * Math.sin(this.phase);

    ctx.save();
    if (this.type === 'bubble') {
      // Sillage discret derrière la bulle ennemie
      for (let i = 0; i < this.trail.length; i++) {
        const pt = this.trail[i];
        ctx.fillStyle = `rgba(255, 64, 129, ${((i + 1) / (this.trail.length + 1)) * 0.25})`;
        ctx.beginPath();
        ctx.arc(Math.round(pt.x), Math.round(pt.y), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Lueur de contraste danger magenta + contour sombre fin (lisibilité maximale sur mobile)
      ctx.fillStyle = `rgba(255, 64, 129, ${(0.38 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1a0e26';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(128, 222, 234, 0.85)';
      ctx.strokeStyle = '#ff80ab';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Reflet spéculaire net
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 2, cy - 2, 2, 2);
    } else {
      // Laser ennemi ultra-lisible : traînée cramoisie + contour sombre + cœur incandescent
      const angle = Math.atan2(this.vy, this.vx);
      if (this.trail.length >= 2) {
        ctx.strokeStyle = 'rgba(255, 23, 68, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(Math.round(this.trail[0].x), Math.round(this.trail[0].y));
        ctx.lineTo(cx, cy);
        ctx.stroke();
      }

      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = `rgba(255, 23, 68, ${(0.42 * pulse).toFixed(3)})`;
      ctx.fillRect(-7, -4, 14, 8);
      ctx.fillStyle = '#1a0a18';
      ctx.fillRect(-5, -3, 10, 6);
      ctx.fillStyle = '#ff1744';
      ctx.fillRect(-4, -2, 8, 4);
      ctx.fillStyle = '#fff59d';
      ctx.fillRect(-3, -1, 6, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, -1, 2, 2);
    }
    ctx.restore();
  }
}
