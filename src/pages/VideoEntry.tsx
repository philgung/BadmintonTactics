import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { QuickColumn } from '../components/QuickColumn';
import { RallyDetail } from '../components/RallyDetail';
import { Scoreboard } from '../components/Scoreboard';
import { VideoPlayer } from '../components/VideoPlayer';
import { isIos } from '../platform';
import { useMatchEntry } from '../useMatchEntry';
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

/** Plein écran réel (et paysage verrouillé quand c'est possible). Indisponible sur iPhone : l'overlay le remplace. */
function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);
  const supported = typeof document !== 'undefined' && document.fullscreenEnabled && !isIos();

  useEffect(() => {
    const onChange = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggle = async () => {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (o: string) => Promise<void>;
    };
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await ref.current?.requestFullscreen();
        await orientation.lock?.('landscape').catch(() => {});
      }
    } catch {
      // plein écran refusé : la vidéo reste en pleine page
    }
  };

  return { supported, active, toggle };
}

/**
 * Lecture plein écran avec saisie : la vidéo remplit l'écran (portrait comme paysage) et les boutons flottent
 * dessus. Adversaire à gauche, joueur du compte à droite, score en haut, contrôles en bas.
 */
export function VideoEntry({ videoId, match, onChange, onBack }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ui, setUi] = useState(true);
  const fullscreen = useFullscreen(root);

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

  // Quitte le plein écran en sortant de l'écran.
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen();
    },
    [],
  );

  const remove = async () => {
    if (!confirm("Supprimer cette vidéo de l'appareil ? Les points saisis sont conservés.")) return;
    await deleteVideo(videoId);
    onBack();
  };

  const actions = (extra?: ReactNode) => (
    <div className="vf-actions">
      {extra}
      {fullscreen.supported && (
        <button className="vf-btn" onClick={fullscreen.toggle} aria-label="Plein écran">
          {fullscreen.active ? 'Quitter' : '⛶'}
        </button>
      )}
      <button className="vf-btn" onClick={() => setUi(false)} aria-label="Masquer les boutons">Masquer</button>
      <button className="vf-btn danger" onClick={remove} aria-label="Supprimer la vidéo">Supprimer</button>
    </div>
  );

  const restore = !ui && (
    <button className="vf-btn vf-show" onClick={() => setUi(true)}>Afficher les boutons</button>
  );

  if (error || !src) {
    return (
      <div className="vfull" ref={root}>
        <div className="vfull-msg">
          <p>{error ?? 'Chargement de la vidéo…'}</p>
          <button className="vf-btn" onClick={onBack}>← Retour</button>
        </div>
      </div>
    );
  }

  const player = (overlay: ReactNode) => (
    <div className="vfull" ref={root}>
      <VideoPlayer src={src} knownDuration={meta?.durationS || undefined} controlsVisible={ui}>
        {overlay}
        {restore}
      </VideoPlayer>
    </div>
  );

  if (!match) {
    return player(
      ui && (
        <div className="vf-top">
          <button className="vf-btn" onClick={onBack}>← Retour</button>
          <span className="vf-name">{meta?.name}</span>
          {actions()}
        </div>
      ),
    );
  }

  return (
    <EntryOverlay match={match} onChange={onChange} ui={ui} onBack={onBack} actions={actions} wrap={player} />
  );
}

interface OverlayProps {
  match: Match;
  onChange: (m: Match) => void;
  ui: boolean;
  onBack: () => void;
  actions: (extra?: ReactNode) => ReactNode;
  wrap: (overlay: ReactNode) => ReactNode;
}

/** Calques de saisie flottants (nécessite un match : le hook de saisie en dépend). */
function EntryOverlay({ match, onChange, ui, onBack, actions, wrap }: OverlayProps) {
  const entry = useMatchEntry(match, onChange);
  const hands = { me: match.myHand ?? 'right', opp: match.oppHand ?? 'right' } as const;

  return wrap(
    <>
      {ui && (
        <>
          <div className="vf-top">
            <button className="vf-btn" onClick={onBack}>← Retour</button>
            <Scoreboard match={match} score={entry.score} current={entry.current} server={entry.server} />
            {actions(
              <button className="vf-btn" onClick={entry.undo} disabled={!match.rallies.length} aria-label="Annuler le dernier point">
                ↩
              </button>,
            )}
          </div>

          <p className="rotate-hint">Tourne le téléphone en paysage pour agrandir la vidéo</p>

          <div className="vf-side vf-left">
            <p className="vf-title opp">{match.opponent}</p>
            <QuickColumn
              side="opp"
              name={match.opponent}
              disabled={entry.over}
              onPreset={(p) => entry.addPreset('opp', p)}
              onOther={() => entry.addPoint('opp', true)}
            />
          </div>

          <div className="vf-side vf-right">
            <p className="vf-title me">{match.me}</p>
            <QuickColumn
              side="me"
              name={match.me}
              disabled={entry.over}
              onPreset={(p) => entry.addPreset('me', p)}
              onOther={() => entry.addPoint('me', true)}
            />
          </div>

          {entry.over && (
            <p className="vf-over">
              Match terminé : {entry.score.winner === 'me' ? 'victoire' : 'défaite'}
            </p>
          )}
        </>
      )}

      {entry.editing && (
        <div className="vf-detail">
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
    </>,
  );
}
