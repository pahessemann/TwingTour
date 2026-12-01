# Équilibrage EuroTwingo : synthèse

Analyse mise à jour le 30 novembre 2026. Le simulateur `tools/simulate_balance.py` fait jouer des parties complètes à des pilotes IA (facile, normal, expert) avec les vraies règles du serveur. Les chiffres détaillés sont dans [balance-report.md](balance-report.md) (mode classique, 35 parties par variante) et [balance-report-tour-europe.md](balance-report-tour-europe.md) (mode Tour d'Europe, 21 parties).

## Réglages appliqués dans le jeu

| Règle | Avant | Maintenant |
|---|---|---|
| Gain d'un trajet bouclé | PV seulement | PV + 10 pièces par PV (50 pièces pour un court) |
| Prix du plein | Prix fixe de 34 à 44 pièces, même pour 2 litres | Au litre manquant, au tarif de la station (minimum 6 pièces) |
| Objectif du mode classique | 150 PV | 50 PV |
| PV d'un covoitureur | 18 à 38 | 9 à 19 |

Le code se trouve dans `backend/services/session_service.py` : `VICTORY_TARGET`, `TRAJET_COINS_PER_POINT`, `refuel_price()` et `_seed_carpoolers()`.

## Résultats avant et après (mode classique)

| | Règles d'origine | Règles actuelles |
|---|---|---|
| Parties terminées en moins de 100 manches | 3 % | 91 % |
| Durée moyenne | 89 manches (une seule partie finie) | 40 manches |
| Victoires facile / normal / expert | 0 / 0 / 2 % | 13 / 38 / 32 % |
| Pièces en fin de partie | 10 | 107 |
| Remorquages par joueur | 12 | 3 |
| Tours immobilisés en mission | 15 | 5 |
| Part du covoiturage dans les PV | 28 % | 14 % |

Le mode Tour d'Europe reste sain : toutes les parties se terminent, en 18 manches en moyenne au lieu de 23.

## Ce qui reste à surveiller

- **Les remorquages restent la plus grosse dépense** : environ 230 à 250 pièces par joueur et par partie. Voir la section « Alerte de réserve » ci-dessous.
- **L'IA experte gagne un peu moins que la normale** (32 % contre 38 %). Elle entretient sa voiture au plus juste et se fait remorquer plus souvent. C'est un réglage de l'IA, pas des règles.
- **3 parties sur 35 dépassent 100 manches.** Ce sont des tables où toutes les IA sont fauchées. Un objectif de 40 PV ramène la durée à 30 manches, mais réduit la part de chance du niveau facile.
- **Ordre de jeu** : la 2e place gagne 67 % des parties à niveau égal, mais sur seulement 15 parties. Il faut un échantillon plus grand avant de conclure.

## Corrections déjà faites

- Un joueur fauché au milieu d'une autoroute restait bloqué : il paie désormais ce qui lui reste.
- Une voiture en panne peut se faire réparer dans une capitale.
- Le trajet « Chisinau → Odesa » visait une ville inexistante. Un test vérifie que chaque trajet est réalisable.
- Une IA à court de pièces prend une route gratuite au lieu de tenter un péage impayable.

## Limites

L'IA suit une stratégie simple et n'utilise ni les cartes spéciales ni les interactions entre joueurs. Les chiffres donnent des ordres de grandeur. Pour tester un autre objectif, ajoutez une entrée à `VARIANTS` dans le simulateur, puis lancez `make balance`.

## Alerte de réserve de carburant (ajoutée le 30 novembre 2026)

Le serveur calcule, pour chaque ville, les litres nécessaires pour rejoindre la station ou la capitale la plus proche (`fuel_station_map()` et `fuel_reserve()` dans `session_service.py`). L'interface s'en sert à trois endroits : la jauge devient « Réserve » en rouge, un bandeau nomme la station à rejoindre, et chaque direction qui mène à la panne est marquée. Les IA normale et experte suivent la même alerte, ce qui revient à simuler un joueur qui en tient compte.

| Mode classique, objectif 50 PV | Sans alerte | Avec alerte (marge 3 L) |
|---|---|---|
| Remorquages par joueur | 3,2 | 3,0 |
| dont IA experte | 3,1 | 2,0 |
| dont IA normale | 1,8 | 2,6 |
| Pleins par joueur | 6,2 | 11,1 |
| Pièces en fin de partie | 107 | 90 |
| Durée moyenne | 40 manches | 46 manches |
| Parties terminées | 91 % | 94 % |

L'alerte réduit peu les remorquages, et le diagnostic l'explique. Sur 37 remorquages d'IA normales et expertes mesurés sur 10 parties, 23 touchent un joueur qui a moins de 20 pièces. La dépanneuse ne prend que ce qu'il reste au joueur : pour un joueur fauché, elle remplace un plein qu'il ne peut pas payer. Une marge plus large (6 L) aggrave la situation (53 remorquages), parce que les pleins plus fréquents vident la caisse.

L'alerte reste utile aux joueurs humains, qui ne voyaient jusqu'ici aucun signal avant la panne. Pour réduire vraiment les remorquages, il faut agir sur la règle de la dépanneuse. Par exemple : un joueur qui ne peut pas la payer repart avec 12 L au lieu d'un plein, et perd 2 PV.

## Dépanneuse à crédit (testée le 30 novembre 2026)

Règle appliquée dans le jeu : un joueur qui ne peut pas payer la dépanneuse (deux pleins) repart avec 12 L au lieu d'un plein et perd 2 PV. Les réglages se trouvent dans `session_service.py` : `BROKE_TOW_FUEL_LITERS` et `BROKE_TOW_VP_PENALTY`. Le simulateur compare cette règle à une variante qui garde le plein complet.

| Mode classique, objectif 50 PV | Avant (plein gratuit) | 12 L et −2 PV (appliqué) | Plein complet et −2 PV |
|---|---|---|---|
| Remorquages par joueur | 3,0 | 13,5 | 2,6 |
| Parties terminées | 94 % | 71 % | 97 % |
| PV perdus en remorquage | 0 | 7,6 | 4,1 |
| Pièces en fin de partie | 90 | 78 | 118 |
| Victoires facile / normal / expert | 13 / 33 / 40 % | 0 / 29 / 30 % | 13 / 40 / 35 % |

La règle des 12 L crée une spirale. Un joueur sans pièces ne peut pas refaire le plein : il retombe en panne un ou deux tours plus tard et perd encore 2 PV. L'IA facile finit à 3 PV en moyenne et 31 remorquages. Un premier essai de la même règle avait donné 7,8 remorquages, ce qui montre aussi qu'elle rend les parties très instables. Une définition plus stricte du « fauché » (ne pas pouvoir payer un plein) ne règle rien : 14 remorquages.

Recommandation : garder la pénalité de 2 PV et rendre le plein complet. Il suffit de passer `BROKE_TOW_FUEL_LITERS` à 35.
