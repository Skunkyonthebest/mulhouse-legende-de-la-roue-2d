// Caméra 2D arcade avec zoom dynamique mobile (1.35x exploration, 1.15x arène/boss),
// suivi horizontal/vertical fluide, butée gauche, verrouillage d'arène et screen shake

export const VIEW_W = 480;
export const VIEW_H = 270;

export class Camera2D {
  constructor(levelWidth) {
    this.viewW = VIEW_W;
    this.viewH = VIEW_H;
    this.zoom = 1;
    this.targetZoom = 1;
    this.lookAhead = 0;
    this.reset(levelWidth);
  }

  setViewport(viewW, viewH) {
    this.viewW = Math.max(200, Math.round(viewW || VIEW_W));
    this.viewH = Math.max(180, Math.round(viewH || VIEW_H));
  }

  getVisibleWidth() {
    return this.viewW / Math.max(0.5, this.zoom);
  }

  getVisibleHeight() {
    return this.viewH / Math.max(0.5, this.zoom);
  }

  reset(levelWidth) {
    this.levelWidth = levelWidth;
    this.x = 0;
    this.y = 0;
    this.minX = 0; // Butée gauche arcade (pas de retour en arrière)
    this.locked = false;
    this.lockX = 0;
    this.zoom = 1;
    this.targetZoom = 1;
    this.lookAhead = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
  }

  lockAt(x) {
    this.locked = true;
    this.lockX = Math.max(0, Math.min(this.levelWidth - VIEW_W, x));
    this.minX = Math.max(this.minX, this.lockX);
  }

  unlock() {
    this.locked = false;
  }

  shake(magnitude = 4, duration = 0.2) {
    this.shakeMag = Math.max(this.shakeMag, magnitude);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  update(targetX, dt, options = {}) {
    const {
      targetY = 200,
      facing = 1,
      isMobile = false,
      groundY = 232,
    } = options;

    // Zoom dynamique mobile : +35% en exploration, +15% en arène/boss ; 1.0x sur PC
    this.targetZoom = isMobile ? (this.locked ? 1.15 : 1.35) : 1.0;
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 4.5);

    const visW = this.getVisibleWidth();
    const visH = this.getVisibleHeight();

    // Léger look-ahead dans la direction du regard sur mobile
    const desiredLook = isMobile ? facing * 18 : 0;
    this.lookAhead += (desiredLook - this.lookAhead) * Math.min(1, dt * 4);

    if (this.locked) {
      // Arène 480px : si le champ visible zoomé est plus étroit, suivre le joueur dans [lockX, lockX + 480]
      const arenaMaxCamX = Math.max(this.lockX, this.lockX + VIEW_W - visW);
      const desired = Math.max(
        this.lockX,
        Math.min(arenaMaxCamX, targetX + this.lookAhead - visW * 0.45)
      );
      this.x += (desired - this.x) * Math.min(1, dt * 8);
    } else {
      // Placer le chat actif vers le tiers gauche du champ visible
      const anchorRatio = visW < 280 ? 0.38 : 0.32;
      const desired = targetX + this.lookAhead - visW * anchorRatio;
      const maxX = Math.max(0, this.levelWidth - visW);
      const clamped = Math.max(this.minX, Math.min(maxX, desired));
      if (clamped > this.x) {
        this.x += (clamped - this.x) * Math.min(1, dt * 7);
      } else if (isMobile && clamped < this.x) {
        // Sur mobile zoomé, autoriser un léger recul dans la fenêtre déjà débloquée sans dépasser minX
        this.x += (clamped - this.x) * Math.min(1, dt * 5);
      }
      // Avance douce de la butée gauche arcade
      this.minX = Math.max(this.minX, this.x - (isMobile ? 28 : 0));
    }

    // Suivi vertical fluide quand la caméra est zoomée ou en portrait
    const bottomWorldY = groundY + 34; // Garde pavés + rails visibles en bas
    const maxCamY = bottomWorldY - visH;
    const minCamY = Math.min(-34, maxCamY);

    if (!isMobile && Math.abs(this.zoom - 1) < 0.01 && Math.abs(this.viewH - VIEW_H) < 2) {
      this.y = 0;
    } else {
      // Garder le chat dans le tiers inférieur au sol, monter en douceur sur plateformes/Bob
      const desiredY = Math.min(maxCamY, Math.max(minCamY, targetY - visH * 0.52));
      this.y += (desiredY - this.y) * Math.min(1, dt * 6);
    }

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const intensity = this.shakeMag * Math.max(0, this.shakeTime / 0.25);
      this.shakeOffsetX = (Math.random() * 2 - 1) * intensity;
      this.shakeOffsetY = (Math.random() * 2 - 1) * intensity;
    } else {
      this.shakeMag = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
  }

  apply(ctx) {
    if (this.zoom !== 1) {
      ctx.scale(this.zoom, this.zoom);
    }
    ctx.translate(
      -Math.floor(this.x + this.shakeOffsetX),
      -Math.floor(this.y + this.shakeOffsetY)
    );
  }

  // Culling strict adapté au champ visible courant
  isVisible(x, w = 0) {
    return x + w >= this.x - 60 && x <= this.x + this.getVisibleWidth() + 60;
  }

  getLeftBound() {
    return this.locked ? Math.floor(this.lockX) : Math.floor(this.minX);
  }

  getRightBound() {
    return this.locked ? Math.floor(this.lockX + VIEW_W) : this.levelWidth;
  }
}

