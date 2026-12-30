import { COURT_L, COURT_W } from '../domain/court';
import type { Pt } from '../domain/court';

/**
 * Projection entre l'image de la caméra et le terrain. Les points « image » sont normalisés (0 à 1, origine en haut
 * à gauche). Les dimensions du terrain et les règles de placement sont dans `domain/court`.
 */

/** Ordre des 4 coins à pointer sur l'image (coins extérieurs du terrain de double). */
export const CORNER_NAMES = ['coin proche gauche', 'coin proche droit', 'coin lointain droit', 'coin lointain gauche'];
const COURT_CORNERS: Pt[] = [
  { x: 0, y: 0 },
  { x: COURT_W, y: 0 },
  { x: COURT_W, y: COURT_L },
  { x: 0, y: COURT_L },
];

/** Matrice 3x3 en ligne, dont le dernier coefficient vaut 1. */
export type Homography = number[];

/** Résolution d'un système linéaire par élimination de Gauss avec pivot partiel. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = col + 1; r < n; r++) {
      const f = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r][n];
    for (let c = r + 1; c < n; c++) s -= m[r][c] * x[c];
    x[r] = s / m[r][r];
  }
  return x;
}

/** Homographie qui envoie les 4 points `from` sur les 4 points `to`. */
export function homography(from: Pt[], to: Pt[]): Homography | null {
  if (from.length !== 4 || to.length !== 4) return null;
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(a, b);
  return h ? [...h, 1] : null;
}

export function project(h: Homography, p: Pt): Pt {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}

/** Les 4 coins forment un quadrilatère convexe, assez grand, avec le bord proche en bas de l'image. */
export function validCorners(c: Pt[]): boolean {
  if (c.length !== 4) return false;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = c[i];
    const b = c[(i + 1) % 4];
    const d = c[(i + 2) % 4];
    const cross = (b.x - a.x) * (d.y - b.y) - (b.y - a.y) * (d.x - b.x);
    if (Math.abs(cross) < 1e-9) return false;
    const s = Math.sign(cross);
    if (sign && s !== sign) return false;
    sign = s;
  }
  let area = 0;
  for (let i = 0; i < 4; i++) area += c[i].x * c[(i + 1) % 4].y - c[(i + 1) % 4].x * c[i].y;
  if (Math.abs(area) / 2 < 0.02) return false;
  const near = (c[0].y + c[1].y) / 2;
  const far = (c[2].y + c[3].y) / 2;
  return near > far && c[0].x < c[1].x && c[3].x < c[2].x;
}

export interface Projector {
  toCourt: (p: Pt) => Pt;
  toImage: (p: Pt) => Pt;
}

/** Passage image <-> terrain à partir des 4 coins pointés (dans l'ordre de `CORNER_NAMES`). */
export function makeProjector(corners: Pt[]): Projector | null {
  if (!validCorners(corners)) return null;
  const forward = homography(corners, COURT_CORNERS);
  const backward = homography(COURT_CORNERS, corners);
  if (!forward || !backward) return null;
  return { toCourt: (p) => project(forward, p), toImage: (p) => project(backward, p) };
}
