// Parallaxe 4 plans style Metal Slug avec culling strict :
// Plan 0 (0.05x) ciel crépusculaire, Plan 1 (0.25x) horizon Mulhouse,
// Plan 2 (1.0x) rue jouable modulaire, Plan 3 (1.15x) premier plan.

import { VIEW_W, VIEW_H } from '../core/camera2d.js';

export function renderParallaxBackground(ctx, camera, level, assets) {
  // --- PLAN 0 (0.05x) : Ciel crépusculaire orangé/violet bouclant en continu ---
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#362b5c');
  grad.addColorStop(0.32, '#5c4578');
  grad.addColorStop(0.62, '#a7636c');
  grad.addColorStop(0.84, '#d98c5f');
  grad.addColorStop(1, '#3b2e3c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Nuages crépusculaires doux (0.05x)
  const cloudScroll = Math.floor(camera.x * 0.05) % VIEW_W;
  ctx.fillStyle = 'rgba(246, 178, 128, 0.16)';
  for (let rep = -1; rep <= 1; rep++) {
    const ox = rep * VIEW_W - cloudScroll;
    ctx.fillRect(ox + 26, 26, 86, 5);
    ctx.fillRect(ox + 42, 22, 48, 4);
    ctx.fillRect(ox + 205, 36, 94, 5);
    ctx.fillRect(ox + 225, 32, 52, 4);
    ctx.fillRect(ox + 365, 22, 74, 5);
  }

  // --- PLAN 1 (0.25x) : Bandeau d'horizon de Mulhouse (Temple Saint-Étienne, Tour de l'Europe) ---
  const skyline = assets.get('bg_skyline');
  if (skyline) {
    const sw = skyline.width;
    const scroll1 = Math.floor(camera.x * 0.25) % sw;
    const skyY = Math.floor(level.groundY - skyline.height + 6);
    for (let x = -scroll1; x < VIEW_W; x += sw) {
      ctx.drawImage(skyline, Math.floor(x), skyY);
    }
    // Fondu doux sur le bord supérieur du bandeau skyline pour effacer toute couture
    const seamGrad = ctx.createLinearGradient(0, skyY - 6, 0, skyY + 14);
    seamGrad.addColorStop(0, 'rgba(92, 69, 120, 0.85)');
    seamGrad.addColorStop(1, 'rgba(92, 69, 120, 0)');
    ctx.fillStyle = seamGrad;
    ctx.fillRect(0, skyY - 6, VIEW_W, 20);
  }
}

export function renderPlayableStreet(ctx, camera, level, assets) {
  // --- PLAN 2 (1.0x) : Rue jouable modulaire (avec culling strict) ---
  // 0. Fond de ruelle/muret alsacien continu (évite tout trou plat entre les maisons)
  const startX = Math.floor(camera.x - 60);
  const viewW = VIEW_W + 120;
  const wallTop = Math.floor(level.groundY - 42);
  ctx.fillStyle = '#4a373f';
  ctx.fillRect(startX, wallTop, viewW, 46);
  ctx.fillStyle = '#654b51';
  ctx.fillRect(startX, wallTop, viewW, 4);
  ctx.fillStyle = '#33242b';
  const pillarStart = Math.floor(startX / 48) * 48;
  for (let px = pillarStart; px < startX + viewW; px += 48) {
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

  // 2. Sol pavé et rails de tramway raccordables
  const tileImg = assets.get(level.groundSprite || 'ground_tram');
  if (tileImg) {
    const tw = tileImg.width;
    const startTile = Math.max(0, Math.floor((camera.x - 60) / tw));
    const endTile = Math.ceil((camera.x + VIEW_W + 60) / tw);
    const gy = Math.floor(level.groundY - 6);
    for (let i = startTile; i <= endTile; i++) {
      const tx = i * tw;
      if (tx > level.width) break;
      ctx.drawImage(tileImg, Math.floor(tx), gy);
    }
  } else {
    ctx.fillStyle = '#5d534a';
    ctx.fillRect(Math.floor(camera.x), level.groundY, VIEW_W, VIEW_H - level.groundY);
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
  // --- PLAN 3 (1.15x) : Premier plan (lampadaires, tonneaux proches) pour la profondeur arcade ---
  ctx.save();
  for (const fg of level.foregroundProps) {
    const img = assets.get(fg.sprite);
    if (!img) continue;
    const screenX = Math.floor(fg.x - camera.x * 1.15);
    if (screenX + img.width < -60 || screenX > VIEW_W + 60) continue;
    ctx.drawImage(img, screenX, Math.floor(VIEW_H - img.height - 14 + (fg.offsetY || 0)));
  }
  ctx.restore();
}
