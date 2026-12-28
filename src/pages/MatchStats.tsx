import { average, findRuns, matchMetrics, pct, pressureStats, previousMatches, serviceStats } from '../analysis';
import { Court } from '../components/Court';
import { computeScore } from '../scoring';
import { computeInsights, computeStats } from '../stats';
import { SHOT_LABELS } from '../types';
import type { Match, ShotType } from '../types';

interface Props {
  match: Match;
  /** Tous les matchs, pour comparer avec les précédents. */
  allMatches: Match[];
  onChange: (m: Match) => void;
  onBack: () => void;
}

export function MatchStats({ match, allMatches, onChange, onBack }: Props) {
  const score = computeScore(match.rallies);
  const stats = computeStats(match.rallies);
  const insights = computeInsights(stats);
  const service = serviceStats(match.rallies, match.firstServer);
  const pressure = pressureStats(match.rallies);
  const runs = findRuns(match.rallies);
  const longest = (side: 'me' | 'opp') => Math.max(0, ...runs.filter((r) => r.side === side).map((r) => r.length));
  const prev = previousMatches(allMatches, match).map(matchMetrics);
  const cur = matchMetrics(match);
  const compare = [
    { label: 'Points gagnés (%)', now: cur.winRate, avg: average(prev.map((p) => p.winRate)), better: 'up' as const },
    { label: 'Fautes directes /100 pts', now: cur.unforcedPer100, avg: average(prev.map((p) => p.unforcedPer100)), better: 'down' as const },
    { label: 'Gagnants /100 pts', now: cur.winnersPer100, avg: average(prev.map((p) => p.winnersPer100)), better: 'up' as const },
    { label: 'Points gagnés à mon service (%)', now: cur.serveWinRate, avg: average(prev.map((p) => p.serveWinRate)), better: 'up' as const },
  ];
  const rateText = (r: { played: number; won: number }) => (r.played ? `${pct(r)} % (${r.won}/${r.played})` : '—');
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

      <h3>Service</h3>
      <div className="tiles two">
        <div className="tile">
          <span className="tile-value">{rateText(service.onMyServe)}</span>
          <span className="tile-label">Points gagnés quand je sers</span>
        </div>
        <div className="tile">
          <span className="tile-value">{rateText(service.onOppServe)}</span>
          <span className="tile-label">Points gagnés quand l'adversaire sert</span>
        </div>
      </div>

      <h3>Moments clés</h3>
      <div className="card">
        <p>
          Sous pression (fin de set serrée) : <strong>{rateText(pressure.pressure)}</strong> de points gagnés,
          contre <strong>{rateText(pressure.normal)}</strong> le reste du temps.
        </p>
        <p>
          Meilleure série : <strong>{longest('me')}</strong> point(s) d'affilée pour toi,{' '}
          <strong>{longest('opp')}</strong> pour l'adversaire.
        </p>
        {runs.length > 0 ? (
          <ul className="runs">
            {runs.map((r, k) => (
              <li key={k} className={r.side}>
                Set {r.set} : série de {r.length} pour {r.side === 'me' ? 'toi' : "l'adversaire"} (
                {r.from.me}-{r.from.opp} → {r.to.me}-{r.to.opp})
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">Aucune série de 3 points d'affilée ou plus.</p>
        )}
      </div>

      {prev.length > 0 && (
        <>
          <h3>Par rapport à tes {prev.length} matchs précédents</h3>
          <table className="table">
            <thead>
              <tr><th>Indicateur</th><th>Ce match</th><th>Moyenne</th></tr>
            </thead>
            <tbody>
              {compare.map((c) => {
                const diff = c.now !== null && c.avg !== null ? c.now - c.avg : 0;
                const good = c.better === 'up' ? diff > 0 : diff < 0;
                return (
                  <tr key={c.label}>
                    <td>{c.label}</td>
                    <td className={diff === 0 ? '' : good ? 'ok' : 'warn-text'}>{c.now ?? '—'}</td>
                    <td>{c.avg ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}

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
