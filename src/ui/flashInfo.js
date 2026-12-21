// Bandeau « FLASH INFO » rétro (continu en bas sur PC ; uniquement lors des alertes sur mobile)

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
    this.urgentText = '';
    this.alertTimer = 0;
    this.offset = 0;
  }

  setUrgentMessage(msg) {
    this.urgentText = msg;
    this.alertTimer = 5.5;
    this.text = `${msg}   ★   ${DEFAULT_HEADLINES.join('   ★   ')}`;
    this.offset = 0;
  }

  update(dt) {
    if (this.alertTimer > 0) {
      this.alertTimer = Math.max(0, this.alertTimer - dt);
    }
    this.offset += dt * 42;
    const loopLen = this.text.length * 6 + VIEW_W;
    if (this.offset > loopLen) {
      this.offset = 0;
    }
  }

  render(ctx, viewW = VIEW_W, viewH = VIEW_H, isMobile = false) {
    // Sur mobile : n'afficher le bandeau que lors d'une alerte (libère le bas de l'écran)
    if (isMobile) {
      if (this.alertTimer <= 0 || !this.urgentText) return;
      const barH = 13;
      const y = 55;
      const alpha = this.alertTimer < 0.6 ? this.alertTimer / 0.6 : 0.92;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(14, 17, 32, 0.92)';
      ctx.fillRect(6, y, viewW - 12, barH);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 1;
      ctx.strokeRect(6.5, y + 0.5, viewW - 13, barH - 1);

      ctx.fillStyle = '#d32f2f';
      ctx.fillRect(7, y + 1, 36, barH - 2);
      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('ALERTE', 10, y + 9);

      ctx.beginPath();
      ctx.rect(46, y + 1, viewW - 54, barH - 2);
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7px monospace';
      ctx.fillText(this.urgentText, 48, y + 9);
      ctx.restore();
      return;
    }

    const barH = 14;
    const y = viewH - barH;

    ctx.fillStyle = '#0e1120';
    ctx.fillRect(0, y, viewW, barH);
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(0, y, viewW, 1);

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
    ctx.rect(68, y + 1, viewW - 70, barH - 1);
    ctx.clip();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px monospace';
    ctx.fillText(this.text, Math.floor(viewW - this.offset), y + 10);
    ctx.restore();
  }
}

