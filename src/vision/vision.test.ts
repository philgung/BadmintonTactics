import { describe, expect, it } from 'vitest';
import { detectHits } from './audio';
import { makeProjector, spot, validCorners } from './geometry';
import type { Col, Pt } from './geometry';
import { components, dilate, foreground, locatePlayers, medianBackground } from './players';
import type { Frame } from './players';
import { toRallies } from './importPoints';
import { assignPoints, findPoses, lengthFromHits, rallyHits, serverByDepth } from './rallies';
import type { Pose, Sample } from './rallies';

// Coins vus d'une caméra placée derrière le terrain : proche gauche, proche droit, lointain droit, lointain gauche.
const CORNERS: Pt[] = [
  { x: 0.1, y: 0.92 },
  { x: 0.9, y: 0.92 },
  { x: 0.68, y: 0.3 },
  { x: 0.32, y: 0.3 },
];

describe('géométrie', () => {
  it('envoie les coins de l’image sur les coins du terrain, et inversement', () => {
    const proj = makeProjector(CORNERS)!;
    const c = proj.toCourt(CORNERS[2]);
    expect(c.x).toBeCloseTo(610, 3);
    expect(c.y).toBeCloseTo(1340, 3);
    const back = proj.toImage(proj.toCourt({ x: 0.5, y: 0.6 }));
    expect(back.x).toBeCloseTo(0.5, 6);
    expect(back.y).toBeCloseTo(0.6, 6);
  });

  it('le centre du terrain est sur la ligne médiane et au filet', () => {
    const proj = makeProjector(CORNERS)!;
    const mid = proj.toImage({ x: 305, y: 670 });
    const c = proj.toCourt(mid);
    expect(c.x).toBeCloseTo(305, 3);
    expect(c.y).toBeCloseTo(670, 3);
    // par perspective, le filet est plus près du fond de l'image que du milieu des deux bords
    expect(mid.y).toBeLessThan((0.92 + 0.3) / 2);
  });

  it('refuse des coins mal ordonnés', () => {
    expect(validCorners(CORNERS)).toBe(true);
    expect(validCorners([CORNERS[1], CORNERS[0], CORNERS[3], CORNERS[2]])).toBe(false);
    expect(validCorners([CORNERS[0], CORNERS[2], CORNERS[1], CORNERS[3]])).toBe(false);
  });

  it('situe un point : moitié, colonne et distance au filet', () => {
    expect(spot({ x: 100, y: 400 })).toEqual({ end: 'near', col: 'left', depth: 270 });
    expect(spot({ x: 500, y: 900 })).toEqual({ end: 'far', col: 'right', depth: 230 });
  });
});

describe('détection des joueurs', () => {
  const W = 40;
  const H = 30;
  const frame = (rects: [number, number, number, number][], value = 220): Frame => {
    const data = new Uint8Array(W * H).fill(100);
    for (const [x0, y0, x1, y1] of rects) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) data[y * W + x] = value;
    }
    return { w: W, h: H, data };
  };

  it('retrouve un joueur proche et un joueur lointain, pieds compris', () => {
    const bg = medianBackground([frame([[2, 2, 6, 11]]), frame([[30, 20, 34, 29]]), frame([])]);
    expect(bg.data.every((v) => v === 100)).toBe(true);

    const mask = dilate(foreground(frame([[10, 20, 14, 29], [30, 2, 34, 11]]), bg), W, H, 0);
    const blobs = components(mask, W, H);
    expect(blobs).toHaveLength(2);

    // l'image est à l'endroit : le bas de l'image est le côté proche
    const players = locatePlayers(blobs, W, H, (p) => ({ x: p.x * 610, y: (1 - p.y) * 1340 }));
    expect(players.near!.x).toBeCloseTo(((12 + 0.5) / 40) * 610, 0);
    expect(players.near!.y).toBeCloseTo(0, 0);
    expect(players.far!.y).toBeCloseTo((1 - 12 / 30) * 1340, 0);
  });

  it('ignore le bruit minuscule et le décalage de luminosité global', () => {
    const bg = frame([]);
    const brighter: Frame = { w: W, h: H, data: bg.data.map((v) => v + 30) as unknown as Uint8Array };
    expect(foreground(brighter, bg).every((v) => v === 0)).toBe(true);
    const speck = foreground(frame([[5, 5, 6, 6]]), bg);
    expect(components(speck, W, H)).toHaveLength(0);
  });
});

describe('frappes dans le son', () => {
  const t = Array.from({ length: 400 }, (_, i) => i * 0.01);
  const noise = (i: number) => 0.001 + 0.0005 * ((i * 7) % 3);

  it('trouve les pics et fusionne les rebonds proches', () => {
    const v = t.map((_, i) => noise(i));
    v[100] = 0.3;
    v[105] = 0.2;
    v[200] = 0.4;
    const { hits, hasAudio } = detectHits(t, v);
    expect(hasAudio).toBe(true);
    expect(hits).toHaveLength(2);
    expect(hits[0]).toBeCloseTo(1.0, 2);
    expect(hits[1]).toBeCloseTo(2.0, 2);
  });

  it('un silence complet n’est pas du son', () => {
    expect(detectHits(t, t.map(() => 0))).toEqual({ hits: [], hasAudio: false });
  });
});

describe('durée de l’échange', () => {
  it('compte la chaîne de frappes qui suit le service', () => {
    const hits = [10.1, 11, 12, 13, 14, 30, 31];
    expect(rallyHits(hits, 10, 29)).toBe(5);
    expect(rallyHits(hits, 30, 40)).toBe(2);
    expect(rallyHits([20], 10, 40)).toBe(0);
  });

  it('classe en court, moyen, long', () => {
    expect(lengthFromHits(0)).toBeUndefined();
    expect(lengthFromHits(4)).toBe('court');
    expect(lengthFromHits(5)).toBe('moyen');
    expect(lengthFromHits(10)).toBe('long');
  });
});

/** Pose de service : le serveur est près du filet (250 cm), le receveur plus loin (350 cm). */
const pose = (t: number, nearCol: Col, serverNear: boolean): Pose => ({
  start: t,
  end: t + 2,
  nearCol,
  depthNear: serverNear ? 250 : 350,
  depthFar: serverNear ? 350 : 250,
});
const T = (k: number) => k * 10;

describe('gagnant du point', () => {
  const opts = { firstServer: 'me' as const, meNearAtStart: true, setsToWin: 2 };

  it('lit le gagnant dans la case et la profondeur du service suivant', () => {
    // moi, côté caméra, sers à 0-0 (case droite) ; je gagne deux points (1-0 : gauche, 2-0 : droite) ;
    // l'adversaire gagne ensuite deux points (0-1 : sa case gauche = droite de l'image, puis 0-2 : gauche de l'image).
    const poses = [
      pose(T(0), 'right', true),
      pose(T(1), 'left', true),
      pose(T(2), 'right', true),
      pose(T(3), 'left', false),
      pose(T(4), 'right', false),
      pose(T(5), 'left', true),
    ];
    // l'adversaire (lointain) a gagné 2 points puis je gagne : mon score passe à 3, je sers depuis ma case gauche
    const { points } = assignPoints(poses, [], opts);
    expect(points.map((p) => p.winner)).toEqual(['me', 'me', 'opp', 'opp', 'me', null]);
    // à 1-0 comme à 0-1 le serveur sert depuis la même case : seule la profondeur tranche
    expect(points[0].confidence).toBe('low');
    expect(points[1].confidence).toBe('high');
    expect(points[5].confidence).toBe('none');
  });

  it('change de côté à la fin d’un set', () => {
    const poses: Pose[] = [];
    for (let k = 0; k < 15; k++) poses.push(pose(T(k), k % 2 === 0 ? 'right' : 'left', true));
    // 15-0 : set gagné. Je sers de nouveau (0-0, case droite) mais je suis maintenant du côté lointain.
    poses.push(pose(T(15), 'right', false));
    const { points } = assignPoints(poses, [], opts);
    expect(points.slice(0, 15).every((p) => p.winner === 'me')).toBe(true);
  });

  it('change de côté à 8 points dans le set décisif', () => {
    const poses: Pose[] = [];
    for (let k = 0; k < 8; k++) poses.push(pose(T(k), k % 2 === 0 ? 'right' : 'left', true));
    // 8-0 : je sers (score pair : case droite) depuis le côté lointain, donc le joueur proche est à gauche de l'image
    poses.push(pose(T(8), 'right', false));
    const { points } = assignPoints(poses, [], { ...opts, setsToWin: 1 });
    expect(points.slice(0, 8).every((p) => p.winner === 'me')).toBe(true);
    expect(points[7].confidence).not.toBe('low');
  });

  it('retient la durée de l’échange depuis le son', () => {
    const poses = [pose(T(0), 'right', true), pose(T(1), 'left', true)];
    const hits = [2.2, 3, 3.8, 4.5, 5.2, 6, 20];
    const { points } = assignPoints(poses, hits, opts);
    expect(points[0].hits).toBe(6);
    expect(points[0].length).toBe('moyen');
  });

  it('s’arrête quand le match est terminé', () => {
    const poses: Pose[] = [];
    for (let k = 0; k < 15; k++) poses.push(pose(T(k), k % 2 === 0 ? 'right' : 'left', true));
    // 2e set : je suis du côté lointain et je gagne encore 15 points
    for (let j = 0; j < 15; j++) poses.push(pose(T(15 + j), j % 2 === 0 ? 'right' : 'left', false));
    // match gagné : les poses suivantes sont ignorées
    for (let k = 30; k < 33; k++) poses.push(pose(T(k), 'right', true));
    const { points, ignored } = assignPoints(poses, [], opts);
    expect(points).toHaveLength(30);
    expect(points.every((p) => p.winner === 'me')).toBe(true);
    expect(ignored).toBe(3);
  });

  it('serveur par la profondeur', () => {
    expect(serverByDepth(pose(0, 'left', true))).toBe('near');
    expect(serverByDepth(pose(0, 'left', false))).toBe('far');
    expect(serverByDepth({ ...pose(0, 'left', true), depthNear: 300, depthFar: 320 })).toBeNull();
  });
});

describe('poses de service à partir des positions', () => {
  const at = (nearCol: Col, depthNear: number, depthFar: number): Pick<Sample, 'near' | 'far'> => ({
    near: { x: nearCol === 'right' ? 460 : 150, y: 670 - depthNear },
    far: { x: nearCol === 'right' ? 150 : 460, y: 670 + depthFar },
  });

  /** Chaque point : 3 s immobiles, puis 3 s d'échange où les deux joueurs courent (ou, sans échange, le joueur proche sort du champ). */
  /** Déplacements désordonnés mais reproductibles (une alternance régulière donnerait une vitesse nulle). */
  let seed = 7;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const build = (poses: { col: Col; dn: number; df: number }[], rally = true): Sample[] => {
    const out: Sample[] = [];
    let t = 0;
    for (const p of poses) {
      for (let i = 0; i < 30; i++, t += 0.1) out.push({ t, ...at(p.col, p.dn, p.df) });
      for (let i = 0; i < 30; i++, t += 0.1) {
        out.push(
          rally
            ? { t, near: { x: 100 + rand() * 400, y: 300 }, far: { x: 100 + rand() * 400, y: 1000 } }
            : { t, far: at(p.col, p.dn, p.df).far },
        );
      }
    }
    return out;
  };

  it('trouve une pose avant chaque échange', () => {
    const poses = findPoses(
      build([
        { col: 'right', dn: 250, df: 350 },
        { col: 'left', dn: 250, df: 350 },
        { col: 'left', dn: 350, df: 250 },
      ]),
    );
    expect(poses).toHaveLength(3);
    expect(poses.map((p) => p.nearCol)).toEqual(['right', 'left', 'left']);
    expect(serverByDepth(poses[2])).toBe('far');
    expect(poses[0].end - poses[0].start).toBeGreaterThan(1.5);
  });

  it('fusionne deux poses sans échange entre elles', () => {
    const poses = findPoses(
      build(
        [
          { col: 'right', dn: 250, df: 350 },
          { col: 'right', dn: 250, df: 350 },
        ],
        false,
      ),
    );
    expect(poses).toHaveLength(1);
  });

  it('ignore des joueurs qui ne sont pas en diagonale', () => {
    const samples: Sample[] = [];
    for (let i = 0; i < 40; i++) samples.push({ t: i * 0.1, near: { x: 150, y: 400 }, far: { x: 150, y: 900 } });
    expect(findPoses(samples)).toHaveLength(0);
  });
});

describe('import des points proposés', () => {
  const pt = (index: number, winner: 'me' | 'opp' | null, extra = {}) => ({
    index,
    start: index * 10 + 0.04,
    end: index * 10 + 8,
    winner,
    confidence: 'high' as const,
    hits: 0,
    ...extra,
  });

  it('numérote les sets, garde la durée et l’instant vidéo', () => {
    const points = Array.from({ length: 16 }, (_, i) => pt(i, 'me', i === 0 ? { length: 'long' } : {}));
    const { rallies, ignored } = toRallies(points, {}, 2);
    expect(rallies).toHaveLength(16);
    expect(rallies[0]).toMatchObject({ set: 1, winner: 'me', length: 'long', videoAt: 0 });
    expect(rallies[14].set).toBe(1);
    expect(rallies[15].set).toBe(2);
    expect(ignored).toBe(0);
  });

  it('applique les corrections, ignore les points sans gagnant et ceux après la fin du match', () => {
    const points = [pt(0, 'me'), pt(1, 'me'), pt(2, null), ...Array.from({ length: 16 }, (_, i) => pt(3 + i, 'me'))];
    const { rallies, unknown, ignored } = toRallies(points, { 0: { winner: 'opp' }, 1: { skip: true }, 2: { winner: 'opp' } }, 1);
    expect(rallies[0].winner).toBe('opp');
    expect(rallies[1].winner).toBe('opp');
    expect(unknown).toBe(0);
    // 2 points pour l'adversaire, puis 15 gagnés par moi : set terminé à 15-2, il reste 1 point
    expect(rallies).toHaveLength(2 + 15);
    expect(ignored).toBe(1);
  });
});
