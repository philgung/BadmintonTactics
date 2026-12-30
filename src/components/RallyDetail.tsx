import { colLabels } from '../domain/hand';
import { lastHitterFor } from '../domain/stats';
import { LENGTH_LABELS, LENGTH_ORDER, SHOT_LABELS } from '../domain/types';
import type { Hand, Outcome, Rally, Roster, ShotType, Side } from '../domain/types';
import { Court } from './Court';
import { OutcomeIcon, ShotIcon } from './ShotIcons';

const SHOTS = Object.keys(SHOT_LABELS) as ShotType[];

export function outcomeChoices(winner: Side): { value: Outcome; label: string }[] {
  return winner === 'me'
    ? [
        { value: 'gagnant', label: 'Mon coup gagnant' },
        { value: 'faute-provoquee', label: 'Faute provoquée (adv.)' },
        { value: 'faute-directe', label: 'Faute directe (adv.)' },
      ]
    : [
        { value: 'gagnant', label: 'Coup gagnant adverse' },
        { value: 'faute-provoquee', label: 'Ma faute provoquée' },
        { value: 'faute-directe', label: 'Ma faute directe' },
      ];
}

interface Props {
  rally: Rally;
  /** Mains de jeu : affiche revers / coup droit sous la grille. */
  hands?: { me: Hand; opp: Hand };
  /** Double : noms des joueurs, pour indiquer qui a joué le dernier coup. */
  players?: Roster;
  onPatch: (patch: Partial<Rally>) => void;
  /** Appelé quand la zone est choisie : le détail est complet. */
  onDone: () => void;
}

/** Formulaire de détail d'un point : type de fin, dernier coup, zone de départ. */
export function RallyDetail({ rally, hands, players, onPatch, onDone }: Props) {
  const hitter = rally.outcome ? lastHitterFor(rally.winner, rally.outcome) : undefined;
  const labels = hitter && hands ? colLabels(hands[hitter]) : undefined;
  // Qui a joué le dernier coup : le joueur choisi en double, sinon l'équipe ou l'adversaire.
  const who =
    players && hitter
      ? rally.hitter !== undefined
        ? `par ${players[hitter][rally.hitter]}`
        : hitter === 'me'
          ? 'par ton équipe'
          : "par l'équipe adverse"
      : hitter === 'me'
        ? 'par toi'
        : "par l'adversaire";
  return (
    <>
      <p className="label">Comment s'est fini le point ?</p>
      <div className="chips">
        {outcomeChoices(rally.winner).map((o) => (
          <button
            key={o.value}
            className={`chip${rally.outcome === o.value ? ' on' : ''}`}
            onClick={() => onPatch({ outcome: o.value, lastHitter: lastHitterFor(rally.winner, o.value) })}
          >
            <OutcomeIcon outcome={o.value} size={16} />
            {o.label}
          </button>
        ))}
      </div>

      <p className="label">Durée de l'échange (facultatif)</p>
      <div className="chips">
        {LENGTH_ORDER.map((l) => (
          <button
            key={l}
            className={`chip${rally.length === l ? ' on' : ''}`}
            onClick={() => onPatch({ length: rally.length === l ? undefined : l })}
          >
            {LENGTH_LABELS[l]}
          </button>
        ))}
      </div>

      {rally.outcome && players && hitter && (
        <>
          <p className="label">Qui a joué ce coup ?</p>
          <div className="chips">
            {([0, 1] as const).map((i) => (
              <button
                key={i}
                className={`chip${rally.hitter === i ? ' on' : ''}`}
                onClick={() => onPatch({ hitter: rally.hitter === i ? undefined : i })}
              >
                {players[hitter][i]}
              </button>
            ))}
          </div>
        </>
      )}

      {rally.outcome && (
        <>
          <p className="label">Dernier coup joué ({who})</p>
          <div className="chips">
            {SHOTS.map((s) => (
              <button
                key={s}
                className={`chip${rally.shot === s ? ' on' : ''}`}
                onClick={() => onPatch({ shot: s })}
              >
                <ShotIcon shot={s} size={20} />
                {SHOT_LABELS[s]}
              </button>
            ))}
          </div>

          <p className="label">
            D'où est parti ce coup ? (demi-terrain {hitter === 'me' ? 'de toi' : "de l'adversaire"}, vu par lui)
          </p>
          <Court
            selected={rally.zone}
            colLabels={labels}
            onSelect={(zone) => {
              onPatch({ zone });
              onDone();
            }}
          />
        </>
      )}
    </>
  );
}
