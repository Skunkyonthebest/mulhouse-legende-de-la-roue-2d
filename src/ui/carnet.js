// Carnet de Mulhouse : fiches historiques + mot de Poe + rapports absurdes des Schnoukis
// Rendu en texte HD net via #hd-carnet (zéro framework) dans le navigateur, avec fallback Canvas 480x270.
import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import patrimoineData from '../data/patrimoine.json';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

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
    this._open = false;
    this.itemZones = [];
    this.closeZone = { x: VIEW_W - 64, y: 14, w: 46, h: 16 };
    this._domRoot = null;
    this._domBound = false;
    this._lastDomKey = '';
  }

  get open() {
    return this._open;
  }

  set open(val) {
    this._open = Boolean(val);
    if (!this._open) {
      this._hideDom();
    } else {
      this._syncDom();
    }
  }

  _ensureDom() {
    if (typeof document === 'undefined') return false;
    if (!this._domRoot) {
      this._domRoot = document.getElementById('hd-carnet');
    }
    if (this._domRoot && !this._domBound) {
      this._domBound = true;
      this._domRoot.addEventListener('click', (e) => {
        if (!this._open) return;
        const closeBtn = e.target.closest('[data-carnet-action="close"]');
        if (closeBtn) {
          e.stopPropagation();
          this.open = false;
          return;
        }
        const itemBtn = e.target.closest('[data-carnet-index]');
        if (itemBtn) {
          e.stopPropagation();
          const idx = Number(itemBtn.dataset.carnetIndex);
          if (Number.isInteger(idx) && idx >= 0 && idx < this.entries.length) {
            this.selectedIdx = idx;
            this._syncDom();
          }
        }
      });
    }
    return Boolean(this._domRoot);
  }

  _hideDom() {
    if (!this._ensureDom()) return;
    if (!this._domRoot.classList.contains('hidden')) {
      this._domRoot.classList.add('hidden');
      this._domRoot.innerHTML = '';
      this._lastDomKey = '';
    }
  }

  _syncDom() {
    if (!this._ensureDom()) return false;
    if (!this._open) {
      this._hideDom();
      return true;
    }

    const unlockedSig = [...this.unlocked].sort().join(',');
    const key = `${this.selectedIdx}|${unlockedSig}`;
    if (key !== this._lastDomKey) {
      this._lastDomKey = key;

      const listHtml = this.entries
        .map((entry, idx) => {
          const isUnlocked = this.unlocked.has(entry.id);
          const isSelected = idx === this.selectedIdx;
          return `
            <button type="button" class="carnet-hd-item ${isUnlocked ? 'unlocked' : ''} ${isSelected ? 'selected' : ''}" data-carnet-index="${idx}">
              <div class="carnet-hd-item-title">${isUnlocked ? escapeHtml(entry.title) : '??? Verrouillé'}</div>
              <div class="carnet-hd-item-sub">${isUnlocked ? `Mission ${entry.mission} • Poe` : 'Éclate une bulle-otage'}</div>
            </button>
          `;
        })
        .join('');

      const current = this.entries[this.selectedIdx] || this.entries[0];
      const currentUnlocked = current && this.unlocked.has(current.id);
      const detailHtml = currentUnlocked
        ? `
            <div>
              <div class="carnet-hd-entry-title">${escapeHtml(current.title)}</div>
              <div class="carnet-hd-entry-sub">${escapeHtml(current.subtitle)}</div>
            </div>
            <div class="carnet-hd-poe">
              <img src="./assets/sprites/poe_portrait.png" alt="Poe" />
              <div>
                <div class="carnet-hd-box-label">Poe (Narrateur)</div>
                <p>${escapeHtml(current.poeLine || current.subtitle)}</p>
              </div>
            </div>
            <div class="carnet-hd-schnouki">
              <div class="carnet-hd-box-label">Archives des Schnoukis</div>
              <p>${escapeHtml(current.schnoukiNote)}</p>
            </div>
            <div class="carnet-hd-history">
              <div class="carnet-hd-box-label">Histoire de Mulhouse</div>
              <p>${escapeHtml(current.history)}</p>
            </div>
          `
        : `
            <div class="carnet-hd-locked">
              <div class="carnet-hd-entry-title">Fiche verrouillée</div>
              <p>Libère les bulles-otages ou résous les défis de Mulhouse pour découvrir cette fiche patrimoine !</p>
            </div>
          `;

      this._domRoot.innerHTML = `
        <div class="carnet-hd-frame">
          <div class="carnet-hd-header">
            <div class="carnet-hd-title">Carnet de Mulhouse (${this.unlocked.size}/${this.entries.length})</div>
            <button type="button" class="hd-btn hd-btn-danger" data-carnet-action="close">Fermer</button>
          </div>
          <div class="carnet-hd-main">
            <div class="carnet-hd-list">${listHtml}</div>
            <div class="carnet-hd-detail">${detailHtml}</div>
          </div>
          <div class="carnet-hd-footer">Touches ↑ / ↓ pour feuilleter • P / Échap ou bouton 📖 pour reprendre la partie</div>
        </div>
      `;
    }

    this._domRoot.classList.remove('hidden');
    return true;
  }

  unlock(id) {
    if (this.unlocked.has(id)) return false;
    this.unlocked.add(id);
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx >= 0) this.selectedIdx = idx;
    if (this._open) this._syncDom();
    return true;
  }

  getEntry(id) {
    return this.entries.find((e) => e.id === id) || null;
  }

  toggle() {
    this.open = !this._open;
    return this._open;
  }

  getUnlockedCount() {
    return this.unlocked.size;
  }

  handleClick(x, y) {
    if (!this._open) return false;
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
    return true;
  }

  update(input) {
    if (!this._open) return;
    if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) {
      this.selectedIdx = (this.selectedIdx + this.entries.length - 1) % this.entries.length;
      this._syncDom();
    } else if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) {
      this.selectedIdx = (this.selectedIdx + 1) % this.entries.length;
      this._syncDom();
    }
  }

  render(ctx, assets = null) {
    if (!this._open) {
      this._hideDom();
      return;
    }

    // Dans le navigateur, le texte HD net est rendu via #hd-carnet
    if (this._syncDom()) {
      return;
    }

    // Fallback Canvas 480x270 (environnements sans DOM)
    ctx.save();
    ctx.fillStyle = 'rgba(10, 8, 22, 0.88)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.fillStyle = '#1e1936';
    ctx.fillRect(14, 10, VIEW_W - 28, VIEW_H - 20);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 2;
    ctx.strokeRect(15, 11, VIEW_W - 30, VIEW_H - 22);

    ctx.fillStyle = '#ffca28';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `CARNET DE MULHOUSE (${this.unlocked.size}/${this.entries.length})`,
      26,
      27
    );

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

    ctx.fillStyle = '#455a64';
    ctx.fillRect(24, 34, VIEW_W - 48, 1);

    this.itemZones = [];
    const listX = 24;
    const listW = 152;
    const availH = 200;
    const rowStep = Math.min(32, Math.floor(availH / Math.max(1, this.entries.length)));
    const rowH = Math.max(19, rowStep - 2);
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

    ctx.fillStyle = '#b0bec5';
    ctx.font = '7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('P / ÉCHAP ou bouton 📖 pour reprendre la partie', VIEW_W / 2, VIEW_H - 15);
    ctx.restore();
  }
}
