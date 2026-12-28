import { newRallyId } from './scoring';
import { lastHitterFor } from './stats';
import type { Outcome, Rally, ShotType, Side } from './types';

/** Un point complet saisi en un seul toucher : type de fin + dernier coup. */
export interface Preset {
  outcome: Outcome;
  shot: ShotType;
  /** Libellés selon qui gagne le point. */
  label: { me: string; opp: string };
}

export const PRESETS: Preset[] = [
  { outcome: 'gagnant', shot: 'smash', label: { me: 'Smash gagnant', opp: 'Smash adverse' } },
  { outcome: 'gagnant', shot: 'amorti', label: { me: 'Amorti gagnant', opp: 'Amorti adverse' } },
  { outcome: 'faute-directe', shot: 'filet', label: { me: 'Faute adv. filet', opp: 'Ma faute filet' } },
  { outcome: 'faute-directe', shot: 'degage', label: { me: 'Faute adv. dégagé', opp: 'Ma faute dégagé' } },
];

export function rallyFromPreset(set: number, winner: Side, preset: Preset, at = Date.now()): Rally {
  return {
    id: newRallyId(),
    set,
    winner,
    at,
    outcome: preset.outcome,
    shot: preset.shot,
    lastHitter: lastHitterFor(winner, preset.outcome),
  };
}
