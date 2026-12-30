import type { RallyLength } from './types';

/** Durée d'un échange d'après son nombre de coups : court (1 à 4), moyen (5 à 9), long (10 et plus). */
export function lengthFromShots(n: number): RallyLength | undefined {
  if (n <= 0) return undefined;
  return n <= 4 ? 'court' : n <= 9 ? 'moyen' : 'long';
}
