// Parallaxe 4 plans style Metal Slug avec culling strict et support du zoom caméra mobile :
// Plan 0 (0.05x) ciel crépusculaire, Plan 1 (0.25x) horizon Mulhouse,
// Plan 2 (1.0x) rue jouable modulaire, Plan 3 (1.15x) premier plan.

import { VIEW_W, VIEW_H } from '../core/camera2d.js';

export function renderParallaxBackground(ctx, camera, level, assets) {
  const vw = camera.viewW || VIEW_W;
  const vh = camera.viewH || VIEW_H;
  const zoom = camera.zoom || 1;
  const visW = camera.getVisibleWidth ? camera.getVisibleWidth() : vw;

  // --- PLAN 0 (0.05x) : Ciel crépusculaire orangé/violet couvrant tout l'écran ---
  const grad = ctx.createLinearGradient(0, 0, 0, vh);
  grad.addColorStop(0, '#261d46');
  grad.addColorStop(0.28, '#4e396d');
  grad.addColorStop(0.58, '#a05d6b');
  grad.addColorStop(0.84, '#d98c5f');
  grad.addColorStop(1, '#3b2e3c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, vw, vh);

  // Nuages crépusculaires doux (0.05x)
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

  // --- PLAN 1 (0.25x) : Bandeau d'horizon de Mulhouse (aligné au sol via camera.y) ---
  const skyline = assets.get('bg_skyline');
  if (skyline) {
    const sw = skyline.width;
    const scroll1 = ((Math.floor(camera.x * 0.25) % sw) + sw) % sw;
    const skyY = Math.floor(level.groundY - skyline.height + 6 - camera.y);
    for (let x = -scroll1; x < visW + sw; x += sw) {
      ctx.drawImage(skyline, Math.floor(x), skyY);
    }
    // Fondu doux sur le bord supérieur du bandeau skyline pour effacer toute couture
    const seamGrad = ctx.createLinearGradient(0, skyY - 6, 0, skyY + 14);
    seamGrad.addColorStop(0, 'rgba(92, 69, 120, 0.85)');
    seamGrad.addColorStop(1, 'rgba(92, 69, 120, 0)');
    ctx.fillStyle = seamGrad;
    ctx.fillRect(0, skyY - 6, visW + 4, 20);
  }
  ctx.restore();
}

export function renderPlayableStreet(ctx, camera, level, assets) {
  const visW = camera.getVisibleWidth ? camera.getVisibleWidth() : VIEW_W;
  const visH = camera.getVisibleHeight ? camera.getVisibleHeight() : VIEW_H;

  // --- PLAN 2 (1.0x) : Rue jouable modulaire (avec culling strict) ---
  // 0. Fond de ruelle/muret alsacien continu (évite tout trou plat entre les maisons)
  const startX = Math.floor(camera.x - 60);
  const spanW = Math.ceil(visW + 140);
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

  // 1. Bâtiments d'arrière-plan de rue
  for (const b of level.buildings) {
    const img = assets.get(b.sprite);
    if (!img) continue;
    if (!camera.isVisible(b.x, img.width)) continue;
    ctx.drawImage(img, Math.floor(b.x), Math.floor(level.groundY - img.height + (b.offsetY || 0)));
  }

  // 2. Sol pavé et rails de tramway raccordables + soubassement continu sous les rails
  ctx.fillStyle = '#2d242c';
  ctx.fillRect(startX, level.groundY + 34, spanW, Math.max(40, Math.ceil(visH)));

  const tileImg = assets.get(level.groundSprite || 'ground_tram');
  if (tileImg) {
    const tw = tileImg.width;
    const startTile = Math.max(0, Math.floor((camera.x - 60) / tw));
    const endTile = Math.ceil((camera.x + visW + 60) / tw);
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

  // 3. Props de rue (fontaine du Hallebardier, terrasses, tonneaux)
  for (const prop of level.props) {
    const img = assets.get(prop.sprite);
    if (!img) continue;
    if (!camera.isVisible(prop.x, img.width)) continue;
    ctx.drawImage(img, Math.floor(prop.x), Math.floor(level.groundY - img.height + (prop.offsetY || 2)));
  }

  // 4. Plateformes traversables par le dessous (échafaudages & balcons)
  for (const plat of level.platforms) {
    if (!camera.isVisible(plat.x, plat.w)) continue;
    const img = assets.get(plat.sprite);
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

export function renderForegroundParallax(ctx, camera, level, assets) {
  const zoom = camera.zoom || 1;
  const visW = camera.getVisibleWidth ? camera.getVisibleWidth() : VIEW_W;
  // --- PLAN 3 (1.15x) : Premier plan (lampadaires, tonneaux proches) aligné au sol ---
  ctx.save();
  if (zoom !== 1) ctx.scale(zoom, zoom);
  for (const fg of level.foregroundProps) {
    const img = assets.get(fg.sprite);
    if (!img) continue;
    const screenX = Math.floor(fg.x - camera.x * 1.15);
    if (screenX + img.width < -60 || screenX > visW + 60) continue;
    const baseY = Math.floor(level.groundY + 24 - img.height + (fg.offsetY || 0) - camera.y);
    ctx.drawImage(img, screenX, baseY);
  }
  ctx.restore();
}

