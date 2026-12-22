// Contrôleur du trio de chats : switch instantané, physique plateforme, combat, armes dorsales & animations

import { CATS_CONFIG } from './catsConfig.js';
import { DORSAL_WEAPONS } from './combatBalance.js';
import { triggerCatSuper } from './supers.js';
import { CatAnimator, ANIM_STATES } from '../core/animator.js';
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
    this.wasOnGround = false;
    this.crouching = false;
    this.prevVy = 0;
    this.touchingWall = 0;

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.dropThroughTimer = 0;

    this.attackCooldown = 0;
    this.attackAnimTimer = 0;
    this.superAnimTimer = 0;
    this.hurtAnimTimer = 0;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.switchFlashTimer = 0;

    this.runDustTimer = 0;
    this.wallSlideDustTimer = 0;

    // Gestionnaire d'animations multi-états + squash & stretch
    this.animator = new CatAnimator(cfg.id);

    // Énergie statique commune au trio (0..100)
    this.staticEnergy = 45; // Démarre presque à moitié pour tester vite les Supers

    // Arme dorsale active ('bretzelisateur' | 'laser' | 'gas' | 'rockets')
    this.weapon = null;
    this.aimX = 1;
    this.aimY = 0;
    this.aimUp = false;
    this.aimDown = false;
    this.aimDiagonal = false;
    this.attackAimUp = false;
    this.superAimUp = false;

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

  setCrouching(active) {
    const cfg = this.getActiveConfig();
    const next = Boolean(active);
    const targetH = next ? cfg.crouchHitboxH : cfg.hitboxH;
    const wasCrouching = this.crouching;
    if (this.crouching !== next || this.h !== targetH) {
      const bottom = this.y + this.h;
      this.crouching = next;
      this.h = targetH;
      this.y = bottom - this.h;
      if (!wasCrouching && next && this.animator) {
        this.animator.triggerSquash(1.06, 0.94);
      }
    }
  }

  getHurtbox() {
    return {
      x: this.x,
      y: this.y,
      w: this.w,
      h: this.h,
      bottom: this.y + this.h,
      crouching: this.crouching,
    };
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
      this.animator.triggerSquash(1.24, 0.8);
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
    this.h = this.crouching ? cfg.crouchHitboxH : cfg.hitboxH;
    this.x = prevCenterX - this.w / 2;
    this.y = prevBottom - this.h;
    this.hyperBall = null;
    this.switchFlashTimer = 0.22;
    this.invulnTimer = Math.max(this.invulnTimer, 0.2);

    this.animator.setCat(cfg.id);
    this.animator.triggerSquash(1.16, 0.86);

    if (!silent && game) {
      game.audio.playSwitch();
      game.particles.spawnSwitchLightning(this.x + this.w / 2, this.y + this.h / 2, cfg.accent);
      game.particles.spawnPawDust(this.x + this.w / 2, this.y + this.h, 0, 5);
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
    this.hurtAnimTimer = 0.26;
    this.vx = knockX * cfg.knockbackTaken;
    this.vy = -120 * cfg.knockbackTaken;
    this.bretzelStreak = 0;

    this.animator.triggerSquash(1.18, 0.84);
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
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer -= dt;
      if (this.attackAnimTimer <= 0) this.attackAimUp = false;
    }
    if (this.superAnimTimer > 0) {
      this.superAnimTimer -= dt;
      if (this.superAnimTimer <= 0) this.superAimUp = false;
    }
    if (this.hurtAnimTimer > 0) this.hurtAnimTimer -= dt;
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
    const animProfile = this.animator.getProfile(cfg.id);

    // Direction horizontale continue (clavier ou glisser du doigt mobile)
    const moveAxis = input.getMoveX();
    if (Math.abs(moveAxis) > 0.15) {
      this.facing = moveAxis > 0 ? 1 : -1;
    }

    // Visée 8 directions (horizontal, diagonales haut/bas ±45°, haut -90°, bas +90° en l'air)
    const aim = input.getAimVector(this.facing, !this.onGround);
    this.aimX = aim.x;
    this.aimY = aim.y;
    this.aimUp = aim.up;
    this.aimDown = aim.down;
    this.aimDiagonal = aim.diagonal;

    // Si Coco est en Hyper Ball (ricochets auto)
    if (this.hyperBall) {
      this.setCrouching(false);
      this._updateHyperBall(dt, game);
      this.animator.update(
        dt,
        {
          catId: cfg.id,
          onGround: false,
          vx: this.vx,
          vy: this.vy,
          touchingWall: 0,
          canWallJump: cfg.canWallJump,
          attackAnimTimer: 0,
          superAnimTimer: this.superAnimTimer,
          hurtTimer: 0,
          aimUp: this.superAimUp || this.aimUp,
          hyperBall: true,
          crouching: false,
        },
        game.assets
      );
      return;
    }

    // Accroupissement au sol (Bas maintenu sans Haut) : réduit la hurtbox en gardant les pattes ancrées au sol
    const wantsCrouch = this.onGround && input.isDown() && !input.isUp();
    this.setCrouching(wantsCrouch);

    // En accroupi immobile au sol, l'attaque reste horizontale (au ras du sol) plutôt que vers le plancher
    if (this.crouching && Math.abs(moveAxis) <= 0.15) {
      this.aimX = this.facing;
      this.aimY = 0;
      this.aimUp = false;
      this.aimDown = false;
      this.aimDiagonal = false;
    }

    // Mouvement horizontal fluide (analogique au doigt ou plein régime au clavier ; ralenti accroupi)
    const speedBoost = (this.fatModeTimer > 0 ? 0.92 : 1.0) * (this.crouching ? 0.42 : 1.0);
    const moveScale = Math.abs(moveAxis) > 0.65 ? Math.sign(moveAxis) : moveAxis;
    const targetVx = moveScale * cfg.speed * speedBoost;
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
        this.setCrouching(false);
        this.dropThroughTimer = 0.22;
        this.onGround = false;
        this.y += 4;
      } else {
        this.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
    }

    // Exécution du saut normal (coyote + buffer) -> squash & stretch au décollage + poussière
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.setCrouching(false);
      this.vy = cfg.jumpVel;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.animator.triggerSquash(0.84, 1.2);
      game.audio.playJump();
      game.particles.spawnPawDust(this.x + this.w / 2, this.y + this.h, -this.facing, 5);
    } else if (
      // Wall-jump exclusif à Coco
      cfg.canWallJump &&
      this.jumpBufferTimer > 0 &&
      !this.onGround &&
      this.touchingWall !== 0
    ) {
      const wallSide = this.touchingWall;
      this.vy = cfg.jumpVel * 0.95;
      this.vx = -wallSide * cfg.speed * 1.15;
      this.facing = -wallSide;
      this.jumpBufferTimer = 0;
      this.animator.triggerSquash(0.82, 1.22);
      game.audio.playJump();
      game.particles.spawnPawDust(
        this.x + (wallSide > 0 ? this.w : 0),
        this.y + this.h * 0.65,
        -wallSide,
        5
      );
    }

    // Wall-slide pour Coco
    const isWallSliding = cfg.canWallJump && !this.onGround && this.touchingWall !== 0 && this.vy > 0;
    if (isWallSliding && this.vy > 45) {
      this.vy = 45;
    }
    if (isWallSliding) {
      this.wallSlideDustTimer -= dt;
      if (this.wallSlideDustTimer <= 0) {
        this.wallSlideDustTimer = 0.14;
        const wx = this.touchingWall > 0 ? this.x + this.w - 1 : this.x + 1;
        game.particles.spawnPawDust(wx, this.y + this.h * 0.6, -this.touchingWall * 0.4, 2);
      }
    } else {
      this.wallSlideDustTimer = 0;
    }

    // Saut variable (couper la montée si bouton relâché tôt)
    if (!input.isJumpHeld() && this.vy < -120) {
      this.vy *= 0.85;
    }

    this.wasOnGround = this.onGround;
    this.prevVy = this.vy;

    // Physique AABB contre le niveau + bornes caméra
    resolveEntityWorld(this, dt, game.level, {
      dropThrough: this.dropThroughTimer > 0,
      minX: game.camera.getLeftBound() + 2,
      maxX: game.camera.getRightBound() - 2,
    });

    // Synchroniser la posture accroupie après la résolution sol (atterrissage en Bas maintenu ou chute d'un rebord)
    this.setCrouching(this.onGround && input.isDown() && !input.isUp() && !this.hyperBall);

    // Détection d'atterrissage -> squash & stretch + poussière pixel art sous les pattes
    if (!this.wasOnGround && this.onGround) {
      const heavy = this.prevVy > 220;
      this.animator.triggerSquash(heavy ? 1.22 : 1.14, heavy ? 0.8 : 0.88);
      game.particles.spawnLandingDust(this.x + this.w / 2, this.y + this.h, heavy ? 7 : 4);
    }

    // Poussière pixel art périodique sous les pattes pendant la course
    if (this.onGround && Math.abs(this.vx) > 26) {
      this.runDustTimer -= dt;
      if (this.runDustTimer <= 0) {
        this.runDustTimer = animProfile.dustInterval;
        const backPawX = this.x + this.w / 2 - this.facing * (this.w * 0.35);
        game.particles.spawnPawDust(backPawX, this.y + this.h, -this.facing, cfg.id === 'skunk' ? 3 : 2);
      }
    } else {
      this.runDustTimer = 0.05;
    }

    // Attaque de base ou tir d'arme dorsale : interdit en position accroupie au sol
    // (les attaques aériennes / pogo vers le bas restent actives car crouching === false hors sol)
    if (
      !this.crouching &&
      (input.wasAttackPressed() || input.isAttackHeld()) &&
      this.attackCooldown <= 0
    ) {
      this.attackAimUp = this.aimUp;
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

    // Mise à jour de la machine d'états d'animation (variantes *_UP automatiques si aimUp actif)
    const effectiveAimUp =
      this.aimUp ||
      (this.attackAnimTimer > 0 && this.attackAimUp) ||
      (this.superAnimTimer > 0 && this.superAimUp);

    this.animator.update(
      dt,
      {
        catId: cfg.id,
        onGround: this.onGround,
        vx: this.vx,
        vy: this.vy,
        touchingWall: this.touchingWall,
        canWallJump: cfg.canWallJump,
        attackAnimTimer: this.attackAnimTimer,
        superAnimTimer: this.superAnimTimer,
        hurtTimer: this.hurtAnimTimer,
        aimUp: effectiveAimUp,
        hyperBall: Boolean(this.hyperBall),
        crouching: this.crouching,
      },
      game.assets
    );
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
        this.superAimUp = false;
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

  getMeleeHitbox() {
    const cfg = this.getActiveConfig();
    const reach = cfg.attackRange;
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h * 0.48;

    if (this.aimDiagonal) {
      // Portée longue complète en diagonale (±45°) : la boîte couvre de la patte jusqu'à reach
      const span = Math.round(reach * Math.SQRT1_2);
      const minX = this.aimX > 0 ? cx - 6 : cx - span;
      const maxX = this.aimX > 0 ? cx + span : cx + 6;
      const minY = this.aimY < 0 ? cy - span : cy - 6;
      const maxY = this.aimY < 0 ? cy + 6 : cy + span;
      return {
        x: minX,
        y: minY,
        w: Math.max(24, maxX - minX),
        h: Math.max(24, maxY - minY),
      };
    }
    if (this.aimUp) {
      return {
        x: this.x + (this.facing > 0 ? -6 : -Math.round(reach * 0.25)),
        y: this.y - reach,
        w: this.w + Math.round(reach * 0.35),
        h: this.h + reach,
      };
    }
    if (this.aimDown) {
      return {
        x: this.x - 10,
        y: this.y + this.h * 0.35,
        w: this.w + 20,
        h: reach,
      };
    }
    // Portée longue horizontale (sans arme dorsale, hors Bob)
    return {
      x: this.facing > 0 ? this.x + this.w - 4 : this.x - reach + 4,
      y: this.y - 8,
      w: reach,
      h: this.h + 16,
    };
  }

  _meleeAttack(game) {
    if (this.crouching) return false;
    const cfg = this.getActiveConfig();
    const mult = this.fatModeTimer > 0 ? 2 : 1;
    const isUp = this.aimUp;
    const isDown = this.aimDown;
    const isDiag = this.aimDiagonal;

    this.attackCooldown = cfg.attackCooldown;
    this.attackAnimTimer = Math.min(0.24, cfg.attackCooldown * 0.85);
    this.animator.triggerSquash(isUp ? 0.9 : 1.1, isUp ? 1.1 : 0.92);
    game.audio.playPaw(cfg.id === 'skunk');

    const cx = this.x + this.w / 2;
    const cy = this.y + this.h * 0.48;
    const reach = cfg.attackRange;
    const aimAngle = Math.atan2(this.aimY, this.aimX);

    // Onde de griffe longue portée orientée selon l'angle (horizontal, haut, bas ou diagonales ±45°)
    game.particles.spawnSlashArc(
      cx + this.aimX * 14,
      cy + this.aimY * 14,
      aimAngle,
      cfg.accent,
      Math.round(Math.min(34, reach * 0.26))
    );
    game.particles.spawnSlashArc(
      cx + this.aimX * Math.round(reach * 0.58),
      cy + this.aimY * Math.round(reach * 0.58),
      aimAngle,
      cfg.accent,
      Math.round(Math.min(28, reach * 0.21))
    );

    const hitBox = this.getMeleeHitbox();
    const kbX = (Math.abs(this.aimX) > 0.15 ? Math.sign(this.aimX) : this.facing) * cfg.knockbackDeal * mult;
    const kbY = isUp ? -200 : isDown ? -70 : -120;

    let hitAny = false;
    const hitTargets = new Set();

    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      if (aabbOverlap(hitBox, enemy)) {
        enemy.takeDamage(cfg.damage * mult, kbX * (isUp && !isDiag ? 0.55 : 1), kbY, game);
        hitTargets.add(enemy);
        this.addEnergy(12);
        hitAny = true;
      }
    }

    for (const crate of game.destructibles) {
      if (crate.alive && aabbOverlap(hitBox, crate)) {
        crate.takeDamage(cfg.damage * mult, game);
        hitTargets.add(crate);
        this.addEnergy(8);
        hitAny = true;
      }
    }

    if (game.boss && game.boss.alive && aabbOverlap(hitBox, game.boss.getHitbox())) {
      game.boss.takeDamage(cfg.damage * mult, game);
      hitTargets.add(game.boss);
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

    // Même désarmé, la patte projette une onde statique à distance (suit la visée horizontale / haut / diagonale)
    const waveSpeed = cfg.id === 'coco' ? 345 : cfg.id === 'poppy' ? 295 : 250;
    const waveW = cfg.id === 'skunk' ? 18 : cfg.id === 'poppy' ? 15 : 13;
    const waveH = cfg.id === 'skunk' ? 24 : cfg.id === 'poppy' ? 20 : 16;
    const waveLife = cfg.id === 'skunk' ? 0.78 : cfg.id === 'poppy' ? 0.68 : 0.6;
    const waveDmg = Math.round(cfg.damage * 0.75) * mult;
    const startX = this.x + this.w / 2 + this.aimX * 16 - waveW / 2;
    const startY = this.y + this.h * 0.42 + this.aimY * 14 - waveH / 2;

    game.projectiles.push(
      new PlayerProjectile(
        startX,
        startY,
        this.aimX * waveSpeed,
        this.aimY * waveSpeed,
        'paw_wave',
        waveDmg,
        {
          w: waveW,
          h: waveH,
          life: waveLife,
          color: cfg.accent,
          knockback: Math.round(cfg.knockbackDeal * 0.75) * mult,
          ignoreTargets: hitTargets,
        }
      )
    );
    game.particles.spawnHitSparks(startX + waveW / 2, startY + waveH / 2, cfg.accent, 3);

    if (hitAny) {
      // Petit rebond arcade (pogo) sur attaque diagonale basse / plongeante en l'air
      if (isDown && !this.onGround && this.vy > -110) {
        this.vy = -190;
        this.animator.triggerSquash(0.86, 1.18);
      }
      game.loop.triggerHitStop(cfg.id === 'skunk' ? 0.055 : 0.032);
      game.camera.shake(cfg.id === 'skunk' ? 3.5 : 2, 0.12);
    }
  }

  _fireWeapon(game) {
    if (this.crouching) return false;
    const wid = this.weapon.id;
    const wCfg = DORSAL_WEAPONS[wid];
    if (!wCfg) return;

    const cx = this.x + this.w / 2;
    const bottomY = this.y + this.h;
    const wt = this.animator.getWeaponTransform(wid, this.aimX, this.aimY, this.aimUp);
    const muzzleScaleY = this.crouching ? 0.56 : 1;
    const startX = cx + this.facing * wt.x + this.aimX * wt.muzzleDist;
    const startY = bottomY + wt.y * muzzleScaleY + this.aimY * wt.muzzleDist;
    const mult = this.fatModeTimer > 0 ? 1.65 : 1;

    this.weapon.ammo -= 1;
    this.attackCooldown = wCfg.cooldown;
    this.attackAnimTimer = wCfg.animTime;

    if (wid === 'rockets') game.audio.playExplosion();
    else if (wid === 'gas') game.audio.playPaw(false);
    else game.audio.playBretzelBeam();

    game.projectiles.push(
      new PlayerProjectile(
        startX,
        startY,
        this.aimX * wCfg.speed,
        this.aimY * wCfg.speed,
        wCfg.projectileType,
        Math.round(wCfg.damage * mult)
      )
    );
    game.particles.spawnHitSparks(startX, startY, wCfg.sparkColor, wCfg.sparkCount);

    if (this.weapon.ammo <= 0) {
      this.weapon = null;
      game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 12, 'MUNITIONS VIDES', '#cfd8dc');
    }
  }

  render(ctx, assets) {
    const cfg = this.getActiveConfig();

    // Clignotement semi-transparent d'invulnérabilité (le chat reste toujours visible)
    const isBlinkDim =
      this.invulnTimer > 0 &&
      Math.floor(this.invulnTimer * 20) % 2 === 0 &&
      this.switchFlashTimer <= 0;

    const cx = Math.floor(this.x + this.w / 2);
    const bottomY = Math.floor(this.y + this.h);

    // Ombre au sol (ancrée à la ligne de base)
    ctx.save();
    ctx.translate(cx, bottomY);
    const shadowHalfW = this.crouching ? 17 : this.onGround ? 15 : 10;
    ctx.fillStyle = this.onGround ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(-shadowHalfW, -2, shadowHalfW * 2, 4);

    // Aura Mode Trop-Plein de Bretzels
    if (this.fatModeTimer > 0) {
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -18, 22 + Math.sin(performance.now() * 0.02) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const flashColor =
      this.switchFlashTimer > 0
        ? 'rgba(128, 222, 234, 0.75)'
        : this.hitFlashTimer > 0
        ? 'rgba(255, 255, 255, 0.8)'
        : null;

    // En wall-slide (Coco), orienter les griffes vers le mur touché
    const renderFacing =
      this.animator.state === ANIM_STATES.WALL_SLIDE && this.touchingWall !== 0
        ? this.touchingWall
        : this.facing;

    const effectiveAimUp =
      this.aimUp ||
      (this.attackAnimTimer > 0 && this.attackAimUp) ||
      (this.superAnimTimer > 0 && this.superAimUp);

    this.animator.renderSprite(ctx, assets, cx, bottomY, {
      facing: renderFacing,
      overrideKey: this.fatModeTimer > 0 ? cfg.sprites.fat : null,
      alpha: isBlinkDim ? 0.45 : 1,
      flashColor,
      weapon: this.weapon,
      aimX: this.aimX,
      aimY: this.aimY,
      aimUp: effectiveAimUp,
      firing: this.attackAnimTimer > 0,
    });

    // Repère de visée discret lors d'une visée diagonale ou verticale
    if (Math.abs(this.aimY) > 0.35) {
      const rx = Math.floor(cx + this.aimX * 30);
      const ry = Math.floor(bottomY - this.h * 0.55 + this.aimY * 30);
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(rx - 2, ry - 2, 5, 5);
      ctx.fillStyle = this.aimDiagonal ? '#ffca28' : '#80deea';
      ctx.fillRect(rx - 1, ry - 1, 3, 3);
      ctx.restore();
    }
  }
}

