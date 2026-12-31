// Cinématique d'introduction illustrée en 6 écrans — « Mont Sainte-Odile » (480x270, 16-bit SNES)
// Montre et explique : où on est (Mont Sainte-Odile 764 m), pourquoi on est là (Grimoire de Meio),
// ce que font les Schnoukis (Arche scellée, Source détournée, Machine d'Extraction) et les réactions du trio.

import { VIEW_W, VIEW_H } from '../../../core/camera2d.js';

export const INTRO_SLIDES = [
  {
    id: 'panorama',
    bgId: 'intro-01-panorama-mont',
    speaker: 'POE',
    speakerColor: '#ffdf80',
    portraitKey: 'poe_modal_portrait',
    fallbackPortraitKey: 'poe_portrait',
    banner: 'CHAPITRE I • MONT SAINTE-ODILE (764 M)',
    text: 'Bienvenue au Mont Sainte-Odile, sur les hauteurs des Vosges ! Là-haut veille le Couvent du Hohenbourg, protégé par le mystérieux Mur païen et sa célèbre source.',
  },
  {
    id: 'grimoire',
    bgId: '01-oree-sapins',
    speaker: 'POE',
    speakerColor: '#ffdf80',
    portraitKey: 'poe_modal_portrait',
    fallbackPortraitKey: 'poe_portrait',
    banner: 'LÉGENDE I • LE GRIMOIRE DE MEIO',
    text: "Le grimoire de Meio vous a projetés dans la première des Légendes d'Alsace ! Si la source se tarit, toute la mémoire du mont risque de s'effacer.",
  },
  {
    id: 'sabotage',
    bgId: 'intro-02-schnoukis-sabotage',
    speaker: 'POE',
    speakerColor: '#ff7043',
    portraitKey: 'poe_modal_portrait',
    fallbackPortraitKey: 'poe_portrait',
    banner: 'ALERTE • SABOTAGE SCHNOUKI !',
    text: "Les Schnoukis ont envahi la montagne ! Ils ont scellé la Porte du Mur païen, bloqué la source à 678 m et branché leur énorme Machine d'Extraction pour voler toute l'eau !",
  },
  {
    id: 'skunk',
    bgId: '01-oree-sapins',
    speaker: 'SKUNK',
    speakerColor: '#ffca28',
    portraitKey: 'portrait_skunk',
    activeCat: 'skunk',
    text: "Voler l'eau d'une légende alsacienne ?! Hors de question ! Je vais leur faire goûter à mon coup de patte blindé !",
  },
  {
    id: 'poppy',
    bgId: '01-oree-sapins',
    speaker: 'POPPY',
    speakerColor: '#4fc3f7',
    portraitKey: 'portrait_poppy',
    activeCat: 'poppy',
    text: 'On fonce ! Mes éclairs vont faire court-circuiter leurs tuyaux et leur vieille pompe en deux temps trois mouvements !',
  },
  {
    id: 'coco',
    bgId: '01-oree-sapins',
    speaker: 'COCO',
    speakerColor: '#80deea',
    portraitKey: 'portrait_coco',
    activeCat: 'coco',
    showObjectives: true,
    text: 'Et laissez-moi les grandes falaises du Mur païen ! En route pour libérer la source et Sainte Odile — Bob nous rejoindra contre la pompe !',
  },
];

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export class SainteOdileIntroSequence {
  constructor() {
    this.active = false;
    this.completed = false;
    this.slideIndex = 0;
    this.slideTime = 0;
    this.animTime = 0;
    this.revealedChars = 0;
    this.closingTimer = 0;

    this.images = new Map();
    this._imagesLoaded = false;

    this.skipBtn = { x: VIEW_W - 78, y: 8, w: 70, h: 16 };
  }

  _ensureImages() {
    if (this._imagesLoaded || typeof Image === 'undefined') return;
    this._imagesLoaded = true;
    for (const [id, file] of [
      ['intro-01-panorama-mont', 'intro-01-panorama-mont.png'],
      ['intro-02-schnoukis-sabotage', 'intro-02-schnoukis-sabotage.png'],
      ['01-oree-sapins', '01-oree-sapins.png'],
    ]) {
      const img = new Image();
      img.src = `./assets/sprites/sainte-odile/${file}`;
      this.images.set(id, img);
    }
  }

  start() {
    this._ensureImages();
    this.active = true;
    this.completed = false;
    this.slideIndex = 0;
    this.slideTime = 0;
    this.animTime = 0;
    this.revealedChars = 0;
    this.closingTimer = 0;
  }

  skip() {
    if (!this.active) return false;
    this.active = false;
    this.completed = true;
    this.closingTimer = 0;
    return true;
  }

  getCurrentSlide() {
    return INTRO_SLIDES[this.slideIndex] || INTRO_SLIDES[INTRO_SLIDES.length - 1];
  }

  advance(audio = null) {
    if (!this.active || this.closingTimer > 0) return false;
    const slide = this.getCurrentSlide();
    if (this.revealedChars < slide.text.length) {
      this.revealedChars = slide.text.length;
      audio?.playSelect?.();
      return false;
    }
    audio?.playSelect?.();
    if (this.slideIndex < INTRO_SLIDES.length - 1) {
      this.slideIndex += 1;
      this.slideTime = 0;
      this.revealedChars = 0;
      return false;
    }
    // Fin du 6e écran : court fondu doux vers le Tableau 01 jouable
    this.closingTimer = 0.36;
    audio?.playGo?.();
    return false;
  }

  handleClick(ux, uy, audio = null) {
    if (!this.active) return false;
    const b = this.skipBtn;
    if (ux >= b.x && ux <= b.x + b.w && uy >= b.y && uy <= b.y + b.h) {
      audio?.playSelect?.();
      return this.skip();
    }
    this.advance(audio);
    return true;
  }

  update(dt, input, audio = null) {
    if (!this.active) return false;
    this.animTime += dt;
    this.slideTime += dt;

    input?.consumeCatSwitch?.();

    if (this.closingTimer > 0) {
      this.closingTimer -= dt;
      if (this.closingTimer <= 0) {
        this.active = false;
        this.completed = true;
        return true;
      }
      return false;
    }

    const slide = this.getCurrentSlide();
    this.revealedChars = Math.min(slide.text.length, this.revealedChars + dt * 62);

    const jp = input?.justPressed;
    if (jp) {
      if (jp.has('Escape')) {
        audio?.playSelect?.();
        this.skip();
        return true;
      }
      if (jp.has('Enter') || jp.has('Space') || jp.has('KeyF') || jp.has('ArrowRight')) {
        this.advance(audio);
      }
    }
    return false;
  }

  render(ctx, game) {
    if (!this.active) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    const slide = this.getCurrentSlide();
    const bg = this.images.get(slide.bgId);

    // 1. Fond illustré 480x270 (avec très léger travelling sur le panorama d'ouverture)
    if (bg && bg.naturalWidth > 0) {
      if (slide.id === 'panorama') {
        const drift = Math.sin(this.slideTime * 0.45) * 4;
        ctx.drawImage(bg, Math.round(-6 + drift), -3, VIEW_W + 12, VIEW_H + 6);
      } else {
        ctx.drawImage(bg, 0, 0, VIEW_W, VIEW_H);
      }
    } else {
      ctx.fillStyle = '#26342c';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // 2. Effets animés propres à chaque plan
    this._renderSlideAtmosphere(ctx, slide, game?.assets);

    // 3. Bandeau titre en haut (plans 1 à 3) ou rappel des 3 objectifs (plan 6)
    if (slide.banner) {
      const isAlert = slide.id === 'sabotage';
      ctx.fillStyle = isAlert ? 'rgba(42, 14, 14, 0.88)' : 'rgba(14, 22, 20, 0.86)';
      ctx.fillRect(10, 8, 286, 18);
      ctx.strokeStyle = isAlert ? '#ff7043' : '#ffdf80';
      ctx.strokeRect(10.5, 8.5, 285, 17);
      ctx.fillStyle = isAlert ? '#ffccbc' : '#fff59d';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(slide.banner, 18, 20);
    } else if (slide.showObjectives) {
      ctx.fillStyle = 'rgba(14, 24, 22, 0.9)';
      ctx.fillRect(10, 8, 378, 28);
      ctx.strokeStyle = '#80deea';
      ctx.strokeRect(10.5, 8.5, 377, 27);
      ctx.fillStyle = '#80deea';
      ctx.font = 'bold 6.5px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('OBJECTIFS — MONT SAINTE-ODILE :', 18, 19);
      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 6px monospace';
      ctx.fillText('1. Ouvrir l’Arche  •  2. Rétablir la Source  •  3. Détruire la Machine', 18, 30);
    }

    // 4. Bouton discret PASSER [ÉCHAP] (haut-droite)
    const sb = this.skipBtn;
    ctx.fillStyle = 'rgba(16, 18, 24, 0.82)';
    ctx.fillRect(sb.x, sb.y, sb.w, sb.h);
    ctx.strokeStyle = '#cfd8dc';
    ctx.strokeRect(sb.x + 0.5, sb.y + 0.5, sb.w - 1, sb.h - 1);
    ctx.fillStyle = '#eceff1';
    ctx.font = 'bold 5.8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PASSER [ÉCHAP]', sb.x + sb.w / 2, sb.y + 10.5);

    // 5. Boîte de dialogue RPG 16-bit en bas d'écran + portrait pixel art
    this._renderDialogueBox(ctx, slide, game?.assets);

    // 6. Fondu doux à l'entrée du plan et à la fermeture finale
    const fadeIn = Math.max(0, 1 - this.slideTime / 0.25);
    const fadeOut = this.closingTimer > 0 ? 1 - this.closingTimer / 0.36 : 0;
    const veil = Math.max(fadeIn * 0.45, fadeOut);
    if (veil > 0.01) {
      ctx.fillStyle = `rgba(10, 14, 16, ${veil.toFixed(2)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    ctx.restore();
  }

  _renderSlideAtmosphere(ctx, slide, assets) {
    const pulse = 0.6 + 0.4 * Math.sin(this.animTime * 4.5);

    if (slide.id === 'panorama') {
      // Halo discret sur la source turquoise en bas-gauche & poussières dorées
      const g = ctx.createRadialGradient(78, 210, 4, 78, 210, 38);
      g.addColorStop(0, `rgba(128, 222, 234, ${(0.35 * pulse).toFixed(2)})`);
      g.addColorStop(1, 'rgba(128, 222, 234, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(40, 172, 76, 76);
      return;
    }

    if (slide.id === 'sabotage') {
      // Éclairs cyan sur l'arche scellée (haut-gauche) & volutes de vapeur sur la machine (droite)
      ctx.fillStyle = `rgba(128, 222, 234, ${(0.22 + 0.28 * pulse).toFixed(2)})`;
      ctx.fillRect(92, 42, 42, 66);
      const puff = (this.animTime * 24) % 22;
      ctx.fillStyle = 'rgba(236, 244, 248, 0.42)';
      ctx.fillRect(362, Math.round(48 - puff), 18, 10);
      ctx.fillRect(404, Math.round(58 - ((puff + 11) % 22)), 14, 8);
      return;
    }

    // Plans 2, 4, 5, 6 sur la clairière de Tab 01 : vortex du Grimoire + vrais sprites du trio + Poe
    if (slide.id === 'grimoire') {
      const vx = 164;
      const vy = 136;
      const r = 46 + Math.sin(this.animTime * 6) * 5;
      const vGrad = ctx.createRadialGradient(vx, vy, 4, vx, vy, r);
      vGrad.addColorStop(0, 'rgba(255, 250, 200, 0.85)');
      vGrad.addColorStop(0.55, 'rgba(255, 202, 40, 0.42)');
      vGrad.addColorStop(1, 'rgba(128, 222, 234, 0)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(vx - r, vy - r, r * 2, r * 2);
    }

    // Trio posé dans la clairière (au-dessus de la boîte de dialogue RPG)
    const cats = [
      { id: 'skunk', key: 'skunk_idle', x: 108, y: 146, w: 42, h: 36, color: '#263238' },
      { id: 'poppy', key: 'poppy_idle', x: 162, y: 148, w: 38, h: 34, color: '#d87a34' },
      { id: 'coco', key: 'coco_idle', x: 210, y: 150, w: 34, h: 32, color: '#f5f5f5' },
    ];
    for (const c of cats) {
      const isSpeaking = slide.activeCat === c.id;
      const hop = isSpeaking ? Math.round(Math.abs(Math.sin(this.animTime * 8)) * 5) : 0;
      const spr = assets?.get?.(c.key);
      // Ombre
      ctx.fillStyle = 'rgba(18, 14, 12, 0.4)';
      ctx.beginPath();
      ctx.ellipse(c.x + c.w / 2, c.y + c.h - 2, 13, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (spr && spr.naturalWidth > 0) {
        ctx.drawImage(spr, c.x, c.y - hop, c.w, c.h);
      } else {
        ctx.fillStyle = c.color;
        ctx.fillRect(c.x + 6, c.y + 8 - hop, c.w - 12, c.h - 10);
      }
      // Étincelles thématiques autour du chat qui parle
      if (isSpeaking) {
        ctx.fillStyle = slide.speakerColor || '#ffdf80';
        for (let i = 0; i < 4; i++) {
          const sx = c.x + 4 + ((i * 11 + Math.floor(this.animTime * 22)) % c.w);
          const sy = c.y - 4 + ((i * 9) % 24) - hop;
          ctx.fillRect(sx, sy, 2, 2);
        }
      }
    }

    // Poe planant à droite de la clairière
    const px = 316;
    const py = 114 + Math.round(Math.sin(this.animTime * 4) * 5);
    const flap = Math.round(Math.sin(this.animTime * 11) * 4);
    ctx.fillStyle = '#141923';
    ctx.fillRect(px - 7, py - 6, 14, 10);
    ctx.fillRect(px - 9, py - 12, 8, 7);
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(px - 13, py - 9, 4, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 7, py - 10, 2, 2);
    ctx.fillStyle = '#1c2433';
    ctx.fillRect(px - 15, py - 4 + flap, 10, 4);
    ctx.fillRect(px + 5, py - 4 - flap, 10, 4);
  }

  _renderDialogueBox(ctx, slide, assets) {
    const bx = 10;
    const by = VIEW_H - 76;
    const bw = VIEW_W - 20;
    const bh = 68;

    // Cadre RPG 16-bit sombre & doré
    ctx.fillStyle = 'rgba(12, 16, 22, 0.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = slide.speakerColor || '#ffdf80';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    ctx.lineWidth = 1;

    // Portrait pixel art à gauche (54x54)
    const px = bx + 8;
    const py = by + 7;
    const ps = 54;
    ctx.fillStyle = '#1c262e';
    ctx.fillRect(px, py, ps, ps);
    ctx.strokeStyle = '#ffdf80';
    ctx.strokeRect(px + 0.5, py + 0.5, ps - 1, ps - 1);

    const portrait =
      assets?.get?.(slide.portraitKey) ||
      (slide.fallbackPortraitKey ? assets?.get?.(slide.fallbackPortraitKey) : null);
    if (portrait && portrait.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(px + 1, py + 1, ps - 2, ps - 2);
      ctx.clip();
      ctx.drawImage(portrait, px + 1, py + 1, ps - 2, ps - 2);
      ctx.restore();
    } else {
      ctx.fillStyle = slide.speakerColor || '#ffdf80';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(slide.speaker.slice(0, 3), px + ps / 2, py + 31);
    }

    // Nom du locuteur + indicateur d'étape (1/6 .. 6/6)
    const tx = px + ps + 10;
    const tw = bx + bw - tx - 10;
    ctx.textAlign = 'left';
    ctx.fillStyle = slide.speakerColor || '#ffdf80';
    ctx.font = 'bold 8px monospace';
    ctx.fillText(slide.speaker, tx, by + 15);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#90a4ae';
    ctx.font = 'bold 6.5px monospace';
    ctx.fillText(`${this.slideIndex + 1}/${INTRO_SLIDES.length}`, bx + bw - 10, by + 14);

    // Texte avec effet machine à écrire & retour à la ligne propre
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f5f7f8';
    ctx.font = '7.5px monospace';
    const visibleText = slide.text.slice(0, Math.floor(this.revealedChars));
    const lines = wrapText(ctx, visibleText, tw);
    for (let i = 0; i < Math.min(4, lines.length); i++) {
      ctx.fillText(lines[i], tx, by + 29 + i * 11);
    }

    // Invite clignotante en bas à droite
    const isComplete = this.revealedChars >= slide.text.length;
    if (isComplete && Math.floor(this.animTime * 3.5) % 2 === 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffdf80';
      ctx.font = 'bold 6.5px monospace';
      const label =
        this.slideIndex === INTRO_SLIDES.length - 1
          ? 'C’EST PARTI ! [ENTRÉE] ▶'
          : 'SUIVANT [ENTRÉE / CLIC] ▼';
      ctx.fillText(label, bx + bw - 10, by + bh - 6);
    }
  }
}
