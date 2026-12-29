import { useCallback, useEffect, useState } from 'react';
import {
  deleteVideo,
  isVideoStorageAvailable,
  listVideos,
  requestPersistence,
  storageInfo,
} from '../videoStore';
import type { StorageInfo, VideoMeta } from '../videoStore';
import { formatSize, formatTime } from '../videoUtils';
import type { Match } from '../types';

interface Props {
  /** Match pour lequel on cherche une vidéo à rejouer (saisie sur vidéo). */
  forMatch?: Match;
  onRecord: () => void;
  onOpen: (videoId: string) => void;
}

/** Bibliothèque des vidéos de l'espace privé de l'app, indépendante des matchs et des comptes. */
export function Videos({ forMatch, onRecord, onOpen }: Props) {
  const [videos, setVideos] = useState<VideoMeta[] | null>(null);
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const available = isVideoStorageAvailable();

  const reload = useCallback(async () => {
    try {
      setVideos(await listVideos());
      setInfo(await storageInfo());
    } catch {
      setError("Impossible de lire l'espace de stockage des vidéos.");
    }
  }, []);

  useEffect(() => {
    if (available) void reload();
  }, [available, reload]);

  const remove = async (v: VideoMeta) => {
    if (!confirm(`Supprimer « ${v.name} » (${formatSize(v.size)}) ? Les points déjà saisis ne sont pas touchés.`)) return;
    await deleteVideo(v.id);
    await reload();
  };

  return (
    <section>
      <h2>Vidéos</h2>
      {forMatch && (
        <div className="banner info">
          Choisis la vidéo à rejouer pour saisir le match contre <strong>{forMatch.opponent}</strong>.
        </div>
      )}
      <p className="muted small">
        Les vidéos sont stockées dans l'espace privé de l'application, sur cet appareil. Elles ne sont liées à aucun
        match : supprime-les une fois la saisie terminée.
      </p>

      {!available && <div className="banner bad">Le stockage de vidéos n'est pas disponible dans ce navigateur.</div>}
      {error && <div className="banner bad">{error}</div>}

      <button className="btn primary full" onClick={onRecord} disabled={!available}>● Filmer un match</button>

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

      {videos && videos.length === 0 && <p className="muted">Aucune vidéo enregistrée.</p>}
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
            <button className="btn primary" onClick={() => onOpen(v.id)}>
              {forMatch ? 'Saisir' : 'Lire'}
            </button>
            <button className="link danger" onClick={() => remove(v)}>Supprimer</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
