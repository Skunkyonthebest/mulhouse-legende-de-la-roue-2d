// Physique AABB déterministe 2D sans moteur tiers

export const GRAVITY_UP = 680;
export const GRAVITY_DOWN = 1040; // Gravité asymétrique : chute plus nerveuse
export const MAX_FALL_SPEED = 420;
export const COYOTE_TIME = 0.12;
export const JUMP_BUFFER_TIME = 0.12;

export function aabbOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function resolveEntityWorld(entity, dt, level, options = {}) {
  const { dropThrough = false, minX = 0, maxX = level.width } = options;
  const prevBottom = entity.y + entity.h;

  // Gravité asymétrique
  const g = entity.vy < 0 ? GRAVITY_UP : GRAVITY_DOWN;
  entity.vy = Math.min(MAX_FALL_SPEED, entity.vy + g * dt);

  // Déplacement X
  entity.x += entity.vx * dt;
  entity.touchingWall = 0;

  if (entity.x < minX) {
    entity.x = minX;
    entity.vx = Math.max(0, entity.vx);
    entity.touchingWall = -1;
  }
  if (entity.x + entity.w > maxX) {
    entity.x = maxX - entity.w;
    entity.vx = Math.min(0, entity.vx);
    entity.touchingWall = 1;
  }

  // Murs solides éventuels (pour wall-slide / wall-jump de Coco)
  if (level.walls) {
    for (const wall of level.walls) {
      if (aabbOverlap(entity, wall)) {
        if (entity.vx > 0) {
          entity.x = wall.x - entity.w;
          entity.vx = 0;
          entity.touchingWall = 1;
        } else if (entity.vx < 0) {
          entity.x = wall.x + wall.w;
          entity.vx = 0;
          entity.touchingWall = -1;
        }
      }
    }
  }

  // Déplacement Y
  entity.y += entity.vy * dt;
  entity.onGround = false;

  // Sol principal de la rue
  if (entity.y + entity.h >= level.groundY) {
    entity.y = level.groundY - entity.h;
    entity.vy = 0;
    entity.onGround = true;
  }

  // Plateformes traversables par le dessous (échafaudages, balcons)
  if (!dropThrough && entity.vy >= 0 && level.platforms) {
    for (const p of level.platforms) {
      const horiz = entity.x + entity.w > p.x + 3 && entity.x < p.x + p.w - 3;
      if (horiz && prevBottom <= p.y + 5 && entity.y + entity.h >= p.y) {
        entity.y = p.y - entity.h;
        entity.vy = 0;
        entity.onGround = true;
      }
    }
  }
}
