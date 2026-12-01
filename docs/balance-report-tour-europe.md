# Rapport d'équilibrage EuroTwingo

Parties jouées de bout en bout par les pilotes IA, avec les vraies règles du serveur.
Régénérer : python tools/simulate_balance.py --games N --seed S (ou make balance).

| Réglage | Parties finies | Manches | Victoires facile / normal / expert | PV par manche | Trajets bouclés | Remorquages | Tours en mission | Pièces finales |
|---|---|---|---|---|---|---|---|---|
| Règles actuelles (objectif 50 PV) | 95 % | 17 | 44 % / 37 % / 25 % | 0.92 | 1.9 | 2.4 | 1.3 | 67 |

## Règles actuelles (objectif 50 PV)

21 parties simulées entre pilotes IA, mode tour_europe, graine 7, plafond 100 manches, 59 s de calcul.

### Durée des parties

- Parties terminées : 20 / 21 (95 %).
- Manches jusqu'à la fin : moyenne 17.4, médiane 16.5, min 10, max 27.
- 2 joueurs : 19.2 manches en moyenne.
- 3 joueurs : 13.5 manches en moyenne.
- 4 joueurs : 18.7 manches en moyenne.

### Niveaux d'IA

| Niveau | Parties | Victoires | Score final | PV | Trajets | Remorquages | Tours en panne | Tours fauché |
|---|---|---|---|---|---|---|---|---|
| facile | 9 | 44 % | 25 | 17 | 2.3 | 1.2 | 0.0 | 3.2 |
| normal | 27 | 37 % | 21 | 13 | 2.0 | 2.1 | 0.0 | 5.3 |
| expert | 24 | 25 % | 21 | 15 | 1.7 | 3.0 | 0.0 | 6.1 |

### Ordre de jeu

Victoires selon la place autour de la table, à niveau égal (tables homogènes uniquement).

| Place | Parties | Victoires |
|---|---|---|
| 1 | 9 | 11 % |
| 2 | 9 | 67 % |
| 3 | 6 | 0 % |
| 4 | 3 | 67 % |

### Sources de points de victoire

- Trajets : 80 %
- Covoiturage : 22 %
- Contrats publics : 5 %
- Missions, cartes et événements : 0 %
- Trajets bouclés : 92 courts, 24 longs.

### Économie (moyenne par joueur et par partie)

- Pièces dépensées en carburant : 86.0
- Pièces dépensées au garage : 22.0
- Pièces payées en remorquage : 6.7
- Remorquages à crédit (fauché) : 2.3
- PV perdus en remorquage : 1.1
- Pleins : 5.0
- Réparations : 0.8
- Missions jouées : 0.7
- Covoitureurs déposés : 0.2
- Contrats remportés : 0.1
- Pioches de trajets : 0.2
- Pièces en fin de partie : 67 (départ 140).
- Durabilité en fin de partie : 53 / 100.

### Capitales de départ

Tables homogènes, capitales avec au moins 4 départs.

| Départ | Parties | Victoires | Score moyen |
|---|---|---|---|

### Robustesse

- Actions refusées par le moteur : 0.
- Tours bloqués sans mouvement possible : 0.
