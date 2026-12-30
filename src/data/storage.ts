import { buildExport, createStore, goalKey, normalizeStore } from './accounts';
import type { Store } from './accounts';
import type { Match } from '../domain/types';
import { markBackup } from './backup';

/** Ancien format : liste de matchs, sans notion de compte. Conservé tel quel comme sauvegarde. */
const KEY_V1 = 'badminton-tactics:matches:v1';
const KEY_V2 = 'badminton-tactics:store:v2';
const LEGACY_GOAL_KEY = 'badminton-goal';

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadStore(): Store {
  const v2 = normalizeStore(readJson(KEY_V2));
  if (v2) return v2;

  // Migration : tous les matchs existants rejoignent un compte unique, avec l'objectif déjà défini.
  const v1 = readJson(KEY_V1);
  const store = createStore(Array.isArray(v1) ? (v1 as Match[]) : []);
  try {
    const goal = localStorage.getItem(LEGACY_GOAL_KEY);
    if (goal) localStorage.setItem(goalKey(store.activeId), goal);
  } catch {
    // stockage indisponible : l'objectif sera simplement à redéfinir
  }
  return store;
}

export function saveStore(store: Store): void {
  try {
    localStorage.setItem(KEY_V2, JSON.stringify(store));
  } catch {
    // stockage indisponible (navigation privée, quota) : on garde les données en mémoire
  }
}

/**
 * Exporte un compte (et ses matchs), ou tout si `accountId` est absent.
 * Renvoie false si l'utilisateur a annulé. Une sauvegarde complète (tous les comptes) remet à zéro le rappel.
 */
export async function exportData(store: Store, accountId?: string): Promise<boolean> {
  const file = buildExport(store, accountId);
  const label = accountId ? (file.accounts[0]?.name ?? 'compte') : 'tout';
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'compte';
  const json = JSON.stringify(file, null, 2);
  const fileName = `badminton-${slug}-${new Date().toISOString().slice(0, 10)}.json`;

  // Sur mobile : feuille de partage (enregistrer dans Fichiers, Drive, envoyer par mail…).
  const shareable = new File([json], fileName, { type: 'application/json' });
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [shareable] })) {
    try {
      await navigator.share({ files: [shareable], title: 'Sauvegarde Badminton Tactique' });
      if (!accountId || store.accounts.length === 1) markBackup();
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false; // l'utilisateur a annulé
    }
  }

  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  if (!accountId || store.accounts.length === 1) markBackup();
  return true;
}

export async function readImportFile(file: File): Promise<unknown> {
  return JSON.parse(await file.text());
}
