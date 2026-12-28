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

/** Règles BWF : 21 points, 2 points d'écart, plafond à 30. */
export function setWinner(me: number, opp: number): Side | undefined {
  if (me >= 30) return 'me';
  if (opp >= 30) return 'opp';
  if (me >= 21 && me - opp >= 2) return 'me';
  if (opp >= 21 && opp - me >= 2) return 'opp';
  return undefined;
}

export function computeScore(rallies: Rally[]): MatchScore {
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
      if (setsWon[w] === 2) winner = w;
      else sets.push({ me: 0, opp: 0 });
    }
  }

  return { sets, currentSet: sets.length, setsWon, winner };
}

/** Pause de 60 s quand un joueur atteint 11 points dans le set. */
export function isInterval(score: SetScore): boolean {
  return Math.max(score.me, score.opp) === 11 && score.me !== score.opp;
}

export function newRallyId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function matchResultLabel(m: Match): string {
  const s = computeScore(m.rallies);
  const sets = s.sets.filter((x) => x.me + x.opp > 0).map((x) => `${x.me}-${x.opp}`).join(' / ');
  return sets || '0-0';
}
