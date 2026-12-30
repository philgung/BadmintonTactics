import type { Match, Rally, Side } from './types';

export interface SetScore {
  me: number;
  opp: number;
  winner?: Side;
}

export interface MatchScore {
  sets: SetScore[];
  currentSet: number;
  setsWon: { me: number; opp: number };
  winner?: Side;
}

/** Un set se joue en 15 points, avec 2 points d'écart et un plafond à 21. */
export const SET_POINTS = 15;
export const SET_CAP = 21;
/** Pause quand un joueur atteint la moitié du set (8 points). */
export const INTERVAL_POINTS = 8;
/** Sets à gagner par défaut pour remporter le match. */
export const DEFAULT_SETS_TO_WIN = 2;

export function setWinner(me: number, opp: number): Side | undefined {
  if (me >= SET_CAP) return 'me';
  if (opp >= SET_CAP) return 'opp';
  if (me >= SET_POINTS && me - opp >= 2) return 'me';
  if (opp >= SET_POINTS && opp - me >= 2) return 'opp';
  return undefined;
}

/** `setsToWin` : sets à gagner pour remporter le match (2 par défaut, 1 à l'entraînement). */
export function computeScore(rallies: Rally[], setsToWin: number = DEFAULT_SETS_TO_WIN): MatchScore {
  const sets: SetScore[] = [{ me: 0, opp: 0 }];
  const setsWon = { me: 0, opp: 0 };
  let winner: Side | undefined;

  for (const r of rallies) {
    if (winner) break;
    const s = sets[sets.length - 1];
    s[r.winner] += 1;
    const w = setWinner(s.me, s.opp);
    if (w) {
      s.winner = w;
      setsWon[w] += 1;
      if (setsWon[w] >= setsToWin) winner = w;
      else sets.push({ me: 0, opp: 0 });
    }
  }

  return { sets, currentSet: sets.length, setsWon, winner };
}

/** Pause quand un joueur atteint 8 points dans le set. */
export function isInterval(score: SetScore): boolean {
  return Math.max(score.me, score.opp) === INTERVAL_POINTS && score.me !== score.opp;
}

export function newRallyId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Résultat d'un match : victoire, défaite, ou en cours. */
export function matchOutcome(m: Match): 'win' | 'loss' | 'live' {
  const winner = computeScore(m.rallies, m.setsToWin).winner;
  return winner === 'me' ? 'win' : winner === 'opp' ? 'loss' : 'live';
}

export function matchResultLabel(m: Match): string {
  const s = computeScore(m.rallies, m.setsToWin);
  const sets = s.sets.filter((x) => x.me + x.opp > 0).map((x) => `${x.me}-${x.opp}`).join(' / ');
  return sets || '0-0';
}
