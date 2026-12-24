// Chargeur d'assets depuis public/assets/sprites/manifest.json et src/levels/mulhouse-segments.json

import mulhouseSegments from '../levels/mulhouse-segments.json' with { type: 'json' };

export class AssetLoader {
  constructor() {
    this.sprites = new Map();
    this.meta = {};
    this.animations = {};
    this.segmentsMeta = mulhouseSegments;
  }

  _loadImage(key, url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth <= 0) {
          reject(new Error(`Image vide (naturalWidth === 0): ${url}`));
          return;
        }
        this.sprites.set(key, img);
        resolve();
      };
      img.onerror = () => reject(new Error(`Échec chargement sprite: ${url}`));
      img.src = url;
    });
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

    const basePath = mulhouseSegments.basePath || 'assets/sprites/mulhouse';
    const segmentLoads = (mulhouseSegments.segments || [])
      .filter((seg) => typeof seg.file === 'string' && seg.file.length > 0)
      .map((seg) => this._loadImage(seg.id, `./${basePath}/${seg.file}`));

    await Promise.all([
      ...entries.map(([key, info]) => this._loadImage(key, `./${info.src}`)),
      ...segmentLoads,
    ]);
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

