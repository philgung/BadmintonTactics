import { useState } from 'react';
import { HAND_LABELS } from '../domain/hand';
import type { Store } from '../data/accounts';
import type { Hand } from '../domain/types';

interface Props {
  store: Store;
  onSwitch: (id: string) => void;
  onAdd: (name: string, hand: Hand) => void;
  onRename: (id: string, name: string) => void;
  onHand: (id: string, hand: Hand) => void;
  onDelete: (id: string) => void;
}

/** Gestion des comptes : un compte par joueur dont on saisit les matchs. */
export function Accounts({ store, onSwitch, onAdd, onRename, onHand, onDelete }: Props) {
  const [name, setName] = useState('');
  const [hand, setHand] = useState<Hand>('right');
  const count = (id: string) => store.matches.filter((m) => m.accountId === id).length;

  return (
    <section>
      <h2>Comptes</h2>
      <p className="muted small">
        Un compte regroupe les matchs, adversaires, statistiques et la progression d'un joueur. Les données restent
        sur cet appareil.
      </p>

      <ul className="match-list">
        {store.accounts.map((a) => {
          const active = a.id === store.activeId;
          return (
            <li key={a.id} className={`card account${active ? ' active' : ''}`}>
              <div className="account-head">
                <strong>{a.name}</strong>
                {active ? <span className="ok small">compte actif</span> : (
                  <button className="btn primary" onClick={() => onSwitch(a.id)}>Utiliser</button>
                )}
              </div>
              <p className="muted small">{count(a.id)} match(s)</p>
              <div className="goal-row">
                <label>
                  Main de jeu
                  <select value={a.hand ?? 'right'} onChange={(e) => onHand(a.id, e.target.value as Hand)}>
                    <option value="right">{HAND_LABELS.right}</option>
                    <option value="left">{HAND_LABELS.left}</option>
                  </select>
                </label>
              </div>
              <div className="row-actions">
                <button
                  className="link"
                  onClick={() => {
                    const next = prompt('Nouveau nom du compte', a.name);
                    if (next !== null && next.trim()) onRename(a.id, next);
                  }}
                >
                  Renommer
                </button>
                {store.accounts.length > 1 && (
                  <button
                    className="link danger"
                    onClick={() => {
                      if (confirm(`Supprimer le compte « ${a.name} » et ses ${count(a.id)} match(s) ? Cette action est définitive.`)) {
                        onDelete(a.id);
                      }
                    }}
                  >
                    Supprimer
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="card">
        <h3>Nouveau compte</h3>
        <label>
          Nom du joueur
          <input value={name} placeholder="Ex. Camille" onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Main de jeu
          <select value={hand} onChange={(e) => setHand(e.target.value as Hand)}>
            <option value="right">{HAND_LABELS.right}</option>
            <option value="left">{HAND_LABELS.left}</option>
          </select>
        </label>
        <button
          className="btn primary full"
          disabled={!name.trim()}
          onClick={() => {
            onAdd(name, hand);
            setName('');
          }}
        >
          Créer et utiliser ce compte
        </button>
      </div>
    </section>
  );
}
