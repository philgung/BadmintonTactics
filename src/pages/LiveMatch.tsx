import { useState } from 'react';
import { nextServer } from '../analysis';
import { aimHint, HAND_LABELS } from '../hand';
import { OpponentCard } from '../components/OpponentCard';
import { RallyDetail } from '../components/RallyDetail';
import { PRESETS, rallyFromPreset } from '../presets';
import type { Preset } from '../presets';
import { computeScore, INTERVAL_POINTS, isInterval, newRallyId } from '../scoring';
import type { Match, Rally, Side } from '../types';

interface Props {
  match: Match;
  onChange: (m: Match) => void;
  onShowStats: () => void;
  onReview: () => void;
  /** Matchs précédents contre le même adversaire. */
  history: Match[];
}

/** score : points seuls ; express : un toucher par point ; detail : point puis détail. */
type Mode = 'score' | 'express' | 'detail';
const MODE_KEY = 'badminton-entry-mode';
const MODES: { value: Mode; label: string }[] = [
  { value: 'express', label: 'Express' },
  { value: 'detail', label: 'Détaillé' },
  { value: 'score', label: 'Score seul' },
];

function loadMode(): Mode {
  const v = localStorage.getItem(MODE_KEY);
  return v === 'score' || v === 'detail' || v === 'express' ? v : 'express';
}

export function LiveMatch({ match, onChange, onShowStats, onReview, history }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(loadMode);
  const score = computeScore(match.rallies);
  const current = score.sets[score.sets.length - 1];
  const editing = match.rallies.find((r) => r.id === editingId);
  const over = Boolean(score.winner);
  const hands = { me: match.myHand ?? 'right', opp: match.oppHand ?? 'right' } as const;
  const server = over ? undefined : nextServer(match.rallies, match.firstServer);

  const updateRally = (id: string, patch: Partial<Rally>) => {
    onChange({
      ...match,
      rallies: match.rallies.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  /** Ajoute un point ; `open` ouvre le panneau de détail dessus. */
  const push = (rally: Rally, open: boolean) => {
    if (over) return;
    const rallies = [...match.rallies, rally];
    const finished = Boolean(computeScore(rallies).winner);
    onChange({ ...match, rallies, finished });
    setEditingId(open && !finished ? rally.id : null);
    navigator.vibrate?.(15);
  };

  const addPoint = (winner: Side, open: boolean) =>
    push({ id: newRallyId(), set: score.currentSet, winner, at: Date.now() }, open);

  const addPreset = (winner: Side, preset: Preset) =>
    push(rallyFromPreset(score.currentSet, winner, preset), false);

  const undo = () => {
    if (!match.rallies.length) return;
    onChange({ ...match, rallies: match.rallies.slice(0, -1), finished: false });
    setEditingId(null);
  };

  const chooseMode = (m: Mode) => {
    setMode(m);
    localStorage.setItem(MODE_KEY, m);
    setEditingId(null);
  };

  const sideColumn = (side: Side) => {
    const name = side === 'me' ? match.me : match.opponent;
    return (
      <div className={`quick-col ${side}`}>
        {PRESETS.map((p) => (
          <button
            key={p.label.me}
            className={`btn quick ${side}`}
            disabled={over}
            onClick={() => addPreset(side, p)}
          >
            {p.label[side]}
          </button>
        ))}
        <button className={`btn quick other ${side}`} disabled={over} onClick={() => addPoint(side, true)}>
          +1 {name} · autre…
        </button>
      </div>
    );
  };

  return (
    <section className="live">
      <div className="scoreboard">
        <div className="player">
          <span className="name">{server === 'me' && <span className="serve" title="Au service">● </span>}{match.me}</span>
          <span className="sets">{score.setsWon.me}</span>
          <span className="points">{current.me}</span>
        </div>
        <div className="set-label">Set {score.currentSet}</div>
        <div className="player">
          <span className="name">{server === 'opp' && <span className="serve" title="Au service">● </span>}{match.opponent}</span>
          <span className="sets">{score.setsWon.opp}</span>
          <span className="points">{current.opp}</span>
        </div>
      </div>

      <p className="muted small center">
        {match.opponent} est {HAND_LABELS[hands.opp]} : {aimHint(hands.opp)}
      </p>
      <OpponentCard name={match.opponent} history={history} />

      {score.sets.length > 1 && (
        <p className="muted center">
          Sets : {score.sets.filter((s) => s.winner).map((s) => `${s.me}-${s.opp}`).join(' / ')}
        </p>
      )}

      {!over && isInterval(current) && (
        <div className="banner info">
          Pause à {INTERVAL_POINTS} : regarde les stats pour ajuster ta tactique.{' '}
          <button className="link" onClick={onShowStats}>Voir les stats</button>
        </div>
      )}

      {over && (
        <div className="banner good">
          Match terminé : {score.winner === 'me' ? 'victoire' : 'défaite'}.{' '}
          <button className="link" onClick={onReview}>Compléter les points</button>{' · '}
          <button className="link" onClick={onShowStats}>Voir l'analyse</button>
        </div>
      )}

      <div className="row-actions">
        <div className="seg" role="group" aria-label="Mode de saisie">
          {MODES.map((m) => (
            <button
              key={m.value}
              className={`seg-btn${mode === m.value ? ' on' : ''}`}
              onClick={() => chooseMode(m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <button className="btn ghost" onClick={onReview} disabled={!match.rallies.length}>Revoir</button>
        <button className="btn ghost" onClick={onShowStats}>Stats</button>
      </div>

      {editing && (
        <div className="detail card">
          <div className="detail-head">
            <strong>
              Détail du point ({editing.winner === 'me' ? 'pour toi' : "pour l'adversaire"})
            </strong>
            <button className="link" onClick={() => setEditingId(null)}>Fermer</button>
          </div>
          <RallyDetail
            rally={editing}
            hands={hands}
            onPatch={(patch) => updateRally(editing.id, patch)}
            onDone={() => setEditingId(null)}
          />
        </div>
      )}

      <div className={`point-bar ${mode}`}>
        {mode === 'express' ? sideColumn('me') : (
          <button className="btn big me" disabled={over} onClick={() => addPoint('me', mode === 'detail')}>
            +1 {match.me}
          </button>
        )}
        <button className="btn undo" onClick={undo} disabled={!match.rallies.length} aria-label="Annuler le dernier point">
          ↩
        </button>
        {mode === 'express' ? sideColumn('opp') : (
          <button className="btn big opp" disabled={over} onClick={() => addPoint('opp', mode === 'detail')}>
            +1 {match.opponent}
          </button>
        )}
      </div>
    </section>
  );
}
