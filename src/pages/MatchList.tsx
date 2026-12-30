import { useMemo, useRef, useState } from 'react';
import type { Account } from '../data/accounts';
import { readLastBackup, readSnooze, snooze } from '../data/backup';
import { BackupReminder } from '../components/BackupReminder';
import { DashboardView } from '../components/DashboardView';
import { IconPlus, IconTrash } from '../components/Icons';
import { NewMatchForm } from '../components/NewMatchForm';
import { PlanCard } from '../components/PlanCard';
import { buildDashboard } from '../domain/dashboard';
import { isSingleSet } from '../domain/match';
import { matchOutcome, matchResultLabel } from '../domain/scoring';
import type { Directive, Match } from '../domain/types';

type DisciplineFilter = 'all' | Match['discipline'];
const DISCIPLINES: { value: Match['discipline']; label: string }[] = [
  { value: 'simple', label: 'Simple' },
  { value: 'double', label: 'Double' },
  { value: 'mixte', label: 'Mixte' },
];

interface Props {
  /** Compte actif : le match est saisi pour ce joueur. */
  account: Account;
  matches: Match[];
  onOpen: (id: string) => void;
  onCreate: (m: Match) => void;
  onDelete: (id: string) => void;
  onProgress: () => void;
  /** all = true : export de tous les comptes. Renvoie false si l'utilisateur annule. */
  onExport: (all: boolean) => Promise<boolean>;
  onPlanChange: (plan: Directive[]) => void;
  onImport: (file: File) => Promise<void>;
}

/** Nombre de matchs affichés avant « Voir tout ». */
const RECENT = 5;

const BADGE = { win: 'V', loss: 'D', live: '…' } as const;

export function MatchList({
  account,
  matches,
  onOpen,
  onCreate,
  onDelete,
  onProgress,
  onExport,
  onPlanChange,
  onImport,
}: Props) {
  const [creating, setCreating] = useState(false);
  const [now] = useState(() => Date.now());
  const [lastBackup, setLastBackup] = useState(readLastBackup);
  const [snoozedUntil, setSnoozedUntil] = useState(readSnooze);
  const doExport = async (all: boolean) => {
    await onExport(all);
    setLastBackup(readLastBackup());
  };
  const [showAll, setShowAll] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<DisciplineFilter>('all');
  // Les chiffres du tableau de bord ne mélangent pas simple et double : on peut les filtrer.
  const present = DISCIPLINES.filter((d) => matches.some((m) => m.discipline === d.value));
  const activeFilter = present.some((d) => d.value === filter) ? filter : 'all';
  const dashboard = useMemo(
    () => buildDashboard(activeFilter === 'all' ? matches : matches.filter((m) => m.discipline === activeFilter)),
    [matches, activeFilter],
  );
  const sorted = useMemo(() => [...matches].sort((a, b) => b.date.localeCompare(a.date)), [matches]);
  const shown = showAll ? sorted : sorted.slice(0, RECENT);

  return (
    <section>
      <div className="home-head">
        <div>
          <h2>{account.name}</h2>
          <p className="muted small">Tableau de bord</p>
        </div>
        {!creating && (
          <button className="btn primary" onClick={() => setCreating(true)}>
            <IconPlus size={18} /> Nouveau match
          </button>
        )}
      </div>

      {!creating && (
        <BackupReminder
          now={now}
          lastBackup={lastBackup}
          snoozedUntil={snoozedUntil}
          matchCount={matches.length}
          onBackup={() => void doExport(true)}
          onLater={() => {
            snooze();
            setSnoozedUntil(readSnooze());
          }}
        />
      )}

      {creating && (
        <NewMatchForm
          account={account}
          matches={matches}
          onCancel={() => setCreating(false)}
          onCreate={(m) => {
            setCreating(false);
            onCreate(m);
          }}
        />
      )}

      {present.length > 1 && (
        <div className="chips filter-chips" role="group" aria-label="Discipline">
          {[{ value: 'all' as const, label: 'Tout' }, ...present].map((d) => (
            <button
              key={d.value}
              className={`chip small${activeFilter === d.value ? ' on' : ''}`}
              onClick={() => setFilter(d.value)}
            >
              {d.label}
            </button>
          ))}
        </div>
      )}

      <DashboardView data={dashboard} onProgress={onProgress} />

      <PlanCard plan={account.plan ?? []} matches={matches} onChange={onPlanChange} />

      {sorted.length > 0 && (
        <>
          <h3>Derniers matchs</h3>
          <ul className="match-list">
            {shown.map((m) => {
              const o = matchOutcome(m);
              return (
                <li key={m.id} className="match-item">
                  <button className="match-open" onClick={() => onOpen(m.id)}>
                    <span className={`badge ${o}`}>{BADGE[o]}</span>
                    <span className="match-main">
                      <strong>vs {m.opponent}</strong>
                      <span className="muted small">
                        {new Date(m.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ·{' '}
                        {m.discipline}
                        {isSingleSet(m) ? ' · 1 set' : ''}
                      </span>
                    </span>
                    <span className="match-score">{matchResultLabel(m)}</span>
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Supprimer le match contre ${m.opponent}`}
                    title="Supprimer"
                    onClick={() => {
                      if (confirm(`Supprimer le match contre ${m.opponent} ?`)) onDelete(m.id);
                    }}
                  >
                    <IconTrash size={18} />
                  </button>
                </li>
              );
            })}
          </ul>
          {sorted.length > RECENT && (
            <button className="link" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Voir moins' : `Voir tous les matchs (${sorted.length})`}
            </button>
          )}
        </>
      )}

      <details className="data-actions">
        <summary>Sauvegarde des données</summary>
        <p className="muted small">
          Les données restent sur ce téléphone. L'export crée un fichier à enregistrer (Drive, iCloud, e-mail…) ;
          l'import le fusionne sans doublon. Les vidéos ne sont pas incluses.
        </p>
        <div className="row-actions">
          <button className="btn ghost" onClick={() => void doExport(false)} disabled={!matches.length}>
            Exporter ce compte
          </button>
          <button className="btn ghost" onClick={() => void doExport(true)}>Tout exporter</button>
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
      </details>
    </section>
  );
}
