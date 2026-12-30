import { insideCourt, NET_Y } from '../domain/court';
import type { Pt } from '../domain/court';

/** Image en niveaux de gris, réduite (320 px de large environ). */
export interface Frame {
  w: number;
  h: number;
  data: Uint8Array;
}

export function rgbaToLuma(rgba: Uint8ClampedArray, w: number, h: number): Frame {
  const data = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) {
    data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  }
  return { w, h, data };
}

/** Image de fond : médiane de plusieurs images prises à des instants différents (les joueurs bougent, le terrain non). */
export function medianBackground(frames: Frame[]): Frame {
  const { w, h } = frames[0];
  const out = new Uint8Array(w * h);
  const buf = new Uint8Array(frames.length);
  const mid = frames.length >> 1;
  for (let i = 0; i < out.length; i++) {
    for (let k = 0; k < frames.length; k++) buf[k] = frames[k].data[i];
    buf.sort();
    out[i] = buf[mid];
  }
  return { w, h, data: out };
}

/**
 * Pixels qui diffèrent du fond (1) ou non (0). Le décalage global de luminosité (exposition automatique)
 * est estimé par la médiane des écarts, puis retiré.
 */
export function foreground(frame: Frame, bg: Frame, threshold = 28): Uint8Array {
  const n = frame.data.length;
  const hist = new Uint32Array(511);
  let count = 0;
  for (let i = 0; i < n; i += 7) {
    hist[frame.data[i] - bg.data[i] + 255] += 1;
    count += 1;
  }
  let acc = 0;
  let offset = 0;
  for (let v = 0; v < hist.length; v++) {
    acc += hist[v];
    if (acc >= count / 2) {
      offset = v - 255;
      break;
    }
  }
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (Math.abs(frame.data[i] - bg.data[i] - offset) > threshold) mask[i] = 1;
  }
  return mask;
}

/** Épaissit les zones détectées pour recoller les morceaux d'un même joueur. */
export function dilate(mask: Uint8Array, w: number, h: number, r = 2): Uint8Array {
  const tmp = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx;
        if (xx >= 0 && xx < w) tmp[y * w + xx] = 1;
      }
    }
  }
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!tmp[y * w + x]) continue;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy >= 0 && yy < h) out[yy * w + x] = 1;
      }
    }
  }
  return out;
}

export interface Blob {
  area: number;
  minY: number;
  maxY: number;
  /** pieds : abscisse moyenne du bas de la silhouette, et ligne la plus basse */
  feetX: number;
  feetY: number;
}

/** Composantes connexes du masque (4 voisins), avec leur surface et la position de leurs pieds. */
export function components(mask: Uint8Array, w: number, h: number, minArea = 40, minHeight = 10): Blob[] {
  const seen = new Uint8Array(mask.length);
  const stack = new Int32Array(mask.length);
  const blobs: Blob[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    const pixels: number[] = [];
    let minY = h;
    let maxY = 0;
    while (top > 0) {
      const p = stack[--top];
      pixels.push(p);
      const x = p % w;
      const y = (p - x) / w;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const push = (q: number) => {
        if (mask[q] && !seen[q]) {
          seen[q] = 1;
          stack[top++] = q;
        }
      };
      if (x > 0) push(p - 1);
      if (x < w - 1) push(p + 1);
      if (y > 0) push(p - w);
      if (y < h - 1) push(p + w);
    }
    const height = maxY - minY + 1;
    if (pixels.length < minArea || height < minHeight) continue;
    const feetFrom = maxY - Math.max(1, Math.round(height * 0.15));
    let sx = 0;
    let n = 0;
    for (const p of pixels) {
      const x = p % w;
      if ((p - x) / w >= feetFrom) {
        sx += x;
        n += 1;
      }
    }
    blobs.push({ area: pixels.length, minY, maxY, feetX: sx / n, feetY: maxY });
  }
  return blobs;
}

export interface Players {
  near?: Pt;
  far?: Pt;
}

/**
 * Un joueur par moitié de terrain : la plus grosse silhouette dont les pieds tombent sur le terrain (marge de 2 m
 * pour les sorties de court), ce qui écarte public, arbitre et voisins. Positions en cm sur le terrain.
 */
export function locatePlayers(blobs: Blob[], w: number, h: number, toCourt: (p: Pt) => Pt, margin = 200): Players {
  let near: { area: number; p: Pt } | undefined;
  let far: { area: number; p: Pt } | undefined;
  for (const b of blobs) {
    const p = toCourt({ x: (b.feetX + 0.5) / w, y: (b.feetY + 1) / h });
    if (!insideCourt(p, margin)) continue;
    if (p.y < NET_Y) {
      if (!near || b.area > near.area) near = { area: b.area, p };
    } else if (!far || b.area > far.area) far = { area: b.area, p };
  }
  return { near: near?.p, far: far?.p };
}
