// Collectibles : bretzels fumants (soin + Trop-Plein), arme Bretzelisateur, orbes d'énergie statique

import { aabbOverlap, resolveEntityWorld } from '../core/physics.js';

export class Collectible {
  constructor(x, y, type = 'bretzel') {
    this.x = x;
    this.y = y;
    this.w = 22;
    this.h = 18;
    this.vx = (Math.random() - 0.5) * 60;
    this.vy = -130;
    this.type = type; // 'bretzel' | 'weapon_bretzel' | 'energy'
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

    const collector = game.bob && game.bob.mounted ? game.bob : game.player;
    if (aabbOverlap(this, collector)) {
      this.alive = false;
      if (this.type === 'bretzel') {
        game.player.eatBretzel(game);
      } else if (this.type === 'weapon_bretzel') {
        game.player.equipWeapon('bretzelisateur', 18);
        game.audio.playPickup();
        game.score += 250;
        game.particles.spawnBigBanner(this.x, this.y - 14, 'BRETZELISATEUR !', '#ffca28');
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
    if (this.type === 'weapon_bretzel') key = 'weapon_bretzel_idle';
    else if (this.type === 'energy') key = 'pickup_energy';

    const img = assets.get(key);
    if (!img) return;
    const dx = Math.floor(this.x + this.w / 2 - img.width / 2);
    const dy = Math.floor(this.y + this.h - img.height + bob);
    ctx.drawImage(img, dx, dy);
  }
}
