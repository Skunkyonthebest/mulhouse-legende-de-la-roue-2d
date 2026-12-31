// Les premiers Schnoukis : Soldat, Lourd, Volant + transformation en bretzel fumant

import { aabbOverlap, resolveEntityWorld } from '../core/physics.js';
import { EnemyProjectile } from './projectile.js';
import { Collectible } from './collectible.js';
import { ShieldPylon } from './destructible.js';

const SCHNOUKI_TYPES = {
  soldat: {
    sprite: 'schnouki_soldat',
    hp: 42,
    speed: 62,
    w: 24,
    h: 32,
    score: 200,
    fireRate: 2.1,
    contactDmg: 14,
    flying: false,
  },
  lourd: {
    sprite: 'schnouki_lourd',
    hp: 96,
    speed: 38,
    w: 32,
    h: 40,
    score: 450,
    fireRate: 2.6,
    contactDmg: 22,
    flying: false,
  },
  volant: {
    sprite: 'schnouki_volant',
    hp: 36,
    speed: 84,
    w: 30,
    h: 28,
    score: 300,
    fireRate: 2.3,
    contactDmg: 15,
    flying: true,
  },
  kamikaze: {
    sprite: 'schnouki_kamikaze',
    hp: 26,
    speed: 132,
    w: 24,
    h: 32,
    score: 280,
    fireRate: 99,
    contactDmg: 28,
    flying: false,
  },
  technicien: {
    sprite: 'schnouki_technicien',
    hp: 48,
    speed: 48,
    w: 26,
    h: 32,
    score: 350,
    fireRate: 4.5,
    contactDmg: 12,
    flying: false,
  },
};

export class Schnouki {
  constructor(type, x, y) {
    const cfg = SCHNOUKI_TYPES[type] || SCHNOUKI_TYPES.soldat;
    this.type = type;
    this.cfg = cfg;
    this.x = x;
    this.y = y;
    this.w = cfg.w;
    this.h = cfg.h;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1;
    this.hp = cfg.hp;
    this.maxHp = cfg.hp;
    this.alive = true;
    this.onGround = false;

    this.hitFlash = 0;
    this.stunTimer = 0;
    this.sleepTimer = 0;
    this.isTelegraphing = false;
    this.fireTimer = type === 'technicien' ? 1.4 : 0.8 + Math.random() * 1.1;
    this.beepTimer = 0.25;
    this.pylonsDeployed = 0;
    this.age = Math.random() * 6;
    this.baseY = y;

    // État spécial projection hors écran (BAWAAAWWW ! de Skunk)
    this.launched = false;
    this.spinAngle = 0;

    // État transformation culinaire alsacienne (bretzel | kougelhopf | choucroute | munster)
    this.transformed = false;
    this.transformFood = 'bretzel';
    this.transformTimer = 0;

    // État Attendri (Super PATOUNE ! de Poppy : danse joyeuse + cœurs anti-tirs + départ souriant avec bretzel)
    this.charmed = false;
    this.charmTimer = 0;
    this.charmDuration = 2.2;
    this.charmDeparting = false;
    this.charmDepartTimer = 0;
    this.charmDir = 1;
  }

  applyCharm(duration = 2.2, game = null) {
    if (!this.alive || this.transformed || this.launched || this.charmed) return false;
    this.charmed = true;
    this.charmDuration = duration;
    this.charmTimer = duration;
    this.charmDeparting = false;
    this.charmDepartTimer = 0;
    this.charmDir = Math.random() < 0.5 ? 1 : -1;
    this.isTelegraphing = false;
    this.stunTimer = 0;
    this.sleepTimer = 0;
    this.vx = 0;
    this.vy = this.cfg.flying ? 0 : -95;

    const quips = ['♥ OOOOH !', 'TROP CHOU ♥', '♥ PATOUNE !'];
    const label = quips[Math.floor(Math.abs(this.x) / 17) % quips.length];
    game?.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h * 0.35, '#ff80ab', 7);
    game?.particles?.spawnFloatingText?.(this.x + this.w / 2, Math.max(24, this.y - 10), label, '#ff80ab');
    return true;
  }

  applyStun(duration = 0.55, game = null) {
    if (!this.alive || this.transformed || this.launched || this.charmed) return;
    this.stunTimer = Math.max(this.stunTimer, duration);
    if (game?.particles) {
      game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h * 0.4, '#4fc3f7', 5);
    }
  }

  applySleep(duration = 2.5, game = null) {
    if (!this.alive || this.transformed || this.launched || this.charmed) return;
    this.sleepTimer = Math.max(this.sleepTimer, duration);
    this.isTelegraphing = false;
    if (game?.particles) {
      game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h * 0.35, '#a5d6a7', 5);
    }
  }

  _isShielded(game) {
    if (!game.destructibles) return false;
    return game.destructibles.some(
      (d) => d instanceof ShieldPylon && d.alive && d.protects(this)
    );
  }

  hitByFoodWeapon(damage, foodType = 'bretzel', game, opts = {}) {
    if (!this.alive || this.transformed || this.charmed) return;
    const shielded = this._isShielded(game) && !opts.ignoreShield;
    const dmg = shielded ? Math.ceil(damage * 0.45) : damage;
    this.hp -= dmg;
    this.hitFlash = 0.14;
    if (opts.sleepDuration > 0 && this.hp > 0) {
      this.applySleep(opts.sleepDuration, game);
    }

    const foodMeta = {
      bretzel: { label: 'BRETZEL !', color: '#ffca28' },
      kougelhopf: { label: 'KOUGELHOPF !', color: '#ffe082' },
      choucroute: { label: 'CHOUCROUTE !', color: '#ffab91' },
      munster: { label: 'MUNSTER !', color: '#a5d6a7' },
    }[foodType] || { label: 'BRETZEL !', color: '#ffca28' };

    if (shielded) {
      game.audio?.playShieldHit?.();
      game.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 5);
    } else {
      game.audio?.playHit?.();
      game.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h / 2, foodMeta.color, 6);
    }

    if (this.hp <= 0) {
      this.transformed = true;
      this.transformFood = foodType;
      this.transformTimer = 0.36;
      this.sleepTimer = 0;
      this.stunTimer = 0;
      this.isTelegraphing = false;
      this.vx = 0;
      this.vy = -70;
      game.score += this.cfg.score + 100;
      game.player?.addEnergy?.(16);
      game.audio?.playBretzelPop?.();
      game.particles?.spawnFloatingText?.(this.x + this.w / 2, this.y - 8, foodMeta.label, foodMeta.color);
    }
  }

  hitByBretzelBeam(damage, game) {
    this.hitByFoodWeapon(damage, 'bretzel', game);
  }

  takeDamage(amount, knockX, knockY, game, opts = {}) {
    if (!this.alive || this.transformed || this.charmed) return;
    const shielded = this._isShielded(game) && !opts.ignoreShield && !opts.launchOffscreen;
    const shieldMult = opts.partialShieldPierce ? 0.7 : 0.4;
    const finalDmg = shielded ? Math.ceil(amount * shieldMult) : amount;
    this.hp -= finalDmg;
    this.hitFlash = 0.12;
    this.vx = knockX * (shielded ? 0.4 : 1);
    this.vy = knockY * (shielded ? 0.4 : 1);

    if (opts.stunDuration > 0) {
      this.applyStun(opts.stunDuration, game);
    }

    if (shielded) {
      game.audio.playShieldHit();
      game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 6);
    } else {
      game.audio.playHit();
      game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#fff59d', 6);
    }

    if (opts.launchOffscreen) {
      this.launched = true;
    }

    if (this.hp <= 0 && !this.launched) {
      this._die(game);
    }
  }

  _kamikazeExplode(game) {
    if (!this.alive) return;
    this.alive = false;
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    game.audio.playExplosion();
    game.camera.shake(5, 0.25);
    game.particles.spawnExplosion(cx, cy, 1.45);
    game.particles.spawnFloatingText(cx, this.y - 10, 'KABOOM !', '#ff7043');

    const px = game.player.x + game.player.w / 2;
    const py = game.player.y + game.player.h / 2;
    if (Math.hypot(px - cx, py - cy) < 58) {
      if (game.bob && game.bob.mounted) {
        game.bob.takeDamage(this.cfg.contactDmg, game);
      } else {
        game.player.takeDamage(this.cfg.contactDmg, Math.sign(px - cx || 1) * 200, game);
      }
    }
  }

  _die(game) {
    if (!this.alive) return;
    if (this.type === 'kamikaze') {
      this._kamikazeExplode(game);
      game.score += this.cfg.score;
      game.player.addEnergy(14);
      return;
    }
    this.alive = false;
    game.score += this.cfg.score;
    game.player.addEnergy(14);
    game.audio.playExplosion();
    game.camera.shake(2.5, 0.14);
    game.particles.spawnExplosion(this.x + this.w / 2, this.y + this.h / 2, this.type === 'lourd' ? 1.3 : 0.9);

    // Drop garanti (ex. orbe de feu Dragon Spirit) ou chance aléatoire divisée par 2 (27 % au total)
    if (this.dropOnDeath) {
      game.collectibles.push(new Collectible(this.x + 4, this.y + 4, this.dropOnDeath));
    } else if (!this.verticalAscentMode) {
      const roll = Math.random();
      if (roll < 0.17) {
        game.collectibles.push(new Collectible(this.x + 4, this.y + 4, 'bretzel'));
      } else if (roll < 0.27) {
        game.collectibles.push(new Collectible(this.x + 4, this.y + 4, 'energy'));
      }
    }
  }

  update(dt, game) {
    if (!this.alive) return;
    this.age += dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;

    // Animation transformation en spécialité alsacienne (bretzel / kougelhopf / choucroute / munster)
    if (this.transformed) {
      this.transformTimer -= dt;
      this.y += this.vy * dt;
      this.vy += 260 * dt;
      if (this.transformTimer <= 0) {
        this.alive = false;
        game.collectibles.push(new Collectible(this.x + 4, this.y + 4, this.transformFood || 'bretzel'));
        game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#ffca28', 8);
      }
      return;
    }

    // État Attendri (Super PATOUNE ! de Poppy) : danse joyeuse + cœurs anti-tirs + départ souriant avec bretzel
    if (this.charmed) {
      this.isTelegraphing = false;
      const cx = this.x + this.w / 2;
      const cy = this.y + this.h / 2;

      // Les cœurs qui tourbillonnent autour du Schnouki attendri effacent les tirs ennemis proches !
      for (const ep of game.enemyProjectiles || []) {
        if (!ep.alive) continue;
        const dist = Math.hypot(ep.x + (ep.w || 8) / 2 - cx, ep.y + (ep.h || 8) / 2 - cy);
        if (dist <= 54) {
          ep.alive = false;
          game.particles?.spawnHitSparks?.(ep.x + 4, ep.y + 4, '#ff80ab', 5);
        }
      }

      if (this.charmDeparting) {
        this.charmDepartTimer -= dt;
        this.x += this.charmDir * 64 * dt;
        this.y -= 92 * dt;
        this.facing = this.charmDir;
        if (this.charmDepartTimer <= 0) {
          this.alive = false;
        }
        return;
      }

      this.charmTimer -= dt;
      // Danse joyeuse sur place (sautillements + léger balancement)
      this.facing = Math.sin(this.age * 7) >= 0 ? 1 : -1;
      this.vx *= Math.max(0, 1 - dt * 10);
      if (this.cfg.flying) {
        this.y = this.baseY + Math.sin(this.age * 9) * 8;
      } else {
        resolveEntityWorld(this, dt, game.level, {
          minX: game.camera?.getLeftBound ? game.camera.getLeftBound() - 20 : 0,
          maxX: game.level?.width || 9600,
        });
      }

      if (this.charmTimer <= 0) {
        this.charmDeparting = true;
        this.charmDepartTimer = 0.55;
        game.score += this.cfg.score;
        game.collectibles?.push?.(new Collectible(this.x + 4, this.y + 4, 'bretzel'));
        game.audio?.playBretzelPop?.();
        game.particles?.spawnHitSparks?.(cx, cy, '#ff80ab', 8);
        game.particles?.spawnFloatingText?.(cx, Math.max(24, this.y - 12), 'MERCI ♥', '#ff80ab');
      }
      return;
    }

    // Projection hors écran (BAWAAAWWW !)
    if (this.launched) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vy += 320 * dt;
      this.spinAngle += dt * 16;
      if (!game.camera.isVisible(this.x, this.w) || this.y < -80) {
        this._die(game);
      }
      return;
    }

    // === MODE FORMATION VERTICALE DRAGON SPIRIT (ascension du Temple Saint-Étienne) ===
    if (this.verticalAscentMode) {
      const speedY = this.ascentSpeedY || 48;
      this.y += speedY * dt;

      if (this.ascentPattern === 'sine_sweep') {
        const ampX = this.ascentAmpX || 65;
        const phase = this.ascentPhase || 0;
        const baseX = this.ascentBaseX ?? this.x;
        this.x = baseX + Math.sin(this.age * 2.4 + phase) * ampX;
      } else if (this.ascentPattern === 'pincer' && this.ascentTargetX !== undefined) {
        this.x += (this.ascentTargetX - this.x) * Math.min(1, dt * 1.45);
      } else {
        // v_dive : légère ondulation en piqué
        const baseX = this.ascentBaseX ?? this.x;
        this.x = baseX + Math.sin(this.age * 3.1) * 16;
      }

      const leftB = game.camera.getLeftBound() + 8;
      const rightB = game.camera.getRightBound() - this.w - 8;
      this.x = Math.max(leftB, Math.min(rightB, this.x));

      const targetBox = game.bob && game.bob.mounted ? game.bob : game.player;
      this.facing = targetBox.x >= this.x ? 1 : -1;

      // Tir plasma vers Bob tant que l'OVNI est dans la moitié supérieure/moyenne
      this.fireTimer -= dt;
      if (this.fireTimer <= 0 && this.y > 14 && this.y < 185) {
        this.fireTimer = 1.55 + Math.random() * 0.45;
        const sx = this.x + this.w / 2;
        const sy = this.y + this.h * 0.7;
        const ang = Math.atan2(
          targetBox.y + targetBox.h * 0.5 - sy,
          targetBox.x + targetBox.w * 0.5 - sx
        );
        game.enemyProjectiles.push(
          new EnemyProjectile(sx, sy, Math.cos(ang) * 138, Math.sin(ang) * 138, 'laser', 10)
        );
      }

      if (aabbOverlap(this, targetBox)) {
        if (game.bob && game.bob.mounted) game.bob.takeDamage(this.cfg.contactDmg, game);
        else game.player.takeDamage(this.cfg.contactDmg, this.facing * 120, game);
      }

      if (this.y > 286) {
        this.alive = false;
      }
      return;
    }

    // Les ennemis d'une arène verrouillée restent toujours actifs ; les autres s'activent à l'approche
    const inActiveArena =
      this.arenaId && game.activeArena && game.activeArena.id === this.arenaId;
    if (!inActiveArena && !game.camera.isVisible(this.x - 40, this.w + 80)) return;

    const minBound = inActiveArena
      ? game.camera.lockX + 6
      : game.camera.getLeftBound() - 20;
    const maxBound = inActiveArena
      ? game.camera.lockX + 480 - 6
      : game.level.width;

    // Sommeil soporifique (Lance-Gaz : endormi 2,5 s, figé et inoffensif)
    if (this.sleepTimer > 0) {
      this.sleepTimer = Math.max(0, this.sleepTimer - dt);
      this.isTelegraphing = false;
      this.vx *= Math.max(0, 1 - dt * 10);
      if (!this.cfg.flying) {
        resolveEntityWorld(this, dt, game.level, {
          minX: minBound,
          maxX: maxBound,
        });
      }
      return;
    }

    // Micro-paralysie électrique (Poppy chaîne d'éclairs / Orage de Mulhouse)
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.isTelegraphing = false;
      this.vx *= Math.max(0, 1 - dt * 10);
      if (!this.cfg.flying) {
        resolveEntityWorld(this, dt, game.level, {
          minX: minBound,
          maxX: maxBound,
        });
      }
      return;
    }

    const player = game.player;
    const dx = player.x + player.w / 2 - (this.x + this.w / 2);
    this.facing = dx >= 0 ? 1 : -1;

    if (this.type === 'kamikaze') {
      // Fonce tout droit sur le joueur en clignotant et explose au contact !
      const desiredVx = this.facing * this.cfg.speed;
      this.vx += (desiredVx - this.vx) * Math.min(1, dt * 8);
      resolveEntityWorld(this, dt, game.level, {
        minX: minBound,
        maxX: maxBound,
      });

      this.beepTimer -= dt;
      if (this.beepTimer <= 0 && Math.abs(dx) < 170) {
        this.beepTimer = Math.max(0.12, Math.abs(dx) / 500);
        game.audio.playKamikazeBeep();
      }

      const targetBox = game.bob && game.bob.mounted ? game.bob : player;
      if (aabbOverlap(this, targetBox) || (Math.abs(dx) < 18 && Math.abs(player.y - this.y) < 26)) {
        this._kamikazeExplode(game);
      }
      return;
    }

    if (this.type === 'technicien') {
      // Garde une distance moyenne et déploie jusqu'à 2 pylônes-boucliers
      const desiredVx =
        Math.abs(dx) < 95 ? -this.facing * this.cfg.speed : Math.abs(dx) > 195 ? this.facing * this.cfg.speed : 0;
      this.vx += (desiredVx - this.vx) * Math.min(1, dt * 6);
      resolveEntityWorld(this, dt, game.level, {
        minX: Math.max(minBound, game.camera.getLeftBound() + 8),
        maxX: Math.min(maxBound, game.camera.getRightBound() - 8),
      });

      this.fireTimer -= dt;
      if (this.fireTimer <= 0 && this.pylonsDeployed < 2) {
        this.fireTimer = 5.2;
        this.pylonsDeployed += 1;
        const pylonX = Math.max(
          game.camera.getLeftBound() + 20,
          Math.min(game.camera.getRightBound() - 28, this.x + this.facing * 26)
        );
        game.destructibles.push(new ShieldPylon(pylonX, game.level.groundY - 30));
        game.audio.playShieldHit();
        game.particles.spawnShockwave(pylonX + 9, game.level.groundY - 16, '#4fc3f7', 38);
        game.particles.spawnFloatingText(pylonX + 9, game.level.groundY - 38, 'PYLÔNE !', '#80deea');
      }

      const targetBox = game.bob && game.bob.mounted ? game.bob : player;
      if (aabbOverlap(this, targetBox)) {
        if (game.bob && game.bob.mounted) game.bob.takeDamage(this.cfg.contactDmg, game);
        else player.takeDamage(this.cfg.contactDmg, this.facing * 140, game);
      }
      return;
    }

    // Télégraphe visuel 0,45 s avant tir au sol (Soldat & Lourd) pour laisser le temps de s'accroupir !
    const telegraphingNow =
      !this.cfg.flying && this.fireTimer > 0 && this.fireTimer <= 0.45 && Math.abs(dx) < 250;
    this.isTelegraphing = telegraphingNow;

    if (this.cfg.flying) {
      // Volant : ondule en altitude et reste dans l'arène si verrouillée
      const desiredVx = Math.abs(dx) > 95 ? this.facing * this.cfg.speed : -this.facing * 20;
      this.vx += (desiredVx - this.vx) * Math.min(1, dt * 4);
      this.x += this.vx * dt;
      if (inActiveArena) {
        this.x = Math.max(minBound, Math.min(maxBound - this.w, this.x));
      }
      this.y = this.baseY + Math.sin(this.age * 3.4) * 18;
    } else {
      // Soldat & Lourd : marquent un bref arrêt pendant le télégraphe « ! » avant de tirer
      const stopDist = this.type === 'lourd' ? 115 : 95;
      const desiredVx = telegraphingNow ? 0 : Math.abs(dx) > stopDist ? this.facing * this.cfg.speed : 0;
      this.vx += (desiredVx - this.vx) * Math.min(1, dt * 7);
      resolveEntityWorld(this, dt, game.level, {
        minX: minBound,
        maxX: maxBound,
      });
    }

    // Tir ennemi
    this.fireTimer -= dt;
    if (this.fireTimer <= 0 && Math.abs(dx) < 250) {
      this.fireTimer = this.cfg.fireRate + Math.random() * 0.5;
      this.isTelegraphing = false;
      const sx = this.x + (this.facing > 0 ? this.w : 0);
      const enemyBottom = this.y + this.h;
      const hurtbox = player.getHurtbox ? player.getHurtbox() : player;

      if (this.type === 'volant') {
        const sy = this.y + this.h * 0.42;
        const ang = Math.atan2(hurtbox.y + hurtbox.h * 0.5 - sy, hurtbox.x + hurtbox.w * 0.5 - sx);
        game.enemyProjectiles.push(
          new EnemyProjectile(sx, sy, Math.cos(ang) * 145, Math.sin(ang) * 145, 'laser', 12)
        );
      } else if (this.type === 'lourd') {
        // Deux lasers horizontaux : touchent tous les chats debout, passent strictement au-dessus accroupi
        game.enemyProjectiles.push(
          new EnemyProjectile(sx, enemyBottom - 28, this.facing * 175, 0, 'laser', 16)
        );
        game.enemyProjectiles.push(
          new EnemyProjectile(sx, enemyBottom - 22, this.facing * 175, 0, 'laser', 16)
        );
      } else {
        // Bulle horizontale au sol : [groundY - 24, groundY - 16] -> touche debout, esquivable accroupi
        game.enemyProjectiles.push(
          new EnemyProjectile(sx, enemyBottom - 24, this.facing * 140, 0, 'bubble', 12)
        );
      }
    }

    // Contact direct avec le joueur ou Bob
    const targetBox =
      game.bob && game.bob.mounted ? game.bob : player.getHurtbox ? player.getHurtbox() : player;
    if (aabbOverlap(this, targetBox)) {
      if (game.bob && game.bob.mounted) {
        game.bob.takeDamage(this.cfg.contactDmg, game);
      } else {
        player.takeDamage(this.cfg.contactDmg, this.facing * 150, game);
      }
    }
  }

  render(ctx, assets, game) {
    if (!this.alive) return;
    let key = this.cfg.sprite;
    if (this.transformed) {
      key =
        {
          bretzel: 'schnouki_transform_bretzel',
          kougelhopf: 'food_kougelhopf',
          choucroute: 'food_choucroute',
          munster: 'food_munster',
        }[this.transformFood] || 'schnouki_transform_bretzel';
    }
    const img = assets.get(key);
    if (!img) return;

    const cx = Math.floor(this.x + this.w / 2);
    const bottomY = Math.floor(this.y + this.h);

    ctx.save();
    ctx.translate(cx, bottomY);

    if (this.charmed && this.charmDeparting) {
      ctx.globalAlpha = Math.max(0.1, Math.min(1, this.charmDepartTimer / 0.55));
    }

    if (!this.cfg.flying && !this.launched && !this.charmDeparting) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fillRect(-14, -2, 28, 4);
    }

    // Aura rose tendre de cœurs protecteurs quand le Schnouki est attendri
    if (this.charmed) {
      const pulse = 1 + Math.sin(this.age * 10) * 0.1;
      ctx.strokeStyle = 'rgba(255, 128, 171, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, -this.h / 2, Math.round(20 * pulse), Math.round(20 * pulse), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (game && !this.transformed && this._isShielded(game)) {
      // Aura bleue si protégé par un pylône-bouclier
      ctx.strokeStyle = 'rgba(79, 195, 247, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, -this.h / 2, this.w * 0.75, this.h * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.launched) {
      ctx.translate(0, -this.h / 2);
      ctx.rotate(this.spinAngle);
      ctx.translate(0, this.h / 2);
    } else if (this.charmed) {
      // Danse joyeuse : sautillements + balancement heureux
      const danceHop = -Math.abs(Math.sin(this.age * 11)) * 6;
      const danceTilt = Math.sin(this.age * 11) * 0.16;
      ctx.translate(0, danceHop);
      ctx.rotate(danceTilt);
    }

    // Les sprites de base regardent vers la droite : on flippe si facing < 0
    if (this.facing < 0) {
      ctx.scale(-1, 1);
    }

    const drawX = Math.floor(-img.width / 2);
    const drawY = Math.floor(-img.height + 2);
    const kamikazeFlash = !this.charmed && this.type === 'kamikaze' && Math.floor(this.age * 16) % 2 === 0;
    if (this.hitFlash > 0) {
      ctx.filter = 'brightness(2.8)';
    } else if (this.sleepTimer > 0) {
      ctx.filter = 'hue-rotate(60deg) brightness(0.88)';
    } else if (kamikazeFlash) {
      ctx.filter = 'brightness(1.45) saturate(2.2)';
    }
    ctx.drawImage(img, drawX, drawY);
    ctx.filter = 'none';

    // Joues rosies & petit sourire attendri
    if (this.charmed) {
      ctx.fillStyle = 'rgba(255, 128, 171, 0.85)';
      ctx.fillRect(-5, -this.h + 10, 3, 2);
      ctx.fillRect(3, -this.h + 10, 3, 2);
      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(1, -this.h + 11, 3, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }

    // Lueur de charge au canon pendant le télégraphe avant tir
    if (this.isTelegraphing && !this.transformed && !this.charmed) {
      const pulse = 3 + Math.sin(this.age * 36) * 1.5;
      ctx.fillStyle = this.type === 'lourd' ? '#ff5252' : '#ffca28';
      ctx.beginPath();
      ctx.arc(this.w * 0.45, -20, pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Arcs électriques visibles pendant la paralysie (Poppy)
    if (this.stunTimer > 0 && !this.charmed) {
      ctx.strokeStyle = Math.floor(this.age * 24) % 2 === 0 ? '#80deea' : '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-10, -this.h * 0.8);
      ctx.lineTo(-3, -this.h * 0.55);
      ctx.lineTo(5, -this.h * 0.72);
      ctx.lineTo(10, -this.h * 0.35);
      ctx.stroke();
    }
    ctx.restore();

    // 3 cœurs roses/cyan en orbite autour du Schnouki attendri + cœur flottant au-dessus
    if (this.charmed) {
      ctx.save();
      const alpha = this.charmDeparting ? Math.max(0.1, this.charmDepartTimer / 0.55) : 1;
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const ang = this.age * 4.8 + (i * Math.PI * 2) / 3;
        const hx = Math.round(cx + Math.cos(ang) * 19);
        const hy = Math.round(this.y + this.h * 0.42 + Math.sin(ang) * 10);
        ctx.fillStyle = '#000';
        ctx.fillText('♥', hx + 1, hy + 1);
        ctx.fillStyle = i % 2 === 0 ? '#ff80ab' : '#80deea';
        ctx.fillText('♥', hx, hy);
      }
      const floatY = Math.sin(this.age * 6) * 3;
      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = '#000';
      ctx.fillText('♥', cx + 1, Math.floor(this.y - 8 + floatY));
      ctx.fillStyle = '#ff4081';
      ctx.fillText('♥', cx, Math.floor(this.y - 9 + floatY));
      ctx.restore();
    }

    // Indicateur « Zzz » flottant pendant le sommeil (Lance-Gaz)
    if (this.sleepTimer > 0 && !this.transformed && !this.charmed) {
      const floatY = Math.sin(this.age * 5) * 3;
      ctx.save();
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText('Zzz', cx + 1, Math.floor(this.y - 9 + floatY));
      ctx.fillStyle = '#a5d6a7';
      ctx.fillText('Zzz', cx, Math.floor(this.y - 10 + floatY));
      ctx.restore();
    }

    // Télégraphe visuel « ! » au-dessus de l'ennemi avant un tir au sol
    if (this.isTelegraphing && !this.transformed && !this.charmed) {
      const blink = Math.floor(this.age * 24) % 2 === 0;
      ctx.save();
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText('!', cx + 1, Math.floor(this.y - 9));
      ctx.fillStyle = blink ? '#ffeb3b' : '#ff5252';
      ctx.fillText('!', cx, Math.floor(this.y - 10));
      ctx.restore();
    }

    // Petite barre de vie au-dessus si blessé (masquée quand attendri)
    if (!this.transformed && !this.launched && !this.charmed && this.hp < this.maxHp) {
      const bw = 24;
      const bx = Math.floor(cx - bw / 2);
      const by = Math.floor(this.y - 6);
      ctx.fillStyle = '#000';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
      ctx.fillStyle = '#ef5350';
      ctx.fillRect(bx, by, Math.max(1, Math.floor((this.hp / this.maxHp) * bw)), 2);
    }
  }
}
