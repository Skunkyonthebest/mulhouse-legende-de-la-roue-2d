// Système de particules arcade style Metal Slug (explosions, étincelles, éclairs, ondes sonores, textes géants)

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.texts = [];
    this.effects = [];
  }

  clear() {
    this.particles.length = 0;
    this.texts.length = 0;
    this.effects.length = 0;
  }

  spawnExplosion(x, y, scale = 1) {
    const count = Math.floor(14 * scale);
    const colors = ['#fff59d', '#ffca28', '#ff7043', '#d84315', '#5d4037'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (35 + Math.random() * 115) * scale;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 30,
        size: (2 + Math.random() * 4) * scale,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 0.25 + Math.random() * 0.3,
        maxLife: 0.55,
        gravity: 220,
      });
    }
    this.effects.push({ type: 'flashCircle', x, y, r: 6 * scale, maxR: 26 * scale, life: 0.2, maxLife: 0.2, color: '#fff176' });
  }

  spawnHitSparks(x, y, color = '#ffeb3b', count = 6) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        size: 2 + Math.random() * 2,
        color,
        life: 0.16 + Math.random() * 0.16,
        maxLife: 0.32,
        gravity: 180,
      });
    }
  }

  spawnDust(x, y) {
    for (let i = 0; i < 5; i++) {
      this.particles.push({
        x: x + (Math.random() * 12 - 6),
        y: y - 2,
        vx: Math.random() * 44 - 22,
        vy: -15 - Math.random() * 22,
        size: 3,
        color: '#d7ccc8',
        life: 0.25,
        maxLife: 0.25,
        gravity: 0,
      });
    }
  }

  spawnSwitchLightning(x, y, color = '#80deea') {
    this.effects.push({ type: 'bolt', x, y, life: 0.22, maxLife: 0.22, color });
    this.spawnHitSparks(x, y, color, 10);
  }

  spawnLightningTrail(x1, y1, x2, y2) {
    this.effects.push({ type: 'line', x1, y1, x2, y2, life: 0.22, maxLife: 0.22, color: '#4fc3f7' });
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

  render(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), Math.ceil(p.size), Math.ceil(p.size));
    }
    ctx.globalAlpha = 1;

    for (const e of this.effects) {
      const t = 1 - e.life / e.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, e.life / e.maxLife);
      if (e.type === 'flashCircle') {
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(Math.floor(e.x), Math.floor(e.y), e.r + (e.maxR - e.r) * t, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'ring') {
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(Math.floor(e.x), Math.floor(e.y), e.r + (e.maxR - e.r) * t, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'sonic') {
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(Math.floor(e.x), Math.floor(e.y), e.r * 0.45, e.r, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'bolt') {
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.floor(e.x - 4), Math.floor(e.y - 46));
        ctx.lineTo(Math.floor(e.x + 5), Math.floor(e.y - 22));
        ctx.lineTo(Math.floor(e.x - 3), Math.floor(e.y - 6));
        ctx.lineTo(Math.floor(e.x + 2), Math.floor(e.y + 12));
        ctx.stroke();
      } else if (e.type === 'line') {
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(Math.floor(e.x1), Math.floor(e.y1));
        ctx.lineTo(Math.floor((e.x1 + e.x2) / 2), Math.floor((e.y1 + e.y2) / 2 - 8));
        ctx.lineTo(Math.floor(e.x2), Math.floor(e.y2));
        ctx.stroke();
      }
      ctx.restore();
    }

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
