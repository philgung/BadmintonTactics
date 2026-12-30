import { LineChart } from './LineChart';
import type { Dashboard } from '../domain/dashboard';
import { SHOT_LABELS } from '../domain/types';

interface KpiProps {
  label: string;
  value: string;
  hint?: string;
  /** Évolution du dernier match ; `lowerIsBetter` inverse le sens (fautes). */
  delta?: number | null;
  lowerIsBetter?: boolean;
  unit?: string;
}

function Kpi({ label, value, hint, delta, lowerIsBetter, unit = '' }: KpiProps) {
  const good = delta === null || delta === undefined || delta === 0 ? null : lowerIsBetter ? delta < 0 : delta > 0;
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>
      <b className="kpi-value">{value}</b>
      {delta !== null && delta !== undefined && delta !== 0 ? (
        <span className={`kpi-delta ${good ? 'good' : 'bad'}`}>
          {delta > 0 ? '▲' : '▼'} {Math.abs(delta)}
          {unit} <i>vs moyenne</i>
        </span>
      ) : (
        hint && <span className="kpi-hint">{hint}</span>
      )}
    </div>
  );
}

const pctText = (v: number | null) => (v === null ? '—' : `${v} %`);
const numText = (v: number | null) => (v === null ? '—' : String(v));

const short = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

/** Tableau de bord du joueur du compte : forme, points gagnés, service, pression, points forts et faibles. */
export function DashboardView({ data, onProgress }: { data: Dashboard; onProgress: () => void }) {
  if (data.matches === 0) {
    return (
      <div className="card center">
        <p>Aucun match saisi pour l'instant.</p>
        <p className="muted small">Lance ton premier match : le tableau de bord se remplit au fil de tes points.</p>
      </div>
    );
  }

  return (
    <>
      <p className="muted small dash-title">
        Sur {data.matches === 1 ? 'ton dernier match' : `tes ${data.matches} derniers matchs`} · {data.points} points
      </p>

      <div className="card dash-form">
        <div>
          <span className="kpi-label">Bilan</span>
          <b className="kpi-value">
            {data.wins} V · {data.losses} D
          </b>
        </div>
        {data.form.length > 0 && (
          <div className="form-pills" aria-label="Derniers résultats, du plus récent au plus ancien">
            {data.form.map((r, i) => (
              <span key={i} className={`pill ${r === 'W' ? 'win' : 'loss'}`}>
                {r === 'W' ? 'V' : 'D'}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="kpi-grid">
        <Kpi label="Points gagnés" value={pctText(data.winRate)} delta={data.winRateDelta} unit=" pts" />
        <Kpi
          label="Quand je sers"
          value={pctText(data.serveMine)}
          hint={data.serveOpp !== null ? `${data.serveOpp} % sur son service` : undefined}
        />
        <Kpi
          label="Sous pression"
          value={pctText(data.pressure)}
          hint={data.pressurePlayed ? `${data.pressurePlayed} points en fin de set` : 'pas encore de fin de set serrée'}
        />
        <Kpi label="Coups gagnants / 100" value={numText(data.winnersPer100)} delta={data.winnersDelta} />
        <Kpi label="Fautes directes / 100" value={numText(data.unforcedPer100)} delta={data.unforcedDelta} lowerIsBetter />
        <div className="kpi">
          <span className="kpi-label">Coups clés</span>
          {data.bestShot || data.worstShot ? (
            <>
              {data.bestShot && (
                <span className="kpi-line good">
                  ✓ {SHOT_LABELS[data.bestShot.shot]} <i>({data.bestShot.count} gagnants)</i>
                </span>
              )}
              {data.worstShot && (
                <span className="kpi-line bad">
                  ✗ {SHOT_LABELS[data.worstShot.shot]} <i>({data.worstShot.count} fautes)</i>
                </span>
              )}
            </>
          ) : (
            <span className="kpi-hint">saisis le détail des points</span>
          )}
        </div>
      </div>

      {data.trend.length >= 2 && (
        <div className="card">
          <div className="detail-head">
            <strong>Points gagnés (%)</strong>
            <button className="link" onClick={onProgress}>Toute la progression</button>
          </div>
          <LineChart values={data.trend.map((m) => m.winRate)} labels={data.trend.map((m) => short(m.date))} unit="%" />
        </div>
      )}
    </>
  );
}
