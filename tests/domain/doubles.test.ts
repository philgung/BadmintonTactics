import { describe, expect, it } from 'vitest';
import { doublesInsights, isDoubles, playerBreakdown, playerName, serveStates } from '../../src/domain/doubles';
import type { Match, Rally, Side } from '../../src/domain/types';

const r = (winner: Side, extra: Partial<Rally> = {}): Rally => ({ id: Math.random().toString(36), set: 1, winner, at: 0, ...extra });
const seq = (s: string) => [...s].map((c) => r(c === 'M' ? 'me' : 'opp'));

const cfg = { firstServer: 'me' as const, firstServerIdx: 0 as const, firstReceiverIdx: 0 as const, setsToWin: 2 as const };

const match = (rallies: Rally[], extra: Partial<Match> = {}): Match => ({
  id: 'm',
  date: '2026-01-01',
  me: 'P / J',
  opponent: 'A / B',
  discipline: 'double',
  players: { me: ['P', 'J'], opp: ['A', 'B'] },
  ...cfg,
  rallies,
  finished: false,
  ...extra,
});

describe('service au double', () => {
  it('suit le serveur, sa case et le receveur point après point', () => {
    // 0-0 : P (case droite) sert à A. Je gagne deux points, l'adversaire deux points, puis moi.
    const s = serveStates(seq('MMOOM'), cfg);
    expect(s).toHaveLength(6);
    expect(s[0]).toEqual({ side: 'me', server: 0, receiver: 0, court: 'right' }); // P sert à A
    expect(s[1]).toEqual({ side: 'me', server: 0, receiver: 1, court: 'left' }); // 1-0 : P change de case, B reçoit
    expect(s[2]).toEqual({ side: 'me', server: 0, receiver: 0, court: 'right' }); // 2-0
    expect(s[3]).toEqual({ side: 'opp', server: 1, receiver: 1, court: 'left' }); // 2-1 : B (case gauche) sert à J
    expect(s[4]).toEqual({ side: 'opp', server: 1, receiver: 0, court: 'right' }); // 2-2 : B passe à droite, il sert à P
    expect(s[5]).toEqual({ side: 'me', server: 1, receiver: 0, court: 'left' }); // 3-2 : J (case gauche) sert à A
  });

  it('remet les joueurs en place à chaque nouveau set', () => {
    // 15-0 : je gagne le set en servant ; au set suivant P sert de nouveau depuis la case droite
    const s = serveStates(seq('M'.repeat(15)), cfg);
    expect(s[15]).toEqual({ side: 'me', server: 0, receiver: 0, court: 'right' });
  });

  it('prend en compte le joueur qui sert en premier et le receveur choisis', () => {
    const s = serveStates([], { ...cfg, firstServer: 'opp', firstServerIdx: 1, firstReceiverIdx: 1 });
    expect(s[0]).toEqual({ side: 'opp', server: 1, receiver: 1, court: 'right' });
  });
});

describe('joueurs', () => {
  it('reconnaît un match de double et nomme les joueurs', () => {
    const m = match([]);
    expect(isDoubles(m)).toBe(true);
    expect(isDoubles({ discipline: 'simple', players: undefined })).toBe(false);
    expect(isDoubles({ discipline: 'double', players: undefined })).toBe(false);
    expect(playerName(m, 'opp', 1)).toBe('B');
  });

  it('attribue coups gagnants, fautes et points au service à chaque joueur', () => {
    const m = match([
      r('me', { outcome: 'gagnant', hitter: 1 }), // J gagne le point ; P servait
      r('opp', { outcome: 'faute-directe', hitter: 0 }), // faute de P (mon équipe), l'adversaire gagne
      r('opp', { outcome: 'gagnant', hitter: 1 }), // B marque
    ]);
    const rows = playerBreakdown(m);
    const byName = Object.fromEntries(rows.map((x) => [x.name, x]));
    expect(byName.J.winners).toBe(1);
    expect(byName.P.unforced).toBe(1);
    expect(byName.B.winners).toBe(1);
    expect(byName.P.servePlayed).toBe(2); // 0-0 puis 1-0 : P sert deux fois (gagné, puis perdu)
    expect(byName.P.serveWon).toBe(1);
  });

  it('signale un joueur qui concentre les fautes', () => {
    const faults = Array.from({ length: 4 }, () => r('opp', { outcome: 'faute-directe', hitter: 1 }));
    const insights = doublesInsights(match(faults));
    expect(insights.some((i) => i.text.includes('J concentre 4 des 4 fautes'))).toBe(true);
  });
});
