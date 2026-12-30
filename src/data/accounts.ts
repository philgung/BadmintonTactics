import { newRallyId } from '../domain/scoring';
import { sanitizePlan } from '../domain/gameplan';
import type { Directive, Hand, Match } from '../domain/types';

/** Un compte = un joueur dont on saisit les matchs. Local à l'appareil, sans connexion. */
export interface Account {
  id: string;
  name: string;
  /** Main de jeu du joueur, proposée par défaut à la création d'un match. */
  hand?: Hand;
  /** Plan de jeu proposé pour le prochain match (copié dans chaque nouveau match). */
  plan?: Directive[];
}

export interface Store {
  accounts: Account[];
  activeId: string;
  matches: Match[];
}

export interface ExportFile {
  version: 2;
  accounts: Account[];
  matches: Match[];
}

export const DEFAULT_ACCOUNT_NAME = 'Moi';

/** Les vidéos restent sur l'appareil : le lien avec le match n'est ni exporté ni importé. */
const withoutVideo = (m: Match): Match => {
  const { videoId, ...rest } = m;
  return rest;
};

/** Clé de stockage de l'objectif de progression, propre à chaque compte. */
export const goalKey = (accountId: string) => `badminton-goal:${accountId}`;

const cleanName = (name: string) => name.trim() || DEFAULT_ACCOUNT_NAME;

/** Crée un store avec un compte unique qui reprend tous les matchs donnés (migration ou premier lancement). */
export function createStore(matches: Match[] = []): Store {
  const account: Account = {
    id: newRallyId(),
    name: cleanName(matches[0]?.me ?? ''),
    hand: matches.find((m) => m.myHand)?.myHand,
  };
  return {
    accounts: [account],
    activeId: account.id,
    matches: matches.map((m) => ({ ...m, accountId: account.id })),
  };
}

export function accountMatches(store: Store, accountId: string = store.activeId): Match[] {
  return store.matches.filter((m) => m.accountId === accountId);
}

export function activeAccount(store: Store): Account {
  return store.accounts.find((a) => a.id === store.activeId) ?? store.accounts[0];
}

export function setActive(store: Store, id: string): Store {
  return store.accounts.some((a) => a.id === id) ? { ...store, activeId: id } : store;
}

/** Ajoute un compte et le rend actif. */
export function addAccount(store: Store, name: string, hand?: Hand): Store {
  const account: Account = { id: newRallyId(), name: cleanName(name), hand };
  return { ...store, accounts: [...store.accounts, account], activeId: account.id };
}

/** Renomme un compte ; les matchs de ce compte reprennent le nouveau nom. */
export function renameAccount(store: Store, id: string, name: string): Store {
  const clean = cleanName(name);
  return {
    ...store,
    accounts: store.accounts.map((a) => (a.id === id ? { ...a, name: clean } : a)),
    matches: store.matches.map((m) => (m.accountId === id ? { ...m, me: clean } : m)),
  };
}

export function setAccountHand(store: Store, id: string, hand: Hand): Store {
  return { ...store, accounts: store.accounts.map((a) => (a.id === id ? { ...a, hand } : a)) };
}

/** Définit le plan de jeu du compte (liste vide : aucun plan). */
export function setAccountPlan(store: Store, id: string, plan: Directive[]): Store {
  return {
    ...store,
    accounts: store.accounts.map((a) => (a.id === id ? { ...a, plan: plan.length ? plan : undefined } : a)),
  };
}

/** Supprime un compte et ses matchs. Le dernier compte ne peut pas être supprimé. */
export function deleteAccount(store: Store, id: string): Store {
  if (store.accounts.length <= 1 || !store.accounts.some((a) => a.id === id)) return store;
  const accounts = store.accounts.filter((a) => a.id !== id);
  return {
    accounts,
    activeId: store.activeId === id ? accounts[0].id : store.activeId,
    matches: store.matches.filter((m) => m.accountId !== id),
  };
}

/** Données à exporter : un compte (et ses matchs) ou tout. */
export function buildExport(store: Store, accountId?: string): ExportFile {
  if (!accountId) return { version: 2, accounts: store.accounts, matches: store.matches.map(withoutVideo) };
  return {
    version: 2,
    accounts: store.accounts.filter((a) => a.id === accountId),
    matches: accountMatches(store, accountId).map(withoutVideo),
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isAccount = (v: unknown): v is Account => isRecord(v) && typeof v.id === 'string' && typeof v.name === 'string';
const isMatch = (v: unknown): v is Match => isRecord(v) && typeof v.id === 'string' && Array.isArray(v.rallies);

export interface ImportResult {
  store: Store;
  addedMatches: number;
  addedAccounts: number;
}

/**
 * Fusionne un fichier importé : ancien format (liste de matchs, attribués au compte actif)
 * ou nouveau format (comptes + matchs). Rien n'est écrasé : seuls les éléments inconnus sont ajoutés.
 */
export function mergeImport(store: Store, data: unknown): ImportResult {
  let incomingAccounts: Account[] = [];
  let incomingMatches: Match[];

  if (Array.isArray(data)) {
    incomingMatches = data.filter(isMatch);
  } else if (isRecord(data) && Array.isArray(data.matches)) {
    incomingMatches = data.matches.filter(isMatch);
    incomingAccounts = Array.isArray(data.accounts) ? data.accounts.filter(isAccount) : [];
  } else {
    throw new Error('Fichier invalide');
  }

  const knownAccounts = new Set(store.accounts.map((a) => a.id));
  const newAccounts = incomingAccounts
    .filter((a) => !knownAccounts.has(a.id))
    .map((a) => ({ id: a.id, name: cleanName(a.name), hand: a.hand, plan: sanitizePlan(a.plan) }));
  const accounts = [...store.accounts, ...newAccounts];
  const accountIds = new Set(accounts.map((a) => a.id));

  const knownMatches = new Set(store.matches.map((m) => m.id));
  const newMatches = incomingMatches
    .filter((m) => !knownMatches.has(m.id))
    .map((m) => ({
      ...withoutVideo(m),
      plan: sanitizePlan(m.plan),
      accountId: m.accountId && accountIds.has(m.accountId) ? m.accountId : store.activeId,
    }));

  return {
    store: { ...store, accounts, matches: [...store.matches, ...newMatches] },
    addedMatches: newMatches.length,
    addedAccounts: newAccounts.length,
  };
}

/** Valide et répare un store lu depuis le stockage. */
export function normalizeStore(raw: unknown): Store | null {
  if (!isRecord(raw) || !Array.isArray(raw.matches)) return null;
  const matches = raw.matches.filter(isMatch);
  const accounts = Array.isArray(raw.accounts) ? raw.accounts.filter(isAccount) : [];
  if (!accounts.length) return createStore(matches);
  const activeId =
    typeof raw.activeId === 'string' && accounts.some((a) => a.id === raw.activeId) ? raw.activeId : accounts[0].id;
  const ids = new Set(accounts.map((a) => a.id));
  return {
    accounts,
    activeId,
    matches: matches.map((m) => (m.accountId && ids.has(m.accountId) ? m : { ...m, accountId: activeId })),
  };
}
