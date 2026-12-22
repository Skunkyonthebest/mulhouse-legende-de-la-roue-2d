// Source de vérité unique pour l'équilibrage combat joueur :
// Invariant 1 : portée patte nue (sans arme, hors Bob) >= MIN_PAW_LONG_REACH (longue portée arcade)
// Invariant 2 : dégâts patte nue < dégâts arme dorsale < dégâts Bob

export const MIN_PAW_LONG_REACH = 120;

export const PAW_STATS = {
  skunk: { damage: 18, attackRange: 144, attackCooldown: 0.36 },
  poppy: { damage: 14, attackRange: 132, attackCooldown: 0.27 },
  coco: { damage: 10, attackRange: 120, attackCooldown: 0.18 },
};

export const DORSAL_WEAPONS = {
  gas: {
    id: 'gas',
    projectileType: 'gas',
    damage: 24,
    speed: 190,
    cooldown: 0.28,
    animTime: 0.22,
    sparkColor: '#a5d6a7',
    sparkCount: 4,
    projectileLife: 1.1,
  },
  laser: {
    id: 'laser',
    projectileType: 'laser',
    damage: 26,
    speed: 440,
    cooldown: 0.16,
    animTime: 0.16,
    sparkColor: '#4fc3f7',
    sparkCount: 4,
    projectileLife: 1.1,
  },
  bretzelisateur: {
    id: 'bretzelisateur',
    projectileType: 'bretzel',
    damage: 30,
    speed: 340,
    cooldown: 0.22,
    animTime: 0.2,
    sparkColor: '#ffca28',
    sparkCount: 4,
    projectileLife: 1.1,
  },
  rockets: {
    id: 'rockets',
    projectileType: 'rocket',
    damage: 38,
    speed: 280,
    cooldown: 0.34,
    animTime: 0.24,
    sparkColor: '#ff7043',
    sparkCount: 5,
    projectileLife: 1.1,
  },
};

export const BOB_ATTACKS = {
  flame: {
    projectileType: 'flame',
    damage: 42,
    speed: 265,
    cooldown: 0.14,
    projectileLife: 1.1,
  },
  meteor: {
    projectileType: 'meteor',
    damage: 76,
    speed: 245,
    cooldown: 2.6,
    projectileLife: 1.1,
  },
};
