// Gestionnaire d'animations des 3 chats (Skunk, Poppy, Coco)
// États : IDLE, IDLE_UP, RUN, JUMP, FALL, WALL_SLIDE, ATTACK, ATTACK_UP, SUPER, SUPER_UP, HURT
// Sélection automatique des variantes *_UP quand aimUp est actif, cadences différenciées par profil,
// squash & stretch ancré par le bas (bottom-center), et rendu miroir horizontal sans retourner le texte.

export const ANIM_STATES = {
  IDLE: 'IDLE',
  IDLE_UP: 'IDLE_UP',
  CROUCH: 'CROUCH',
  RUN: 'RUN',
  JUMP: 'JUMP',
  FALL: 'FALL',
  WALL_SLIDE: 'WALL_SLIDE',
  ATTACK: 'ATTACK',
  ATTACK_UP: 'ATTACK_UP',
  SUPER: 'SUPER',
  SUPER_UP: 'SUPER_UP',
  HURT: 'HURT',
};

// Cadences différenciées par profil : Skunk (lent/lourd) < Poppy (intermédiaire) < Coco (rapide)
export const CAT_ANIM_PROFILES = {
  skunk: {
    runFps: 7.5,
    crouchFps: 10,
    attackFps: 8,
    superFps: 9,
    hurtFps: 10,
    idleFps: 4,
    dustInterval: 0.24,
    baseSpeed: 105,
    // Points d'ancrage des armes dorsales (en coordonnées locales avant scale, origine = bottom-center)
    weaponAnchors: {
      horizontal: { x: 2, y: -27, muzzleDist: 20 },
      diagonalUp: { x: 4, y: -30, muzzleDist: 20 },
      up: { x: 5, y: -32, muzzleDist: 20 },
      diagonalDown: { x: 4, y: -24, muzzleDist: 20 },
      down: { x: 3, y: -20, muzzleDist: 18 },
    },
  },
  poppy: {
    runFps: 10.5,
    crouchFps: 12.5,
    attackFps: 11,
    superFps: 12,
    hurtFps: 12,
    idleFps: 5,
    dustInterval: 0.18,
    baseSpeed: 145,
    weaponAnchors: {
      horizontal: { x: 1, y: -26, muzzleDist: 19 },
      diagonalUp: { x: 3, y: -29, muzzleDist: 19 },
      up: { x: 4, y: -31, muzzleDist: 19 },
      diagonalDown: { x: 3, y: -23, muzzleDist: 19 },
      down: { x: 2, y: -19, muzzleDist: 18 },
    },
  },
  coco: {
    runFps: 14.5,
    crouchFps: 15,
    attackFps: 14,
    superFps: 16,
    hurtFps: 14,
    idleFps: 6,
    dustInterval: 0.12,
    baseSpeed: 190,
    weaponAnchors: {
      horizontal: { x: 1, y: -22, muzzleDist: 17 },
      diagonalUp: { x: 2, y: -25, muzzleDist: 17 },
      up: { x: 3, y: -28, muzzleDist: 18 },
      diagonalDown: { x: 2, y: -20, muzzleDist: 17 },
      down: { x: 2, y: -17, muzzleDist: 16 },
    },
  },
};

// Décalages fins par arme dorsale (Bretzelisateur, Rayon Laser, Lance-Gaz Soporifique, Mini-Roquettes)
export const WEAPON_MOUNT_OFFSETS = {
  bretzelisateur: {
    idleKey: 'weapon_bretzel_idle',
    fireKey: 'weapon_bretzel_fire',
    pivotX: -12,
    pivotYRatio: 0.62,
    offsetX: 0,
    offsetY: 0,
    upOffsetX: 2,
    upOffsetY: -2,
  },
  laser: {
    idleKey: 'weapon_laser',
    fireKey: 'weapon_laser',
    pivotX: -14,
    pivotYRatio: 0.56,
    offsetX: 1,
    offsetY: -1,
    upOffsetX: 3,
    upOffsetY: -3,
  },
  gas: {
    idleKey: 'weapon_gas',
    fireKey: 'weapon_gas',
    pivotX: -14,
    pivotYRatio: 0.58,
    offsetX: 0,
    offsetY: -1,
    upOffsetX: 2,
    upOffsetY: -3,
  },
  rockets: {
    idleKey: 'weapon_rockets',
    fireKey: 'weapon_rockets',
    pivotX: -13,
    pivotYRatio: 0.6,
    offsetX: -1,
    offsetY: -2,
    upOffsetX: 2,
    upOffsetY: -4,
  },
};

// Mapping de secours si manifest.animations n'est pas encore chargé
const FALLBACK_ANIMATIONS = {
  skunk: {
    IDLE: ['skunk_idle'],
    IDLE_UP: ['skunk_idle_up'],
    CROUCH: ['skunk_crouch_0', 'skunk_crouch_1'],
    RUN: ['skunk_run_0', 'skunk_run_1', 'skunk_run_2', 'skunk_run_3'],
    JUMP: ['skunk_jump'],
    FALL: ['skunk_fall'],
    ATTACK: ['skunk_attack'],
    ATTACK_UP: ['skunk_attack_up'],
    SUPER: ['skunk_super'],
    SUPER_UP: ['skunk_super_up'],
    HURT: ['skunk_hurt'],
  },
  poppy: {
    IDLE: ['poppy_idle'],
    IDLE_UP: ['poppy_idle_up'],
    CROUCH: ['poppy_crouch_0', 'poppy_crouch_1'],
    RUN: ['poppy_run_0', 'poppy_run_1', 'poppy_run_2', 'poppy_run_3'],
    JUMP: ['poppy_jump'],
    FALL: ['poppy_fall'],
    ATTACK: ['poppy_attack'],
    ATTACK_UP: ['poppy_attack_up'],
    SUPER: ['poppy_super'],
    SUPER_UP: ['poppy_super_up'],
    HURT: ['poppy_hurt'],
  },
  coco: {
    IDLE: ['coco_idle'],
    IDLE_UP: ['coco_idle_up'],
    CROUCH: ['coco_crouch_0', 'coco_crouch_1'],
    RUN: ['coco_run_0', 'coco_run_1', 'coco_run_2', 'coco_run_3'],
    JUMP: ['coco_jump'],
    FALL: ['coco_fall'],
    WALL_SLIDE: ['coco_wall_slide'],
    ATTACK: ['coco_attack'],
    ATTACK_UP: ['coco_attack_up'],
    SUPER: ['coco_super'],
    SUPER_UP: ['coco_super_up'],
    HURT: ['coco_hurt'],
  },
};

const LOOPING_STATES = new Set([
  ANIM_STATES.IDLE,
  ANIM_STATES.IDLE_UP,
  ANIM_STATES.RUN,
  ANIM_STATES.JUMP,
  ANIM_STATES.FALL,
  ANIM_STATES.WALL_SLIDE,
  ANIM_STATES.SUPER,
  ANIM_STATES.SUPER_UP,
]);

export class CatAnimator {
  constructor(catId = 'skunk') {
    this.catId = catId;
    this.state = ANIM_STATES.IDLE;
    this.frameIndex = 0;
    this.frameTimer = 0;
    this.elapsed = 0;

    // Squash & stretch souple ancré aux pattes (bottom-center)
    this.scaleX = 1;
    this.scaleY = 1;
  }

  setCat(catId) {
    if (this.catId !== catId) {
      this.catId = catId;
      this.frameIndex = 0;
      this.frameTimer = 0;
    }
  }

  getProfile(catId = this.catId) {
    return CAT_ANIM_PROFILES[catId] || CAT_ANIM_PROFILES.skunk;
  }

  triggerSquash(sx, sy) {
    this.scaleX = sx;
    this.scaleY = sy;
  }

  /**
   * Détermine l'état d'animation courant en sélectionnant automatiquement *_UP
   * dès que aimUp est actif pendant une attaque, un Super Coup ou en attente au sol.
   */
  resolveState(ctx) {
    const {
      onGround = true,
      vx = 0,
      vy = 0,
      touchingWall = 0,
      canWallJump = false,
      attackAnimTimer = 0,
      superAnimTimer = 0,
      hurtTimer = 0,
      aimUp = false,
      hyperBall = false,
      crouching = false,
    } = ctx;

    if (hurtTimer > 0) {
      return ANIM_STATES.HURT;
    }
    if (superAnimTimer > 0 || hyperBall) {
      return aimUp ? ANIM_STATES.SUPER_UP : ANIM_STATES.SUPER;
    }
    if (attackAnimTimer > 0) {
      return aimUp ? ANIM_STATES.ATTACK_UP : ANIM_STATES.ATTACK;
    }
    if (canWallJump && !onGround && touchingWall !== 0 && vy > 0) {
      return ANIM_STATES.WALL_SLIDE;
    }
    if (!onGround) {
      return vy < 0 ? ANIM_STATES.JUMP : ANIM_STATES.FALL;
    }
    if (crouching) {
      return ANIM_STATES.CROUCH;
    }
    if (Math.abs(vx) > 14) {
      return ANIM_STATES.RUN;
    }
    return aimUp ? ANIM_STATES.IDLE_UP : ANIM_STATES.IDLE;
  }

  getFrames(assets, catId = this.catId, state = this.state) {
    const fromManifest = assets?.getCatAnimations?.(catId);
    const table = fromManifest || FALLBACK_ANIMATIONS[catId] || FALLBACK_ANIMATIONS.skunk;
    if (table[state] && table[state].length > 0) {
      return table[state];
    }
    // Repli propre si un état spécial n'existe pas pour ce chat (ex: WALL_SLIDE hors Coco)
    if (state === ANIM_STATES.IDLE_UP && table.IDLE) return table.IDLE;
    if (state === ANIM_STATES.ATTACK_UP && table.ATTACK) return table.ATTACK;
    if (state === ANIM_STATES.SUPER_UP && table.SUPER) return table.SUPER;
    return table.IDLE || [`${catId}_idle`];
  }

  update(dt, stateCtx, assets) {
    if (stateCtx.catId) {
      this.setCat(stateCtx.catId);
    }
    this.elapsed += dt;

    // Retour élastique du squash & stretch vers (1, 1) — les sprites CROUCH dédiés rendent à 1:1 sans déformation
    const relax = Math.min(1, dt * 16);
    this.scaleX += (1 - this.scaleX) * relax;
    this.scaleY += (1 - this.scaleY) * relax;

    const nextState = this.resolveState(stateCtx);
    if (nextState !== this.state) {
      this.state = nextState;
      this.frameIndex = 0;
      this.frameTimer = 0;
    }

    const frames = this.getFrames(assets, this.catId, this.state);
    if (frames.length <= 1) {
      this.frameIndex = 0;
      return this.state;
    }

    const profile = this.getProfile(this.catId);
    let fps = profile.idleFps;
    if (this.state === ANIM_STATES.RUN) {
      const speedRatio = Math.max(
        0.65,
        Math.min(1.25, Math.abs(stateCtx.vx || 0) / Math.max(1, profile.baseSpeed))
      );
      fps = profile.runFps * speedRatio;
    } else if (this.state === ANIM_STATES.CROUCH) {
      fps = profile.crouchFps || 12;
    } else if (this.state === ANIM_STATES.ATTACK || this.state === ANIM_STATES.ATTACK_UP) {
      fps = profile.attackFps;
    } else if (this.state === ANIM_STATES.SUPER || this.state === ANIM_STATES.SUPER_UP) {
      fps = profile.superFps;
    } else if (this.state === ANIM_STATES.HURT) {
      fps = profile.hurtFps;
    }

    const frameDur = 1 / Math.max(1, fps);
    this.frameTimer += dt;
    while (this.frameTimer >= frameDur) {
      this.frameTimer -= frameDur;
      if (LOOPING_STATES.has(this.state)) {
        this.frameIndex = (this.frameIndex + 1) % frames.length;
      } else {
        this.frameIndex = Math.min(frames.length - 1, this.frameIndex + 1);
      }
    }

    return this.state;
  }

  getCurrentSpriteKey(assets, overrideKey = null) {
    if (overrideKey) return overrideKey;
    const frames = this.getFrames(assets, this.catId, this.state);
    const idx = Math.min(this.frameIndex, frames.length - 1);
    return frames[idx] || `${this.catId}_idle`;
  }

  /**
   * Calcule le point d'ancrage local (par rapport au bottom-center du chat, orienté vers la droite)
   * et l'angle de rotation pour toute arme dorsale (Bretzelisateur, Laser, Gaz, Mini-Roquettes)
   * en visée horizontale, diagonale haut/bas (±45°) ou verticale (±90°).
   */
  getWeaponTransform(weaponId, aimX, aimY, aimUp) {
    const profile = this.getProfile(this.catId);
    const mount = WEAPON_MOUNT_OFFSETS[weaponId] || WEAPON_MOUNT_OFFSETS.bretzelisateur;

    const isUp = aimUp || aimY < -0.35;
    const isDown = !isUp && aimY > 0.35;
    const isStraightVertical = Math.abs(aimX) < 0.25;

    let base = profile.weaponAnchors.horizontal;
    let angle = 0;
    if (isUp) {
      if (isStraightVertical) {
        base = profile.weaponAnchors.up;
        angle = -Math.PI / 2;
      } else {
        base = profile.weaponAnchors.diagonalUp;
        angle = -Math.PI / 4;
      }
    } else if (isDown) {
      if (isStraightVertical) {
        base = profile.weaponAnchors.down || profile.weaponAnchors.horizontal;
        angle = Math.PI / 2;
      } else {
        base = profile.weaponAnchors.diagonalDown || profile.weaponAnchors.horizontal;
        angle = Math.PI / 4;
      }
    }

    // Adaptation de hauteur selon la posture (accroupi bas, course vs saut/attaque vers le haut)
    let stateYOffset = 0;
    if (this.state === ANIM_STATES.CROUCH) {
      stateYOffset = this.frameIndex === 0 ? 5 : 10;
    } else if (this.state === ANIM_STATES.RUN) {
      stateYOffset = this.frameIndex % 2 === 1 ? 1 : 0;
    } else if (this.state === ANIM_STATES.ATTACK_UP || this.state === ANIM_STATES.SUPER_UP) {
      stateYOffset = -4;
    } else if (this.state === ANIM_STATES.JUMP || this.state === ANIM_STATES.FALL) {
      stateYOffset = -2;
    }

    const ax = base.x + (isUp ? mount.upOffsetX : mount.offsetX);
    const ay = base.y + (isUp ? mount.upOffsetY : mount.offsetY) + stateYOffset;

    return {
      x: ax,
      y: ay,
      angle,
      muzzleDist: base.muzzleDist,
      mount,
    };
  }

  /**
   * Dessine le sprite actif aligné bottom-center, avec squash & stretch et miroir horizontal.
   * Le contexte retourné est restauré avant tout rendu de texte / onomatopée.
   */
  renderSprite(ctx, assets, cx, bottomY, options = {}) {
    const {
      facing = 1,
      overrideKey = null,
      alpha = 1,
      flashColor = null,
      weapon = null,
      aimX = 1,
      aimY = 0,
      aimUp = false,
      firing = false,
      onomatopoeia = null,
      giantScale = 1,
    } = options;

    const key = this.getCurrentSpriteKey(assets, overrideKey);
    const img = assets.get(key);
    if (!img) return;

    const meta = assets.getMeta?.(key);
    const anchorX = meta && typeof meta.anchorX === 'number' ? meta.anchorX : Math.floor(img.width / 2);
    const anchorY = meta && typeof meta.anchorY === 'number' ? meta.anchorY : img.height;

    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.translate(Math.floor(cx), Math.floor(bottomY));

    // Squash & stretch + éventuel agrandissement Mode Géant ancrés à la ligne de base des pattes (0, 0)
    ctx.scale(this.scaleX * giantScale, this.scaleY * giantScale);

    // Miroir horizontal uniquement pour le sprite et l'arme dorsale
    if (facing < 0) {
      ctx.scale(-1, 1);
    }

    const drawX = -Math.floor(anchorX);
    const drawY = -Math.floor(anchorY) + 1;
    ctx.drawImage(img, drawX, drawY);

    // Flash blanc au coup ou bleu au switch (sur canvas hors-écran pour ne teinter que la silhouette du chat)
    if (flashColor) {
      if (!this._flashCanvas) {
        this._flashCanvas = document.createElement('canvas');
        this._flashCtx = this._flashCanvas.getContext('2d');
      }
      if (this._flashCanvas.width !== img.width || this._flashCanvas.height !== img.height) {
        this._flashCanvas.width = img.width;
        this._flashCanvas.height = img.height;
      }
      const fctx = this._flashCtx;
      fctx.clearRect(0, 0, img.width, img.height);
      fctx.globalCompositeOperation = 'source-over';
      fctx.drawImage(img, 0, 0);
      fctx.globalCompositeOperation = 'source-atop';
      fctx.fillStyle = flashColor;
      fctx.fillRect(0, 0, img.width, img.height);
      fctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this._flashCanvas, drawX, drawY);
    }

    // Arme dorsale recalibrée (horizontal, diagonale haut, vertical haut)
    if (weapon) {
      const wt = this.getWeaponTransform(weapon.id, aimX, aimY, aimUp);
      const wKey = firing ? wt.mount.fireKey : wt.mount.idleKey;
      const wImg = assets.get(wKey) || assets.get(wt.mount.idleKey);
      if (wImg) {
        ctx.save();
        ctx.translate(Math.floor(wt.x), Math.floor(wt.y));
        if (wt.angle !== 0) {
          ctx.rotate(wt.angle);
        }
        ctx.drawImage(
          wImg,
          Math.floor(wt.mount.pivotX),
          -Math.floor(wImg.height * wt.mount.pivotYRatio)
        );
        ctx.restore();
      }
    }

    ctx.restore();

    // Onomatopée éventuelle dessinée HORS du ctx.scale(-1, 1) pour ne jamais retourner le texte !
    if (onomatopoeia && onomatopoeia.text) {
      ctx.save();
      ctx.font = onomatopoeia.font || 'bold 9px monospace';
      ctx.textAlign = 'center';
      const tx = Math.floor(cx);
      const ty = Math.floor(bottomY - anchorY - 6);
      ctx.fillStyle = '#000000';
      ctx.fillText(onomatopoeia.text, tx + 1, ty + 1);
      ctx.fillStyle = onomatopoeia.color || '#ffca28';
      ctx.fillText(onomatopoeia.text, tx, ty);
      ctx.restore();
    }
  }
}
