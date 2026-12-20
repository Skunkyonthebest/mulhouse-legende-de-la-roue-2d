// Boucle de jeu rAF avec deltaTime borné (<= 0.05s) et support du hit-stop

export class GameLoop {
  constructor(updateFn, renderFn) {
    this.updateFn = updateFn;
    this.renderFn = renderFn;
    this.running = false;
    this.lastTime = 0;
    this.hitStopTimer = 0;
    this._rafId = null;
  }

  triggerHitStop(duration = 0.055) {
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0, rawDt));

      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= dt;
      } else {
        this.updateFn(dt);
      }

      this.renderFn();
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
  }
}
