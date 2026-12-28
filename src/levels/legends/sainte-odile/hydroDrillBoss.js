// Boss mécanique du Mont Sainte-Odile : MACHINE D'EXTRACTION SCHNOUKI (Frames 10-12 du storyboard)
// Gigantesque pompe à roue à aubes & chaudières en laiton qui siphonne la source,
// combattue au sol avec le trio et des passages aériens automatiques de Bob toutes les ~10 s.
// Compatible 100 % avec le moteur de combat existant (getHitbox, takeDamage, update, render).

import { aabbOverlap } from '../../../core/physics.js';
import { EnemyProjectile } from '../../../entities/projectile.js';
import { Schnouki } from '../../../entities/schnouki.js';
import { Collectible } from '../../../entities/collectible.js';

export class MachineExtractionSchnouki {
  constructor(arenaLeft, arenaRight, groundY) {
    this.name = 'MACHINE D’EXTRACTION SCHNOUKI';
    this.arenaLeft = arenaLeft;
    this.arenaRight = arenaRight;
    this.groundY = groundY;

    this.w = 104;
    this.h = 82;
    this.x = arenaRight - 134;
    this.y = groundY - this.h;
    this.targetY = groundY - this.h;

    this.hp = 960;
    this.maxHp = 960;
    this.alive = true;
    this.dying = false;
    this.dyingTimer = 0;

    this.entering = true;
    this.enterTimer = 0.85;
    this.phase = 1;
    this.animTime = 0;
    this.hitFlash = 0;
    this.boomTick = 0;

    // Bouclier hydraulique destructible en Phase 2 (instantanément brisé par le souffle de Bob !)
    this.shieldHp = 0;
    this.shieldMaxHp = 120;
    this.shieldCooldown = 11.0;

    // Patterns télégraphiés (zéro chrono d'échec, rythme lisible)
    this.attackTimer = 1.6;
    this.attackIndex = 0;
    this.telegraphType = null; // 'hydro_jet' | 'steam_wave' | 'piston_slam'
    this.telegraphTimer = 0;
    this.homeX = arenaRight - 134;
    this.pistonOffset = 0;
    this.reinforceTimer = 10.5;

    // Soutien aérien automatique de Bob le Dragon toutes les ~10 s (Frame 11)
    this.bobInterval = 10.0;
    this.bobCooldown = 5.5; // Premier passage rapide pour montrer Bob dès le début du combat
    this.bobStrike = null; // { state: 'enter'|'fire'|'exit', timer, x, y, hitTicks }
    this.bobStrikeCount = 0;
  }

  getHitbox() {
    return {
      x: this.x + 8,
      y: this.y + 10,
      w: this.w - 16,
      h: this.h - 10,
    };
  }

  takeDamage(amount, game, fromBob = false) {
    if (!this.alive || this.dying) return;
    let dmg = amount;
    if (this.shieldHp > 0) {
      if (fromBob) {
        // Le souffle de feu de Bob fait fondre instantanément le blindage hydraulique
        this.shieldHp = 0;
        game?.audio?.playExplosion?.();
        game?.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + 38, '#ff9800', 76);
        game?.particles?.emitFloatingText?.(
          this.x + this.w / 2,
          this.y - 10,
          'BOB BRISE LE BLINDAGE !',
          '#ffca28'
        );
      } else {
        const absorbed = Math.min(this.shieldHp, dmg);
        this.shieldHp -= absorbed;
        dmg = Math.max(2, Math.round((amount - absorbed) * 0.55));
        game?.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + 28, '#80deea', 5);
        if (this.shieldHp <= 0) {
          game?.audio?.playExplosion?.();
          game?.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + 36, '#4fc3f7', 64);
          game?.particles?.emitFloatingText?.(
            this.x + this.w / 2,
            this.y - 6,
            'BLINDAGE BRISÉ !',
            '#69f0ae'
          );
        }
      }
    }

    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlash = 0.09;
    game?.audio?.playHit?.();
    if (dmg >= 28 || fromBob) {
      game?.loop?.triggerHitStop?.(0.028);
      game?.camera?.shake?.(3.2, 0.16);
    }
    game?.particles?.spawnHitSparks?.(
      this.x + this.w / 2 + (Math.random() * 28 - 14),
      this.y + this.h / 2,
      fromBob ? '#ff9800' : '#fff59d',
      fromBob ? 7 : 4
    );

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.52) {
      this.phase = 2;
      this.shieldHp = this.shieldMaxHp;
      this.shieldCooldown = 12.0;
      // Raccourcit l'attente de Bob si le bouclier vient de s'activer
      this.bobCooldown = Math.min(this.bobCooldown, 3.5);
      game?.camera?.shake?.(4.5, 0.3);
      game?.particles?.emitFloatingText?.(
        this.x + this.w / 2,
        this.y - 14,
        'SURPRESSION PHASE 2 !',
        '#4fc3f7'
      );
      game?.collectibles?.push?.(
        new Collectible(this.arenaLeft + 146, this.groundY - 30, 'kougelhopf')
      );
    }

    if (this.hp <= 0) {
      this.dying = true;
      this.dyingTimer = 2.2;
      this.shieldHp = 0;
      this.telegraphType = null;
      this.bobStrike = null;
      game?.audio?.playExplosion?.();
      game?.camera?.shake?.(7, 0.65);
      if (game) game.score = (game.score || 0) + 3500;
    }
  }

  triggerBobStrike(game) {
    if (this.dying || !this.alive || this.bobStrike) return false;
    this.bobStrikeCount += 1;
    this.bobCooldown = this.bobInterval;
    this.bobStrike = {
      state: 'enter',
      timer: 0,
      x: this.arenaLeft - 72,
      y: 34,
      hitTicks: 0,
    };
    game?.audio?.playGo?.();
    game?.particles?.emitFloatingText?.(
      this.arenaLeft + 115,
      62,
      '★ BOB EN SOUTIEN ! ★',
      '#ffdf80'
    );
    return true;
  }

  _updateBobStrike(dt, game) {
    if (!this.bobStrike) {
      this.bobCooldown -= dt;
      if (this.bobCooldown <= 0) {
        this.triggerBobStrike(game);
      }
      return;
    }

    const b = this.bobStrike;
    b.timer += dt;
    const hoverX = this.arenaLeft + 92;
    const hoverY = 74;

    if (b.state === 'enter') {
      const t = Math.min(1, b.timer / 0.72);
      const ease = 1 - Math.pow(1 - t, 3);
      b.x = this.arenaLeft - 72 + (hoverX - (this.arenaLeft - 72)) * ease;
      b.y = 30 + (hoverY - 30) * ease;
      if (t >= 1) {
        b.state = 'fire';
        b.timer = 0;
        b.hitTicks = 0;
        game?.audio?.playExplosion?.();
      }
    } else if (b.state === 'fire') {
      b.x = hoverX + Math.sin(b.timer * 10) * 3;
      b.y = hoverY + Math.cos(b.timer * 8) * 3;
      // 3 impacts de souffle de feu répartis sur 1,35 s (total ~66 dégâts + brise-bouclier)
      const expectedHits = Math.floor(b.timer / 0.42) + 1;
      if (expectedHits > b.hitTicks && b.hitTicks < 3) {
        b.hitTicks = expectedHits;
        this.takeDamage(24, game, true);
        game?.particles?.spawnExplosion?.(
          this.x + 24 + Math.random() * 44,
          this.y + 22 + Math.random() * 28,
          0.95
        );
      }
      if (b.timer >= 1.38) {
        b.state = 'exit';
        b.timer = 0;
      }
    } else if (b.state === 'exit') {
      b.x -= 195 * dt;
      b.y -= 85 * dt;
      if (b.timer >= 0.95 || b.x < this.arenaLeft - 90) {
        this.bobStrike = null;
      }
    }
  }

  update(dt, game) {
    if (!this.alive) return;
    this.animTime += dt;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);

    // Frame 12 : Destruction spectaculaire de la Machine (explosions + jets d'eau libérés !)
    if (this.dying) {
      this.dyingTimer -= dt;
      this.boomTick -= dt;
      if (this.boomTick <= 0) {
        this.boomTick = 0.2;
        const bx = this.x + 10 + Math.random() * (this.w - 20);
        const by = this.y + 8 + Math.random() * (this.h - 18);
        game?.particles?.spawnExplosion?.(bx, by, 1.25);
        game?.particles?.spawnHitSparks?.(bx, by, '#4fc3f7', 6);
        game?.audio?.playExplosion?.();
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        game?.particles?.spawnExplosion?.(this.x + this.w / 2, this.y + this.h / 2, 2.0);
        game?.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 110);
      }
      return;
    }

    // Démarrage en pression de la Pompe (secousse + vapeur)
    if (this.entering) {
      this.enterTimer -= dt;
      this.x = this.homeX + Math.sin(this.animTime * 42) * 2;
      if (this.enterTimer <= 0) {
        this.entering = false;
        this.x = this.homeX;
        game?.camera?.shake?.(4.5, 0.3);
        game?.audio?.playExplosion?.();
      }
      return;
    }

    // Passage aérien automatique de Bob toutes les ~10 s
    this._updateBobStrike(dt, game);

    // Recharge périodique du bouclier hydraulique en Phase 2
    if (this.phase >= 2 && this.shieldHp <= 0) {
      this.shieldCooldown -= dt;
      if (this.shieldCooldown <= 0) {
        this.shieldHp = Math.round(this.shieldMaxHp * 0.75);
        this.shieldCooldown = 12.5;
        game?.particles?.emitFloatingText?.(
          this.x + this.w / 2,
          this.y - 8,
          'BLINDAGE HYDRO !',
          '#80deea'
        );
      }
    }

    // Renfort léger occasionnel + plat alsacien
    this.reinforceTimer -= dt;
    if (this.reinforceTimer <= 0) {
      this.reinforceTimer = this.phase >= 2 ? 11.5 : 14.5;
      const aliveMinions = (game?.enemies || []).filter((e) => e.alive).length;
      if (aliveMinions < 2 && game?.enemies) {
        const spawnX = this.arenaLeft + 52;
        const minion = new Schnouki(this.phase >= 2 ? 'technicien' : 'soldat', spawnX, this.groundY - 34);
        minion.arenaId = 'boss_pompe';
        game.enemies.push(minion);
      }
      if (game?.collectibles && game.collectibles.length < 2) {
        game.collectibles.push(
          new Collectible(this.arenaLeft + 92 + Math.random() * 145, this.groundY - 30, 'bretzel')
        );
      }
    }

    // Légère vibration mécanique des pistons
    this.pistonOffset = Math.sin(this.animTime * (this.phase >= 2 ? 12 : 7)) * 3;
    this.x = this.homeX + Math.sin(this.animTime * 2.4) * 3;

    // Télégraphe & exécution des attaques de la Pompe
    if (this.telegraphType) {
      this.telegraphTimer -= dt;
      if (this.telegraphTimer <= 0) {
        this._executeAttack(this.telegraphType, game);
        this.telegraphType = null;
      }
    } else {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        const patterns =
          this.phase >= 2
            ? ['hydro_jet', 'steam_wave', 'piston_slam']
            : ['hydro_jet', 'steam_wave'];
        this.telegraphType = patterns[this.attackIndex % patterns.length];
        this.attackIndex += 1;
        this.telegraphTimer = this.phase >= 2 ? 0.55 : 0.72;
        this.attackTimer = this.phase >= 2 ? 2.25 : 2.75;
      }
    }

    // Contact direct avec le chat actif (respecte garde et invincibilité)
    if (game?.player && aabbOverlap(this.getHitbox(), game.player.getHurtbox())) {
      game.player.takeDamage(15, game, this.x + this.w / 2);
    }
  }

  _executeAttack(type, game) {
    if (!game?.enemyProjectiles) return;
    if (type === 'hydro_jet') {
      // Salve de jets d'eau siphonnée sous haute pression
      const count = this.phase >= 2 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const angle = Math.PI + (i - (count - 1) / 2) * 0.19;
        const speed = this.phase >= 2 ? 156 : 134;
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed * 0.52;
        game.enemyProjectiles.push(
          new EnemyProjectile(this.x + 6, this.y + 28, vx, vy, 12, '#29b6f6', 'bubble')
        );
      }
      game?.audio?.playBretzelBeam?.();
    } else if (type === 'steam_wave') {
      // Onde de vapeur dorée rasant les pavés (à sauter !)
      game.camera?.shake?.(3.2, 0.2);
      game.particles?.spawnDust?.(this.x + 4, this.groundY, 8);
      game.enemyProjectiles.push(
        new EnemyProjectile(this.x + 2, this.groundY - 12, -158, 0, 14, '#ffca28', 'laser')
      );
      if (this.phase >= 2) {
        game.enemyProjectiles.push(
          new EnemyProjectile(this.x + 2, this.groundY - 28, -138, 0, 12, '#80deea', 'bubble')
        );
      }
      game?.audio?.playPaw?.(true);
    } else if (type === 'piston_slam') {
      // Coup de bélier hydraulique : double onde + pluie de bulles
      game.camera?.shake?.(4.5, 0.28);
      game.enemyProjectiles.push(
        new EnemyProjectile(this.x + 4, this.groundY - 12, -172, 0, 14, '#ff7043', 'laser'),
        new EnemyProjectile(this.x + 14, this.y + 14, -120, -45, 11, '#4fc3f7', 'bubble'),
        new EnemyProjectile(this.x + 14, this.y + 14, -165, -28, 11, '#4fc3f7', 'bubble')
      );
      game?.audio?.playExplosion?.();
    }
  }

  render(ctx, assets) {
    if (!this.alive) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    const x = Math.round(this.x);
    const y = Math.round(this.y);
    const flash = this.hitFlash > 0;
    const wheelAngle = this.animTime * (this.phase >= 2 ? 5.2 : 3.2);

    // Ombre au sol
    ctx.fillStyle = 'rgba(18, 14, 12, 0.5)';
    ctx.fillRect(x + 4, this.groundY - 2, this.w - 4, 6);

    // Socle lourd en fonte & engrenages bas
    ctx.fillStyle = flash ? '#ffffff' : '#2c2523';
    ctx.fillRect(x + 6, y + 66, 86, 16);
    ctx.fillStyle = flash ? '#fff59d' : '#544741';
    ctx.fillRect(x + 10, y + 69, 78, 10);

    // Chaudière principale en laiton & cuivre riveté (centre-gauche)
    ctx.fillStyle = flash ? '#ffffff' : '#7b4f2b';
    ctx.fillRect(x + 14, y + 26, 48, 42);
    ctx.fillStyle = flash ? '#fff59d' : '#b87a3d';
    ctx.fillRect(x + 18, y + 29, 40, 12);
    ctx.fillStyle = '#e0a960';
    ctx.fillRect(x + 20, y + 31, 34, 4);
    // Bandes de cerclage fonte
    ctx.fillStyle = '#3e2d24';
    ctx.fillRect(x + 14, y + 42, 48, 3);
    ctx.fillRect(x + 14, y + 56, 48, 3);

    // Cheminées de vapeur (haut-centre)
    ctx.fillStyle = flash ? '#ffffff' : '#4a3c35';
    ctx.fillRect(x + 44, y - 6, 12, 32);
    ctx.fillRect(x + 60, y + 4, 10, 24);
    ctx.fillStyle = '#b87a3d';
    ctx.fillRect(x + 42, y - 8, 16, 4);
    ctx.fillRect(x + 58, y + 2, 14, 4);
    // Volutes de vapeur animées
    const puff = (this.animTime * 22) % 18;
    ctx.fillStyle = 'rgba(236, 244, 248, 0.65)';
    ctx.fillRect(x + 46, Math.round(y - 14 - puff), 8, 6);
    ctx.fillRect(x + 62, Math.round(y - 6 - ((puff + 9) % 18)), 6, 5);

    // Cuve d'eau pressurisée en verre (centre-haut gauche)
    ctx.fillStyle = '#10242e';
    ctx.fillRect(x + 20, y + 8, 20, 20);
    const wBob = Math.round(Math.sin(this.animTime * 8) * 2);
    ctx.fillStyle = '#29b6f6';
    ctx.fillRect(x + 22, y + 12 + wBob, 16, 14 - wBob);
    ctx.fillStyle = '#b3e5fc';
    ctx.fillRect(x + 24, y + 13 + wBob, 4, 9);

    // Dôme pilote Schnouki (au-dessus de la cuve)
    ctx.fillStyle = '#80deea';
    ctx.fillRect(x + 22, y - 4, 16, 12);
    ctx.fillStyle = '#66bb6a';
    ctx.fillRect(x + 26, y, 8, 8);
    ctx.fillStyle = '#e040fb';
    ctx.fillRect(x + 25, y + 2, 6, 3);

    // Grande ROUE À AUBES rotative en bois & bronze (droite de la machine, Frame 10-11)
    const wx = x + 80;
    const wy = y + 52;
    const wr = 24;
    ctx.fillStyle = '#3e2723';
    ctx.beginPath();
    ctx.arc(wx, wy, wr + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = flash ? '#ffffff' : '#a16b3b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wx, wy, wr - 2, 0, Math.PI * 2);
    ctx.stroke();
    // Pales rotatives
    ctx.strokeStyle = '#d7a161';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const a = wheelAngle + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(wx - 4, wy - 4, 8, 8);
    // Éclaboussures turquoise sous la roue à aubes
    ctx.fillStyle = '#4fc3f7';
    ctx.fillRect(wx - 18, y + 74 + (Math.floor(this.animTime * 14) % 3), 36, 5);
    ctx.fillStyle = '#e1f5fe';
    ctx.fillRect(wx - 12, y + 73, 10, 2);
    ctx.fillRect(wx + 4, y + 75, 10, 2);

    // Buse d'extraction / canon hydro-piston (avant gauche)
    const px = Math.round(x + 2 + this.pistonOffset);
    ctx.fillStyle = '#37474f';
    ctx.fillRect(px, y + 32, 16, 12);
    ctx.fillStyle = '#0288d1';
    ctx.fillRect(px - 4, y + 34, 8, 8);
    ctx.fillStyle = '#80deea';
    ctx.fillRect(px - 6, y + 36, 4, 4);

    // Jets d'eau libérés en cas de destruction (Frame 12)
    if (this.dying) {
      ctx.fillStyle = 'rgba(79, 195, 247, 0.85)';
      ctx.fillRect(x + 26, y - 42, 10, 56);
      ctx.fillRect(x + 68, y - 34, 12, 48);
      ctx.fillStyle = '#e1f5fe';
      ctx.fillRect(x + 29, y - 40, 4, 48);
    }

    // Télégraphe d'attaque bien lisible
    if (this.telegraphType) {
      const pulse = 0.55 + Math.sin(this.animTime * 22) * 0.45;
      ctx.fillStyle =
        this.telegraphType === 'hydro_jet'
          ? `rgba(79, 195, 247, ${pulse.toFixed(2)})`
          : `rgba(255, 167, 38, ${pulse.toFixed(2)})`;
      ctx.fillRect(x - 14, y + 20, 12, 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', x - 8, y + 29);
    }

    // Bouclier hydraulique actif en Phase 2
    if (this.shieldHp > 0) {
      ctx.strokeStyle = '#80deea';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 6, y - 4, this.w + 14, this.h + 6);
      ctx.fillStyle = 'rgba(41, 182, 246, 0.16)';
      ctx.fillRect(x - 6, y - 4, this.w + 14, this.h + 6);
      ctx.lineWidth = 1;
    }

    // Frame 11 : Rendu de BOB LE DRAGON en piqué aérien crachant son souffle de feu !
    if (this.bobStrike) {
      this._renderBobAirStrike(ctx, assets, x, y);
    }

    ctx.restore();
  }

  _renderBobAirStrike(ctx, assets, bossX, bossY) {
    const b = this.bobStrike;
    const bx = Math.round(b.x);
    const by = Math.round(b.y);

    // Souffle de feu massif de Bob vers la Machine d'Extraction
    if (b.state === 'fire') {
      const mouthX = bx + 54;
      const mouthY = by + 26;
      const targetX = bossX + 34;
      const targetY = bossY + 34;
      const flicker = Math.sin(this.animTime * 36) * 4;

      // Cône externe orange-rouge
      ctx.fillStyle = 'rgba(255, 87, 34, 0.84)';
      ctx.beginPath();
      ctx.moveTo(mouthX, mouthY - 3);
      ctx.lineTo(targetX, targetY - 22 + flicker);
      ctx.lineTo(targetX + 18, targetY + 18 - flicker);
      ctx.lineTo(mouthX, mouthY + 4);
      ctx.closePath();
      ctx.fill();

      // Cœur doré intense
      ctx.fillStyle = 'rgba(255, 213, 79, 0.92)';
      ctx.beginPath();
      ctx.moveTo(mouthX, mouthY - 1);
      ctx.lineTo(targetX - 4, targetY - 11 - flicker * 0.5);
      ctx.lineTo(targetX + 6, targetY + 8 + flicker * 0.5);
      ctx.lineTo(mouthX, mouthY + 2);
      ctx.closePath();
      ctx.fill();

      // Éclats incandescents sur le blindage
      ctx.fillStyle = '#fffde7';
      ctx.fillRect(targetX - 4, targetY - 6 + Math.round(flicker), 12, 10);
    }

    // Sprite pixel-art de Bob en vol (tourné vers la droite)
    const img = assets?.get?.('bob_fly') || assets?.get?.('bob_idle');
    if (img && img.naturalWidth > 0) {
      ctx.drawImage(img, bx, by, 62, 52);
    } else {
      ctx.fillStyle = '#43a047';
      ctx.fillRect(bx, by, 52, 38);
      ctx.fillStyle = '#ffca28';
      ctx.fillRect(bx + 42, by + 12, 10, 8);
    }
  }
}

// Alias rétro-compatible
export const ForeuseHydroSchnouki = MachineExtractionSchnouki;
