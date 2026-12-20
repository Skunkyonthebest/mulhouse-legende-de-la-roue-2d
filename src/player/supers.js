// Les 3 Super Attaques du trio : BAWAAAWWW ! (Skunk), Rush d'impact (Poppy), Hyper Ball (Coco)

export function triggerCatSuper(player, game) {
  const cat = player.getActiveConfig();
  const mult = player.fatModeTimer > 0 ? 2 : 1;
  const aimUp = Boolean(player.aimUp);
  game.audio.playSuper(cat.id);
  player.superAnimTimer = 0.55;
  player.superAimUp = aimUp;
  player.invulnTimer = Math.max(player.invulnTimer, 0.55);
  player.animator?.triggerSquash(aimUp ? 0.86 : 1.18, aimUp ? 1.18 : 0.86);

  if (cat.id === 'skunk') {
    // BAWAAAWWW ! — onde sonore géante (horizontale ou verticale si aimUp)
    game.camera.shake(7, 0.4);
    game.loop.triggerHitStop(0.08);
    game.particles.spawnBigBanner(player.x + player.w / 2, player.y - 16, 'BAWAAAWWW !', '#ffca28');
    if (aimUp) {
      game.particles.spawnSonicRingsUp(player.x + player.w / 2, player.y - 6);
    } else {
      game.particles.spawnSonicRings(
        player.x + (player.facing > 0 ? player.w : 0),
        player.y + player.h * 0.45,
        player.facing
      );
    }

    const range = 220;
    const cx = player.x + player.w / 2;
    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      const ex = enemy.x + enemy.w / 2;
      const dx = ex - cx;
      const dy = aimUp ? player.y - enemy.y : Math.abs(enemy.y - player.y);
      const inZone = aimUp
        ? Math.abs(dx) <= 135 && dy >= -24 && dy <= 210
        : Math.abs(dx) <= range && dy <= 110;
      if (inZone) {
        const dir = dx >= 0 ? 1 : -1;
        enemy.takeDamage(65 * mult, dir * (aimUp ? 220 : 520), aimUp ? -360 : -240, game, { launchOffscreen: true });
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
    // Rush d'impact — charge électrique (ou bond électrique ascendant si aimUp)
    game.camera.shake(6, 0.32);
    game.loop.triggerHitStop(0.06);
    game.particles.spawnBigBanner(player.x + player.w / 2, player.y - 16, "RUSH D'IMPACT !", '#4fc3f7');

    // Trouver l'ennemi le plus proche dans le champ (priorité aux cibles hautes si aimUp)
    let target = null;
    let bestScore = 260;
    const cx = player.x + player.w / 2;
    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      const d = Math.hypot(enemy.x - cx, enemy.y - player.y);
      const score = aimUp && enemy.y < player.y - 10 ? d * 0.6 : d;
      if (d < 260 && score < bestScore) {
        bestScore = score;
        target = enemy;
      }
    }

    if (target) {
      const dir = target.x >= player.x ? 1 : -1;
      player.facing = dir;
      game.particles.spawnLightningTrail(player.x + player.w / 2, player.y + player.h / 2, target.x + target.w / 2, target.y + target.h / 2);
      player.x = Math.max(
        game.camera.getLeftBound() + 4,
        Math.min(game.camera.getRightBound() - player.w - 4, target.x - dir * 18)
      );
      player.y = Math.min(game.level.groundY - player.h, target.y);
      player.vx = aimUp ? dir * 80 : dir * 180;
      player.vy = aimUp ? -210 : -80;

      target.takeDamage(70 * mult, dir * 240, -160, game);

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
    } else if (aimUp) {
      player.vy = -250;
      player.onGround = false;
      game.particles.spawnShockwave(player.x + player.w / 2, player.y - 4, '#4fc3f7', 85);
      if (game.boss && game.boss.alive && Math.abs(game.boss.x + game.boss.w / 2 - cx) <= 130) {
        game.boss.takeDamage(55 * mult, game);
      }
    } else {
      player.vx = player.facing * 360;
      game.particles.spawnShockwave(player.x + player.w / 2, player.y + player.h / 2, '#4fc3f7', 75);
    }
    return;
  }

  // Coco : Hyper Ball — boule bleue qui ricoche (ou vrille ascendante bleue si aimUp)
  game.camera.shake(4, 0.25);
  game.particles.spawnBigBanner(player.x + player.w / 2, player.y - 16, 'HYPER BALL !', '#80deea');
  if (aimUp) {
    player.vy = -240;
    player.onGround = false;
    game.particles.spawnShockwave(player.x + player.w / 2, player.y, '#80deea', 75);
  }
  player.hyperBall = {
    bouncesLeft: 6,
    timer: aimUp ? 0.14 : 0,
    damage: 34 * mult,
    hitIds: new Set(),
    aimUp,
  };
}
