// Monture « Dragon Slug » — BOB :
// Vol libre 8 directions, souffle de feu continu (F), météore enflammé (Shift),
// blindage dédié et éjection (Bas + Saut ou blindage vide).

import { aabbOverlap } from '../core/physics.js';
import { PlayerProjectile } from '../entities/projectile.js';

export class BobMount {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.w = 64;
    this.h = 46;
    this.armor = 100;
    this.maxArmor = 100;
    this.facing = 1;
    this.mounted = false;
    this.alive = true;
    this.remountCooldown = 0;
    this.fireTimer = 0;
    this.meteorCooldown = 0;
    this.fireAnim = 0;
    this.hitFlash = 0;
    this.age = 0;
  }

  mount(player, game) {
    if (!this.alive || this.mounted || this.remountCooldown > 0) return false;
    this.mounted = true;
    this.facing = player.facing;
    game.audio.playFatMode();
    game.particles.spawnBigBanner(this.x + this.w / 2, this.y - 16, 'DRAGON SLUG : BOB !', '#ff7043');
    game.particles.spawnShockwave(this.x + this.w / 2, this.y + this.h / 2, '#ff9800', 55);
    return true;
  }

  eject(player, game, destroyed = false) {
    if (!this.mounted) return;
    this.mounted = false;
    this.remountCooldown = 1.1;
    player.x = this.x + this.w / 2 - player.w / 2;
    player.y = this.y - 6;
    player.vy = -250;
    player.vx = this.facing * 60;
    player.invulnTimer = 1.0;

    if (destroyed) {
      this.alive = false;
      game.audio.playExplosion();
      game.camera.shake(6, 0.35);
      game.particles.spawnExplosion(this.x + this.w / 2, this.y + this.h / 2, 1.8);
      game.particles.spawnBigBanner(this.x + this.w / 2, this.y - 14, 'BOB REPLIÉ !', '#ffab91');
    } else {
      game.audio.playJump();
      game.particles.spawnDust(this.x + this.w / 2, this.y + this.h);
    }
  }

  takeDamage(amount, game) {
    if (!this.mounted || !this.alive) return;
    this.armor = Math.max(0, this.armor - amount);
    this.hitFlash = 0.14;
    game.audio.playHurt();
    game.camera.shake(3, 0.14);
    game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#ff7043', 6);
    if (this.armor <= 0) {
      this.eject(game.player, game, true);
    }
  }

  updateParked(dt, game) {
    if (!this.alive || this.mounted) return;
    this.age += dt;
    if (this.remountCooldown > 0) this.remountCooldown -= dt;

    // Descendre doucement au sol s'il était en l'air après une éjection
    const groundTop = game.level.groundY - this.h;
    if (this.y < groundTop) {
      this.y = Math.min(groundTop, this.y + 180 * dt);
    }

    // Embarquement automatique dès que le chat passe sur Bob
    if (this.remountCooldown <= 0 && aabbOverlap(this, game.player)) {
      this.mount(game.player, game);
    }
  }

  updateMounted(dt, input, player, game) {
    this.age += dt;
    if (this.fireTimer > 0) this.fireTimer -= dt;
    if (this.meteorCooldown > 0) this.meteorCooldown -= dt;
    if (this.fireAnim > 0) this.fireAnim -= dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;

    // Switch de chat toujours possible même sur le dos de Bob !
    const sw = input.consumeCatSwitch();
    if (sw === 'next') player.switchToNextAvailable(game);
    else if (typeof sw === 'number') player.switchTo(sw, game);

    // Éjection volontaire : Bas + Saut
    if (input.isDown() && input.wasJumpPressed()) {
      this.eject(player, game, false);
      return;
    }

    // Vol libre 8 directions (clavier ou glisser au doigt)
    let dx = (input.isRight() ? 1 : 0) - (input.isLeft() ? 1 : 0);
    let dy = (input.isDown() ? 1 : 0) - (input.isUp() ? 1 : 0);
    if (dx === 0 && dy === 0 && input.touchVec?.active) {
      dx = Math.abs(input.touchVec.x) > 0.18 ? input.touchVec.x : 0;
      dy = Math.abs(input.touchVec.y) > 0.18 ? input.touchVec.y : 0;
    }
    const mag = Math.hypot(dx, dy);
    const nx = mag > 1 ? dx / mag : dx;
    const ny = mag > 1 ? dy / mag : dy;
    const speed = 175;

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
      this.fireTimer = 0.085;
      this.fireAnim = 0.16;
      game.audio.playFlame();
      const sx = this.x + this.w / 2 + aim.x * 26;
      const sy = this.y + 16 + aim.y * 16;
      game.projectiles.push(
        new PlayerProjectile(
          sx,
          sy + (Math.random() * 6 - 3),
          aim.x * 260 + (Math.random() - 0.5) * 24,
          aim.y * 260 + (Math.random() - 0.5) * 32,
          'flame',
          14
        )
      );
      game.particles.spawnHitSparks(sx, sy + 4, '#ff9800', 2);
    }

    // Météore enflammé (Super / Shift)
    if (input.wasSuperPressed() && this.meteorCooldown <= 0) {
      this.meteorCooldown = 2.6;
      this.fireAnim = 0.32;
      game.audio.playMeteor();
      game.camera.shake(4.5, 0.2);
      const sx = this.x + this.w / 2 + aim.x * 26;
      const sy = this.y + 14 + aim.y * 14;
      game.projectiles.push(
        new PlayerProjectile(sx, sy, aim.x * 245, aim.y * 245 + (aim.y === 0 ? 18 : 0), 'meteor', 68)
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
    ctx.translate(cx, bottomY);

    if (this.facing < 0) ctx.scale(-1, 1);

    // Ajustement léger pour bob_fire plus large (jet de flammes vers la droite)
    const drawX = key === 'bob_fire' ? -42 : Math.floor(-img.width / 2);
    const drawY = Math.floor(-img.height + 4);
    ctx.drawImage(img, drawX, drawY);

    // Dessiner le chat actif assis sur la selle quand monté !
    if (this.mounted && player) {
      const catCfg = player.getActiveConfig();
      const catImg = assets.get(catCfg.sprites.idle);
      if (catImg) {
        ctx.drawImage(catImg, -18, -this.h - 14, Math.floor(catImg.width * 0.65), Math.floor(catImg.height * 0.65));
      }
    }

    if (this.hitFlash > 0) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(drawX, drawY, img.width, img.height);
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
