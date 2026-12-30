import { detectHits } from './audio';
import type { Pt } from '../domain/court';
import { makeProjector } from './geometry';
import { components, dilate, foreground, locatePlayers, medianBackground, rgbaToLuma } from './players';
import type { Frame } from './players';
import type { Sample } from './rallies';

/** Largeur de travail : assez fine pour suivre un joueur au fond du terrain, assez petite pour aller vite. */
export const WORK_WIDTH = 320;
/** Intervalle entre deux mesures de position (s de vidéo). */
export const SAMPLE_DT = 0.1;
/** Nombre d'images prises pour reconstituer le fond. */
const BACKGROUND_FRAMES = 21;

export interface AnalysisResult {
  samples: Sample[];
  hits: number[];
  hasAudio: boolean;
  duration: number;
}

export interface AnalysisOptions {
  /** vitesse de lecture pendant l'analyse (2 = plus précis, 4 = plus rapide) */
  rate: number;
  /** durée connue à l'enregistrement, quand le navigateur ne sait pas la lire (WebM) */
  knownDuration?: number;
}

const once = (target: EventTarget, event: string, timeoutMs = 8000) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      target.removeEventListener(event, done);
      reject(new Error(`Délai dépassé (${event})`));
    }, timeoutMs);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    target.addEventListener(event, done, { once: true });
  });

async function seekTo(video: HTMLVideoElement, t: number) {
  const seeked = once(video, 'seeked');
  video.currentTime = t;
  await seeked;
}

/** Code du mesureur de frappes, exécuté dans le fil audio : plus grand saut d'amplitude par bloc de 256 échantillons. */
const METER_CODE = `
class HitMeter extends AudioWorkletProcessor {
  constructor() { super(); this.max = 0; this.n = 0; this.prev = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        const d = Math.abs(ch[i] - this.prev);
        this.prev = ch[i];
        if (d > this.max) this.max = d;
      }
    }
    this.n += 128;
    if (this.n >= 256) { this.port.postMessage(this.max); this.max = 0; this.n = 0; }
    return true;
  }
}
registerProcessor('hit-meter', HitMeter);
`;

/**
 * Analyse une vidéo entièrement sur l'appareil : positions des deux joueurs (soustraction de fond) et frappes (son).
 * La caméra doit être fixe, et les 4 coins du terrain pointés (`corners`, normalisés).
 */
export async function analyzeVideo(
  blob: Blob,
  corners: Pt[],
  opts: AnalysisOptions,
  onProgress: (fraction: number, label: string) => void,
  signal: AbortSignal,
): Promise<AnalysisResult> {
  const projector = makeProjector(corners);
  if (!projector) throw new Error('Calibration invalide : les 4 coins du terrain sont mal placés.');

  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;

  let audioCtx: AudioContext | null = null;
  const cleanup = () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
    void audioCtx?.close().catch(() => {});
  };

  try {
    await once(video, 'loadedmetadata', 15000);
    let duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      // WebM sans durée : on force le navigateur à la calculer.
      const fix = once(video, 'timeupdate', 15000).catch(() => {});
      video.currentTime = 1e101;
      await fix;
      duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : (opts.knownDuration ?? 0);
      await seekTo(video, 0).catch(() => {});
    }
    if (!duration) throw new Error('Durée de la vidéo inconnue.');

    const w = WORK_WIDTH;
    const h = Math.max(2, Math.round((WORK_WIDTH * (video.videoHeight || 9)) / (video.videoWidth || 16)));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas indisponible.');
    const grab = (): Frame => {
      ctx.drawImage(video, 0, 0, w, h);
      return rgbaToLuma(ctx.getImageData(0, 0, w, h).data, w, h);
    };

    // Autorise la lecture automatique de cet élément dès le geste de l'utilisateur (iOS).
    video.muted = true;
    await video.play().then(() => video.pause());
    video.muted = false;

    // 1. Fond : médiane d'images réparties sur toute la vidéo.
    const frames: Frame[] = [];
    for (let i = 0; i < BACKGROUND_FRAMES; i++) {
      if (signal.aborted) throw new DOMException('Analyse annulée', 'AbortError');
      await seekTo(video, duration * (0.02 + (0.96 * i) / (BACKGROUND_FRAMES - 1)));
      frames.push(grab());
      onProgress((0.1 * (i + 1)) / BACKGROUND_FRAMES, 'Reconstitution du fond du terrain…');
    }
    const background = medianBackground(frames);
    await seekTo(video, 0);

    // 2. Lecture accélérée : position des joueurs, et frappes dans le son.
    const samples: Sample[] = [];
    const envT: number[] = [];
    const envV: number[] = [];

    const measure = (t: number) => {
      const mask = dilate(foreground(grab(), background), w, h, 2);
      const players = locatePlayers(components(mask, w, h), w, h, projector.toCourt);
      samples.push({ t, near: players.near, far: players.far });
    };

    const hasFrameCallback = 'requestVideoFrameCallback' in video;
    if (hasFrameCallback) {
      try {
        audioCtx = new AudioContext();
        const moduleUrl = URL.createObjectURL(new Blob([METER_CODE], { type: 'text/javascript' }));
        await audioCtx.audioWorklet.addModule(moduleUrl);
        URL.revokeObjectURL(moduleUrl);
        const source = audioCtx.createMediaElementSource(video);
        const meter = new AudioWorkletNode(audioCtx, 'hit-meter');
        meter.port.onmessage = (e: MessageEvent<number>) => {
          envT.push(video.currentTime);
          envV.push(e.data);
        };
        // Le son n'est pas envoyé aux haut-parleurs : seule la mesure est branchée.
        const mute = audioCtx.createGain();
        mute.gain.value = 0;
        source.connect(meter);
        meter.connect(mute);
        mute.connect(audioCtx.destination);
        await audioCtx.resume();
      } catch {
        audioCtx = null; // pas de son exploitable : on continue avec les seules positions
      }

      video.preservesPitch = false;
      video.playbackRate = opts.rate;
      let last = -Infinity;
      await new Promise<void>((resolve, reject) => {
        let lastReport = 0;
        const onFrame: VideoFrameRequestCallback = (_now, meta) => {
          if (signal.aborted) {
            reject(new DOMException('Analyse annulée', 'AbortError'));
            return;
          }
          if (meta.mediaTime - last >= SAMPLE_DT) {
            last = meta.mediaTime;
            measure(meta.mediaTime);
            if (performance.now() - lastReport > 500) {
              lastReport = performance.now();
              onProgress(0.1 + (0.9 * meta.mediaTime) / duration, 'Analyse de la vidéo…');
            }
          }
          video.requestVideoFrameCallback(onFrame);
        };
        video.addEventListener('ended', () => resolve(), { once: true });
        video.addEventListener('error', () => reject(new Error('Erreur de lecture de la vidéo.')), { once: true });
        video.requestVideoFrameCallback(onFrame);
        video.play().catch(() => reject(new Error('Lecture refusée par le navigateur : relance l’analyse.')));
      });
    } else {
      // Sans rappel par image : lecture par sauts (plus lente, sans son).
      const step = 0.2;
      for (let t = 0; t < duration; t += step) {
        if (signal.aborted) throw new DOMException('Analyse annulée', 'AbortError');
        await seekTo(video, t);
        measure(t);
        onProgress(0.1 + (0.9 * t) / duration, 'Analyse de la vidéo…');
      }
    }

    const { hits, hasAudio } = detectHits(envT, envV);
    return { samples, hits, hasAudio, duration };
  } finally {
    cleanup();
  }
}

/** Image de la vidéo à l'instant `t`, pour pointer les coins du terrain. */
export async function frameAt(blob: Blob, t: number, width = 720): Promise<{ canvas: HTMLCanvasElement; duration: number }> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await once(video, 'loadedmetadata', 15000);
    await seekTo(video, Math.max(0, t));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.round((width * (video.videoHeight || 9)) / (video.videoWidth || 16));
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return { canvas, duration: Number.isFinite(video.duration) ? video.duration : 0 };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
