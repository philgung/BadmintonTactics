export type Side = 'me' | 'opp';

/** Nombre de sets à gagner pour remporter le match : 2 en match officiel, 1 à l'entraînement. */
export type SetsToWin = 1 | 2;

/** Main de jeu. */
export type Hand = 'right' | 'left';

export type ShotType =
  | 'service'
  | 'degage'
  | 'amorti'
  | 'smash'
  | 'filet'
  | 'lob'
  | 'pousse'
  | 'drive'
  | 'contre-amorti'
  | 'defense';

/** Durée de l'échange : court (1 à 4 coups), moyen (5 à 9), long (10 et plus). */
export type RallyLength = 'court' | 'moyen' | 'long';
export const LENGTH_ORDER: RallyLength[] = ['court', 'moyen', 'long'];
export const LENGTH_LABELS: Record<RallyLength, string> = {
  court: 'Court (1-4 coups)',
  moyen: 'Moyen (5-9)',
  long: 'Long (10+)',
};
export const LENGTH_SHORT: Record<RallyLength, string> = { court: 'Court', moyen: 'Moyen', long: 'Long' };

/** Comment le point s'est terminé, du point de vue de celui qui a joué le dernier coup. */
export type Outcome = 'gagnant' | 'faute-provoquee' | 'faute-directe';

/** Grille 3x3 d'un demi-terrain : ligne 0 = filet, 2 = fond ; colonne 0 = gauche, 2 = droite (vu du joueur). */
export interface Zone {
  row: 0 | 1 | 2;
  col: 0 | 1 | 2;
}

/** Type de consigne d'un plan de jeu (voir domain/gameplan.ts). */
export type DirectiveKind =
  | 'unforced-max'
  | 'shot-errors-max'
  | 'winners-min'
  | 'shot-winners-min'
  | 'serve-min'
  | 'pressure-min'
  | 'start-min'
  | 'long-min';

/** Une consigne mesurable du plan de jeu : un critère et son seuil (`value`), éventuellement pour un coup. */
export interface Directive {
  id: string;
  kind: DirectiveKind;
  shot?: ShotType;
  value: number;
}

export interface Rally {
  id: string;
  set: number;
  winner: Side;
  /** Joueur qui a frappé le dernier coup du point (coup gagnant ou coup fautif). */
  lastHitter?: Side;
  outcome?: Outcome;
  shot?: ShotType;
  /** Zone du terrain du dernier frappeur, d'où part le dernier coup. */
  zone?: Zone;
  /** Double : joueur de l'équipe du dernier frappeur (0 ou 1) qui a joué le dernier coup. */
  hitter?: 0 | 1;
  /** Durée de l'échange (facultatif). */
  length?: RallyLength;
  /** Instant du début de l'échange dans la vidéo du match (en secondes), quand le point vient de l'analyse vidéo. */
  videoAt?: number;
  note?: string;
  at: number;
}

/** Les deux joueurs de chaque équipe (double et double mixte). Le premier de `me` est le joueur du compte. */
export interface Roster {
  me: [string, string];
  opp: [string, string];
}

export interface Match {
  id: string;
  date: string;
  me: string;
  opponent: string;
  discipline: 'simple' | 'double' | 'mixte';
  /** Qui sert en premier au début du match (par défaut : moi). */
  firstServer?: Side;
  /** Double : les quatre joueurs. `me` et `opponent` portent alors les noms des équipes (« A / B »). */
  players?: Roster;
  /** Double : joueur de l'équipe au service qui sert le premier point (case droite), 0 ou 1. */
  firstServerIdx?: 0 | 1;
  /** Double : joueur de l'autre équipe qui reçoit le premier service (case droite), 0 ou 1. */
  firstReceiverIdx?: 0 | 1;
  /** Format du match (par défaut : 2 sets gagnants). */
  setsToWin?: SetsToWin;
  /** Plan de jeu appliqué à ce match : copie des consignes du compte au moment de la création. */
  plan?: Directive[];
  /** Compte (joueur suivi) auquel appartient ce match. */
  accountId?: string;
  /** Vidéo de ce match, stockée sur l'appareil (jamais exportée). Supprimée avec le match. */
  videoId?: string;
  /** Main de jeu de chaque joueur (par défaut : droitier). */
  myHand?: Hand;
  oppHand?: Hand;
  rallies: Rally[];
  finished: boolean;
  notes?: string;
}

export const SHOT_LABELS: Record<ShotType, string> = {
  service: 'Service',
  degage: 'Dégagé',
  amorti: 'Amorti',
  smash: 'Smash',
  filet: 'Filet',
  lob: 'Lob',
  pousse: 'Push',
  drive: 'Drive',
  'contre-amorti': 'Contre-amorti',
  defense: 'Défense / relance',
};

export const OUTCOME_LABELS: Record<Outcome, string> = {
  gagnant: 'Coup gagnant',
  'faute-provoquee': 'Faute provoquée',
  'faute-directe': 'Faute directe',
};
