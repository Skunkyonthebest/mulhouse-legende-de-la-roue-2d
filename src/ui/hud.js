// HUD Arcade inspiré de mockup-gameplay.png :
// 1P, portraits des 3 chats + PV individuels, arme dorsale + munitions, jauge statique,
// titre de mission, score et flèche rouge clignotante « GO! -> ».

import { VIEW_W } from '../core/camera2d.js';
import { CATS_CONFIG } from '../player/catsConfig.js';

export class ArcadeHUD {
  constructor() {
    this.goArrowTimer = 0;
    this.portraitZones = []; // Zones cliquables/tactiles pour switcher de chat directement sur le HUD
  }

  triggerGoArrow(duration = 3.2) {
    this.goArrowTimer = duration;
  }

  update(dt) {
    if (this.goArrowTimer > 0) {
      this.goArrowTimer -= dt;
    }
  }

  render(ctx, game) {
    const { player, assets } = game;
    const vw = game.viewW || VIEW_W;
    const vh = game.viewH || 270;
    const isNarrow = vw < 380;
    const hudScale = isNarrow ? Math.max(0.76, vw / 360) : 1;
    const sw = vw / hudScale;
    const sh = vh / hudScale;

    this.portraitZones = [];

    ctx.save();
    if (hudScale !== 1) ctx.scale(hudScale, hudScale);

    // --- HAUT GAUCHE : 1P + Portraits des 3 chats ---
    ctx.fillStyle = 'rgba(14, 16, 30, 0.85)';
    ctx.fillRect(6, 5, 162, 34);
    ctx.strokeStyle = '#90a4ae';
    ctx.lineWidth = 1;
    ctx.strokeRect(6.5, 5.5, 161, 33);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('1P', 10, 21);

    for (let i = 0; i < 3; i++) {
      const cfg = CATS_CONFIG[i];
      const st = player.team[i];
      const active = i === player.activeIndex;
      const px = 28 + i * 28;
      const py = 8;

      this.portraitZones.push({
        x: px * hudScale,
        y: py * hudScale,
        w: 24 * hudScale,
        h: 28 * hudScale,
        index: i,
      });

      // Cadre portrait
      ctx.fillStyle = active ? '#263238' : '#121520';
      ctx.fillRect(px, py, 24, 22);
      ctx.strokeStyle = active ? '#ffca28' : '#546e7a';
      ctx.lineWidth = active ? 2 : 1;
      ctx.strokeRect(px + 0.5, py + 0.5, 23, 21);

      const pImg = assets.get(cfg.sprites.portrait);
      if (pImg) {
        ctx.save();
        if (st.stunTimer > 0) ctx.globalAlpha = 0.35;
        ctx.drawImage(pImg, px + 1, py + 1, 22, 20);
        ctx.restore();
      }

      // Numéro de touche
      ctx.fillStyle = active ? '#ffca28' : '#b0bec5';
      ctx.font = 'bold 7px monospace';
      ctx.fillText(cfg.keyLabel, px + 2, py + 8);

      // Cooldown si sonné
      if (st.stunTimer > 0) {
        ctx.fillStyle = '#ff5252';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(Math.ceil(st.stunTimer) + 's', px + 12, py + 16);
        ctx.textAlign = 'left';
      }

      // Barre de vie individuelle
      const hpRatio = Math.max(0, st.hp / st.maxHp);
      ctx.fillStyle = '#263238';
      ctx.fillRect(px, py + 23, 24, 4);
      ctx.fillStyle = hpRatio > 0.45 ? '#66bb6a' : hpRatio > 0.2 ? '#ffa726' : '#ef5350';
      ctx.fillRect(px, py + 23, Math.ceil(24 * hpRatio), 4);
    }

    // Slot Arme active (Bretzelisateur, Laser, Gaz, Mini-Roquettes)
    const wx = 114;
    const wy = 8;
    ctx.fillStyle = '#181c2c';
    ctx.fillRect(wx, wy, 48, 28);
    ctx.strokeStyle = player.weapon ? '#ffca28' : '#455a64';
    ctx.lineWidth = 1;
    ctx.strokeRect(wx + 0.5, wy + 0.5, 47, 27);

    if (player.weapon) {
      const weaponMeta = {
        bretzelisateur: { icon: 'bretzel_small', label: 'BRETZ' },
        laser: { icon: 'weapon_laser', label: 'LASER' },
        gas: { icon: 'weapon_gas', label: 'GAZ' },
        rockets: { icon: 'weapon_rockets', label: 'ROQ' },
      }[player.weapon.id] || { icon: 'bretzel_small', label: 'ARME' };
      const icon = assets.get(weaponMeta.icon);
      if (icon) ctx.drawImage(icon, wx + 3, wy + 5, 20, 16);
      ctx.fillStyle = '#ffca28';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(String(player.weapon.ammo).padStart(2, '0'), wx + 26, wy + 16);
      ctx.fillStyle = '#cfd8dc';
      ctx.font = '6px monospace';
      ctx.fillText(weaponMeta.label, wx + 24, wy + 24);
    } else {
      ctx.fillStyle = '#78909c';
      ctx.font = 'bold 7px monospace';
      ctx.fillText('PATTES', wx + 7, wy + 17);
    }

    // Jauge d'énergie statique (sous le bloc 1P)
    const gx = 6;
    const gy = 42;
    const gw = 122;
    const ready = player.staticEnergy >= 100;
    ctx.fillStyle = 'rgba(14, 16, 30, 0.85)';
    ctx.fillRect(gx, gy, gw, 10);
    const activeOverdrive = (game.stormZones || []).find(
      (z) => z.alive && z.type === 'super_overdrive'
    );
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;

    if (activeOverdrive) {
      const oTheme = activeOverdrive.getTheme();
      const oRatio = Math.max(0, Math.min(1, activeOverdrive.life / (activeOverdrive.duration || 30)));
      const warnBlink = activeOverdrive.life <= 5.0 && Math.floor(nowMs / 110) % 2 === 0;
      const pulseBorder = Math.floor(nowMs / 150) % 2 === 0 ? '#ffffff' : oTheme.primary;

      // Barre gauche : indique l'Overdrive en cours (remplace STATIQUE 0%)
      ctx.fillStyle = oTheme.secondary;
      ctx.fillRect(gx + 1, gy + 1, Math.floor((gw - 2) * oRatio), 8);
      ctx.fillStyle = warnBlink ? '#ffffff' : oTheme.primary;
      ctx.fillRect(gx + 1, gy + 1, Math.floor((gw - 2) * oRatio), 4);
      ctx.strokeStyle = warnBlink ? '#ff5252' : pulseBorder;
      ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, 9);

      ctx.font = 'bold 7px monospace';
      const ovLabel = `★ ${oTheme.label} ${activeOverdrive.life.toFixed(1)}s ★`;
      ctx.fillStyle = '#09090b';
      ctx.fillText(ovLabel, gx + 5, gy + 8);
      ctx.fillStyle = warnBlink ? '#ffeb3b' : '#ffffff';
      ctx.fillText(ovLabel, gx + 4, gy + 7);
    } else {
      ctx.fillStyle = ready
        ? Math.floor(nowMs / 160) % 2 === 0
          ? '#fff59d'
          : '#4fc3f7'
        : '#29b6f6';
      ctx.fillRect(gx + 1, gy + 1, Math.floor(((gw - 2) * player.staticEnergy) / 100), 8);
      ctx.strokeStyle = ready ? '#ffca28' : '#78909c';
      ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, 9);

      ctx.font = 'bold 7px monospace';
      const superText = ready ? 'SUPER PRÊT! [ESPACE]' : `STATIQUE ${Math.floor(player.staticEnergy)}%`;
      ctx.fillStyle = '#000';
      ctx.fillText(superText, gx + 5, gy + 8);
      ctx.fillStyle = ready ? '#ffeb3b' : '#ffffff';
      ctx.fillText(superText, gx + 4, gy + 7);
    }

    // Badge Mode Trop-Plein, Super Overdrive 30 s (BAWAWWW ! / DASH ! / ZOOMIE !) ou passif du chat actif
    const activeStorm = (game.stormZones || []).find(
      (z) => z.alive && z.type !== 'dragon_mega_laser' && z.type !== 'super_overdrive'
    );
    const activeCatCfg = CATS_CONFIG[player.activeIndex];
    let badgeX = 132;
    const drawBadge = (text, bg, fg) => {
      const bw = Math.max(54, text.length * 4.7 + 8);
      ctx.fillStyle = bg;
      ctx.fillRect(badgeX, 42, bw, 10);
      ctx.fillStyle = fg;
      ctx.font = 'bold 7px monospace';
      ctx.fillText(text, badgeX + 4, 49);
      badgeX += bw + 4;
    };

    if (activeOverdrive) {
      // Grande jauge d'Overdrive colorée & pulsante dédiée (se vide sur 30 s + clignote à <= 5 s)
      const oTheme = activeOverdrive.getTheme();
      const oRatio = Math.max(0, Math.min(1, activeOverdrive.life / (activeOverdrive.duration || 30)));
      const warnBlink = activeOverdrive.life <= 5.0 && Math.floor(nowMs / 110) % 2 === 0;
      const bw = 134;
      const by = 41;
      ctx.fillStyle = 'rgba(10, 8, 22, 0.92)';
      ctx.fillRect(badgeX, by, bw, 11);
      ctx.fillStyle = warnBlink ? '#ff5252' : oTheme.secondary;
      ctx.fillRect(badgeX + 1, by + 1, Math.floor((bw - 2) * oRatio), 9);
      ctx.fillStyle = warnBlink ? '#ffeb3b' : oTheme.primary;
      ctx.fillRect(badgeX + 1, by + 1, Math.floor((bw - 2) * oRatio), 4);
      ctx.strokeStyle = warnBlink ? '#ffffff' : oTheme.primary;
      ctx.lineWidth = 1;
      ctx.strokeRect(badgeX + 0.5, by + 0.5, bw - 1, 10);
      ctx.font = 'bold 7px monospace';
      const tag =
        activeOverdrive.activeCatId === 'skunk'
          ? 'INVINCIBLE • TITAN DORÉ'
          : activeOverdrive.activeCatId === 'poppy'
          ? 'INVINCIBLE • MODE PATOUNE'
          : 'INVINCIBLE • 2 CLONES';
      ctx.fillStyle = '#09090b';
      ctx.fillText(tag, badgeX + 5, by + 9);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(tag, badgeX + 4, by + 8);
      badgeX += bw + 4;
    } else if (player.fatModeTimer > 0) {
      const isCoco = activeCatCfg?.id === 'coco';
      drawBadge(
        isCoco ? `TURBO ${player.fatModeTimer.toFixed(1)}s` : `TROP-PLEIN ${player.fatModeTimer.toFixed(1)}s`,
        isCoco ? '#80deea' : '#ffca28',
        '#140f20'
      );
    } else if (player.goldenArmorTimer > 0) {
      drawBadge(`BAWAWWW ! ${player.goldenArmorTimer.toFixed(1)}s`, '#ffca28', '#140f20');
    } else if (activeStorm) {
      drawBadge(
        activeStorm.type === 'poppy_patoune' || activeStorm.type === 'poppy_dash'
          ? 'PATOUNE !'
          : `ORAGE ${activeStorm.life.toFixed(1)}s`,
        '#ff80ab',
        '#140f20'
      );
    } else if (player.ninjaModeTimer > 0) {
      drawBadge(`ZOOMIE ! ${player.ninjaModeTimer.toFixed(1)}s`, '#80deea', '#0d1b2a');
    } else if (player.choucrouteBuffTimer > 0) {
      drawBadge(`CHOUCROUTE +30%`, '#ffab91', '#140f20');
    } else if (player.munsterBuffTimer > 0) {
      drawBadge(`MUNSTER ${player.munsterBuffTimer.toFixed(1)}s`, '#a5d6a7', '#140f20');
    } else if (player.isProtecting?.()) {
      drawBadge('PROTECTION', '#80deea', '#0d1b2a');
    } else if (player.bretzelStreak > 0) {
      drawBadge(`PLATS ${player.bretzelStreak}/5`, 'rgba(14, 16, 30, 0.85)', '#ffca28');
    } else if (activeCatCfg) {
      const passiveTag =
        activeCatCfg.id === 'skunk'
          ? 'COMBO 3× / ONDE'
          : activeCatCfg.id === 'poppy'
          ? 'SUPER ×2'
          : player.wallClimbing
          ? 'GRIMPE MUR !'
          : player.airJumpsLeft >= 2
          ? '3×SAUT + MUR'
          : player.airJumpsLeft === 1
          ? 'SALTO PRÊT !'
          : 'GRIMPE + 3×GRIFFE';
      drawBadge(passiveTag, 'rgba(14, 16, 30, 0.85)', activeCatCfg.accent);
    }

    // --- HAUT CENTRE : Titre Mission (masqué en portrait étroit pour éviter tout chevauchement) ---
    if (!isNarrow) {
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      const titleX = Math.floor(sw * 0.5);
      ctx.fillStyle = '#000000';
      ctx.fillText(game.level.title, titleX + 1, 15);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(game.level.title, titleX, 14);
    }

    // --- HAUT DROITE : SCORE (dégagé des boutons outils 📖⛶📱🔊) ---
    const scoreRight = isNarrow ? sw - 10 : sw - 78;
    const scoreY = isNarrow ? 34 : 15;
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'right';
    const scoreStr = `SCORE: ${String(game.score).padStart(6, '0')}`;
    ctx.fillStyle = '#000000';
    ctx.fillText(scoreStr, scoreRight + 1, scoreY + 1);
    ctx.fillStyle = '#fff59d';
    ctx.fillText(scoreStr, scoreRight, scoreY);
    ctx.textAlign = 'left';

    // --- INDICATEUR MONTURE DRAGON BOB (masqué pendant la cinématique calme de redescente bob_dropoff) ---
    if (game.bob && game.bob.mounted && game.finale?.phase !== 'bob_dropoff') {
      const bx = 6;
      const by = 55;
      const bw = 138;
      const ready = game.bob.meteorCooldown <= 0;
      const ratio = ready
        ? 1
        : Math.max(0, 1 - game.bob.meteorCooldown / game.bob.meteorCooldownMax);
      ctx.fillStyle = 'rgba(20, 12, 12, 0.88)';
      ctx.fillRect(bx, by, bw, 10);
      ctx.fillStyle = ready ? '#ff7043' : '#8d6e63';
      ctx.fillRect(bx + 1, by + 1, Math.floor((bw - 2) * ratio), 8);
      ctx.strokeStyle = ready ? '#ffca28' : '#78909c';
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 9);
      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 7px monospace';
      ctx.fillText(
        ready ? 'BOB EN VOL • MÉTÉORE PRÊT!' : 'BOB EN VOL • RECHARGE...',
        bx + 4,
        by + 8
      );
    }

    // --- COMPTEUR CARNET DE MULHOUSE (discret en haut à droite sous score) ---
    if (game.carnet) {
      ctx.textAlign = 'right';
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#80deea';
      ctx.fillText(
        `CARNET ${game.carnet.getUnlockedCount()}/${game.carnet.entries.length} [P]`,
        scoreRight,
        scoreY + 12
      );
      ctx.textAlign = 'left';
    }

    // --- BARRE DE VIE DU BOSS (Amiral Ciboulo) ---
    if (game.boss && game.boss.alive && !game.boss.dying) {
      const bw = Math.min(250, Math.floor(sw - 36));
      const bx = Math.floor((sw - bw) / 2);
      const by = game.isMobileView ? 62 : Math.floor(sh - 20);
      ctx.fillStyle = 'rgba(12, 10, 24, 0.9)';
      ctx.fillRect(bx - 2, by - 10, bw + 4, 20);
      ctx.strokeStyle = '#ff5252';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 1.5, by - 9.5, bw + 3, 19);

      ctx.textAlign = 'center';
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#fff59d';
      ctx.fillText(`BOSS : ${game.boss.name}`, sw / 2, by - 2);

      const ratio = Math.max(0, game.boss.hp / game.boss.maxHp);
      ctx.fillStyle = '#263238';
      ctx.fillRect(bx, by + 1, bw, 7);
      ctx.fillStyle = ratio > 0.5 ? '#ef5350' : '#ff9800';
      ctx.fillRect(bx, by + 1, Math.floor(bw * ratio), 7);
      ctx.textAlign = 'left';
    }

    // --- INDICATEUR D'ARÈNE VERROUILLÉE (vague + ennemis restants) ---
    if (game.activeArena && !game.activeArena.isBossArena) {
      const rem = game.enemies.filter(
        (e) => e.alive && e.arenaId === game.activeArena.id
      ).length;
      const waveNum = Math.min(game.activeArena.waveIndex + 1, game.activeArena.waves.length);
      const totalWaves = game.activeArena.waves.length;
      const bw = 132;
      const bx = Math.floor((sw - bw) / 2);
      const by = isNarrow ? 56 : 22;
      ctx.fillStyle = 'rgba(183, 28, 28, 0.88)';
      ctx.fillRect(bx, by, bw, 12);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 11);
      ctx.textAlign = 'center';
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#fff59d';
      ctx.fillText(
        `VAGUE ${waveNum}/${totalWaves} • RESTE : ${rem}`,
        bx + bw / 2,
        by + 9
      );
      ctx.textAlign = 'left';
    }

    // --- FLÈCHE ROUGE CLIGNOTANTE « GO! -> » ---
    if (this.goArrowTimer > 0 && Math.floor(performance.now() / 190) % 2 === 0) {
      const gx2 = Math.floor(sw - 74);
      const gy2 = 56;
      ctx.fillStyle = '#000';
      ctx.fillRect(gx2 - 2, gy2 - 2, 68, 22);
      ctx.fillStyle = '#e53935';
      ctx.fillRect(gx2, gy2, 64, 18);
      ctx.strokeStyle = '#ffeb3b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(gx2 + 0.5, gy2 + 0.5, 63, 17);

      ctx.fillStyle = '#fff59d';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GO! ➔', gx2 + 32, gy2 + 13);
      ctx.textAlign = 'left';
    }

    ctx.restore();
  }
}
