// Collectibles : 4 spécialités d'Alsace (Bretzel, Kougelhopf, Choucroute, Munster),
// 4 armes dorsales (Bretzelisateur, Laser, Gaz, Roquettes) et orbes d'énergie statique

import { aabbOverlap, resolveEntityWorld } from '../core/physics.js';
import { isDragonWeaponOrb } from '../player/dragonSpiritWeapons.js';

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

const DRAGON_ORB_STYLE = {
  fire_orb: {
    halo: 'rgba(255, 112, 67, 0.36)',
    outer: '#d84315',
    inner: '#ff9800',
    core: '#fff59d',
    stroke: '#ffe082',
    label: 'FEU+',
    labelColor: '#fff59d',
  },
  laser_orb: {
    halo: 'rgba(0, 229, 255, 0.36)',
    outer: '#0277bd',
    inner: '#00e5ff',
    core: '#ffffff',
    stroke: '#80f8ff',
    label: 'LASER',
    labelColor: '#80f8ff',
  },
  homing_orb: {
    halo: 'rgba(224, 64, 251, 0.36)',
    outer: '#6a1b9a',
    inner: '#e040fb',
    core: '#76ff03',
    stroke: '#ea80fc',
    label: 'CIBLE',
    labelColor: '#ccff90',
  },
  chaos_orb: {
    halo: 'rgba(255, 213, 79, 0.48)',
    outer: '#ff4081',
    inner: '#ffd54f',
    core: '#ffffff',
    stroke: '#ffffff',
    label: '★CHAOS★',
    labelColor: '#ffe082',
  },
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
    const isDragonOrb = isDragonWeaponOrb(this.type);

    if (isVerticalAscent || isDragonOrb) {
      // Descente douce façon Dragon Spirit pour que Bob puisse l'attraper en plein vol
      this.x += Math.sin(this.age * 4) * 18 * dt;
      this.y += (isDragonOrb ? 30 : 38) * dt;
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
      if (isDragonOrb) {
        if (game.bob && game.bob.mounted && game.bob.equipDragonWeapon) {
          game.bob.equipDragonWeapon(this.type, game);
        } else if (game.bob && game.bob.mounted && game.bob.upgradeFirePower) {
          game.bob.upgradeFirePower(game);
        } else {
          game.player.addEnergy(25);
          game.audio?.playPickup?.();
          game.score += 250;
          game.particles?.spawnFloatingText?.(this.x + 10, this.y - 8, 'ORBE DRAGON +250', '#ffca28');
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
    const orbStyle = DRAGON_ORB_STYLE[this.type];
    if (orbStyle) {
      const cx = Math.floor(this.x + this.w / 2);
      const cy = Math.floor(this.y + this.h / 2 + bob);
      const isChaos = this.type === 'chaos_orb';
      const pulse = 1 + Math.sin(this.age * (isChaos ? 15 : 11)) * (isChaos ? 0.22 : 0.14);
      const hue = Math.floor(this.age * 320) % 360;

      ctx.save();
      // Halo lumineux pulsant
      ctx.fillStyle = isChaos ? `hsla(${hue}, 95%, 60%, 0.45)` : orbStyle.halo;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.round((isChaos ? 13 : 11) * pulse), 0, Math.PI * 2);
      ctx.fill();

      // Anneau extérieur
      ctx.fillStyle = isChaos ? `hsl(${hue}, 95%, 52%)` : orbStyle.outer;
      ctx.beginPath();
      ctx.arc(cx, cy, isChaos ? 9.5 : 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Cœur coloré
      ctx.fillStyle = isChaos ? `hsl(${(hue + 90) % 360}, 95%, 62%)` : orbStyle.inner;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Icône pixel-art lisible au centre de chaque orbe
      ctx.fillStyle = orbStyle.core;
      if (this.type === 'fire_orb') {
        // Flamme montante
        ctx.beginPath();
        ctx.moveTo(cx, cy - 5);
        ctx.lineTo(cx + 3.5, cy + 1);
        ctx.lineTo(cx, cy + 4);
        ctx.lineTo(cx - 3.5, cy + 1);
        ctx.closePath();
        ctx.fill();
      } else if (this.type === 'laser_orb') {
        // Éclair / faisceau vertical net
        ctx.fillRect(cx - 1.5, cy - 5, 3, 10);
        ctx.fillRect(cx - 4, cy - 1, 8, 2);
      } else if (this.type === 'homing_orb') {
        // Viseur cible + point central vert néon
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillRect(cx - 5, cy - 0.5, 10, 1);
        ctx.fillRect(cx - 0.5, cy - 5, 1, 10);
        ctx.fillStyle = '#76ff03';
        ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
      } else {
        // Étoile Chaos tournante arc-en-ciel
        const rOut = 5.5;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - rOut, cy - 1, rOut * 2, 2);
        ctx.fillRect(cx - 1, cy - rOut, 2, rOut * 2);
        ctx.fillStyle = '#ffeb3b';
        ctx.fillRect(cx - 2, cy - 2, 4, 4);
      }

      // Contour brillant
      ctx.strokeStyle = isChaos ? '#ffffff' : orbStyle.stroke;
      ctx.lineWidth = isChaos ? 1.5 : 1;
      ctx.beginPath();
      ctx.arc(cx, cy, isChaos ? 9.5 : 8.5, 0, Math.PI * 2);
      ctx.stroke();

      // Étiquette nette au-dessus de l'orbe
      ctx.font = 'bold 6px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#09090b';
      ctx.fillText(orbStyle.label, cx + 1, cy - 10);
      ctx.fillStyle = isChaos ? `hsl(${(hue + 45) % 360}, 100%, 75%)` : orbStyle.labelColor;
      ctx.fillText(orbStyle.label, cx, cy - 11);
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
