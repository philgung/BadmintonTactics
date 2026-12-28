import type { Match } from './types';

const KEY = 'badminton-tactics:matches:v1';

export function loadMatches(): Match[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Match[]) : [];
  } catch {
    return [];
  }
}

export function saveMatches(matches: Match[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(matches));
  } catch {
    // stockage indisponible (navigation privée, quota) : on garde les données en mémoire
  }
}

export function exportMatches(matches: Match[]): void {
  const blob = new Blob([JSON.stringify(matches, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `badminton-matchs-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importMatches(file: File): Promise<Match[]> {
  const data = JSON.parse(await file.text());
  if (!Array.isArray(data)) throw new Error('Fichier invalide');
  return data as Match[];
}
