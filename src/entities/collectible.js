// Collectibles : 4 spécialités d'Alsace (Bretzel, Kougelhopf, Choucroute, Munster),
// 4 armes dorsales (Bretzelisateur, Laser, Gaz, Roquettes) et orbes d'énergie statique

import { aabbOverlap, resolveEntityWorld } from '../core/physics.js';

export const WEAPON_DROP_CONFIG = {
  weapon_bretzel: {
    weaponId: 'bretzelisateur',
    ammo: 18,
    sprite: 'weapon_bretzel_idle',
    banner: 'BRETZELISATEUR !',
    color: '#ffca28',
  },
  weapon_laser: {
    weaponId: 'laser',
    ammo: 20,
    sprite: 'weapon_laser',
    banner: 'RAYON LASER !',
    color: '#4fc3f7',
  },
  weapon_gas: {
    weaponId: 'gas',
    ammo: 18,
    sprite: 'weapon_gas',
    banner: 'LANCE-GAZ !',
    color: '#a5d6a7',
  },
  weapon_rockets: {
    weaponId: 'rockets',
    ammo: 12,
    sprite: 'weapon_rockets',
    banner: 'MINI-ROQUETTES !',
    color: '#ff7043',
  },
};

export const FOOD_SPRITES = {
  bretzel: 'bretzel_steam',
  kougelhopf: 'food_kougelhopf',
  choucroute: 'food_choucroute',
  munster: 'food_munster',
};

export class Collectible {
  constructor(x, y, type = 'bretzel') {
    this.x = x;
    this.y = y;
    this.w = 22;
    this.h = 18;
    this.vx = (Math.random() - 0.5) * 60;
    this.vy = -130;
    this.type = type;
    this.alive = true;
    this.age = 0;
    this.onGround = false;
  }

  update(dt, game) {
    this.age += dt;
    const isVerticalAscent = Boolean(game.bob && game.bob.mounted && game.bob.verticalMode);

    if (isVerticalAscent || this.type === 'fire_orb') {
      // Descente douce façon Dragon Spirit pour que Bob puisse l'attraper en plein vol
      this.x += Math.sin(this.age * 4) * 18 * dt;
      this.y += (this.type === 'fire_orb' ? 32 : 38) * dt;
      this.x = Math.max(
        game.camera.getLeftBound() + 12,
        Math.min(game.camera.getRightBound() - this.w - 12, this.x)
      );
      if (this.y > 286) {
        this.alive = false;
        return;
      }
    } else {
      this.vx *= 0.94;
      resolveEntityWorld(this, dt, game.level, {
        minX: game.camera.getLeftBound(),
        maxX: game.level.width,
      });
    }

    const collector =
      game.bob && game.bob.mounted
        ? game.bob
        : game.player.getPickupBox
        ? game.player.getPickupBox()
        : game.player;
    if (aabbOverlap(this, collector)) {
      this.alive = false;
      if (this.type === 'fire_orb') {
        if (game.bob && game.bob.mounted && game.bob.upgradeFirePower) {
          game.bob.upgradeFirePower(game);
        } else {
          game.player.addEnergy(25);
          game.audio?.playPickup?.();
          game.score += 250;
          game.particles?.spawnFloatingText?.(this.x + 10, this.y - 8, 'ORBE FEU +250', '#ffca28');
        }
      } else if (FOOD_SPRITES[this.type]) {
        if (game.player.eatFood) {
          game.player.eatFood(this.type, game);
        } else {
          game.player.eatBretzel(game);
        }
      } else if (WEAPON_DROP_CONFIG[this.type]) {
        const w = WEAPON_DROP_CONFIG[this.type];
        game.player.equipWeapon(w.weaponId, w.ammo);
        game.audio.playPickup();
        game.score += 250;
        game.particles.spawnBigBanner(this.x, this.y - 14, w.banner, w.color);
      } else if (this.type === 'energy') {
        game.player.addEnergy(35);
        game.audio.playPickup();
        game.score += 100;
        game.particles.spawnFloatingText(this.x + 10, this.y - 8, '+35 ÉNERGIE', '#4fc3f7');
      }
    }
  }

  render(ctx, assets) {
    const bob = Math.sin(this.age * 6) * 2;
    if (this.type === 'fire_orb') {
      const cx = Math.floor(this.x + this.w / 2);
      const cy = Math.floor(this.y + this.h / 2 + bob);
      const pulse = 1 + Math.sin(this.age * 11) * 0.14;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 112, 67, 0.32)';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.round(11 * pulse), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d84315';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9800';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(cx - 1, cy - 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffe082';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = 'bold 6px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff59d';
      ctx.fillText('FEU+', cx, cy - 10);
      ctx.restore();
      return;
    }

    let key = 'bretzel_steam';
    if (FOOD_SPRITES[this.type]) key = FOOD_SPRITES[this.type];
    else if (WEAPON_DROP_CONFIG[this.type]) key = WEAPON_DROP_CONFIG[this.type].sprite;
    else if (this.type === 'energy') key = 'pickup_energy';

    const img = assets.get(key);
    if (!img) return;
    const dx = Math.floor(this.x + this.w / 2 - img.width / 2);
    const dy = Math.floor(this.y + this.h - img.height + bob);
    ctx.drawImage(img, dx, dy);
  }
}
