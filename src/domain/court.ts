/**
 * Le terrain de badminton. Repère « terrain » en cm : x de gauche à droite tel que la caméra le voit, y de la ligne
 * de fond proche (0) à la ligne de fond lointaine (1340). Le filet est à y = 670.
 */
export interface Pt {
  x: number;
  y: number;
}

/** Terrain de double : 6,10 m de large, 13,40 m de long. */
export const COURT_W = 610;
export const COURT_L = 1340;
export const NET_Y = COURT_L / 2;
export const CENTER_X = COURT_W / 2;
/** Le simple est plus étroit de 46 cm de chaque côté. */
export const SINGLES_X0 = 46;
export const SINGLES_X1 = COURT_W - 46;
/** Distance du filet à la ligne de service courte. */
export const SHORT_SERVICE = 198;

export type End = 'near' | 'far';
export type Col = 'left' | 'right';

export interface Spot {
  /** moitié de terrain, côté caméra (near) ou côté opposé (far) */
  end: End;
  /** colonne vue de la caméra, de part et d'autre de la ligne médiane */
  col: Col;
  /** distance au filet, en cm */
  depth: number;
}

export function spot(p: Pt): Spot {
  const end: End = p.y < NET_Y ? 'near' : 'far';
  return { end, col: p.x < CENTER_X ? 'left' : 'right', depth: Math.abs(p.y - NET_Y) };
}

/** Point dans le terrain de double, élargi de `margin` cm. */
export function insideCourt(p: Pt, margin = 0): boolean {
  return p.x >= -margin && p.x <= COURT_W + margin && p.y >= -margin && p.y <= COURT_L + margin;
}

export const opposite = (c: Col): Col => (c === 'left' ? 'right' : 'left');

/** Case de service : on sert depuis la case droite quand le score du serveur (ou de son équipe) est pair, gauche sinon. */
export const serviceCourt = (serverScore: number): 'right' | 'left' => (serverScore % 2 === 0 ? 'right' : 'left');
