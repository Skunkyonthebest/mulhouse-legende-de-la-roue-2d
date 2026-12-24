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
 * Couche 1 (0.05x) — Ciel crépusculaire bleu-violet / ambre 16-bit assorti aux tableaux Mulhouse
 * + nuages peints en couches qui défilent lentement sans couture.
 */
function paintSkyLayer(ctx, w, h, groundY) {
  // Dégradé crépusculaire riche harmonisé avec l'éclairage couchant des tableaux TAB-01..11
  const grad = ctx.createLinearGradient(0, 0, 0, Math.min(h, groundY + 12));
  grad.addColorStop(0.0, '#3e2b6b');
  grad.addColorStop(0.20, '#5d3e7d');
  grad.addColorStop(0.42, '#8b4e7c');
  grad.addColorStop(0.64, '#c76c6a');
  grad.addColorStop(0.82, '#eb9968');
  grad.addColorStop(0.96, '#f6c384');
  grad.addColorStop(1.0, '#3a2c38');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Voile solaire chaud près de l'horizon
  const sunGlow = ctx.createRadialGradient(w * 0.62, Math.max(122, groundY - 96), 8, w * 0.62, Math.max(122, groundY - 96), 190);
  sunGlow.addColorStop(0, 'rgba(255, 224, 152, 0.32)');
  sunGlow.addColorStop(0.5, 'rgba(244, 156, 108, 0.14)');
  sunGlow.addColorStop(1, 'rgba(244, 156, 108, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // Petites étoiles crépusculaires nettes dans le tiers supérieur
  const stars = [
    [22, 12], [64, 24], [108, 10], [156, 30], [198, 16], [248, 8],
    [294, 26], [342, 14], [388, 22], [428, 9], [462, 28], [134, 40],
    [318, 38], [412, 36], [48, 42], [272, 18], [84, 16],
  ];
  for (let i = 0; i < stars.length; i++) {
    const [sx, sy] = stars[i];
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 246, 186, 0.85)' : 'rgba(226, 214, 255, 0.7)';
    ctx.fillRect(sx, sy, 1, 1);
    if (i % 5 === 0) {
      ctx.fillStyle = 'rgba(255, 246, 186, 0.35)';
      ctx.fillRect(sx - 1, sy, 3, 1);
      ctx.fillRect(sx, sy - 1, 1, 3);
    }
  }

  // Nuages crépusculaires sculptés en pixel art doux (tuilés sans couture via wrappage sur [0, w))
  const drawSoftCloud = (cx, cy, puffs, hiCol, midCol, loCol) => {
    for (const shift of [0, -w, w]) {
      // Ombre inférieure mauve
      ctx.fillStyle = loCol;
      for (const [ox, oy, pw, ph] of puffs) {
        const rx = Math.round(cx + ox + shift);
        if (rx + pw < -4 || rx > w + 4) continue;
        ctx.fillRect(rx + 2, Math.round(cy + oy + 2), Math.max(2, pw - 4), Math.max(2, ph));
      }
      // Corps principal corail-rosé
      ctx.fillStyle = midCol;
      for (const [ox, oy, pw, ph] of puffs) {
        const rx = Math.round(cx + ox + shift);
        if (rx + pw < -4 || rx > w + 4) continue;
        ctx.fillRect(rx, Math.round(cy + oy), pw, Math.max(2, ph - 1));
      }
      // Liséré doré éclairé par le soleil couchant
      ctx.fillStyle = hiCol;
      for (const [ox, oy, pw, ph] of puffs) {
        const rx = Math.round(cx + ox + shift);
        if (rx + pw < -4 || rx > w + 4) continue;
        ctx.fillRect(rx + 3, Math.round(cy + oy), Math.max(2, pw - 6), Math.max(1, Math.min(3, ph - 2)));
      }
    }
  };

  drawSoftCloud(
    18,
    24,
    [
      [0, 8, 96, 5],
      [10, 4, 72, 6],
      [24, 0, 42, 6],
      [54, 2, 34, 5],
    ],
    'rgba(249, 198, 148, 0.72)',
    'rgba(202, 114, 124, 0.68)',
    'rgba(116, 68, 120, 0.58)'
  );
  drawSoftCloud(
    176,
    18,
    [
      [0, 9, 118, 5],
      [14, 5, 88, 6],
      [34, 1, 50, 6],
      [74, 3, 34, 5],
    ],
    'rgba(252, 208, 156, 0.75)',
    'rgba(212, 122, 124, 0.70)',
    'rgba(124, 72, 122, 0.56)'
  );
  drawSoftCloud(
    346,
    30,
    [
      [0, 8, 102, 5],
      [12, 4, 76, 6],
      [28, 0, 40, 5],
      [60, 3, 32, 5],
    ],
    'rgba(248, 194, 146, 0.70)',
    'rgba(196, 110, 122, 0.66)',
    'rgba(112, 66, 118, 0.55)'
  );
  drawSoftCloud(
    98,
    56,
    [
      [0, 6, 86, 4],
      [12, 2, 58, 5],
      [28, 0, 30, 4],
    ],
    'rgba(255, 218, 162, 0.74)',
    'rgba(224, 134, 118, 0.66)',
    'rgba(146, 84, 118, 0.50)'
  );
  drawSoftCloud(
    264,
    66,
    [
      [0, 6, 98, 4],
      [14, 2, 68, 5],
      [36, 0, 36, 4],
    ],
    'rgba(255, 224, 166, 0.78)',
    'rgba(232, 144, 118, 0.68)',
    'rgba(154, 90, 116, 0.48)'
  );
  drawSoftCloud(
    426,
    52,
    [
      [0, 6, 84, 4],
      [10, 2, 56, 5],
      [24, 0, 28, 4],
    ],
    'rgba(254, 214, 158, 0.72)',
    'rgba(222, 132, 118, 0.64)',
    'rgba(142, 82, 116, 0.48)'
  );
}

/**
 * Couche 2 (0.15x) — Horizon lointain atmosphérique : crêtes des Vosges & silhouette raffinée
 * de la Tour de l'Europe (visible au-dessus des toits et dans les trouées de places de Mulhouse).
 */
function paintHorizonVosgesTourLayer(ctx, w, h, groundY) {
  const baseY = Math.min(h, groundY + 6);

  // 1. Chaîne lointaine des Vosges (courbe périodique stricte -> raccord 100 % seamless à x = 0 et x = w)
  // Teinte atmosphérique violette douce avec léger reflet couchant sur les crêtes
  for (let x = 0; x < w; x += 2) {
    const ang = (x / w) * Math.PI * 2;
    const ridge =
      Math.sin(ang * 2 + 0.5) * 16 +
      Math.sin(ang * 5 - 0.8) * 7 +
      Math.cos(ang * 3 + 1.1) * 9;
    const topY = Math.round(baseY - 126 - ridge);
    ctx.fillStyle = 'rgba(182, 108, 126, 0.55)';
    ctx.fillRect(x, topY, 2, 2);
    ctx.fillStyle = '#5a3d73';
    ctx.fillRect(x, topY + 2, 2, baseY - topY - 2);
  }

  // 2. Contreforts des Vosges plus proches (brume crépusculaire violette)
  for (let x = 0; x < w; x += 2) {
    const ang = (x / w) * Math.PI * 2;
    const ridge =
      Math.sin(ang * 3 - 0.4) * 11 +
      Math.cos(ang * 6 + 0.3) * 5;
    const topY = Math.round(baseY - 104 - ridge);
    ctx.fillStyle = 'rgba(146, 86, 118, 0.48)';
    ctx.fillRect(x, topY, 2, 2);
    ctx.fillStyle = '#472f61';
    ctx.fillRect(x, topY + 2, 2, baseY - topY - 2);
  }

  // 3. Silhouette reconnaissable de la Tour de l'Europe (Mulhouse, 100 m, plan triangulaire + couronne panoramique)
  const tx = 316;
  const tourBottom = baseY - 20;
  const tourTop = 28;
  const tourH = tourBottom - tourTop;

  // Corps triangulaire biseauté en perspective atmosphérique crépusculaire
  ctx.fillStyle = '#33224f';
  ctx.fillRect(tx - 15, tourTop + 14, 30, tourH - 14);
  ctx.fillStyle = '#442f66';
  ctx.fillRect(tx - 10, tourTop + 12, 15, tourH - 12);
  ctx.fillStyle = '#624378';
  ctx.fillRect(tx + 5, tourTop + 14, 8, tourH - 14);
  // Reflet couchant chaud sur l'arête droite
  ctx.fillStyle = '#d98f76';
  ctx.fillRect(tx + 13, tourTop + 15, 2, tourH - 15);

  // Couronne supérieure caractéristique (restaurant panoramique tournant + casquette)
  ctx.fillStyle = '#2e1f48';
  ctx.fillRect(tx - 19, tourTop + 6, 38, 8);
  ctx.fillStyle = '#533a70';
  ctx.fillRect(tx - 17, tourTop + 7, 34, 5);
  ctx.fillStyle = '#d98f76';
  ctx.fillRect(tx + 15, tourTop + 7, 2, 5);
  // Bandeau vitré panoramique illuminé
  ctx.fillStyle = '#ffd580';
  for (let wx = tx - 14; wx <= tx + 12; wx += 4) {
    ctx.fillRect(wx, tourTop + 9, 2, 2);
  }
  // Toit pyramidal / noyau technique + antenne + feu rouge d'aviation
  ctx.fillStyle = '#33224f';
  ctx.fillRect(tx - 11, tourTop + 2, 22, 4);
  ctx.fillRect(tx - 5, tourTop - 3, 10, 5);
  ctx.fillRect(tx - 1, tourTop - 13, 2, 10);
  ctx.fillStyle = 'rgba(255, 92, 92, 0.45)';
  ctx.fillRect(tx - 2, tourTop - 16, 4, 4);
  ctx.fillStyle = '#ff6b6b';
  ctx.fillRect(tx - 1, tourTop - 15, 2, 2);

  // Fenêtres pixelisées verticales le long des étages de la Tour de l'Europe
  for (let wy = tourTop + 20; wy < tourBottom - 16; wy += 6) {
    for (let col = 0; col < 4; col++) {
      const wx = tx - 11 + col * 6;
      const lit = ((wy * 3 + col * 7) % 5) === 0;
      ctx.fillStyle = lit ? '#ffd485' : '#26183d';
      ctx.fillRect(wx, wy, 3, 3);
    }
  }

  // 4. Cheminées textiles historiques lointaines (patrimoine industriel de Mulhouse, brume douce)
  const chimneys = [
    { x: 96, h: 38 },
    { x: 118, h: 28 },
    { x: 432, h: 34 },
  ];
  for (const ch of chimneys) {
    const cy = baseY - 88 - ch.h;
    ctx.fillStyle = '#3b2855';
    ctx.fillRect(ch.x, cy, 4, ch.h + 52);
    ctx.fillRect(ch.x - 1, cy, 6, 2);
    ctx.fillStyle = '#8b5779';
    ctx.fillRect(ch.x + 3, cy + 2, 1, ch.h + 24);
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
   * `{ layerIds: ['sky', 'horizon_vosges_tour'] }` pour ne dessiner qu'un sous-ensemble (mode Hybride HD),
   * ou appeler `drawForeground(...)` après le rendu des personnages.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX Position horizontale monde de la caméra
   * @param {number} [canvasWidth=480]
   * @param {number} [canvasHeight=270]
   * @param {Object} [options]
   * @param {'background'|'foreground'|'all'} [options.pass='background']
   * @param {string[]|null} [options.layerIds=null]
   * @param {number|null} [options.maxSpeedFactor=null]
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
    const layerIds = Array.isArray(options.layerIds) ? options.layerIds : null;
    const maxSpeedFactor =
      typeof options.maxSpeedFactor === 'number' ? options.maxSpeedFactor : null;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    for (const layer of this.parallaxLayers) {
      if (layer.enabled === false) continue;
      const layerPass = layer.pass || 'background';
      if (layerPass === 'foreground' && !this.enableForeground) continue;
      if (pass !== 'all' && layerPass !== pass) continue;
      if (layerIds && !layerIds.includes(layer.id)) continue;
      if (maxSpeedFactor !== null && layer.speedFactor > maxSpeedFactor) continue;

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
