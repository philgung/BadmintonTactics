import { useState } from 'react';
import { nextServer } from '../domain/analysis';
import { isDoubles, serveStates } from '../domain/doubles';
import { rallyFromPreset } from '../domain/presets';
import type { Preset } from '../domain/presets';
import { computeScore, newRallyId } from '../domain/scoring';
import { lastHitterFor } from '../domain/stats';
import type { Match, Rally, RallyLength, Side } from '../domain/types';

/** Logique de saisie des points, partagée par le direct et la saisie sur vidéo. */
export function useMatchEntry(match: Match, onChange: (m: Match) => void) {
  const [editingId, setEditingId] = useState<string | null>(null);
  /** Durée choisie pour le prochain point (remise à zéro après chaque point). */
  const [pendingLength, setPendingLength] = useState<RallyLength | undefined>(undefined);
  /** Double : joueur de chaque équipe qui joue en ce moment (reste choisi d'un point à l'autre). */
  const [actor, setActor] = useState<{ me?: 0 | 1; opp?: 0 | 1 }>({});
  const doubles = isDoubles(match);
  const score = computeScore(match.rallies, match.setsToWin);
  const current = score.sets[score.sets.length - 1];
  const over = Boolean(score.winner);
  const server = over ? undefined : nextServer(match.rallies, match.firstServer);
  const editing = match.rallies.find((r) => r.id === editingId);
  /** Double : qui sert (et depuis quelle case), qui reçoit. */
  const serve = doubles && !over ? serveStates(match.rallies, match)[match.rallies.length] : undefined;

  const updateRally = (id: string, patch: Partial<Rally>) => {
    onChange({
      ...match,
      rallies: match.rallies.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  /** Ajoute un point ; `open` ouvre le panneau de détail dessus. */
  const push = (rally: Rally, open: boolean) => {
    if (over) return;
    const rallies = [...match.rallies, rally];
    const finished = Boolean(computeScore(rallies, match.setsToWin).winner);
    onChange({ ...match, rallies, finished });
    setPendingLength(undefined);
    setEditingId(open && !finished ? rally.id : null);
    navigator.vibrate?.(15);
  };

  const addPoint = (winner: Side, open: boolean) =>
    push(
      {
        id: newRallyId(),
        set: score.currentSet,
        winner,
        at: Date.now(),
        ...(pendingLength ? { length: pendingLength } : {}),
      },
      open,
    );

  const addPreset = (winner: Side, preset: Preset) => {
    const hitter = doubles ? actor[lastHitterFor(winner, preset.outcome)] : undefined;
    push(
      {
        ...rallyFromPreset(score.currentSet, winner, preset),
        ...(hitter !== undefined ? { hitter } : {}),
        ...(pendingLength ? { length: pendingLength } : {}),
      },
      false,
    );
  };

  const undo = () => {
    if (!match.rallies.length) return;
    onChange({ ...match, rallies: match.rallies.slice(0, -1), finished: false });
    setEditingId(null);
  };

  return {
    score,
    current,
    over,
    server,
    editing,
    setEditingId,
    updateRally,
    addPoint,
    addPreset,
    undo,
    pendingLength,
    setPendingLength,
    actor,
    setActor,
    serve,
  };
}
