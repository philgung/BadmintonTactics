import { describe, expect, it } from 'vitest';
import {
  accountMatches,
  activeAccount,
  addAccount,
  buildExport,
  createStore,
  deleteAccount,
  mergeImport,
  normalizeStore,
  renameAccount,
  setAccountPlan,
  setActive,
} from '../../src/data/accounts';
import { matchesAgainst, matchMetrics } from '../../src/domain/analysis';
import type { Match } from '../../src/domain/types';

const match = (id: string, extra: Partial<Match> = {}): Match => ({
  id,
  date: '2026-01-01',
  me: 'Philippe',
  opponent: 'Paul',
  discipline: 'simple',
  rallies: [{ id: `${id}-r`, set: 1, winner: 'me', at: 0 }],
  finished: false,
  ...extra,
});

describe('comptes', () => {
  it('migre les matchs existants dans un compte unique', () => {
    const store = createStore([match('a', { myHand: 'left' }), match('b')]);
    expect(store.accounts).toHaveLength(1);
    expect(store.accounts[0]).toMatchObject({ name: 'Philippe', hand: 'left' });
    expect(store.matches.every((m) => m.accountId === store.activeId)).toBe(true);
    expect(createStore().accounts[0].name).toBe('Moi');
  });

  it('isole les matchs, adversaires et stats de chaque compte', () => {
    let store = createStore([match('a'), match('b')]);
    const first = store.activeId;
    store = addAccount(store, 'Camille', 'left');
    const second = store.activeId;
    expect(second).not.toBe(first);
    expect(activeAccount(store)).toMatchObject({ name: 'Camille', hand: 'left' });

    store = { ...store, matches: [...store.matches, { ...match('c', { me: 'Camille', opponent: 'Paul' }), accountId: second }] };
    expect(accountMatches(store, first).map((m) => m.id)).toEqual(['a', 'b']);
    expect(accountMatches(store, second).map((m) => m.id)).toEqual(['c']);

    // l'historique contre « Paul » ne mélange pas les comptes
    expect(matchesAgainst(accountMatches(store, first), 'Paul')).toHaveLength(2);
    expect(matchesAgainst(accountMatches(store, second), 'Paul')).toHaveLength(1);
    expect(matchMetrics(accountMatches(store, second)[0]).total).toBe(1);
  });

  it('change de compte actif seulement vers un compte existant', () => {
    const store = addAccount(createStore([match('a')]), 'Camille');
    const first = store.accounts[0].id;
    expect(setActive(store, first).activeId).toBe(first);
    expect(setActive(store, 'inconnu')).toBe(store);
  });

  it('renomme un compte et met à jour le nom de ses matchs uniquement', () => {
    let store = createStore([match('a')]);
    const first = store.activeId;
    store = addAccount(store, 'Camille');
    store = { ...store, matches: [...store.matches, { ...match('c', { me: 'Camille' }), accountId: store.activeId }] };
    store = renameAccount(store, first, '  Phil ');
    expect(store.accounts.find((a) => a.id === first)?.name).toBe('Phil');
    expect(accountMatches(store, first)[0].me).toBe('Phil');
    expect(store.matches.find((m) => m.id === 'c')?.me).toBe('Camille');
  });

  it('supprime un compte avec ses matchs, mais jamais le dernier', () => {
    let store = createStore([match('a')]);
    const first = store.activeId;
    expect(deleteAccount(store, first)).toBe(store);

    store = addAccount(store, 'Camille');
    const second = store.activeId;
    store = { ...store, matches: [...store.matches, { ...match('c'), accountId: second }] };
    const after = deleteAccount(store, second);
    expect(after.accounts.map((a) => a.id)).toEqual([first]);
    expect(after.activeId).toBe(first);
    expect(after.matches.map((m) => m.id)).toEqual(['a']);
  });
});

describe('import / export', () => {
  it('importe l\'ancien format dans le compte actif, sans doublon', () => {
    const store = createStore([match('a')]);
    const res = mergeImport(store, [match('a'), match('b', { opponent: 'Jean' })]);
    expect(res.addedMatches).toBe(1);
    expect(res.addedAccounts).toBe(0);
    expect(accountMatches(res.store).map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('importe un export de compte et recrée le compte absent', () => {
    const source = addAccount(createStore([match('a')]), 'Camille');
    source.matches.push({ ...match('c', { me: 'Camille' }), accountId: source.activeId });
    const file = JSON.parse(JSON.stringify(buildExport(source, source.activeId)));
    expect(file.accounts).toHaveLength(1);
    expect(file.matches.map((m: Match) => m.id)).toEqual(['c']);

    const target = createStore([match('x')]);
    const res = mergeImport(target, file);
    expect(res.addedAccounts).toBe(1);
    expect(res.addedMatches).toBe(1);
    const camille = res.store.accounts.find((a) => a.name === 'Camille')!;
    expect(accountMatches(res.store, camille.id).map((m) => m.id)).toEqual(['c']);
    // le compte et les matchs d'origine ne sont pas touchés
    expect(accountMatches(res.store, target.activeId).map((m) => m.id)).toEqual(['x']);
    // réimporter le même fichier n'ajoute rien
    expect(mergeImport(res.store, file)).toMatchObject({ addedAccounts: 0, addedMatches: 0 });
  });

  it('rejette un fichier invalide', () => {
    expect(() => mergeImport(createStore(), { foo: 1 })).toThrow('Fichier invalide');
    expect(() => mergeImport(createStore(), 'texte')).toThrow('Fichier invalide');
  });

  it("n'exporte ni n'importe le lien avec la vidéo, qui reste sur l'appareil", () => {
    const store = createStore([match('a', { videoId: 'v1' })]);
    expect(buildExport(store).matches[0].videoId).toBeUndefined();
    expect(buildExport(store, store.activeId).matches[0].videoId).toBeUndefined();
    // la vidéo du match reste liée dans le store local
    expect(store.matches[0].videoId).toBe('v1');

    const res = mergeImport(createStore([match('x')]), [match('b', { videoId: 'v2' })]);
    expect(res.store.matches.find((m) => m.id === 'b')?.videoId).toBeUndefined();
  });

  it('exporte tout sans filtre', () => {
    const store = addAccount(createStore([match('a')]), 'Camille');
    expect(buildExport(store).accounts).toHaveLength(2);
  });
});

describe('plan de jeu dans les sauvegardes', () => {
  const plan = [{ id: 'p1', kind: 'unforced-max' as const, value: 3 }];

  it('le plan du compte et celui des matchs survivent à l\'export puis à l\'import', () => {
    let source = addAccount(createStore([match('a')]), 'Camille');
    source = setAccountPlan(source, source.activeId, plan);
    source = { ...source, matches: [...source.matches, { ...match('c'), accountId: source.activeId, plan }] };

    const file = JSON.parse(JSON.stringify(buildExport(source, source.activeId)));
    const res = mergeImport(createStore([match('x')]), file);
    const camille = res.store.accounts.find((a) => a.name === 'Camille')!;
    expect(camille.plan).toEqual(plan);
    expect(res.store.matches.find((m) => m.id === 'c')?.plan).toEqual(plan);
  });

  it('un plan invalide dans un fichier est ignoré', () => {
    const bad = { version: 2, accounts: [{ id: 'Z', name: 'Zoé', plan: [{ kind: 'zzz', value: 1 }] }], matches: [] };
    const res = mergeImport(createStore(), bad);
    expect(res.store.accounts.find((a) => a.id === 'Z')?.plan).toBeUndefined();
  });

  it('une liste vide retire le plan du compte', () => {
    const store = createStore();
    const withPlan = setAccountPlan(store, store.activeId, plan);
    expect(activeAccount(withPlan).plan).toEqual(plan);
    expect(activeAccount(setAccountPlan(withPlan, store.activeId, [])).plan).toBeUndefined();
  });
});

describe('stockage', () => {
  it('répare un store incomplet', () => {
    expect(normalizeStore(null)).toBeNull();
    expect(normalizeStore({ accounts: 'x' })).toBeNull();
    // sans comptes : on en crée un à partir des matchs
    const fixed = normalizeStore({ matches: [match('a')] })!;
    expect(fixed.accounts).toHaveLength(1);
    expect(fixed.matches[0].accountId).toBe(fixed.activeId);
    // compte actif inconnu : retombe sur le premier ; match orphelin : rattaché au compte actif
    const store = normalizeStore({
      accounts: [{ id: 'A', name: 'Alice' }],
      activeId: 'zzz',
      matches: [{ ...match('m'), accountId: 'disparu' }],
    })!;
    expect(store.activeId).toBe('A');
    expect(store.matches[0].accountId).toBe('A');
  });
});
