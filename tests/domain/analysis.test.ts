import { describe, expect, it } from 'vitest';
import {
  average,
  findRuns,
  isPressure,
  matchesAgainst,
  matchMetrics,
  nextServer,
  pressureStats,
  previousMatches,
  serverBefore,
  serviceStats,
  summarizeOpponent,
} from '../../src/domain/analysis';
import type { Match, Rally, Side } from '../../src/domain/types';

const r = (winner: Side, set = 1, extra: Partial<Rally> = {}): Rally => ({
  id: Math.random().toString(36),
  set,
  winner,
  at: 0,
  ...extra,
});
const seq = (s: string, set = 1) => [...s].map((c) => r(c === 'M' ? 'me' : 'opp', set));

const match = (id: string, opponent: string, rallies: Rally[], date = '2026-01-01'): Match => ({
  id,
  date,
  me: 'Moi',
  opponent,
  discipline: 'simple',
  rallies,
  finished: true,
});

describe('service', () => {
  it('le gagnant du point sert ensuite, et le premier serveur est paramétrable', () => {
    const rallies = seq('MOO');
    expect(serverBefore(rallies, 0, 'opp')).toBe('opp');
    expect(serverBefore(rallies, 1)).toBe('me');
    expect(serverBefore(rallies, 2)).toBe('opp');
    expect(nextServer(rallies)).toBe('opp');
    expect(nextServer([], 'opp')).toBe('opp');
  });

  it('calcule les points gagnés selon qui sert', () => {
    // moi sers (M gagne), je sers encore (O gagne), l'adversaire sert (O gagne), il sert encore (M gagne)
    const s = serviceStats(seq('MOOM'));
    expect(s.onMyServe).toEqual({ played: 2, won: 1 });
    expect(s.onOppServe).toEqual({ played: 2, won: 1 });
  });
});

describe('séries et pression', () => {
  it('détecte les séries de 3 points et plus, par set', () => {
    const runs = findRuns([...seq('MMMOMM'), ...seq('OOOO', 2)]);
    expect(runs.map((x) => [x.side, x.length, x.set])).toEqual([
      ['me', 3, 1],
      ['opp', 4, 2],
    ]);
    expect(runs[0].from).toEqual({ me: 0, opp: 0 });
    expect(runs[0].to).toEqual({ me: 3, opp: 0 });
  });

  it('définit un point sous pression : 13+ points et 2 d\'écart au plus', () => {
    expect(isPressure(13, 12)).toBe(true);
    expect(isPressure(14, 14)).toBe(true);
    expect(isPressure(13, 8)).toBe(false);
    expect(isPressure(10, 10)).toBe(false);
  });

  it('sépare les points sous pression des autres', () => {
    // 12-12, puis 13-12 (le dernier point se joue à 13-12 : sous pression), perdu par moi
    const rallies = seq('MO'.repeat(12) + 'MO');
    const p = pressureStats(rallies);
    expect(p.pressure).toEqual({ played: 1, won: 0 });
    expect(p.normal.played).toBe(rallies.length - 1);
  });
});

describe('métriques et historique', () => {
  it('calcule les métriques d\'un match', () => {
    const m = match('a', 'Paul', [
      r('me', 1, { outcome: 'gagnant', shot: 'smash' }),
      r('opp', 1, { outcome: 'faute-directe', shot: 'filet' }),
      r('me', 1),
      r('me', 1),
    ]);
    const x = matchMetrics(m);
    expect(x.total).toBe(4);
    expect(x.winRate).toBe(75);
    expect(x.winnersPer100).toBe(25);
    expect(x.unforcedPer100).toBe(25);
    expect(x.myErrorsByShot.filet).toBe(1);
  });

  it('fait la moyenne en ignorant les valeurs absentes', () => {
    expect(average([10, null, 20])).toBe(15);
    expect(average([null])).toBeNull();
  });

  it('retient les 5 matchs précédents suffisamment fournis', () => {
    const many = (n: number) => seq('M'.repeat(n));
    const list = Array.from({ length: 7 }, (_, i) => match(`m${i}`, 'X', many(12), `2026-01-0${i + 1}`));
    const cur = match('cur', 'X', many(12), '2026-02-01');
    const prev = previousMatches([...list, cur], cur);
    expect(prev.map((m) => m.id)).toEqual(['m2', 'm3', 'm4', 'm5', 'm6']);
    expect(previousMatches([match('s', 'X', many(3), '2026-01-01'), cur], cur)).toEqual([]);
  });

  it('retrouve les matchs contre un adversaire sans tenir compte de la casse', () => {
    const a = match('a', 'Paul ', seq('MMM'));
    const b = match('b', 'paul', seq('OO'));
    const c = match('c', 'Jean', seq('M'));
    expect(matchesAgainst([a, b, c], 'PAUL').map((m) => m.id)).toEqual(['a', 'b']);
    expect(matchesAgainst([a, b, c], 'paul', 'a').map((m) => m.id)).toEqual(['b']);
    expect(matchesAgainst([a, b, c], '  ')).toEqual([]);
  });

  it('résume le bilan contre un adversaire', () => {
    const win = match('w', 'Paul', [...seq('M'.repeat(15)), ...seq('M'.repeat(15), 2)]);
    const loss = match('l', 'Paul', [...seq('O'.repeat(15)), ...seq('O'.repeat(15), 2)]);
    const s = summarizeOpponent([win, loss]);
    expect(s).toMatchObject({ matches: 2, wins: 1, losses: 1, pointsWon: 30, pointsTotal: 60 });
  });
});
