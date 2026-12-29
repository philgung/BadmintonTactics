import { useState } from 'react';
import { nextServer } from './analysis';
import { rallyFromPreset } from './presets';
import type { Preset } from './presets';
import { computeScore, newRallyId } from './scoring';
import type { Match, Rally, RallyLength, Side } from './types';

/** Logique de saisie des points, partagée par le direct et la saisie sur vidéo. */
export function useMatchEntry(match: Match, onChange: (m: Match) => void) {
  const [editingId, setEditingId] = useState<string | null>(null);
  /** Durée choisie pour le prochain point (remise à zéro après chaque point). */
  const [pendingLength, setPendingLength] = useState<RallyLength | undefined>(undefined);
  const score = computeScore(match.rallies, match.setsToWin);
  const current = score.sets[score.sets.length - 1];
  const over = Boolean(score.winner);
  const server = over ? undefined : nextServer(match.rallies, match.firstServer);
  const editing = match.rallies.find((r) => r.id === editingId);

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

  const addPreset = (winner: Side, preset: Preset) =>
    push({ ...rallyFromPreset(score.currentSet, winner, preset), ...(pendingLength ? { length: pendingLength } : {}) }, false);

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
  };
}
