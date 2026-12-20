// Caméra 2D arcade (480x270) avec suivi fluide, butée gauche, verrouillage d'arène et screen shake

export const VIEW_W = 480;
export const VIEW_H = 270;

export class Camera2D {
  constructor(levelWidth) {
    this.x = 0;
    this.y = 0;
    this.levelWidth = levelWidth;
    this.minX = 0; // Butée gauche arcade (pas de retour en arrière)
    this.locked = false;
    this.lockX = 0;

    this.shakeTime = 0;
    this.shakeMag = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
  }

  reset(levelWidth) {
    this.levelWidth = levelWidth;
    this.x = 0;
    this.y = 0;
    this.minX = 0;
    this.locked = false;
    this.lockX = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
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

  update(targetX, dt) {
    if (this.locked) {
      const diff = this.lockX - this.x;
      this.x += diff * Math.min(1, dt * 8);
    } else {
      // Placer le chat actif vers le tiers gauche (~150px)
      const desired = targetX - 150;
      const clamped = Math.max(this.minX, Math.min(this.levelWidth - VIEW_W, desired));
      if (clamped > this.x) {
        this.x += (clamped - this.x) * Math.min(1, dt * 7);
      }
      // Avance de la butée gauche arcade
      this.minX = Math.max(this.minX, this.x);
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
    ctx.translate(
      -Math.floor(this.x + this.shakeOffsetX),
      -Math.floor(this.y + this.shakeOffsetY)
    );
  }

  // Culling strict : [camera.x - 60, camera.x + 540]
  isVisible(x, w = 0) {
    return x + w >= this.x - 60 && x <= this.x + VIEW_W + 60;
  }

  getLeftBound() {
    return Math.floor(this.x);
  }

  getRightBound() {
    return this.locked ? Math.floor(this.lockX + VIEW_W) : this.levelWidth;
  }
}
