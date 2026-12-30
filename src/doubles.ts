import { setWinner } from './scoring';
import { lastHitterFor } from './stats';
import type { Insight } from './stats';
import type { Match, Rally, Roster, Side } from './types';

/** Match en double ou double mixte dont on connaît les quatre joueurs. */
export const isDoubles = (m: Pick<Match, 'discipline' | 'players'>): m is Pick<Match, 'discipline'> & { players: Roster } =>
  m.discipline !== 'simple' && Boolean(m.players);

/** Nom d'un joueur de l'équipe `side` (le nom de l'équipe si le match n'a pas de composition). */
export function playerName(m: Pick<Match, 'me' | 'opponent' | 'players'>, side: Side, idx: 0 | 1): string {
  return m.players?.[side][idx] ?? (side === 'me' ? m.me : m.opponent);
}

const other = (s: Side): Side => (s === 'me' ? 'opp' : 'me');
const flip = (i: 0 | 1): 0 | 1 => (i === 0 ? 1 : 0);

export interface ServeState {
  /** équipe au service */
  side: Side;
  /** joueur qui sert (0 ou 1 dans son équipe) */
  server: 0 | 1;
  /** joueur qui reçoit (0 ou 1 dans l'autre équipe) */
  receiver: 0 | 1;
  /** case d'où part le service */
  court: 'right' | 'left';
}

type ServeConfig = Pick<Match, 'firstServer' | 'firstServerIdx' | 'firstReceiverIdx' | 'setsToWin'>;

/**
 * Service au double, avant chaque échange (et avant le prochain : la liste a un élément de plus que les échanges).
 *
 * Règles : l'équipe qui gagne l'échange sert ensuite. Le serveur sert depuis la case droite quand le score de son
 * équipe est pair, gauche sinon. Une équipe qui gagne son propre service change de case ; une équipe qui reçoit ne
 * bouge pas. Le receveur est en diagonale. À chaque nouveau set, les joueurs reprennent leurs cases de départ.
 */
export function serveStates(rallies: Rally[], cfg: ServeConfig): ServeState[] {
  const first: Side = cfg.firstServer ?? 'me';
  const initialRight: Record<Side, 0 | 1> = { me: 0, opp: 0 };
  initialRight[first] = cfg.firstServerIdx ?? 0;
  initialRight[other(first)] = cfg.firstReceiverIdx ?? 0;

  let right = { ...initialRight };
  let score = { me: 0, opp: 0 };
  let serving: Side = first;
  const out: ServeState[] = [];

  const record = () => {
    const receiving = other(serving);
    const even = score[serving] % 2 === 0;
    out.push({
      side: serving,
      server: even ? right[serving] : flip(right[serving]),
      receiver: even ? right[receiving] : flip(right[receiving]),
      court: even ? 'right' : 'left',
    });
  };

  for (const r of rallies) {
    record();
    if (r.winner === serving) right = { ...right, [serving]: flip(right[serving]) };
    score = { ...score, [r.winner]: score[r.winner] + 1 };
    serving = r.winner;
    if (setWinner(score.me, score.opp)) {
      score = { me: 0, opp: 0 };
      right = { ...initialRight };
    }
  }
  record();
  return out;
}

export interface PlayerRow {
  side: Side;
  idx: 0 | 1;
  name: string;
  winners: number;
  unforced: number;
  forced: number;
  /** points joués et gagnés par son équipe quand il sert */
  servePlayed: number;
  serveWon: number;
}

/** Bilan de chaque joueur : coups gagnants et fautes (quand le joueur a été renseigné) et points à son service. */
export function playerBreakdown(m: Match): PlayerRow[] {
  const rows: PlayerRow[] = (['me', 'opp'] as Side[]).flatMap((side) =>
    ([0, 1] as const).map((idx) => ({
      side,
      idx,
      name: playerName(m, side, idx),
      winners: 0,
      unforced: 0,
      forced: 0,
      servePlayed: 0,
      serveWon: 0,
    })),
  );
  const row = (side: Side, idx: 0 | 1) => rows[(side === 'me' ? 0 : 2) + idx];

  const states = serveStates(m.rallies, m);
  m.rallies.forEach((r, i) => {
    const s = states[i];
    const srv = row(s.side, s.server);
    srv.servePlayed += 1;
    if (r.winner === s.side) srv.serveWon += 1;

    if (!r.outcome || r.hitter === undefined) return;
    const hitterSide = r.lastHitter ?? lastHitterFor(r.winner, r.outcome);
    const p = row(hitterSide, r.hitter);
    if (r.outcome === 'gagnant') p.winners += 1;
    else if (r.outcome === 'faute-directe') p.unforced += 1;
    else p.forced += 1;
  });
  return rows;
}

/** Conseils propres au double : répartition des fautes dans l'équipe et service. */
export function doublesInsights(m: Match): Insight[] {
  const out: Insight[] = [];
  const rows = playerBreakdown(m).filter((r) => r.side === 'me');
  const errors = rows.map((r) => r.unforced + r.forced);
  const totalErrors = errors[0] + errors[1];
  if (totalErrors >= 4) {
    const worst = errors[0] >= errors[1] ? 0 : 1;
    if (errors[worst] / totalErrors >= 0.7) {
      out.push({
        tone: 'warn',
        text: `${rows[worst].name} concentre ${errors[worst]} des ${totalErrors} fautes de votre équipe. Regardez s'il est trop sollicité : replacement, côté du terrain visé par l'adversaire, rotation en défense.`,
      });
    }
  }
  const [a, b] = rows;
  if (a.servePlayed >= 5 && b.servePlayed >= 5) {
    const ra = a.serveWon / a.servePlayed;
    const rb = b.serveWon / b.servePlayed;
    if (Math.abs(ra - rb) >= 0.25) {
      const [weak, strong] = ra < rb ? [a, b] : [b, a];
      out.push({
        tone: 'info',
        text: `Vous gagnez ${Math.round((100 * weak.serveWon) / weak.servePlayed)} % des points quand ${weak.name} sert, contre ${Math.round((100 * strong.serveWon) / strong.servePlayed)} % avec ${strong.name}. Travaillez le service et la première balle après ${weak.name}.`,
      });
    }
  }
  return out;
}
