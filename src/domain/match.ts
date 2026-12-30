import { DEFAULT_SETS_TO_WIN, newRallyId } from './scoring';
import type { Hand, Match, Roster, SetsToWin, Side } from './types';

/** Format du match : nombre de sets à gagner (2 par défaut). */
export const setsToWinOf = (m: Pick<Match, 'setsToWin'>): number => m.setsToWin ?? DEFAULT_SETS_TO_WIN;

/** Match à un seul set (entraînement). */
export const isSingleSet = (m: Pick<Match, 'setsToWin'>): boolean => m.setsToWin === 1;

/** Qui sert le premier point (moi par défaut). */
export const firstServerOf = (m: Pick<Match, 'firstServer'>): Side => m.firstServer ?? 'me';

/** Nom d'équipe : les deux noms, dans l'ordre alphabétique pour retrouver la même paire d'un match à l'autre. */
export const pairLabel = (a: string, b: string): string =>
  [a, b].sort((x, y) => x.localeCompare(y, 'fr')).join(' / ');

interface Common {
  /** joueur du compte */
  me: string;
  setsToWin: SetsToWin;
  myHand: Hand;
}

const base = (c: Common): Omit<Match, 'me' | 'opponent' | 'discipline'> => ({
  id: newRallyId(),
  date: new Date().toISOString(),
  setsToWin: c.setsToWin,
  myHand: c.myHand,
  rallies: [],
  finished: false,
});

export function newSinglesMatch(c: Common & { opponent: string; firstServer: Side; oppHand: Hand }): Match {
  return {
    ...base(c),
    me: c.me,
    opponent: c.opponent.trim() || 'Adversaire',
    discipline: 'simple',
    firstServer: c.firstServer,
    oppHand: c.oppHand,
  };
}

/** Double ou double mixte : `me` et `opponent` portent les noms d'équipe, `players` les quatre joueurs. */
export function newDoublesMatch(
  c: Common & {
    discipline: 'double' | 'mixte';
    players: Roster;
    firstServer: Side;
    /** joueur qui sert en premier, depuis la case droite */
    firstServerIdx: 0 | 1;
    /** joueur adverse qui reçoit en premier, dans sa case droite */
    firstReceiverIdx: 0 | 1;
  },
): Match {
  return {
    ...base(c),
    me: `${c.players.me[0]} / ${c.players.me[1]}`,
    opponent: pairLabel(c.players.opp[0], c.players.opp[1]),
    discipline: c.discipline,
    players: c.players,
    firstServer: c.firstServer,
    firstServerIdx: c.firstServerIdx,
    firstReceiverIdx: c.firstReceiverIdx,
  };
}
