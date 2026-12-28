import { describe, expect, it } from 'vitest';
import { PRESETS, rallyFromPreset } from './presets';
import { computeScore, setWinner } from './scoring';
import { computeInsights, computeStats, lastHitterFor } from './stats';
import type { Rally, Side } from './types';

const rally = (winner: Side, extra: Partial<Rally> = {}): Rally => ({
  id: Math.random().toString(36),
  set: 1,
  winner,
  at: 0,
  ...extra,
});

describe('scoring', () => {
  it('termine un set à 15 points, 2 points d\'écart, plafond à 21', () => {
    expect(setWinner(15, 13)).toBe('me');
    expect(setWinner(15, 14)).toBeUndefined();
    expect(setWinner(14, 14)).toBeUndefined();
    expect(setWinner(16, 14)).toBe('me');
    expect(setWinner(20, 20)).toBeUndefined();
    expect(setWinner(20, 21)).toBe('opp');
    expect(setWinner(21, 19)).toBe('me');
  });

  it('enchaîne les sets et détermine le vainqueur en 2 sets gagnants', () => {
    const rallies = [
      ...Array.from({ length: 15 }, () => rally('me')),
      ...Array.from({ length: 15 }, () => rally('opp')),
      ...Array.from({ length: 15 }, () => rally('me')),
    ];
    const s = computeScore(rallies);
    expect(s.setsWon).toEqual({ me: 2, opp: 1 });
    expect(s.winner).toBe('me');
    expect(s.sets.map((x) => `${x.me}-${x.opp}`)).toEqual(['15-0', '0-15', '15-0']);
  });
});

describe('presets', () => {
  it('crée un point complet attribué au bon joueur', () => {
    const faute = PRESETS.find((p) => p.outcome === 'faute-directe')!;
    const r = rallyFromPreset(2, 'me', faute);
    expect(r).toMatchObject({ set: 2, winner: 'me', outcome: 'faute-directe', lastHitter: 'opp', shot: faute.shot });
    const s = computeStats([r]);
    expect(s.opp.unforcedErrors).toBe(1);
    expect(s.detailed).toBe(1);
  });
});

describe('stats', () => {
  it('attribue le dernier coup au bon joueur', () => {
    expect(lastHitterFor('me', 'gagnant')).toBe('me');
    expect(lastHitterFor('me', 'faute-directe')).toBe('opp');
    expect(lastHitterFor('opp', 'faute-provoquee')).toBe('me');
  });

  it('compte gagnants, fautes et zones', () => {
    const rallies = [
      rally('me', { outcome: 'gagnant', shot: 'smash', zone: { row: 1, col: 2 } }),
      rally('me', { outcome: 'gagnant', shot: 'smash', zone: { row: 1, col: 2 } }),
      rally('opp', { outcome: 'faute-directe', shot: 'degage', zone: { row: 2, col: 0 } }),
      rally('opp', { outcome: 'faute-directe', shot: 'degage', zone: { row: 2, col: 0 } }),
      rally('opp', { outcome: 'faute-directe', shot: 'degage', zone: { row: 2, col: 0 } }),
    ];
    const s = computeStats(rallies);
    expect(s.me.winners).toBe(2);
    expect(s.me.unforcedErrors).toBe(3);
    expect(s.me.errorsByShot.degage).toBe(3);
    expect(s.me.errorZones[2][0]).toBe(3);
    const insights = computeInsights(s).map((i) => i.text).join(' ');
    expect(insights).toContain('Dégagé');
    expect(insights).toContain('fond de court, côté gauche');
  });
});
