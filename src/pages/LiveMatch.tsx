import { useState } from 'react';
import type { ReactNode } from 'react';
import { aimHint, HAND_LABELS } from '../domain/hand';
import { IconList, IconPlus, IconUndo, IconZap } from '../components/Icons';
import { OpponentCard } from '../components/OpponentCard';
import { PlanProgress } from '../components/PlanProgress';
import { QuickColumn } from '../components/QuickColumn';
import { RallyDetail } from '../components/RallyDetail';
import { Scoreboard } from '../components/Scoreboard';
import { isDoubles, playerName } from '../domain/doubles';
import { setsToWinOf } from '../domain/match';
import { computeScore, INTERVAL_POINTS, isInterval } from '../domain/scoring';
import { useMatchEntry } from '../hooks/useMatchEntry';
import { LENGTH_ORDER, LENGTH_SHORT } from '../domain/types';
import type { Match, SetsToWin } from '../domain/types';

interface Props {
  match: Match;
  onChange: (m: Match) => void;
  onShowStats: () => void;
  onReview: () => void;
  /** Filmer ce match (aucune vidéo liée). */
  onFilm: () => void;
  /** Associer une vidéo déjà présente sur l'appareil. */
  onPickVideo: () => void;
  /** Rejouer la vidéo du match pour saisir les points. */
  onPlayVideo: () => void;
  /** Analyser la vidéo sur l'appareil pour proposer les points. */
  onAnalyzeVideo: () => void;
  onDeleteVideo: () => void;
  /** Matchs précédents contre le même adversaire. */
  history: Match[];
}

/** score : points seuls ; express : un toucher par point ; detail : point puis détail. */
type Mode = 'score' | 'express' | 'detail';
const MODE_KEY = 'badminton-entry-mode';
const MODES: { value: Mode; label: string; icon: ReactNode }[] = [
  { value: 'express', label: 'Express', icon: <IconZap size={16} /> },
  { value: 'detail', label: 'Détaillé', icon: <IconList size={16} /> },
  { value: 'score', label: 'Score seul', icon: <IconPlus size={16} /> },
];

function loadMode(): Mode {
  const v = localStorage.getItem(MODE_KEY);
  return v === 'score' || v === 'detail' || v === 'express' ? v : 'express';
}

export function LiveMatch({
  match,
  onChange,
  onShowStats,
  onReview,
  onFilm,
  onPickVideo,
  onPlayVideo,
  onAnalyzeVideo,
  onDeleteVideo,
  history,
}: Props) {
  const entry = useMatchEntry(match, onChange);
  const { score, current, over, server, editing } = entry;
  const [mode, setMode] = useState<Mode>(loadMode);
  const hands = { me: match.myHand ?? 'right', opp: match.oppHand ?? 'right' } as const;
  const doubles = isDoubles(match);

  const setsToWin = setsToWinOf(match);
  // Passer à 1 set n'est possible que si aucun point n'a été joué au-delà du premier set.
  const canSwitchToOneSet = match.rallies.every((r) => r.set === 1);
  const chooseFormat = (value: SetsToWin) => {
    onChange({
      ...match,
      setsToWin: value,
      finished: Boolean(computeScore(match.rallies, value).winner),
    });
  };

  const chooseMode = (m: Mode) => {
    setMode(m);
    localStorage.setItem(MODE_KEY, m);
    entry.setEditingId(null);
  };

  return (
    <section className="live">
      <Scoreboard match={match} score={score} current={current} server={server} />

      {doubles && entry.serve && (
        <p className="serve-info">
          Service : <strong>{playerName(match, entry.serve.side, entry.serve.server)}</strong> (case{' '}
          {entry.serve.court === 'right' ? 'droite' : 'gauche'}) · reçoit :{' '}
          <strong>{playerName(match, entry.serve.side === 'me' ? 'opp' : 'me', entry.serve.receiver)}</strong>
        </p>
      )}

      {!doubles && (
        <p className="muted small center">
          {match.opponent} est {HAND_LABELS[hands.opp]} : {aimHint(hands.opp)}
        </p>
      )}
      <OpponentCard name={match.opponent} history={history} showHand={!doubles} />
      <PlanProgress match={match} />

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

      <label className="format">
        Format
        <select value={setsToWin} onChange={(e) => chooseFormat(Number(e.target.value) as SetsToWin)}>
          <option value={2}>2 sets gagnants</option>
          <option value={1} disabled={setsToWin === 2 && !canSwitchToOneSet}>1 set (entraînement)</option>
        </select>
      </label>

      <div className="row-actions">
        <div className="seg" role="group" aria-label="Mode de saisie">
          {MODES.map((m) => (
            <button
              key={m.value}
              className={`seg-btn${mode === m.value ? ' on' : ''}`}
              onClick={() => chooseMode(m.value)}
            >
              {m.icon}
              {m.label}
            </button>
          ))}
        </div>
        <button className="btn ghost" onClick={onReview} disabled={!match.rallies.length}>Revoir</button>
        <button className="btn ghost" onClick={onShowStats}>Stats</button>
      </div>

      <div className="row-actions">
        {match.videoId ? (
          <>
            <button className="btn ghost" onClick={onPlayVideo}>▶ Saisie sur vidéo</button>
            {match.discipline === 'simple' && (
              <button className="btn ghost" onClick={onAnalyzeVideo}>✨ Analyser la vidéo</button>
            )}
            <button className="btn ghost" onClick={onDeleteVideo}>Supprimer la vidéo</button>
          </>
        ) : (
          <>
            <button className="btn ghost" onClick={onFilm}>● Filmer ce match</button>
            <button className="btn ghost" onClick={onPickVideo}>Vidéo existante…</button>
          </>
        )}
      </div>

      {editing && (
        <div className="detail card">
          <div className="detail-head">
            <strong>
              Détail du point ({editing.winner === 'me' ? 'pour toi' : "pour l'adversaire"})
            </strong>
            <button className="link" onClick={() => entry.setEditingId(null)}>Fermer</button>
          </div>
          <RallyDetail
            rally={editing}
            hands={hands}
            players={match.players}
            onPatch={(patch) => entry.updateRally(editing.id, patch)}
            onDone={() => entry.setEditingId(null)}
          />
        </div>
      )}

      <div className={`point-bar ${mode}`}>
        <div className="len-row">
          <span>Échange du prochain point :</span>
          {LENGTH_ORDER.map((l) => (
            <button
              key={l}
              className={`chip small${entry.pendingLength === l ? ' on' : ''}`}
              onClick={() => entry.setPendingLength(entry.pendingLength === l ? undefined : l)}
            >
              {LENGTH_SHORT[l]}
            </button>
          ))}
        </div>
        {doubles && match.players && mode === 'express' && (
          <div className="len-row actor-row">
            <span>Joueur du coup :</span>
            {(['me', 'opp'] as const).map((side) => (
              <span key={side} className="actor-group">
                {([0, 1] as const).map((i) => (
                  <button
                    key={i}
                    className={`chip small ${side}${entry.actor[side] === i ? ' on' : ''}`}
                    onClick={() => entry.setActor((a) => ({ ...a, [side]: a[side] === i ? undefined : i }))}
                  >
                    {match.players![side][i]}
                  </button>
                ))}
              </span>
            ))}
          </div>
        )}
        {mode === 'express' ? (
          <QuickColumn
            side="me"
            name={match.me}
            disabled={over}
            onPreset={(p) => entry.addPreset('me', p)}
            onOther={() => entry.addPoint('me', true)}
          />
        ) : (
          <button className="btn big me" disabled={over} onClick={() => entry.addPoint('me', mode === 'detail')}>
            <IconPlus size={22} />
            <span>1 {match.me}</span>
          </button>
        )}
        <button className="btn undo" onClick={entry.undo} disabled={!match.rallies.length} aria-label="Annuler le dernier point" title="Annuler le dernier point">
          <IconUndo size={24} />
        </button>
        {mode === 'express' ? (
          <QuickColumn
            side="opp"
            name={match.opponent}
            disabled={over}
            onPreset={(p) => entry.addPreset('opp', p)}
            onOther={() => entry.addPoint('opp', true)}
          />
        ) : (
          <button className="btn big opp" disabled={over} onClick={() => entry.addPoint('opp', mode === 'detail')}>
            <IconPlus size={22} />
            <span>1 {match.opponent}</span>
          </button>
        )}
      </div>
    </section>
  );
}
