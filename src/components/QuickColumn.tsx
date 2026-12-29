import { PRESETS } from '../presets';
import type { Preset } from '../presets';
import type { Side } from '../types';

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
          {p.label[side]}
        </button>
      ))}
      <button className={`btn quick other ${side}`} disabled={disabled} onClick={onOther}>
        +1 {name} · autre…
      </button>
    </div>
  );
}
