import { pct, pressureStats, serviceStats } from './analysis';
import type { Rate } from './analysis';
import { lengthStats, setPhases, START_POINTS } from './deepstats';
import { SET_POINTS } from './scoring';
import { computeStats } from './stats';
import { SHOT_LABELS } from './types';
import type { Directive, DirectiveKind, Match, ShotType } from './types';

/**
 * Plan de jeu : quelques consignes mesurables fixées avant un match (« pas plus de 3 fautes directes »,
 * « 55 % des points sur mon service »…). À la fin du match, chaque consigne est vérifiée sur les points saisis.
 */

/** Nombre maximal de consignes : au-delà, on ne peut plus les appliquer en jouant. */
export const MAX_DIRECTIVES = 5;

/** Nombre minimal de points pour juger un pourcentage. */
const MIN_RATE_POINTS = 5;

interface KindInfo {
  /** « max » : ne pas dépasser. « min » : atteindre au moins. */
  direction: 'max' | 'min';
  /** Valeur en pourcentage (sinon : nombre de points). */
  percent: boolean;
  needsShot: boolean;
  /** Nom court, pour les listes de choix. */
  name: string;
  defaultValue: number;
  max: number;
}

export const KINDS: Record<DirectiveKind, KindInfo> = {
  'unforced-max': { direction: 'max', percent: false, needsShot: false, name: 'Limiter mes fautes directes', defaultValue: 5, max: 30 },
  'shot-errors-max': { direction: 'max', percent: false, needsShot: true, name: 'Limiter mes fautes sur un coup', defaultValue: 2, max: 30 },
  'winners-min': { direction: 'min', percent: false, needsShot: false, name: 'Marquer des coups gagnants', defaultValue: 8, max: 60 },
  'shot-winners-min': { direction: 'min', percent: false, needsShot: true, name: 'Marquer avec un coup', defaultValue: 3, max: 60 },
  'serve-min': { direction: 'min', percent: true, needsShot: false, name: 'Points gagnés sur mon service', defaultValue: 55, max: 100 },
  'pressure-min': { direction: 'min', percent: true, needsShot: false, name: 'Points gagnés en fin de set serrée', defaultValue: 50, max: 100 },
  'start-min': { direction: 'min', percent: true, needsShot: false, name: 'Points gagnés en début de set', defaultValue: 60, max: 100 },
  'long-min': { direction: 'min', percent: true, needsShot: false, name: 'Points gagnés en échange long', defaultValue: 50, max: 100 },
};

export const KIND_ORDER = Object.keys(KINDS) as DirectiveKind[];

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

/** Phrase de la consigne, par exemple « Au plus 3 fautes directes ». */
export function describeDirective(d: Directive): string {
  const v = d.value;
  const shot = d.shot ? `« ${SHOT_LABELS[d.shot]} »` : '';
  switch (d.kind) {
    case 'unforced-max':
      return `Au plus ${v} ${plural(v, 'faute directe', 'fautes directes')}`;
    case 'shot-errors-max':
      return `Au plus ${v} ${plural(v, 'faute', 'fautes')} sur ${shot}`;
    case 'winners-min':
      return `Au moins ${v} ${plural(v, 'coup gagnant', 'coups gagnants')}`;
    case 'shot-winners-min':
      return `Au moins ${v} ${plural(v, 'point gagné', 'points gagnés')} sur ${shot}`;
    case 'serve-min':
      return `Au moins ${v} % des points gagnés sur mon service`;
    case 'pressure-min':
      return `Au moins ${v} % des points gagnés en fin de set serrée (${SET_POINTS - 2} points et plus)`;
    case 'start-min':
      return `Au moins ${v} % des points gagnés dans les ${START_POINTS} premiers points d'un set`;
    case 'long-min':
      return `Au moins ${v} % des points gagnés en échange long (10 coups et plus)`;
  }
}

export function newDirective(kind: DirectiveKind, shot?: ShotType, value?: number): Directive {
  const info = KINDS[kind];
  return {
    id: Math.random().toString(36).slice(2, 10),
    kind,
    ...(info.needsShot ? { shot: shot ?? 'smash' } : {}),
    value: value ?? info.defaultValue,
  };
}

/** `met` : tenue · `missed` : non tenue · `ongoing` : match en cours · `unknown` : pas assez de points saisis. */
export type Status = 'met' | 'missed' | 'ongoing' | 'unknown';

export interface Evaluation {
  directive: Directive;
  status: Status;
  /** valeur mesurée, déjà mise en forme (« 4 », « 48 % »), ou null si non mesurable */
  actual: string | null;
}

/** Valeur mesurée de la consigne sur ce match : nombre, ou null s'il n'y a pas assez de points. */
function measure(d: Directive, m: Match): number | null {
  const rallies = m.rallies;
  const fromRate = (r: Rate, min = MIN_RATE_POINTS) => (r.played >= min ? pct(r) : null);
  switch (d.kind) {
    case 'unforced-max':
      return computeStats(rallies).me.unforcedErrors;
    case 'shot-errors-max':
      return d.shot ? (computeStats(rallies).me.errorsByShot[d.shot] ?? 0) : null;
    case 'winners-min':
      return computeStats(rallies).me.winners;
    case 'shot-winners-min':
      return d.shot ? (computeStats(rallies).me.winnersByShot[d.shot] ?? 0) : null;
    case 'serve-min':
      return fromRate(serviceStats(rallies, m.firstServer).onMyServe);
    case 'pressure-min':
      return fromRate(pressureStats(rallies).pressure, 3);
    case 'start-min':
      return fromRate(setPhases(rallies).start);
    case 'long-min':
      return fromRate(lengthStats(rallies).rows.find((r) => r.length === 'long')?.rate ?? { played: 0, won: 0 }, 3);
  }
}

/** Vérifie une consigne sur un match, en cours ou terminé. */
export function evaluateDirective(d: Directive, m: Match): Evaluation {
  const info = KINDS[d.kind];
  const value = measure(d, m);
  const actual = value === null ? null : info.percent ? `${value} %` : String(value);
  const finished = m.finished;

  if (value === null) return { directive: d, status: finished ? 'unknown' : 'ongoing', actual };

  // Un compteur à ne pas dépasser est perdu dès qu'il est dépassé ; un compteur à atteindre est gagné dès qu'il l'est.
  if (!info.percent) {
    if (info.direction === 'max') {
      if (value > d.value) return { directive: d, status: 'missed', actual };
      return { directive: d, status: finished ? 'met' : 'ongoing', actual };
    }
    if (value >= d.value) return { directive: d, status: 'met', actual };
    return { directive: d, status: finished ? 'missed' : 'ongoing', actual };
  }
  // Un pourcentage bouge jusqu'au dernier point : on ne le juge qu'à la fin.
  if (!finished) return { directive: d, status: 'ongoing', actual };
  return { directive: d, status: value >= d.value ? 'met' : 'missed', actual };
}

export function evaluatePlan(m: Match): Evaluation[] {
  return (m.plan ?? []).map((d) => evaluateDirective(d, m));
}

export interface PlanResult {
  /** consignes tenues */
  met: number;
  /** consignes vérifiables (tenues ou non) */
  judged: number;
  total: number;
}

export function summarizePlan(evals: Evaluation[]): PlanResult {
  return {
    met: evals.filter((e) => e.status === 'met').length,
    judged: evals.filter((e) => e.status === 'met' || e.status === 'missed').length,
    total: evals.length,
  };
}

export interface PlanHistoryRow extends PlanResult {
  id: string;
  date: string;
  opponent: string;
}

/** Matchs terminés avec un plan de jeu, du plus récent au plus ancien. */
export function planHistory(matches: Match[], n = 5): PlanHistoryRow[] {
  return matches
    .filter((m) => m.finished && m.plan?.length)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, n)
    .map((m) => ({ id: m.id, date: m.date, opponent: m.opponent, ...summarizePlan(evaluatePlan(m)) }));
}

/* ---------- Suggestions ---------- */

export interface Suggestion {
  directive: Directive;
  reason: string;
}

const round5 = (n: number) => Math.round(n / 5) * 5;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Consignes proposées d'après les derniers matchs : on vise un peu mieux que d'habitude, sur les points faibles. */
export function suggestDirectives(matches: Match[], n = 3): Suggestion[] {
  const played = matches
    .filter((m) => m.rallies.length >= 10)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);
  if (!played.length) return [];

  const count = played.length;
  const stats = computeStats(played.flatMap((m) => m.rallies));
  if (stats.detailed < 10) return [];
  const out: Suggestion[] = [];

  // Les taux sont calculés match par match (le service et les sets repartent de zéro) puis additionnés.
  const sum = (rate: (m: Match) => Rate): Rate =>
    played.reduce(
      (acc, m) => {
        const r = rate(m);
        return { played: acc.played + r.played, won: acc.won + r.won };
      },
      { played: 0, won: 0 },
    );

  const unforcedAvg = stats.me.unforcedErrors / count;
  if (stats.me.unforcedErrors > stats.me.winners) {
    out.push({
      directive: newDirective('unforced-max', undefined, Math.max(1, Math.floor(unforcedAvg * 0.8))),
      reason: `Tu fais en moyenne ${Math.round(unforcedAvg)} fautes directes par match, plus que de coups gagnants.`,
    });
  }

  const worst = (Object.entries(stats.me.errorsByShot) as [ShotType, number][]).sort((a, b) => b[1] - a[1])[0];
  if (worst && worst[1] >= 2) {
    out.push({
      directive: newDirective('shot-errors-max', worst[0], Math.max(1, Math.floor((worst[1] / count) * 0.7))),
      reason: `« ${SHOT_LABELS[worst[0]]} » est ton coup le plus fautif (${worst[1]} fautes sur ${count} match${count > 1 ? 's' : ''}).`,
    });
  }

  const serve = sum((m) => serviceStats(m.rallies, m.firstServer).onMyServe);
  const serveRate = pct(serve);
  if (serveRate !== null && serve.played >= 10 && serveRate < 55) {
    out.push({
      directive: newDirective('serve-min', undefined, clamp(round5(serveRate + 5), 5, 80)),
      reason: `Tu gagnes ${serveRate} % des points sur ton service.`,
    });
  }

  const pressure = sum((m) => pressureStats(m.rallies).pressure);
  const pressureRate = pct(pressure);
  if (pressureRate !== null && pressure.played >= 6 && pressureRate < 50) {
    out.push({
      directive: newDirective('pressure-min', undefined, 50),
      reason: `Tu gagnes ${pressureRate} % des points en fin de set serrée.`,
    });
  }

  const best = (Object.entries(stats.me.winnersByShot) as [ShotType, number][]).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] >= 3) {
    out.push({
      directive: newDirective('shot-winners-min', best[0], Math.max(2, Math.ceil(best[1] / count))),
      reason: `« ${SHOT_LABELS[best[0]]} » est ton arme (${best[1]} points gagnants) : cherche-la davantage.`,
    });
  }

  return out.slice(0, n);
}

/* ---------- Données importées ---------- */

const isKind = (v: unknown): v is DirectiveKind => typeof v === 'string' && v in KINDS;

/** Nettoie un plan lu depuis un fichier ou le stockage : consignes inconnues ou invalides retirées. */
export function sanitizePlan(raw: unknown): Directive[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Directive[] = [];
  for (const d of raw) {
    if (typeof d !== 'object' || d === null) continue;
    const { id, kind, shot, value } = d as Record<string, unknown>;
    if (!isKind(kind) || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const info = KINDS[kind];
    const validShot = typeof shot === 'string' && shot in SHOT_LABELS ? (shot as ShotType) : undefined;
    if (info.needsShot && !validShot) continue;
    out.push({
      id: typeof id === 'string' && id ? id : Math.random().toString(36).slice(2, 10),
      kind,
      ...(info.needsShot ? { shot: validShot } : {}),
      value: clamp(Math.round(value), 0, info.max),
    });
    if (out.length >= MAX_DIRECTIVES) break;
  }
  return out.length ? out : undefined;
}
