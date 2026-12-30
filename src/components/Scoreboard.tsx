import { isSingleSet } from '../domain/match';
import type { MatchScore, SetScore } from '../domain/scoring';
import type { Match, Side } from '../domain/types';

interface Props {
  match: Match;
  score: MatchScore;
  current: SetScore;
  /** Joueur au service (● à côté du nom). */
  server?: Side;
}

/** Noms, sets, points du set en cours et service. */
export function Scoreboard({ match, score, current, server }: Props) {
  const single = isSingleSet(match);
  return (
    <div className="scoreboard">
      <div className="player">
        <span className="name">
          {server === 'me' && <span className="serve" title="Au service">● </span>}
          {match.me}
        </span>
        {!single && <span className="sets">{score.setsWon.me}</span>}
        <span className="points">{current.me}</span>
      </div>
      <div className="set-label">{single ? 'Set unique' : `Set ${score.currentSet}`}</div>
      <div className="player">
        <span className="name">
          {server === 'opp' && <span className="serve" title="Au service">● </span>}
          {match.opponent}
        </span>
        {!single && <span className="sets">{score.setsWon.opp}</span>}
        <span className="points">{current.opp}</span>
      </div>
    </div>
  );
}
