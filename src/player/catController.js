// Contrôleur du trio de chats : switch instantané, physique plateforme, combat, armes dorsales & animations

import { CATS_CONFIG } from './catsConfig.js';
import { DORSAL_WEAPONS } from './combatBalance.js';
import { triggerCatSuper } from './supers.js';
import { CatAnimator, ANIM_STATES } from '../core/animator.js';
import {
  COYOTE_TIME,
  JUMP_BUFFER_TIME,
  aabbOverlap,
  resolveEntityWorld,
} from '../core/physics.js';
import { PlayerProjectile } from '../entities/projectile.js';

const STUN_DURATION = 6.0;
const FAT_MODE_DURATION = 8.0;
const COCO_SALTO_DURATION = 0.38;
const COCO_WALL_CLIMB_SPEED = 155;
const COCO_WALL_MANTLE_VY = -195;
const COCO_WALL_MANTLE_VX = 105;
const SKUNK_COMBO_REACH = 92;
const SKUNK_COMBO_CHAIN_REACH = 104;
const SKUNK_COMBO_WINDOW = 0.85;
const SKUNK_COMBO_BUFFER = 0.24;
const SKUNK_COMBO_STEPS = [
  {
    label: 'GAUCHE !',
    spriteKey: 'skunk_combo_1',
    cooldown: 0.17,
    animDuration: 0.22,
    damage: 12,
    knockX: 18,
    knockY: 0,
    stunDuration: 0.55,
    hitStop: 0.024,
    stepVx: 48,
    energy: 8,
    color: '#fff59d',
    arcRadius: 24,
  },
  {
    label: 'DROITE !',
    spriteKey: 'skunk_combo_2',
    cooldown: 0.2,
    animDuration: 0.25,
    damage: 16,
    knockX: 28,
    knockY: 0,
    stunDuration: 0.55,
    hitStop: 0.038,
    stepVx: 72,
    energy: 11,
    color: '#ffca28',
    arcRadius: 32,
  },
  {
    label: 'UPPERCUT !',
    spriteKey: 'skunk_combo_3',
    cooldown: 0.34,
    animDuration: 0.34,
    damage: 36,
    knockX: 185,
    knockY: -310,
    stunDuration: 0,
    hitStop: 0.068,
    stepVx: 55,
    energy: 16,
    color: '#ff7043',
    arcRadius: 38,
  },
];

export class CatController {
  constructor(startCatIndex = 0) {
    this.reset(startCatIndex);
  }

  reset(startCatIndex = 0) {
    this.activeIndex = startCatIndex;
    this.team = CATS_CONFIG.map((cfg) => ({
      id: cfg.id,
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      stunTimer: 0,
    }));

    const cfg = this.getActiveConfig();
    this.x = 56;
    this.y = 170;
    this.w = cfg.hitboxW;
    this.h = cfg.hitboxH;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.wasOnGround = false;
    this.crouching = false;
    this.guarding = false;
    this.guardFlashTimer = 0;
    this.guardBlockCooldown = 0;
    this.prevVy = 0;
    this.touchingWall = 0;

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.dropThroughTimer = 0;

    this.attackCooldown = 0;
    this.attackAnimTimer = 0;
    this.superAnimTimer = 0;
    this.hurtAnimTimer = 0;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.switchFlashTimer = 0;

    this.runDustTimer = 0;
    this.wallSlideDustTimer = 0;

    // Gestionnaire d'animations multi-états + squash & stretch
    this.animator = new CatAnimator(cfg.id);

    // Énergie statique commune au trio (0..100)
    this.staticEnergy = 45; // Démarre presque à moitié pour tester vite les Supers

    // Arme dorsale active ('bretzelisateur' | 'laser' | 'gas' | 'rockets')
    this.weapon = null;
    this.aimX = 1;
    this.aimY = 0;
    this.aimUp = false;
    this.aimDown = false;
    this.aimDiagonal = false;
    this.attackAimUp = false;
    this.superAimUp = false;

    // Compteur de spécialités d'Alsace mangées d'affilée -> Mode Trop-Plein souriant à 5
    this.bretzelStreak = 0;
    this.fatModeTimer = 0;
    this.choucrouteBuffTimer = 0; // +30 % dégâts pendant 5 s
    this.munsterBuffTimer = 0; // +20 % vitesse & aura fromage 4 s
    this.speedAfterimages = []; // Traînées d'images rémanentes pour Coco Turbo souriante

    // Pouvoirs distinctifs des 3 héros
    this.airJumpsLeft = cfg.maxAirJumps || 0; // Triple-saut exclusif à Coco (1 au sol + 2 en l'air)
    this.usedAirJump = false;
    this.doubleJumpGrace = 0; // Évite qu'un tap rapide coupe immédiatement la hauteur des sauts aériens
    this.saltoTimer = 0; // Rotation 360° sur le 3e saut ninja de Coco
    this.saltoDuration = COCO_SALTO_DURATION;
    this.saltoDir = 1;
    this.wallClimbing = false; // Grimpe murale ninja active (Coco)
    this.wallClimbSide = 0; // -1 mur à gauche, +1 mur à droite
    this.wallClimbCooldown = 0;
    this.wallClimbSoundTimer = 0;
    this.ninjaTrail = []; // Traînées fantômes cyan (Salto 360° & grimpe murale)
    this.ninjaTrailTimer = 0;
    this.seismicSlam = false; // Plongeon sismique aérien de Skunk
    this.goldenArmorTimer = 0; // Armure dorée 3 s de Skunk (Super)
    this.ninjaModeTimer = 0; // Quart d'heure de folie 4 s de Coco (2 clones)
    this.ninjaClonePhase = 0;
    this.tagInCooldown = 0; // Cooldown 3 s pour l'effet signature au switch

    // Combo 3 coups corps-à-corps style Streets of Rage (exclusif Skunk)
    this.skunkComboStep = 0;
    this.skunkComboWindow = 0;
    this.skunkComboActiveStep = -1;
    this.skunkComboAnimTimer = 0;
    this.skunkComboAnimDuration = 0.2;
    this.skunkComboBufferTimer = 0;

    // Compatibilité héritée
    this.hyperBall = null;
  }

  getActiveConfig() {
    return CATS_CONFIG[this.activeIndex];
  }

  getActiveState() {
    return this.team[this.activeIndex];
  }

  isGiantMode() {
    return false;
  }

  isHyperCocoMode() {
    return this.fatModeTimer > 0 && this.getActiveConfig()?.id === 'coco';
  }

  getVisualScale() {
    return 1.0;
  }

  getPickupBox() {
    return this;
  }

  getNinjaCloneOffsets() {
    const t = this.ninjaClonePhase || 0;
    return [
      { dx: -24 * this.facing + Math.cos(t) * 4, dy: -10 + Math.sin(t * 1.4) * 4 },
      { dx: 20 * this.facing + Math.sin(t) * 4, dy: -16 + Math.cos(t * 1.4) * 4 },
    ];
  }

  setCrouching(active) {
    const cfg = this.getActiveConfig();
    const next = Boolean(active);
    if (!next) this.guarding = false;
    const targetH = next ? cfg.crouchHitboxH : cfg.hitboxH;
    const wasCrouching = this.crouching;
    if (this.crouching !== next || this.h !== targetH) {
      const bottom = this.y + this.h;
      this.crouching = next;
      this.h = targetH;
      this.y = bottom - this.h;
      if (!wasCrouching && next && this.animator) {
        this.animator.triggerSquash(1.06, 0.94);
      }
    }
  }

  getHurtbox() {
    return {
      x: this.x,
      y: this.y,
      w: this.w,
      h: this.h,
      bottom: this.y + this.h,
      crouching: this.crouching,
      guarding: this.guarding,
    };
  }

  /**
   * Vrai lorsque le joueur maintient Bas au sol sans bouger (posture de protection active).
   */
  isProtecting() {
    return Boolean(this.guarding && this.crouching && this.onGround && !this.hyperBall);
  }

  addEnergy(amount) {
    const mult = this.getActiveConfig()?.energyMultiplier || 1;
    this.staticEnergy = Math.min(100, this.staticEnergy + amount * mult);
  }

  equipWeapon(id, ammo = 18) {
    this.weapon = { id, ammo, maxAmmo: ammo };
  }

  eatFood(foodType = 'bretzel', game) {
    const state = this.getActiveState();
    const cfg = this.getActiveConfig();
    const cx = this.x + this.w / 2;

    if (foodType === 'kougelhopf') {
      state.hp = Math.min(state.maxHp, state.hp + 15);
      this.staticEnergy = Math.min(100, this.staticEnergy + 45);
      game.score += 200;
      game.particles?.spawnFloatingText?.(cx, this.y - 8, 'KOUGELHOPF +45% SUPER !', '#ffe082');
    } else if (foodType === 'choucroute') {
      state.hp = Math.min(state.maxHp, state.hp + 40);
      this.choucrouteBuffTimer = 5.0;
      this.addEnergy(10);
      game.score += 250;
      game.particles?.spawnFloatingText?.(cx, this.y - 8, 'CHOUCROUTE +40 PV & +30%!', '#ffab91');
    } else if (foodType === 'munster') {
      state.hp = Math.min(state.maxHp, state.hp + 20);
      this.munsterBuffTimer = 4.0;
      this.addEnergy(10);
      game.score += 200;
      game.particles?.spawnFloatingText?.(cx, this.y - 8, 'MUNSTER ! VITESSE & AURA!', '#a5d6a7');
    } else {
      state.hp = Math.min(state.maxHp, state.hp + 25);
      this.addEnergy(12);
      game.score += 150;
      game.particles?.spawnFloatingText?.(cx, this.y - 8, '+25 PV', '#a5d6a7');
    }

    this.bretzelStreak += 1;
    game.audio?.playPickup?.();

    if (this.bretzelStreak >= 5 && this.fatModeTimer <= 0) {
      this.bretzelStreak = 0;
      this.fatModeTimer = FAT_MODE_DURATION;
      this.animator.triggerSquash(1.24, 0.8);
      game.audio?.playFatMode?.();
      game.camera?.shake?.(5, 0.3);
      const isCoco = cfg.id === 'coco';
      game.particles?.spawnBigBanner?.(
        cx,
        this.y - 26,
        isCoco ? 'COCO TURBO SOURIANTE !' : 'MODE TROP-PLEIN SOURIANT !',
        isCoco ? '#80deea' : '#ffb74d'
      );
      game.particles?.spawnShockwave?.(cx, this.y + this.h / 2, isCoco ? '#80deea' : '#ffca28', 90);
    }
  }

  eatBretzel(game) {
    this.eatFood('bretzel', game);
  }

  _triggerTagInPower(cfg, game) {
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    this.tagInCooldown = 3.0;

    if (cfg.id === 'skunk') {
      // Tag-in Skunk : onde de choc au sol qui repousse les ennemis proches & brise les caisses
      game.camera?.shake?.(3.5, 0.16);
      game.particles?.spawnShockwave?.(cx, this.y + this.h, '#ffca28', 85);
      game.particles?.spawnFloatingText?.(cx, this.y - 16, 'ONDE SKUNK !', '#ffca28');
      for (const e of game.enemies || []) {
        if (!e.alive || e.transformed) continue;
        const d = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy);
        if (d <= 85) {
          const dir = e.x + e.w / 2 >= cx ? 1 : -1;
          e.takeDamage(14, dir * 240, -150, game);
        }
      }
      for (const c of game.destructibles || []) {
        if (c.alive && Math.hypot(c.x + c.w / 2 - cx, c.y + c.h / 2 - cy) <= 85) {
          c.takeDamage(18, game);
        }
      }
    } else if (cfg.id === 'poppy') {
      // Tag-in Poppy : impulsion statique anti-projectiles ennemis
      game.particles?.spawnShockwave?.(cx, cy, '#4fc3f7', 110);
      game.particles?.spawnFloatingText?.(cx, this.y - 16, 'EMP POPPY !', '#4fc3f7');
      for (const ep of game.enemyProjectiles || []) {
        if (!ep.alive) continue;
        const d = Math.hypot(ep.x + ep.w / 2 - cx, ep.y + ep.h / 2 - cy);
        if (d <= 115) {
          ep.alive = false;
          game.particles?.spawnHitSparks?.(ep.x + 4, ep.y + 4, '#4fc3f7', 5);
        }
      }
    } else if (cfg.id === 'coco') {
      // Tag-in Coco : dash-saut éclair esquive vers l'avant
      this.vx = this.facing * 260;
      this.vy = this.onGround ? -125 : -90;
      this.onGround = false;
      this.invulnTimer = Math.max(this.invulnTimer, 0.38);
      game.particles?.spawnShockwave?.(cx, cy, '#80deea', 42);
      game.particles?.spawnFloatingText?.(cx, this.y - 16, 'DASH COCO !', '#80deea');
    }
  }

  _resetSkunkCombo() {
    this.skunkComboStep = 0;
    this.skunkComboWindow = 0;
    this.skunkComboActiveStep = -1;
    this.skunkComboAnimTimer = 0;
    this.skunkComboBufferTimer = 0;
  }

  _resetCocoNinja() {
    this.saltoTimer = 0;
    this.wallClimbing = false;
    this.wallClimbSide = 0;
    this.wallClimbCooldown = 0;
    this.wallClimbSoundTimer = 0;
    this.ninjaTrail = [];
    this.ninjaTrailTimer = 0;
  }

  switchTo(index, game, silent = false) {
    if (index === this.activeIndex) return false;
    if (index < 0 || index >= this.team.length) return false;
    if (this.team[index].stunTimer > 0) return false;

    const prevBottom = this.y + this.h;
    const prevCenterX = this.x + this.w / 2;

    this.activeIndex = index;
    const cfg = this.getActiveConfig();
    this.w = cfg.hitboxW;
    this.h = this.crouching ? cfg.crouchHitboxH : cfg.hitboxH;
    this.x = prevCenterX - this.w / 2;
    this.y = prevBottom - this.h;
    this.hyperBall = null;
    this.seismicSlam = false;
    this._resetSkunkCombo();
    this._resetCocoNinja();
    if (cfg.id !== 'skunk') this.goldenArmorTimer = 0;
    if (cfg.id !== 'coco') this.ninjaModeTimer = 0;
    this.airJumpsLeft = this.onGround || !this.usedAirJump ? cfg.maxAirJumps || 0 : 0;
    this.switchFlashTimer = 0.22;
    this.invulnTimer = Math.max(this.invulnTimer, 0.2);

    this.animator.setCat(cfg.id);
    this.animator.triggerSquash(1.16, 0.86);

    if (!silent && game) {
      game.audio.playSwitch();
      game.particles.spawnSwitchLightning(this.x + this.w / 2, this.y + this.h / 2, cfg.accent);
      game.particles.spawnPawDust(this.x + this.w / 2, this.y + this.h, 0, 5);
      if (this.tagInCooldown <= 0) {
        this._triggerTagInPower(cfg, game);
      } else {
        game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 10, cfg.name.toUpperCase() + ' !', cfg.accent);
      }
    }
    return true;
  }

  switchToNextAvailable(game) {
    for (let offset = 1; offset <= 3; offset++) {
      const idx = (this.activeIndex + offset) % 3;
      if (this.team[idx].stunTimer <= 0 && idx !== this.activeIndex) {
        return this.switchTo(idx, game);
      }
    }
    return false;
  }

  takeDamage(amount, knockX, game) {
    const cfg = this.getActiveConfig();
    // Mode Trop-Plein (Géant Skunk/Poppy ou Coco Turbo) : 100 % INVINCIBLE !
    if (this.fatModeTimer > 0) {
      game?.particles?.spawnHitSparks?.(
        this.x + this.w / 2,
        this.y + this.h / 2,
        cfg.id === 'coco' ? '#80deea' : '#ffca28',
        6
      );
      return;
    }
    // Armure dorée de Skunk (Super) : invulnérabilité totale pendant 3 s
    if (this.goldenArmorTimer > 0 && cfg.id === 'skunk') {
      game?.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h / 2, '#ffca28', 6);
      game?.particles?.spawnFloatingText?.(this.x + this.w / 2, this.y - 10, 'ARMURE !', '#ffca28');
      return;
    }
    // Posture de protection (Bas maintenu sans bouger au sol) : bloque 100 % des dégâts !
    if (this.isProtecting()) {
      this.guardFlashTimer = 0.24;
      this.vx = knockX * 0.2;
      if (this.guardBlockCooldown <= 0) {
        this.guardBlockCooldown = 0.26;
        if (game?.audio?.playShieldHit) game.audio.playShieldHit();
        else game?.audio?.playHit?.();
        game?.camera?.shake?.(1.6, 0.08);
        game?.particles?.spawnHitSparks?.(
          this.x + this.w / 2,
          this.y + this.h * 0.35,
          '#80deea',
          7
        );
        game?.particles?.spawnFloatingText?.(
          this.x + this.w / 2,
          this.y - 12,
          'PROTÉGÉ !',
          '#80deea'
        );
      }
      return;
    }
    // Super-armure de mêlée pendant les coups du combo Streets of Rage de Skunk (zéro interruption au contact)
    if (cfg.id === 'skunk' && this.skunkComboAnimTimer > 0) {
      game?.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h * 0.45, '#ffca28', 6);
      return;
    }
    if (this.invulnTimer > 0 || this.hyperBall) return;
    const state = this.getActiveState();

    // Passif Peau épaisse de Skunk : -25 % dégâts quand ancré au sol (immobile ou accroupi)
    let finalAmount = amount;
    if (cfg.id === 'skunk' && this.onGround && (Math.abs(this.vx) < 25 || this.crouching)) {
      finalAmount = Math.max(1, Math.round(amount * 0.75));
      game?.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h * 0.4, '#ffca28', 4);
    }

    state.hp = Math.max(0, state.hp - finalAmount);
    this.invulnTimer = 0.7;
    this.hitFlashTimer = 0.14;
    this.hurtAnimTimer = 0.26;
    this.vx = knockX * cfg.knockbackTaken;
    this.vy = -120 * cfg.knockbackTaken;
    this.bretzelStreak = 0;
    this._resetSkunkCombo();
    this._resetCocoNinja();

    this.animator.triggerSquash(1.18, 0.84);
    game.audio.playHurt();
    game.camera.shake(3.5, 0.16);
    game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#ff5252', 7);

    if (state.hp <= 0) {
      state.stunTimer = STUN_DURATION;
      game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 12, `${cfg.name} SONNÉ !`, '#ffab91');

      // Bascule automatique sur un allié disponible (pas de Game Over punitif)
      const switched = this.switchToNextAvailable(game);
      if (!switched) {
        // Si les 3 chats sont sonnés, récupération immédiate rapide du chat actif à 50 % PV
        state.stunTimer = 0;
        state.hp = Math.ceil(state.maxHp * 0.5);
        this.invulnTimer = 1.5;
        game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 22, 'SECOND SOUFFLE !', '#80deea');
      }
    }
  }

  update(dt, input, game) {
    // Récupération des chats sonnés en réserve
    for (const member of this.team) {
      if (member.stunTimer > 0) {
        member.stunTimer -= dt;
        if (member.stunTimer <= 0) {
          member.stunTimer = 0;
          member.hp = Math.ceil(member.maxHp * 0.5);
        }
      }
    }

    // Timers
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer -= dt;
      if (this.attackAnimTimer <= 0) this.attackAimUp = false;
    }
    if (this.superAnimTimer > 0) {
      this.superAnimTimer -= dt;
      if (this.superAnimTimer <= 0) this.superAimUp = false;
    }
    if (this.hurtAnimTimer > 0) this.hurtAnimTimer -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;
    if (this.switchFlashTimer > 0) this.switchFlashTimer -= dt;
    if (this.guardFlashTimer > 0) this.guardFlashTimer = Math.max(0, this.guardFlashTimer - dt);
    if (this.guardBlockCooldown > 0) {
      this.guardBlockCooldown = Math.max(0, this.guardBlockCooldown - dt);
    }
    if (this.dropThroughTimer > 0) this.dropThroughTimer -= dt;
    if (this.fatModeTimer > 0) this.fatModeTimer = Math.max(0, this.fatModeTimer - dt);
    if (this.choucrouteBuffTimer > 0) this.choucrouteBuffTimer = Math.max(0, this.choucrouteBuffTimer - dt);
    if (this.munsterBuffTimer > 0) this.munsterBuffTimer = Math.max(0, this.munsterBuffTimer - dt);
    if (this.goldenArmorTimer > 0) this.goldenArmorTimer = Math.max(0, this.goldenArmorTimer - dt);
    if (this.ninjaModeTimer > 0) {
      this.ninjaModeTimer = Math.max(0, this.ninjaModeTimer - dt);
      this.ninjaClonePhase += dt * 7.5;
    }
    if (this.tagInCooldown > 0) this.tagInCooldown = Math.max(0, this.tagInCooldown - dt);
    if (this.doubleJumpGrace > 0) this.doubleJumpGrace = Math.max(0, this.doubleJumpGrace - dt);
    if (this.saltoTimer > 0) this.saltoTimer = Math.max(0, this.saltoTimer - dt);
    if (this.wallClimbCooldown > 0) {
      this.wallClimbCooldown = Math.max(0, this.wallClimbCooldown - dt);
    }
    if (this.wallClimbSoundTimer > 0) {
      this.wallClimbSoundTimer = Math.max(0, this.wallClimbSoundTimer - dt);
    }
    if (this.ninjaTrailTimer > 0) {
      this.ninjaTrailTimer = Math.max(0, this.ninjaTrailTimer - dt);
    }
    if (this.skunkComboBufferTimer > 0) {
      this.skunkComboBufferTimer = Math.max(0, this.skunkComboBufferTimer - dt);
    }
    if (this.skunkComboAnimTimer > 0) {
      this.skunkComboAnimTimer = Math.max(0, this.skunkComboAnimTimer - dt);
      if (this.skunkComboAnimTimer <= 0) this.skunkComboActiveStep = -1;
    }
    if (this.skunkComboWindow > 0) {
      this.skunkComboWindow = Math.max(0, this.skunkComboWindow - dt);
      if (this.skunkComboWindow <= 0) this.skunkComboStep = 0;
    }

    // Mise à jour des traînées rémanentes (Coco Turbo & Coco Ninja)
    for (let i = this.speedAfterimages.length - 1; i >= 0; i--) {
      this.speedAfterimages[i].life -= dt;
      if (this.speedAfterimages[i].life <= 0) this.speedAfterimages.splice(i, 1);
    }
    for (let i = this.ninjaTrail.length - 1; i >= 0; i--) {
      this.ninjaTrail[i].life -= dt;
      if (this.ninjaTrail[i].life <= 0) this.ninjaTrail.splice(i, 1);
    }

    // Gestion du switch demandé
    const switchReq = input.consumeCatSwitch();
    if (switchReq === 'next') {
      this.switchToNextAvailable(game);
    } else if (typeof switchReq === 'number') {
      this.switchTo(switchReq, game);
    }

    const cfg = this.getActiveConfig();
    const animProfile = this.animator.getProfile(cfg.id);

    // Mode Trop-Plein actif (taille normale 1.0×, invincible & souriant) :
    // - Skunk & Poppy : invincibles souriants (aura dorée) qui repoussent ennemis et tirs au contact !
    // - Coco : HYPER-VITESSE souriante (invincible) qui percute ennemis et tirs à pleine allure !
    if (this.fatModeTimer > 0) {
      const cx = this.x + this.w / 2;
      const bottomY = this.y + this.h;
      const isHyperCoco = this.isHyperCocoMode();
      const ramBox = { x: this.x - 8, y: this.y - 4, w: this.w + 16, h: this.h + 8 };

      for (const e of game.enemies || []) {
        if (e.alive && !e.transformed && aabbOverlap(ramBox, e)) {
          const dir = e.x + e.w / 2 >= cx ? 1 : -1;
          e.takeDamage(60, dir * 320, -220, game, { launchOffscreen: true });
          game.camera?.shake?.(3.2, 0.14);
          game.particles?.spawnFloatingText?.(
            e.x + e.w / 2,
            e.y - 8,
            isHyperCoco ? 'TURBO !' : 'TROP-PLEIN !',
            isHyperCoco ? '#80deea' : '#ffca28'
          );
        }
      }
      for (const ep of game.enemyProjectiles || []) {
        if (ep.alive && aabbOverlap(ramBox, ep)) {
          ep.alive = false;
          game.particles?.spawnHitSparks?.(ep.x + 4, ep.y + 4, isHyperCoco ? '#80deea' : '#ffca28', 4);
        }
      }
      if (isHyperCoco && Math.abs(this.vx) > 60) {
        this.speedAfterimages.push({
          cx,
          bottomY,
          facing: this.facing,
          life: 0.16,
          maxLife: 0.16,
        });
        if (this.speedAfterimages.length > 5) this.speedAfterimages.shift();
      }
    }

    // Aura Munster (4 s) : repousse et étourdit brièvement les Schnoukis trop proches
    if (this.munsterBuffTimer > 0) {
      const cx = this.x + this.w / 2;
      const cy = this.y + this.h / 2;
      for (const e of game.enemies || []) {
        if (!e.alive || e.transformed) continue;
        const d = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy);
        if (d <= 54 && e.stunTimer <= 0) {
          const dir = e.x + e.w / 2 >= cx ? 1 : -1;
          e.vx = dir * 130;
          e.applyStun?.(0.45, game);
          game.particles?.spawnFloatingText?.(e.x + e.w / 2, e.y - 8, 'POUAH !', '#a5d6a7');
        }
      }
    }

    // Armure dorée active de Skunk : repousse et blesse les ennemis au contact
    if (this.goldenArmorTimer > 0 && cfg.id === 'skunk') {
      const cx = this.x + this.w / 2;
      for (const e of game.enemies || []) {
        if (e.alive && !e.transformed && aabbOverlap(this, e)) {
          const dir = e.x + e.w / 2 >= cx ? 1 : -1;
          e.takeDamage(16, dir * 240, -140, game);
        }
      }
    }

    // Direction horizontale continue (clavier ou glisser du doigt mobile)
    const moveAxis = input.getMoveX();
    if (Math.abs(moveAxis) > 0.15) {
      this.facing = moveAxis > 0 ? 1 : -1;
    }

    // Visée 8 directions (horizontal, diagonales haut/bas ±45°, haut -90°, bas +90° en l'air)
    const aim = input.getAimVector(this.facing, !this.onGround);
    this.aimX = aim.x;
    this.aimY = aim.y;
    this.aimUp = aim.up;
    this.aimDown = aim.down;
    this.aimDiagonal = aim.diagonal;

    // Si Coco est en Hyper Ball (compatibilité)
    if (this.hyperBall) {
      this.setCrouching(false);
      this._updateHyperBall(dt, game);
      this.animator.update(
        dt,
        {
          catId: cfg.id,
          onGround: false,
          vx: this.vx,
          vy: this.vy,
          touchingWall: 0,
          canWallJump: cfg.canWallJump,
          attackAnimTimer: 0,
          superAnimTimer: this.superAnimTimer,
          hurtTimer: 0,
          aimUp: this.superAimUp || this.aimUp,
          hyperBall: true,
          crouching: false,
        },
        game.assets
      );
      return;
    }

    // Accroupissement au sol (Bas maintenu sans Haut) : réduit la hurtbox en gardant les pattes ancrées au sol
    const wantsCrouch = this.onGround && input.isDown() && !input.isUp();
    this.setCrouching(wantsCrouch);

    // En accroupi immobile au sol, l'attaque reste horizontale (au ras du sol) plutôt que vers le plancher
    if (this.crouching && Math.abs(moveAxis) <= 0.15) {
      this.aimX = this.facing;
      this.aimY = 0;
      this.aimUp = false;
      this.aimDown = false;
      this.aimDiagonal = false;
    }

    // Mouvement horizontal fluide : Coco Turbo souriante (×1,85), Mode Ninja (×1,32), Munster (×1,20)
    const turboSpeed = this.isHyperCocoMode() ? 1.85 : this.isGiantMode() ? 1.08 : 1.0;
    const ninjaSpeed = this.ninjaModeTimer > 0 && cfg.id === 'coco' ? 1.32 : 1.0;
    const munsterSpeed = this.munsterBuffTimer > 0 ? 1.2 : 1.0;
    const speedBoost = turboSpeed * ninjaSpeed * munsterSpeed * (this.crouching ? 0.42 : 1.0);
    const moveScale = Math.abs(moveAxis) > 0.65 ? Math.sign(moveAxis) : moveAxis;
    const targetVx = moveScale * cfg.speed * speedBoost;
    const accel = this.onGround ? 18 : 11;
    this.vx += (targetVx - this.vx) * Math.min(1, dt * accel);

    // Coyote time, double-saut (Coco) & jump buffer
    if (this.onGround) {
      this.coyoteTimer = COYOTE_TIME;
      this.airJumpsLeft = cfg.maxAirJumps || 0;
      this.usedAirJump = false;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }

    if (input.wasJumpPressed()) {
      // Bas + Saut -> descendre d'une plateforme traversable
      if (input.isDown() && this.onGround && this.y + this.h < game.level.groundY - 2) {
        this.setCrouching(false);
        this.dropThroughTimer = 0.22;
        this.onGround = false;
        this.y += 4;
      } else {
        this.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
    }

    let jumpedThisFrame = false;

    // Exécution du saut normal (coyote + buffer) -> squash & stretch au décollage + poussière
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.setCrouching(false);
      this.seismicSlam = false;
      this.wallClimbing = false;
      this.saltoTimer = 0;
      this.vy = cfg.jumpVel;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      jumpedThisFrame = true;
      this.animator.triggerSquash(0.84, 1.2);
      game.audio.playJump();
      game.particles.spawnPawDust(this.x + this.w / 2, this.y + this.h, -this.facing, 5);
    } else if (
      // Wall-jump exclusif à Coco (prioritaire même pendant la grimpe murale)
      cfg.canWallJump &&
      this.jumpBufferTimer > 0 &&
      !this.onGround &&
      this.touchingWall !== 0
    ) {
      const wallSide = this.touchingWall;
      this.vy = cfg.jumpVel * 0.96;
      this.vx = -wallSide * cfg.speed * 1.18;
      this.facing = -wallSide;
      this.airJumpsLeft = cfg.maxAirJumps || 0;
      this.usedAirJump = false;
      this.wallClimbing = false;
      this.wallClimbSide = 0;
      this.wallClimbCooldown = 0.14;
      this.saltoTimer = 0;
      this.jumpBufferTimer = 0;
      jumpedThisFrame = true;
      this.animator.triggerSquash(0.82, 1.22);
      game.audio.playJump();
      game.particles.spawnPawDust(
        this.x + (wallSide > 0 ? this.w : 0),
        this.y + this.h * 0.65,
        -wallSide,
        5
      );
    } else if (
      // Triple-saut aérien exclusif à Coco (2e saut agile + 3e saut Salto Ninja 360°)
      this.jumpBufferTimer > 0 &&
      !this.onGround &&
      this.airJumpsLeft > 0
    ) {
      const isThirdSalto =
        cfg.id === 'coco' && (cfg.maxAirJumps || 0) >= 2 && this.airJumpsLeft === 1;
      this.airJumpsLeft -= 1;
      this.usedAirJump = true;
      this.wallClimbing = false;
      this.vy = cfg.jumpVel * (isThirdSalto ? 0.98 : 0.96);
      this.doubleJumpGrace = isThirdSalto ? 0.16 : 0.14;
      this.jumpBufferTimer = 0;
      jumpedThisFrame = true;
      this.animator.triggerSquash(isThirdSalto ? 0.74 : 0.78, isThirdSalto ? 1.3 : 1.26);
      game.audio.playJump();
      const textY = Math.max(26, this.y - 10);
      if (isThirdSalto) {
        this.saltoDuration = COCO_SALTO_DURATION;
        this.saltoTimer = COCO_SALTO_DURATION;
        this.saltoDir = this.facing || 1;
        game.audio?._tone?.(420, 880, 0.14, 'triangle', 0.11);
        game.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + this.h, '#80deea', 38);
        game.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + this.h, '#ffffff', 22);
        game.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h, '#e0f7fa', 9);
        game.particles?.spawnPawDust?.(this.x + this.w / 2, this.y + this.h, -this.facing, 6);
        game.particles?.spawnFloatingText?.(this.x + this.w / 2, textY, 'SALTO !', '#80deea');
      } else {
        game.audio?._tone?.(330, 620, 0.09, 'triangle', 0.09);
        game.particles?.spawnShockwave?.(this.x + this.w / 2, this.y + this.h, '#80deea', 34);
        game.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h, '#e0f7fa', 6);
        game.particles?.spawnPawDust?.(this.x + this.w / 2, this.y + this.h, -this.facing, 5);
        game.particles?.spawnFloatingText?.(this.x + this.w / 2, textY, 'SAUT ×2', '#b2ebf2');
      }
    }

    // Grimpe murale ninja (Coco) : pousser contre un vrai mur fait courir Coco vers le haut
    const pushingRealWall = this.touchingWall !== 0 && moveAxis * this.touchingWall > 0.25;
    const canStartOrKeepClimb =
      cfg.id === 'coco' &&
      cfg.canWallJump &&
      !this.crouching &&
      !jumpedThisFrame &&
      this.wallClimbCooldown <= 0 &&
      pushingRealWall &&
      (this.wallClimbing || this.vy >= -COCO_WALL_CLIMB_SPEED);

    if (canStartOrKeepClimb) {
      this.wallClimbing = true;
      this.wallClimbSide = this.touchingWall;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.vy = -COCO_WALL_CLIMB_SPEED;
      this.airJumpsLeft = cfg.maxAirJumps || 0;
      this.usedAirJump = false;
      this.saltoTimer = 0;

      this.wallSlideDustTimer -= dt;
      if (this.wallSlideDustTimer <= 0) {
        this.wallSlideDustTimer = 0.09;
        const wx = this.touchingWall > 0 ? this.x + this.w - 1 : this.x + 1;
        game.particles?.spawnPawDust?.(wx, this.y + this.h * 0.72, -this.touchingWall * 0.5, 2);
        game.particles?.spawnHitSparks?.(wx, this.y + this.h * 0.45, '#80deea', 1);
      }
      if (this.wallClimbSoundTimer <= 0) {
        this.wallClimbSoundTimer = 0.14;
        game.audio?._tone?.(300, 440, 0.04, 'triangle', 0.05);
      }
    } else {
      this.wallClimbing = false;
      this.wallClimbSide = 0;
      // Wall-slide lent quand Coco relâche la direction sur un mur
      const isWallSliding =
        cfg.canWallJump && !this.onGround && this.touchingWall !== 0 && this.vy > 0;
      if (isWallSliding && this.vy > 45) {
        this.vy = 45;
      }
      if (isWallSliding) {
        this.wallSlideDustTimer -= dt;
        if (this.wallSlideDustTimer <= 0) {
          this.wallSlideDustTimer = 0.14;
          const wx = this.touchingWall > 0 ? this.x + this.w - 1 : this.x + 1;
          game.particles.spawnPawDust(wx, this.y + this.h * 0.6, -this.touchingWall * 0.4, 2);
        }
      } else {
        this.wallSlideDustTimer = 0;
      }
    }

    // Plongeon sismique de Skunk en cours : accélère la descente avec étincelles dorées
    if (this.seismicSlam && !this.onGround) {
      this.vy = Math.max(this.vy, 380);
      game.particles?.spawnHitSparks?.(this.x + this.w / 2, this.y + this.h, '#ffca28', 1);
    }

    // Saut variable (couper la montée si bouton relâché tôt — sauf grâce saut aérien ou grimpe murale)
    if (!input.isJumpHeld() && this.doubleJumpGrace <= 0 && !this.wallClimbing && this.vy < -120) {
      this.vy *= 0.85;
    }

    this.wasOnGround = this.onGround;
    this.prevVy = this.vy;
    const climbingBeforeResolve = this.wallClimbing;
    const climbSideBeforeResolve = this.wallClimbSide;

    // Physique AABB contre le niveau + bornes caméra
    resolveEntityWorld(this, dt, game.level, {
      dropThrough: this.dropThroughTimer > 0,
      minX: game.camera.getLeftBound() + 2,
      maxX: game.camera.getRightBound() - 2,
    });

    // Rétablissement ninja automatique en haut d'un mur (ledge-mantle hop)
    if (
      cfg.id === 'coco' &&
      climbingBeforeResolve &&
      this.touchingWall === 0 &&
      this.vy < 0 &&
      !this.onGround
    ) {
      const climbDir = climbSideBeforeResolve || this.facing || 1;
      this.vy = Math.min(this.vy, COCO_WALL_MANTLE_VY);
      this.vx = climbDir * Math.max(Math.abs(this.vx), COCO_WALL_MANTLE_VX);
      this.facing = climbDir;
      this.wallClimbing = false;
      this.wallClimbSide = 0;
      this.wallClimbCooldown = 0.14;
      this.doubleJumpGrace = Math.max(this.doubleJumpGrace, 0.12);
      this.animator.triggerSquash(0.84, 1.18);
      game.particles?.spawnPawDust?.(this.x + this.w / 2, this.y + this.h, -climbDir, 4);
    }

    // Synchroniser la posture accroupie après la résolution sol (atterrissage en Bas maintenu ou chute d'un rebord)
    const isCrouchingNow = this.onGround && input.isDown() && !input.isUp() && !this.hyperBall;
    this.setCrouching(isCrouchingNow);
    // Protection active uniquement si Bas maintenu au sol ET personnage immobile (ne bouge pas)
    this.guarding = Boolean(isCrouchingNow && Math.abs(moveAxis) <= 0.15);

    // Détection d'atterrissage -> onde de choc si Plongeon sismique de Skunk, sinon squash & poussière
    if (!this.wasOnGround && this.onGround) {
      this.airJumpsLeft = cfg.maxAirJumps || 0;
      this.usedAirJump = false;
      this.saltoTimer = 0;
      this.wallClimbing = false;
      this.wallClimbSide = 0;
      if (this.seismicSlam && cfg.id === 'skunk') {
        this.seismicSlam = false;
        this._triggerSeismicImpact(game);
      } else {
        const heavy = this.prevVy > 220;
        this.animator.triggerSquash(heavy ? 1.22 : 1.14, heavy ? 0.8 : 0.88);
        game.particles.spawnLandingDust(this.x + this.w / 2, this.y + this.h, heavy ? 7 : 4);
      }
    }

    // Traînées fantômes cyan ninja pendant le Salto 360° ou la grimpe murale (Coco)
    if (cfg.id === 'coco' && (this.saltoTimer > 0 || this.wallClimbing)) {
      if (this.ninjaTrailTimer <= 0) {
        this.ninjaTrailTimer = this.saltoTimer > 0 ? 0.042 : 0.065;
        const rot =
          this.saltoTimer > 0
            ? this.saltoDir *
              (1 - this.saltoTimer / Math.max(0.01, this.saltoDuration)) *
              Math.PI *
              2
            : -(this.wallClimbSide || this.facing) * 0.28;
        this.ninjaTrail.push({
          cx: this.x + this.w / 2,
          bottomY: this.y + this.h,
          facing: this.wallClimbing ? this.wallClimbSide || this.facing : this.facing,
          rot,
          life: 0.17,
          maxLife: 0.17,
        });
        if (this.ninjaTrail.length > 4) this.ninjaTrail.shift();
      }
    }

    // Poussière pixel art périodique sous les pattes pendant la course
    if (this.onGround && Math.abs(this.vx) > 26) {
      this.runDustTimer -= dt;
      if (this.runDustTimer <= 0) {
        this.runDustTimer = animProfile.dustInterval;
        const backPawX = this.x + this.w / 2 - this.facing * (this.w * 0.35);
        game.particles.spawnPawDust(backPawX, this.y + this.h, -this.facing, cfg.id === 'skunk' ? 3 : 2);
      }
    } else {
      this.runDustTimer = 0.05;
    }

    // Buffer réactif pour enchaîner fluidement les 3 coups de Skunk façon Streets of Rage
    const canSkunkGroundCombo =
      cfg.id === 'skunk' && this.onGround && !this.crouching && !this.aimUp && !this.aimDown;
    const attackTapped = input.wasAttackPressed();
    if (
      canSkunkGroundCombo &&
      attackTapped &&
      this.attackCooldown > 0 &&
      this.attackCooldown <= 0.24
    ) {
      this.skunkComboBufferTimer = SKUNK_COMBO_BUFFER;
    }

    // Attaque de base ou tir d'arme dorsale : interdit en position accroupie au sol
    // (les attaques aériennes / pogo vers le bas restent actives car crouching === false hors sol)
    const attackBuffered = this.skunkComboBufferTimer > 0;
    const attackHeld = input.isAttackHeld();
    const wantsAttack = attackTapped || attackHeld || attackBuffered;
    if (!this.crouching && wantsAttack && this.attackCooldown <= 0) {
      this.skunkComboBufferTimer = 0;
      this.attackAimUp = this.aimUp;
      const inComboChain = canSkunkGroundCombo && this.skunkComboWindow > 0 && this.skunkComboStep > 0;
      const hasCloseTarget = canSkunkGroundCombo && this._hasSkunkCloseTarget(game);
      const hasDistantTarget =
        canSkunkGroundCombo && !hasCloseTarget && this._hasSkunkDistantTarget(game);

      const continueCombo = inComboChain && (attackTapped || attackBuffered || hasCloseTarget);
      const startCloseCombo = canSkunkGroundCombo && hasCloseTarget;
      const startShadowCombo =
        canSkunkGroundCombo &&
        (attackTapped || attackBuffered) &&
        !hasDistantTarget &&
        !(this.weapon && this.weapon.ammo > 0);

      if (continueCombo || startCloseCombo || startShadowCombo) {
        this._performSkunkComboAttack(game);
      } else {
        if (inComboChain) {
          this.skunkComboStep = 0;
          this.skunkComboWindow = 0;
        }
        if (this.weapon && this.weapon.ammo > 0) {
          this._fireWeapon(game);
        } else {
          this._meleeAttack(game);
        }
      }
    }

    // Super Attaque
    if (input.wasSuperPressed() && this.staticEnergy >= 100) {
      this.staticEnergy = 0;
      triggerCatSuper(this, game);
    }

    // Mise à jour de la machine d'états d'animation (variantes *_UP automatiques si aimUp actif)
    const effectiveAimUp =
      this.aimUp ||
      (this.attackAnimTimer > 0 && this.attackAimUp) ||
      (this.superAnimTimer > 0 && this.superAimUp);

    this.animator.update(
      dt,
      {
        catId: cfg.id,
        onGround: this.onGround,
        vx: this.vx,
        vy: this.vy,
        touchingWall: this.touchingWall,
        canWallJump: cfg.canWallJump,
        attackAnimTimer: this.attackAnimTimer,
        superAnimTimer: this.superAnimTimer,
        hurtTimer: this.hurtAnimTimer,
        aimUp: effectiveAimUp,
        hyperBall: Boolean(this.hyperBall),
        crouching: this.crouching,
      },
      game.assets
    );
  }

  _updateHyperBall(dt, game) {
    const hb = this.hyperBall;
    hb.timer -= dt;
    this.superAnimTimer = 0.25;
    game.particles.spawnHitSparks(this.x + this.w / 2, this.y + this.h / 2, '#4fc3f7', 1);

    if (hb.timer <= 0) {
      // Chercher prochaine cible visible
      let target = null;
      let bestDist = 300;
      for (const e of game.enemies) {
        if (!e.alive || e.transformed) continue;
        if (hb.hitIds.has(e) && game.enemies.some((o) => o.alive && !o.transformed && !hb.hitIds.has(o))) {
          continue;
        }
        const d = Math.hypot(e.x - this.x, e.y - this.y);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      }

      if (!target || hb.bouncesLeft <= 0) {
        this.hyperBall = null;
        this.superAimUp = false;
        this.vy = -120;
        return;
      }

      game.particles.spawnLightningTrail(
        this.x + this.w / 2,
        this.y + this.h / 2,
        target.x + target.w / 2,
        target.y + target.h / 2
      );
      this.x = Math.max(
        game.camera.getLeftBound() + 4,
        Math.min(game.camera.getRightBound() - this.w - 4, target.x)
      );
      this.y = Math.min(game.level.groundY - this.h, target.y);
      this.facing = target.x >= this.x ? 1 : -1;

      target.takeDamage(hb.damage, this.facing * 160, -140, game);
      hb.hitIds.add(target);
      hb.bouncesLeft -= 1;
      hb.timer = 0.11;
      game.audio.playHit();
      game.camera.shake(2.5, 0.1);
    }
  }

  getMeleeHitbox() {
    const cfg = this.getActiveConfig();
    const reach = cfg.attackRange;
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h * 0.48;

    if (this.aimDiagonal) {
      // Portée longue complète en diagonale (±45°) : la boîte couvre de la patte jusqu'à reach
      const span = Math.round(reach * Math.SQRT1_2);
      const minX = this.aimX > 0 ? cx - 6 : cx - span;
      const maxX = this.aimX > 0 ? cx + span : cx + 6;
      const minY = this.aimY < 0 ? cy - span : cy - 6;
      const maxY = this.aimY < 0 ? cy + 6 : cy + span;
      return {
        x: minX,
        y: minY,
        w: Math.max(24, maxX - minX),
        h: Math.max(24, maxY - minY),
      };
    }
    if (this.aimUp) {
      return {
        x: this.x + (this.facing > 0 ? -6 : -Math.round(reach * 0.25)),
        y: this.y - reach,
        w: this.w + Math.round(reach * 0.35),
        h: this.h + reach,
      };
    }
    if (this.aimDown) {
      return {
        x: this.x - 10,
        y: this.y + this.h * 0.35,
        w: this.w + 20,
        h: reach,
      };
    }
    // Portée longue horizontale (sans arme dorsale, hors Bob)
    return {
      x: this.facing > 0 ? this.x + this.w - 4 : this.x - reach + 4,
      y: this.y - 8,
      w: reach,
      h: this.h + 16,
    };
  }

  _triggerSeismicImpact(game) {
    const mult = this.fatModeTimer > 0 ? 2 : 1;
    const cx = this.x + this.w / 2;
    const bottomY = this.y + this.h;
    const radius = 110;

    this.animator.triggerSquash(1.3, 0.72);
    game.camera?.shake?.(6, 0.28);
    game.loop?.triggerHitStop?.(0.055);
    game.audio?.playExplosion?.();
    game.particles?.spawnShockwave?.(cx, bottomY, '#ffca28', radius);
    game.particles?.spawnLandingDust?.(cx, bottomY, 10);
    game.particles?.spawnFloatingText?.(cx, this.y - 14, 'BOUM !', '#ffca28');

    for (const e of game.enemies || []) {
      if (!e.alive || e.transformed) continue;
      const d = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - bottomY);
      if (d <= radius) {
        const dir = e.x + e.w / 2 >= cx ? 1 : -1;
        e.takeDamage(20 * mult, dir * 260, -190, game);
        this.addEnergy(10);
      }
    }
    for (const c of game.destructibles || []) {
      if (c.alive && Math.hypot(c.x + c.w / 2 - cx, c.y + c.h / 2 - bottomY) <= radius) {
        c.takeDamage(24 * mult, game);
      }
    }
    if (game.boss && game.boss.alive) {
      const b = game.boss.getHitbox();
      if (Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - bottomY) <= radius + 30) {
        game.boss.takeDamage(22 * mult, game);
      }
    }
    // Efface aussi les tirs ennemis très proches du point d'impact
    for (const ep of game.enemyProjectiles || []) {
      if (ep.alive && Math.hypot(ep.x + ep.w / 2 - cx, ep.y + ep.h / 2 - bottomY) <= 75) {
        ep.alive = false;
        game.particles?.spawnHitSparks?.(ep.x + 4, ep.y + 4, '#ffca28', 4);
      }
    }
  }

  _chainFromMelee(sourceEnemy, secondaryDmg, game, alreadyHit) {
    let current = sourceEnemy;
    for (let bounce = 0; bounce < 2; bounce++) {
      const cx = current.x + current.w / 2;
      const cy = current.y + current.h / 2;
      let next = null;
      let bestDist = 115;
      for (const cand of game.enemies || []) {
        if (!cand.alive || cand.transformed || alreadyHit.has(cand)) continue;
        const d = Math.hypot(cand.x + cand.w / 2 - cx, cand.y + cand.h / 2 - cy);
        if (d <= bestDist) {
          bestDist = d;
          next = cand;
        }
      }
      if (!next) break;
      alreadyHit.add(next);
      game.particles?.spawnLightningTrail?.(cx, cy, next.x + next.w / 2, next.y + next.h / 2);
      const dir = next.x >= cx ? 1 : -1;
      next.takeDamage(secondaryDmg, dir * 80, -60, game, {
        partialShieldPierce: true,
        stunDuration: 0.45,
      });
      this.addEnergy(5);
      current = next;
    }
  }

  _getSkunkComboHitbox() {
    const padBack = 8;
    const reach =
      this.skunkComboWindow > 0 && this.skunkComboStep > 0
        ? SKUNK_COMBO_CHAIN_REACH
        : SKUNK_COMBO_REACH;
    const w = reach + padBack;
    return {
      x: this.facing >= 0 ? this.x + this.w - padBack : this.x - reach,
      y: this.y - 26,
      w,
      h: this.h + 34,
    };
  }

  _hasSkunkCloseTarget(game) {
    if (!game) return false;
    const box = this._getSkunkComboHitbox();
    for (const enemy of game.enemies || []) {
      if (enemy.alive && !enemy.transformed && !enemy.charmed && aabbOverlap(box, enemy)) return true;
    }
    for (const crate of game.destructibles || []) {
      if (crate.alive && aabbOverlap(box, crate)) return true;
    }
    if (game.boss && game.boss.alive && !game.boss.dying && aabbOverlap(box, game.boss.getHitbox())) {
      return true;
    }
    for (const h of game.hostages || []) {
      if (h.alive && aabbOverlap(box, h)) return true;
    }
    return false;
  }

  _hasSkunkDistantTarget(game) {
    if (!game) return false;
    const cx = this.x + this.w / 2;
    const dir = this.facing >= 0 ? 1 : -1;
    const isAheadVisible = (tx, tw = 24) => {
      const targetCx = tx + tw / 2;
      const dx = (targetCx - cx) * dir;
      if (dx <= SKUNK_COMBO_REACH - 8 || dx > 440) return false;
      return !game.camera || game.camera.isVisible(tx - 16, tw + 32);
    };
    for (const enemy of game.enemies || []) {
      if (enemy.alive && !enemy.transformed && !enemy.charmed && isAheadVisible(enemy.x, enemy.w)) {
        return true;
      }
    }
    for (const crate of game.destructibles || []) {
      if (crate.alive && isAheadVisible(crate.x, crate.w)) return true;
    }
    if (game.boss && game.boss.alive && !game.boss.dying) {
      const hb = game.boss.getHitbox();
      if (isAheadVisible(hb.x, hb.w)) return true;
    }
    for (const ep of game.enemyProjectiles || []) {
      if (ep.alive && isAheadVisible(ep.x, ep.w || 10)) return true;
    }
    return false;
  }

  _performSkunkComboAttack(game) {
    if (this.crouching) return false;
    const step = this.skunkComboWindow > 0 ? this.skunkComboStep : 0;
    const spec = SKUNK_COMBO_STEPS[step] || SKUNK_COMBO_STEPS[0];
    const choucrouteMult = this.choucrouteBuffTimer > 0 ? 1.3 : 1.0;
    const mult = (this.fatModeTimer > 0 ? 2 : 1) * choucrouteMult;
    const dmg = Math.round(spec.damage * mult);

    this.attackCooldown = spec.cooldown;
    this.attackAnimTimer = spec.animDuration;
    this.skunkComboActiveStep = step;
    this.skunkComboAnimDuration = spec.animDuration;
    this.skunkComboAnimTimer = spec.animDuration;

    // Micro-avancée rythmée vers l'avant (feeling beat'em up Streets of Rage)
    this.vx = this.facing * spec.stepVx;

    if (step === 0) {
      this.animator.triggerSquash(1.06, 0.95);
    } else if (step === 1) {
      this.animator.triggerSquash(1.1, 0.92);
    } else {
      this.animator.triggerSquash(0.9, 1.15);
    }

    // Sons arcade différenciés (montée incisive sur l'UPPERCUT)
    game.audio?.playPaw?.(true);
    if (step === 0) {
      game.audio?._tone?.(220, 120, 0.08, 'triangle', 0.12);
    } else if (step === 1) {
      game.audio?._tone?.(190, 95, 0.11, 'square', 0.1);
    } else {
      game.audio?._tone?.(180, 620, 0.18, 'sawtooth', 0.15);
      game.audio?._noise?.(0.09, 0.1);
    }

    const cx = this.x + this.w / 2;
    const cy = this.y + this.h * 0.46;
    const hitBox = this._getSkunkComboHitbox();
    const arcX = cx + this.facing * (step === 0 ? 24 : step === 1 ? 28 : 20);
    const arcY = step === 2 ? cy - 14 : cy + (step === 1 ? -2 : 0);
    const arcAngle = step === 2 ? -Math.PI / 2 : this.facing >= 0 ? 0 : Math.PI;

    game.particles?.spawnSlashArc?.(arcX, arcY, arcAngle, spec.color, spec.arcRadius);
    if (step === 1) {
      game.particles?.spawnSlashArc?.(
        arcX + this.facing * 8,
        arcY - 2,
        arcAngle,
        '#fff59d',
        Math.round(spec.arcRadius * 0.72)
      );
    } else if (step === 2) {
      game.particles?.spawnSlashArc?.(
        arcX + this.facing * 6,
        arcY - 14,
        -Math.PI / 2,
        '#fff59d',
        26
      );
      game.particles?.spawnShockwave?.(arcX, cy + 4, '#ff7043', 42);
      game.particles?.spawnHitSparks?.(arcX, arcY - 6, '#ffca28', 8);
    }

    let hitAny = false;
    let fxX = cx + this.facing * 32;
    let fxY = Math.max(26, this.y - 12);

    for (const enemy of game.enemies || []) {
      if (!enemy.alive || enemy.transformed || enemy.charmed) continue;
      if (aabbOverlap(hitBox, enemy)) {
        enemy.takeDamage(dmg, this.facing * spec.knockX * mult, spec.knockY, game, {
          stunDuration: spec.stunDuration || 0,
        });
        this.addEnergy(spec.energy);
        fxX = enemy.x + enemy.w / 2;
        fxY = Math.max(26, enemy.y - 10);
        game.particles?.spawnHitSparks?.(
          fxX,
          enemy.y + enemy.h * 0.45,
          spec.color,
          step === 2 ? 11 : 6
        );
        hitAny = true;
      }
    }

    for (const crate of game.destructibles || []) {
      if (crate.alive && aabbOverlap(hitBox, crate)) {
        crate.takeDamage(dmg, game);
        this.addEnergy(Math.max(6, spec.energy - 2));
        if (!hitAny) {
          fxX = crate.x + crate.w / 2;
          fxY = crate.y - 10;
        }
        game.particles?.spawnHitSparks?.(
          crate.x + crate.w / 2,
          crate.y + crate.h * 0.45,
          spec.color,
          step === 2 ? 9 : 5
        );
        hitAny = true;
      }
    }

    if (game.boss && game.boss.alive && aabbOverlap(hitBox, game.boss.getHitbox())) {
      const bBox = game.boss.getHitbox();
      game.boss.takeDamage(dmg, game);
      this.addEnergy(spec.energy);
      if (!hitAny) {
        fxX = bBox.x + bBox.w / 2;
        fxY = bBox.y - 10;
      }
      game.particles?.spawnHitSparks?.(
        bBox.x + bBox.w / 2,
        bBox.y + bBox.h * 0.45,
        spec.color,
        step === 2 ? 10 : 6
      );
      hitAny = true;
    }

    for (const h of game.hostages || []) {
      if (h.alive && aabbOverlap(hitBox, h)) {
        h.pop(game);
        if (!hitAny) {
          fxX = h.x + h.w / 2;
          fxY = h.y - 10;
        }
        hitAny = true;
      }
    }

    game.particles?.spawnFloatingText?.(fxX, fxY, spec.label, spec.color);

    if (hitAny) {
      game.loop?.triggerHitStop?.(spec.hitStop);
      game.camera?.shake?.(step === 2 ? 4.2 : step === 1 ? 2.4 : 1.4, step === 2 ? 0.14 : 0.08);
    }

    // Avancement du combo : reset propre après l'UPPERCUT, sinon fenêtre généreuse de 0.65 s
    if (step >= SKUNK_COMBO_STEPS.length - 1) {
      this.skunkComboStep = 0;
      this.skunkComboWindow = 0;
    } else {
      this.skunkComboStep = step + 1;
      this.skunkComboWindow = SKUNK_COMBO_WINDOW;
    }
    return true;
  }

  _meleeAttack(game) {
    if (this.crouching) return false;
    const cfg = this.getActiveConfig();
    const choucrouteMult = this.choucrouteBuffTimer > 0 ? 1.3 : 1.0;
    const mult = (this.fatModeTimer > 0 ? 2 : 1) * choucrouteMult;
    const isUp = this.aimUp;
    const isDown = this.aimDown;
    const isDiag = this.aimDiagonal;

    const cdMult = this.isHyperCocoMode() ? 0.55 : this.ninjaModeTimer > 0 && cfg.id === 'coco' ? 0.72 : 1.0;
    this.attackCooldown = cfg.attackCooldown * cdMult;
    this.attackAnimTimer = Math.min(0.24, cfg.attackCooldown * 0.85);
    this.animator.triggerSquash(isUp ? 0.9 : 1.1, isUp ? 1.1 : 0.92);
    game.audio.playPaw(cfg.id === 'skunk');

    const cx = this.x + this.w / 2;
    const cy = this.y + this.h * 0.48;
    const reach = cfg.attackRange;
    const aimAngle = Math.atan2(this.aimY, this.aimX);

    // Onde de griffe longue portée orientée selon l'angle (horizontal, haut, bas ou diagonales ±45°)
    game.particles.spawnSlashArc(
      cx + this.aimX * 14,
      cy + this.aimY * 14,
      aimAngle,
      cfg.accent,
      Math.round(Math.min(34, reach * 0.26))
    );
    game.particles.spawnSlashArc(
      cx + this.aimX * Math.round(reach * 0.58),
      cy + this.aimY * Math.round(reach * 0.58),
      aimAngle,
      cfg.accent,
      Math.round(Math.min(28, reach * 0.21))
    );

    const hitBox = this.getMeleeHitbox();
    const kbX = (Math.abs(this.aimX) > 0.15 ? Math.sign(this.aimX) : this.facing) * cfg.knockbackDeal * mult;
    const kbY = isUp ? -200 : isDown ? -70 : -120;

    let hitAny = false;
    const hitTargets = new Set();
    const hitEnemies = [];

    for (const enemy of game.enemies) {
      if (!enemy.alive || enemy.transformed) continue;
      if (aabbOverlap(hitBox, enemy)) {
        const dmgOpts =
          cfg.id === 'poppy'
            ? { partialShieldPierce: true, stunDuration: 0.55 }
            : {};
        enemy.takeDamage(cfg.damage * mult, kbX * (isUp && !isDiag ? 0.55 : 1), kbY, game, dmgOpts);
        hitTargets.add(enemy);
        hitEnemies.push(enemy);
        this.addEnergy(12);
        hitAny = true;
      }
    }

    // Poppy : chaîne électrique immédiate depuis les ennemis touchés au corps à corps
    if (cfg.id === 'poppy' && hitEnemies.length > 0) {
      const chainSet = new Set(hitEnemies);
      this._chainFromMelee(hitEnemies[0], Math.max(6, Math.round(cfg.damage * 0.6)) * mult, game, chainSet);
    }

    for (const crate of game.destructibles) {
      if (crate.alive && aabbOverlap(hitBox, crate)) {
        crate.takeDamage(cfg.damage * mult, game);
        hitTargets.add(crate);
        this.addEnergy(8);
        hitAny = true;
      }
    }

    if (game.boss && game.boss.alive && aabbOverlap(hitBox, game.boss.getHitbox())) {
      game.boss.takeDamage(cfg.damage * mult, game);
      hitTargets.add(game.boss);
      this.addEnergy(10);
      hitAny = true;
    }

    if (game.hostages) {
      for (const h of game.hostages) {
        if (h.alive && aabbOverlap(hitBox, h)) {
          h.pop(game);
          hitAny = true;
        }
      }
    }

    // Attaque signature à distance différenciée par chat (même sans arme dorsale !)
    const baseStartX = this.x + this.w / 2 + this.aimX * 16;
    const baseStartY = this.y + this.h * 0.42 + this.aimY * 14;

    if (cfg.id === 'skunk') {
      // SKUNK : Onde sismique perforante qui détruit aussi les tirs ennemis
      const w = 20;
      const h = 28;
      game.projectiles.push(
        new PlayerProjectile(
          baseStartX - w / 2,
          baseStartY - h / 2,
          this.aimX * 245,
          this.aimY * 245,
          'skunk_seismic',
          Math.round(cfg.damage * 0.78) * mult,
          {
            w,
            h,
            life: 0.78,
            color: '#ffca28',
            knockback: Math.round(cfg.knockbackDeal * 0.9) * mult,
            ignoreTargets: hitTargets,
            pierce: true,
            clearsEnemyProjectiles: true,
          }
        )
      );
      game.particles.spawnHitSparks(baseStartX, baseStartY, '#ffca28', 4);
    } else if (cfg.id === 'poppy') {
      // POPPY : Éclair en chaîne (rebondit sur 2 ennemis proches + micro-stun 0.55 s)
      const w = 15;
      const h = 16;
      game.projectiles.push(
        new PlayerProjectile(
          baseStartX - w / 2,
          baseStartY - h / 2,
          this.aimX * 305,
          this.aimY * 305,
          'poppy_chain',
          Math.round(cfg.damage * 0.78) * mult,
          {
            w,
            h,
            life: 0.68,
            color: '#4fc3f7',
            knockback: Math.round(cfg.knockbackDeal * 0.65) * mult,
            ignoreTargets: hitTargets,
            chainCount: 2,
            chainRadius: 115,
            stunDuration: 0.55,
          }
        )
      );
      game.particles.spawnHitSparks(baseStartX, baseStartY, '#4fc3f7', 4);
    } else {
      // COCO : Triple rafale de griffes d'air en éventail (-14°, 0°, +14°)
      const spreadAngles = [-0.24, 0, 0.24];
      const clawSpeed = 365;
      const clawDmg = 5 * mult;
      for (const delta of spreadAngles) {
        const ang = aimAngle + delta;
        game.projectiles.push(
          new PlayerProjectile(
            baseStartX - 6,
            baseStartY - 6,
            Math.cos(ang) * clawSpeed,
            Math.sin(ang) * clawSpeed,
            'coco_claw',
            clawDmg,
            {
              w: 13,
              h: 12,
              life: 0.58,
              color: '#80deea',
              knockback: Math.round(cfg.knockbackDeal * 0.55) * mult,
              ignoreTargets: hitTargets,
            }
          )
        );
      }
      // Si Coco est en Super « Quart d'heure de folie », ses 2 clones ninja répliquent son attaque !
      if (this.ninjaModeTimer > 0) {
        for (const offset of this.getNinjaCloneOffsets()) {
          const cloneX = this.x + this.w / 2 + offset.dx;
          const cloneY = this.y + this.h * 0.45 + offset.dy;
          game.projectiles.push(
            new PlayerProjectile(
              cloneX - 6,
              cloneY - 6,
              Math.cos(aimAngle) * clawSpeed,
              Math.sin(aimAngle) * clawSpeed,
              'coco_claw',
              clawDmg,
              {
                w: 13,
                h: 12,
                life: 0.58,
                color: '#80deea',
                knockback: 70 * mult,
              }
            )
          );
          game.particles.spawnHitSparks(cloneX, cloneY, '#80deea', 2);
        }
      }
      game.particles.spawnHitSparks(baseStartX, baseStartY, '#80deea', 3);
    }

    if (hitAny) {
      // Petit rebond arcade (pogo) sur attaque diagonale basse / plongeante en l'air
      if (isDown && !this.onGround && this.vy > -110) {
        this.vy = -190;
        this.animator.triggerSquash(0.86, 1.18);
      }
      game.loop.triggerHitStop(cfg.id === 'skunk' ? 0.055 : 0.032);
      game.camera.shake(cfg.id === 'skunk' ? 3.5 : 2, 0.12);
    } else if (cfg.id === 'skunk' && isDown && !this.onGround && !this.seismicSlam) {
      // SKUNK Passif : Plongeon sismique (en l'air + Bas + ATK -> chute rapide + onde au sol)
      this.seismicSlam = true;
      this.vy = 420;
      this.vx *= 0.25;
      game.particles?.spawnFloatingText?.(cx, this.y - 10, 'PLONGEON !', '#ffca28');
    }
  }

  _fireWeapon(game) {
    if (this.crouching) return false;
    const wid = this.weapon.id;
    const wCfg = DORSAL_WEAPONS[wid];
    if (!wCfg) return;

    const cfg = this.getActiveConfig();
    const cx = this.x + this.w / 2;
    const bottomY = this.y + this.h;
    const wt = this.animator.getWeaponTransform(wid, this.aimX, this.aimY, this.aimUp);
    const startX = cx + this.facing * wt.x + this.aimX * wt.muzzleDist;
    const startY = bottomY + wt.y + this.aimY * wt.muzzleDist;
    const choucrouteMult = this.choucrouteBuffTimer > 0 ? 1.3 : 1.0;
    const mult = (this.fatModeTimer > 0 ? 1.65 : 1) * choucrouteMult;

    this.weapon.ammo -= 1;
    const cdMult = this.isHyperCocoMode() ? 0.55 : this.ninjaModeTimer > 0 && cfg.id === 'coco' ? 0.72 : 1.0;
    this.attackCooldown = wCfg.cooldown * cdMult;
    this.attackAnimTimer = wCfg.animTime;

    if (wid === 'rockets') game.audio.playExplosion();
    else if (wid === 'gas') game.audio.playPaw(false);
    else game.audio.playBretzelBeam();

    game.projectiles.push(
      new PlayerProjectile(
        startX,
        startY,
        this.aimX * wCfg.speed,
        this.aimY * wCfg.speed,
        wCfg.projectileType,
        Math.round(wCfg.damage * mult)
      )
    );
    game.particles.spawnHitSparks(startX, startY, wCfg.sparkColor, wCfg.sparkCount);

    // En mode « Quart d'heure de folie », les 2 clones de Coco tirent aussi en écho (sans coût de munitions)
    if (this.ninjaModeTimer > 0 && cfg.id === 'coco') {
      const cloneDmg = Math.max(6, Math.round(wCfg.damage * 0.45 * mult));
      for (const offset of this.getNinjaCloneOffsets()) {
        game.projectiles.push(
          new PlayerProjectile(
            startX + offset.dx,
            startY + offset.dy,
            this.aimX * wCfg.speed,
            this.aimY * wCfg.speed,
            wCfg.projectileType,
            cloneDmg
          )
        );
      }
    }

    if (this.weapon.ammo <= 0) {
      this.weapon = null;
      game.particles.spawnFloatingText(this.x + this.w / 2, this.y - 12, 'MUNITIONS VIDES', '#cfd8dc');
    }
  }

  _renderCocoNinjaRibbon(ctx, cx, bottomY, renderFacing, now, alpha = 1) {
    const dir = renderFacing >= 0 ? 1 : -1;
    const anchorX = Math.floor(cx - dir * 5);
    const anchorY = Math.floor(bottomY - (this.crouching ? 14 : 21));
    const speedFactor = Math.min(1, Math.hypot(this.vx, this.vy) / 210);
    const boost = this.saltoTimer > 0 || this.wallClimbing ? 1.35 : 1;
    const phase = now * (0.014 + speedFactor * 0.01);

    const trailX = -dir * (4 + speedFactor * 4) * boost;
    const trailY = Math.max(-4, Math.min(5, -this.vy * 0.014));

    ctx.save();
    ctx.globalAlpha = alpha;

    // Nœud du bandeau ninja cyan derrière la tête
    ctx.fillStyle = '#006064';
    ctx.fillRect(anchorX - 1, anchorY - 1, 3, 3);
    ctx.fillStyle = '#80deea';
    ctx.fillRect(anchorX, anchorY, 2, 2);

    // 2 pans de ruban ninja cyan flottant au vent (3 segments pixel-perfect)
    for (let tail = 0; tail < 2; tail++) {
      const lenScale = tail === 0 ? 1 : 0.78;
      const yBias = tail === 0 ? -1 : 1.5;
      for (let seg = 1; seg <= 3; seg++) {
        const t = seg / 3;
        const flutter = Math.sin(phase - seg * 1.15 + tail * 1.9) * (1.2 + speedFactor * 1.4);
        const sx = Math.round(anchorX + trailX * t * lenScale);
        const sy = Math.round(anchorY + yBias * t + trailY * t + flutter);
        const w = seg === 3 ? 2 : 3;
        const h = seg === 3 ? 1 : 2;
        ctx.fillStyle = '#006064';
        ctx.fillRect(sx - 1, sy, w + 1, h + 1);
        ctx.fillStyle = tail === 0 ? (seg === 3 ? '#e0f7fa' : '#80deea') : '#26c6da';
        ctx.fillRect(sx, sy, w, h);
      }
    }

    ctx.restore();
  }

  render(ctx, assets) {
    const cfg = this.getActiveConfig();
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    const isGiant = this.isGiantMode();
    const isHyperCoco = this.isHyperCocoMode();
    const giantScale = this.getVisualScale();

    // Clignotement semi-transparent d'invulnérabilité (sauf pendant Mode Géant / Turbo / Armure dorée)
    const isBlinkDim =
      this.invulnTimer > 0 &&
      this.goldenArmorTimer <= 0 &&
      this.fatModeTimer <= 0 &&
      Math.floor(this.invulnTimer * 20) % 2 === 0 &&
      this.switchFlashTimer <= 0;

    const cx = Math.floor(this.x + this.w / 2);
    const bottomY = Math.floor(this.y + this.h);

    // Ombre au sol (ancrée à la ligne de base, agrandie si Géant)
    ctx.save();
    ctx.translate(cx, bottomY);
    const baseShadowW = this.crouching ? 17 : this.onGround ? 15 : 10;
    const shadowHalfW = Math.round(baseShadowW * (isGiant ? 2.8 : 1));
    ctx.fillStyle = this.onGround ? 'rgba(0, 0, 0, 0.36)' : 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(-shadowHalfW, -2, shadowHalfW * 2, isGiant ? 7 : 4);

    // Aura Armure Dorée de Skunk (Super 3 s) ou Plongeon sismique
    if ((this.goldenArmorTimer > 0 || this.seismicSlam) && cfg.id === 'skunk' && !isGiant) {
      const pulse = Math.sin(now * 0.025) * 2;
      ctx.strokeStyle = '#ffeb3b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -16, 23 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 202, 40, 0.16)';
      ctx.fill();
    }

    // Aura Munster (nuage vert comique autour du chat)
    if (this.munsterBuffTimer > 0) {
      ctx.strokeStyle = 'rgba(165, 214, 167, 0.78)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, -16, 28 + Math.sin(now * 0.015) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Aura Mode Trop-Plein Souriant (Géant doré pour Skunk/Poppy, Turbo cyan pour Coco)
    if (this.fatModeTimer > 0) {
      const auraR = isGiant ? 66 + Math.sin(now * 0.02) * 5 : 24 + Math.sin(now * 0.03) * 3;
      const auraY = isGiant ? -54 : -16;
      ctx.strokeStyle = isHyperCoco ? '#80deea' : '#ffca28';
      ctx.lineWidth = isGiant ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(0, auraY, auraR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = isHyperCoco ? 'rgba(128, 222, 234, 0.14)' : 'rgba(255, 202, 40, 0.12)';
      ctx.fill();
    }
    ctx.restore();

    const flashColor =
      this.switchFlashTimer > 0
        ? 'rgba(128, 222, 234, 0.75)'
        : this.hitFlashTimer > 0
        ? 'rgba(255, 255, 255, 0.8)'
        : this.goldenArmorTimer > 0 && cfg.id === 'skunk' && Math.floor(now / 110) % 2 === 0
        ? 'rgba(255, 215, 64, 0.35)'
        : null;

    // En grimpe murale ou wall-slide (Coco), orienter les griffes vers le mur touché
    const renderFacing =
      cfg.id === 'coco' && this.wallClimbing && this.wallClimbSide !== 0
        ? this.wallClimbSide
        : this.animator.state === ANIM_STATES.WALL_SLIDE && this.touchingWall !== 0
        ? this.touchingWall
        : this.facing;

    const effectiveAimUp =
      this.aimUp ||
      (this.attackAnimTimer > 0 && this.attackAimUp) ||
      (this.superAnimTimer > 0 && this.superAimUp);

    // Traînées ultra-rapides de Coco Turbo souriante
    if (isHyperCoco && this.speedAfterimages.length > 0) {
      for (const ghost of this.speedAfterimages) {
        const gAlpha = Math.max(0.12, (ghost.life / ghost.maxLife) * 0.45);
        this.animator.renderSprite(ctx, assets, Math.floor(ghost.cx), Math.floor(ghost.bottomY), {
          facing: ghost.facing,
          overrideKey: cfg.sprites.fat,
          alpha: gAlpha,
          flashColor: 'rgba(128, 222, 234, 0.65)',
        });
      }
    }

    // Traînées fantômes cyan ninja (Salto 360° & grimpe murale de Coco)
    if (cfg.id === 'coco' && this.ninjaTrail.length > 0) {
      for (const ghost of this.ninjaTrail) {
        const gAlpha = Math.max(0.1, (ghost.life / ghost.maxLife) * 0.42);
        const gx = Math.floor(ghost.cx);
        const gy = Math.floor(ghost.bottomY);
        ctx.save();
        if (ghost.rot) {
          ctx.translate(gx, gy - 12);
          ctx.rotate(ghost.rot);
          ctx.translate(-gx, -(gy - 12));
        }
        this.animator.renderSprite(ctx, assets, gx, gy, {
          facing: ghost.facing,
          overrideKey: isHyperCoco ? cfg.sprites.fat : null,
          alpha: gAlpha,
          flashColor: 'rgba(128, 222, 234, 0.72)',
        });
        ctx.restore();
      }
    }

    // Rendu des 2 clones ninja ombres de Coco pendant « Quart d'heure de folie »
    if (this.ninjaModeTimer > 0 && cfg.id === 'coco') {
      for (const offset of this.getNinjaCloneOffsets()) {
        this.animator.renderSprite(
          ctx,
          assets,
          Math.floor(cx + offset.dx),
          Math.floor(bottomY + offset.dy),
          {
            facing: renderFacing,
            overrideKey: isHyperCoco ? cfg.sprites.fat : null,
            alpha: 0.52,
            flashColor: 'rgba(128, 222, 234, 0.55)',
            aimX: this.aimX,
            aimY: this.aimY,
            aimUp: effectiveAimUp,
            firing: this.attackAnimTimer > 0,
          }
        );
      }
    }

    const isSkunkComboPose =
      cfg.id === 'skunk' && this.skunkComboAnimTimer > 0 && this.skunkComboActiveStep >= 0;
    const isCocoSalto = cfg.id === 'coco' && this.saltoTimer > 0;
    const isCocoWallClimb = cfg.id === 'coco' && this.wallClimbing && !isCocoSalto;

    if (isSkunkComboPose) {
      const p =
        1 -
        Math.max(
          0,
          Math.min(1, this.skunkComboAnimTimer / Math.max(0.01, this.skunkComboAnimDuration))
        );
      const punch = Math.sin(p * Math.PI);
      const step = this.skunkComboActiveStep;
      const spec = SKUNK_COMBO_STEPS[step] || SKUNK_COMBO_STEPS[0];
      const hasCustomSprite = Boolean(assets?.get?.(spec.spriteKey));
      const comboSpriteKey =
        this.fatModeTimer > 0 ? cfg.sprites.fat : hasCustomSprite ? spec.spriteKey : null;

      let dx = 0;
      let dy = 0;
      let rot = 0;
      if (step === 0) {
        // Coup 1 (GAUCHE !) : légère avancée nette du jab
        dx = renderFacing * 5 * punch;
      } else if (step === 1) {
        // Coup 2 (DROITE !) : poussée plus appuyée du crochet
        dx = renderFacing * 8 * punch;
        rot = renderFacing * 0.05 * punch;
      } else {
        // Coup 3 (UPPERCUT !) : bond vertical vers le ciel façon Streets of Rage
        dx = renderFacing * 4 * punch;
        dy = -10 * punch;
      }

      ctx.save();
      ctx.translate(cx + dx, bottomY + dy);
      if (rot) ctx.rotate(rot);
      ctx.translate(-cx, -bottomY);
      this.animator.renderSprite(ctx, assets, cx, bottomY, {
        facing: renderFacing,
        overrideKey: comboSpriteKey,
        alpha: isBlinkDim ? 0.45 : 1,
        flashColor: step === 2 && punch > 0.5 ? 'rgba(255, 193, 7, 0.28)' : flashColor,
        weapon: null,
        aimX: this.aimX,
        aimY: this.aimY,
        aimUp: false,
        firing: true,
        giantScale,
      });
      ctx.restore();

      // Effets arcade nets autour de la patte qui frappe (sans masquer les 3 nouveaux sprites)
      ctx.save();
      ctx.globalAlpha = Math.max(0.25, punch * 0.9);
      const dir = renderFacing >= 0 ? 1 : -1;
      if (step === 0) {
        // Trait de vitesse horizontal devant la patte gauche
        const fx = Math.round(cx + dir * (28 + 8 * punch));
        const fy = Math.round(bottomY - 26);
        ctx.fillStyle = '#fff9c4';
        ctx.fillRect(fx - (dir > 0 ? 8 : 0), fy, 8, 2);
        ctx.fillStyle = '#ffca28';
        ctx.fillRect(fx - (dir > 0 ? 5 : -2), fy + 4, 6, 1);
      } else if (step === 1) {
        // Arc doré du crochet droit
        ctx.strokeStyle = '#ffca28';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(
          cx + dir * 10,
          bottomY - 24,
          26,
          dir > 0 ? -0.55 : Math.PI - 0.55,
          dir > 0 ? 0.45 : Math.PI + 0.45
        );
        ctx.stroke();
      } else {
        // Sillage enflammé ascendant de l'UPPERCUT !
        const ux = Math.round(cx + dir * 14);
        const uyTop = Math.round(bottomY - 52 - 10 * punch);
        ctx.strokeStyle = '#ff7043';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ux, bottomY - 14);
        ctx.lineTo(ux + dir * 4, uyTop);
        ctx.stroke();
        ctx.strokeStyle = '#fff59d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ux + dir * 4, uyTop, 6 + 3 * punch, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (isCocoSalto) {
      // 3e saut ninja de Coco : salto fluide à 360° autour du centre du sprite + halo cyan
      const progress =
        1 - Math.max(0, Math.min(1, this.saltoTimer / Math.max(0.01, this.saltoDuration)));
      const angle = this.saltoDir * progress * Math.PI * 2;
      const pivotY = bottomY - 12;

      ctx.save();
      ctx.strokeStyle = 'rgba(128, 222, 234, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, pivotY, 15, angle, angle + Math.PI * 1.25);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, pivotY);
      ctx.rotate(angle);
      ctx.translate(-cx, -pivotY);
      this._renderCocoNinjaRibbon(ctx, cx, bottomY, renderFacing, now, isBlinkDim ? 0.45 : 1);
      this.animator.renderSprite(ctx, assets, cx, bottomY, {
        facing: renderFacing,
        overrideKey: this.fatModeTimer > 0 ? cfg.sprites.fat : null,
        alpha: isBlinkDim ? 0.45 : 1,
        flashColor: progress < 0.35 ? 'rgba(128, 222, 234, 0.35)' : flashColor,
        weapon: this.weapon,
        aimX: this.aimX,
        aimY: this.aimY,
        aimUp: effectiveAimUp,
        firing: this.attackAnimTimer > 0,
        giantScale,
      });
      ctx.restore();
    } else if (isCocoWallClimb) {
      // Grimpe murale ninja : Coco penchée vers la paroi avec balancement vif
      const climbDir = this.wallClimbSide || renderFacing;
      const crawlBob = Math.sin(now * 0.032) * 1.6;
      const pivotY = bottomY - 11;
      ctx.save();
      ctx.translate(cx + climbDir * 2, pivotY + crawlBob);
      ctx.rotate(-climbDir * 0.28);
      ctx.translate(-cx, -pivotY);
      this._renderCocoNinjaRibbon(ctx, cx, bottomY, climbDir, now, isBlinkDim ? 0.45 : 1);
      this.animator.renderSprite(ctx, assets, cx, bottomY, {
        facing: climbDir,
        overrideKey: this.fatModeTimer > 0 ? cfg.sprites.fat : null,
        alpha: isBlinkDim ? 0.45 : 1,
        flashColor,
        weapon: this.weapon,
        aimX: this.aimX,
        aimY: this.aimY,
        aimUp: effectiveAimUp,
        firing: this.attackAnimTimer > 0,
        giantScale,
      });
      ctx.restore();
    } else {
      if (cfg.id === 'coco') {
        this._renderCocoNinjaRibbon(ctx, cx, bottomY, renderFacing, now, isBlinkDim ? 0.45 : 1);
      }
      this.animator.renderSprite(ctx, assets, cx, bottomY, {
        facing: renderFacing,
        overrideKey: this.fatModeTimer > 0 ? cfg.sprites.fat : null,
        alpha: isBlinkDim ? 0.45 : 1,
        flashColor,
        weapon: this.weapon,
        aimX: this.aimX,
        aimY: this.aimY,
        aimUp: effectiveAimUp,
        firing: this.attackAnimTimer > 0,
        giantScale,
      });
    }

    // Dôme de protection statique (Bas maintenu sans bouger au sol)
    if (this.isProtecting() && !isGiant) {
      const hitBoost = this.guardFlashTimer > 0 ? 1 : 0;
      const pulse = Math.sin(now * 0.016) * 1.2;
      const rx = Math.round(23 + pulse + hitBoost * 2);
      const ry = Math.round(21 + pulse * 0.7 + hitBoost * 2);
      ctx.save();
      ctx.translate(cx, bottomY - 1);
      // Halo intérieur translucide
      ctx.fillStyle = hitBoost
        ? 'rgba(178, 235, 242, 0.34)'
        : 'rgba(79, 195, 247, 0.17)';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      // Arc extérieur net cyan / or
      ctx.strokeStyle = hitBoost ? '#fff59d' : '#80deea';
      ctx.lineWidth = hitBoost ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      // Liseré énergétique interne discret
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(8, rx - 3), Math.max(8, ry - 3), 0, Math.PI + 0.25, Math.PI * 2 - 0.25);
      ctx.stroke();
      // Base lumineuse au sol
      ctx.fillStyle = hitBoost ? '#fff59d' : 'rgba(128, 222, 234, 0.65)';
      ctx.fillRect(-rx, -1, rx * 2, 1);
      ctx.restore();
    }

    // Repère de visée discret lors d'une visée diagonale ou verticale
    if (Math.abs(this.aimY) > 0.35) {
      const rx = Math.floor(cx + this.aimX * 30);
      const ry = Math.floor(bottomY - this.h * 0.55 + this.aimY * 30);
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(rx - 2, ry - 2, 5, 5);
      ctx.fillStyle = this.aimDiagonal ? '#ffca28' : '#80deea';
      ctx.fillRect(rx - 1, ry - 1, 3, 3);
      ctx.restore();
    }
  }
}

