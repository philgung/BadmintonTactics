import type { ReactNode } from 'react';
import type { Outcome, ShotType } from '../domain/types';
import { IconStar, IconXCircle, IconZap, Svg } from './Icons';

/**
 * Pictogrammes des frappes : schéma de côté du court. Le joueur est à gauche, le filet au centre,
 * l'adversaire à droite ; le trait épais est la trajectoire du volant.
 */
const Court = () => (
  <>
    <line x1="2" y1="21" x2="22" y2="21" strokeOpacity=".4" />
    <line x1="12" y1="14" x2="12" y2="21" strokeOpacity=".4" />
  </>
);

const PATHS: Record<ShotType, ReactNode> = {
  // Service : arc bas qui passe juste au-dessus du filet
  service: (
    <>
      <Court />
      <path d="M4 20 Q9 3 15 19" />
      <polyline points="12 16 15 19 18 16" />
    </>
  ),
  // Dégagé : grand arc vers le fond du court adverse
  degage: (
    <>
      <Court />
      <path d="M4 19 C6 2 18 2 20 19" />
      <polyline points="17 16 20 19 23 16" />
    </>
  ),
  // Amorti : arc qui retombe juste derrière le filet
  amorti: (
    <>
      <Court />
      <path d="M4 10 C8 3 13 4 15 19" />
      <polyline points="12 16 15 19 18 16" />
    </>
  ),
  // Smash : trajectoire descendante et raide
  smash: (
    <>
      <Court />
      <path d="M4 4 L19 19" />
      <polyline points="14 19 19 19 19 14" />
    </>
  ),
  // Filet : petit arc serré au-dessus du filet
  filet: (
    <>
      <Court />
      <path d="M6 19 Q11 5 16 19" />
      <polyline points="13 16 16 19 19 16" />
    </>
  ),
  // Lob : montée raide, haute et profonde
  lob: (
    <>
      <Court />
      <path d="M9 19 C10 3 19 3 20 19" />
      <polyline points="17 16 20 19 23 16" />
    </>
  ),
  // Poussette (push) : trajectoire tendue qui descend vers le milieu du court
  pousse: (
    <>
      <Court />
      <path d="M4 8 L18 17" />
      <polyline points="13 17 18 17 16 12" />
    </>
  ),
  // Drive : trajectoire plate, à hauteur de filet
  drive: (
    <>
      <Court />
      <path d="M3 11 L20 11" />
      <polyline points="17 8 20 11 17 14" />
    </>
  ),
  // Contre-amorti : l'amorti adverse (pointillés) est renvoyé court au-dessus du filet
  'contre-amorti': (
    <>
      <Court />
      <path d="M20 4 Q14 6 8 17" strokeDasharray="2 2" strokeOpacity=".7" />
      <path d="M8 17 Q11 8 16 18" />
      <polyline points="13 16 16 18 18 15" />
    </>
  ),
  // Défense / relance : un bouclier
  defense: <path d="M12 3 L20 6 V12 C20 17 16 20 12 22 C8 20 4 17 4 12 V6 Z" />,
};

export function ShotIcon({ shot, size = 20 }: { shot: ShotType; size?: number }) {
  return <Svg size={size}>{PATHS[shot]}</Svg>;
}

/** Type de fin de point : coup gagnant (étoile), faute provoquée (éclair), faute directe (croix). */
export function OutcomeIcon({ outcome, size = 18 }: { outcome: Outcome; size?: number }) {
  if (outcome === 'gagnant') return <IconStar size={size} />;
  if (outcome === 'faute-provoquee') return <IconZap size={size} />;
  return <IconXCircle size={size} />;
}
