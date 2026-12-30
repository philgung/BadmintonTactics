import { describe, expect, it } from 'vitest';
import { advanceFlow, endsSwapped, initialFlow } from '../../src/domain/flow';
import type { Flow } from '../../src/domain/flow';
import type { Side } from '../../src/domain/types';

/** Rejoue une suite de points (M : moi, O : adversaire). */
const play = (points: string, setsToWin = 2, from: Flow = initialFlow()) => {
  let flow = from;
  let last = { next: flow, serverScore: 0 };
  for (const c of points) {
    last = advanceFlow(flow, (c === 'M' ? 'me' : 'opp') as Side, setsToWin);
    flow = last.next;
  }
  return last;
};

describe('déroulement du match', () => {
  it('compte les points et donne au gagnant le score avec lequel il sert', () => {
    const { next, serverScore } = play('MMO');
    expect(next.a).toBe(2);
    expect(next.b).toBe(1);
    expect(serverScore).toBe(1); // l'adversaire vient de gagner : il sert à 1
  });

  it('change de côté à la fin d’un set et repart à zéro', () => {
    const { next, serverScore } = play('M'.repeat(15));
    expect(next.setsWon).toEqual({ me: 1, opp: 0 });
    expect(next.a).toBe(0);
    expect(serverScore).toBe(0);
    expect(endsSwapped(next)).toBe(true);
    expect(next.over).toBe(false);
  });

  it('termine le match quand le dernier set est gagné', () => {
    expect(play('M'.repeat(30)).next.over).toBe(true);
    expect(play('M'.repeat(15), 1).next.over).toBe(true);
  });

  it('change de côté à 8 points dans le set décisif, une seule fois', () => {
    const decider = play('M'.repeat(15) + 'O'.repeat(15)).next; // un set partout
    expect(decider.endChanges).toBe(2);
    expect(play('M'.repeat(8), 2, decider).next.endChanges).toBe(3);
    expect(play('M'.repeat(10), 2, decider).next.endChanges).toBe(3);
  });

  it('ne change pas de côté à 8 points dans un set qui n’est pas décisif', () => {
    expect(play('M'.repeat(8)).next.endChanges).toBe(0);
  });

  it('applique l’écart de 2 points', () => {
    expect(play('MO'.repeat(14) + 'M').next.setsWon.me).toBe(0); // 15-14 : le set continue
    expect(play('MO'.repeat(14) + 'MM').next.setsWon.me).toBe(1); // 16-14
  });
});
