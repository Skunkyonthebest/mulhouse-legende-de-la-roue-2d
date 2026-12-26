// Monture « Dragon Slug » — BOB :
// Une fois monté, on reste définitivement sur Bob jusqu'à la fin de la mission :
// vol libre 8 directions, souffle de feu continu (F), météore enflammé (Shift),
// écailles protectrices (-40 % dégâts) et switch libre des chats sur la selle.

import { aabbOverlap } from '../core/physics.js';
import { PlayerProjectile } from '../entities/projectile.js';
import { BOB_ATTACKS } from './combatBalance.js';
import { CATS_CONFIG } from './catsConfig.js';

const METEOR_COOLDOWN = BOB_ATTACKS.meteor.cooldown;

export class BobMount {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.w = 64;
    this.h = 46;
    this.facing = 1;
    this.mounted = false;
    this.alive = true;
    this.fireTimer = 0;
    this.meteorCooldown = 0;
    this.meteorCooldownMax = METEOR_COOLDOWN;
    this.fireAnim = 0;
    this.hitFlash = 0;
    this.invulnTimer = 0;
    this.age = 0;
    // Mode Ascension verticale façon Dragon Spirit (PC Engine)
    this.verticalMode = false;
    this.fireLevel = 1; // 1: Feu Simple (1 chat), 2: Double Feu (2 chats), 3: Triple Feu (3 chats)
    this.bankX = 0;
    // Départ propre hors de l'écran après la dépose du chat (Place Guillaume Tell)
    this.leaving = false;
    this.droppingOff = false;
    this.hoverScale = 1;
    this.leaveElapsed = 0;
  }

  /**
   * Retourne les chats visibles sur le dos de Bob en mode Dragon Spirit selon le niveau de tir :
   * - fireLevel 1 : chat actif seul au centre
   * - fireLevel 2 (Double tir) : 2 chats accrochés côte à côte
   * - fireLevel 3 (Triple tir) : les 3 chats en formation V sur le dos de Bob !
   */
  getDragonSpiritRiders(player) {
    const activeIdx = player ? player.activeIndex || 0 : 0;
    const total = CATS_CONFIG.length;
    const c0 = CATS_CONFIG[activeIdx % total];
    const c1 = CATS_CONFIG[(activeIdx + 1) % total];
    const c2 = CATS_CONFIG[(activeIdx + 2) % total];

    if (this.fireLevel >= 3) {
      // Ordre de dessin : flanc gauche, flanc droit, puis chat actif au centre devant
      return [
        { cfg: c1, ox: -13, oy: 3, scale: 0.74, tilt: -0.14, flank: true },
        { cfg: c2, ox: 13, oy: 3, scale: 0.74, tilt: 0.14, flank: true },
        { cfg: c0, ox: 0, oy: -5, scale: 0.80, tilt: 0, flank: false },
      ];
    }
    if (this.fireLevel === 2) {
      return [
        { cfg: c1, ox: 8, oy: 1, scale: 0.78, tilt: 0.08, flank: true },
        { cfg: c0, ox: -8, oy: 0, scale: 0.78, tilt: -0.08, flank: false },
      ];
    }
    return [{ cfg: c0, ox: 0, oy: 1, scale: 0.82, tilt: 0, flank: false }];
  }

  upgradeFirePower(game) {
    const prev = this.fireLevel;
    this.fireLevel = Math.min(3, this.fireLevel + 1);
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    game.score = (game.score || 0) + 250;
    game.player?.addEnergy?.(20);
    game.audio?.playFatMode?.();
    game.particles?.spawnShockwave?.(cx, cy, '#ffca28', 58);
    game.particles?.spawnHitSparks?.(cx, cy, '#fff59d', 10);

    if (this.fireLevel === 2 && prev < 2) {
      game.particles?.spawnBigBanner?.(cx, this.y - 12, 'DOUBLE FEU • 2 CHATS !', '#ffca28');
      game.flashInfo?.setUrgentMessage?.('POWER-UP DRAGON SPIRIT : DOUBLE TIR — 2E CHAT ACCROCHÉ À BOB !');
    } else if (this.fireLevel === 3 && prev < 3) {
      game.particles?.spawnBigBanner?.(cx, this.y - 12, 'TRIPLE FEU • LES 3 CHATS !', '#ff7043');
      game.flashInfo?.setUrgentMessage?.('PUISSANCE MAX : TRIPLE TIR — LES 3 CHATS SUR LE DOS DE BOB !');
    } else {
      game.score += 150;
      game.particles?.spawnFloatingText?.(cx, this.y - 10, 'FEU MAX +400 !', '#fff59d');
    }
  }

  mount(player, game) {
    if (!this.alive || this.mounted || this.leaving || this.droppingOff) return false;
    this.mounted = true;
    this.facing = player.facing;
    game.audio.playFatMode();
    game.particles.spawnBigBanner(
      this.x + this.w / 2,
      this.y - 16,
      'DRAGON SLUG : BOB !',
      '#ff7043'
    );
    game.particles.spawnShockwave(this.x + this.w / 2, this.y + this.h / 2, '#ff9800', 55);
    game.flashInfo.setUrgentMessage(
      'BOB EN VOL ! SOUFFLE DE FEU [CTRL] ET MÉTÉORE [ESPACE] JUSQU’AU BOSS !'
    );
    return true;
  }

  /**
   * Dépose proprement le chat actif sur le sol pavé puis lance l'envol de départ de Bob hors de l'écran.
   */
  dismountAndLeave(player, groundY, invulnDuration = 1.7) {
    this.mounted = false;
    this.verticalMode = false;
    this.droppingOff = false;
    if (!this.leaving) {
      this.leaving = true;
      this.leaveElapsed = 0;
    }
    this.hoverScale = 1;
    this.facing = 1;
    if (player) {
      player.y = groundY - player.h;
      player.vx = 0;
      player.vy = 0;
      player.onGround = true;
      player.facing = 1;
      player.invulnTimer = Math.max(player.invulnTimer || 0, invulnDuration);
    }
  }

  takeDamage(amount, game) {
    if (!this.mounted || !this.alive || this.invulnTimer > 0) return;
    this.invulnTimer = 0.7;
    this.hitFlash = 0.14;
    // Les écailles de Bob réduisent les dégâts de 40 % et on reste toujours sur son dos
    const reduced = Math.max(4, Math.round(amount * 0.6));
    game.player.takeDamage(reduced, 0, game);
  }

  updateParked(dt, game) {
    if (!this.alive || this.mounted) return;
    this.age += dt;

    // Après la dépose Place Guillaume Tell, Bob s'envole progressivement et gracieusement vers le haut-droite
    if (this.leaving) {
      this.leaveElapsed += dt;
      const ramp = Math.min(1, this.leaveElapsed / 0.75);
      const easedRamp = ramp * ramp * (3 - 2 * ramp);
      this.x += (44 + 124 * easedRamp) * dt;
      this.y -= (34 + 92 * easedRamp) * dt;
      const rightEdge = (game.camera?.x || 0) + 560;
      if (this.y < -76 || this.x > rightEdge) {
        this.alive = false;
        this.leaving = false;
      }
      return;
    }

    if (this.droppingOff) return;

    const groundTop = game.level.groundY - this.h;
    if (this.y < groundTop) {
      this.y = Math.min(groundTop, this.y + 180 * dt);
    }

    // Embarquement automatique dès que le chat passe sur Bob
    if (aabbOverlap(this, game.player)) {
      this.mount(game.player, game);
    }
  }

  updateMounted(dt, input, player, game) {
    this.age += dt;
    if (this.fireTimer > 0) this.fireTimer -= dt;
    if (this.meteorCooldown > 0) this.meteorCooldown -= dt;
    if (this.fireAnim > 0) this.fireAnim -= dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;

    // Continuer la récupération des chats sonnés en réserve + timers du chat actif
    for (const member of player.team) {
      if (member.stunTimer > 0) {
        member.stunTimer -= dt;
        if (member.stunTimer <= 0) {
          member.stunTimer = 0;
          member.hp = Math.ceil(member.maxHp * 0.5);
        }
      }
    }
    if (player.invulnTimer > 0) player.invulnTimer -= dt;
    if (player.hitFlashTimer > 0) player.hitFlashTimer -= dt;
    if (player.switchFlashTimer > 0) player.switchFlashTimer -= dt;
    if (player.fatModeTimer > 0) player.fatModeTimer -= dt;

    // Switch de chat toujours possible même sur le dos de Bob !
    const sw = input.consumeCatSwitch();
    if (sw === 'next') player.switchToNextAvailable(game);
    else if (typeof sw === 'number') player.switchTo(sw, game);

    // Vol libre 8 directions (clavier ou glisser au doigt ; plus d'éjection, on reste sur Bob jusqu'à la fin de la mission)
    let dx = (input.isRight() ? 1 : 0) - (input.isLeft() ? 1 : 0);
    let dy = (input.isDown() ? 1 : 0) - (input.isUp() ? 1 : 0);
    if (dx === 0 && dy === 0 && input.touchVec?.active) {
      dx = Math.abs(input.touchVec.x) > 0.18 ? input.touchVec.x : 0;
      dy = Math.abs(input.touchVec.y) > 0.18 ? input.touchVec.y : 0;
    }
    const mag = Math.hypot(dx, dy);
    const nx = mag > 1 ? dx / mag : dx;
    const ny = mag > 1 ? dy / mag : dy;
    const speed = this.verticalMode ? 196 : 180;

    if (!this.verticalMode && Math.abs(nx) > 0.15) this.facing = nx > 0 ? 1 : -1;
    this.bankX += (nx - this.bankX) * Math.min(1, dt * 10);

    this.x += nx * speed * dt;
    this.y += ny * speed * dt;

    // Bornes de la zone de jeu et de la caméra
    this.x = Math.max(
      game.camera.getLeftBound() + 4,
      Math.min(game.camera.getRightBound() - this.w - 4, this.x)
    );
    const maxY = this.verticalMode ? game.level.groundY - this.h + 12 : game.level.groundY - this.h;
    this.y = Math.max(24, Math.min(maxY, this.y));

    // Synchroniser la position du chat sur la selle de Bob
    player.x = this.x + this.w / 2 - player.w / 2;
    player.y = this.y + 4;
    player.facing = this.facing;
    player.vx = 0;
    player.vy = 0;

    // === MODE ASCENSION VERTICALE DRAGON SPIRIT (tir vers le haut + Double/Triple feu) ===
    if (this.verticalMode) {
      if ((input.isAttackHeld() || input.wasAttackPressed()) && this.fireTimer <= 0) {
        const flame = BOB_ATTACKS.flame;
        this.fireTimer = flame.cooldown;
        this.fireAnim = 0.16;
        game.audio.playFlame();
        const cx = this.x + this.w / 2;
        const sy = this.y - 2;
        const upSpeed = -Math.round(flame.speed * 1.18);

        if (this.fireLevel <= 1) {
          game.projectiles.push(
            new PlayerProjectile(cx - 6, sy, 0, upSpeed, flame.projectileType, flame.damage)
          );
        } else if (this.fireLevel === 2) {
          game.projectiles.push(
            new PlayerProjectile(cx - 15, sy + 2, -16, upSpeed, flame.projectileType, flame.damage),
            new PlayerProjectile(cx + 3, sy + 2, 16, upSpeed, flame.projectileType, flame.damage)
          );
        } else {
          // Niveau 3 : Triple souffle en éventail Dragon Spirit !
          game.projectiles.push(
            new PlayerProjectile(cx - 6, sy - 2, 0, upSpeed - 18, flame.projectileType, flame.damage),
            new PlayerProjectile(cx - 17, sy + 4, -82, upSpeed + 12, flame.projectileType, flame.damage),
            new PlayerProjectile(cx + 5, sy + 4, 82, upSpeed + 12, flame.projectileType, flame.damage)
          );
        }
        game.particles.spawnHitSparks(cx, sy, '#ffca28', 3);
      }

      // Météore enflammé vertical (Super / Shift)
      if (input.wasSuperPressed() && this.meteorCooldown <= 0) {
        const meteor = BOB_ATTACKS.meteor;
        this.meteorCooldown = meteor.cooldown;
        this.fireAnim = 0.32;
        game.audio.playMeteor();
        game.camera.shake(4.5, 0.2);
        const cx = this.x + this.w / 2;
        const sy = this.y - 6;
        game.projectiles.push(
          new PlayerProjectile(
            cx - 10,
            sy,
            0,
            -Math.round(meteor.speed * 1.15),
            meteor.projectileType,
            meteor.damage
          )
        );
        game.particles.spawnBigBanner(cx, this.y - 12, 'MÉTÉORE ASCENDANT !', '#ff7043');
      }
      return;
    }

    // === MODE VOL LATÉRAL CLASSIQUE (8 directions + souffle + météore) ===
    const aim = input.getAimVector(this.facing, true);

    // Souffle de feu continu (Attaque)
    if (input.isAttackHeld() && this.fireTimer <= 0) {
      const flame = BOB_ATTACKS.flame;
      this.fireTimer = flame.cooldown;
      this.fireAnim = 0.16;
      game.audio.playFlame();
      const sx = this.x + this.w / 2 + aim.x * 26;
      const sy = this.y + 16 + aim.y * 16;
      game.projectiles.push(
        new PlayerProjectile(
          sx,
          sy + (Math.random() * 6 - 3),
          aim.x * flame.speed + (Math.random() - 0.5) * 24,
          aim.y * flame.speed + (Math.random() - 0.5) * 32,
          flame.projectileType,
          flame.damage
        )
      );
      game.particles.spawnHitSparks(sx, sy + 4, '#ff9800', 2);
    }

    // Météore enflammé (Super / Shift)
    if (input.wasSuperPressed() && this.meteorCooldown <= 0) {
      const meteor = BOB_ATTACKS.meteor;
      this.meteorCooldown = meteor.cooldown;
      this.fireAnim = 0.32;
      game.audio.playMeteor();
      game.camera.shake(4.5, 0.2);
      const sx = this.x + this.w / 2 + aim.x * 26;
      const sy = this.y + 14 + aim.y * 14;
      game.projectiles.push(
        new PlayerProjectile(
          sx,
          sy,
          aim.x * meteor.speed,
          aim.y * meteor.speed + (aim.y === 0 ? 18 : 0),
          meteor.projectileType,
          meteor.damage
        )
      );
      game.particles.spawnBigBanner(this.x + this.w / 2, this.y - 10, 'MÉTÉORE !', '#ff7043');
    }
  }

  render(ctx, assets, player) {
    if (!this.alive) return;

    // === RENDU VERTICAL DRAGON SPIRIT (Bob vu de dos/dessus, ailes déployées) ===
    if (this.mounted && this.verticalMode) {
      const flapFrame = Math.floor(this.age * 7.5) % 2 === 0 ? 'bob_vertical_0' : 'bob_vertical_1';
      const vImg = assets.get(flapFrame) || assets.get('bob_vertical_0');
      const cx = Math.floor(this.x + this.w / 2);
      const cy = Math.floor(this.y + this.h / 2);

      ctx.save();
      if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
        ctx.globalAlpha = 0.65;
      }
      ctx.translate(cx, cy);
      // Léger roulis arcade lors des déplacements gauche/droite
      ctx.rotate(this.bankX * 0.14);

      if (vImg) {
        if (this.hitFlash > 0) ctx.filter = 'brightness(2.6)';
        ctx.drawImage(vImg, Math.floor(-vImg.width / 2), Math.floor(-vImg.height / 2));
        ctx.filter = 'none';
      }

      // Halo de feu devant le museau pendant le tir vertical
      if (this.fireAnim > 0) {
        ctx.fillStyle = 'rgba(255, 202, 40, 0.72)';
        ctx.beginPath();
        ctx.arc(0, -Math.floor((vImg ? vImg.height : 62) / 2) - 2, 5 + this.fireLevel, 0, Math.PI * 2);
        ctx.fill();
      }

      // 1 chat (Feu I), 2 chats accrochés (Double tir), ou les 3 chats sur le dos de Bob (Triple tir) !
      if (player) {
        const riders = this.getDragonSpiritRiders(player);
        const wingBob = Math.round(Math.sin(this.age * 15) * 1);
        for (const r of riders) {
          const catImg = assets.get(r.cfg.sprites.back || r.cfg.sprites.idleUp || r.cfg.sprites.idle);
          if (!catImg) continue;
          const isBack = Boolean(r.cfg.sprites.back && assets.get(r.cfg.sprites.back));
          const scale = isBack ? r.scale : r.scale * 0.54;
          const cw = Math.floor(catImg.width * scale);
          const ch = Math.floor(catImg.height * scale);
          const dy = isBack ? Math.floor(-ch / 2 + r.oy + (r.flank ? wingBob : 0)) : Math.floor(-ch / 2 - 4 + r.oy);

          ctx.save();
          ctx.translate(Math.floor(r.ox), dy + Math.floor(ch / 2));
          if (r.tilt) ctx.rotate(r.tilt);
          ctx.drawImage(catImg, Math.floor(-cw / 2), Math.floor(-ch / 2), cw, ch);
          ctx.restore();
        }
      }
      ctx.restore();
      return;
    }

    // === RENDU LATÉRAL CLASSIQUE ===
    let key = 'bob_idle';
    if (this.mounted || this.leaving) {
      key = this.fireAnim > 0 ? 'bob_fire' : 'bob_fly';
    }
    const img = assets.get(key);
    if (!img) return;

    const hoverAmp = this.droppingOff
      ? 0
      : this.mounted || this.leaving
      ? 2.5 * (this.hoverScale ?? 1)
      : 1;
    const bobHover = Math.sin(this.age * (this.mounted || this.leaving ? 7 : 2.5)) * hoverAmp;
    const kneelOffset = this.droppingOff ? 2 : 0;
    const cx = Math.floor(this.x + this.w / 2);
    const bottomY = Math.floor(this.y + this.h + bobHover + kneelOffset);

    ctx.save();
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.65;
    }
    ctx.translate(cx, bottomY);

    if (this.facing < 0) ctx.scale(-1, 1);

    const drawX = key === 'bob_fire' ? -42 : Math.floor(-img.width / 2);
    const drawY = Math.floor(-img.height + 4);
    if (this.hitFlash > 0) ctx.filter = 'brightness(2.6)';
    ctx.drawImage(img, drawX, drawY);
    ctx.filter = 'none';

    // Dessiner le chat actif assis sur la selle quand monté !
    if (this.mounted && player) {
      const catCfg = player.getActiveConfig();
      const catImg = assets.get(catCfg.sprites.idle);
      if (catImg) {
        ctx.drawImage(
          catImg,
          -18,
          -this.h - 14,
          Math.floor(catImg.width * 0.65),
          Math.floor(catImg.height * 0.65)
        );
      }
    }
    ctx.restore();

    // Indicateur au-dessus de Bob quand garé (masqué pendant la dépose délicate et son départ)
    if (!this.mounted && !this.leaving && !this.droppingOff && Math.floor(this.age * 3) % 2 === 0) {
      ctx.save();
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText('MONTER BOB !', cx + 1, Math.floor(this.y - 5));
      ctx.fillStyle = '#ffca28';
      ctx.fillText('MONTER BOB !', cx, Math.floor(this.y - 6));
      ctx.restore();
    }
  }
}
