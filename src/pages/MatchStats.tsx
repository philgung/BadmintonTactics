import { average, findRuns, matchMetrics, pct, pressureStats, previousMatches, serviceStats } from '../analysis';
import { Court } from '../components/Court';
import { colLabels, HAND_LABELS, sideBreakdown } from '../hand';
import { computeScore } from '../scoring';
import { computeInsights, computeStats } from '../stats';
import { SHOT_LABELS } from '../types';
import type { Hand, Match, ShotType } from '../types';

interface Props {
  match: Match;
  /** Tous les matchs, pour comparer avec les précédents. */
  allMatches: Match[];
  onChange: (m: Match) => void;
  onBack: () => void;
}

export function MatchStats({ match, allMatches, onChange, onBack }: Props) {
  const score = computeScore(match.rallies, match.setsToWin);
  const stats = computeStats(match.rallies);
  const hands = { me: match.myHand ?? 'right', opp: match.oppHand ?? 'right' } as const;
  const insights = computeInsights(stats, hands);
  const breakdown = [
    { label: 'Mes gagnants', v: sideBreakdown(stats.me.winnerZones, hands.me) },
    { label: 'Mes fautes', v: sideBreakdown(stats.me.errorZones, hands.me) },
    { label: 'Gagnants adv.', v: sideBreakdown(stats.opp.winnerZones, hands.opp) },
    { label: 'Fautes adv.', v: sideBreakdown(stats.opp.errorZones, hands.opp) },
  ];
  const hasBreakdown = breakdown.some((b) => b.v.revers + b.v.centre + b.v.coupDroit > 0);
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

      <div className="goal-row hands">
        <label>
          Ta main
          <select value={hands.me} onChange={(e) => onChange({ ...match, myHand: e.target.value as Hand })}>
            <option value="right">{HAND_LABELS.right}</option>
            <option value="left">{HAND_LABELS.left}</option>
          </select>
        </label>
        <label>
          Main de {match.opponent}
          <select value={hands.opp} onChange={(e) => onChange({ ...match, oppHand: e.target.value as Hand })}>
            <option value="right">{HAND_LABELS.right}</option>
            <option value="left">{HAND_LABELS.left}</option>
          </select>
        </label>
      </div>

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

      {hasBreakdown && (
        <>
          <h3>Revers / coup droit</h3>
          <table className="table">
            <thead>
              <tr><th></th><th>Côté revers</th><th>Centre</th><th>Côté coup droit</th></tr>
            </thead>
            <tbody>
              {breakdown.map((b) => (
                <tr key={b.label}>
                  <td>{b.label}</td>
                  <td>{b.v.revers}</td>
                  <td>{b.v.centre}</td>
                  <td>{b.v.coupDroit}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">
            Compté d'après la zone d'où part le coup, selon la main de chaque joueur.
          </p>
        </>
      )}

      <h3>Zones</h3>
      <div className="courts">
        <Court heat={stats.me.winnerZones} colLabels={colLabels(hands.me)} tone="good" caption="D'où partent mes gagnants" />
        <Court heat={stats.me.errorZones} colLabels={colLabels(hands.me)} tone="bad" caption="D'où partent mes fautes" />
        <Court heat={stats.opp.errorZones} colLabels={colLabels(hands.opp)} tone="good" caption="Fautes adverses (son côté)" />
        <Court heat={stats.opp.winnerZones} colLabels={colLabels(hands.opp)} tone="bad" caption="Gagnants adverses (son côté)" />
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
