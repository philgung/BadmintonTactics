import { buildExport, createStore, goalKey, normalizeStore } from './accounts';
import type { Store } from './accounts';
import type { Match } from './types';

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

/** Télécharge un compte (et ses matchs), ou tout si `accountId` est absent. */
export function exportData(store: Store, accountId?: string): void {
  const file = buildExport(store, accountId);
  const label = accountId ? (file.accounts[0]?.name ?? 'compte') : 'tout';
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'compte';
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `badminton-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function readImportFile(file: File): Promise<unknown> {
  return JSON.parse(await file.text());
}
