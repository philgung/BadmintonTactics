import { INTERVAL_POINTS, setWinner } from './scoring';
import type { Side } from './types';

/**
 * Déroulement d'un match point après point : score du set, sets gagnés et changements de côté.
 * Les joueurs changent de côté à la fin de chaque set, et à la pause (8 points) du set décisif.
 */
export interface Flow {
  /** points de « moi » et de l'adversaire dans le set en cours */
  a: number;
  b: number;
  setsWon: { me: number; opp: number };
  /** nombre de changements de côté depuis le début du match */
  endChanges: number;
  /** changement de côté déjà fait dans le set décisif */
  swapped: boolean;
  over: boolean;
}

export const initialFlow = (): Flow => ({ a: 0, b: 0, setsWon: { me: 0, opp: 0 }, endChanges: 0, swapped: false, over: false });

/** Les joueurs sont-ils, par rapport au début du match, de l'autre côté du filet ? */
export const endsSwapped = (f: Flow): boolean => f.endChanges % 2 === 1;

/**
 * État après un point gagné par `winner`. `serverScore` est le score du gagnant, qui sert ensuite :
 * 0 si le point termine un set (nouveau set).
 */
export function advanceFlow(s: Flow, winner: Side, setsToWin: number): { next: Flow; serverScore: number } {
  const decider = s.setsWon.me === setsToWin - 1 && s.setsWon.opp === setsToWin - 1;
  let a = s.a + (winner === 'me' ? 1 : 0);
  let b = s.b + (winner === 'opp' ? 1 : 0);
  const setsWon = { ...s.setsWon };
  let endChanges = s.endChanges;
  let swapped = s.swapped;
  let over = false;
  let serverScore = winner === 'me' ? a : b;
  const won = setWinner(a, b);
  if (won) {
    setsWon[won] += 1;
    over = setsWon[won] >= setsToWin;
    a = 0;
    b = 0;
    endChanges += 1;
    swapped = false;
    serverScore = 0;
  } else if (decider && !swapped && Math.max(a, b) >= INTERVAL_POINTS) {
    endChanges += 1;
    swapped = true;
  }
  return { next: { a, b, setsWon, endChanges, swapped, over }, serverScore };
}
