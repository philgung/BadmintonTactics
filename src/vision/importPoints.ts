import { newRallyId, setWinner } from '../domain/scoring';
import type { Rally, Side } from '../domain/types';
import type { DetectedPoint } from './rallies';

/** Corrections de l'utilisateur sur un point proposé. */
export interface Edit {
  winner?: Side;
  skip?: boolean;
}

export interface Imported {
  rallies: Rally[];
  /** points sans gagnant choisi (ignorés) */
  unknown: number;
  /** points après la fin du match (ignorés) */
  ignored: number;
}

/**
 * Transforme les points proposés en échanges du match : numéro de set déduit du score, durée de l'échange
 * déduite des frappes, instant dans la vidéo conservé. S'arrête à la fin du match.
 */
export function toRallies(points: DetectedPoint[], edits: Record<number, Edit>, setsToWin: number): Imported {
  const rallies: Rally[] = [];
  let a = 0;
  let b = 0;
  let set = 1;
  const setsWon = { me: 0, opp: 0 };
  let over = false;
  let unknown = 0;
  let ignored = 0;
  const base = Date.now();

  for (const p of points) {
    const edit = edits[p.index];
    if (edit?.skip) continue;
    const winner = edit?.winner ?? p.winner;
    if (!winner) {
      unknown += 1;
      continue;
    }
    if (over) {
      ignored += 1;
      continue;
    }
    rallies.push({
      id: newRallyId(),
      set,
      winner,
      at: base + rallies.length,
      videoAt: Math.round(p.start * 10) / 10,
      ...(p.length ? { length: p.length } : {}),
    });
    if (winner === 'me') a += 1;
    else b += 1;
    const w = setWinner(a, b);
    if (w) {
      setsWon[w] += 1;
      if (setsWon[w] >= setsToWin) over = true;
      set += 1;
      a = 0;
      b = 0;
    }
  }
  return { rallies, unknown, ignored };
}
