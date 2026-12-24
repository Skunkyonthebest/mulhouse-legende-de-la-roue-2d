// Système de particules arcade style Metal Slug (60 FPS mobile & PC, budget max 120 particules) :
// - Explosions multicouches (flash blanc 1 frame, boule de feu pixelisée, panache de fumée, braises rebondissantes)
// - Flashs de bouche directionnels, étincelles en traînées de vitesse, reflets d'impact sur pavés
// - Éclairs statiques organiques ramifiés (triple couche additive), ondes sonores & textes géants

const MAX_PARTICLES = 120;

function buildLightningSegments(x1, y1, x2, y2, steps = 5, jitter = 9) {
  const pts = [{ x: x1, y: y1 }];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const offset = (Math.random() - 0.5) * 2 * jitter;
    pts.push({
      x: x1 + dx * t + nx * offset,
      y: y1 + dy * t + ny * offset,
    });
  }
  pts.push({ x: x2, y: y2 });

  // 1 à 2 petites ramifications organiques partant des nœuds intermédiaires
  const branches = [];
  for (let i = 1; i < pts.length - 1; i++) {
    if (Math.random() < 0.55) {
      const origin = pts[i];
      const side = Math.random() < 0.5 ? -1 : 1;
      const bLen = Math.min(22, len * 0.28 + Math.random() * 10);
      const midX = origin.x + (dx / len) * (bLen * 0.5) + nx * side * (bLen * 0.45);
      const midY = origin.y + (dy / len) * (bLen * 0.5) + ny * side * (bLen * 0.45);
      const endX = midX + (dx / len) * (bLen * 0.45) + nx * side * (bLen * 0.35);
      const endY = midY + (dy / len) * (bLen * 0.45) + ny * side * (bLen * 0.35);
      branches.push([origin, { x: midX, y: midY }, { x: endX, y: endY }]);
    }
  }
  return { pts, branches };
}

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.texts = [];
    this.effects = [];
    this.groundY = 236;
  }

  clear() {
    this.particles.length = 0;
    this.texts.length = 0;
    this.effects.length = 0;
  }

  _pushParticle(p) {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  spawnExplosion(x, y, scale = 1) {
    const s = Math.max(0.6, Math.min(2.2, scale));

    // 1. Braises incandescentes qui rebondissent sur les pavés
    const emberCount = Math.min(18, Math.floor(11 * s));
    const emberColors = ['#fff59d', '#ffca28', '#ff7043', '#ff5722'];
    for (let i = 0; i < emberCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (45 + Math.random() * 130) * s;
      this._pushParticle({
        kind: 'ember',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45 * s,
        size: (1.5 + Math.random() * 2.2) * Math.min(1.3, s),
        color: emberColors[i % emberColors.length],
        life: 0.32 + Math.random() * 0.36,
        maxLife: 0.68,
        gravity: 270,
        bounce: 0.48,
      });
    }

    // 2. Panache de fumée pixelisée qui s'élève et s'élargit
    const smokeCount = Math.min(10, Math.floor(6 * s));
    const smokeColors = ['#544254', '#3b2d3f', '#6b535e'];
    for (let i = 0; i < smokeCount; i++) {
      const ox = (Math.random() - 0.5) * 16 * s;
      const oy = (Math.random() - 0.5) * 10 * s;
      this._pushParticle({
        kind: 'smoke',
        x: x + ox,
        y: y + oy,
        vx: (Math.random() - 0.5) * 26 * s,
        vy: -20 - Math.random() * 28 * s,
        size: (4 + Math.random() * 4) * Math.min(1.4, s),
        color: smokeColors[i % smokeColors.length],
        life: 0.38 + Math.random() * 0.28,
        maxLife: 0.66,
        gravity: -22,
      });
    }

    // 3. Boule de feu multicouche Metal Slug (flash blanc -> feu -> cœur sombre)
    const puffs = [];
    const puffCount = Math.min(6, Math.max(3, Math.round(4 * s)));
    for (let i = 0; i < puffCount; i++) {
      const ang = (i / puffCount) * Math.PI * 2 + Math.random() * 0.6;
      const dist = i === 0 ? 0 : (5 + Math.random() * 9) * s;
      puffs.push({
        ox: Math.cos(ang) * dist,
        oy: Math.sin(ang) * dist * 0.8 - (i === 0 ? 0 : 2 * s),
        r: (i === 0 ? 11 : 6 + Math.random() * 5) * s,
        delay: i * 0.025,
      });
    }
    this.effects.push({
      type: 'metalSlugBoom',
      x,
      y,
      scale: s,
      puffs,
      life: 0.34,
      maxLife: 0.34,
    });

    // 4. Bref reflet lumineux chaud sur les pavés si l'explosion est proche de la rue
    if (y > this.groundY - 110 && y < this.groundY + 24) {
      this.effects.push({
        type: 'groundFlash',
        x,
        y: this.groundY + 2,
        rx: 34 * s,
        ry: 8 * Math.min(1.3, s),
        color: '#ffab40',
        life: 0.22,
        maxLife: 0.22,
      });
    }
  }

  spawnMuzzleFlash(x, y, angle = 0, color = '#fff59d', scale = 1) {
    this.effects.push({
      type: 'muzzleFlash',
      x,
      y,
      angle,
      color,
      scale,
      life: 0.085,
      maxLife: 0.085,
    });
  }

  spawnHitSparks(x, y, color = '#ffeb3b', count = 6, dirX = 0) {
    const n = Math.min(12, count);
    for (let i = 0; i < n; i++) {
      const spread = (Math.random() - 0.5) * (dirX ? 1.5 : Math.PI * 2);
      const baseAngle = dirX ? (dirX > 0 ? 0 : Math.PI) : 0;
      const a = baseAngle + spread;
      const spd = 55 + Math.random() * 125;
      this._pushParticle({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 24,
        size: 1.5 + Math.random() * 1.5,
        color,
        life: 0.14 + Math.random() * 0.14,
        maxLife: 0.28,
        gravity: 190,
      });
    }
  }

  spawnDust(x, y) {
    this.spawnLandingDust(x, y, 5);
  }

  spawnPawDust(x, y, dirX = 0, count = 3) {
    const palette = ['#f5ede0', '#dfd2c3', '#bcaaa4'];
    for (let i = 0; i < count; i++) {
      const size = i % 2 === 0 ? 2 : 3;
      this._pushParticle({
        kind: 'dust',
        x: x + (Math.random() * 8 - 4),
        y: y - 2 - Math.random() * 2,
        vx: dirX * (18 + Math.random() * 26) + (Math.random() * 14 - 7),
        vy: -12 - Math.random() * 18,
        size,
        color: palette[i % palette.length],
        life: 0.18 + Math.random() * 0.12,
        maxLife: 0.3,
        gravity: 28,
      });
    }
  }

  spawnLandingDust(x, y, count = 6) {
    const palette = ['#f7f0e4', '#d7ccc8', '#a1887f'];
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this._pushParticle({
        kind: 'dust',
        x: x + side * (2 + Math.random() * 6),
        y: y - 2,
        vx: side * (24 + Math.random() * 38),
        vy: -10 - Math.random() * 22,
        size: i % 3 === 0 ? 3 : 2,
        color: palette[i % palette.length],
        life: 0.22 + Math.random() * 0.14,
        maxLife: 0.36,
        gravity: 36,
      });
    }
  }

  spawnSwitchLightning(x, y, color = '#80deea') {
    const boltData = buildLightningSegments(x - 3, y - 54, x + 1, y + 12, 6, 8);
    this.effects.push({
      type: 'bolt',
      x,
      y,
      pts: boltData.pts,
      branches: boltData.branches,
      life: 0.24,
      maxLife: 0.24,
      color,
    });
    this.spawnHitSparks(x, y, color, 10);
  }

  spawnLightningTrail(x1, y1, x2, y2, color = '#4fc3f7') {
    const boltData = buildLightningSegments(x1, y1, x2, y2, 5, 10);
    this.effects.push({
      type: 'line',
      x1,
      y1,
      x2,
      y2,
      pts: boltData.pts,
      branches: boltData.branches,
      life: 0.24,
      maxLife: 0.24,
      color,
    });
  }

  spawnShockwave(x, y, color = '#4fc3f7', maxR = 90) {
    this.effects.push({ type: 'ring', x, y, r: 8, maxR, life: 0.3, maxLife: 0.3, color });
  }

  spawnSonicRings(x, y, facing) {
    for (let i = 0; i < 3; i++) {
      this.effects.push({
        type: 'sonic',
        x: x + facing * (14 + i * 16),
        y,
        facing,
        r: 12 + i * 6,
        life: 0.42,
        maxLife: 0.42,
        color: i === 0 ? '#fff59d' : '#ff9800',
      });
    }
  }

  spawnSonicRingsUp(x, y) {
    for (let i = 0; i < 3; i++) {
      this.effects.push({
        type: 'sonicUp',
        x,
        y: y - (12 + i * 16),
        r: 12 + i * 7,
        life: 0.44,
        maxLife: 0.44,
        color: i === 0 ? '#fff59d' : '#ffca28',
      });
    }
  }

  spawnSlashArc(x, y, angle, color = '#fff59d', radius = 22) {
    this.effects.push({
      type: 'slashArc',
      x,
      y,
      angle,
      r: radius,
      life: 0.22,
      maxLife: 0.22,
      color,
    });
  }

  spawnFloatingText(x, y, text, color = '#ffffff') {
    this.texts.push({ x, y, text, color, vy: -32, life: 0.8, maxLife: 0.8, big: false });
  }

  spawnBigBanner(x, y, text, color = '#ffca28') {
    this.texts.push({ x, y, text, color, vy: -18, life: 1.05, maxLife: 1.05, big: true });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Rebond réaliste des braises sur les pavés de Mulhouse
      if (p.bounce && p.y >= this.groundY && p.vy > 0) {
        p.y = this.groundY;
        p.vy = -p.vy * p.bounce;
        p.vx *= 0.72;
      }
      if (p.kind === 'smoke') {
        p.vx *= 0.96;
        p.size += 5.5 * dt;
      } else if (p.kind === 'dust') {
        p.vx *= 0.93;
        p.size += 2.2 * dt;
      }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      if (e.life <= 0) {
        this.effects.splice(i, 1);
        continue;
      }
      if (e.type === 'sonic') {
        e.x += e.facing * 260 * dt;
        e.r += 90 * dt;
      } else if (e.type === 'sonicUp') {
        e.y -= 220 * dt;
        e.r += 85 * dt;
      }
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
    }
  }

  _drawBoltPolyline(ctx, pts, branches, color, alpha) {
    if (!pts || pts.length < 2) return;
    const strokePath = (list) => {
      ctx.beginPath();
      ctx.moveTo(Math.round(list[0].x), Math.round(list[0].y));
      for (let i = 1; i < list.length; i++) {
        ctx.lineTo(Math.round(list[i].x), Math.round(list[i].y));
      }
      ctx.stroke();
    };

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 1. Aura électrique large
    ctx.globalAlpha = alpha * 0.38;
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    strokePath(pts);

    // 2. Corps vibrant
    ctx.globalAlpha = alpha * 0.92;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    strokePath(pts);
    for (const br of branches || []) {
      ctx.lineWidth = 1.4;
      strokePath(br);
    }

    // 3. Cœur blanc incandescent
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    strokePath(pts);
    ctx.restore();
  }

  render(ctx) {
    // 1. Particules (fumée & poussière en normal, braises & étincelles lumineuses en traits rapides)
    for (const p of this.particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      const px = Math.floor(p.x);
      const py = Math.floor(p.y);

      if (p.kind === 'smoke') {
        ctx.globalAlpha = ratio * 0.55;
        ctx.fillStyle = p.color;
        const s = Math.ceil(p.size);
        ctx.fillRect(px - Math.floor(s / 2), py - Math.floor(s / 2), s, s);
      } else if (p.kind === 'dust') {
        ctx.globalAlpha = ratio * 0.65;
        const s = Math.ceil(p.size);
        ctx.fillStyle = 'rgba(42, 32, 42, 0.35)';
        ctx.fillRect(px, py + 1, s, s);
        ctx.fillStyle = p.color;
        ctx.fillRect(px, py, s, s);
      } else if (p.kind === 'spark') {
        // Étincelle directionnelle en micro-trait de vitesse + cœur blanc
        ctx.globalAlpha = ratio;
        const tailX = Math.round(px - p.vx * 0.032);
        const tailY = Math.round(py - p.vy * 0.032);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, p.size * 0.85);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(px, py);
        ctx.stroke();
        if (ratio > 0.55) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px, py, 1, 1);
        }
      } else if (p.kind === 'ember') {
        ctx.globalAlpha = Math.min(1, ratio * 1.3);
        const s = Math.max(1, Math.ceil(p.size));
        ctx.fillStyle = p.color;
        ctx.fillRect(px, py, s, s);
        if (ratio > 0.6) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px, py, 1, 1);
        }
      } else {
        ctx.globalAlpha = ratio;
        ctx.fillStyle = p.color;
        ctx.fillRect(px, py, Math.ceil(p.size), Math.ceil(p.size));
      }
    }
    ctx.globalAlpha = 1;

    // 2. Effets spéciaux multicouches
    for (const e of this.effects) {
      const t = 1 - e.life / e.maxLife;
      const alpha = Math.max(0, e.life / e.maxLife);
      ctx.save();

      if (e.type === 'metalSlugBoom') {
        const cx = Math.floor(e.x);
        const cy = Math.floor(e.y);
        const s = e.scale || 1;

        // Phase 1 : flash blanc aveuglant + étoile 4 branches
        if (t < 0.24) {
          const ft = 1 - t / 0.24;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = ft * 0.92;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx, cy, (14 + t * 44) * s, 0, Math.PI * 2);
          ctx.fill();
          // Branches lumineuses
          const arm = Math.round((20 + t * 28) * s);
          ctx.fillStyle = '#fff59d';
          ctx.fillRect(cx - arm, cy - 1, arm * 2, 3);
          ctx.fillRect(cx - 1, cy - arm, 3, arm * 2);
        }

        // Phase 2 : boules de feu pixelisées superposées (rouge-orange -> or -> cœur blanc)
        for (const puff of e.puffs || []) {
          const pt = Math.max(0, (t - puff.delay) / Math.max(0.01, 1 - puff.delay));
          if (pt <= 0 || pt >= 1) continue;
          const px = Math.round(cx + puff.ox * (0.65 + pt * 0.75));
          const py = Math.round(cy + puff.oy * (0.65 + pt * 0.75) - pt * 6 * s);
          const rad = Math.max(2, puff.r * (0.6 + Math.sin(pt * Math.PI * 0.85) * 0.75));

          ctx.globalAlpha = Math.max(0, (1 - pt) * 0.95);
          ctx.fillStyle = pt < 0.35 ? '#ff7043' : pt < 0.7 ? '#d84315' : '#4a3542';
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();

          if (pt < 0.65) {
            ctx.fillStyle = pt < 0.3 ? '#fff59d' : '#ffca28';
            ctx.beginPath();
            ctx.arc(px - 1, py - 1, rad * 0.62, 0, Math.PI * 2);
            ctx.fill();
          }
          if (pt < 0.28) {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px, py, rad * 0.32, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (e.type === 'groundFlash') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.36;
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.ellipse(Math.round(e.x), Math.round(e.y), Math.round(e.rx * (0.7 + t * 0.5)), Math.round(e.ry), 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'muzzleFlash') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.rotate(e.angle);
        const sc = (e.scale || 1) * (1 - t * 0.4);
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.moveTo(10 * sc, 0);
        ctx.lineTo(0, -5 * sc);
        ctx.lineTo(-4 * sc, 0);
        ctx.lineTo(0, 5 * sc);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(1, 0, 3 * sc, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'flashCircle') {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(Math.floor(e.x), Math.floor(e.y), e.r + (e.maxR - e.r) * t, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'ring') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = e.color;
        ctx.lineWidth = Math.max(1.2, 3.5 * alpha);
        ctx.beginPath();
        ctx.arc(Math.floor(e.x), Math.floor(e.y), e.r + (e.maxR - e.r) * t, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'sonic') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(Math.floor(e.x), Math.floor(e.y), e.r * 0.45, e.r, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'sonicUp') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(Math.floor(e.x), Math.floor(e.y), e.r, e.r * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'slashArc') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.translate(Math.floor(e.x), Math.floor(e.y));
        ctx.rotate(e.angle);
        const rad = e.r + t * 5;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, rad, -0.78, 0.78);
        ctx.stroke();
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(2, 0, rad - 3, -0.68, 0.68);
        ctx.stroke();
      } else if (e.type === 'bolt' || e.type === 'line') {
        this._drawBoltPolyline(ctx, e.pts, e.branches, e.color, alpha);
      }
      ctx.restore();
    }

    // 3. Textes flottants arcade lisibles avec ombre nette
    for (const t of this.texts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.font = t.big ? 'bold 14px monospace' : 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(t.text, Math.floor(t.x) + 1, Math.floor(t.y) + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, Math.floor(t.x), Math.floor(t.y));
      ctx.restore();
    }
  }
}
