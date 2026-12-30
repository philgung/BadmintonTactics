import { IconPlus } from './Icons';
import { OutcomeIcon, ShotIcon } from './ShotIcons';
import { PRESETS } from '../domain/presets';
import type { Preset } from '../domain/presets';
import type { Side } from '../domain/types';

interface Props {
  side: Side;
  /** Nom du joueur, pour le bouton « autre… ». */
  name: string;
  disabled?: boolean;
  onPreset: (preset: Preset) => void;
  /** Ajoute le point et ouvre le détail complet. */
  onOther: () => void;
}

/** Colonne de boutons Express d'un joueur : un toucher = un point complet. */
export function QuickColumn({ side, name, disabled, onPreset, onOther }: Props) {
  return (
    <div className={`quick-col ${side}`}>
      {PRESETS.map((p) => (
        <button key={p.label.me} className={`btn quick ${side}`} disabled={disabled} onClick={() => onPreset(p)}>
          <span className="qi">
            {p.outcome !== 'gagnant' && <OutcomeIcon outcome={p.outcome} size={14} />}
            <ShotIcon shot={p.shot} size={20} />
          </span>
          <span className="ql">{p.label[side]}</span>
        </button>
      ))}
      <button className={`btn quick other ${side}`} disabled={disabled} onClick={onOther}>
        <IconPlus size={16} />
        <span className="ql">{name} · autre…</span>
      </button>
    </div>
  );
}
