import { describe, expect, it } from 'vitest';
import { summarizeOpponent } from '../../src/domain/analysis';
import { aimSide, colLabels, sideBreakdown } from '../../src/domain/hand';
import { computeInsights, computeStats } from '../../src/domain/stats';
import type { Match, Rally, Side } from '../../src/domain/types';

const rally = (winner: Side, extra: Partial<Rally> = {}): Rally => ({
  id: Math.random().toString(36),
  set: 1,
  winner,
  at: 0,
  ...extra,
});

describe('main de jeu', () => {
  it('place le revers à gauche pour un droitier et à droite pour un gaucher', () => {
    expect(colLabels('right')).toEqual(['Revers', 'Centre', 'Coup droit']);
    expect(colLabels('left')).toEqual(['Coup droit', 'Centre', 'Revers']);
    const grid = [
      [1, 0, 4],
      [0, 2, 0],
      [3, 0, 0],
    ];
    expect(sideBreakdown(grid, 'right')).toEqual({ revers: 4, centre: 2, coupDroit: 4 });
    expect(sideBreakdown(grid, 'left')).toEqual({ revers: 4, centre: 2, coupDroit: 4 });
    expect(sideBreakdown([[5, 0, 1]], 'right')).toEqual({ revers: 5, centre: 0, coupDroit: 1 });
    expect(sideBreakdown([[5, 0, 1]], 'left')).toEqual({ revers: 1, centre: 0, coupDroit: 5 });
  });

  it("indique de quel côté viser le revers de l'adversaire", () => {
    expect(aimSide('right')).toContain('ta droite');
    expect(aimSide('left')).toContain('ta gauche');
  });

  it('signale un revers adverse fragile selon sa main', () => {
    // faute directe de l'adversaire, coup parti de la colonne 0 (sa gauche), 3 fois
    const rallies = Array.from({ length: 5 }, () =>
      rally('me', { outcome: 'faute-directe', shot: 'degage', zone: { row: 2, col: 0 } }),
    );
    const stats = computeStats(rallies);
    const text = (hand: 'right' | 'left') =>
      computeInsights(stats, { me: 'right', opp: hand }).map((i) => i.text).join(' ');
    // droitier : sa gauche = son revers -> conseil de viser son revers
    expect(text('right')).toContain('revers de l\'adversaire est fragile');
    // gaucher : sa gauche = son coup droit -> pas de conseil sur le revers
    expect(text('left')).not.toContain('revers de l\'adversaire est fragile');
  });

  it("reprend les mains du dernier match contre l'adversaire", () => {
    const m = (id: string, oppHand?: 'right' | 'left'): Match => ({
      id,
      date: '2026-01-01',
      me: 'Moi',
      opponent: 'Paul',
      discipline: 'simple',
      rallies: [rally('me')],
      finished: false,
      oppHand,
    });
    expect(summarizeOpponent([m('a', 'left'), m('b')]).hands.opp).toBe('left');
    expect(summarizeOpponent([m('a')]).hands.opp).toBe('right');
  });
});
