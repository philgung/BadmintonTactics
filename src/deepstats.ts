import type { Rate } from './analysis';
import { DEFAULT_SETS_TO_WIN, SET_POINTS, setWinner } from './scoring';
import { computeStats } from './stats';
import type { Insight, SideStats } from './stats';
import { LENGTH_ORDER } from './types';
import type { Match, Rally, RallyLength, ShotType } from './types';

const rate = (): Rate => ({ played: 0, won: 0 });
const percent = (r: Rate) => (r.played ? Math.round((100 * r.won) / r.played) : null);

/* ---------- 1. Taux de réussite par frappe ---------- */

export interface ShotRow {
  shot: ShotType;
  winners: number;
  errors: number;
  /** gagnants ÷ (gagnants + fautes), en % */
  rate: number;
}

/** Réussite par coup sur les points terminés par ce coup. Les coups vus moins de `min` fois sont ignorés. */
export function shotReliability(side: SideStats, min = 2): ShotRow[] {
  const shots = new Set([...Object.keys(side.winnersByShot), ...Object.keys(side.errorsByShot)]) as Set<ShotType>;
  return [...shots]
    .map((shot) => {
      const winners = side.winnersByShot[shot] ?? 0;
      const errors = side.errorsByShot[shot] ?? 0;
      return { shot, winners, errors, rate: Math.round((100 * winners) / (winners + errors)) };
    })
    .filter((r) => r.winners + r.errors >= min)
    .sort((a, b) => b.rate - a.rate || b.winners + b.errors - (a.winners + a.errors));
}

/* ---------- 2. Origine des points ---------- */

export interface Origins {
  /** coups gagnants */
  winners: number;
  /** fautes provoquées */
  forced: number;
  /** fautes directes */
  unforced: number;
  /** points non détaillés */
  unknown: number;
}

const emptyOrigins = (): Origins => ({ winners: 0, forced: 0, unforced: 0, unknown: 0 });

/** Comment sont gagnés mes points (won) et comment je perds les miens (lost). */
export function pointOrigins(rallies: Rally[]): { won: Origins; lost: Origins } {
  const won = emptyOrigins();
  const lost = emptyOrigins();
  for (const r of rallies) {
    const target = r.winner === 'me' ? won : lost;
    if (r.outcome === 'gagnant') target.winners += 1;
    else if (r.outcome === 'faute-provoquee') target.forced += 1;
    else if (r.outcome === 'faute-directe') target.unforced += 1;
    else target.unknown += 1;
  }
  return { won, lost };
}

/* ---------- 3. Balles de set et de match ---------- */

export interface Decisive {
  /** mes balles de set : jouées / converties */
  mySetPoints: Rate;
  /** balles de set adverses : jouées / sauvées par moi */
  oppSetPoints: Rate;
  myMatchPoints: Rate;
  oppMatchPoints: Rate;
}

/** Une balle de set (ou de match) est un point qui, gagné, termine le set (ou le match). */
export function decisivePoints(rallies: Rally[], setsToWin: number = DEFAULT_SETS_TO_WIN): Decisive {
  const out: Decisive = { mySetPoints: rate(), oppSetPoints: rate(), myMatchPoints: rate(), oppMatchPoints: rate() };
  const sets = { me: 0, opp: 0 };
  let a = 0;
  let b = 0;
  for (const r of rallies) {
    if (sets.me >= setsToWin || sets.opp >= setsToWin) break;
    if (setWinner(a + 1, b) === 'me') {
      const won = r.winner === 'me';
      out.mySetPoints.played += 1;
      if (won) out.mySetPoints.won += 1;
      if (sets.me + 1 >= setsToWin) {
        out.myMatchPoints.played += 1;
        if (won) out.myMatchPoints.won += 1;
      }
    }
    if (setWinner(a, b + 1) === 'opp') {
      const saved = r.winner === 'me';
      out.oppSetPoints.played += 1;
      if (saved) out.oppSetPoints.won += 1;
      if (sets.opp + 1 >= setsToWin) {
        out.oppMatchPoints.played += 1;
        if (saved) out.oppMatchPoints.won += 1;
      }
    }
    if (r.winner === 'me') a += 1;
    else b += 1;
    const w = setWinner(a, b);
    if (w) {
      sets[w] += 1;
      a = 0;
      b = 0;
    }
  }
  return out;
}

/* ---------- 4. Évolution dans le set ---------- */

/** Début : 5 premiers points. Fin : dès qu'un joueur atteint 11 points. Milieu : le reste. */
export const START_POINTS = 5;
export const END_FROM = SET_POINTS - 4;

export function setPhases(rallies: Rally[]): { start: Rate; middle: Rate; end: Rate } {
  const out = { start: rate(), middle: rate(), end: rate() };
  let a = 0;
  let b = 0;
  let n = 0;
  for (const r of rallies) {
    const bucket = n < START_POINTS ? out.start : Math.max(a, b) >= END_FROM ? out.end : out.middle;
    bucket.played += 1;
    if (r.winner === 'me') bucket.won += 1;
    if (r.winner === 'me') a += 1;
    else b += 1;
    n += 1;
    if (setWinner(a, b)) {
      a = 0;
      b = 0;
      n = 0;
    }
  }
  return out;
}

/* ---------- 5. Réaction après un point ---------- */

/** Mes points gagnés selon le résultat du ou des points précédents (dans le même set). */
export function reactions(rallies: Rally[]): { afterWin: Rate; afterLoss: Rate; afterTwoLosses: Rate } {
  const out = { afterWin: rate(), afterLoss: rate(), afterTwoLosses: rate() };
  let a = 0;
  let b = 0;
  let prev1: Rally['winner'] | undefined;
  let prev2: Rally['winner'] | undefined;
  for (const r of rallies) {
    const won = r.winner === 'me';
    if (prev1 === 'me') {
      out.afterWin.played += 1;
      if (won) out.afterWin.won += 1;
    } else if (prev1 === 'opp') {
      out.afterLoss.played += 1;
      if (won) out.afterLoss.won += 1;
      if (prev2 === 'opp') {
        out.afterTwoLosses.played += 1;
        if (won) out.afterTwoLosses.won += 1;
      }
    }
    prev2 = prev1;
    prev1 = r.winner;
    if (won) a += 1;
    else b += 1;
    if (setWinner(a, b)) {
      a = 0;
      b = 0;
      prev1 = undefined;
      prev2 = undefined;
    }
  }
  return out;
}

/* ---------- 6. Remontées et avances perdues ---------- */

export const SWING_POINTS = 4;

export interface Swings {
  /** sets terminés */
  sets: number;
  /** sets gagnés après avoir été mené d'au moins `threshold` points */
  comebacks: number;
  /** sets perdus après avoir mené d'au moins `threshold` points */
  lostLeads: number;
}

export function leadSwings(rallies: Rally[], threshold = SWING_POINTS): Swings {
  const out: Swings = { sets: 0, comebacks: 0, lostLeads: 0 };
  let a = 0;
  let b = 0;
  let maxLead = 0;
  let maxDeficit = 0;
  for (const r of rallies) {
    if (r.winner === 'me') a += 1;
    else b += 1;
    maxLead = Math.max(maxLead, a - b);
    maxDeficit = Math.max(maxDeficit, b - a);
    const w = setWinner(a, b);
    if (w) {
      out.sets += 1;
      if (w === 'me' && maxDeficit >= threshold) out.comebacks += 1;
      if (w === 'opp' && maxLead >= threshold) out.lostLeads += 1;
      a = 0;
      b = 0;
      maxLead = 0;
      maxDeficit = 0;
    }
  }
  return out;
}

/* ---------- 7. Écarts et sets serrés ---------- */

export const CLOSE_MARGIN = 2;

export interface Margins {
  avgWon: number | null;
  avgLost: number | null;
  /** sets serrés (2 points d'écart au plus) : joués / gagnés */
  close: Rate;
  sets: number;
}

const average = (v: number[]) => (v.length ? Math.round((v.reduce((x, y) => x + y, 0) / v.length) * 10) / 10 : null);

export function setMargins(rallies: Rally[]): Margins {
  const won: number[] = [];
  const lost: number[] = [];
  const close = rate();
  let a = 0;
  let b = 0;
  for (const r of rallies) {
    if (r.winner === 'me') a += 1;
    else b += 1;
    const w = setWinner(a, b);
    if (w) {
      const margin = Math.abs(a - b);
      (w === 'me' ? won : lost).push(margin);
      if (margin <= CLOSE_MARGIN) {
        close.played += 1;
        if (w === 'me') close.won += 1;
      }
      a = 0;
      b = 0;
    }
  }
  return { avgWon: average(won), avgLost: average(lost), close, sets: won.length + lost.length };
}

/* ---------- Durée de l'échange ---------- */

export interface LengthStats {
  rows: { length: RallyLength; rate: Rate }[];
  /** points dont la durée a été renseignée */
  recorded: number;
}

export function lengthStats(rallies: Rally[]): LengthStats {
  const rows = LENGTH_ORDER.map((length) => ({ length, rate: rate() }));
  let recorded = 0;
  for (const r of rallies) {
    if (!r.length) continue;
    const row = rows.find((x) => x.length === r.length);
    if (!row) continue;
    recorded += 1;
    row.rate.played += 1;
    if (r.winner === 'me') row.rate.won += 1;
  }
  return { rows, recorded };
}

/* ---------- 8. Contexte (sur plusieurs matchs) ---------- */

export interface ContextRow {
  label: string;
  matches: number;
  points: number;
  /** % de points gagnés */
  winRate: number;
  winnersPer100: number;
  unforcedPer100: number;
}

export const byFormat = (m: Match) => (m.setsToWin === 1 ? 'Entraînement (1 set)' : 'Match (2 sets gagnants)');
export const byOppHand = (m: Match) => (m.oppHand === 'left' ? 'Adversaire gaucher' : 'Adversaire droitier');
export const byDiscipline = (m: Match) => ({ simple: 'Simple', double: 'Double', mixte: 'Mixte' })[m.discipline];

/** Statistiques cumulées par groupe de matchs (format, main de l'adversaire, discipline…). */
export function contextBreakdown(matches: Match[], group: (m: Match) => string): ContextRow[] {
  const groups = new Map<string, Match[]>();
  for (const m of matches) {
    if (!m.rallies.length) continue;
    const key = group(m);
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return [...groups.entries()]
    .map(([label, list]) => {
      const stats = computeStats(list.flatMap((m) => m.rallies));
      const total = Math.max(1, stats.total);
      return {
        label,
        matches: list.length,
        points: stats.total,
        winRate: Math.round((100 * stats.won) / total),
        winnersPer100: Math.round((1000 * stats.me.winners) / total) / 10,
        unforcedPer100: Math.round((1000 * stats.me.unforcedErrors) / total) / 10,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}

/* ---------- Conseils tirés de ces critères ---------- */

export function deepInsights(rallies: Rally[], setsToWin: number = DEFAULT_SETS_TO_WIN): Insight[] {
  const out: Insight[] = [];
  const d = decisivePoints(rallies, setsToWin);
  const phases = setPhases(rallies);
  const react = reactions(rallies);
  const swings = leadSwings(rallies);
  const len = lengthStats(rallies);

  const conv = percent(d.mySetPoints);
  if (d.mySetPoints.played >= 2 && conv !== null && conv < 50) {
    out.push({
      tone: 'warn',
      text: `Tu n'as converti que ${d.mySetPoints.won} balle(s) de set sur ${d.mySetPoints.played}. Au moment de conclure, garde ton jeu habituel au lieu de forcer ou de te crisper.`,
    });
  } else if (d.mySetPoints.played >= 2 && conv !== null && conv >= 75) {
    out.push({
      tone: 'good',
      text: `Tu conclus bien : ${d.mySetPoints.won} balle(s) de set convertie(s) sur ${d.mySetPoints.played}.`,
    });
  }

  const afterLoss = percent(react.afterLoss);
  if (react.afterLoss.played >= 5 && afterLoss !== null && afterLoss < 40) {
    out.push({
      tone: 'warn',
      text: `Après un point perdu, tu ne gagnes que ${afterLoss} % des points suivants. Prends ton temps (respiration, serviette) pour couper les séries adverses.`,
    });
  }

  const start = percent(phases.start);
  if (phases.start.played >= 5 && start !== null && start < 40) {
    out.push({
      tone: 'warn',
      text: `Début de set difficile : ${start} % des 5 premiers points. Soigne l'entrée dans le set (échauffement, premiers échanges sûrs).`,
    });
  }

  if (swings.lostLeads >= 1) {
    out.push({
      tone: 'warn',
      text: `Tu as laissé filer ${swings.lostLeads} set(s) après avoir mené de ${SWING_POINTS} points ou plus. Garde le même plan de jeu quand tu es devant.`,
    });
  }
  if (swings.comebacks >= 1) {
    out.push({
      tone: 'good',
      text: `Belle réaction : ${swings.comebacks} set(s) gagné(s) après avoir été mené de ${SWING_POINTS} points ou plus.`,
    });
  }

  const short = len.rows.find((r) => r.length === 'court')!.rate;
  const long = len.rows.find((r) => r.length === 'long')!.rate;
  const shortPct = percent(short);
  const longPct = percent(long);
  if (short.played >= 4 && long.played >= 4 && shortPct !== null && longPct !== null && Math.abs(shortPct - longPct) >= 25) {
    out.push({
      tone: 'info',
      text:
        longPct < shortPct
          ? `Tu gagnes ${shortPct} % des échanges courts mais ${longPct} % des échanges longs : travaille l'endurance et la patience, ou cherche à conclure plus tôt.`
          : `Tu gagnes ${longPct} % des échanges longs mais ${shortPct} % des courts : prolonge les échanges, c'est là que tu es à l'aise.`,
    });
  }
  return out;
}
