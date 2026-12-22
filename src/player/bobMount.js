// Monture « Dragon Slug » — BOB :
// Une fois monté, on reste définitivement sur Bob jusqu'à la fin de la mission :
// vol libre 8 directions, souffle de feu continu (F), météore enflammé (Shift),
// écailles protectrices (-40 % dégâts) et switch libre des chats sur la selle.

import { aabbOverlap } from '../core/physics.js';
import { PlayerProjectile } from '../entities/projectile.js';
import { BOB_ATTACKS } from './combatBalance.js';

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
  }

  mount(player, game) {
    if (!this.alive || this.mounted) return false;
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
      'BOB EN VOL ! SOUFFLE DE FEU [F] ET MÉTÉORE [SHIFT] JUSQU’AU BOSS !'
    );
    return true;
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
    const speed = 180;

    if (Math.abs(nx) > 0.15) this.facing = nx > 0 ? 1 : -1;

    this.x += nx * speed * dt;
    this.y += ny * speed * dt;

    // Bornes de la zone de jeu et de la caméra
    this.x = Math.max(
      game.camera.getLeftBound() + 2,
      Math.min(game.camera.getRightBound() - this.w - 2, this.x)
    );
    this.y = Math.max(24, Math.min(game.level.groundY - this.h, this.y));

    // Synchroniser la position du chat sur la selle de Bob
    player.x = this.x + this.w / 2 - player.w / 2;
    player.y = this.y + 4;
    player.facing = this.facing;
    player.vx = 0;
    player.vy = 0;

    // Direction de tir (horizontale, haut/bas ou diagonales !)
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
    let key = 'bob_idle';
    if (this.mounted) {
      key = this.fireAnim > 0 ? 'bob_fire' : 'bob_fly';
    }
    const img = assets.get(key);
    if (!img) return;

    const bobHover = this.mounted ? Math.sin(this.age * 7) * 2.5 : Math.sin(this.age * 2.5) * 1;
    const cx = Math.floor(this.x + this.w / 2);
    const bottomY = Math.floor(this.y + this.h + bobHover);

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

    // Indicateur au-dessus de Bob quand garé
    if (!this.mounted && Math.floor(this.age * 3) % 2 === 0) {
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
