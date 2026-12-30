/** Rappel de sauvegarde : l'export est manuel, on rappelle simplement de le faire de temps en temps. */

const KEY_LAST = 'badminton-tactics:last-backup';
const KEY_SNOOZE = 'badminton-tactics:backup-snooze';

const DAY = 24 * 60 * 60 * 1000;
/** Délai après lequel on rappelle de sauvegarder. */
export const BACKUP_EVERY_DAYS = 14;
/** « Plus tard » repousse le rappel de quelques jours. */
export const SNOOZE_DAYS = 3;

export interface BackupStatus {
  /** faut-il afficher le rappel ? */
  due: boolean;
  /** jours écoulés depuis la dernière sauvegarde (null : jamais sauvegardé) */
  days: number | null;
}

/**
 * Le rappel apparaît s'il y a des matchs à protéger et que la dernière sauvegarde date de
 * `BACKUP_EVERY_DAYS` jours ou plus (ou n'existe pas), sauf report en cours.
 */
export function backupStatus(
  now: number,
  lastBackup: number | null,
  matchCount: number,
  snoozedUntil: number | null = null,
): BackupStatus {
  const days = lastBackup === null ? null : Math.max(0, Math.floor((now - lastBackup) / DAY));
  const old = days === null || days >= BACKUP_EVERY_DAYS;
  const snoozed = snoozedUntil !== null && now < snoozedUntil;
  return { due: matchCount > 0 && old && !snoozed, days };
}

export const snoozeUntil = (now: number): number => now + SNOOZE_DAYS * DAY;

function readTime(key: string): number | null {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function writeTime(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // stockage indisponible : le rappel reviendra simplement
  }
}

export const readLastBackup = () => readTime(KEY_LAST);
export const markBackup = (now = Date.now()) => writeTime(KEY_LAST, now);
export const readSnooze = () => readTime(KEY_SNOOZE);
export const snooze = (now = Date.now()) => writeTime(KEY_SNOOZE, snoozeUntil(now));
