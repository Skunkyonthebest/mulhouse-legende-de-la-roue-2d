// Système de fluidité visuelle & transitions — « Mont Sainte-Odile »
// 100 % non destructif (ne modifie aucun PNG), pixel-perfect 480x270 (imageSmoothingEnabled = false) :
// 1. Découpage en 7 zones bornées (zéro débordement entre ambiances opposées : jour / Sas / Pompe crépusculaire / Envol)
// 2. Bandes de raccord tramées 16-bit (Bayer 4x4) pré-composées hors-écran aux coutures horizontales & verticales
// 3. Parallaxe naturelle d'avant-plan / plan moyen (sapins des Vosges, rochers de grès, fougères, brume alpine)
// 4. Contrôleur de transitions douces (fondu thématique 2 temps & fondu enchaîné sur image précédente)

import { VIEW_W, VIEW_H } from '../../../core/camera2d.js';

export const SEAM_BRIDGE_W = 88;
export const VERTICAL_SEAM_BRIDGE_H = 52;

// Matrice Bayer 4x4 normalisée (0..15) pour un tramage 16-bit authentique sans flou
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/**
 * 7 zones visuellement cohérentes couvrant les 20 tableaux (0..9600 px).
 * Les transitions intra-zone sont en scrolling continu lissé ;
 * les passages inter-zones utilisent un fondu doux thématique (zéro couture jour/crépuscule).
 */
export const SAINTE_ODILE_ZONES = [
  {
    id: 'zone_foret_mur',
    label: 'Forêt & Mur païen Ouest',
    startOrder: 1,
    endOrder: 7,
    minX: 0,
    maxX: 3360,
    theme: 'forest',
    skyFill: '#c9dfec',
    groundFill: '#3b2b22',
    seamProps: [
      { worldX: 480, kind: 'pine_cluster' },
      { worldX: 960, kind: 'pine_rock' },
      { worldX: 1440, kind: 'sandstone_pine' },
      { worldX: 1920, kind: 'pagan_pillar' },
      { worldX: 2400, kind: 'cliff_spruce' },
      { worldX: 2880, kind: 'stele_pine' },
    ],
  },
  {
    id: 'zone_arche',
    label: 'L’Arche du Mur païen',
    startOrder: 8,
    endOrder: 8,
    minX: 3360,
    maxX: 3840,
    theme: 'arch',
    skyFill: '#c9dfec',
    groundFill: '#4a382c',
    seamProps: [],
  },
  {
    id: 'zone_sas',
    label: 'Ouverture du Sas',
    startOrder: 9,
    endOrder: 9,
    minX: 3840,
    maxX: 4320,
    theme: 'sas',
    skyFill: '#3c312a',
    groundFill: '#2f2622',
    seamProps: [],
  },
  {
    id: 'zone_source',
    label: 'Sentier escarpé & Source',
    startOrder: 10,
    endOrder: 13,
    minX: 4320,
    maxX: 6240,
    theme: 'source',
    skyFill: '#c4deee',
    groundFill: '#383029',
    seamProps: [
      { worldX: 4800, kind: 'cliff_spruce' },
      { worldX: 5280, kind: 'moss_boulder' },
      { worldX: 5760, kind: 'cascade_mist' },
    ],
  },
  {
    id: 'zone_pompe',
    label: 'Salle de la Pompe',
    startOrder: 14,
    endOrder: 14,
    minX: 6240,
    maxX: 6720,
    theme: 'twilight',
    skyFill: '#2e203d',
    groundFill: '#2a2224',
    seamProps: [],
  },
  {
    id: 'zone_sanctuaire',
    label: 'Montée & Sanctuaire du Hohenbourg',
    startOrder: 15,
    endOrder: 19,
    minX: 6720,
    maxX: 9120,
    theme: 'sanctuary',
    skyFill: '#d2e2ed',
    groundFill: '#44352c',
    seamProps: [
      { worldX: 7200, kind: 'sandstone_pine' },
      { worldX: 7680, kind: 'abbey_pillar' },
      { worldX: 8160, kind: 'abbey_arch_column' },
      { worldX: 8640, kind: 'golden_sanctuary_glow' },
    ],
  },
  {
    id: 'zone_envol',
    label: 'L’Envol avec Bob',
    startOrder: 20,
    endOrder: 20,
    minX: 9120,
    maxX: 9600,
    theme: 'sunset',
    skyFill: '#f3a464',
    groundFill: '#6d3e49',
    seamProps: [],
  },
];

// Palettes RGB des fondus thématiques entre zones
export const TRANSITION_THEMES = {
  forest_mist: { rgb: [204, 224, 214], label: 'Vers la Falaise' },
  golden_arch: { rgb: [248, 228, 174], label: 'Passage de l’Arche' },
  sunlit_exit: { rgb: [224, 238, 246], label: 'Vers la Vallée' },
  twilight_pump: { rgb: [42, 28, 58], label: 'Salle de la Pompe' },
  dawn_sanctuary: { rgb: [226, 236, 240], label: 'Montée du Hohenbourg' },
  sunset_flight: { rgb: [255, 204, 122], label: 'Envol sur les Vosges' },
};

export function getZoneForOrder(order) {
  const ord = Math.max(1, Math.min(20, Math.floor(Number(order) || 1)));
  return (
    SAINTE_ODILE_ZONES.find((z) => ord >= z.startOrder && ord <= z.endOrder) ||
    SAINTE_ODILE_ZONES[0]
  );
}

export function getZoneForX(worldX) {
  const x = Math.max(0, Number(worldX) || 0);
  for (const z of SAINTE_ODILE_ZONES) {
    if (x >= z.minX && x < z.maxX) return z;
  }
  return SAINTE_ODILE_ZONES[SAINTE_ODILE_ZONES.length - 1];
}

/**
 * Calcule la position caméra bornée strictement à l'intérieur d'une zone donnée
 * afin qu'aucune ambiance adjacente (ex. Salle de la Pompe crépusculaire) ne déborde.
 */
export function clampCameraToZone(camX, zone, visW = VIEW_W) {
  if (!zone) return Math.max(0, camX);
  const span = zone.maxX - zone.minX;
  const maxCamX = span > visW ? zone.maxX - visW : zone.minX;
  return Math.max(zone.minX, Math.min(maxCamX, camX));
}

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function createOffscreenCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/**
 * Construit hors-écran une bande de raccord horizontale 16-bit (64x270) entre deux tableaux adjacents.
 * Combine échantillonnage miroir local (sans étirement en rayures) + harmonisation douce + tramage Bayer 4x4.
 * Les colonnes extrêmes (x=0 et x=63) correspondent à 100 % aux tableaux source : zéro nouvelle couture !
 */
export function buildHorizontalSeamBridge(imgLeft, imgRight, width = SEAM_BRIDGE_W, height = VIEW_H) {
  if (!imgLeft || !imgRight || !imgLeft.naturalWidth || !imgRight.naturalWidth) return null;
  const half = Math.floor(width / 2);

  const srcL = createOffscreenCanvas(half, height);
  const srcR = createOffscreenCanvas(half, height);
  const out = createOffscreenCanvas(width, height);
  if (!srcL || !srcR || !out) return null;

  const ctxL = srcL.getContext('2d', { willReadFrequently: true });
  const ctxR = srcR.getContext('2d', { willReadFrequently: true });
  const ctxO = out.getContext('2d');
  if (!ctxL || !ctxR || !ctxO) return null;

  ctxL.imageSmoothingEnabled = false;
  ctxR.imageSmoothingEnabled = false;
  ctxO.imageSmoothingEnabled = false;

  // Extrait les 32 px droits de imgLeft et 32 px gauches de imgRight à l'échelle 480x270
  const lw = imgLeft.naturalWidth;
  const lh = imgLeft.naturalHeight;
  const rw = imgRight.naturalWidth;
  const rh = imgRight.naturalHeight;
  const sliceSrcL = Math.max(1, Math.round((half / VIEW_W) * lw));
  const sliceSrcR = Math.max(1, Math.round((half / VIEW_W) * rw));

  ctxL.drawImage(imgLeft, lw - sliceSrcL, 0, sliceSrcL, lh, 0, 0, half, height);
  ctxR.drawImage(imgRight, 0, 0, sliceSrcR, rh, 0, 0, half, height);

  let dataL;
  let dataR;
  try {
    dataL = ctxL.getImageData(0, 0, half, height).data;
    dataR = ctxR.getImageData(0, 0, half, height).data;
  } catch {
    return null;
  }

  const outImg = ctxO.createImageData(width, height);
  const dst = outImg.data;

  for (let y = 0; y < height; y++) {
    const rowOffL = y * half * 4;
    const rowOffR = y * half * 4;
    const rowOffO = y * width * 4;
    const by = y & 3;
    // Le sentier au sol (y >= 224) fond encore plus doucement pour un sol parfaitement continu
    const isGroundBand = y >= 224;

    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      const baseT = smoothstep(u);

      // Échantillonnage miroir doux au-delà du centre pour préserver le grain pixel-art
      const lx = x < half ? x : Math.max(0, half - 1 - (x - half));
      const rx = x >= half ? x - half : Math.min(half - 1, half - 1 - x);

      const idxL = rowOffL + lx * 4;
      const idxR = rowOffR + rx * 4;

      // Léger décalage tramé Bayer 4x4 (accentue l'esthétique 16-bit sans créer de damier agressif)
      const bayer = (BAYER_4X4[by][x & 3] / 15) - 0.5; // -0.5 .. +0.5
      const ditherAmp = (isGroundBand ? 0.1 : 0.16) * (4 * baseT * (1 - baseT));
      const t = Math.max(0, Math.min(1, baseT + bayer * ditherAmp));
      const inv = 1 - t;

      // Quantisation légère 16-bit (pas de 4) uniquement au cœur du raccord pour rester net et pixel-art
      const r = dataL[idxL] * inv + dataR[idxR] * t;
      const g = dataL[idxL + 1] * inv + dataR[idxR + 1] * t;
      const b = dataL[idxL + 2] * inv + dataR[idxR + 2] * t;

      const idxO = rowOffO + x * 4;
      if (x === 0 || x === width - 1) {
        dst[idxO] = Math.round(r);
        dst[idxO + 1] = Math.round(g);
        dst[idxO + 2] = Math.round(b);
      } else {
        dst[idxO] = Math.min(255, Math.round(r / 4) * 4);
        dst[idxO + 1] = Math.min(255, Math.round(g / 4) * 4);
        dst[idxO + 2] = Math.min(255, Math.round(b / 4) * 4);
      }
      dst[idxO + 3] = 255;
    }
  }

  ctxO.putImageData(outImg, 0, 0);
  return out;
}

/**
 * Construit hors-écran une bande de raccord verticale 16-bit (480x48) entre deux écrans empilés
 * de la Grande Falaise (climb-03 <-> climb-02 et climb-02 <-> climb-01).
 */
export function buildVerticalSeamBridge(imgTop, imgBottom, width = VIEW_W, height = VERTICAL_SEAM_BRIDGE_H) {
  if (!imgTop || !imgBottom || !imgTop.naturalWidth || !imgBottom.naturalWidth) return null;
  const half = Math.floor(height / 2);

  const srcT = createOffscreenCanvas(width, half);
  const srcB = createOffscreenCanvas(width, half);
  const out = createOffscreenCanvas(width, height);
  if (!srcT || !srcB || !out) return null;

  const ctxT = srcT.getContext('2d', { willReadFrequently: true });
  const ctxB = srcB.getContext('2d', { willReadFrequently: true });
  const ctxO = out.getContext('2d');
  if (!ctxT || !ctxB || !ctxO) return null;

  ctxT.imageSmoothingEnabled = false;
  ctxB.imageSmoothingEnabled = false;
  ctxO.imageSmoothingEnabled = false;

  const tw = imgTop.naturalWidth;
  const th = imgTop.naturalHeight;
  const bw = imgBottom.naturalWidth;
  const bh = imgBottom.naturalHeight;
  const sliceT = Math.max(1, Math.round((half / VIEW_H) * th));
  const sliceB = Math.max(1, Math.round((half / VIEW_H) * bh));

  ctxT.drawImage(imgTop, 0, th - sliceT, tw, sliceT, 0, 0, width, half);
  ctxB.drawImage(imgBottom, 0, 0, bw, sliceB, 0, 0, width, half);

  let dataT;
  let dataB;
  try {
    dataT = ctxT.getImageData(0, 0, width, half).data;
    dataB = ctxB.getImageData(0, 0, width, half).data;
  } catch {
    return null;
  }

  const outImg = ctxO.createImageData(width, height);
  const dst = outImg.data;

  for (let y = 0; y < height; y++) {
    const u = y / (height - 1);
    const baseT = smoothstep(u);
    const ty = y < half ? y : Math.max(0, half - 1 - (y - half));
    const bySrc = y >= half ? y - half : Math.min(half - 1, half - 1 - y);
    const rowOffT = ty * width * 4;
    const rowOffB = bySrc * width * 4;
    const rowOffO = y * width * 4;
    const by = y & 3;

    for (let x = 0; x < width; x++) {
      const bayer = (BAYER_4X4[by][x & 3] / 15) - 0.5;
      const ditherAmp = 0.16 * (4 * baseT * (1 - baseT));
      const t = Math.max(0, Math.min(1, baseT + bayer * ditherAmp));
      const inv = 1 - t;

      const idxT = rowOffT + x * 4;
      const idxB = rowOffB + x * 4;
      const idxO = rowOffO + x * 4;

      const r = dataT[idxT] * inv + dataB[idxB] * t;
      const g = dataT[idxT + 1] * inv + dataB[idxB + 1] * t;
      const b = dataT[idxT + 2] * inv + dataB[idxB + 2] * t;

      if (y === 0 || y === height - 1) {
        dst[idxO] = Math.round(r);
        dst[idxO + 1] = Math.round(g);
        dst[idxO + 2] = Math.round(b);
      } else {
        dst[idxO] = Math.min(255, Math.round(r / 4) * 4);
        dst[idxO + 1] = Math.min(255, Math.round(g / 4) * 4);
        dst[idxO + 2] = Math.min(255, Math.round(b / 4) * 4);
      }
      dst[idxO + 3] = 255;
    }
  }

  ctxO.putImageData(outImg, 0, 0);
  return out;
}

/**
 * Contrôleur de transitions douces entre zones (fondu 2 temps ou fondu enchaîné sur image précédente).
 */
export class ZoneTransitionController {
  constructor() {
    this.reset();
  }

  reset() {
    this.active = false;
    this.mode = 'none'; // 'two_stage' | 'crossfade'
    this.phase = 'idle'; // 'out' | 'in' | 'crossfade'
    this.timer = 0;
    this.outDuration = 0.24;
    this.inDuration = 0.28;
    this.themeKey = 'golden_arch';
    this.onMidpoint = null;
    this._midpointFired = false;
    this.prevImage = null;
  }

  isBlockingInput() {
    return this.active && this.mode === 'two_stage' && this.phase === 'out';
  }

  /**
   * Fondu 2 temps (fade-out -> bascule zone/joueur/caméra -> fade-in).
   * Empêche toute coupure sèche lors d'un changement d'ambiance.
   */
  startTwoStage(themeKey, onMidpoint, { outDuration = 0.24, inDuration = 0.28 } = {}) {
    this.active = true;
    this.mode = 'two_stage';
    this.phase = 'out';
    this.timer = 0;
    this.outDuration = outDuration;
    this.inDuration = inDuration;
    this.themeKey = themeKey || 'golden_arch';
    this.onMidpoint = onMidpoint || null;
    this._midpointFired = false;
    this.prevImage = null;
  }

  /**
   * Fondu enchaîné direct depuis une image de décor précédente + voile thématique lumineux.
   * Idéal quand la phase suivante doit être immédiatement active (Escalade, Envol Bob).
   */
  startCrossfade(themeKey, prevImage = null, duration = 0.62) {
    this.active = true;
    this.mode = 'crossfade';
    this.phase = 'crossfade';
    this.timer = 0;
    this.inDuration = duration;
    this.themeKey = themeKey || 'forest_mist';
    this.onMidpoint = null;
    this._midpointFired = true;
    this.prevImage = prevImage || null;
  }

  update(dt) {
    if (!this.active) return false;
    this.timer += dt;

    if (this.mode === 'two_stage') {
      if (this.phase === 'out') {
        if (this.timer >= this.outDuration) {
          this.phase = 'in';
          this.timer = 0;
          if (!this._midpointFired) {
            this._midpointFired = true;
            if (typeof this.onMidpoint === 'function') {
              const cb = this.onMidpoint;
              this.onMidpoint = null;
              cb();
            }
          }
        }
      } else if (this.phase === 'in') {
        if (this.timer >= this.inDuration) {
          this.reset();
          return true;
        }
      }
      return false;
    }

    if (this.mode === 'crossfade') {
      if (this.timer >= this.inDuration) {
        this.reset();
        return true;
      }
    }
    return false;
  }

  render(ctx) {
    if (!this.active) return;
    const theme = TRANSITION_THEMES[this.themeKey] || TRANSITION_THEMES.golden_arch;
    const [r, g, b] = theme.rgb;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (this.mode === 'two_stage') {
      let alpha = 0;
      if (this.phase === 'out') {
        alpha = smoothstep(this.timer / Math.max(0.01, this.outDuration));
      } else {
        alpha = 1 - smoothstep(this.timer / Math.max(0.01, this.inDuration));
      }
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      // Doux voile radial lumineux au pic du fondu
      if (alpha > 0.25) {
        const glow = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 24, VIEW_W / 2, VIEW_H / 2, 250);
        glow.addColorStop(0, `rgba(255, 252, 236, ${(alpha * 0.22).toFixed(3)})`);
        glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
    } else if (this.mode === 'crossfade') {
      const progress = Math.max(0, Math.min(1, this.timer / Math.max(0.01, this.inDuration)));
      const imgAlpha = Math.max(0, 1 - smoothstep(progress * 1.25));
      if (this.prevImage && this.prevImage.naturalWidth > 0 && imgAlpha > 0.01) {
        ctx.globalAlpha = imgAlpha;
        ctx.drawImage(this.prevImage, 0, 0, VIEW_W, VIEW_H);
        ctx.globalAlpha = 1;
      }
      // Crête de brume/lumière douce au premier tiers du fondu enchaîné
      const veilAlpha = Math.sin(progress * Math.PI) * 0.42;
      if (veilAlpha > 0.01) {
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${veilAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
    }

    ctx.restore();
  }
}

/**
 * Cache paresseux des bandes de raccord 16-bit + rendu des éléments naturels de plan moyen
 * et d'avant-plan en parallaxe pour unifier les tableaux d'une même zone.
 */
export class SainteOdileFluidityRenderer {
  constructor() {
    this.hBridges = new Map();
    this.vBridges = new Map();
  }

  /**
   * Dessine les bandes de jonction tramées 16-bit sur chaque couture intra-zone visible.
   */
  renderHorizontalSeamBridges(ctx, scenes, images, zone, camX, visW) {
    if (!zone || zone.endOrder <= zone.startOrder) return;

    for (let ord = zone.startOrder; ord < zone.endOrder; ord++) {
      const scL = scenes[ord - 1];
      const scR = scenes[ord];
      if (!scL || !scR) continue;
      const seamX = scR.worldX;
      const half = Math.floor(SEAM_BRIDGE_W / 2);
      if (seamX + half < camX - 8 || seamX - half > camX + visW + 8) continue;

      const key = `${scL.id}__${scR.id}`;
      let bridge = this.hBridges.get(key);
      if (!bridge) {
        const imgL = images.get(scL.id);
        const imgR = images.get(scR.id);
        if (imgL && imgR && imgL.naturalWidth > 0 && imgR.naturalWidth > 0) {
          bridge = buildHorizontalSeamBridge(imgL, imgR, SEAM_BRIDGE_W, VIEW_H);
          if (bridge) this.hBridges.set(key, bridge);
        }
      }

      if (bridge) {
        ctx.drawImage(bridge, Math.floor(seamX - half), 0);
      } else {
        // Fallback léger en cas d'image non encore chargée ou environnement headless
        const g = ctx.createLinearGradient(seamX - 24, 0, seamX + 24, 0);
        g.addColorStop(0, 'rgba(220, 232, 224, 0)');
        g.addColorStop(0.5, 'rgba(220, 232, 224, 0.24)');
        g.addColorStop(1, 'rgba(220, 232, 224, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(Math.floor(seamX - 24), 0, 48, VIEW_H);
      }
    }
  }

  /**
   * Dessine les 2 raccords verticaux tramés 16-bit + brume alpine animée sur la falaise 480x810.
   */
  renderVerticalSeamBridges(ctx, images, camY, animTime) {
    const pairs = [
      { seamY: 270, topId: 'climb-03-crete-arche', botId: 'climb-02-paroi-gres' },
      { seamY: 540, topId: 'climb-02-paroi-gres', botId: 'climb-01-pied-falaise' },
    ];
    const half = Math.floor(VERTICAL_SEAM_BRIDGE_H / 2);

    for (const pair of pairs) {
      if (pair.seamY + half < camY - 12 || pair.seamY - half > camY + VIEW_H + 12) continue;
      const key = `${pair.topId}__${pair.botId}`;
      let bridge = this.vBridges.get(key);
      if (!bridge) {
        const imgT = images.get(pair.topId);
        const imgB = images.get(pair.botId);
        if (imgT && imgB && imgT.naturalWidth > 0 && imgB.naturalWidth > 0) {
          bridge = buildVerticalSeamBridge(imgT, imgB, VIEW_W, VERTICAL_SEAM_BRIDGE_H);
          if (bridge) this.vBridges.set(key, bridge);
        }
      }
      if (bridge) {
        ctx.drawImage(bridge, 0, Math.floor(pair.seamY - half));
      }

      // Écharpes de brume alpine vivante glissant doucement le long de la couture rocheuse
      const drift = Math.sin(animTime * 0.7 + pair.seamY * 0.01) * 18;
      const mist = ctx.createLinearGradient(0, pair.seamY - 22, 0, pair.seamY + 22);
      mist.addColorStop(0, 'rgba(224, 238, 232, 0)');
      mist.addColorStop(0.5, 'rgba(224, 238, 232, 0.28)');
      mist.addColorStop(1, 'rgba(224, 238, 232, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, Math.floor(pair.seamY - 22), VIEW_W, 44);

      ctx.fillStyle = 'rgba(240, 248, 245, 0.16)';
      for (let i = 0; i < 4; i++) {
        const wx = ((i * 132 + drift + animTime * 11) % (VIEW_W + 80)) - 40;
        const wy = pair.seamY - 6 + ((i % 2) * 8);
        ctx.fillRect(Math.floor(wx), Math.floor(wy), 58 + (i % 3) * 18, 4);
        ctx.fillRect(Math.floor(wx + 8), Math.floor(wy - 2), 38 + (i % 2) * 16, 2);
      }
    }
  }

  /**
   * Atmosphère lumineuse de plan moyen dessinée DERRIÈRE les personnages sur les coutures intra-zone
   * (rayons de soleil diagonaux dans les sapins, brume vosgienne, embruns de source, lumière dorée).
   * S'harmonise à 100 % avec les décors peints 16-bit sans aucun bloc géométrique étranger.
   */
  renderMidgroundSeamProps(ctx, zone, camX, visW, groundY, animTime) {
    if (!zone || !zone.seamProps || zone.seamProps.length === 0) return;

    ctx.save();
    for (const prop of zone.seamProps) {
      const sx = Math.floor(prop.worldX);
      if (sx + 80 < camX || sx - 80 > camX + visW) continue;

      switch (prop.kind) {
        case 'pine_cluster':
        case 'pine_rock':
        case 'sandstone_pine':
        case 'cliff_spruce':
          this._drawForestSunbeamSeam(ctx, sx, groundY, animTime);
          break;
        case 'pagan_pillar':
        case 'stele_pine':
          this._drawAlpineMistSeam(ctx, sx, groundY, animTime);
          break;
        case 'moss_boulder':
        case 'cascade_mist':
          this._drawCascadeMistSeam(ctx, sx, groundY, animTime);
          break;
        case 'abbey_pillar':
        case 'abbey_arch_column':
        case 'golden_sanctuary_glow':
          this._drawSanctuaryGlowSeam(ctx, sx, animTime);
          break;
        default:
          break;
      }
    }

    // Lissage atmosphérique progressif vers la lumière dorée du Sanctuaire (Tab 18 -> Tab 19)
    if (zone.id === 'zone_sanctuaire' && camX + visW > 8160) {
      const warmRatio = Math.max(0, Math.min(1, (camX + visW * 0.5 - 8160) / 720));
      if (warmRatio > 0.02) {
        const grad = ctx.createLinearGradient(Math.floor(camX), 0, Math.floor(camX + visW), VIEW_H);
        grad.addColorStop(0, `rgba(255, 214, 134, ${(warmRatio * 0.14).toFixed(3)})`);
        grad.addColorStop(1, `rgba(255, 178, 102, ${(warmRatio * 0.08).toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(Math.floor(camX - 8), 0, Math.ceil(visW + 16), VIEW_H);
      }
    }

    ctx.restore();
  }

  _drawForestSunbeamSeam(ctx, sx, groundY, animTime) {
    // Doux rayons de soleil obliques filtrant entre les sapins vosgiens + brume de sous-bois
    const pulse = 0.085 + 0.025 * Math.sin(animTime * 1.3 + sx * 0.01);
    const ray = ctx.createLinearGradient(sx - 26, 0, sx + 32, groundY);
    ray.addColorStop(0, `rgba(255, 246, 208, ${(pulse * 1.35).toFixed(3)})`);
    ray.addColorStop(0.65, `rgba(244, 246, 224, ${pulse.toFixed(3)})`);
    ray.addColorStop(1, 'rgba(244, 246, 224, 0)');

    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(sx - 28, 0);
    ctx.lineTo(sx + 10, 0);
    ctx.lineTo(sx + 42, groundY);
    ctx.lineTo(sx - 6, groundY);
    ctx.closePath();
    ctx.fill();

    // Voile de brume légère à ras du sentier qui unifie la palette des deux tableaux
    const lowMist = ctx.createLinearGradient(sx - 44, groundY - 26, sx + 44, groundY - 26);
    lowMist.addColorStop(0, 'rgba(232, 242, 228, 0)');
    lowMist.addColorStop(0.5, 'rgba(232, 242, 228, 0.12)');
    lowMist.addColorStop(1, 'rgba(232, 242, 228, 0)');
    ctx.fillStyle = lowMist;
    ctx.fillRect(sx - 44, groundY - 30, 88, 28);
  }

  _drawAlpineMistSeam(ctx, sx, groundY, animTime) {
    // Voile de brume vosgienne légère sur les crêtes du Mur païen
    const pulse = 0.16 + 0.04 * Math.sin(animTime * 1.1 + sx * 0.01);
    const mist = ctx.createLinearGradient(sx - 42, 0, sx + 42, 0);
    mist.addColorStop(0, 'rgba(224, 236, 230, 0)');
    mist.addColorStop(0.5, `rgba(224, 236, 230, ${pulse.toFixed(3)})`);
    mist.addColorStop(1, 'rgba(224, 236, 230, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(sx - 42, 0, 84, groundY);
  }

  _drawCascadeMistSeam(ctx, sx, groundY, animTime) {
    // Voile de bruine lumineuse entre les abords de la Source et la Source libérée
    const pulse = 0.20 + 0.05 * Math.sin(animTime * 2.0 + sx * 0.01);
    const mist = ctx.createLinearGradient(sx - 42, 0, sx + 42, 0);
    mist.addColorStop(0, 'rgba(205, 238, 252, 0)');
    mist.addColorStop(0.5, `rgba(205, 238, 252, ${pulse.toFixed(3)})`);
    mist.addColorStop(1, 'rgba(205, 238, 252, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(sx - 42, 0, 84, groundY);

    ctx.fillStyle = 'rgba(240, 252, 255, 0.34)';
    for (let i = 0; i < 6; i++) {
      const px = sx - 20 + ((i * 9 + Math.floor(animTime * 14)) % 40);
      const py = 54 + ((i * 31 + Math.floor(animTime * 20)) % 166);
      ctx.fillRect(px, py, 2, 2);
    }
  }

  _drawSanctuaryGlowSeam(ctx, sx, animTime) {
    // Rayon doré de fin d'après-midi adoucissant les raccords du Sanctuaire de Hohenbourg
    const pulse = 0.14 + 0.04 * Math.sin(animTime * 1.6 + sx * 0.01);
    const g = ctx.createLinearGradient(sx - 42, 0, sx + 42, 0);
    g.addColorStop(0, 'rgba(255, 224, 148, 0)');
    g.addColorStop(0.5, `rgba(255, 224, 148, ${pulse.toFixed(3)})`);
    g.addColorStop(1, 'rgba(255, 224, 148, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - 42, 0, 84, VIEW_H);
  }

  /**
   * Couche d'avant-plan atmosphérique en parallaxe douce (1.16x) dessinée EN ESPACE ÉCRAN après les entités :
   * fines écharpes de brume alpine + pollen doré / aiguilles de sapin / embruns de 2 px donnant une vraie
   * sensation de profondeur et de défilement continu, sans aucun bloc géométrique.
   */
  renderForegroundParallax(ctx, zone, camX, animTime) {
    if (!zone || zone.id === 'zone_envol' || zone.id === 'zone_sas') return;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    const isTwilight = zone.theme === 'twilight';
    const isSanctuary = zone.theme === 'sanctuary';
    const isSource = zone.theme === 'source';

    // 1. Nappes de brume vosgienne légères glissant doucement le long du sol (y = 236..248)
    const mistScroll = ((camX * 0.32 + animTime * 11) % 240 + 240) % 240;
    ctx.fillStyle = isTwilight
      ? 'rgba(138, 102, 180, 0.09)'
      : isSanctuary
        ? 'rgba(255, 236, 194, 0.09)'
        : isSource
          ? 'rgba(202, 236, 250, 0.11)'
          : 'rgba(232, 244, 236, 0.09)';
    for (let i = -1; i < 4; i++) {
      const mx = Math.floor(i * 240 - mistScroll);
      ctx.fillRect(mx, 238, 118, 4);
      ctx.fillRect(mx + 18, 235, 76, 3);
      ctx.fillRect(mx + 42, 242, 92, 3);
    }

    // 2. Particules d'avant-plan en parallaxe 1.16x (pollen doré, embruns fins ou feuilles vosgiennes 2 px)
    const fgX = camX * 1.16;
    const moteColor = isTwilight
      ? 'rgba(255, 200, 128, 0.34)'
      : isSource
        ? 'rgba(218, 248, 255, 0.38)'
        : isSanctuary
          ? 'rgba(255, 238, 176, 0.38)'
          : 'rgba(255, 248, 204, 0.34)';
    ctx.fillStyle = moteColor;

    const span = 520;
    for (let i = 0; i < 12; i++) {
      const worldSeed = i * 47 + animTime * (6 + (i % 3) * 3);
      const sx = Math.floor((((worldSeed - fgX) % span) + span) % span) - 20;
      if (sx < -4 || sx > VIEW_W + 4) continue;
      const sy = Math.floor(
        46 + ((i * 39 + Math.sin(animTime * 1.4 + i) * 10 + animTime * (i % 2 === 0 ? -4 : 5)) % 192 + 192) % 192
      );
      ctx.fillRect(sx, sy, 2, 2);
    }

    ctx.restore();
  }
}
