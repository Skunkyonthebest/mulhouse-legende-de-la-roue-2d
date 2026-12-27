// Boss mécanique du Mont Sainte-Odile : FOREUSE HYDRO-SCHNOUKI
// Machine blindée à chenilles qui pompe la source et encercle la statue de Sainte Odile.
// Compatible 100 % avec le moteur de combat existant (getHitbox, takeDamage, update, render).

import { aabbOverlap } from '../../../core/physics.js';
import { EnemyProjectile } from '../../../entities/projectile.js';
import { Schnouki } from '../../../entities/schnouki.js';
import { Collectible } from '../../../entities/collectible.js';

export class ForeuseHydroSchnouki {
  constructor(arenaLeft, arenaRight, groundY) {
    this.name = 'FOREUSE HYDRO-SCHNOUKI';
    this.arenaLeft = arenaLeft;
    this.arenaRight = arenaRight;
    this.groundY = groundY;

    this.w = 82;
    this.h = 68;
    this.x = arenaRight - 142;
    this.y = -90; // Descente lourde sur la terrasse
    this.targetY = groundY - this.h;

    this.hp = 920;
    this.maxHp = 920;
    this.alive = true;
    this.dying = false;
    this.dyingTimer = 0;

    this.entering = true;
    this.phase = 1;
    this.animTime = 0;
    this.hitFlash = 0;
    this.boomTick = 0;

    // Bouclier hydraulique destructible en Phase 2
    this.shieldHp = 0;
    this.shieldMaxHp = 110;
    this.shieldCooldown = 9.0;

    // Patterns télégraphiés (zéro chrono d'échec, rythme lisible)
    this.attackTimer = 1.5;
    this.attackIndex = 0;
    this.telegraphType = null; // 'hydro_jet' | 'drill_wave' | 'charge'
    this.telegraphTimer = 0;
    this.chargeVx = 0;
    this.chargeTimer = 0;
    this.homeX = arenaRight - 152;
    this.reinforceTimer = 11.0;
  }

  getHitbox() {
    return {
      x: this.x + 8,
      y: this.y + 8,
      w: this.w - 16,
      h: this.h - 10,
    };
  }

  takeDamage(amount, game) {
    if (!this.alive || this.dying) return;
    let dmg = amount;
    if (this.shieldHp > 0) {
      const absorbed = Math.min(this.shieldHp, dmg);
      this.shieldHp -= absorbed;
      dmg = Math.max(2, Math.round((amount - absorbed) * 0.55));
      game?.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + 24, '#80deea', 5);
      if (this.shieldHp <= 0) {
        game?.audio?.playExplosion?.();
        game?.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + 34, '#4fc3f7', 64);
        game?.particles?.emitFloatingText?.(
          this.x + this.w / 2,
          this.y - 6,
          'BOUCLIER BRISÉ !',
          '#69f0ae'
        );
      }
    }

    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlash = 0.09;
    game?.audio?.playHit?.();
    if (dmg >= 28) {
      game?.loop?.triggerHitStop?.(0.03);
      game?.camera?.shake?.(2.8, 0.14);
    }
    game?.particles?.spawnHitSparks?.(
      this.x + this.w / 2 + (Math.random() * 24 - 12),
      this.y + this.h / 2,
      '#fff59d',
      4
    );

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      this.shieldHp = this.shieldMaxHp;
      this.shieldCooldown = 10.5;
      game?.camera?.shake?.(4, 0.28);
      game?.particles?.emitFloatingText?.(
        this.x + this.w / 2,
        this.y - 12,
        'SURPRESSION PHASE 2 !',
        '#4fc3f7'
      );
      // Lâche un kougelhopf pour aider le trio
      game?.collectibles?.push?.(
        new Collectible(this.arenaLeft + 140, this.groundY - 30, 'kougelhopf')
      );
    }

    if (this.hp <= 0) {
      this.dying = true;
      this.dyingTimer = 1.9;
      this.shieldHp = 0;
      this.telegraphType = null;
      game?.audio?.playExplosion?.();
      game?.camera?.shake?.(6, 0.55);
      if (game) game.score = (game.score || 0) + 3000;
    }
  }

  update(dt, game) {
    if (!this.alive) return;
    this.animTime += dt;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);

    // Séquence d'explosions Metal Slug à la destruction
    if (this.dying) {
      this.dyingTimer -= dt;
      this.boomTick -= dt;
      if (this.boomTick <= 0) {
        this.boomTick = 0.22;
        const bx = this.x + 12 + Math.random() * (this.w - 24);
        const by = this.y + 10 + Math.random() * (this.h - 20);
        game?.particles?.spawnExplosion?.(bx, by, 1.15);
        game?.audio?.playExplosion?.();
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        game?.particles?.spawnExplosion?.(this.x + this.w / 2, this.y + this.h / 2, 1.8);
      }
      return;
    }

    // Descente d'arrivée sur la terrasse
    if (this.entering) {
      this.y += 170 * dt;
      if (this.y >= this.targetY) {
        this.y = this.targetY;
        this.entering = false;
        game?.camera?.shake?.(5, 0.35);
        game?.audio?.playExplosion?.();
        game?.particles?.spawnDust?.(this.x + this.w / 2, this.groundY, 10);
      }
      return;
    }

    // Recharge périodique du bouclier en Phase 2
    if (this.phase >= 2 && this.shieldHp <= 0) {
      this.shieldCooldown -= dt;
      if (this.shieldCooldown <= 0) {
        this.shieldHp = Math.round(this.shieldMaxHp * 0.75);
        this.shieldCooldown = 12.0;
        game?.particles?.emitFloatingText?.(
          this.x + this.w / 2,
          this.y - 8,
          'BOUCLIER HYDRO !',
          '#80deea'
        );
      }
    }

    // Renfort léger occasionnel + plat alsacien
    this.reinforceTimer -= dt;
    if (this.reinforceTimer <= 0) {
      this.reinforceTimer = this.phase >= 2 ? 11.5 : 14.5;
      const aliveMinions = (game?.enemies || []).filter((e) => e.alive).length;
      if (aliveMinions < 2 && game?.enemies) {
        const spawnX = this.arenaLeft + 52;
        const minion = new Schnouki(this.phase >= 2 ? 'volant' : 'soldat', spawnX, this.groundY - 40);
        minion.arenaId = 'boss_hohenbourg';
        game.enemies.push(minion);
      }
      if (game?.collectibles && game.collectibles.length < 2) {
        game.collectibles.push(
          new Collectible(this.arenaLeft + 92 + Math.random() * 140, this.groundY - 30, 'bretzel')
        );
      }
    }

    // Charge foreuse active
    if (this.chargeTimer > 0) {
      this.chargeTimer -= dt;
      this.x += this.chargeVx * dt;
      const minX = this.arenaLeft + 24;
      const maxX = this.arenaRight - this.w - 64;
      if (this.x < minX) {
        this.x = minX;
        this.chargeVx = Math.abs(this.chargeVx) * 0.65;
        game?.camera?.shake?.(3.2, 0.16);
      } else if (this.x > maxX) {
        this.x = maxX;
        this.chargeTimer = 0;
      }
      if (Math.random() < 0.45) {
        game?.particles?.spawnDust?.(this.x + this.w / 2, this.groundY, 2);
      }
    } else {
      // Glisse doucement vers sa position d'ancrage devant le piédestal
      const desiredX = this.homeX + Math.sin(this.animTime * 1.4) * 18;
      this.x += (desiredX - this.x) * Math.min(1, dt * 2.6);
    }

    // Télégraphe & exécution des attaques
    if (this.telegraphType) {
      this.telegraphTimer -= dt;
      if (this.telegraphTimer <= 0) {
        this._executeAttack(this.telegraphType, game);
        this.telegraphType = null;
      }
    } else {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        const patterns =
          this.phase >= 2
            ? ['hydro_jet', 'drill_wave', 'charge']
            : ['hydro_jet', 'drill_wave'];
        this.telegraphType = patterns[this.attackIndex % patterns.length];
        this.attackIndex += 1;
        this.telegraphTimer = this.phase >= 2 ? 0.52 : 0.68;
        this.attackTimer = this.phase >= 2 ? 2.15 : 2.65;
      }
    }

    // Contact direct avec le chat actif (respecte la garde et l'invincibilité)
    if (game?.player && aabbOverlap(this.getHitbox(), game.player.getHurtbox())) {
      game.player.takeDamage(16, game, this.x + this.w / 2);
    }
  }

  _executeAttack(type, game) {
    if (!game?.enemyProjectiles) return;
    if (type === 'hydro_jet') {
      // Salve de 3 jets d'eau haute pression en éventail lisible
      const count = this.phase >= 2 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const angle = Math.PI + (i - (count - 1) / 2) * 0.18;
        const speed = this.phase >= 2 ? 158 : 138;
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed * 0.55;
        game.enemyProjectiles.push(
          new EnemyProjectile(this.x + 8, this.y + 22, vx, vy, 12, '#29b6f6', 'bubble')
        );
      }
      game?.audio?.playBretzelBeam?.();
    } else if (type === 'drill_wave') {
      // Onde de forage rasant le sol (à sauter !)
      game.camera?.shake?.(3.5, 0.22);
      game.particles?.spawnDust?.(this.x + 6, this.groundY, 8);
      game.enemyProjectiles.push(
        new EnemyProjectile(this.x + 4, this.groundY - 12, -162, 0, 14, '#ffca28', 'laser')
      );
      if (this.phase >= 2) {
        game.enemyProjectiles.push(
          new EnemyProjectile(this.x + 4, this.groundY - 24, -142, 0, 12, '#4fc3f7', 'bubble')
        );
      }
      game?.audio?.playPaw?.(true);
    } else if (type === 'charge') {
      // Petite ruée mécanique vers la gauche puis retour
      this.chargeVx = -185;
      this.chargeTimer = 1.15;
      game?.audio?.playExplosion?.();
    }
  }

  render(ctx) {
    if (!this.alive) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    const x = Math.round(this.x);
    const y = Math.round(this.y);
    const flash = this.hitFlash > 0;

    // Ombre sous chenilles
    ctx.fillStyle = 'rgba(18, 14, 12, 0.45)';
    ctx.fillRect(x + 8, this.groundY - 2, this.w - 14, 5);

    // Chenilles blindées (bas)
    ctx.fillStyle = flash ? '#ffffff' : '#263238';
    ctx.fillRect(x + 14, y + 52, 58, 16);
    ctx.fillStyle = flash ? '#fff59d' : '#455a64';
    const treadShift = Math.floor(this.animTime * 18) % 8;
    for (let tx = x + 18 + treadShift; tx < x + 68; tx += 10) {
      ctx.fillRect(tx, y + 55, 5, 10);
    }

    // Châssis blindé principal
    ctx.fillStyle = flash ? '#ffffff' : '#37474f';
    ctx.fillRect(x + 16, y + 22, 56, 32);
    ctx.fillStyle = flash ? '#fff59d' : '#546e7a';
    ctx.fillRect(x + 20, y + 25, 48, 8);
    // Bandes de chantier jaune/noir
    for (let sx = x + 22; sx < x + 64; sx += 10) {
      ctx.fillStyle = '#ffca28';
      ctx.fillRect(sx, y + 46, 5, 4);
    }

    // Réservoir d'eau pompée pressurisé (arrière-haut)
    ctx.fillStyle = '#102027';
    ctx.fillRect(x + 50, y + 6, 22, 24);
    ctx.fillStyle = '#29b6f6';
    const waterBob = Math.round(Math.sin(this.animTime * 8) * 2);
    ctx.fillRect(x + 53, y + 10 + waterBob, 16, 17 - waterBob);
    ctx.fillStyle = '#b3e5fc';
    ctx.fillRect(x + 55, y + 11 + waterBob, 4, 12);

    // Cockpit Schnouki (dôme vert + visière magenta)
    ctx.fillStyle = '#80deea';
    ctx.fillRect(x + 26, y + 6, 22, 18);
    ctx.fillStyle = '#66bb6a';
    ctx.fillRect(x + 31, y + 11, 12, 12);
    ctx.fillStyle = '#e040fb';
    ctx.fillRect(x + 30, y + 14, 9, 4);

    // Foreuse conique rotative (avant gauche)
    const spin = Math.floor(this.animTime * 24) % 4;
    ctx.fillStyle = flash ? '#ffffff' : '#b0bec5';
    ctx.fillRect(x + 8, y + 30, 10, 18);
    ctx.fillStyle = '#ffb300';
    ctx.fillRect(x + 2, y + 33, 8, 12);
    ctx.fillStyle = '#ffe082';
    ctx.fillRect(x - 4, y + 36, 7, 6);
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(x + 4 + (spin % 3), y + 32, 2, 14);

    // Canon hydro haute pression (au-dessus de la foreuse)
    ctx.fillStyle = '#0277bd';
    ctx.fillRect(x + 6, y + 18, 14, 8);
    ctx.fillStyle = '#4fc3f7';
    ctx.fillRect(x + 4, y + 20, 4, 4);

    // Télégraphe d'attaque bien lisible
    if (this.telegraphType) {
      const pulse = 0.55 + Math.sin(this.animTime * 22) * 0.45;
      ctx.fillStyle =
        this.telegraphType === 'hydro_jet'
          ? `rgba(79, 195, 247, ${pulse.toFixed(2)})`
          : `rgba(255, 202, 40, ${pulse.toFixed(2)})`;
      ctx.fillRect(x - 10, y + 16, 12, 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', x - 4, y + 25);
    }

    // Bouclier hydraulique actif en Phase 2
    if (this.shieldHp > 0) {
      ctx.strokeStyle = '#80deea';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 4, y + 2, this.w + 8, this.h - 2);
      ctx.fillStyle = 'rgba(41, 182, 246, 0.16)';
      ctx.fillRect(x - 4, y + 2, this.w + 8, this.h - 2);
      ctx.lineWidth = 1;
    }

    ctx.restore();
  }
}
