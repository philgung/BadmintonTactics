import { Court } from '../components/Court';
import { computeScore } from '../scoring';
import { computeInsights, computeStats } from '../stats';
import { SHOT_LABELS } from '../types';
import type { Match, ShotType } from '../types';

interface Props {
  match: Match;
  onChange: (m: Match) => void;
  onBack: () => void;
}

export function MatchStats({ match, onChange, onBack }: Props) {
  const score = computeScore(match.rallies);
  const stats = computeStats(match.rallies);
  const insights = computeInsights(stats);
  const shots = Object.keys(SHOT_LABELS) as ShotType[];
  const shotRows = shots
    .map((s) => ({
      s,
      myW: stats.me.winnersByShot[s] ?? 0,
      myE: stats.me.errorsByShot[s] ?? 0,
      oppW: stats.opp.winnersByShot[s] ?? 0,
      oppE: stats.opp.errorsByShot[s] ?? 0,
    }))
    .filter((r) => r.myW + r.myE + r.oppW + r.oppE > 0);

  return (
    <section className="stats">
      <button className="link" onClick={onBack}>← Retour au match</button>
      <h2>
        {match.me} vs {match.opponent}
      </h2>
      <p className="muted">
        {new Date(match.date).toLocaleDateString('fr-FR')} · {match.discipline} ·{' '}
        {score.sets.filter((s) => s.me + s.opp > 0).map((s) => `${s.me}-${s.opp}`).join(' / ') || '0-0'}
      </p>

      <div className="tiles">
        <Tile label="Points gagnés" value={stats.won} />
        <Tile label="Points perdus" value={stats.lost} />
        <Tile label="Mes gagnants" value={stats.me.winners} />
        <Tile label="Mes fautes directes" value={stats.me.unforcedErrors} />
        <Tile label="Mes fautes provoquées" value={stats.me.forcedErrors} />
        <Tile label="Fautes directes adv." value={stats.opp.unforcedErrors} />
      </div>
      <p className="muted small">
        {stats.detailed} point(s) détaillé(s) sur {stats.total}.
      </p>

      <h3>Conseils tactiques</h3>
      <ul className="insights">
        {insights.map((i, k) => (
          <li key={k} className={`insight ${i.tone}`}>{i.text}</li>
        ))}
      </ul>

      {shotRows.length > 0 && (
        <>
          <h3>Par type de coup</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Coup</th>
                <th>Mes gagnants</th>
                <th>Mes fautes</th>
                <th>Gagnants adv.</th>
                <th>Fautes adv.</th>
              </tr>
            </thead>
            <tbody>
              {shotRows.map((r) => (
                <tr key={r.s}>
                  <td>{SHOT_LABELS[r.s]}</td>
                  <td>{r.myW}</td>
                  <td>{r.myE}</td>
                  <td>{r.oppW}</td>
                  <td>{r.oppE}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h3>Zones</h3>
      <div className="courts">
        <Court heat={stats.me.winnerZones} tone="good" caption="D'où partent mes gagnants" />
        <Court heat={stats.me.errorZones} tone="bad" caption="D'où partent mes fautes" />
        <Court heat={stats.opp.errorZones} tone="good" caption="Fautes adverses (son côté)" />
        <Court heat={stats.opp.winnerZones} tone="bad" caption="Gagnants adverses (son côté)" />
      </div>

      <h3>Notes</h3>
      <textarea
        className="notes"
        placeholder="Ce que tu as observé, ce que tu veux essayer la prochaine fois…"
        value={match.notes ?? ''}
        onChange={(e) => onChange({ ...match, notes: e.target.value })}
      />
    </section>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="tile">
      <span className="tile-value">{value}</span>
      <span className="tile-label">{label}</span>
    </div>
  );
}
