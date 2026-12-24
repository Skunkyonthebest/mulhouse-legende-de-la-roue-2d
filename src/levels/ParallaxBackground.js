// ParallaxBackground.js — Système de décor en parallaxe multicouche pixel-perfect (480x270, 16:9)
// Conçu pour « Elsass Attack » (Mulhouse : Rue du Sauvage, Place de la Réunion, Tour de l'Europe)
// et facilement réutilisable pour tous les futurs niveaux.
//
// Garanties techniques :
// - Résolution interne de référence 480x270, `ctx.imageSmoothingEnabled = false`.
// - Boucle de rendu découplée : chaque couche avance selon `cameraX * layer.speedFactor`.
// - Répétition sans couture (seamless tiling) via modulo normalisé sur `tileWidth` (valable même pour cameraX < 0).
// - Arrondi strict `Math.round()` sur toutes les coordonnées X/Y dessinées (zéro scintillement sous-pixel).
// - Placeholders procéduraux pixel art sur canvas hors écran si les PNG ne sont pas fournis (`useImages: false` ou non chargés).

export const INTERNAL_WIDTH = 480;
export const INTERNAL_HEIGHT = 270;

/**
 * Configuration par défaut des 5 couches principales + 1 couche d'avant-plan rapide
 * pour le Niveau 1 (Mulhouse : Rue du Sauvage, Place de la Réunion, Tour de l'Europe).
 */
export const DEFAULT_MULHOUSE_LAYERS = [
  {
    id: 'sky',
    name: 'Ciel & atmosphère',
    speedFactor: 0.05,
    tileWidth: 480,
    tileHeight: 270,
    y: 0,
    pass: 'background',
    imageSrc: null,
  },
  {
    id: 'horizon_vosges_tour',
    name: "Horizon lointain — Vosges & Tour de l'Europe",
    speedFactor: 0.15,
    tileWidth: 480,
    tileHeight: 270,
    y: 0,
    pass: 'background',
    imageSrc: null,
  },
  {
    id: 'midground_mulhouse',
    name: 'Plan intermédiaire — Toits & clochers de Mulhouse',
    speedFactor: 0.35,
    tileWidth: 480,
    tileHeight: 270,
    y: 0,
    pass: 'background',
    imageSrc: null,
  },
  {
    id: 'action_facades',
    name: 'Plan d’action — Façades Rue du Sauvage / Place de la Réunion',
    speedFactor: 0.70,
    tileWidth: 480,
    tileHeight: 270,
    y: 0,
    pass: 'background',
    imageSrc: null,
  },
  {
    id: 'ground_pave',
    name: 'Sol jouable — Pavés & trottoir',
    speedFactor: 1.00,
    tileWidth: 96,
    tileHeight: 48,
    y: null, // Aligné dynamiquement sur `groundY - 4`
    pass: 'background',
    imageSrc: null,
  },
  {
    id: 'foreground_props',
    name: 'Avant-plan rapide — Potelets & buissons bas',
    speedFactor: 1.25,
    tileWidth: 480,
    tileHeight: 56,
    y: null, // Aligné dynamiquement sur `groundY - 12`
    pass: 'foreground',
    imageSrc: null,
  },
];

/**
 * Calcule un modulo strictement positif dans [0, period) même si value < 0.
 */
export function positiveMod(value, period) {
  if (!period || period <= 0) return 0;
  return ((value % period) + period) % period;
}

/**
 * Crée un canvas hors écran compatible navigateur (HTMLCanvasElement / OffscreenCanvas)
 * ou retourne `null` en environnement Node sans DOM (géré proprement dans les tests unitaires).
 */
function createOffscreenCanvas(width, height) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = false;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(width, height);
    const ctx = c.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = false;
    return c;
  }
  return null;
}

/**
 * Génère les 6 tuiles procédurales pixel art sans couture (seamless) sur canvas hors écran.
 */
function buildProceduralLayerCanvas(layer, groundY) {
  const w = layer.tileWidth || INTERNAL_WIDTH;
  const h = layer.tileHeight || INTERNAL_HEIGHT;
  const canvas = createOffscreenCanvas(w, h);
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;

  switch (layer.id) {
    case 'sky':
      paintSkyLayer(ctx, w, h, groundY);
      break;
    case 'horizon_vosges_tour':
      paintHorizonVosgesTourLayer(ctx, w, h, groundY);
      break;
    case 'midground_mulhouse':
      paintMidgroundMulhouseLayer(ctx, w, h, groundY);
      break;
    case 'action_facades':
      paintActionFacadesLayer(ctx, w, h, groundY);
      break;
    case 'ground_pave':
      paintGroundPaveLayer(ctx, w, h);
      break;
    case 'foreground_props':
      paintForegroundPropsLayer(ctx, w, h);
      break;
    default:
      paintGenericFallbackLayer(ctx, w, h);
      break;
  }

  return canvas;
}

/**
 * Couche 1 (0.05x) — Ciel crépusculaire bleu-violet / ambre rétro + nuages pixelisés lents.
 */
function paintSkyLayer(ctx, w, h, groundY) {
  // Bandes chromatiques rétro crépusculaires nettes (palette 16-bit contrastée)
  const bands = [
    { y: 0, h: 34, col: '#181136' },
    { y: 34, h: 32, col: '#281c52' },
    { y: 66, h: 32, col: '#402969' },
    { y: 98, h: 32, col: '#693973' },
    { y: 130, h: 32, col: '#9b4d6e' },
    { y: 162, h: 34, col: '#cc6f60' },
    { y: 196, h: 40, col: '#e79d66' },
    { y: 236, h: h - 236, col: '#3a2c3a' },
  ];
  for (const b of bands) {
    ctx.fillStyle = b.col;
    ctx.fillRect(0, b.y, w, Math.max(0, b.h));
  }

  // Tramage pixel art (dithering 2x2) aux transitions entre bandes du ciel
  for (let i = 0; i < bands.length - 2; i++) {
    const seamY = bands[i + 1].y;
    ctx.fillStyle = bands[i + 1].col;
    for (let x = 0; x < w; x += 4) {
      ctx.fillRect(x, seamY - 2, 2, 2);
      ctx.fillRect(x + 2, seamY - 4, 2, 2);
    }
    ctx.fillStyle = bands[i].col;
    for (let x = 2; x < w; x += 4) {
      ctx.fillRect(x, seamY, 2, 2);
    }
  }

  // Petites étoiles crépusculaires nettes dans le tiers supérieur
  const stars = [
    [22, 14], [64, 28], [108, 12], [156, 36], [198, 18], [248, 9],
    [294, 30], [342, 16], [388, 26], [428, 11], [462, 34], [134, 48],
    [318, 46], [412, 44], [48, 52],
  ];
  for (let i = 0; i < stars.length; i++) {
    const [sx, sy] = stars[i];
    ctx.fillStyle = i % 3 === 0 ? '#fff59d' : '#d8c8ff';
    ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
  }

  // Nuages pixelisés lents (tuilés sans couture via dessin wrappé sur [0, w))
  const drawCloud = (cx, cy, cw, ch, hiCol, midCol, loCol) => {
    for (const shift of [0, -w, w]) {
      const rx = cx + shift;
      if (rx + cw < 0 || rx > w) continue;
      ctx.fillStyle = loCol;
      ctx.fillRect(rx + 6, cy + ch - 4, cw - 12, 4);
      ctx.fillStyle = midCol;
      ctx.fillRect(rx + 2, cy + 3, cw - 4, ch - 5);
      ctx.fillStyle = hiCol;
      ctx.fillRect(rx + 10, cy, cw - 20, 4);
      ctx.fillRect(rx + Math.round(cw * 0.28), cy - 3, Math.round(cw * 0.34), 3);
    }
  };

  drawCloud(28, 54, 92, 11, '#f4b08b', '#c46c79', '#77436e');
  drawCloud(182, 38, 108, 12, '#f8be91', '#cf777c', '#7f4772');
  drawCloud(342, 62, 96, 11, '#f4b08b', '#c06a78', '#73406d');
  drawCloud(442, 96, 84, 10, '#f9c793', '#d98374', '#8e4d70');
  drawCloud(114, 108, 78, 9, '#f9c793', '#d88273', '#8c4b6e');
  drawCloud(266, 124, 90, 9, '#fbd29c', '#e29274', '#9e576f');

  // Halo solaire bas derrière l'horizon des Vosges
  ctx.fillStyle = 'rgba(255, 224, 150, 0.18)';
  ctx.fillRect(0, Math.max(150, groundY - 64), w, 28);
}

/**
 * Couche 2 (0.15x) — Horizon lointain : crêtes des Vosges & silhouette iconique de la Tour de l'Europe.
 */
function paintHorizonVosgesTourLayer(ctx, w, h, groundY) {
  const baseY = Math.min(h, groundY + 4);

  // 1. Chaîne lointaine des Vosges (courbe périodique stricte -> raccord 100 % seamless à x = 0 et x = w)
  ctx.fillStyle = '#322252';
  for (let x = 0; x < w; x += 2) {
    const ang = (x / w) * Math.PI * 2;
    const ridge =
      Math.sin(ang * 2 + 0.5) * 18 +
      Math.sin(ang * 5 - 0.8) * 8 +
      Math.cos(ang * 3 + 1.1) * 10;
    const topY = Math.round(baseY - 114 - ridge);
    ctx.fillRect(x, topY, 2, baseY - topY);
  }

  // 2. Contreforts des Vosges plus proches (légèrement plus sombres)
  ctx.fillStyle = '#261942';
  for (let x = 0; x < w; x += 2) {
    const ang = (x / w) * Math.PI * 2;
    const ridge =
      Math.sin(ang * 3 - 0.4) * 12 +
      Math.cos(ang * 6 + 0.3) * 6;
    const topY = Math.round(baseY - 92 - ridge);
    ctx.fillRect(x, topY, 2, baseY - topY);
  }

  // 3. Silhouette reconnaissable de la Tour de l'Europe (Mulhouse, 100 m, plan triangulaire + couronne panoramique)
  const tx = 312;
  const tourBottom = baseY - 24;
  const tourTop = 44;
  const tourH = tourBottom - tourTop;

  // Corps triangulaire biseauté (3 facettes : ombre violette, face centrale, arête crépusculaire)
  ctx.fillStyle = '#1b1230';
  ctx.fillRect(tx - 16, tourTop + 14, 32, tourH - 14);
  ctx.fillStyle = '#271b44';
  ctx.fillRect(tx - 11, tourTop + 12, 16, tourH - 12);
  ctx.fillStyle = '#402c60';
  ctx.fillRect(tx + 5, tourTop + 14, 9, tourH - 14);
  // Liseré doré crépusculaire sur l'arête droite
  ctx.fillStyle = '#c27a6e';
  ctx.fillRect(tx + 14, tourTop + 16, 2, tourH - 16);

  // Couronne supérieure caractéristique (restaurant panoramique tournant + casquette)
  ctx.fillStyle = '#1b1230';
  ctx.fillRect(tx - 20, tourTop + 6, 40, 8);
  ctx.fillStyle = '#382759';
  ctx.fillRect(tx - 18, tourTop + 7, 36, 5);
  // Bandeau vitré panoramique illuminé
  ctx.fillStyle = '#ffca6b';
  for (let wx = tx - 15; wx <= tx + 13; wx += 4) {
    ctx.fillRect(wx, tourTop + 9, 2, 2);
  }
  // Toit pyramidal / noyau technique + antenne + feu rouge d'aviation
  ctx.fillStyle = '#1b1230';
  ctx.fillRect(tx - 12, tourTop + 2, 24, 4);
  ctx.fillRect(tx - 5, tourTop - 3, 10, 5);
  ctx.fillRect(tx - 1, tourTop - 13, 2, 10);
  ctx.fillStyle = '#ff5252';
  ctx.fillRect(tx - 1, tourTop - 15, 2, 2);

  // Fenêtres pixelisées verticales le long des étages de la Tour de l'Europe
  for (let wy = tourTop + 20; wy < tourBottom - 16; wy += 6) {
    for (let col = 0; col < 4; col++) {
      const wx = tx - 12 + col * 7;
      const lit = ((wy * 3 + col * 7) % 5) === 0;
      ctx.fillStyle = lit ? '#ffcf75' : '#130c24';
      ctx.fillRect(wx, wy, 3, 3);
    }
  }

  // 4. Quelques cheminées textiles historiques lointaines (patrimoine industriel de Mulhouse)
  const chimneys = [
    { x: 94, h: 42 },
    { x: 118, h: 32 },
    { x: 432, h: 36 },
  ];
  ctx.fillStyle = '#201538';
  for (const ch of chimneys) {
    ctx.fillRect(ch.x, baseY - 76 - ch.h, 5, ch.h + 44);
    ctx.fillRect(ch.x - 1, baseY - 76 - ch.h, 7, 2);
  }
}

/**
 * Couche 3 (0.35x) — Plan intermédiaire : toits pentus alsaciens, pignons & clochers de Mulhouse.
 * Tons volontairement désaturés et plus sombres que le plan d'action pour préserver la lisibilité.
 */
function paintMidgroundMulhouseLayer(ctx, w, h, groundY) {
  const baseY = Math.min(h, groundY + 2);

  // Silhouette de toits alsaciens & flèches du Temple Saint-Étienne (avec respirations laissant voir les Vosges)
  const blocks = [
    { x: 0, bw: 56, bh: 92, roofH: 22, col: '#3e2d52', roof: '#563650', type: 'gable' },
    { x: 54, bw: 48, bh: 82, roofH: 18, col: '#48355a', roof: '#603c52', type: 'mansard' },
    // Respiration entre x=102 et x=122 pour voir les crêtes des Vosges
    { x: 122, bw: 56, bh: 96, roofH: 24, col: '#3b2b4e', roof: '#50314b', type: 'gable' },
    { x: 176, bw: 66, bh: 98, roofH: 24, col: '#3e2d54', roof: '#54354e', type: 'temple' },
    { x: 240, bw: 48, bh: 84, roofH: 18, col: '#49375a', roof: '#5e3b50', type: 'mansard' },
    // Respiration autour de la Tour de l'Europe (x=288..336)
    { x: 336, bw: 54, bh: 92, roofH: 22, col: '#3d2c50', roof: '#52344c', type: 'gable' },
    { x: 388, bw: 46, bh: 82, roofH: 18, col: '#463457', roof: '#5a394f', type: 'mansard' },
    { x: 432, bw: 48, bh: 92, roofH: 22, col: '#3e2d52', roof: '#563650', type: 'gable' },
  ];

  // Muret de liaison bas continu pour éviter tout trou sous les maisons
  ctx.fillStyle = '#332445';
  ctx.fillRect(0, baseY - 46, w, 46);

  for (const b of blocks) {
    const topY = baseY - b.bh;

    // Corps du bâtiment
    ctx.fillStyle = b.col;
    ctx.fillRect(b.x, topY, b.bw, b.bh);
    ctx.fillStyle = '#291e3a';
    ctx.fillRect(b.x, topY, 3, b.bh);

    // Toit alsacien (pignon pointu, mansarde ou flèches du Temple Saint-Étienne)
    ctx.fillStyle = b.roof;
    if (b.type === 'gable') {
      const midX = b.x + Math.round(b.bw / 2);
      for (let row = 0; row < b.roofH; row++) {
        const half = Math.max(1, Math.round(((row + 1) / b.roofH) * (b.bw / 2 + 2)));
        ctx.fillRect(midX - half, topY - b.roofH + row, half * 2, 1);
      }
      ctx.fillStyle = '#2d203e';
      ctx.fillRect(b.x + 8, topY - b.roofH + 2, 5, 10);
    } else if (b.type === 'mansard') {
      ctx.fillRect(b.x + 4, topY - b.roofH, b.bw - 8, b.roofH);
      ctx.fillStyle = '#332445';
      ctx.fillRect(b.x, topY - 4, b.bw, 4);
      ctx.fillStyle = '#755670';
      ctx.fillRect(b.x + 12, topY - b.roofH + 5, 6, 7);
      ctx.fillRect(b.x + b.bw - 18, topY - b.roofH + 5, 6, 7);
    } else if (b.type === 'temple') {
      // Silhouette des 3 flèches néogothiques du Temple Saint-Étienne bien visibles au-dessus des rues
      const spires = [
        { cx: b.x + 14, sh: 48, hw: 8 },
        { cx: b.x + 34, sh: 74, hw: 11 },
        { cx: b.x + 54, sh: 44, hw: 7 },
      ];
      for (const sp of spires) {
        ctx.fillStyle = '#38274d';
        for (let row = 0; row < sp.sh; row++) {
          const hw = Math.max(1, Math.round((row / sp.sh) * sp.hw));
          ctx.fillRect(sp.cx - hw, topY - sp.sh + row, hw * 2, 1);
        }
        ctx.fillStyle = '#a06875';
        ctx.fillRect(sp.cx, topY - sp.sh + 4, 1, sp.sh - 4);
      }
    }

    // Fenêtres douces et désaturées
    for (let wy = topY + 10; wy < baseY - 26; wy += 14) {
      for (let wx = b.x + 8; wx < b.x + b.bw - 10; wx += 12) {
        const lit = ((wx * 7 + wy * 3) % 9) === 0;
        ctx.fillStyle = lit ? '#c49570' : '#261b37';
        ctx.fillRect(wx, wy, 5, 8);
      }
    }
  }
}

/**
 * Couche 4 (0.70x) — Plan d'action : façades Mulhouse (Rue du Sauvage & Place de la Réunion)
 * alternées avec des trouées de places/ruelles pour laisser respirer l'horizon (Vosges, Tour de l'Europe, toits).
 */
function paintActionFacadesLayer(ctx, w, h, groundY) {
  const baseY = Math.min(h, groundY + 2);

  // Trouées de place / ruelle avec muret bas + garde-corps fer forgé (laisse voir couches 1, 2 et 3 !)
  const plazas = [
    { x: 102, pw: 52 }, // Ouverture Place de la Réunion
    { x: 274, pw: 74 }, // Grande perspective vers la Tour de l'Europe & les Vosges
    { x: 444, pw: 36 }, // Ruelle latérale raccord seamless vers x = 0
  ];
  for (const pl of plazas) {
    // Muret bas en pierre + grille fer forgé
    ctx.fillStyle = '#4e3c45';
    ctx.fillRect(pl.x, baseY - 12, pl.pw, 12);
    ctx.fillStyle = '#8b7470';
    ctx.fillRect(pl.x, baseY - 13, pl.pw, 2);
    ctx.fillStyle = '#241c2c';
    ctx.fillRect(pl.x, baseY - 22, pl.pw, 2);
    for (let rx = pl.x + 4; rx < pl.x + pl.pw - 2; rx += 8) {
      ctx.fillRect(rx, baseY - 21, 2, 9);
    }
  }

  // 3 îlots de façades emblématiques avec hauteur maîtrisée (80..92 px)
  const facades = [
    // 1. Immeuble grès & vitrine Boulangerie (Rue du Sauvage)
    {
      x: 0,
      bw: 102,
      bh: 84,
      wall: '#8c6f65',
      trim: '#bfa18d',
      roof: '#4b3648',
      awningA: '#992d3a',
      awningB: '#ecdcc2',
      style: 'sauvage',
    },
    // 2. Façade inspirée Hôtel de Ville rose Renaissance (Place de la Réunion)
    {
      x: 154,
      bw: 120,
      bh: 90,
      wall: '#a45d63',
      trim: '#dfb294',
      roof: '#523442',
      awningA: '#2c644b',
      awningB: '#f0e2c6',
      style: 'reunion',
    },
    // 3. Maison alsacienne à colombages & Brasserie rétro
    {
      x: 348,
      bw: 96,
      bh: 82,
      wall: '#c7aa87',
      trim: '#523834',
      roof: '#6d3c41',
      awningA: '#8b2635',
      awningB: '#f4e6cc',
      style: 'colombage',
    },
  ];

  for (const f of facades) {
    const topY = baseY - f.bh;

    ctx.fillStyle = f.wall;
    ctx.fillRect(f.x, topY, f.bw, f.bh);

    // Ombre latérale nette
    ctx.fillStyle = '#2d1e2b';
    ctx.fillRect(f.x, topY, 2, f.bh);
    ctx.fillRect(f.x + f.bw - 2, topY, 2, f.bh);

    // Toit & corniche
    ctx.fillStyle = f.roof;
    ctx.fillRect(f.x, topY - 12, f.bw, 12);
    ctx.fillStyle = '#2b1e2e';
    ctx.fillRect(f.x, topY - 13, f.bw, 2);
    ctx.fillStyle = f.trim;
    ctx.fillRect(f.x, topY, f.bw, 3);

    // Rez-de-chaussée vitrine / pierre
    const shopTop = baseY - 36;
    ctx.fillStyle = '#4e3c42';
    ctx.fillRect(f.x + 2, shopTop, f.bw - 4, 36);
    ctx.fillStyle = f.trim;
    ctx.fillRect(f.x + 2, shopTop, f.bw - 4, 3);

    if (f.style === 'colombage') {
      ctx.fillStyle = f.trim;
      ctx.fillRect(f.x + 2, topY + 24, f.bw - 4, 3);
      for (let px = f.x + 14; px < f.x + f.bw - 8; px += 24) {
        ctx.fillRect(px, topY + 3, 3, shopTop - topY - 3);
      }
      for (let k = 0; k < 12; k++) {
        ctx.fillRect(f.x + 17 + k, topY + 27 + k, 2, 2);
        ctx.fillRect(f.x + f.bw - 18 - k, topY + 27 + k, 2, 2);
      }
    } else if (f.style === 'reunion') {
      const midX = f.x + Math.round(f.bw / 2);
      ctx.fillStyle = f.wall;
      ctx.fillRect(midX - 18, topY - 18, 36, 10);
      ctx.fillStyle = f.trim;
      ctx.fillRect(midX - 20, topY - 20, 40, 3);
      ctx.fillStyle = '#2d1e2b';
      ctx.fillRect(midX - 6, topY + 10, 12, 12);
      ctx.fillStyle = '#ffe082';
      ctx.fillRect(midX - 4, topY + 12, 8, 8);
      ctx.fillStyle = '#2d1e2b';
      ctx.fillRect(midX - 1, topY + 13, 2, 4);
      ctx.fillRect(midX, topY + 16, 3, 2);
      ctx.fillStyle = f.trim;
      ctx.fillRect(f.x + 4, topY + 30, f.bw - 8, 2);
    }

    // Rangée de fenêtres d'étage bien lisibles
    const wy = topY + 12;
    const cols = f.bw >= 112 ? 4 : 3;
    const spacing = Math.floor((f.bw - 20) / cols);
    for (let c = 0; c < cols; c++) {
      const wx = f.x + 12 + c * spacing;
      if (f.style === 'reunion' && Math.abs(wx - (f.x + f.bw / 2)) < 13) continue;
      ctx.fillStyle = '#2c1f2e';
      ctx.fillRect(wx - 1, wy - 1, 13, 18);
      const warm = ((f.x + c * 5) % 3) !== 0;
      ctx.fillStyle = warm ? '#765c6b' : '#4a3d5a';
      ctx.fillRect(wx, wy, 11, 16);
      if (warm) {
        ctx.fillStyle = 'rgba(255, 213, 128, 0.44)';
        ctx.fillRect(wx + 1, wy + 2, 9, 12);
      }
      ctx.fillStyle = '#2c1f2e';
      ctx.fillRect(wx + 5, wy, 1, 16);
      ctx.fillRect(wx, wy + 7, 11, 2);
      ctx.fillStyle = f.trim;
      ctx.fillRect(wx - 2, wy + 16, 15, 2);
    }

    // Vitrine rétro + enseigne lumineuse + store-banne rayé
    const vitrineX = f.x + 10;
    const vitrineW = f.bw - 20;
    const vitrineY = shopTop + 10;
    ctx.fillStyle = '#231724';
    ctx.fillRect(vitrineX - 1, vitrineY - 1, vitrineW + 2, 23);
    ctx.fillStyle = '#4e3b4f';
    ctx.fillRect(vitrineX, vitrineY, vitrineW, 21);
    ctx.fillStyle = '#d99a5b';
    ctx.fillRect(vitrineX + 3, vitrineY + 4, Math.floor(vitrineW * 0.44), 14);
    ctx.fillStyle = '#f5ca82';
    ctx.fillRect(vitrineX + 6, vitrineY + 6, Math.floor(vitrineW * 0.24), 6);
    const doorX = vitrineX + Math.floor(vitrineW * 0.62);
    ctx.fillStyle = '#33222b';
    ctx.fillRect(doorX, vitrineY + 2, 14, 19);
    ctx.fillStyle = '#d99a5b';
    ctx.fillRect(doorX + 3, vitrineY + 4, 8, 8);

    // Enseigne rétro
    ctx.fillStyle = '#221726';
    ctx.fillRect(vitrineX + 5, shopTop + 2, vitrineW - 10, 6);
    ctx.fillStyle = '#ffca6b';
    ctx.fillRect(vitrineX + 9, shopTop + 4, vitrineW - 18, 2);

    // Store-banne rayé
    const stripeW = 6;
    for (let sx = 0; sx < vitrineW; sx += stripeW) {
      const sw = Math.min(stripeW, vitrineW - sx);
      ctx.fillStyle = Math.floor(sx / stripeW) % 2 === 0 ? f.awningA : f.awningB;
      ctx.fillRect(vitrineX + sx, vitrineY - 2, sw, 5);
    }
  }

  // Lampadaires rétro de Mulhouse placés aux abords des places (avec halo chaud)
  const lamps = [128, 304, 462];
  for (const lx of lamps) {
    ctx.fillStyle = 'rgba(255, 215, 115, 0.20)';
    ctx.fillRect(lx - 11, baseY - 64, 22, 20);
    ctx.fillStyle = '#1c1824';
    ctx.fillRect(lx - 1, baseY - 52, 3, 52);
    ctx.fillRect(lx - 3, baseY - 6, 7, 6);
    ctx.fillRect(lx - 5, baseY - 60, 11, 9);
    ctx.fillStyle = '#fff59d';
    ctx.fillRect(lx - 3, baseY - 58, 7, 5);
    ctx.fillStyle = '#ffab40';
    ctx.fillRect(lx - 2, baseY - 55, 5, 2);
  }
}

/**
 * Couche 5 (1.00x) — Sol jouable : bordure de trottoir nette + pavés alsaciens + rail discret.
 * L'ordonnée `y = 4` de la tuile correspond exactement à `groundY` (surface de collision).
 */
function paintGroundPaveLayer(ctx, w, h) {
  // Fond mortier
  ctx.fillStyle = '#2b232c';
  ctx.fillRect(0, 0, w, h);

  // Trottoir supérieur (y = 0..10) avec ligne de contact nette sur y = 4 (= groundY)
  ctx.fillStyle = '#9c8b7e';
  ctx.fillRect(0, 0, w, 4);
  ctx.fillStyle = '#baa897';
  ctx.fillRect(0, 4, w, 2);
  ctx.fillStyle = '#7e6f67';
  ctx.fillRect(0, 6, w, 6);

  // Joints de dalles de trottoir
  ctx.fillStyle = '#534747';
  for (let x = 0; x < w; x += 16) {
    ctx.fillRect(x, 0, 1, 12);
  }

  // Bordure de trottoir biseautée (y = 12..16)
  ctx.fillStyle = '#c8b8a6';
  ctx.fillRect(0, 12, w, 2);
  ctx.fillStyle = '#473c41';
  ctx.fillRect(0, 14, w, 2);

  // Pavés mulhousiens en quinconce (y = 16..h)
  const palette = ['#645758', '#584b4e', '#6f615f', '#4e4347'];
  const rowH = 6;
  const stoneW = 12;
  for (let row = 0; row * rowH + 16 < h; row++) {
    const ry = 16 + row * rowH;
    const offset = (row % 2) * 6;
    for (let sx = -offset; sx < w; sx += stoneW) {
      const col = palette[(Math.abs(sx) / stoneW + row * 3) % palette.length | 0];
      ctx.fillStyle = col;
      ctx.fillRect(sx + 1, ry + 1, stoneW - 2, rowH - 2);
      ctx.fillStyle = 'rgba(255, 240, 220, 0.14)';
      ctx.fillRect(sx + 1, ry + 1, stoneW - 2, 1);
    }
  }

  // Reflet métallique discret de rail de tramway Soléa dans la chaussée
  ctx.fillStyle = '#8b96a6';
  ctx.fillRect(0, 29, w, 1);
  ctx.fillStyle = '#25202a';
  ctx.fillRect(0, 30, w, 1);
}

/**
 * Couche 6 optionnelle (1.25x) — Avant-plan rapide : rares potelets sombres & buissons bas
 * strictement en bordure inférieure pour accentuer la profondeur sans masquer les tirs ni ennemis.
 */
function paintForegroundPropsLayer(ctx, w, h) {
  // Potelets en fonte sombre très espacés en bordure basse
  const bollards = [74, 292];
  for (const bx of bollards) {
    ctx.fillStyle = '#120d1a';
    ctx.fillRect(bx - 3, h - 24, 6, 24);
    ctx.fillRect(bx - 4, h - 26, 8, 3);
    ctx.fillStyle = '#2d233c';
    ctx.fillRect(bx - 2, h - 23, 2, 22);
    // Bande réfléchissante discrète
    ctx.fillStyle = '#8b7e94';
    ctx.fillRect(bx - 2, h - 21, 4, 2);
  }

  // Petit massif / buisson sombre bas sur un seul point de la boucle (ne monte jamais dans la ligne de tir)
  const bushX = 414;
  ctx.fillStyle = '#130e1c';
  ctx.fillRect(bushX, h - 18, 42, 18);
  ctx.fillRect(bushX + 5, h - 24, 30, 6);
  ctx.fillRect(bushX + 12, h - 27, 16, 3);
  ctx.fillStyle = '#241c32';
  ctx.fillRect(bushX + 8, h - 22, 10, 4);
  ctx.fillRect(bushX + 24, h - 20, 10, 4);
}

function paintGenericFallbackLayer(ctx, w, h) {
  ctx.fillStyle = 'rgba(40, 30, 60, 0.35)';
  ctx.fillRect(0, h - 32, w, 32);
}

export class ParallaxBackground {
  /**
   * @param {Object} [options]
   * @param {Array<Object>} [options.layers] Tableau de couches configurable (défaut : 5+1 couches Mulhouse)
   * @param {boolean} [options.useImages=false] Si true, privilégie les images PNG fournies par couche
   * @param {number} [options.groundY=236] Ordonnée du sol jouable (alignée sur la hitbox du sol)
   * @param {boolean} [options.enableForeground=true] Active la couche d'avant-plan rapide (1.25x)
   * @param {number} [options.referenceWidth=480] Largeur interne fixe (480 px)
   * @param {number} [options.referenceHeight=270] Hauteur interne fixe (270 px)
   */
  constructor(options = {}) {
    const {
      layers = DEFAULT_MULHOUSE_LAYERS,
      useImages = false,
      groundY = 236,
      enableForeground = true,
      referenceWidth = INTERNAL_WIDTH,
      referenceHeight = INTERNAL_HEIGHT,
    } = options;

    this.useImages = Boolean(useImages);
    this.groundY = groundY;
    this.enableForeground = Boolean(enableForeground);
    this.referenceWidth = referenceWidth;
    this.referenceHeight = referenceHeight;

    // Clone profond configurable : `parallaxLayers`
    this.parallaxLayers = layers.map((layer) => ({
      ...layer,
      image: layer.image || null,
      proceduralCanvas: null,
    }));

    this._initProceduralFallbacks();

    if (this.useImages) {
      this.loadConfiguredImages();
    }
  }

  _initProceduralFallbacks() {
    for (const layer of this.parallaxLayers) {
      layer.proceduralCanvas = buildProceduralLayerCanvas(layer, this.groundY);
    }
  }

  /**
   * Permet de basculer dynamiquement entre placeholders procéduraux et assets PNG.
   */
  setUseImages(enabled) {
    this.useImages = Boolean(enabled);
    if (this.useImages) {
      this.loadConfiguredImages();
    }
  }

  /**
   * Associe une image (HTMLImageElement / Canvas / URL string) à une couche par son `id`.
   */
  setLayerImage(layerId, imageOrUrl) {
    const layer = this.parallaxLayers.find((l) => l.id === layerId);
    if (!layer) return null;

    if (typeof imageOrUrl === 'string') {
      layer.imageSrc = imageOrUrl;
      return this._loadLayerImageFromSrc(layer);
    }

    layer.image = imageOrUrl || null;
    return Promise.resolve(layer.image);
  }

  /**
   * Charge toutes les images déclarées via `imageSrc` (ou un dictionnaire `{ [layerId]: url }`).
   */
  loadConfiguredImages(urlMap = null) {
    const tasks = [];
    for (const layer of this.parallaxLayers) {
      if (urlMap && typeof urlMap[layer.id] === 'string') {
        layer.imageSrc = urlMap[layer.id];
      }
      if (layer.imageSrc && !layer.image) {
        tasks.push(this._loadLayerImageFromSrc(layer));
      }
    }
    return Promise.allSettled(tasks);
  }

  _loadLayerImageFromSrc(layer) {
    if (typeof Image === 'undefined' || !layer.imageSrc) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          layer.image = img;
          layer.tileWidth = img.naturalWidth;
          layer.tileHeight = img.naturalHeight;
        }
        resolve(layer.image);
      };
      img.onerror = () => {
        // Fallback silencieux sur le placeholder procédural hors écran
        resolve(null);
      };
      img.src = layer.imageSrc;
    });
  }

  _resolveLayerSource(layer) {
    if (this.useImages && layer.image) {
      const w = layer.image.naturalWidth || layer.image.width || 0;
      if (w > 0) return layer.image;
    }
    return layer.proceduralCanvas;
  }

  _resolveLayerY(layer, canvasHeight) {
    if (typeof layer.y === 'number') {
      return Math.round(layer.y);
    }
    if (layer.id === 'ground_pave') {
      return Math.round(this.groundY - 4);
    }
    if (layer.id === 'foreground_props') {
      const h = layer.tileHeight || 56;
      return Math.round(Math.min(canvasHeight - h, this.groundY - 12));
    }
    return 0;
  }

  /**
   * Calcule la liste exacte des tuiles (x, y) à dessiner pour une couche donnée (arrondies via Math.round).
   * Utile pour le rendu comme pour les tests automatisés d'absence de couture et de sous-pixel.
   */
  computeTilesForLayer(layer, cameraX, canvasWidth = INTERNAL_WIDTH, canvasHeight = INTERNAL_HEIGHT) {
    const src = this._resolveLayerSource(layer);
    const tileW = Math.max(
      1,
      Math.round(
        (src && (src.naturalWidth || src.width)) || layer.tileWidth || INTERNAL_WIDTH
      )
    );
    const tileH = Math.max(
      1,
      Math.round(
        (src && (src.naturalHeight || src.height)) || layer.tileHeight || INTERNAL_HEIGHT
      )
    );

    const scroll = positiveMod(cameraX * layer.speedFactor, tileW);
    const startX = -Math.round(scroll);
    const drawY = this._resolveLayerY(layer, canvasHeight);

    const tiles = [];
    for (let x = startX; x < canvasWidth; x += tileW) {
      tiles.push({
        x: Math.round(x),
        y: Math.round(drawY),
        w: tileW,
        h: tileH,
      });
    }
    return tiles;
  }

  /**
   * Dessine les couches du décor parallax sur le contexte 2D fourni.
   * Par défaut dessine les 5 couches d'arrière-plan/sol (`pass: 'background'`).
   * Passer `{ pass: 'all' }` pour inclure aussi l'avant-plan dans un appel unique,
   * ou appeler `drawForeground(...)` après le rendu des personnages.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX Position horizontale monde de la caméra
   * @param {number} [canvasWidth=480]
   * @param {number} [canvasHeight=270]
   * @param {Object} [options]
   * @param {'background'|'foreground'|'all'} [options.pass='background']
   */
  draw(
    ctx,
    cameraX,
    canvasWidth = this.referenceWidth,
    canvasHeight = this.referenceHeight,
    options = {}
  ) {
    if (!ctx) return;
    const pass = options.pass || 'background';

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    for (const layer of this.parallaxLayers) {
      if (layer.enabled === false) continue;
      const layerPass = layer.pass || 'background';
      if (layerPass === 'foreground' && !this.enableForeground) continue;
      if (pass !== 'all' && layerPass !== pass) continue;

      const src = this._resolveLayerSource(layer);
      if (!src) continue;

      const tiles = this.computeTilesForLayer(layer, cameraX, canvasWidth, canvasHeight);
      for (const tile of tiles) {
        ctx.drawImage(src, Math.round(tile.x), Math.round(tile.y));
      }

      // Soubassement continu sous le sol si le viewport est plus haut que la tuile (ex. portrait mobile)
      if (layer.id === 'ground_pave') {
        const bottomEdge = Math.round(this._resolveLayerY(layer, canvasHeight) + (layer.tileHeight || 48));
        if (bottomEdge < canvasHeight) {
          ctx.fillStyle = '#2b232c';
          ctx.fillRect(0, bottomEdge, Math.round(canvasWidth), Math.round(canvasHeight - bottomEdge));
        }
      }
    }

    ctx.restore();
  }

  /**
   * Dessine uniquement la couche d'avant-plan rapide (`speedFactor: 1.25`) devant les personnages.
   */
  drawForeground(
    ctx,
    cameraX,
    canvasWidth = this.referenceWidth,
    canvasHeight = this.referenceHeight
  ) {
    this.draw(ctx, cameraX, canvasWidth, canvasHeight, { pass: 'foreground' });
  }
}

/**
 * Fabrique pratique prête à l'emploi pour le Niveau 1 (« Elsass Attack » — Mulhouse).
 */
export function createMulhouseParallax(options = {}) {
  return new ParallaxBackground({
    layers: DEFAULT_MULHOUSE_LAYERS,
    ...options,
  });
}

export default ParallaxBackground;
