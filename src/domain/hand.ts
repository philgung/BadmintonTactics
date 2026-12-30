import type { Hand } from './types';

export const HAND_LABELS: Record<Hand, string> = { right: 'droitier', left: 'gaucher' };

/**
 * Les zones sont enregistrées du point de vue du joueur qui frappe : colonne 0 = sa gauche, 2 = sa droite.
 * Pour un droitier, le revers est donc à gauche (colonne 0) ; pour un gaucher, à droite (colonne 2).
 */
export function colLabels(hand: Hand): [string, string, string] {
  return hand === 'right' ? ['Revers', 'Centre', 'Coup droit'] : ['Coup droit', 'Centre', 'Revers'];
}

export interface SideBreakdown {
  revers: number;
  centre: number;
  coupDroit: number;
}

/** Répartit une grille de comptes [ligne][colonne] entre côté revers, centre et côté coup droit. */
export function sideBreakdown(grid: number[][], hand: Hand): SideBreakdown {
  const col = (c: number) => grid.reduce((sum, row) => sum + (row[c] ?? 0), 0);
  const [left, centre, right] = [col(0), col(1), col(2)];
  return hand === 'right'
    ? { revers: left, centre, coupDroit: right }
    : { revers: right, centre, coupDroit: left };
}

/**
 * Face à face en simple : le revers d'un droitier est sur sa gauche, donc sur la droite de celui qui lui fait face.
 * Pour un gaucher, c'est l'inverse.
 */
export function aimSide(oppHand: Hand): string {
  return oppHand === 'right' ? 'ta droite (son côté gauche)' : 'ta gauche (son côté droit)';
}

export function aimHint(oppHand: Hand): string {
  return `son revers est sur ${aimSide(oppHand)}.`;
}
