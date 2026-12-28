export interface QuizOption {
  text: string;
  correct: boolean;
  why: string;
}

export interface Scenario {
  id: string;
  discipline: 'simple' | 'double';
  situation: string;
  options: QuizOption[];
}

/** Situations de jeu en simple et double. Ajoute les tiennes ici. */
export const SCENARIOS: Scenario[] = [
  {
    id: 's1',
    discipline: 'simple',
    situation:
      "Tu reçois un lob court au milieu du terrain, bien au-dessus de la tête. L'adversaire est resté au centre, légèrement en retrait.",
    options: [
      { text: 'Smash à plat le long de la ligne', correct: true, why: "Volant court et haut = occasion d'attaquer. Le long de la ligne, c'est le chemin le plus court et loin de son centre." },
      { text: 'Dégagé défensif au fond', correct: false, why: "Tu rends l'initiative alors que tu avais l'occasion d'attaquer." },
      { text: 'Amorti lent croisé', correct: false, why: "Un amorti lent depuis le milieu laisse le temps à un adversaire centré de remonter." },
    ],
  },
  {
    id: 's2',
    discipline: 'simple',
    situation:
      "Tu es repoussé en fond de court revers, en retard. L'adversaire attend au centre, prêt à couper au filet.",
    options: [
      { text: 'Revers smashé croisé', correct: false, why: "Sans appui ni timing, l'attaque est faible et risquée." },
      { text: 'Dégagé haut et long, de préférence le long de la ligne', correct: true, why: "En retard, la priorité est de gagner du temps pour te replacer. Un volant haut et long y suffit." },
      { text: 'Amorti croisé rapide', correct: false, why: "Coup difficile en retard : il revient souvent haut près du filet, puni par un rush." },
    ],
  },
  {
    id: 's3',
    discipline: 'simple',
    situation:
      "Tu viens de jouer un très bon filet qui tombe à ras de la bande. L'adversaire arrive en retard et ne peut que relever.",
    options: [
      { text: 'Rester au fond de court', correct: false, why: "Tu laisses l'avant libre et tu perds l'avantage créé par ton filet." },
      { text: 'Suivre au filet, raquette haute, prêt à tuer le volant', correct: true, why: "Ton filet force une relance faible. Suis-le pour punir un retour court ou défends en reculant si l'adversaire lobe." },
      { text: 'Reculer au centre exact du terrain', correct: false, why: "Trop passif : le replacement doit tenir compte de la qualité de ton coup." },
    ],
  },
  {
    id: 's4',
    discipline: 'simple',
    situation:
      "À la pause à 11, tes stats montrent que l'adversaire fait beaucoup de fautes sur ses revers en fond de court.",
    options: [
      { text: "Viser systématiquement son fond de court revers, à chaque coup", correct: false, why: "Trop prévisible : il va anticiper et se replacer côté revers." },
      { text: "Ouvrir d'abord le terrain (avant / coup droit) puis envoyer au fond revers", correct: true, why: "On crée la distance à couvrir avant d'exploiter la faiblesse : il arrive en retard sur son revers." },
      { text: 'Ne rien changer, le score finira par suivre', correct: false, why: "La pause sert justement à ajuster ta stratégie selon ce que tu as observé." },
    ],
  },
  {
    id: 's5',
    discipline: 'simple',
    situation:
      "L'adversaire smashe très fort mais remonte lentement après son smash. Il attaque dès qu'il en a l'occasion.",
    options: [
      { text: 'Défendre en bloquant court au filet, côté opposé à son smash', correct: true, why: "Il remonte lentement : un contre court et croisé l'oblige à une longue course vers l'avant." },
      { text: 'Relancer haut au fond à chaque fois', correct: false, why: "Tu lui redonnes exactement le volant qu'il aime attaquer." },
      { text: 'Contre-smash à plat sur lui', correct: false, why: "Possible ponctuellement, mais risqué contre un smash puissant. Le bloc court est plus fiable." },
    ],
  },
  {
    id: 's6',
    discipline: 'double',
    situation:
      "Ton partenaire smashe depuis le fond. Tu es devant, au milieu. Le retour adverse est bloqué court le long de la ligne.",
    options: [
      { text: 'Rester au centre pour couvrir le croisé', correct: false, why: "En formation d'attaque, le joueur avant doit intercepter les retours courts." },
      { text: 'Avancer sur le volant et le pousser vite au sol ou dans le corps', correct: true, why: "Le joueur avant doit tuer ou maintenir l'attaque sur les blocs courts. C'est son rôle en formation avant-arrière." },
      { text: "Lober au fond pour laisser respirer ton partenaire", correct: false, why: "Tu passes de l'attaque à la défense sans raison." },
    ],
  },
  {
    id: 's7',
    discipline: 'double',
    situation:
      "Vous êtes en défense côte à côte. L'adversaire attaque toujours sur le joueur le plus faible de votre paire.",
    options: [
      { text: "Le joueur fort défend plus large pour couvrir le milieu", correct: true, why: "Le joueur fort prend en charge le volant au milieu et soulage son partenaire, tout en cherchant à repasser en attaque." },
      { text: 'Chacun garde strictement sa moitié', correct: false, why: "Trop rigide : vous laissez l'adversaire exploiter la faiblesse." },
      { text: 'Relancer plus haut pour gagner du temps', correct: false, why: "Plus haut = plus d'attaques. Mieux vaut chercher des contres à plat ou des blocs pour reprendre l'initiative." },
    ],
  },
  {
    id: 's8',
    discipline: 'simple',
    situation:
      "Score 19-19 au 3e set. Tu as perdu les deux derniers points sur des fautes en tentant des smashs le long de la ligne.",
    options: [
      { text: "Continuer : il faut rester agressif", correct: false, why: "L'agressivité sans marge, à ce score, offre les points. Les stats du moment disent le contraire." },
      { text: "Jouer des volants sûrs avec de la marge et attendre l'occasion franche", correct: true, why: "En fin de set, le pourcentage de réussite compte plus que la vitesse. Attaque seulement sur un volant vraiment favorable." },
      { text: 'Ne jouer que des dégagés jusqu\'à la faute adverse', correct: false, why: "Trop passif : un bon adversaire va attaquer chaque dégagé." },
    ],
  },
];
