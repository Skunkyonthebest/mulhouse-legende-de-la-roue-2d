// Armes démesurées du mode Dragon Spirit (Ascension du Temple Saint-Étienne & Boss Amiral Ciboulo) :
// 1. Méga Boule de Feu  (fireball) : boules solaires géantes 30 -> 44 px + explosions AoE
// 2. Méga Laser         (laser)    : faisceaux verticaux transperçants plein-écran jusqu'à 36 px + 2 faisceaux inclinés
// 3. Essaim Chercheur   (homing)   : nuées de 3 -> 6 -> 10 missiles plasma guidés façon Macross
// 4. Mode CHAOS MAX !   (chaos)    : surcharge divine de 12 s tirant les 3 armes simultanément !

import { PlayerProjectile } from '../entities/projectile.js';

export const DRAGON_WEAPONS = {
  fireball: {
    id: 'fireball',
    orbType: 'fire_orb',
    name: 'MÉGA FEU !',
    shortLabel: 'FEU',
    color: '#ff7043',
    glow: '#ffca28',
    core: '#fffde7',
    cooldown: 0.25,
    recoil: 4.5,
  },
  laser: {
    id: 'laser',
    orbType: 'laser_orb',
    name: 'MÉGA LASER !',
    shortLabel: 'LASER',
    color: '#00e5ff',
    glow: '#4fc3f7',
    core: '#ffffff',
    cooldown: 0.18,
    recoil: 3.5,
  },
  homing: {
    id: 'homing',
    orbType: 'homing_orb',
    name: 'ESSAIM CHERCHEUR !',
    shortLabel: 'CHERCHEUR',
    color: '#e040fb',
    glow: '#76ff03',
    core: '#ffffff',
    cooldown: 0.34,
    recoil: 3.8,
  },
  chaos: {
    id: 'chaos',
    orbType: 'chaos_orb',
    name: '★ CHAOS MAX ! ★',
    shortLabel: 'CHAOS',
    color: '#ffd54f',
    glow: '#ff4081',
    core: '#ffffff',
    duration: 12.0,
    cooldown: 0.24,
    recoil: 6.0,
  },
};

export const DRAGON_ORB_TO_WEAPON = {
  fire_orb: 'fireball',
  laser_orb: 'laser',
  homing_orb: 'homing',
  chaos_orb: 'chaos',
};

export function isDragonWeaponOrb(type) {
  return Boolean(DRAGON_ORB_TO_WEAPON[type]);
}

export function getDragonWeaponConfig(weaponId) {
  return DRAGON_WEAPONS[weaponId] || DRAGON_WEAPONS.fireball;
}

/**
 * Teste si un rectangle (ennemi / boss / projectile) touche un faisceau laser vertical ou incliné.
 */
function rectIntersectsBeam(rect, originX, originY, topY, halfWidth, angleRad = 0) {
  const rBottom = rect.y + rect.h;
  const rTop = rect.y;
  if (rBottom < topY || rTop > originY) return false;
  const sampleY = Math.max(topY, Math.min(originY, rect.y + rect.h * 0.5));
  const dy = originY - sampleY;
  const beamCenterX = originX + Math.sin(angleRad) * dy;
  const expand = halfWidth + Math.abs(Math.sin(angleRad)) * (rect.h * 0.35);
  return rect.x + rect.w >= beamCenterX - expand && rect.x <= beamCenterX + expand;
}

/**
 * Méga-faisceau Laser Dragon Spirit (stocké dans game.stormZones) :
 * - Traverse tout l'écran de la gueule de Bob jusqu'au sommet (y = -16)
 * - Niveau 1 : 1 gros rayon (18 px)
 * - Niveau 2 : 2 rayons parallèles (2 × 16 px)
 * - Niveau 3 : 1 méga-canon central titanesque (36 px) + 2 faisceaux latéraux inclinés (±16°)
 */
export class DragonMegaLaserBeam {
  constructor(bob, level = 1, isChaos = false) {
    this.type = 'dragon_mega_laser';
    this.bob = bob;
    this.level = Math.max(1, Math.min(3, level));
    this.isChaos = Boolean(isChaos);
    this.life = 0.26;
    this.maxLife = 0.26;
    this.alive = true;
    this.age = 0;
    this.tickTimer = 0;
    this.pulseBurst = 1.0;
  }

  refresh(level, isChaos) {
    this.level = Math.max(1, Math.min(3, level));
    this.isChaos = Boolean(isChaos);
    this.life = 0.26;
    this.maxLife = 0.26;
    this.pulseBurst = 1.0;
  }

  getBeamSpecs() {
    const cx = this.bob.x + this.bob.w / 2;
    const muzzleY = this.bob.y - 2;
    if (this.level <= 1) {
      return [{ ox: cx, oy: muzzleY, width: 10, angle: 0 }];
    }
    if (this.level === 2) {
      return [
        { ox: cx - 13, oy: muzzleY + 2, width: 9, angle: 0 },
        { ox: cx + 13, oy: muzzleY + 2, width: 9, angle: 0 },
      ];
    }
    // Niveau 3 : Méga-canon central affiné (20 px) + 2 faisceaux latéraux effilés (±15°) !
    return [
      { ox: cx, oy: muzzleY - 2, width: 20, angle: 0 },
      { ox: cx - 15, oy: muzzleY + 6, width: 6, angle: -0.26 },
      { ox: cx + 15, oy: muzzleY + 6, width: 6, angle: 0.26 },
    ];
  }

  _applyBeamDamage(game) {
    if (!this.bob || !this.bob.alive) return;
    const specs = this.getBeamSpecs();
    const topY = -20;

    // 1. Pulvérise tous les OVNI traversés par les faisceaux
    const enemyDmg = this.level >= 3 ? 52 : this.level === 2 ? 44 : 38;
    for (const enemy of game.enemies || []) {
      if (!enemy.alive || enemy.transformed) continue;
      for (const b of specs) {
        if (rectIntersectsBeam(enemy, b.ox, b.oy, topY, Math.max(8, b.width * 0.62), b.angle)) {
          enemy.takeDamage(enemyDmg, 0, -90, game, { ignoreShield: true });
          game.particles?.spawnHitSparks?.(
            enemy.x + enemy.w / 2,
            enemy.y + enemy.h / 2,
            this.isChaos ? '#ffd54f' : '#00e5ff',
            6
          );
          break;
        }
      }
    }

    // 2. Efface les tirs ennemis pris dans le cœur du méga-laser
    for (const ep of game.enemyProjectiles || []) {
      if (!ep.alive) continue;
      for (const b of specs) {
        if (rectIntersectsBeam(ep, b.ox, b.oy, topY, Math.max(6, b.width * 0.5), b.angle)) {
          ep.alive = false;
          game.particles?.spawnHitSparks?.(ep.x + ep.w / 2, ep.y + ep.h / 2, '#80deea', 3);
          break;
        }
      }
    }

    // 3. Dégâts calibrés sur Amiral Ciboulo (gros déluge d'étincelles + micro-shake, combat épique préservé)
    if (game.boss && game.boss.alive && !game.boss.dying) {
      const hb = game.boss.getHitbox();
      let hitCount = 0;
      for (const b of specs) {
        if (rectIntersectsBeam(hb, b.ox, b.oy, topY, Math.max(7, b.width * 0.55), b.angle)) {
          hitCount++;
        }
      }
      if (hitCount > 0) {
        const baseBossTick = this.level >= 3 ? 25 : this.level === 2 ? 20 : 16;
        const bossDmg = Math.max(8, Math.round(baseBossTick * (this.isChaos ? 0.52 : 1.0)));
        game.boss.takeDamage(bossDmg, game);
        game.particles?.spawnHitSparks?.(
          hb.x + hb.w * (0.25 + Math.random() * 0.5),
          hb.y + hb.h * 0.72,
          this.isChaos ? '#ff80ab' : '#80f8ff',
          7
        );
      }
    }
  }

  update(dt, game) {
    this.age += dt;
    this.life -= dt;
    this.pulseBurst = Math.max(0, this.pulseBurst - dt * 5);

    if (!this.bob || !this.bob.alive || !this.bob.mounted || !this.bob.verticalMode || this.life <= 0) {
      this.alive = false;
      return;
    }

    this.tickTimer -= dt;
    if (this.tickTimer <= 0) {
      this.tickTimer = 0.12;
      this._applyBeamDamage(game);
    }
  }

  render(ctx) {
    if (!this.alive || !this.bob) return;
    const specs = this.getBeamSpecs();
    const fade = Math.min(1, this.life / 0.14);
    const pulse = 1 + Math.sin(this.age * 46) * 0.08 + this.pulseBurst * 0.12;
    const outerCol = this.isChaos
      ? `hsl(${Math.floor(this.age * 360) % 360}, 95%, 56%)`
      : '#00b0ff';
    const midCol = this.isChaos ? '#ffe082' : '#4fc3f7';
    const coreCol = '#ffffff';

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.globalCompositeOperation = 'lighter';

    for (const b of specs) {
      const beamLen = Math.max(240, b.oy + 32);
      const w = b.width * pulse;

      ctx.save();
      ctx.translate(Math.round(b.ox), Math.round(b.oy));
      if (b.angle) ctx.rotate(b.angle);

      // Halo externe affiné mais intense
      ctx.fillStyle = outerCol;
      ctx.globalAlpha = fade * 0.32;
      ctx.fillRect(Math.round(-w * 0.68), -beamLen, Math.round(w * 1.36), beamLen);

      // Corps néon principal
      ctx.fillStyle = midCol;
      ctx.globalAlpha = fade * 0.84;
      ctx.fillRect(Math.round(-w * 0.5), -beamLen, Math.round(w), beamLen);

      // Cœur blanc incandescent net
      ctx.fillStyle = coreCol;
      ctx.globalAlpha = fade * 0.96;
      const coreW = Math.max(2, Math.round(w * 0.36));
      ctx.fillRect(Math.round(-coreW / 2), -beamLen, coreW, beamLen);

      // Anneaux d'énergie fins qui remontent à toute vitesse
      const scroll = Math.floor(this.age * 540) % 44;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = fade * 0.68;
      for (let ry = -scroll; ry > -beamLen; ry -= 44) {
        ctx.fillRect(Math.round(-w * 0.58), ry, Math.round(w * 1.16), 2);
      }

      // Noyau d'énergie net à la sortie de la gueule de Bob
      const flareR = Math.round(w * 0.44 + 3);
      ctx.fillStyle = outerCol;
      ctx.globalAlpha = fade * 0.52;
      ctx.beginPath();
      ctx.arc(0, 0, flareR + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = fade * 0.95;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, Math.round(flareR * 0.55)), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }
}

/**
 * Tire les Méga Boules de Feu solaires affinées (Niv 1 -> 2 -> 3).
 */
function fireMegaFireballs(bob, game, level, isChaos) {
  const cx = bob.x + bob.w / 2;
  const sy = bob.y - 6;
  const bossMult = isChaos ? 0.30 : level >= 3 ? 0.42 : level === 2 ? 0.50 : 0.62;

  if (level <= 1) {
    const size = 20;
    game.projectiles.push(
      new PlayerProjectile(cx - size / 2, sy - size / 2 + 4, 0, -355, 'dragon_fireball', 46, {
        w: size,
        h: size,
        life: 1.3,
        color: '#ff7043',
        aoeRadius: 56,
        bossDamageMult: bossMult,
        clearsEnemyProjectiles: true,
      })
    );
  } else if (level === 2) {
    const size = 20;
    game.projectiles.push(
      new PlayerProjectile(cx - 14 - size / 2, sy - size / 2 + 6, -22, -360, 'dragon_fireball', 44, {
        w: size,
        h: size,
        life: 1.3,
        color: '#ff7043',
        aoeRadius: 62,
        bossDamageMult: bossMult,
        clearsEnemyProjectiles: true,
      }),
      new PlayerProjectile(cx + 14 - size / 2, sy - size / 2 + 6, 22, -360, 'dragon_fireball', 44, {
        w: size,
        h: size,
        life: 1.3,
        color: '#ff7043',
        aoeRadius: 62,
        bossDamageMult: bossMult,
        clearsEnemyProjectiles: true,
      })
    );
  } else {
    // Niveau 3 : Soleil central puissant (28 px) + 2 boules latérales affinées en éventail (18 px) !
    const sunSize = 28;
    const flankSize = 18;
    game.projectiles.push(
      new PlayerProjectile(cx - sunSize / 2, sy - sunSize / 2 + 2, 0, -372, 'dragon_fireball', 60, {
        w: sunSize,
        h: sunSize,
        life: 1.35,
        color: '#ffca28',
        aoeRadius: 82,
        bossDamageMult: bossMult,
        clearsEnemyProjectiles: true,
      }),
      new PlayerProjectile(cx - 18 - flankSize / 2, sy - flankSize / 2 + 10, -96, -340, 'dragon_fireball', 40, {
        w: flankSize,
        h: flankSize,
        life: 1.25,
        color: '#ff7043',
        aoeRadius: 54,
        bossDamageMult: bossMult * 0.85,
        clearsEnemyProjectiles: true,
      }),
      new PlayerProjectile(cx + 18 - flankSize / 2, sy - flankSize / 2 + 10, 96, -340, 'dragon_fireball', 40, {
        w: flankSize,
        h: flankSize,
        life: 1.25,
        color: '#ff7043',
        aoeRadius: 54,
        bossDamageMult: bossMult * 0.85,
        clearsEnemyProjectiles: true,
      })
    );
  }
}

/**
 * Active ou prolonge le Méga Laser transperçant plein-écran (Niv 1 -> 2 -> 3).
 */
function fireMegaLaser(bob, game, level, isChaos) {
  if (!game.stormZones) game.stormZones = [];
  let beam = game.stormZones.find((z) => z.alive && z.type === 'dragon_mega_laser');
  if (beam) {
    beam.refresh(level, isChaos);
  } else {
    beam = new DragonMegaLaserBeam(bob, level, isChaos);
    game.stormZones.push(beam);
  }
}

/**
 * Lance un essaim de têtes chercheuses plasma effilées façon Macross (3 -> 6 -> 10 missiles).
 */
function fireHomingSwarm(bob, game, level, isChaos) {
  const cx = bob.x + bob.w / 2;
  const sy = bob.y + 4;
  // En mode Chaos, on lance 3/5/6 têtes chercheuses en plus des boules de feu + méga laser pour garder 60 FPS lisibles
  const count = isChaos
    ? level >= 3
      ? 6
      : level === 2
      ? 4
      : 3
    : level >= 3
    ? 10
    : level === 2
    ? 6
    : 3;
  const bossMult = isChaos ? 0.16 : level >= 3 ? 0.24 : level === 2 ? 0.34 : 0.48;
  const dmg = level >= 3 ? 32 : level === 2 ? 34 : 36;

  for (let i = 0; i < count; i++) {
    const ratio = count === 1 ? 0 : (i / (count - 1)) * 2 - 1; // -1 .. +1
    // Éventail spectaculaire gauche/droite façon Itano Circus avant le verrouillage vers le haut
    const launchAngle = -Math.PI / 2 + ratio * (level >= 3 ? 1.48 : level === 2 ? 1.22 : 0.85);
    const launchSpeed = 248 + (i % 3) * 28;
    const vx = Math.cos(launchAngle) * launchSpeed;
    const vy = Math.sin(launchAngle) * launchSpeed;
    const ox = cx + ratio * 18;
    const oy = sy + Math.abs(ratio) * 7;
    const isAltColor = i % 2 === 0;

    game.projectiles.push(
      new PlayerProjectile(ox - 5, oy - 5, vx, vy, 'dragon_homing', dmg, {
        w: 10,
        h: 10,
        life: 2.1,
        color: isAltColor ? '#e040fb' : '#76ff03',
        bossDamageMult: bossMult,
        homingDelay: 0.06 + Math.abs(ratio) * 0.07,
        homingTurnRate: 13.5,
        homingMaxSpeed: 445,
        clearsEnemyProjectiles: false,
      })
    );
  }
}

/**
 * Point d'entrée unique du tir vertical Dragon Spirit de Bob.
 */
export function fireDragonSpiritWeapon(bob, game) {
  const activeId = bob.getActiveDragonWeapon ? bob.getActiveDragonWeapon() : 'fireball';
  const cfg = getDragonWeaponConfig(activeId);
  const level = Math.max(1, Math.min(3, bob.fireLevel || 1));

  bob.fireTimer = cfg.cooldown;
  bob.fireAnim = 0.2;
  bob.recoilY = Math.min(8, (bob.recoilY || 0) + cfg.recoil * (0.75 + level * 0.18));

  const cx = bob.x + bob.w / 2;
  const sy = bob.y - 2;

  if (activeId === 'chaos') {
    // CHAOS MAX ! Les 3 armes démesurées simultanément !
    fireMegaFireballs(bob, game, level, true);
    fireMegaLaser(bob, game, level, true);
    fireHomingSwarm(bob, game, level, true);
    game.audio?.playFlame?.();
    game.audio?.playLaser?.();
    game.camera?.shake?.(2.6 + level * 0.6, 0.12);
    game.particles?.spawnHitSparks?.(cx, sy, '#ffd54f', 7);
    game.particles?.spawnHitSparks?.(cx, sy, '#00e5ff', 5);
  } else if (activeId === 'laser') {
    fireMegaLaser(bob, game, level, false);
    game.audio?.playLaser?.();
    game.camera?.shake?.(1.4 + level * 0.45, 0.09);
    game.particles?.spawnHitSparks?.(cx, sy, '#00e5ff', 5 + level);
  } else if (activeId === 'homing') {
    fireHomingSwarm(bob, game, level, false);
    game.audio?.playLaser?.();
    game.camera?.shake?.(1.2 + level * 0.35, 0.09);
    game.particles?.spawnHitSparks?.(cx, sy, '#e040fb', 4 + level);
    game.particles?.spawnHitSparks?.(cx, sy, '#76ff03', 3);
  } else {
    fireMegaFireballs(bob, game, level, false);
    game.audio?.playFlame?.();
    game.camera?.shake?.(1.5 + level * 0.55, 0.10);
    game.particles?.spawnHitSparks?.(cx, sy, '#ffca28', 5 + level * 2);
  }
}
