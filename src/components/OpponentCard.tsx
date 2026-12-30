import { summarizeOpponent } from '../domain/analysis';
import { aimHint, HAND_LABELS } from '../domain/hand';
import { computeInsights } from '../domain/stats';
import type { Match } from '../domain/types';

interface Props {
  name: string;
  /** Matchs précédents contre cet adversaire. */
  history: Match[];
  defaultOpen?: boolean;
  /** Affiche la main de jeu et le conseil qui va avec (simple uniquement). */
  showHand?: boolean;
}

/** Fiche adversaire : bilan et conseils tirés des matchs précédents. */
export function OpponentCard({ name, history, defaultOpen = false, showHand = true }: Props) {
  if (!history.length) return null;
  const s = summarizeOpponent(history);
  const rate = s.pointsTotal ? Math.round((100 * s.pointsWon) / s.pointsTotal) : 0;
  const insights = computeInsights(s.stats, showHand ? s.hands : null).slice(0, 4);

  return (
    <details className="card opponent" open={defaultOpen}>
      <summary>
        <strong>Fiche de {name}</strong>
        <span className="muted small">
          {' '}· {s.matches} match(s) : {s.wins} V / {s.losses} D · {rate} % des points
        </span>
      </summary>
      {showHand && (
        <p className="small">
          {name} est {HAND_LABELS[s.hands.opp]} : {aimHint(s.hands.opp)}
        </p>
      )}
      <ul className="insights">
        {insights.map((i, k) => (
          <li key={k} className={`insight ${i.tone}`}>{i.text}</li>
        ))}
      </ul>
      <p className="muted small">Conseils calculés sur l'ensemble de vos matchs précédents contre cet adversaire.</p>
    </details>
  );
}
