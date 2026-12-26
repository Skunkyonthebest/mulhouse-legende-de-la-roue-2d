// Fenêtre de dialogue patrimoniale RPG 16-bit (480x270 pixel-perfect)
// Pour les 3 interventions de Poe dans le Monde 1 : hotel_de_ville, cathedrale, bibliotheque.
// Met le jeu en pause complète (POE_PATRIMOINE_MODAL) tout en gardant le décor visible derrière.

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import dialoguesData from '../data/poe-patrimoine-dialogues.json' with { type: 'json' };

export const POE_PATRIMOINE_MODAL = 'POE_PATRIMOINE_MODAL';
export const MONDE1_POE_MONUMENTS = ['hotel_de_ville', 'cathedrale', 'bibliotheque'];

const CHARS_PER_SEC = 58;

// Layout fixe en espace logique 480x270 (fidèle à la maquette RPG 16-bit)
const BOX = { x: 6, y: 6, w: 468, h: 112 };
const FAST_BTN = { x: 342, y: 123, w: 128, h: 17 };
const LEFT_PORTRAIT = { x: 44, y: 178, w: 86, h: 92 };
const RIGHT_PORTRAIT = { x: 350, y: 178, w: 86, h: 92 };

function wrapTextLines(ctx, text, maxW) {
  if (!text) return [];
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export class PoePatrimoineModal {
  constructor() {
    this.dialogues = dialoguesData;
    this.seenMonuments = new Set();
    this.active = false;
    this.monumentId = null;
    this.entry = null;
    this.pageIndex = 0;
    this.revealedChars = 0;
    this.elapsed = 0;
    this.onCloseCallback = null;
    this.fastBtnZone = { ...FAST_BTN };
    this.boxZone = { ...BOX };
  }

  resetSession() {
    this.seenMonuments.clear();
    this.close(false);
  }

  isOpen() {
    return this.active;
  }

  hasSeen(monumentId) {
    return this.seenMonuments.has(monumentId);
  }

  getEntry(monumentId) {
    return this.dialogues[monumentId] || null;
  }

  /**
   * Ouvre la fenêtre patrimoniale 16-bit pour un monument du Monde 1.
   * Retourne true si ouverte, false si inconnue ou déjà vue (sauf force: true).
   */
  open(monumentId, { force = false, onClose = null } = {}) {
    const entry = this.dialogues[monumentId];
    if (!entry || !Array.isArray(entry.pages) || entry.pages.length === 0) return false;
    if (!force && this.seenMonuments.has(monumentId)) return false;

    this.seenMonuments.add(monumentId);
    this.active = true;
    this.monumentId = monumentId;
    this.entry = entry;
    this.pageIndex = 0;
    this.revealedChars = 0;
    this.elapsed = 0;
    this.onCloseCallback = onClose;
    return true;
  }

  close(triggerCallback = true) {
    const cb = this.onCloseCallback;
    this.active = false;
    this.monumentId = null;
    this.entry = null;
    this.pageIndex = 0;
    this.revealedChars = 0;
    this.onCloseCallback = null;
    if (triggerCallback && typeof cb === 'function') {
      cb();
    }
  }

  getCurrentPageText() {
    if (!this.entry) return '';
    return this.entry.pages[this.pageIndex] || '';
  }

  getTotalPages() {
    return this.entry ? this.entry.pages.length : 0;
  }

  isPageFullyRevealed() {
    const txt = this.getCurrentPageText();
    return this.revealedChars >= txt.length;
  }

  /**
   * Action « Page suivante » (Entrée / Espace / clic principal) :
   * - Si la page est encore en cours d'écriture : affiche immédiatement la page complète.
   * - Sinon : passe à la page suivante, ou ferme la fenêtre à la dernière page.
   */
  advance(audio = null) {
    if (!this.active || !this.entry) return false;
    const fullText = this.getCurrentPageText();
    if (this.revealedChars < fullText.length) {
      this.revealedChars = fullText.length;
      audio?.playSwitch?.();
      return true;
    }

    if (this.pageIndex + 1 < this.entry.pages.length) {
      this.pageIndex += 1;
      this.revealedChars = 0;
      audio?.playSwitch?.();
      return true;
    }

    audio?.playGo?.();
    this.close(true);
    return true;
  }

  /**
   * Action « Aller plus vite » (S / Tab / clic bouton dédié) :
   * - Si la page est en cours de frappe : termine immédiatement l'affichage de la page.
   * - Si la page est déjà complète : saute la fin du dialogue et reprend le jeu immédiatement.
   */
  fastForward(audio = null) {
    if (!this.active || !this.entry) return false;
    const fullText = this.getCurrentPageText();
    if (this.revealedChars < fullText.length) {
      this.revealedChars = fullText.length;
      audio?.playSwitch?.();
      return true;
    }

    audio?.playGo?.();
    this.close(true);
    return true;
  }

  /**
   * Gestion clavier pendant la pause complète POE_PATRIMOINE_MODAL.
   */
  update(dt, input, audio = null) {
    if (!this.active || !this.entry) return false;
    this.elapsed += dt;

    const fullText = this.getCurrentPageText();
    if (this.revealedChars < fullText.length) {
      this.revealedChars = Math.min(fullText.length, this.revealedChars + dt * CHARS_PER_SEC);
    }

    if (input?.justPressed) {
      const jp = input.justPressed;
      // Touche « Aller plus vite » : S ou Tab
      if (jp.has('KeyS') || jp.has('Tab')) {
        this.fastForward(audio);
        return true;
      }
      // Touche « Page suivante » : Entrée ou Espace
      if (jp.has('Enter') || jp.has('Space')) {
        this.advance(audio);
        return true;
      }
    }

    // Purge toute demande de switch chat accumulée pendant la pause
    input?.consumeCatSwitch?.();
    return true;
  }

  /**
   * Gestion clic / tap dans l'espace UI 480x270.
   */
  handleClick(ux, uy, audio = null) {
    if (!this.active) return false;
    const f = this.fastBtnZone;
    if (ux >= f.x - 4 && ux <= f.x + f.w + 4 && uy >= f.y - 4 && uy <= f.y + f.h + 4) {
      this.fastForward(audio);
      return true;
    }
    this.advance(audio);
    return true;
  }

  getSnapshot() {
    return {
      mode: this.active ? POE_PATRIMOINE_MODAL : null,
      active: this.active,
      monumentId: this.monumentId,
      title: this.entry?.title || '',
      pageIndex: this.pageIndex,
      pageNumber: this.active ? this.pageIndex + 1 : 0,
      totalPages: this.getTotalPages(),
      revealedChars: Math.floor(this.revealedChars),
      pageFullyRevealed: this.isPageFullyRevealed(),
      seenMonuments: Array.from(this.seenMonuments),
    };
  }

  // ── Rendu RPG 16-bit pixel-perfect (480x270) ────────────────────────────────

  _drawCornerGem(ctx, cx, cy) {
    // Cabochon pixel art doré + gemme émeraude aux 4 coins (style RPG 16-bit)
    ctx.fillStyle = '#09090b';
    ctx.fillRect(cx - 5, cy - 5, 11, 11);
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(cx - 4, cy - 4, 9, 9);
    ctx.fillStyle = '#fff59d';
    ctx.fillRect(cx - 4, cy - 4, 7, 2);
    ctx.fillRect(cx - 4, cy - 4, 2, 7);
    ctx.fillStyle = '#8d5b08';
    ctx.fillRect(cx - 3, cy + 3, 8, 2);
    ctx.fillRect(cx + 3, cy - 3, 2, 8);
    // Gemme émeraude facettée
    ctx.fillStyle = '#1b5e20';
    ctx.fillRect(cx - 2, cy - 2, 5, 5);
    ctx.fillStyle = '#00c853';
    ctx.fillRect(cx - 1, cy - 1, 3, 3);
    ctx.fillStyle = '#b9f6ca';
    ctx.fillRect(cx - 1, cy - 1, 1, 1);
  }

  _drawOrnateBox(ctx, x, y, w, h) {
    // 1. Fond noir opaque pour une lisibilité maximale
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x, y, w, h);

    // 2. Cadre extérieur noir + moulure dorée + filet émeraude
    // Bord supérieur
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x, y, w, 8);
    ctx.fillStyle = '#fff176';
    ctx.fillRect(x + 2, y + 1, w - 4, 2);
    ctx.fillStyle = '#e0a018';
    ctx.fillRect(x + 2, y + 3, w - 4, 2);
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(x + 6, y + 5, w - 12, 2);
    ctx.fillStyle = '#43a047';
    ctx.fillRect(x + 8, y + 5, w - 16, 1);

    // Bord inférieur
    const by = y + h - 8;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x, by, w, 8);
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(x + 6, by + 1, w - 12, 2);
    ctx.fillStyle = '#43a047';
    ctx.fillRect(x + 8, by + 1, w - 16, 1);
    ctx.fillStyle = '#fff176';
    ctx.fillRect(x + 2, by + 3, w - 4, 2);
    ctx.fillStyle = '#c4840c';
    ctx.fillRect(x + 2, by + 5, w - 4, 2);

    // Bord gauche
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x, y, 8, h);
    ctx.fillStyle = '#fff176';
    ctx.fillRect(x + 1, y + 2, 2, h - 4);
    ctx.fillStyle = '#e0a018';
    ctx.fillRect(x + 3, y + 2, 2, h - 4);
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(x + 5, y + 6, 2, h - 12);
    ctx.fillStyle = '#43a047';
    ctx.fillRect(x + 5, y + 8, 1, h - 16);

    // Bord droit
    const rx = x + w - 8;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(rx, y, 8, h);
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(rx + 1, y + 6, 2, h - 12);
    ctx.fillStyle = '#43a047';
    ctx.fillRect(rx + 2, y + 8, 1, h - 16);
    ctx.fillStyle = '#fff176';
    ctx.fillRect(rx + 3, y + 2, 2, h - 4);
    ctx.fillStyle = '#c4840c';
    ctx.fillRect(rx + 5, y + 2, 2, h - 4);

    // 3. Quatre cabochons émeraude & or ornementés aux angles
    this._drawCornerGem(ctx, x + 5, y + 5);
    this._drawCornerGem(ctx, x + w - 6, y + 5);
    this._drawCornerGem(ctx, x + 5, y + h - 6);
    this._drawCornerGem(ctx, x + w - 6, y + h - 6);
  }

  _drawBlinkingChevron(ctx, cx, cy, ready) {
    // Flèche rétro pixel-art ▼ en 4 étages (style SNES)
    if (ready && Math.floor(this.elapsed * 3.6) % 2 !== 0) return;
    ctx.save();
    ctx.fillStyle = ready ? '#ffffff' : 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(cx - 5, cy, 11, 2);
    ctx.fillRect(cx - 3, cy + 3, 7, 1);
    ctx.fillRect(cx - 2, cy + 5, 5, 1);
    ctx.fillRect(cx - 1, cy + 7, 3, 1);
    ctx.fillRect(cx, cy + 8, 1, 1);
    ctx.restore();
  }

  _drawPortraitCard(ctx, rect, spriteImg, label, { flipX = false, talkingBob = 0 } = {}) {
    const { x, y, w, h } = rect;
    ctx.save();

    // Ombre portée discrète
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(x + 2, y + 2, w, h);

    // Cadre extérieur blanc 2 px (exactement comme la maquette RPG)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, w, h);

    // Fond violet-lavande dégradé 16-bit avec tramage pixel en bas
    const ix = x + 2;
    const iy = y + 2;
    const iw = w - 4;
    const ih = h - 2;
    const grad = ctx.createLinearGradient(0, iy, 0, iy + ih);
    grad.addColorStop(0, '#5a36b8');
    grad.addColorStop(0.62, '#6f4bd0');
    grad.addColorStop(1, '#9880ec');
    ctx.fillStyle = grad;
    ctx.fillRect(ix, iy, iw, ih);

    // Tramage pixel rétro dans le tiers inférieur
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    for (let py = iy + Math.floor(ih * 0.65); py < iy + ih; py += 2) {
      const offset = (py % 4 === 0) ? 0 : 1;
      for (let px = ix + offset; px < ix + iw; px += 2) {
        ctx.fillRect(px, py, 1, 1);
      }
    }

    // Clip interne pour que le portrait reste bien cadré dans sa bordure blanche
    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();
    if (spriteImg && spriteImg.naturalWidth > 0) {
      const pad = 4;
      const scale = Math.min((iw - pad) / spriteImg.naturalWidth, (ih - pad) / spriteImg.naturalHeight);
      const dw = Math.max(1, Math.round(spriteImg.naturalWidth * scale));
      const dh = Math.max(1, Math.round(spriteImg.naturalHeight * scale));
      const drawCx = Math.floor(ix + iw / 2);
      const drawBottom = Math.floor(iy + ih + talkingBob);
      ctx.translate(drawCx, drawBottom);
      if (flipX) ctx.scale(-1, 1);
      ctx.drawImage(spriteImg, -Math.floor(dw / 2), -dh, dw, dh);
    }
    ctx.restore();

    // Étiquette de nom discrète en haut du cadre portrait
    const tagW = Math.max(30, label.length * 5 + 8);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x, y - 9, tagW, 10);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y - 8.5, tagW - 1, 9);
    ctx.fillStyle = '#ffd54f';
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 4, y - 2);

    ctx.restore();
  }

  /**
   * Rendu complet dans l'espace 480x270 (appelé via _renderUiScaled pour un pixel art parfait).
   */
  render(ctx, assets, activeCatCfg = null) {
    if (!this.active || !this.entry) return;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Léger voile d'assombrissement qui laisse le monument parfaitement visible au centre
    ctx.fillStyle = 'rgba(8, 6, 16, 0.34)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // 2. Grande boîte de texte RPG 16-bit en haut de l'écran
    const { x, y, w, h } = this.boxZone;
    this._drawOrnateBox(ctx, x, y, w, h);

    // Titre du monument (doré) + compteur de page [Page 1/4]
    const pageLabel = `[Page ${this.pageIndex + 1}/${this.getTotalPages()}]`;
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = '#ffd54f';
    ctx.textAlign = 'left';
    ctx.fillText(this.entry.title, x + 14, y + 22);
    ctx.textAlign = 'right';
    ctx.fillText(pageLabel, x + w - 14, y + 22);

    // Ligne de séparation dorée ultra-fine sous le titre
    ctx.fillStyle = 'rgba(255, 202, 40, 0.28)';
    ctx.fillRect(x + 14, y + 26, w - 28, 1);

    // Texte informatif avec effet machine à écrire (pré-wrappé pour éviter tout saut de mot)
    const fullText = this.getCurrentPageText();
    ctx.textAlign = 'left';
    ctx.font = 'bold 8px monospace';
    const wrapped = wrapTextLines(ctx, fullText, w - 42);
    let remaining = Math.floor(this.revealedChars);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < wrapped.length && i < 5; i++) {
      if (remaining <= 0) break;
      const lineStr = wrapped[i];
      const slice = remaining >= lineStr.length ? lineStr : lineStr.slice(0, remaining);
      ctx.fillText(slice, x + 14, y + 41 + i * 14);
      remaining -= lineStr.length + 1;
    }

    // Flèche clignotante ▼ en bas à droite de la boîte
    const pageReady = this.isPageFullyRevealed();
    this._drawBlinkingChevron(ctx, x + w - 20, y + h - 22, pageReady);

    // 3. Bouton cliquable « [S] Aller plus vite » juste sous le coin inférieur droit
    const fb = this.fastBtnZone;
    ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
    ctx.fillRect(fb.x, fb.y, fb.w, fb.h);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1;
    ctx.strokeRect(fb.x + 0.5, fb.y + 0.5, fb.w - 1, fb.h - 1);
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    const fastLabel = pageReady ? '[S/TAB] Passer »»' : '[S/TAB] Aller plus vite »';
    ctx.fillText(fastLabel, fb.x + fb.w / 2 + 1, fb.y + 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(fastLabel, fb.x + fb.w / 2, fb.y + 11);

    // 4. Portraits en bas de l'écran : Chat actif à gauche + Poe à droite
    const catName = (activeCatCfg?.name || 'SKUNK').toUpperCase();
    const catPortraitKey = activeCatCfg?.sprites?.portrait || 'portrait_skunk';
    const catImg = assets?.get?.(catPortraitKey);
    this._drawPortraitCard(ctx, LEFT_PORTRAIT, catImg, catName, { flipX: false, talkingBob: 0 });

    const poeImg = assets?.get?.('poe_modal_portrait') || assets?.get?.('poe_portrait');
    const speakingBob = !pageReady ? (Math.floor(this.elapsed * 10) % 2 === 0 ? -1 : 0) : 0;
    this._drawPortraitCard(ctx, RIGHT_PORTRAIT, poeImg, 'POE', {
      flipX: true,
      talkingBob: speakingBob,
    });

    ctx.restore();
  }
}
