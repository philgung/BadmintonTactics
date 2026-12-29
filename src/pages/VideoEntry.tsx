import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { QuickColumn } from '../components/QuickColumn';
import { RallyDetail } from '../components/RallyDetail';
import { Scoreboard } from '../components/Scoreboard';
import { useMatchEntry } from '../useMatchEntry';
import { VideoPlayer } from '../components/VideoPlayer';
import { deleteVideo, getVideoMeta, loadVideoBlob } from '../videoStore';
import type { VideoMeta } from '../videoStore';
import type { Match } from '../types';

interface Props {
  videoId: string;
  /** Match dans lequel saisir les points ; sans match, la vidéo est seulement lue. */
  match?: Match;
  onChange: (m: Match) => void;
  onBack: () => void;
}

/** Lecture d'une vidéo avec saisie des points à côté : adversaire à gauche, joueur du compte à droite. */
export function VideoEntry({ videoId, match, onChange, onBack }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    (async () => {
      try {
        const [m, blob] = await Promise.all([getVideoMeta(videoId), loadVideoBlob(videoId)]);
        if (cancelled) return;
        if (!m || !blob) {
          setError('Vidéo introuvable.');
          return;
        }
        url = URL.createObjectURL(blob);
        setMeta(m);
        setSrc(url);
      } catch {
        if (!cancelled) setError('Impossible de charger la vidéo.');
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [videoId]);

  const remove = async () => {
    if (!confirm('Supprimer cette vidéo de l\'appareil ? Les points saisis sont conservés.')) return;
    await deleteVideo(videoId);
    onBack();
  };

  const player = error ? (
    <div className="banner bad">{error}</div>
  ) : src ? (
    <VideoPlayer src={src} knownDuration={meta?.durationS || undefined} />
  ) : (
    <p className="muted center">Chargement de la vidéo…</p>
  );

  const bar = (extra?: ReactNode) => (
    <div className="ve-bar">
      <button className="link" onClick={onBack}>← Retour</button>
      {extra}
      <button className="link danger" onClick={remove}>Supprimer la vidéo</button>
    </div>
  );

  if (!match) {
    return (
      <div className="ve">
        {bar()}
        <div className="ve-player">{player}</div>
      </div>
    );
  }
  return <EntryLayout match={match} onChange={onChange} bar={bar} player={player} />;
}

interface LayoutProps {
  match: Match;
  onChange: (m: Match) => void;
  bar: (extra?: ReactNode) => ReactNode;
  player: ReactNode;
}

function EntryLayout({ match, onChange, bar, player }: LayoutProps) {
  const entry = useMatchEntry(match, onChange);
  const hands = { me: match.myHand ?? 'right', opp: match.oppHand ?? 'right' } as const;

  return (
    <div className="ve with-entry">
      {bar(
        <button className="link" onClick={entry.undo} disabled={!match.rallies.length}>
          ↩ Annuler le point
        </button>,
      )}

      <div className="ve-score">
        <Scoreboard match={match} score={entry.score} current={entry.current} server={entry.server} />
        {entry.over && (
          <div className="banner good">
            Match terminé : {entry.score.winner === 'me' ? 'victoire' : 'défaite'}.
          </div>
        )}
      </div>

      <div className="ve-opp">
        <p className="ve-side opp">{match.opponent}</p>
        <QuickColumn
          side="opp"
          name={match.opponent}
          disabled={entry.over}
          onPreset={(p) => entry.addPreset('opp', p)}
          onOther={() => entry.addPoint('opp', true)}
        />
      </div>

      <div className="ve-player">{player}</div>

      <div className="ve-me">
        <p className="ve-side me">{match.me}</p>
        <QuickColumn
          side="me"
          name={match.me}
          disabled={entry.over}
          onPreset={(p) => entry.addPreset('me', p)}
          onOther={() => entry.addPoint('me', true)}
        />
      </div>

      {entry.editing && (
        <div className="ve-detail detail card">
          <div className="detail-head">
            <strong>
              Détail du point ({entry.editing.winner === 'me' ? `pour ${match.me}` : `pour ${match.opponent}`})
            </strong>
            <button className="link" onClick={() => entry.setEditingId(null)}>Fermer</button>
          </div>
          <RallyDetail
            rally={entry.editing}
            hands={hands}
            onPatch={(patch) => entry.updateRally(entry.editing!.id, patch)}
            onDone={() => entry.setEditingId(null)}
          />
        </div>
      )}
    </div>
  );
}
