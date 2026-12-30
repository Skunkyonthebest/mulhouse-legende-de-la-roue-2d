// Helper partagé de rendu 16-bit animé pour le corbeau Poe dans « Mont Sainte-Odile »
// Réutilise strictement la feuille officielle public/assets/sprites/poe-sheet.png (48x44, bottom-center)
// et POE_SHEET_SPEC de src/entities/poeGuide.js, sans aucun rectangle cubique.

import { POE_SHEET_SPEC, POE_STATES } from '../../../entities/poeGuide.js';

let cachedPoeSheet = null;

export function preloadPoeSprite() {
  if (typeof Image === 'undefined') return null;
  if (!cachedPoeSheet) {
    cachedPoeSheet = new Image();
    cachedPoeSheet.src = `./${POE_SHEET_SPEC.src}`;
  }
  return cachedPoeSheet;
}

export function getPoeSheetImage(assets = null) {
  const fromAssets = assets?.get?.(POE_SHEET_SPEC.key);
  if (fromAssets && fromAssets.naturalWidth > 0) return fromAssets;
  const fallback = preloadPoeSprite();
  if (fallback && fallback.naturalWidth > 0) return fallback;
  return null;
}

/**
 * Dessine Poe en taille native pixel-perfect (48x44, ancrage bottom-center) avec animation fluide.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} opts
 * @param {number} opts.x - Coordonnée X centrale (monde ou écran)
 * @param {number} opts.y - Coordonnée Y des serres / base inférieure (ancrage bottom-center)
 * @param {string} [opts.state='perch'] - 'perch' | 'flap' | 'croak' | 'alert'
 * @param {number} [opts.facing=-1] - 1 = droite (natif feuille), -1 = gauche
 * @param {number} [opts.animTime=0] - Temps d'animation en secondes
 * @param {object|null} [opts.assets=null] - Cache d'assets du moteur
 * @param {boolean} [opts.shadow=true] - Ombre douce sous les serres en état perché
 */
export function drawPoeSprite(
  ctx,
  {
    x,
    y,
    state = POE_STATES.PERCH,
    facing = -1,
    animTime = 0,
    assets = null,
    shadow = true,
  }
) {
  const sheet = getPoeSheetImage(assets);
  const spec = POE_SHEET_SPEC.rows[state] || POE_SHEET_SPEC.rows.perch;
  const fw = POE_SHEET_SPEC.frameW;
  const fh = POE_SHEET_SPEC.frameH;

  const cx = Math.round(x);
  const cy = Math.round(y);
  const frameIndex = Math.floor(Math.max(0, animTime) * spec.fps) % spec.frames;
  const bobY =
    state === POE_STATES.FLAP
      ? Math.round(Math.sin(animTime * 14) * 2)
      : state === POE_STATES.ALERT
        ? Math.round(Math.sin(animTime * 12) * 1)
        : 0;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  if (shadow && state !== POE_STATES.FLAP) {
    ctx.fillStyle = 'rgba(14, 10, 22, 0.42)';
    ctx.fillRect(cx - 10, cy - 1, 20, 2);
  }

  if (sheet) {
    const sx = frameIndex * fw;
    const sy = spec.row * fh;
    ctx.translate(cx, cy + bobY);
    if (facing < 0) ctx.scale(-1, 1);
    ctx.drawImage(sheet, sx, sy, fw, fh, -Math.floor(fw / 2), -fh, fw, fh);
  } else {
    // Silhouette discrète uniquement le temps que poe-sheet.png finisse de charger (zéro cube jaune criard)
    ctx.fillStyle = 'rgba(20, 25, 35, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 16 + bobY, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export { POE_STATES };
