// Bandeau Cut-In géant BD / Arcade 16-bit (480x270 pixel-perfect) au lancement d'un Super :
// - Skunk : BAWAWWW ! (or / ambre)
// - Poppy : DASH !    (bleu électrique / cyan)
// - Coco  : ZOOMIE !  (cyan / magenta ninja)
// Placé en zone haute-milieu (y ≈ 64..148) pour rester sous le HUD et dégager totalement les pavés et les héros.

import { VIEW_W } from '../core/camera2d.js';

export const SUPER_CUTIN_THEMES = {
  skunk: {
    id: 'skunk',
    word: 'BAWAWWW !',
    portraitKey: 'portrait_skunk',
    fontSize: 42,
    bandTop: 'rgba(134, 54, 8, 0.90)',
    bandBot: 'rgba(26, 12, 8, 0.92)',
    border: '#ffca28',
    accent: '#ff8f00',
    textTop: '#fffde7',
    textMid: '#ffca28',
    textBot: '#ff6f00',
    speedLine: '#ffe082',
    cardBgTop: '#5e2c0c',
    cardBgBot: '#f57c00',
  },
  poppy: {
    id: 'poppy',
    word: 'PATOUNE !',
    portraitKey: 'portrait_poppy',
    fontSize: 44,
    bandTop: 'rgba(136, 24, 86, 0.90)',
    bandBot: 'rgba(10, 26, 56, 0.92)',
    border: '#ff80ab',
    accent: '#4fc3f7',
    textTop: '#ffffff',
    textMid: '#ff80ab',
    textBot: '#4fc3f7',
    speedLine: '#fce4ec',
    cardBgTop: '#6a1b4d',
    cardBgBot: '#0288d1',
  },
  coco: {
    id: 'coco',
    word: 'ZOOMIE !',
    portraitKey: 'portrait_coco',
    fontSize: 48,
    bandTop: 'rgba(92, 16, 126, 0.90)',
    bandBot: 'rgba(16, 12, 38, 0.92)',
    border: '#80deea',
    accent: '#e040fb',
    textTop: '#ffffff',
    textMid: '#80deea',
    textBot: '#e040fb',
    speedLine: '#f48fb1',
    cardBgTop: '#311b92',
    cardBgBot: '#ab47bc',
  },
};

const SLAM_DURATION = 0.14;
const HOLD_DURATION = 0.86;
const FADE_DURATION = 0.22;
const TOTAL_DURATION = SLAM_DURATION + HOLD_DURATION + FADE_DURATION; // 1.22 s

function easeOutBack(t) {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export class SuperCutInBanner {
  constructor() {
    this.active = false;
    this.catId = null;
    this.theme = null;
    this.elapsed = 0;
    this.duration = TOTAL_DURATION;
    this.lastRenderStamp = 0;
  }

  reset() {
    this.active = false;
    this.catId = null;
    this.theme = null;
    this.elapsed = 0;
    this.lastRenderStamp = 0;
  }

  isActive() {
    return this.active;
  }

  trigger(catId) {
    const theme = SUPER_CUTIN_THEMES[catId];
    if (!theme) return false;
    this.active = true;
    this.catId = theme.id;
    this.theme = theme;
    this.elapsed = 0;
    this.duration = TOTAL_DURATION;
    this.lastRenderStamp = typeof performance !== 'undefined' ? performance.now() : 0;
    return true;
  }

  update(dt) {
    if (!this.active) return false;
    this.elapsed += Math.max(0, dt);
    if (this.elapsed >= this.duration) {
      this.reset();
      return false;
    }
    return true;
  }

  /**
   * Avance en temps réel même pendant le micro freeze-frame (hit-stop de 0,14 s) lors du rendu.
   */
  syncDuringFreeze() {
    if (!this.active || typeof performance === 'undefined') return;
    const now = performance.now();
    if (this.lastRenderStamp > 0) {
      const realDt = Math.min(0.05, Math.max(0, (now - this.lastRenderStamp) / 1000));
      if (realDt > 0) {
        this.update(realDt);
      }
    }
    this.lastRenderStamp = now;
  }

  getSnapshot() {
    return {
      active: this.active,
      catId: this.catId,
      word: this.theme?.word || '',
      elapsed: Number(this.elapsed.toFixed(3)),
      duration: this.duration,
    };
  }

  render(ctx, assets) {
    if (!this.active || !this.theme) return;
    const theme = this.theme;
    const t = this.elapsed;

    const slamP = Math.min(1, t / SLAM_DURATION);
    const fadeStart = SLAM_DURATION + HOLD_DURATION;
    const fadeP = t > fadeStart ? Math.min(1, (t - fadeStart) / FADE_DURATION) : 0;
    const alpha = 1 - easeOutCubic(fadeP);
    if (alpha <= 0.01) return;

    const bandY = 66;
    const bandH = 74;
    const centerY = bandY + Math.floor(bandH / 2);

    // Effet vibration courte pendant le slam d'impact (0 -> 0,24 s)
    const shakeMag = t < 0.24 ? (1 - t / 0.24) * 2.5 : 0;
    const jx = shakeMag > 0.2 ? Math.round(Math.sin(t * 95) * shakeMag) : 0;
    const jy = shakeMag > 0.2 ? Math.round(Math.cos(t * 110) * shakeMag) : 0;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = alpha;

    // 1. Bandeau plein écran speed-lines translucide (y = 66..140, bien sous le HUD et au-dessus des pavés)
    const bandScaleY = slamP < 1 ? 0.25 + 0.75 * easeOutCubic(slamP) : 1;
    const curBandH = Math.max(8, Math.round(bandH * bandScaleY));
    const curBandY = Math.floor(centerY - curBandH / 2) + jy;

    const bandGrad = ctx.createLinearGradient(0, curBandY, 0, curBandY + curBandH);
    bandGrad.addColorStop(0, theme.bandTop);
    bandGrad.addColorStop(1, theme.bandBot);
    ctx.fillStyle = bandGrad;
    ctx.fillRect(0, curBandY, VIEW_W, curBandH);

    // Speed-lines dynamiques façon manga / arcade 16-bit
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, curBandY + 3, VIEW_W, Math.max(2, curBandH - 6));
    ctx.clip();
    const speedScroll = Math.floor(t * 920);
    for (let i = 0; i < 14; i++) {
      const ly = curBandY + 5 + ((i * 19) % Math.max(10, curBandH - 10));
      const lw = 54 + (i % 4) * 34;
      const lx = ((i * 97 + speedScroll) % (VIEW_W + lw)) - lw;
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : theme.speedLine;
      ctx.globalAlpha = alpha * (i % 3 === 0 ? 0.42 : 0.28);
      ctx.fillRect(lx, ly, lw, i % 4 === 0 ? 2 : 1);
    }
    ctx.restore();

    // Liserés néon haut & bas + contour noir net
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, curBandY - 2, VIEW_W, 2);
    ctx.fillRect(0, curBandY + curBandH, VIEW_W, 2);
    ctx.fillStyle = theme.border;
    ctx.fillRect(0, curBandY, VIEW_W, 2);
    ctx.fillRect(0, curBandY + curBandH - 2, VIEW_W, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, curBandY + 2, VIEW_W, 1);

    // Flash lumineux bref au tout début du slam
    if (t < 0.11) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.55 * (1 - t / 0.11)).toFixed(3)})`;
      ctx.fillRect(0, curBandY, VIEW_W, curBandH);
    }

    // Petits cœurs & empreintes de patounes sur le bandeau de Poppy (« PATOUNE ! »)
    if (theme.id === 'poppy') {
      ctx.save();
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < 7; i++) {
        const hx = Math.floor(96 + ((i * 58 + t * 54) % (VIEW_W - 110)));
        const hy = Math.floor(curBandY + 16 + ((i * 19) % Math.max(18, curBandH - 22)) + Math.sin(t * 7 + i) * 3);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 128, 171, 0.72)' : 'rgba(128, 222, 234, 0.65)';
        ctx.fillText('♥', hx, hy);
      }
      ctx.restore();
    }

    // 2. Portrait cut-in du chat sur le côté gauche (glisse vite depuis la gauche)
    const slideIn = easeOutCubic(Math.min(1, t / 0.13));
    const slideOut = fadeP > 0 ? easeOutCubic(fadeP) * -44 : 0;
    const cardW = 68;
    const cardH = 78;
    const cardX = Math.floor(12 - (1 - slideIn) * 84 + slideOut) + jx;
    const cardY = bandY - 2 + jy;

    ctx.save();
    // Ombre portée du cadre portrait
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(cardX + 3, cardY + 3, cardW, cardH);

    // Cadre extérieur blanc + bordure thème
    ctx.fillStyle = '#09090b';
    ctx.fillRect(cardX - 1, cardY - 1, cardW + 2, cardH + 2);
    ctx.fillStyle = theme.border;
    ctx.fillRect(cardX, cardY, cardW, cardH);

    const ix = cardX + 2;
    const iy = cardY + 2;
    const iw = cardW - 4;
    const ih = cardH - 4;
    const cardGrad = ctx.createLinearGradient(0, iy, 0, iy + ih);
    cardGrad.addColorStop(0, theme.cardBgTop);
    cardGrad.addColorStop(1, theme.cardBgBot);
    ctx.fillStyle = cardGrad;
    ctx.fillRect(ix, iy, iw, ih);

    // Rayons diagonaux derrière le portrait
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    for (let s = -1; s < 4; s++) {
      ctx.fillRect(ix, iy + s * 18 + (Math.floor(t * 140) % 18), iw, 4);
    }

    const portraitImg = assets?.get?.(theme.portraitKey);
    if (portraitImg && portraitImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(ix, iy, iw, ih);
      ctx.clip();
      const sc = Math.min((iw - 2) / portraitImg.naturalWidth, (ih - 2) / portraitImg.naturalHeight);
      const dw = Math.max(1, Math.round(portraitImg.naturalWidth * sc));
      const dh = Math.max(1, Math.round(portraitImg.naturalHeight * sc));
      ctx.drawImage(portraitImg, Math.floor(ix + (iw - dw) / 2), Math.floor(iy + ih - dh), dw, dh);
      ctx.restore();
    }
    ctx.restore();

    // 3. GROS lettrage BD / Arcade géant (BAWAWWW ! / DASH ! / ZOOMIE !) avec slam/zoom + inclinaison
    const wordScale =
      slamP < 1
        ? 1.55 - 0.55 * easeOutBack(slamP)
        : 1 + (fadeP > 0 ? fadeP * 0.12 : Math.sin(t * 24) * 0.015);
    const wordSlideOut = fadeP > 0 ? easeOutCubic(fadeP) * 28 : 0;
    const textCx = Math.floor(282 + wordSlideOut + jx);
    const textCy = Math.floor(centerY + 3 + jy);

    ctx.save();
    ctx.translate(textCx, textCy);
    ctx.rotate(-0.055); // Légère inclinaison BD dynamique (-3,2°)
    ctx.scale(wordScale, wordScale);
    ctx.font = `900 italic ${theme.fontSize}px "Arial Black", Impact, "Trebuchet MS", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    // Ombre portée BD 3D épaisse décalée
    ctx.fillStyle = '#09090b';
    ctx.fillText(theme.word, 5, 5);
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#09090b';
    ctx.strokeText(theme.word, 3, 3);

    // Double lueur colorée extérieure
    ctx.lineWidth = 7;
    ctx.strokeStyle = theme.accent;
    ctx.strokeText(theme.word, 0, 0);

    // Contour noir net
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#09090b';
    ctx.strokeText(theme.word, 0, 0);

    // Remplissage dégradé vif 16-bit
    const txtGrad = ctx.createLinearGradient(0, -theme.fontSize * 0.55, 0, theme.fontSize * 0.45);
    txtGrad.addColorStop(0, theme.textTop);
    txtGrad.addColorStop(0.52, theme.textMid);
    txtGrad.addColorStop(1, theme.textBot);
    ctx.fillStyle = txtGrad;
    ctx.fillText(theme.word, 0, 0);

    // Étoiles / étincelles BD autour du mot géant
    const starPulse = Math.floor(t * 16) % 2 === 0;
    const drawComicSpark = (sx, sy, r) => {
      ctx.fillStyle = starPulse ? '#ffffff' : theme.border;
      ctx.fillRect(sx - r, sy - 1, r * 2 + 1, 2);
      ctx.fillRect(sx - 1, sy - r, 2, r * 2 + 1);
    };
    drawComicSpark(-145, -18, 5);
    drawComicSpark(142, -16, 6);
    drawComicSpark(-126, 20, 4);
    drawComicSpark(130, 19, 5);

    ctx.restore();
    ctx.restore();
  }
}
