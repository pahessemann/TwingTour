# Calibrage des épreuves de carrière

48 courses par épreuve et par garage ; le siège du joueur est tenu par une IA (moitié normale, moitié experte).
L'argent gagné correspond à une première course (étoiles nouvelles). Régénérer : python tools/calibrate_career.py --games N

## Garage : aucun 

| Épreuve | Courses finies | Manches (médiane) | Victoire joueur normal / expert | Manches des victoires (médiane) | Seuil 2e étoile | Étoiles moyennes | Argent gagné (moyenne) |
|---|---|---|---|---|---|---|---|
| 1. Première course | 100 % | 15.0 | 38 % / 42 % | 15 | 14 | 0.9 | 58 |
| 2. Panne de réveil | 100 % | 12.5 | 42 % / 25 % | 11.0 | 13 | 0.7 | 50 |
| 3. Tour de France | 100 % | 10.0 | 46 % / 54 % | 10.0 | 10 | 1.3 | 74 |
| 4. Grève des péages | 100 % | 16.0 | 25 % / 38 % | 15 | 12 | 0.7 | 49 |
| 5. Finale : le champion du Nord | 100 % | 17.0 | 25 % / 38 % | 18 | 16 | 0.7 | 49 |
| 1. Premier col | 100 % | 14.0 | 29 % / 46 % | 14.0 | 13 | 0.8 | 52 |
| 2. Dolce Vita | 98 % | 9.0 | 38 % / 33 % | 9 | 10 | 1.0 | 58 |
| 3. Grand froid au Brenner | 100 % | 12.0 | 67 % / 67 % | 11.5 | 12 | 1.5 | 88 |
| 4. Finale : la reine des cols | 100 % | 17.0 | 33 % / 42 % | 16.5 | 19 | 0.9 | 57 |
| 1. Le ferry de Copenhague | 100 % | 14.0 | 50 % / 46 % | 15 | 13 | 1.1 | 69 |
| 2. Nuit polaire | 100 % | 12.0 | 38 % / 46 % | 11.5 | 14 | 1.1 | 65 |
| 3. Tour de la Baltique | 100 % | 9.0 | 42 % / 58 % | 9.0 | 10 | 1.5 | 79 |
| 4. Finale : le roi du verglas | 100 % | 16.0 | 33 % / 38 % | 16 | 16 | 0.9 | 56 |
| 1. Au fil du Danube | 100 % | 15.0 | 29 % / 46 % | 16.0 | 16 | 1.0 | 59 |
| 2. Péages de l'Adriatique | 100 % | 11.0 | 17 % / 29 % | 13 | 14 | 0.6 | 42 |
| 3. Route des Balkans | 100 % | 17.0 | 38 % / 54 % | 13.0 | 15 | 1.2 | 69 |
| 4. Finale : le Bosphore | 100 % | 18.0 | 29 % / 25 % | 20 | 19 | 0.7 | 46 |
| 1. De Lisbonne à Berlin | 98 % | 23.0 | 12 % / 29 % | 24.5 | 22 | 0.4 | 36 |
| 2. Le tour des capitales | 100 % | 13.0 | 17 % / 21 % | 16 | 15 | 0.4 | 36 |
| 3. Hiver russe | 100 % | 20.5 | 25 % / 33 % | 23.5 | 23 | 0.7 | 47 |
| 4. Grande finale : Paris-Moscou | 100 % | 22.0 | 12 % / 8 % | 20 | 27 | 0.3 | 29 |

## Garage : moitie {"reservoir": 2, "carrosserie": 1, "moteur": 1, "tirelire": 1}

| Épreuve | Courses finies | Manches (médiane) | Victoire joueur normal / expert | Manches des victoires (médiane) | Seuil 2e étoile | Étoiles moyennes | Argent gagné (moyenne) |
|---|---|---|---|---|---|---|---|
| 1. Première course | 100 % | 15.0 | 50 % / 46 % | 15 | 14 | 1.2 | 70 |
| 2. Panne de réveil | 100 % | 14.0 | 29 % / 54 % | 13.0 | 13 | 1.0 | 63 |
| 3. Tour de France | 100 % | 10.0 | 54 % / 50 % | 10 | 10 | 1.3 | 75 |
| 4. Grève des péages | 100 % | 13.0 | 38 % / 42 % | 12 | 12 | 1.0 | 60 |
| 5. Finale : le champion du Nord | 100 % | 16.5 | 25 % / 38 % | 16 | 16 | 0.8 | 51 |
| 1. Premier col | 100 % | 13.0 | 25 % / 25 % | 13.0 | 13 | 0.6 | 42 |
| 2. Dolce Vita | 100 % | 9.0 | 50 % / 46 % | 9 | 10 | 1.4 | 75 |
| 3. Grand froid au Brenner | 100 % | 12.0 | 54 % / 67 % | 12 | 12 | 1.5 | 84 |
| 4. Finale : la reine des cols | 100 % | 17.5 | 29 % / 50 % | 18 | 19 | 1.0 | 61 |
| 1. Le ferry de Copenhague | 100 % | 13.0 | 46 % / 67 % | 12 | 13 | 1.5 | 82 |
| 2. Nuit polaire | 100 % | 11.0 | 17 % / 46 % | 12 | 14 | 0.9 | 54 |
| 3. Tour de la Baltique | 100 % | 9.0 | 42 % / 54 % | 9 | 10 | 1.4 | 76 |
| 4. Finale : le roi du verglas | 100 % | 17.0 | 29 % / 46 % | 15.0 | 16 | 1.0 | 60 |
| 1. Au fil du Danube | 100 % | 16.0 | 33 % / 38 % | 13 | 16 | 1.0 | 59 |
| 2. Péages de l'Adriatique | 100 % | 13.0 | 29 % / 50 % | 12 | 14 | 1.0 | 61 |
| 3. Route des Balkans | 100 % | 16.0 | 38 % / 50 % | 13 | 15 | 1.2 | 68 |
| 4. Finale : le Bosphore | 100 % | 19.0 | 25 % / 42 % | 19.5 | 19 | 0.8 | 53 |
| 1. De Lisbonne à Berlin | 100 % | 20.0 | 21 % / 42 % | 20 | 22 | 0.8 | 52 |
| 2. Le tour des capitales | 100 % | 13.0 | 17 % / 17 % | 16.5 | 15 | 0.4 | 32 |
| 3. Hiver russe | 100 % | 20.0 | 38 % / 38 % | 21.5 | 23 | 0.9 | 58 |
| 4. Grande finale : Paris-Moscou | 100 % | 20.5 | 21 % / 4 % | 23.5 | 27 | 0.4 | 31 |

## Garage : complet {"reservoir": 3, "carrosserie": 2, "moteur": 2, "tirelire": 2}

| Épreuve | Courses finies | Manches (médiane) | Victoire joueur normal / expert | Manches des victoires (médiane) | Seuil 2e étoile | Étoiles moyennes | Argent gagné (moyenne) |
|---|---|---|---|---|---|---|---|
| 1. Première course | 100 % | 14.0 | 46 % / 58 % | 15 | 14 | 1.3 | 75 |
| 2. Panne de réveil | 100 % | 12.0 | 54 % / 62 % | 12.5 | 13 | 1.4 | 80 |
| 3. Tour de France | 100 % | 10.0 | 50 % / 62 % | 10 | 10 | 1.5 | 82 |
| 4. Grève des péages | 100 % | 13.0 | 38 % / 54 % | 12.5 | 12 | 1.0 | 65 |
| 5. Finale : le champion du Nord | 100 % | 16.0 | 21 % / 50 % | 15 | 16 | 0.9 | 57 |
| 1. Premier col | 100 % | 13.0 | 42 % / 42 % | 12.0 | 13 | 0.9 | 59 |
| 2. Dolce Vita | 100 % | 9.0 | 50 % / 54 % | 9 | 10 | 1.5 | 80 |
| 3. Grand froid au Brenner | 100 % | 11.5 | 54 % / 67 % | 12 | 12 | 1.5 | 85 |
| 4. Finale : la reine des cols | 100 % | 18.0 | 42 % / 46 % | 17 | 19 | 1.1 | 65 |
| 1. Le ferry de Copenhague | 100 % | 14.0 | 46 % / 79 % | 13.5 | 13 | 1.6 | 87 |
| 2. Nuit polaire | 100 % | 13.0 | 54 % / 38 % | 13.0 | 14 | 1.2 | 70 |
| 3. Tour de la Baltique | 100 % | 9.0 | 42 % / 62 % | 9 | 10 | 1.5 | 80 |
| 4. Finale : le roi du verglas | 100 % | 16.0 | 25 % / 54 % | 15 | 16 | 1.1 | 63 |
| 1. Au fil du Danube | 100 % | 16.0 | 29 % / 46 % | 15.5 | 16 | 1.0 | 59 |
| 2. Péages de l'Adriatique | 100 % | 13.0 | 38 % / 46 % | 13.0 | 14 | 1.0 | 62 |
| 3. Route des Balkans | 100 % | 15.0 | 54 % / 42 % | 15 | 15 | 1.2 | 70 |
| 4. Finale : le Bosphore | 100 % | 18.0 | 38 % / 38 % | 19.0 | 19 | 1.0 | 59 |
| 1. De Lisbonne à Berlin | 100 % | 21.0 | 33 % / 54 % | 23 | 22 | 1.0 | 63 |
| 2. Le tour des capitales | 100 % | 13.0 | 21 % / 12 % | 16.0 | 15 | 0.3 | 32 |
| 3. Hiver russe | 100 % | 19.0 | 25 % / 54 % | 20 | 23 | 1.1 | 63 |
| 4. Grande finale : Paris-Moscou | 100 % | 20.0 | 33 % / 29 % | 21 | 27 | 0.9 | 56 |


## Lecture (2 décembre 2026, saisons 2 à 5)

Avec le garage complet, que l'on a en grande partie après la saison 1, le joueur gagne en moyenne :

| Saison | Épreuves (victoires, moyenne des sièges normal et expert) | Moyenne |
|---|---|---|
| 1. Permis en poche | 52 %, 58 %, 56 %, 46 %, finale 36 % | 50 % |
| 2. Les Alpes | 42 %, 52 %, 60 %, finale 44 % | 50 % |
| 3. Grand Nord | 62 %, 46 %, 52 %, finale 40 % | 50 % |
| 4. Les Balkans | 38 %, 42 %, 48 %, finale 38 % | 42 % |
| 5. La grande traversée | 44 %, 50 %*, 40 %, grande finale 31 % | 41 % |

\* Le Tour des capitales a été recalibré après ce passage (nouveaux départs) : 50 % avec garage complet et 52 % sans garage, sur 48 courses. Sa ligne dans les tableaux ci-dessus date d'avant ce réglage.

La difficulté monte doucement d'une saison à l'autre, et la finale est l'épreuve la plus dure, ou presque, de chaque saison. Sans garage, les saisons 4 et 5 deviennent rudes : 10 % de victoires pour la grande finale. D'un passage à l'autre, chaque case varie d'environ 8 points : seules les moyennes sont fiables.
