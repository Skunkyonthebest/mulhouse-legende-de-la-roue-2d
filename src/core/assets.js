// Chargeur d'assets depuis public/assets/sprites/manifest.json

export class AssetLoader {
  constructor() {
    this.sprites = new Map();
    this.meta = {};
    this.animations = {};
  }

  async loadAll() {
    const res = await fetch('./assets/sprites/manifest.json');
    if (!res.ok) {
      throw new Error(`Impossible de charger manifest.json (${res.status})`);
    }
    this.meta = await res.json();
    this.animations = this.meta.animations || {};

    const entries = Object.entries(this.meta).filter(
      ([, info]) => info && typeof info === 'object' && typeof info.src === 'string'
    );
    await Promise.all(
      entries.map(
        ([key, info]) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              this.sprites.set(key, img);
              resolve();
            };
            img.onerror = () => reject(new Error(`Échec chargement sprite: ${info.src}`));
            img.src = `./${info.src}`;
          })
      )
    );
  }

  get(key) {
    return this.sprites.get(key) || null;
  }

  getMeta(key) {
    return this.meta[key] || null;
  }

  getCatAnimations(catId) {
    return this.animations[catId] || null;
  }
}

