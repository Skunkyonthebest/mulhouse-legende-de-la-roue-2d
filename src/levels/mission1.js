// Mission 1 — Acte 1A : Rue du Sauvage -> Rue Mercière -> Place de la Réunion (Hôtel de Ville)
// Décors modulaires TAB-01..TAB-10 chargés depuis src/levels/mulhouse-segments.json (4 800 px, 10 tableaux).
// Inclut les 5 Schnoukis, l'arsenal alsacien (4 armes + plats + barils explosifs),
// les bulles-otages (Carnet de Mulhouse), la monture Bob et Boss 1 Amiral Ciboulo.

import { Schnouki } from '../entities/schnouki.js';
import { DestructibleCrate, ExplosiveBarrel } from '../entities/destructible.js';
import { HostageBubble } from '../entities/hostageBubble.js';
import { BobMount } from '../player/bobMount.js';
import mulhouseSegments from './mulhouse-segments.json' with { type: 'json' };

export function createMission1() {
  const segments = mulhouseSegments.segments || [];
  const groundY = mulhouseSegments.floorY || 236;
  const width = segments.reduce(
    (maxX, seg) => Math.max(maxX, seg.worldX + seg.width),
    4800
  );

  return {
    id: 'mission1',
    title: 'ACTE 1A — RUE DU SAUVAGE → RÉUNION',
    width,
    groundY,
    groundSprite: 'ground_tram',

    // Décors modulaires TAB-01..TAB-12 (Plan 2 arrière-plan continu + Scène du Temps aérienne)
    segments,
    finaleSequence: mulhouseSegments.finaleSequence || null,

    // Anciens modules procéduraux désactivés car remplacés par les tableaux TAB-xx
    buildings: [],
    props: [],

    // Premier plan léger Plan 3 (1.15x) aux transitions de zones sans masquer les façades
    foregroundProps: [
      { sprite: 'prop_lamp', x: 520, offsetY: 14 },
      { sprite: 'prop_lamp', x: 1620, offsetY: 14 },
      { sprite: 'prop_lamp', x: 2740, offsetY: 14 },
      { sprite: 'prop_lamp', x: 3860, offsetY: 14 },
    ],

    // Plateformes traversables par le dessous (variées par façade : 1 seul échafaudage bois)
    platforms: [
      { sprite: 'plat_scaffold', x: 210, y: groundY - 70, w: 120, drawOffsetX: -4, drawOffsetY: -6 },
      { sprite: 'plat_balcony', x: 640, y: groundY - 66, w: 112, drawOffsetX: -4, drawOffsetY: -22 },
      { style: 'corniche', tone: 'sandstone', x: 1090, y: groundY - 68, w: 116 },
      { sprite: 'plat_balcony', x: 1580, y: groundY - 66, w: 112, drawOffsetX: -4, drawOffsetY: -22 },
      { style: 'marquise', x: 2050, y: groundY - 68, w: 122 },
      { style: 'auvent', tone: 'bordeaux', x: 2560, y: groundY - 66, w: 114 },
      { style: 'marquise', x: 3040, y: groundY - 68, w: 118 },
      // Pas de balcon sur TAB-08 (x=3360..3840) pour laisser la fontaine de la Place des Victoires entièrement visible
      { style: 'auvent', tone: 'sapin', x: 4020, y: groundY - 66, w: 116 },
      { style: 'corniche', tone: 'rose', x: 4480, y: groundY - 66, w: 112 },
    ],

    walls: [],

    createDestructibles() {
      return [
        new DestructibleCrate(155, groundY - 32, 'weapon_bretzel'),
        new DestructibleCrate(365, groundY - 32, 'bretzel'),
        new ExplosiveBarrel(410, groundY - 28),
        new DestructibleCrate(580, groundY - 32, 'weapon_laser'),
        new DestructibleCrate(860, groundY - 32, 'energy'),
        new ExplosiveBarrel(1030, groundY - 28),
        new DestructibleCrate(1210, groundY - 32, 'weapon_gas'),
        new DestructibleCrate(1520, groundY - 32, 'kougelhopf'),
        new DestructibleCrate(1975, groundY - 32, 'weapon_rockets'),
        new ExplosiveBarrel(2180, groundY - 28),
        new DestructibleCrate(2460, groundY - 32, 'energy'),
        new DestructibleCrate(2950, groundY - 32, 'weapon_laser'),
        new ExplosiveBarrel(3420, groundY - 28),
        new DestructibleCrate(3870, groundY - 32, 'choucroute'),
        new DestructibleCrate(4380, groundY - 32, 'weapon_rockets'),
        new DestructibleCrate(4870, groundY - 32, 'bretzel'),
      ];
    },

    createHostages() {
      return [
        new HostageBubble(680, groundY - 106, 'hotel_de_ville', 'VIVE LE DOUBLE ESCALIER !'),
        new HostageBubble(1620, groundY - 106, 'fontaine_hallebardier', "L'EAU EST FRAÎCHE !"),
        new HostageBubble(2600, groundY - 106, 'temple_saint_etienne', 'MA FLÈCHE DE 97M !'),
        new HostageBubble(3570, groundY - 118, 'bretzel_alsacien', 'DU GROS SEL, VITE !'),
      ];
    },

    createBob() {
      // Bob attend ponctuellement au pied du Temple Saint-Étienne (TAB-11) pour l'envol vers la Scène du Temps
      const launchX = mulhouseSegments.finaleSequence?.ascentBobTimeBoss?.ascentTriggerX || 5190;
      return new BobMount(launchX - 15, groundY - 46);
    },

    createInitialEnemies() {
      return [
        new Schnouki('soldat', 310, groundY - 32),
        new Schnouki('soldat', 530, groundY - 32),
        new Schnouki('volant', 790, groundY - 106),
        new Schnouki('kamikaze', 1540, groundY - 32),
        new Schnouki('technicien', 1740, groundY - 32),
        new Schnouki('soldat', 2520, groundY - 32),
        new Schnouki('kamikaze', 2740, groundY - 32),
        new Schnouki('volant', 3090, groundY - 116),
        new Schnouki('lourd', 3210, groundY - 40),
        new Schnouki('technicien', 3780, groundY - 32),
      ];
    },

    arenas: [
      {
        id: 'arena_sauvage',
        triggerX: 1120,
        lockX: 960, // Cadrage exact sur TAB-03 (Rue du Sauvage)
        started: false,
        cleared: false,
        waveIndex: 0,
        waves: [
          [
            { type: 'soldat', x: 1380, y: groundY - 32 },
            { type: 'soldat', x: 990, y: groundY - 32 },
            { type: 'volant', x: 1310, y: groundY - 112 },
          ],
          [
            { type: 'lourd', x: 1380, y: groundY - 40 },
            { type: 'kamikaze', x: 1005, y: groundY - 32 },
            { type: 'technicien', x: 1320, y: groundY - 32 },
          ],
        ],
      },
      {
        id: 'arena_rotonde',
        triggerX: 2040,
        lockX: 1920, // Cadrage exact sur TAB-05 (Rotonde verrière)
        started: false,
        cleared: false,
        waveIndex: 0,
        waves: [
          [
            { type: 'kamikaze', x: 2350, y: groundY - 32 },
            { type: 'technicien', x: 2280, y: groundY - 32 },
            { type: 'lourd', x: 1955, y: groundY - 40 },
          ],
          [
            { type: 'volant', x: 2060, y: groundY - 120 },
            { type: 'volant', x: 2260, y: groundY - 110 },
            { type: 'kamikaze', x: 2360, y: groundY - 32 },
            { type: 'soldat', x: 1950, y: groundY - 32 },
          ],
        ],
      },
      {
        id: 'arena_victoires',
        triggerX: 3480,
        lockX: 3360, // Cadrage exact sur TAB-08 (Fontaine Place des Victoires)
        started: false,
        cleared: false,
        waveIndex: 0,
        waves: [
          [
            { type: 'soldat', x: 3790, y: groundY - 32 },
            { type: 'technicien', x: 3720, y: groundY - 32 },
            { type: 'volant', x: 3560, y: groundY - 116 },
          ],
          [
            { type: 'lourd', x: 3780, y: groundY - 40 },
            { type: 'kamikaze', x: 3395, y: groundY - 32 },
            { type: 'volant', x: 3740, y: groundY - 112 },
          ],
        ],
      },
      {
        id: 'arena_hotel_de_ville',
        triggerX: 4360,
        lockX: 4320, // Temps 1 : Ancrage strict Hôtel de Ville & Place de la Réunion (TAB-10, Temple exclu)
        started: false,
        cleared: false,
        waveIndex: 0,
        clearMessage: 'HÔTEL DE VILLE SÉCURISÉ ! EN AVANT VERS LA FONTAINE ET LE TEMPLE !',
        waves: [
          [
            { type: 'soldat', x: 4720, y: groundY - 32 },
            { type: 'technicien', x: 4650, y: groundY - 32 },
            { type: 'volant', x: 4540, y: groundY - 118 },
          ],
        ],
      },
      {
        id: 'arena_boss_temps',
        triggerX: 99999, // Activée exclusivement au sommet (97 m) à la fin de l'ascension verticale du Temple
        lockX: 4800, // Sommet vertical au-dessus de TAB-11 (flèche de 97 m + Scène du Temps)
        started: false,
        cleared: false,
        isBossArena: true,
        waveIndex: 0,
        waves: [],
      },
    ],
  };
}
