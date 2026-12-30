import { useMemo, useState } from 'react';
import { SCENARIOS } from '../domain/quiz';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function Quiz() {
  const [round, setRound] = useState(0);
  const order = useMemo(() => shuffle(SCENARIOS), [round]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  const done = index >= order.length;
  const sc = order[index];
  const options = useMemo(() => (sc ? shuffle(sc.options) : []), [sc]);

  if (done) {
    return (
      <section className="quiz">
        <h2>Résultat</h2>
        <p className="big-score">
          {score} / {order.length}
        </p>
        <button
          className="btn primary"
          onClick={() => {
            setRound((r) => r + 1);
            setIndex(0);
            setScore(0);
            setPicked(null);
          }}
        >
          Recommencer
        </button>
      </section>
    );
  }

  return (
    <section className="quiz">
      <p className="muted small">
        Situation {index + 1} / {order.length} · {sc.discipline}
      </p>
      <p className="situation">{sc.situation}</p>
      <p className="label">Quel est le meilleur choix ?</p>
      <div className="options">
        {options.map((o, k) => {
          const state = picked === null ? '' : o.correct ? ' correct' : picked === k ? ' wrong' : ' dim';
          return (
            <button
              key={o.text}
              className={`option${state}`}
              disabled={picked !== null}
              onClick={() => {
                setPicked(k);
                if (o.correct) setScore((s) => s + 1);
              }}
            >
              <span>{o.text}</span>
              {picked !== null && (o.correct || picked === k) && <small>{o.why}</small>}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <button
          className="btn primary full"
          onClick={() => {
            setIndex((i) => i + 1);
            setPicked(null);
          }}
        >
          Situation suivante
        </button>
      )}
    </section>
  );
}
