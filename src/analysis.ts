import { computeScore, SET_POINTS } from './scoring';
import { computeStats } from './stats';
import type { Stats } from './stats';
import type { Hand, Match, Rally, ShotType, Side } from './types';

/* ---------- Service ---------- */

/** Au badminton, celui qui gagne l'échange sert le suivant (y compris au début du set suivant). */
export function serverBefore(rallies: Rally[], i: number, first: Side = 'me'): Side {
  return i === 0 ? first : rallies[i - 1].winner;
}

export function nextServer(rallies: Rally[], first: Side = 'me'): Side {
  return serverBefore(rallies, rallies.length, first);
}

export interface Rate {
  played: number;
  won: number;
}

export const pct = (r: Rate): number | null => (r.played ? Math.round((100 * r.won) / r.played) : null);

/** Points gagnés par moi, selon qui sert. */
export function serviceStats(rallies: Rally[], first: Side = 'me') {
  const onMyServe: Rate = { played: 0, won: 0 };
  const onOppServe: Rate = { played: 0, won: 0 };
  rallies.forEach((r, i) => {
    const t = serverBefore(rallies, i, first) === 'me' ? onMyServe : onOppServe;
    t.played += 1;
    if (r.winner === 'me') t.won += 1;
  });
  return { onMyServe, onOppServe };
}

/* ---------- Séries et moments clés ---------- */

export interface Run {
  side: Side;
  length: number;
  set: number;
  from: { me: number; opp: number };
  to: { me: number; opp: number };
}

/** Séries de points consécutifs (dans un même set) d'au moins `min` points. */
export function findRuns(rallies: Rally[], min = 3): Run[] {
  const runs: Run[] = [];
  let cur: Run | null = null;
  let score = { me: 0, opp: 0 };
  let set = 0;
  const flush = () => {
    if (cur && cur.length >= min) runs.push(cur);
  };
  for (const r of rallies) {
    if (r.set !== set) {
      flush();
      cur = null;
      set = r.set;
      score = { me: 0, opp: 0 };
    }
    if (cur && cur.side === r.winner) {
      cur.length += 1;
    } else {
      flush();
      cur = { side: r.winner, length: 1, set: r.set, from: { ...score }, to: { ...score } };
    }
    score[r.winner] += 1;
    cur.to = { ...score };
  }
  flush();
  return runs;
}

/** Point « sous pression » : fin de set serrée (13 points ou plus, 2 points d'écart au plus). */
export function isPressure(me: number, opp: number): boolean {
  return Math.max(me, opp) >= SET_POINTS - 2 && Math.abs(me - opp) <= 2;
}

export function pressureStats(rallies: Rally[]) {
  const pressure: Rate = { played: 0, won: 0 };
  const normal: Rate = { played: 0, won: 0 };
  let set = 0;
  let score = { me: 0, opp: 0 };
  for (const r of rallies) {
    if (r.set !== set) {
      set = r.set;
      score = { me: 0, opp: 0 };
    }
    const t = isPressure(score.me, score.opp) ? pressure : normal;
    t.played += 1;
    if (r.winner === 'me') t.won += 1;
    score[r.winner] += 1;
  }
  return { pressure, normal };
}

/* ---------- Métriques par match (progression) ---------- */

export interface Metrics {
  id: string;
  date: string;
  opponent: string;
  total: number;
  /** % de points gagnés */
  winRate: number;
  winnersPer100: number;
  unforcedPer100: number;
  /** % de points gagnés quand je sers (null si aucun) */
  serveWinRate: number | null;
  /** mes fautes (directes + provoquées) par coup */
  myErrorsByShot: Partial<Record<ShotType, number>>;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function matchMetrics(m: Match): Metrics {
  const stats = computeStats(m.rallies);
  const total = Math.max(1, stats.total);
  const svc = serviceStats(m.rallies, m.firstServer);
  return {
    id: m.id,
    date: m.date,
    opponent: m.opponent,
    total: stats.total,
    winRate: Math.round((100 * stats.won) / total),
    winnersPer100: round1((100 * stats.me.winners) / total),
    unforcedPer100: round1((100 * stats.me.unforcedErrors) / total),
    serveWinRate: pct(svc.onMyServe),
    myErrorsByShot: stats.me.errorsByShot,
  };
}

/** Matchs exploitables pour une comparaison (assez de points), du plus ancien au plus récent. */
export function metricsHistory(matches: Match[], minPoints = 10): Metrics[] {
  return matches
    .filter((m) => m.rallies.length >= minPoints)
    .map(matchMetrics)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function average(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? round1(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

/** Les `n` matchs précédant `m` (par date), hors `m`. */
export function previousMatches(matches: Match[], m: Match, n = 5): Match[] {
  return matches
    .filter((x) => x.id !== m.id && x.date < m.date && x.rallies.length >= 10)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-n);
}

/* ---------- Adversaire ---------- */

export const opponentKey = (name: string) => name.trim().toLowerCase();

export function matchesAgainst(matches: Match[], name: string, excludeId?: string): Match[] {
  const key = opponentKey(name);
  if (!key) return [];
  return matches.filter((m) => m.id !== excludeId && opponentKey(m.opponent) === key && m.rallies.length > 0);
}

export interface OpponentSummary {
  matches: number;
  wins: number;
  losses: number;
  pointsWon: number;
  pointsTotal: number;
  stats: Stats;
  /** Mains les plus récemment saisies (droitier par défaut). */
  hands: { me: Hand; opp: Hand };
}

export function summarizeOpponent(list: Match[]): OpponentSummary {
  const rallies = list.flatMap((m) => m.rallies);
  const stats = computeStats(rallies);
  let wins = 0;
  let losses = 0;
  for (const m of list) {
    const w = computeScore(m.rallies, m.setsToWin).winner;
    if (w === 'me') wins += 1;
    else if (w === 'opp') losses += 1;
  }
  const lastHand = (pick: (m: Match) => Hand | undefined): Hand =>
    [...list].reverse().map(pick).find((h) => h !== undefined) ?? 'right';
  const hands = { me: lastHand((m) => m.myHand), opp: lastHand((m) => m.oppHand) };
  return { matches: list.length, wins, losses, pointsWon: stats.won, pointsTotal: stats.total, stats, hands };
}

/* ---------- Objectif ---------- */

export interface Goal {
  shot: ShotType;
  /** nombre maximum de fautes visé sur ce coup, par match */
  max: number;
}
