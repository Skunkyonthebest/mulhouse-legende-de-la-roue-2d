// Point d'entrée Niveau 1 (Mulhouse — Acte 1A : Rue du Sauvage -> Rue Mercière -> Place de la Réunion -> Scène du Temps)
// Relie les segments et triggers de mulhouse-segments.json à mission1.js et templeAscentPhase.js.

import mulhouseSegments from './mulhouse-segments.json' with { type: 'json' };
import { createMission1 } from './mission1.js';
import {
  FinaleAct1AController,
  renderTempleAnimatedBackdrop,
  renderTimeSceneBackdrop,
} from './templeAscentPhase.js';

export function createLevel1Reunion() {
  return createMission1();
}

export {
  createMission1,
  mulhouseSegments,
  FinaleAct1AController,
  renderTempleAnimatedBackdrop,
  renderTimeSceneBackdrop,
};
