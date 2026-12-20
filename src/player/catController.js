// Contrôleur du trio de chats : switch instantané, physique plateforme, combat, Bretzelisateur & Trop-Plein

import { CATS_CONFIG } from './catsConfig.js';
import { triggerCatSuper } from './supers.js';
import {
  COYOTE_TIME,
  JUMP_BUFFER_TIME,
  aabbOverlap,
  resolveEntityWorld,
} from '../core/physics.js';
import { PlayerProjectile } from '../entities/projectile.js';

const STUN_DURATION = 6.0;
const FAT_MODE_DURATION = 8.0;

export class CatController {
  constructor(startCatIndex = 0) {
    this.reset(startCatIndex);
  }

  reset(startCatIndex = 0) {
    this.activeIndex = startCatIndex;
    this.team = CATS_CONFIG.map((cfg) => ({
      id: cfg.id,
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      stunTimer: 0,
    }));

    const cfg = this.getActiveConfig();
    this.x = 56;
    this.y = 170;
    this.w = cfg.hitboxW;
    this.h = cfg.hitboxH;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.touchingWall = 0;

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.dropThroughTimer = 0;

    this.attackCooldown = 0;
    this.attackAnimTimer = 0;
    this.superAnimTimer = 0;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.switchFlashTimer = 0;
    this.walkPhase = 0;

    // Énergie statique commune au trio (0..100)
    this.staticEnergy = 45; // Démarre presque à moitié pour tester vite les Supers

    // Arme dorsale active (Goal 1 : Bretzelisateur)
    this.weapon = null; // { id: 'bretzelisateur', ammo: 18, maxAmmo: 18 }
    this.aimX = 1;
    this.aimY = 0;

    // Compteur de bretzels mangés d'affilée -> Mode Trop-Plein à 5
    this.bretzelStreak = 0;
    this.fatModeTimer = 0;

    // État actif de la Super Hyper Ball de Coco
    this.hyperBall = null;
  }

  getActiveConfig() {
    return CATS_CONFIG[this.activeIndex];
  }

  getActiveState() {
    return this.team[this.activeIndex];
  }

  addEnergy(amount) {
    this.staticEnergy = Math.min(100, this.staticEnergy + amount);
  }

  equipWeapon(id, ammo = 18) {
    this.weapon = { id, ammo, maxAmmo: ammo };
  }

  eatBretzel(game) {
    const state = this.getActiveState();
    state.hp = Math.min(state.maxHp, state.hp + 25);
    this.addEnergy(12);
    this.bretzelStreak += 1;
    game.score += 150;
    game.audio.playPickup();
    game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 8, '+25 PV', '#a5d6a7');

    if (this.bretzelStreak >= 5 && this.fatModeTimer <= 0) {
      this.bretzelStreak = 0;
      this.fatModeTimer = FAT_MODE_DURATION;
      game.audio.playFatMode();
      game.camera.shake(4, 0.25);
      game.particles.spawnBigBanner(this.x + this.w / 2, this.y - 22, 'TROP-PLEIN DE BRETZELS !', '#ffb74d');
    }
  }

  switchTo(index, game, silent = false) {
    if (index === this.activeIndex) return false;
    if (index < 0 || index >= this.team.length) return false;
    if (this.team[index].stunTimer > 0) return false;

    const prevBottom = this.y + this.h;
    const prevCenterX = this.x + this.w / 2;

    this.activeIndex = index;
    const cfg = this.getActiveConfig();
    this.w = cfg.hitboxW;
    this.h = cfg.hitboxH;
    this.x = prevCenterX - this.w / 2;
    this.y = prevBottom - this.h;
    this.hyperBall = null;
    this.switchFlashTimer = 0.22;
    this.invulnTimer = Math.max(this.invulnTimer, 0.2);

    if (!silent && game) {
      game.audio.playSwitch();
      game.particles.spawnSwitchLightning(this.x + this.w / 2, this.y + this.h / 2, cfg.accent);
      game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 10, cfg.name.toUpperCase() + ' !', cfg.accent);
    }
    return true;
  }

  switchToNextAvailable(game) {
    for (let offset = 1; offset <= 3; offset++) {
      const idx = (this.activeIndex + offset) % 3;
      if (this.team[idx].stunTimer <= 0 && idx !== this.activeIndex) {
        return this.switchTo(idx, game);
      }
    }
    return false;
  }

  takeDamage(amount, knockX, game) {
    if (this.invulnTimer > 0 || this.hyperBall) return;
    const cfg = this.getActiveConfig();
    const state = this.getActiveState();

    state.hp = Math.max(0, state.hp - amount);
    this.invulnTimer = 0.7;
    this.hitFlashTimer = 0.14;
    this.vx = knockX * cfg.knockbackTaken;
    this.vy = -120 * cfg.knockbackTaken;
    this.bretzelStreak = 0;

    game.audio.playHurt();
    game.camera.shake(3.5, 0.16);
    game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#ff5252', 7);

    if (state.hp <= 0) {
      state.stunTimer = STUN_DURATION;
      game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 12, `${cfg.name} SONNÉ !`, '#ffab91');

      // Bascule automatique sur un allié disponible (pas de Game Over punitif)
      const switched = this.switchToNextAvailable(game);
      if (!switched) {
        // Si les 3 chats sont sonnés, récupération immédiate rapide du chat actif à 50 % PV
        state.stunTimer = 0;
        state.hp = Math.ceil(state.maxHp * 0.5);
        this.invulnTimer = 1.5;
        game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 22, 'SECOND SOUFFLE !', '#80deea');
      }
    }
  }

  update(dt, input, game) {
    // Récupération des chats sonnés en réserve
    for (const member of this.team) {
      if (member.stunTimer > 0) {
        member.stunTimer -= dt;
        if (member.stunTimer <= 0) {
          member.stunTimer = 0;
          member.hp = Math.ceil(member.maxHp * 0.5);
        }
      }
    }

    // Timers
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.attackAnimTimer > 0) this.attackAnimTimer -= dt;
    if (this.superAnimTimer > 0) this.superAnimTimer -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;
    if (this.switchFlashTimer > 0) this.switchFlashTimer -= dt;
    if (this.dropThroughTimer > 0) this.dropThroughTimer -= dt;
    if (this.fatModeTimer > 0) this.fatModeTimer -= dt;

    // Gestion du switch demandé
    const switchReq = input.consumeCatSwitch();
    if (switchReq === 'next') {
      this.switchToNextAvailable(game);
    } else if (typeof switchReq === 'number') {
      this.switchTo(switchReq, game);
    }

    const cfg = this.getActiveConfig();

    // Si Coco est en Hyper Ball (ricochets auto)
    if (this.hyperBall) {
      this._updateHyperBall(dt, game);
      return;
    }

    // Direction horizontale
    const moveDir = (input.isRight() ? 1 : 0) - (input.isLeft() ? 1 : 0);
    if (moveDir !== 0) {
      this.facing = moveDir;
      this.walkPhase += dt * (cfg.speed * 0.09);
    } else {
      this.walkPhase = 0;
    }

    // Visée façon Metal Slug (gauche/droite + haut / diagonale haut)
    if (input.isUp()) {
      this.aimX = moveDir !== 0 ? moveDir * 0.707 : 0;
      this.aimY = moveDir !== 0 ? -0.707 : -1;
    } else {
      this.aimX = this.facing;
      this.aimY = 0;
    }

    // Mouvement horizontal fluide
    const speedBoost = this.fatModeTimer > 0 ? 0.92 : 1.0;
    const targetVx = moveDir * cfg.speed * speedBoost;
    const accel = this.onGround ? 18 : 11;
    this.vx += (targetVx - this.vx) * Math.min(1, dt * accel);

    // Coyote time & jump buffer
    if (this.onGround) {
      this.coyoteTimer = COYOTE_TIME;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }

    if (input.wasJumpPressed()) {
      // Bas + Saut -> descendre d'une plateforme traversable
      if (input.isDown() && this.onGround && this.y + this.h < game.level.groundY - 2) {
        this.dropThroughTimer = 0.22;
        this.onGround = false;
        this.y += 4;
      } else {
        this.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
    }

    // Exécution du saut normal (coyote + buffer)
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vy = cfg.jumpVel;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      game.audio.playJump();
      game.particles.spawnDust(this.x + this.w / 2, this.y + this.h);
    } else if (
      // Wall-jump exclusif à Coco
      cfg.canWallJump &&
      this.jumpBufferTimer > 0 &&
      !this.onGround &&
      this.touchingWall !== 0
    ) {
      this.vy = cfg.jumpVel * 0.95;
      this.vx = -this.touchingWall * cfg.speed * 1.15;
      this.facing = -this.touchingWall;
      this.jumpBufferTimer = 0;
      game.audio.playJump();
      game.particles.spawnDust(this.x + this.w / 2, this.y + this.h / 2);
    }

    // Wall-slide pour Coco
    if (cfg.canWallJump && !this.onGround && this.touchingWall !== 0 && this.vy > 45) {
      this.vy = 45;
    }

    // Saut variable (couper la montée si bouton relâché tôt)
    if (!input.isJumpHeld() && this.vy < -120) {
      this.vy *= 0.85;
    }

    // Physique AABB contre le niveau + bornes caméra
    resolveEntityWorld(this, dt, game.level, {
      dropThrough: this.dropThroughTimer > 0,
      minX: game.camera.getLeftBound() + 2,
      maxX: game.camera.getRightBound() - 2,
    });

    // Attaque de base ou Tir d'arme dorsale
    if ((input.wasAttackPressed() || input.isAttackHeld()) && this.attackCooldown <= 0) {
      if (this.weapon && this.weapon.ammo > 0) {
        this._fireWeapon(game);
      } else {
        this._meleeAttack(game);
      }
    }

    // Super Attaque
    if (input.wasSuperPressed() && this.staticEnergy >= 100) {
      this.staticEnergy = 0;
      triggerCatSuper(this, game);
    }
  }

  _updateHyperBall(dt, game) {
    const hb = this.hyperBall;
    hb.timer -= dt;
    this.superAnimTimer = 0.25;
    game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 1);

    if (hb.timer <= 0) {
      // Chercher prochaine cible visible
      let target = null;
      let bestDist = 300;
      for (const e of game.enemies) {
        if (!e.alive || e.transformed) continue;
        if (hb.hitIds.has(e) && game.enemies.some((o) => o.alive && !o.transformed && !hb.hitIds.has(o))) {
          continue;
        }
        const d = Math.hypot(e.x - this.x, e.y - this.y);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      }

      if (!target || hb.bouncesLeft <= 0) {
        this.hyperBall = null;
        this.vy = -120;
        return;
      }

      game.particles.spawnLightningTrail(
        this.x + this.w / 2,
        this.y + this.h / 2,
        target.x + target.w / 2,
        target.y + target.h / 2
      );
      this.x = Math.max(
        game.camera.getLeftBound() + 4,
        Math.min(game.camera.getRightBound() - this.w - 4, target.x)
      );
      this.y = Math.min(game.level.groundY - this.h, target.y);
      this.facing = target.x >= this.x ? 1 : -1;

      target.takeDamage(hb.damage, this.facing * 160, -140, game);
      hb.hitIds.add(target);
      hb.bouncesLeft -= 1;
      hb.timer = 0.11;
      game.audio.playHit();
      game.camera.shake(2.5, 0.1);
    }
  }

  _meleeAttack(game) {
    const cfg = this.getActiveConfig();
    const mult = this.fatModeTimer > 0 ? 2 : 1;
    this.attackCooldown = cfg.attackCooldown;
    this.attackAnimTimer = Math.min(0.24, cfg.attackCooldown * 0.85);
    game.audio.playPaw(cfg.id === 'skunk');

    const hitBox = {
      x: this.facing > 0 ? this.x + this.w - 4 : this.x - cfg.attackRange + 4,
      y: this.y - 6,
      w: cfg.attackRange,
      h: this.h + 12,
    };

    let hitAny = false;
    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      if (aabbOverlap(hitBox, enemy)) {
        enemy.takeDamage(
          cfg.damage * mult,
          this.facing * cfg.knockbackDeal * mult,
          -120,
          game
        );
        this.addEnergy(12);
        hitAny = true;
      }
    }

    for (const crate of game.destructibles) {
      if (crate.alive && aabbOverlap(hitBox, crate)) {
        crate.takeDamage(cfg.damage * mult, game);
        this.addEnergy(8);
        hitAny = true;
      }
    }

    if (game.boss && game.boss.alive && aabbOverlap(hitBox, game.boss.getHitbox())) {
      game.boss.takeDamage(cfg.damage * mult, game);
      this.addEnergy(10);
      hitAny = true;
    }

    if (game.hostages) {
      for (const h of game.hostages) {
        if (h.alive && aabbOverlap(hitBox, h)) {
          h.pop(game);
          hitAny = true;
        }
      }
    }

    if (hitAny) {
      game.loop.triggerHitStop(cfg.id === 'skunk' ? 0.055 : 0.032);
      game.camera.shake(cfg.id === 'skunk' ? 3.5 : 2, 0.12);
    }
  }

  _fireWeapon(game) {
    if (this.weapon.id === 'bretzelisateur') {
      this.attackCooldown = 0.22;
      this.attackAnimTimer = 0.2;
      this.weapon.ammo -= 1;
      game.audio.playBretzelBeam();

      const startX = this.x + this.w / 2 + this.aimX * 16;
      const startY = this.y + 6 + this.aimY * 10;
      const speed = 340;
      game.projectiles.push(
        new PlayerProjectile(
          startX,
          startY,
          this.aimX * speed,
          this.aimY * speed,
          'bretzel',
          this.fatModeTimer > 0 ? 40 : 24
        )
      );
      game.particles.spawnHitSparks(startX, startY, '#ffca28', 4);

      if (this.weapon.ammo <= 0) {
        this.weapon = null;
        game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 12, 'MUNITIONS VIDES', '#cfd8dc');
      }
    }
  }

  render(ctx, assets) {
    const cfg = this.getActiveConfig();
    let spriteKey = cfg.sprites.idle;
    if (this.fatModeTimer > 0) {
      spriteKey = cfg.sprites.fat;
    } else if (this.superAnimTimer > 0) {
      spriteKey = cfg.sprites.super;
    } else if (this.attackAnimTimer > 0) {
      spriteKey = cfg.sprites.attack;
    }

    const img = assets.get(spriteKey);
    if (!img) return;

    // Clignotement semi-transparent d'invulnérabilité (le chat reste toujours visible)
    const isBlinkDim =
      this.invulnTimer > 0 &&
      Math.floor(this.invulnTimer * 20) % 2 === 0 &&
      this.switchFlashTimer <= 0;

    const bobY = this.onGround && Math.abs(this.vx) > 12 ? Math.sin(this.walkPhase) * 1.5 : 0;
    const cx = Math.floor(this.x + this.w / 2);
    const bottomY = Math.floor(this.y + this.h + bobY);

    ctx.save();
    if (isBlinkDim) ctx.globalAlpha = 0.45;
    ctx.translate(cx, bottomY);

    // Ombre au sol
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fillRect(-16, -2, 32, 4);

    // Aura Mode Trop-Plein de Bretzels
    if (this.fatModeTimer > 0) {
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -18, 22 + Math.sin(performance.now() * 0.02) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.facing < 0) {
      ctx.scale(-1, 1);
    }

    const drawX = Math.floor(-img.width / 2);
    const drawY = Math.floor(-img.height + 2);
    ctx.drawImage(img, drawX, drawY);

    // Arme dorsale clipsée (Bretzelisateur)
    if (this.weapon && this.weapon.id === 'bretzelisateur') {
      const wKey = this.attackAnimTimer > 0 ? 'weapon_bretzel_fire' : 'weapon_bretzel_idle';
      const wImg = assets.get(wKey);
      if (wImg) {
        ctx.save();
        ctx.translate(2, -this.h + 2);
        if (this.aimY < -0.5) {
          ctx.rotate(this.aimX === 0 ? -Math.PI / 2 : -Math.PI / 4);
        }
        ctx.drawImage(wImg, -14, -Math.floor(wImg.height * 0.65));
        ctx.restore();
      }
    }

    // Flash blanc au coup ou au switch
    if (this.hitFlashTimer > 0 || this.switchFlashTimer > 0) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = this.switchFlashTimer > 0 ? 'rgba(128, 222, 234, 0.75)' : 'rgba(255, 255, 255, 0.8)';
      ctx.fillRect(drawX, drawY, img.width, img.height);
    }

    ctx.restore();
  }
}
