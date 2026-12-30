import { describe, expect, it } from 'vitest';
import {
  audioMbPerMinute,
  clampTime,
  estimateFps,
  extensionFor,
  formatSize,
  formatTime,
  mbPerMinute,
  pickMimeType,
  stepTime,
} from '../../src/utils/videoUtils';

describe('temps', () => {
  it('formate les durées en m:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65.9)).toBe('1:05');
    expect(formatTime(3600)).toBe('60:00');
    expect(formatTime(NaN)).toBe('0:00');
    expect(formatTime(-3)).toBe('0:00');
  });

  it('borne la position dans la vidéo, même sans durée connue', () => {
    expect(clampTime(-5, 100)).toBe(0);
    expect(clampTime(120, 100)).toBe(100);
    expect(clampTime(50, 100)).toBe(50);
    expect(clampTime(50, Infinity)).toBe(50);
    expect(clampTime(50, 0)).toBe(50);
  });
});

describe('image par image', () => {
  const fps = 30;
  const frame = (t: number) => Math.floor(t * fps + 1e-6);

  it('avance et recule exactement d\'une image à la fois', () => {
    let t = 1; // début de l'image 30
    expect(frame(t)).toBe(30);
    for (let k = 1; k <= 5; k++) {
      t = stepTime(t, 1, fps, 100);
      expect(frame(t)).toBe(30 + k);
    }
    for (let k = 1; k <= 5; k++) {
      t = stepTime(t, -1, fps, 100);
      expect(frame(t)).toBe(35 - k);
    }
  });

  it('ne sort pas de la vidéo', () => {
    expect(stepTime(0, -1, fps, 100)).toBe(0);
    expect(stepTime(99.99, 1, fps, 100)).toBe(100);
  });
});

describe('cadence', () => {
  it('estime les images par seconde à partir des écarts entre images', () => {
    expect(estimateFps(Array(10).fill(1 / 60))).toBe(60);
    expect(estimateFps(Array(10).fill(1 / 25))).toBe(25);
    // quelques valeurs aberrantes (saccades) sont ignorées
    expect(estimateFps([...Array(8).fill(1 / 30), 0.5, 0.001])).toBe(30);
  });

  it('retombe sur la valeur par défaut sans assez de mesures', () => {
    expect(estimateFps([1 / 60, 1 / 60])).toBe(30);
    expect(estimateFps([], 24)).toBe(24);
  });
});

describe('enregistrement', () => {
  it('préfère le MP4, puis le WebM, selon la prise en charge', () => {
    expect(pickMimeType(() => true)).toBe('video/mp4;codecs=avc1.42E01E,mp4a.40.2');
    expect(pickMimeType((t) => t.startsWith('video/webm'))).toBe('video/webm;codecs=vp9,opus');
    expect(pickMimeType((t) => t === 'video/webm')).toBe('video/webm');
    expect(pickMimeType(() => false)).toBe('');
    // sans son : formats vidéo seule, sans codec audio
    expect(pickMimeType(() => true, false)).toBe('video/mp4;codecs=avc1.42E01E');
    expect(pickMimeType((t) => t.startsWith('video/webm'), false)).toBe('video/webm;codecs=vp9');
  });

  it('estime le poids et formate les tailles', () => {
    expect(mbPerMinute(3_000_000)).toBe(23);
    expect(mbPerMinute(5_000_000)).toBe(38);
    expect(audioMbPerMinute()).toBe(0.7);
    expect(formatSize(340_000_000)).toBe('340 Mo');
    expect(formatSize(1_250_000_000)).toBe('1,3 Go');
    expect(extensionFor('video/mp4;codecs=avc1')).toBe('mp4');
    expect(extensionFor('video/webm')).toBe('webm');
  });
});
