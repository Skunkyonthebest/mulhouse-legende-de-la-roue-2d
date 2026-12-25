// Ambiance crépusculaire vivante & éclairage 60 FPS pour les 11 tableaux Mulhouse (TAB-01..11) :
// - Voile atmosphérique subtil (8-11 %) pour détacher personnages/ennemis/tirs des façades détaillées
// - Halos chauds pré-rendus hors écran (zéro shadowBlur) alignés au pixel près sur les vrais lampadaires
// - Cigognes d'Alsace & oiseaux crépusculaires en silhouette dans le ciel haut
// - Feuilles automnales tombant des vrais arbres (TAB-02, 03, 04, 06)
// - Fontaine animée Place des Victoires (TAB-08) + reflets lumineux sur les pavés
// - Ombres ovales dynamiques au sol & sur plateformes (rétrécissent selon la hauteur de saut)

import { VIEW_W, VIEW_H } from '../core/camera2d.js';

const CULL_MARGIN = 96;

// Coordonnées monde exactes des vrais lampadaires illustrés sur TAB-01..11 (mesurées sur les PNG)
const MULHOUSE_LAMPS = [
  // TAB-01 (0..480) — Palais de la Bourse
  { x: 27, y: 156, r: 44, phase: 0.2 },
  { x: 449, y: 155, r: 44, phase: 1.4 },
  // TAB-02 (480..960) — Colonnade
  { x: 509, y: 155, r: 44, phase: 2.3 },
  // TAB-03 (960..1440) — Façades mansardées
  { x: 987, y: 156, r: 44, phase: 0.8 },
  { x: 1409, y: 155, r: 44, phase: 3.1 },
  // TAB-04 (1440..1920) — Angle brique
  { x: 1889, y: 155, r: 44, phase: 1.9 },
  // TAB-05 (1920..2400) — Rotonde verrière
  { x: 1998, y: 155, r: 46, phase: 2.7 },
  // TAB-06 (2400..2880) — Terrasse bow-windows
  { x: 2556, y: 157, r: 44, phase: 0.5 },
  // TAB-07 (2880..3360) — Rue Mercière verrières
  { x: 2910, y: 155, r: 46, phase: 3.8 },
  // TAB-08 (3360..3840) — Fontaine Place des Victoires
  { x: 3808, y: 156, r: 46, phase: 1.1 },
  // TAB-09 (3840..4320) — Débouché Place de la Réunion
  { x: 4290, y: 157, r: 44, phase: 2.5 },
  // TAB-10 (4320..4800) — Lanterne du porche de l'Hôtel de Ville
  { x: 4560, y: 174, r: 34, phase: 0.9, subtle: true },
  // TAB-11 (4800..5280) — Place de la Réunion, Fontaine & Temple
  { x: 4828, y: 156, r: 46, phase: 1.7 },
  { x: 5248, y: 156, r: 46, phase: 3.4 },
  // TAB-12 (5280..5760) — Place Guillaume Tell (réverbères du parc)
  { x: 5280 + 377, y: 157, r: 34, phase: 0.4, subtle: true },
  { x: 5280 + 404, y: 153, r: 40, phase: 1.8 },
  // TAB-13 (5760..6240) — 9 Rue Alfred Engel (seg 1)
  { x: 5760 + 377, y: 157, r: 34, phase: 2.2, subtle: true },
  { x: 5760 + 404, y: 153, r: 40, phase: 0.7 },
  // TAB-14 (6240..6720) — 9 Rue Alfred Engel (seg 2)
  { x: 6240 + 377, y: 157, r: 34, phase: 1.5, subtle: true },
  // TAB-16 (7200..7680) — 18 Grand'Rue (Chapelle)
  { x: 7200 + 74, y: 147, r: 38, phase: 2.9 },
  { x: 7200 + 415, y: 154, r: 34, phase: 1.1, subtle: true },
  // TAB-17 (7680..8160) — 19 Grand'Rue (Cour)
  { x: 7680 + 74, y: 146, r: 38, phase: 0.6 },
  { x: 7680 + 415, y: 154, r: 36, phase: 3.2, subtle: true },
  // TAB-18 (8160..8640) — Bibliothèque Grand'Rue
  { x: 8160 + 68, y: 146, r: 42, phase: 1.3 },
];

// Arbres réels mesurés sur TAB-02, 03, 04, 06 et le parcours arboré Place Guillaume Tell -> Grand'Rue (TAB-12..18)
const MULHOUSE_TREES = [
  { xMin: 836, xMax: 944, yTop: 34, yBot: 146, count: 6 },   // TAB-02 grand arbre droit
  { xMin: 1236, xMax: 1340, yTop: 106, yBot: 174, count: 5 }, // TAB-03 arbre central
  { xMin: 1572, xMax: 1652, yTop: 108, yBot: 176, count: 4 }, // TAB-04 arbre gauche
  { xMin: 2408, xMax: 2462, yTop: 130, yBot: 178, count: 3 }, // TAB-06 arbre gauche
  { xMin: 5410, xMax: 5620, yTop: 40, yBot: 152, count: 6 },  // TAB-12 Place Guillaume Tell
  { xMin: 5840, xMax: 6160, yTop: 28, yBot: 140, count: 5 },  // TAB-13 Rue Alfred Engel 1
  { xMin: 6300, xMax: 6660, yTop: 28, yBot: 140, count: 5 },  // TAB-14 Rue Alfred Engel 2
  { xMin: 6760, xMax: 7020, yTop: 28, yBot: 140, count: 4 },  // TAB-15 Square Alfred Engel
  { xMin: 7240, xMax: 7480, yTop: 24, yBot: 120, count: 4 },  // TAB-16 18 Grand'Rue
  { xMin: 7720, xMax: 7980, yTop: 24, yBot: 120, count: 4 },  // TAB-17 19 Grand'Rue
  { xMin: 8175, xMax: 8265, yTop: 24, yBot: 128, count: 4 },  // TAB-18 Bibliothèque Grand'Rue
];

// Fontaine Place des Victoires (TAB-08, worldX = 3360)
const VICTOIRES_FOUNTAIN = {
  cx: 3360 + 217,
  basinY: 215,
  basinW: 132,
};

// Cigognes d'Alsace & petits oiseaux en vol plané dans le ciel haut (zéro interférence combat)
const SKY_STORKS = [
  { baseX: 280, y: 34, speed: 15, dir: 1, scale: 1.0, phase: 0.0, span: 1650 },
  { baseX: 1120, y: 24, speed: 12, dir: -1, scale: 0.85, phase: 2.1, span: 1800 },
  { baseX: 2350, y: 38, speed: 16, dir: 1, scale: 1.0, phase: 4.0, span: 1750 },
  { baseX: 3460, y: 28, speed: 13, dir: -1, scale: 0.9, phase: 1.3, span: 1600 },
  { baseX: 4680, y: 32, speed: 14, dir: 1, scale: 1.0, phase: 3.2, span: 1700 },
];

const DUSK_SWALLOWS = [
  { baseX: 620, y: 52, speed: 24, dir: 1, phase: 0.4 },
  { baseX: 642, y: 58, speed: 24, dir: 1, phase: 1.1 },
  { baseX: 2140, y: 46, speed: 22, dir: -1, phase: 2.6 },
  { baseX: 2160, y: 51, speed: 22, dir: -1, phase: 3.3 },
  { baseX: 3780, y: 48, speed: 25, dir: 1, phase: 0.9 },
  { baseX: 4920, y: 42, speed: 21, dir: -1, phase: 4.1 },
];

const LEAF_COLORS = ['#f0b254', '#e08948', '#c9663c', '#c8aa4c'];

function createOffscreen(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

class AtmosphereSprites {
  constructor() {
    this.lampGlow = null;
    this.groundPool = null;
    this._initialized = false;
  }

  ensure() {
    if (this._initialized) return;
    this._initialized = true;

    // 1. Halo radial chaud de lampadaire (96x96 pré-rendu une seule fois -> 60 FPS mobile)
    const glow = createOffscreen(96, 96);
    if (glow) {
      const gctx = glow.getContext('2d');
      const rg = gctx.createRadialGradient(48, 48, 2, 48, 48, 46);
      rg.addColorStop(0.0, 'rgba(255, 246, 198, 0.56)');
      rg.addColorStop(0.18, 'rgba(255, 210, 118, 0.34)');
      rg.addColorStop(0.48, 'rgba(255, 162, 74, 0.14)');
      rg.addColorStop(0.78, 'rgba(240, 118, 56, 0.04)');
      rg.addColorStop(1.0, 'rgba(240, 118, 56, 0)');
      gctx.fillStyle = rg;
      gctx.fillRect(0, 0, 96, 96);
      this.lampGlow = glow;
    }

    // 2. Reflet ambré elliptique sur les pavés sous chaque lampadaire (96x28 pré-rendu)
    const pool = createOffscreen(96, 28);
    if (pool) {
      const pctx = pool.getContext('2d');
      pctx.save();
      pctx.scale(1, 28 / 96);
      const rg = pctx.createRadialGradient(48, 48, 4, 48, 48, 46);
      rg.addColorStop(0.0, 'rgba(255, 212, 128, 0.24)');
      rg.addColorStop(0.45, 'rgba(255, 168, 86, 0.11)');
      rg.addColorStop(1.0, 'rgba(255, 148, 66, 0)');
      pctx.fillStyle = rg;
      pctx.fillRect(0, 0, 96, 96);
      pctx.restore();
      this.groundPool = pool;
    }
  }
}

const SPRITES = new AtmosphereSprites();

/**
 * Calcule l'ordonnée Y exacte de la surface de support sous une entité
 * (plateforme traversable si l'entité est au-dessus, sinon `groundY`).
 */
export function resolveShadowSurfaceY(cx, feetY, level) {
  let surfaceY = level.groundY;
  if (level.platforms && level.platforms.length > 0) {
    for (const plat of level.platforms) {
      if (cx >= plat.x + 2 && cx <= plat.x + plat.w - 2) {
        if (feetY <= plat.y + 4 && plat.y < surfaceY) {
          surfaceY = plat.y;
        }
      }
    }
  }
  return surfaceY;
}

/**
 * Dessine une ombre ovale douce qui rétrécit et s'éclaircit proportionnellement à la hauteur de saut.
 */
function drawContactShadow(ctx, cx, surfaceY, baseRadiusX, heightAbove, maxAlpha = 0.42) {
  const h = Math.max(0, heightAbove);
  const scale = Math.max(0.32, 1 - h / 135);
  const alpha = maxAlpha * Math.max(0.24, 1 - h / 145);
  const rx = Math.max(4, Math.round(baseRadiusX * scale));
  const ry = Math.max(2, Math.round(Math.max(2.5, baseRadiusX * 0.22) * scale));
  const sx = Math.round(cx);
  const sy = Math.round(surfaceY + 1);

  ctx.save();
  // Halo d'ombre extérieur doux
  ctx.fillStyle = `rgba(14, 10, 22, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cœur d'ombre de contact plus dense quand l'entité est proche du sol
  if (h < 22) {
    const coreAlpha = (alpha * 0.62 * (1 - h / 22)).toFixed(3);
    ctx.fillStyle = `rgba(8, 5, 16, ${coreAlpha})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, Math.max(3, Math.round(rx * 0.62)), Math.max(1, ry - 1), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Passe 1 (sur le décor TAB-01..11, AVANT les entités) :
 * - Très léger voile crépusculaire (8-11 %) pour détacher chats, ennemis et tirs
 * - Cigognes d'Alsace & oiseaux dans le ciel couchant
 * - Fontaine animée Place des Victoires (TAB-08)
 * - Feuilles dorées tombant des arbres (TAB-02, 03, 04, 06)
 * - Halos chauds pré-rendus sur les vrais lampadaires + reflets ambrés sur les pavés
 */
export function renderStreetAtmosphereBackdrop(ctx, camera, level, animTime, finale = null) {
  if (finale && finale.isVerticalBackdropActive && finale.isVerticalBackdropActive()) {
    return;
  }

  SPRITES.ensure();

  const visW = camera.getVisibleWidth ? camera.getVisibleWidth() : VIEW_W;
  const viewLeft = camera.x - CULL_MARGIN;
  const viewRight = camera.x + visW + CULL_MARGIN;
  const startX = Math.floor(viewLeft);
  const spanW = Math.ceil(visW + CULL_MARGIN * 2);
  const groundY = level.groundY || 236;

  ctx.save();

  // 1. Très léger voile crépusculaire (8-11 %) sur la bande façades pour détacher l'action sans ternir les tableaux
  const veil = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  veil.addColorStop(0.0, 'rgba(26, 16, 44, 0.04)');
  veil.addColorStop(0.45, 'rgba(24, 15, 40, 0.10)');
  veil.addColorStop(0.84, 'rgba(22, 14, 34, 0.11)');
  veil.addColorStop(1.0, 'rgba(18, 12, 26, 0.04)');
  ctx.fillStyle = veil;
  ctx.fillRect(startX, 0, spanW, VIEW_H);

  // 2. Cigognes d'Alsace en vol plané lent dans le ciel haut (y = 22..44)
  for (const s of SKY_STORKS) {
    const cycle = (animTime * s.speed + s.phase * 140) % s.span;
    const wx = s.dir > 0 ? s.baseX - s.span * 0.35 + cycle : s.baseX + s.span * 0.35 - cycle;
    if (wx < viewLeft - 24 || wx > viewRight + 24) continue;

    const bobY = Math.sin(animTime * 2.1 + s.phase) * 2.5;
    const wy = Math.round(s.y + bobY);
    const x = Math.round(wx);
    const flap = Math.sin(animTime * 3.8 + s.phase);
    const wingY = flap > 0.3 ? -3 : flap < -0.35 ? 2 : -1;
    const d = s.dir;

    ctx.save();
    ctx.translate(x, wy);
    if (s.scale !== 1) ctx.scale(s.scale, s.scale);

    // Corps blanc crépusculaire + extrémité d'ailes noire (signature cigogne d'Alsace)
    ctx.fillStyle = '#f2e4d8';
    ctx.fillRect(-4, 0, 8, 2);
    // Cou & tête tendus vers l'avant
    ctx.fillRect(d > 0 ? 4 : -7, -1, 3, 2);
    // Bec rouge-orangé fin
    ctx.fillStyle = '#e86842';
    ctx.fillRect(d > 0 ? 7 : -10, 0, 3, 1);
    // Longues pattes tendues vers l'arrière
    ctx.fillStyle = '#cf5c40';
    ctx.fillRect(d > 0 ? -9 : 4, 1, 5, 1);
    // Ailes battantes (base blanche, rémiges sombres)
    ctx.fillStyle = '#e8d8ce';
    ctx.fillRect(-3, wingY, 6, 2);
    ctx.fillStyle = '#2d1f3a';
    ctx.fillRect(-6, wingY + (wingY < 0 ? -1 : 1), 3, 2);
    ctx.fillRect(3, wingY + (wingY < 0 ? -1 : 1), 3, 2);
    ctx.restore();
  }

  // Petits oiseaux crépusculaires (hirondelles/martinets rapides en silhouette fine)
  ctx.fillStyle = 'rgba(44, 28, 56, 0.72)';
  for (const b of DUSK_SWALLOWS) {
    const span = 1200;
    const cycle = (animTime * b.speed + b.phase * 95) % span;
    const wx = b.dir > 0 ? b.baseX - span * 0.4 + cycle : b.baseX + span * 0.4 - cycle;
    if (wx < viewLeft - 12 || wx > viewRight + 12) continue;
    const wy = Math.round(b.y + Math.sin(animTime * 3.4 + b.phase) * 3);
    const x = Math.round(wx);
    const wingUp = Math.sin(animTime * 9.5 + b.phase) > 0;
    ctx.fillRect(x, wy, 2, 1);
    ctx.fillRect(x - 2, wingUp ? wy - 1 : wy + 1, 2, 1);
    ctx.fillRect(x + 2, wingUp ? wy - 1 : wy + 1, 2, 1);
  }

  // 3. Fontaine Place des Victoires animée (TAB-08) : jets, gouttelettes & ondulations scintillantes
  if (
    VICTOIRES_FOUNTAIN.cx + 90 >= viewLeft &&
    VICTOIRES_FOUNTAIN.cx - 90 <= viewRight
  ) {
    const fx = VICTOIRES_FOUNTAIN.cx;
    const fy = VICTOIRES_FOUNTAIN.basinY;
    const bw = VICTOIRES_FOUNTAIN.basinW;

    // Ondulations lumineuses dans le bassin en pierre
    for (let i = 0; i < 8; i++) {
      const phase = (animTime * 18 + i * 17) % (bw - 14);
      const rx = Math.round(fx - bw / 2 + 7 + phase);
      const ry = fy + (i % 3) * 3;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(224, 247, 250, 0.56)' : 'rgba(138, 214, 232, 0.44)';
      ctx.fillRect(rx, ry, 5 + (i % 4), 1);
    }

    // 5 gerbes d'eau scintillantes autour de la sculpture centrale
    const jets = [-30, -15, 0, 15, 30];
    for (let j = 0; j < jets.length; j++) {
      const jx = fx + jets[j];
      const jetH = j === 2 ? 22 : j === 1 || j === 3 ? 17 : 13;
      for (let d = 0; d < 2; d++) {
        const p = (animTime * 2.4 + j * 0.19 + d * 0.5) % 1;
        const arcY = Math.round(fy - Math.sin(p * Math.PI) * jetH);
        const spread = Math.round((jets[j] * 0.14) * p);
        ctx.fillStyle = p < 0.5 ? 'rgba(240, 252, 255, 0.85)' : 'rgba(178, 235, 242, 0.68)';
        ctx.fillRect(jx + spread, arcY, 2, 2);
      }
      // Petit clapotis blanc à la base du jet
      if (Math.floor(animTime * 7 + j * 2) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.fillRect(jx - 2, fy + 1, 4, 1);
      }
    }
  }

  // 4. Feuilles dorées / automnales qui tombent doucement des vrais arbres (TAB-02, 03, 04, 06)
  for (let tIdx = 0; tIdx < MULHOUSE_TREES.length; tIdx++) {
    const tree = MULHOUSE_TREES[tIdx];
    if (tree.xMax + 40 < viewLeft || tree.xMin - 40 > viewRight) continue;
    const spanX = tree.xMax - tree.xMin;
    for (let i = 0; i < tree.count; i++) {
      const seed = tIdx * 17 + i * 31;
      const period = 5.4 + (seed % 5) * 0.7;
      const p = ((animTime + seed * 0.83) % period) / period;
      const startXLeaf = tree.xMin + ((seed * 29) % Math.max(8, spanX));
      const startYLeaf = tree.yTop + ((seed * 19) % Math.max(12, tree.yBot - tree.yTop));
      const driftX = Math.sin(animTime * 2.3 + seed) * 12 + p * 18;
      const lx = Math.round(startXLeaf + driftX);
      const ly = Math.round(startYLeaf + p * (groundY - startYLeaf + 4));
      const fade = p < 0.12 ? p / 0.12 : p > 0.85 ? (1 - p) / 0.15 : 1;

      ctx.globalAlpha = 0.82 * fade;
      ctx.fillStyle = LEAF_COLORS[(seed + i) % LEAF_COLORS.length];
      const flip = Math.floor(animTime * 5 + seed) % 2 === 0;
      ctx.fillRect(lx, ly, flip ? 3 : 2, flip ? 2 : 3);
    }
  }
  ctx.globalAlpha = 1;

  // 5. Halos chauds pré-rendus sur les vrais lampadaires + reflets ambrés sur les pavés (blending additif 60 FPS)
  ctx.globalCompositeOperation = 'lighter';
  for (const lamp of MULHOUSE_LAMPS) {
    if (lamp.x + 64 < viewLeft || lamp.x - 64 > viewRight) continue;
    const pulse = 0.86 + 0.14 * Math.sin(animTime * 2.7 + lamp.phase);
    const scale = (lamp.r / 48) * (0.96 + 0.04 * Math.sin(animTime * 4.1 + lamp.phase));

    // Halo lumineux centré sur les globes du lampadaire
    if (SPRITES.lampGlow) {
      const dw = Math.round(96 * scale);
      const dh = Math.round(96 * scale);
      ctx.globalAlpha = (lamp.subtle ? 0.45 : 0.78) * pulse;
      ctx.drawImage(SPRITES.lampGlow, Math.round(lamp.x - dw / 2), Math.round(lamp.y - dh / 2), dw, dh);
    }

    // Reflet ambré doux sur les pavés directement sous le lampadaire
    if (!lamp.subtle && SPRITES.groundPool) {
      ctx.globalAlpha = 0.62 * pulse;
      ctx.drawImage(SPRITES.groundPool, Math.round(lamp.x - 48), Math.round(groundY - 4), 96, 28);
    }

    // 2 minuscules papillons de nuit dorés qui tournent autour du lampadaire
    if (!lamp.subtle) {
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = '#fff5b8';
      for (let m = 0; m < 2; m++) {
        const ang = animTime * (2.6 + m * 0.9) + lamp.phase + m * 3.1;
        const mx = Math.round(lamp.x + Math.cos(ang) * (10 + m * 5));
        const my = Math.round(lamp.y - 3 + Math.sin(ang * 1.4) * (5 + m * 3));
        ctx.fillRect(mx, my, 1, 1);
      }
    }
  }

  // 6. Poussières dorées crépusculaires en suspension (très discrètes, max ~14 dans le champ)
  const moteCell = 64;
  const firstCell = Math.floor(viewLeft / moteCell);
  const lastCell = Math.ceil(viewRight / moteCell);
  ctx.fillStyle = '#ffe29c';
  for (let cell = firstCell; cell <= lastCell; cell++) {
    const hash = Math.abs(Math.sin(cell * 127.1 + 31.7) * 43758.5453);
    const frac1 = hash - Math.floor(hash);
    const frac2 = (hash * 7.31) % 1;
    const mx = Math.round(cell * moteCell + frac1 * moteCell + Math.sin(animTime * 0.9 + cell) * 8);
    const my = Math.round(78 + frac2 * (groundY - 96) + Math.cos(animTime * 0.7 + cell * 1.7) * 6);
    const twinkle = 0.16 + 0.28 * (0.5 + 0.5 * Math.sin(animTime * 2.2 + cell * 2.3));
    ctx.globalAlpha = twinkle;
    ctx.fillRect(mx, my, frac1 > 0.65 ? 2 : 1, 1);
  }

  ctx.restore();
}

/**
 * Passe 2 (juste AVANT le rendu des caisses, ennemis, Bob et joueur) :
 * Ombres ovales dynamiques ancrées sur le sol ou la plateforme traversable la plus proche en dessous.
 */
export function renderDynamicEntityShadows(ctx, game) {
  const { level, camera, finale } = game;
  if (finale && finale.isVerticalBackdropActive && finale.isVerticalBackdropActive()) {
    return;
  }

  // Caisses & barils destructibles
  for (const crate of game.destructibles || []) {
    if (!crate.alive) continue;
    if (!camera.isVisible(crate.x, crate.w)) continue;
    const cx = crate.x + crate.w * 0.5;
    const feetY = crate.y + crate.h;
    const surfY = resolveShadowSurfaceY(cx, feetY, level);
    drawContactShadow(ctx, cx, surfY, crate.w * 0.52, surfY - feetY, 0.38);
  }

  // Collectibles au sol / rebondissants
  for (const col of game.collectibles || []) {
    if (!col.alive) continue;
    if (!camera.isVisible(col.x, col.w)) continue;
    const cx = col.x + col.w * 0.5;
    const feetY = col.y + col.h;
    const surfY = resolveShadowSurfaceY(cx, feetY, level);
    drawContactShadow(ctx, cx, surfY, Math.max(6, col.w * 0.45), surfY - feetY, 0.34);
  }

  // Ennemis Schnoukis (y compris les volants : repère de position au sol !)
  for (const enemy of game.enemies || []) {
    if (!enemy.alive) continue;
    if (!camera.isVisible(enemy.x, enemy.w)) continue;
    const cx = enemy.x + enemy.w * 0.5;
    const feetY = enemy.y + enemy.h;
    const surfY = resolveShadowSurfaceY(cx, feetY, level);
    drawContactShadow(ctx, cx, surfY, enemy.w * 0.54, surfY - feetY, 0.44);
  }

  // Bob (garé ou en vol bas)
  if (game.bob && game.bob.alive && !game.bob.verticalMode) {
    if (camera.isVisible(game.bob.x, game.bob.w)) {
      const cx = game.bob.x + game.bob.w * 0.5;
      const feetY = game.bob.y + game.bob.h;
      const surfY = resolveShadowSurfaceY(cx, feetY, level);
      drawContactShadow(ctx, cx, surfY, game.bob.w * 0.48, surfY - feetY, 0.46);
    }
  }

  // Joueur (chat actif au sol ou en saut)
  if (game.player && !(game.bob && game.bob.mounted)) {
    const p = game.player;
    const cx = p.x + p.w * 0.5;
    const feetY = p.y + p.h;
    const surfY = resolveShadowSurfaceY(cx, feetY, level);
    const radius = p.fatModeTimer > 0 && p.activeCat?.id !== 'coco' ? p.w * 0.72 : p.w * 0.56;
    drawContactShadow(ctx, cx, surfY, radius, surfY - feetY, 0.48);
  }
}
