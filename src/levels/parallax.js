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
import {
  ParallaxBackground,
  DEFAULT_MULHOUSE_LAYERS,
  createMulhouseParallax,
} from './ParallaxBackground.js';

export { ParallaxBackground, DEFAULT_MULHOUSE_LAYERS, createMulhouseParallax };

const CULL_MARGIN = 64;

export function renderParallaxBackground(ctx, camera, level, assets) {
  const vw = camera.viewW || VIEW_W;
  const vh = camera.viewH || VIEW_H;
  const zoom = camera.zoom || 1;
  const visW = camera.getVisibleWidth ? camera.getVisibleWidth() : vw;
  const visH = camera.getVisibleHeight ? camera.getVisibleHeight() : vh;

  // Mode Parallax « Elsass Attack » :
  // - 'hybrid' (défaut) : Ciel (0.05x) + Vosges & Tour de l'Europe (0.15x) derrière les 11 tableaux illustrés HD TAB-01..11 (1.0x)
  // - 'procedural' (touche 6/F6 ou ?parallax=5layers) : 5+1 couches procédurales complètes
  if (level.useParallaxBackground && level.parallaxBg) {
    const isHybrid = level.parallaxMode !== 'procedural';
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // Remplit le haut du ciel sur mobile portrait (camera.y < 0) sans couture ni bande noire
    ctx.fillStyle = '#3e2b6b';
    ctx.fillRect(0, 0, vw, vh);
    if (zoom !== 1) ctx.scale(zoom, zoom);
    ctx.translate(0, -Math.round(camera.y + (camera.shakeOffsetY || 0)));
    level.parallaxBg.draw(ctx, camera.x + (camera.shakeOffsetX || 0), Math.ceil(visW), Math.ceil(visH), {
      pass: 'background',
      layerIds: isHybrid ? ['sky', 'horizon_vosges_tour'] : null,
    });
    ctx.restore();
    return;
  }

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
function renderPatrimoinePropSlot(ctx, slot, worldX, groundY) {
  const x = Math.floor(worldX + (slot.offsetX || 0));
  const y = Math.floor(groundY + (slot.offsetY || 0));

  ctx.save();
  // Petite ombre au sol
  ctx.fillStyle = 'rgba(18, 12, 24, 0.35)';
  ctx.fillRect(x - 7, y - 1, 14, 3);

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

    case 'klapperstein':
      // Pierre des bavards suspendue par sa chaîne près de l'Hôtel de Ville
      ctx.fillStyle = '#37474f';
      ctx.fillRect(x - 1, y - 22, 2, 10);
      ctx.fillStyle = '#90a4ae';
      ctx.fillRect(x - 5, y - 12, 10, 9);
      ctx.fillStyle = '#cfd8dc';
      ctx.fillRect(x - 4, y - 11, 8, 2);
      // Visage tirant la langue
      ctx.fillStyle = '#263238';
      ctx.fillRect(x - 3, y - 9, 2, 2);
      ctx.fillRect(x + 1, y - 9, 2, 2);
      ctx.fillStyle = '#ef5350';
      ctx.fillRect(x - 1, y - 6, 2, 3);
      break;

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

  // --- COUCHE 2 : Décors modulaires TAB-xx (dessinés en mode Hybride HD sur le ciel/horizon parallax ; sautés uniquement en mode procédural pur) ---
  if (
    level.useParallaxBackground &&
    level.parallaxMode === 'procedural' &&
    !(finale && finale.isVerticalBackdropActive && finale.isVerticalBackdropActive())
  ) {
    // Les 5 couches procédurales de fond + sol jouable sont déjà dessinées par ParallaxBackground.draw()
  } else if (level.segments && level.segments.length > 0) {
    // Soubassement pavé continu sous y = 270 pour éviter tout vide en portrait mobile
    ctx.fillStyle = '#342c36';
    ctx.fillRect(startX, VIEW_H - 1, spanW, Math.max(40, Math.ceil(visH)));

    // Si l'ascension verticale du Temple ou le Boss au sommet (97 m) est actif, dessiner le décor vertical continu
    if (finale && finale.isVerticalBackdropActive && finale.isVerticalBackdropActive()) {
      const lockX = finale.cfg?.ascentBobTimeBoss?.lockX ?? 4800;
      renderTempleAscentBackdrop(ctx, lockX, finale, assets);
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
    }

    // --- COUCHE 3 : Props patrimoniaux (propsSlots) liés à chaque tableau ---
    for (const seg of level.segments) {
      if (excludedIds && excludedIds.includes(seg.id)) continue;
      if (!seg.propsSlots || seg.propsSlots.length === 0) continue;
      const segRight = seg.worldX + seg.width;
      if (segRight < viewLeft || seg.worldX > viewRight) continue;
      for (const slot of seg.propsSlots) {
        renderPatrimoinePropSlot(ctx, slot, seg.worldX, level.groundY);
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
      ctx.drawImage(
        img,
        Math.floor(plat.x + (plat.drawOffsetX || 0)),
        Math.floor(plat.y + (plat.drawOffsetY || 0))
      );
    } else {
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(Math.floor(plat.x), Math.floor(plat.y), plat.w, 6);
    }
  }
}

/**
 * Plateformes pixel-art mulhousiennes variées (corniche en grès, marquise verrière, auvent de café)
 * alignées au pixel exact sur la surface de collision `plat.y`.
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

    // Ombre portée légère sous la corniche
    ctx.fillStyle = 'rgba(18, 12, 26, 0.36)';
    ctx.fillRect(x + 2, y + 10, w - 4, 4);

    // Tablette supérieure marchable + moulure
    ctx.fillStyle = darkCol;
    ctx.fillRect(x - 1, y - 1, w + 2, 11);
    ctx.fillStyle = topCol;
    ctx.fillRect(x, y, w, 2);
    ctx.fillStyle = mainCol;
    ctx.fillRect(x, y + 2, w, 5);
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
    ctx.fillStyle = '#607485';
    ctx.fillRect(x + 2, y - 11, w - 4, 1);
  } else if (plat.style === 'marquise') {
    // Marquise verrière Art déco / fonte + panneaux de verre turquoise-doré
    ctx.fillStyle = 'rgba(14, 14, 28, 0.38)';
    ctx.fillRect(x + 2, y + 9, w - 4, 4);

    // Cadre extérieur fonte
    ctx.fillStyle = '#1b242e';
    ctx.fillRect(x - 2, y - 1, w + 4, 10);
    // Panneaux de verre lumineux en surface
    ctx.fillStyle = '#89c4c8';
    ctx.fillRect(x, y, w, 3);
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

    // Ombre sous le store
    ctx.fillStyle = 'rgba(18, 12, 24, 0.36)';
    ctx.fillRect(x + 2, y + 12, w - 4, 4);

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

    // Reflet supérieur crépusculaire + liseré doré
    ctx.fillStyle = 'rgba(255, 240, 200, 0.35)';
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

export function renderForegroundParallax(ctx, camera, level, assets, finale = null) {
  if (finale && finale.isVerticalBackdropActive && finale.isVerticalBackdropActive()) {
    return;
  }
  const zoom = camera.zoom || 1;
  const visW = camera.getVisibleWidth ? camera.getVisibleWidth() : VIEW_W;
  const visH = camera.getVisibleHeight ? camera.getVisibleHeight() : VIEW_H;

  if (level.useParallaxBackground && level.parallaxBg) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (zoom !== 1) ctx.scale(zoom, zoom);
    ctx.translate(0, -Math.round(camera.y + (camera.shakeOffsetY || 0)));
    level.parallaxBg.drawForeground(
      ctx,
      camera.x + (camera.shakeOffsetX || 0),
      Math.ceil(visW),
      Math.ceil(visH)
    );
    ctx.restore();
    return;
  }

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
