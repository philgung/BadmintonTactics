import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import {
  IconArrowLeft,
  IconEye,
  IconEyeOff,
  IconFullscreen,
  IconFullscreenExit,
  IconTrash,
  IconUndo,
} from '../components/Icons';
import { QuickColumn } from '../components/QuickColumn';
import { RallyDetail } from '../components/RallyDetail';
import { Scoreboard } from '../components/Scoreboard';
import { VideoPlayer } from '../components/VideoPlayer';
import { isIos } from '../utils/platform';
import { useMatchEntry } from '../hooks/useMatchEntry';
import { deleteVideo, getVideoMeta, loadVideoBlob } from '../data/videoStore';
import type { VideoMeta } from '../data/videoStore';
import type { Match } from '../domain/types';

interface Props {
  /** Match dont on rejoue la vidéo (match.videoId) : les points y sont saisis. */
  match: Match;
  videoId: string;
  onChange: (m: Match) => void;
  onBack: () => void;
  /** La vidéo a été supprimée (ou est introuvable) : le lien avec le match doit être retiré. */
  onDeleted: () => void;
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
export function VideoEntry({ match, videoId, onChange, onBack, onDeleted }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [missing, setMissing] = useState(false);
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
          setMissing(true);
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
    if (!confirm('Supprimer la vidéo de ce match ? Les points saisis sont conservés.')) return;
    await deleteVideo(videoId);
    onDeleted();
  };

  if (missing || error || !src) {
    return (
      <div className="vfull" ref={root}>
        <div className="vfull-msg">
          <p>{missing ? "La vidéo de ce match n'existe plus sur cet appareil." : (error ?? 'Chargement de la vidéo…')}</p>
          <button className="vf-btn" onClick={onBack}>← Retour au match</button>
          {missing && (
            <button className="vf-btn" onClick={onDeleted}>Retirer le lien avec la vidéo</button>
          )}
        </div>
      </div>
    );
  }

  return (
    <EntryOverlay
      match={match}
      onChange={onChange}
      ui={ui}
      setUi={setUi}
      onBack={onBack}
      onRemove={remove}
      fullscreen={fullscreen}
      root={root}
      src={src}
      duration={meta?.durationS || undefined}
    />
  );
}

interface OverlayProps {
  match: Match;
  onChange: (m: Match) => void;
  ui: boolean;
  setUi: (v: boolean) => void;
  onBack: () => void;
  onRemove: () => void;
  fullscreen: ReturnType<typeof useFullscreen>;
  root: RefObject<HTMLDivElement | null>;
  src: string;
  duration?: number;
}

/** Vidéo et calques de saisie flottants. */
function EntryOverlay({ match, onChange, ui, setUi, onBack, onRemove, fullscreen, root, src, duration }: OverlayProps) {
  const entry = useMatchEntry(match, onChange);
  const hands = { me: match.myHand ?? 'right', opp: match.oppHand ?? 'right' } as const;

  const actions = (extra?: ReactNode) => (
    <div className="vf-actions">
      {extra}
      {fullscreen.supported && (
        <button
          className="vf-btn icon"
          onClick={fullscreen.toggle}
          aria-label={fullscreen.active ? 'Quitter le plein écran' : 'Plein écran'}
          title={fullscreen.active ? 'Quitter le plein écran' : 'Plein écran'}
        >
          {fullscreen.active ? <IconFullscreenExit size={20} /> : <IconFullscreen size={20} />}
        </button>
      )}
      <button className="vf-btn icon" onClick={() => setUi(false)} aria-label="Masquer les boutons" title="Masquer les boutons">
        <IconEyeOff size={20} />
      </button>
      <button className="vf-btn icon danger" onClick={onRemove} aria-label="Supprimer la vidéo" title="Supprimer la vidéo">
        <IconTrash size={20} />
      </button>
    </div>
  );

  return (
    <div className="vfull" ref={root}>
      <VideoPlayer src={src} knownDuration={duration} controlsVisible={ui}>
        {ui && (
          <>
            <div className="vf-top">
              <button className="vf-btn icon" onClick={onBack} aria-label="Retour au match" title="Retour au match">
                <IconArrowLeft size={20} />
              </button>
              <Scoreboard match={match} score={entry.score} current={entry.current} server={entry.server} />
              {actions(
                <button
                  className="vf-btn icon"
                  onClick={entry.undo}
                  disabled={!match.rallies.length}
                  aria-label="Annuler le dernier point"
                  title="Annuler le dernier point"
                >
                  <IconUndo size={20} />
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

        {!ui && (
          <button className="vf-btn icon vf-show" onClick={() => setUi(true)} aria-label="Afficher les boutons" title="Afficher les boutons">
            <IconEye size={22} />
          </button>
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
              players={match.players}
              onPatch={(patch) => entry.updateRally(entry.editing!.id, patch)}
              onDone={() => entry.setEditingId(null)}
            />
          </div>
        )}
      </VideoPlayer>
    </div>
  );
}
