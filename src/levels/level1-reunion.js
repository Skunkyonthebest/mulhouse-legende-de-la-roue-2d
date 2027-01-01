// Point d'entrée Niveau 1 (Mulhouse — Acte 1A : Rue du Sauvage -> Rue Mercière -> Place de la Réunion -> Scène du Temps -> Place Guillaume Tell -> Bibliothèque Grand'Rue)
// Relie les segments et triggers de mulhouse-segments.json à mission1.js, templeAscentPhase.js, meioEntrance.js
// et expose la zone d'interaction du mini-jeu Klapperstein sur le parvis de l'Hôtel de Ville (TAB-10).

import mulhouseSegments from './mulhouse-segments.json' with { type: 'json' };
import { createMission1 } from './mission1.js';
import {
  FinaleAct1AController,
  renderTempleAnimatedBackdrop,
  renderTimeSceneBackdrop,
} from './templeAscentPhase.js';
import { MeioEntranceController, MEIO_STATES } from '../entities/meioEntrance.js';

// Zone d'interaction du Klapperstein devant l'Hôtel de Ville (TAB-10, worldX = 4320, pierre à +186 = 4506)
const _hdvSeg = (mulhouseSegments.segments || []).find((s) => s.id === 'TAB-10');
const _klapSlot = (_hdvSeg?.propsSlots || []).find((p) => p.type === 'klapperstein');
const _klapCenterX = (_hdvSeg?.worldX ?? 4320) + (_klapSlot?.offsetX ?? 186);
const _klapFloorY = _hdvSeg?.floorY ?? 236;

export const KLAPPERSTEIN_PARVIS_ZONE = {
  segmentId: 'TAB-10',
  centerX: _klapCenterX,
  minX: _klapCenterX - 68,
  maxX: _klapCenterX + 68,
  floorY: _klapFloorY,
  // Zone cliquable généreuse en coordonnées monde (pierre sur la façade + repère parvis)
  clickRect: {
    x: _klapCenterX - 66,
    y: _klapFloorY - 104,
    w: 132,
    h: 108,
  },
};

export function isPlayerInKlappersteinZone(player) {
  if (!player) return false;
  const px = player.x + (player.w || 24) * 0.5;
  return px >= KLAPPERSTEIN_PARVIS_ZONE.minX && px <= KLAPPERSTEIN_PARVIS_ZONE.maxX;
}

export function isPointInKlappersteinWorldTrigger(worldX, worldY) {
  const r = KLAPPERSTEIN_PARVIS_ZONE.clickRect;
  return worldX >= r.x && worldX <= r.x + r.w && worldY >= r.y && worldY <= r.y + r.h;
}

/**
 * Repère visuel discret devant l'Hôtel de Ville (Place de la Réunion) pour ouvrir la modale Klapperstein.
 */
export function renderKlappersteinParvisMarker(
  ctx,
  camera,
  player,
  { completed = false, animTime = 0 } = {}
) {
  const z = KLAPPERSTEIN_PARVIS_ZONE;
  if (!camera || !camera.isVisible(z.centerX - 68, 136)) return;

  const inRange = isPlayerInKlappersteinZone(player);
  const pulse = 0.5 + 0.5 * Math.sin(animTime * 4.2);
  const cx = Math.floor(z.centerX);
  const groundY = Math.floor(z.floorY);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Halo discret au sol sur les pavés devant le Klapperstein
  ctx.fillStyle = completed
    ? `rgba(105, 240, 174, ${(0.14 + pulse * 0.08).toFixed(2)})`
    : `rgba(255, 202, 40, ${(0.16 + pulse * 0.14).toFixed(2)})`;
  ctx.fillRect(cx - 24, groundY - 3, 48, 3);

  // Petite pastille flottante discrète au-dessus du parvis (plus marquée quand le chat est à proximité)
  const bob = Math.round(Math.sin(animTime * 3.5) * 1.5);
  const pillW = inRange ? 114 : 74;
  const pillH = 14;
  const pillX = Math.floor(cx - pillW / 2);
  const pillY = Math.floor(groundY - 76 + bob);

  ctx.fillStyle = inRange ? 'rgba(12, 15, 30, 0.92)' : 'rgba(12, 15, 30, 0.74)';
  ctx.fillRect(pillX, pillY, pillW, pillH);
  ctx.strokeStyle = completed
    ? '#69f0ae'
    : inRange
    ? '#ffca28'
    : 'rgba(255, 202, 40, 0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);

  ctx.font = 'bold 6.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = completed ? '#b9f6ca' : inRange ? '#fff59d' : '#ffe082';
  const label = completed
    ? inRange
      ? '[ENTRÉE/CLIC] KLAPPERSTEIN ✓'
      : 'KLAPPERSTEIN ✓'
    : inRange
    ? '[ENTRÉE/CLIC] KLAPPERSTEIN'
    : 'KLAPPERSTEIN';
  ctx.fillText(label, cx, pillY + 9.5);

  // Petite flèche pointant vers le parvis
  ctx.fillStyle = completed ? '#69f0ae' : '#ffca28';
  ctx.fillRect(cx - 2, pillY + pillH + 1, 4, 2);
  ctx.fillRect(cx - 1, pillY + pillH + 3, 2, 1);

  ctx.restore();
}

/**
 * Mini-scène de transition devant l'Hôtel de Ville : le Schnouki Commère arrive devant le Klapperstein
 * avec une bulle de provocation avant le fondu crépusculaire vers le duel.
 */
export function renderKlappersteinIntroCutscene(ctx, assets, transition, groundY = 236) {
  if (!transition || transition.tauntDuration <= 0) return;

  const t = Math.min(1, transition.elapsed / 0.55);
  const ease = 1 - Math.pow(1 - t, 3);
  const sx = Math.floor(transition.startX + (transition.targetX - transition.startX) * ease);
  const sy = Math.floor(groundY);
  const bob = Math.round(Math.sin(transition.elapsed * 12) * (t < 1 ? 2 : 0.8));

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Ombre au sol
  ctx.fillStyle = 'rgba(8, 6, 18, 0.52)';
  ctx.beginPath();
  ctx.ellipse(sx, sy - 1, 14, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sprite Schnouki Commère tourné vers le chat
  const sprite = assets?.get?.('schnouki_soldat') || assets?.get?.('schnouki_technicien');
  if (sprite && sprite.naturalWidth > 0) {
    ctx.save();
    ctx.translate(sx, sy + bob);
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, -18, -36, 36, 36);
    ctx.restore();
  }

  // Bulle de provocation au-dessus du Schnouki Commère dès son arrivée
  if (transition.elapsed > 0.25) {
    const alpha = Math.min(1, (transition.elapsed - 0.25) / 0.22);
    ctx.globalAlpha = alpha;
    const bw = 186;
    const bh = 24;
    const bx = Math.floor(sx - bw / 2 - 14);
    const by = Math.floor(sy - 68);
    ctx.fillStyle = 'rgba(10, 13, 28, 0.94)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = '#ff8a80';
    ctx.font = 'bold 6.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SCHNOUKI COMMÈRE :', bx + bw / 2, by + 9);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('« Hé ! On règle ça devant la pierre ! »', bx + bw / 2, by + 19);
  }

  ctx.restore();
}

export function createLevel1Reunion() {
  return createMission1();
}

export {
  createMission1,
  mulhouseSegments,
  FinaleAct1AController,
  MeioEntranceController,
  MEIO_STATES,
  renderTempleAnimatedBackdrop,
  renderTimeSceneBackdrop,
};
