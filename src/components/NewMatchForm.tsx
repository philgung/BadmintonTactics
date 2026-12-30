import { useState } from 'react';
import type { Account } from '../accounts';
import { matchesAgainst } from '../analysis';
import { HAND_LABELS } from '../hand';
import { newRallyId } from '../scoring';
import type { Hand, Match, SetsToWin, Side } from '../types';
import { OpponentCard } from './OpponentCard';

interface Props {
  /** Compte actif : le match est saisi pour ce joueur. */
  account: Account;
  matches: Match[];
  onCreate: (m: Match) => void;
  onCancel: () => void;
}

/** Formulaire de création d'un match, affiché à la demande. */
export function NewMatchForm({ account, matches, onCreate, onCancel }: Props) {
  const [opponent, setOpponent] = useState('');
  const [discipline, setDiscipline] = useState<Match['discipline']>('simple');
  const [firstServer, setFirstServer] = useState<Side>('me');
  const [setsToWin, setSetsToWin] = useState<SetsToWin>(2);
  const history = matchesAgainst(matches, opponent);
  // Ma main vient du compte : elle se règle une fois pour toutes dans « Comptes ».
  const myHand: Hand = account.hand ?? 'right';
  const [oppHandPick, setOppHandPick] = useState<Hand | null>(null);
  const rememberedOppHand = [...history].reverse().find((m) => m.oppHand)?.oppHand;
  const oppHand = oppHandPick ?? rememberedOppHand ?? 'right';
  // Main de l'adversaire déjà connue (matchs précédents) : on ne la redemande pas, sauf pour la modifier.
  const [editOppHand, setEditOppHand] = useState(false);
  const oppHandKnown = rememberedOppHand !== undefined && !editOppHand;

  const create = () =>
    onCreate({
      id: newRallyId(),
      date: new Date().toISOString(),
      me: account.name,
      opponent: opponent.trim() || 'Adversaire',
      discipline,
      firstServer,
      setsToWin,
      myHand,
      oppHand,
      rallies: [],
      finished: false,
    });

  return (
    <div className="card">
      <div className="detail-head">
        <h2>Nouveau match</h2>
        <button className="link" onClick={onCancel}>Annuler</button>
      </div>
      <p className="muted small">
        Match de <strong>{account.name}</strong> ({HAND_LABELS[myHand]}, à modifier dans « Comptes »).
      </p>
      <label>
        Adversaire
        <input
          value={opponent}
          placeholder="Nom de l'adversaire"
          autoFocus
          onChange={(e) => {
            setOpponent(e.target.value);
            setOppHandPick(null);
            setEditOppHand(false);
          }}
        />
      </label>
      <OpponentCard name={opponent.trim()} history={history} defaultOpen />
      {oppHandKnown ? (
        <p className="small">
          {opponent.trim()} est <strong>{HAND_LABELS[oppHand]}</strong> (déjà enregistré).{' '}
          <button type="button" className="link" onClick={() => setEditOppHand(true)}>Modifier</button>
        </p>
      ) : (
        <label>
          Main de l'adversaire
          <select value={oppHand} onChange={(e) => setOppHandPick(e.target.value as Hand)}>
            <option value="right">{HAND_LABELS.right}</option>
            <option value="left">{HAND_LABELS.left}</option>
          </select>
        </label>
      )}
      <label>
        Qui sert en premier ?
        <select value={firstServer} onChange={(e) => setFirstServer(e.target.value as Side)}>
          <option value="me">Moi</option>
          <option value="opp">L'adversaire</option>
        </select>
      </label>
      <label>
        Format
        <select value={setsToWin} onChange={(e) => setSetsToWin(Number(e.target.value) as SetsToWin)}>
          <option value={2}>2 sets gagnants (match)</option>
          <option value={1}>1 set (entraînement)</option>
        </select>
      </label>
      <label>
        Discipline
        <select value={discipline} onChange={(e) => setDiscipline(e.target.value as Match['discipline'])}>
          <option value="simple">Simple</option>
          <option value="double">Double</option>
          <option value="mixte">Mixte</option>
        </select>
      </label>
      <button className="btn primary full" onClick={create}>Commencer</button>
    </div>
  );
}
