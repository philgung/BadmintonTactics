import { useState } from 'react';
import { RallyDetail } from '../components/RallyDetail';
import type { Match, Rally } from '../domain/types';

interface Props {
  match: Match;
  onChange: (m: Match) => void;
  onBack: () => void;
  onShowStats: () => void;
}

const isDetailed = (r: Rally) => Boolean(r.outcome && r.shot);

/** Revue après match : repasse les points un par un pour compléter le détail. */
export function MatchReview({ match, onChange, onBack, onShowStats }: Props) {
  const rallies = match.rallies;
  const [index, setIndex] = useState(() => {
    const first = rallies.findIndex((r) => !isDetailed(r));
    return first === -1 ? 0 : first;
  });

  if (!rallies.length) {
    return (
      <section>
        <button className="link" onClick={onBack}>← Retour au match</button>
        <p className="muted">Aucun point à revoir.</p>
      </section>
    );
  }

  const i = Math.min(index, rallies.length - 1);
  const rally = rallies[i];
  const detailed = rallies.filter(isDetailed).length;
  const inSet = rallies.slice(0, i + 1).filter((r) => r.set === rally.set);
  const me = inSet.filter((r) => r.winner === 'me').length;
  const opp = inSet.length - me;
  const last = i === rallies.length - 1;

  const patch = (p: Partial<Rally>) =>
    onChange({ ...match, rallies: rallies.map((r) => (r.id === rally.id ? { ...r, ...p } : r)) });
  const go = (d: number) => setIndex(Math.max(0, Math.min(rallies.length - 1, i + d)));
  const nextIncomplete = () => {
    const next = rallies.findIndex((r, k) => k > i && !isDetailed(r));
    if (next !== -1) setIndex(next);
  };

  return (
    <section className="review">
      <button className="link" onClick={onBack}>← Retour au match</button>
      <h2>Revue des points</h2>
      <p className="muted small">{detailed} point(s) détaillé(s) sur {rallies.length}.</p>

      <div className="card">
        <div className="detail-head">
          <strong>Point {i + 1} / {rallies.length} · Set {rally.set}</strong>
          <span className={isDetailed(rally) ? 'ok' : 'muted'}>
            {isDetailed(rally) ? '✓ détaillé' : 'à compléter'}
          </span>
        </div>
        <p className="center big-score">{me} – {opp}</p>
        <p className="center muted">Point pour {rally.winner === 'me' ? match.me : match.opponent}</p>

        <RallyDetail
          key={rally.id}
          rally={rally}
          hands={{ me: match.myHand ?? 'right', opp: match.oppHand ?? 'right' }}
          players={match.players}
          onPatch={patch}
          onDone={() => {
            if (!last) go(1);
          }}
        />
      </div>

      <div className="row-actions">
        <button className="btn ghost" onClick={() => go(-1)} disabled={i === 0}>← Précédent</button>
        <button className="btn ghost" onClick={nextIncomplete} disabled={detailed === rallies.length}>
          Prochain à compléter
        </button>
        <button className="btn primary" onClick={() => (last ? onShowStats() : go(1))}>
          {last ? "Voir l'analyse" : 'Suivant →'}
        </button>
      </div>
    </section>
  );
}
