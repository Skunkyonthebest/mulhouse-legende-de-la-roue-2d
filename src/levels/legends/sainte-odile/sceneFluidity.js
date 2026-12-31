// Système de fluidité visuelle & transitions — « Mont Sainte-Odile »
// 100 % non destructif (ne modifie aucun PNG), pixel-perfect 480x270 (imageSmoothingEnabled = false) :
// 1. Découpage en 7 zones bornées (zéro débordement entre ambiances opposées : jour / Sas / Pompe crépusculaire / Envol)
// 2. Voiles atmosphériques doux (~32 px horizontal / 44 px vertical) en scrolling continu 1:1 pur — zéro effet miroir
// 3. Parallaxe atmosphérique légère (rayons de soleil vosgiens, brume alpine, embruns, pollen doré)
// 4. Contrôleur de transitions douces (fondu thématique 2 temps & fondu enchaîné sur image précédente)

import { VIEW_W, VIEW_H } from '../../../core/camera2d.js';

export const SEAM_BRIDGE_W = 32;
export const VERTICAL_SEAM_BRIDGE_H = 44;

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
 * Rendu atmosphérique léger en scrolling continu 1:1 pur :
 * - Tous les raccords horizontaux intra-zone sont désormais fusionnés directement dans les PNGs (zéro voile gris vertical)
 * - Brume alpine multi-couches douce sur les 2 raccords verticaux de la falaise (y=270 & y=540)
 * - Pollen/embruns légers en parallaxe 1.16x et réchauffement doré progressif vers le Sanctuaire (Tab 18 -> 19)
 */
export class SainteOdileFluidityRenderer {
  /**
   * No-op volontaire : les 13 raccords horizontaux intra-zone sont désormais peints et fusionnés
   * directement dans les PNGs 480x270 (aucun voile gris vertical nécessaire).
   */
  renderHorizontalSeamBridges(_ctx, _scenes, _images, _zone, _camX, _visW) {}

  /**
   * Dessine une brume alpine naturelle multi-couches aux 2 raccords verticaux (y=270 & y=540)
   * sur la falaise 480x810 en 1:1 pur (zéro reflet miroir).
   */
  renderVerticalSeamBridges(ctx, _images, camY, animTime) {
    const seamYs = [270, 540];
    const half = 34;

    for (const seamY of seamYs) {
      if (seamY + half < camY - 16 || seamY - half > camY + VIEW_H + 16) continue;

      // Halo principal de brume vosgienne douce (fondu très large sans bande nette)
      const mist = ctx.createLinearGradient(0, seamY - half, 0, seamY + half);
      mist.addColorStop(0, 'rgba(220, 236, 230, 0)');
      mist.addColorStop(0.32, 'rgba(222, 238, 232, 0.34)');
      mist.addColorStop(0.5, 'rgba(232, 244, 240, 0.62)');
      mist.addColorStop(0.68, 'rgba(222, 238, 232, 0.34)');
      mist.addColorStop(1, 'rgba(220, 236, 230, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, Math.floor(seamY - half), VIEW_W, half * 2);

      // Écharpes de nuages/brume organiques superposées (pixel-art sans bord dur)
      const driftSlow = animTime * 7;
      const driftFast = animTime * 13;
      for (let i = 0; i < 6; i++) {
        const w = 68 + (i % 3) * 28;
        const cx = ((i * 98 + driftSlow) % (VIEW_W + w + 40)) - w;
        const cy = seamY - 12 + (i % 3) * 9 + Math.round(Math.sin(animTime * 0.6 + i) * 3);
        ctx.fillStyle = 'rgba(236, 246, 244, 0.30)';
        ctx.fillRect(Math.floor(cx), Math.floor(cy), w, 6);
        ctx.fillRect(Math.floor(cx + 10), Math.floor(cy - 3), w - 20, 4);
      }
      for (let i = 0; i < 5; i++) {
        const w = 52 + (i % 2) * 24;
        const cx = ((i * 116 - driftFast + 900) % (VIEW_W + w + 40)) - w;
        const cy = seamY - 5 + (i % 2) * 8;
        ctx.fillStyle = 'rgba(246, 252, 250, 0.24)';
        ctx.fillRect(Math.floor(cx), Math.floor(cy), w, 4);
        ctx.fillRect(Math.floor(cx + 8), Math.floor(cy - 2), w - 16, 2);
      }
    }
  }

  /**
   * Lissage atmosphérique doux (plus aucun halo vertical fixé sur les raccords 480 px).
   * Conserve uniquement le réchauffement doré progressif de Tab 18 vers la Délivrance d'Odile (Tab 19).
   */
  renderMidgroundSeamProps(ctx, zone, camX, visW, groundY, _animTime) {
    if (!zone) return;

    if (zone.id === 'zone_sanctuaire') {
      // Tilleuls de la Grande Terrasse & piliers de grès rose cadrant naturellement les 4 raccords du plateau (Tabs 15|16|17|18|19)
      const plateauSeamXs = [7200, 7680, 8160, 8640];
      const baseY = Math.round(groundY || 236);
      for (let idx = 0; idx < plateauSeamXs.length; idx++) {
        const sx = plateauSeamXs[idx];
        if (sx + 48 < camX || sx - 48 > camX + visW) continue;
        ctx.save();
        // Tronc de tilleul (écorce brun-olive 16-bit) masquant la jonction verticale
        ctx.fillStyle = '#3e2d22';
        ctx.fillRect(sx - 6, 68, 12, baseY - 76);
        ctx.fillStyle = '#5c4433';
        ctx.fillRect(sx - 4, 70, 6, baseY - 78);
        ctx.fillStyle = '#795c44';
        ctx.fillRect(sx - 2, 74, 2, baseY - 84);
        // Racines & petit pilier en grès rose au pied du muret
        ctx.fillStyle = '#78503c';
        ctx.fillRect(sx - 10, baseY - 26, 20, 26);
        ctx.fillStyle = '#b67d5e';
        ctx.fillRect(sx - 9, baseY - 25, 18, 24);
        ctx.fillStyle = '#d49e7c';
        ctx.fillRect(sx - 11, baseY - 27, 22, 4);
        ctx.fillStyle = '#5e3c2c';
        ctx.fillRect(sx - 9, baseY - 14, 18, 1);
        ctx.fillRect(sx - 9, baseY - 7, 18, 1);

        // Ramure & feuillage de tilleul en grappes pixel-art (couvre le joint haut sans masquer le sol)
        const clusters = [
          { dx: -24, dy: 28, rx: 22, ry: 18, c: '#354f2b' },
          { dx: 20, dy: 34, rx: 22, ry: 17, c: '#354f2b' },
          { dx: 0, dy: 16, rx: 28, ry: 22, c: '#3f5f32' },
          { dx: -16, dy: 52, rx: 19, ry: 15, c: '#486c36' },
          { dx: 16, dy: 56, rx: 18, ry: 14, c: '#486c36' },
          { dx: -2, dy: 38, rx: 24, ry: 18, c: '#5c823d' },
          { dx: -10, dy: 20, rx: 15, ry: 11, c: '#7a9e48' },
          { dx: 10, dy: 28, rx: 14, ry: 10, c: '#8ab050' },
          { dx: 0, dy: 48, rx: 16, ry: 11, c: '#719644' },
        ];
        for (const cl of clusters) {
          ctx.fillStyle = cl.c;
          ctx.beginPath();
          ctx.ellipse(sx + cl.dx, cl.dy + (idx % 2) * 4, cl.rx, cl.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    if (zone.id === 'zone_sanctuaire' && camX + visW > 8160) {
      const warmRatio = Math.max(0, Math.min(1, (camX + visW * 0.5 - 8160) / 720));
      if (warmRatio > 0.02) {
        ctx.save();
        const grad = ctx.createLinearGradient(Math.floor(camX), 0, Math.floor(camX + visW), VIEW_H);
        grad.addColorStop(0, `rgba(255, 214, 134, ${(warmRatio * 0.11).toFixed(3)})`);
        grad.addColorStop(1, `rgba(255, 178, 102, ${(warmRatio * 0.06).toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(Math.floor(camX - 8), 0, Math.ceil(visW + 16), VIEW_H);
        ctx.restore();
      }
    }
  }

  /**
   * Particules atmosphériques d'avant-plan en parallaxe douce (1.16x) : pollen doré ou embruns fins (2 px).
   * Aucune bande horizontale opaque au ras du sol afin de laisser les dalles 16-bit 100 % nettes.
   */
  renderForegroundParallax(ctx, zone, camX, animTime) {
    if (!zone || zone.id === 'zone_envol' || zone.id === 'zone_sas') return;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    const isTwilight = zone.theme === 'twilight';
    const isSanctuary = zone.theme === 'sanctuary';
    const isSource = zone.theme === 'source';

    const fgX = camX * 1.16;
    const moteColor = isTwilight
      ? 'rgba(255, 200, 128, 0.30)'
      : isSource
        ? 'rgba(218, 248, 255, 0.34)'
        : isSanctuary
          ? 'rgba(255, 238, 176, 0.34)'
          : 'rgba(255, 248, 204, 0.30)';
    ctx.fillStyle = moteColor;

    const span = 520;
    for (let i = 0; i < 10; i++) {
      const worldSeed = i * 53 + animTime * (6 + (i % 3) * 3);
      const sx = Math.floor((((worldSeed - fgX) % span) + span) % span) - 20;
      if (sx < -4 || sx > VIEW_W + 4) continue;
      const sy = Math.floor(
        46 + ((i * 41 + Math.sin(animTime * 1.4 + i) * 10 + animTime * (i % 2 === 0 ? -4 : 5)) % 184 + 184) % 184
      );
      ctx.fillRect(sx, sy, 2, 2);
    }

    ctx.restore();
  }
}
