import { useState } from 'react';
import { Court } from '../components/Court';
import { computeScore, isInterval, newRallyId } from '../scoring';
import { lastHitterFor } from '../stats';
import { SHOT_LABELS } from '../types';
import type { Match, Outcome, Rally, ShotType, Side } from '../types';

interface Props {
  match: Match;
  onChange: (m: Match) => void;
  onShowStats: () => void;
}

const SHOTS = Object.keys(SHOT_LABELS) as ShotType[];
const QUICK_KEY = 'badminton-quick-entry';

function outcomeChoices(winner: Side): { value: Outcome; label: string }[] {
  return winner === 'me'
    ? [
        { value: 'gagnant', label: 'Mon coup gagnant' },
        { value: 'faute-provoquee', label: 'Faute provoquée (adv.)' },
        { value: 'faute-directe', label: 'Faute directe (adv.)' },
      ]
    : [
        { value: 'gagnant', label: 'Coup gagnant adverse' },
        { value: 'faute-provoquee', label: 'Ma faute provoquée' },
        { value: 'faute-directe', label: 'Ma faute directe' },
      ];
}

export function LiveMatch({ match, onChange, onShowStats }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [quick, setQuick] = useState(() => localStorage.getItem(QUICK_KEY) === '1');
  const score = computeScore(match.rallies);
  const current = score.sets[score.sets.length - 1];
  const editing = match.rallies.find((r) => r.id === editingId);

  const updateRally = (id: string, patch: Partial<Rally>) => {
    onChange({
      ...match,
      rallies: match.rallies.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const addPoint = (winner: Side) => {
    if (score.winner) return;
    const rally: Rally = { id: newRallyId(), set: score.currentSet, winner, at: Date.now() };
    const rallies = [...match.rallies, rally];
    const finished = Boolean(computeScore(rallies).winner);
    onChange({ ...match, rallies, finished });
    setEditingId(quick || finished ? null : rally.id);
    navigator.vibrate?.(15);
  };

  const toggleQuick = (value: boolean) => {
    setQuick(value);
    localStorage.setItem(QUICK_KEY, value ? '1' : '0');
    if (value) setEditingId(null);
  };

  const undo = () => {
    if (!match.rallies.length) return;
    onChange({ ...match, rallies: match.rallies.slice(0, -1), finished: false });
    setEditingId(null);
  };

  const hitter = editing?.outcome ? lastHitterFor(editing.winner, editing.outcome) : undefined;

  return (
    <section className="live">
      <div className="scoreboard">
        <div className="player">
          <span className="name">{match.me}</span>
          <span className="sets">{score.setsWon.me}</span>
          <span className="points">{current.me}</span>
        </div>
        <div className="set-label">Set {score.currentSet}</div>
        <div className="player">
          <span className="name">{match.opponent}</span>
          <span className="sets">{score.setsWon.opp}</span>
          <span className="points">{current.opp}</span>
        </div>
      </div>

      {score.sets.length > 1 && (
        <p className="muted center">
          Sets : {score.sets.filter((s) => s.winner).map((s) => `${s.me}-${s.opp}`).join(' / ')}
        </p>
      )}

      {!score.winner && isInterval(current) && (
        <div className="banner info">
          Pause à 8 : regarde les stats pour ajuster ta tactique.{' '}
          <button className="link" onClick={onShowStats}>Voir les stats</button>
        </div>
      )}

      {score.winner ? (
        <div className="banner good">
          Match terminé : {score.winner === 'me' ? 'victoire' : 'défaite'}.{' '}
          <button className="link" onClick={onShowStats}>Voir l'analyse</button>
        </div>
      ) : null}

      <div className="row-actions">
        <label className="toggle">
          <input type="checkbox" checked={quick} onChange={(e) => toggleQuick(e.target.checked)} />
          Saisie rapide (score seul)
        </label>
        <button className="btn ghost" onClick={onShowStats}>Stats</button>
      </div>

      {editing && (
        <div className="detail card">
          <div className="detail-head">
            <strong>
              Détail du point ({editing.winner === 'me' ? 'pour toi' : 'pour l\'adversaire'})
            </strong>
            <button className="link" onClick={() => setEditingId(null)}>Fermer</button>
          </div>

          <p className="label">Comment s'est fini le point ?</p>
          <div className="chips">
            {outcomeChoices(editing.winner).map((o) => (
              <button
                key={o.value}
                className={`chip${editing.outcome === o.value ? ' on' : ''}`}
                onClick={() =>
                  updateRally(editing.id, { outcome: o.value, lastHitter: lastHitterFor(editing.winner, o.value) })
                }
              >
                {o.label}
              </button>
            ))}
          </div>

          {editing.outcome && (
            <>
              <p className="label">Dernier coup joué ({hitter === 'me' ? 'par toi' : "par l'adversaire"})</p>
              <div className="chips">
                {SHOTS.map((s) => (
                  <button
                    key={s}
                    className={`chip${editing.shot === s ? ' on' : ''}`}
                    onClick={() => updateRally(editing.id, { shot: s })}
                  >
                    {SHOT_LABELS[s]}
                  </button>
                ))}
              </div>

              <p className="label">
                D'où est parti ce coup ? (demi-terrain {hitter === 'me' ? 'de toi' : "de l'adversaire"}, vu par lui)
              </p>
              <Court
                selected={editing.zone}
                onSelect={(zone) => {
                  updateRally(editing.id, { zone });
                  setEditingId(null);
                }}
              />
            </>
          )}
        </div>
      )}

      <div className="point-bar">
        <button className="btn big me" disabled={Boolean(score.winner)} onClick={() => addPoint('me')}>
          +1 {match.me}
        </button>
        <button className="btn undo" onClick={undo} disabled={!match.rallies.length} aria-label="Annuler le dernier point">
          ↩
        </button>
        <button className="btn big opp" disabled={Boolean(score.winner)} onClick={() => addPoint('opp')}>
          +1 {match.opponent}
        </button>
      </div>
    </section>
  );
}
