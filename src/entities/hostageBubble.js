// Bulles-otages façon Metal Slug : trésors mulhousiens ou politiciens 100 % fictifs
// Crever la bulle lâche des bretzels / énergie et débloque une fiche du Carnet de Mulhouse.

import { aabbOverlap } from '../core/physics.js';
import { Collectible } from './collectible.js';

export class HostageBubble {
  constructor(x, y, patrimoineId, quip = 'MERCI LES CHATS !') {
    this.x = x;
    this.y = y;
    this.baseY = y;
    this.w = 34;
    this.h = 34;
    this.patrimoineId = patrimoineId;
    this.quip = quip;
    this.alive = true;
    this.age = Math.random() * 6;
  }

  pop(game) {
    if (!this.alive) return;
    this.alive = false;
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;

    game.score += 350;
    game.player.addEnergy(20);
    game.audio.playCarnetUnlock();
    game.particles.spawnShockwave(cx, cy, '#80deea', 44);
    game.particles.spawnHitSparks(cx, cy, '#fff59d', 12);
    game.particles.spawnBigBanner(cx, this.y - 12, 'OTAGE LIBÉRÉ !', '#80deea');
    game.particles.spawnFloatingText(cx, this.y + 4, this.quip, '#fff59d');

    // Récompenses généreuses
    game.collectibles.push(new Collectible(cx - 12, cy - 8, 'bretzel'));
    game.collectibles.push(new Collectible(cx + 4, cy - 8, 'energy'));

    // Débloquer la fiche dans le Carnet de Mulhouse
    if (this.patrimoineId && game.unlockPatrimoine) {
      game.unlockPatrimoine(this.patrimoineId);
    }
  }

  update(dt, game) {
    if (!this.alive) return;
    this.age += dt;
    this.y = this.baseY + Math.sin(this.age * 2.8) * 6;

    // Peut être éclatée par contact direct du chat ou de Bob
    const hitter = game.bob && game.bob.mounted ? game.bob : game.player;
    if (aabbOverlap(this, hitter)) {
      this.pop(game);
      return;
    }

    // Ou par un projectile joueur
    for (const p of game.projectiles) {
      if (p.alive && aabbOverlap(this, p)) {
        p.alive = false;
        this.pop(game);
        return;
      }
    }
  }

  render(ctx, assets) {
    if (!this.alive) return;
    const cx = Math.floor(this.x + this.w / 2);
    const cy = Math.floor(this.y + this.h / 2);
    const img = assets.get('hostage_book');

    ctx.save();
    // Halo discret
    ctx.fillStyle = 'rgba(128, 222, 234, 0.2)';
    ctx.beginPath();
    ctx.arc(cx, cy, 19 + Math.sin(this.age * 5) * 1.5, 0, Math.PI * 2);
    ctx.fill();

    if (img) {
      ctx.drawImage(img, cx - Math.floor(img.width / 2), cy - Math.floor(img.height / 2));
    }

    // Reflet bulle irisée
    ctx.strokeStyle = 'rgba(224, 247, 250, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(cx - 8, cy - 10, 4, 2);
    ctx.fillRect(cx - 10, cy - 8, 2, 3);

    // Petite flèche d'appel au-dessus
    if (Math.floor(this.age * 3) % 2 === 0) {
      ctx.fillStyle = '#ffca28';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('FICHE!', cx, Math.floor(this.y - 4));
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }
}
