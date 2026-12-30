import { INTERVAL_POINTS, setWinner } from '../scoring';
import type { RallyLength, Side } from '../types';
import { insideCourt, opposite, spot } from './geometry';
import type { Col, Pt } from './geometry';

/**
 * Découpage de la vidéo en points, à partir de la position des deux joueurs (en cm sur le terrain) et des frappes.
 *
 * Idée : avant chaque service, les deux joueurs sont immobiles, en diagonale. Entre deux de ces « poses de service »
 * il y a exactement un échange. Le gagnant d'un échange est celui qui sert ensuite : il suffit de repérer, dans
 * la pose suivante, lequel des deux joueurs est le serveur.
 */
export interface Sample {
  /** instant dans la vidéo, en secondes */
  t: number;
  near?: Pt;
  far?: Pt;
}

/** Fenêtre (s) sur laquelle on mesure la vitesse d'un joueur. */
export const SPEED_WINDOW = 0.5;
/** En dessous de cette vitesse (cm/s), un joueur est considéré immobile. */
export const STILL_SPEED = 100;
/** Au dessus de cette vitesse (cm/s), il y a de l'action. */
export const ACTIVE_SPEED = 140;
/** Durée minimale (s) d'immobilité pour une pose de service. */
export const POSE_MIN = 1;
/** Trou de détection toléré (s) à l'intérieur d'une pose. */
export const POSE_GAP = 0.4;
/** Distance minimale au filet (cm) d'un joueur prêt à servir ou à recevoir. */
export const MIN_DEPTH = 150;
/** Écart de profondeur (cm) à partir duquel on dit que l'un est plus près du filet que l'autre. */
export const DEPTH_MARGIN = 40;
/** Écart maximal (s) entre deux frappes d'un même échange. */
export const HIT_CHAIN_GAP = 2.5;

export interface Pose {
  start: number;
  end: number;
  /** colonne (vue caméra) du joueur proche */
  nearCol: Col;
  /** distance au filet de chaque joueur (cm) */
  depthNear: number;
  depthFar: number;
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};

/** Vitesse de chaque joueur (cm/s) sur la fenêtre qui précède chaque échantillon, ou null si inconnue. */
function speeds(samples: Sample[], key: 'near' | 'far'): (number | null)[] {
  const out: (number | null)[] = [];
  let j = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    while (j + 1 < i && samples[j + 1].t <= s.t - SPEED_WINDOW) j++;
    const p = s[key];
    const q = samples[j][key];
    if (!p || !q || samples[j].t > s.t - SPEED_WINDOW) {
      out.push(null);
      continue;
    }
    out.push(Math.hypot(p.x - q.x, p.y - q.y) / (s.t - samples[j].t));
  }
  return out;
}

/** Poses de service : joueurs immobiles, chacun dans sa moitié, dans des cases de service en diagonale. */
export function findPoses(samples: Sample[], hits: number[] = [], hasAudio = false): Pose[] {
  const vn = speeds(samples, 'near');
  const vf = speeds(samples, 'far');

  const raw: Pose[] = [];
  let run: { start: number; last: number; cols: Col[]; dn: number[]; df: number[] } | null = null;
  const close = () => {
    if (run && run.last - run.start >= POSE_MIN) {
      const left = run.cols.filter((c) => c === 'left').length;
      raw.push({
        start: run.start,
        end: run.last,
        nearCol: left * 2 >= run.cols.length ? 'left' : 'right',
        depthNear: median(run.dn),
        depthFar: median(run.df),
      });
    }
    run = null;
  };

  for (let i = 0; i < samples.length; i++) {
    const { t, near, far } = samples[i];
    let ready = false;
    if (near && far && vn[i] !== null && vf[i] !== null && vn[i]! < STILL_SPEED && vf[i]! < STILL_SPEED) {
      const sn = spot(near);
      const sf = spot(far);
      ready =
        sn.end === 'near' &&
        sf.end === 'far' &&
        sn.depth >= MIN_DEPTH &&
        sf.depth >= MIN_DEPTH &&
        insideCourt(near, 20) &&
        insideCourt(far, 20) &&
        sn.col !== sf.col;
      if (ready) {
        if (run && t - run.last > POSE_GAP) close();
        run ??= { start: t, last: t, cols: [], dn: [], df: [] };
        run.last = t;
        run.cols.push(sn.col);
        run.dn.push(sn.depth);
        run.df.push(sf.depth);
      }
    }
    if (!ready && run && t - run.last > POSE_GAP) close();
  }
  close();

  // Deux poses consécutives sans échange entre elles (simple attente) n'en font qu'une.
  const poses: Pose[] = [];
  for (const p of raw) {
    const prev = poses[poses.length - 1];
    if (!prev) {
      poses.push(p);
      continue;
    }
    let active = p.nearCol !== prev.nearCol;
    if (!active && hasAudio) active = hits.some((h) => h >= prev.end - 0.3 && h <= p.start);
    if (!active) {
      for (let i = 0; i < samples.length && !active; i++) {
        const t = samples[i].t;
        if (t <= prev.end || t >= p.start) continue;
        active = (vn[i] ?? 0) >= ACTIVE_SPEED || (vf[i] ?? 0) >= ACTIVE_SPEED;
      }
    }
    if (active && p.start - prev.end >= 1) poses.push(p);
    else poses[poses.length - 1] = { ...p, start: prev.start };
  }
  return poses;
}

/** Joueur le plus proche du filet dans la pose : probablement le serveur. */
export function serverByDepth(p: Pose): 'near' | 'far' | null {
  if (p.depthNear < p.depthFar - DEPTH_MARGIN) return 'near';
  if (p.depthFar < p.depthNear - DEPTH_MARGIN) return 'far';
  return null;
}

/** Nombre de frappes de l'échange qui commence à `start` : chaîne de frappes espacées de moins de 2,5 s. */
export function rallyHits(hits: number[], start: number, limit: number): number {
  let n = 0;
  let last: number | null = null;
  for (const h of hits) {
    if (h < start - 0.5) continue;
    if (h > limit) break;
    if (last === null && h - start > 4) break;
    if (last !== null && h - last > HIT_CHAIN_GAP) break;
    n += 1;
    last = h;
  }
  return n;
}

export function lengthFromHits(n: number): RallyLength | undefined {
  if (n <= 0) return undefined;
  return n <= 4 ? 'court' : n <= 9 ? 'moyen' : 'long';
}

export type Confidence = 'high' | 'medium' | 'low' | 'none';

export interface DetectedPoint {
  index: number;
  /** début de l'échange (fin de la pose de service) */
  start: number;
  /** début de la pose suivante */
  end: number;
  /** null : inconnu (dernier point de la vidéo) */
  winner: Side | null;
  confidence: Confidence;
  hits: number;
  length?: RallyLength;
}

export interface AssignOptions {
  /** qui sert le premier point de la vidéo */
  firstServer: Side;
  /** le joueur du compte est côté caméra au début */
  meNearAtStart: boolean;
  setsToWin: number;
}

interface State {
  a: number;
  b: number;
  setsWon: { me: number; opp: number };
  /** le joueur du compte est actuellement côté caméra */
  meNear: boolean;
  /** changement de côté déjà fait dans le set décisif */
  swapped: boolean;
  over: boolean;
}

/** Score et côtés après un point. Le serveur suivant est le gagnant ; il sert depuis la case de son score. */
function advance(s: State, w: Side, setsToWin: number) {
  const decider = s.setsWon.me === setsToWin - 1 && s.setsWon.opp === setsToWin - 1;
  let a = s.a + (w === 'me' ? 1 : 0);
  let b = s.b + (w === 'opp' ? 1 : 0);
  const setsWon = { ...s.setsWon };
  let meNear = s.meNear;
  let swapped = s.swapped;
  let over = false;
  let serverScore = w === 'me' ? a : b;
  const setW = setWinner(a, b);
  if (setW) {
    setsWon[setW] += 1;
    over = setsWon[setW] >= setsToWin;
    a = 0;
    b = 0;
    meNear = !meNear;
    swapped = false;
    serverScore = 0;
  } else if (decider && !swapped && Math.max(a, b) >= INTERVAL_POINTS) {
    meNear = !meNear;
    swapped = true;
  }
  const next: State = { a, b, setsWon, meNear, swapped, over };
  return { next, serverNear: w === 'me' ? meNear : !meNear, serverScore };
}

/**
 * Attribue un gagnant à chaque échange. Pour chacun, on essaie les deux hypothèses (« moi » ou « adversaire » a
 * gagné) et on compare à la pose suivante :
 *  - la case : le serveur sert depuis la case droite si son score est pair, gauche sinon ;
 *  - la profondeur : le serveur est en général plus près du filet que le receveur.
 * Les côtés changent à chaque set et à la pause du set décisif.
 */
export function assignPoints(
  poses: Pose[],
  hits: number[],
  opts: AssignOptions,
): { points: DetectedPoint[]; ignored: number } {
  let state: State = { a: 0, b: 0, setsWon: { me: 0, opp: 0 }, meNear: opts.meNearAtStart, swapped: false, over: false };
  let server: Side = opts.firstServer;
  const points: DetectedPoint[] = [];
  let ignored = 0;

  for (let k = 0; k < poses.length; k++) {
    if (state.over) {
      ignored = poses.length - k;
      break;
    }
    const start = poses[k].end;
    const nextPose = poses[k + 1];
    const limit = nextPose ? nextPose.start : start + 60;
    const count = rallyHits(hits, start, limit);
    const base = { index: k, start, end: nextPose ? nextPose.start : start, hits: count, length: lengthFromHits(count) };

    if (!nextPose) {
      points.push({ ...base, winner: null, confidence: 'none' });
      break;
    }

    const depth = serverByDepth(nextPose);
    const evaluate = (w: Side) => {
      const { next, serverNear, serverScore } = advance(state, w, opts.setsToWin);
      const own: Col = serverNear ? 'right' : 'left';
      const serverCol: Col = serverScore % 2 === 0 ? own : opposite(own);
      const expectedNearCol: Col = serverNear ? serverCol : opposite(serverCol);
      const lat = nextPose.nearCol === expectedNearCol ? 1 : -1;
      const dep = depth === null ? 0 : (depth === 'near') === serverNear ? 1 : -1;
      return { next, score: 2 * lat + dep };
    };
    const me = evaluate('me');
    const opp = evaluate('opp');
    const diff = me.score - opp.score;
    const winner: Side = diff > 0 ? 'me' : diff < 0 ? 'opp' : server;
    const gap = Math.abs(diff);
    const confidence: Confidence = gap >= 5 ? 'high' : gap >= 3 ? 'medium' : 'low';

    points.push({ ...base, winner, confidence });
    state = winner === 'me' ? me.next : opp.next;
    server = winner;
  }
  return { points, ignored };
}
