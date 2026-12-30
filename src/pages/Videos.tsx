import { useCallback, useEffect, useState } from 'react';
import {
  deleteVideo,
  isVideoStorageAvailable,
  listVideos,
  requestPersistence,
  storageInfo,
} from '../data/videoStore';
import type { StorageInfo, VideoMeta } from '../data/videoStore';
import { formatSize, formatTime } from '../utils/videoUtils';
import type { Match } from '../domain/types';

interface Props {
  /** Match auquel on veut associer une vidéo existante. */
  match: Match;
  /** Vidéos déjà liées à un match (tous comptes) : elles ne sont pas proposées. */
  linked: Set<string>;
  onPick: (videoId: string) => void;
  onBack: () => void;
}

/**
 * Vidéos de l'appareil qui ne sont liées à aucun match (enregistrement interrompu, match supprimé avant
 * la correction…) : on peut les associer à ce match ou les supprimer pour libérer de la place.
 */
export function Videos({ match, linked, onPick, onBack }: Props) {
  const [videos, setVideos] = useState<VideoMeta[] | null>(null);
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const available = isVideoStorageAvailable();

  const reload = useCallback(async () => {
    try {
      setVideos((await listVideos()).filter((v) => !linked.has(v.id)));
      setInfo(await storageInfo());
    } catch {
      setError("Impossible de lire l'espace de stockage des vidéos.");
    }
  }, [linked]);

  useEffect(() => {
    if (available) void reload();
  }, [available, reload]);

  const remove = async (v: VideoMeta) => {
    if (!confirm(`Supprimer « ${v.name} » (${formatSize(v.size)}) ?`)) return;
    await deleteVideo(v.id);
    await reload();
  };

  return (
    <section>
      <button className="link" onClick={onBack}>← Retour au match</button>
      <h2>Vidéos disponibles</h2>
      <p className="muted small">
        Vidéos de cet appareil qui ne sont liées à aucun match. Choisis celle du match contre{' '}
        <strong>{match.opponent}</strong>, ou supprime celles dont tu n'as plus besoin.
      </p>

      {!available && <div className="banner bad">Le stockage de vidéos n'est pas disponible dans ce navigateur.</div>}
      {error && <div className="banner bad">{error}</div>}

      {info && info.quota > 0 && (
        <p className="muted small">
          Espace utilisé : {formatSize(info.usage)} sur {formatSize(info.quota)} disponibles.{' '}
          {info.persisted ? (
            'Stockage protégé contre le nettoyage automatique.'
          ) : (
            <button className="link" onClick={async () => { await requestPersistence(); await reload(); }}>
              Protéger contre le nettoyage automatique
            </button>
          )}
        </p>
      )}

      {videos && videos.length === 0 && <p className="muted">Aucune vidéo disponible.</p>}
      <ul className="match-list">
        {videos?.map((v) => (
          <li key={v.id} className="card match-item">
            <div className="match-open">
              <strong>{v.name}</strong>
              <span className="muted small">
                {formatSize(v.size)} · {v.durationS ? formatTime(v.durationS) : 'durée inconnue'}
                {v.complete ? '' : ' · incomplète'}
              </span>
            </div>
            <button className="btn primary" onClick={() => onPick(v.id)}>Associer</button>
            <button className="link danger" onClick={() => remove(v)}>Supprimer</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
