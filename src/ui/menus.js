// Écran de sélection du chat au démarrage (Skunk, Poppy, Coco) + écran de victoire Goal 1
// Entièrement jouable au clavier (AZERTY/Flèches + Entrée/Espace) ET au clic/tap mobile.

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import { CATS_CONFIG } from '../player/catsConfig.js';

export class MenuUI {
  constructor() {
    this.selectedIndex = 0;
    this.cardZones = [];
    this.startBtnZone = { x: 150, y: 228, w: 180, h: 26 };
  }

  handleCanvasClick(x, y, mode, onStart, onReplay) {
    if (mode === 'select') {
      for (const z of this.cardZones) {
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          if (this.selectedIndex === z.index) {
            onStart(this.selectedIndex);
          } else {
            this.selectedIndex = z.index;
          }
          return true;
        }
      }
      const b = this.startBtnZone;
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        onStart(this.selectedIndex);
        return true;
      }
    } else if (mode === 'victory') {
      onReplay();
      return true;
    }
    return false;
  }

  updateSelect(input, audio, onStart) {
    if (input.wasLeftPressed()) {
      this.selectedIndex = (this.selectedIndex + 2) % 3;
      audio.playSwitch();
    } else if (input.wasRightPressed()) {
      this.selectedIndex = (this.selectedIndex + 1) % 3;
      audio.playSwitch();
    }
    const req = input.consumeCatSwitch();
    if (typeof req === 'number') {
      this.selectedIndex = req;
      audio.playSwitch();
    }
    if (input.wasConfirmPressed()) {
      onStart(this.selectedIndex);
    }
  }

  renderSelectScreen(ctx, assets) {
    // Fond crépusculaire + silhouette de Mulhouse
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, '#1c1233');
    grad.addColorStop(0.55, '#592e5e');
    grad.addColorStop(1, '#c96b45');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const skyline = assets.get('bg_skyline');
    if (skyline) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.drawImage(skyline, 0, VIEW_H - skyline.height);
      ctx.restore();
    }

    // Titre arcade
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = '#000';
    ctx.fillText('MULHOUSE : LA LÉGENDE DE LA ROUE', VIEW_W / 2 + 2, 26);
    ctx.fillStyle = '#ffca28';
    ctx.fillText('MULHOUSE : LA LÉGENDE DE LA ROUE', VIEW_W / 2, 24);

    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = '#fff59d';
    ctx.fillText(
      'CHOISIS TON CHAT DE DÉPART (SWITCH LIBRE EN JEU : 1 / 2 / 3 ou E)',
      VIEW_W / 2,
      40
    );

    // 3 Cartes de chats
    this.cardZones = [];
    const cardW = 140;
    const cardH = 166;
    const gap = 12;
    const startX = Math.floor((VIEW_W - (cardW * 3 + gap * 2)) / 2);
    const cardY = 50;

    for (let i = 0; i < 3; i++) {
      const cfg = CATS_CONFIG[i];
      const cx = startX + i * (cardW + gap);
      const selected = i === this.selectedIndex;

      this.cardZones.push({ x: cx, y: cardY, w: cardW, h: cardH, index: i });

      ctx.fillStyle = selected ? 'rgba(26, 22, 48, 0.94)' : 'rgba(14, 12, 26, 0.8)';
      ctx.fillRect(cx, cardY, cardW, cardH);
      ctx.strokeStyle = selected ? '#ffca28' : '#546e7a';
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeRect(cx + 0.5, cardY + 0.5, cardW - 1, cardH - 1);

      // Nom & rôle
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = cfg.accent;
      ctx.fillText(`${cfg.keyLabel}. ${cfg.name.toUpperCase()}`, cx + cardW / 2, cardY + 15);
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#cfd8dc';
      ctx.fillText(cfg.role, cx + cardW / 2, cardY + 26);

      // Sprite du chat
      const img = assets.get(cfg.sprites.idle);
      if (img) {
        const bounce = selected ? Math.sin(performance.now() * 0.008) * 2 : 0;
        ctx.drawImage(
          img,
          Math.floor(cx + cardW / 2 - img.width / 2),
          Math.floor(cardY + 78 - img.height + bounce)
        );
      }

      // Barres de stats compactes (Force, Vitesse, Résistance)
      const statX = cx + 10;
      const stats = [
        ['FOR', cfg.bars.force, '#ff7043'],
        ['VIT', cfg.bars.vitesse, '#4fc3f7'],
        ['RES', cfg.bars.resistance, '#66bb6a'],
      ];
      ctx.textAlign = 'left';
      ctx.font = 'bold 7px monospace';
      stats.forEach(([label, val, col], idx) => {
        const sy = cardY + 84 + idx * 10;
        ctx.fillStyle = '#eceff1';
        ctx.fillText(label, statX, sy + 6);
        for (let b = 0; b < 5; b++) {
          ctx.fillStyle = b < val ? col : '#263238';
          ctx.fillRect(statX + 26 + b * 18, sy, 15, 6);
        }
      });

      // Pouvoirs distinctifs du héros (ATK, Passif, Super)
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e0f7fa';
      ctx.font = 'bold 7px monospace';
      ctx.fillText(cfg.powerLine1 || '', cx + cardW / 2, cardY + 125);
      ctx.fillStyle = '#a5d6a7';
      ctx.fillText(cfg.powerLine2 || '', cx + cardW / 2, cardY + 136);

      ctx.fillStyle = '#ffca28';
      ctx.font = 'bold 7px monospace';
      ctx.fillText(`SUPER: ${cfg.superName}`, cx + cardW / 2, cardY + 148);

      ctx.fillStyle = '#b0bec5';
      ctx.font = '7px monospace';
      ctx.fillText(`${cfg.maxHp} PV`, cx + cardW / 2, cardY + 159);
    }

    // Bouton JOUER
    const b = this.startBtnZone;
    const pulse = Math.floor(performance.now() / 320) % 2 === 0;
    ctx.fillStyle = pulse ? '#ffca28' : '#ffa000';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = '#fff59d';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#140f20';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(
      `JOUER AVEC ${CATS_CONFIG[this.selectedIndex].name.toUpperCase()} ▶`,
      b.x + b.w / 2,
      b.y + 17
    );
    ctx.textAlign = 'left';
  }

  renderVictoryOverlay(ctx, game) {
    ctx.fillStyle = 'rgba(10, 8, 22, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.fillStyle = '#1c1836';
    ctx.fillRect(78, 56, 324, 156);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 2;
    ctx.strokeRect(79, 57, 322, 154);

    ctx.textAlign = 'center';
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#ffca28';
    ctx.fillText('MISSION 1 ACCOMPLIE !', VIEW_W / 2, 86);

    ctx.font = 'bold 10px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`SCORE FINAL : ${String(game.score).padStart(6, '0')}`, VIEW_W / 2, 112);
    ctx.fillStyle = '#80deea';
    const unlocked = game.carnet ? game.carnet.getUnlockedCount() : 1;
    const total = game.carnet ? game.carnet.entries.length : 6;
    ctx.fillText(`AMIRAL CIBOULO VAINCU • CARNET : ${unlocked}/${total}`, VIEW_W / 2, 134);
    ctx.fillStyle = '#a5d6a7';
    ctx.font = 'bold 8px monospace';
    ctx.fillText('PROCHAIN PALIER : GRAND’RUE & GÉNÉRAL AKAK (GOAL 3)', VIEW_W / 2, 152);

    ctx.fillStyle = '#ffca28';
    ctx.fillRect(154, 166, 172, 26);
    ctx.fillStyle = '#140f20';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('REJOUER (ENTRÉE / TAP)', VIEW_W / 2, 183);
    ctx.textAlign = 'left';
  }
}
