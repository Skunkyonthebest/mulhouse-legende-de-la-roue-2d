// Rendu 5 couches strict style Metal Slug avec culling horizontal et support zoom mobile :
// Couche 1 (Plan 0/1) : Ciel crépusculaire & parallaxe lointaine
// Couche 2 (Plan 2a)  : Décors modulaires TAB-xx (arrière-plan)
// Couche 3 (Plan 2b)  : Props patrimoniaux (propsSlots) & plateformes traversables
// Couche 4 (main.js)  : Ennemis, projectiles, joueurs et effets
// Couche 5 (Plan 3)   : Premier plan léger (+ HUD, Flash Info, Carnet dans main.js)

import { VIEW_W, VIEW_H } from '../core/camera2d.js';
import {
  renderTempleAnimatedBackdrop,
  renderTempleAscentBackdrop,
  renderTimeSceneBackdrop,
} from './templeAscentPhase.js';
import { renderStreetAtmosphereBackdrop } from './streetAtmosphere.js';

const CULL_MARGIN = 64;

export function renderParallaxBackground(ctx, camera, level, assets) {
  const vw = camera.viewW || VIEW_W;
  const vh = camera.viewH || VIEW_H;
  const zoom = camera.zoom || 1;
  const visW = camera.getVisibleWidth ? camera.getVisibleWidth() : vw;

  // --- COUCHE 1 : Ciel crépusculaire orangé/violet couvrant tout l'écran ---
  const grad = ctx.createLinearGradient(0, 0, 0, vh);
  grad.addColorStop(0, '#3a2b66');
  grad.addColorStop(0.28, '#5c3c78');
  grad.addColorStop(0.58, '#a65c6c');
  grad.addColorStop(0.84, '#e18e5e');
  grad.addColorStop(1, '#342c36');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, vw, vh);

  // Nuages crépusculaires doux (parallaxe 0.05x)
  ctx.save();
  if (zoom !== 1) ctx.scale(zoom, zoom);
  const cloudPeriod = VIEW_W;
  const cloudScroll = Math.floor(camera.x * 0.05) % cloudPeriod;
  const cloudOffsetY = Math.floor(-camera.y * 0.15);
  ctx.fillStyle = 'rgba(246, 178, 128, 0.16)';
  for (let rep = -1; rep <= Math.ceil(visW / cloudPeriod) + 1; rep++) {
    const ox = rep * cloudPeriod - cloudScroll;
    ctx.fillRect(ox + 26, 26 + cloudOffsetY, 86, 5);
    ctx.fillRect(ox + 42, 22 + cloudOffsetY, 48, 4);
    ctx.fillRect(ox + 205, 36 + cloudOffsetY, 94, 5);
    ctx.fillRect(ox + 225, 32 + cloudOffsetY, 52, 4);
    ctx.fillRect(ox + 365, 22 + cloudOffsetY, 74, 5);
  }

  // Horizon de Mulhouse (parallaxe 0.25x) visible en fond/secours ou au-dessus des décors
  const skyline = assets.get('bg_skyline');
  if (skyline && (!level.segments || level.segments.length === 0)) {
    const sw = skyline.width;
    const scroll1 = ((Math.floor(camera.x * 0.25) % sw) + sw) % sw;
    const skyY = Math.floor(level.groundY - skyline.height + 6 - camera.y);
    for (let x = -scroll1; x < visW + sw; x += sw) {
      ctx.drawImage(skyline, Math.floor(x), skyY);
    }
    const seamGrad = ctx.createLinearGradient(0, skyY - 6, 0, skyY + 14);
    seamGrad.addColorStop(0, 'rgba(92, 69, 120, 0.85)');
    seamGrad.addColorStop(1, 'rgba(92, 69, 120, 0)');
    ctx.fillStyle = seamGrad;
    ctx.fillRect(0, skyY - 6, visW + 4, 20);
  }
  ctx.restore();
}

/**
 * Saynètes pixel-art discrètes liées aux emplacements patrimoniaux (`propsSlots`) des tableaux Mulhouse.
 */
function renderPatrimoinePropSlot(ctx, slot, worldX, groundY, animTime = 0) {
  const x = Math.floor(worldX + (slot.offsetX || 0));
  const y = Math.floor(groundY + (slot.offsetY || 0));

  ctx.save();
  // Petite ombre au sol (uniquement pour les objets posés au sol, pas pour le Klapperstein suspendu au mur)
  if (slot.type !== 'klapperstein') {
    ctx.fillStyle = 'rgba(18, 12, 24, 0.35)';
    ctx.fillRect(x - 7, y - 1, 14, 3);
  }

  switch (slot.type) {
    case 'kougelhopf':
      // Présentoir bois + kougelhopf doré saupoudré de sucre glace
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(x - 6, y - 4, 12, 4);
      ctx.fillStyle = '#d98a3c';
      ctx.fillRect(x - 5, y - 11, 10, 7);
      ctx.fillRect(x - 4, y - 13, 8, 2);
      ctx.fillStyle = '#fff8e1';
      ctx.fillRect(x - 4, y - 13, 8, 2);
      ctx.fillRect(x - 5, y - 11, 2, 2);
      ctx.fillRect(x + 3, y - 11, 2, 2);
      break;

    case 'tissu_kelsch':
      // Rouleau de tissu Kelsch à carreaux rouges et écrus sur présentoir
      ctx.fillStyle = '#4e342e';
      ctx.fillRect(x - 7, y - 10, 14, 10);
      ctx.fillStyle = '#f5eedc';
      ctx.fillRect(x - 6, y - 9, 12, 8);
      ctx.fillStyle = '#c62828';
      ctx.fillRect(x - 6, y - 9, 12, 2);
      ctx.fillRect(x - 6, y - 5, 12, 2);
      ctx.fillRect(x - 3, y - 9, 2, 8);
      ctx.fillRect(x + 2, y - 9, 2, 8);
      break;

    case 'poterie_soufflenheim':
      // Moule / pichet en terre vernissée bleue & crème
      ctx.fillStyle = '#1565c0';
      ctx.fillRect(x - 5, y - 9, 10, 9);
      ctx.fillRect(x - 3, y - 12, 6, 3);
      ctx.fillStyle = '#fff59d';
      ctx.fillRect(x - 3, y - 7, 2, 2);
      ctx.fillRect(x + 1, y - 7, 2, 2);
      ctx.fillRect(x - 1, y - 4, 2, 2);
      break;

    case 'verre_vert':
      // Verre alsacien à pied vert sur guéridon
      ctx.fillStyle = '#3e2723';
      ctx.fillRect(x - 5, y - 5, 10, 5);
      ctx.fillStyle = '#43a047';
      ctx.fillRect(x - 1, y - 9, 2, 4);
      ctx.fillRect(x - 3, y - 13, 6, 4);
      ctx.fillStyle = '#c8e6c9';
      ctx.fillRect(x - 2, y - 12, 2, 2);
      break;

    case 'klapperstein': {
      // Klapperstein — célèbre « pierre des bavards » sculptée, suspendue par sa chaîne en fer forgé sur la façade de l'Hôtel de Ville
      const sway = Math.round(Math.sin(animTime * 1.7) * 1);
      const hx = x + sway;
      const topY = y - 42;
      const headTop = y - 31;

      // Halo doré discret pour attirer l'œil sur le monument patrimonial
      ctx.fillStyle = 'rgba(255, 224, 130, 0.22)';
      ctx.fillRect(hx - 13, headTop - 2, 26, 26);

      // Potence / applique murale en fer forgé
      ctx.fillStyle = '#1b1622';
      ctx.fillRect(x - 6, topY, 12, 5);
      ctx.fillStyle = '#546e7a';
      ctx.fillRect(x - 5, topY + 1, 10, 3);
      ctx.fillStyle = '#b0bec5';
      ctx.fillRect(x - 4, topY + 1, 8, 1);

      // Chaîne en fer forgé (3 maillons épais + anneau de suspension)
      ctx.fillStyle = '#1b1622';
      ctx.fillRect(x - 2, topY + 4, 4, 8);
      ctx.fillStyle = '#78909c';
      ctx.fillRect(x - 1, topY + 5, 2, 2);
      ctx.fillRect(hx - 1, topY + 8, 2, 2);
      ctx.fillStyle = '#cfd8dc';
      ctx.fillRect(x - 1, topY + 5, 1, 1);
      ctx.fillRect(hx - 1, topY + 8, 1, 1);

      // Ombre portée marquée de la pierre sur la façade rose
      ctx.fillStyle = 'rgba(18, 10, 26, 0.56)';
      ctx.fillRect(hx - 9, headTop + 3, 21, 19);
      ctx.fillRect(hx - 7, headTop + 1, 17, 23);

      // Silhouette ovale sculptée (contour sombre 16-bit)
      ctx.fillStyle = '#1e1726';
      ctx.fillRect(hx - 8, headTop - 1, 16, 23);
      ctx.fillRect(hx - 10, headTop + 1, 20, 19);
      ctx.fillRect(hx - 11, headTop + 4, 22, 13);

      // Corps de la pierre en grès gris-ocre sculpté
      ctx.fillStyle = '#9aa8b2';
      ctx.fillRect(hx - 7, headTop, 14, 21);
      ctx.fillRect(hx - 9, headTop + 2, 18, 17);
      ctx.fillRect(hx - 10, headTop + 5, 20, 11);

      // Ombrage pierre (bas & joue droite)
      ctx.fillStyle = '#6c7a84';
      ctx.fillRect(hx - 8, headTop + 16, 16, 4);
      ctx.fillRect(hx - 6, headTop + 19, 12, 2);
      ctx.fillRect(hx + 6, headTop + 4, 4, 12);

      // Reliefs éclairés (front, pommettes & reflet crépusculaire)
      ctx.fillStyle = '#d4dee3';
      ctx.fillRect(hx - 7, headTop + 1, 12, 3);
      ctx.fillRect(hx - 9, headTop + 4, 3, 7);
      ctx.fillRect(hx - 8, headTop + 11, 3, 3);
      ctx.fillRect(hx + 4, headTop + 11, 3, 3);
      ctx.fillStyle = '#f5ebd6';
      ctx.fillRect(hx - 6, headTop + 1, 8, 1);

      // Sourcils froncés sculptés
      ctx.fillStyle = '#2d2636';
      ctx.fillRect(hx - 7, headTop + 5, 5, 2);
      ctx.fillRect(hx + 2, headTop + 5, 5, 2);

      // Grands yeux écarquillés très lisibles
      ctx.fillStyle = '#1b1422';
      ctx.fillRect(hx - 7, headTop + 7, 5, 4);
      ctx.fillRect(hx + 2, headTop + 7, 5, 4);
      ctx.fillStyle = '#f5f5f5';
      ctx.fillRect(hx - 6, headTop + 8, 3, 2);
      ctx.fillRect(hx + 3, headTop + 8, 3, 2);
      ctx.fillStyle = '#141018';
      ctx.fillRect(hx - 5, headTop + 8, 2, 2);
      ctx.fillRect(hx + 3, headTop + 8, 2, 2);

      // Nez sculpté
      ctx.fillStyle = '#cfd8dc';
      ctx.fillRect(hx - 1, headTop + 8, 2, 4);
      ctx.fillStyle = '#455059';
      ctx.fillRect(hx - 2, headTop + 11, 4, 1);

      // Bouche grimaçante grande ouverte
      ctx.fillStyle = '#1a0e1b';
      ctx.fillRect(hx - 6, headTop + 13, 12, 5);
      ctx.fillStyle = '#eceff1';
      ctx.fillRect(hx - 5, headTop + 13, 10, 1);

      // Grosse langue rouge-corail tirée (symbole emblématique du Klapperstein)
      ctx.fillStyle = '#7f1218';
      ctx.fillRect(hx - 4, headTop + 15, 8, 8);
      ctx.fillRect(hx - 3, headTop + 22, 6, 2);
      ctx.fillStyle = '#e53935';
      ctx.fillRect(hx - 3, headTop + 15, 6, 7);
      ctx.fillRect(hx - 2, headTop + 21, 4, 2);
      ctx.fillStyle = '#ff8a80';
      ctx.fillRect(hx - 2, headTop + 16, 2, 4);
      ctx.fillStyle = '#b71c1c';
      ctx.fillRect(hx, headTop + 16, 1, 5);

      // Petite plaque patrimoniale en laiton sous la pierre
      const pw = 50;
      const px = x - Math.floor(pw / 2);
      const py = y - 6;
      ctx.fillStyle = 'rgba(18, 12, 22, 0.92)';
      ctx.fillRect(px, py, pw, 9);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, 8);
      ctx.fillStyle = '#ffe082';
      ctx.font = 'bold 6px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('KLAPPERSTEIN', x, py + 7);
      break;
    }

    default:
      break;
  }
  ctx.restore();
}

export function renderPlayableStreet(ctx, camera, level, assets, finale = null) {
  const visW = camera.getVisibleWidth ? camera.getVisibleWidth() : VIEW_W;
  const visH = camera.getVisibleHeight ? camera.getVisibleHeight() : VIEW_H;
  const viewLeft = camera.x - CULL_MARGIN;
  const viewRight = camera.x + visW + CULL_MARGIN;
  const startX = Math.floor(viewLeft);
  const spanW = Math.ceil(visW + CULL_MARGIN * 2);
  const animTime = finale ? finale.animTime : performance.now() / 1000;
  const ascentProgress = finale ? finale.ascentProgress : 1;
  const excludedIds =
    finale &&
    finale.phase === 'hdv_anchor' &&
    camera.locked &&
    finale.cfg?.anchorHotelDeVille?.excludeSegments
      ? finale.cfg.anchorHotelDeVille.excludeSegments
      : null;

  // --- COUCHE 2 : Décors modulaires TAB-xx (arrière-plan continu aligné sur floorY) ---
  if (level.segments && level.segments.length > 0) {
    // Soubassement pavé continu sous y = 270 pour éviter tout vide en portrait mobile
    ctx.fillStyle = '#342c36';
    ctx.fillRect(startX, VIEW_H - 1, spanW, Math.max(40, Math.ceil(visH)));

    // Si l'ascension verticale du Temple ou le Boss au sommet (97 m) est actif, dessiner le décor vertical continu
    if (finale && finale.isVerticalBackdropActive && finale.isVerticalBackdropActive()) {
      const lockX = finale.cfg?.ascentBobTimeBoss?.lockX ?? 4800;
      renderTempleAscentBackdrop(ctx, lockX, finale, assets, camera);
    } else if (finale?.meio?.isLoreStageActive?.()) {
      finale.meio.renderLoreBackdrop(ctx, camera, level, assets);
    } else {
      for (const seg of level.segments) {
        if (excludedIds && excludedIds.includes(seg.id)) continue;
        const segRight = seg.worldX + seg.width;
        if (segRight < viewLeft || seg.worldX > viewRight) continue;

        const drawX = Math.floor(seg.worldX);
        const drawY = Math.floor(level.groundY - (seg.floorY ?? level.groundY));

        if (seg.aerial) {
          renderTimeSceneBackdrop(ctx, seg, animTime, ascentProgress);
          continue;
        }

        const img = assets.get(seg.id);
        if (img && img.naturalWidth > 0) {
          ctx.drawImage(img, drawX, drawY, seg.width, seg.height);
        } else {
          ctx.fillStyle = '#3b2e3c';
          ctx.fillRect(drawX, drawY, seg.width, seg.height);
        }

        if (seg.animatedBackdrop) {
          renderTempleAnimatedBackdrop(ctx, seg, animTime);
        }
      }

      // Ambiance crépusculaire vivante : léger voile (8-11 %), cigognes, feuilles d'arbres, fontaine TAB-08 & halos lampadaires
      renderStreetAtmosphereBackdrop(ctx, camera, level, animTime, finale);
    }

    // --- COUCHE 3 : Props patrimoniaux (propsSlots) liés à chaque tableau (masqués en ascension verticale / LORE_STAGE) ---
    if (
      !finale?.meio?.isLoreStageActive?.() &&
      !(finale && finale.isVerticalBackdropActive && finale.isVerticalBackdropActive())
    ) {
      for (const seg of level.segments) {
        if (excludedIds && excludedIds.includes(seg.id)) continue;
        if (!seg.propsSlots || seg.propsSlots.length === 0) continue;
        const segRight = seg.worldX + seg.width;
        if (segRight < viewLeft || seg.worldX > viewRight) continue;
        for (const slot of seg.propsSlots) {
          renderPatrimoinePropSlot(ctx, slot, seg.worldX, level.groundY, animTime);
        }
      }
    }
  } else {
    // Fallback hérité pour les niveaux sans segments modulaires TAB-xx
    const wallTop = Math.floor(level.groundY - 42);
    ctx.fillStyle = '#4a373f';
    ctx.fillRect(startX, wallTop, spanW, 46);
    ctx.fillStyle = '#654b51';
    ctx.fillRect(startX, wallTop, spanW, 4);
    ctx.fillStyle = '#33242b';
    const pillarStart = Math.floor(startX / 48) * 48;
    for (let px = pillarStart; px < startX + spanW; px += 48) {
      ctx.fillRect(px, wallTop + 6, 8, 38);
      ctx.fillStyle = '#3e2d35';
      ctx.fillRect(px + 18, wallTop + 12, 16, 20);
      ctx.fillStyle = '#33242b';
    }

    for (const b of level.buildings) {
      const img = assets.get(b.sprite);
      if (!img) continue;
      if (!camera.isVisible(b.x, img.width)) continue;
      ctx.drawImage(img, Math.floor(b.x), Math.floor(level.groundY - img.height + (b.offsetY || 0)));
    }

    ctx.fillStyle = '#2d242c';
    ctx.fillRect(startX, level.groundY + 34, spanW, Math.max(40, Math.ceil(visH)));

    const tileImg = assets.get(level.groundSprite || 'ground_tram');
    if (tileImg) {
      const tw = tileImg.width;
      const startTile = Math.max(0, Math.floor((camera.x - CULL_MARGIN) / tw));
      const endTile = Math.ceil((camera.x + visW + CULL_MARGIN) / tw);
      const gy = Math.floor(level.groundY - 6);
      for (let i = startTile; i <= endTile; i++) {
        const tx = i * tw;
        if (tx > level.width) break;
        ctx.drawImage(tileImg, Math.floor(tx), gy);
      }
    } else {
      ctx.fillStyle = '#5d534a';
      ctx.fillRect(Math.floor(camera.x), level.groundY, Math.ceil(visW), Math.ceil(visH));
    }

    for (const prop of level.props) {
      const img = assets.get(prop.sprite);
      if (!img) continue;
      if (!camera.isVisible(prop.x, img.width)) continue;
      ctx.drawImage(img, Math.floor(prop.x), Math.floor(level.groundY - img.height + (prop.offsetY || 2)));
    }
  }

  // Plateformes traversables par le dessous (échafaudage unique, balcons, corniches, marquises, auvents)
  for (const plat of level.platforms) {
    if (!camera.isVisible(plat.x, plat.w)) continue;
    if (plat.style) {
      renderStyledPlatform(ctx, plat);
      continue;
    }
    const img = plat.sprite ? assets.get(plat.sprite) : null;
    if (img) {
      const px = Math.floor(plat.x);
      const py = Math.floor(plat.y);
      // Ombre portée douce sur la façade sous les balcons/échafaudages pour ancrage architectural
      ctx.fillStyle = 'rgba(16, 10, 24, 0.28)';
      ctx.fillRect(px + 2, py + 7, plat.w - 4, 6);
      ctx.fillStyle = 'rgba(16, 10, 24, 0.14)';
      ctx.fillRect(px + 4, py + 13, plat.w - 8, 5);
      ctx.drawImage(
        img,
        Math.floor(plat.x + (plat.drawOffsetX || 0)),
        Math.floor(plat.y + (plat.drawOffsetY || 0))
      );
      // Reflet couchant subtil sur l'arête supérieure marchable (lisibilité + harmonie crépusculaire)
      ctx.fillStyle = 'rgba(255, 224, 168, 0.36)';
      ctx.fillRect(px + 1, py, plat.w - 2, 1);
    } else {
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(Math.floor(plat.x), Math.floor(plat.y), plat.w, 6);
    }
  }
}

/**
 * Plateformes pixel-art mulhousiennes variées (corniche en grès, marquise verrière, auvent de café)
 * alignées au pixel exact sur la surface de collision `plat.y`, avec patine crépusculaire et ombre portée.
 */
function renderStyledPlatform(ctx, plat) {
  const x = Math.floor(plat.x);
  const y = Math.floor(plat.y);
  const w = Math.floor(plat.w);

  ctx.save();
  if (plat.style === 'corniche') {
    const isRose = plat.tone === 'rose';
    const topCol = isRose ? '#f2b8a2' : '#f0d8b0';
    const mainCol = isRose ? '#c97b6d' : '#c69e72';
    const shadeCol = isRose ? '#8e4d45' : '#8c6946';
    const darkCol = '#2a1c22';

    // Ombre portée dégradée 2 niveaux sur la façade sous la corniche
    ctx.fillStyle = 'rgba(16, 10, 24, 0.42)';
    ctx.fillRect(x + 1, y + 10, w - 2, 6);
    ctx.fillStyle = 'rgba(16, 10, 24, 0.20)';
    ctx.fillRect(x + 3, y + 16, w - 6, 6);

    // Tablette supérieure marchable + moulure
    ctx.fillStyle = darkCol;
    ctx.fillRect(x - 1, y - 1, w + 2, 11);
    ctx.fillStyle = topCol;
    ctx.fillRect(x, y, w, 2);
    // Reflet couchant doré sur l'arête supérieure
    ctx.fillStyle = 'rgba(255, 232, 178, 0.58)';
    ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = mainCol;
    ctx.fillRect(x, y + 2, w, 5);
    // Jointures de pierre verticales discrètes (patine grès des Vosges)
    ctx.fillStyle = 'rgba(42, 28, 34, 0.26)';
    for (let sx = x + 16; sx < x + w - 8; sx += 22) {
      ctx.fillRect(sx, y + 2, 1, 5);
    }
    ctx.fillStyle = shadeCol;
    ctx.fillRect(x + 2, y + 7, w - 4, 2);

    // Modillons / consoles sculptées sous la corniche
    for (let bx = x + 6; bx <= x + w - 12; bx += 18) {
      ctx.fillStyle = darkCol;
      ctx.fillRect(bx - 1, y + 9, 8, 8);
      ctx.fillStyle = mainCol;
      ctx.fillRect(bx, y + 9, 6, 6);
      ctx.fillStyle = shadeCol;
      ctx.fillRect(bx + 1, y + 13, 4, 3);
    }

    // Fin garde-corps fer forgé discret à l'arrière (ne gêne pas la lecture du joueur)
    ctx.fillStyle = '#2d3742';
    ctx.fillRect(x + 2, y - 11, w - 4, 2);
    for (let rx = x + 3; rx <= x + w - 4; rx += 10) {
      ctx.fillRect(rx, y - 10, 2, 10);
    }
    ctx.fillStyle = '#8b8394';
    ctx.fillRect(x + 2, y - 11, w - 4, 1);
  } else if (plat.style === 'marquise') {
    // Marquise verrière Art déco / fonte + panneaux de verre turquoise-doré
    ctx.fillStyle = 'rgba(14, 10, 26, 0.42)';
    ctx.fillRect(x + 1, y + 9, w - 2, 6);
    ctx.fillStyle = 'rgba(14, 10, 26, 0.20)';
    ctx.fillRect(x + 4, y + 15, w - 8, 6);

    // Cadre extérieur fonte
    ctx.fillStyle = '#1b242e';
    ctx.fillRect(x - 2, y - 1, w + 4, 10);
    // Panneaux de verre lumineux en surface avec reflet crépusculaire ambré
    ctx.fillStyle = '#89c4c8';
    ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = 'rgba(255, 224, 166, 0.46)';
    ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = '#4e848d';
    ctx.fillRect(x, y + 3, w, 3);
    // Nervures métalliques + bandeau doré
    ctx.fillStyle = '#2d3d4a';
    for (let gx = x + 10; gx < x + w - 4; gx += 14) {
      ctx.fillRect(gx, y, 2, 7);
    }
    ctx.fillStyle = '#e5b96c';
    ctx.fillRect(x - 1, y + 6, w + 2, 2);

    // Consoles en fer forgé aux extrémités et au centre
    for (const cx of [x + 6, Math.floor(x + w / 2 - 2), x + w - 11]) {
      ctx.fillStyle = '#1b242e';
      ctx.fillRect(cx, y + 8, 5, 11);
      ctx.fillStyle = '#475c6c';
      ctx.fillRect(cx + 1, y + 8, 2, 9);
      ctx.fillStyle = '#2d3d4a';
      ctx.fillRect(cx - 2, y + 8, 9, 3);
    }
  } else if (plat.style === 'auvent') {
    // Store-banne rayé alsacien (bordeaux/crème ou vert sapin/crème)
    const stripeA = plat.tone === 'sapin' ? '#2e6b4e' : '#9c2d3a';
    const stripeADark = plat.tone === 'sapin' ? '#1d4734' : '#6b1c26';
    const stripeB = '#f2e4c9';
    const stripeBDark = '#c9b693';

    // Ombre portée dégradée 2 niveaux sous le store
    ctx.fillStyle = 'rgba(16, 10, 24, 0.42)';
    ctx.fillRect(x + 1, y + 12, w - 2, 6);
    ctx.fillStyle = 'rgba(16, 10, 24, 0.20)';
    ctx.fillRect(x + 3, y + 18, w - 6, 5);

    // Contour supérieur + armature métallique
    ctx.fillStyle = '#241820';
    ctx.fillRect(x - 1, y - 1, w + 2, 12);

    // Rayures verticales + festons inférieurs
    const stripeW = 8;
    for (let sx = 0; sx < w; sx += stripeW) {
      const segW = Math.min(stripeW, w - sx);
      const isA = Math.floor(sx / stripeW) % 2 === 0;
      ctx.fillStyle = isA ? stripeA : stripeB;
      ctx.fillRect(x + sx, y, segW, 7);
      ctx.fillStyle = isA ? stripeADark : stripeBDark;
      ctx.fillRect(x + sx, y + 7, segW, 3);
      // Petit feston arrondi en bas
      ctx.fillStyle = isA ? stripeADark : stripeBDark;
      ctx.fillRect(x + sx + 1, y + 10, Math.max(1, segW - 2), 2);
    }

    // Reflet supérieur crépusculaire chaud + liseré doré
    ctx.fillStyle = 'rgba(255, 234, 184, 0.52)';
    ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = '#e5b96c';
    ctx.fillRect(x, y + 7, w, 1);

    // Bras de maintien en fer noir aux deux extrémités
    ctx.fillStyle = '#262b34';
    ctx.fillRect(x + 3, y + 10, 3, 9);
    ctx.fillRect(x + w - 6, y + 10, 3, 9);
  }
  ctx.restore();
}

export function renderForegroundParallax(ctx, camera, level, assets) {
  const zoom = camera.zoom || 1;
  const visW = camera.getVisibleWidth ? camera.getVisibleWidth() : VIEW_W;
  // --- COUCHE 5 : Premier plan léger (1.15x) aligné au sol ---
  ctx.save();
  if (zoom !== 1) ctx.scale(zoom, zoom);
  for (const fg of level.foregroundProps) {
    const img = assets.get(fg.sprite);
    if (!img) continue;
    const screenX = Math.floor(fg.x - camera.x * 1.15);
    if (screenX + img.width < -CULL_MARGIN || screenX > visW + CULL_MARGIN) continue;
    const baseY = Math.floor(level.groundY + 24 - img.height + (fg.offsetY || 0) - camera.y);
    ctx.drawImage(img, screenX, baseY);
  }
  ctx.restore();
}
