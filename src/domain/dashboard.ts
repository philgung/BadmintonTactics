import { average, metricsHistory, pct, pressureStats, serviceStats } from './analysis';
import type { Metrics, Rate } from './analysis';
import { computeScore } from './scoring';
import { computeStats } from './stats';
import type { Match, ShotType } from './types';

/** Nombre de matchs pris en compte pour les chiffres du tableau de bord. */
export const WINDOW = 10;

export interface Dashboard {
  /** matchs pris en compte (les plus récents, avec au moins un point) */
  matches: number;
  wins: number;
  losses: number;
  /** résultats des matchs terminés, du plus récent au plus ancien */
  form: ('W' | 'L')[];
  points: number;
  /** % de points gagnés */
  winRate: number | null;
  /** % de points gagnés quand je sers, et quand l'adversaire sert */
  serveMine: number | null;
  serveOpp: number | null;
  /** % de points gagnés dans les fins de set serrées */
  pressure: number | null;
  pressurePlayed: number;
  winnersPer100: number | null;
  unforcedPer100: number | null;
  /** dernier match comparé à la moyenne des précédents (points de pourcentage, ou par 100 points) */
  winRateDelta: number | null;
  winnersDelta: number | null;
  unforcedDelta: number | null;
  /** coup qui rapporte le plus de coups gagnants, et coup qui coûte le plus de fautes */
  bestShot: { shot: ShotType; count: number } | null;
  worstShot: { shot: ShotType; count: number } | null;
  /** évolution du % de points gagnés, du plus ancien au plus récent */
  trend: Metrics[];
}

const sum = (a: Rate, b: Rate): Rate => ({ played: a.played + b.played, won: a.won + b.won });
const none = (): Rate => ({ played: 0, won: 0 });
const round1 = (n: number) => Math.round(n * 10) / 10;

function top(counts: Partial<Record<ShotType, number>>): { shot: ShotType; count: number } | null {
  let best: { shot: ShotType; count: number } | null = null;
  for (const [shot, count] of Object.entries(counts) as [ShotType, number][]) {
    if (count > 0 && (!best || count > best.count)) best = { shot, count };
  }
  return best;
}

/** Principaux indicateurs du joueur du compte, sur ses derniers matchs. */
export function buildDashboard(all: Match[]): Dashboard {
  const played = all
    .filter((m) => m.rallies.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-WINDOW);

  const rallies = played.flatMap((m) => m.rallies);
  const stats = computeStats(rallies);
  const total = stats.total;

  let mine = none();
  let opp = none();
  let pressure = none();
  let wins = 0;
  let losses = 0;
  const form: ('W' | 'L')[] = [];
  for (const m of played) {
    const svc = serviceStats(m.rallies, m.firstServer);
    mine = sum(mine, svc.onMyServe);
    opp = sum(opp, svc.onOppServe);
    pressure = sum(pressure, pressureStats(m.rallies).pressure);
    const winner = computeScore(m.rallies, m.setsToWin).winner;
    if (winner === 'me') wins += 1;
    else if (winner === 'opp') losses += 1;
  }
  for (const m of [...played].reverse()) {
    const winner = computeScore(m.rallies, m.setsToWin).winner;
    if (winner && form.length < 5) form.push(winner === 'me' ? 'W' : 'L');
  }

  const trend = metricsHistory(played);
  let winRateDelta: number | null = null;
  let winnersDelta: number | null = null;
  let unforcedDelta: number | null = null;
  if (trend.length >= 2) {
    const last = trend[trend.length - 1];
    const before = trend.slice(0, -1);
    const avgWin = average(before.map((m) => m.winRate));
    const avgWinners = average(before.map((m) => m.winnersPer100));
    const avgUnforced = average(before.map((m) => m.unforcedPer100));
    if (avgWin !== null) winRateDelta = round1(last.winRate - avgWin);
    if (avgWinners !== null) winnersDelta = round1(last.winnersPer100 - avgWinners);
    if (avgUnforced !== null) unforcedDelta = round1(last.unforcedPer100 - avgUnforced);
  }

  return {
    matches: played.length,
    wins,
    losses,
    form,
    points: total,
    winRate: total ? Math.round((100 * stats.won) / total) : null,
    serveMine: pct(mine),
    serveOpp: pct(opp),
    pressure: pct(pressure),
    pressurePlayed: pressure.played,
    winnersPer100: total && stats.detailed ? round1((100 * stats.me.winners) / total) : null,
    unforcedPer100: total && stats.detailed ? round1((100 * stats.me.unforcedErrors) / total) : null,
    winRateDelta,
    winnersDelta,
    unforcedDelta,
    bestShot: top(stats.me.winnersByShot),
    worstShot: top(stats.me.errorsByShot),
    trend,
  };
}
