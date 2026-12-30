import { aimSide, sideBreakdown } from './hand';
import { OUTCOME_LABELS, SHOT_LABELS } from './types';
import type { Hand, Outcome, Rally, ShotType, Side } from './types';

export function lastHitterFor(winner: Side, outcome: Outcome): Side {
  if (outcome === 'gagnant') return winner;
  return winner === 'me' ? 'opp' : 'me';
}

export interface SideStats {
  winners: number;
  forcedErrors: number;
  unforcedErrors: number;
  winnersByShot: Partial<Record<ShotType, number>>;
  errorsByShot: Partial<Record<ShotType, number>>;
  /** grille [ligne][colonne] */
  winnerZones: number[][];
  errorZones: number[][];
}

export interface Stats {
  total: number;
  won: number;
  lost: number;
  detailed: number;
  me: SideStats;
  opp: SideStats;
}

const emptyGrid = () => [0, 1, 2].map(() => [0, 0, 0]);

function emptySide(): SideStats {
  return {
    winners: 0,
    forcedErrors: 0,
    unforcedErrors: 0,
    winnersByShot: {},
    errorsByShot: {},
    winnerZones: emptyGrid(),
    errorZones: emptyGrid(),
  };
}

export function computeStats(rallies: Rally[]): Stats {
  const stats: Stats = {
    total: rallies.length,
    won: rallies.filter((r) => r.winner === 'me').length,
    lost: rallies.filter((r) => r.winner === 'opp').length,
    detailed: 0,
    me: emptySide(),
    opp: emptySide(),
  };

  for (const r of rallies) {
    if (!r.outcome) continue;
    stats.detailed += 1;
    const hitter = r.lastHitter ?? lastHitterFor(r.winner, r.outcome);
    const s = stats[hitter];
    if (r.outcome === 'gagnant') {
      s.winners += 1;
      if (r.shot) s.winnersByShot[r.shot] = (s.winnersByShot[r.shot] ?? 0) + 1;
      if (r.zone) s.winnerZones[r.zone.row][r.zone.col] += 1;
    } else {
      if (r.outcome === 'faute-directe') s.unforcedErrors += 1;
      else s.forcedErrors += 1;
      if (r.shot) s.errorsByShot[r.shot] = (s.errorsByShot[r.shot] ?? 0) + 1;
      if (r.zone) s.errorZones[r.zone.row][r.zone.col] += 1;
    }
  }
  return stats;
}

function top(map: Partial<Record<ShotType, number>>): [ShotType, number] | undefined {
  const entries = Object.entries(map) as [ShotType, number][];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0];
}

const ROW = ['au filet', 'en milieu de court', 'en fond de court'];
const COL = ['côté gauche', 'au centre', 'côté droit'];

function topZone(grid: number[][]): { label: string; count: number } | undefined {
  let best: { label: string; count: number } | undefined;
  grid.forEach((row, r) =>
    row.forEach((count, c) => {
      if (count > 0 && (!best || count > best.count)) best = { label: `${ROW[r]}, ${COL[c]}`, count };
    }),
  );
  return best;
}

export interface Insight {
  tone: 'warn' | 'good' | 'info';
  text: string;
}

/** Conseils simples tirés des statistiques. Seuils volontairement bas pour fonctionner sur un seul match. */
export function computeInsights(
  stats: Stats,
  /** null : pas de conseil lié à la main de jeu (double). */
  hands: { me: Hand; opp: Hand } | null = { me: 'right', opp: 'right' },
): Insight[] {
  const out: Insight[] = [];
  const { me, opp } = stats;

  if (stats.detailed < 5) {
    return [{ tone: 'info', text: 'Détaille au moins 5 points (type de fin, coup, zone) pour obtenir des conseils.' }];
  }

  const myErrors = me.unforcedErrors + me.forcedErrors;
  if (me.unforcedErrors > me.winners) {
    out.push({
      tone: 'warn',
      text: `Tu fais plus de fautes directes (${me.unforcedErrors}) que de coups gagnants (${me.winners}). Joue avec plus de marge (hauteur au-dessus du filet, moins près des lignes) et construis le point avant d'accélérer.`,
    });
  } else if (me.winners > 0) {
    out.push({
      tone: 'good',
      text: `Bon ratio : ${me.winners} coups gagnants pour ${me.unforcedErrors} fautes directes.`,
    });
  }

  const myWorstShot = top(me.errorsByShot);
  if (myWorstShot && myWorstShot[1] >= 2) {
    out.push({
      tone: 'warn',
      text: `Ton coup le plus fautif : ${SHOT_LABELS[myWorstShot[0]]} (${myWorstShot[1]} fautes). Utilise une option plus sûre dans ces situations ou travaille ce coup à l'entraînement.`,
    });
  }

  const myBestShot = top(me.winnersByShot);
  if (myBestShot && myBestShot[1] >= 2) {
    out.push({
      tone: 'good',
      text: `Ton arme du jour : ${SHOT_LABELS[myBestShot[0]]} (${myBestShot[1]} points gagnants). Cherche à créer les situations qui y mènent.`,
    });
  }

  const myErrorZone = topZone(me.errorZones);
  if (myErrorZone && myErrorZone.count >= 2 && myErrors > 0) {
    out.push({
      tone: 'warn',
      text: `Tes fautes viennent surtout ${myErrorZone.label} (${myErrorZone.count}). L'adversaire t'y envoie peut-être exprès : anticipe et replace-toi plus vite vers cette zone.`,
    });
  }

  const oppWeakShot = top(opp.errorsByShot);
  if (oppWeakShot && oppWeakShot[1] >= 2) {
    out.push({
      tone: 'info',
      text: `L'adversaire rate souvent ses ${SHOT_LABELS[oppWeakShot[0]].toLowerCase()}s (${oppWeakShot[1]}). Mets-le dans les situations qui l'obligent à jouer ce coup.`,
    });
  }

  const oppErrorZone = topZone(opp.errorZones);
  if (oppErrorZone && oppErrorZone.count >= 2) {
    out.push({
      tone: 'info',
      text: `L'adversaire est en difficulté ${oppErrorZone.label} (de son côté). Vise cette zone sous pression.`,
    });
  }

  const oppBestShot = top(opp.winnersByShot);
  if (oppBestShot && oppBestShot[1] >= 2) {
    out.push({
      tone: 'warn',
      text: `Danger : ${oppBestShot[1]} points gagnants adverses sur ${SHOT_LABELS[oppBestShot[0]].toLowerCase()}. Évite de lui donner les volants qui permettent ce coup.`,
    });
  }

  if (opp.unforcedErrors >= me.winners && opp.unforcedErrors >= 3) {
    out.push({
      tone: 'info',
      text: `Une bonne partie de tes points vient de ses fautes directes (${opp.unforcedErrors}). Garde le volant en jeu : la patience paie contre ce joueur.`,
    });
  }

  if (!hands) return out;

  const myErr = sideBreakdown(me.errorZones, hands.me);
  if (myErr.revers >= 2 && myErr.revers > myErr.coupDroit) {
    out.push({
      tone: 'warn',
      text: `Tes fautes partent surtout de ton côté revers (${myErr.revers} contre ${myErr.coupDroit} côté coup droit). L'adversaire te joue peut-être dessus : replace-toi plus vite ou travaille tes revers.`,
    });
  }

  const oppErr = sideBreakdown(opp.errorZones, hands.opp);
  if (oppErr.revers >= 2 && oppErr.revers > oppErr.coupDroit) {
    out.push({
      tone: 'info',
      text: `Le revers de l'adversaire est fragile (${oppErr.revers} fautes parties de son côté revers). Joue sur ${aimSide(hands.opp)} pour l'obliger à le jouer.`,
    });
  }

  return out;
}

export const outcomeLabel = (o: Outcome) => OUTCOME_LABELS[o];
