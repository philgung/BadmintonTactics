import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { firstServerOf, setsToWinOf } from '../domain/match';
import { computeScore } from '../domain/scoring';
import { analyzeVideo, frameAt } from '../vision/analyzer';
import type { AnalysisResult } from '../vision/analyzer';
import {
  CENTER_X,
  COURT_L,
  COURT_W,
  NET_Y,
  SHORT_SERVICE,
  SINGLES_X0,
  SINGLES_X1,
} from '../domain/court';
import type { Pt } from '../domain/court';
import { CORNER_NAMES, makeProjector, validCorners } from '../vision/geometry';
import { toRallies } from '../vision/importPoints';
import type { Edit } from '../vision/importPoints';
import { assignPoints, findPoses } from '../vision/rallies';
import type { Confidence } from '../vision/rallies';
import { LENGTH_SHORT } from '../domain/types';
import type { Match, Side } from '../domain/types';
import { formatTime } from '../utils/videoUtils';
import { getVideoMeta, loadVideoBlob } from '../data/videoStore';

interface Props {
  match: Match;
  videoId: string;
  onChange: (m: Match) => void;
  onBack: () => void;
}

type Step = 'setup' | 'calibrate' | 'running' | 'review';

const CAL_KEY = 'badminton-tactics:court-calibration';

function loadCalibration(): Pt[] | null {
  try {
    const raw = JSON.parse(localStorage.getItem(CAL_KEY) ?? 'null') as Pt[] | null;
    return raw && validCorners(raw) ? raw : null;
  } catch {
    return null;
  }
}

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  high: 'sûr',
  medium: 'probable',
  low: 'à vérifier',
  none: 'inconnu',
};

/**
 * Analyse de la vidéo sur l'appareil : la caméra est fixe derrière le terrain, on pointe les 4 coins, puis l'app
 * repère les services, le gagnant de chaque point (celui qui sert ensuite) et, avec le son, la durée des échanges.
 * Les points sont proposés, jamais imposés : on les relit avant de les importer.
 */
export function VideoAnalysis({ match, videoId, onChange, onBack }: Props) {
  const [step, setStep] = useState<Step>('setup');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [corners, setCorners] = useState<Pt[]>(() => loadCalibration() ?? []);
  const [meNear, setMeNear] = useState(true);
  const [rate, setRate] = useState(4);
  const [progress, setProgress] = useState({ value: 0, label: '' });
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [edits, setEdits] = useState<Record<number, Edit>>({});
  const abort = useRef<AbortController | null>(null);

  const setsToWin = setsToWinOf(match);
  const firstServer: Side = firstServerOf(match);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [meta, b] = await Promise.all([getVideoMeta(videoId), loadVideoBlob(videoId)]).catch(() => [null, null] as const);
      if (cancelled) return;
      if (!b) setError("La vidéo de ce match est introuvable sur cet appareil.");
      else {
        setBlob(b);
        setDuration(meta?.durationS ?? 0);
      }
    })();
    return () => {
      cancelled = true;
      abort.current?.abort();
    };
  }, [videoId]);

  const start = async () => {
    if (!blob) return;
    setError(null);
    setEdits({});
    setStep('running');
    setProgress({ value: 0, label: 'Préparation…' });
    const controller = new AbortController();
    abort.current = controller;
    const wake = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
    try {
      const r = await analyzeVideo(
        blob,
        corners,
        { rate, knownDuration: duration || undefined },
        (value, label) => setProgress({ value, label }),
        controller.signal,
      );
      setResult(r);
      setStep('review');
    } catch (e) {
      setStep('setup');
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setError(e instanceof Error ? e.message : "L'analyse a échoué.");
      }
    } finally {
      void wake?.release().catch(() => {});
    }
  };

  const poses = useMemo(() => (result ? findPoses(result.samples, result.hits, result.hasAudio) : []), [result]);
  const proposal = useMemo(
    () => assignPoints(poses, result?.hits ?? [], { firstServer, meNearAtStart: meNear, setsToWin }),
    [poses, result, firstServer, meNear, setsToWin],
  );
  const imported = useMemo(() => toRallies(proposal.points, edits, setsToWin), [proposal, edits, setsToWin]);
  const estimated = useMemo(() => computeScore(imported.rallies, setsToWin), [imported, setsToWin]);

  const doImport = () => {
    if (match.rallies.length && !confirm(`Les ${match.rallies.length} point(s) déjà saisis seront remplacés. Continuer ?`)) return;
    onChange({ ...match, rallies: imported.rallies, finished: Boolean(estimated.winner) });
    onBack();
  };

  const setEdit = (index: number, patch: Edit) =>
    setEdits((e) => ({ ...e, [index]: { ...e[index], ...patch } }));

  if (match.discipline !== 'simple') {
    return (
      <>
        <button className="link" onClick={onBack}>← Retour au match</button>
        <p className="banner warn">
          L'analyse de la vidéo suit deux joueurs : elle ne fonctionne pas pour le double. Utilise « Saisie sur vidéo » pour
          saisir les points.
        </p>
      </>
    );
  }

  if (error && !blob) {
    return (
      <>
        <button className="link" onClick={onBack}>← Retour au match</button>
        <p className="banner warn">{error}</p>
      </>
    );
  }

  if (step === 'calibrate' && blob) {
    return (
      <Calibration
        blob={blob}
        duration={duration}
        initial={corners}
        onCancel={() => setStep('setup')}
        onDone={(c) => {
          setCorners(c);
          localStorage.setItem(CAL_KEY, JSON.stringify(c));
          setStep('setup');
        }}
      />
    );
  }

  if (step === 'running') {
    return (
      <>
        <h2>Analyse en cours</h2>
        <div className="card">
          <p>{progress.label}</p>
          <div className="ana-bar"><div style={{ width: `${Math.round(progress.value * 100)}%` }} /></div>
          <p className="muted small">
            {Math.round(progress.value * 100)} %. Garde cet écran ouvert et le téléphone allumé : l'analyse s'arrête si
            l'app passe en arrière-plan.
          </p>
          <button className="btn ghost full" onClick={() => abort.current?.abort()}>Annuler</button>
        </div>
      </>
    );
  }

  if (step === 'review' && result) {
    const doubtful = proposal.points.filter((p) => p.confidence === 'low' && !edits[p.index]?.winner).length;
    return (
      <>
        <button className="link" onClick={() => setStep('setup')}>← Réglages</button>
        <h2>Points détectés</h2>
        {proposal.points.length === 0 ? (
          <div className="card">
            <p>Aucun service détecté.</p>
            <p className="muted small">
              Vérifie que la caméra est restée fixe, que les 4 coins sont bien placés sur les lignes extérieures et que les
              deux joueurs sont visibles en entier au moment du service. Un service est repéré quand les deux joueurs restent
              immobiles, en diagonale, pendant environ une seconde.
            </p>
            <button className="btn full" onClick={() => setStep('setup')}>Revenir aux réglages</button>
          </div>
        ) : (
          <>
            <div className="card">
              <p>
                <strong>{proposal.points.length}</strong> point(s) détecté(s), score estimé{' '}
                <strong>
                  {estimated.sets.filter((s) => s.me + s.opp > 0).map((s) => `${s.me}-${s.opp}`).join(' / ') || '0-0'}
                </strong>
                .
              </p>
              {doubtful > 0 && <p className="muted small">{doubtful} point(s) « à vérifier » : le gagnant est incertain.</p>}
              {!result.hasAudio && (
                <p className="muted small">Pas de son exploitable dans cette vidéo : la durée des échanges n'est pas renseignée.</p>
              )}
              {imported.unknown > 0 && (
                <p className="muted small">Le dernier point n'a pas de gagnant détecté : choisis-le, sinon il est ignoré.</p>
              )}
              {imported.ignored > 0 && <p className="muted small">{imported.ignored} point(s) après la fin du match sont ignorés.</p>}
              <button
                className="link"
                onClick={() => {
                  setMeNear((v) => !v);
                  setEdits({});
                }}
              >
                Inverser les côtés (je jouais à l'autre bout au début)
              </button>
            </div>

            <ul className="ana-list">
              <li className="ana-head">
                <span>#</span>
                <span>Début</span>
                <span className="ana-win"><b className="me">{match.me}</b><b className="opp">{match.opponent}</b></span>
                <span />
              </li>
              {proposal.points.map((p, i) => {
                const edit = edits[p.index];
                const winner = edit?.winner ?? p.winner;
                const skipped = edit?.skip;
                return (
                  <li key={p.index} className={skipped ? 'ana-row skipped' : 'ana-row'}>
                    <span>{i + 1}</span>
                    <span>{formatTime(p.start)}</span>
                    <span className="ana-win">
                      <button
                        className={winner === 'me' ? 'chip small on' : 'chip small'}
                        onClick={() => setEdit(p.index, { winner: 'me' })}
                        aria-label={`Point pour ${match.me}`}
                      >
                        ✓
                      </button>
                      <button
                        className={winner === 'opp' ? 'chip small on' : 'chip small'}
                        onClick={() => setEdit(p.index, { winner: 'opp' })}
                        aria-label={`Point pour ${match.opponent}`}
                      >
                        ✓
                      </button>
                    </span>
                    <span className="ana-meta">
                      <i className={`conf ${edit?.winner ? 'high' : p.confidence}`}>{edit?.winner ? 'corrigé' : CONFIDENCE_LABEL[p.confidence]}</i>
                      {p.length && <i className="muted"> · {LENGTH_SHORT[p.length]}</i>}
                      <button className="link danger" onClick={() => setEdit(p.index, { skip: !skipped })}>
                        {skipped ? 'Rétablir' : 'Retirer'}
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>

            <button className="btn primary full" onClick={doImport} disabled={imported.rallies.length === 0}>
              Importer {imported.rallies.length} point(s) dans le match
            </button>
            <p className="muted small">
              Les points importés ont leur gagnant et, avec le son, la durée de l'échange. Complète ensuite les coups et les
              fautes dans « Revoir le match ».
            </p>
          </>
        )}
      </>
    );
  }

  // Réglages
  const projector = makeProjector(corners);
  return (
    <>
      <button className="link" onClick={onBack}>← Retour au match</button>
      <h2>Analyse de la vidéo</h2>
      <p className="muted small">
        Tout est calculé sur ton téléphone : la vidéo n'en sort pas. L'analyse propose les points, tu les relis avant de les
        importer.
      </p>
      {error && <p className="banner warn">{error}</p>}

      <div className="card">
        <h3>1. Terrain</h3>
        <p className="muted small">
          Pose le téléphone sur un trépied, derrière le terrain, sans le bouger. Il faut pointer les 4 coins extérieurs du
          terrain sur une image de la vidéo.
        </p>
        <button className="btn full" disabled={!blob} onClick={() => setStep('calibrate')}>
          {projector ? 'Refaire la calibration' : 'Pointer les 4 coins du terrain'}
        </button>
        {projector && <p className="small">Calibration enregistrée (réutilisée pour tes prochaines vidéos).</p>}
      </div>

      <div className="card">
        <h3>2. Côté de départ</h3>
        <label>
          Au premier point, je suis…
          <select value={meNear ? 'near' : 'far'} onChange={(e) => setMeNear(e.target.value === 'near')}>
            <option value="near">côté caméra (le plus proche)</option>
            <option value="far">à l'autre bout (le plus loin)</option>
          </select>
        </label>
        <p className="muted small">
          Le premier service est celui de {firstServer === 'me' ? match.me : match.opponent}. Les côtés sont inversés après
          chaque set, et à 8 points dans le set décisif.
        </p>
      </div>

      <div className="card">
        <h3>3. Vitesse</h3>
        <label>
          Vitesse d'analyse
          <select value={rate} onChange={(e) => setRate(Number(e.target.value))}>
            <option value={4}>Rapide (×4)</option>
            <option value={2}>Précise (×2, deux fois plus longue)</option>
          </select>
        </label>
        {duration > 0 && (
          <p className="muted small">
            Durée estimée : environ {Math.max(1, Math.round(duration / rate / 60))} min pour une vidéo de {Math.round(duration / 60)} min.
          </p>
        )}
      </div>

      <button className="btn primary full" disabled={!blob || !projector} onClick={start}>
        Lancer l'analyse
      </button>
      {!projector && <p className="muted small">Pointe d'abord les 4 coins du terrain.</p>}
    </>
  );
}

interface CalibrationProps {
  blob: Blob;
  duration: number;
  initial: Pt[];
  onCancel: () => void;
  onDone: (corners: Pt[]) => void;
}

/** Pointage des 4 coins du terrain sur une image de la vidéo, avec les lignes déduites pour vérifier. */
function Calibration({ blob, duration, initial, onCancel, onDone }: CalibrationProps) {
  const visible = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLCanvasElement | null>(null);
  const request = useRef(0);
  const [points, setPoints] = useState<Pt[]>(initial.length === 4 ? initial : []);
  const [time, setTime] = useState(Math.min(1, duration || 1));
  const [frame, setFrame] = useState(0);

  const load = async (t: number) => {
    const id = ++request.current;
    try {
      const { canvas } = await frameAt(blob, t);
      if (id !== request.current) return;
      base.current = canvas;
      setFrame((f) => f + 1);
    } catch {
      // image indisponible : on garde la précédente
    }
  };

  useEffect(() => {
    void load(time);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const target = visible.current;
    const src = base.current;
    if (!target || !src) return;
    target.width = src.width;
    target.height = src.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(src, 0, 0);
    const px = (p: Pt) => ({ x: p.x * target.width, y: p.y * target.height });

    const projector = points.length === 4 ? makeProjector(points) : null;
    if (projector) {
      const line = (a: Pt, b: Pt, width = 2) => {
        const p = px(projector.toImage(a));
        const q = px(projector.toImage(b));
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      };
      ctx.strokeStyle = '#4ade80';
      line({ x: 0, y: 0 }, { x: COURT_W, y: 0 });
      line({ x: COURT_W, y: 0 }, { x: COURT_W, y: COURT_L });
      line({ x: COURT_W, y: COURT_L }, { x: 0, y: COURT_L });
      line({ x: 0, y: COURT_L }, { x: 0, y: 0 });
      line({ x: SINGLES_X0, y: 0 }, { x: SINGLES_X0, y: COURT_L }, 1);
      line({ x: SINGLES_X1, y: 0 }, { x: SINGLES_X1, y: COURT_L }, 1);
      line({ x: SINGLES_X0, y: NET_Y - SHORT_SERVICE }, { x: SINGLES_X1, y: NET_Y - SHORT_SERVICE }, 1);
      line({ x: SINGLES_X0, y: NET_Y + SHORT_SERVICE }, { x: SINGLES_X1, y: NET_Y + SHORT_SERVICE }, 1);
      line({ x: CENTER_X, y: 0 }, { x: CENTER_X, y: NET_Y - SHORT_SERVICE }, 1);
      line({ x: CENTER_X, y: NET_Y + SHORT_SERVICE }, { x: CENTER_X, y: COURT_L }, 1);
      ctx.strokeStyle = '#fbbf24';
      line({ x: 0, y: NET_Y }, { x: COURT_W, y: NET_Y }, 3);
    }
    ctx.font = `bold ${Math.round(target.width / 28)}px sans-serif`;
    points.forEach((p, i) => {
      const { x, y } = px(p);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(x, y, target.width / 90, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(String(i + 1), x + 8, y - 8);
    });
  }, [points, frame]);

  const tap = (e: MouseEvent<HTMLCanvasElement>) => {
    if (points.length >= 4) return;
    const r = e.currentTarget.getBoundingClientRect();
    setPoints((p) => [...p, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }]);
  };

  const complete = points.length === 4;
  const valid = complete && validCorners(points);

  return (
    <>
      <button className="link" onClick={onCancel}>← Réglages</button>
      <h2>Calibration du terrain</h2>
      <p>
        {complete
          ? valid
            ? 'Vérifie que les lignes vertes suivent bien celles du terrain.'
            : "Ces points ne forment pas un terrain vu de derrière : recommence dans l'ordre indiqué."
          : `Touche le ${CORNER_NAMES[points.length]} (${points.length + 1}/4).`}
      </p>
      <canvas ref={visible} className="ana-canvas" onClick={tap} />
      {duration > 0 && (
        <label className="small muted">
          Image de la vidéo : {formatTime(time)}
          <input
            type="range"
            min={0}
            max={Math.floor(duration)}
            value={time}
            onChange={(e) => setTime(Number(e.target.value))}
            onPointerUp={() => void load(time)}
            onKeyUp={() => void load(time)}
          />
        </label>
      )}
      <p className="muted small">
        Pointe les coins extérieurs du terrain de double (lignes de fond et couloirs de double), dans l'ordre : proche gauche,
        proche droit, lointain droit, lointain gauche. Choisis une image où le terrain est vide et bien visible.
      </p>
      <div className="row-actions">
        <button className="btn ghost" onClick={() => setPoints([])}>Recommencer</button>
        <button className="btn ghost" onClick={() => setPoints((p) => p.slice(0, -1))} disabled={!points.length}>
          Annuler le dernier
        </button>
        <button className="btn primary" disabled={!valid} onClick={() => onDone(points)}>Valider</button>
      </div>
    </>
  );
}
