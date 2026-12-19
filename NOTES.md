# Fédération - Le Jeu de cartes : notes du projet

Fiche à lire pour reprendre le projet.

**Jouer en ligne : https://stfrantic82.github.io/Federation/** (mise à jour : `./app/mettre-en-ligne.sh`)

## Jeu en ligne

WebRTC via PeerJS (serveur de mise en relation public 0.peerjs.com, chargé depuis unpkg). L'hôte fait tourner la partie et envoie l'état complet aux invités après chaque coup ; les invités envoient leurs actions. Places libres = bots. Si un invité part, un bot le remplace. Si l'hôte ferme sa page, la partie s'arrête. Ne marche pas dans l'artefact claude.ai (WebRTC bloqué) : utiliser GitHub Pages.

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

## Propositions pour les zones de flou (19/12/2026)

Les 39 points ouverts (Z1 à Z39) ont chacun une proposition, inspirée du jeu de base Federation et testée par simulation.
Le détail est dans `docs/Federation_regles_propositions.pdf`, et les valeurs sont dans `data/provisoire.json`.
Points clés :

- Spirales = Puissance Altération (validé) : N spirales = 1 jeton Altération de niveau N.
- Missions : A = 2 ressources au choix ; B = 2 Diamants ; C = 5 PV en fin de partie.
- Départ : 1 rose, 1 vert, 1 bleu ; Diamants 0/1/1/2 selon la place ; cartes de départ choisies en serpentin dans une rangée de 2×joueurs+1.
- Action bonus à 3 Diamants → Lobbying (+1 voix), proposé à 2 Diamants.
- Marché « 1 Diamant → 1 Diamant » → « 1 Diamant → 1 ressource au choix ».
- Cube gris = jeton Altération du niveau de base ; un jeton posé avec un Ambassadeur Vote remplace sa valeur.
- Deck Sénat (12 cartes), 6 Assistants IA (paliers 3/5/7 bannières grises), 6 Intrigues (on en pioche 2, on en garde 1), 10 Lois (PV pour tous).
- Présidence : 1 joker + 1 Diamant. Cartes non prises défaussées en fin de manche.
- Grands Projets : rose 8, orange 6, jaune 6, vert 8, bleu 8, gris 10 ; neutre 3 à 2 joueurs.
- Départage : Diamants restants, puis nombre de cartes.

Bots : l'app utilise le bot expert (anticipe la partie avant chaque pose, ~60 % de victoires contre le glouton) ; les simulations de l'onglet Stats utilisent le glouton (rapide).

Limites connues : le paiement des couleurs est automatique ; ERU-2 à ERU-5 paraissent faibles ; le Lobbying n'est presque jamais joué.

## Commandes

```
npm test                         # tests du moteur
node sim/simuler.js 200 3        # 200 parties à 3 joueurs, bots gloutons
node sim/simuler.js 300 3 mixte  # J1 glouton contre des bots aléatoires
```

Résultats de simulation : `sim/resultats/`. Ils dépendent des propositions de `provisoire.json`.

## Prochaines étapes

1. Faire valider ou corriger les propositions Z1 à Z39 par l'auteur.
2. Éditeur de cartes, avec export pour l'impression.
