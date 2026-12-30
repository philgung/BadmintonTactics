/**
 * Détection des frappes dans le son. Le navigateur mesure, par petits blocs, le plus grand écart entre deux
 * échantillons consécutifs (un « tac » de volant est un pic très bref) ; on cherche ici les pics de cette courbe.
 */
export interface HitDetection {
  /** instants des frappes, en secondes de vidéo */
  hits: number[];
  /** la vidéo contient du son exploitable */
  hasAudio: boolean;
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};

/** Écart entre la frappe et le bruit de fond, en nombre d'écarts médians absolus. */
export const HIT_SENSITIVITY = 10;
/** Deux pics plus proches que cela (en s) comptent pour une seule frappe. */
export const HIT_REFRACTORY = 0.12;
/** Seuil absolu minimal : en dessous, c'est du bruit. */
export const HIT_FLOOR = 0.02;

export function detectHits(t: number[], v: number[], sensitivity = HIT_SENSITIVITY): HitDetection {
  const peak = v.reduce((m, x) => Math.max(m, x), 0);
  if (v.length < 10 || peak < 1e-3) return { hits: [], hasAudio: false };
  const med = median(v);
  const mad = median(v.map((x) => Math.abs(x - med)));
  const threshold = Math.max(med + sensitivity * Math.max(mad, 1e-4), HIT_FLOOR);

  const hits: number[] = [];
  let lastValue = 0;
  for (let i = 0; i < v.length; i++) {
    if (v[i] < threshold) continue;
    const last = hits.length ? hits[hits.length - 1] : -Infinity;
    if (t[i] - last < HIT_REFRACTORY) {
      // même frappe : on garde l'instant du pic le plus fort
      if (v[i] > lastValue) {
        hits[hits.length - 1] = t[i];
        lastValue = v[i];
      }
      continue;
    }
    hits.push(t[i]);
    lastValue = v[i];
  }
  return { hits, hasAudio: true };
}
