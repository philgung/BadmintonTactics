import { useMemo, useState } from 'react';
import { IconPlus, IconTrash } from './Icons';
import {
  describeDirective,
  KIND_ORDER,
  KINDS,
  MAX_DIRECTIVES,
  newDirective,
  planHistory,
  suggestDirectives,
} from '../domain/gameplan';
import { SHOT_LABELS } from '../domain/types';
import type { Directive, DirectiveKind, Match, ShotType } from '../domain/types';

const SHOTS = Object.keys(SHOT_LABELS) as ShotType[];

interface Props {
  plan: Directive[];
  matches: Match[];
  onChange: (plan: Directive[]) => void;
}

/** Plan de jeu du compte : consignes à appliquer au prochain match, et bilan des derniers matchs. */
export function PlanCard({ plan, matches, onChange }: Props) {
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<DirectiveKind>('unforced-max');
  const [shot, setShot] = useState<ShotType>('smash');

  const history = useMemo(() => planHistory(matches), [matches]);
  const suggestions = useMemo(
    () => suggestDirectives(matches).filter((s) => !plan.some((d) => d.kind === s.directive.kind && d.shot === s.directive.shot)),
    [matches, plan],
  );
  const full = plan.length >= MAX_DIRECTIVES;
  const info = KINDS[kind];

  const setValue = (id: string, value: number) =>
    onChange(plan.map((d) => (d.id === id ? { ...d, value: Math.max(0, Math.min(KINDS[d.kind].max, value)) } : d)));

  return (
    <div className="card plan">
      <div className="detail-head">
        <h3>Plan de jeu</h3>
        <button className="link" onClick={() => setEditing((v) => !v)}>
          {editing ? 'Terminer' : plan.length ? 'Modifier' : 'Définir'}
        </button>
      </div>

      {!plan.length && !editing && (
        <p className="muted small">
          Choisis 2 ou 3 consignes avant ton prochain match (par exemple « au plus 4 fautes directes »). À la fin du
          match, l'application vérifie lesquelles tu as tenues.
        </p>
      )}

      {plan.length > 0 && !editing && (
        <ul className="plan-list">
          {plan.map((d) => (
            <li key={d.id} className="plan-item">
              <span className="plan-mark">•</span>
              <span>{describeDirective(d)}</span>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <>
          <ul className="plan-list">
            {plan.map((d) => (
              <li key={d.id} className="plan-edit">
                <span className="plan-text">
                  {KINDS[d.kind].name}
                  {d.shot ? ` : ${SHOT_LABELS[d.shot]}` : ''}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={KINDS[d.kind].max}
                  aria-label={`Seuil : ${KINDS[d.kind].name}`}
                  value={d.value}
                  onChange={(e) => setValue(d.id, Number(e.target.value) || 0)}
                />
                <span className="muted small">{KINDS[d.kind].percent ? '%' : KINDS[d.kind].direction === 'max' ? 'max' : 'min'}</span>
                <button
                  className="icon-btn"
                  aria-label={`Retirer : ${describeDirective(d)}`}
                  onClick={() => onChange(plan.filter((x) => x.id !== d.id))}
                >
                  <IconTrash size={18} />
                </button>
              </li>
            ))}
          </ul>

          {!full && (
            <div className="plan-add">
              <select aria-label="Type de consigne" value={kind} onChange={(e) => setKind(e.target.value as DirectiveKind)}>
                {KIND_ORDER.map((k) => (
                  <option key={k} value={k}>{KINDS[k].name}</option>
                ))}
              </select>
              {info.needsShot && (
                <select aria-label="Coup" value={shot} onChange={(e) => setShot(e.target.value as ShotType)}>
                  {SHOTS.map((s) => (
                    <option key={s} value={s}>{SHOT_LABELS[s]}</option>
                  ))}
                </select>
              )}
              <button className="btn ghost" onClick={() => onChange([...plan, newDirective(kind, shot)])}>
                <IconPlus size={16} /> Ajouter
              </button>
            </div>
          )}
          {full && <p className="muted small">{MAX_DIRECTIVES} consignes au maximum : mieux vaut peu de consignes, bien tenues.</p>}

          {suggestions.length > 0 && !full && (
            <>
              <h4>Suggestions d'après tes derniers matchs</h4>
              <ul className="plan-list">
                {suggestions.map((s) => (
                  <li key={s.directive.id} className="plan-suggest">
                    <span>
                      {describeDirective(s.directive)}
                      <span className="muted small"> · {s.reason}</span>
                    </span>
                    <button className="btn ghost" onClick={() => onChange([...plan, s.directive])}>Ajouter</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {history.length > 0 && !editing && (
        <p className="small plan-history">
          Derniers matchs :{' '}
          {history.map((h) => (
            <span key={h.id} className={`plan-score ${h.judged && h.met === h.judged ? 'all' : ''}`}>
              {h.met}/{h.judged}
            </span>
          ))}{' '}
          <span className="muted">consignes tenues (du plus récent au plus ancien)</span>
        </p>
      )}
    </div>
  );
}
