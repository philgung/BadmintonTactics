import { useEffect, useRef, useState } from 'react';
import {
  appendChunk,
  createVideo,
  deleteVideo,
  finishVideo,
  isVideoStorageAvailable,
  requestPersistence,
  storageInfo,
} from '../videoStore';
import {
  AUDIO_BITRATE,
  audioMbPerMinute,
  formatSize,
  formatTime,
  mbPerMinute,
  pickMimeType,
  QUALITIES,
} from '../videoUtils';

const AUDIO_KEY = 'badminton-record-audio';

type Phase = 'preview' | 'recording' | 'saving' | 'saved';
type Facing = 'environment' | 'user';

const MIN_FREE_BYTES = 500e6;

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError') return "L'accès à la caméra a été refusé. Autorise-le dans les réglages du navigateur.";
  if (name === 'NotFoundError') return 'Aucune caméra trouvée.';
  if (name === 'NotReadableError') return 'La caméra est utilisée par une autre application.';
  return "Impossible d'ouvrir la caméra.";
}

/** Filme un match directement dans l'espace privé de l'app, écrit au fur et à mesure. */
interface RecorderProps {
  /** Nom donné à la vidéo, par exemple « Match contre Paul ». */
  title: string;
  onDone: () => void;
  /** Appelé quand la vidéo est enregistrée : elle est alors liée au match. */
  onSaved: (videoId: string) => void;
}

export function Recorder({ title, onDone, onSaved }: RecorderProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const startedAt = useRef(0);
  const [quality, setQuality] = useState(QUALITIES[0].id);
  const [facing, setFacing] = useState<Facing>('environment');
  // Sans son par défaut : un peu moins de place, et aucune demande d'accès au micro.
  const [audio, setAudio] = useState(() => localStorage.getItem(AUDIO_KEY) === '1');
  const [phase, setPhase] = useState<Phase>('preview');
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [written, setWritten] = useState(0);

  const supported =
    isVideoStorageAvailable() && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
  const secure = window.isSecureContext;
  const q = QUALITIES.find((x) => x.id === quality) ?? QUALITIES[0];

  // Ouvre la caméra (aperçu). Elle est refermée au changement de réglage ou en quittant l'écran.
  useEffect(() => {
    if (!supported || !secure) return;
    let cancelled = false;
    const video = { facingMode: facing, width: { ideal: q.width }, height: { ideal: q.height }, frameRate: { ideal: 30 } };
    const open = audio
      ? navigator.mediaDevices
          .getUserMedia({ video, audio: true })
          .catch(() => navigator.mediaDevices.getUserMedia({ video })) // micro refusé : on filme sans le son
      : navigator.mediaDevices.getUserMedia({ video });
    open
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const preview = videoRef.current;
        if (preview) {
          preview.srcObject = stream;
          preview.muted = true; // requis par iOS pour lancer l'aperçu sans interaction
          void preview.play().catch(() => {});
        }
        setError(null);
      })
      .catch((e) => !cancelled && setError(cameraError(e)));
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [supported, secure, facing, audio, q.width, q.height]);

  useEffect(() => {
    if (phase !== 'recording') return;
    const id = setInterval(() => setElapsed((Date.now() - startedAt.current) / 1000), 500);
    return () => clearInterval(id);
  }, [phase]);

  const releaseWake = () => {
    wakeRef.current?.release().catch(() => {});
    wakeRef.current = null;
  };
  useEffect(() => releaseWake, []);

  const start = async () => {
    const stream = streamRef.current;
    if (!stream) return;
    setError(null);
    try {
      const info = await storageInfo();
      if (info.quota && info.quota - info.usage < MIN_FREE_BYTES) {
        setError(`Espace de stockage insuffisant (il reste ${formatSize(info.quota - info.usage)}). Supprime des vidéos.`);
        return;
      }
      await requestPersistence();

      const hasAudio = stream.getAudioTracks().length > 0;
      const mimeType = pickMimeType((t) => MediaRecorder.isTypeSupported(t), hasAudio);
      const rec = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: q.bitrate,
        ...(hasAudio ? { audioBitsPerSecond: AUDIO_BITRATE } : {}),
      });
      const label = new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
      let meta = await createVideo(`${title} – ${label}`, rec.mimeType || mimeType || 'video/webm');
      let chain: Promise<void> = Promise.resolve();
      let failed = false;

      // Chaque morceau est écrit dans l'ordre, au fur et à mesure.
      rec.ondataavailable = (e) => {
        if (!e.data.size) return;
        chain = chain.then(async () => {
          if (failed) return;
          try {
            meta = await appendChunk(meta, e.data);
            setWritten(meta.size);
          } catch {
            failed = true;
            setError("Écriture impossible (stockage plein ?). L'enregistrement est arrêté, le début est conservé.");
            if (rec.state !== 'inactive') rec.stop();
          }
        });
      };
      rec.onerror = () => setError("L'enregistrement a rencontré une erreur. Le début de la vidéo est conservé.");
      rec.onstop = () => {
        releaseWake();
        const duration = (Date.now() - startedAt.current) / 1000;
        chain = chain.then(async () => {
          meta = await finishVideo(meta, duration).catch(() => meta);
          if (meta.chunks === 0) {
            await deleteVideo(meta.id).catch(() => {}); // rien d'enregistré : inutile de la garder
          } else {
            onSaved(meta.id);
          }
          setPhase('saved');
        });
      };

      startedAt.current = Date.now();
      setElapsed(0);
      setWritten(0);
      rec.start(2000);
      recRef.current = rec;
      setPhase('recording');
      wakeRef.current = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
    } catch {
      setError("Impossible de démarrer l'enregistrement.");
    }
  };

  const stop = () => {
    setPhase('saving');
    recRef.current?.stop();
  };

  const idle = phase === 'preview';

  return (
    <section className="recorder">
      <button className="link" onClick={onDone}>← Retour au match</button>
      <h2>Filmer un match</h2>

      {!supported && (
        <div className="banner bad">Ce navigateur ne permet pas de filmer dans l'application.</div>
      )}
      {supported && !secure && (
        <div className="banner bad">
          La caméra n'est accessible qu'en HTTPS (ou sur localhost). Ouvre l'application depuis son adresse en https.
        </div>
      )}
      {error && <div className="banner bad">{error}</div>}

      <video ref={videoRef} className="video preview" autoPlay muted playsInline />

      {phase === 'recording' && (
        <p className="rec">
          <span className="rec-dot">●</span> {formatTime(elapsed)} · {formatSize(written)} enregistrés
        </p>
      )}
      {phase === 'saving' && <p className="muted center">Enregistrement en cours de finalisation…</p>}
      {phase === 'saved' && (
        <div className="banner good">
          Vidéo enregistrée et liée à ce match ({formatTime(elapsed)}).{' '}
          <button className="link" onClick={onDone}>Retour au match</button>
        </div>
      )}

      <div className="goal-row">
        <label>
          Qualité
          <select value={quality} onChange={(e) => setQuality(e.target.value)} disabled={!idle}>
            {QUALITIES.map((x) => (
              <option key={x.id} value={x.id}>{x.label}</option>
            ))}
          </select>
        </label>
        <label>
          Caméra
          <select value={facing} onChange={(e) => setFacing(e.target.value as Facing)} disabled={!idle}>
            <option value="environment">Arrière</option>
            <option value="user">Avant</option>
          </select>
        </label>
      </div>
      <label className="format">
        <input
          type="checkbox"
          checked={audio}
          disabled={!idle}
          onChange={(e) => {
            setAudio(e.target.checked);
            localStorage.setItem(AUDIO_KEY, e.target.checked ? '1' : '0');
          }}
        />
        Enregistrer le son (+{audioMbPerMinute().toString().replace('.', ',')} Mo par minute)
      </label>
      <p className="muted small">
        Environ {mbPerMinute(q.bitrate)} Mo par minute sans le son, soit {formatSize(mbPerMinute(q.bitrate) * 45 * 1e6)} pour 45 minutes.
        Garde l'écran allumé, l'app au premier plan et le téléphone branché pour un long match : l'enregistrement
        s'interrompt si l'app passe en arrière-plan ou en cas d'appel.
      </p>

      {phase === 'recording' ? (
        <button className="btn big stop" onClick={stop}>■ Arrêter</button>
      ) : phase === 'saved' ? (
        <button className="btn primary full" onClick={onDone}>Retour au match</button>
      ) : (
        <button className="btn big rec-btn" onClick={start} disabled={!supported || !secure || phase === 'saving'}>
          ● Démarrer l'enregistrement
        </button>
      )}
    </section>
  );
}
