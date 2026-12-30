import { describe, expect, it } from 'vitest';
import {
  byDiscipline,
  byFormat,
  contextBreakdown,
  decisivePoints,
  deepInsights,
  leadSwings,
  lengthStats,
  pointOrigins,
  reactions,
  setMargins,
  setPhases,
  shotReliability,
} from '../../src/domain/deepstats';
import { computeStats } from '../../src/domain/stats';
import type { Match, Rally, Side } from '../../src/domain/types';

const r = (winner: Side, extra: Partial<Rally> = {}): Rally => ({
  id: Math.random().toString(36),
  set: 1,
  winner,
  at: 0,
  ...extra,
});
const seq = (s: string) => [...s].map((c) => r(c === 'M' ? 'me' : 'opp'));

describe('réussite par coup', () => {
  it('3 smashs gagnants et 1 faute au smash : 75 %', () => {
    const rallies = [
      ...[1, 2, 3].map(() => r('me', { outcome: 'gagnant', shot: 'smash', lastHitter: 'me' })),
      r('opp', { outcome: 'faute-directe', shot: 'smash', lastHitter: 'me' }),
    ];
    const rows = shotReliability(computeStats(rallies).me);
    expect(rows).toEqual([{ shot: 'smash', winners: 3, errors: 1, rate: 75 }]);
  });

  it('ignore les coups vus une seule fois', () => {
    const rallies = [r('me', { outcome: 'gagnant', shot: 'lob', lastHitter: 'me' })];
    expect(shotReliability(computeStats(rallies).me)).toEqual([]);
  });
});

describe('origine des points', () => {
  it('sépare points gagnés et perdus', () => {
    const o = pointOrigins([
      r('me', { outcome: 'gagnant' }),
      r('me', { outcome: 'faute-directe' }),
      r('me'),
      r('opp', { outcome: 'faute-directe' }),
      r('opp', { outcome: 'faute-provoquee' }),
    ]);
    expect(o.won).toEqual({ winners: 1, forced: 0, unforced: 1, unknown: 1 });
    expect(o.lost).toEqual({ winners: 0, forced: 1, unforced: 1, unknown: 0 });
  });
});

describe('volants de set et de match', () => {
  it('14-0 puis un point perdu puis gagné : un volant de set converti en deux essais', () => {
    const d = decisivePoints(seq('M'.repeat(14) + 'O' + 'M'));
    expect(d.mySetPoints).toEqual({ played: 2, won: 1 });
    expect(d.myMatchPoints).toEqual({ played: 0, won: 0 });
  });

  it('à 1 set gagnant, un volant de set est aussi un volant de match', () => {
    const d = decisivePoints(seq('M'.repeat(14) + 'M'), 1);
    expect(d.myMatchPoints).toEqual({ played: 1, won: 1 });
  });

  it('volants de set adverses sauvés', () => {
    const d = decisivePoints(seq('O'.repeat(14) + 'M' + 'O'));
    expect(d.oppSetPoints).toEqual({ played: 2, won: 1 });
  });
});

describe('déroulement du set', () => {
  it('début, milieu et fin de set', () => {
    const p = setPhases(seq('M'.repeat(5) + 'O'.repeat(12)));
    expect(p.start).toEqual({ played: 5, won: 5 });
    expect(p.middle).toEqual({ played: 11, won: 0 });
    expect(p.end).toEqual({ played: 1, won: 0 });
  });
});

describe('réaction après un point', () => {
  it('après un point gagné, perdu et deux perdus', () => {
    const x = reactions(seq('MMOOM'));
    expect(x.afterWin).toEqual({ played: 2, won: 1 });
    expect(x.afterLoss).toEqual({ played: 2, won: 1 });
    expect(x.afterTwoLosses).toEqual({ played: 1, won: 1 });
  });
});

describe('remontées et avances perdues', () => {
  it('une remontée et une avance perdue', () => {
    const rallies = [...seq('OOOO' + 'M'.repeat(15)), ...seq('M'.repeat(4) + 'O'.repeat(15))];
    expect(leadSwings(rallies)).toEqual({ sets: 2, comebacks: 1, lostLeads: 1 });
  });
});

describe('écarts et sets serrés', () => {
  it('écarts moyens et sets serrés', () => {
    const rallies = seq('M'.repeat(15) + 'O'.repeat(15) + 'MO'.repeat(14) + 'MM');
    // sets : 15-0 (écart 15), 0-15 (écart 15), 16-14 (écart 2)
    const m = setMargins(rallies);
    expect(m.sets).toBe(3);
    expect(m.avgWon).toBe(8.5);
    expect(m.avgLost).toBe(15);
    expect(m.close).toEqual({ played: 1, won: 1 });
  });
});

describe('durée de l’échange', () => {
  it('compte les points par durée', () => {
    const s = lengthStats([r('me', { length: 'court' }), r('opp', { length: 'court' }), r('me', { length: 'long' }), r('me')]);
    expect(s.recorded).toBe(3);
    expect(s.rows.find((x) => x.length === 'court')!.rate).toEqual({ played: 2, won: 1 });
    expect(s.rows.find((x) => x.length === 'moyen')!.rate).toEqual({ played: 0, won: 0 });
    expect(s.rows.find((x) => x.length === 'long')!.rate).toEqual({ played: 1, won: 1 });
  });
});

describe('contexte', () => {
  const mk = (id: string, setsToWin: 1 | 2, rallies: Rally[]): Match => ({
    id,
    date: '2026-01-01',
    me: 'Moi',
    opponent: 'X',
    discipline: 'simple',
    setsToWin,
    rallies,
    finished: true,
  });

  it('regroupe par format', () => {
    const rows = contextBreakdown([mk('a', 1, seq('MMMO')), mk('b', 2, seq('OO')), mk('c', 2, [])], byFormat);
    expect(rows.map((x) => x.label)).toEqual(['Entraînement (1 set)', 'Match (2 sets gagnants)']);
    expect(rows[0].winRate).toBe(75);
    expect(rows[1].matches).toBe(1);
  });

  it('regroupe par discipline', () => {
    expect(contextBreakdown([mk('a', 2, seq('MO'))], byDiscipline)).toHaveLength(1);
  });
});

describe('conseils', () => {
  it('ne plante pas sans données', () => {
    expect(deepInsights([])).toEqual([]);
  });
});
