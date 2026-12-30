import { useState } from 'react';
import type { Account } from '../accounts';
import { matchesAgainst } from '../analysis';
import { HAND_LABELS } from '../hand';
import { newRallyId } from '../scoring';
import type { Hand, Match, Roster, SetsToWin, Side } from '../types';
import { OpponentCard } from './OpponentCard';

interface Props {
  /** Compte actif : le match est saisi pour ce joueur. */
  account: Account;
  matches: Match[];
  onCreate: (m: Match) => void;
  onCancel: () => void;
}

/** Nom d'équipe : les deux noms, dans l'ordre alphabétique pour retrouver la même paire d'un match à l'autre. */
const pairLabel = (a: string, b: string) => [a, b].sort((x, y) => x.localeCompare(y, 'fr')).join(' / ');

/** Formulaire de création d'un match, affiché à la demande. */
export function NewMatchForm({ account, matches, onCreate, onCancel }: Props) {
  const [discipline, setDiscipline] = useState<Match['discipline']>('simple');
  const doubles = discipline !== 'simple';

  const [opponent, setOpponent] = useState('');
  const [partner, setPartner] = useState('');
  const [opp1, setOpp1] = useState('');
  const [opp2, setOpp2] = useState('');
  // Au double : joueur qui sert en premier (équipe + rang) et joueur adverse qui reçoit.
  const [server, setServer] = useState<`${Side}${0 | 1}`>('me0');
  const [receiverIdx, setReceiverIdx] = useState<0 | 1>(0);
  const [firstServer, setFirstServer] = useState<Side>('me');
  const [setsToWin, setSetsToWin] = useState<SetsToWin>(2);

  const partnerName = partner.trim() || 'Partenaire';
  const names: Roster = {
    me: [account.name, partnerName],
    opp: [opp1.trim() || 'Adversaire 1', opp2.trim() || 'Adversaire 2'],
  };
  const opponentLabel = doubles
    ? opp1.trim() && opp2.trim()
      ? pairLabel(opp1.trim(), opp2.trim())
      : ''
    : opponent;
  const servingSide: Side = doubles ? (server.startsWith('me') ? 'me' : 'opp') : firstServer;
  const receivingSide: Side = servingSide === 'me' ? 'opp' : 'me';

  const history = matchesAgainst(matches, opponentLabel);
  // Ma main vient du compte : elle se règle une fois pour toutes dans « Comptes ».
  const myHand: Hand = account.hand ?? 'right';
  const [oppHandPick, setOppHandPick] = useState<Hand | null>(null);
  const rememberedOppHand = [...history].reverse().find((m) => m.oppHand)?.oppHand;
  const oppHand = oppHandPick ?? rememberedOppHand ?? 'right';
  // Main de l'adversaire déjà connue (matchs précédents) : on ne la redemande pas, sauf pour la modifier.
  const [editOppHand, setEditOppHand] = useState(false);
  const oppHandKnown = rememberedOppHand !== undefined && !editOppHand;

  const create = () => {
    const base = { id: newRallyId(), date: new Date().toISOString(), discipline, setsToWin, myHand, rallies: [], finished: false };
    if (!doubles) {
      onCreate({ ...base, me: account.name, opponent: opponent.trim() || 'Adversaire', firstServer, oppHand });
      return;
    }
    onCreate({
      ...base,
      me: `${names.me[0]} / ${names.me[1]}`,
      opponent: pairLabel(names.opp[0], names.opp[1]),
      players: names,
      firstServer: servingSide,
      firstServerIdx: Number(server[server.length - 1]) as 0 | 1,
      firstReceiverIdx: receiverIdx,
    });
  };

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
        Discipline
        <select value={discipline} onChange={(e) => setDiscipline(e.target.value as Match['discipline'])}>
          <option value="simple">Simple</option>
          <option value="double">Double</option>
          <option value="mixte">Double mixte</option>
        </select>
      </label>

      {doubles ? (
        <>
          <label>
            {discipline === 'mixte' ? 'Ta partenaire ou ton partenaire' : 'Ton partenaire'}
            <input value={partner} placeholder="Nom du partenaire" onChange={(e) => setPartner(e.target.value)} />
          </label>
          <label>
            Adversaire 1
            <input value={opp1} placeholder="Nom" onChange={(e) => setOpp1(e.target.value)} />
          </label>
          <label>
            Adversaire 2
            <input value={opp2} placeholder="Nom" onChange={(e) => setOpp2(e.target.value)} />
          </label>
          <OpponentCard name={opponentLabel} history={history} defaultOpen showHand={false} />
          <label>
            Qui sert en premier ? (depuis la case droite)
            <select value={server} onChange={(e) => setServer(e.target.value as typeof server)}>
              <option value="me0">{names.me[0]}</option>
              <option value="me1">{names.me[1]}</option>
              <option value="opp0">{names.opp[0]}</option>
              <option value="opp1">{names.opp[1]}</option>
            </select>
          </label>
          <label>
            Qui reçoit en premier ? (case droite de {receivingSide === 'me' ? 'ton équipe' : "l'équipe adverse"})
            <select value={receiverIdx} onChange={(e) => setReceiverIdx(Number(e.target.value) as 0 | 1)}>
              <option value={0}>{names[receivingSide][0]}</option>
              <option value={1}>{names[receivingSide][1]}</option>
            </select>
          </label>
        </>
      ) : (
        <>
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
        </>
      )}

      <label>
        Format
        <select value={setsToWin} onChange={(e) => setSetsToWin(Number(e.target.value) as SetsToWin)}>
          <option value={2}>2 sets gagnants (match)</option>
          <option value={1}>1 set (entraînement)</option>
        </select>
      </label>
      <button className="btn primary full" onClick={create}>Commencer</button>
    </div>
  );
}
