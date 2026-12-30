import type { Zone } from '../domain/types';

interface Props {
  /** Grille de comptes [ligne][colonne] pour une carte de chaleur. */
  heat?: number[][];
  selected?: Zone;
  onSelect?: (z: Zone) => void;
  tone?: 'good' | 'bad' | 'neutral';
  caption?: string;
  /** Libellés sous chaque colonne (ex. revers / centre / coup droit). */
  colLabels?: string[];
}

/** Demi-terrain vu par le joueur : filet en haut, fond de court en bas. */
export function Court({ heat, selected, onSelect, tone = 'neutral', caption, colLabels }: Props) {
  const max = heat ? Math.max(1, ...heat.flat()) : 1;
  return (
    <figure className="court-wrap">
      <div className="court-net">filet</div>
      <div className={`court tone-${tone}`}>
        {[0, 1, 2].map((row) =>
          [0, 1, 2].map((col) => {
            const count = heat?.[row][col] ?? 0;
            const isSel = selected?.row === row && selected?.col === col;
            const style = heat ? { ['--heat' as string]: String(count / max) } : undefined;
            return (
              <button
                key={`${row}-${col}`}
                type="button"
                className={`cell${isSel ? ' selected' : ''}${heat ? ' heat' : ''}`}
                style={style}
                disabled={!onSelect}
                onClick={() => onSelect?.({ row: row as Zone['row'], col: col as Zone['col'] })}
                aria-label={`Zone ligne ${row + 1}, colonne ${col + 1}`}
              >
                {heat && count > 0 ? count : ''}
              </button>
            );
          }),
        )}
      </div>
      {colLabels && (
        <div className="court-cols">
          {colLabels.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
      )}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
