import { describe, expect, it } from 'vitest';
import { firstServerOf, isSingleSet, newDoublesMatch, newSinglesMatch, pairLabel, setsToWinOf } from '../../src/domain/match';
import { lengthFromShots } from '../../src/domain/rally';
import { matchOutcome } from '../../src/domain/scoring';
import type { Match, Rally } from '../../src/domain/types';

const rally = (winner: 'me' | 'opp'): Rally => ({ id: Math.random().toString(36), set: 1, winner, at: 0 });

describe('création de match', () => {
  it('crée un match de simple', () => {
    const m = newSinglesMatch({ me: 'Moi', opponent: '  ', firstServer: 'opp', oppHand: 'left', setsToWin: 1, myHand: 'right' });
    expect(m).toMatchObject({ me: 'Moi', opponent: 'Adversaire', discipline: 'simple', firstServer: 'opp', oppHand: 'left', setsToWin: 1 });
    expect(m.rallies).toEqual([]);
    expect(m.finished).toBe(false);
  });

  it('crée un match de double : équipes, joueurs et positions de départ', () => {
    const m = newDoublesMatch({
      me: 'P',
      discipline: 'mixte',
      players: { me: ['P', 'J'], opp: ['Zoé', 'Alex'] },
      firstServer: 'opp',
      firstServerIdx: 1,
      firstReceiverIdx: 0,
      setsToWin: 2,
      myHand: 'right',
    });
    expect(m.me).toBe('P / J');
    expect(m.opponent).toBe('Alex / Zoé'); // paire retrouvée quel que soit l'ordre saisi
    expect(m).toMatchObject({ discipline: 'mixte', firstServer: 'opp', firstServerIdx: 1, firstReceiverIdx: 0 });
  });

  it('une paire se nomme de la même façon dans les deux sens', () => {
    expect(pairLabel('Zoé', 'Alex')).toBe(pairLabel('Alex', 'Zoé'));
  });
});

describe('valeurs par défaut', () => {
  it('2 sets gagnants, moi au service', () => {
    expect(setsToWinOf({})).toBe(2);
    expect(setsToWinOf({ setsToWin: 1 })).toBe(1);
    expect(isSingleSet({ setsToWin: 1 })).toBe(true);
    expect(isSingleSet({})).toBe(false);
    expect(firstServerOf({})).toBe('me');
    expect(firstServerOf({ firstServer: 'opp' })).toBe('opp');
  });
});

describe('résultat d’un match', () => {
  const m = (rallies: Rally[]): Match => ({
    id: 'x',
    date: '2026-01-01',
    me: 'a',
    opponent: 'b',
    discipline: 'simple',
    rallies,
    finished: false,
    setsToWin: 1,
  });

  it('victoire, défaite ou en cours', () => {
    expect(matchOutcome(m(Array.from({ length: 15 }, () => rally('me'))))).toBe('win');
    expect(matchOutcome(m(Array.from({ length: 15 }, () => rally('opp'))))).toBe('loss');
    expect(matchOutcome(m([rally('me')]))).toBe('live');
  });
});

describe('durée de l’échange', () => {
  it('classe en court, moyen, long', () => {
    expect(lengthFromShots(0)).toBeUndefined();
    expect(lengthFromShots(4)).toBe('court');
    expect(lengthFromShots(5)).toBe('moyen');
    expect(lengthFromShots(10)).toBe('long');
  });
});
