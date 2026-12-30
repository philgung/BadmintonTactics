import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { clampTime, estimateFps, formatTime, stepTime } from '../utils/videoUtils';
import { IconBack10, IconForward10, IconFrameNext, IconFramePrev, IconPause, IconPlay } from './Icons';

interface Props {
  src: string;
  /** Durée connue à l'enregistrement : sert quand le navigateur ne sait pas la lire (WebM). */
  knownDuration?: number;
  /** Affiche ou masque la barre de contrôle flottante. */
  controlsVisible?: boolean;
  /** Calques flottants posés sur la vidéo (score, boutons de saisie…). */
  children?: ReactNode;
}

const RATES = [0.25, 0.5, 1, 1.5, 2];

/**
 * Lecteur plein cadre : la vidéo remplit son conteneur, les contrôles flottent en bas
 * (lecture, ±10 s, image par image, vitesse) et les calques passés en enfants se superposent.
 */
export function VideoPlayer({ src, knownDuration, controlsVisible = true, children }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const fps = useRef(30);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(knownDuration ?? 0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);

  // Estime la cadence réelle (images par seconde) pendant la lecture, quand le navigateur le permet.
  useEffect(() => {
    const v = ref.current;
    if (!v || !('requestVideoFrameCallback' in v)) return;
    const deltas: number[] = [];
    let last: number | null = null;
    let handle = 0;
    const tick: VideoFrameRequestCallback = (_now, meta) => {
      if (last !== null) deltas.push(meta.mediaTime - last);
      last = meta.mediaTime;
      if (deltas.length > 30) deltas.shift();
      fps.current = estimateFps(deltas, fps.current);
      handle = v.requestVideoFrameCallback(tick);
    };
    handle = v.requestVideoFrameCallback(tick);
    return () => v.cancelVideoFrameCallback(handle);
  }, [src]);

  const total = () => {
    const d = ref.current?.duration;
    return d !== undefined && Number.isFinite(d) && d > 0 ? d : (knownDuration ?? 0);
  };

  const onLoaded = () => {
    const v = ref.current;
    if (!v) return;
    // Les WebM enregistrés par le navigateur n'ont pas de durée : on force son calcul pour pouvoir chercher.
    if (v.duration === Infinity) {
      v.currentTime = 1e101;
      const fix = () => {
        v.removeEventListener('timeupdate', fix);
        v.currentTime = 0;
        setDuration(total());
      };
      v.addEventListener('timeupdate', fix);
    } else {
      setDuration(total());
    }
  };

  const seek = (t: number) => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = clampTime(t, total());
    setTime(v.currentTime);
  };

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  };

  const step = (frames: number) => {
    const v = ref.current;
    if (!v) return;
    v.pause();
    seek(stepTime(v.currentTime, frames, fps.current, total()));
  };

  const nextRate = () => {
    const v = ref.current;
    if (!v) return;
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    v.playbackRate = next;
    setRate(next);
  };

  return (
    <div className="vp">
      <video
        ref={ref}
        src={src}
        className="vp-video"
        playsInline
        preload="metadata"
        onClick={toggle}
        onLoadedMetadata={onLoaded}
        onDurationChange={() => setDuration(total())}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />

      {controlsVisible && (
        <div className="vp-controls">
          <div className="vp-seek">
            <span className="small">{formatTime(time)}</span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(time, duration || 1)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Position dans la vidéo"
            />
            <span className="small">{formatTime(duration)}</span>
          </div>
          <div className="vp-buttons">
            <button className="btn" onClick={() => seek(time - 10)} aria-label="Reculer de 10 secondes" title="Reculer de 10 secondes">
              <IconBack10 />
            </button>
            <button className="btn" onClick={() => step(-1)} aria-label="Image précédente" title="Image précédente">
              <IconFramePrev />
            </button>
            <button className="btn play" onClick={toggle} aria-label={playing ? 'Pause' : 'Lecture'} title={playing ? 'Pause' : 'Lecture'}>
              {playing ? <IconPause size={26} /> : <IconPlay size={26} />}
            </button>
            <button className="btn" onClick={() => step(1)} aria-label="Image suivante" title="Image suivante">
              <IconFrameNext />
            </button>
            <button className="btn" onClick={() => seek(time + 10)} aria-label="Avancer de 10 secondes" title="Avancer de 10 secondes">
              <IconForward10 />
            </button>
            <button
              className="btn rate"
              onClick={nextRate}
              aria-label={`Vitesse de lecture : ${rate}x`}
              title="Vitesse de lecture"
            >
              {rate}x
            </button>
          </div>
        </div>
      )}

      {children}
    </div>
  );
}
