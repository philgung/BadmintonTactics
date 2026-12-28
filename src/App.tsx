import { useEffect, useState } from 'react';
import { matchesAgainst } from './analysis';
import { LiveMatch } from './pages/LiveMatch';
import { MatchList } from './pages/MatchList';
import { MatchReview } from './pages/MatchReview';
import { Progress } from './pages/Progress';
import { MatchStats } from './pages/MatchStats';
import { Quiz } from './pages/Quiz';
import { loadMatches, saveMatches } from './storage';
import type { Match } from './types';

type View =
  | { name: 'list' }
  | { name: 'match'; id: string }
  | { name: 'stats'; id: string }
  | { name: 'review'; id: string }
  | { name: 'progress' }
  | { name: 'quiz' };

export default function App() {
  const [matches, setMatches] = useState<Match[]>(() => loadMatches());
  const [view, setView] = useState<View>({ name: 'list' });

  useEffect(() => saveMatches(matches), [matches]);

  const update = (m: Match) => setMatches((all) => all.map((x) => (x.id === m.id ? m : x)));
  const current = 'id' in view ? matches.find((m) => m.id === view.id) : undefined;

  return (
    <div className="app">
      <header className="topbar">
        <h1>Badminton Tactique</h1>
        <nav>
          <button
            className={view.name !== 'quiz' && view.name !== 'progress' ? 'tab on' : 'tab'}
            onClick={() => setView({ name: 'list' })}
          >
            Matchs
          </button>
          <button className={view.name === 'progress' ? 'tab on' : 'tab'} onClick={() => setView({ name: 'progress' })}>
            Progression
          </button>
          <button className={view.name === 'quiz' ? 'tab on' : 'tab'} onClick={() => setView({ name: 'quiz' })}>
            Quiz tactique
          </button>
        </nav>
      </header>

      <main>
        {view.name === 'list' && (
          <MatchList
            matches={matches}
            onOpen={(id) => setView({ name: 'match', id })}
            onCreate={(m) => {
              setMatches((all) => [...all, m]);
              setView({ name: 'match', id: m.id });
            }}
            onDelete={(id) => setMatches((all) => all.filter((m) => m.id !== id))}
            onImport={(imported) =>
              setMatches((all) => {
                const ids = new Set(all.map((m) => m.id));
                return [...all, ...imported.filter((m) => !ids.has(m.id))];
              })
            }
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
        {view.name === 'progress' && <Progress matches={matches} />}
        {view.name === 'quiz' && <Quiz />}
      </main>
    </div>
  );
}
