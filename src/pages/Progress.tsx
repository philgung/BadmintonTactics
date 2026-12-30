import { useState } from 'react';
import { LineChart } from '../components/LineChart';
import { goalKey } from '../data/accounts';
import { metricsHistory } from '../domain/analysis';
import { byDiscipline, byFormat, byOppHand, contextBreakdown } from '../domain/deepstats';
import type { ContextRow } from '../domain/deepstats';
import type { Goal } from '../domain/analysis';
import { SHOT_LABELS } from '../domain/types';
import type { Match, ShotType } from '../domain/types';

const SHOTS = Object.keys(SHOT_LABELS) as ShotType[];

function loadGoal(accountId: string): Goal | null {
  try {
    const raw = localStorage.getItem(goalKey(accountId));
    return raw ? (JSON.parse(raw) as Goal) : null;
  } catch {
    return null;
  }
}

const short = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

export function Progress({ matches, accountId, accountName }: { matches: Match[]; accountId: string; accountName: string }) {
  const history = metricsHistory(matches);
  const labels = history.map((m) => short(m.date));
  const [goal, setGoal] = useState<Goal | null>(() => loadGoal(accountId));

  const saveGoal = (g: Goal | null) => {
    setGoal(g);
    if (g) localStorage.setItem(goalKey(accountId), JSON.stringify(g));
    else localStorage.removeItem(goalKey(accountId));
  };

  const goalValues = goal ? history.map((m) => m.myErrorsByShot[goal.shot] ?? 0) : [];
  const lastGoalValue = goalValues[goalValues.length - 1];

  return (
    <section>
      <h2>Progression de {accountName}</h2>
      <p className="muted small">
        {history.length} match(s) pris en compte (au moins 10 points saisis chacun).
      </p>

      <div className="card">
        <h3>Objectif</h3>
        <div className="goal-row">
          <label>
            Coup à travailler
            <select
              value={goal?.shot ?? ''}
              onChange={(e) =>
                saveGoal(e.target.value ? { shot: e.target.value as ShotType, max: goal?.max ?? 3 } : null)
              }
            >
              <option value="">Aucun objectif</option>
              {SHOTS.map((s) => (
                <option key={s} value={s}>{SHOT_LABELS[s]}</option>
              ))}
            </select>
          </label>
          {goal && (
            <label>
              Fautes max par match
              <input
                type="number"
                min={0}
                value={goal.max}
                onChange={(e) => saveGoal({ ...goal, max: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
          )}
        </div>
        {goal && history.length > 0 && (
          <>
            <p className={lastGoalValue <= goal.max ? 'ok' : 'warn-text'}>
              Dernier match : {lastGoalValue} faute(s) sur « {SHOT_LABELS[goal.shot]} »{' '}
              {lastGoalValue <= goal.max ? '— objectif tenu ✓' : `— objectif : ${goal.max} au plus`}
            </p>
            <LineChart values={goalValues} labels={labels} target={goal.max} />
          </>
        )}
      </div>

      <Chart title="Points gagnés (%)" values={history.map((m) => m.winRate)} labels={labels} unit="%" />
      <Chart title="Fautes directes pour 100 points" values={history.map((m) => m.unforcedPer100)} labels={labels} />
      <Chart title="Coups gagnants pour 100 points" values={history.map((m) => m.winnersPer100)} labels={labels} />
      <Chart title="Points gagnés quand je sers (%)" values={history.map((m) => m.serveWinRate)} labels={labels} unit="%" />

      <h3>Selon le contexte</h3>
      <ContextTable title="Format" rows={contextBreakdown(matches, byFormat)} />
      <ContextTable title="Main de l'adversaire" rows={contextBreakdown(matches, byOppHand)} />
      <ContextTable title="Discipline" rows={contextBreakdown(matches, byDiscipline)} />
    </section>
  );
}

function Chart(props: { title: string; values: (number | null)[]; labels: string[]; unit?: string }) {
  return (
    <div className="card">
      <h3>{props.title}</h3>
      <LineChart values={props.values} labels={props.labels} unit={props.unit} />
    </div>
  );
}

/** Cumul par contexte ; masqué tant qu'il n'y a pas au moins deux groupes à comparer. */
function ContextTable({ title, rows }: { title: string; rows: ContextRow[] }) {
  if (rows.length < 2) return null;
  return (
    <div className="card">
      <h3>{title}</h3>
      <table className="table">
        <thead>
          <tr>
            <th></th>
            <th>Matchs</th>
            <th>Points gagnés</th>
            <th>Gagnants /100</th>
            <th>Fautes dir. /100</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>{r.label}</td>
              <td>{r.matches}</td>
              <td>{r.winRate} %</td>
              <td>{r.winnersPer100}</td>
              <td>{r.unforcedPer100}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
