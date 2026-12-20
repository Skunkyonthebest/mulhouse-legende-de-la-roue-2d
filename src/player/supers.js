// Les 3 Super Attaques du trio : BAWAAAWWW ! (Skunk), Rush d'impact (Poppy), Hyper Ball (Coco)

export function triggerCatSuper(player, game) {
  const cat = player.getActiveConfig();
  const mult = player.fatModeTimer > 0 ? 2 : 1;
  game.audio.playSuper(cat.id);
  player.superAnimTimer = 0.55;
  player.invulnTimer = Math.max(player.invulnTimer, 0.55);

  if (cat.id === 'skunk') {
    // BAWAAAWWW ! — onde sonore géante + projection hors écran des Schnoukis proches
    game.camera.shake(7, 0.4);
    game.loop.triggerHitStop(0.08);
    game.particles.spawnBigBanner(player.x + player.w / 2, player.y - 16, 'BAWAAAWWW !', '#ffca28');
    game.particles.spawnSonicRings(
      player.x + (player.facing > 0 ? player.w : 0),
      player.y + player.h * 0.45,
      player.facing
    );

    const range = 220;
    const cx = player.x + player.w / 2;
    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      const ex = enemy.x + enemy.w / 2;
      const dx = ex - cx;
      const dy = Math.abs(enemy.y - player.y);
      if (Math.abs(dx) <= range && dy <= 110) {
        const dir = dx >= 0 ? 1 : -1;
        enemy.takeDamage(65 * mult, dir * 520, -240, game, { launchOffscreen: true });
      }
    }
    for (const crate of game.destructibles) {
      if (crate.alive && Math.abs(crate.x - cx) <= range) {
        crate.takeDamage(999, game);
      }
    }
    if (game.boss && game.boss.alive && Math.abs(game.boss.x + game.boss.w / 2 - cx) <= range + 40) {
      game.boss.takeDamage(70 * mult, game);
    }
    return;
  }

  if (cat.id === 'poppy') {
    // Rush d'impact — charge électrique sur 1 cible + onde AoE autour
    game.camera.shake(6, 0.32);
    game.loop.triggerHitStop(0.06);
    game.particles.spawnBigBanner(player.x + player.w / 2, player.y - 16, "RUSH D'IMPACT !", '#4fc3f7');

    // Trouver l'ennemi le plus proche dans le champ
    let target = null;
    let bestDist = 260;
    const cx = player.x + player.w / 2;
    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      const d = Math.hypot(enemy.x - cx, enemy.y - player.y);
      if (d < bestDist) {
        bestDist = d;
        target = enemy;
      }
    }

    if (target) {
      const dir = target.x >= player.x ? 1 : -1;
      player.facing = dir;
      // Traînée électrique entre départ et cible
      game.particles.spawnLightningTrail(player.x + player.w / 2, player.y + player.h / 2, target.x + target.w / 2, target.y + target.h / 2);
      player.x = Math.max(
        game.camera.getLeftBound() + 4,
        Math.min(game.camera.getRightBound() - player.w - 4, target.x - dir * 18)
      );
      player.y = Math.min(game.level.groundY - player.h, target.y);
      player.vx = dir * 180;
      player.vy = -80;

      // Lourds dégâts sur la cible principale
      target.takeDamage(70 * mult, dir * 240, -160, game);

      // Onde AoE électrique autour de l'impact
      const ix = target.x + target.w / 2;
      const iy = target.y + target.h / 2;
      game.particles.spawnShockwave(ix, iy, '#4fc3f7', 95);
      for (const other of game.enemies) {
        if (!other.alive || other === target || other.transformed) continue;
        const d = Math.hypot(other.x + other.w / 2 - ix, other.y + other.h / 2 - iy);
        if (d <= 95) {
          const od = other.x >= ix ? 1 : -1;
          other.takeDamage(38 * mult, od * 220, -140, game);
        }
      }
    } else {
      // Dash électrique vers l'avant même sans cible proche
      player.vx = player.facing * 360;
      game.particles.spawnShockwave(player.x + player.w / 2, player.y + player.h / 2, '#4fc3f7', 75);
    }
    return;
  }

  // Coco : Hyper Ball — boule bleue qui ricoche rapidement d'ennemi en ennemi
  game.camera.shake(4, 0.25);
  game.particles.spawnBigBanner(player.x + player.w / 2, player.y - 16, 'HYPER BALL !', '#80deea');
  player.hyperBall = {
    bouncesLeft: 6,
    timer: 0,
    damage: 34 * mult,
    hitIds: new Set(),
  };
}
