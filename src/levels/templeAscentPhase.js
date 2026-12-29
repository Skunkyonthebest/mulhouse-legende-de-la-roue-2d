// Séquence de fin de Mulhouse (Acte 1A) en 4 temps continus (sans aucune coupure horizontale) :
// 1. Ancrage Hôtel de Ville & Place de la Réunion (TAB-10, Temple exclu du cadrage)
// 2. Traversée vers le Temple Saint-Étienne (TAB-11, fontaine & manège animés + pause panoramique skippable)
// 3. Ascension verticale jouable du Temple Saint-Étienne (0 m -> 97 m) sur Bob façon Dragon Spirit (PC Engine) :
//    Bob vu de dos/dessus, tir vertical + orbes Power-Up Double/Triple feu, 4 formations d'OVNI Schnoukis
// 4. Sommet (97 m) : pointe de la flèche en contrebas, Roue/Horloge du Temps derrière, bascule latérale face à Amiral Ciboulo

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import { Schnouki } from '../entities/schnouki.js';
import { AmiralCiboulo } from '../entities/bosses.js';
import { DestructibleCrate, ExplosiveBarrel } from '../entities/destructible.js';
import { Collectible } from '../entities/collectible.js';
import { MeioEntranceController, MEIO_STATES } from '../entities/meioEntrance.js';
import { BobMount } from '../player/bobMount.js';
import { getDragonWeaponConfig } from '../player/dragonSpiritWeapons.js';

/**
 * Anime les détails vivants du décor TAB-11 :
 * - Fontaine du Hallebardier (jets d'eau scintillants + ondulations dans le bassin)
 * - Manège / Carrousel (guirlande lumineuse tournante + reflets dorés des chevaux)
 */
export function renderTempleAnimatedBackdrop(ctx, seg, animTime, offsetY = 0) {
  const anim = seg.animatedBackdrop;
  if (!anim) return;

  ctx.save();
  if (offsetY !== 0) ctx.translate(0, offsetY);

  // 1. Fontaine du Hallebardier : jets paraboliques scintillants & vaguelettes
  if (anim.fountain) {
    const fx = Math.floor(seg.worldX + anim.fountain.x);
    const fy = Math.floor(anim.fountain.y);
    const basinW = anim.fountain.basinW || 62;
    const t = animTime;

    for (let i = 0; i < 6; i++) {
      const phase = (t * 22 + i * 11) % (basinW - 10);
      const rx = fx - Math.floor(basinW / 2) + 4 + Math.floor(phase);
      const ry = fy + (i % 2 === 0 ? 0 : 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(224, 247, 250, 0.72)' : 'rgba(128, 222, 234, 0.58)';
      ctx.fillRect(rx, ry, 5 + (i % 3), 1);
    }

    for (let i = 0; i < 4; i++) {
      const p = (t * 2.2 + i * 0.25) % 1;
      const dropY = Math.floor(fy - 14 + p * p * 14);
      const leftX = Math.floor(fx - 3 - p * 20);
      const rightX = Math.floor(fx + 3 + p * 20);
      const midX = fx + (i % 2 === 0 ? -1 : 1);

      ctx.fillStyle = 'rgba(224, 247, 250, 0.85)';
      ctx.fillRect(leftX, dropY, 2, 2);
      ctx.fillRect(rightX, dropY, 2, 2);
      ctx.fillRect(midX, Math.floor(fy - 11 + p * 11), 2, 2);

      if (p > 0.8) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillRect(fx - 23, fy, 4, 1);
        ctx.fillRect(fx + 19, fy, 4, 1);
        ctx.fillRect(fx - 2, fy + 1, 4, 1);
      }
    }
  }

  // 2. Manège / Carrousel : guirlande tournante + lueur chaude animée sur les chevaux
  if (anim.carousel) {
    const cx = Math.floor(seg.worldX + anim.carousel.x);
    const cy = Math.floor(anim.carousel.y);
    const halfW = Math.floor((anim.carousel.width || 86) / 2);
    const deckY = Math.floor(anim.carousel.deckY || 216);
    const t = animTime;

    const glowAlpha = 0.08 + Math.sin(t * 4.2) * 0.03;
    ctx.fillStyle = `rgba(255, 214, 120, ${glowAlpha.toFixed(3)})`;
    ctx.fillRect(cx - halfW + 4, cy + 4, halfW * 2 - 8, 28);

    const bulbCount = 11;
    for (let i = 0; i < bulbCount; i++) {
      const ratio = i / (bulbCount - 1);
      const bx = Math.floor(cx - halfW + 3 + ratio * (halfW * 2 - 6));
      const lit = Math.floor(t * 6 + i) % 3 !== 0;
      ctx.fillStyle = lit ? '#fff59d' : '#ffab40';
      ctx.fillRect(bx, cy + 2, 2, 2);
      if (lit) {
        ctx.fillStyle = 'rgba(255, 245, 157, 0.45)';
        ctx.fillRect(bx - 1, cy + 1, 4, 4);
      }
    }

    for (let h = 0; h < 4; h++) {
      const angle = t * 1.45 + (h * Math.PI) / 2;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      if (cosA < -0.15) continue;
      const hx = Math.floor(cx + sinA * (halfW - 14));
      const bob = Math.floor(Math.sin(t * 4.5 + h * 1.7) * 2);
      const hy = deckY + bob;

      ctx.fillStyle = 'rgba(255, 224, 130, 0.7)';
      ctx.fillRect(hx, cy + 5, 1, 18);
      ctx.fillStyle = h % 2 === 0 ? '#fff3e0' : '#ffd54f';
      ctx.fillRect(hx - 3, hy - 3, 6, 4);
      ctx.fillStyle = '#c62828';
      ctx.fillRect(hx - 1, hy - 2, 2, 2);
    }
  }
  ctx.restore();
}

/**
 * Dessine la Roue/Horloge céleste de Mulhouse au sommet (97 m) derrière la pointe de la flèche.
 */
function renderCelestialTimeWheel(ctx, x0, t, alpha = 1) {
  if (alpha <= 0.01) return;
  const clockX = x0 + 240;
  const clockY = 86;
  const clockR = 64;

  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.translate(clockX, clockY);

  // Halo astral doré
  ctx.fillStyle = 'rgba(255, 202, 40, 0.10)';
  ctx.beginPath();
  ctx.arc(0, 0, clockR + 14, 0, Math.PI * 2);
  ctx.fill();

  // Anneaux extérieurs
  ctx.strokeStyle = 'rgba(255, 213, 79, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, clockR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 171, 64, 0.30)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, clockR - 12, 0, Math.PI * 2);
  ctx.stroke();

  // 8 aubes de la Roue de Mulhouse tournant lentement
  ctx.save();
  ctx.rotate(t * 0.15);
  ctx.strokeStyle = 'rgba(255, 202, 40, 0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
    ctx.lineTo(Math.cos(a) * clockR, Math.sin(a) * clockR);
    ctx.stroke();
  }
  ctx.restore();

  // 12 repères horaires pixelisés
  ctx.fillStyle = 'rgba(255, 245, 157, 0.62)';
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.fillRect(
      Math.floor(Math.cos(a) * (clockR - 6)) - 1,
      Math.floor(Math.sin(a) * (clockR - 6)) - 1,
      3,
      3
    );
  }

  // Aiguilles du Temps
  ctx.strokeStyle = 'rgba(255, 245, 157, 0.64)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(t * 0.35 - 1.2) * 42, Math.sin(t * 0.35 - 1.2) * 42);
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(-t * 0.12 - 2.3) * 26, Math.sin(-t * 0.12 - 2.3) * 26);
  ctx.stroke();
  ctx.restore();
}

/**
 * Rendu continu du décor vertical du Temple Saint-Étienne (décollage TAB-11 -> tour 480x853 -> sommet 97 m).
 * Remplace toute coupure horizontale par une vraie montée verticale continue au-dessus de TAB-11 (x = 4800).
 */
export function renderTempleAscentBackdrop(ctx, segX, finale, assets, camera = null) {
  const x0 = Math.floor(segX);
  const w = VIEW_W;
  const h = VIEW_H;
  const t = finale.animTime || 0;

  // Couvre tout le champ visible réel (écrans mobiles larges 19.5:9 / 20:9 / 21:9 + marges screen-shake)
  const visW = camera?.getVisibleWidth ? camera.getVisibleWidth() : VIEW_W;
  const visH = camera?.getVisibleHeight ? camera.getVisibleHeight() : VIEW_H;
  const camLeft = camera ? Math.floor(camera.x) : x0;
  const camTop = camera ? Math.floor(camera.y) : 0;
  const overscan = 24;
  const clipLeft = Math.min(x0, camLeft) - overscan;
  const clipRight = Math.max(x0 + w, camLeft + Math.ceil(visW)) + overscan;
  const clipTop = Math.min(0, camTop) - overscan;
  const clipBottom = Math.max(h, camTop + Math.ceil(visH)) + overscan;
  const clipW = clipRight - clipLeft;
  const clipH = clipBottom - clipTop;

  // 5 étages modulaires en pixel art 1:1 natif (480x638 chacun, 480x3190 total, 0 % d'étirement !)
  const stageKeys = finale.cfg?.ascentBobTimeBoss?.towerStages || [
    'temple_ascent_stage_1',
    'temple_ascent_stage_2',
    'temple_ascent_stage_3',
    'temple_ascent_stage_4',
    'temple_ascent_stage_5',
  ];
  // Ordre du haut (Étage 5 sommet) vers le bas (Étage 1 portails) pour le calcul des coordonnées Y
  const orderedImgs = [];
  for (let i = stageKeys.length - 1; i >= 0; i--) {
    const im = assets.get(stageKeys[i]);
    if (im && im.naturalWidth > 0) orderedImgs.push(im);
  }

  // Fallback si jamais un test mock ne fournit que l'ancien sprite unique
  if (orderedImgs.length === 0) {
    const fallback = assets.get(finale.cfg?.ascentBobTimeBoss?.towerSprite || 'temple_ascent_tower');
    if (fallback) orderedImgs.push(fallback);
  }

  let totalTowerH = 0;
  const stageLayout = orderedImgs.map((img) => {
    const entry = { img, offsetY: totalTowerH, h: img.height };
    totalTowerH += img.height;
    return entry;
  });
  if (totalTowerH <= 0) totalTowerH = 3190;

  // Dessine une image 480px en 1:1 + prolonge sans couture ses bords gauche/droit en miroir si le viewport dépasse 480px (mobile large / shake)
  const drawWithSeamlessMargins = (img, dy, dh) => {
    ctx.drawImage(img, x0, dy, w, dh);
    const srcW = img.naturalWidth || img.width || w;
    const srcH = img.naturalHeight || img.height || dh;

    // Prolongation sans couture à droite (x0 + 480 -> clipRight, bande ciel/marge <= 44 px sans jamais dupliquer la tour)
    const needR = Math.ceil(clipRight - (x0 + w));
    if (needR > 0 && srcW >= 48) {
      const sliceSrc = Math.min(44, Math.floor(srcW * 0.1));
      let drawn = 0;
      let flip = true;
      while (drawn < needR) {
        const chunk = Math.min(sliceSrc, needR - drawn);
        const destX = x0 + w + drawn;
        ctx.save();
        if (flip) {
          ctx.translate(destX, dy);
          ctx.scale(-1, 1);
          ctx.drawImage(img, srcW - chunk, 0, chunk, srcH, -chunk, 0, chunk, dh);
        } else {
          ctx.drawImage(img, srcW - sliceSrc, 0, chunk, srcH, destX, dy, chunk, dh);
        }
        ctx.restore();
        drawn += chunk;
        flip = !flip;
      }
    }

    // Prolongation sans couture à gauche (clipLeft -> x0, bande ciel/marge <= 44 px)
    const needL = Math.ceil(x0 - clipLeft);
    if (needL > 0 && srcW >= 48) {
      const sliceSrc = Math.min(44, Math.floor(srcW * 0.1));
      let drawn = 0;
      let flip = true;
      while (drawn < needL) {
        const chunk = Math.min(sliceSrc, needL - drawn);
        const destX = x0 - drawn - chunk;
        ctx.save();
        if (flip) {
          ctx.translate(destX + chunk, dy);
          ctx.scale(-1, 1);
          ctx.drawImage(img, 0, 0, chunk, srcH, 0, 0, chunk, dh);
        } else {
          ctx.drawImage(img, sliceSrc - chunk, 0, chunk, srcH, destX, dy, chunk, dh);
        }
        ctx.restore();
        drawn += chunk;
        flip = !flip;
      }
    }
  };

  // Rendu 1:1 strict avec culling vertical (seuls les 1-2 étages visibles dans [clipTop..clipBottom] sont dessinés)
  const drawTower1to1 = (topY) => {
    for (const st of stageLayout) {
      const sy = topY + st.offsetY;
      if (sy + st.h < clipTop - 2 || sy > clipBottom + 2) continue;
      drawWithSeamlessMargins(st.img, sy, st.h);
    }
  };

  const tab11Img = assets.get('TAB-11');
  const tab11Seg = (finale.level?.segments || []).find((s) => s.id === 'TAB-11');

  ctx.save();
  ctx.beginPath();
  ctx.rect(clipLeft, clipTop, clipW, clipH);
  ctx.clip();

  // 1. Décollage (1,05 s) : glissement vertical de TAB-11 + fondu fluide vers les portails 1:1 de l'Étage 1
  if (finale.phase === 'bob_takeoff') {
    const p = Math.max(0, Math.min(1, finale.takeoffProgress || 0));
    const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const shiftY = Math.floor(ease * 30);

    ctx.fillStyle = '#3a2b66';
    ctx.fillRect(clipLeft, clipTop, clipW, clipH);

    if (tab11Img) {
      drawWithSeamlessMargins(tab11Img, shiftY, h);
    }
    if (tab11Seg?.animatedBackdrop) {
      renderTempleAnimatedBackdrop(ctx, tab11Seg, t, shiftY);
    }

    if (stageLayout.length > 0) {
      ctx.save();
      ctx.globalAlpha = ease;
      const startTowerY = h - totalTowerH; // Parvis de l'Étage 1 parfaitement calé sur y = 270
      drawTower1to1(startTowerY);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // 2. Ascension verticale 1:1 Dragon Spirit (0 m -> 97 m), Sommet (Boss) & Redescente continue de la cathédrale (97 m -> 0 m)
  const isDescent = finale.phase === 'bob_dropoff';
  const parvisBlend = isDescent ? Math.max(0, Math.min(1, finale.dropoffParvisBlend || 0)) : 0;
  const prog =
    finale.phase === 'time_boss'
      ? 1
      : isDescent && parvisBlend > 0
      ? 0
      : Math.max(0, Math.min(1, finale.ascentProgress || 0));
  const startTowerY = h - totalTowerH; // -2920 : parvis & triple portail en bas
  // Dans l'Étage 5 (0..638), la croix culmine à y=330 : summitTowerY = -200 place la croix à y=130 (plein ciel au-dessus !)
  const summitTowerY = totalTowerH >= 2000 ? -200 : 112;
  const towerY = Math.floor(startTowerY + (summitTowerY - startTowerY) * prog);

  // Ciel astral de secours couvrant tout le viewport (mobile large + shake)
  const sky = ctx.createLinearGradient(0, clipTop, 0, clipBottom);
  sky.addColorStop(0, '#141027');
  sky.addColorStop(0.55, '#1d153a');
  sky.addColorStop(1, '#3a225c');
  ctx.fillStyle = sky;
  ctx.fillRect(clipLeft, clipTop, clipW, clipH);

  // Tour verticale modulaire 1:1 (5 étages cullés, 0 % d'étirement + marges miroir sans couture)
  drawTower1to1(towerY);

  // Fin de redescente : fondu inverse exact du décollage vers le parvis TAB-11 (fontaine & manège animés) calé sur y = 0
  if (isDescent && parvisBlend > 0.005) {
    const ease = parvisBlend < 0.5
      ? 2 * parvisBlend * parvisBlend
      : 1 - Math.pow(-2 * parvisBlend + 2, 2) / 2;
    const shiftY = Math.floor((1 - ease) * 26);
    ctx.save();
    ctx.globalAlpha = ease;
    if (tab11Img) {
      drawWithSeamlessMargins(tab11Img, shiftY, h);
    }
    if (tab11Seg?.animatedBackdrop) {
      renderTempleAnimatedBackdrop(ctx, tab11Seg, t, shiftY);
    }
    ctx.restore();
  }

  // Lueur chaude respirante sur la Grande Rosace (située vers y=2190 de la tour complète)
  const roseScreenY = towerY + 2190;
  if (roseScreenY > clipTop - 70 && roseScreenY < clipBottom + 70 && parvisBlend < 0.85) {
    const glow = (0.11 + Math.sin(t * 2.6) * 0.04) * (1 - parvisBlend);
    const rg = ctx.createRadialGradient(x0 + 240, roseScreenY, 8, x0 + 240, roseScreenY, 64);
    rg.addColorStop(0, `rgba(255, 224, 130, ${(glow * 1.4).toFixed(3)})`);
    rg.addColorStop(0.55, `rgba(255, 167, 38, ${glow.toFixed(3)})`);
    rg.addColorStop(1, 'rgba(255, 167, 38, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x0 + 170, roseScreenY - 68, 140, 136);
  }

  // Grande Roue / Horloge céleste de Mulhouse apparaissant dans le ciel étoilé au-dessus de la croix (86 m -> 97 m & Boss)
  const wheelAlpha = Math.max(0, Math.min(1, (prog - 0.85) / 0.13));
  if (wheelAlpha > 0.01) {
    renderCelestialTimeWheel(ctx, x0, t, wheelAlpha);
  }

  // Étoiles scintillantes douces sur toute la largeur visible du sommet
  const starAlpha = Math.max(0, Math.min(1, (prog - 0.82) / 0.14));
  if (starAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = starAlpha;
    const starScrollY = finale.phase === 'time_boss' ? Math.floor(t * 16) : 0;
    const starSpanW = Math.max(w, Math.ceil(clipW));
    for (let i = 0; i < 28; i++) {
      const sx = clipLeft + ((i * 71 + 17) % Math.max(20, starSpanW - 8)) + 4;
      const sy = (((i * 37 + 9) + starScrollY) % 150) + Math.min(4, clipTop + 8);
      const blink = Math.sin(t * 3.2 + i * 1.3) > 0.25;
      if (!blink) continue;
      ctx.fillStyle = '#fff59d';
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.restore();
  }

  // Parallaxe atmosphérique : bancs de nuages crépusculaires en scrolling vertical continu sur toute la largeur
  const isVerticalScroll = finale.phase === 'bob_ascent' || finale.phase === 'time_boss' || (isDescent && parvisBlend < 0.7);
  const cloudAlpha = Math.max(0, Math.min(1, (prog - 0.28) / 0.28)) * (1 - parvisBlend);
  if (cloudAlpha > 0.01) {
    ctx.save();
    const cloudSpeed = finale.phase === 'time_boss' ? 62 : isDescent ? 76 : 48;
    const spanY = h + 60;
    const rawCloudY = isVerticalScroll ? Math.floor(t * cloudSpeed) % spanY : 0;
    const cloudScrollY = isDescent ? (spanY - rawCloudY) % spanY : rawCloudY;
    const drift1 = Math.floor(t * 14) % w;
    ctx.globalAlpha = cloudAlpha * 0.24;
    ctx.fillStyle = prog > 0.72 ? '#f7b292' : '#ffd0a6';
    for (let rep = -1; rep <= 2; rep++) {
      const ox = x0 + rep * w - drift1;
      const cyA = isVerticalScroll ? ((cloudScrollY + 40) % spanY) - 30 : 182;
      const cyB = isVerticalScroll ? ((cloudScrollY + 175) % spanY) - 30 : 216;
      ctx.fillRect(ox + 10, cyA, 112, 7);
      ctx.fillRect(ox + 28, cyA - 4, 66, 4);
      ctx.fillRect(ox + 328, cyB, 126, 8);
      ctx.fillRect(ox + 354, cyB - 5, 72, 5);
    }
    if (prog > 0.72) {
      const rawFast = isVerticalScroll ? Math.floor(t * 92) % spanY : 0;
      const fastCloudY = isDescent ? (spanY - rawFast) % spanY : rawFast;
      ctx.globalAlpha = Math.min(1, (prog - 0.72) / 0.24) * 0.20 * (1 - parvisBlend);
      ctx.fillStyle = '#ffe0b2';
      const cyC = isVerticalScroll ? ((fastCloudY + 10) % spanY) - 30 : 242;
      const cyD = isVerticalScroll ? ((fastCloudY + 145) % spanY) - 30 : 246;
      ctx.fillRect(clipLeft + 8, cyC, 118, 8);
      ctx.fillRect(clipRight - 134, cyD, 118, 9);
    }
    ctx.restore();
  }

  // Filets d'air verticaux continus sur les bords réels de l'écran (gauche & droite)
  if (isVerticalScroll) {
    ctx.strokeStyle =
      finale.phase === 'time_boss'
        ? 'rgba(255, 236, 179, 0.28)'
        : isDescent
        ? `rgba(255, 236, 179, ${(0.20 * (1 - parvisBlend)).toFixed(3)})`
        : 'rgba(255, 236, 179, 0.24)';
    ctx.lineWidth = 1;
    const windSpeed = finale.phase === 'time_boss' ? 245 : isDescent ? 165 : 220;
    const windSpan = h + 40;
    for (let i = 0; i < 12; i++) {
      const wx =
        i % 2 === 0
          ? Math.max(clipLeft, camLeft) + 10 + (i * 11) % 52
          : Math.min(clipRight, camLeft + Math.ceil(visW)) - 64 + (i * 13) % 52;
      const rawY = Math.floor((t * windSpeed + i * 53) % windSpan);
      const ly = (isDescent ? windSpan - rawY : rawY) - 20;
      ctx.beginPath();
      ctx.moveTo(wx, ly);
      ctx.lineTo(wx, ly + 16);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Compatibilité héritée si appelé directement.
 */
export function renderTimeSceneBackdrop(ctx, seg, animTime, ascentProgress = 1) {
  renderTempleAscentBackdrop(
    ctx,
    seg.worldX || 4800,
    { phase: 'time_boss', animTime, ascentProgress, cfg: null, level: null },
    { get: () => null }
  );
}

export class FinaleAct1AController {
  constructor(level) {
    this.level = level;
    this.cfg = level.finaleSequence || null;
    this.reset();
  }

  reset() {
    // 'street' | 'hdv_anchor' | 'temple_crossing' | 'temple_panorama' | 'bob_takeoff' | 'bob_ascent' | 'time_boss' | 'bob_dropoff' | 'grand_rue_crossing' | 'meio_finale'
    this.phase = 'street';
    this.cityMode = 'CITY_HORIZONTAL';
    this.animTime = 0;
    this.hdvEntered = false;
    this.templeThresholdCrossed = false;
    this.panoramaTriggered = false;
    this.panoramaTimer = 0;
    this.panoramaGrace = 0;
    this.ascentTriggered = false;
    this.takeoffTimer = 0;
    this.takeoffProgress = 0;
    this.ascentElapsed = 0;
    this.ascentProgress = 0;
    this.altitudeMeters = 0;
    this.spawnedWaves = new Set();
    this.ascentStart = { x: 0, y: 0, camX: 0 };
    this.timeBossSpawned = false;
    this.dropoffTimer = 0;
    this.dropoffStart = { x: 4915, y: 72 };
    this.dropoffSubPhase = 'idle';
    this.dropoffVerticalActive = false;
    this.dropoffParvisBlend = 0;
    this.dropoffSeamMistAlpha = 0;
    this.dropoffGrace = 0;
    this.dropoffTouchdownDone = false;
    this.dropoffCatLanded = false;
    this.dropoffTakeoffStarted = false;
    this.dropoffSparkTimer = 0;
    this.grandRuePopulated = false;
    this.bibliothequeModalShown = false;
    this.meio = new MeioEntranceController(this.cfg?.meioLibraryFinale || {});
    this.debugToast = { text: '', timer: 0 };
  }

  /** Indique si la phase bloque temporairement le contrôle joueur */
  isBlockingGameplay() {
    return (
      this.phase === 'temple_panorama' ||
      this.phase === 'bob_takeoff' ||
      this.phase === 'bob_dropoff' ||
      this.phase === 'meio_finale'
    );
  }

  isVerticalBackdropActive() {
    return (
      this.phase === 'bob_takeoff' ||
      this.phase === 'bob_ascent' ||
      this.phase === 'time_boss' ||
      (this.phase === 'bob_dropoff' && this.dropoffVerticalActive)
    );
  }

  showDebugToast(text) {
    this.debugToast.text = text;
    this.debugToast.timer = 2.8;
  }

  /**
   * Met à jour les phases continues de la séquence de fin (Hôtel de Ville -> Temple -> Ascension -> Boss -> Dépose Bob -> Grand'Rue -> Meio).
   */
  update(dt, game) {
    this.animTime += dt;
    if (this.debugToast.timer > 0) {
      this.debugToast.timer = Math.max(0, this.debugToast.timer - dt);
    }
    if (!this.cfg) return false;

    const hdv = this.cfg.anchorHotelDeVille;
    const temple = this.cfg.transitionTemple;
    const bobCfg = this.cfg.ascentBobTimeBoss;
    const dropCfg = this.cfg.bobDropOff;
    const meioCfg = this.cfg.meioLibraryFinale;
    const focus = game.bob && game.bob.mounted ? game.bob : game.player;

    // Avant la victoire sur le Boss, borner la caméra à la fin de TAB-11 (5280) pour ne jamais révéler TAB-12 trop tôt
    if (
      this.phase === 'street' ||
      this.phase === 'hdv_anchor' ||
      this.phase === 'temple_crossing' ||
      this.phase === 'temple_panorama'
    ) {
      if (game.camera && game.camera.levelWidth > 5280) {
        game.camera.levelWidth = 5280;
      }
    }

    // --- TEMPS 2 (actif) : Pause panoramique skippable sur TAB-11 (Fontaine & Manège) ---
    if (this.phase === 'temple_panorama') {
      this.panoramaTimer -= dt;
      this.panoramaGrace = Math.max(0, this.panoramaGrace - dt);

      game.camera.x += (temple.lockX - game.camera.x) * Math.min(1, dt * 5.5);
      game.camera.minX = Math.max(game.camera.minX, Math.floor(game.camera.x));

      const skipRequested =
        this.panoramaGrace <= 0 &&
        (game.input.wasConfirmPressed() ||
          game.input.wasAttackPressed() ||
          game.input.wasJumpPressed() ||
          game.input.wasSuperPressed());

      if (this.panoramaTimer <= 0 || skipRequested) {
        this._finishTemplePanorama(game);
      }
      return true;
    }

    // --- TEMPS 3a (actif, ~1.05 s) : Décollage au-dessus du manège & bascule vers la tour verticale ---
    if (this.phase === 'bob_takeoff') {
      const dur = bobCfg.takeoffDuration || 1.05;
      this.takeoffTimer = Math.max(0, this.takeoffTimer - dt);
      const raw = 1 - this.takeoffTimer / dur;
      this.takeoffProgress = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;

      if (game.bob) {
        const targetX = bobCfg.spawnX || bobCfg.lockX + 208;
        const targetY = bobCfg.bobMountY || 182;
        const arcLift = Math.sin(this.takeoffProgress * Math.PI) * 26;
        game.bob.age += dt;
        game.bob.x = this.ascentStart.x + (targetX - this.ascentStart.x) * this.takeoffProgress;
        game.bob.y = this.ascentStart.y + (targetY - this.ascentStart.y) * this.takeoffProgress - arcLift;
        game.bob.verticalMode = this.takeoffProgress >= 0.55;

        game.player.x = game.bob.x + game.bob.w / 2 - game.player.w / 2;
        game.player.y = game.bob.y + 4;
        game.player.vx = 0;
        game.player.vy = 0;
      }

      game.camera.x = this.ascentStart.camX + (bobCfg.lockX - this.ascentStart.camX) * this.takeoffProgress;
      game.camera.minX = Math.max(game.camera.minX, Math.floor(game.camera.x));

      if (Math.random() < 0.5 && game.bob) {
        game.particles.spawnHitSparks(
          game.bob.x + game.bob.w / 2,
          game.bob.y + game.bob.h,
          Math.random() > 0.4 ? '#ffca28' : '#ff7043',
          2
        );
      }

      if (this.takeoffTimer <= 0) {
        this._beginPlayableAscent(game);
      }
      return true;
    }

    // --- TEMPS 3b (ACTIF & JOUABLE) : Ascension verticale Dragon Spirit (0 m -> 97 m) ---
    if (this.phase === 'bob_ascent') {
      const dur = bobCfg.ascentDuration || 18.0;
      const maxAlt = bobCfg.altitudeMaxMeters || 97;
      this.ascentElapsed += dt;
      this.ascentProgress = Math.min(1, this.ascentElapsed / dur);
      this.altitudeMeters = Math.min(maxAlt, Math.round(this.ascentProgress * maxAlt));

      // Verrouillage strict sur la tour du Temple (x = 4800..5280)
      if (!game.camera.locked || game.camera.lockX !== bobCfg.lockX) {
        game.camera.lockAt(bobCfg.lockX);
      }

      const waves = bobCfg.verticalWaves || [];
      for (let i = 0; i < waves.length; i++) {
        const wv = waves[i];
        if (!this.spawnedWaves.has(i) && this.ascentProgress >= wv.progress) {
          this.spawnedWaves.add(i);
          this._spawnVerticalWave(wv, bobCfg.lockX, game);
        }
      }

      if (this.ascentProgress >= 1) {
        this._arriveAtTimeBoss(game);
      }
      return false;
    }

    // --- TEMPS 4 (ACTIF) : Sommet 97 m — Boss Amiral Ciboulo ---
    if (this.phase === 'time_boss') {
      if (game.boss && game.boss.alive && !game.boss.dying) {
        this.bossOrbTimer = (this.bossOrbTimer ?? 11.5) - dt;
        if (this.bossOrbTimer <= 0) {
          this.bossOrbTimer = 14.5;
          const cycle = ['laser_orb', 'homing_orb', 'fire_orb', 'chaos_orb'];
          const orbType = cycle[(this.bossOrbIndex || 0) % cycle.length];
          this.bossOrbIndex = (this.bossOrbIndex || 0) + 1;
          const lockX = bobCfg.lockX || 4800;
          const dropX = lockX + 70 + Math.floor(Math.random() * (VIEW_W - 140));
          game.collectibles.push(new Collectible(dropX, -14, orbType));
        }
      }
      return false;
    }

    // --- TEMPS 5 (ACTIF, ~9.0 s, skippable) : Redescente continue des 5 étages de la cathédrale -> TAB-11 -> TAB-12 -> dépose délicate ---
    if (this.phase === 'bob_dropoff' && dropCfg) {
      this.dropoffTimer += dt;
      this.dropoffSparkTimer += dt;
      if (this.dropoffGrace > 0) {
        this.dropoffGrace = Math.max(0, this.dropoffGrace - dt);
      }

      // Skip clavier propre (Entrée / Espace) après un court délai de grâce
      const jp = game.input?.justPressed;
      if (this.dropoffGrace <= 0 && jp && (jp.has('Enter') || jp.has('Space'))) {
        this.skipBobDropOff(game);
        return true;
      }

      const t = this.dropoffTimer;
      const templeX = dropCfg.templeX ?? (bobCfg?.lockX || 4800);
      const worldX = dropCfg.worldX ?? 5280;
      const groundY = this.level.groundY || 236;
      const bobH = game.bob ? game.bob.h : 46;
      const targetBobX = dropCfg.dropTargetX || 5366;
      const targetBobY = groundY - bobH;
      const hoverX = targetBobX - 18;
      const hoverY = targetBobY - 34;
      const catLandX = dropCfg.catLandX || 5414;
      const catGroundY = groundY - game.player.h;

      const tTowerEnd = dropCfg.towerDescentDuration || 4.6;
      const tParvisStart = Math.max(0.5, tTowerEnd - 0.75);
      const tGlideEnd = tTowerEnd + (dropCfg.horizontalGlideDuration || 2.0);
      const tTouchdownEnd = tGlideEnd + 0.85;
      const tCatTouch = tTouchdownEnd + 0.60;
      const tStepOffEnd = tTouchdownEnd + 0.85;
      const dur = Math.max(tStepOffEnd + 0.70, dropCfg.descendDuration || 9.0);

      const smoothstep = (v) => {
        const c = Math.max(0, Math.min(1, v));
        return c * c * (3 - 2 * c);
      };

      const parvisExitX = templeX + 290;
      const parvisExitY = 128;

      let catOnGround = false;
      let catVy = 0;

      if (t < tTowerEnd) {
        // 1. Redescente verticale continue des 5 étages de la cathédrale (97 m -> parvis TAB-11)
        this.dropoffVerticalActive = true;
        this.dropoffSeamMistAlpha = 0;
        this.level.title = 'DESCENTE DU TEMPLE SAINT-ÉTIENNE';

        if (t < tParvisStart) {
          this.dropoffSubPhase = 'tower_descent';
          const towerP = smoothstep(t / tParvisStart);
          this.ascentProgress = Math.max(0, 1 - towerP);
          this.altitudeMeters = Math.round(this.ascentProgress * 97);
          this.dropoffParvisBlend = 0;
        } else {
          this.dropoffSubPhase = 'parvis_blend';
          this.ascentProgress = 0;
          this.altitudeMeters = 0;
          this.dropoffParvisBlend = Math.min(1, (t - tParvisStart) / Math.max(0.01, tTowerEnd - tParvisStart));
        }

        game.camera.levelWidth = this.level.width;
        game.camera.minX = templeX;
        game.camera.x = templeX;
        game.camera.lockAt(templeX);

        // Vol plané latéral en courbes douces gauche <-> droite devant la cathédrale
        const seg1End = tTowerEnd * 0.32;
        const seg2End = tTowerEnd * 0.65;
        let bx = templeX + 115;
        let by = 72;
        let facing = 1;
        if (t < seg1End) {
          const p = smoothstep(t / seg1End);
          bx = templeX + 115 + (320 - 115) * p;
          by = 72 + (96 - 72) * p + Math.sin(p * Math.PI) * 7;
          facing = 1;
        } else if (t < seg2End) {
          const p = smoothstep((t - seg1End) / (seg2End - seg1End));
          bx = templeX + 320 + (110 - 320) * p;
          by = 96 + (116 - 96) * p + Math.sin(p * Math.PI) * 8;
          facing = -1;
        } else {
          const p = smoothstep((t - seg2End) / (tTowerEnd - seg2End));
          bx = templeX + 110 + (290 - 110) * p;
          by = 116 + (parvisExitY - 116) * p + Math.sin(p * Math.PI) * 6;
          facing = 1;
        }

        if (game.bob) {
          game.bob.age += dt;
          game.bob.mounted = true;
          game.bob.droppingOff = false;
          game.bob.leaving = false;
          game.bob.verticalMode = false;
          game.bob.hoverScale = 1;
          game.bob.facing = facing;
          game.bob.x = bx;
          game.bob.y = by;

          game.player.x = game.bob.x + game.bob.w / 2 - game.player.w / 2;
          game.player.y = game.bob.y + 4;
          game.player.vx = 0;
          game.player.vy = 0;
          game.player.facing = facing;

          if (this.dropoffSparkTimer >= 0.14) {
            this.dropoffSparkTimer = 0;
            const tailX = facing >= 0 ? game.bob.x + 8 : game.bob.x + game.bob.w - 8;
            game.particles?.spawnHitSparks?.(tailX, game.bob.y + 22, '#ffe082', 2);
          }
        }
      } else if (t < tGlideEnd) {
        // 2. Vol latéral continu de TAB-11 (parvis du Temple) vers TAB-12 (Place Guillaume Tell) + brume crépusculaire au raccord
        this.dropoffSubPhase = 'horizontal_glide';
        this.dropoffVerticalActive = false;
        this.dropoffParvisBlend = 1;
        this.ascentProgress = 0;
        this.altitudeMeters = 0;

        const p = Math.min(1, (t - tTowerEnd) / Math.max(0.01, tGlideEnd - tTowerEnd));
        const ease = smoothstep(p);
        this.dropoffSeamMistAlpha = Math.sin(p * Math.PI);

        const camX = Math.floor(templeX + (worldX - templeX) * ease);
        game.camera.levelWidth = this.level.width;
        game.camera.minX = camX;
        game.camera.x = camX;
        game.camera.lockAt(camX);

        this.level.title =
          p < 0.48
            ? 'PLACE DE LA RÉUNION — VOL VERS LA VILLE'
            : 'PLACE GUILLAUME TELL — DÉPOSE PAR BOB';

        if (game.bob) {
          game.bob.age += dt;
          game.bob.mounted = true;
          game.bob.droppingOff = false;
          game.bob.leaving = false;
          game.bob.verticalMode = false;
          game.bob.hoverScale = 1;
          game.bob.facing = 1;
          game.bob.x = parvisExitX + (hoverX - parvisExitX) * ease;
          game.bob.y = parvisExitY + (hoverY - parvisExitY) * ease - Math.sin(p * Math.PI) * 12;

          game.player.x = game.bob.x + game.bob.w / 2 - game.player.w / 2;
          game.player.y = game.bob.y + 4;
          game.player.vx = 0;
          game.player.vy = 0;
          game.player.facing = 1;

          if (this.dropoffSparkTimer >= 0.14) {
            this.dropoffSparkTimer = 0;
            game.particles?.spawnHitSparks?.(game.bob.x + 8, game.bob.y + 22, '#ffe082', 2);
          }
        }
      } else if (t < tTouchdownEnd) {
        // 3a. Descente ralentie & poser tout en douceur sur Place Guillaume Tell (TAB-12)
        this.dropoffSubPhase = 'touchdown';
        this.dropoffVerticalActive = false;
        this.dropoffSeamMistAlpha = 0;
        this.level.title = 'PLACE GUILLAUME TELL — DÉPOSE PAR BOB';

        game.camera.levelWidth = this.level.width;
        game.camera.minX = worldX;
        game.camera.x = worldX;
        game.camera.lockAt(worldX);

        const p = Math.min(1, (t - tGlideEnd) / Math.max(0.01, tTouchdownEnd - tGlideEnd));
        const smooth = smoothstep(p);
        if (game.bob) {
          game.bob.age += dt;
          game.bob.mounted = true;
          game.bob.droppingOff = false;
          game.bob.leaving = false;
          game.bob.verticalMode = false;
          game.bob.hoverScale = Math.max(0, 1 - smooth);
          game.bob.facing = 1;
          game.bob.x = hoverX + (targetBobX - hoverX) * smooth;
          game.bob.y = hoverY + (targetBobY - hoverY) * smooth;

          game.player.x = game.bob.x + game.bob.w / 2 - game.player.w / 2;
          game.player.y = game.bob.y + 4;
          game.player.vx = 0;
          game.player.vy = 0;
          game.player.facing = 1;
        }
      } else if (t < tStepOffEnd) {
        // 3b. Bob se pose calmement et le chat descend délicatement en petit arc jusqu'au sol pavé
        this.dropoffSubPhase = 'step_off';
        this.dropoffVerticalActive = false;
        this.dropoffSeamMistAlpha = 0;

        if (!this.dropoffTouchdownDone) {
          this.dropoffTouchdownDone = true;
          game.particles?.spawnLandingDust?.(targetBobX + (game.bob ? game.bob.w / 2 : 34), groundY, 5);
        }
        if (game.bob) {
          game.bob.age += dt;
          game.bob.mounted = false;
          game.bob.droppingOff = true;
          game.bob.leaving = false;
          game.bob.verticalMode = false;
          game.bob.hoverScale = 0;
          game.bob.facing = 1;
          game.bob.x = targetBobX;
          game.bob.y = targetBobY;
        }

        const catStartX = targetBobX + (game.bob ? game.bob.w / 2 : 34) - game.player.w / 2 + 4;
        const catStartY = targetBobY + 4;
        if (t < tCatTouch) {
          const hopP = Math.min(1, (t - tTouchdownEnd) / Math.max(0.01, tCatTouch - tTouchdownEnd));
          const easeX = smoothstep(hopP);
          const hopArc = -Math.sin(hopP * Math.PI) * 11;
          game.player.x = catStartX + (catLandX - catStartX) * easeX;
          game.player.y = catStartY + (catGroundY - catStartY) * hopP + hopArc;
          game.player.vx = 0;
          game.player.vy = 0;
          game.player.onGround = false;
          game.player.facing = 1;
          catOnGround = false;
          catVy = hopP < 0.45 ? -40 : 40;
        } else {
          if (!this.dropoffCatLanded) {
            this.dropoffCatLanded = true;
            game.particles?.spawnLandingDust?.(catLandX + game.player.w / 2, groundY, 6);
            game.particles?.spawnFloatingText?.(
              catLandX + game.player.w / 2,
              catGroundY - 12,
              'MERCI BOB !',
              '#ffe082'
            );
            game.audio?.playPickup?.();
          }
          game.player.x = catLandX;
          game.player.y = catGroundY;
          game.player.vx = 0;
          game.player.vy = 0;
          game.player.onGround = true;
          game.player.facing = -1;
          catOnGround = true;
        }
      } else {
        // 4. Bob redéploie ses ailes et s'envole gracieusement vers le ciel crépusculaire
        this.dropoffSubPhase = 'takeoff';
        this.dropoffVerticalActive = false;
        this.dropoffSeamMistAlpha = 0;
        if (!this.dropoffCatLanded) {
          this.dropoffCatLanded = true;
        }
        if (!this.dropoffTakeoffStarted && game.bob) {
          this.dropoffTakeoffStarted = true;
          game.bob.mounted = false;
          game.bob.droppingOff = false;
          game.bob.leaving = true;
          game.bob.leaveElapsed = 0;
          game.bob.hoverScale = 1;
          game.bob.facing = 1;
          game.particles?.spawnLandingDust?.(game.bob.x + game.bob.w / 2, groundY, 6);
          game.particles?.spawnHitSparks?.(game.bob.x + game.bob.w / 2, game.bob.y + 24, '#ffca28', 6);
        }
        if (game.bob) {
          game.bob.updateParked(dt, game);
          if (this.dropoffSparkTimer >= 0.14) {
            this.dropoffSparkTimer = 0;
            game.particles?.spawnHitSparks?.(game.bob.x + 14, game.bob.y + 26, '#ffca28', 2);
          }
        }
        game.player.x = catLandX;
        game.player.y = catGroundY;
        game.player.vx = 0;
        game.player.vy = 0;
        game.player.onGround = true;
        game.player.facing = t < dur - 0.25 ? -1 : 1;
        catOnGround = true;
      }

      if (game.player?.animator?.update) {
        const cfg = game.player.getActiveConfig?.();
        game.player.animator.update(
          dt,
          { catId: cfg?.id || 'skunk', onGround: catOnGround, vx: 0, vy: catVy },
          game.assets
        );
      }

      if (t >= dur) {
        this._completeBobDropOff(game);
      }
      return true;
    }

    // --- TEMPS 6 (JOUABLE, CITY_HORIZONTAL) : Place Guillaume Tell -> Rue Alfred Engel -> Grand'Rue -> Bibliothèque ---
    if (this.phase === 'grand_rue_crossing') {
      const px = game.player.x;
      if (px < 5760) {
        this.level.title = 'PLACE GUILLAUME TELL';
      } else if (px < 7200) {
        this.level.title = '9 RUE ALFRED ENGEL — SQUARE';
      } else if (px < 7680) {
        this.level.title = "18 GRAND'RUE — CHAPELLE";
      } else {
        this.level.title = "BIBLIOTHÈQUE GRAND'RUE";
      }

      if (px >= 7708 && !this.bibliothequeModalShown) {
        this.bibliothequeModalShown = true;
        if (game.openPoePatrimoineModal?.('bibliotheque')) {
          return true;
        }
      }

      if (meioCfg && px >= meioCfg.triggerX) {
        this.phase = 'meio_finale';
        this.meio.start(game);
        return true;
      }
      return false;
    }

    // --- Mode debug Poe seul (reste libre sur Bibliothèque Grand'Rue sans déclencher le Temple) ---
    if (this.phase === 'poe_debug') {
      return false;
    }

    // --- TEMPS 7 (SCÈNE LONGUE MEIO -> BOOK_DIVE -> LORE_STAGE) ---
    if (this.phase === 'meio_finale') {
      return this.meio.update(dt, game);
    }

    // --- Détection TEMPS 1 : Ancrage Hôtel de Ville & Place de la Réunion (TAB-10, sans le Temple) ---
    if (!this.hdvEntered && focus.x >= hdv.triggerX) {
      this.hdvEntered = true;
      this.phase = 'hdv_anchor';
      this.level.title = 'PLACE DE LA RÉUNION — HÔTEL DE VILLE';
      game.unlockPatrimoine('hotel_de_ville');
      game.flashInfo.setUrgentMessage("PLACE DE LA RÉUNION : PROTÉGEZ L'HÔTEL DE VILLE !");
      game.openPoePatrimoineModal?.('hotel_de_ville');
    }

    // --- Détection TEMPS 2a : Franchissement vers TAB-11 (Fontaine & Manège) ---
    if (!this.templeThresholdCrossed && !game.activeArena && focus.x >= temple.thresholdX) {
      this.templeThresholdCrossed = true;
      this.phase = 'temple_crossing';
      this.level.title = 'PLACE DE LA RÉUNION — VERS LE TEMPLE';
      game.unlockPatrimoine('fontaine_hallebardier');
      game.flashInfo.setUrgentMessage(
        'TRAVERSÉE VERS LE TEMPLE SAINT-ÉTIENNE : FONTAINE DU HALLEBARDIER & MANÈGE !'
      );
    }

    // --- Détection TEMPS 2b : Pause panoramique skippable sur TAB-11 ---
    if (
      this.templeThresholdCrossed &&
      !this.panoramaTriggered &&
      !game.activeArena &&
      focus.x >= temple.panoramicTriggerX
    ) {
      this._startTemplePanorama(game);
      return true;
    }

    // --- Détection TEMPS 3 : Montée sur Bob au pied du Temple -> Décollage vertical ! ---
    if (
      !this.ascentTriggered &&
      !game.activeArena &&
      (focus.x >= bobCfg.ascentTriggerX ||
        (game.bob && game.bob.mounted && game.bob.x >= temple.lockX + 60))
    ) {
      this.startBobAscent(game);
      return true;
    }

    return false;
  }

  _startTemplePanorama(game) {
    const temple = this.cfg.transitionTemple;
    this.panoramaTriggered = true;
    this.phase = 'temple_panorama';
    this.panoramaTimer = temple.pauseDuration || 2.8;
    this.panoramaGrace = 0.25;
    game.unlockPatrimoine('temple_saint_etienne');
    game.audio.playGo();
    game.flashInfo.setUrgentMessage(
      'TEMPLE SAINT-ÉTIENNE EN VUE ! REJOIGNEZ BOB POUR L’ASCENSION DE LA FLÈCHE (97 M) !'
    );
    // Intervention patrimoniale RPG 16-bit de Poe devant la Cathédrale / Temple Saint-Étienne
    game.openPoePatrimoineModal?.('cathedrale', {
      onClose: () => {
        if (this.phase === 'temple_panorama') {
          this._finishTemplePanorama(game);
        }
      },
    });
  }

  _finishTemplePanorama(game) {
    this.phase = 'temple_crossing';
    this.panoramaTimer = 0;
    game.audio.playGo();
    game.hud.triggerGoArrow(3.2);
    game.flashInfo.setUrgentMessage(
      'EN AVANT ! MONTEZ SUR BOB AU PIED DU TEMPLE POUR L’ASCENSION !'
    );
  }

  /**
   * Lance le décollage vertical de Bob depuis TAB-11 vers la phase jouable Dragon Spirit (0 m -> 97 m).
   */
  startBobAscent(game) {
    const bobCfg = this.cfg.ascentBobTimeBoss;
    this.ascentTriggered = true;
    this.templeThresholdCrossed = true;
    this.panoramaTriggered = true;
    this.phase = 'bob_takeoff';
    this.takeoffTimer = bobCfg.takeoffDuration || 1.05;
    this.takeoffProgress = 0;
    this.ascentElapsed = 0;
    this.ascentProgress = 0;
    this.altitudeMeters = 0;
    this.spawnedWaves = new Set();

    // Nettoie les éventuels ennemis/caisses de rue avant de s'élever
    game.enemies = [];
    game.enemyProjectiles = [];
    game.destructibles = [];
    game.collectibles = [];

    if (!game.bob) {
      game.bob = new BobMount(bobCfg.ascentTriggerX - 15, this.level.groundY - 46);
    }
    if (!game.bob.mounted) {
      game.bob.x = Math.max(game.player.x - 10, bobCfg.ascentTriggerX - 24);
      game.bob.y = Math.min(game.player.y - 8, this.level.groundY - game.bob.h);
      game.bob.mount(game.player, game);
    }
    game.bob.verticalMode = false;
    game.bob.fireLevel = 1;

    this.ascentStart = {
      x: game.bob.x,
      y: game.bob.y,
      camX: game.camera.x,
    };

    game.camera.lockAt(bobCfg.lockX);
    game.camera.shake(2.8, 0.34);
    game.loop.triggerHitStop(0.04);
    game.particles.spawnShockwave(
      game.bob.x + game.bob.w / 2,
      game.bob.y + game.bob.h / 2,
      '#ffca28',
      68
    );
    game.flashInfo.setUrgentMessage(
      'ENVOL SUR BOB ! ASCENSION VERTICALE DU TEMPLE SAINT-ÉTIENNE (97 M) !'
    );
  }

  _beginPlayableAscent(game) {
    const bobCfg = this.cfg.ascentBobTimeBoss;
    this.phase = 'bob_ascent';
    this.takeoffProgress = 1;
    this.ascentElapsed = 0;
    this.ascentProgress = 0;
    this.altitudeMeters = 0;
    this.level.title = 'ASCENSION DU TEMPLE SAINT-ÉTIENNE';

    game.camera.lockAt(bobCfg.lockX);
    game.camera.x = bobCfg.lockX;

    if (game.bob) {
      game.bob.verticalMode = true;
      game.bob.fireLevel = Math.max(1, game.bob.fireLevel || 1);
      game.bob.x = bobCfg.spawnX || bobCfg.lockX + 208;
      game.bob.y = bobCfg.bobMountY || 182;
    }

    game.audio.playGo();
    game.particles.spawnBigBanner(
      bobCfg.lockX + VIEW_W / 2,
      92,
      'ASCENSION DU TEMPLE !',
      '#ffca28'
    );
    game.flashInfo.setUrgentMessage(
      'MODE DRAGON SPIRIT : TIREZ [CTRL] • MÉTÉORE [ESPACE] • ATTRAPEZ LES ORBES FEU+ !'
    );
  }

  _spawnVerticalWave(waveCfg, lockX, game) {
    if (waveCfg.label) {
      game.flashInfo.setUrgentMessage(`ASCENSION — ${waveCfg.label} !`);
    }
    for (const sp of waveCfg.enemies || []) {
      const ex = lockX + (sp.offsetX || 240) - 18;
      const ey = sp.y ?? -24;
      const flyer = new Schnouki('volant', ex, ey);
      flyer.verticalAscentMode = true;
      flyer.ascentPattern = sp.pattern || 'v_dive';
      flyer.ascentSpeedY = sp.speedY || 48;
      flyer.ascentAmpX = sp.ampX || 60;
      flyer.ascentPhase = sp.phase || 0;
      flyer.ascentBaseX = ex;
      if (sp.targetOffsetX !== undefined) {
        flyer.ascentTargetX = lockX + sp.targetOffsetX - 18;
      }
      if (sp.drop) {
        flyer.dropOnDeath = sp.drop;
      }
      flyer.fireTimer = 0.85 + Math.random() * 0.6;
      game.enemies.push(flyer);
    }
  }

  _arriveAtTimeBoss(game) {
    if (this.timeBossSpawned) return;
    const bobCfg = this.cfg.ascentBobTimeBoss;
    const lockX = bobCfg.lockX;
    this.timeBossSpawned = true;
    this.phase = 'time_boss';
    this.bossOrbTimer = 11.5;
    this.bossOrbIndex = 0;
    this.ascentProgress = 1;
    this.altitudeMeters = bobCfg.altitudeMaxMeters || 97;
    this.level.title = 'SOMMET DU TEMPLE — SCÈNE DU TEMPS';

    game.camera.lockAt(lockX);
    game.camera.x = lockX;

    // On reste en mode scrolling vertical Dragon Spirit face à Amiral Ciboulo !
    if (game.bob) {
      game.bob.verticalMode = true;
      game.bob.x = Math.max(lockX + 32, Math.min(lockX + VIEW_W - game.bob.w - 32, game.bob.x));
      game.bob.y = Math.max(152, Math.min(198, game.bob.y));
    }

    // Retire les formations d'ascension restantes pour un combat de boss lisible
    game.enemies = [];
    game.enemyProjectiles = [];

    // Escorte légère + Amiral Ciboulo en haut du couloir vertical au-dessus de la flèche
    const waves = bobCfg.aerialWaves || [];
    if (waves[0]) {
      for (const sp of waves[0]) {
        const flyer = new Schnouki(sp.type || 'volant', lockX + sp.offsetX, sp.y);
        flyer.arenaId = 'arena_boss_temps';
        game.enemies.push(flyer);
      }
    }

    const boss = new AmiralCiboulo(lockX, lockX + VIEW_W, this.level.groundY);
    boss.name = bobCfg.bossName || 'AMIRAL CIBOULO — MAÎTRE DU TEMPS';
    boss.isTimeBoss = true;
    boss.y = -70;
    boss.targetY = 30;
    boss.entering = true;
    game.boss = boss;

    const bossArena = this.level.arenas.find((a) => a.isBossArena);
    if (bossArena) {
      bossArena.started = true;
      game.activeArena = bossArena;
    }

    game.audio.playBossAlert();
    game.camera.shake(3.8, 0.32);
    game.loop.triggerHitStop(0.05);
    game.particles.spawnBigBanner(
      lockX + VIEW_W / 2,
      86,
      'SOMMET : AMIRAL CIBOULO !',
      '#ffca28'
    );
    game.flashInfo.setUrgentMessage(
      'SOMMET DE LA FLÈCHE ! COMBAT VERTICAL SUR BOB CONTRE AMIRAL CIBOULO !'
    );
  }

  /**
   * 1. REDESCENTE DE LA CATHÉDRALE & DÉPOSE DU CHAT PAR BOB (juste après la victoire sur Amiral Ciboulo) :
   * Bob redescend en continu les 5 étages du Temple (4800), traverse vers Place Guillaume Tell (5280) et dépose le chat sur floorY.
   */
  startBobDropOff(game) {
    const dropCfg = this.cfg?.bobDropOff || {
      templeX: 4800,
      worldX: 5280,
      minCameraX: 5280,
      dropTargetX: 5366,
      catLandX: 5414,
      towerDescentDuration: 4.6,
      horizontalGlideDuration: 2.0,
      descendDuration: 9.0,
      catInvulnDuration: 1.7,
      cityMode: 'CITY_HORIZONTAL',
    };
    const templeX = dropCfg.templeX ?? (this.cfg?.ascentBobTimeBoss?.lockX || 4800);

    this.hdvEntered = true;
    this.templeThresholdCrossed = true;
    this.panoramaTriggered = true;
    this.ascentTriggered = true;
    this.timeBossSpawned = true;
    this.phase = 'bob_dropoff';
    this.cityMode = dropCfg.cityMode || 'CITY_HORIZONTAL';
    this.ascentProgress = 1;
    this.altitudeMeters = 97;
    this.dropoffTimer = 0;
    this.dropoffStart = { x: templeX + 115, y: 72 };
    this.dropoffSubPhase = 'tower_descent';
    this.dropoffVerticalActive = true;
    this.dropoffParvisBlend = 0;
    this.dropoffSeamMistAlpha = 0;
    this.dropoffGrace = 0.35;
    this.dropoffTouchdownDone = false;
    this.dropoffCatLanded = false;
    this.dropoffTakeoffStarted = false;
    this.dropoffSparkTimer = 0;
    this.level.title = 'DESCENTE DU TEMPLE SAINT-ÉTIENNE';

    // Nettoie le combat aérien du boss
    game.boss = null;
    game.activeArena = null;
    game.enemies = [];
    game.enemyProjectiles = [];
    game.projectiles = [];
    if (game.stormZones) game.stormZones = [];

    // Démarre la caméra au sommet de la tour du Temple (x = 4800, zéro coupure après le boss !)
    game.camera.levelWidth = this.level.width;
    game.camera.unlock();
    game.camera.minX = templeX;
    game.camera.x = templeX;
    game.camera.lockAt(templeX);

    // Conserve le chat actif (Skunk | Poppy | Coco) sur Bob pendant la redescente planée latérale
    if (!game.bob || !game.bob.alive) {
      game.bob = new BobMount(this.dropoffStart.x, this.dropoffStart.y);
    }
    game.bob.alive = true;
    game.bob.mounted = true;
    game.bob.droppingOff = false;
    game.bob.leaving = false;
    game.bob.leaveElapsed = 0;
    game.bob.hoverScale = 1;
    game.bob.verticalMode = false;
    game.bob.facing = 1;
    game.bob.x = this.dropoffStart.x;
    game.bob.y = this.dropoffStart.y;

    game.player.x = game.bob.x + game.bob.w / 2 - game.player.w / 2;
    game.player.y = game.bob.y + 4;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.facing = 1;

    // Peuple le parcours Place Guillaume Tell -> 19 Grand'Rue (rythme arcade sans mur bloquant)
    this._populateGrandRueStretch(game);

    game.flashInfo?.setUrgentMessage?.(
      "FLASH INFO : VICTOIRE ! BOB REDESCEND DE LA CATHÉDRALE VERS PLACE GUILLAUME TELL !"
    );
  }

  /**
   * Permet au joueur de passer proprement la cinématique de redescente (Entrée / Espace / tap).
   */
  skipBobDropOff(game) {
    if (this.phase !== 'bob_dropoff' || this.dropoffGrace > 0) return false;
    const dropCfg = this.cfg?.bobDropOff || {
      worldX: 5280,
      minCameraX: 5280,
      dropTargetX: 5366,
      catLandX: 5414,
      catInvulnDuration: 1.7,
    };
    const groundY = this.level.groundY || 236;
    if (game.bob) {
      game.bob.x = dropCfg.dropTargetX || 5366;
      game.bob.y = groundY - game.bob.h - 14;
      game.bob.droppingOff = false;
      game.bob.mounted = false;
      game.bob.leaving = true;
      game.bob.leaveElapsed = 0;
    }
    this._completeBobDropOff(game);
    return true;
  }

  _completeBobDropOff(game) {
    const dropCfg = this.cfg?.bobDropOff || {
      worldX: 5280,
      minCameraX: 5280,
      catLandX: 5414,
      catInvulnDuration: 1.7,
    };
    const groundY = this.level.groundY || 236;

    this.dropoffVerticalActive = false;
    this.dropoffParvisBlend = 1;
    this.dropoffSeamMistAlpha = 0;
    this.dropoffSubPhase = 'done';
    this.ascentProgress = 0;
    this.altitudeMeters = 0;

    // Assure que Bob poursuit son envol gracieux et que le chat est posé proprement sur floorY
    if (game.bob) {
      game.bob.dismountAndLeave(game.player, groundY, dropCfg.catInvulnDuration || 1.7);
    }
    game.player.x = dropCfg.catLandX || 5414;
    game.player.y = groundY - game.player.h;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.onGround = true;
    game.player.facing = 1;
    game.player.invulnTimer = Math.max(game.player.invulnTimer || 0, dropCfg.catInvulnDuration || 1.7);

    // Retour immédiat en contrôle horizontal (CITY_HORIZONTAL)
    this.phase = 'grand_rue_crossing';
    this.cityMode = 'CITY_HORIZONTAL';
    this.level.title = 'PLACE GUILLAUME TELL';

    game.camera.levelWidth = this.level.width;
    game.camera.unlock();
    game.camera.minX = dropCfg.minCameraX || 5280;
    game.camera.x = dropCfg.worldX || 5280;

    // Transition douce sans choc brutal vers la traversée de la Grand'Rue
    game.audio?.playGo?.();
    game.hud?.triggerGoArrow?.(3.2);
    game.flashInfo?.setUrgentMessage?.(
      "COMBAT AÉRIEN TERMINÉ ! CAP SUR LA BIBLIOTHÈQUE GRAND'RUE !"
    );
  }

  _populateGrandRueStretch(game) {
    const gy = this.level.groundY || 236;
    this.grandRuePopulated = true;

    // Caisses & barils destructibles (rythme arcade de Place Guillaume Tell à 18 Grand'Rue — Chapelle)
    game.destructibles = [
      new DestructibleCrate(5540, gy - 32, 'weapon_bretzel'),
      new ExplosiveBarrel(5980, gy - 28),
      new DestructibleCrate(6390, gy - 32, 'kougelhopf'),
      new DestructibleCrate(6890, gy - 32, 'weapon_laser'),
      new ExplosiveBarrel(7260, gy - 28),
      new DestructibleCrate(7430, gy - 32, 'bretzel'),
      new DestructibleCrate(7580, gy - 32, 'choucroute'),
    ];

    // 10 Schnoukis espacés (même intensité d'action sur TAB-12..TAB-16 juste avant la Bibliothèque)
    game.enemies = [
      new Schnouki('soldat', 5660, gy - 32),
      new Schnouki('kamikaze', 6090, gy - 32),
      new Schnouki('volant', 6260, gy - 112),
      new Schnouki('technicien', 6540, gy - 32),
      new Schnouki('soldat', 6670, gy - 32),
      new Schnouki('lourd', 6980, gy - 40),
      new Schnouki('volant', 7220, gy - 108),
      new Schnouki('kamikaze', 7370, gy - 32),
      new Schnouki('soldat', 7490, gy - 32),
      new Schnouki('technicien', 7605, gy - 32),
    ];
  }

  /**
   * Raccourcis debug directs :
   * - 'hdv'      [7] : Hôtel de Ville & Place de la Réunion (TAB-10)
   * - 'temple'   [8] : Fontaine du Hallebardier & Manège (TAB-11)
   * - 'bob'      [9] : Ascension verticale Dragon Spirit du Temple (0 m -> 97 m)
   * - 'boss'     [0] : Sommet 97 m — Boss Amiral Ciboulo (scrolling vertical)
   * - 'dropoff'  [U/F1] : (a) Dépose du chat par Bob sur Place Guillaume Tell (TAB-12)
   * - 'grandrue' [I/F2] : (b) Traversée Place Guillaume Tell -> Rue Alfred Engel -> Grand'Rue
   * - 'meio'     [O/F3] : (c) Arrivée et Sort d'encre de Meio devant la Bibliothèque Grand'Rue (TAB-18)
   */
  warpToStage(stageId, game) {
    if (!this.cfg) return false;
    const hdv = this.cfg.anchorHotelDeVille;
    const temple = this.cfg.transitionTemple;
    const bobCfg = this.cfg.ascentBobTimeBoss;
    const dropCfg = this.cfg.bobDropOff;
    const grCfg = this.cfg.grandRueCrossing;
    const meioCfg = this.cfg.meioLibraryFinale;

    game.enemies = [];
    game.projectiles = [];
    game.enemyProjectiles = [];
    game.collectibles = [];
    if (game.stormZones) game.stormZones = [];
    game.boss = null;
    game.activeArena = null;
    game.chapterTransition = null;
    game.carnet.open = false;
    this.reset();

    for (const arena of this.level.arenas) {
      arena.started = false;
      arena.cleared = false;
      arena.waveIndex = 0;
    }

    if (stageId === 'hdv') {
      for (const arena of this.level.arenas) {
        if (arena.lockX < hdv.lockX) {
          arena.started = true;
          arena.cleared = true;
        }
      }
      game.camera.levelWidth = 5280;
      game.bob = new BobMount(bobCfg.ascentTriggerX - 15, this.level.groundY - 46);
      game.player.x = hdv.spawnX;
      game.player.y = this.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.facing = 1;

      game.camera.unlock();
      game.camera.minX = hdv.lockX;
      game.camera.x = hdv.lockX;
      game.camera.lockAt(hdv.lockX);

      this.hdvEntered = true;
      this.phase = 'hdv_anchor';
      this.level.title = 'PLACE DE LA RÉUNION — HÔTEL DE VILLE';

      const hdvArena = this.level.arenas.find((a) => a.id === 'arena_hotel_de_ville');
      if (hdvArena) {
        hdvArena.started = true;
        game.activeArena = hdvArena;
        game._spawnArenaWave(hdvArena);
      }
      this.showDebugToast('DEBUG [7] HÔTEL DE VILLE (TAB-10)');
      return true;
    }

    if (stageId === 'temple') {
      for (const arena of this.level.arenas) {
        if (arena.lockX <= hdv.lockX) {
          arena.started = true;
          arena.cleared = true;
        }
      }
      game.camera.levelWidth = 5280;
      game.bob = new BobMount(bobCfg.ascentTriggerX - 15, this.level.groundY - 46);
      game.player.x = temple.spawnX;
      game.player.y = this.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.facing = 1;

      game.camera.unlock();
      game.camera.minX = temple.lockX;
      game.camera.x = temple.lockX;

      this.hdvEntered = true;
      this.templeThresholdCrossed = true;
      this.level.title = 'PLACE DE LA RÉUNION — VERS LE TEMPLE';
      this._startTemplePanorama(game);
      this.showDebugToast('DEBUG [8] FONTAINE & MANÈGE (TAB-11)');
      return true;
    }

    if (stageId === 'bob') {
      for (const arena of this.level.arenas) {
        if (!arena.isBossArena) {
          arena.started = true;
          arena.cleared = true;
        }
      }
      game.camera.levelWidth = 5280;
      game.bob = new BobMount(bobCfg.ascentTriggerX - 15, this.level.groundY - 46);
      game.player.x = bobCfg.ascentTriggerX;
      game.player.y = this.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.facing = 1;

      game.camera.unlock();
      game.camera.minX = bobCfg.lockX;
      game.camera.x = bobCfg.lockX;

      this.hdvEntered = true;
      this.templeThresholdCrossed = true;
      this.panoramaTriggered = true;
      this.startBobAscent(game);
      this.showDebugToast('DEBUG [9] ASCENSION TEMPLE — DRAGON SPIRIT');
      return true;
    }

    if (stageId === 'boss') {
      for (const arena of this.level.arenas) {
        if (!arena.isBossArena) {
          arena.started = true;
          arena.cleared = true;
        }
      }
      game.camera.levelWidth = 5280;
      game.bob = new BobMount(
        bobCfg.spawnX || bobCfg.lockX + 208,
        bobCfg.bobMountY || 182
      );
      game.bob.mount(game.player, game);
      game.bob.verticalMode = true;
      game.bob.fireLevel = 2;
      game.player.x = game.bob.x + game.bob.w / 2 - game.player.w / 2;
      game.player.y = game.bob.y + 4;

      game.camera.unlock();
      game.camera.minX = bobCfg.lockX;
      game.camera.x = bobCfg.lockX;

      this.hdvEntered = true;
      this.templeThresholdCrossed = true;
      this.panoramaTriggered = true;
      this.ascentTriggered = true;
      this._arriveAtTimeBoss(game);
      this.showDebugToast('DEBUG [0] SOMMET — BOSS VERTICAL');
      return true;
    }

    if (stageId === 'dropoff' && dropCfg) {
      for (const arena of this.level.arenas) {
        arena.started = true;
        arena.cleared = true;
      }
      this.startBobDropOff(game);
      this.showDebugToast('DEBUG [U] DÉPOSE PAR BOB — PLACE GUILLAUME TELL');
      return true;
    }

    if (stageId === 'grandrue' && grCfg) {
      for (const arena of this.level.arenas) {
        arena.started = true;
        arena.cleared = true;
      }
      this.hdvEntered = true;
      this.templeThresholdCrossed = true;
      this.panoramaTriggered = true;
      this.ascentTriggered = true;
      this.timeBossSpawned = true;
      this.phase = 'grand_rue_crossing';
      this.cityMode = 'CITY_HORIZONTAL';
      this.level.title = 'PLACE GUILLAUME TELL';

      game.bob = null;
      game.player.x = grCfg.spawnX || 5350;
      game.player.y = this.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.onGround = true;
      game.player.facing = 1;

      game.camera.levelWidth = this.level.width;
      game.camera.unlock();
      game.camera.minX = grCfg.startX || 5280;
      game.camera.x = grCfg.startX || 5280;

      this._populateGrandRueStretch(game);
      game.hud?.triggerGoArrow?.(2.6);
      this.showDebugToast("DEBUG [I] PLACE GUILLAUME TELL → GRAND'RUE");
      return true;
    }

    if (stageId === 'meio' && meioCfg) {
      for (const arena of this.level.arenas) {
        arena.started = true;
        arena.cleared = true;
      }
      this.hdvEntered = true;
      this.templeThresholdCrossed = true;
      this.panoramaTriggered = true;
      this.ascentTriggered = true;
      this.timeBossSpawned = true;
      this.phase = 'meio_finale';
      this.cityMode = 'CITY_HORIZONTAL';

      game.bob = null;
      game.destructibles = [];
      game.player.x = meioCfg.catStandX || 8274;
      game.player.y = this.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.onGround = true;
      game.player.facing = 1;

      game.camera.levelWidth = this.level.width;
      game.camera.unlock();
      game.camera.minX = meioCfg.lockX;
      game.camera.x = meioCfg.lockX;
      game.camera.lockAt(meioCfg.lockX);

      this.meio.start(game);
      this.showDebugToast("DEBUG [O] SCÈNE LONGUE MEIO — BIBLIOTHÈQUE");
      return true;
    }

    if (stageId === 'lore' && meioCfg) {
      for (const arena of this.level.arenas) {
        arena.started = true;
        arena.cleared = true;
      }
      this.hdvEntered = true;
      this.templeThresholdCrossed = true;
      this.panoramaTriggered = true;
      this.ascentTriggered = true;
      this.timeBossSpawned = true;
      this.phase = 'meio_finale';
      this.cityMode = 'CITY_HORIZONTAL';

      game.bob = null;
      game.destructibles = [];
      game.player.x = meioCfg.catStandX || 7782;
      game.player.y = this.level.groundY - game.player.h;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.onGround = true;
      game.player.facing = 1;

      game.camera.levelWidth = this.level.width;
      game.camera.unlock();
      game.camera.minX = meioCfg.lockX;
      game.camera.x = meioCfg.lockX;
      game.camera.lockAt(meioCfg.lockX);

      this.meio.enterLoreStage(game, 0, { skipDive: false });
      this.showDebugToast("DEBUG [L] BOOK_DIVE → LORE_STAGE (LÉGENDES D'ALSACE)");
      return true;
    }

    return false;
  }

  /**
   * Rendu monde de Meio et brume crépusculaire dorée au raccord TAB-11 -> TAB-12 pendant la redescente de Bob.
   */
  renderWorldOverlay(ctx, game) {
    if (this.phase === 'bob_dropoff' && this.dropoffSeamMistAlpha > 0.01) {
      const seamX = this.cfg?.bobDropOff?.worldX ?? 5280;
      const a = this.dropoffSeamMistAlpha;
      const mistW = 148;
      ctx.save();
      const grad = ctx.createLinearGradient(seamX - mistW / 2, 0, seamX + mistW / 2, 0);
      grad.addColorStop(0, 'rgba(255, 198, 128, 0)');
      grad.addColorStop(0.32, `rgba(255, 198, 128, ${(0.24 * a).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(255, 224, 155, ${(0.44 * a).toFixed(3)})`);
      grad.addColorStop(0.68, `rgba(196, 124, 156, ${(0.24 * a).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(196, 124, 156, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(Math.floor(seamX - mistW / 2), 0, mistW, VIEW_H);
      ctx.restore();
    }
    if (this.phase === 'meio_finale' && this.meio) {
      this.meio.renderWorld(ctx, game.assets, this.level.groundY);
    }
  }

  /**
   * Overlays écran : pause panoramique, décollage, redescente victorieuse, Meio & transition de chapitre, badge debug.
   */
  renderOverlay(ctx, game) {
    const vw = game.viewW || VIEW_W;
    const vh = game.viewH || VIEW_H;

    // 1. Pause panoramique sur TAB-11
    if (this.phase === 'temple_panorama' && this.cfg?.transitionTemple) {
      const temple = this.cfg.transitionTemple;
      ctx.save();
      ctx.fillStyle = 'rgba(12, 8, 24, 0.78)';
      ctx.fillRect(0, 0, vw, 12);
      ctx.fillRect(0, vh - 12, vw, 12);

      const boxW = Math.min(vw - 24, 340);
      const boxH = 44;
      const bx = Math.floor((vw - boxW) / 2);
      const by = Math.floor(vh * 0.22);

      ctx.fillStyle = 'rgba(18, 12, 34, 0.86)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

      ctx.textAlign = 'center';
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#ffca28';
      ctx.fillText(temple.headline, Math.floor(vw / 2), by + 13);

      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#fff3e0';
      ctx.fillText(temple.subtitle, Math.floor(vw / 2), by + 25);

      if (Math.floor(this.animTime * 4) % 2 === 0) {
        ctx.fillStyle = '#80deea';
        ctx.fillText('[ENTRÉE / ESPACE / TAP] PASSER', Math.floor(vw / 2), by + 37);
      }
      ctx.restore();
    }

    // 2. Bannière de décollage (1,05 s)
    if (this.phase === 'bob_takeoff') {
      ctx.save();
      const bannerY = Math.floor(vh * 0.22);
      ctx.fillStyle = 'rgba(18, 10, 28, 0.82)';
      ctx.fillRect(0, bannerY, vw, 22);
      ctx.fillStyle = '#ff7043';
      ctx.fillRect(0, bannerY, vw, 1);
      ctx.fillRect(0, bannerY + 21, vw, 1);
      ctx.textAlign = 'center';
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#fff59d';
      ctx.fillText('ASCENSION DU TEMPLE SAINT-ÉTIENNE !', Math.floor(vw / 2), bannerY + 14);
      ctx.restore();
    }

    // 2b. Habillage cinématique de la redescente victorieuse (bannière de victoire + lueur raccord + skip discret)
    if (this.phase === 'bob_dropoff') {
      const t = this.dropoffTimer;

      // Léger voile lumineux doré lors de la traversée TAB-11 -> TAB-12
      if (this.dropoffSeamMistAlpha > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 214, 150, ${(this.dropoffSeamMistAlpha * 0.14).toFixed(3)})`;
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }

      // Court message de victoire en fondu au début de la redescente (0.15 s -> 2.85 s)
      if (t >= 0.12 && t <= 2.9) {
        const fadeIn = Math.min(1, (t - 0.12) / 0.35);
        const fadeOut = Math.min(1, (2.9 - t) / 0.45);
        const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
        if (alpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = alpha;
          const boxW = Math.min(vw - 24, 300);
          const boxH = 30;
          const bx = Math.floor((vw - boxW) / 2);
          const by = Math.floor(vh * 0.18) + Math.round((1 - fadeIn) * -5);
          ctx.fillStyle = 'rgba(14, 10, 26, 0.86)';
          ctx.fillRect(bx, by, boxW, boxH);
          ctx.strokeStyle = '#ffca28';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
          ctx.textAlign = 'center';
          ctx.font = 'bold 8px monospace';
          ctx.fillStyle = '#ffca28';
          ctx.fillText('VICTOIRE ! AMIRAL CIBOULO VAINCU !', Math.floor(vw / 2), by + 12);
          ctx.font = 'bold 7px monospace';
          ctx.fillStyle = '#fff3e0';
          ctx.fillText('Bob redescend doucement vers Mulhouse…', Math.floor(vw / 2), by + 23);
          ctx.restore();
        }
      }

      // Indication discrète [ENTRÉE / ESPACE / TAP] PASSER en bas de l'écran
      if (t >= 0.4 && this.dropoffSubPhase !== 'takeoff') {
        const label = '[ENTRÉE / ESPACE / TAP] PASSER';
        ctx.save();
        ctx.font = 'bold 6px monospace';
        const pillW = Math.ceil(ctx.measureText(label).width) + 14;
        const pillX = Math.floor((vw - pillW) / 2);
        const pillY = vh - 16;
        ctx.fillStyle = 'rgba(12, 10, 22, 0.72)';
        ctx.fillRect(pillX, pillY, pillW, 11);
        ctx.strokeStyle = 'rgba(255, 202, 40, 0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, 10);
        ctx.textAlign = 'center';
        ctx.fillStyle = Math.floor(this.animTime * 3.5) % 2 === 0 ? '#80deea' : '#e0f7fa';
        ctx.fillText(label, Math.floor(vw / 2), pillY + 8);
        ctx.restore();
      }
    }

    // (Jauge d'altitude en mètres retirée pour garder le couloir d'ascension entièrement dégagé)

    // 3b. Badge Dragon Spirit ARME + NIVEAU (FEU / LASER / CHERCHEUR / ★ CHAOS ★) pendant l'ascension & le Boss
    if (this.phase === 'bob_ascent' || this.phase === 'time_boss') {
      ctx.save();
      const fireLv = game.bob?.fireLevel || 1;
      const activeId = game.bob?.getActiveDragonWeapon ? game.bob.getActiveDragonWeapon() : 'fireball';
      const wCfg = getDragonWeaponConfig(activeId);
      const isChaos = activeId === 'chaos';
      const hue = Math.floor(this.animTime * 320) % 360;

      // Flash bref de bordure d'écran au ramassage d'un bonus (particulièrement épique pour CHAOS MAX !)
      if (game.bob && game.bob.weaponFlashTimer > 0) {
        const flashAlpha = Math.min(0.42, game.bob.weaponFlashTimer * (isChaos ? 0.78 : 0.65));
        ctx.fillStyle = isChaos ? `hsla(${hue}, 95%, 60%, ${flashAlpha.toFixed(3)})` : wCfg.color;
        if (!isChaos) ctx.globalAlpha = flashAlpha;
        ctx.fillRect(0, 0, vw, vh);
        ctx.globalAlpha = 1;
      }

      const lvTag = fireLv >= 3 ? 'NV.3 ★' : `NV.${fireLv}`;
      const badgeText = isChaos
        ? `★ CHAOS ${game.bob.chaosTimer.toFixed(1)}s ★`
        : `${wCfg.shortLabel} ${lvTag}`;
      ctx.font = 'bold 7px monospace';
      const textW = Math.ceil(ctx.measureText(badgeText).width);
      const badgeW = Math.max(90, textW + 18);
      const badgeY = game.isMobileView ? 67 : vh - 19;

      ctx.fillStyle = 'rgba(14, 10, 26, 0.88)';
      ctx.fillRect(6, badgeY, badgeW, 14);

      // Jauge de temps restant pour CHAOS MAX (12 s)
      if (isChaos && game.bob?.chaosDuration > 0) {
        const ratio = Math.max(0, Math.min(1, game.bob.chaosTimer / game.bob.chaosDuration));
        ctx.fillStyle = `hsla(${hue}, 95%, 52%, 0.48)`;
        ctx.fillRect(7, badgeY + 1, Math.floor((badgeW - 2) * ratio), 12);
      }

      ctx.strokeStyle = isChaos ? `hsl(${hue}, 100%, 66%)` : wCfg.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(6.5, badgeY + 0.5, badgeW - 1, 13);

      // Pastille lumineuse de couleur d'arme à gauche du texte
      ctx.fillStyle = isChaos ? `hsl(${(hue + 90) % 360}, 100%, 70%)` : wCfg.color;
      ctx.fillRect(10, badgeY + 4, 5, 6);

      ctx.textAlign = 'left';
      ctx.fillStyle = isChaos ? '#ffffff' : wCfg.glow;
      ctx.fillText(badgeText, 18, badgeY + 10);
      ctx.restore();
    }

    // 3c. Overlays Meio (dialogue Poe / Meio + transition chapitre Les Légendes d'Alsace)
    if (this.phase === 'meio_finale' && this.meio) {
      this.meio.renderOverlay(ctx, game);
    }

    // 4. Badge debug (7 / 8 / 9 / 0 / U / I / O)
    if (this.debugToast.timer > 0 && this.debugToast.text) {
      ctx.save();
      const pad = 6;
      ctx.font = 'bold 7px monospace';
      const tw = Math.ceil(ctx.measureText(this.debugToast.text).width) + pad * 2;
      const ty = game.isMobileView ? 72 : vh - 46;
      ctx.fillStyle = 'rgba(14, 18, 34, 0.88)';
      ctx.fillRect(6, ty, tw, 13);
      ctx.strokeStyle = '#80deea';
      ctx.lineWidth = 1;
      ctx.strokeRect(6.5, ty + 0.5, tw - 1, 12);
      ctx.fillStyle = '#80deea';
      ctx.textAlign = 'left';
      ctx.fillText(this.debugToast.text, 6 + pad, ty + 9);
      ctx.restore();
    }
  }
}
