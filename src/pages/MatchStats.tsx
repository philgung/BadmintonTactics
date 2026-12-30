import { average, findRuns, matchMetrics, pct, pressureStats, previousMatches, serviceStats } from '../domain/analysis';
import { Court } from '../components/Court';
import { firstServerOf, setsToWinOf } from '../domain/match';
import { doublesInsights, isDoubles, playerBreakdown } from '../domain/doubles';
import {
  decisivePoints,
  deepInsights,
  leadSwings,
  lengthStats,
  pointOrigins,
  reactions,
  setMargins,
  setPhases,
  shotReliability,
  SWING_POINTS,
} from '../domain/deepstats';
import { colLabels, HAND_LABELS, sideBreakdown } from '../domain/hand';
import { computeScore } from '../domain/scoring';
import { PlanProgress } from '../components/PlanProgress';
import { computeInsights, computeStats } from '../domain/stats';
import { LENGTH_LABELS, SHOT_LABELS } from '../domain/types';
import type { Hand, Match, ShotType } from '../domain/types';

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
  const setsToWin = setsToWinOf(match);
  const doubles = isDoubles(match);
  const allInsights = [
    ...computeInsights(stats, doubles ? null : hands),
    ...(doubles ? doublesInsights(match) : []),
    ...deepInsights(match.rallies, setsToWin),
  ];
  const players = doubles ? playerBreakdown(match) : [];
  const reliability = (() => {
    const me = shotReliability(stats.me);
    const opp = shotReliability(stats.opp);
    const shotsList = [...new Set([...me, ...opp].map((r) => r.shot))];
    return shotsList.map((shot) => ({ shot, me: me.find((r) => r.shot === shot), opp: opp.find((r) => r.shot === shot) }));
  })();
  const origins = pointOrigins(match.rallies);
  const decisive = decisivePoints(match.rallies, setsToWin);
  const phases = setPhases(match.rallies);
  const react = reactions(match.rallies);
  const swings = leadSwings(match.rallies);
  const margins = setMargins(match.rallies);
  const lengths = lengthStats(match.rallies);
  const reliabilityText = (r?: { rate: number; winners: number; errors: number }) =>
    r ? `${r.rate} % (${r.winners}/${r.winners + r.errors})` : '—';
  const share = (n: number, total: number) => (total ? ` (${Math.round((100 * n) / total)} %)` : '');
  const originTotal = (o: { winners: number; forced: number; unforced: number; unknown: number }) =>
    o.winners + o.forced + o.unforced + o.unknown;
  const breakdown = [
    { label: 'Mes gagnants', v: sideBreakdown(stats.me.winnerZones, hands.me) },
    { label: 'Mes fautes', v: sideBreakdown(stats.me.errorZones, hands.me) },
    { label: 'Gagnants adv.', v: sideBreakdown(stats.opp.winnerZones, hands.opp) },
    { label: 'Fautes adv.', v: sideBreakdown(stats.opp.errorZones, hands.opp) },
  ];
  const hasBreakdown = breakdown.some((b) => b.v.revers + b.v.centre + b.v.coupDroit > 0);
  const service = serviceStats(match.rallies, firstServerOf(match));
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
        {!doubles && (
          <label>
            Main de {match.opponent}
            <select value={hands.opp} onChange={(e) => onChange({ ...match, oppHand: e.target.value as Hand })}>
              <option value="right">{HAND_LABELS.right}</option>
              <option value="left">{HAND_LABELS.left}</option>
            </select>
          </label>
        )}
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

      {doubles && (
        <>
          <h3>Par joueur</h3>
          <table className="table">
            <thead>
              <tr><th>Joueur</th><th>Gagnants</th><th>Fautes dir.</th><th>Fautes prov.</th><th>Au service</th></tr>
            </thead>
            <tbody>
              {players.map((p) => (
                <tr key={`${p.side}${p.idx}`}>
                  <td>{p.name}</td>
                  <td>{p.winners}</td>
                  <td>{p.unforced}</td>
                  <td>{p.forced}</td>
                  <td>{p.servePlayed ? `${p.serveWon}/${p.servePlayed}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">
            Coups gagnants et fautes comptés quand le joueur du coup est renseigné (« Joueur du coup » en saisie Express,
            ou dans le détail d'un point). « Au service » : points gagnés par son équipe quand il sert.
          </p>
        </>
      )}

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

      <PlanProgress match={match} />

      <h3>Conseils tactiques</h3>
      <ul className="insights">
        {allInsights.map((i, k) => (
          <li key={k} className={`insight ${i.tone}`}>{i.text}</li>
        ))}
      </ul>

      <h3>Origine des points</h3>
      <table className="table">
        <thead>
          <tr><th></th><th>Mes points gagnés</th><th>Mes points perdus</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>Coups gagnants</td>
            <td>{origins.won.winners}{share(origins.won.winners, originTotal(origins.won))}</td>
            <td>{origins.lost.winners}{share(origins.lost.winners, originTotal(origins.lost))}</td>
          </tr>
          <tr>
            <td>Fautes provoquées</td>
            <td>{origins.won.forced}{share(origins.won.forced, originTotal(origins.won))}</td>
            <td>{origins.lost.forced}{share(origins.lost.forced, originTotal(origins.lost))}</td>
          </tr>
          <tr>
            <td>Fautes directes</td>
            <td>{origins.won.unforced}{share(origins.won.unforced, originTotal(origins.won))}</td>
            <td>{origins.lost.unforced}{share(origins.lost.unforced, originTotal(origins.lost))}</td>
          </tr>
          <tr>
            <td>Non détaillés</td>
            <td>{origins.won.unknown}</td>
            <td>{origins.lost.unknown}</td>
          </tr>
        </tbody>
      </table>
      <p className="muted small">
        Pour les points gagnés : coups gagnants et fautes de l'adversaire. Pour les points perdus : coups gagnants de
        l'adversaire et tes propres fautes.
      </p>

      <h3>Volants de set et de match</h3>
      {decisive.mySetPoints.played + decisive.oppSetPoints.played === 0 ? (
        <p className="muted small">Aucun volant de set dans ce match.</p>
      ) : (
        <table className="table">
          <thead>
            <tr><th></th><th>Jouées</th><th>Résultat</th></tr>
          </thead>
          <tbody>
            {decisive.mySetPoints.played > 0 && (
              <tr><td>Mes volants de set</td><td>{decisive.mySetPoints.played}</td><td>{rateText(decisive.mySetPoints)} convertis</td></tr>
            )}
            {decisive.oppSetPoints.played > 0 && (
              <tr><td>Volants de set adverses</td><td>{decisive.oppSetPoints.played}</td><td>{rateText(decisive.oppSetPoints)} sauvés</td></tr>
            )}
            {decisive.myMatchPoints.played > 0 && (
              <tr><td>Mes volants de match</td><td>{decisive.myMatchPoints.played}</td><td>{rateText(decisive.myMatchPoints)} convertis</td></tr>
            )}
            {decisive.oppMatchPoints.played > 0 && (
              <tr><td>Volants de match adverses</td><td>{decisive.oppMatchPoints.played}</td><td>{rateText(decisive.oppMatchPoints)} sauvés</td></tr>
            )}
          </tbody>
        </table>
      )}

      <h3>Dynamique du set</h3>
      <table className="table">
        <thead>
          <tr><th>Points gagnés…</th><th>Résultat</th></tr>
        </thead>
        <tbody>
          <tr><td>au début du set (5 premiers points)</td><td>{rateText(phases.start)}</td></tr>
          <tr><td>au milieu du set</td><td>{rateText(phases.middle)}</td></tr>
          <tr><td>en fin de set (dès 11 points)</td><td>{rateText(phases.end)}</td></tr>
          <tr><td>après un point gagné</td><td>{rateText(react.afterWin)}</td></tr>
          <tr><td>après un point perdu</td><td>{rateText(react.afterLoss)}</td></tr>
          <tr><td>après deux points perdus</td><td>{rateText(react.afterTwoLosses)}</td></tr>
        </tbody>
      </table>

      <h3>Remontées et écarts</h3>
      <div className="card">
        {margins.sets === 0 ? (
          <p className="muted small">Aucun set terminé pour l'instant.</p>
        ) : (
          <>
            <p>
              Sets gagnés après avoir été mené de {SWING_POINTS} points ou plus : <strong>{swings.comebacks}</strong>.
              Sets perdus après avoir mené de {SWING_POINTS} points ou plus : <strong>{swings.lostLeads}</strong>.
            </p>
            <p>
              Écart moyen : <strong>{margins.avgWon ?? '—'}</strong> points dans tes sets gagnés,{' '}
              <strong>{margins.avgLost ?? '—'}</strong> dans tes sets perdus.
            </p>
            <p>
              Sets serrés (2 points d'écart au plus) : <strong>{margins.close.won}</strong> gagné(s) sur{' '}
              <strong>{margins.close.played}</strong>.
            </p>
          </>
        )}
      </div>

      <h3>Durée de l'échange</h3>
      {lengths.recorded === 0 ? (
        <p className="muted small">
          Renseigne la durée des échanges (court, moyen, long) en saisissant les points pour voir où tu gagnes tes points.
        </p>
      ) : (
        <>
          <table className="table">
            <thead>
              <tr><th>Échange</th><th>Points</th><th>Gagnés par toi</th></tr>
            </thead>
            <tbody>
              {lengths.rows.map((row) => (
                <tr key={row.length}>
                  <td>{LENGTH_LABELS[row.length]}</td>
                  <td>{row.rate.played}</td>
                  <td>{rateText(row.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">{lengths.recorded} point(s) renseigné(s) sur {stats.total}.</p>
        </>
      )}

      {reliability.length > 0 && (
        <>
          <h3>Réussite par coup</h3>
          <table className="table">
            <thead>
              <tr><th>Coup</th><th>Toi</th><th>Adversaire</th></tr>
            </thead>
            <tbody>
              {reliability.map((r) => (
                <tr key={r.shot}>
                  <td>{SHOT_LABELS[r.shot]}</td>
                  <td>{reliabilityText(r.me)}</td>
                  <td>{reliabilityText(r.opp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">
            Gagnants ÷ (gagnants + fautes) sur les points terminés par ce coup, pour les coups vus au moins 2 fois.
          </p>
        </>
      )}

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
