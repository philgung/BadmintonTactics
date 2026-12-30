import { useEffect, useMemo, useState } from 'react';
import {
  accountMatches,
  activeAccount,
  addAccount,
  deleteAccount,
  mergeImport,
  renameAccount,
  setAccountHand,
  setAccountPlan,
  setActive,
} from './data/accounts';
import type { Store } from './data/accounts';
import { matchesAgainst } from './domain/analysis';
import { InstallHint } from './components/InstallHint';
import { Accounts } from './pages/Accounts';
import { LiveMatch } from './pages/LiveMatch';
import { MatchList } from './pages/MatchList';
import { MatchReview } from './pages/MatchReview';
import { Progress } from './pages/Progress';
import { MatchStats } from './pages/MatchStats';
import { Quiz } from './pages/Quiz';
import { Recorder } from './pages/Recorder';
import { VideoAnalysis } from './pages/VideoAnalysis';
import { VideoEntry } from './pages/VideoEntry';
import { Videos } from './pages/Videos';
import { exportData, loadStore, readImportFile, saveStore } from './data/storage';
import { deleteVideo } from './data/videoStore';
import type { Match } from './domain/types';

type View =
  | { name: 'list' }
  | { name: 'match'; id: string }
  | { name: 'stats'; id: string }
  | { name: 'review'; id: string }
  | { name: 'progress' }
  | { name: 'accounts' }
  | { name: 'videos'; forMatch: string }
  | { name: 'record'; matchId: string }
  | { name: 'videoEntry'; matchId: string }
  | { name: 'videoAnalysis'; matchId: string }
  | { name: 'quiz' };

const NEW_ACCOUNT = '__new__';

export default function App() {
  const [store, setStore] = useState<Store>(() => loadStore());
  const [view, setView] = useState<View>({ name: 'list' });

  useEffect(() => saveStore(store), [store]);

  const account = activeAccount(store);
  // Tout l'affichage ne voit que les matchs du compte actif : adversaires, stats et progression en découlent.
  const matches = useMemo(() => accountMatches(store, account.id), [store, account.id]);
  const current = 'id' in view ? matches.find((m) => m.id === view.id) : undefined;

  const update = (m: Match) =>
    setStore((s) => ({ ...s, matches: s.matches.map((x) => (x.id === m.id ? { ...x, ...m, accountId: x.accountId } : x)) }));

  const switchTo = (id: string) => {
    setStore((s) => setActive(s, id));
    setView({ name: 'list' });
  };

  const importFile = async (file: File) => {
    try {
      const result = mergeImport(store, await readImportFile(file));
      setStore(result.store);
      alert(`${result.addedMatches} match(s) et ${result.addedAccounts} compte(s) ajouté(s).`);
    } catch {
      alert('Fichier invalide');
    }
  };

  const tab = view.name === 'progress' ? 'progress' : view.name === 'quiz' ? 'quiz' : 'matches';
  // Écrans plein format : l'en-tête est masqué pour laisser la place à la caméra et à la vidéo.
  const immersive = view.name === 'record' || view.name === 'videoEntry';
  const videoMatch = 'matchId' in view ? matches.find((m) => m.id === view.matchId) : undefined;
  const videoForMatch = view.name === 'videos' ? matches.find((m) => m.id === view.forMatch) : undefined;
  const linkedVideos = new Set(store.matches.flatMap((m) => (m.videoId ? [m.videoId] : [])));

  /** Lie (ou délie, si videoId est absent) une vidéo à un match. */
  const linkVideo = (matchId: string, videoId?: string) =>
    setStore((s) => ({ ...s, matches: s.matches.map((m) => (m.id === matchId ? { ...m, videoId } : m)) }));

  /** Supprime les vidéos des matchs donnés (au mieux : une erreur de stockage ne bloque rien). */
  const dropVideos = (list: Match[]) =>
    list.forEach((m) => {
      if (m.videoId) void deleteVideo(m.videoId).catch(() => {});
    });

  return (
    <div className={immersive ? 'app wide' : 'app'}>
      {!immersive && (
      <header className="topbar">
        <h1>Badminton Tactique</h1>
        <div className="account-switch">
          <select
            aria-label="Compte actif"
            value={account.id}
            onChange={(e) => (e.target.value === NEW_ACCOUNT ? setView({ name: 'accounts' }) : switchTo(e.target.value))}
          >
            {store.accounts.map((a) => (
              <option key={a.id} value={a.id}>Compte : {a.name}</option>
            ))}
            <option value={NEW_ACCOUNT}>＋ Nouveau compte…</option>
          </select>
          <button className="btn ghost" onClick={() => setView({ name: 'accounts' })}>
            Comptes
          </button>
        </div>
        <nav>
          <button className={tab === 'matches' ? 'tab on' : 'tab'} onClick={() => setView({ name: 'list' })}>
            Matchs
          </button>
          <button className={tab === 'progress' ? 'tab on' : 'tab'} onClick={() => setView({ name: 'progress' })}>
            Progression
          </button>
          <button className={tab === 'quiz' ? 'tab on' : 'tab'} onClick={() => setView({ name: 'quiz' })}>
            Quiz
          </button>
        </nav>
      </header>
      )}

      {!immersive && <InstallHint />}

      {/* La clé remet à zéro l'état des écrans quand on change de compte. */}
      <main key={account.id}>
        {view.name === 'list' && (
          <MatchList
            account={account}
            matches={matches}
            onOpen={(id) => setView({ name: 'match', id })}
            onCreate={(m) => {
              setStore((s) => ({ ...s, matches: [...s.matches, { ...m, accountId: s.activeId }] }));
              setView({ name: 'match', id: m.id });
            }}
            onProgress={() => setView({ name: 'progress' })}
            onDelete={(id) => {
              dropVideos(store.matches.filter((m) => m.id === id));
              setStore((s) => ({ ...s, matches: s.matches.filter((m) => m.id !== id) }));
            }}
            onExport={(all) => exportData(store, all ? undefined : account.id)}
            onPlanChange={(plan) => setStore((s) => setAccountPlan(s, s.activeId, plan))}
            onImport={importFile}
          />
        )}
        {view.name === 'match' && current && (
          <>
            <button className="link" onClick={() => setView({ name: 'list' })}>← Matchs</button>
            <LiveMatch
              match={current}
              onChange={update}
              onShowStats={() => setView({ name: 'stats', id: current.id })}
              onReview={() => setView({ name: 'review', id: current.id })}
              onFilm={() => setView({ name: 'record', matchId: current.id })}
              onPickVideo={() => setView({ name: 'videos', forMatch: current.id })}
              onPlayVideo={() => setView({ name: 'videoEntry', matchId: current.id })}
              onAnalyzeVideo={() => setView({ name: 'videoAnalysis', matchId: current.id })}
              onDeleteVideo={async () => {
                if (!current.videoId || !confirm('Supprimer la vidéo de ce match ? Les points saisis sont conservés.')) return;
                await deleteVideo(current.videoId).catch(() => {});
                linkVideo(current.id, undefined);
              }}
              history={matchesAgainst(matches, current.opponent, current.id)}
            />
          </>
        )}
        {view.name === 'stats' && current && (
          <MatchStats match={current} allMatches={matches} onChange={update} onBack={() => setView({ name: 'match', id: current.id })} />
        )}
        {view.name === 'review' && current && (
          <MatchReview
            match={current}
            onChange={update}
            onBack={() => setView({ name: 'match', id: current.id })}
            onShowStats={() => setView({ name: 'stats', id: current.id })}
          />
        )}
        {view.name === 'progress' && <Progress matches={matches} accountId={account.id} accountName={account.name} />}
        {view.name === 'accounts' && (
          <Accounts
            store={store}
            onSwitch={switchTo}
            onAdd={(name, hand) => {
              setStore((s) => addAccount(s, name, hand));
              setView({ name: 'list' });
            }}
            onRename={(id, name) => setStore((s) => renameAccount(s, id, name))}
            onHand={(id, hand) => setStore((s) => setAccountHand(s, id, hand))}
            onDelete={(id) => {
              if (store.accounts.length > 1) dropVideos(accountMatches(store, id));
              setStore((s) => deleteAccount(s, id));
            }}
          />
        )}
        {view.name === 'videos' && videoForMatch && (
          <Videos
            match={videoForMatch}
            linked={linkedVideos}
            onBack={() => setView({ name: 'match', id: videoForMatch.id })}
            onPick={(videoId) => {
              linkVideo(videoForMatch.id, videoId);
              setView({ name: 'match', id: videoForMatch.id });
            }}
          />
        )}
        {view.name === 'record' && videoMatch && (
          <Recorder
            title={`Match contre ${videoMatch.opponent}`}
            onDone={() => setView({ name: 'match', id: videoMatch.id })}
            onSaved={(videoId) => linkVideo(videoMatch.id, videoId)}
          />
        )}
        {view.name === 'videoEntry' && videoMatch?.videoId && (
          <VideoEntry
            match={videoMatch}
            videoId={videoMatch.videoId}
            onChange={update}
            onBack={() => setView({ name: 'match', id: videoMatch.id })}
            onDeleted={() => {
              linkVideo(videoMatch.id, undefined);
              setView({ name: 'match', id: videoMatch.id });
            }}
          />
        )}
        {view.name === 'videoAnalysis' && videoMatch?.videoId && (
          <VideoAnalysis
            match={videoMatch}
            videoId={videoMatch.videoId}
            onChange={update}
            onBack={() => setView({ name: 'match', id: videoMatch.id })}
          />
        )}
        {view.name === 'quiz' && <Quiz />}
      </main>
    </div>
  );
}
