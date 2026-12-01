# Rapport d'équilibrage EuroTwingo

Parties jouées de bout en bout par les pilotes IA, avec les vraies règles du serveur.
Régénérer : python tools/simulate_balance.py --games N --seed S (ou make balance).

| Réglage | Parties finies | Manches | Victoires facile / normal / expert | PV par manche | Trajets bouclés | Remorquages | Tours en mission | Pièces finales |
|---|---|---|---|---|---|---|---|---|
| Règles actuelles (objectif 50 PV) | 71 % | 42 | 0 % / 29 % / 30 % | 0.60 | 3.0 | 13.5 | 5.4 | 78 |
| Dépanneuse à crédit avec plein complet (−2 PV seulement) | 97 % | 42 | 13 % / 40 % / 35 % | 0.84 | 3.5 | 2.6 | 4.5 | 118 |
| Objectif 40 PV | 86 % | 33 | 7 % / 36 % / 32 % | 0.77 | 2.8 | 6.4 | 4.4 | 75 |
| Objectif 60 PV | 74 % | 55 | 7 % / 24 % / 35 % | 0.56 | 3.6 | 12.0 | 7.0 | 74 |

## Règles actuelles (objectif 50 PV)

35 parties simulées entre pilotes IA, mode classic, graine 7, plafond 100 manches, 148 s de calcul.

### Durée des parties

- Parties terminées : 25 / 35 (71 %).
- Manches jusqu'à la fin : moyenne 42.0, médiane 37, min 16, max 100.
- 2 joueurs : 40.5 manches en moyenne.
- 3 joueurs : 41.6 manches en moyenne.
- 4 joueurs : 44.1 manches en moyenne.

### Niveaux d'IA

| Niveau | Parties | Victoires | Score final | PV | Trajets | Remorquages | Tours en panne | Tours fauché |
|---|---|---|---|---|---|---|---|---|
| facile | 15 | 0 % | 4 | 3 | 1.7 | 31.2 | 0.0 | 57.9 |
| normal | 45 | 29 % | 36 | 26 | 3.7 | 9.9 | 0.0 | 24.4 |
| expert | 40 | 30 % | 34 | 25 | 2.8 | 10.9 | 0.0 | 26.1 |

### Ordre de jeu

Victoires selon la place autour de la table, à niveau égal (tables homogènes uniquement).

| Place | Parties | Victoires |
|---|---|---|
| 1 | 13 | 31 % |
| 2 | 13 | 38 % |
| 3 | 9 | 44 % |
| 4 | 5 | 0 % |

### Sources de points de victoire

- Trajets : 104 %
- Covoiturage : 24 %
- Contrats publics : 6 %
- Missions, cartes et événements : 0 %
- Trajets bouclés : 225 courts, 79 longs.

### Économie (moyenne par joueur et par partie)

- Pièces dépensées en carburant : 190.0
- Pièces dépensées au garage : 55.9
- Pièces payées en remorquage : 22.7
- Remorquages à crédit (fauché) : 13.5
- PV perdus en remorquage : 7.6
- Pleins : 10.6
- Réparations : 2.1
- Missions jouées : 2.7
- Covoitureurs déposés : 0.4
- Contrats remportés : 0.1
- Pioches de trajets : 0.4
- Pièces en fin de partie : 78 (départ 140).
- Durabilité en fin de partie : 33 / 100.

### Capitales de départ

Tables homogènes, capitales avec au moins 4 départs.

| Départ | Parties | Victoires | Score moyen |
|---|---|---|---|
| BER | 4 | 50 % | 58 |

### Robustesse

- Actions refusées par le moteur : 0.
- Tours bloqués sans mouvement possible : 0.

## Dépanneuse à crédit avec plein complet (−2 PV seulement)

35 parties simulées entre pilotes IA, mode classic, graine 7, plafond 100 manches, 106 s de calcul.

### Durée des parties

- Parties terminées : 34 / 35 (97 %).
- Manches jusqu'à la fin : moyenne 42.0, médiane 39.5, min 23, max 76.
- 2 joueurs : 46.8 manches en moyenne.
- 3 joueurs : 37.2 manches en moyenne.
- 4 joueurs : 40.2 manches en moyenne.

### Niveaux d'IA

| Niveau | Parties | Victoires | Score final | PV | Trajets | Remorquages | Tours en panne | Tours fauché |
|---|---|---|---|---|---|---|---|---|
| facile | 15 | 13 % | 23 | 17 | 3.1 | 6.1 | 0.0 | 24.3 |
| normal | 45 | 40 % | 50 | 36 | 4.1 | 1.5 | 0.0 | 10.6 |
| expert | 40 | 35 % | 43 | 33 | 3.0 | 2.5 | 0.0 | 13.2 |

### Ordre de jeu

Victoires selon la place autour de la table, à niveau égal (tables homogènes uniquement).

| Place | Parties | Victoires |
|---|---|---|
| 1 | 15 | 20 % |
| 2 | 15 | 47 % |
| 3 | 10 | 50 % |
| 4 | 5 | 0 % |

### Sources de points de victoire

- Trajets : 93 %
- Covoiturage : 16 %
- Contrats publics : 4 %
- Missions, cartes et événements : 0 %
- Trajets bouclés : 248 courts, 105 longs.

### Économie (moyenne par joueur et par partie)

- Pièces dépensées en carburant : 178.2
- Pièces dépensées au garage : 58.9
- Pièces payées en remorquage : 22.3
- Remorquages à crédit (fauché) : 2.5
- PV perdus en remorquage : 4.1
- Pleins : 10.4
- Réparations : 2.2
- Missions jouées : 2.3
- Covoitureurs déposés : 0.4
- Contrats remportés : 0.1
- Pioches de trajets : 0.6
- Pièces en fin de partie : 118 (départ 140).
- Durabilité en fin de partie : 46 / 100.

### Capitales de départ

Tables homogènes, capitales avec au moins 4 départs.

| Départ | Parties | Victoires | Score moyen |
|---|---|---|---|

### Robustesse

- Actions refusées par le moteur : 0.
- Tours bloqués sans mouvement possible : 0.

## Objectif 40 PV

35 parties simulées entre pilotes IA, mode classic, graine 7, plafond 100 manches, 96 s de calcul.

### Durée des parties

- Parties terminées : 30 / 35 (86 %).
- Manches jusqu'à la fin : moyenne 32.8, médiane 30.5, min 11, max 61.
- 2 joueurs : 34.1 manches en moyenne.
- 3 joueurs : 39.7 manches en moyenne.
- 4 joueurs : 23.6 manches en moyenne.

### Niveaux d'IA

| Niveau | Parties | Victoires | Score final | PV | Trajets | Remorquages | Tours en panne | Tours fauché |
|---|---|---|---|---|---|---|---|---|
| facile | 15 | 7 % | 9 | 7 | 2.3 | 19.3 | 0.0 | 38.4 |
| normal | 45 | 36 % | 34 | 23 | 3.4 | 4.2 | 0.0 | 13.6 |
| expert | 40 | 32 % | 31 | 23 | 2.4 | 4.1 | 0.0 | 12.8 |

### Ordre de jeu

Victoires selon la place autour de la table, à niveau égal (tables homogènes uniquement).

| Place | Parties | Victoires |
|---|---|---|
| 1 | 14 | 43 % |
| 2 | 14 | 36 % |
| 3 | 10 | 30 % |
| 4 | 5 | 0 % |

### Sources de points de victoire

- Trajets : 97 %
- Covoiturage : 21 %
- Contrats publics : 2 %
- Missions, cartes et événements : 0 %
- Trajets bouclés : 204 courts, 75 longs.

### Économie (moyenne par joueur et par partie)

- Pièces dépensées en carburant : 159.0
- Pièces dépensées au garage : 43.2
- Pièces payées en remorquage : 11.5
- Remorquages à crédit (fauché) : 6.4
- PV perdus en remorquage : 4.2
- Pleins : 8.8
- Réparations : 1.6
- Missions jouées : 2.2
- Covoitureurs déposés : 0.3
- Contrats remportés : 0.0
- Pioches de trajets : 0.4
- Pièces en fin de partie : 75 (départ 140).
- Durabilité en fin de partie : 43 / 100.

### Capitales de départ

Tables homogènes, capitales avec au moins 4 départs.

| Départ | Parties | Victoires | Score moyen |
|---|---|---|---|
| STO | 4 | 75 % | 42 |

### Robustesse

- Actions refusées par le moteur : 0.
- Tours bloqués sans mouvement possible : 0.

## Objectif 60 PV

35 parties simulées entre pilotes IA, mode classic, graine 7, plafond 100 manches, 173 s de calcul.

### Durée des parties

- Parties terminées : 26 / 35 (74 %).
- Manches jusqu'à la fin : moyenne 54.5, médiane 49.0, min 29, max 98.
- 2 joueurs : 53.3 manches en moyenne.
- 3 joueurs : 57.3 manches en moyenne.
- 4 joueurs : 52.8 manches en moyenne.

### Niveaux d'IA

| Niveau | Parties | Victoires | Score final | PV | Trajets | Remorquages | Tours en panne | Tours fauché |
|---|---|---|---|---|---|---|---|---|
| facile | 15 | 7 % | 10 | 6 | 2.3 | 23.9 | 0.0 | 44.3 |
| normal | 45 | 24 % | 38 | 28 | 4.4 | 10.2 | 0.0 | 28.4 |
| expert | 40 | 35 % | 40 | 32 | 3.1 | 9.6 | 0.0 | 27.4 |

### Ordre de jeu

Victoires selon la place autour de la table, à niveau égal (tables homogènes uniquement).

| Place | Parties | Victoires |
|---|---|---|
| 1 | 11 | 36 % |
| 2 | 11 | 36 % |
| 3 | 9 | 33 % |
| 4 | 4 | 0 % |

### Sources de points de victoire

- Trajets : 115 %
- Covoiturage : 26 %
- Contrats publics : 7 %
- Missions, cartes et événements : 0 %
- Trajets bouclés : 255 courts, 102 longs.

### Économie (moyenne par joueur et par partie)

- Pièces dépensées en carburant : 241.5
- Pièces dépensées au garage : 71.3
- Pièces payées en remorquage : 34.9
- Remorquages à crédit (fauché) : 11.9
- PV perdus en remorquage : 12.5
- Pleins : 13.4
- Réparations : 2.7
- Missions jouées : 3.5
- Covoitureurs déposés : 0.5
- Contrats remportés : 0.2
- Pioches de trajets : 0.6
- Pièces en fin de partie : 74 (départ 140).
- Durabilité en fin de partie : 26 / 100.

### Capitales de départ

Tables homogènes, capitales avec au moins 4 départs.

| Départ | Parties | Victoires | Score moyen |
|---|---|---|---|

### Robustesse

- Actions refusées par le moteur : 0.
- Tours bloqués sans mouvement possible : 0.
