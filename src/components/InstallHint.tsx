import { useState } from 'react';
import { isIos, isStandalone } from '../utils/platform';

const KEY = 'badminton-ios-hint-dismissed';

/**
 * Sur iPhone et iPad, Safari efface les données d'un site après 7 jours sans visite,
 * sauf s'il est installé sur l'écran d'accueil : on le recommande tant que ce n'est pas fait.
 */
export function InstallHint() {
  const [hidden, setHidden] = useState(() => localStorage.getItem(KEY) === '1');
  if (hidden || !isIos() || isStandalone()) return null;

  return (
    <div className="banner info install-hint">
      <strong>Installe l'app sur ton écran d'accueil.</strong> Touche le bouton Partager de Safari (le carré avec une
      flèche), puis « Sur l'écran d'accueil ». Sans cela, iOS peut effacer tes matchs et tes vidéos après 7 jours sans
      ouvrir l'app.{' '}
      <button
        className="link"
        onClick={() => {
          localStorage.setItem(KEY, '1');
          setHidden(true);
        }}
      >
        Ne plus afficher
      </button>
    </div>
  );
}
