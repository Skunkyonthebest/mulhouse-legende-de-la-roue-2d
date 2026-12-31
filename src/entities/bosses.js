// Boss 1 : Amiral Ciboulo (grande soucoupe volante + rayon tracteur sur la Roue de Mulhouse)

import { aabbOverlap } from '../core/physics.js';
import { EnemyProjectile } from './projectile.js';
import { Schnouki } from './schnouki.js';
import { Collectible } from './collectible.js';

export class AmiralCiboulo {
  constructor(arenaLeft, arenaRight, groundY) {
    this.name = 'AMIRAL CIBOULO';
    this.arenaLeft = arenaLeft;
    this.arenaRight = arenaRight;
    this.groundY = groundY;
    this.w = 112;
    this.h = 68;
    this.x = arenaRight - 145;
    this.y = -110; // Arrive depuis le ciel
    this.targetY = 44;

    this.hp = 1380;
    this.maxHp = 1380;
    this.alive = true;
    this.dying = false;
    this.dyingTimer = 0;

    this.phase = 0;
    this.attackTimer = 1.6;
    this.attackPattern = 0;
    this.beamActive = 0;
    this.beamTelegraph = 0;
    this.hitFlash = 0;
    this.entering = true;
    this.boomTick = 0;
    this.charmedTimer = 0;
  }

  getHitbox() {
    return { x: this.x + 12, y: this.y + 8, w: this.w - 24, h: this.h - 12 };
  }

  applyCharm(duration = 1.5, damage = 58, game = null) {
    if (!this.alive || this.dying) return false;
    this.charmedTimer = Math.max(this.charmedTimer || 0, duration);
    this.beamActive = 0;
    this.beamTelegraph = 0;
    this.attackTimer = Math.max(this.attackTimer, duration + 0.35);
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h * 0.45;
    if (damage > 0) this.takeDamage(damage, game);
    game?.particles?.spawnFloatingText?.(cx, Math.max(24, this.y - 6), '♥ OOOOH ! ♥', '#ff80ab');
    game?.particles?.spawnHitSparks?.(cx, cy, '#ff80ab', 10);
    // Lâche 2 bretzels de soin depuis le Boss attendri
    if (game?.collectibles) {
      const dropY = Math.min(this.groundY - 24, this.y + this.h + 10);
      game.collectibles.push(new Collectible(cx - 22, dropY, 'bretzel'));
      game.collectibles.push(new Collectible(cx + 12, dropY, 'bretzel'));
    }
    return true;
  }

  takeDamage(amount, game) {
    if (!this.alive || this.dying) return;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 0.09;
    game.audio.playHit();
    if (amount >= 30) {
      game.loop.triggerHitStop(0.032);
      game.camera.shake(3.0, 0.14);
    } else if (this.isTimeBoss) {
      game.camera.shake(1.2, 0.08);
    }
    game.particles.spawnHitSparks(
      this.x + this.w / 2 + (Math.random() * 30 - 15),
      this.y + this.h / 2,
      '#fff59d',
      4
    );

    if (this.hp <= 0) {
      this.dying = true;
      this.dyingTimer = 2.0;
      this.beamActive = 0;
      this.beamTelegraph = 0;
      game.score += 3500;
      game.loop.triggerHitStop(0.06);
      game.camera.shake(6.5, 0.45);
      game.particles.spawnBigBanner(this.x + this.w / 2, this.y + 12, 'AMIRAL CIBOULO VAINCU !', '#ffca28');
      game.flashInfo.setUrgentMessage("FLASH INFO : L'AMIRAL CIBOULO PREND LA FUITE ! LA ROUE EST SAUVÉE !");
      // Lâche un coffre de bretzels en bonus visuel
      game.collectibles.push(new Collectible(this.x + this.w / 2 - 10, this.y + 40, 'bretzel'));
    }
  }

  update(dt, game) {
    if (!this.alive) return;
    this.phase += dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;

    // Séquence d'explosion finale
    if (this.dying) {
      this.dyingTimer -= dt;
      this.boomTick -= dt;
      this.y += 18 * dt;
      if (this.boomTick <= 0) {
        this.boomTick = 0.18;
        game.audio.playExplosion();
        game.camera.shake(5, 0.2);
        game.particles.spawnExplosion(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          1.3
        );
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        game.audio.playGo();
        if (this.isTimeBoss && game.finale && typeof game.finale.startBobDropOff === 'function') {
          game.finale.startBobDropOff(game);
        } else {
          game.mode = 'victory';
        }
      }
      return;
    }

    // Entrée dramatique depuis le ciel
    if (this.entering) {
      this.y += (this.targetY - this.y) * Math.min(1, dt * 3.5);
      if (Math.abs(this.y - this.targetY) < 2) {
        this.entering = false;
      }
      return;
    }

    // Pilote Schnouki attendri par le Patounage de Poppy (~1,5 s : bercé sur place, ne tire pas)
    if (this.charmedTimer > 0) {
      this.charmedTimer = Math.max(0, this.charmedTimer - dt);
      this.y = this.targetY + Math.sin(this.phase * 5.2) * 5;
      return;
    }

    const enraged = this.hp < this.maxHp * 0.5;
    const sweepSpeed = enraged ? 1.55 : 1.0;

    // Déplacement sinusoidal horizontal au-dessus de la Place de l'Hôtel de Ville
    const center = (this.arenaLeft + this.arenaRight - this.w) / 2;
    const amp = (this.arenaRight - this.arenaLeft - this.w - 30) / 2;
    this.x = center + Math.sin(this.phase * sweepSpeed) * amp;
    this.y = this.targetY + Math.sin(this.phase * 2.4) * 12;

    // Rayon tracteur vertical
    if (this.beamTelegraph > 0) {
      this.beamTelegraph -= dt;
      if (this.beamTelegraph <= 0) {
        this.beamActive = 1.35;
        game.audio.playSuper('skunk');
        game.camera.shake(4, 0.3);
      }
      return;
    }

    if (this.beamActive > 0) {
      this.beamActive -= dt;
      const beamBox = {
        x: this.x + this.w / 2 - 22,
        y: this.y + this.h - 4,
        w: 44,
        h: this.groundY - (this.y + this.h - 4),
      };
      const targetBox =
        game.bob && game.bob.mounted
          ? game.bob
          : game.player.getHurtbox
          ? game.player.getHurtbox()
          : game.player;
      if (aabbOverlap(beamBox, targetBox)) {
        if (game.bob && game.bob.mounted) {
          game.bob.takeDamage(18, game);
        } else {
          game.player.takeDamage(14, (Math.random() > 0.5 ? 1 : -1) * 140, game);
        }
      }
      return;
    }

    // Cycle d'attaques
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.attackPattern = (this.attackPattern + 1) % 3;
      this.attackTimer = enraged ? 1.9 : 2.6;

      if (this.attackPattern === 0) {
        // Salve en éventail vers le joueur
        const sx = this.x + this.w / 2;
        const sy = this.y + this.h - 8;
        const baseAng = Math.atan2(game.player.y - sy, game.player.x - sx);
        const count = enraged ? 5 : 3;
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * 0.24;
          const spd = enraged ? 170 : 145;
          game.enemyProjectiles.push(
            new EnemyProjectile(
              sx,
              sy,
              Math.cos(baseAng + offset) * spd,
              Math.sin(baseAng + offset) * spd,
              i % 2 === 0 ? 'laser' : 'bubble',
              13
            )
          );
        }
        game.audio.playHit();
      } else if (this.attackPattern === 1) {
        // Télégraphe + rayon tracteur
        this.beamTelegraph = 0.65;
        game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 8, 'RAYON TRACTEUR !', '#80deea');
      } else {
        // Largage de renforts Schnoukis (volants en phase aérienne au-dessus du Temps)
        if (game.enemies.length < 3) {
          const dropX = Math.max(this.arenaLeft + 24, Math.min(this.arenaRight - 36, this.x + this.w / 2));
          if (this.isTimeBoss) {
            const airY = 82 + Math.floor(Math.random() * 64);
            const flyer = new Schnouki('volant', dropX, airY);
            flyer.arenaId = 'arena_boss_temps';
            game.enemies.push(flyer);
            game.particles.spawnShockwave(dropX + 12, airY + 12, '#ffca28', 36);
          } else {
            const type = enraged && Math.random() > 0.4 ? 'kamikaze' : 'soldat';
            game.enemies.push(new Schnouki(type, dropX, this.groundY - 34));
            game.particles.spawnShockwave(dropX + 12, this.groundY - 16, '#a5d6a7', 34);
          }
        }
        // Offre une caisse / bretzel occasionnellement
        if (Math.random() < 0.45) {
          game.collectibles.push(new Collectible(this.x + this.w / 2, this.y + this.h, 'bretzel'));
        }
      }
    }
  }

  render(ctx, assets) {
    if (!this.alive) return;
    const cx = Math.floor(this.x + this.w / 2);

    ctx.save();
    // Aura temporelle dorée autour du Boss « au-dessus du Temps »
    if (this.isTimeBoss) {
      ctx.save();
      ctx.translate(cx, Math.floor(this.y + this.h / 2));
      ctx.rotate(this.phase * 0.9);
      ctx.strokeStyle = 'rgba(255, 213, 79, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Rayon tracteur télégraphié ou actif
    if (this.beamTelegraph > 0) {
      ctx.strokeStyle = 'rgba(128, 222, 234, 0.7)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 20, this.y + this.h - 4);
      ctx.lineTo(cx - 20, this.groundY);
      ctx.moveTo(cx + 20, this.y + this.h - 4);
      ctx.lineTo(cx + 20, this.groundY);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (this.beamActive > 0) {
      const grad = ctx.createLinearGradient(0, this.y + this.h - 4, 0, this.groundY);
      grad.addColorStop(0, 'rgba(224, 247, 250, 0.85)');
      grad.addColorStop(0.5, 'rgba(79, 195, 247, 0.5)');
      grad.addColorStop(1, 'rgba(255, 235, 59, 0.35)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 24, Math.floor(this.y + this.h - 6), 48, Math.floor(this.groundY - (this.y + this.h - 6)));

      // Roue de Mulhouse prise dans le rayon tracteur !
      ctx.save();
      ctx.translate(cx, Math.floor(this.y + this.h + 26 + Math.sin(this.phase * 8) * 6));
      ctx.rotate(this.phase * 4);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
        ctx.rotate(Math.PI / 4);
      }
      ctx.restore();
    }

    // Sprite Amiral Ciboulo
    const img = assets.get('boss_ciboulo');
    if (img) {
      const dx = Math.floor(cx - img.width / 2);
      const dy = Math.floor(this.y - 12);
      if (this.hitFlash > 0) ctx.filter = 'brightness(2.6)';
      ctx.drawImage(img, dx, dy);
      ctx.filter = 'none';
    }

    if (this.charmedTimer > 0) {
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < 4; i++) {
        const ang = this.phase * 4.6 + (i * Math.PI) / 2;
        const hx = Math.round(cx + Math.cos(ang) * 44);
        const hy = Math.round(this.y + 24 + Math.sin(ang) * 16);
        ctx.fillStyle = '#000';
        ctx.fillText('♥', hx + 1, hy + 1);
        ctx.fillStyle = i % 2 === 0 ? '#ff80ab' : '#80deea';
        ctx.fillText('♥', hx, hy);
      }
    }
    ctx.restore();
  }
}
