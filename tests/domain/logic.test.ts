import { describe, expect, it } from 'vitest';
import { PRESETS, rallyFromPreset } from '../../src/domain/presets';
import { computeScore, matchResultLabel, setWinner } from '../../src/domain/scoring';
import { computeInsights, computeStats, lastHitterFor } from '../../src/domain/stats';
import type { Match, Rally, Side } from '../../src/domain/types';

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

describe('format du match', () => {
  const set = (winner: Side, n = 15) => Array.from({ length: n }, () => rally(winner));

  it('par défaut, il faut gagner 2 sets', () => {
    const one = computeScore(set('me'));
    expect(one.winner).toBeUndefined();
    expect(one.setsWon).toEqual({ me: 1, opp: 0 });
    expect(one.currentSet).toBe(2);
  });

  it('à 1 set, le match se termine dès la fin du premier set', () => {
    const s = computeScore(set('me'), 1);
    expect(s.winner).toBe('me');
    expect(s.setsWon).toEqual({ me: 1, opp: 0 });
    // les points saisis après la fin sont ignorés
    expect(computeScore([...set('opp'), ...set('me')], 1).winner).toBe('opp');
    // pas de vainqueur tant que le set n'est pas fini (15 points, 2 d'écart)
    expect(computeScore([...set('me', 14), ...set('opp', 14)], 1).winner).toBeUndefined();
  });

  it('affiche le résultat selon le format', () => {
    const match = (setsToWin?: 1 | 2): Match => ({
      id: 'm',
      date: '2026-01-01',
      me: 'Moi',
      opponent: 'Paul',
      discipline: 'simple',
      rallies: [...set('me'), ...set('opp')],
      finished: false,
      setsToWin,
    });
    expect(matchResultLabel(match(1))).toBe('15-0');
    expect(matchResultLabel(match(2))).toBe('15-0 / 0-15');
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
