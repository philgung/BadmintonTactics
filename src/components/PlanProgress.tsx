import { describeDirective, evaluatePlan, summarizePlan } from '../domain/gameplan';
import type { Status } from '../domain/gameplan';
import type { Match } from '../domain/types';

const MARK: Record<Status, { icon: string; label: string }> = {
  met: { icon: '✓', label: 'tenue' },
  missed: { icon: '✗', label: 'non tenue' },
  ongoing: { icon: '…', label: 'en cours' },
  unknown: { icon: '–', label: 'pas assez de points' },
};

/** Consignes du plan de jeu d'un match, avec ce qui a été mesuré jusqu'ici. */
export function PlanProgress({ match }: { match: Match }) {
  const evals = evaluatePlan(match);
  if (!evals.length) return null;
  const sum = summarizePlan(evals);

  return (
    <div className="card plan">
      <h3>
        Plan de jeu{' '}
        <span className="muted small">
          {match.finished
            ? `${sum.met} consigne${sum.met > 1 ? 's' : ''} tenue${sum.met > 1 ? 's' : ''} sur ${sum.judged}`
            : `${sum.met} atteinte${sum.met > 1 ? 's' : ''} pour l'instant`}
        </span>
      </h3>
      <ul className="plan-list">
        {evals.map((e) => (
          <li key={e.directive.id} className={`plan-item ${e.status}`}>
            <span className="plan-mark" role="img" aria-label={MARK[e.status].label}>
              {MARK[e.status].icon}
            </span>
            <span>
              {describeDirective(e.directive)}
              <span className="muted small">
                {' '}
                · {e.actual === null ? MARK[e.status].label : `mesuré : ${e.actual}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
