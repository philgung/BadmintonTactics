import { useRef, useState } from 'react';
import type { Account } from '../accounts';
import { matchesAgainst } from '../analysis';
import { OpponentCard } from '../components/OpponentCard';
import { matchResultLabel, newRallyId } from '../scoring';
import { HAND_LABELS } from '../hand';
import type { Hand, Match, SetsToWin, Side } from '../types';

interface Props {
  /** Compte actif : le match est saisi pour ce joueur. */
  account: Account;
  matches: Match[];
  onOpen: (id: string) => void;
  onCreate: (m: Match) => void;
  onDelete: (id: string) => void;
  /** all = true : export de tous les comptes. */
  onExport: (all: boolean) => void;
  onImport: (file: File) => Promise<void>;
}

export function MatchList({ account, matches, onOpen, onCreate, onDelete, onExport, onImport }: Props) {
  const [opponent, setOpponent] = useState('');
  const [discipline, setDiscipline] = useState<Match['discipline']>('simple');
  const [firstServer, setFirstServer] = useState<Side>('me');
  const [setsToWin, setSetsToWin] = useState<SetsToWin>(2);
  const fileRef = useRef<HTMLInputElement>(null);
  const history = matchesAgainst(matches, opponent);
  // Ma main vient du compte : elle se règle une fois pour toutes dans « Comptes ».
  const myHand: Hand = account.hand ?? 'right';
  const [oppHandPick, setOppHandPick] = useState<Hand | null>(null);
  const rememberedOppHand = [...history].reverse().find((m) => m.oppHand)?.oppHand;
  const oppHand = oppHandPick ?? rememberedOppHand ?? 'right';
  // Main de l'adversaire déjà connue (matchs précédents) : on ne la redemande pas, sauf pour la modifier.
  const [editOppHand, setEditOppHand] = useState(false);
  const oppHandKnown = rememberedOppHand !== undefined && !editOppHand;

  const create = () => {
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
    setOpponent('');
    setOppHandPick(null);
    setEditOppHand(false);
  };

  return (
    <section>
      <div className="card">
        <h2>Nouveau match</h2>
        <p className="muted small">
          Match de <strong>{account.name}</strong> ({HAND_LABELS[myHand]}, à modifier dans « Comptes »).
        </p>
        <label>
          Adversaire
          <input
            value={opponent}
            placeholder="Nom de l'adversaire"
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

      <h2>Historique</h2>
      {matches.length === 0 && <p className="muted">Aucun match enregistré pour l'instant.</p>}
      <ul className="match-list">
        {[...matches].reverse().map((m) => (
          <li key={m.id} className="card match-item">
            <button className="match-open" onClick={() => onOpen(m.id)}>
              <strong>vs {m.opponent}</strong>
              <span className="muted small">
                {new Date(m.date).toLocaleDateString('fr-FR')} · {m.discipline} · {matchResultLabel(m)}
                {m.setsToWin === 1 ? ' · 1 set' : ''}
                {m.finished ? '' : ' · en cours'}
              </span>
            </button>
            <button
              className="link danger"
              onClick={() => {
                if (confirm(`Supprimer le match contre ${m.opponent} ?`)) onDelete(m.id);
              }}
            >
              Supprimer
            </button>
          </li>
        ))}
      </ul>

      <div className="row-actions">
        <button className="btn ghost" onClick={() => onExport(false)} disabled={!matches.length}>
          Exporter ce compte
        </button>
        <button className="btn ghost" onClick={() => onExport(true)}>Tout exporter</button>
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>Importer</button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            await onImport(f);
            e.target.value = '';
          }}
        />
      </div>
    </section>
  );
}
