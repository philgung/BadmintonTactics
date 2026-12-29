/** Fonctions pures liées à la vidéo (testables sans navigateur). */

export function formatTime(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

export function clampTime(t: number, duration: number): number {
  const max = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
  return Math.min(Math.max(0, t), max);
}

/**
 * Avance (ou recule) de `frames` images. On vise le milieu de l'image cible pour que le navigateur
 * affiche bien cette image, malgré les arrondis des instants de lecture.
 */
export function stepTime(current: number, frames: number, fps: number, duration: number): number {
  const index = Math.floor(current * fps + 1e-6);
  return clampTime((index + frames + 0.5) / fps, duration);
}

/** Cadence estimée à partir des écarts (en secondes) entre images successives ; 30 par défaut. */
export function estimateFps(deltas: number[], fallback = 30): number {
  const valid = deltas.filter((d) => d > 0.008 && d < 0.1).sort((a, b) => a - b);
  if (valid.length < 5) return fallback;
  const median = valid[Math.floor(valid.length / 2)];
  return Math.min(120, Math.max(10, Math.round(1 / median)));
}

/**
 * Premier format d'enregistrement pris en charge : MP4 d'abord (lecture et recherche fiables), puis WebM.
 * Sans son, on choisit des formats vidéo seule pour ne pas déclarer de codec audio inutile.
 */
export function pickMimeType(isSupported: (type: string) => boolean, withAudio = true): string {
  const candidates = withAudio
    ? [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return candidates.find((c) => isSupported(c)) ?? '';
}

/** Débit audio demandé quand le son est enregistré (bits par seconde). */
export const AUDIO_BITRATE = 96_000;

export interface Quality {
  id: string;
  label: string;
  width: number;
  height: number;
  /** bits par seconde de la vidéo */
  bitrate: number;
}

export const QUALITIES: Quality[] = [
  { id: '720p', label: '720p (léger)', width: 1280, height: 720, bitrate: 3_000_000 },
  { id: '1080p', label: '1080p (net)', width: 1920, height: 1080, bitrate: 5_000_000 },
];

/** Poids approximatif d'une minute de vidéo, en Mo. */
export function mbPerMinute(bitrate: number): number {
  return Math.round((bitrate * 60) / 8 / 1_000_000);
}

/** Poids du son, en Mo par minute, avec une décimale. */
export const audioMbPerMinute = () => Math.round(((AUDIO_BITRATE * 60) / 8 / 1_000_000) * 10) / 10;

export function formatSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1).replace('.', ',')} Go`;
  return `${Math.round(bytes / 1e6)} Mo`;
}

/** Extension de fichier d'après le type MIME enregistré. */
export function extensionFor(mime: string): string {
  return mime.includes('mp4') ? 'mp4' : 'webm';
}
