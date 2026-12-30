import { describe, expect, it } from 'vitest';
import {
  describeDirective,
  evaluateDirective,
  evaluatePlan,
  newDirective,
  planHistory,
  sanitizePlan,
  suggestDirectives,
  summarizePlan,
} from '../../src/domain/gameplan';
import type { Directive, Match, Outcome, Rally, ShotType, Side } from '../../src/domain/types';

let n = 0;
const rally = (winner: Side, extra: Partial<Rally> = {}): Rally => ({ id: `r${n++}`, set: 1, winner, at: 0, ...extra });
/** Point où je commets une faute directe avec ce coup. */
const myError = (shot: ShotType): Rally =>
  rally('opp', { outcome: 'faute-directe' as Outcome, lastHitter: 'me', shot });
/** Point où je marque un coup gagnant avec ce coup. */
const myWinner = (shot: ShotType): Rally => rally('me', { outcome: 'gagnant' as Outcome, lastHitter: 'me', shot });

const match = (rallies: Rally[], extra: Partial<Match> = {}): Match => ({
  id: `m${n++}`,
  date: '2026-01-01T10:00:00Z',
  me: 'Moi',
  opponent: 'X',
  discipline: 'simple',
  rallies,
  finished: true,
  ...extra,
});

const d = (kind: Directive['kind'], value: number, shot?: ShotType): Directive => ({ id: `${kind}${value}`, kind, value, shot });

describe('consignes : évaluation', () => {
  it('« au plus N fautes directes » est tenue à la fin du match', () => {
    const m = match([myError('smash'), myError('filet'), myWinner('smash')]);
    expect(evaluateDirective(d('unforced-max', 2), m).status).toBe('met');
    expect(evaluateDirective(d('unforced-max', 1), m).status).toBe('missed');
    expect(evaluateDirective(d('unforced-max', 2), m).actual).toBe('2');
  });

  it('un plafond dépassé est perdu même match en cours, mais pas encore gagné', () => {
    const live = match([myError('smash'), myError('smash')], { finished: false });
    expect(evaluateDirective(d('unforced-max', 1), live).status).toBe('missed');
    expect(evaluateDirective(d('unforced-max', 3), live).status).toBe('ongoing');
  });

  it('un objectif à atteindre est gagné dès qu\'il est atteint', () => {
    const live = match([myWinner('smash'), myWinner('smash')], { finished: false });
    expect(evaluateDirective(d('shot-winners-min', 2, 'smash'), live).status).toBe('met');
    expect(evaluateDirective(d('shot-winners-min', 3, 'smash'), live).status).toBe('ongoing');
    expect(evaluateDirective(d('shot-winners-min', 3, 'smash'), { ...live, finished: true }).status).toBe('missed');
  });

  it('compte les fautes d\'un coup précis (directes et provoquées)', () => {
    const m = match([myError('degage'), myError('degage'), myError('filet')]);
    expect(evaluateDirective(d('shot-errors-max', 2, 'degage'), m).status).toBe('met');
    expect(evaluateDirective(d('shot-errors-max', 1, 'degage'), m).status).toBe('missed');
  });

  it('juge un pourcentage seulement à la fin, avec assez de points', () => {
    // je sers en premier : MMMOM → sur mon service, je gagne les points où je sers
    const rallies = [rally('me'), rally('me'), rally('me'), rally('me'), rally('opp'), rally('me')];
    const finished = match(rallies, { firstServer: 'me' });
    const ev = evaluateDirective(d('serve-min', 60), finished);
    expect(ev.actual).not.toBeNull();
    expect(ev.status).toBe('met');
    expect(evaluateDirective(d('serve-min', 60), { ...finished, finished: false }).status).toBe('ongoing');
  });

  it('reste « inconnue » s\'il n\'y a pas assez de points pour un pourcentage', () => {
    const m = match([rally('me'), rally('me')]);
    const ev = evaluateDirective(d('start-min', 50), m);
    expect(ev.status).toBe('unknown');
    expect(ev.actual).toBeNull();
  });

  it('résume un plan', () => {
    const m = match([myError('smash'), myError('smash'), myError('smash'), myWinner('drive')], {
      plan: [d('unforced-max', 2), d('winners-min', 1), d('long-min', 50)],
    });
    const sum = summarizePlan(evaluatePlan(m));
    expect(sum).toEqual({ met: 1, judged: 2, total: 3 });
  });

  it('un match sans plan n\'a aucune consigne', () => {
    expect(evaluatePlan(match([]))).toEqual([]);
  });
});

describe('consignes : texte', () => {
  it('accorde au singulier et au pluriel', () => {
    expect(describeDirective(d('unforced-max', 1))).toBe('Au plus 1 faute directe');
    expect(describeDirective(d('unforced-max', 4))).toBe('Au plus 4 fautes directes');
    expect(describeDirective(d('shot-errors-max', 2, 'degage'))).toBe('Au plus 2 fautes sur « Dégagé »');
    expect(describeDirective(d('serve-min', 55))).toContain('55 %');
  });

  it('une consigne par coup reçoit un coup par défaut', () => {
    expect(newDirective('shot-errors-max').shot).toBeDefined();
    expect(newDirective('unforced-max').shot).toBeUndefined();
  });
});

describe('historique du plan', () => {
  it('liste les matchs terminés avec plan, du plus récent au plus ancien', () => {
    const plan = [d('winners-min', 1)];
    const a = match([myWinner('smash')], { date: '2026-01-01T10:00:00Z', plan });
    const b = match([myError('smash')], { date: '2026-02-01T10:00:00Z', plan });
    const live = match([myWinner('smash')], { date: '2026-03-01T10:00:00Z', plan, finished: false });
    const noPlan = match([myWinner('smash')], { date: '2026-04-01T10:00:00Z' });
    const rows = planHistory([a, b, live, noPlan]);
    expect(rows.map((r) => r.id)).toEqual([b.id, a.id]);
    expect(rows.map((r) => r.met)).toEqual([0, 1]);
  });
});

describe('suggestions', () => {
  it('ne propose rien sans assez de points détaillés', () => {
    expect(suggestDirectives([])).toEqual([]);
    expect(suggestDirectives([match([rally('me'), rally('opp')])])).toEqual([]);
  });

  it('propose de limiter les fautes directes et le coup le plus fautif', () => {
    const rallies = [
      ...Array.from({ length: 8 }, () => myError('degage')),
      ...Array.from({ length: 3 }, () => myWinner('smash')),
      ...Array.from({ length: 2 }, () => rally('me')),
    ];
    const s = suggestDirectives([match(rallies)]);
    const kinds = s.map((x) => x.directive.kind);
    expect(kinds).toContain('unforced-max');
    expect(kinds).toContain('shot-errors-max');
    const unforced = s.find((x) => x.directive.kind === 'unforced-max')!;
    expect(unforced.directive.value).toBeLessThan(8); // viser mieux que la moyenne actuelle
    expect(unforced.directive.value).toBeGreaterThanOrEqual(1);
    expect(s.length).toBeLessThanOrEqual(3);
  });
});

describe('données importées', () => {
  it('retire les consignes invalides et borne les valeurs', () => {
    const plan = sanitizePlan([
      { id: 'a', kind: 'unforced-max', value: 4 },
      { id: 'b', kind: 'inconnue', value: 2 },
      { id: 'c', kind: 'shot-errors-max', value: 2 }, // coup manquant
      { id: 'd', kind: 'shot-errors-max', value: 2, shot: 'nimporte' }, // coup inconnu
      { id: 'e', kind: 'serve-min', value: 900 },
      { kind: 'winners-min', value: Number.NaN },
      'texte',
      null,
    ]);
    expect(plan?.map((x) => x.id)).toEqual(['a', 'e']);
    expect(plan?.[1].value).toBe(100);
  });

  it('renvoie undefined si rien d\'exploitable', () => {
    expect(sanitizePlan('x')).toBeUndefined();
    expect(sanitizePlan([])).toBeUndefined();
    expect(sanitizePlan([{ kind: 'zzz', value: 1 }])).toBeUndefined();
  });

  it('limite le nombre de consignes', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `i${i}`, kind: 'unforced-max', value: i }));
    expect(sanitizePlan(many)).toHaveLength(5);
  });
});
