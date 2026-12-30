import { backupStatus } from '../data/backup';

interface Props {
  now: number;
  lastBackup: number | null;
  snoozedUntil: number | null;
  matchCount: number;
  onBackup: () => void;
  onLater: () => void;
}

/** Bandeau d'accueil qui rappelle de sauvegarder les données (stockées uniquement sur cet appareil). */
export function BackupReminder({ now, lastBackup, snoozedUntil, matchCount, onBackup, onLater }: Props) {
  const status = backupStatus(now, lastBackup, matchCount, snoozedUntil);
  if (!status.due) return null;

  return (
    <div className="banner info backup-reminder" role="status">
      <p>
        {status.days === null
          ? 'Tes matchs ne sont jamais sauvegardés : ils ne sont que sur ce téléphone.'
          : `Dernière sauvegarde il y a ${status.days} jours.`}{' '}
        Un export prend quelques secondes (Drive, iCloud, e-mail…).
      </p>
      <div className="row-actions">
        <button className="btn primary" onClick={onBackup}>Sauvegarder maintenant</button>
        <button className="btn ghost" onClick={onLater}>Plus tard</button>
      </div>
    </div>
  );
}
