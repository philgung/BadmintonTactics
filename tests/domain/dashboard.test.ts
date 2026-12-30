import { describe, expect, it } from 'vitest';
import { buildDashboard, WINDOW } from '../../src/domain/dashboard';
import type { Match, Rally, Side } from '../../src/domain/types';

const r = (winner: Side, extra: Partial<Rally> = {}): Rally => ({ id: Math.random().toString(36), set: 1, winner, at: 0, ...extra });
const seq = (s: string) => [...s].map((c) => r(c === 'M' ? 'me' : 'opp'));

const match = (id: string, date: string, rallies: Rally[], extra: Partial<Match> = {}): Match => ({
  id,
  date,
  me: 'Moi',
  opponent: 'X',
  discipline: 'simple',
  rallies,
  finished: true,
  ...extra,
});

describe('tableau de bord', () => {
  it('est vide sans match', () => {
    const d = buildDashboard([]);
    expect(d.matches).toBe(0);
    expect(d.winRate).toBeNull();
    expect(d.form).toEqual([]);
  });

  it('compte victoires, défaites et forme récente (le plus récent en premier)', () => {
    // set unique : 15-0 gagné, 0-15 perdu, 15-0 gagné
    const win = seq('M'.repeat(15));
    const loss = seq('O'.repeat(15));
    const d = buildDashboard([
      match('a', '2026-01-01', win, { setsToWin: 1 }),
      match('b', '2026-01-02', loss, { setsToWin: 1 }),
      match('c', '2026-01-03', win, { setsToWin: 1 }),
      match('d', '2026-01-04', seq('MMO'), { setsToWin: 1 }), // en cours : ni victoire ni défaite
    ]);
    expect(d.wins).toBe(2);
    expect(d.losses).toBe(1);
    expect(d.form).toEqual(['W', 'L', 'W']);
    expect(d.matches).toBe(4);
  });

  it('calcule le % de points, le service et la pression', () => {
    const d = buildDashboard([match('a', '2026-01-01', seq('MMMO'))]);
    expect(d.points).toBe(4);
    expect(d.winRate).toBe(75);
    // je sers le premier point (gagné), puis encore (gagné), puis encore (gagné), puis l'adversaire gagne : 3 sur 4
    expect(d.serveMine).toBe(75);
    expect(d.serveOpp).toBeNull();
    expect(d.pressure).toBeNull();
  });

  it('compare le dernier match à la moyenne des précédents', () => {
    const m = (id: string, date: string, wins: number) => match(id, date, seq('M'.repeat(wins) + 'O'.repeat(20 - wins)));
    const d = buildDashboard([m('a', '2026-01-01', 10), m('b', '2026-01-02', 10), m('c', '2026-01-03', 14)]);
    expect(d.winRateDelta).toBe(20); // 70 % contre 50 %
  });

  it('ne retient que les matchs les plus récents', () => {
    const many = Array.from({ length: WINDOW + 3 }, (_, i) => match(String(i), `2026-01-${String(i + 1).padStart(2, '0')}`, seq('MO')));
    expect(buildDashboard(many).matches).toBe(WINDOW);
  });

  it('repère le coup le plus gagnant et le plus fautif', () => {
    const d = buildDashboard([
      match('a', '2026-01-01', [
        r('me', { outcome: 'gagnant', shot: 'smash', lastHitter: 'me' }),
        r('me', { outcome: 'gagnant', shot: 'smash', lastHitter: 'me' }),
        r('opp', { outcome: 'faute-directe', shot: 'filet', lastHitter: 'me' }),
      ]),
    ]);
    expect(d.bestShot).toEqual({ shot: 'smash', count: 2 });
    expect(d.worstShot).toEqual({ shot: 'filet', count: 1 });
  });
});
