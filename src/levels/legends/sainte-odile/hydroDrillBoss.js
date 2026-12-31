// Boss mécanique du Mont Sainte-Odile : MACHINE D'EXTRACTION SCHNOUKI (Sprite 16-bit dédié)
// Colosse steampunk-alien (174x166) : dôme pilote Schnouki, bras foreuse gauche, bras plasma droit,
// engrenages bronze, cuve d'eau pressurisée, roue à aubes géante, jauge PRESSION (0-100 % DANGER),
// bulle tactique de Poe (« Visez les vannes de pression et les engrenages ! ») et soutien aérien de Bob.
// Compatible 100 % avec le moteur de combat existant (getHitbox, takeDamage, update, render).

import { aabbOverlap } from '../../../core/physics.js';
import { EnemyProjectile } from '../../../entities/projectile.js';
import { Schnouki } from '../../../entities/schnouki.js';
import { Collectible } from '../../../entities/collectible.js';
import { drawPoeSprite, preloadPoeSprite, POE_STATES } from './poeSprite.js';

let cachedBossSprite = null;
export function preloadBossSprite() {
  preloadPoeSprite();
  return getBossSprite();
}
function getBossSprite() {
  if (typeof Image === 'undefined') return null;
  if (!cachedBossSprite) {
    cachedBossSprite = new Image();
    cachedBossSprite.src = './assets/sprites/sainte-odile/boss-machine-extraction.png';
  }
  return cachedBossSprite;
}

export class MachineExtractionSchnouki {
  constructor(arenaLeft, arenaRight, groundY) {
    this.name = 'MACHINE D’EXTRACTION SCHNOUKI';
    this.arenaLeft = arenaLeft;
    this.arenaRight = arenaRight;
    this.groundY = groundY;

    this.w = 174;
    this.h = 166;
    this.homeX = arenaRight - 186;
    this.x = this.homeX;
    this.y = groundY - 156;
    this.targetY = groundY - 156;

    this.hp = 980;
    this.maxHp = 980;
    this.alive = true;
    this.dying = false;
    this.dyingTimer = 0;

    this.entering = true;
    this.enterTimer = 0.85;
    this.phase = 1;
    this.animTime = 0;
    this.hitFlash = 0;
    this.boomTick = 0;

    // Jauge de PRESSION (0 -> 100 % : ⚠ DANGER ⚠ au-dessus de 70 %, surpression à 100 %)
    this.pressure = 38;
    this.maxPressure = 100;

    // Bouclier hydraulique destructible en Phase 2 (instantanément brisé par le souffle de Bob !)
    this.shieldHp = 0;
    this.shieldMaxHp = 120;
    this.shieldCooldown = 11.5;

    // Patterns télégraphiés (zéro chrono d'échec, rythme lisible)
    this.attackTimer = 1.65;
    this.attackIndex = 0;
    this.telegraphType = null; // 'hydro_jet' | 'plasma_arc' | 'drill_wave'
    this.telegraphTimer = 0;
    this.reinforceTimer = 9.5;

    // Bulle tactique de Poe au début du combat
    this.poeTipTimer = 6.2;

    // Soutien aérien automatique de Bob le Dragon toutes les ~10 s
    this.bobInterval = 10.0;
    this.bobCooldown = 5.2;
    this.bobStrike = null; // { state: 'enter'|'fire'|'exit', timer, x, y, hitTicks }
    this.bobStrikeCount = 0;
    this.charmedTimer = 0;

    // Précharge le sprite 16-bit dès l'instanciation
    getBossSprite();
  }

  getHitbox() {
    // Zone touchable généreuse couvrant tuyaux, engrenages, vannes & châssis central
    return {
      x: this.x + 14,
      y: this.y + 34,
      w: this.w - 30,
      h: this.h - 38,
    };
  }

  applyCharm(duration = 1.5, damage = 58, game = null) {
    if (!this.alive || this.dying) return false;
    this.charmedTimer = Math.max(this.charmedTimer || 0, duration);
    this.telegraphType = null;
    this.telegraphTimer = 0;
    this.attackTimer = Math.max(this.attackTimer, duration + 0.35);
    this.pressure = Math.max(15, this.pressure - 18);
    const cx = this.x + this.w * 0.52;
    const cy = this.y + 34;
    if (damage > 0) this.takeDamage(damage, game);
    game?.particles?.spawnFloatingText?.(cx, Math.max(24, this.y + 10), '♥ OOOOH ! ♥', '#ff80ab');
    game?.particles?.spawnHitSparks?.(cx, cy, '#ff80ab', 10);
    if (game?.collectibles) {
      game.collectibles.push(new Collectible(this.x - 16, this.groundY - 26, 'bretzel'));
      game.collectibles.push(new Collectible(this.x + 14, this.groundY - 26, 'bretzel'));
    }
    return true;
  }

  takeDamage(amount, game, fromBob = false) {
    if (!this.alive || this.dying) return;
    let dmg = amount;

    if (this.shieldHp > 0) {
      if (fromBob) {
        this.shieldHp = 0;
        this.pressure = Math.max(15, this.pressure - 22);
        game?.audio?.playExplosion?.();
        game?.particles?.spawnShockwave?.(this.x + 74, this.y + 94, '#ff9800', 84);
        game?.particles?.emitFloatingText?.(
          this.x + 76,
          this.y + 18,
          'BOB BRISE LE BLINDAGE !',
          '#ffca28'
        );
      } else {
        const absorbed = Math.min(this.shieldHp, dmg);
        this.shieldHp -= absorbed;
        dmg = Math.max(2, Math.round((amount - absorbed) * 0.55));
        game?.particles?.spawnHitSparks?.(this.x + 62, this.y + 84, '#80deea', 5);
        if (this.shieldHp <= 0) {
          game?.audio?.playExplosion?.();
          game?.particles?.spawnShockwave?.(this.x + 72, this.y + 92, '#4fc3f7', 72);
          game?.particles?.emitFloatingText?.(
            this.x + 76,
            this.y + 22,
            'VANNE BRISÉE !',
            '#69f0ae'
          );
        }
      }
    } else {
      // Frapper les vannes & engrenages relâche la pression de la machine
      this.pressure = Math.max(12, this.pressure - (fromBob ? 14 : 4));
    }

    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlash = 0.09;
    game?.audio?.playHit?.();
    if (dmg >= 28 || fromBob) {
      game?.loop?.triggerHitStop?.(0.028);
      game?.camera?.shake?.(3.2, 0.16);
    }
    game?.particles?.spawnHitSparks?.(
      this.x + 38 + Math.random() * 68,
      this.y + 62 + Math.random() * 58,
      fromBob ? '#ff9800' : '#fff59d',
      fromBob ? 7 : 4
    );

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.52) {
      this.phase = 2;
      this.shieldHp = this.shieldMaxHp;
      this.shieldCooldown = 12.5;
      this.pressure = Math.min(86, this.pressure + 20);
      this.bobCooldown = Math.min(this.bobCooldown, 3.5);
      game?.camera?.shake?.(4.5, 0.3);
      game?.particles?.emitFloatingText?.(
        this.x + 78,
        this.y + 12,
        'SURPRESSION PHASE 2 !',
        '#ff7043'
      );
      game?.collectibles?.push?.(
        new Collectible(this.arenaLeft + 140, this.groundY - 30, 'kougelhopf')
      );
    }

    if (this.hp <= 0) {
      this.dying = true;
      this.dyingTimer = 2.2;
      this.shieldHp = 0;
      this.pressure = 0;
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
      x: this.arenaLeft - 74,
      y: 44,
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
    const hoverX = this.arenaLeft + 88;
    const hoverY = 82;

    if (b.state === 'enter') {
      const t = Math.min(1, b.timer / 0.72);
      const ease = 1 - Math.pow(1 - t, 3);
      b.x = this.arenaLeft - 74 + (hoverX - (this.arenaLeft - 74)) * ease;
      b.y = 40 + (hoverY - 40) * ease;
      if (t >= 1) {
        b.state = 'fire';
        b.timer = 0;
        b.hitTicks = 0;
        game?.audio?.playExplosion?.();
      }
    } else if (b.state === 'fire') {
      b.x = hoverX + Math.sin(b.timer * 10) * 3;
      b.y = hoverY + Math.cos(b.timer * 8) * 3;
      const expectedHits = Math.floor(b.timer / 0.42) + 1;
      if (expectedHits > b.hitTicks && b.hitTicks < 3) {
        b.hitTicks = expectedHits;
        this.takeDamage(24, game, true);
        game?.particles?.spawnExplosion?.(
          this.x + 26 + Math.random() * 52,
          this.y + 68 + Math.random() * 44,
          1.0
        );
      }
      if (b.timer >= 1.38) {
        b.state = 'exit';
        b.timer = 0;
      }
    } else if (b.state === 'exit') {
      b.x -= 195 * dt;
      b.y -= 85 * dt;
      if (b.timer >= 0.95 || b.x < this.arenaLeft - 92) {
        this.bobStrike = null;
      }
    }
  }

  update(dt, game) {
    if (!this.alive) return;
    this.animTime += dt;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.poeTipTimer > 0) this.poeTipTimer = Math.max(0, this.poeTipTimer - dt);

    // Destruction spectaculaire (explosions + jets d'eau turquoise libérés)
    if (this.dying) {
      this.dyingTimer -= dt;
      this.boomTick -= dt;
      if (this.boomTick <= 0) {
        this.boomTick = 0.2;
        const bx = this.x + 18 + Math.random() * (this.w - 36);
        const by = this.y + 24 + Math.random() * (this.h - 40);
        game?.particles?.spawnExplosion?.(bx, by, 1.3);
        game?.particles?.spawnHitSparks?.(bx, by, '#4fc3f7', 7);
        game?.audio?.playExplosion?.();
      }
      if (this.dyingTimer <= 0) {
        this.alive = false;
        game?.particles?.spawnExplosion?.(this.x + this.w / 2, this.y + this.h / 2, 2.2);
        game?.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 124);
      }
      return;
    }

    // Mise en pression initiale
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

    // Pilote Schnouki attendri par le Patounage de Poppy (~1,5 s : bercé, ne tire pas)
    if (this.charmedTimer > 0) {
      this.charmedTimer = Math.max(0, this.charmedTimer - dt);
      this._updateBobStrike(dt, game);
      return;
    }

    // Montée progressive de la jauge PRESSION (0 -> 100 %)
    const pressureRate = this.phase >= 2 ? 7.2 : 4.8;
    this.pressure = Math.min(this.maxPressure, this.pressure + pressureRate * dt);
    if (this.pressure >= 100) {
      this.pressure = 38;
      this._executeAttack('pressure_burst', game);
      game?.particles?.emitFloatingText?.(
        this.x + 76,
        this.y + 18,
        '⚠ DÉCHARGE DE PRESSION !',
        '#ff7043'
      );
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
          this.x + 76,
          this.y + 20,
          'BLINDAGE HYDRO !',
          '#80deea'
        );
      }
    }

    // Petits drones Schnouki volants + plat alsacien périodique
    this.reinforceTimer -= dt;
    if (this.reinforceTimer <= 0) {
      this.reinforceTimer = this.phase >= 2 ? 10.5 : 13.5;
      const aliveMinions = (game?.enemies || []).filter((e) => e.alive).length;
      if (aliveMinions < 2 && game?.enemies) {
        const spawnX = this.arenaLeft + 185;
        const minion = new Schnouki('volant', spawnX, 92 + Math.random() * 24);
        minion.arenaId = 'boss_pompe';
        game.enemies.push(minion);
      }
      if (game?.collectibles && game.collectibles.length < 2) {
        game.collectibles.push(
          new Collectible(this.arenaLeft + 88 + Math.random() * 130, this.groundY - 30, 'bretzel')
        );
      }
    }

    // Vibration mécanique subtile de la machine
    const rumble = this.pressure >= 75 ? 2.2 : 1.0;
    this.x = this.homeX + Math.sin(this.animTime * 16) * rumble;

    // Télégraphe & exécution des attaques (bras plasma droit, foreuse gauche, jets d'eau)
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
            ? ['hydro_jet', 'plasma_arc', 'drill_wave']
            : ['hydro_jet', 'plasma_arc'];
        this.telegraphType = patterns[this.attackIndex % patterns.length];
        this.attackIndex += 1;
        this.telegraphTimer = this.phase >= 2 ? 0.56 : 0.72;
        this.attackTimer = this.phase >= 2 ? 2.25 : 2.75;
      }
    }

    // Contact direct (respecte la garde et l'invincibilité)
    if (game?.player && aabbOverlap(this.getHitbox(), game.player.getHurtbox())) {
      game.player.takeDamage(15, game, this.x + this.w / 2);
    }
  }

  _executeAttack(type, game) {
    if (!game?.enemyProjectiles) return;
    if (type === 'hydro_jet') {
      const count = this.phase >= 2 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const angle = Math.PI + (i - (count - 1) / 2) * 0.19;
        const speed = this.phase >= 2 ? 156 : 134;
        game.enemyProjectiles.push(
          new EnemyProjectile(
            this.x + 24,
            this.y + 84,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed * 0.5,
            12,
            '#29b6f6',
            'bubble'
          )
        );
      }
      game?.audio?.playBretzelBeam?.();
    } else if (type === 'plasma_arc') {
      // Salve violette tirée depuis le bras plasma droit vers le joueur
      const px = game?.player ? game.player.x + game.player.w / 2 : this.arenaLeft + 110;
      const py = game?.player ? game.player.y + game.player.h / 2 : this.groundY - 18;
      const sx = this.x + 154;
      const sy = this.y + 46;
      const dx = px - sx;
      const dy = py - sy;
      const len = Math.max(1, Math.hypot(dx, dy));
      const spd = this.phase >= 2 ? 155 : 135;
      game.enemyProjectiles.push(
        new EnemyProjectile(sx, sy, (dx / len) * spd, (dy / len) * spd, 13, '#ce93d8', 'bubble')
      );
      game?.audio?.playPaw?.(true);
    } else if (type === 'drill_wave' || type === 'pressure_burst') {
      game.camera?.shake?.(4.2, 0.25);
      game.particles?.spawnDust?.(this.x + 18, this.groundY, 8);
      game.enemyProjectiles.push(
        new EnemyProjectile(this.x + 16, this.groundY - 12, -162, 0, 14, '#ffca28', 'laser')
      );
      if (this.phase >= 2 || type === 'pressure_burst') {
        game.enemyProjectiles.push(
          new EnemyProjectile(this.x + 24, this.y + 52, -136, -32, 11, '#4fc3f7', 'bubble'),
          new EnemyProjectile(this.x + 24, this.y + 74, -158, 12, 11, '#ce93d8', 'bubble')
        );
      }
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
    const pulse = 0.55 + Math.sin(this.animTime * 8) * 0.45;
    const sprite = getBossSprite();

    // 1. Ombre d'ancrage au sol
    ctx.fillStyle = 'rgba(14, 12, 18, 0.46)';
    ctx.beginPath();
    ctx.ellipse(x + 88, this.groundY + 1, 74, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Volutes de vapeur vivantes sortant des cheminées derrière/au-dessus du sprite
    const puff1 = (this.animTime * 22) % 24;
    const puff2 = ((this.animTime * 22) + 12) % 24;
    ctx.fillStyle = this.pressure >= 75 ? 'rgba(255, 204, 188, 0.55)' : 'rgba(232, 240, 244, 0.48)';
    ctx.fillRect(x + 62, Math.round(y + 18 - puff1), 10, 7);
    ctx.fillRect(x + 118, Math.round(y + 12 - puff2), 12, 8);

    // 3. Sprite pixel-art 16-bit haute fidélité de la Machine d'Extraction Schnouki
    if (sprite && sprite.naturalWidth > 0) {
      ctx.save();
      if (flash) {
        ctx.filter = 'brightness(2.2) contrast(1.1)';
      }
      ctx.drawImage(sprite, x, y, this.w, this.h);
      ctx.restore();
    } else {
      // Fallback léger hors navigateur (tests unitaires Node)
      ctx.fillStyle = flash ? '#ffffff' : '#7b4f2b';
      ctx.fillRect(x + 20, y + 36, 130, 120);
    }

    // 4. Animations vivantes par-dessus le sprite :
    // 4a. Éclaboussures turquoise sous la roue à aubes
    const splashShift = Math.floor(this.animTime * 16) % 4;
    ctx.fillStyle = 'rgba(79, 195, 247, 0.8)';
    ctx.fillRect(x + 56, y + 148 + (splashShift % 2), 34, 6);
    ctx.fillStyle = '#e1f5fe';
    ctx.fillRect(x + 60 + splashShift * 3, y + 146, 8, 3);
    ctx.fillRect(x + 76 - splashShift * 2, y + 150, 10, 2);

    // 4b. Éclair plasma violet pulsant sur le bras droit
    ctx.fillStyle = `rgba(224, 144, 255, ${(0.45 + 0.5 * pulse).toFixed(2)})`;
    ctx.fillRect(x + 152, y + 40, 14, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 156 + (Math.floor(this.animTime * 20) % 5), y + 43, 5, 2);

    // 4c. Points faibles mis en valeur : engrenages bronze (gauche) & vanne de pression (centre-droit)
    const targetAlpha = (0.35 + 0.45 * pulse).toFixed(2);
    ctx.strokeStyle = `rgba(255, 213, 79, ${targetAlpha})`;
    ctx.strokeRect(x + 27.5, y + 58.5, 24, 24);
    ctx.strokeRect(x + 109.5, y + 107.5, 16, 16);

    // 4d. Jets d'eau libérés lors de la destruction finale
    if (this.dying) {
      ctx.fillStyle = 'rgba(79, 195, 247, 0.88)';
      ctx.fillRect(x + 54, y - 24, 12, 72);
      ctx.fillRect(x + 114, y - 16, 14, 64);
      ctx.fillStyle = '#e1f5fe';
      ctx.fillRect(x + 58, y - 20, 4, 62);
    }

    // 5. Télégraphe d'attaque bien lisible (bras foreuse / plasma / jet d'eau)
    if (this.telegraphType) {
      const tp = 0.55 + Math.sin(this.animTime * 22) * 0.45;
      const isPlasma = this.telegraphType === 'plasma_arc';
      const tx = isPlasma ? x + 154 : x + 10;
      const ty = isPlasma ? y + 26 : y + 44;
      ctx.fillStyle = isPlasma
        ? `rgba(206, 147, 216, ${tp.toFixed(2)})`
        : this.telegraphType === 'hydro_jet'
          ? `rgba(79, 195, 247, ${tp.toFixed(2)})`
          : `rgba(255, 167, 38, ${tp.toFixed(2)})`;
      ctx.fillRect(tx, ty, 12, 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', tx + 6, ty + 9);
    }

    // 6. Bouclier hydraulique actif en Phase 2
    if (this.shieldHp > 0) {
      ctx.strokeStyle = '#80deea';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 6, y + 14, this.w - 12, this.h - 14);
      ctx.fillStyle = 'rgba(41, 182, 246, 0.14)';
      ctx.fillRect(x + 6, y + 14, this.w - 12, this.h - 14);
      ctx.lineWidth = 1;
    }

    // 7. Poe en vol + bulle tactique au début du combat (« Visez les vannes de pression et les engrenages ! »)
    if (this.poeTipTimer > 0 && !this.dying) {
      this._renderPoeTacticalTip(ctx, assets);
    }

    // 8. Bob le Dragon en piqué aérien crachant son souffle de feu !
    if (this.bobStrike) {
      this._renderBobAirStrike(ctx, assets, x, y);
    }

    // 9. Cœurs roses autour du dôme pilote si attendri par le Patounage de Poppy
    if (this.charmedTimer > 0 && !this.dying) {
      const domeX = x + 94;
      const domeY = y + 32;
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < 4; i++) {
        const ang = this.animTime * 4.8 + (i * Math.PI) / 2;
        const hx = Math.round(domeX + Math.cos(ang) * 32);
        const hy = Math.round(domeY + Math.sin(ang) * 14);
        ctx.fillStyle = '#000';
        ctx.fillText('♥', hx + 1, hy + 1);
        ctx.fillStyle = i % 2 === 0 ? '#ff80ab' : '#80deea';
        ctx.fillText('♥', hx, hy);
      }
    }

    ctx.restore();
  }

  _renderPoeTacticalTip(ctx, assets = null) {
    const alpha = Math.min(1, this.poeTipTimer * 1.4);
    const px = this.arenaLeft + 80;
    const py = 98 + Math.round(Math.sin(this.animTime * 3.8) * 3);

    // Alterne battements d'ailes (flap) et croassement expressif (croak) pendant la bulle tactique
    const cycle = this.animTime % 1.4;
    const poeState = cycle < 0.85 ? POE_STATES.FLAP : POE_STATES.CROAK;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Poe officiel 16-bit (48x44, bottom-center, tourné vers la Machine à droite)
    drawPoeSprite(ctx, {
      x: px,
      y: py,
      state: poeState,
      facing: 1,
      animTime: this.animTime,
      assets,
      shadow: false,
    });

    // Bulle BD blanche 16-bit placée proprement au-dessus/à droite sans chevaucher les ailes
    const bx = px + 26;
    const by = py - 42;
    const bw = 118;
    const bh = 30;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#1e272e';
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    // Queue de bulle pointant vers le bec de Poe
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx - 4, by + 16, 5, 4);
    ctx.fillStyle = '#1e272e';
    ctx.fillRect(bx - 5, by + 15, 5, 1);
    ctx.fillRect(bx - 5, by + 20, 5, 1);

    ctx.fillStyle = '#1a202c';
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Visez les vannes de', bx + bw / 2, by + 12);
    ctx.fillText('pression et engrenages !', bx + bw / 2, by + 22);

    ctx.restore();
  }

  _renderBobAirStrike(ctx, assets, bossX, bossY) {
    const b = this.bobStrike;
    const bx = Math.round(b.x);
    const by = Math.round(b.y);

    // Souffle de feu massif de Bob vers les tuyaux & engrenages de la Machine
    if (b.state === 'fire') {
      const mouthX = bx + 58;
      const mouthY = by + 26;
      const targetX = bossX + 42;
      const targetY = bossY + 86;
      const flicker = Math.sin(this.animTime * 36) * 5;

      ctx.fillStyle = 'rgba(255, 87, 34, 0.86)';
      ctx.beginPath();
      ctx.moveTo(mouthX, mouthY - 4);
      ctx.lineTo(targetX, targetY - 26 + flicker);
      ctx.lineTo(targetX + 20, targetY + 22 - flicker);
      ctx.lineTo(mouthX, mouthY + 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 213, 79, 0.94)';
      ctx.beginPath();
      ctx.moveTo(mouthX, mouthY - 1);
      ctx.lineTo(targetX - 4, targetY - 13 - flicker * 0.5);
      ctx.lineTo(targetX + 8, targetY + 10 + flicker * 0.5);
      ctx.lineTo(mouthX, mouthY + 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fffde7';
      ctx.fillRect(targetX - 4, targetY - 6 + Math.round(flicker), 14, 12);
    }

    const img = assets?.get?.('bob_fly') || assets?.get?.('bob_idle');
    if (img && img.naturalWidth > 0) {
      ctx.drawImage(img, bx, by, 66, 54);
    } else {
      ctx.fillStyle = '#43a047';
      ctx.fillRect(bx, by, 54, 40);
      ctx.fillStyle = '#ffca28';
      ctx.fillRect(bx + 44, by + 12, 10, 8);
    }
  }
}

// Alias rétro-compatible
export const ForeuseHydroSchnouki = MachineExtractionSchnouki;
