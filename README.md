# Badminton Tactique

Web app installable sur téléphone (PWA) pour analyser tes matchs de badminton et travailler ta vision tactique.

## Fonctionnalités (v0.1)

- **Saisie de match** : score en direct (sets de 15 points, 2 d'écart, plafond à 21 ; 2 sets gagnants par défaut, ou 1 seul set pour un entraînement, au choix à la création et modifiable en cours de match), pause à 8 signalée, boutons fixés en bas de l'écran, avec trois modes de saisie : **Express** (un toucher = point + type de fin + coup, avec un pictogramme par frappe, ex. « Smash gagnant »), **Détaillé** (point puis panneau de détail) et **Score seul**. Un écran **Revoir** repasse les points un par un après le match pour compléter le détail. Chaque point peut être détaillé en quelques touches : type de fin (coup gagnant, faute provoquée, faute directe), dernier coup joué, zone de départ sur une grille 3×3.
- **Service** : le serveur se déduit du score (le gagnant de l'échange sert), indiqué par un ● ; choix du premier serveur à la création du match ; points gagnés au service et en retour dans l'analyse.
- **Moments clés** : séries de 3 points d'affilée ou plus, taux de points gagnés sous pression (fin de set serrée).
- **Analyse approfondie** : réussite par coup, origine des points (coups gagnants, fautes provoquées et directes), volants de set et de match convertis ou sauvés, dynamique du set (début, milieu, fin) et réaction après un point perdu, remontées et avances perdues, écarts et sets serrés, durée de l'échange (court, moyen, long, saisie facultative), et comparaison selon le contexte (format, main de l'adversaire, discipline) dans la progression.
- **Analyse de la vidéo (sur l'appareil)** : depuis un match qui a une vidéo, « Analyser la vidéo ». Caméra fixe derrière le terrain, 4 coins pointés une fois (calibration mémorisée). L'app repère les services (joueurs immobiles en diagonale), en déduit le gagnant de chaque point (celui qui sert ensuite : case de service selon la parité du score, et profondeur) et, si la vidéo a du son, compte les frappes pour la durée de l'échange. Les points sont proposés puis corrigés avant import. Code dans `src/vision/` ; aucune donnée ne quitte le téléphone.
- **Double et double mixte** : à la création, on saisit le partenaire et les deux adversaires, qui sert en premier et qui reçoit. L'app suit les règles du service au double (case droite si le score de l'équipe est pair, changement de case de l'équipe qui gagne son service, receveur en diagonale) et affiche qui sert et qui reçoit. En saisie Express, « Joueur du coup » attribue coups gagnants et fautes à chaque joueur ; l'écran de stats ajoute un tableau par joueur et des conseils propres au double. Le tableau de bord se filtre par discipline. Non géré en double : l'analyse automatique de la vidéo (elle suit deux joueurs), et les conseils liés à la main de jeu des adversaires.
- **Progression** : courbes match après match (points gagnés, fautes directes, gagnants, service), comparaison avec la moyenne des 5 matchs précédents et suivi d'un objectif (nombre maxi de fautes sur un coup).
- **Main de jeu** : droitier ou gaucher pour toi et pour l'adversaire (mémorisée par adversaire). Les zones sont lues en côté revers / coup droit : libellés sous la grille de saisie, tableau « Revers / coup droit » dans l'analyse, conseils (« son revers est sur ta droite », revers fragile) et indication de visée pendant le match.
- **Fiche adversaire** : bilan et conseils tirés des matchs précédents contre le même adversaire (même nom), affichés à la création et pendant le match.
- **Analyse** : points gagnés et perdus, gagnants et fautes par type de coup, cartes de chaleur des zones, conseils tactiques générés à partir des statistiques, notes libres.
- **Quiz tactique** : situations de jeu en simple et en double, avec l'explication de chaque choix. Les situations sont dans `src/domain/quiz.ts`, tu peux en ajouter.
- **Comptes** : un compte par joueur dont on saisit les matchs (soi-même, un ami, un élève…). Chaque compte a ses matchs, ses adversaires, ses statistiques, sa progression et son objectif. Changement de compte depuis le sélecteur en haut de l'écran ; création, renommage et suppression depuis ⚙. Locaux à l'appareil, sans connexion. Les données d'avant les comptes sont migrées automatiquement dans un premier compte.
- **Vidéo** : chaque match peut avoir une vidéo, filmée directement dans l'application depuis l'écran du match (caméra du navigateur, 720p ou 1080p, son facultatif (désactivé par défaut pour gagner de la place), écriture par morceaux dans l'espace privé de l'app via IndexedDB, stockage persistant demandé), ou choisie parmi les vidéos de l'appareil non associées. La vidéo se supprime à tout moment depuis le match, et avec le match ou son compte. « Saisie sur vidéo » (depuis un match) rejoue la vidéo en plein écran, en portrait comme en paysage, avec des boutons flottants : score en haut, boutons Express de l'adversaire à gauche et du joueur du compte à droite, contrôles en bas (lecture/pause, ±10 s, image par image, vitesse). Les boutons se masquent pour voir la vidéo seule ; plein écran réel avec verrouillage en paysage sur Android. Fonctionne sur Android et iOS (Safari 14.3 ou plus récent) ; sur iPhone, installe l'app sur l'écran d'accueil, sinon iOS efface les données après 7 jours sans visite. La caméra exige HTTPS (ou localhost) ; les vidéos ne font pas partie de l'export JSON (le lien avec le match n'est pas exporté non plus).
- **Plan de jeu** : sur l'accueil, 1 à 5 consignes mesurables par compte (« au plus 4 fautes directes », « au plus 2 fautes sur le dégagé », « 55 % des points sur mon service », « 50 % en fin de set serrée »…), avec des suggestions tirées des derniers matchs. À la création d'un match, le plan est copié dans le match (case à cocher) ; pendant le match et dans l'analyse, chaque consigne est suivie (✓ tenue, ✗ non tenue, … en cours, – pas assez de points). L'accueil affiche le bilan des derniers matchs. Règles et calculs dans `src/domain/gameplan.ts`. Les seuils en nombre de points dépendent de la durée du match : à ajuster pour un match à 1 set.
- **Données et sauvegarde** : stockées sur le téléphone (localStorage). Export (compte actif ou tout) et import en JSON depuis l'écran Matchs ; sur mobile, l'export passe par le menu « Partager » (Drive, iCloud, Fichiers, e-mail…). L'import fusionne sans rien écraser et accepte l'ancien format. Les comptes, matchs et plans de jeu sont exportés, pas les vidéos ni l'objectif de la page Progression. Un bandeau sur l'accueil rappelle de sauvegarder si aucune sauvegarde complète n'a été faite depuis 14 jours (« Plus tard » le repousse de 3 jours).
- **Hors ligne** : après une première visite, l'app fonctionne sans réseau (service worker).

## Démarrer en local

Prérequis : Node.js 20.19 ou plus récent (22 recommandé).

```bash
npm install
npm run dev      # http://localhost:5173 ; aussi accessible depuis ton téléphone sur le même Wi-Fi
npm test         # tests de la logique (score, stats)
npm run build    # typecheck + build de production dans dist/
```

Pense à committer le `package-lock.json` créé par le premier `npm install` : la CI utilisera alors `npm ci`, plus rapide et reproductible.

## Git et GitHub

```bash
git init -b main
git add .
git commit -m "Initialisation de Badminton Tactique"
git remote add origin https://github.com/<ton-compte>/BadmintonTactics.git
git push -u origin main
```

## GitHub Actions

Le workflow `.github/workflows/ci.yml` se lance à chaque push et pull request :

1. installe les dépendances ;
2. lance les tests (`npm test`) ;
3. vérifie les types et construit l'app (`npm run build`) ;
4. sur `main`, déploie l'app sur **GitHub Pages**.

Pour activer le déploiement : dans le repo GitHub, ouvre **Settings > Pages** et choisis **Source : GitHub Actions**. L'app est ensuite disponible à `https://<ton-compte>.github.io/<nom-du-repo>/`.

Sur un repo privé, GitHub Pages demande un abonnement payant (Pro, Team ou Enterprise). Sans abonnement, rends le repo public ou supprime le job `deploy` : le build reste vérifié à chaque push.

## Installer sur le téléphone

Ouvre l'URL GitHub Pages sur ton téléphone, puis :

- **Android (Chrome)** : menu ⋮ > *Ajouter à l'écran d'accueil* / *Installer l'application* ;
- **iPhone (Safari)** : bouton Partager > *Sur l'écran d'accueil*.

## Structure

```
src/
  types.ts         modèle de données (match, point, coup, zone)
  scoring.ts       règles de score (sets de 15 points)
  stats.ts         statistiques et conseils tactiques
  quiz.ts          situations du quiz
  storage.ts       stockage local, export et import
  components/      terrain (sélection de zone, carte de chaleur)
  pages/           Matchs, Match en direct, Analyse, Quiz
public/            manifest PWA, icône, service worker
```

## Pistes pour la suite

- Analyse vidéo : importer une vidéo et étiqueter les points avec un horodatage.
- Fiches adversaires : regrouper les stats de tous les matchs contre un même joueur.
- Synchronisation entre appareils (Supabase ou autre backend).
- Conseils générés par IA à partir de l'historique.

## Base de connaissances

[`knowledge/badminton-base-connaissances.md`](knowledge/badminton-base-connaissances.md) : règles, technique, tactique, préparation physique et mentale, méthode d'analyse de match, et correspondance avec les statistiques de l'application (section 8). Chaque fiche a un identifiant stable (`[TACT-MARGE-RISQUE]`…) pour la retrouver par recherche.

Le fichier du dépôt est la référence. Le workflow `.github/workflows/wiki.yml` en publie une copie sur le wiki GitHub à chaque modification (le wiki doit avoir au moins une page : Wiki > « Create the first page », une seule fois). Ne pas modifier la copie du wiki.

## Structure du projet

```
src/
  domain/      toutes les règles et calculs de badminton, sans React ni navigateur :
               types, score (sets, écart, plafond), déroulement (côtés, pause), terrain (dimensions, case de service),
               création de match, échange (durée), stats, analyses, double, main de jeu, présélections, tableau de bord, quiz
  data/        comptes, stockage local (localStorage), stockage des vidéos (IndexedDB)
  vision/      analyse de la vidéo sur l'appareil (caméra, positions, son) ; s'appuie sur les règles de `domain`
  hooks/       logique de saisie partagée par les écrans
  utils/       outils sans lien avec le badminton (plateforme, vidéo)
  components/  éléments d'interface réutilisables
  pages/       écrans de l'application
tests/         tous les tests, dans la même arborescence (domain, data, vision, utils)
```

Dépendances : `domain` ne dépend de rien d'autre ; `data`, `vision`, `hooks` et `utils` peuvent utiliser `domain` ;
seuls `components`, `pages` et `App` utilisent React.
