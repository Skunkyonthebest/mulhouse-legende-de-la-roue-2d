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
    this.vx *= 0.94;
    resolveEntityWorld(this, dt, game.level, {
      minX: game.camera.getLeftBound(),
      maxX: game.level.width,
    });

    const collector =
      game.bob && game.bob.mounted
        ? game.bob
        : game.player.getPickupBox
        ? game.player.getPickupBox()
        : game.player;
    if (aabbOverlap(this, collector)) {
      this.alive = false;
      if (FOOD_SPRITES[this.type]) {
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
