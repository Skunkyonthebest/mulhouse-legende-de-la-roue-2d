// Carnet de Mulhouse (overlay 480x270) : fiches historiques + rapports absurdes des Schnoukis
import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import patrimoineData from '../data/patrimoine.json';

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = words[i];
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

export class CarnetUI {
  constructor() {
    this.entries = patrimoineData;
    this.unlocked = new Set(['roue_mulhouse']); // Première fiche offerte dès le départ
    this.selectedIdx = 0;
    this.open = false;
    this.itemZones = [];
    this.closeZone = { x: VIEW_W - 64, y: 14, w: 46, h: 16 };
  }

  unlock(id) {
    if (this.unlocked.has(id)) return false;
    this.unlocked.add(id);
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx >= 0) this.selectedIdx = idx;
    return true;
  }

  getEntry(id) {
    return this.entries.find((e) => e.id === id) || null;
  }

  toggle() {
    this.open = !this.open;
    return this.open;
  }

  getUnlockedCount() {
    return this.unlocked.size;
  }

  handleClick(x, y) {
    if (!this.open) return false;
    const c = this.closeZone;
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
      this.open = false;
      return true;
    }
    for (const z of this.itemZones) {
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        this.selectedIdx = z.index;
        return true;
      }
    }
    return true; // Absorbe les clics quand le Carnet est ouvert
  }

  update(input) {
    if (!this.open) return;
    if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) {
      this.selectedIdx = (this.selectedIdx + this.entries.length - 1) % this.entries.length;
    } else if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) {
      this.selectedIdx = (this.selectedIdx + 1) % this.entries.length;
    }
  }

  render(ctx, assets = null) {
    if (!this.open) return;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 8, 22, 0.88)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Cadre principal parchemin / arcade
    ctx.fillStyle = '#1e1936';
    ctx.fillRect(14, 10, VIEW_W - 28, VIEW_H - 20);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 2;
    ctx.strokeRect(15, 11, VIEW_W - 30, VIEW_H - 22);

    // Titre
    ctx.fillStyle = '#ffca28';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `CARNET DE MULHOUSE (${this.unlocked.size}/${this.entries.length})`,
      26,
      27
    );

    // Bouton Fermer
    const c = this.closeZone;
    ctx.fillStyle = '#c62828';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.strokeStyle = '#fff59d';
    ctx.lineWidth = 1;
    ctx.strokeRect(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FERMER', c.x + c.w / 2, c.y + 11);

    // Ligne séparatrice
    ctx.fillStyle = '#455a64';
    ctx.fillRect(24, 34, VIEW_W - 48, 1);

    // Liste à gauche (compactée dynamiquement pour 6 ou 7+ fiches sans débordement)
    this.itemZones = [];
    const listX = 24;
    const listW = 152;
    const availH = 200;
    const rowStep = Math.min(32, Math.floor(availH / Math.max(1, this.entries.length)));
    const rowH = Math.max(22, rowStep - 3);
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      const unlocked = this.unlocked.has(entry.id);
      const selected = i === this.selectedIdx;
      const iy = 40 + i * rowStep;
      this.itemZones.push({ x: listX, y: iy, w: listW, h: rowH, index: i });

      ctx.fillStyle = selected ? '#312859' : '#141128';
      ctx.fillRect(listX, iy, listW, rowH);
      ctx.strokeStyle = selected ? '#ffca28' : '#37474f';
      ctx.strokeRect(listX + 0.5, iy + 0.5, listW - 1, rowH - 1);

      ctx.textAlign = 'left';
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = unlocked ? '#fff59d' : '#78909c';
      ctx.fillText(unlocked ? entry.title : '??? VERROUILLÉ', listX + 5, iy + 10);
      ctx.font = '6px monospace';
      ctx.fillStyle = unlocked ? '#80deea' : '#546e7a';
      ctx.fillText(
        unlocked ? `Mission ${entry.mission} • Poe` : 'Éclate une bulle-otage',
        listX + 5,
        iy + rowH - 4
      );
    }

    // Fiche détaillée à droite
    const detailX = 188;
    const detailW = VIEW_W - detailX - 24;
    const current = this.entries[this.selectedIdx];
    const isUnlocked = this.unlocked.has(current.id);

    ctx.fillStyle = '#f5eedc';
    ctx.fillRect(detailX, 40, detailW, 200);
    ctx.strokeStyle = '#8d6e63';
    ctx.lineWidth = 2;
    ctx.strokeRect(detailX + 1, 41, detailW - 2, 198);

    if (isUnlocked) {
      ctx.fillStyle = '#4e342e';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(current.title, detailX + 10, 56);
      ctx.fillStyle = '#795548';
      ctx.font = 'bold 7px monospace';
      ctx.fillText(current.subtitle, detailX + 10, 67);

      // Bloc narrateur Poe (corniche + réplique courte)
      const poeImg = assets?.get?.('poe_portrait');
      ctx.fillStyle = '#ede7f6';
      ctx.fillRect(detailX + 8, 72, detailW - 16, 36);
      ctx.strokeStyle = '#5e35b1';
      ctx.lineWidth = 1;
      ctx.strokeRect(detailX + 8.5, 72.5, detailW - 17, 35);
      if (poeImg && poeImg.naturalWidth > 0) {
        ctx.drawImage(poeImg, detailX + 10, 74, 30, 30);
      }
      const noteTextX = poeImg ? detailX + 44 : detailX + 13;
      const noteMaxW = poeImg ? detailW - 56 : detailW - 26;
      ctx.fillStyle = '#311b92';
      ctx.font = 'bold 7px monospace';
      ctx.fillText('POE (NARRATEUR) :', noteTextX, 82);
      ctx.fillStyle = '#1a1228';
      ctx.font = '6px monospace';
      wrapText(ctx, current.poeLine || current.subtitle, noteTextX, 91, noteMaxW, 8);

      // Bloc rapport absurde Schnouki
      ctx.fillStyle = '#e0f2f1';
      ctx.fillRect(detailX + 8, 113, detailW - 16, 52);
      ctx.strokeStyle = '#00897b';
      ctx.lineWidth = 1;
      ctx.strokeRect(detailX + 8.5, 113.5, detailW - 17, 51);
      ctx.fillStyle = '#004d40';
      ctx.font = 'bold 7px monospace';
      ctx.fillText('ARCHIVES DES SCHNOUKIS :', detailX + 13, 124);
      ctx.font = '6px monospace';
      wrapText(ctx, current.schnoukiNote, detailX + 13, 134, detailW - 26, 9);

      // Bloc vraie histoire
      ctx.fillStyle = '#3e2723';
      ctx.font = 'bold 7px monospace';
      ctx.fillText('HISTOIRE DE MULHOUSE :', detailX + 10, 178);
      ctx.font = '6px monospace';
      wrapText(ctx, current.history, detailX + 10, 188, detailW - 20, 9);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6d4c41';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('FICHE VERROUILLÉE', detailX + detailW / 2, 128);
      ctx.font = '8px monospace';
      ctx.fillText(
        'Libère les bulles-otages pour découvrir',
        detailX + detailW / 2,
        148
      );
      ctx.fillText('le patrimoine de Mulhouse !', detailX + detailW / 2, 160);
      ctx.textAlign = 'left';
    }

    // Indication bas
    ctx.fillStyle = '#b0bec5';
    ctx.font = '7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('P / ÉCHAP ou bouton 📖 pour reprendre la partie', VIEW_W / 2, VIEW_H - 15);
    ctx.restore();
  }
}
