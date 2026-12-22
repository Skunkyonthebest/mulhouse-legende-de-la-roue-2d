// Mission 1 complète (~3200 px, ~7 écrans) : Place de la Réunion -> Hôtel de Ville
// Inclut les 5 Schnoukis (Soldat, Lourd, Volant, Kamikaze, Technicien),
// les bulles-otages (Carnet de Mulhouse), la monture Bob et Boss 1 Amiral Ciboulo !

import { Schnouki } from '../entities/schnouki.js';
import { DestructibleCrate, ExplosiveBarrel } from '../entities/destructible.js';
import { HostageBubble } from '../entities/hostageBubble.js';
import { BobMount } from '../player/bobMount.js';

export function createMission1() {
  const groundY = 224;
  const width = 3240; // ~6.75 écrans de 480px

  return {
    id: 'mission1',
    title: 'MISSION 1 — PLACE DE LA RÉUNION',
    width,
    groundY,
    groundSprite: 'ground_tram',

    // Bâtiments Plan 2 (1.0x)
    buildings: [
      { sprite: 'bldg_colombage_1', x: 0, offsetY: 4 },
      { sprite: 'bldg_brasserie', x: 165, offsetY: 4 },
      { sprite: 'bldg_colombage_terrasse', x: 335, offsetY: 4 },
      { sprite: 'bldg_hotel_de_ville', x: 540, offsetY: 4 },
      { sprite: 'bldg_colombage_1', x: 780, offsetY: 4 },
      { sprite: 'bldg_brasserie', x: 960, offsetY: 4 },
      { sprite: 'bldg_colombage_terrasse', x: 1150, offsetY: 4 },
      { sprite: 'bldg_colombage_1', x: 1365, offsetY: 4 },
      { sprite: 'bldg_brasserie', x: 1555, offsetY: 4 },
      { sprite: 'bldg_hotel_de_ville', x: 1760, offsetY: 4 },
      { sprite: 'bldg_colombage_terrasse', x: 2010, offsetY: 4 },
      { sprite: 'bldg_colombage_1', x: 2215, offsetY: 4 },
      { sprite: 'bldg_brasserie', x: 2410, offsetY: 4 },
      { sprite: 'bldg_hotel_de_ville', x: 2740, offsetY: 4 },
      { sprite: 'bldg_colombage_terrasse', x: 2985, offsetY: 4 },
      { sprite: 'bldg_colombage_1', x: 3140, offsetY: 4 },
    ],

    // Props de rue Plan 2
    props: [
      { sprite: 'prop_cafe', x: 215, offsetY: 2 },
      { sprite: 'prop_barrels', x: 470, offsetY: 2 },
      { sprite: 'prop_fountain', x: 690, offsetY: 2 },
      { sprite: 'prop_cafe', x: 1005, offsetY: 2 },
      { sprite: 'prop_barrels', x: 1315, offsetY: 2 },
      { sprite: 'prop_fountain', x: 1935, offsetY: 2 },
      { sprite: 'prop_cafe', x: 2280, offsetY: 2 },
      { sprite: 'prop_barrels', x: 2560, offsetY: 2 },
      { sprite: 'prop_fountain', x: 2880, offsetY: 2 },
    ],

    // Éléments de premier plan Plan 3 (1.15x)
    foregroundProps: [
      { sprite: 'prop_lamp', x: 140, offsetY: 6 },
      { sprite: 'prop_lamp', x: 540, offsetY: 6 },
      { sprite: 'prop_lamp', x: 960, offsetY: 6 },
      { sprite: 'prop_lamp', x: 1410, offsetY: 6 },
      { sprite: 'prop_lamp', x: 1890, offsetY: 6 },
      { sprite: 'prop_lamp', x: 2370, offsetY: 6 },
      { sprite: 'prop_lamp', x: 2850, offsetY: 6 },
      { sprite: 'prop_lamp', x: 3330, offsetY: 6 },
    ],

    // Plateformes traversables par le dessous (échafaudages & balcons)
    platforms: [
      { sprite: 'plat_scaffold', x: 195, y: 154, w: 120, drawOffsetX: -4, drawOffsetY: -6 },
      { sprite: 'plat_balcony', x: 410, y: 158, w: 112, drawOffsetX: -4, drawOffsetY: -22 },
      { sprite: 'plat_scaffold', x: 760, y: 154, w: 120, drawOffsetX: -4, drawOffsetY: -6 },
      { sprite: 'plat_balcony', x: 1090, y: 158, w: 112, drawOffsetX: -4, drawOffsetY: -22 },
      { sprite: 'plat_scaffold', x: 1380, y: 154, w: 120, drawOffsetX: -4, drawOffsetY: -6 },
      { sprite: 'plat_balcony', x: 1710, y: 158, w: 112, drawOffsetX: -4, drawOffsetY: -22 },
      { sprite: 'plat_scaffold', x: 2050, y: 154, w: 120, drawOffsetX: -4, drawOffsetY: -6 },
      { sprite: 'plat_balcony', x: 2430, y: 158, w: 112, drawOffsetX: -4, drawOffsetY: -22 },
      { sprite: 'plat_scaffold', x: 2810, y: 158, w: 120, drawOffsetX: -4, drawOffsetY: -6 },
      { sprite: 'plat_balcony', x: 3005, y: 158, w: 112, drawOffsetX: -4, drawOffsetY: -22 },
    ],

    walls: [],

    createDestructibles() {
      return [
        new DestructibleCrate(155, groundY - 32, 'weapon_bretzel'),
        new DestructibleCrate(365, groundY - 32, 'bretzel'),
        new ExplosiveBarrel(395, groundY - 28),
        new DestructibleCrate(500, groundY - 32, 'weapon_laser'),
        new DestructibleCrate(630, groundY - 32, 'energy'),
        new ExplosiveBarrel(820, groundY - 28),
        new DestructibleCrate(870, groundY - 32, 'weapon_gas'),
        new DestructibleCrate(1220, groundY - 32, 'kougelhopf'),
        new DestructibleCrate(1510, groundY - 32, 'weapon_rockets'),
        new ExplosiveBarrel(1600, groundY - 28),
        new DestructibleCrate(1920, groundY - 32, 'energy'),
        new DestructibleCrate(2250, groundY - 32, 'weapon_laser'),
        new ExplosiveBarrel(2360, groundY - 28),
        new DestructibleCrate(2690, groundY - 32, 'choucroute'),
        new DestructibleCrate(2940, groundY - 32, 'weapon_rockets'),
      ];
    },

    createHostages() {
      return [
        new HostageBubble(455, 118, 'hotel_de_ville', 'VIVE LE DOUBLE ESCALIER !'),
        new HostageBubble(1130, 118, 'fontaine_hallebardier', "L'EAU EST FRAÎCHE !"),
        new HostageBubble(1750, 118, 'temple_saint_etienne', 'MA FLÈCHE DE 97M !'),
        new HostageBubble(2470, 118, 'bretzel_alsacien', 'DU GROS SEL, VITE !'),
      ];
    },

    createBob() {
      // Bob attend héroïquement juste avant l'approche de l'Hôtel de Ville !
      return new BobMount(2075, groundY - 46);
    },

    createInitialEnemies() {
      return [
        new Schnouki('soldat', 295, groundY - 32),
        new Schnouki('soldat', 415, groundY - 32),
        new Schnouki('volant', 475, 118),
        new Schnouki('kamikaze', 1050, groundY - 32),
        new Schnouki('technicien', 1180, groundY - 32),
        new Schnouki('soldat', 1620, groundY - 32),
        new Schnouki('kamikaze', 1840, groundY - 32),
        new Schnouki('volant', 2200, 108),
        new Schnouki('lourd', 2380, groundY - 40),
        new Schnouki('technicien', 2490, groundY - 32),
      ];
    },

    arenas: [
      {
        id: 'arena_reunion',
        triggerX: 600,
        lockX: 540,
        started: false,
        cleared: false,
        waveIndex: 0,
        waves: [
          [
            { type: 'soldat', x: 960, y: groundY - 32 },
            { type: 'soldat', x: 560, y: groundY - 32 },
            { type: 'volant', x: 890, y: 112 },
          ],
          [
            { type: 'lourd', x: 960, y: groundY - 40 },
            { type: 'kamikaze', x: 575, y: groundY - 32 },
            { type: 'technicien', x: 910, y: groundY - 32 },
          ],
        ],
      },
      {
        id: 'arena_esplanade',
        triggerX: 1380,
        lockX: 1320,
        started: false,
        cleared: false,
        waveIndex: 0,
        waves: [
          [
            { type: 'kamikaze', x: 1760, y: groundY - 32 },
            { type: 'technicien', x: 1690, y: groundY - 32 },
            { type: 'lourd', x: 1350, y: groundY - 40 },
          ],
          [
            { type: 'volant', x: 1450, y: 102 },
            { type: 'volant', x: 1660, y: 114 },
            { type: 'kamikaze', x: 1770, y: groundY - 32 },
            { type: 'soldat', x: 1345, y: groundY - 32 },
          ],
        ],
      },
      {
        id: 'arena_boss_ciboulo',
        triggerX: 2800,
        lockX: 2740,
        started: false,
        cleared: false,
        isBossArena: true,
        waveIndex: 0,
        waves: [],
      },
    ],
  };
}
