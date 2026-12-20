// Bandeau « FLASH INFO » rétro déroulant en bas d'écran

import { VIEW_W, VIEW_H } from '../core/camera2d.js';

const DEFAULT_HEADLINES = [
  "FLASH INFO : LES SCHNOUKIS ENVAHISSENT LA PLACE DE LA RÉUNION !",
  "DERNIÈRE MINUTE : TROIS CHATS CHARGÉS D'ÉNERGIE STATIQUE RIPOSTENT À MULHOUSE !",
  "MÉTÉO GALACTIQUE : PLUIE DE BRETZELS CHAUDS SIGNALÉE PRÈS DE L'HÔTEL DE VILLE !",
  "ASTUCE ARCADE : MANGEZ 5 BRETZELS D'AFFILÉE POUR LE MODE TROP-PLEIN !",
];

export class FlashInfoTicker {
  constructor() {
    this.text = DEFAULT_HEADLINES.join('   ★   ');
    this.offset = 0;
  }

  setUrgentMessage(msg) {
    this.text = `${msg}   ★   ${DEFAULT_HEADLINES.join('   ★   ')}`;
    this.offset = 0;
  }

  update(dt) {
    this.offset += dt * 42;
    const loopLen = this.text.length * 6 + VIEW_W;
    if (this.offset > loopLen) {
      this.offset = 0;
    }
  }

  render(ctx) {
    const barH = 14;
    const y = VIEW_H - barH;

    ctx.fillStyle = '#0e1120';
    ctx.fillRect(0, y, VIEW_W, barH);
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(0, y, VIEW_W, 1);

    // Badge fixe FLASH INFO à gauche
    ctx.fillStyle = '#d32f2f';
    ctx.fillRect(0, y + 1, 66, barH - 1);
    ctx.fillStyle = '#fff59d';
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('FLASH INFO', 6, y + 10);

    // Texte défilant clippé
    ctx.save();
    ctx.beginPath();
    ctx.rect(68, y + 1, VIEW_W - 70, barH - 1);
    ctx.clip();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px monospace';
    ctx.fillText(this.text, Math.floor(VIEW_W - this.offset), y + 10);
    ctx.restore();
  }
}
