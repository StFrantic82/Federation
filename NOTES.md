# Fédération - Le Jeu de cartes : notes du projet

Fiche à lire pour reprendre le projet.

## Objectif

Une app pour le jeu de cartes Fédération (en cours de création). Elle comprend :

1. **Moteur de règles** : fait (`src/moteur.js`).
2. **Bots et simulateur d'équilibrage** : faits (`src/bots.js`, `sim/simuler.js`).
3. **Éditeur de cartes** : à faire.
4. **Interface jouable contre des bots** : à faire.
5. **Multijoueur en ligne** : à faire.

Le moteur est pur : pas de DOM, pas de fichiers. Le même code sert au navigateur, au serveur et au simulateur.

## Sources

- Règle de travail : doc Google « Federation: the card game » (dossier Drive « Federation the card game »).
- Cartes : planches d'impression du 11/12/2026, transcrites dans `data/cartes.json`. Il y a 5 decks de 12 cartes (Érudit, Mine, Marché, Structure, Altération) et 20 jokers.
- Le jeu de base Federation (Eagle-Gryphon / BGA) sert de référence pour le Sénat, les Ambassadeurs, le côté Vote et les Lois.

## Données

- `data/cartes.json` : les **vraies cartes**. À modifier quand une carte change.
- `data/provisoire.json` : les **paramètres et cartes provisoires**. Ce sont le Sénat, les Lois, les Intrigues, les Assistants IA, les Missions, les PV des Grands Projets, l'effet des jetons Altération et les cartes de départ. À remplacer au fur et à mesure.

## Règles confirmées par l'auteur

- Chaque carte a deux moitiés : on choisit le haut ou le bas à la pose, et seules les bannières visibles comptent.
- Couleur des bannières par deck : Érudit rose, Mine orange, Marché jaune, Structure vert, Altération bleu, Sénat gris.
- Mine côté haut : on gagne la ressource de la carte plus celles de toutes ses Mines déjà posées côté haut.
- Revenu des Structures : touché à la pose et à chaque fin de manche.
- Joker : compte comme 1 bannière de la couleur choisie, et se glisse dans la colonne de son choix.
- Ambassadeurs : 3 pions par joueur, qui valent 1, 1 et 2 voix sur leur face Vote.
- Sénat : les cartes sont remplacées en fin de manche.
- Partie en 4 ou 5 manches (4 par défaut, réglable).

## Hypothèses à valider (codées, modifiables)

- Sénat de 3×4 : aile gauche et aile droite de 6 cases (une par deck), sur 3 rangées.
- Côté Vote : en fin de manche, la majorité de chaque rangée rapporte 2 💎 (1 chacun en cas d'égalité). Les voix de chaque aile votent sa Loi, et la Loi qui a le plus de voix passe ; en cas d'égalité, c'est la Présidence qui tranche. La Loi adoptée rapporte des PV à tous les joueurs, puis 2 💎 au 1er votant et 1 💎 au 2e.
- Côté Mission : permet de retourner une Mission après sa carte.
- Missions : rangée k = nombre de couleurs ayant au moins k cartes. Atteindre 3, 4 ou 5 couleurs donne un jeton A (rangée 1), B (rangée 2) ou C (rangée 3).
- Marché : la transaction ou le gain est multiplié par le nombre de cartes jaunes (carte posée comprise).
- Structure Revenu : coûte 1 ressource de chaque couleur, moins 1 par Revenu déjà posé. Structure Scoring : coûte 1 ressource quelconque, plus 1 par Scoring déjà posé.
- Altération : niveau du jeton = nombre de cartes bleues (5 au maximum), plus ou moins le décalage de la carte. Le jeton se pose avec un Ambassadeur côté Vote, qui prend alors la valeur du niveau.
- Cube gris = jeton Altération ; module vert = carte Structure gratuite côté Revenu ; flèches arc-en-ciel = conversion d'une ressource.
- **Spirales orange, jaunes et blanches : sens inconnu**, comptées sans effet.
- Le paiement des Structures est automatique : on paie dans les ressources les plus abondantes.
- Action bonus contre des Diamants, une par tour : 1 💎 pour une conversion, 1/2/3 💎 pour une Mission A/B/C, 4 💎 pour un joker. L'option à 3 💎 de la règle reste à définir.

## Commandes

```
npm test                         # tests du moteur
node sim/simuler.js 200 3        # 200 parties à 3 joueurs, bots gloutons
node sim/simuler.js 300 3 mixte  # J1 glouton contre des bots aléatoires
```

Résultats de simulation : `sim/resultats/`. Avec des cartes provisoires, ils ne disent rien sur le vrai équilibrage : ils servent surtout à vérifier que tout tourne.

## Prochaines étapes

1. Recevoir le deck Sénat, les Lois, les Intrigues, les Assistants IA, les Missions et les jetons Altération, puis remplacer `provisoire.json`.
2. Interface web jouable contre des bots.
3. Éditeur de cartes, avec export pour l'impression.
4. Multijoueur en ligne.
