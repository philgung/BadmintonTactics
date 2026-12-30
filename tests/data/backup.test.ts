import { describe, expect, it } from 'vitest';
import { BACKUP_EVERY_DAYS, backupStatus, snoozeUntil } from '../../src/data/backup';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 5, 30);

describe('rappel de sauvegarde', () => {
  it('ne rappelle rien s\'il n\'y a aucun match', () => {
    expect(backupStatus(now, null, 0).due).toBe(false);
  });

  it('rappelle si les données n\'ont jamais été sauvegardées', () => {
    expect(backupStatus(now, null, 3)).toEqual({ due: true, days: null });
  });

  it('ne rappelle pas juste après une sauvegarde', () => {
    expect(backupStatus(now, now - 2 * DAY, 3)).toEqual({ due: false, days: 2 });
  });

  it('rappelle à partir de 14 jours', () => {
    expect(backupStatus(now, now - (BACKUP_EVERY_DAYS - 1) * DAY, 3).due).toBe(false);
    expect(backupStatus(now, now - BACKUP_EVERY_DAYS * DAY, 3)).toEqual({ due: true, days: BACKUP_EVERY_DAYS });
  });

  it('respecte « Plus tard » puis rappelle', () => {
    const until = snoozeUntil(now);
    expect(backupStatus(now + DAY, null, 3, until).due).toBe(false);
    expect(backupStatus(until + 1, null, 3, until).due).toBe(true);
  });

  it('tolère une date de sauvegarde dans le futur (horloge modifiée)', () => {
    expect(backupStatus(now, now + 5 * DAY, 3)).toEqual({ due: false, days: 0 });
  });
});
